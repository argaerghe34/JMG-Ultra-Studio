// Quick checks (US.models.decide): the decision model in the list; set questions sent only to the helper on this
// computer, one at a time, with one line per job in What was sent to AI and errors in plain words. A stand-in
// helper answers /v1/systemone: no model, no network beyond 127.0.0.1.
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), EventEmitter = require('events');
const { load, test, ROOT } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['time', 'audio', 'dsp', 'vision', 'ai', 'ai-helper', 'understand-models', 'understand', 'js/tools/10-selects-look.js', 'js/tools/10-selects.js']);
const M = US.models;
const D1 = 'd1-omni-2b';
const newJob = () => { const j = { id: US.uid('j'), title: 'A job', set() { return j; }, progress() { return j; }, busy() { return j; }, range() { return j; }, check() {}, log() {} }; return j; };

/**
 * The decision model “downloaded”: its entry with files of a few bytes, and a helper whose /v1/systemone is answer(body)
 * -> {status, json}. -> {asked: every body it was sent, args, undo()}
 */
function withModel(answer) {
  const man = JSON.parse(JSON.stringify(M.BUILTIN)); man.version = 50;
  for (const m of man.models) for (const f of m.files) f.bytes = 3;
  US.settings.set('understand.modelsDir', fs.mkdtempSync(path.join(os.tmpdir(), 'us-quick-')));
  US.settings.set('understand.catalogue', man);
  const put = id => { const m = M.get(id); fs.mkdirSync(M.modelDir(m), { recursive: true }); for (const f of m.files) fs.writeFileSync(path.join(M.modelDir(m), f.name), 'abc'); };
  put(D1);
  const rt = M.runtime.info(), exe = path.join(rt.dir, rt.build.exe); fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, '#!');
  US.settings.set('understand.decideModel', D1);
  const T = { asked: [], args: null, put }, start0 = M.start;
  M.start = (id, o) => start0(id, Object.assign({}, o, { spawn: (x, args) => {
    T.args = args;
    const p = new EventEmitter(), srv = http.createServer((q, rs) => {
      if (q.url === '/health') { rs.writeHead(200); return rs.end('{}'); }
      const c = []; q.on('data', b => c.push(b)); q.on('end', async () => { const body = JSON.parse(Buffer.concat(c).toString('utf8')); T.asked.push(Object.assign({ url: q.url }, body)); const r = await answer(body); if (r === 'hang') return; rs.writeHead(r.status || 200); rs.end(JSON.stringify(r.json || {})); });
    });
    srv.listen(+args[args.indexOf('--port') + 1], '127.0.0.1');
    p.pid = 0; p.stderr = new EventEmitter(); p.kill = () => { srv.close(); p.emit('exit'); };
    return p;
  } }));
  T.undo = () => { M.stop(); M.start = start0; for (const k of ['catalogue', 'modelsDir', 'decideModel', 'visionModel']) US.settings.set('understand.' + k, k === 'catalogue' ? null : ''); };
  return T;
}
const yes = p => body => ({ json: { answers: Object.fromEntries(Object.keys(body.questions).map(id => [id, { type: 'noul', noul: p }])), usage: { input_tokens: 100, output_tokens: 0 } } });
const YN = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['q' + i, { type: 'noul', instructions: 'Is it so? ' + i }]));

test('the decision model’s entry: quick checks only, runs in today’s helper, one batch big enough and one question at a time; the list’s version is as it was', () => {
  const m = M.BUILTIN.models.find(x => x.id === D1), vl = M.BUILTIN.models.find(x => x.id === 'lfm3-vl-2b');
  assert.deepStrictEqual([m.use, M.BUILTIN.version, m.licence, m.licenceNote], [['decide'], 2, vl.licence, vl.licenceNote]);
  assert.ok(m.needs <= 12359);
  assert.ok(m.files.every(f => f.url.includes('/7caa4b216831f7bc2db635f1a8e996c4b0e2d2d7/')), 'pinned to one commit');
  const a = M.startArgs(m, 1234, 8), v = k => a[a.indexOf(k) + 1];
  assert.deepStrictEqual([v('--host'), v('--ubatch-size'), v('--batch-size'), v('--parallel')], ['127.0.0.1', '4096', '4096', '1']);
  assert.strictEqual(M.recommended('decide').id, D1);
  assert.ok(M.recommended('vision').id !== D1 && M.recommended('listening').id !== D1);
});

