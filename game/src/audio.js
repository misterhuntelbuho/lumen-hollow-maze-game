// Tiny WebAudio synth for Lumen Hollow: soft stone steps, a key chime, the
// gate grinding open and a warm portal chord. No audio files, no network.

let context = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (context) return context;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

function tone(freq, seconds, type, gain, slideTo) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

export function playStep() { tone(140 + Math.random() * 40, 0.07, 'triangle', 0.035, 90); }
export function playBump() { tone(82, 0.11, 'sine', 0.07, 58); }
export function playEmber() { tone(880, 0.16, 'sine', 0.05, 1320); }
export function playKey() { tone(659, 0.14, 'sine', 0.06); setTimeout(() => tone(988, 0.22, 'sine', 0.06), 90); }
export function playGate() { tone(98, 0.55, 'sawtooth', 0.045, 65); setTimeout(() => tone(523, 0.3, 'sine', 0.05), 320); }
export function playFlare() { tone(420, 0.4, 'sine', 0.05, 1180); }
export function playChalk() { tone(520, 0.06, 'triangle', 0.03, 380); }
export function playWin() {
  [523, 659, 784, 1047].forEach((freq, i) => setTimeout(() => tone(freq, 0.42, 'sine', 0.065), i * 130));
}
export function playTorch() { tone(330, 0.25, 'triangle', 0.05, 495); }
