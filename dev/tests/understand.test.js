// Seeing and hearing the footage (US.understand, US.models, US.ai.media): when to look and listen; a model's answer
// tidied into shots, moments and sounds with times; the record kept per file, searched, quoted and digested for an AI
// that reads text; the built-in listener on made-up sound; models downloaded only in checked pieces; the helper
// started hidden on this computer; sound refused for the cloud until chosen for the project and never for a project
// kept here; the background queue that only works when the computer is calm and schedules what would be heavy; honest
// estimates; and Selects reading it all. No model, no network beyond 127.0.0.1, no AI cost.
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), EventEmitter = require('events');
const { load, test, ROOT } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['time', 'audio', 'dsp', 'vision', 'transcript', 'ai', 'understand-models', 'understand', 'js/tools/14-footage.js', 'js/tools/01-overnight.js', 'js/tools/10-selects.js', 'js/tools/99-understand.js']);
const U = US.understand, P = U._pure, M = US.models;
const job = { set() { return job; }, progress() { return job; }, busy() { return job; }, range() { return job; }, check() {}, log() {} };
const CTX0 = US.ctx;
const tmp = name => { const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'us-und-')), name); fs.writeFileSync(p, 'x' + Math.random()); return p; };
const project = name => { US.ctx = { project: { name, path: '/p/' + name + '.prproj' } }; U.reset(); };
const STILL = t => ({ t, data: 'QUJD', w: 512, h: 288 });
// stand-ins for the routes: what a vision model and a listening model would answer
function fakeRoutes({ sound = null, vision = null, listen = null, grab = null } = {}) {
  const keep = Object.assign({}, U.routes), calls = { vision: [], listen: [], grab: [], sound: 0 };
  U.routes.grab = async (item, times) => { calls.grab.push(times); return grab ? grab(item, times) : { stills: times.map(STILL), how: 'panel' }; };
  U.routes.vision = async (Pl, req) => { calls.vision.push(req); const ts = req.user.filter(b => b.image).map(b => b.image.note); return vision ? vision(req, ts) : { shots: [{ from: 0, to: 999, description: 'A woman laughs behind a market stall.', shot: 'medium', setting: 'a street market', people: 'one woman', tags: ['market', 'stall', 'fruit'] }], events: [{ at: 4, kind: 'reaction', what: 'she laughs and looks away' }] }; };
  U.routes.listen = async (Pl, req) => { calls.listen.push(req); return listen ? listen(req) : { sounds: [{ from: 2, to: 5, type: 'laughter', what: 'a woman laughs' }], tone: 'warm and amused' }; };
  U.routes.sound = async () => { calls.sound++; if (sound === 'fail') { const e = new Error('no'); e.code = 'NOT_FROM_FILES'; throw e; } const sr = 16000, data = sound || new Float32Array(sr * 12); return { data, sr, duration: data.length / sr, how: 'ffmpeg' }; };
  return { calls, restore() { Object.assign(U.routes, keep); } };
}
// a tiny catalogue that checks out, with a model whose files are a few bytes – as if downloaded
function tinyCatalogue(id = 'tiny', name = 'Tiny') {
  const f = (name, body) => ({ role: /mmproj/.test(name) ? 'mmproj' : 'model', name, url: 'https://huggingface.co/x/y/resolve/main/' + name, bytes: Buffer.byteLength(body), sha256: crypto.createHash('sha256').update(body).digest('hex'), body });
  const files = [f('tiny.gguf', 'model-bytes'), f('mmproj-tiny.gguf', 'proj')];
  const man = { version: 5, runtime: { id: 'llama-server', version: 't1', builds: { [M.platformKey()]: { name: 'h.tar.gz', url: 'https://github.com/x/h.tar.gz', bytes: 3, sha256: 'a'.repeat(64), exe: 'bin/llama-server' } } },
    models: [{ id, name, use: ['vision', 'listening'], version: '1', licence: 'MIT', source: 'https://huggingface.co/x/y', memory: 'little', stillsPerAsk: 2, chunkSec: 30, assume: [1, 2], what: 'test', files: files.map(x => ({ role: x.role, name: x.name, url: x.url, bytes: x.bytes, sha256: x.sha256 })) }] };
  US.settings.set('understand.modelsDir', fs.mkdtempSync(path.join(os.tmpdir(), 'us-models-')));
  US.settings.set('understand.catalogue', man);
  const m = M.get(id);
  fs.mkdirSync(M.modelDir(m), { recursive: true });
  for (const x of files) fs.writeFileSync(path.join(M.modelDir(m), x.name), x.body);
  const exe = path.join(M.runtime.info().dir, 'bin', 'llama-server'); fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, '#!');
  US.settings.set('understand.visionModel', id);
  return { man, files, undo() { M.stop(); US.settings.set('understand.catalogue', null); US.settings.set('understand.modelsDir', ''); US.settings.set('understand.visionModel', ''); US.settings.set('understand.listenModel', 'builtin'); } };
}

test('when to look and listen: about a still every ten seconds (1–24 a clip); sound in pieces a model can take', () => {
  assert.deepStrictEqual(P.visionTimes(0), [0]);
  assert.deepStrictEqual(P.visionTimes(5), [2.5]);
  assert.deepStrictEqual(P.visionTimes(30), [5, 15, 25]);
  assert.strictEqual(P.visionTimes(3600).length, 24, 'an hour-long clip is still 24 stills');
  assert.deepStrictEqual(P.listenChunks(70, { chunk: 30 }), [{ start: 0, end: 30 }, { start: 30, end: 60 }, { start: 60, end: 70 }]);
  const long = P.listenChunks(3600, { chunk: 30, max: 20 });
  assert.ok(long.length === 20 && long[0].start === 0 && long[19].end === 3600, 'a long clip is sampled evenly, start to end');
});

test('a vision model’s answer is tidied: times inside the clip and in order, no gaps, events kept, nonsense dropped', () => {
  const t = P.tidyVision({ shots: [{ from: 12, to: 40, description: 'Hands knead dough.', shot: 'detail', setting: 'a bakery', people: 'hands', tags: ['Dough', 'dough', 'flour'] }, { from: -5, to: 9, description: 'A baker walks in.', shot: 'nonsense', setting: '', people: 'a man', tags: [] }, { from: 1, to: 2, description: '', shot: 'wide' }],
    events: [{ at: 99, kind: 'gesture', what: 'he waves' }, { at: 3, kind: 'made-up', what: '' }] }, [5, 15, 25], 30, 10);
  assert.deepStrictEqual(t.shots.map(s => [s.start, s.end, s.shot]), [[0, 12, 'other'], [12, 30, 'detail']]);
  assert.deepStrictEqual(t.shots[1].tags, ['dough', 'flour']);
  assert.deepStrictEqual(t.events, [{ t: 30, kind: 'gesture', text: 'he waves' }]);
  // a tiny model answers still by still: neighbours that say the same thing become one shot
  const merged = P.mergeShots([{ start: 0, end: 10, text: 'A beach.', shot: 'wide', setting: 'a beach', people: '', tags: ['beach', 'sea', 'sand'] }, { start: 10, end: 20, text: 'A wide beach at dusk.', shot: 'wide', setting: '', people: '', tags: ['beach', 'sea', 'dusk'] }, { start: 20, end: 30, text: 'A face.', shot: 'close-up', setting: '', people: 'a girl', tags: ['face'] }]);
  assert.deepStrictEqual(merged.map(s => [s.start, s.end, s.text]), [[0, 20, 'A wide beach at dusk.'], [20, 30, 'A face.']]);
});

test('the built-in listener: silence, wind and a burst of noise are found in made-up sound, with the sound’s quality', async () => {
  const sr = 16000, data = new Float32Array(sr * 22);
  for (let i = sr * 5; i < sr * 13; i++) { const t = i / sr; data[i] = 0.3 * (0.6 + 0.4 * Math.sin(t * 3.1)) * (Math.sin(2 * Math.PI * 31 * t) + 0.7 * Math.sin(2 * Math.PI * 47 * t + 1) + 0.5 * Math.sin(2 * Math.PI * 23 * t + 2)); }   // 5–13 s: low rumble (wind)
  for (let i = sr * 16; i < sr * 20; i++) data[i] = (Math.random() - 0.5) * 0.5;                                 // 16–20 s: a bright burst
  const r = await US.dsp.soundEvents(data, sr);
  const of = t => r.events.filter(e => e.type === t);
  assert.ok(of('silence').some(e => e.start <= 1 && e.end >= 4), 'the silent start: ' + JSON.stringify(r.events));
  assert.ok(of('wind').some(e => e.start < 8 && e.end > 10), 'the rumble is wind: ' + JSON.stringify(r.events));
  assert.ok(r.events.every(e => e.end > e.start && e.end <= 22.01 && e.conf > 0 && e.conf <= 1), 'every event has a time and how sure it is');
  assert.ok(['clean', 'some noise', 'noisy', 'no speech'].includes(r.quality.label));
  assert.deepStrictEqual((await US.dsp.soundEvents(new Float32Array(100), sr)).events, [], 'too short to say anything');
  // 16-bit WAV bytes for a model that listens
  const wav = US.audio.wavBytes(Float32Array.from([0, 0.5, -1, 2]), 16000);
  assert.strictEqual(wav.toString('ascii', 0, 4) + wav.toString('ascii', 8, 12), 'RIFFWAVE');
  assert.deepStrictEqual([wav.length, wav.readUInt32LE(24), wav.readInt16LE(46), wav.readInt16LE(48), wav.readInt16LE(50)], [52, 16000, 16384, -32767, 32767]);
});

