import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cloud, Mail, ShieldCheck, X } from 'lucide-react';
import { TactileButton } from './TactilePrimitives';

export function OtpAuthGate({
  open,
  defaultEmail,
  onClose,
  onVerifiedAndSync,
}: {
  open: boolean;
  defaultEmail?: string;
  onClose: () => void;
  onVerifiedAndSync: (email: string, token: string) => void;
}) {
  const [step, setStep] = useState<'email' | 'code' | 'verified'>('email');
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'email' | 'preview' | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [verifiedToken, setVerifiedToken] = useState('');
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  if (!open) return null;

  const requestCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send code.');
      setDeliveryMode(data.deliveryMode);
      setPreviewCode(data.previewCode ?? null);
      setDigits(['', '', '', '']);
      setStep('code');
      setCooldown(20);
      window.setTimeout(() => inputRefs.current[0]?.focus(), 80);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async () => {
    const code = digits.join('');
    if (code.length !== 4) {
      setError('Enter all 4 digits.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed.');
      setVerifiedToken(data.verificationToken);
      setStep('verified');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid code.');
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (idx: number, val: string) => {
    const onlyDigit = val.replace(/\D/g, '').slice(-1);
    setDigits((prev) => {
      const next = [...prev];
      next[idx] = onlyDigit;
      return next;
    });
    if (onlyDigit && idx < 3) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (text.length === 4) {
      e.preventDefault();
      setDigits(text.split(''));
      inputRefs.current[3]?.focus();
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="tactile-card rounded-3xl p-5 w-full max-w-[354px] space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              {step === 'verified' ? <CheckCircle2 size={20} /> : <ShieldCheck size={20} />}
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base leading-tight">
                {step === 'email'
                  ? '4-Digit Email Verification'
                  : step === 'code'
                    ? 'Enter Verification Code'
                    : 'Email Verified'}
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">
                Required before linking Google account sync
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification"
            className="w-8 h-8 rounded-lg bg-[var(--card-alt)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {step === 'email' && (
          <form onSubmit={requestCode} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="otp-email" className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Email Address
              </label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  id="otp-email"
                  type="email"
                  required
                  value={email}
                  maxLength={120}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[var(--card-alt)] border border-[var(--border)] text-xs text-[var(--ink)] focus:outline-2 focus:outline-emerald-500"
                />
              </div>
            </div>
            {error && <p className="text-[11px] text-rose-500">{error}</p>}
            <TactileButton type="submit" variant="emerald" size="sm" className="w-full" disabled={loading}>
              {loading ? 'Sending...' : 'Send 4-Digit Code'}
            </TactileButton>
          </form>
        )}

        {step === 'code' && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--ink-muted)]">
              {deliveryMode === 'email'
                ? `Code emailed to ${email.trim().toLowerCase()}.`
                : `Preview mode (email provider not configured). Use code below for ${email.trim().toLowerCase()}.`}
            </p>

            {previewCode && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-3 py-2 text-center">
                <span className="text-[10px] text-amber-800 dark:text-amber-300 block">Preview 4-Digit Code</span>
                <span className="font-mono-num font-bold text-xl tracking-[0.4em] text-amber-700 dark:text-amber-300">
                  {previewCode}
                </span>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2.5 justify-items-center">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  aria-label={`OTP digit ${idx + 1}`}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  onPaste={handlePaste}
                  className="w-14 h-14 text-center font-mono-num font-extrabold text-2xl rounded-xl bg-[var(--card-alt)] border-2 border-[var(--border)] focus:border-emerald-500 focus:outline-none text-[var(--ink)]"
                />
              ))}
            </div>

            {error && <p className="text-[11px] text-rose-500 text-center">{error}</p>}

            <TactileButton
              variant="emerald"
              size="sm"
              className="w-full"
              disabled={loading || digits.join('').length !== 4}
              onClick={verifyCode}
            >
              {loading ? 'Verifying...' : 'Verify 4-Digit Code'}
            </TactileButton>

            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => setStep('email')}
                className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Change email
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={() => requestCode()}
                className="font-semibold text-emerald-700 dark:text-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
          </div>
        )}

        {step === 'verified' && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              Verified <span className="font-semibold text-[var(--ink)]">{email.trim().toLowerCase()}</span>. You can now link your Google account to sync your profile, ratings, Avatar Studio sculpt, and messages.
            </p>
            <TactileButton
              variant="emerald"
              size="sm"
              className="w-full"
              onClick={() => onVerifiedAndSync(email.trim().toLowerCase(), verifiedToken)}
            >
              <Cloud size={15} />
              <span>Continue to Google Sync</span>
            </TactileButton>
          </div>
        )}
      </div>
    </div>
  );
}
