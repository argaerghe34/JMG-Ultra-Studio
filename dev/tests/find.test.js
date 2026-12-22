// Finding shots by meaning (US.find): when to take stills and sound; the model's numbers checked, cut, kept as bytes and
// compared; moments, “nothing close” and joining with word results; the rows kept per media file on this computer only,
// built in slices and again when the file changes; questions remembered; words first in US.understand.search, Selects
// and Ask's footage search; and nothing at all unless the model is here and chosen. No model: a stand-in gives the numbers.
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { load, test, ROOT } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['time', 'audio', 'dsp', 'vision', 'transcript', 'ai', 'ai-helper', 'understand-models', 'understand', 'find', 'js/tools/14-footage.js', 'js/tools/01-overnight.js', 'js/tools/10-selects.js', 'js/tools/99-understand.js']);
const F = US.find, P = F._pure, U = US.understand, M = US.models;
const CTX0 = US.ctx;
const tmp = name => { const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'us-find-')), name); fs.writeFileSync(p, 'x' + Math.random()); return p; };
const job = { set() { return job; }, progress() { return job; }, busy() { return job; }, range() { return job; }, check() {}, log() {} };
// a made-up world of four things, each its own direction; a row is mostly one of them
const THINGS = ['bus', 'cat', 'clap', 'sea'];
const row = (what, sure = 1) => { const v = new Array(P.FULL).fill(0); v[P.DIM - 1] = Math.sqrt(1 - sure * sure); const i = THINGS.indexOf(what); if (i >= 0) v[i] = sure; else v[P.DIM - 1] = 1; return v; };
/** The model on this computer, as if downloaded and chosen; asking it goes to `answer` (what a still, a sound or a question is of). */
function world({ chosen = true, stillOf = () => 'bus', soundOf = null, ask = null } = {}) {
  const f = (role, name, body) => ({ role, name, url: 'https://huggingface.co/x/y/resolve/main/' + name, bytes: Buffer.byteLength(body), sha256: crypto.createHash('sha256').update(body).digest('hex'), body });
  const files = [f('model', 'e.gguf', 'model-bytes'), f('mmproj', 'mmproj-e.gguf', 'proj')];
  const man = { version: 5, runtime: { id: 'llama-server', version: 't1', builds: { [M.platformKey()]: { name: 'h.tar.gz', url: 'https://github.com/x/h.tar.gz', bytes: 3, sha256: 'a'.repeat(64), exe: 'bin/llama-server' } } },
    models: [{ id: 'finder', name: 'Finder', use: ['find'], version: '1', licence: 'MIT', source: 'https://huggingface.co/x/y', memory: 'little', serve: { ctx: 4096, ubatch: 4096, embeddings: true }, what: 'test', files: files.map(({ body, ...x }) => x) }] };
  US.settings.set('understand.modelsDir', fs.mkdtempSync(path.join(os.tmpdir(), 'us-models-'))); US.settings.set('understand.catalogue', man);
  const m = M.get('finder'); fs.mkdirSync(M.modelDir(m), { recursive: true }); for (const x of files) fs.writeFileSync(path.join(M.modelDir(m), x.name), x.body);
  const exe = path.join(M.runtime.info().dir, 'bin', 'llama-server'); fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, '#!');
  US.settings.set('understand.findModel', chosen ? 'finder' : '');
  const keep = Object.assign({}, F.routes), keepStart = M.start, calls = { start: 0, stills: 0, sounds: 0, questions: [] };
  M.start = async () => { calls.start++; return 'http://127.0.0.1:1'; };
  F.routes.prove = async () => {};
  F.routes.grab = async (item, times) => ({ stills: times.map(t => ({ t, data: 'still:' + stillOf(item, t) })) });
  F.routes.sound = async item => { if (!soundOf) throw new Error('Output file does not contain any stream'); const sr = 1000, a = new Float32Array(sr * item.duration); for (let i = 0; i < a.length; i++) a[i] = soundOf(item, i / sr) === 'silence' ? 0 : THINGS.indexOf(soundOf(item, i / sr)) * 0.1 + 0.1; return { data: a, sr, duration: item.duration }; };
  F.routes.embed = async (url, input, o) => {
    assert.ok(o && (o.record || (o.record === null && !US.ai.sent.on())), 'every request has its line in What was sent to AI'); if (o.count) o.count(100);
    if (typeof input === 'string') { const q = input.replace('task: search result | query: ', ''); assert.notStrictEqual(q, input, 'a question carries the model’s prefix'); calls.questions.push(q); if (ask) await ask(q); return P.tidy(row(THINGS.find(t => q.includes(t)), 0.9)); }
    const b = input.content[0];
    if (b.image_url) { calls.stills++; return P.tidy(row(b.image_url.url.split('still:')[1])); }
    calls.sounds++; const wav = Buffer.from(b.input_audio.data, 'base64'); return P.tidy(row(THINGS[Math.round((wav.readInt16LE(44 + 200) / 32767 - 0.1) * 10)]));
  };
  US.ctx = { project: { name: 'Find film', path: '/p/Find film.prproj' } }; U.reset();
  return { calls, undo() { Object.assign(F.routes, keep); M.start = keepStart; for (const k of ['modelsDir', 'findModel']) US.settings.set('understand.' + k, ''); US.settings.set('understand.catalogue', null); U.reset(); US.ctx = CTX0; } };
}

