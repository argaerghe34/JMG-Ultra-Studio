// Does an audio model really hear HOW something is said? Plain Node, no packages. See README.md for the commands.
//   node bench.js --helper <llama-server> --model <gguf> --mmproj <gguf> --name gemma-e2b [--api chat|systemone]
//        [--set <folder of make-set.js>] [--cremad <folder>] [--esc50 <folder>] [--arms short,app,…] [--only energy,pace]
//        [--limit 4] [--flags "--ctx-size 8192 …"] [--url http://127.0.0.1:8080] [--work <folder for raw answers>]
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const W = require('./wav'), M = require('./measure'), A = require('./asks'), S = require('./score'), { Server, post, APP_FLAGS, SYSTEMONE_FLAGS } = require('./server');
const ROOT = path.join(__dirname, '..', '..', '..', '..');
const ARMS = {
  short: 'one short question, closed list, one letter back; no transcript', 'short-text': 'the same with the transcript line', bundle: 'all the questions at once, JSON back; no transcript',
  app: 'the app’s own two steps (what is said? then the big delivery prompt with the transcript)', 'app-blind': 'the app’s big prompt with the words left out', listen: 'the app’s “what would a transcript miss” prompt',
  numbers: 'short, plus the measured numbers in words', 'numbers-only': 'the measured numbers in words and no sound', pair: 'which of these two? (each pair asked both ways round)',
  delivery: 'short, “how well is it said” 1–5', lengths: 'the made interview through the app’s own code in pieces of 5, 10 and 30 s', 'lengths-short': 'the same lines, one short question each, inside pieces of 5, 10 and 30 s',
  reuse: 'three short questions about one clip in a row (the sound is read once)', measures: 'no model: the measured numbers, and the built-in listener'
};
const o = { api: 'chat', name: 'model', arms: Object.keys(ARMS).join(','), work: path.join(os.tmpdir(), 'jmg-audio-bench') };
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i].replace(/^--/, '');
  if (k === 'help') { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 4).join('\n') + '\n' + Object.entries(ARMS).map(([a, d]) => `  ${a.padEnd(14)} ${d}`).join('\n')); process.exit(0); }
  o[k] = process.argv[++i];
}
const HOME = os.homedir(), home = p => p && path.resolve(p.replace(/^~/, HOME));
const arms = o.arms.split(','), only = o.only ? o.only.split(',') : null, one = o.api === 'systemone', LET = A.LETTERS;
const srv = new Server({ url: o.url, helper: home(o.helper), model: home(o.model), mmproj: home(o.mmproj), flags: o.flags ? o.flags.split(/\s+/).filter(Boolean) : one ? SYSTEMONE_FLAGS : APP_FLAGS });

/* ---------- the clips ---------- */
const items = []; let interview = null; const setDir = home(o.set);
if (setDir) { const j = JSON.parse(fs.readFileSync(path.join(setDir, 'set.json'), 'utf8')); for (const i of j.items) items.push(Object.assign(i, { path: path.join(setDir, i.file) })); interview = Object.assign(j.interview, { path: path.join(setDir, j.interview.file) }); }
const fromName = { ANG: 'anger', DIS: 'disgust', FEA: 'fear', HAP: 'happy', NEU: 'neutral', SAD: 'sad' }, escName = JSON.parse(fs.readFileSync(path.join(__dirname, 'samples.json'), 'utf8')).files.reduce((m, f) => { if (f.class != null) m[f.class] = f.label; return m; }, {});
if (o.cremad) for (const f of fs.readdirSync(home(o.cremad)).sort()) {
  const m = /^(\d+)_([A-Z]+)_([A-Z]{3})_([A-Z]{2})\.wav$/.exec(f); if (!m) continue;
  const b = { file: f, path: path.join(home(o.cremad), f), text: m[2] === 'IEO' ? 'It’s eleven o’clock.' : '', group: m[1], level: m[4] };
  items.push(Object.assign({ id: 'emo-' + f, q: 'emotion', truth: fromName[m[3]] }, b));
  if (m[4] === 'LO' || m[4] === 'HI') items.push(Object.assign({ id: 'aro-' + f, q: 'arousal', truth: m[4] === 'LO' ? 'calm' : 'strong', emotion: m[3] }, b));
}
if (o.esc50) for (const f of fs.readdirSync(home(o.esc50)).sort()) { const m = /^(\d)-.*-(\d+)\.wav$/.exec(f); if (m && escName[m[2]]) items.push({ id: 'esc-' + f, q: 'event', truth: escName[m[2]], file: f, path: path.join(home(o.esc50), f), text: '', group: 'fold' + m[1] }); }
let use = items.filter(i => !only || only.includes(i.q));
if (o.limit) { const c = {}; use = use.filter(i => { const k = i.q + i.truth; c[k] = (c[k] || 0) + 1; return c[k] <= +o.limit; }); }
const snd = new Map();
const sound = i => { if (!snd.has(i.path)) { const x = W.readWav(i.path); snd.set(i.path, { x, sec: x.length / W.SR, b64: W.wavBytes(x).toString('base64'), m: M.measure(x) }); } return snd.get(i.path); };