test('the models’ list: every file is HTTPS from its makers with a size and checksum; models-2.json in the repository is the same list; models.json, for older copies, stays as it was', () => {
  assert.ok(M.validManifest(M.BUILTIN));
  for (const m of M.BUILTIN.models) { assert.ok(/^(Apache-2\.0|MIT|OpenMDW-1\.1)$/.test(m.licence) || (m.licenceNote && /US\$10 million/.test(m.licenceNote)), m.id + ' has a licence that allows this use, or says who may use it'); assert.ok(m.files.find(f => f.role === 'model') && (m.runtime || m.files.find(f => f.role === 'mmproj')) && m.what && m.memory && m.source); }
  assert.ok(M.BUILTIN.models.some(m => m.use.includes('vision')) && M.BUILTIN.models.some(m => m.use.includes('listening')));
  assert.deepStrictEqual(Object.keys(M.BUILTIN.runtime.builds).sort(), ['darwin-arm64', 'darwin-x64', 'win32-x64']);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(ROOT, 'models-2.json'), 'utf8')), JSON.parse(JSON.stringify(M.BUILTIN)), 'models-2.json (what “Check for updates” reads) matches the list built in');
  // copies from before models-2.json read models.json and would show and start newer entries wrongly: it is never added to
  const old = JSON.parse(fs.readFileSync(path.join(ROOT, 'models.json'), 'utf8'));
  assert.deepStrictEqual([old.version, old.models.map(m => m.id), old.runtime.version], [1, ['smolvlm2-500m', 'smolvlm2-2.2b', 'gemma-4-e2b', 'gemma-4-e4b'], 'b12359']);
  for (const o of old.models) assert.ok(M.get(o.id) && M.get(o.id).version === o.version, o.id + ' is still in the list: a model someone has is retired, never dropped');
  // a list that doesn't check out is never believed
  const bad = JSON.parse(JSON.stringify(M.BUILTIN)); bad.version = 9; bad.models[0].files[0].url = 'http://example.com/x.gguf';
  assert.strictEqual(M.validManifest(bad), false);
  const bad2 = JSON.parse(JSON.stringify(M.BUILTIN)); bad2.runtime.builds['darwin-arm64'].exe = '../../evil';
  assert.strictEqual(M.validManifest(bad2), false);
  US.settings.set('understand.catalogue', bad); assert.strictEqual(M.manifest(), M.BUILTIN, 'the built-in list is used instead'); US.settings.set('understand.catalogue', null);
  assert.strictEqual(M.autoUpdate(), false, '“Update models automatically” is off until switched on');
  assert.strictEqual(M.BUILTIN.models.some(m => M.installed(m.id)), false, 'nothing is on the computer until Download is pressed');
});

