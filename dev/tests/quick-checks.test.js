// Quick checks (US.models.decide): the decision model in the list; set questions sent only to the helper on this
// computer, sixteen at a time, with one line per job in What was sent to AI and errors in plain words. A stand-in
// helper answers /v1/systemone: no model, no network beyond 127.0.0.1.
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), EventEmitter = require('events');
const { load, test, ROOT } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['time', 'audio', 'dsp', 'vision', 'ai', 'understand-models', 'understand', 'js/tools/10-selects-look.js', 'js/tools/10-selects.js']);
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

test('asking: pictures and sound as data URLs to the helper on this computer; more than sixteen questions in turns; more than sixteen files averaged', async () => {
  let n = 0;
  const T = withModel(b => { n++; return yes(b.files && b.files.length === 16 ? 1 : 0)(b); });
  try {
    const r = await M.decide({ stills: ['QUJD'], sounds: [{ data: 'REVG', mime: 'audio/wav' }], state: 'context', questions: YN(20), job: newJob() });
    assert.deepStrictEqual(T.asked.map(a => [a.url, Object.keys(a.questions).length, a.state, a.files]), [16, 4].map(k => ['/v1/systemone', k, 'context', ['data:image/jpeg;base64,QUJD', 'data:audio/wav;base64,REVG']]));
    assert.strictEqual(Object.keys(r.answers).length, 20); assert.ok(r.ms >= 0);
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
module.exports = { withModel, newJob, D1 };
