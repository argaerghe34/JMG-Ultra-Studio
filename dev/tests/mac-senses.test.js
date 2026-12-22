// What a Mac can hear and see by itself (US.macSenses): windows turned into sounds with edges; long clips in pieces; a
// tone is never music; faces from a picture and its crops counted once; the check once per version of macOS, and nothing
// used when it fails; Stop, the time limit and the temp folder; the record's layers; a clip listened to before topped
// up once; Selects' faces and best still. All with stand-ins for osascript – nothing here needs a Mac.
const assert = require('assert'), fs = require('fs');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['time', 'audio', 'dsp', 'mac-senses', 'vision', 'transcript', 'ai', 'understand-models', 'understand', 'js/tools/14-footage.js', 'js/tools/01-overnight.js', 'js/tools/10-selects.js', 'js/tools/99-understand.js']);
const S = US.macSenses, P = S._pure, U = US.understand, real = { supported: S.supported, osascript: S.routes.osascript };
delete US.macSenses;   // the other test files run as on Windows
const K = Object.keys(S.KINDS), row = o => K.map(k => o[k] || 0), SR = 16000;
const noise = s => Float32Array.from({ length: s * SR }, (_, i) => Math.sin(i * 0.3) * 0.2 * Math.abs(Math.sin(i / SR * 2)));
/** A Mac that hears `heard` and finds `faces`; the check passes unless told otherwise. */
async function withMac({ heard = {}, checkHears = null, face = [[0.3, 0.3, 0.4, 0.4]], see = null, fail = null } = {}, fn) {
  const calls = { hear: 0, see: 0, all: [] };
  US.macSenses = S; P.reset(); S.supported = () => true;
  US.settings.set('understand.macSensesCheck', null); US.settings.set('understand.macSenses', undefined);
  S.routes.osascript = async o => {
    calls.all.push(o);
    if (/SoundAnalysis/.test(o.script)) {
      const n = ++calls.hear, seconds = (o.files[0][1].length - 44) / 2 / SR, rows = (win, x) => Array.from({ length: Math.max(1, Math.floor((seconds - win) / (win / 2)) + 1) }, () => row(x));
      if (n <= 2) return { err: '', files: [{ wide: rows(3, checkHears || {}), fine: [] }] };
      if (fail) throw fail;
      return { err: '', files: [{ wide: rows(3, heard), fine: rows(1, heard) }] };
    }
    calls.see++;
    if (calls.see === 1) return { err: '', pictures: [{ faces: face, quality: 0.4 }, { faces: [], quality: -0.9 }] };
    if (fail) throw fail;
    return { err: '', pictures: o.files.map((f, i) => (see ? see(i, f) : { faces: [], quality: 0 })) };
  };
  try { return await fn(calls); }
  finally { S.supported = real.supported; S.routes.osascript = real.osascript; P.reset(); US.settings.set('understand.macSensesCheck', null); US.settings.set('understand.macSenses', undefined); delete US.macSenses; }
}

test('the wide windows say what a sound is, the fine ones where it starts and ends', () => {
  // 12 s: laughing from 5.0 to 6.5. Wide windows start every 1.5 s, fine ones every half second
  const wide = [0, 0, 0.8, 0.9, 0, 0, 0].map(v => row({ laughter: v })), fine = Array.from({ length: 23 }, (_, i) => row({ laughter: i >= 10 && i <= 12 ? 0.6 : 0.1 }));
  assert.deepStrictEqual(P.sounds({ wide, fine }, 12), [{ type: 'laughter', start: 5.25, end: 6.75, conf: 0.9 }]);
  assert.deepStrictEqual(P.sounds({ wide, fine: [] }, 12), [{ type: 'laughter', start: 3.75, end: 6.75, conf: 0.9 }], 'without a fine window: the wide edges');
  assert.deepStrictEqual(P.sounds({ wide: wide.map(() => row({ laughter: 0.4 })), fine: fine.map(() => row({ laughter: 1 })) }, 12), [], 'the fine windows alone never name a sound');
  const two = P.sounds({ wide: Array(7).fill(row({ applause: 0.9 })), fine: Array.from({ length: 23 }, (_, i) => row({ applause: i < 6 || i > 14 ? 0.9 : 0 })) }, 12);
  assert.deepStrictEqual(two.map(s => [s.start, s.end]), [[0, 3.25], [7.75, 12]], 'two bursts under the same wide windows are two sounds');
  assert.strictEqual(P.sounds({ wide: Array(7).fill(row({ music: 0.9 })), fine: Array.from({ length: 23 }, (_, i) => row({ music: i < 6 || i > 14 ? 0.9 : 0 })) }, 12).length, 1, 'a quiet bar doesn’t end the music');
});