test('when to look and listen: closer together in a short clip than in a long interview; sound in five-second pieces', () => {
  assert.deepStrictEqual([P.seeTimes(0), P.seeTimes(1), P.seeTimes(6)], [[0], [0.5], [1, 3, 5]]);
  assert.deepStrictEqual([P.seeTimes(120).length, P.seeTimes(600).length, P.seeTimes(3600).length], [60, 150, 450]);
  assert.ok(P.seeTimes(3599).every(t => t > 0 && t < 3599));
  assert.deepStrictEqual([P.hearStarts(12), P.hearStarts(11), P.hearStarts(1), P.hearStarts(0)], [[0, 5, 10], [0, 5], [0], []]);
});

test('the model’s numbers: too few, not numbers or all nought is refused; kept as bytes they compare as they did before', () => {
  for (const v of [null, [1, 2], new Array(P.FULL).fill(0), row('bus').map((x, i) => (i === 700 ? NaN : x)), row('bus').map((x, i) => (i === 3 ? null : x))]) assert.throws(() => P.tidy(v), e => /can’t be used/.test(e.title));
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const rows = Array.from({ length: 50 }, () => P.tidy(Array.from({ length: P.FULL }, rnd))), q = P.tidy(Array.from({ length: P.FULL }, rnd));
  assert.ok(Math.abs(rows[0].reduce((s, x) => s + x * x, 0) - 1) < 1e-5, 'length 1 after the cut');
  const kept = P.unpack(P.pack(rows.map(P.toBytes)), 50), got = P.compare(kept, q);
  rows.forEach((r, i) => { let s = 0; for (let k = 0; k < P.DIM; k++) s += r[k] * q[k]; assert.ok(Math.abs(s - got[i]) < 0.01, `row ${i}: ${s} against ${got[i]}`); });
  assert.strictEqual(P.unpack(P.pack([P.toBytes(q)]), 2), null, 'rows missing: not used');
  assert.strictEqual(P.unpack('', 0).n, 0);
});

test('moments: neighbours become one, a gap makes two, less alike than the limit is nothing; other alphabets have their own limit', () => {
  const spans = [[0, 2], [2, 4], [4, 6], [6, 8], [20, 22]];
  assert.deepStrictEqual(P.moments([0.8, 0.9, 0.1, 0.8, 0.8], spans, 0.7), [{ start: 0, end: 4, alike: 0.9 }, { start: 6, end: 8, alike: 0.8 }, { start: 20, end: 22, alike: 0.8 }]);
  assert.deepStrictEqual(P.moments([0.6, 0.6, 0.6, 0.6, 0.6], spans, 0.7), []);
  assert.strictEqual(P.limitFor('a red bus', 'see'), P.LIMIT.see.latin); assert.strictEqual(P.limitFor('un café', 'see'), P.LIMIT.see.latin);
  assert.strictEqual(P.limitFor('אוטובוס אדום', 'see'), P.LIMIT.see.other); assert.strictEqual(P.limitFor('123', 'hear'), P.LIMIT.hear.latin);
});

