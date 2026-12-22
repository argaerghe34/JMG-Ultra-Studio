// What plain signal measures say about how a line is spoken, with no model: pitch, loudness, pace, pauses, edges.
// 16 kHz mono Float32Array in, a flat object of numbers out. Only arithmetic, no dependencies.
'use strict';
const pct = (a, p) => { if (!a.length) return 0; const s = Float64Array.from(a).sort(), i = (s.length - 1) * p, l = Math.floor(i), h = Math.ceil(i); return s[l] + (s[h] - s[l]) * (i - l); };
const r2 = x => Math.round(x * 100) / 100;

/** Loudness in dBFS every 10 ms (25 ms windows). */
function levels(x, sr) {
  const hop = Math.round(sr * 0.01), win = Math.round(sr * 0.025), n = Math.max(0, Math.floor((x.length - win) / hop) + 1), out = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop, e = k + win; k < e; k++) s += x[k] * x[k]; out[i] = Math.max(-100, 10 * Math.log10(s / win + 1e-12)); }
  return out;
}
/** Pitch every 10 ms by normalised autocorrelation at 8 kHz (0 = unvoiced). */
function pitch(x, sr, db, thr) {
  const d = Math.round(sr / 8000), y = new Float32Array(Math.floor(x.length / d)), fs = sr / d;
  for (let i = 0; i < y.length; i++) { let s = 0; for (let k = 0; k < d; k++) s += x[i * d + k]; y[i] = s / d; }
  const hop = Math.round(fs * 0.01), W = Math.round(fs * 0.032), lo = Math.floor(fs / 420), hi = Math.ceil(fs / 65), f0 = [];
  for (let i = 0; i < db.length; i++) {
    const s = i * hop; if (db[i] < thr || s + W + hi + 1 >= y.length) { f0.push(0); continue; }
    let e0 = 0, e1 = 0; for (let k = 0; k < W; k++) { e0 += y[s + k] ** 2; e1 += y[s + lo + k] ** 2; }
    let best = 0, bl = 0; const c = new Float32Array(hi + 2);
    for (let L = lo; L <= hi; L++) { let t = 0; for (let k = 0; k < W; k++) t += y[s + k] * y[s + k + L]; c[L] = t / Math.sqrt(e0 * e1 + 1e-12); if (c[L] > best) { best = c[L]; bl = L; } e1 += y[s + L + W] ** 2 - y[s + L] ** 2; }
    // the shortest period nearly as good as the best one (or the pitch comes out an octave low)
    for (let L = lo + 1; L < bl; L++) if (c[L] > 0.88 * best && c[L] >= c[L - 1] && c[L] >= c[L + 1]) { bl = L; break; }
    f0.push(best > 0.6 ? fs / bl : 0);
  }
  return f0;
}
/** Syllables: bumps in the loudness curve (smoothed over 70 ms, at least 2 dB deep, 90 ms apart). */
function syllables(db, thr) {
  const s = []; for (let i = 0; i < db.length; i++) { let t = 0, n = 0; for (let k = Math.max(0, i - 3); k <= Math.min(db.length - 1, i + 3); k++) { t += db[k]; n++; } s.push(t / n); }
  let count = 0, last = -99, low = -100;
  for (let i = 1; i < s.length - 1; i++) { low = Math.min(low, s[i]); if (s[i] > thr && s[i] >= s[i - 1] && s[i] > s[i + 1] && s[i] - low >= 2 && i - last >= 9) { count++; last = i; low = s[i]; } }
  return count;
}
function measure(x, sr = 16000) {
  const db = levels(x, sr), peak = pct(db, 0.95), floor = pct(db, 0.05), thr = Math.max(-62, peak - 26, Math.min(floor + 8, peak - 12));
  const on = Array.from(db, v => v > thr), first = on.indexOf(true), last = on.lastIndexOf(true), out = { seconds: r2(x.length / sr) };
  if (first < 0 || peak < -60) return Object.assign(out, { level: r2(peak), speaking: 0, loudRange: 0, pitch: 0, pitchRange: 0, voiced: 0, rate: 0, pauses: 0, longestPause: 0, pauseShare: 0, bright: 0, startCut: -99, endCut: -99, endFall: 0 });
  // pauses: 0.25 s or more under the threshold, between the first and the last sound
  const gaps = []; for (let i = first; i <= last;) { if (on[i]) { i++; continue; } let j = i; while (!on[j]) j++; if (j - i >= 25) gaps.push((j - i) / 100); i = j; }
  const span = (last - first + 1) / 100, quiet = gaps.reduce((a, b) => a + b, 0), talk = Math.max(0.1, span - quiet), sp = Array.from(db).filter((v, i) => on[i]);
  const hz = pitch(x, sr, db, thr).filter(Boolean), st = hz.map(h => 12 * Math.log2(h / 100));
  let zc = 0, nz = 0; for (let i = Math.floor(first * sr / 100); i < Math.min(x.length - 1, last * sr / 100); i++) { if ((x[i] >= 0) !== (x[i + 1] >= 0)) zc++; nz++; }
  const near = (a, b) => { const s = db.slice(Math.max(0, a), Math.max(1, b)); return s.length ? Math.max(...s) : -100; };
  const tail = Array.from(db.slice(Math.max(first, last - 90), last + 1)).filter(d => d > thr), half = tail.length >> 1, avg = a => a.reduce((s, q) => s + q, 0) / (a.length || 1);
  return Object.assign(out, {
    level: r2(avg(sp)), loudRange: r2(pct(sp, 0.95) - pct(sp, 0.2)), speaking: r2(talk),
    pitch: Math.round(pct(hz, 0.5)), pitchRange: r2(pct(st, 0.9) - pct(st, 0.1)), voiced: r2(sp.length ? hz.length / sp.length : 0),
    rate: r2(syllables(db, thr) / talk), pauses: gaps.length, longestPause: r2(Math.max(0, ...gaps)), pauseShare: r2(quiet / span), bright: Math.round(zc / (nz || 1) * sr / 2),
    // how loud the first / last 20 ms of the file are against the full voice (near 0 dB = the file begins or stops mid-word)
    startCut: r2(near(0, 2) - peak), endCut: r2(near(db.length - 2, db.length) - peak), endFall: r2(avg(tail.slice(half)) - avg(tail.slice(0, half)))
  });
}
/** The numbers in words, for a prompt. */
const describe = m => (m.speaking ? `Measured from the sound: average level ${m.level} dBFS; loudness varies by ${m.loudRange} dB; pitch ${m.pitch} Hz, moving over ${m.pitchRange} semitones; voiced ${Math.round(m.voiced * 100)}% of the time; about ${m.rate} syllables a second; ${m.pauses} pause(s), the longest ${m.longestPause} s; level in the first instant ${m.startCut} dB and in the last instant ${m.endCut} dB against full voice (0 to -15 means cut mid-word); level change over the last second ${m.endFall} dB.` : `Measured from the sound: nothing louder than ${m.level} dBFS (silence).`);
const KEYS = ['level', 'loudRange', 'pitch', 'pitchRange', 'voiced', 'rate', 'pauses', 'longestPause', 'pauseShare', 'bright', 'startCut', 'endCut', 'endFall'];
/** The pitch track (every 10 ms), for changing the pitch of test clips. */
function track(x, sr = 16000) { const db = levels(x, sr), peak = pct(db, 0.95); return pitch(x, sr, db, Math.max(-62, peak - 26)); }
module.exports = { track, measure, describe, KEYS, pct };