test('a download: carries on from where it stopped, is only kept when its checksum matches, and only starts from a trusted place', async () => {
  const body = crypto.randomBytes(200000), sum = crypto.createHash('sha256').update(body).digest('hex'), seen = [];
  const s = await new Promise(res => { const x = http.createServer((req, rs) => { seen.push(req.headers.range || ''); if (req.url === '/moved') { rs.writeHead(302, { location: '/file' }); return rs.end(); } const m = /bytes=(\d+)-/.exec(req.headers.range || ''); if (m) { rs.writeHead(206); rs.end(body.subarray(+m[1])); } else { rs.writeHead(200); rs.end(body); } }); x.listen(0, '127.0.0.1', () => res(x)); });
  const base = `http://127.0.0.1:${s.address().port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-dl-'));
  try {
    const f = { name: 'a.gguf', url: base + '/moved', bytes: body.length, sha256: sum }, dest = path.join(dir, 'a.gguf'), prog = [];
    fs.writeFileSync(dest + '.part', body.subarray(0, 50000));   // an earlier try got this far
    await M.fetchFile(f, dest, { allowLocal: true, onProgress: (d, t) => prog.push([d, t]) });
    assert.ok(fs.readFileSync(dest).equals(body) && !fs.existsSync(dest + '.part'), 'the whole file, checked, under its own name');
    assert.ok(seen.includes('bytes=50000-'), 'only the rest was asked for: ' + seen);
    assert.deepStrictEqual(prog[prog.length - 1], [body.length, body.length]);
    // the wrong bytes: thrown away, said plainly
    const dest2 = path.join(dir, 'b.gguf');
    await assert.rejects(() => M.fetchFile({ name: 'b.gguf', url: base + '/file', bytes: body.length, sha256: 'f'.repeat(64) }, dest2, { allowLocal: true }), e => /isn’t the one expected/.test(e.title));
    assert.ok(!fs.existsSync(dest2) && !fs.existsSync(dest2 + '.part'));
    // Stop: what came down is kept for next time
    const dest3 = path.join(dir, 'c.gguf');
    await assert.rejects(() => M.fetchFile({ name: 'c.gguf', url: base + '/file', bytes: body.length, sha256: sum }, dest3, { allowLocal: true, check: () => { throw new US.UserError('CANCELLED'); } }), e => e.code === 'CANCELLED');
    assert.ok(!fs.existsSync(dest3));
    // not from just anywhere
    await assert.rejects(() => M.fetchFile({ name: 'd', url: 'https://example.com/d', bytes: 1, sha256: sum }, path.join(dir, 'd')), e => /trusts/.test(e.title));
    await assert.rejects(() => M.fetchFile({ name: 'd', url: base + '/file', bytes: 1, sha256: sum }, path.join(dir, 'd')), e => /trusts/.test(e.title), 'plain http is refused outside the tests');
  } finally { s.close(); }
});

test('the helper starts hidden on this computer only, at its own address, and a model on disk can be deleted', async () => {
  const T = tinyCatalogue(), spawned = [];
  try {
    assert.ok(M.installed('tiny') && M.runtime.installed());
    const spawn = (exe, args, opts) => {
      const p = new EventEmitter(); p.pid = 0; p.stderr = new EventEmitter(); p.kill = () => { srv.close(); p.emit('exit'); };
      const srv = http.createServer((req, rs) => { rs.writeHead(req.url === '/health' ? 200 : 404); rs.end('{"status":"ok"}'); });
      srv.listen(+args[args.indexOf('--port') + 1], '127.0.0.1');
      spawned.push({ exe, args, opts, p }); return p;
    };
    const url = await M.start('tiny', { spawn });
    assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
    const a = spawned[0].args;
    assert.strictEqual(a[a.indexOf('--host') + 1], '127.0.0.1', 'this computer only');
    assert.ok(a.includes('--no-webui') && a[a.indexOf('-m') + 1].endsWith('tiny.gguf') && a[a.indexOf('--mmproj') + 1].endsWith('mmproj-tiny.gguf'));
    assert.strictEqual(spawned[0].opts.windowsHide, true, 'no window');
    assert.strictEqual(await M.start('tiny', { spawn }), url, 'already running: the same one');
    assert.strictEqual(spawned.length, 1);
    M.remove('tiny');
    assert.ok(!M.installed('tiny') && !M.helper.proc, 'deleted, and the helper stopped');
    await assert.rejects(() => M.start('tiny', { spawn }), e => /isn’t on this computer/.test(e.title));
  } finally { T.undo(); }
});

// a stand-in helper program: it answers /health; every one started is kept, with whether it is still going
function fakeSpawn(started) {
  return (exe, args) => {
    const p = new EventEmitter(), srv = http.createServer((q, rs) => { rs.writeHead(200); rs.end('{}'); });
    srv.listen(+args[args.indexOf('--port') + 1], '127.0.0.1');
    const one = { exe, model: path.basename(args[args.indexOf('-m') + 1]), alive: true };
    p.pid = 0; p.stderr = new EventEmitter(); p.kill = () => { if (!one.alive) return; one.alive = false; srv.close(); p.emit('exit'); };
    started.push(one); return p;
  };
}
// a second model beside the tiny one
function addSecond(T) {
  const man = JSON.parse(JSON.stringify(T.man)); man.models.push(Object.assign(JSON.parse(JSON.stringify(man.models[0])), { id: 'second', name: 'Second' }));
  US.settings.set('understand.catalogue', man);
  fs.mkdirSync(M.modelDir(M.get('second')), { recursive: true });
  for (const x of T.files) fs.writeFileSync(path.join(M.modelDir(M.get('second')), x.name), x.body);
}
const soon = ms => new Promise(r => setTimeout(r, ms));

test('one model at a time: an answer is never cut off by another model or the idle clock; two starts at once leave nothing running behind; Stop works while waiting', async () => {
  const T = tinyCatalogue(), started = [], spawn = fakeSpawn(started), keepStart = M.start;
  try {
    addSecond(T);
    M.start = (id, o) => keepStart(id, Object.assign({ spawn }, o));
    // two at the same moment: one after the other, never two left
    await Promise.all([M.start('tiny'), M.start('second')]);
    assert.deepStrictEqual(started.map(x => x.alive), [false, true], 'the first was stopped, not forgotten');
    assert.strictEqual(M.helper.model, 'second');
    // a long answer from one while another is asked for: the second waits
    const order = []; let finish;
    const long = M.use('second', {}, async () => { order.push('second begins'); await new Promise(r => { finish = r; }); assert.ok(started[1].alive, 'still running at the end of its answer'); order.push('second ends'); });
    await soon(30);
    const other = M.use('tiny', {}, async () => { order.push('tiny'); });
    // someone who gives up while waiting
    let stop = false; const said = [];
    const given = M.use('tiny', { job: { check() { if (stop) throw new US.UserError('CANCELLED'); }, busy: m => said.push(m) } }, async () => { order.push('never'); });
    await soon(250);
    assert.deepStrictEqual(order, ['second begins'], 'nobody pushed in');
    // the idle clock running out in the middle of an answer changes nothing
    const keepST = global.setTimeout; let idle = null;
    global.setTimeout = (fn, ms) => { if (ms > 60000) { idle = fn; return { unref() {} }; } return keepST(fn, ms); };
    try { M.touch(); M.helper.last = 0; idle(); } finally { global.setTimeout = keepST; }
    assert.ok(started[1].alive, 'not stopped for being idle while it is answering');
    stop = true; await assert.rejects(() => given, e => e.code === 'CANCELLED');
    finish(); await long; await other;
    assert.deepStrictEqual(order, ['second begins', 'second ends', 'tiny']);
    assert.deepStrictEqual(started.map(x => x.alive), [false, false, true]);
    // an answer that fails lets go too
    await assert.rejects(() => M.use('tiny', {}, async () => { throw new Error('no'); }), /no/);
    assert.strictEqual(M.helper.holds.size, 0);
    // stopped while it is starting: nothing is left, and the next start works
    const p = M.start('second'); await soon(0); M.stop(); await p.catch(() => {});
    M.stop(); assert.ok(started.every(x => !x.alive), 'nothing left running');
    await M.start('tiny'); assert.strictEqual(started.filter(x => x.alive).length, 1);
  } finally { M.start = keepStart; T.undo(); }
});

test('short of memory: the model goes only when nobody uses, starts or waits for it, and the next question starts it again', async () => {
  const T = tinyCatalogue(), started = [], spawn = fakeSpawn(started), keepStart = M.start;
  try {
    M.start = (id, o) => keepStart(id, Object.assign({ spawn }, o));
    assert.strictEqual(await M.rest(), false, 'nothing is running');
    const p = M.start('tiny'); assert.strictEqual(await M.rest(), false, 'it is starting'); await p;
    let finish; const long = M.use('tiny', {}, () => new Promise(r => { finish = r; }));
    await soon(30);
    assert.strictEqual(await M.rest(), false, 'it is answering'); assert.ok(started[0].alive);
    finish('answer'); assert.strictEqual(await long, 'answer');
    // let go, with a question arriving at that very moment: it is answered by a fresh start of the same model
    const [went, got] = await Promise.all([M.rest(), M.use('tiny', {}, async url => url)]);
    assert.strictEqual(went, true); assert.ok(/^http:\/\/127\.0\.0\.1:/.test(got));
    assert.deepStrictEqual(started.map(x => x.alive), [false, true]);
    // a question already waiting its turn: the model stays for it
    const [got2, went2] = await Promise.all([M.use('tiny', {}, async url => url), M.rest()]);
    assert.ok(got2); assert.strictEqual(went2, false); assert.ok(started[1].alive);
  } finally { M.start = keepStart; T.undo(); }
});

test('an app update that wants a newer helper: the one here goes on working, the newer one is offered, and a computer can keep its own version', async () => {
  const T = tinyCatalogue(), started = [], key = M.platformKey();
  try {
    const man = JSON.parse(JSON.stringify(T.man)); man.version = 7; man.runtime.version = 't2';
    US.settings.set('understand.catalogue', man);   // as if the app had been updated: the new list is simply in use
    assert.ok(M.runtime.installed() && M.runtime.info().version === 't1' && M.runtime.info().wanted === 't2', 'the older helper is used');
    await M.start('tiny', { spawn: fakeSpawn(started) });
    assert.ok(/helper-t1/.test(started[0].exe));
    assert.deepStrictEqual(M.pendingUpdates().map(u => [u.id, u.from, u.to]), [['llama-server', 't1', 't2']], 'offered without a check');
    man.runtime.builds[key].version = 't1'; US.settings.set('understand.catalogue', man);
    assert.deepStrictEqual(M.pendingUpdates(), [], 'this kind of computer stays on t1');
    delete man.runtime.builds[key].version; man.runtime.version = 't0'; US.settings.set('understand.catalogue', man);
    assert.deepStrictEqual(M.pendingUpdates(), [], 'an older one is never an update');
    for (const v of ['../x', 'a/b', '']) { const bad = JSON.parse(JSON.stringify(man)); bad.runtime.version = v; assert.ok(!M.validManifest(bad), 'a version is a folder name: ' + v); }
  } finally { T.undo(); }
});

test('taking updates: nothing is lost when the download fails; the old helper goes only once the new one has run; one that won’t run here is thrown away', async () => {
  if (process.platform === 'win32') return;   // the stand-in helper is a shell script
  const T = tinyCatalogue(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-helper-')), key = M.platformKey();
  // a real little archive with a program in it, already “downloaded” (so nothing is fetched)
  const pack = (v, script) => {
    const d = path.join(dir, v, 'bin'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'llama-server'), script, { mode: 0o755 });
    const file = path.join(dir, v + '.tar.gz'); require('child_process').execFileSync('/usr/bin/tar', ['-czf', file, '-C', path.join(dir, v), 'bin']);
    const body = fs.readFileSync(file); return { name: 'h.tar.gz', url: 'https://github.com/x/h.tar.gz', bytes: body.length, sha256: crypto.createHash('sha256').update(body).digest('hex'), exe: 'bin/llama-server', body };
  };
  const offer = (v, b) => { const next = JSON.parse(JSON.stringify(M.manifest())); next.version++; next.runtime.version = v; const { body, ...rest } = b; next.runtime.builds[key] = rest; US.settings.set('understand.cataloguePending', next); return next; };
  const put = (v, b) => { const d = path.join(M.dir(), `helper-${v}.new`); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, b.name), b.body); };
  try {
    // no way to fetch it: everything stays as it was, and it is still offered
    const good = pack('t2', '#!/bin/sh\nexit 0\n'), n2 = offer('t2', good), https = require('https'), keepGet = https.get;
    https.get = () => { const r = new EventEmitter(); r.destroy = () => {}; setImmediate(() => { r.emit('error', new Error('offline')); r.emit('close'); }); return r; };
    try { await assert.rejects(() => M.applyUpdates(null), e => /Couldn’t reach the download/.test(e.title)); } finally { https.get = keepGet; }
    assert.ok(M.manifest().version === 5 && M.runtime.installed() && M.runtime.info().version === 't1');
    assert.strictEqual(M.pendingUpdates().length, 1, 'still offered');
    // it comes down: tried, used, and the old one goes
    US.settings.set('understand.cataloguePending', n2); put('t2', good);
    assert.ok(/1 update downloaded/.test((await M.applyUpdates(null)).summary));
    assert.deepStrictEqual([M.manifest().version, M.runtime.info().version, fs.readdirSync(M.dir()).filter(x => /^helper-/.test(x))], [6, 't2', ['helper-t2']]);
    // the next one doesn't run on this computer: thrown away, said, not offered again, the one here kept
    const broken = pack('t3', '#!/bin/sh\nexit 1\n'); offer('t3', broken); put('t3', broken);
    assert.ok(/doesn’t run on this computer/.test((await M.applyUpdates(null)).summary));
    assert.deepStrictEqual([M.runtime.installed(), M.runtime.info().version, M.pendingUpdates().length, fs.readdirSync(M.dir()).filter(x => /^helper-/.test(x))], [true, 't2', 0, ['helper-t2']]);
  } finally { US.settings.set('understand.helperSkip', ''); US.settings.set('understand.cataloguePending', null); T.undo(); }
});

test('a list that only adds models is taken as it is: they show up to download, and nothing is downloaded', async () => {
  const T = tinyCatalogue();
  try {
    const next = JSON.parse(JSON.stringify(T.man)); next.version = 6; next.models.push(Object.assign(JSON.parse(JSON.stringify(next.models[0])), { id: 'brand-new', name: 'Brand new' }));
    const r = await M.checkUpdates({ fetch: async () => JSON.stringify(next) });
    assert.deepStrictEqual([r.checked, r.updates.length, M.pendingUpdates().length], [true, 0, 0]);
    assert.ok(M.get('brand-new') && !M.installed('brand-new') && M.installed('tiny'));
  } finally { US.settings.set('understand.cataloguePending', null); T.undo(); }
});

test('updates that were stopped part-way: what is here is taken, old versions go, a deleted model isn’t offered again, and a model dropped from the list stays', async () => {
  const T = tinyCatalogue(), dirs = () => fs.readdirSync(M.dir()).filter(x => !/^helper/.test(x)).sort();
  const fill = (id, v) => { const d = path.join(M.dir(), `${id}-v${v}`); fs.mkdirSync(d, { recursive: true }); for (const x of T.files) fs.writeFileSync(path.join(d, x.name), x.body); };
  try {
    addSecond(T);
    const next = JSON.parse(JSON.stringify(M.manifest())); next.version = 6; next.models.forEach(m => { m.version = '2'; });
    US.settings.set('understand.cataloguePending', next); fill('tiny', '2');   // the first came down, then Stop
    assert.deepStrictEqual(M.pendingUpdates().map(u => u.id), ['second']);
    fill('second', '2');   // the second too, but the list was never taken
    assert.deepStrictEqual(M.pendingUpdates(), []);
    await soon(50);
    assert.deepStrictEqual([M.manifest().version, dirs()], [6, ['second-v2', 'tiny-v2']], 'in use, and the old ones have gone');
    fill('tiny', '1'); M.remove('tiny');
    assert.deepStrictEqual([dirs(), M.pendingUpdates()], [['second-v2'], []], 'every version deleted: nothing to offer');
    // a list without a model that is here
    const less = JSON.parse(JSON.stringify(next)); less.version = 7; less.models = less.models.filter(m => m.id !== 'second');
    await M.checkUpdates({ fetch: async () => JSON.stringify(less) });
    assert.ok(M.manifest().version === 7 && M.installed('second') && M.get('second').retired, 'still listed, so it works and can be deleted');
  } finally { US.settings.set('understand.cataloguePending', null); T.undo(); }
});

test('a helper that is slow to go: the next model waits for it; one that won’t go is made to; and nothing starts once the panel is closing', async () => {
  const T = tinyCatalogue(), log = []; let slow = 0;
  const spawn = (exe, args) => {
    const p = new EventEmitter(), srv = http.createServer((q, rs) => { rs.writeHead(200); rs.end('{}'); }); srv.listen(+args[args.indexOf('--port') + 1], '127.0.0.1');
    let gone = false; const end = () => { if (!gone) { gone = true; srv.close(); log.push('gone'); p.emit('exit'); } };
    p.pid = 0; p.stderr = new EventEmitter(); p.kill = sig => { log.push(sig || 'asked'); if (sig === 'SIGKILL') end(); else if (slow !== Infinity) setTimeout(end, slow); };
    log.push('start'); return p;
  };
  const keepST = global.setTimeout;
  try {
    addSecond(T); slow = 300;
    await M.start('tiny', { spawn }); M.stop();
    await M.start('second', { spawn });
    assert.deepStrictEqual(log, ['start', 'asked', 'gone', 'start'], 'never two at once, also after a Stop');
    log.length = 0; slow = Infinity;
    global.setTimeout = (fn, ms, ...a) => keepST(fn, ms === 5000 ? 100 : ms, ...a);
    M.stop(); await M.start('tiny', { spawn });
    assert.deepStrictEqual(log, ['asked', 'SIGKILL', 'gone', 'start']);
    slow = 0;
  } finally { global.setTimeout = keepST; T.undo(); }
});

test('one place asks Ultra Studio’s models: the entry’s own settings, JSON on one line, and how the helper is started for it', async () => {
  const T = tinyCatalogue(), keepS = M.start, keepA = US.ai.localAt, seen = [];
  try {
    const man = JSON.parse(JSON.stringify(T.man)); Object.assign(man.models[0], { oneLine: true, ask: { temperature: 0.1 }, serve: { topK: 50, repeatPenalty: 1.1, ctx: 4096, ubatch: 2048 }, needs: 1 });
    US.settings.set('understand.catalogue', man);
    M.start = async () => 'http://127.0.0.1:1'; US.ai.localAt = async r => { seen.push(r); return {}; };
    const req = { system: 'Log it.', user: 'x', schema: { type: 'object' } };
    await M.ask('tiny', req); await M.ask('tiny', { system: 'Say it.', user: 'x', temperature: 0 });
    assert.deepStrictEqual(seen.map(r => [r.model, r.temperature, /ONE line/.test(r.system), r.url]), [['tiny', 0.1, true, 'http://127.0.0.1:1'], ['tiny', 0, false, 'http://127.0.0.1:1']]);
    assert.strictEqual(req.system, 'Log it.', 'the caller’s request isn’t changed');
    const a = M.startArgs(M.get('tiny'), 5, 8), at = f => a[a.indexOf(f) + 1];
    assert.deepStrictEqual([at('--host'), at('--port'), at('--threads'), at('--ctx-size'), at('--top-k'), at('--repeat-penalty'), at('--ubatch-size'), at('--batch-size'), at('--parallel'), at('--cache-ram')], ['127.0.0.1', '5', '4', '4096', '50', '1.1', '2048', '2048', '1', '0']);
    // a model that needs a newer helper than the one here says so
    man.models[0].needs = 99; US.settings.set('understand.catalogue', man); M.start = keepS;
    assert.ok(M.tooOld(M.get('tiny')));
    await assert.rejects(() => M.start('tiny'), e => /needs a newer helper/.test(e.title));
    // an entry for something this version can't do isn't shown
    man.models.push(Object.assign({}, man.models[0], { id: 'later', use: ['smelling'] })); US.settings.set('understand.catalogue', man);
    assert.ok(M.validManifest(man) && !M.get('later') && M.get('tiny'));
  } finally { M.start = keepS; US.ai.localAt = keepA; T.undo(); }
});

test('choosing another vision model doesn’t start the project again; “Look again” does those clips with the new one, and what was heard stays', async () => {
  project('Relook film'); const T = tinyCatalogue(), R = fakeRoutes({}), item = { id: 'r1', path: tmp('R1.mp4'), name: 'R1.mp4', duration: 20 };
  try {
    await U.analyse(item); const first = U.peek(item.path);
    assert.strictEqual(first.vision.by, 'tiny@1');
    addSecond(T); US.settings.set('understand.visionModel', 'second');
    U.queue.items = [item]; U.queue.listed = true; U.queue.project = US.ctx.project.path;
    assert.deepStrictEqual([U.needs(U.peek(item.path)).vision, U.others().clips, U.others().by], [false, 1, 'Tiny']);
    const n = R.calls.vision.length; await U.runAll(job, { heavy: false }); assert.strictEqual(R.calls.vision.length, n, 'nothing to do');
    await U.runAll(job, { heavy: false, again: true });
    const now = U.peek(item.path);
    assert.ok(R.calls.vision.length > n && now.vision.by === 'second@1' && now.sounds.length === first.sounds.length && U.others().clips === 0);
  } finally { R.restore(); T.undo(); }
});

test('a small model’s “nothing” isn’t an event', () => {
  const say = (from, to, description) => ({ from, to, description, shot: 'wide', setting: '', people: '', tags: [] });
  assert.deepStrictEqual(P.tidyVision({ shots: [say(0, 5, 'A wall of notes.'), say(5, 10, 'Same as above, a little closer'), say(10, 20, 'A plaque.')], events: [] }, [2, 7, 15], 20, 6).shots.map(x => [x.start, x.end, x.text]), [[0, 10, 'A wall of notes.'], [10, 18, 'A plaque.']], '“same as above”: the shot before goes on');
  const ev = ['none', 'Reaction: none', 'no gesture visible', 'No visible reaction.', 'nothing', 'N/A', 'she nods', 'no one looks up'].map(what => ({ at: 1, kind: 'reaction', what }));
  assert.deepStrictEqual(P.tidyVision({ shots: [], events: ev }, [1], 10, 10).events.map(e => e.text), ['she nods', 'no one looks up']);
});

test('a panel that is cut off: the helper is stopped all the same; and the watcher ends when the helper does', async () => {
  const cp = require('child_process'), idle = () => cp.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  const gone = (p, ms) => new Promise(r => { if (p.exitCode !== null || p.signalCode) return r(true); const t = setTimeout(() => r(false), ms); p.on('exit', () => { clearTimeout(t); r(true); }); });
  const panel = idle(), helper = idle(), w = M.watch(helper.pid, panel.pid);
  try {
    assert.ok(w && !(await gone(helper, 2500)), 'nothing happens while the panel is there');
    panel.kill('SIGKILL');
    assert.ok(await gone(helper, 9000), 'the panel went without a word: the helper is stopped');
    const panel2 = idle(), helper2 = idle(), w2 = M.watch(helper2.pid, panel2.pid);
    await soon(300); helper2.kill();
    assert.ok(await gone(w2, 9000), 'no watcher left behind'); panel2.kill();
    assert.strictEqual(M.watch(0), null);
  } finally { for (const p of [panel, helper]) { try { p.kill('SIGKILL'); } catch (e) { /* gone */ } } }
});

test('Describe footage: with no Claude or Gemini key, Ultra Studio’s own model on this computer is found', () => {
  const T = tinyCatalogue(), keep = US.settings.get('footage.with'), keepC = US.ai.choices;
  try { US.settings.set('footage.with', 'cloud'); US.ai.choices = () => []; const L = US.footage.looker(); assert.deepStrictEqual([L.where, L.helper], ['local', 'tiny']); }
  finally { US.ai.choices = keepC; US.settings.set('footage.with', keep); T.undo(); }
});

test('model updates: found from a short list, told – and only downloaded when asked', async () => {
  const T = tinyCatalogue();
  try {
    const next = JSON.parse(JSON.stringify(T.man)); next.version = 6; next.models[0].version = '2';
    const r = await M.checkUpdates({ fetch: async () => JSON.stringify(next) });
    assert.ok(r.checked && r.updates.length === 1 && r.updates[0].id === 'tiny' && r.updates[0].to === '2');
    assert.strictEqual(M.pendingUpdates().length, 1, 'kept as “updates available”');
    assert.strictEqual(M.manifest().version, 5, 'nothing changes until the editor takes it');
    assert.ok(M.installed('tiny'));
    const same = await M.checkUpdates({ fetch: async () => JSON.stringify(T.man) });
    assert.deepStrictEqual([same.checked, same.updates.length], [true, 0]);
    const off = await M.checkUpdates({ fetch: async () => { throw new Error('offline'); } });
    assert.strictEqual(off.checked, false);
    const junk = await M.checkUpdates({ fetch: async () => '{"version":99,"models":[{"id":"x","files":[{"url":"http://evil"}]}]}' });
    assert.strictEqual(junk.checked, false, 'a list that doesn’t check out is ignored');
  } finally { US.settings.set('understand.cataloguePending', null); T.undo(); }
});

test('sound and stills for the cloud: refused until “Cloud” is chosen for the project, never for a project kept here; the record keeps sizes, not the sound', async () => {
  US.ctx = { project: { name: 'Bakery film', path: '/p/bakery.prproj' } };
  US.secrets.set('geminiKey', 'g-test'); US.secrets.set('anthropicKey', 'sk-test');
  const SOUND = { media: { kind: 'audio', data: Buffer.alloc(96000).toString('base64'), mime: 'audio/wav', bytes: 96000, seconds: 3, note: 'C001.mp4 0:00–0:03' } };
  const req = { system: 's', user: ['A piece of sound:', SOUND], schema: { type: 'object' } };
  try {
    assert.strictEqual(US.ai.mediaOn(), false, 'off until chosen');
    await assert.rejects(() => US.ai.media(req), e => /isn’t switched on for this project/.test(e.title) && /Vision & listening models/.test(e.action));
    US.ai.setMedia(true); assert.strictEqual(US.ai.mediaOn(), true);
    US.ai.setProjectOffline(true);
    assert.strictEqual(US.ai.mediaOn(), false, 'a project kept on this computer never sends');
    await assert.rejects(() => US.ai.media(req), e => /nothing leaves this computer/.test(e.title));
    US.ai.setProjectOffline(false);
    // Claude looks but can't listen
    await assert.rejects(() => US.ai.media(Object.assign({ use: 'claude:claude-haiku-5-5' }, req)), e => /can’t listen/.test(e.title));
    assert.deepStrictEqual([US.ai.mediaModel().provider, US.ai.mediaModel().hears], ['gemini', true]);
    assert.deepStrictEqual([US.ai.mediaModel('claude:claude-haiku-5-5').provider, US.ai.mediaModel('claude:claude-haiku-5-5').hears], ['claude', false]);
    // what the record of what was sent keeps: a line with the length and size
    const parts = US.ai._stills.partsOf(req);
    assert.strictEqual(parts[2].text, '[sound: C001.mp4 0:00–0:03 – 3 s, 94 KB; the sound itself isn’t kept here]');
    assert.ok(!JSON.stringify(parts).includes(SOUND.media.data.slice(0, 40)));
    // prices for the estimates carry their date
    assert.ok(/2026/.test(US.ai.MEDIA_PRICES.date) && US.ai.mediaPrice('gemini-flash-lite-latest').in > 0 && US.ai.mediaPrice('gemini-3.8-flash').out === 3.75);
  } finally { US.ai.setMedia(false); US.ai.setProjectOffline(false); US.secrets.set('geminiKey', ''); US.secrets.set('anthropicKey', ''); US.ctx = CTX0; }
});

test('a model on this computer at the helper’s address gets stills and sound; anything but localhost is refused', async () => {
  const seen = [];
  const s = await new Promise(res => { const x = http.createServer((req, rs) => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => { seen.push(JSON.parse(b)); rs.setHeader('content-type', 'application/json'); rs.end(JSON.stringify({ choices: [{ message: { content: '{"sounds":[],"tone":"calm"}' } }] })); }); }); x.listen(0, '127.0.0.1', () => res(x)); });
  try {
    const r = await US.ai.localAt({ url: `http://127.0.0.1:${s.address().port}`, model: 'tiny', system: 's', user: ['Listen:', { media: { kind: 'audio', data: 'UklGRg==', mime: 'audio/wav', seconds: 1 } }, { image: { data: 'QUJD', w: 8, h: 8 } }], schema: { type: 'object' }, feature: 'Hearing footage' });
    assert.deepStrictEqual(r, { sounds: [], tone: 'calm' });
    const c = seen[0].messages[1].content;
    assert.deepStrictEqual(c[1], { type: 'input_audio', input_audio: { data: 'UklGRg==', format: 'wav' } });
    assert.ok(c[2].image_url.url.startsWith('data:image/jpeg;base64,QUJD') && seen[0].model === 'tiny');
    await assert.rejects(() => US.ai.localAt({ url: 'http://example.com:9000', system: 's', user: 'x' }), e => /must run on this computer/.test(e.title));
  } finally { s.close(); }
});

