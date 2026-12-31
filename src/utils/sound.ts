/**
 * Procedural Web Audio synthesizer for tactile press ticks, chess moves,
 * captures, check chimes, hex flips, and victory fanfare.
 */

let audioCtx: AudioContext | null = null;
let muted = false;

export function setSoundMuted(nextMuted: boolean) {
  muted = nextMuted;
}

export function isSoundMuted(): boolean {
  return muted;
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainVal = 0.08,
  endFreq?: number,
  delaySec = 0,
) {
  const ctx = getCtx();
  if (!ctx) return;
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + durationSec);
  }
  gain.gain.setValueAtTime(gainVal, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.01);
}

export function sfxTick() {
  playTone(620, 0.04, 'triangle', 0.045, 340);
}

export function sfxMove() {
  playTone(260, 0.065, 'triangle', 0.08, 130);
}

export function sfxCapture() {
  playTone(220, 0.1, 'sawtooth', 0.06, 70);
  playTone(440, 0.05, 'triangle', 0.05, 190, 0.02);
}

export function sfxCheck() {
  playTone(587.33, 0.09, 'sine', 0.08);
  playTone(880, 0.14, 'sine', 0.07, undefined, 0.07);
}

export function sfxVictory() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => playTone(n, 0.22, 'triangle', 0.075, undefined, idx * 0.08));
}

export function sfxHexFlip() {
  playTone(392, 0.12, 'triangle', 0.075, 587.33);
  playTone(783.99, 0.22, 'sine', 0.07, undefined, 0.09);
}

export function sfxError() {
  playTone(190, 0.12, 'square', 0.04, 130);
}