test('joining: places are added up, never scores; every word result stays above what only the meaning found', () => {
  const at = (p, s, kind, x) => Object.assign({ path: p, start: s, end: s + 2, kind }, x);
  const both = P.byPlace([[at('a', 0, 'looks'), at('b', 0, 'looks')], [at('b', 1, 'sounds'), at('c', 0, 'sounds')]]);
  assert.deepStrictEqual(both.map(x => [x.path, !!x.both]), [['b', true], ['a', false], ['c', false]]);
  const words = [at('w', 0, 'shot', { score: 1 }), at('x', 0, 'shot', { score: 0.5 }), at('b', 0, 'shot', { score: 0.5 })];
  const j = F.join(words, both.map(x => Object.assign(x, { score: 0.49 })), 10);
  assert.deepStrictEqual(j.map(x => x.path), ['w', 'b', 'x', 'a', 'c'], 'of two equal word results the one the picture agrees with leads; nothing twice');
  assert.strictEqual(F.join(words, both, 2).length, 2);
  assert.deepStrictEqual(words.map(x => x.path), ['w', 'x', 'b'], 'the list given isn’t changed');
});

test('asking the helper: the shape it wants, only at 127.0.0.1, and a refusal or nonsense is said plainly', async () => {
  let answer = { status: 200, body: JSON.stringify({ data: [{ embedding: row('cat') }] }) }; const seen = [], rec = { record: {} };
  const s = await new Promise(res => { const x = http.createServer((q, rs) => { let b = ''; q.on('data', c => { b += c; }); q.on('end', () => { seen.push([q.method, q.url, JSON.parse(b)]); rs.writeHead(answer.status); rs.end(answer.body); }); }); x.listen(0, '127.0.0.1', () => res(x)); });
  const url = `http://127.0.0.1:${s.address().port}`;
  try {
    const v = await P.post(url, 'x', rec); assert.ok(v.length === P.DIM && v[1] === 1); let read = null; await P.post(url, 'x', { record: null, count: t => { read = t; } }); assert.strictEqual(read, 0, 'with the list switched off it still asks');
    assert.deepStrictEqual(seen[0], ['POST', '/v1/embeddings', { input: ['x'], encoding_format: 'float' }]);
    answer = { status: 400, body: '{"error":"no"}' }; await assert.rejects(() => P.post(url, 'x', rec), e => /can’t be used/.test(e.title) && /400/.test(e.detail));
    answer = { status: 200, body: '{"data":[{"embedding":[1,2,3]}]}' }; await assert.rejects(() => P.post(url, 'x', rec), e => /expected 768/.test(e.detail));
    const n = seen.length;
    for (const u of ['http://example.com:1', 'nonsense']) await assert.rejects(() => P.post(u, 'x', rec), e => /refused/.test(e.detail), u);
    await assert.rejects(() => P.post(url, 'x'), e => /refused: no line/.test(e.detail));
    assert.strictEqual(seen.length, n);
  } finally { s.close(); }
  await assert.rejects(() => P.post(url, 'x', rec), e => /didn’t answer/.test(e.title));
});