test('asking: pictures and sound as data URLs to the helper on this computer; each question by itself (a newer helper would otherwise answer differently); more than sixteen files in turns, averaged', async () => {
  let n = 0;
  const T = withModel(b => { n++; return yes(b.files && b.files.length === 16 ? 1 : 0)(b); });
  try {
    const r = await M.decide({ stills: ['QUJD'], sounds: [{ data: 'REVG', mime: 'audio/wav' }], state: 'context', questions: YN(3), job: newJob() });
    assert.deepStrictEqual(T.asked.map(a => [a.url, Object.keys(a.questions).length, a.state, a.files]), [1, 1, 1].map(k => ['/v1/systemone', k, 'context', ['data:image/jpeg;base64,QUJD', 'data:audio/wav;base64,REVG']]));
    assert.strictEqual(Object.keys(r.answers).length, 3); assert.ok(r.ms >= 0);
    T.asked.length = 0;
    const many = await M.decide({ stills: Array(20).fill('QUJD'), questions: YN(1), job: newJob() });
    assert.deepStrictEqual([T.asked.map(a => a.files.length), many.answers.q0.noul], [[16, 4], 0.5]);
    assert.strictEqual(M.helper.holds.size, 0, 'let go of afterwards');
  } finally { T.undo(); }
});

test('only yes/no, one of a list and a score – what today’s helper knows; without a model chosen it says where to get one; nothing is asked', async () => {
  const T = withModel(yes(1));
  try {
    for (const q of [{ type: 'number', instructions: 'How many?' }, { type: 'choice', multiple: true, instructions: 'Which?', criteria: { a: null, b: null } }, { type: 'choice', instructions: 'Which?' }, { type: 'box', instructions: 'Where?' }]) await assert.rejects(M.decide({ stills: ['QUJD'], questions: { q } }), e => /can’t be asked as a quick check/.test(e.title));
    await assert.rejects(M.decide({ questions: {} }), e => e instanceof US.UserError);
    M.setJob('decide', '');
    assert.deepStrictEqual([M.decider(), M.jobs().decide, US.settings.get('understand.decideModel')], [null, '', 'off']);
    await assert.rejects(M.decide({ questions: YN(1) }), e => /no model for quick checks/.test(e.title) && /Settings/.test(e.action));
    assert.strictEqual(T.asked.length, 0);
    M.setJob('decide', D1); assert.strictEqual(M.decider().id, D1);
    // a model for looking is never asked
    T.put('lfm3-vl-2b');
    await assert.rejects(M.decide({ questions: YN(1), model: 'lfm3-vl-2b' }), e => /no model for quick checks/.test(e.title));
    // never another address than the helper's own
    const s = M.start; M.start = async () => 'http://example.com:80';
    try { await assert.rejects(M.decide({ questions: YN(1) }), e => /not the helper’s own address/.test(e.detail)); } finally { M.start = s; }
  } finally { T.undo(); }
});

