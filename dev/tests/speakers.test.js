// Who is speaking when (US.speakers, js/core/speakers.js): the program's answer read and trimmed, lines given to who
// says most of them, long files in parts with the same people throughout, the temporary WAV always deleted, Stop and the
// time limit; its own program installed, checked, tried, updated and deleted like the helper; and Story's “Tell the
// voices apart” with it: names, joining and Undo as before, today's way when it isn't here or chosen. No model needed:
// the program is a stand-in.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const { load, test, ROOT } = require('./harness');
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const story = n => `js/tools/22-story${n}.js`;
const US = load(['time', 'audio', 'dsp', 'vision', 'transcript', 'ai', 'ai-helper', 'understand-models', 'understand', 'delivery', 'find', 'speakers', 'ui', 'app', ...['-glossary', '-board', '-export', '-timeline', '-narrative', '-moments', '-ai', '-context', '-voices', ''].map(story)]);
const M = US.models, K = US.speakers, P = K._pure, V = US.storyVoices, SR = 16000, KEY = M.platformKey(), win = process.platform === 'win32';
const near = (a, b, d = 0.02) => Math.abs(a - b) <= d;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const answer = segs => JSON.stringify({ file: 'x.wav', segments: segs.map(([start, end, speaker]) => ({ start, end, speaker })) });
const newJob = () => { const j = { id: 'job-' + Math.random(), stopped: false, set() {}, progress() {}, busy() {}, range() {}, check() { if (j.stopped) throw new US.UserError('CANCELLED'); } }; return j; };
const temps = () => fs.readdirSync(US.fsx.tempDir()).filter(f => /^speakers-/.test(f));

/** A list with a tiny model for speakers, as if downloaded, and its program: a shell script (not on Windows). */
function stage({ script = '#!/bin/sh\nexit 0\n', program = true } = {}) {
  const body = 'speaker-model', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-speakers-'));
  const man = { version: 5, runtime: { id: 'llama-server', version: 't1', builds: { [KEY]: { name: 'h.tar.gz', url: 'https://github.com/x/h.tar.gz', bytes: 3, sha256: 'a'.repeat(64), exe: 'bin/llama-server' } } },
    runtimes: { 'nemo-speech': { id: 'nemo-speech', name: 'Program', short: 'the program that tells speakers apart', version: '0.3.1', builds: { [KEY]: { name: 'n.tar.gz', url: 'https://github.com/x/n.tar.gz', bytes: 3, sha256: 'b'.repeat(64), exe: 'nemo-0.3.1/bin/nemo-speech' } } } },
    models: [{ id: 'ears', name: 'Ears', use: ['speakers'], runtime: 'nemo-speech', version: '1', licence: 'MIT', source: 'https://huggingface.co/x/y', memory: 'little', what: 'test', files: [{ role: 'model', name: 'ears.gguf', url: 'https://huggingface.co/x/y/resolve/main/ears.gguf', bytes: body.length, sha256: sha(body) }] }] };
  US.settings.set('understand.modelsDir', dir); US.settings.set('understand.catalogue', man);
  const m = M.get('ears'); fs.mkdirSync(M.modelDir(m), { recursive: true }); fs.writeFileSync(path.join(M.modelDir(m), 'ears.gguf'), body);
  const exe = path.join(dir, 'nemo-speech-0.3.1', 'nemo-0.3.1', 'bin', 'nemo-speech');
  if (program) { fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, script, { mode: 0o755 }); }
  US.settings.set('understand.speakersModel', 'ears');
  const run = K.run, host = US.host.call;
  return { man, dir, exe, m, undo() { K.run = run; US.host.call = host; for (const k of ['catalogue', 'cataloguePending']) US.settings.set('understand.' + k, null); for (const k of ['modelsDir', 'speakersModel', 'helperSkip', 'helperSkip.nemo-speech']) US.settings.set('understand.' + k, ''); fs.rmSync(dir, { recursive: true, force: true }); } };
}
/** Sound where each person is a steady level of their own: turns [[person 1…, from, to]] */
function sound(turns, seconds) { const d = new Float32Array(Math.round(seconds * SR)); for (const [who, a, b] of turns) d.fill(who / 10, Math.round(a * SR), Math.round(b * SR)); return d; }
/** A stand-in for the program that really reads the WAV: hears those levels, numbers people in the order they come, and pads each turn as the real one does. */
function ears(seen = []) {
  return async (m, wav) => {
    const r = await US.audio.readWav(wav, { targetRate: SR }), ids = new Map(), segs = [], step = SR / 100; let cur = 0, from = 0;
    seen.push({ wav, seconds: r.duration });
    for (let i = 0; i <= r.data.length; i += step) {
      const lvl = i < r.data.length ? Math.round(r.data[i] * 10) : 0;
      if (lvl === cur) continue;
      if (cur) { if (!ids.has(cur)) ids.set(cur, ids.size + 1); segs.push([Math.max(0, from / SR - P.LEAD), i / SR + P.TAIL, ids.get(cur)]); }
      cur = lvl; from = i;
    }
    return answer(segs);
  };
}