test('building: per media file, in slices that carry on, once; again when the file changes; never in the project’s own file; nothing without the model', async () => {
  const W = world({ stillOf: (it, t) => (t < 10 ? 'bus' : 'cat'), soundOf: (it, t) => (t < 5 ? 'silence' : t < 10 ? 'clap' : 'sea') }), item = { path: tmp('A.mp4'), name: 'A.mp4', duration: 40 };
  try {
    assert.ok(F.needs(item.path));
    let n = 0; const r = await F.build(item, { keepGoing: () => n++ < 1 });
    assert.deepStrictEqual([r.more, r.did, W.calls.stills], [true, 8, 8], 'stopped after one batch');
    F.reset(); assert.ok(F.needs(item.path) && P.read(item.path).see.n === 8, 'what was worked out is on disk');
    await F.build(item);
    assert.deepStrictEqual([W.calls.stills, W.calls.sounds, F.needs(item.path)], [20, 7, false], 'only the rest; the silent piece isn’t asked about');
    const rec = US.cache.get('find', P.keyOf(item.path));
    assert.deepStrictEqual([rec.by, rec.dim, rec.see.t.length, rec.hear.s, Buffer.from(rec.see.q, 'base64').length], ['finder@1', 256, 20, [5, 10, 15, 20, 25, 30, 35], 20 * 256]);
    assert.ok(!Object.keys(U._pure).some(k => k === 'find') && !JSON.stringify(US.projectStore(US.ctx.project.path).get('understand.index') || {}).includes('find'));
    // the file changes: it is built again
    fs.writeFileSync(item.path, 'another picture altogether'); assert.ok(F.needs(item.path) && !P.read(item.path));
    // damaged on disk: built again, not trusted
    await F.build(item); const k = P.keyOf(item.path), broken = US.cache.get('find', k); broken.see.q = broken.see.q.slice(0, 40); US.cache.set('find', k, broken); F.reset(); assert.ok(F.needs(item.path));
    // words only: nothing is asked of any model
    M.setJob('find', ''); const before = W.calls.start; assert.ok(!F.on() && !F.needs(item.path) && !(await F.slice([item], () => true)) && (await F.build(item)).did === 0); assert.strictEqual(W.calls.start, before);
    assert.strictEqual((await F.search('bus', { paths: [item.path] })).state, 'off');
  } finally { W.undo(); }
});

test('What was sent to AI: one line for a run of building – the background’s, or a job’s own – with its totals kept up to date; each question its own; with the list off it works and writes nothing', async () => {
  const W = world({}), clip = n => ({ path: tmp(n), name: n, duration: 10 }), S = US.ai.sent;
  US.ctx = { project: { name: 'Lines', path: '/p/Lines' + Math.random() + '.prproj' } };
  try {
    const A = clip('A.mp4'), items = [A, clip('B.mp4')];
    await F.slice(items, () => true); await F.slice(items, () => true);
    let l = S.list(); assert.deepStrictEqual(l.map(x => [x.feature, x.ok, x.requests, x.clips, x.tokensIn, x.job]), [['Finding shots', true, 10, 2, 1000, null]], 'two clips in the background: one line');
    const one = Object.assign({}, job, { id: 'j1', title: 'Run now' });
    await F.buildAll([clip('C.mp4'), clip('D.mp4'), clip('E.mp4')], one); await F.buildAll([clip('F.mp4')], Object.assign({}, job, { id: 'j2', title: 'Overnight' }));
    l = S.list(); assert.deepStrictEqual(l.map(x => [x.job && x.job.id, x.requests, x.clips]), [['j2', 5, 1], ['j1', 15, 3], [null, 10, 2]]);
    await F.search('a bus', { paths: [A.path] }); await F.search('a cat', { paths: [A.path] }); await F.search('a bus', { paths: [A.path] });
    assert.strictEqual(S.list().length, 5, 'a question asked again isn’t asked of the model');
    // a failure is said on the same line, and the next clip that works clears it
    const embed = F.routes.embed, bad = clip('G.mp4'); F.routes.embed = async () => { throw new Error('broken'); };
    await assert.rejects(() => F.build(bad)); assert.deepStrictEqual(S.list().filter(x => !x.job && x.requests).map(x => [x.ok, x.error]), [[false, 'broken']]);
    F.routes.embed = embed; await F.build(bad); assert.deepStrictEqual(S.list().filter(x => !x.job && x.requests).map(x => [x.ok, x.error, x.clips]), [[true, '', 3]]);
    // the list switched off by the editor
    const n = S.list().length, h = clip('H.mp4'), raw = JSON.stringify(S.list()); US.settings.set('ai.sentLog', false);
    await F.build(h); assert.ok(F.on() && !F.needs(h.path)); assert.strictEqual((await F.search('that bus', { paths: [h.path] })).state, 'found'); assert.deepStrictEqual([S.list().length, JSON.stringify(S.list())], [n, raw]);
  } finally { US.settings.set('ai.sentLog', true); W.undo(); }
});