test('what goes wrong is said plainly, and Stop ends a question that isn’t answered', async () => {
  let reply = { status: 501, json: { error: { message: 'not a decision model' } } };
  const T = withModel(() => reply);
  try {
    await assert.rejects(M.decide({ questions: YN(1) }), e => e instanceof US.UserError && /with the helper that’s here/.test(e.title) && /501/.test(e.detail) && !/501/.test(e.title + e.action));
    reply = { status: 400, json: { error: { message: 'too long' } } };
    await assert.rejects(M.decide({ questions: YN(1) }), e => /couldn’t take that question/.test(e.title) && /too long/.test(e.detail));
    reply = { json: { answers: {} } };
    await assert.rejects(M.decide({ questions: YN(1) }), e => /no proper answer/.test(e.title));
    reply = 'hang';
    const job = newJob(); let stop = false; job.check = () => { if (stop) throw new US.UserError('CANCELLED'); };
    setTimeout(() => { stop = true; }, 700);
    await assert.rejects(M.decide({ questions: YN(1), job }), e => e.code === 'CANCELLED');
    assert.strictEqual(M.helper.holds.size, 0);
  } finally { T.undo(); }
});

test('with the list of what was sent switched off, quick checks work as usual and nothing is written', async () => {
  const T = withModel(yes(1)), before = US.ai.sent.list().length; US.settings.set('ai.sentLog', false);
  try {
    assert.strictEqual((await M.decide({ questions: YN(1), job: newJob() })).answers.q0.noul, 1);
    assert.deepStrictEqual([T.asked.length, US.ai.sent.list().length - before, !!US.understand.plan().quick], [1, 0, true]);
  } finally { US.settings.set('ai.sentLog', true); T.undo(); }
});

test('What was sent to AI: one line per job, however many questions it asks, with no picture or sound in it', async () => {
  const T = withModel(yes(1)), S = US.ai.sent, before = S.list().length;
  try {
    const job = newJob();
    for (let i = 0; i < 5; i++) await M.decide({ stills: ['QUJDREVG'], questions: YN(1), job, feature: 'Selects – usability' });
    await M.decide({ stills: ['QUJDREVG'], questions: YN(1), job: newJob(), feature: 'Selects – usability' });
    await new Promise(r => setTimeout(r, 2100));
    const got = S.list().slice(0, S.list().length - before);
    assert.deepStrictEqual(got.map(e => [e.provider, e.feature, e.ok, e.requests, e.tokensIn, e.usd]), [['local', 'Selects – usability', true, 1, 100, 0], ['local', 'Selects – usability', true, 5, 500, 0]]);
    const text = S.text(got[1]);
    assert.ok(/Is it so/.test(text) && /1 still at a time/.test(text) && !/QUJDREVG/.test(text));
  } finally { T.undo(); }
});

test('the pickers: quick checks has its own – Off, or the model; it is never offered for looking or listening; deleting it switches quick checks off', () => {
  const T = withModel(yes(1));
  try {
    const P = M.pickers(M.inventoryFrom({ chosen: M.jobs() }));
    assert.deepStrictEqual([P.decide.value, P.decide.options.map(o => o.label)], [D1, ['Off', 'd1-Omni 2B – from Ultra Studio']]);
    assert.ok(!P.look.options.some(o => /d1/.test(o.label)) && !P.listen.options.some(o => /d1/.test(o.label)));
    assert.ok(P.text.options.some(o => o.disabled && /quick checks only/.test(o.label)));
    M.remove(D1);
    assert.deepStrictEqual([US.settings.get('understand.decideModel'), M.jobs().decide], ['', '']);
    assert.ok(/download a model/.test(M.pickers(M.inventoryFrom({ chosen: M.jobs() })).decide.options[0].label));
  } finally { T.undo(); }
});

/* ---------- quick listening ---------- */
const U = US.understand, P = U._pure;
const pick = (top, p = 0.9) => body => ({ json: { answers: { q: { type: 'choice', choice: top, probabilities: Object.assign(Object.fromEntries(Object.keys(body.questions.q.criteria).map(k => [k, 0.01])), { [top]: p }) } } } });
const loud = secs => { const d = new Float32Array(16000 * secs); for (let i = 0; i < d.length; i++) d[i] = 0.2 * Math.sin(i * 0.05) * Math.sin(i * 0.0007); return d; };
const clipOf = name => { const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'us-qc-')), name); fs.writeFileSync(p, 'x' + Math.random()); return { path: p, name, duration: 20 }; };
function listening(data) {
  const ctx = US.ctx, sound = U.routes.sound; US.ctx = { project: { name: 'Quick ' + Math.random(), path: '/p/quick' + Math.random() + '.prproj' } }; U.reset();
  U.routes.sound = async () => ({ data, sr: 16000, duration: data.length / 16000, how: 'ffmpeg' });
  US.settings.set('understand.quickHearing', {});
  return () => { US.ctx = ctx; U.routes.sound = sound; US.settings.set('understand.quickHearing', {}); };
}