test('the program’s answer: its lead-in and tail taken off, in time order; anything that isn’t an answer is refused', () => {
  const t = P.parse(answer([[5.76, 8.09, 2], [0, 4.09, 1], [9, 9.3, 1]]), 8);
  assert.deepStrictEqual(t.map(x => x.who), [1, 2], 'a turn that was only padding is gone');
  assert.ok(t[0].start === 0 && near(t[0].end, 4) && near(t[1].start, 6) && near(t[1].end, 8));
  assert.deepStrictEqual(P.parse(answer([])), [], 'nobody speaks');
  for (const x of ['', 'oops', '{}', '{"segments":[{"start":1,"end":2}]}', '{"segments":[{"start":"1","end":2,"speaker":1}]}', '{"segments":[null]}']) assert.throws(() => P.parse(x), e => e instanceof US.UserError && /can’t be used/.test(e.title), x);
});

test('lines: each goes to the one who speaks most of it; talking over each other evenly, or nobody heard, is unsure', () => {
  const turns = [{ start: 0, end: 4, who: 1 }, { start: 4.2, end: 9, who: 2 }, { start: 8, end: 9, who: 1 }, { start: 20, end: 24, who: 1 }, { start: 20, end: 23.5, who: 2 }, { start: 40, end: 40.1, who: 2 }];
  const got = K.mapLines([{ id: 'c', start: 20, end: 24 }, { id: 'a', start: 0.2, end: 4.3 }, { id: 'b', start: 4.3, end: 9 }, { id: 'd', start: 30, end: 33 }, { id: 'e', start: 39, end: 42 }], turns);
  assert.deepStrictEqual(Object.keys(got).sort(), ['a', 'b']);
  assert.ok(got.a.who === 1 && got.a.sure > 0.95 && got.b.who === 2 && got.b.sure > 0.8 && got.b.sure < 0.85);
  // a very long turn that began long before the line still counts
  const long = [{ start: 0, end: 600, who: 1 }].concat(Array.from({ length: 50 }, (_, i) => ({ start: 601 + i, end: 601.5 + i, who: 2 })));
  assert.strictEqual(K.mapLines([{ id: 'x', start: 590, end: 598 }], long).x.who, 1);
});

test('long files: parts that overlap and are even; the people matched one to one; everyone sampled where nobody else speaks', () => {
  assert.deepStrictEqual(P.partsOf(3600), [[0, 3600]], 'an hour is heard whole');
  for (const secs of [3800, 7200, 20000]) {
    const ps = P.partsOf(secs);
    assert.ok(ps.length > 1 && ps[0][0] === 0 && ps[ps.length - 1][1] === secs);
    ps.forEach(([a, b], i) => { assert.ok(b - a <= P.PARTS.part + 1 && b - a > 1200, secs + ': ' + ps); if (i) assert.ok(near(ps[i - 1][1] - a, P.PARTS.overlap, 0.01)); });
  }
  const s = P.samples([{ start: 0, end: 30, who: 1 }, { start: 25, end: 40, who: 2 }, { start: 50, end: 58, who: 1 }, { start: 60, end: 61.5, who: 1 }, { start: 70, end: 71, who: 2 }], 9);
  assert.deepStrictEqual(s, [{ who: 1, pieces: [[50, 58], [60, 61]] }], 'only turns nobody talks over; someone with too little isn’t sampled');
  const got = P.match([1, 2, 3], [{ now: 1, was: 2, secs: 9 }, { now: 2, was: 2, secs: 4 }, { now: 2, was: 1, secs: 3 }, { now: 3, was: 1, secs: 0.4 }], 3);
  assert.deepStrictEqual(Array.from(got).sort(), [[1, 2], [2, 1], [3, 3]], 'the longest first; too little said together is a new person');
});

