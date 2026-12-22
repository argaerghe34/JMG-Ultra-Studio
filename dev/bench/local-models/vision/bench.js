#!/usr/bin/env node
// Speed (and answers) of a vision model run by llama-server, asked the way the app asks. Node 17+, no packages.
//
//   node frames.js --out /tmp/frames clip1.mp4 clip2.mov …
//   node bench.js --label gemma --server …/llama-server --model x.gguf --mmproj mmproj-x.gguf --images /tmp/frames \
//                 [--sampling '{"temperature":0.1}'] --out results/gemma.json --answers /tmp/gemma-answers.json [--flags "--temp 0"] [--runs 8] [--suites all]
//
// Suites (--suites a,b or all): base width tokens stills answer cache parallel engine guess cpu selects video; --only takes case ids.
// "base" is always included. --video FILE for the video suite. --no-app-flags drops the app's --reasoning flags
// (for a model whose helper refuses them). --lock DIR (default /tmp/jmg-model-bench.lock; "none" = no lock): one model at a time.
//
// Every case asks about the same clips in the same order, one ask per clip, after one throwaway ask (so the program is
// warm and the instructions are in the prompt cache, as in real use). No picture is sent twice to one server in the
// same form. Prompts and schemas are the app's own, loaded from js/. Results: medians; "encode" is read from the
// helper's own log (start of the picture batch to the start of reading its tokens) and is part of "prompt".
'use strict';
const { A, fs, os, path, execFileSync, ENV, med, sum, r, need, readClips, stillsOf, bodyFor, call, lock, cleanup, footprintOf, start, stop, encodeMs, ask } = require('./lib');
need('server', 'model', 'mmproj', 'images');
const clips = readClips(A.images);
if (clips.length < 2) { console.error('needs at least two clips of stills in ' + A.images); process.exit(2); }

/* ---------- the cases: one thing changed at a time from "base" (the app today) ---------- */
const APP = { width: 512, stills: 4, answer: 'app', flags: [], ctx: 8192 };
const C = (suite, id, change) => Object.assign({ suite, id }, APP, change);
const cases = [
  C('base', 'base', {}),
  ...[256, 384, 768, 1024].map(w => C('width', 'width-' + w, { width: w })),
  ...[1, 2, 8].map(n => C('stills', 'stills-' + n, { stills: n })),
  C('answer', 'answer-app-one-line', { oneLine: true }), C('answer', 'answer-short-one-line', { answer: 'short', oneLine: true }),
  C('answer', 'answer-text', { answer: 'text' }), C('answer', 'answer-short', { answer: 'short' }),
  C('answer', 'answer-short-stills-8', { answer: 'short', stills: 8 }), C('answer', 'answer-short-stills-1', { answer: 'short', stills: 1 }), C('answer', 'answer-text-stills-1', { answer: 'text', stills: 1 }),
  C('cache', 'cache-off', { cache: false }), C('cache', 'instructions-last', { order: 'last' }),
  C('selects', 'selects-3', { kind: 'selects', stills: 3, width: 640 }), C('selects', 'selects-1', { kind: 'selects', stills: 1, width: 640 }),
  ...[70, 140, 280].flatMap(n => [512, 1024].map(w => C('tokens', `max-${n}-width-${w}`, { width: w, flags: ['--image-max-tokens', String(n)] }))),
  C('tokens', 'min-280-width-1024', { width: 1024, flags: ['--image-min-tokens', '280', '--image-max-tokens', '280'] }),
  ...[1, 2, 4].map(n => C('parallel', 'parallel-' + n, { parallel: n, ctx: 8192 * n, flags: ['--parallel', String(n)] })),
  ...[2, 4].map(n => C('parallel', `parallel-${n}-short`, { parallel: n, ctx: 8192 * n, answer: 'short', flags: ['--parallel', String(n)] })),
  C('engine', 'fa-off', { flags: ['-fa', 'off'] }), C('engine', 'ubatch-2048', { flags: ['-ub', '2048'] }),
  C('engine', 'mtmd-batch-256', { flags: ['--mtmd-batch-max-tokens', '256'] }), C('engine', 'mtmd-batch-4096', { flags: ['--mtmd-batch-max-tokens', '4096'] }),
  // guessing ahead from words already written (no extra file): JSON repeats itself a lot
  ...['ngram-simple', 'ngram-mod', 'ngram-map-k'].map(t => C('guess', t, { flags: ['--spec-type', t] })), C('guess', 'ngram-simple-short', { answer: 'short', oneLine: true, flags: ['--spec-type', 'ngram-simple'] }),
  C('cpu', 'cpu', { flags: ['-ngl', '0', '--no-mmproj-offload'], runs: 5 }), C('cpu', 'cpu-strict', { runs: 5, flags: ['--device', 'none', '-ngl', '0', '--no-mmproj-offload'] }),
  C('cpu', 'cpu-strict-short', { runs: 5, answer: 'short', oneLine: true, flags: ['--device', 'none', '-ngl', '0', '--no-mmproj-offload'] })
];
const want = A.suites.split(','), only = A.only ? A.only.split(',') : null;
const chosen = cases.filter(c => (only ? only.includes(c.id) : want.includes('all') || c.suite === 'base' || want.includes(c.suite)));