test('an answer about a piece of sound: it counts only when it is the likeliest and sure enough; talk and look-alikes never do; the same sound in pieces side by side is one', () => {
  const at = { start: 5, end: 10 }, q = p => P.quickSound({ probabilities: p }, at, 'd1');
  assert.deepStrictEqual(q({ laughter: 0.6, talk: 0.3 }), { type: 'laughter', start: 5, end: 10, text: '', conf: 0.6, by: 'd1', quick: true });
  assert.strictEqual(q({ laughter: P.HEAR.sounds.laughter.least - 0.01, talk: 0.2 }), null, 'not sure enough');
  assert.strictEqual(q({ laughter: 0.45, talk: 0.5 }), null, 'talk is likelier');
  for (const k of ['talk', 'silence', 'tone', 'knock', 'breath', 'animal', 'constructor']) assert.strictEqual(q({ [k]: 0.99 }), null, k);
  assert.deepStrictEqual([q({ cough: 0.8 }).type, q({ cough: 0.8 }).text], ['other', 'coughing']);
  assert.strictEqual(P.quickSound(null, at, 'd1'), null);
  const s = (type, start, conf) => ({ type, text: '', start, end: start + 5, conf });
  assert.deepStrictEqual(P.joinSame([s('laughter', 0, 0.5), s('laughter', 5, 0.7), s('applause', 10, 0.6), s('laughter', 15, 0.6)]).map(x => [x.type, x.start, x.end, x.conf]), [['laughter', 0, 10, 0.7], ['applause', 10, 15, 0.6], ['laughter', 15, 20, 0.6]]);
});

test('quick listening beside the built-in listener: five-second pieces, quiet ones not asked about, joined into the record; done once; silence and tones first', async () => {
  const data = loud(20); data.fill(0, 16000 * 10, 16000 * 15);
  let n = 0;
  const T = withModel(b => { n++; return pick(n <= 3 ? 'silence' : 'laughter')(b); }), undo = listening(data), it = clipOf('A.mp4'), job = newJob();
  try {
    const before = U.needs(null);
    assert.strictEqual(before.quick, true);
    const r = await U.analyse(it, { job });
    assert.strictEqual(T.asked.length, 3 + 6, 'three made-up sounds once, then three pieces, each laugh asked backwards too: the silent one isn’t asked about');
    assert.ok(T.asked.every(a => a.files.length === 1 && /^data:audio\/wav;base64,/.test(a.files[0]) && Object.keys(a.questions).length === 1));
    assert.deepStrictEqual(r.rec.sounds.filter(s => s.quick).map(s => [s.type, s.start, s.end, s.by]), [['laughter', 0, 10, 'd1-Omni 2B'], ['laughter', 15, 20, 'd1-Omni 2B']]);
    assert.ok(r.did.quick && r.rec.quick.done && r.rec.listening.done && !U.needs(U.peek(it.path)).quick);
    await U.analyse(it, { job }); assert.strictEqual(T.asked.length, 9, 'not again');
    // switched off: what was heard stays, nothing is waiting
    M.setJob('decide', ''); assert.ok(!U.needs(null).quick && U.peek(it.path).sounds.some(s => s.quick));
  } finally { undo(); T.undo(); }
});