test('a long file: the same people under the same numbers in every part, also someone who was away for a whole part; one WAV at a time, all deleted', async () => {
  const S = stage(), seen = [], small = { whole: 60, part: 50, overlap: 6, sample: 5, gap: 1 };
  try {
    // 2 speaks early and then only at the very end; 3 first comes in later; the first one heard differs from part to part
    const turns = [[1, 1, 8], [2, 9, 17], [1, 18, 30], [1, 40, 49], [3, 52, 60], [1, 61, 70], [3, 72, 90], [1, 92, 99], [3, 101, 110], [2, 111, 125], [1, 126, 139]], data = sound(turns, 140);
    const r = await K.turnsIn(data, { job: newJob(), name: 'Long', P: small, run: ears(seen) });
    assert.ok(r.parts === 4 && seen.length === 4, 'parts: ' + r.parts);
    const says = t => { const x = r.turns.filter(y => y.start < t && y.end > t); return x.length === 1 ? x[0].who : 0; };
    const to = new Map(); for (const [who, a, b] of turns) { for (const t of [a + 0.5, (a + b) / 2, b - 0.5]) { const w = says(t); if (!to.has(who)) to.set(who, w); assert.strictEqual(w, to.get(who), `person ${who} at ${t} s: ${JSON.stringify(r.turns)}`); } }
    assert.strictEqual(new Set(to.values()).size, 3);
    assert.strictEqual(r.turns.length, turns.length, 'a turn across a join is one turn');
    assert.deepStrictEqual(temps(), []);
  } finally { S.undo(); }
});

test('a clip: heard once and kept for that file, in the media’s own seconds; a line in What was sent to AI, also said when it fails; the WAV deleted whatever happens', async () => {
  const S = stage(), seen = [], file = path.join(S.dir, 'iv.wav'), item = { id: 'c1', path: file, name: 'iv.wav' };
  try {
    fs.writeFileSync(file, US.audio.wavBytes(sound([[1, 1, 4], [2, 5, 9]], 10)));
    US.host.call = async () => { throw new Error('no editor'); };
    K.run = async (...a) => { assert.strictEqual(temps().length, 1); return ears(seen)(...a); };
    const before = US.ai.sent.list().length, r = await K.forItem(item, { job: newJob() });
    assert.deepStrictEqual(r.turns.map(t => [t.who, Math.round(t.start), Math.round(t.end)]), [[1, 1, 4], [2, 5, 9]]);
    const line = US.ai.sent.list()[0];
    assert.ok(US.ai.sent.list().length === before + 1 && line.provider === 'local' && line.model === 'Ears' && line.feature === 'Who is speaking' && line.ok, JSON.stringify(line));
    const again = await K.forItem(item, { job: newJob() }); assert.ok(seen.length === 1 && again.key === r.key && again.turns.length === 2, 'kept');
    // only part of the clip: heard for itself, and its times are still the media's
    US.host.call = async n => { if (n === 'audioClipRange') return { 'in': 4.5, out: 10, duration: 10 }; throw new Error('no ' + n); };
    const fi = US.audio.forItem; US.audio.forItem = async () => ({ data: sound([[2, 0.5, 4.5]], 5.5), sr: SR, offset: 4.5 });
    try { const p = await K.forItem(item, { job: newJob() }); assert.ok(p.key !== r.key && near(p.turns[0].start, 5, 0.05) && near(p.turns[0].end, 9, 0.05), JSON.stringify(p.turns)); } finally { US.audio.forItem = fi; }
    US.host.call = async () => { throw new Error('no editor'); };
    // it fails, and it is stopped: nothing kept, nothing left behind
    fs.writeFileSync(file, US.audio.wavBytes(sound([[1, 1, 4]], 11)));
    K.run = async () => { throw new US.UserError('AI_FAILED', { title: 'no', detail: 'broke' }); };
    await assert.rejects(K.forItem(item, { job: newJob() })); assert.deepStrictEqual([temps(), US.ai.sent.list()[0].ok, US.ai.sent.list()[0].error], [[], false, 'broke']);
    US.settings.set('ai.sentLog', false); K.run = ears(seen);
    try { const n = US.ai.sent.list().length; assert.strictEqual((await K.forItem(item, { job: newJob() })).turns.length, 1); assert.strictEqual(US.ai.sent.list().length, n, 'with that list switched off it works and nothing is written'); } finally { US.settings.set('ai.sentLog', true); }
    US.settings.set('understand.speakersModel', 'off'); assert.strictEqual(K.on(), null);
    await assert.rejects(K.forItem(item, {}), e => /no model for who is speaking/.test(e.title));
  } finally { S.undo(); }
});

