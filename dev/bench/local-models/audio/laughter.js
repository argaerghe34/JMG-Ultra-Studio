// The laughter detector (zencastr/laughter-detection, ONNX) through onnxruntime's own binary, without its npm helper package.
//   node laughter.js --ort <onnxruntime-node/package> --model <model_fp16.onnx> --esc50 <folder> --set <folder of make-set.js> [--provider cpu|coreml|webgpu] [--out file]
// Tests: laughs against eleven other sounds; false alarms on plain speech; laughs put at known times into three minutes of talk.
'use strict';
const fs = require('fs'), path = require('path'), W = require('./wav'), S = require('./score'), { Server } = require('./server');
const o = { provider: 'cpu' }; for (let i = 2; i < process.argv.length; i += 2) o[process.argv[i].slice(2)] = process.argv[i + 1];
class Tensor { constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; this.location = 'cpu'; } get cpuData() { return this.data; } get size() { return this.data.length; } }
const N = 64000, HOP = 32000;   // 4 s windows, 2 s apart (the makers' own way)
(async () => {
  const lock = new Server({ flags: [] }); await lock.take();
  const b = require(path.resolve(o.ort, `bin/napi-v6/${process.platform}/${process.arch}/onnxruntime_binding.node`)); b.initOrtOnce(3, Tensor, true);
  const t0 = Date.now(), s = new b.InferenceSession(); await s.loadModel(path.resolve(o.model), { executionProviders: [o.provider] }); const loadMs = Date.now() - t0;
  const ins = s.inputMetadata, outs = s.outputMetadata; console.log('inputs', JSON.stringify(ins), '\noutputs', JSON.stringify(outs));
  const fetches = Object.fromEntries(outs.map(x => [x.name, null])), sig = v => (v < 0 || v > 1 ? 1 / (1 + Math.exp(-v)) : v);
  const window1 = async x => { const d = new Float32Array(N); d.set(x.subarray(0, N)); const f = {}; for (const m of ins) f[m.name] = m.type === 7 ? new Tensor('int64', BigInt64Array.of(BigInt(Math.max(1, Math.min(N, x.length)))), [1]) : /mask|len/i.test(m.name) ? new Tensor('bool', new Uint8Array(N).fill(1), [1, N]) : new Tensor('float32', d, [1, N]); const r = await s.run(f, fetches, {}); return Object.fromEntries(Object.entries(r).map(([k, t]) => [k, Array.from(t.data, Number)])); };
  const first = await window1(new Float32Array(N)); console.log('a silent window gives', Object.entries(first).map(([k, v]) => `${k}[${v.length}] ${v.slice(0, 4).map(x => x.toFixed(3))}`).join('; '));
  const frameKey = 'frame_probs' in first ? 'frame_probs' : Object.keys(first).sort((a, c) => first[c].length - first[a].length)[0], F = first[frameKey].length, logits = /logit/i.test(frameKey), p = v => (logits ? 1 / (1 + Math.exp(-v)) : sig(v));
  const curve = async x => { const n = Math.max(1, Math.ceil((x.length - N) / HOP) + 1), step = N / F, out = new Float32Array(Math.ceil(x.length / step) + F); for (let w = 0; w < n; w++) { const r = (await window1(x.subarray(w * HOP)))[frameKey]; const at = Math.round(w * HOP / step); r.forEach((v, i) => { out[at + i] = Math.max(out[at + i], p(v)); }); } return { p: out.slice(0, Math.ceil(x.length / step)), sec: step / W.SR }; };
  const events = (c, thr, min, gap) => { const ev = []; for (let i = 0; i < c.p.length; i++) if (c.p[i] >= thr) { const a = i * c.sec, l = ev[ev.length - 1]; if (l && a - l.end <= gap) l.end = a + c.sec; else ev.push({ start: a, end: a + c.sec }); } return ev.filter(e => e.end - e.start >= min); };
  const POINTS = { high_precision: [0.99, 0.2, 1], max_f1: [0.97, 0.16, 1], high_recall: [0.69, 0.2, 0.16] }, res = { provider: o.provider, loadMs, sounds: {}, speech: {}, talk: {} };
  const names = JSON.parse(fs.readFileSync(path.join(__dirname, 'samples.json'), 'utf8')).files.reduce((m, f) => { if (f.class != null) m[f.file] = f.label; return m; }, {});
  const clips = Object.entries(names).map(([f, label]) => ({ label, x: W.readWav(path.join(o.esc50, f)) })); for (const c of clips) c.c = await curve(c.x);
  const set = JSON.parse(fs.readFileSync(path.join(o.set, 'set.json'), 'utf8')), speech = set.items.filter(i => ['energy', 'hesitation', 'pace'].includes(i.q)).map(i => ({ x: W.readWav(path.join(o.set, i.file)) })); for (const c of speech) c.c = await curve(c.x);
  // three minutes of talk with the five laughs in it, each at its own level under/after the voice
  const lines = set.items.filter(i => i.q === 'pace' && i.truth === 'normal').map(i => W.readWav(path.join(o.set, i.file))); let talk = new Float32Array(0), n = 0; while (talk.length < 180 * W.SR) talk = W.join(talk, lines[n++ % lines.length]);
  const truth = clips.filter(c => c.label === 'laughing').map((c, i) => { let y = W.trim(c.x, 0.01); y = W.gain(y.slice(0, 3 * W.SR), -26 - 20 * Math.log10(W.rms(y))); const a = Math.round((12 + 34 * i) * W.SR); for (let k = 0; k < y.length; k++) talk[a + k] += y[k]; return { start: a / W.SR, end: (a + y.length) / W.SR }; });
  const t1 = Date.now(), tc = await curve(talk), ms = Date.now() - t1; res.talk.ms = ms; res.talk.timesRealTime = Math.round(talk.length / W.SR / ms * 10000) / 10; res.talk.secPerMinute = Math.round(ms / (talk.length / W.SR) * 6) / 100;
  for (const [k, [thr, min, gap]] of Object.entries(POINTS)) {
    const by = {}; for (const c of clips) (by[c.label] = by[c.label] || []).push(events(c.c, thr, min, gap).length ? 1 : 0); res.sounds[k] = Object.fromEntries(Object.entries(by).map(([l, v]) => [l, `${v.reduce((a, x) => a + x, 0)}/${v.length}`]));
    res.speech[k] = `${speech.filter(c => events(c.c, thr, min, gap).length).length} false of ${speech.length}`;
    const ev = events(tc, thr, min, gap), hit = t => ev.find(e => e.start < t.end && e.end > t.start); res.talk[k] = { found: truth.filter(hit).length + '/' + truth.length, false: ev.filter(e => !truth.some(t => e.start < t.end && e.end > t.start)).length, startError: Math.round(S.mean(truth.filter(hit).map(t => Math.abs(hit(t).start - t.start))) * 100) / 100 };
  }
  lock.stopNow(); console.log(JSON.stringify(res, null, 1)); if (o.out) fs.writeFileSync(o.out, JSON.stringify(res, null, 1) + '\n');
})().catch(e => { console.error(e); process.exit(1); });
