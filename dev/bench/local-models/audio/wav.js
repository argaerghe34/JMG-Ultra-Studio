// WAV files in and out (16-bit PCM or 32-bit float; made 16 kHz mono) and a few edits. No dependencies.
'use strict';
const fs = require('fs');
const SR = 16000;
function readWav(file) {
  const b = Buffer.isBuffer(file) ? file : fs.readFileSync(file);
  if (b.toString('latin1', 0, 4) !== 'RIFF') throw new Error('not a WAV file' + (/^version https:\/\/git-lfs/.test(b.toString('latin1', 0, 60)) ? ' (a git-lfs pointer, not the sound)' : '') + ': ' + (Buffer.isBuffer(file) ? 'buffer' : file));
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('latin1', p, p + 4), n = b.readUInt32LE(p + 4), s = p + 8;
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(s + 2), sr: b.readUInt32LE(s + 4), bits: b.readUInt16LE(s + 14) };
    if (id === 'data') { data = b.subarray(s, Math.min(b.length, s + n)); break; }
    p = s + n + (n & 1);
  }
  if (!fmt || !data) throw new Error('unreadable WAV');
  const bytes = fmt.bits / 8, n = Math.floor(data.length / bytes / fmt.ch), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { let t = 0; for (let c = 0; c < fmt.ch; c++) { const o = (i * fmt.ch + c) * bytes; t += fmt.bits === 16 ? data.readInt16LE(o) / 32768 : fmt.bits === 32 ? data.readFloatLE(o) : fmt.bits === 24 ? data.readIntLE(o, 3) / 8388608 : 0; } x[i] = t / fmt.ch; }
  return resample(x, fmt.sr);
}
/** To 16 kHz with a windowed sinc (so nothing folds back). */
function resample(x, from) {
  if (from === SR) return x;
  const r = from / SR, n = Math.floor(x.length / r), out = new Float32Array(n), cut = Math.min(1, 1 / r) * 0.95, half = Math.ceil(16 / cut);
  for (let i = 0; i < n; i++) {
    const c = i * r, a = Math.max(0, Math.ceil(c - half)), b = Math.min(x.length - 1, Math.floor(c + half)); let s = 0, w = 0;
    for (let k = a; k <= b; k++) { const d = k - c, y = Math.PI * d * cut, h = (y === 0 ? 1 : Math.sin(y) / y) * (0.5 + 0.5 * Math.cos(Math.PI * d / half)); s += x[k] * h; w += h; }
    out[i] = w ? s / w : 0;
  }
  return out;
}
function wavBytes(x, sr = SR) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  return b;
}
const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / (x.length || 1)); };
const gain = (x, dB) => x.map(v => v * Math.pow(10, dB / 20));
const silence = sec => new Float32Array(Math.round(sec * SR));
function join(...parts) { const n = parts.reduce((a, p) => a + p.length, 0), out = new Float32Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
/** b laid under/over a, b at `dB` relative to a's own level. */
function mix(a, b, dB) { const g = rms(a) / (rms(b) || 1) * Math.pow(10, dB / 20), out = new Float32Array(a.length); let m = 0; for (let i = 0; i < a.length; i++) { out[i] = a[i] + (b[i % b.length] || 0) * g; m = Math.max(m, Math.abs(out[i])); } return m > 0.99 ? out.map(v => v * 0.99 / m) : out; }
/** The part that isn't silence at the ends. */
function trim(x, thr = 0.004) { let a = 0, b = x.length; while (a < b && Math.abs(x[a]) < thr) a++; while (b > a && Math.abs(x[b - 1]) < thr) b--; return x.slice(a, b); }
module.exports = { SR, readWav, wavBytes, resample, rms, gain, silence, join, mix, trim };