async function runCase(s, c) {
  const list = Array.from({ length: Math.min(A.runs, c.runs || A.runs) }, (_, i) => clips[1 + i % (clips.length - 1)]);
  await ask(s, c, clips[0]);                               // the throwaway
  const rows = [], t0 = Date.now(), P = c.parallel || 1;
  if (P === 1) for (const x of list) rows.push(await ask(s, c, x));
  else { const q = list.slice(); await Promise.all(Array.from({ length: P }, async () => { while (q.length) rows.push(await ask(s, c, q.shift())); })); }
  const all = Date.now() - t0, good = rows.filter(x => !x.error), n = sum(good.map(x => x.stills));
  s.foot = Math.max(s.foot, await footprintOf(s.p.pid) || 0);
  const m = f => med(good.map(f));
  return { summary: { id: c.id, suite: c.suite, change: { width: c.width, stills: c.stills, answer: c.answer, oneLine: !!c.oneLine, ctx: c.ctx, parallel: P, flags: c.flags.join(' ') }, asks: rows.length, failed: rows.length - good.length,
    secPerStill: r(P === 1 ? m(x => x.wall / x.stills) / 1000 : all / n / 1000, 3), secPerStillMean: r(all / n / 1000, 3), secPerAsk: r(m(x => x.wall) / 1000, 2), minutesPerHour: r((P === 1 ? m(x => x.wall / x.stills) : all / n) * 360 / 60000, 2),
    encodeMsPerStill: P === 1 ? r(m(x => x.encode == null ? null : x.encode / x.stills)) : null, promptMs: r(m(x => x.promptMs)), answerMs: r(m(x => x.answerMs)),
    promptTokensNew: r(m(x => x.promptN)), promptTokensCached: r(m(x => x.cacheN)), cachedRange: [Math.min(...good.map(x => x.cacheN)), Math.max(...good.map(x => x.cacheN))],
    answerTokens: r(m(x => x.answerN)), promptTps: r(m(x => x.promptN / x.promptMs * 1000)), answerTps: r(m(x => x.answerTps), 1),
    badJson: good.filter(x => !x.ok).length, cutOff: good.filter(x => x.finish === 'length').length }, rows };
}

async function videoSuite(s, out, answers) {
  const file = path.resolve(A.video), data = fs.readFileSync(file).toString('base64');
  for (const answer of ['text', 'app']) {
    const c = Object.assign({}, APP, { answer }), rows = [];
    for (let i = 0; i < Math.min(A.runs, 5); i++) {
      const b = bodyFor(c, { name: path.basename(file), duration: 10 }, [{ t: 0, data: '' }]);
      b.messages[1].content = [{ type: 'text', text: `Clip ${i + 1}, a video of about 10 seconds.` }, { type: 'input_video', input_video: { data } }];
      const mark = s.log.length, t0 = Date.now(), x = await call(s.port, 'POST', '/v1/chat/completions', b), wall = Date.now() - t0;
      if (x.status !== 200) { rows.push({ error: `${x.status}: ${x.text.slice(0, 400)}`, wall }); break; }
      const t = x.json.timings; rows.push({ wall, promptN: t.prompt_n, cacheN: t.cache_n, promptMs: t.prompt_ms, answerN: t.predicted_n, answerMs: t.predicted_ms, encode: encodeMs(s.log.slice(mark)), text: x.json.choices[0].message.content });
    }
    const g = rows.filter(x => !x.error), m = f => r(med(g.map(f)));
    out.video.push({ id: 'video-' + answer, asks: rows.length, error: (rows.find(x => x.error) || {}).error || null, wallMs: m(x => x.wall), promptTokensNew: m(x => x.promptN), promptMs: m(x => x.promptMs), encodeMs: m(x => x.encode), answerTokens: m(x => x.answerN), answerMs: m(x => x.answerMs) });
    answers['video-' + answer] = rows; console.log(JSON.stringify(out.video[out.video.length - 1]));
  }
}