test('a long clip goes in pieces that overlap a little; a sound over a join is one sound', () => {
  assert.deepStrictEqual(S.pieces(30), [{ start: 0, end: 30, from: 0, to: 30 }]);
  assert.strictEqual(S.pieces(600.5).length, 1, 'no piece of half a second');
  const p = S.pieces(1500); assert.deepStrictEqual(p.map(x => [x.from, x.to]), [[0, 603], [597, 1203], [1197, 1500]]);
  const a = P.place([{ type: 'music', start: 590, end: 603, conf: 0.8 }], p[0]), b = P.place([{ type: 'music', start: 0, end: 20, conf: 0.9 }, { type: 'laughter', start: 0, end: 2, conf: 0.9 }], p[1]);
  assert.deepStrictEqual(b.map(s => [s.type, s.start, s.end]), [['music', 600, 617]], 'what lies in the neighbour’s part is the neighbour’s');
  assert.deepStrictEqual(S.join(a.concat(b)), [{ type: 'music', start: 590, end: 617, conf: 0.9 }]);
});

test('a plain tone and a hum are never music; faces from a picture and its crops are counted once', async () => {
  const tone = f => Float32Array.from({ length: SR * 6 }, (_, i) => 0.2 * Math.sin(2 * Math.PI * f * i / SR));
  for (const f of [50, 60, 440, 1000]) assert.ok(P.steady(tone(f), SR, 0, 6), f + ' Hz');
  assert.ok(!P.steady(noise(6), SR, 0, 6));
  await withMac({ heard: { music: 0.8 } }, async () => {
    const p = S.pieces(6)[0];
    assert.deepStrictEqual(await S.hear(tone(440), SR, p), []);
    assert.deepStrictEqual((await S.hear(noise(6), SR, p)).map(s => [s.type, s.start, s.end]), [['music', 0, 6]]);
  });
  const R = S.SEE.rects, f = P.faces([[R[0], [[0.1, 0.1, 0.2, 0.2]]], [R[1], [[0.18, 0.18, 0.3, 0.3], [0.8, 0.8, 0.05, 0.05]]], [R[4], []]]);
  assert.strictEqual(f.length, 2); assert.ok(Math.abs(f[1][0] - 0.48) < 1e-9, 'a crop’s box at its place in the whole picture');
});

test('checked once per version of macOS; what fails the check isn’t used, and Windows never asks', async () => {
  await withMac({ heard: { laughter: 0.9 } }, async calls => {
    const p = S.pieces(6)[0];
    assert.strictEqual((await S.hear(noise(6), SR, p))[0].type, 'laughter'); await S.hear(noise(6), SR, p);
    assert.strictEqual(calls.hear, 4, 'silence and a tone, then the two questions'); assert.strictEqual(calls.see, 1);
    assert.deepStrictEqual(Object.keys(US.settings.get('understand.macSensesCheck')), [P.here()]);
  });
  await withMac({ checkHears: { applause: 0.9 } }, async () => {
    assert.ok(S.ear(), 'not known before the check'); assert.strictEqual(await S.hear(noise(6), SR, S.pieces(6)[0]), null);
    assert.strictEqual(S.ear(), null, 'hears clapping in silence: not used'); assert.ok((await S.eyes()).faces, 'seeing is checked on its own');
  });
  await withMac({ face: [] }, async () => { assert.deepStrictEqual(await S.eyes(), { faces: false, quality: false }); assert.strictEqual(await S.see([{ crops: [Buffer.from('x')] }]), null); });
  await withMac({}, async calls => {
    S.supported = () => false; assert.strictEqual(S.ear(), null); assert.strictEqual(await S.hear(noise(6), SR, S.pieces(6)[0]), null); assert.strictEqual(U.plan().mac, null);
    S.supported = () => true; US.settings.set('understand.macSenses', false); assert.strictEqual(S.ear(), null); assert.strictEqual(calls.all.length, 0, 'off: nothing is started');
  });
});