/* ---------- asking ---------- */
let lastPrompt = 0;
const wavPart = b64 => ({ type: 'input_audio', input_audio: { data: b64, format: 'wav' } }), url64 = b64 => 'data:audio/wav;base64,' + b64;
// thinking off, as the app does it: Gemma 4 and the LFM3 models can otherwise come back with an empty answer
const quiet = { reasoning_effort: 'none', chat_template_kwargs: { enable_thinking: false } };
async function chat(system, content, extra) {
  const u = await srv.ready();
  const r = await post(u + '/v1/chat/completions', Object.assign({ model: 'local', messages: [{ role: 'system', content: system }, { role: 'user', content }], temperature: 0, stream: false, cache_prompt: false }, quiet, extra));
  lastPrompt = (r.usage || {}).prompt_tokens || 0; return r.choices[0];
}
let noNull = false;
async function systemone(body) {
  const u = await srv.ready(); if (body.state == null && noNull) body.state = 'A recording.';
  try { return await post(u + '/v1/systemone', body); }
  catch (e) { if (e.status === 400 && body.state == null && /state/i.test(e.message)) { noNull = true; body.state = 'A recording.'; return post(u + '/v1/systemone', body); } throw e; }
}
/** One question with a closed list about some clips -> {pred, lp: {option: log-probability}, ms}. before: words put ahead of the question. */
async function choose(b64s, ask, options, { before = '', cache = false } = {}) {
  const keys = Object.keys(options); await srv.ready(); const t0 = Date.now();
  if (one) {
    const body = { state: before || null, questions: { q: { type: 'choice', instructions: ask, criteria: options } } }; if (b64s.length) body.files = b64s.map(url64);
    const r = await systemone(body), p = r.answers.q.probabilities, lp = {}; for (const k of keys) lp[k] = Math.log(Math.max(1e-9, p[k] || 0));
    lastPrompt = (r.usage || {}).input_tokens || 0; return { pred: r.answers.q.choice, lp, ms: Date.now() - t0 };
  }
  const content = b64s.length > 1 ? b64s.flatMap((b, i) => [{ type: 'text', text: `Recording ${i + 1}:` }, wavPart(b)]) : b64s.map(wavPart);
  content.push({ type: 'text', text: (before ? before + '\n' : '') + A.lettered(ask, options) });
  const c = await chat(A.SYSTEM, content, { max_tokens: 6, logprobs: true, top_logprobs: 20, cache_prompt: cache }), ms = Date.now() - t0;
  const text = (c.message.content || '').trim(), steps = (c.logprobs && c.logprobs.content) || [], bare = t => String(t).replace(/[\s*()"'.▁]/g, '');
  const step = steps.find(s => bare(s.token).length === 1 && LET.slice(0, keys.length).includes(bare(s.token)));
  let lp = null;
  if (step) { const sum = {}, low = Math.min(...step.top_logprobs.map(t => t.logprob)); for (const t of step.top_logprobs) { const b = bare(t.token); if (b.length === 1) sum[b] = (sum[b] || 0) + Math.exp(t.logprob); } lp = {}; keys.forEach((k, i) => { lp[k] = sum[LET[i]] ? Math.log(sum[LET[i]]) : low - 1; }); }
  const m = /^[\s*("']*([A-P])\b/.exec(text), pred = m ? keys[LET.indexOf(m[1])] : lp ? keys.reduce((a, k) => (lp[k] > lp[a] ? k : a), keys[0]) : A.inWords(text, options);
  return { pred: pred == null ? null : pred, lp, ms, raw: m ? undefined : text.slice(0, 80) };
}
/** A request as the app builds it ({system, user: [text, {media}], schema, maxTokens}) -> the JSON answer, sent as US.ai.localAt sends it. */
async function appAsk(req) {
  const content = req.user.map(b => (typeof b === 'string' ? { type: 'text', text: b } : wavPart(b.media.data)));
  const c = await chat(req.system + '\n\nReply with JSON only, matching this JSON Schema:\n' + JSON.stringify(req.schema), content, { max_tokens: req.maxTokens, response_format: { type: 'json_schema', json_schema: { name: 'answer', schema: req.schema, strict: false } } });
  return JSON.parse(String(c.message.content).replace(/^<think>[\s\S]*?<\/think>\s*/, '').replace(/^```(json)?|```$/g, ''));
}
let US = null;
const app = () => { if (!US) { const h = process.env.HOME; US = require(path.join(ROOT, 'dev', 'tests', 'harness')).load(['time', 'audio', 'dsp', 'vision', 'transcript', 'ai', 'understand-models', 'understand', 'delivery']); process.env.HOME = h; US.delivery.routes.listen = (P, req) => appAsk(req); } return US; };

/* ---------- what an answer of the app's prompts means for a question ---------- */
function fromApp(q, e) {
  const n = (e.notes || []).join(' '), v = e.energy || '';
  if (q === 'match' || q === 'sound') return e.unheard ? 'no' : 'yes';
  if (e.unheard) return '(not heard)';
  if (q === 'energy' || q === 'conflict') return v;
  if (q === 'loudness') return { low: 'quiet', medium: 'normal', high: 'loud' }[v] || v;
  if (q === 'arousal') return { low: 'calm', high: 'strong' }[v] || v;
  if (q === 'hesitation') return /hesit|stumbl|false start|paus|falter|unsure/.test(n) ? 'hesitant' : 'fluent';
  if (q === 'intonation') return /flat|monoton/.test(n) ? 'flat' : 'lively';
  if (q === 'start') return e.in === false ? 'cut' : 'clean';
  if (q === 'end') return /trail|fad/.test(n) ? 'trails off' : e.out === false ? 'cut off' : 'finished';
  if (q === 'whisper') return /whisper/.test(n) ? 'whispered' : 'spoken';
  return null;
}
const HEAR = { laughing: /laugh|giggl/, clapping: /applau|clap/, 'crying baby': /cry|baby|infant/, breathing: /breath|snor/, coughing: /cough/, footsteps: /footstep|walking|steps/, wind: /wind/, rain: /rain|water/, engine: /engine|motor|traffic|vehicle/, siren: /siren|alarm/, 'door knock': /knock|door/, dog: /dog|bark/ };
const FEEL = { anger: /ang(er|ry)|irrit|furious|annoy|frustrat/, disgust: /disgust|contempt/, fear: /fear|afraid|scared|anxi|nervous|panick/, happy: /happ|joy|cheer|excit|amus|bright|enthus/, sad: /sad|tear|sorrow|grie|melanch|depress/ };
function fromListen(q, r) {
  const all = r.sounds.map(s => s.type + ' ' + s.text).join(' ').toLowerCase(), tone = (r.tone || '').toLowerCase();
  if (q === 'background' || q === 'sound') return /music|singing/.test(all) ? 'music' : /applau|cheer|clap/.test(all) ? 'applause' : q === 'sound' && /tone|beep|hum|buzz/.test(all) ? 'tone' : q === 'sound' ? (tone ? 'speech' : 'silence') : /noise|wind|traffic|crowd|hiss|static/.test(all) ? 'noise' : 'none';
  if (/^applause/.test(q)) return /applau|cheer|clap/.test(all) ? 'yes' : 'no';
  if (q === 'event') return Object.keys(HEAR).find(k => HEAR[k].test(all)) || '(other)';
  return Object.keys(FEEL).find(k => FEEL[k].test(tone)) || 'neutral';
}
const APPQ = ['energy', 'conflict', 'loudness', 'hesitation', 'intonation', 'start', 'end', 'whisper', 'match', 'sound', 'arousal'], LISTENQ = ['background', 'sound', 'applause5', 'applause10', 'applause30', 'event', 'emotion'];

/* ---------- the arms ---------- */
const rows = [], rawFile = path.join(home(o.work), o.name + '.jsonl');
const keep = row => { rows.push(row); fs.appendFileSync(rawFile, JSON.stringify(row) + '\n'); return row; };
let asked = 0, broken = 0;
async function ask(arm, i, q, truth, sec, f, more = {}) {
  let r; if (arm !== 'built-in listener') { await srv.ready(); srv.pinned = true; }
  try { r = await f(); }
  catch (e) { if (/did not start|ECONN|socket hang up/.test(e.message)) throw e; r = { pred: null, error: e.message.slice(0, 200) }; if (++broken <= 3) console.error(`  ${arm} ${i.id}: ${r.error}`); if (broken >= 12 && broken > asked * 0.8) throw new Error('nearly every question fails: ' + r.error); }
  finally { srv.pinned = false; }
  asked++; return keep(Object.assign({ arm, id: i.id, q, truth, group: i.group, sec: Math.round(sec * 100) / 100, prompt: lastPrompt }, more, r));
}
const Pl = { kind: 'helper', id: 'bench', label: 'bench', model: { id: 'bench' }, langs: { hebrew: true, yiddish: true } }, IV = { n: 1, name: 'interview' };
const SPEECHQ = ['energy', 'loudness', 'pace', 'intonation', 'hesitation', 'start', 'end', 'background', 'speakers', 'language', 'whisper', 'sound'];
const run = {
  async short(i, arm = 'short') {
    const q = A.Q[i.q], s = sound(i); let before = '';
    if (arm === 'short-text') { if (!i.text || q.needsText) return; before = `The transcript of this recording, made by a machine: “${i.text}”`; }
    if (arm === 'numbers' || arm === 'numbers-only') before = M.describe(s.m);
    if (arm === 'numbers-only' && ['match', 'language', 'event', 'sound', 'stress', 'speakers'].includes(i.q)) return;
    await ask(arm, i, i.q, i.truth, s.sec, () => choose(arm === 'numbers-only' ? [] : [s.b64], q.ask.replace('{text}', i.text), q.options, { before }), i.how ? { how: i.how } : {});
  },
  'short-text': i => run.short(i, 'short-text'), numbers: i => run.short(i, 'numbers'), 'numbers-only': i => run.short(i, 'numbers-only'),
  async bundle(i) {
    const names = ['emotion', 'arousal'].includes(i.q) ? ['emotion', 'arousal', 'pace', 'loudness'] : i.q === 'event' ? ['event'] : SPEECHQ, key = { conflict: 'energy', 'pace-he': 'pace' }[i.q] || i.q, s = sound(i);
    if (!names.includes(key)) return;
    await ask('bundle', i, i.q, i.truth, s.sec, async () => {
      await srv.ready(); const t0 = Date.now();
      if (one) {
        const questions = {}; for (const n of names) questions[n] = { type: 'choice', instructions: A.Q[n].ask, criteria: A.Q[n].options };
        const r = await systemone({ state: null, files: [url64(s.b64)], questions }), lp = {}; for (const [k, p] of Object.entries(r.answers[key].probabilities)) lp[k] = Math.log(Math.max(1e-9, p));
        return { pred: r.answers[key].choice, lp, ms: Date.now() - t0 };
      }
      const schema = { type: 'object', additionalProperties: false, required: names, properties: {} }; for (const n of names) schema.properties[n] = { type: 'string', enum: Object.keys(A.Q[n].options) };
      const text = 'Answer these questions about how the recording sounds:\n' + names.map(n => `"${n}": ${A.Q[n].ask} ${Object.entries(A.Q[n].options).map(([k, d]) => `“${k}” = ${d}`).join('; ')}`).join('\n');
      const r = await appAsk({ system: 'You listen carefully to a recording and answer questions about how it SOUNDS. Answer from what you hear, not from what the words mean.', user: [{ media: { data: s.b64 } }, text], schema, maxTokens: 400 });
      return { pred: r[key], all: r, ms: Date.now() - t0 };
    });
  },
  async app(i, arm = 'app') {
    if (one || !APPQ.includes(i.q) || (arm === 'app-blind' && ['match', 'sound'].includes(i.q))) return;
    const D = app().delivery, s = sound(i), piece = { start: 0, end: s.sec, lines: [{ id: 'L1', start: 0, end: s.sec, speaker: 'A', text: arm === 'app' ? i.text : '(words not given)' }] };
    await ask(arm, i, i.q, i.q === 'sound' ? (i.truth === 'speech' ? 'yes' : 'no') : i.truth, s.sec, async () => {
      await srv.ready(); const t0 = Date.now();
      const e = (arm === 'app' ? await D.listenPiece(Pl, IV, piece, s.x, W.SR) : D._pure.tidy(await appAsk(D._pure.request(IV, piece, s.b64, s.b64.length, Pl.langs)), piece)).lines.L1;
      if (!e) throw new Error('no answer for the line');
      return { pred: fromApp(i.q, e), score: e.score, notes: e.notes, energy: e.energy, unheard: e.unheard, in: e.in, out: e.out, ms: Date.now() - t0 };
    });
  },
  'app-blind': i => run.app(i, 'app-blind'),
  async listen(i) {
    if (one || !LISTENQ.includes(i.q)) return; const Un = app().understand._pure, s = sound(i), c = { start: 0, end: s.sec };
    await ask('listen', i, i.q, i.truth, s.sec, async () => { await srv.ready(); const t0 = Date.now(), r = Un.tidyListen(await appAsk(Un.listenRequest({ name: 'clip' }, c, s.b64, s.b64.length)), c, 'm'); return { pred: fromListen(i.q, r), sounds: r.sounds.map(x => `${x.type}: ${x.text}`), tone: r.tone, ms: Date.now() - t0 }; });
  },
  async delivery(i) {
    if (!['energy', 'hesitation', 'start', 'end', 'intonation', 'arousal'].includes(i.q)) return; const s = sound(i);
    await ask('delivery', i, i.q, i.truth, s.sec, async () => {
      const r = await choose([s.b64], A.DELIVERY.ask, A.DELIVERY.options), p = Object.entries(r.lp || {}).map(([k, v]) => [+k, Math.exp(v)]), t = p.reduce((a, [, v]) => a + v, 0);
      return { score: +r.pred, mean: t ? p.reduce((a, [k, v]) => a + k * v, 0) / t : +r.pred, pred: null, ms: r.ms };
    });
  }
};
async function pairs() {
  for (const [q, P] of Object.entries(A.PAIRS)) {
    if (only && !only.includes(q)) continue; const by = {}, emo = q === 'emotion';
    // same voice, and the same sentence where the set has it; conflict: lively words said dully against dull words said with energy
    for (const i of items.filter(x => x.q === q && x.level !== 'MD')) { const k = i.group + (q === 'conflict' ? '' : '|' + i.text) + (emo ? i.truth : ''); (by[k] = by[k] || {})[emo ? i.level : i.truth] = i; }
    let list = Object.values(by).filter(p => p[P.more] && p[P.less]); if (o.limit) list = list.slice(0, +o.limit);
    for (const p of list) for (const first of [true, false]) { const a = p[first ? P.more : P.less], b = p[first ? P.less : P.more]; await ask('pair', a, q, first ? 'first' : 'second', sound(a).sec + sound(b).sec, () => choose([sound(a).b64, sound(b).b64], P.ask, { first: 'the first recording', second: 'the second recording' }), { with: b.id }); }
  }
}
const KIND = { energy: { plain: 'medium', low: 'low', high: 'high' }, hesitation: { plain: 'fluent', hesitant: 'hesitant', low: 'fluent', high: 'fluent' } };
async function lengths(short) {
  if (!interview || (one && !short)) return; const D = app().delivery, x = W.readWav(interview.path);
  for (const chunk of [5, 10, 30]) for (const p of D._pure.pieces(interview.lines, interview.seconds, { chunk })) {
    const data = x.subarray(Math.floor(p.start * W.SR), Math.floor(p.end * W.SR)), sec = p.end - p.start, id = `${chunk}s@${p.start}`;
    if (!short) {
      let lines = null; await ask('lengths', { id, group: 'iv' }, 'a piece of ' + chunk + ' s', null, sec, async () => { await srv.ready(); const t0 = Date.now(); lines = (await D.listenPiece(Pl, IV, p, data, W.SR)).lines; return { pred: null, ms: Date.now() - t0, lines: p.lines.length }; });
      for (const l of lines ? p.lines : []) {
        const e = lines[l.id] || { unheard: '(no answer)' }, add = (q, truth, pred) => truth && keep({ arm: 'lengths', id: id + l.id, q: `${q}@${chunk}s`, truth, pred, group: 'iv', sec: l.end - l.start, score: q === 'spoken' ? e.score : undefined, notes: q === 'spoken' ? e.notes : undefined, unheard: e.unheard, kind: l.kind });
        add('spoken', l.kind === 'not spoken' ? 'no' : 'yes', e.unheard ? 'no' : 'yes'); add('energy', KIND.energy[l.kind], fromApp('energy', e)); add('hesitation', KIND.hesitation[l.kind], fromApp('hesitation', e));
      }
    } else for (const l of p.lines) for (const q of ['energy', 'hesitation']) {
      const truth = KIND[q][l.kind]; if (!truth) continue; const b64 = W.wavBytes(data).toString('base64'), a = Math.max(0, l.start - p.start).toFixed(1), b = Math.min(sec, l.end - p.start).toFixed(1);
      await ask('lengths-short', { id: id + l.id, group: 'iv' }, `${q}@${chunk}s`, truth, sec, () => choose([b64], (p.lines.length > 1 ? `Judge only the part from ${a} to ${b} seconds. ` : '') + A.Q[q].ask, A.Q[q].options), { kind: l.kind });
    }
  }
}
async function reuse() { for (const i of items.filter(x => x.q === 'pace').slice(0, 10)) { let n = 0; for (const q of ['pace', 'energy', 'hesitation']) await ask('reuse', i, 'question ' + (++n), null, sound(i).sec, async () => ({ pred: null, ms: (await choose([sound(i).b64], A.Q[q].ask, A.Q[q].options, { cache: true })).ms })); } }
async function measures() {
  const dsp = app().dsp;
  for (const i of use) {
    if (!['background', 'sound', 'applause5', 'applause10', 'applause30', 'event'].includes(i.q)) continue; const s = sound(i);
    await ask('built-in listener', i, i.q, i.truth, s.sec, async () => {
      const t0 = Date.now(), ev = await dsp.soundEvents(s.x, W.SR), T = new Set(ev.events.map(e => e.type)), clap = T.has('applause');
      const pred = /^applause/.test(i.q) ? (clap ? 'yes' : 'no') : i.q === 'event' ? (clap ? 'clapping' : T.has('wind') ? 'wind' : '(other)') : T.has('music') ? 'music' : clap ? 'applause' : i.q === 'sound' ? (T.has('silence') ? 'silence' : ev.speech ? 'speech' : '(other)') : T.has('noise') || T.has('wind') ? 'noise' : 'none';
      return { pred, ms: Date.now() - t0 };
    });
  }
}
/** Learned on the other voices, tried on one never seen: the numbers alone, the model's own probabilities alone, and both. */
function learned() {
  const out = {}, by = {}, lpOf = {}; for (const i of use) (by[i.q] = by[i.q] || []).push(i);
  for (const r of rows) if (r.arm === 'short' && r.lp) (lpOf[r.q] = lpOf[r.q] || new Map()).set(r.id, r.lp);
  for (const [q, l] of Object.entries(by)) {
    const k = new Set(l.map(i => i.truth)).size; if (k < 2 || new Set(l.map(i => i.group)).size < 3 || q === 'match') continue;
    const rs = l.map(i => ({ truth: i.truth, group: i.group })), num = l.map(i => M.KEYS.map(f => sound(i).m[f])), P = lpOf[q], bal = xs => S.pc(S.balanced(S.unseen(rs, xs)));
    out[q] = { n: l.length, chance: S.pc(1 / k), numbers: bal(num) };
    if (P && l.every(i => P.has(i.id))) { const lp = l.map(i => Object.values(P.get(i.id))); out[q].model = bal(lp); out[q].both = bal(num.map((v, n) => v.concat(lp[n]))); }
  }
  return out;
}
function scoreTable() {
  const out = {};
  for (const a of ['app', 'app-blind', 'delivery', 'lengths']) {
    const l = rows.filter(r => r.arm === a && r.score), c = {}, by = {}, n = {}; if (!l.length) continue;
    for (const r of l) { c[r.score] = (c[r.score] || 0) + 1; const k = r.q + ': ' + (r.kind || r.truth); (by[k] = by[k] || []).push(a === 'delivery' ? r.mean : r.score); for (const w of r.notes || []) n[w] = (n[w] || 0) + 1; }
    out[a] = { given: c, average: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(S.mean(v) * 100) / 100])), notes: Object.fromEntries(Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 12)) };
  }
  return out;
}