test('what the model hears never has digital silence in it: a soft hiss under everything, the same every time, and the voices as they were', async () => {
  const f = path.join(US.fsx.tempDir(), 'speakers-hiss.wav'), voice = sound([[3, 2, 3]], 5);
  try {
    assert.strictEqual(await P.writeWav(f, voice, [[0, 5], null, [2, 3]]), 7);
    const a = fs.readFileSync(f), d = (await US.audio.readWav(f, { targetRate: SR })).data, db = (x, y) => { let t = 0; for (let i = x * SR; i < y * SR; i++) t += d[i] * d[i]; return 10 * Math.log10(t / ((y - x) * SR)); };
    for (const [x, y] of [[0, 2], [3, 5], [5, 6]]) assert.ok(near(db(x, y), -57, 0.5), `${x}–${y} s: ${db(x, y)} dB`);
    assert.ok(near(db(2, 3), 20 * Math.log10(0.3), 0.1) && near(db(6, 7), 20 * Math.log10(0.3), 0.1), 'the voices as loud as before');
    let run = 0, most = 0; for (const v of d) { run = v === 0 ? run + 1 : 0; most = Math.max(most, run); } assert.ok(most < 8, 'no silent stretch');
    await P.writeWav(f, voice, [[0, 5], null, [2, 3]]); assert.ok(a.equals(fs.readFileSync(f)), 'the same sound is heard the same way each time');
    assert.ok(voice[0] === 0 && voice[SR * 4] === 0, 'the sound itself isn’t changed');
  } finally { fs.unlinkSync(f); }
});