test('a clip is looked at and listened to once: the record has shots, moments and sounds with times, and is found, quoted and digested', async () => {
  project('Market film');
  const T = tinyCatalogue(), R = fakeRoutes();
  US.settings.set('understand.listenModel', 'tiny');
  const item = { id: 'i1', path: tmp('C001_market.mp4'), name: 'C001_market.mp4', duration: 28 };
  try {
    assert.strictEqual(await U.forClip(item.path), null, 'nothing known yet');
    assert.strictEqual(await U.describe({ path: item.path, start: 0, end: 5 }), null, 'and nothing made up');
    const pl = U.plan();
    assert.deepStrictEqual([pl.route, pl.vision.kind, pl.listening.kind, pl.listenModel.kind], ['local', 'helper', 'builtin', 'helper']);
    const r = await U.analyse(item, { job });
    assert.deepStrictEqual(r.did, { vision: true, listening: true, listenModel: true, quick: false });
    assert.deepStrictEqual(R.calls.grab, [[4.67, 14], [23.33]], 'three stills, two to a request for this model');
    assert.ok(R.calls.vision[0].user.filter(b => b.image).every(b => b.image.w <= 512) && !JSON.stringify(R.calls.vision[0].user.filter(b => !b.image)).includes(path.dirname(item.path)), 'small stills, no file paths');
    assert.strictEqual(R.calls.listen[0].user[1].media.mime, 'audio/wav');
    const rec = await U.forClip(item.path);
    assert.deepStrictEqual([rec.name, rec.shot, rec.setting, rec.shots.length, rec.shots[0].start, rec.shots[0].end], ['C001_market.mp4', 'medium', 'a street market', 1, 0, 28]);
    assert.ok(rec.events.some(e => e.kind === 'reaction' && /laughs/.test(e.text)) && rec.sounds.some(s => s.type === 'laughter' && s.start === 2 && s.by === 'Tiny') && rec.tone === 'warm and amused');
    assert.ok(rec.vision.done && rec.listening.done && rec.listenModel.done);
    // once: nothing is asked again
    const again = await U.analyse(item, { job });
    assert.deepStrictEqual([again.did, R.calls.vision.length], [{ vision: false, listening: false, listenModel: false, quick: false }, 2]);
    assert.deepStrictEqual(U.needs(rec), { vision: false, listening: false, listenModel: false, quick: false });
    // quoted for a moment with no speech
    const d = await U.describe({ path: item.path, start: 1, end: 6 });
    assert.ok(/market stall/.test(d.text) && /laughs and looks away/.test(d.text) && /Sound: laughter \(a woman laughs\)/.test(d.text), d.text);
    assert.deepStrictEqual(d.sounds, ['laughter']);
    // found by what is seen and by what is heard
    const seen = await U.search('the market'), heard = await U.search('people laughing');
    assert.ok(seen.length && seen[0].path === item.path && seen[0].kind === 'shot' && seen[0].score >= 0.9, JSON.stringify(seen));
    assert.ok(heard.some(x => x.kind === 'sound' && x.start === 2 && x.end === 5) && heard.some(x => x.kind === 'event'), JSON.stringify(heard));
    assert.deepStrictEqual(await U.search('helicopter'), []);
    // the digest for Ask, Producer and Story
    const ctx = await U.context({ maxChars: 800 });
    assert.ok(/^WHAT IS IN THE FOOTAGE/.test(ctx) && /C001_market\.mp4 \(0:28, medium, a street market\)/.test(ctx) && /seen: 0:00–0:28 A woman laughs/.test(ctx) && /heard: .*0:02–0:05 laughter \(a woman laughs\)/.test(ctx) && ctx.length <= 800, ctx);
    assert.strictEqual(await U.context({ paths: ['/nowhere.mp4'] }), '');
    assert.ok((await U.context({ maxChars: 200 })).length <= 200);
    // Ask's existing footage tool reads it too
    const look = US.footage.lookOf(item);
    assert.ok(look && look.understood && /market stall/.test(look.description) && /Heard: laughter/.test(look.description) && look.shot === 'medium' && look.tags.includes('laughter'));
  } finally { R.restore(); T.undo(); US.ctx = CTX0; }
});