test('quick listening stops between pieces and carries on where it stopped; a listening model’s own word doesn’t lose what quick listening heard', async () => {
  let n = 0;
  const T = withModel(b => { n++; return pick(n <= 3 ? 'tone' : 'applause')(b); }), undo = listening(loud(20)), it = clipOf('B.mp4');
  try {
    let left = 2;   // before the clip, then before the second piece (the first is always done)
    const a = await U.analyse(it, { only: ['quick'], keepGoing: () => left-- > 0 });
    assert.deepStrictEqual([a.more, a.did.quick, a.rec.quick.next, a.rec.sounds.filter(s => s.quick).map(s => [s.start, s.end])], [true, false, 2, [[0, 10]]]);
    const b = await U.analyse(it, { only: ['quick'] });
    assert.deepStrictEqual([b.did.quick, T.asked.length, b.rec.sounds.filter(s => s.quick).map(s => [s.start, s.end])], [true, 3 + 4, [[0, 20]]]);
    const listen = U.routes.listen; U.routes.listen = async () => ({ sounds: [{ from: 1, to: 3, type: 'music', what: 'a piano' }], tone: '' });
    try {
      const c = await U.analyse(it, { only: ['listenModel'], plan: Object.assign(U.plan(), { listenModel: { kind: 'helper', id: 'x@1', label: 'X', chunkSec: 30, max: 20 } }) });
      assert.deepStrictEqual(c.rec.sounds.filter(s => s.by !== 'built-in').map(s => s.type).sort(), ['applause', 'music']);
    } finally { U.routes.listen = listen; }
  } finally { undo(); T.undo(); }
});

test('a model that names a sound in silence or a tone isn’t listened to; a record from before quick listening still reads, and only that is done', async () => {
  const T = withModel(pick('laughter')), undo = listening(loud(20)), it = clipOf('C.mp4');
  try {
    const old = { v: 1, duration: 20, name: 'C.mp4', shots: [], events: [], sounds: [{ type: 'music', start: 0, end: 9, text: '', conf: 0.7, by: 'built-in' }], listening: { done: true, by: 'builtin' }, listenModel: { done: true, by: 'gemma@1', label: 'Gemma' }, tone: 'calm' };
    US.cache.set('understand', P.keyOf(it.path), old);
    assert.deepStrictEqual(U.needs(U.peek(it.path)), { vision: false, listening: false, listenModel: false, quick: true });
    const r = await U.analyse(it, {});
    assert.strictEqual(T.asked.length, 6, 'only the made-up sounds, each both ways');
    assert.ok(r.rec.quick.cant && !r.rec.sounds.some(s => s.quick) && r.rec.tone === 'calm' && r.rec.sounds.length === 1);
    assert.strictEqual(U.needs(U.peek(it.path)).quick, false, 'not tried again and again');
    assert.ok(/laughter/.test(US.settings.get('understand.quickHearing')[D1 + '@1'].detail));
  } finally { undo(); T.undo(); }
});

test('laughter and crying have to be heard backwards too – the model goes by the words otherwise; other sounds are asked once', async () => {
  const ans = p => ({ probabilities: p }), keep = U.routes.quick, seen = []; let next = [];
  U.routes.quick = async (Pl, q, wav) => { seen.push(wav); return next.shift(); };
  const Pl = { quick: { id: 'd@1', label: 'D' } }, x = loud(5), piece = { start: 10, end: 15 };
  try {
    x[0] = 0.9;
    next = [ans({ laughter: 0.75, talk: 0.2 }), ans({ laughter: 0.1, talk: 0.8 })]; assert.strictEqual(await P.quickPiece(Pl, x, 16000, piece, {}), null, 'a funny sentence read flatly');
    const back = Buffer.from(seen[1], 'base64'), fwd = Buffer.from(seen[0], 'base64'); assert.ok(back.length === fwd.length && back.readInt16LE(back.length - 2) === fwd.readInt16LE(44), 'the same sound, backwards');
    next = [ans({ laughter: 0.6, talk: 0.2 }), ans({ laughter: 0.3, talk: 0.5 })]; assert.deepStrictEqual((({ type, start, conf }) => [type, start, conf])(await P.quickPiece(Pl, x, 16000, piece, {})), ['laughter', 10, 0.6]);
    seen.length = 0; next = [ans({ applause: 0.6, talk: 0.2 })]; assert.strictEqual((await P.quickPiece(Pl, x, 16000, piece, {})).type, 'applause'); assert.strictEqual(seen.length, 1);
  } finally { U.routes.quick = keep; }
});

