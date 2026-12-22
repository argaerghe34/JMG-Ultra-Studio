// Shared by the scripts here: arguments, the app's own prompts, stills, the helper (llama-server) and its timings.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), net = require('net');
const { spawn, execFile, execFileSync } = require('child_process');
const ENV = Object.assign({}, process.env);   // before the app loader below points HOME at a temp folder
const A = { runs: 8, suites: 'all', label: 'model', flags: '', lock: '/tmp/jmg-model-bench.lock', ffmpeg: fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg' };
for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''); if (/^no-/.test(k)) A[k.slice(3)] = false; else A[k] = process.argv[++i]; }
A.runs = +A.runs;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const med = a => { a = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : null; };
const sum = a => a.reduce((n, x) => n + x, 0), r = (x, n = 0) => (x == null ? null : Math.round(x * 10 ** n) / 10 ** n);

/* ---------- the app's own prompts ---------- */
const { load } = require('../../../tests/harness');
const US = load(['time', 'audio', 'dsp', 'vision', 'transcript', 'ai', 'understand-models', 'understand', 'js/tools/14-footage.js', 'js/tools/10-selects.js', 'js/tools/10-selects-look.js']);
const V = US.understand._pure, L = US.selectsLook._pure;
const SHOTS = V.VSCHEMA.properties.shots.items.properties.shot.enum;
// a much shorter answer: what an editor searches by, nothing that only repeats it
const SHORT = { type: 'object', additionalProperties: false, required: ['shots', 'events'], properties: {
  shots: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['from', 'description', 'shot'], properties: { from: { type: 'number' }, description: { type: 'string' }, shot: { type: 'string', enum: SHOTS } } } },
  events: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['at', 'what'], properties: { at: { type: 'number' }, what: { type: 'string' } } } } } };
const SHORT_SYS = 'You log footage for a film editor from small stills of ONE clip, in time order, each after its time in seconds. Say only what the stills show; never guess names or places. "shots": one entry per different picture (stills that show the same thing share one): "from" in seconds, "description" one sentence of at most 15 words saying who or what, where and doing what, "shot" the kind of shot. "events": only a clear reaction, gesture, action or readable writing: "at" in seconds, "what" in at most 6 words; otherwise an empty list. British English.';
const TEXT_SYS = 'You log footage for a film editor from small stills of ONE clip, in time order, each after its time in seconds. Say only what the stills show; never guess names or places. Answer in one or two plain sentences: who or what is seen, where, the kind of shot, what happens, and any readable writing. No lists, no introduction. British English.';