test('with no vision model: the built-in listener still works, the status says what’s missing, and Selects falls back', async () => {
  project('No model film');
  const sr = 16000, data = new Float32Array(sr * 12); for (let i = sr * 6; i < sr * 12; i++) data[i] = (Math.random() - 0.5) * 0.3;
  const R = fakeRoutes({ sound: data });
  const item = { id: 'i2', path: tmp('C002.mp4'), name: 'C002.mp4', duration: 12 };
  try {
    const pl = U.plan();
    assert.deepStrictEqual([pl.vision.kind, !!pl.vision.needsModel, pl.listening.kind, pl.listenModel], ['none', true, 'builtin', null]);
    const r = await U.analyse(item, { job });
    assert.deepStrictEqual([r.did.listening, r.did.vision, R.calls.vision.length, R.calls.grab.length], [true, false, 0, 0]);
    const rec = U.peek(item.path);
    assert.ok(rec.sounds.some(s => s.type === 'silence' && s.by === 'built-in') && rec.sound && rec.shots.length === 0);
    U.queue.items = [item]; U.queue.listed = true; U.queue.project = '/p/No model film.prproj';
    const st = U.status();
    assert.deepStrictEqual([st.state, st.offers[0]], ['needs-model', 'settings']);
    assert.ok(/download the recommended models/.test(st.note));
    assert.strictEqual(US.selects.known({ clipId: 'zz', start: 0, end: 4 }, null), null, 'Selects: nothing known – the picture analysis alone, as before');
  } finally { R.restore(); US.ctx = CTX0; }
});

test('background first: it only works when the computer is calm, stops between requests, picks up where it stopped, and never renders', async () => {
  assert.deepStrictEqual(U.calm({ job: null, cpu: 0.1, lag: 5, load1: 1, cores: 8, battery: null }), { ok: true, why: '' });
  assert.ok(/“Exporting” is running/.test(U.calm({ job: { title: 'Exporting' }, cpu: 0, lag: 0, load1: 0, cores: 8 }).why));
  assert.ok(/processor at 85%/.test(U.calm({ job: null, cpu: 0.85, lag: 0, load1: 0, cores: 8 }).why));
  assert.ok(/slow to respond/.test(U.calm({ job: null, cpu: 0.1, lag: 400, load1: 0, cores: 8 }).why));
  assert.ok(/battery is at 20%/.test(U.calm({ job: null, cpu: 0.1, lag: 0, load1: 0, cores: 8, battery: { charging: false, level: 0.2 } }).why));
  assert.strictEqual(U.calm({ job: null, cpu: 0.1, lag: 0, load1: 0, cores: 8, battery: { charging: true, level: 0.2 } }).ok, true);
  project('Slices film');
  const T = tinyCatalogue(), R = fakeRoutes();
  const item = { id: 'i3', path: tmp('C003_long.mp4'), name: 'C003_long.mp4', duration: 95 };
  try {
    let asks = 0;
    const first = await U.analyse(item, { only: ['vision'], keepGoing: () => asks++ < 3 });
    assert.deepStrictEqual([first.more, first.did.vision, R.calls.vision.length], [true, false, 2], 'stopped after two requests');
    assert.deepStrictEqual([U.peek(item.path).vision.next, U.peek(item.path).vision.total], [4, 10]);
    const rest = await U.analyse(item, { only: ['vision'] });
    assert.deepStrictEqual([rest.did.vision, R.calls.vision.length, R.calls.grab[2][0]], [true, 5, P.visionTimes(95)[4]], 'the rest, from where it stopped');
    assert.strictEqual(R.calls.sound, 0, 'only what was asked for');
    // sound that can't be read without a render waits – nothing is rendered behind the editor's back
    const R2 = fakeRoutes({ sound: 'fail' }), it2 = { id: 'i4', path: tmp('C004.mxf'), name: 'C004.mxf', duration: 20 };
    try {
      const w = await U.analyse(it2, { only: ['listening'] });
      assert.deepStrictEqual([w.skipped, U.peek(it2.path).listening.waiting], ['sound', 'render']);
      U.queue.items = [it2]; U.queue.listed = true; U.queue.project = '/p/Slices film.prproj';
      const b = U.backlog(); assert.ok(b.todo.length === 1 && b.todo[0].need.retry && b.waitsForRender === 0, 'tried once more this session (ffmpeg may be there now) before it waits: ' + JSON.stringify(b.todo[0] && b.todo[0].need));
    } finally { R2.restore(); }
  } finally { R.restore(); T.undo(); US.ctx = CTX0; }
});

test('heavy work is said clearly and scheduled, not started: what waits, why, how long – with Overnight prep or Run now', async () => {
  project('Big film');
  const T = tinyCatalogue(), R = fakeRoutes();
  try {
    U.queue.items = Array.from({ length: 60 }, (_, i) => ({ id: 'b' + i, path: tmp(`B${i}.mp4`), name: `B${i}.mp4`, duration: 240 }));
    U.queue.listed = true; U.queue.project = '/p/Big film.prproj';
    for (const it of U.queue.items) await U.analyse(it, { only: ['listening'] });   // listening is light: done in the background
    const st = U.status();
    assert.strictEqual(st.state, 'scheduled', JSON.stringify(st));
    assert.ok(/60 clips waiting to be looked at/.test(st.text) && /1440 stills/.test(st.note) && /an estimate – not yet measured here/.test(st.note) && /Overnight prep/.test(st.note), st.note);
    assert.deepStrictEqual(st.offers, ['overnight', 'now']);
    assert.strictEqual(await U.tick(), false, 'and the background doesn’t start it');
    assert.strictEqual(R.calls.vision.length, 0);
    // the editor may say big jobs can run in quiet moments
    US.settings.set('understand.heavyInBackground', true);
    assert.ok(['working', 'paused'].includes(U.status().state));
    US.settings.set('understand.heavyInBackground', false);
    // Run now / Overnight prep: everything, as one job
    U.queue.items = U.queue.items.slice(0, 3);
    const done = await U.runAll(job, { heavy: true });
    assert.ok(/3 clips looked at and listened to/.test(done.summary), done.summary);
    assert.strictEqual(U.status().state, 'up-to-date');
    assert.ok(US.overnight.STEPS.some(s => s.id === 'understand') && typeof US.overnight.RUNNERS.understand === 'function', 'Overnight prep has the step');
  } finally { R.restore(); T.undo(); US.settings.set('understand.heavyInBackground', false); US.ctx = CTX0; }
});