test('a run that fails gives nothing, and after three it is left alone; Stop is passed on', async () => {
  await withMac({ fail: new Error('no') }, async calls => {
    const p = S.pieces(6)[0]; for (let i = 0; i < 5; i++) assert.strictEqual(await S.hear(noise(6), SR, p), null);
    assert.strictEqual(calls.hear, 5, 'the check and three tries'); assert.strictEqual(S.ear(), null);
  });
  await withMac({}, async () => { await assert.rejects(S.hear(noise(6), SR, S.pieces(6)[0], { job: { cancelled: true } }), e => e.code === 'CANCELLED'); });
});

test('the real process: a time limit, Stop, switching off, and the temp folder always deleted', async () => {
  if (process.platform === 'win32') return;
  const cp = require('child_process'), spawn = cp.spawn, left = () => fs.readdirSync(US.fsx.tempDir()).filter(f => /^mac-senses-/.test(f)).length;
  let kid = null, script = '';
  cp.spawn = (cmd, args, o) => { assert.strictEqual(cmd, '/usr/bin/nice'); assert.ok(args.includes('/usr/bin/osascript')); assert.strictEqual(left(), 1); return (kid = spawn(process.execPath, ['-e', script], o)); };
  const o = x => Object.assign({ script: 'x', files: [['0.wav', Buffer.from('a')]], args: [1], ms: 20000 }, x);
  try {
    script = 'console.log(JSON.stringify({ok:1}))'; assert.deepStrictEqual(await real.osascript(o()), { ok: 1 }); assert.strictEqual(left(), 0);
    script = 'console.log("nonsense")'; await assert.rejects(real.osascript(o()), /can’t be read/);
    script = 'process.exit(3)'; await assert.rejects(real.osascript(o()), /code 3/);
    script = 'setTimeout(()=>{},60000)';
    await assert.rejects(real.osascript(o({ ms: 150 })), /no answer/); assert.strictEqual(left(), 0);
    const job = { cancelled: false }; setTimeout(() => { job.cancelled = true; }, 50); await assert.rejects(real.osascript(o({ job })), e => e.code === 'CANCELLED');
    setTimeout(() => S.stop(), 80); await assert.rejects(real.osascript(o()), e => e.code === 'STOPPED');
    await new Promise(r => setTimeout(r, 100)); assert.ok(kid.killed); assert.strictEqual(left(), 0);
  } finally { cp.spawn = spawn; }
});

test('the record: between the built-in listener and quick checks; a listening model’s words are never touched', () => {
  const L = U._pure.layered, own = { type: 'noise', start: 10, end: 15, text: '', by: 'built-in' }, mac = { type: 'laughter', start: 11, end: 14.5, text: '', by: 'This Mac', mac: true };
  const quick = { type: 'laughter', start: 10, end: 15, by: 'd1', quick: true, text: '' }, told = { type: 'laughter', start: 10, end: 14, by: 'Gemma', text: 'a woman laughs' };
  assert.deepStrictEqual(L([own, mac]), [mac]);
  assert.deepStrictEqual(L([mac, told]), [told]); assert.deepStrictEqual(L([mac, quick, told]), [told]);
  const song = { type: 'music', start: 0, end: 200, by: 'This Mac', mac: true, text: '' }, bit = { type: 'music', start: 50, end: 55, by: 'd1', quick: true, text: '' }, words = { type: 'music', start: 40, end: 70, by: 'Gemma', text: 'a piano' };
  assert.deepStrictEqual(L([song, bit]), [song]); assert.deepStrictEqual(L([song, words]), [song, words]);
  const clap = { type: 'applause', start: 90, end: 96, by: 'built-in', text: '' };
  assert.deepStrictEqual(L([song, clap]), [song, clap], 'applause between songs isn’t lost under the music'); assert.deepStrictEqual(L([clap, Object.assign({}, mac, { start: 89, end: 97 })]).map(s => s.type), ['laughter'], 'but laughter taken for applause is put right');
  assert.deepStrictEqual(L([mac, Object.assign({}, quick, { start: 0, end: 20 })]).map(s => s.by), ['d1'], 'a quick check that covers it all has the last word');
});

