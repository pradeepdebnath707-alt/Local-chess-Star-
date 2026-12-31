import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = 3000;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

// Custom 4-digit Email OTP Engine (in-memory salted hash store + HMAC session token)
const OTP_SECRET = process.env.OTP_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface OtpRecord {
  salt: string;
  codeHash: string;
  expiresAt: number;
  attemptsLeft: number;
  lastSentAt: number;
  requestCount: number;
  windowStart: number;
}

const otpStore = new Map<string, OtpRecord>();

function hashOtp(salt: string, code: string): string {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

function signOtpToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email, verifiedAt: Date.now(), exp: Date.now() + 1000 * 60 * 30 }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', OTP_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

app.post('/api/auth/otp/request', async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(rawEmail) || rawEmail.length > 120) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const now = Date.now();
    const prev = otpStore.get(rawEmail);
    if (prev && now - prev.lastSentAt < 20_000) {
      const waitSec = Math.ceil((20_000 - (now - prev.lastSentAt)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting another code.` });
      return;
    }

    const inSameWindow = prev && now - prev.windowStart < 10 * 60_000;
    const requestCount = inSameWindow ? prev.requestCount + 1 : 1;
    if (requestCount > 5) {
      res.status(429).json({ error: 'Too many code requests. Try again in 10 minutes.' });
      return;
    }

    const code = String(crypto.randomInt(1000, 10000));
    const salt = crypto.randomBytes(16).toString('hex');
    otpStore.set(rawEmail, {
      salt,
      codeHash: hashOtp(salt, code),
      expiresAt: now + 10 * 60_000,
      attemptsLeft: 5,
      lastSentAt: now,
      requestCount,
      windowStart: inSameWindow ? prev.windowStart : now,
    });

    const resendKey = process.env.RESEND_API_KEY;
    const emailFrom = process.env.EMAIL_FROM || 'Local Chess Star <onboarding@resend.dev>';

    if (resendKey) {
      const mailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [rawEmail],
          subject: 'Your Local Chess Star verification code',
          text: `Your 4-digit verification code is ${code}. It expires in 10 minutes.`,
        }),
      });
      if (!mailResp.ok) {
        const errText = await mailResp.text();
        console.error('Resend OTP delivery error:', errText);
        res.status(502).json({ error: 'Email delivery failed. Please verify mail server settings.' });
        return;
      }
      res.json({ sent: true, deliveryMode: 'email', expiresInSeconds: 600 });
      return;
    }

    // Transparent preview fallback when no email provider key is configured
    res.json({
      sent: true,
      deliveryMode: 'preview',
      previewCode: code,
      expiresInSeconds: 600,
    });
  } catch (err) {
    console.error('/api/auth/otp/request error:', err);
    res.status(500).json({ error: 'Unable to generate verification code.' });
  }
});

app.post('/api/auth/otp/verify', (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  if (!EMAIL_RE.test(rawEmail) || !/^\d{4}$/.test(code)) {
    res.status(400).json({ error: 'Enter a valid email and 4-digit code.' });
    return;
  }

  const record = otpStore.get(rawEmail);
  if (!record) {
    res.status(400).json({ error: 'No active code found. Request a new 4-digit code.' });
    return;
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(rawEmail);
    res.status(400).json({ error: 'Code expired. Request a new 4-digit code.' });
    return;
  }

  if (record.attemptsLeft <= 0) {
    otpStore.delete(rawEmail);
    res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
    return;
  }

  const expectedBuf = Buffer.from(record.codeHash, 'hex');
  const actualBuf = Buffer.from(hashOtp(record.salt, code), 'hex');
  const matched = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!matched) {
    record.attemptsLeft -= 1;
    otpStore.set(rawEmail, record);
    res.status(401).json({ error: `Incorrect code (${record.attemptsLeft} attempts left).` });
    return;
  }

  otpStore.delete(rawEmail);
  const verificationToken = signOtpToken(rawEmail);
  res.json({ verified: true, email: rawEmail, verificationToken });
});

interface SearchCitation {
  title: string;
  url: string;
}

function extractTextAndSteps(interaction: any): {
  fullText: string;
  thoughtSteps: string[];
  searchQueries: string[];
  citations: SearchCitation[];
} {
  let fullText = '';
  const thoughtSteps: string[] = [];
  const searchQueries: string[] = [];
  const citationMap = new Map<string, SearchCitation>();

  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const c of step.content) {
        if (c?.type === 'text' && typeof c.text === 'string') {
          fullText += c.text;
        }
      }
    } else if (step?.type === 'thought' && Array.isArray(step.summary)) {
      const summaryText = step.summary
        .filter((c: any) => c?.type === 'text' && typeof c.text === 'string')
        .map((c: any) => c.text)
        .join(' ')
        .trim();
      if (summaryText) thoughtSteps.push(summaryText);
    } else if (step?.type === 'google_search_call') {
      const queries = step?.arguments?.queries ?? step?.queries;
      if (Array.isArray(queries)) {
        for (const q of queries) {
          if (typeof q === 'string' && q.trim()) searchQueries.push(q.trim());
        }
      }
    } else if (step?.type === 'google_search_result' && Array.isArray(step?.result)) {
      for (const item of step.result) {
        const url = item?.url || item?.uri;
        const title = item?.title || url;
        if (typeof url === 'string' && url.startsWith('http') && !citationMap.has(url)) {
          citationMap.set(url, { title: String(title).slice(0, 120), url });
        }
      }
    }
  }

  if (!fullText && typeof interaction?.output_text === 'string') {
    fullText = interaction.output_text;
  }

  return {
    fullText: fullText.trim(),
    thoughtSteps,
    searchQueries,
    citations: Array.from(citationMap.values()).slice(0, 8),
  };
}

// Alpha AI fast tactical hint / post-game blunder coaching (free-tier gemini-helium)
app.post('/api/alpha/hint', async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const { fen, pgn, alphaTier = 'Scout', result = 'ongoing' } = req.body ?? {};
    if (typeof fen !== 'string' || fen.length > 140) {
      res.status(400).json({ error: 'Invalid FEN supplied.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        `You are Alpha, a crisp, encouraging chess owl-knight companion at tier "${String(alphaTier).slice(0, 32)}". ` +
        'Give concise tactical advice in 2 short paragraphs max (under 110 words). ' +
        'Mention one clear candidate idea or lesson learned without inventing illegal moves.',
      input: `Position FEN: ${fen}\nMatch status: ${String(result).slice(0, 40)}\nRecent PGN: ${String(pgn ?? '').slice(0, 1500)}`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const extracted = extractTextAndSteps(interaction);
    res.json({
      hint: extracted.fullText || 'Focus on controlling the central squares and keeping your king safe.',
    });
  } catch (err: any) {
    console.error('/api/alpha/hint error:', err);
    res.status(500).json({ error: err?.message || 'Unable to generate Alpha coaching note.' });
  }
});

// Alpha AI web-grounded Research Studio (free-tier gemini-helium + google_search grounding)
app.post('/api/alpha/research', async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const { topic, playerElo = 1200, clubName = 'Emerald Rooks' } = req.body ?? {};
    if (typeof topic !== 'string' || topic.trim().length < 3 || topic.length > 240) {
      res.status(400).json({ error: 'Please enter a concise research topic (3–240 characters).' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are Alpha, the research-capable chess companion inside Local Chess Star. ' +
        'Use Google Search grounding to gather real, current chess openings, tournament/club details, or endgame principles. ' +
        'Format the report cleanly in Markdown with these sections:\n' +
        '## Executive Summary\n' +
        '## Key Tactical Ideas\n' +
        '## Study Plan & Drills\n' +
        'Keep language sharp, accurate, and tailored to the player rating.',
      input: `Research topic: ${topic.trim()}\nPlayer rating: ${Number(playerElo) || 1200}\nLocal club: ${String(clubName).slice(0, 64)}`,
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'medium' },
      store: false,
    });

    const extracted = extractTextAndSteps(interaction);
    res.json({
      topic: topic.trim(),
      reportMarkdown: extracted.fullText || 'No research summary was returned. Try refining your topic.',
      thoughtSteps: extracted.thoughtSteps,
      searchQueries: extracted.searchQueries,
      citations: extracted.citations,
      modelUsed: 'gemini-helium (Google Search grounded)',
    });
  } catch (err: any) {
    console.error('/api/alpha/research error:', err);
    res.status(500).json({ error: err?.message || 'Alpha research request failed.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Local Chess Star server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