test('the cloud is a per-project choice: off until chosen, never in the background, and gone again for a project kept on this computer', async () => {
  project('Cloud film');
  US.secrets.set('geminiKey', 'g-test');
  const R = fakeRoutes(), sent = [], keepMedia = US.ai.media;
  US.ai.media = async req => { sent.push(req); return req.feature === 'Hearing footage' ? { sounds: [{ from: 0, to: 2, type: 'applause', what: 'a room claps' }], tone: '' } : { shots: [{ from: 0, to: 9, description: 'A hall.', shot: 'wide', setting: '', people: '', tags: ['hall'] }], events: [] }; };
  Object.assign(U.routes, { vision: R.calls.__v = (Pl, req, o) => US.ai.media(req), listen: (Pl, req) => US.ai.media(req) });
  const item = { id: 'c1', path: tmp('C010.mp4'), name: 'C010.mp4', duration: 9 };
  try {
    assert.strictEqual(U.route(), 'local', 'on this computer unless chosen');
    U.setRoute('cloud');
    assert.deepStrictEqual([U.route(), US.ai.mediaOn(), U.plan().vision.kind, U.plan().listenModel.kind], ['cloud', true, 'cloud', 'cloud']);
    U.queue.items = [item]; U.queue.listed = true; U.queue.project = '/p/Cloud film.prproj';
    assert.strictEqual(U.status().state, 'cloud-waiting');
    assert.strictEqual(await U.tick(), false, 'nothing is sent in the background');
    assert.strictEqual(sent.length, 0);
    const r = await U.runAll(job, {});
    assert.ok(r.done === 1 && sent.length === 2 && sent[1].user[1].media.kind === 'audio', 'Run now: stills, then the sound');
    assert.ok(U.peek(item.path).sounds.some(s => s.type === 'applause'));
    US.ai.setProjectOffline(true);
    assert.strictEqual(U.route(), 'local', 'a project set to “nothing leaves this computer” is back on this computer');
    US.ai.setProjectOffline(false);
    U.setRoute('off');
    assert.deepStrictEqual([U.route(), US.ai.mediaOn(), U.status().state], ['off', false, 'off']);
  } finally { US.ai.media = keepMedia; R.restore(); U.setRoute('local'); US.secrets.set('geminiKey', ''); US.ctx = CTX0; }
});