test('running the program: always with the model file and the measured preset, from a folder with no names in it; Stop, the time limit and a failure all end it and say so', async () => {
  const a = P.args('m.gguf', 'x.wav');
  assert.deepStrictEqual(a, ['diarize', 'x.wav', '--model', 'm.gguf', '--preset', 'v3-offline', '--format', 'json', '--quiet']);
  assert.ok(P.limitFor(0) >= 60000 && P.limitFor(3600) > 3600e3);
  if (win) return;   // the stand-in program is a shell script
  const S = stage({ script: '#!/bin/sh\nif [ -f "$2" ] && [ -f "$4" ]; then printf \'{"segments":[{"start":0.24,"end":2.09,"speaker":1}],"args":"%s"}\' "$*"; else echo "missing: $2 $4" >&2; exit 3; fi\n' }), wav = path.join(US.fsx.tempDir(), 'speakers-test.wav');
  const gone = async pid => { for (let i = 0; i < 50; i++) { try { process.kill(pid, 0); } catch (e) { return true; } await new Promise(r => setTimeout(r, 50)); } return false; };
  try {
    fs.writeFileSync(wav, 'x');
    let how = null; const spawn = (exe, args, o) => { how = { exe, args, o }; const p = cp.spawn(exe, args, o); how.pid = p.pid; return p; };
    const out = JSON.parse(await K.run(S.m, wav, { spawn }));
    assert.ok(out.segments.length === 1 && how.exe === S.exe && how.o.windowsHide === true && how.o.cwd === path.dirname(US.fsx.tempDir()));
    assert.strictEqual(how.args[1], path.join('temp', 'speakers-test.wav'), 'a short path from the folder it is started in');
    fs.unlinkSync(wav); await assert.rejects(K.run(S.m, wav), e => /couldn’t listen/.test(e.title) && /missing/.test(e.detail) && !/missing/.test(e.title + e.action));
    fs.writeFileSync(S.exe, '#!/bin/sh\nexec sleep 30\n', { mode: 0o755 });
    const job = newJob(), t0 = Date.now(), p = K.run(S.m, wav, { job, spawn }); setTimeout(() => { job.stopped = true; }, 100);
    await assert.rejects(p, e => e.code === 'CANCELLED'); assert.ok(Date.now() - t0 < 4000 && await gone(how.pid), 'stopped, and gone');
    await assert.rejects(K.run(S.m, wav, { limitMs: 200, spawn }), e => /took too long/.test(e.title)); assert.ok(await gone(how.pid));
    const h = K.run(S.m, wav, { spawn }); setTimeout(() => US.bus.emit('hard-stop'), 50); await assert.rejects(h, e => e.code === 'CANCELLED');
    // deleting the model while it works: it is stopped first, and its program goes with it
    const d = K.run(S.m, wav, { spawn }); d.catch(() => {}); M.remove('ears'); await assert.rejects(d); assert.ok(await gone(how.pid) && !M.runtimeOf('nemo-speech').installed() && K.on() === null);
    assert.ok(!fs.existsSync(path.join(S.dir, 'ears-v1')) && !fs.readdirSync(S.dir).some(n => /^nemo-speech-/.test(n)) && US.settings.get('understand.speakersModel') === '');
  } finally { try { fs.unlinkSync(wav); } catch (e) { /* gone */ } S.undo(); }
});