(async () => {
  const out = { label: A.label, date: new Date().toISOString(), computer: { cpu: os.cpus()[0].model, cores: os.cpus().length, memoryGB: r(os.totalmem() / 2 ** 30), platform: `${os.platform()} ${os.release()} ${os.arch()}` },
    model: path.basename(A.model), modelMB: r(fs.statSync(A.model).size / 1e6), mmproj: path.basename(A.mmproj), mmprojMB: r(fs.statSync(A.mmproj).size / 1e6), flags: A.flags.replace(/\S*[\/\\]/g, ''), sampling: A.sampling || 'as the app (temperature 0.2)', runs: A.runs, clips: clips.map(c => c.id), starts: [], cases: [], video: [] };
  try { out.helper = execFileSync('/bin/sh', ['-c', '"$0" --version 2>&1 | grep -m1 version', A.server], { encoding: 'utf8', env: ENV }).trim(); } catch (e) { out.helper = ''; }
  const answers = {}, save = () => { if (A.out) { fs.mkdirSync(path.dirname(path.resolve(A.out)), { recursive: true }); fs.writeFileSync(A.out, JSON.stringify(out, null, 1) + '\n'); } if (A.answers) fs.writeFileSync(A.answers, JSON.stringify(answers, null, 1)); };
  const groups = new Map();
  // cases with the same helper settings share a start, eight at most, so the turn is given up every few minutes
  const count = {};
  for (const c of chosen) { const f = c.ctx + '|' + c.flags.join(' '), i = Math.floor((count[f] = (count[f] || 0) + 1, count[f] - 1) / 8), k = f + (i ? ' #' + (i + 1) : ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  if (A.video && (want.includes('all') || want.includes('video')) && !only) groups.set('video', []);
  for (const [k, list] of groups) {
    for (const c of list) for (const x of clips.slice(0, A.runs + 1)) stillsOf(x, c.stills, c.width);   // made before taking the turn
    await lock();
    let s = null; const rec = { flags: k };
    out.starts.push(rec);
    try {
      s = await start(k === 'video' ? ['--video-ffmpeg-dir', path.dirname(A.ffmpeg)] : list[0].flags, k === 'video' ? 16384 : list[0].ctx);
      const first = list.length ? await ask(s, list[0], clips[0]) : null;   // straight after starting
      Object.assign(rec, { loadMs: s.loadMs, firstAskMs: first && first.wall, firstAskPromptMs: first && r(first.promptMs), load1: r(os.loadavg()[0], 1) });
      if (k === 'video') await videoSuite(s, out, answers);
      for (const c of list) {
        const q = await runCase(s, c); out.cases.push(q.summary); answers[c.id] = q.rows; save();
        const m = q.summary; console.log(`${m.id.padEnd(24)} ${String(m.secPerStill).padStart(6)} s/still  prompt ${m.promptTokensNew}+${m.promptTokensCached} cached in ${m.promptMs} ms (encode ${m.encodeMsPerStill}/still)  answer ${m.answerTokens} tok ${m.answerMs} ms  bad ${m.badJson} cut ${m.cutOff} failed ${m.failed}`);
      }
      Object.assign(rec, { peakRssMB: r(s.peak), footprintMB: r(s.foot || await footprintOf(s.p.pid)), load1End: r(os.loadavg()[0], 1) });
    } catch (e) { rec.error = String(e.message || e).slice(0, 800); console.error(k, e.message); } finally { if (s) await stop(s); cleanup(); save(); }
  }
  save(); process.exit(out.starts.some(x => x.error) ? 1 : 0);
})();
