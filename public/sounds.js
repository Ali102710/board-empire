let ctx = null;
let muted = false;
export function setMuted(v) { muted = v; }
export function isMuted() { return muted; }
function ac() {
  if (muted) return null;
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlock() { const c = ac(); if (c) c.resume(); }

function tone(freq, dur, type, gain, when) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + (when || 0);
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain || 0.12, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, gain, when, hp) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + (when || 0);
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp || 900;
  const g = c.createGain();
  g.gain.value = gain || 0.1;
  src.connect(f); f.connect(g); g.connect(c.destination);
  src.start(t);
}

export const sfx = {
  hop() { noise(0.05, 0.07, 0, 1800); tone(320, 0.05, 'triangle', 0.05); },
  dice() { noise(0.06, 0.09, 0, 1200); noise(0.05, 0.08, 0.07, 1400); noise(0.04, 0.06, 0.13, 1600); },
  coin() { tone(880, 0.09, 'sine', 0.1); tone(1320, 0.12, 'sine', 0.09, 0.07); },
  pay() { tone(420, 0.12, 'triangle', 0.1); tone(280, 0.16, 'triangle', 0.09, 0.08); },
  jail() { noise(0.16, 0.14, 0, 300); tone(120, 0.28, 'sawtooth', 0.09); },
  card() { tone(660, 0.07, 'sine', 0.08); tone(990, 0.1, 'sine', 0.07, 0.06); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.11, i * 0.11)); },
  turn() { tone(520, 0.07, 'sine', 0.06); }
};