/** The body the app's local() sends, for one ask about some stills of a clip. */
function bodyFor(c, item, stills) {
  const req = c.kind === 'selects' ? L.request({ clipName: item.name, start: stills[0].t, end: stills[stills.length - 1].t + 0.01 }, stills) : V.visionRequest(item, stills);
  let sys = req.system, schema = req.schema;
  if (c.answer === 'short') { sys = SHORT_SYS; schema = SHORT; }
  if (c.answer === 'text') { sys = TEXT_SYS; schema = null; }
  if (schema) sys += '\n\nReply with JSON only, matching this JSON Schema:\n' + JSON.stringify(schema);
  if (c.oneLine) sys += '\n\nWrite the JSON on ONE line, with no line breaks and no spaces between its parts.';
  const content = req.user.map(b => (b.image ? { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${b.image.data}` } } : { type: 'text', text: b }));
  let messages = [{ role: 'system', content: sys }, { role: 'user', content }];
  if (c.order === 'last') messages = [{ role: 'user', content: content.concat([{ type: 'text', text: sys }]) }];
  const body = { model: 'local', messages, max_tokens: req.maxTokens, temperature: 0.2, seed: 1, stream: false, reasoning_effort: 'none', chat_template_kwargs: { enable_thinking: false } };
  if (schema) body.response_format = { type: 'json_schema', json_schema: { name: 'answer', schema, strict: false } };
  if (c.cache === false) body.cache_prompt = false;
  if (A.sampling) Object.assign(body, JSON.parse(A.sampling));                // the settings on the model's card
  if (A.thinking) { delete body.reasoning_effort; body.chat_template_kwargs = { enable_thinking: true }; body.max_tokens = 6000; }
  return body;
}

/* ---------- the stills ---------- */
const need = (...keys) => { for (const k of keys) if (!A[k]) { console.error('missing --' + k + ' (see the top of the script)'); process.exit(2); } };
/** The clips in a folder of stills: a folder per clip (files named by their seconds) or loose pictures, each its own clip. */
function readClips(dir) {
  const root = path.resolve(dir), idx = path.join(root, 'clips.json');
  const index = fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx, 'utf8')) : {}, isPic = f => /\.(jpe?g|png)$/i.test(f);
  const clips = fs.readdirSync(root).sort().map(d => { const p = path.join(root, d); return fs.statSync(p).isDirectory() ? { id: d, files: fs.readdirSync(p).filter(isPic).sort().map(f => path.join(p, f)) } : isPic(d) ? { id: d, loose: true, files: [p] } : null; }).filter(c => c && c.files.length)
    .map(c => Object.assign(c, { times: c.loose ? [0] : c.files.map((f, i) => (isFinite(parseFloat(path.basename(f))) ? parseFloat(path.basename(f)) : i * 10)) }, index[c.id] || { name: c.id }));
  for (const c of clips) if (!c.duration) c.duration = c.times[c.times.length - 1] + 5;
  return clips;
}
const small = new Map();
/** A still made as the app's ffmpeg route makes it (scale, JPEG quality 6). */
function still(file, width) {
  const k = width + file;
  if (!small.has(k)) small.set(k, execFileSync(A.ffmpeg, ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', `scale=${width}:-2`, '-q:v', '6', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-'], { maxBuffer: 32e6 }).toString('base64'));
  return small.get(k);
}
function stillsOf(clip, n, width) {
  const have = clip.files.length, k = Math.min(n, have);
  return Array.from({ length: k }, (_, i) => Math.floor((i + 0.5) * have / k)).map(i => ({ t: clip.times[i], data: still(clip.files[i], width), w: width, h: Math.round(width * 9 / 16) }));
}

/* ---------- the helper ---------- */
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
function call(port, method, p, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const q = http.request({ host: '127.0.0.1', port, method, path: p, headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {} }, x => { const b = []; x.on('data', d => b.push(d)); x.on('end', () => { const t = Buffer.concat(b).toString('utf8'); let j = null; try { j = JSON.parse(t); } catch (e) { /* text */ } resolve({ status: x.statusCode, json: j, text: t }); }); });
    q.setTimeout(900000, () => q.destroy(new Error('no answer in 15 minutes'))); q.on('error', reject); if (data) q.write(data); q.end();
  });
}
let current = null, locked = false;
// Turns on this computer: one folder is the lock. While waiting, a want-<name> folder says so; whoever has just had a
// turn leaves 15 s for anyone else who is waiting (--name vision, the other test's is audio).
const NAME = A.name || 'vision', dirOf = n => A.lock.replace(/\.lock$/, '') + '.want-' + n;
const others = () => { try { const b = path.basename(dirOf('')); return fs.readdirSync(path.dirname(A.lock)).some(f => f.startsWith(b) && f !== path.basename(dirOf(NAME))); } catch (e) { return false; } };
const lock = async () => {
  if (!A.lock || A.lock === 'none') return;
  if (others()) await sleep(15000);
  try { fs.mkdirSync(dirOf(NAME)); } catch (e) { /* already there */ }
  for (;;) { try { fs.mkdirSync(A.lock); locked = true; break; } catch (e) { if (e.code !== 'EEXIST') throw e; await sleep(3000); } }
  try { fs.rmdirSync(dirOf(NAME)); } catch (e) { /* gone */ }
};
const unlock = () => { if (locked) { try { fs.rmdirSync(A.lock); } catch (e) { /* gone */ } locked = false; } };
const cleanup = () => { if (current) { try { current.kill('SIGKILL'); } catch (e) { /* gone */ } current = null; } unlock(); };
process.on('exit', () => { cleanup(); if (A.lock && A.lock !== 'none') { try { fs.rmdirSync(dirOf(NAME)); } catch (e) { /* none */ } } }); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));

const rssOf = pid => new Promise(res => (process.platform === 'win32'
  ? execFile('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).PeakWorkingSet64`], (e, o) => res(e ? 0 : +o / 1048576))
  : execFile('ps', ['-o', 'rss=', '-p', String(pid)], (e, o) => res(e ? 0 : +o / 1024))));