test('the catalogue: the model and its program for each computer, from their makers with sizes and checksums; a list whose program doesn’t check out is never believed', () => {
  const m = M.BUILTIN.models.find(x => x.use.includes('speakers')), rt = M.BUILTIN.runtimes[m.runtime];
  assert.ok(m.runtime === 'nemo-speech' && /resolve\/[0-9a-f]{40}\//.test(m.files[0].url) && M.BUILTIN.version === 2 && M.recommended('speakers') === m);
  assert.deepStrictEqual(Object.keys(rt.builds).sort(), ['darwin-arm64', 'darwin-x64', 'win32-x64']);
  for (const [k, b] of Object.entries(rt.builds)) assert.ok(b.url.includes('/NVIDIA/NeMo-Speech.cpp/releases/download/v' + rt.version + '/') && b.url.endsWith(b.name) && b.exe.startsWith(b.name.replace(/\.(zip|tar\.gz)$/, '/bin/')) && /\.exe$/.test(b.exe) === /^win/.test(k), k);
  const spoil = f => { const x = JSON.parse(JSON.stringify(M.BUILTIN)); f(x, x.runtimes['nemo-speech'].builds['win32-x64']); return M.validManifest(x); };
  assert.ok(spoil(() => {}));
  const bad = { url: (x, b) => { b.url = 'https://example.com/a.zip'; }, http: (x, b) => { b.url = b.url.replace('https', 'http'); }, sum: (x, b) => { b.sha256 = 'abc'; }, bytes: (x, b) => { b.bytes = 0; }, exe: (x, b) => { b.exe = '../../evil.exe'; }, name: (x, b) => { b.name = '../a.zip'; },
    version: x => { x.runtimes['nemo-speech'].version = '../x'; }, missing: x => { delete x.runtimes['nemo-speech']; }, none: x => { delete x.runtimes; }, list: x => { x.runtimes = []; }, helper: x => { x.runtimes['helper-x'] = x.runtimes['nemo-speech']; }, folder: x => { x.runtimes['../x'] = x.runtimes['nemo-speech']; }, proto: x => { x.models[0].runtime = 'constructor'; } };
  for (const [k, f] of Object.entries(bad)) assert.strictEqual(spoil(f), false, k);
  assert.ok(/'speakers'/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')), 'index.html loads js/core/speakers.js');
});

test('its program: downloaded with the model, checked and tried before it counts; a newer one replaces it only once it has run, and not while the old one is working; the helper isn’t touched', async () => {
  if (win) return;
  const S = stage({ program: false }), src = fs.mkdtempSync(path.join(os.tmpdir(), 'us-nemo-'));
  const pack = (v, script) => { const d = path.join(src, v, `nemo-${v}`, 'bin'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'nemo-speech'), script, { mode: 0o755 }); const f = path.join(src, v + '.tar.gz'); cp.execFileSync('/usr/bin/tar', ['-czf', f, '-C', path.join(src, v), `nemo-${v}`]); const body = fs.readFileSync(f); return { body, b: { name: 'n.tar.gz', url: 'https://github.com/x/n.tar.gz', bytes: body.length, sha256: sha(body), exe: `nemo-${v}/bin/nemo-speech` } }; };
  const put = (v, x) => { const d = path.join(S.dir, `nemo-speech-${v}.new`); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'n.tar.gz'), x.body); };   // already “downloaded”
  const listWith = (v, x, version) => { const n = JSON.parse(JSON.stringify(M.manifest())); n.version = version; n.runtimes['nemo-speech'].version = v; n.runtimes['nemo-speech'].builds[KEY] = x.b; return n; };
  const R = M.runtimeOf('nemo-speech'), dirs = () => fs.readdirSync(S.dir).filter(n => /^nemo-speech-/.test(n));
  try {
    assert.ok(!R.installed() && K.on() === null, 'the model alone isn’t enough');
    US.settings.set('understand.speakersModel', '');
    const one = pack('0.3.1', '#!/bin/sh\nexit 0\n'); US.settings.set('understand.catalogue', listWith('0.3.1', one, 5)); put('0.3.1', one);
    await M.download('ears', newJob());
    assert.ok(R.installed() && !M.runtime.installed() && K.on().id === 'ears', 'its own program, not the helper; and chosen');
    assert.deepStrictEqual(dirs(), ['nemo-speech-0.3.1']);
    // 0.3.10 is newer than 0.3.9; an older one is never offered
    const two = pack('0.3.10', '#!/bin/sh\nexit 0\n'), old = listWith('0.2.99', pack('0.2.99', '#!/bin/sh\n'), 6);
    assert.deepStrictEqual(M.updatesIn(old).map(u => u.id), []);
    const next = listWith('0.3.10', two, 6); assert.deepStrictEqual(M.updatesIn(next).map(u => [u.id, u.from, u.to]), [['nemo-speech', '0.3.1', '0.3.10']]);
    US.settings.set('understand.cataloguePending', next); put('0.3.10', two);
    const busy = cp.spawn('/bin/sleep', ['30']); M.track(busy, 'ears');
    let done = false; const up = M.applyUpdates(newJob()).then(r => { done = true; return r; });
    await new Promise(r => setTimeout(r, 1500)); assert.ok(!done && dirs().includes('nemo-speech-0.3.1'), 'waits for the one at work');
    busy.kill(); assert.ok(/1 update downloaded/.test((await up).summary));
    assert.deepStrictEqual([dirs(), R.info().version, R.installed()], [['nemo-speech-0.3.10'], '0.3.10', true]);
    // one that won't run here: thrown away, not offered again, the one here stays
    const three = pack('0.4.0', '#!/bin/sh\nexit 1\n'); US.settings.set('understand.cataloguePending', listWith('0.4.0', three, 7)); put('0.4.0', three);
    assert.ok(/doesn’t run on this computer/.test((await M.applyUpdates(newJob())).summary));
    assert.deepStrictEqual([dirs(), R.info().version, M.pendingUpdates().length, US.settings.get('understand.helperSkip', '')], [['nemo-speech-0.3.10'], '0.3.10', 0, '']);
    // a list that drops the model and its program: what is here goes on working
    const without = JSON.parse(JSON.stringify(M.manifest())); without.version = 9; without.models = [Object.assign({}, S.man.models[0], { id: 'other', use: ['vision'], runtime: undefined })]; delete without.runtimes;
    const r = await M.checkUpdates({ fetch: async () => JSON.stringify(without) }); assert.ok(r.checked && M.manifest().version === 9);
    assert.ok(M.get('ears').retired && R.installed() && K.on().id === 'ears' && M.validManifest(M.manifest()));
  } finally { S.undo(); fs.rmSync(src, { recursive: true, force: true }); }
});