test('honest estimates for a project: stills and minutes counted, this computer measured or said to be assumed, cloud as a dated range', () => {
  const clips = Array.from({ length: 30 }, () => ({ duration: 120 }));   // an hour of footage
  const model = M.BUILTIN.models.find(m => m.id === 'gemma-4-e2b');
  const e = U.estimate(clips, { bench: {}, visionModel: model, cloud: { provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' }, prices: US.ai.MEDIA_PRICES });
  assert.deepStrictEqual([e.minutes, e.clips, e.stills], [60, 30, 360]);
  assert.deepStrictEqual([e.local.visionMeasured, e.local.listenMeasured, e.local.visionSecs, e.local.usd], [false, false, [360 * 3, 360 * 15], 0]);
  const m = U.estimate(clips, { bench: { listenX: 100, vision: { 'gemma-4-e2b': 2 } }, visionModel: model });
  assert.deepStrictEqual([m.local.visionMeasured, m.local.visionSecs, m.local.listenSecs, m.cloud], [true, [720, 720], 36, null]);
  // an hour at Flash-Lite: stills + sound in, a few thousand words out – cents, and a range because the token rates differ
  assert.ok(e.cloud.usd[0] > 0.04 && e.cloud.usd[1] < 0.2 && e.cloud.usd[1] > e.cloud.usd[0] && e.cloud.date === US.ai.MEDIA_PRICES.date && e.cloud.hears, JSON.stringify(e.cloud));
  const c = U.estimate(clips, { cloud: { provider: 'claude', model: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' }, prices: US.ai.MEDIA_PRICES });
  assert.ok(c.cloud.hears === false && c.cloud.usd[1] < 0.05);
  const t = US.understandUI.estimateText({ footage: { clips: 30, minutes: 60 }, e, vm: model });
  assert.ok(/30 clips, 1:00:00|30 clips, 60:00|30 clips, 1 h/.test(t.footage) && /an estimate/.test(t.local) && /Cost: nothing/.test(t.local) && /prices read on 19 Nov 2026/.test(t.cloud) && /free allowance/.test(t.cloud), JSON.stringify(t));
  assert.ok(US.settingsSections.list ? US.settingsSections.list().some(s => s.id === 'understand' && s.title === 'Vision & listening models') : true, 'registered as a Settings section');
});

test('Selects reads the understanding: what’s in a select, a shot size for shots without faces, sounds and sound problems, and a search', () => {
  const rec = { path: '/f/C1.mp4', name: 'C1.mp4', duration: 40, sound: { label: 'clean' },
    shots: [{ start: 0, end: 20, text: 'A wide view of a market at dusk.', shot: 'wide', setting: 'a market', people: '', tags: ['market', 'dusk'] }, { start: 20, end: 40, text: 'Hands weigh oranges.', shot: 'detail', setting: '', people: 'hands', tags: ['oranges', 'hands'] }],
    events: [], sounds: [{ type: 'wind', start: 2, end: 9, text: '', conf: 0.6, by: 'built-in' }, { type: 'laughter', start: 25, end: 28, text: 'two people laugh', conf: 0.7, by: 'm' }] };
  const a = { clipId: 'c1', path: rec.path, start: 1, end: 10, shot: 'unknown' }, b = { clipId: 'c1', path: rec.path, start: 22, end: 30, shot: 'unknown' }, c = { clipId: 'c1', path: rec.path, start: 22, end: 30, shot: 'mid' };
  const ka = US.selects.known(a, rec), kb = US.selects.known(b, rec);
  assert.deepStrictEqual([ka.shot, ka.shotName, ka.bad, ka.sounds], ['wide', 'wide', ['wind'], ['wind']]);
  assert.ok(/market at dusk/.test(ka.text) && /wind noise/.test(ka.text));
  assert.deepStrictEqual([kb.shot, kb.sounds, kb.bad, kb.quality], ['close', ['laughter'], [], 'clean']);
  assert.strictEqual(US.selects.sizeOf(a, ka), 'wide', 'no face: the vision model’s shot size');
  assert.strictEqual(US.selects.sizeOf(c, kb), 'mid', 'a face measured: that stays');
  assert.deepStrictEqual(US.selects.searchSelects([a, b], 'the market', [rec]), [a]);
  assert.deepStrictEqual(US.selects.searchSelects([a, b], 'people laughing', [rec]), [b]);
  assert.deepStrictEqual(US.selects.searchSelects([a, b], '', [rec]), [a, b]);
  assert.deepStrictEqual(US.selects.searchSelects([a, b], 'helicopter', [rec]), []);
});

test('the recommended set: one model a job; one download brings what is missing and uses it; stopped half-way it carries on; a program that won’t run costs only its own model', async () => {
  // the real list first: four jobs, nothing retired, Gemma an optional extra
  { const S = M.theSet(); assert.deepStrictEqual(S.items.map(x => [x.job, x.model.id]), [['look', 'lfm3-vl-2b'], ['decide', 'd1-omni-2b'], ['find', 'embeddinggemma-2'], ['speakers', 'nemotron-3-diarization']]);
    assert.ok(S.bytes > S.total && S.total === S.items.reduce((n, x) => n + M.totalBytes(x.model), 0) && !S.here && !S.used, 'nothing here: the size counts both programs too');
    assert.ok(M.get('gemma-4-e4b').retired && !M.get('gemma-4-e2b').retired && !M.get('gemma-4-e2b').best); }
  const T = tinyCatalogue('old', 'Old'), key = M.platformKey(), body = id => Buffer.from('bytes of ' + id), got = [];
  const srv = require('http').createServer((q, r) => { const id = q.url.slice(1); got.push(id); if (id === srv.down) { r.writeHead(500); return r.end(); } r.end(body(id)); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const at = 'http://127.0.0.1:' + srv.address().port + '/', model = (id, use, more) => Object.assign({ id, name: id.toUpperCase(), use: [use], version: '1', licence: 'MIT', source: 'https://huggingface.co/x/y', memory: 'little', best: [use], what: 'test', files: [{ role: 'model', name: id + '.gguf', url: 'https://huggingface.co/x/y/resolve/main/' + id, bytes: body(id).length, sha256: crypto.createHash('sha256').update(body(id)).digest('hex') }] }, more);
  const man = JSON.parse(JSON.stringify(T.man));
  man.models.push(model('eye', 'vision'), model('judge', 'decide'), model('finder', 'find'), model('ears', 'speakers', { runtime: 'hear' }));
  man.runtimes = { hear: { id: 'hear', version: 'h1', builds: { [key]: { name: 'hear.tar.gz', url: 'https://github.com/x/hear', bytes: 9, sha256: 'a'.repeat(64), exe: 'bin/hear' } } } };
  const K = ['understand.decideModel', 'understand.findModel', 'understand.speakersModel', 'footage.with', 'footage.localModel'], keep = K.map(k => US.settings.get(k));
  const said = [], marks = [], J = { cancelled: false, set() { return J; }, busy() { return J; }, check() {}, range() { return J; }, progress(f, m) { marks.push(f); if (m) said.push(m); return J; } };
  const ear = M.runtimeOf('hear'), inst = ear.install, https = require('https'), keepGet = https.get;
  try {
    assert.ok(M.validManifest(man)); US.settings.set('understand.catalogue', man);
    https.get = (u, o, cb) => http.get(at + String(u).split('/').pop(), o, cb);   // Hugging Face is the server above
    for (const k of K) US.settings.set(k, undefined); US.settings.set('footage.with', 'cloud'); US.settings.set('understand.listenModel', 'old');
    let S = M.theSet();
    assert.deepStrictEqual([S.items.map(x => [x.job, x.here, x.other]), S.bytes], [[['look', false, 'us:old'], ['decide', false, ''], ['find', false, ''], ['speakers', false, '']], ['eye', 'judge', 'finder', 'ears'].reduce((n, i) => n + body(i).length, 0) + 9], 'another model chosen for a job is said; the helper is here, the other program counted');
    // the third one's server is down: the first two are here and in use, and the size left is only what is missing
    srv.down = 'finder'; await assert.rejects(() => M.downloadSet(J));
    S = M.theSet(); assert.deepStrictEqual([S.items.map(x => x.used), M.jobs().look, M.jobs().decide, M.jobs().listen], [[true, true, false, false], 'us:eye', 'judge', 'builtin']);
    assert.strictEqual(US.settings.get('footage.with'), '', 'questions about a clip follow: this computer');
    // carrying on: only what is missing is asked for. The speakers' program won't run here: said, and the rest is fine
    srv.down = ''; got.length = 0; said.length = 0; marks.length = 0;
    ear.install = async () => { const e = new US.UserError('AI_FAILED', { title: 'won’t run' }); e.wontRun = true; throw e; };
    const r = await M.downloadSet(J);
    assert.deepStrictEqual([got, r.left], [['finder'], ['EARS']]); assert.ok(/except EARS/.test(r.summary) && said.every(x => /^1 of 2 · Downloading FINDER/.test(x)), said.join(' | '));
    assert.ok(marks.every((x, i) => x >= 0 && x <= 1 && (!i || x >= marks[i - 1])), 'one bar, only forwards: ' + marks);
    // later it does run: all here, all used. Then a job changed by hand, and back
    ear.install = async () => { const exe = path.join(M.dir(), 'hear-h1', 'bin', 'hear'); fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, '#!'); return true; };
    await M.downloadSet(J); S = M.theSet(); assert.deepStrictEqual([S.here, S.used, S.bytes], [true, true, 0]);
    M.setJob('look', 'us:old'); M.setJob('find', ''); S = M.theSet(); assert.deepStrictEqual([S.here, S.used, S.items[0].other, S.items[2].used], [true, false, 'us:old', false]);
    M.useSet(); assert.ok(M.theSet().used);
    // the list of choices marks the recommended one
    const P2 = M.pickers(M.inventoryFrom()); assert.deepStrictEqual(P2.look.options.map(o => o.label), ['Off', 'Old', 'EYE (recommended)']);
  } finally { ear.install = inst; https.get = keepGet; srv.close(); K.forEach((k, i) => US.settings.set(k, keep[i])); T.undo(); }
});

test('Settings › Vision & listening models in jsdom: both routes with pros, cons and this project’s estimate; sizes on the Download buttons; Cloud asks first', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'understand-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let o; try { o = JSON.parse(last); } catch (e) { throw new Error('understand-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  assert.deepStrictEqual(o.errors, []);
  assert.deepStrictEqual([o.title, o.section, o.routes], ['Vision & listening models', 'understand', ['On this computer', 'Cloud', 'Off', 'This computer', 'Claude or Gemini']]);
  assert.deepStrictEqual(o.set, { button: 'Download all 4 (3.6 GB)', rows: ['Sees what’s in your shots', 'Checks quality and listens for reactions', 'Finds shots when you type', 'Tells voices apart'], sizes: true, first: true, open: 0 }, 'one button with the whole size on it, what each is for, and nothing that has to be opened');
  assert.ok(o.licence && /3\.6 GB/.test(o.licence.title) && /LFM3-VL 2B and d1-Omni 2B: .*US\$10 million/.test(o.licence.text) && o.licence.started === false, 'the licence is asked once, before anything is fetched: ' + JSON.stringify(o.licence));
  assert.ok(o.inSettings && /Vision & listening models/.test(o.inSettings.title) && o.inSettings.closed, 'in Settings as a closed dropdown: ' + JSON.stringify(o.inSettings));
  assert.deepStrictEqual([o.inSettings.ownCards, o.inSettings.cardTitles], [0, []], 'no cards inside Settings’ card (they would break Settings’ order)');
  assert.ok(o.prosCons.pros >= 6 && o.prosCons.cons >= 6, 'pros and cons for both');
  assert.deepStrictEqual(o.estimate, { footage: true, local: true, cloud: true, assumed: true }, 'the estimate is for this project, and says what is assumed');
  assert.ok(o.downloads.length === 5 && o.downloads.some(t => /107 MB \+ \d+ MB helper/.test(t)) && o.downloads.every(t => /\d (MB|GB)/.test(t)) && o.deleteButtons === 0, 'nothing downloaded; each size is on its button: ' + o.downloads);
  assert.ok(o.kept && o.autoUpdate && o.status && o.statusText);
  assert.ok(o.confirm && /see and hear/.test(o.confirm.title) && o.confirm.says && /Keep it on this computer/.test(o.confirm.buttons[0]) && /Yes – up to about/.test(o.confirm.buttons[1]), JSON.stringify(o.confirm));
  assert.deepStrictEqual(o.afterNo, { route: 'local', mediaOn: false }, 'cloud stays off on “no”');
});

test('Ask’s calls: where() for the footage warning, describe({item, from, to, question, job}) watches now, US.listen needs a model', async () => {
  project('Ask film');
  const T = tinyCatalogue(), asked = [];
  const R = fakeRoutes({ vision: (req) => { asked.push(req); return req.schema && req.schema.required[0] === 'answer' ? { answer: 'She looks away before answering.' } : { shots: [{ from: 0, to: 20, description: 'A woman sits by a window.', shot: 'interview', setting: 'a kitchen', people: 'one woman', tags: ['window'] }], events: [] }; } });
  const item = { id: 'x1', path: tmp('R001.mp4'), name: 'R001.mp4', duration: 20 };
  try {
    assert.deepStrictEqual(U.where(), { where: 'local', label: 'Tiny' });
    const r = await U.describe({ item, itemId: 'x1', from: 3, to: 9, question: 'What does she do?', job });
    assert.ok(/^She looks away before answering\. Also noted: A woman sits by a window\./.test(r.text) && r.usd === 0 && r.where === 'local', JSON.stringify(r));
    const q = asked.find(x => x.schema.required[0] === 'answer');
    assert.ok(q.user.filter(b => b.image).length === 2 && /What does she do\?/.test(q.user[q.user.length - 1]), 'stills of that moment, and the question');
    assert.ok(U.peek(item.path).vision.done && U.peek(item.path).listening.done, 'the clip’s record was made on the way');
    // the old way still answers from what's kept, without doing anything
    assert.ok(/window/.test((await U.describe({ path: item.path, start: 0, end: 5 })).text));
    // dictation: the listening model on this computer; without one, a plain message
    US.settings.set('understand.listenModel', 'builtin');
    assert.strictEqual(typeof US.listen.transcribe, 'function');
    M.remove('tiny');
    await assert.rejects(() => US.listen.transcribe({ samples: new Float32Array(16000), sampleRate: 16000 }), e => /needs a listening model/.test(e.title) && /Vision & listening models/.test(e.action));
    U.setRoute('off');
    assert.deepStrictEqual(U.where().where, 'off');
  } finally { R.restore(); T.undo(); U.setRoute('local'); US.ctx = CTX0; }
});

test('a clip with no sound track is listened to once and noted as such – not left waiting for a render (seen in Premiere, 19 Nov); pause() and forget() for the e2e test', async () => {
  project('Silent film');
  const keep = U.routes.sound, item = { id: 'n1', path: tmp('VID-0000.mp4'), name: 'VID-0000.mp4', duration: 5 };
  U.routes.sound = async () => { const e = new Error('can’t read VID-0000.mp4 (ffmpeg: ffmpeg gave no sound: Stream map \'\' matches no streams.)'); e.code = 'NOT_FROM_FILES'; throw e; };
  try {
    const r = await U.analyse(item, { only: ['listening'] });
    const rec = U.peek(item.path);
    assert.deepStrictEqual([r.did.listening, r.skipped, rec.listening.done, rec.listening.noTrack, rec.sound.label], [true, '', true, true, 'no sound track']);
    assert.deepStrictEqual(U.needs(rec).listening, false, 'nothing left to do');
    // forget() takes everything kept about a clip away, unforget() puts it back
    const saved = U.forget(item.path);
    assert.strictEqual(U.peek(item.path), null);
    U.unforget(saved); U.reset();
    assert.strictEqual(U.peek(item.path).sound.label, 'no sound track');
    assert.ok(U.kept().some(k => k.name === 'VID-0000.mp4' && /built-in/.test(k.heard)));
    // pause(): the background does nothing until released
    const release = await U.pause();
    U.queue.items = [item]; U.queue.listed = true; U.queue.project = '/p/Silent film.prproj';
    assert.strictEqual(await U.tick(), false);
    release();
  } finally { U.routes.sound = keep; US.ctx = CTX0; }
});

test('a model that thinks first (Gemma 4): thinking is switched off for the helper; thoughts are never taken for the answer; one more try with more room; “ran out of room” said plainly', async () => {
  const seen = [];
  let mode = 'think-then-answer';
  const s = await new Promise(res => { const x = http.createServer((req, rs) => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => {
    const body = JSON.parse(b); seen.push(body); rs.setHeader('content-type', 'application/json');
    // the first try: all thoughts, no answer, cut off – as Gemma 4 E2B did in Premiere
    const thinking = { choices: [{ finish_reason: 'length', message: { content: '', reasoning_content: 'The stills show… {"shots":[{"from":0,"to":9,"description":"WRONG – from the thoughts"}]}' } }], usage: { completion_tokens: body.max_tokens } };
    const answer = { choices: [{ finish_reason: 'stop', message: { content: '{"shots":[],"events":[]}', reasoning_content: '' } }] };
    rs.end(JSON.stringify(mode === 'always-thinks' || seen.length === 1 ? thinking : answer));
  }); }); x.listen(0, '127.0.0.1', () => res(x)); });
  const url = `http://127.0.0.1:${s.address().port}`;
  try {
    const r = await US.ai.localAt({ url, model: 'gemma-4-e2b', system: 's', user: ['Still:', { image: { data: 'QUJD', w: 8, h: 8 } }], schema: { type: 'object' }, maxTokens: 1000, feature: 'Seeing footage' });
    assert.deepStrictEqual(r, { shots: [], events: [] }, 'the answer, never the thoughts');
    assert.strictEqual(seen.length, 2, 'asked once more');
    assert.ok(seen.every(b => b.reasoning_effort === 'none' && b.chat_template_kwargs.enable_thinking === false), 'thinking is switched off in every request to the helper');
    assert.deepStrictEqual(seen.map(b => b.max_tokens), [1000, 3000], 'with three times the room the second time');
    // it still only thinks: said plainly, with what happened in the details – and not asked a third time
    mode = 'always-thinks'; seen.length = 0;
    await assert.rejects(() => US.ai.localAt({ url, model: 'gemma-4-e2b', system: 's', user: 'x', maxTokens: 500 }), e => /ran out of room before answering/.test(e.title) && /thinking/.test(e.action) && /reasoning_content/.test(e.detail));
    assert.strictEqual(seen.length, 2);
    // the helper itself is started with thinking off, and vision requests have room to answer
    const T = tinyCatalogue(), spawned = [];
    try {
      const spawn = (exe, args) => { const p = new EventEmitter(); p.pid = 0; p.stderr = new EventEmitter(); const srv = http.createServer((q, rs) => { rs.writeHead(200); rs.end('{}'); }); srv.listen(+args[args.indexOf('--port') + 1], '127.0.0.1'); p.kill = () => { srv.close(); p.emit('exit'); }; spawned.push(args); return p; };
      await M.start('tiny', { spawn });
      const a = spawned[0];
      assert.deepStrictEqual([a[a.indexOf('--reasoning') + 1], a[a.indexOf('--reasoning-budget') + 1]], ['off', '0']);
    } finally { T.undo(); }
    assert.ok(P.visionRequest({ name: 'c', duration: 30 }, [STILL(1), STILL(2), STILL(3), STILL(4)]).maxTokens >= 1500);
  } finally { s.close(); }
});

// a stand-in Ollama: both of its lists name the same models (one with “:latest”, one in capitals), and it says what each can take
function fakeOllama(models) {
  return new Promise(res => { const x = http.createServer((req, rs) => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => {
    rs.setHeader('content-type', 'application/json');
    if (req.url === '/api/tags') return rs.end(JSON.stringify({ models: Object.keys(models).map(name => ({ name })) }));
    if (req.url === '/v1/models') return rs.end(JSON.stringify({ data: Object.keys(models).map(id => ({ id })) }));
    if (req.url === '/api/show') { const m = models[JSON.parse(b).model]; return m ? rs.end(JSON.stringify({ capabilities: m })) : (rs.writeHead(404), rs.end('{}')); }
    rs.writeHead(404); rs.end('{}');
  }); }); x.listen(0, '127.0.0.1', () => res(x)); });
}

test('models on this computer: with Qwen 3.5 in Ollama and Gemma 4 E2B from Ultra Studio, every model is listed once – in the list and in each job’s picker', async () => {
  const T = tinyCatalogue('gemma-4-e2b', 'Gemma 4 E2B');
  const s = await fakeOllama({ 'qwen3.5:4b': ['completion', 'vision'], 'llama3.2:latest': ['completion'] });
  const keepUrl = US.settings.get('ai.localUrl'), keepText = US.settings.get('ai.localModel'), keepLook = US.settings.get('footage.localModel'), keepWith = US.settings.get('footage.with');
  US.settings.set('ai.localUrl', `http://127.0.0.1:${s.address().port}`);
  try {
    // the editor had chosen Qwen for both jobs before – written a little differently each time
    US.settings.set('ai.localModel', 'Qwen3.5:4b'); US.settings.set('footage.localModel', 'qwen3.5:4b'); US.settings.set('understand.visionModel', 'own');
    assert.strictEqual(M.sameId('Llama3.2:latest'), M.sameId('llama3.2'), 'the same model under two spellings is one model');
    const inv = await M.inventory();
    assert.deepStrictEqual(inv.server, { running: true, app: 'Ollama' });
    assert.deepStrictEqual(inv.models.map(m => [m.name, m.from, m.can.text, m.can.look, m.can.listen]),
      [['Gemma 4 E2B', 'Ultra Studio', false, true, true], ['Qwen 3.5 (4B)', 'Ollama', true, true, false], ['llama3.2:latest', 'Ollama', true, false, false]], 'three models, each once, with what each can do');
    // the lists doubled (both of the app's lists, different case, the chosen one again): still once each
    const doubled = M.inventoryFrom({ status: { ok: true, kind: 'ollama' }, names: ['qwen3.5:4b', 'QWEN3.5:4B', 'llama3.2:latest', 'llama3.2'], caps: {}, chosen: M.jobs() });
    assert.deepStrictEqual(doubled.models.map(m => m.name), ['Gemma 4 E2B', 'Qwen 3.5 (4B)', 'llama3.2:latest']);
    const P = M.pickers(inv);
    const count = (job, re) => P[job].options.filter(o => re.test(o.label)).length;
    for (const job of ['text', 'look']) { assert.strictEqual(count(job, /Qwen/i), 1, job + ': Qwen once'); assert.strictEqual(count(job, /Gemma/), 1, job + ': Gemma once'); assert.strictEqual(count(job, /llama3/), 1, job + ': llama once'); }
    assert.deepStrictEqual(P.text.options.map(o => [o.label, !!o.disabled]), [['None chosen', false], ['Qwen 3.5 (4B) – from Ollama', false], ['llama3.2:latest – from Ollama', false], ['Gemma 4 E2B – from Ultra Studio (looks and listens only)', true]]);
    assert.deepStrictEqual(P.look.options.map(o => [o.label, !!o.disabled]), [['Off', false], ['Gemma 4 E2B', false], ['Qwen 3.5 (4B) – from Ollama', false], ['llama3.2:latest – from Ollama (text only – can’t look)', true]]);
    assert.deepStrictEqual(P.listen.options.map(o => o.label), ['Built-in listening (recommended)', 'Built-in, then Gemma 4 E2B (slow, experimental)']);
    assert.deepStrictEqual([P.text.value, P.look.value, P.listen.value], ['qwen3.5:4b', 'own:qwen3.5:4b', 'builtin'], 'what is chosen now is shown as chosen, however the setting spelt it');
    // one setting per job: the picker's choice is what every tool uses – the looking plan and the older stills describer alike
    assert.deepStrictEqual([U.plan().vision.kind, U.plan().vision.own], ['own', 'qwen3.5:4b']);
    US.settings.set('footage.with', 'local');
    assert.deepStrictEqual([US.footage.looker().where, US.footage.looker().label, US.footage.looker().helper], ['local', 'qwen3.5:4b (on this computer)', undefined]);
    M.setJob('look', 'us:gemma-4-e2b');
    assert.deepStrictEqual([U.plan().vision.kind, U.plan().vision.label, US.footage.looker().helper, US.footage.looker().label], ['helper', 'Gemma 4 E2B', 'gemma-4-e2b', 'Gemma 4 E2B (on this computer)'], 'Ultra Studio’s own model looks for both – no Ollama needed');
    assert.strictEqual(M.pickers(await M.inventory()).look.value, 'us:gemma-4-e2b');
    M.setJob('text', 'llama3.2:latest'); assert.strictEqual(US.settings.get('ai.localModel'), 'llama3.2:latest');
    M.setJob('listen', 'gemma-4-e2b'); assert.strictEqual(M.jobs().listen, 'gemma-4-e2b');
    M.setJob('look', ''); assert.deepStrictEqual([M.jobs().look, U.plan().vision.kind], ['', 'none']);
    // the app not running: the model chosen for a job is still listed, once, and said to be missing just now
    const gone = M.inventoryFrom({ status: { ok: false, kind: '' }, names: [], chosen: { text: 'llama3.2:latest', look: 'own:llama3.2' } });
    assert.deepStrictEqual(gone.models.filter(m => m.from !== 'Ultra Studio').map(m => [m.name, m.here, m.from]), [['llama3.2:latest', false, 'Ollama or LM Studio']]);
    assert.ok(/not found just now/.test(M.pickers(gone).text.options[1].label));
  } finally { s.close(); T.undo(); US.settings.set('ai.localUrl', keepUrl); US.settings.set('ai.localModel', keepText || ''); US.settings.set('footage.localModel', keepLook || ''); US.settings.set('footage.with', keepWith); US.settings.set('understand.listenModel', 'builtin'); }
});

test('the older stills describer looks with Ultra Studio’s own model through the helper when that is the one chosen (no Ollama)', async () => {
  const T = tinyCatalogue('gemma-4-e2b', 'Gemma 4 E2B'), asked = [];
  const keepWith = US.settings.get('footage.with'), keepStart = M.start, keepAt = US.ai.localAt, keepGrab = US.footage.grab;
  US.settings.set('footage.with', 'local'); US.settings.set('footage.localModel', '');
  M.start = async id => { asked.push(['start', id]); return 'http://127.0.0.1:1'; };
  US.ai.localAt = async req => { asked.push(['ask', req.url, req.model, req.user.filter(b => b.image).length]); return { description: 'A river at dusk.', shot: 'wide', setting: 'a river', people: 'no one', action: '', text: '', tags: ['river'] }; };
  US.footage.grab = async (it, times) => ({ stills: times.map(STILL), how: 'panel' });
  const item = { id: 'f1', kind: 'video', path: tmp('DJI_9.mp4'), name: 'DJI_9.mp4', duration: 6 };
  try {
    const r = await US.footage.describe(job, [item], { ask: false });
    assert.ok(r.described === 1 && /described by Gemma 4 E2B \(on this computer\)/.test(r.summary), r.summary);
    assert.deepStrictEqual(asked, [['start', 'gemma-4-e2b'], ['ask', 'http://127.0.0.1:1', 'gemma-4-e2b', 1]]);
  } finally { M.start = keepStart; US.ai.localAt = keepAt; US.footage.grab = keepGrab; US.settings.set('footage.with', keepWith); T.undo(); }
});

test('Settings in jsdom with Qwen 3.5 in Ollama and Ultra Studio’s Gemma 4 E2B: each model once per picker and once in the one list; the writing model is chosen in the AI card only; questions about a clip say who looks', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'models-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let o; try { o = JSON.parse(last); } catch (e) { throw new Error('models-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  assert.deepStrictEqual(o.errors, []);
  // every picker that names a model names it once
  assert.deepStrictEqual(o.selects.map(s => [s.section, s.job, s.qwen, s.gemma, s.llama]), [['ai', '', 1, 1, 1], ['und-choose', 'look', 1, 1, 1], ['und-choose', 'listen', 0, 1, 0], ['delivery', '', 0, 1, 0]]);   // the last: Story › Listen to delivery chooses its own listening model, per project
  assert.ok(o.selects.slice(0, 2).every(s => s.chosen === 'Qwen 3.5 (4B) – from Ollama'), 'the model in use is shown as chosen, with where it comes from');
  // one list, in one section: each model a single row (in 1.3.40 Qwen had a row and a dropdown entry in Footage, and another in Vision & listening models)
  assert.deepStrictEqual(o.rows.map(x => x.section), ['und-choose', 'und-choose', 'und-choose', 'und-choose']);
  assert.deepStrictEqual(o.rows.map(x => x.title), ['Gemma 4 E2Bnot used', 'Qwen 3.5 (4B)from Ollamaused for reading and writing and looking', 'llama3.2:latestfrom Ollamanot used', 'SmolVLM2 500Moptional extra']);
  assert.ok(o.mac.shown === o.mac.here && o.mac.on === o.mac.here, 'the switch for this Mac’s own hearing: on a Mac only, and on as it comes');
  assert.deepStrictEqual(o.jobs, ['Seeing', 'Quick checks', 'Finding shots', 'Who is speaking', 'Listening']);
  assert.deepStrictEqual(o.explains, { what: true, optional: true, writing: true, app: true }, 'what it is, that nothing here needs choosing, and where the writing model is');
  assert.deepStrictEqual(o.buttons, { here: ['Delete', 'Remove', 'Remove'], more: ['Download (437 MB)'] }, 'nothing is lost: Ultra Studio’s can be deleted, Ollama’s removed, the rest downloaded');
  assert.deepStrictEqual(o.footage, { downloads: 0, who: true, now: true, permission: [false, true] });
  assert.deepStrictEqual(o.aiCard, { label: true, points: true, offline: true, address: true, find: true });
  assert.deepStrictEqual(o.stays, [true, true], 'a dropdown stays open, or closed, when the section is drawn again – also one opened by a link from another screen');
  assert.deepStrictEqual(o.oneSetting, { setting: 'llama3.2:latest', listed: 'llama3.2:latestfrom Ollamaused for reading and writing' }, 'chosen in the AI card, shown in the list: one setting');
});
