// Changes the pitch curve and the length of a spoken clip without changing the voice (pitch-synchronous overlap-add).
// macOS voices ignore pitch commands, so flat, lively and stressed test lines are made with this.
'use strict';
const { track } = require('./measure');
/** x at 16 kHz; f0of(hz, seconds) -> new hz; stretch(seconds) -> how much longer (1 = same); gainOf(seconds) -> dB */
function psola(x, { f0of = h => h, stretch = () => 1, gainOf = () => 0 } = {}) {
  const sr = 16000, raw = track(x, sr), f0 = raw.map((h, i) => { const w = raw.slice(Math.max(0, i - 2), i + 3).filter(Boolean).sort((a, b) => a - b); return h && w.length >= 3 ? w[w.length >> 1] : 0; });
  const at = t => f0[Math.min(f0.length - 1, Math.max(0, Math.round(t / 160)))] || 0, marks = [];
  for (let t = 80; t < x.length - 80;) {
    const h = at(t), p = h ? Math.round(sr / h) : 96; let m = t;
    if (h) { const r = Math.round(p * 0.25); let b = -Infinity; for (let k = Math.max(0, t - r); k <= Math.min(x.length - 1, t + r); k++) if (x[k] > b) { b = x[k]; m = k; } }
    marks.push({ t: m, p, h }); t = m + p;
  }
  const out = [], sum = []; let ts = 0, ta = 0, j = 0;
  while (ta < x.length && marks.length) {
    while (j + 1 < marks.length && Math.abs(marks[j + 1].t - ta) <= Math.abs(marks[j].t - ta)) j++;
    const m = marks[j], sec = ta / sr, step = m.h ? Math.round(sr / Math.max(60, Math.min(420, f0of(m.h, sec)))) : m.p, g = Math.pow(10, gainOf(sec) / 20);
    for (let k = -m.p; k <= m.p; k++) { const a = m.t + k, o = Math.round(ts) + k; if (a < 0 || a >= x.length || o < 0) continue; const w = 0.5 + 0.5 * Math.cos(Math.PI * k / m.p); out[o] = (out[o] || 0) + x[a] * w * g; sum[o] = (sum[o] || 0) + w; }
    ts += step; ta += step / stretch(sec);
  }
  const y = new Float32Array(out.length); for (let i = 0; i < y.length; i++) y[i] = out[i] ? out[i] / Math.max(0.35, sum[i]) : 0;
  return y;
}
/** The pitch curve squeezed (k < 1: flat) or widened (k > 1: lively) around its own middle, and moved by `up` semitones. */
function range(x, k, up = 0) {
  const v = track(x).filter(Boolean).sort((a, b) => a - b), mid = v[v.length >> 1] || 150;
  return psola(x, { f0of: h => mid * Math.pow(h / mid, k) * Math.pow(2, up / 12) });
}
module.exports = { psola, range };