/* ---------- Selects ---------- */
test('Selects: the decision model’s answer in today’s shape – sure of a fault: unusable; unsure: maybe; “in the way” never spoils a shot; four out of five at most', () => {
  const L = US.selectsLook._pure, F = p => L.tidy(L.fromDecision({ probabilities: Object.assign({ none: 0, blurred: 0, dark: 0, bright: 0, shaky: 0, blocked: 0 }, p) }));
  assert.deepStrictEqual(F({ none: 0.9, blocked: 0.1 }), { usable: 'yes', score: 4, problems: [], good: ['sharp', 'well exposed'], note: '' });
  assert.deepStrictEqual(F({ dark: 0.9, none: 0.05 }), { usable: 'no', score: 1, problems: ['too dark'], good: [], note: '' });
  assert.deepStrictEqual([F({ blurred: 0.55, shaky: 0.4 }).usable, F({ blurred: 0.4, none: 0.3 }).usable, F({ blocked: 0.95 }).usable], ['no', 'maybe', 'maybe']);
  assert.deepStrictEqual(F({ none: 0.7, dark: 0.3 }).good, ['sharp']);
  assert.strictEqual(L.tidy(L.fromDecision(null)), null, 'no answer: nothing kept');
  assert.ok(Object.values(L.QUICK.faults).every(f => US.selectsLook.PROBLEMS.includes(f.problem)));
});

test('Selects uses the model for quick checks when one is chosen – one small question a select, no written answer asked for – and the looking model otherwise', async () => {
  const L = US.selectsLook, SEL = US.selects;
  const T = withModel(b => ({ json: { answers: { fault: { type: 'choice', choice: 'dark', probabilities: { none: 0.02, blurred: 0.02, dark: 0.94, bright: 0, shaky: 0.01, blocked: 0.01 } } } } }));
  T.put('lfm3-vl-2b'); US.settings.set('understand.visionModel', 'lfm3-vl-2b');
  const grab = US.footage, widths = [], p = clipOf('S.mp4').path;
  US.footage = { grab: async (it, times, o) => { widths.push(o.width); return { stills: times.map(t => ({ t, data: 'SU1H', w: 384, h: 216 })) }; } };
  SEL.state.clips = [{ item: { id: 'i', path: p, name: 'S.mp4', duration: 30 }, data: { samples: [] } }];
  const s = { key: 'k', clipId: 'i', clipName: 'S.mp4', start: 2, end: 10, dur: 8, score: 90, tier: 'BEST', reasons: [], flags: {}, issues: [] };
  SEL.state.result = { selects: [s], rejected: [], stats: {} }; SEL.state.forced = [];
  try {
    assert.deepStrictEqual([L.local().kind, L.local().label], ['decide', 'd1-Omni 2B']);
    const r = await L.check(newJob(), { list: [s] });
    assert.deepStrictEqual([r.counts, widths, T.asked.length, T.asked[0].files.length, Object.keys(T.asked[0].questions)], [{ yes: 0, maybe: 0, no: 1 }, [384], 1, 3, ['fault']]);
    assert.ok(/nothing left this computer/.test(r.summary));
    assert.deepStrictEqual(L.adjustResult({ selects: [s], rejected: [], stats: {} }).rejected.map(x => x.why), ['Unusable to d1-Omni 2B: too dark']);
    M.setJob('decide', '');
    assert.deepStrictEqual([L.local().kind, L.local().label], ['helper', 'LFM3-VL 2B']);
  } finally { US.footage = grab; L.forget([p]); T.undo(); }
});