test('before its first clip here the model must tell a red picture from a green one – else it isn’t used', async () => {
  const W = world({}), item = { path: tmp('A.mp4'), name: 'A.mp4', duration: 10 }, embed = F.routes.embed; let sees = false, n = 0;
  try {
    F.routes.prove = P.prove; US.settings.set('understand.findProved', '');
    const pics = []; F.routes.embed = async (url, input, o) => { n++; if (typeof input === 'string') return P.tidy(row(/red/.test(input) ? 'bus' : 'sea')); const u = input.content[0].image_url && input.content[0].image_url.url; if (!/still:/.test(u)) { if (!pics.includes(u)) pics.push(u); return P.tidy(row(sees && pics.indexOf(u) === 1 ? 'sea' : 'bus')); } return embed(url, input, o); };
    await assert.rejects(() => F.build(item), e => /doesn’t work properly on this computer/.test(e.title)); assert.ok(F.needs(item.path));
    sees = true; await F.build(item); assert.ok(!F.needs(item.path)); n = 0;
    await F.build({ path: tmp('B.mp4'), name: 'B.mp4', duration: 10 }); assert.strictEqual(n, 5, 'asked once, not for every clip');
  } finally { US.settings.set('understand.findProved', ''); W.undo(); }
});

test('a clip that can’t be read here: noted, not tried over and over; Overnight prep tries it once more; Stop and a failure keep what is done', async () => {
  const W = world({}), item = { path: tmp('B.mov'), name: 'B.mov', duration: 20 };
  try {
    const grab = F.routes.grab, sound = F.routes.sound;
    F.routes.grab = async () => ({ stills: [], why: 'needs a copy' }); F.routes.sound = async () => { throw new Error('NOT_FROM_FILES'); };
    await F.build(item); assert.deepStrictEqual([F.needs(item.path), F.needs(item.path, undefined, true)], [false, true]);
    F.routes.grab = grab; F.routes.sound = sound;
    const out = await F.buildAll([item], job); assert.deepStrictEqual([out.done, W.calls.stills, F.needs(item.path, undefined, true)], [1, 10, false]);
    // the model fails half-way
    const c = { path: tmp('C.mp4'), name: 'C.mp4', duration: 40 }, embed = F.routes.embed; let n = 0;
    F.routes.embed = async (...a) => { if (++n > 10) throw new US.UserError('AI_FAILED', { title: 'gone' }); return embed(...a); };
    await assert.rejects(() => F.build(c), e => e.title === 'gone'); assert.strictEqual(P.read(c.path).see.n, 8, 'the first batch is kept');
    F.routes.embed = embed; await F.build(c); assert.strictEqual(P.read(c.path).see.n, 20);
    assert.ok(!F.needs('/not/here.mp4'), 'offline: nothing to do');
  } finally { W.undo(); }
});

test('searching: the moment, by picture or sound; “nothing close”; not built yet; the last questions are remembered, also after a restart', async () => {
  const W = world({ stillOf: (it, t) => (it.name === 'A.mp4' && t > 10 ? 'bus' : 'cat'), soundOf: it => (it.name === 'B.mp4' ? 'clap' : 'sea') });
  const a = { path: tmp('A.mp4'), name: 'A.mp4', duration: 20 }, b = { path: tmp('B.mp4'), name: 'B.mp4', duration: 10 }, paths = [a.path, b.path];
  try {
    assert.strictEqual((await F.search('a bus', { paths })).state, 'empty'); assert.strictEqual(W.calls.start, 0, 'no model started for nothing');
    await F.build(a); await F.build(b);
    const r = await F.search('A  Bus', { paths });
    assert.deepStrictEqual(r.hits.map(h => [h.name, h.start, h.end, h.kind, h.meaning]), [['A.mp4', 10, 20, 'looks', true]]);
    assert.ok(/^Looks like “A {2}Bus”/.test(r.hits[0].text) && r.hits[0].score < 0.5);
    const c = await F.search('people clapping', { paths }); assert.deepStrictEqual(c.hits.map(h => [h.name, h.start, h.end, h.kind]), [['B.mp4', 0, 10, 'sounds']]);
    const none = await F.search('an elephant', { paths }); assert.deepStrictEqual([none.state, none.hits], ['nothing', []]);
    const asked = W.calls.questions.length; await F.search('a bus', { paths }); assert.strictEqual(W.calls.questions.length, asked, 'the same question isn’t worked out twice');
    F.reset(); assert.ok(F.knows('a bus')); assert.strictEqual((await F.search('a bus', { paths })).hits.length, 1); assert.strictEqual(W.calls.questions.length, asked);
    for (let i = 0; i < P.KEEP_Q + 5; i++) await F.search('question ' + i, { paths });
    assert.ok(!F.knows('question 0') && F.knows('question ' + (P.KEEP_Q + 4)));
  } finally { W.undo(); }
});