test('hearing comes with the built-in listening; a clip listened to before is topped up once, quietly', async () => {
  const keep = Object.assign({}, U.routes), ctx = US.ctx, file = require('path').join(fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'us-ms-')), 'a.mov'); fs.writeFileSync(file, 'x' + Math.random());
  let reads = 0; US.ctx = { project: { name: 'ms', path: '/p/ms.prproj' } }; U.reset();
  U.routes.sound = async () => { reads++; return { data: noise(12), sr: SR, duration: 12, how: 'ffmpeg' }; };
  const item = { path: file, name: 'a.mov', duration: 12 };
  try {
    // listened to on a computer without it
    await U.analyse(item, {}); assert.ok(!U.peek(file).mac); assert.ok(!('mac' in U.needs(U.peek(file))));
    await withMac({ heard: { laughter: 0.9 } }, async calls => {
      assert.strictEqual(U.needs(U.peek(file)).mac, true);
      U.queue.items = [item]; U.queue.listed = true; U.queue.project = '/p/ms.prproj';
      assert.strictEqual(U.backlog().todo.length, 0, 'not counted as waiting');
      const r = await U.analyse(item, { only: ['mac'] }); assert.ok(r.did.mac && !r.did.listening);
      const s = U.peek(file).sounds.filter(x => x.mac); assert.deepStrictEqual(s.map(x => [x.type, x.start, x.end, x.by]), [['laughter', 0, 12, 'This Mac']]);
      assert.ok(U.search && (await U.search('people laughing', { paths: [file] })).length, 'and it can be found');
      const n = calls.hear; await U.analyse(item, {}); assert.strictEqual(calls.hear, n, 'only once');
      U.forget(file); await U.analyse(item, { only: ['listening'] }); assert.ok(U.peek(file).mac.done, 'a new clip: with the listening');
    });
    // the built-in listener's “music” that this Mac doesn't hear is dropped; what it does hear stays
    const own = (type, start, end) => ({ type, start, end, text: '', conf: 0.7, by: 'built-in' }), put = () => { const r = Object.assign({}, U.peek(file), { sounds: [own('music', 0, 6), own('silence', 6, 8)] }); delete r.mac; U.reset(); US.cache.set('understand', U._pure.keyOf(file), r); };
    await withMac({ heard: { laughter: 0.9 } }, async () => { put(); await U.analyse(item, { only: ['mac'] }); assert.deepStrictEqual(U.peek(file).sounds.map(x => x.type).sort(), ['laughter', 'silence'].filter(t => U.peek(file).sounds.some(x => x.type === t)).sort()); assert.ok(!U.peek(file).sounds.some(x => x.type === 'music')); });
    await withMac({ heard: { music: 0.9 } }, async () => { put(); await U.analyse(item, { only: ['mac'] }); assert.ok(U.peek(file).sounds.some(x => x.type === 'music')); });
    await withMac({ fail: new Error('no') }, async calls => {
      U.forget(file); await U.analyse(item, { only: ['listening'] }); const r = U.peek(file);
      assert.ok(r.listening.done && !r.mac.done && !r.mac.cant && !r.sounds.some(s => s.mac), 'the built-in result stands'); assert.strictEqual(U.needs(r).mac, false, 'and it isn’t tried over and over');
    });
    // one failure after the check: nothing is written off; left alone this session, done with Run now or another day
    let broken = true;
    await withMac({ heard: { laughter: 0.9 } }, async () => {
      const real = S.routes.osascript; let n = 0; S.routes.osascript = async o => { if (/SoundAnalysis/.test(o.script) && ++n > 2 && broken) throw new Error('timed out'); return real(o); };
      U.forget(file); await U.analyse(item, { only: ['listening'] }); let r = U.peek(file);
      assert.ok(!r.mac.cant && !r.mac.done && !U.needs(r).mac, 'left alone for now');
      broken = false; P.reset(); U.reset(); assert.ok(U.needs(U.peek(file)).mac, 'and there again when the panel is opened again');
      await U.analyse(item, { only: ['mac'] }); assert.ok(U.peek(file).mac.done && U.peek(file).sounds.some(s => s.type === 'laughter'));
      // sound that only a render gives: it waits for Overnight prep; a rendered part of a clip has its sounds at the right time
      const r0 = Object.assign({}, U.peek(file), { sounds: [] }); delete r0.mac; U.reset(); US.cache.set('understand', U._pure.keyOf(file), r0);
      const snd = U.routes.sound; U.routes.sound = async (i, o) => { if (!o.heavy) throw new Error('needs a render'); return { data: noise(12), sr: SR, duration: 12, how: 'render', offset: 30 }; };
      await U.analyse(item, { only: ['mac'] }); assert.ok(U.peek(file).mac.waiting === 'render' && !U.needs(U.peek(file)).mac);
      const job = { set() { return job; }, progress() { return job; }, busy() { return job; }, range() { return job; }, check() {}, log() {} };
      await U.runAll(job, { heavy: true, items: [item] }); r = U.peek(file); assert.ok(r.mac.done); assert.deepStrictEqual(r.sounds.filter(s => s.mac).map(s => [s.start, s.end]), [[30, 42]]);
      U.routes.sound = snd;
    });
    // a long clip: a slice does at least a piece and carries on later
    U.routes.sound = async () => ({ data: noise(1300), sr: SR, duration: 1300, how: 'ffmpeg' });
    await withMac({ heard: { music: 0.9 } }, async calls => {
      U.forget(file); U.reset(); const it = Object.assign({}, item, { duration: 1300 });
      let r = await U.analyse(it, { only: ['listening'], keepGoing: () => false }); assert.ok(r.more && U.peek(file).mac.next === 1);
      r = await U.analyse(it, { only: ['mac'] }); assert.ok(!r.more && U.peek(file).mac.done); assert.strictEqual(calls.hear, 5);
      assert.deepStrictEqual(U.peek(file).sounds.filter(s => s.mac).map(s => [s.type, s.start, s.end]), [['music', 0, 1300]]);
    });
  } finally { U.forget(file); Object.assign(U.routes, keep); US.ctx = ctx; U.reset(); }
});