(async () => {
  if (!items.length) throw new Error('nothing to listen to: give --set, --cremad or --esc50');
  const special = { pair: pairs, lengths: () => lengths(false), 'lengths-short': () => lengths(true), reuse, measures };
  for (const a of arms) if (!run[a] && !special[a]) throw new Error('no such arm: ' + a);
  fs.mkdirSync(path.dirname(rawFile), { recursive: true }); fs.writeFileSync(rawFile, '');
  const t0 = Date.now(), stopped = {};
  if (arms.some(a => a !== 'measures')) { await choose([sound(items[0]).b64], A.Q.energy.ask, A.Q.energy.options); console.error(`${o.name}: ready in ${srv.loads[0] || 0} ms, ${srv.proc ? srv.memory() : '?'} MB`); }   // the first answer warms up and isn't counted
  for (const a of arms) { const n = rows.length, t = Date.now(); try { if (special[a]) await special[a](); else for (const i of use) await run[a](i); } catch (e) { if (/did not start/.test(e.message)) throw e; stopped[a] = e.message.slice(0, 300); console.error(`  ${a} STOPPED: ${e.message}`); broken = 0; await srv.stop(); } console.error(`  ${a}: ${rows.length - n} answers in ${Math.round((Date.now() - t) / 1000)} s`); }
  const mem = srv.proc ? srv.memory() : null; await srv.stop();
  const table = {};
  for (const a of Array.from(new Set(rows.map(r => r.arm)))) { table[a] = {}; for (const q of Array.from(new Set(rows.filter(r => r.arm === a).map(r => r.q)))) {
    const l = rows.filter(r => r.arm === a && r.q === q), timed = l.filter(r => r.ms), t = table[a][q] = l[0].truth == null || a === 'delivery' ? { n: l.length, failed: l.filter(r => r.error).length } : S.summary(l);
    if (timed.length) { t.ms = Math.round(S.mean(timed.map(r => r.ms))); t.timesRealTime = Math.round(S.mean(timed.map(r => r.sec)) / S.mean(timed.map(r => r.ms)) * 10000) / 10; t.secPerMinute = Math.round(600 / t.timesRealTime) / 10; } else delete t.ms;
  } }
  const res = { name: o.name, at: new Date().toISOString().slice(0, 16), model: o.model ? path.basename(o.model) : null, helper: o.helper ? path.basename(path.dirname(home(o.helper))) : null, api: o.api, flags: srv.o.flags.join(' '), loadMs: srv.loads[0] || null, memoryMB: mem, minutes: Math.round((Date.now() - t0) / 6000) / 10, clips: use.length, stopped, table, learned: learned(), scores: scoreTable() };
  const out = home(o.out) || path.join(__dirname, 'results', o.name + '.json'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(res, null, 1) + '\n');
  const p = (x, n) => String(x == null ? '–' : x).padStart(n);
  for (const [a, qs] of Object.entries(table)) { console.log(`\n${a} – ${ARMS[a] || ''}`); for (const [q, s] of Object.entries(qs)) console.log('  ' + q.padEnd(16) + (s.bal == null ? `n ${s.n}` : `n ${p(s.n, 3)}  chance ${p(s.chance, 5)}  right ${p(s.acc, 5)}  balanced ${p(s.bal, 5)}  levelled ${p(s.levelled, 5)}  auc ${p(s.auc, 4)}  favourite ${s.favourite}`) + (s.failed ? `  FAILED ${s.failed}` : '') + (s.ms ? `  ${s.ms} ms  ${s.timesRealTime}x` : '')); }
  console.log('\nlearned on other voices (balanced %): numbers alone / model alone / both'); for (const [q, l] of Object.entries(res.learned)) console.log(`  ${q.padEnd(16)} chance ${l.chance}  ${l.numbers} / ${p(l.model, 1)} / ${p(l.both, 1)}`);
  console.log('\nscores: ' + JSON.stringify(res.scores, null, 1)); console.log(`\nraw answers: ${rawFile}\nsummary: ${out}`);
})().catch(async e => { console.error(String(e.stack || e)); await srv.stop(); process.exit(1); });