test('US.understand.search: words at once and first, then what looks alike; a slow or failing model never costs the words', async () => {
  let hold = null; const W = world({ stillOf: () => 'bus', ask: () => hold });
  const a = { path: tmp('A.mp4'), name: 'A.mp4', duration: 10 }, b = { path: tmp('B.mp4'), name: 'B.mp4', duration: 10 }, paths = [a.path, b.path];
  try {
    US.cache.set('understand', U._pure.keyOf(b.path), { v: 1, path: b.path, name: 'B.mp4', duration: 10, shots: [{ start: 0, end: 10, text: 'A red bus.', shot: 'wide', setting: '', people: '', tags: [] }], events: [], sounds: [] });
    await F.build(a); await F.build(b);
    let first = null, release; hold = new Promise(r => { release = r; });
    const p = U.search('bus', { paths, onWords: w => { first = w; } });
    assert.deepStrictEqual(first.map(x => x.name), ['B.mp4'], 'the words are there before the model is even asked'); release();
    const r = await p; assert.deepStrictEqual([r.meaning, r.map(x => [x.name, x.kind])], ['found', [['B.mp4', 'shot'], ['A.mp4', 'looks']]]);
    hold = new Promise(() => {}); const late = await U.search('red bus', { paths, waitMs: 20 }); assert.deepStrictEqual([late.meaning, late.length], ['late', 1]);
    hold = null; F.routes.embed = async () => { throw new Error('broken'); }; const bad = await U.search('that bus', { paths }); assert.deepStrictEqual([bad.meaning, bad.map(x => x.name)], ['failed', ['B.mp4']]);
    // the action says which is which
    const act = US.actions.list ? US.actions.list().find(x => x.id === 'understand.search') : null; if (act) assert.ok(/a likeness, not a certainty/.test(act.describe));
  } finally { W.undo(); }
});

test('the quiet queue builds it last, a big job waits for Overnight prep, and Run now does it after everything else', async () => {
  const W = world({}), items = [{ id: '1', path: tmp('A.mp4'), name: 'A.mp4', duration: 10 }], calm = U.calm, keepSound = U.routes.sound;
  const os0 = os.loadavg; os.loadavg = () => [0, 0, 0];
  try {
    U.routes.sound = async () => { throw new Error('no audio stream'); };
    const q = () => { U.queue.items = items; U.queue.listed = true; U.queue.project = US.ctx.project.path; };
    q(); assert.ok(calm({ job: null, cpu: 0, lag: 0, load1: 0, battery: null }).ok);
    assert.ok(await U.tick()); assert.ok(U.peek(items[0].path).listening.done && F.needs(items[0].path), 'listening first');
    assert.ok(/works for 0 of 1 clip/.test(F.note(items)));
    assert.ok(await U.tick()); assert.ok(!F.needs(items[0].path), 'then this'); assert.strictEqual(await U.tick(), false); assert.strictEqual(F.note(items), '');
    const long = [{ path: tmp('L.mp4'), name: 'L.mp4', duration: 200000 }]; US.settings.set('understand.findSpeed', { still: 0.25, piece: 0.15 }); assert.strictEqual(await F.slice(long, () => true), false); assert.ok(/waits for Overnight prep/.test(F.note(long)));
    items.push({ id: '2', path: tmp('B.mp4'), name: 'B.mp4', duration: 10 }); q();
    const r = await U.runAll(job); assert.ok(/1 clip can now be found by what it looks like/.test(r.summary), r.summary);
  } finally { os.loadavg = os0; U.routes.sound = keepSound; W.undo(); }
});