test('Settings: a picker of its own – Built-in, or the model; never offered for looking or listening; switching it off is kept', () => {
  const S = stage();
  try {
    const p = M.pickers(M.inventoryFrom({ chosen: M.jobs() }));
    assert.deepStrictEqual([p.speakers.value, p.speakers.options.map(o => o.label)], ['ears', ['Built-in – no model', 'Ears – from Ultra Studio']]);
    assert.ok(![p.look, p.listen, p.decide, p.find].some(x => x.options.some(o => /Ears/.test(o.label))) && p.text.options.some(o => o.disabled && /tells speakers apart only/.test(o.label)));
    M.setJob('speakers', ''); assert.deepStrictEqual([US.settings.get('understand.speakersModel'), M.jobs().speakers, K.on()], ['off', '', null]);
    M.setJob('speakers', 'ears'); assert.strictEqual(K.on().id, 'ears');
    const ui = fs.readFileSync(path.join(ROOT, 'js', 'tools', '99-understand.js'), 'utf8'); assert.ok(/'Who is speaking'/.test(ui) && /pick\('speakers'\)/.test(ui));
  } finally { S.undo(); }
});

/* ---------- Story ---------- */
const mk = (key, turns) => ({ key, name: key, path: '/m/' + key + '.wav', lines: turns.map(([who, a, b, text], i) => ({ id: key + i, start: a, end: b, speaker: 'Unknown', text, who })) });
const heardAs = (t, n = x => x) => t.lines.filter(l => l.who).map(l => ({ start: l.start, end: l.end, who: n(l.who) }));
/** Story with these interviews; what the model hears in each is `hears[key]`. */
function withStory(ts, hears) {
  const st0 = US.story, items = st0.resolveItems, forItem = K.forItem, asked = [];
  st0._useState({ transcripts: ts, speakers: {} });
  st0.resolveItems = async list => new Map(list.map(t => [t.key, 'item-' + t.key]));
  K.forItem = async (item, o) => { asked.push(item.name); const h = hears[item.name]; if (h instanceof Error) throw h; return { turns: h, parts: 1, key: 'heard-' + item.name }; };
  return { asked, st: () => US.story.state(), of: k => US.story.state().transcripts.find(t => t.key === k).lines.map(l => l.speaker), undo() { st0.resolveItems = items; K.forItem = forItem; } };
}
const A = () => mk('a', [[1, 0, 3, 'Where did you grow up?'], [2, 4, 12, 'In Leeds.'], [1, 13, 15, 'And then?'], [2, 16, 30, 'We moved.'], [0, 31, 33, 'Hm.']]);
const B = () => mk('b', [[2, 0, 3, 'What do you do?'], [1, 4, 12, 'I bake.'], [2, 13, 15, 'Why?'], [1, 16, 30, 'I like bread.']]);