test('Selects: faces only where the panel found none by itself, the rest of the numbers untouched; the best still is only nudged', () => {
  const I = US.vision._internal, samples = Array.from({ length: 31 }, (_, i) => ({ t: +(i / 3).toFixed(3), sh: 5, cx: 0.5 })), data = { samples, faces: false };
  const times = I.faceTimes(data); assert.ok(times.length >= 10 && times.length <= 11, 'about once a second'); assert.ok(I.faceTimes({ samples: Array.from({ length: 6000 }, (_, i) => ({ t: i / 3 })) }).length <= 61, 'at most 60 a clip');
  const w = I.withFaces(data, [{ t: 0, fc: 2, fh: 0.3, fx: 0.4, fl: 120 }, { t: 1, fc: 0 }]);
  assert.deepStrictEqual(w.samples[0], { t: 0, sh: 5, cx: 0.5, fc: 2, fh: 0.3, fx: 0.4, fl: 120 }); assert.deepStrictEqual(w.samples[3], { t: 1, sh: 5, cx: 0.5, fc: 0 }); assert.ok(data.samples[0].fc === undefined && w.samples[1] === samples[1]);
  const { nearBest, nudge } = US.selects._stills, f = nearBest({ samples: [{ t: 0, sh: 10 }, { t: 0.2, sh: 9.9 }, { t: 1, sh: 9.5 }, { t: 2, sh: 5 }] }, { start: 0, end: 3 });
  assert.deepStrictEqual(f.map(x => x.t), [0, 1], 'near-equal and not next to each other');
  assert.strictEqual(nudge(f, [-0.5, 0.5]), 1); assert.strictEqual(nudge(f, [null, null]), 0); assert.strictEqual(nudge([{ t: 0, val: 10 }, { t: 1, val: 8 }], [-1, 1]), 0, 'a clearly sharper frame always wins');
});

test('Selects without this Mac’s help is exactly as before', async () => {
  const data = { file: '/x.mp4', samples: [{ t: 0, sh: 1 }], faces: false };
  assert.strictEqual(await US.vision._internal.macFaces(data), data);
  await withMac({}, async calls => { const had = { file: '/x.mp4', samples: [{ t: 0, fc: 0 }] }; assert.strictEqual(await US.vision._internal.macFaces(had), had, 'the panel’s own answer stands, even “no face”'); assert.strictEqual(calls.all.length, 0); });
});
