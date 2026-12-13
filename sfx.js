// Жөнөкөй синтезделген үн эффекттери (WebAudio, файлсыз)
let ctx = null;
let muted = localStorage.getItem('te_muted') === '1';

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlock() { ac(); }
export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  localStorage.setItem('te_muted', muted ? '1' : '0');
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.18, when = 0, slide = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur, vol = 0.2, freq = 1200, q = 0.7, when = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t = a.currentTime + when;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 0.6;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

export const sfx = {
  beep: () => tone(660, 0.18, 'square', 0.1),
  go: () => { tone(880, 0.35, 'square', 0.12); tone(1320, 0.4, 'triangle', 0.08, 0.05); },
  correct: () => { tone(660, 0.12, 'triangle', 0.18); tone(990, 0.22, 'triangle', 0.18, 0.1); },
  wrong: () => tone(200, 0.35, 'sawtooth', 0.08, 0, 0.6),
  question: () => tone(520, 0.12, 'sine', 0.12),
  tick: () => tone(1200, 0.04, 'square', 0.05),
  coin: () => { [1318, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, i * 0.07)); },
  cheer: () => { noise(2.4, 0.25, 1400, 0.5); noise(2.0, 0.15, 700, 0.8, 0.2); },
  hoof: () => { noise(0.08, 0.12, 300, 1.2); noise(0.08, 0.1, 260, 1.2, 0.11); },
};