const footprintOf = pid => new Promise(res => (process.platform !== 'darwin' ? res(null) : execFile('/usr/bin/footprint', ['-p', String(pid)], { maxBuffer: 1e7 }, (e, o) => { const v = [...String(o || '').matchAll(/phys_footprint(?:_peak)?:\s*([\d.]+)\s*(KB|MB|GB)/g)].map(m => +m[1] * { KB: 1 / 1024, MB: 1, GB: 1024 }[m[2]]); res(v.length ? Math.max(...v) : null); })));

/** Start the helper as the app does (js/core/understand-models.js start()), plus this case's flags. */
async function start(flags, ctx) {
  const port = await freePort();
  const args = ['-m', A.model, '--mmproj', A.mmproj, '--host', '127.0.0.1', '--port', String(port), '--no-webui', '--ctx-size', String(ctx || 8192), '--threads', String(Math.max(2, Math.floor(os.cpus().length / 2)))]
    .concat(A['app-flags'] === false || A.thinking ? [] : ['--reasoning', 'off', '--reasoning-budget', '0'], ['-lv', '4'], A.flags.split(/\s+/).filter(Boolean), flags || []);
  const t0 = Date.now(), p = spawn(A.server, args, { cwd: path.dirname(A.server), windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], env: ENV });
  current = p;
  const s = { p, port, args, log: '', gone: false, peak: 0, foot: 0 };
  p.stderr.on('data', b => { s.log += b; }); p.on('exit', () => { s.gone = true; });
  try { os.setPriority(p.pid, 10); } catch (e) { /* the usual priority */ }
  for (;;) {
    if (s.gone) throw new Error('the helper stopped: ' + s.log.slice(-600));
    const h = await call(port, 'GET', '/health').catch(() => null);
    if (h && h.status === 200) break;
    if (Date.now() - t0 > 300000) throw new Error('the helper took more than 5 minutes to start');
    await sleep(50);
  }
  s.loadMs = Date.now() - t0;
  s.timer = setInterval(async () => { s.peak = Math.max(s.peak, await rssOf(p.pid)); }, 500);
  return s;
}
async function stop(s) {
  clearInterval(s.timer);
  await new Promise(res => { if (s.gone) return res(); s.p.on('exit', res); s.p.kill('SIGTERM'); setTimeout(() => { try { s.p.kill('SIGKILL'); } catch (e) { /* gone */ } }, 4000).unref(); });
  current = null;
}
// helper log times are minutes.seconds.ms.us
const stamp = l => { const m = /^(\d+)\.(\d\d)\.(\d{3})\.(\d{3}) /.exec(l); return m ? (+m[1] * 60 + +m[2]) * 1000 + +m[3] + +m[4] / 1000 : null; };
function encodeMs(log) {
  let from = null, total = 0, seen = 0;
  for (const l of log.split('\n')) {
    if (/encoding mtmd batch/.test(l)) from = stamp(l);
    else if (from != null && /decoding (image|audio) batch|image decoded/.test(l)) { total += stamp(l) - from; from = null; seen++; }
  }
  return seen ? total : null;
}

/* ---------- one ask ---------- */
async function ask(s, c, clip) {
  const stills = stillsOf(clip, c.stills, c.width), body = bodyFor(c, clip, stills), mark = s.log.length, t0 = Date.now();
  const x = await call(s.port, 'POST', '/v1/chat/completions', body), wall = Date.now() - t0;
  if (x.status !== 200 || !x.json) return { clip: clip.id, error: `${x.status}: ${x.text.slice(0, 300)}`, wall, stills: stills.length };
  await sleep(5);
  const t = x.json.timings || {}, ch = x.json.choices[0], text = ch.message.content || '';
  let ok = true; if (c.answer !== 'text') { try { JSON.parse(text); } catch (e) { ok = false; } }
  return { clip: clip.id, stills: stills.length, times: stills.map(q => q.t), wall, promptMs: t.prompt_ms, answerMs: t.predicted_ms, promptN: t.prompt_n, cacheN: t.cache_n || 0, answerN: t.predicted_n, answerTps: t.predicted_per_second, encode: encodeMs(s.log.slice(mark)), finish: ch.finish_reason, thought: (ch.message.reasoning_content || '').length || undefined, ok, text };
}


module.exports = { A, fs, os, path, execFileSync, ENV, sleep, med, sum, r, need, readClips, still, stillsOf, bodyFor, call, lock, unlock, cleanup, footprintOf, start, stop, encodeMs, ask, L };