test('Story with the model: every line its speaker, the interviewer one person across interviews; a line nobody clearly says keeps what it had; names, joining and Undo as before', async () => {
  const S = stage(), a = A(), b = B(), W = withStory([a, b], { a: heardAs(a), b: heardAs(b) });
  try {
    const r = await V.listen(newJob());
    assert.ok(/3 voices in 2 interviews · 1 line not clear, left as it was/.test(r.summary), r.summary);
    const [ask, ruth] = W.of('a'), [ask2, baker] = W.of('b');
    assert.ok(ask === ask2 && new Set([ask, ruth, baker]).size === 3);
    assert.deepStrictEqual(W.of('a'), [ask, ruth, ask, ruth, 'Unknown']);
    assert.ok(W.st().voiceID.interviewer === ask && W.st().speakers[ask].name === 'Interviewer' && W.st().voiceID.by === 'Ears');
    // names stay, and so does what the editor joined, when it is listened to again
    W.st().speakers[ruth].name = 'Ruth'; V.merge(baker, ruth);
    await V.listen(newJob()); assert.deepStrictEqual([W.of('a').slice(0, 2), W.of('b').slice(0, 2), W.st().speakers[ruth].name], [[ask, ruth], [ask, ruth], 'Ruth']);
    assert.strictEqual(W.st().voiceID.voices.length, 2);
    assert.strictEqual(V.undo(), 8); assert.deepStrictEqual([W.of('a'), W.st().voiceID, W.st().speakers[ruth]], [Array(5).fill('Unknown'), undefined, undefined]);
  } finally { W.undo(); S.undo(); }
});

test('two people the built-in way took for one are two with the model, and the name given stays with the one who speaks more; going back keeps names too', async () => {
  const S = stage(), a = A(), W = withStory([a], { a: heardAs(a) });
  try {
    const st = W.st(); V.apply(st, st.transcripts, { voices: [{ key: 'Voice 1' }], lines: Object.fromEntries(a.lines.map(l => [l.id, { voice: 'Voice 1', sure: 0.5 }])) });
    st.voiceID = { voices: [{ key: 'Voice 1', centre: [1], interviews: ['a'] }] }; st.speakers['Voice 1'].name = 'Ruth';
    await V.listen(newJob());
    const got = W.of('a'); assert.deepStrictEqual(got.slice(0, 4), ['Voice 2', 'Voice 1', 'Voice 2', 'Voice 1']); assert.strictEqual(W.st().speakers['Voice 1'].name, 'Ruth');
    // back to the built-in way: its voices have other numbers, the lines say whose they are
    const res = V.keepKeys({ voices: [{ key: 'Voice 3', centre: [1] }, { key: 'Voice 4', centre: [2] }], interviewer: 'Voice 3', lines: { a0: { voice: 'Voice 3' }, a2: { voice: 'Voice 3' }, a1: { voice: 'Voice 4' }, a3: { voice: 'Voice 4' } } }, W.st().transcripts, W.st().voiceID.voices);
    assert.deepStrictEqual([res.lines.a0.voice, res.lines.a1.voice, res.interviewer, res.voices.map(v => v.key)], ['Voice 2', 'Voice 1', 'Voice 2', ['Voice 2', 'Voice 1']]);
  } finally { W.undo(); S.undo(); }
});

test('an interview that couldn’t be heard is said and its voices stay; when none could, the model’s own message; not chosen: today’s way, and the model isn’t asked', async () => {
  const S = stage(), a = A(), b = B(), hears = { a: heardAs(a), b: heardAs(b) }, W = withStory([a, b], hears);
  try {
    await V.listen(newJob()); const before = W.of('b'), n = W.st().voiceID.voices.length;
    hears.b = new US.UserError('AI_FAILED', { title: 'Ears couldn’t listen to this.' });
    const r = await V.listen(newJob()); assert.ok(/1 not heard/.test(r.summary)); assert.deepStrictEqual([W.of('b'), W.st().voiceID.voices.length, W.st().voiceID.skipped], [before, n, ['b']]);
    hears.a = []; await assert.rejects(V.listen(newJob()), e => /Ears couldn’t listen/.test(e.title));
    hears.a = new US.UserError('CANCELLED'); await assert.rejects(V.listen(newJob()), e => e.code === 'CANCELLED');
    M.setJob('speakers', ''); const asked = W.asked.length, fi = US.audio.forItem; US.audio.forItem = async () => ({ data: new Float32Array(SR * 40), sr: SR, offset: 0 });
    try { await V.listen(newJob()); } catch (e) { /* silence has no voices */ } finally { US.audio.forItem = fi; }
    assert.strictEqual(W.asked.length, asked);
  } finally { W.undo(); S.undo(); }
});