test('the model in Settings: its own picker, “Words only” or the model; how the helper starts for it; deleting it goes back to words', () => {
  const W = world({ chosen: false });
  try {
    const inv = M.inventoryFrom({ chosen: M.jobs() }), P1 = M.pickers(inv);
    assert.deepStrictEqual([P1.find.value, P1.find.options.map(o => o.label)], ['', ['Words only – no model', 'Words, then Finder – from Ultra Studio']]);
    assert.ok(!P1.look.options.concat(P1.listen.options).some(o => /Finder/.test(o.label)) && P1.text.options.some(o => o.disabled && /Finder .*finds shots only/.test(o.label)), 'never offered for looking or listening');
    M.setJob('find', 'finder'); assert.deepStrictEqual([M.jobs().find, M.pickers(inv).find.value, F.on()], ['finder', 'finder', true]);
    const a = M.startArgs(M.get('finder'), 5); assert.ok(a.includes('--embeddings') && a[a.indexOf('--ubatch-size') + 1] === '4096' && a[a.indexOf('--host') + 1] === '127.0.0.1');
    M.remove('finder'); assert.deepStrictEqual([M.jobs().find, US.settings.get('understand.findModel')], ['', '']);
    const real = M.BUILTIN.models.find(m => m.id === 'embeddinggemma-2'); assert.ok(real.serve.embeddings && real.use.join() === 'find' && M.BUILTIN.version === 2);
    assert.ok(!M.startArgs(M.BUILTIN.models[0], 5).includes('--embeddings'));
    assert.ok(/'find'/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')), 'index.html loads js/core/find.js');
  } finally { W.undo(); }
});

test('Selects and Ask’s footage search add what looks alike under the word matches – also clips nobody has described', async () => {
  const W = world({ stillOf: it => (it.name === 'A.mp4' ? 'bus' : 'cat') }), S = US.selects, keep = S.state.clips;
  const a = { path: tmp('A.mp4'), name: 'A.mp4', duration: 10 }, b = { path: tmp('B.mp4'), name: 'B.mp4', duration: 10 };
  try {
    await F.build(a); await F.build(b);
    S.state.clips = [{ item: { id: 'a', path: a.path } }, { item: { id: 'b', path: b.path } }];
    const sel = [{ clipId: 'a', start: 0, end: 3 }, { clipId: 'a', start: 50, end: 60 }, { clipId: 'b', start: 0, end: 3 }], hits = (await F.search('a bus', { paths: [a.path, b.path] })).hits;
    assert.deepStrictEqual(S.meaningSelects(sel, hits).map(x => [sel.indexOf(x.select), x.hit.kind]), [[0, 'looks']]);
    assert.deepStrictEqual(S.meaningSelects(sel, hits, [sel[0]]), [], 'not again when the words found it');
    const rows = [{ item: b, look: { description: 'A bus stop.', shot: 'wide', tags: [] } }, { item: a, look: null }], r = await US.footage.findSmart(rows, 'bus');
    assert.deepStrictEqual([r.state, r.rows.map(x => x.item.name), r.like.has(rows[1]), r.like.has(rows[0])], ['found', ['B.mp4', 'A.mp4'], true, false]);
    M.setJob('find', ''); const w = await US.footage.findSmart(rows, 'bus'); assert.deepStrictEqual([w.state, w.rows.length], ['off', 1]);
  } finally { S.state.clips = keep; W.undo(); }
});

test('the Selects search box in jsdom: words at once, look-alikes added under them, what is typed meanwhile stays, “nothing close” is said', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'find-ui.js')], { encoding: 'utf8', timeout: 120000 });
  let o; try { o = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch (e) { throw new Error('find-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  assert.deepStrictEqual(o.errors, []);
  assert.deepStrictEqual([o.atOnce.length, /^A\.mp4/.test(o.atOnce[0]), o.waiting, o.asked], [1, true, true, [['bus', ['/f/A.mp4', '/f/B.mp4']]]]);
  assert.deepStrictEqual([o.added.length, /^B\.mp4 · 0:20/.test(o.added[1]), o.pill, o.typed, o.stillWaiting], [2, true, ['Looks like it'], 'something else', false], JSON.stringify(o.added));
  assert.deepStrictEqual([o.noWords, o.nothing, o.onlyLike.titles.length, o.onlyLike.empty], [[], true, 1, false]);
});
