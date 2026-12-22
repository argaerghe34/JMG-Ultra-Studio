// The background work of seeing and hearing, and “Look again”: what an independent review found on 22 Dec 2026, kept from
// coming back. Clips that take several slices get done; one model at a time in a long job; nothing touches the editor's
// timeline behind their back; a good description is only ever replaced by a new one. Stand-ins throughout.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['time', 'audio', 'dsp', 'vision', 'transcript', 'ai', 'ai-helper', 'understand-models', 'understand', 'find', 'js/tools/14-footage.js']);
const U = US.understand, P = U._pure, F = US.find, M = US.models, CTX0 = US.ctx;
const job = { set() { return job; }, progress() { return job; }, busy() { return job; }, range() { return job; }, check() {}, log() {} };
const clip = (name, duration = 20) => { const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'us-bg-')), name); fs.writeFileSync(p, name + Math.random()); return { id: name, path: p, name, duration }; };
const model = (id, extra = {}) => ({ kind: 'helper', id: id + '@1', label: id, model: { id, name: id, stillsPerAsk: 4 }, chunkSec: 30, max: 20, ...extra });
const NONE = { kind: 'none', id: '', label: '' }, BUILT = { kind: 'builtin', id: 'builtin', label: 'Built-in listening' };
const planOf = o => Object.assign({ route: 'local', vision: NONE, listening: BUILT, listenModel: null, quick: null }, o);
/** Every route a stand-in, with what was called and by which model. */
function world(o = {}) {
  const keep = Object.assign({}, U.routes), log = { asks: [], sound: 0, grabs: [] };
  U.routes.sound = async item => { log.sound++; const sr = 16000; return { data: new Float32Array(sr * item.duration).fill(0.2), sr, duration: item.duration, how: 'ffmpeg' }; };
  U.routes.grab = async (item, times, x) => { log.grabs.push(Object.assign({}, x)); return o.grab ? o.grab(item, times, x) : { stills: times.map(t => ({ t, data: 'QUJD', w: 8, h: 8 })) }; };
  U.routes.vision = async Pl => { log.asks.push(Pl.vision.id); return { shots: [{ from: 0, to: 99, description: 'Seen by ' + Pl.vision.id, shot: 'wide', setting: '', people: '', tags: [] }], events: [] }; };
  U.routes.listen = async Pl => { log.asks.push(Pl.listenModel.id); return { sounds: o.told || [], tone: 'calm' }; };
  U.routes.quick = async Pl => { log.asks.push(Pl.quick.id); return { choice: 'laughter', probabilities: { laughter: 0.9 } }; };
  US.settings.set('understand.quickHearing', { 'd1@1': { ok: true } });
  US.ctx = { project: { name: 'Background film', path: '/p/Background film.prproj' } }; U.reset();
  return { log, undo() { Object.assign(U.routes, keep); US.settings.set('understand.quickHearing', undefined); U.reset(); US.ctx = CTX0; } };
}

test('a clip whose sound takes longer to read than a slice still gets done: read once, and at least one piece each time', async () => {
  const W = world(), it = clip('long.mp4', 95);
  try {
    const quick = planOf({ quick: model('d1') }); await U.analyse(it, { only: ['listening'], plan: quick });
    let n = 0; W.log.sound = 0;
    // analyse asks before the clip; from then on the slice is over
    for (; n < 30 && U.needs(U.peek(it.path), quick).quick; n++) { let first = true; await U.analyse(it, { only: ['quick'], plan: quick, keepGoing: () => { const f = first; first = false; return f; } }); }
    assert.deepStrictEqual([n, W.log.asks.length, W.log.sound], [19, 38, 0], 'nineteen pieces in nineteen slices (a laugh is asked backwards too); the sound was still at hand');
    // a listening model: the same, and nothing is asked twice
    const lm = planOf({ listenModel: model('gemma') }); W.log.asks.length = 0;
    for (n = 0; n < 30 && U.needs(U.peek(it.path), lm).listenModel; n++) { let first = true; await U.analyse(it, { only: ['listenModel'], plan: lm, keepGoing: () => { const f = first; first = false; return f; } }); }
    assert.deepStrictEqual([n, W.log.asks.length], [4, 4]);
    assert.strictEqual(U.peek(it.path).tone, 'calm');
  } finally { W.undo(); }
});

test('Run now and Overnight prep go through the clips one model at a time', () => {
  assert.deepStrictEqual(P.passesOf(planOf({ vision: model('lfm'), listenModel: model('gemma'), quick: model('d1') })), [['listening', 'quick'], ['vision'], ['listenModel']]);
  assert.deepStrictEqual(P.passesOf(planOf({ vision: model('gemma'), listenModel: model('gemma') })), [['listening'], ['vision', 'listenModel']]);
  assert.deepStrictEqual(P.passesOf(planOf({})), [['listening']]);
});

test('“Look again”: only what another model looked at, only the looking; a failed look keeps the old description and isn’t offered for ever', async () => {
  let fail = false;
  const W = world({ grab: async (i, times) => (fail ? { stills: [], why: 'offline' } : { stills: times.map(t => ({ t, data: 'QUJD', w: 8, h: 8 })) }) }), it = clip('good.mp4');
  try {
    const A = planOf({ vision: model('old'), listenModel: model('gemma') }), B = planOf({ vision: model('new'), listenModel: model('other') });
    await U.analyse(it, { plan: A }); const was = U.peek(it.path);
    assert.ok(/Seen by old/.test(was.shots[0].text) && U.byOther(was, B).vision);
    fail = true; await U.analyse(it, { plan: B, again: true, job, only: ['vision'] });
    const kept = U.peek(it.path);
    assert.ok(/Seen by old/.test(kept.shots[0].text) && kept.vision.done && kept.vision.by === 'old@1', 'nothing lost');
    assert.ok(!U.byOther(kept, B).vision, 'not offered again for a clip that can’t be read');
    fail = false; U.forget(it.path); await U.analyse(it, { plan: A }); W.log.asks.length = 0;
    await U.analyse(it, { plan: B, again: true, job, only: ['vision'] });
    const now = U.peek(it.path);
    assert.deepStrictEqual([/Seen by new/.test(now.shots[0].text), now.shots.length, now.tone, now.listenModel.by, W.log.asks], [true, 1, 'calm', 'gemma@1', ['new@1']], 'looked at again; what was heard stays');
  } finally { W.undo(); }
});

test('the background never has Resolve open a timeline to save stills: such a clip waits for Overnight prep, and a job may', async () => {
  const W = world({ grab: async (i, times, x) => (x && x.quiet ? { stills: [], why: 'needs Resolve to save its stills', later: true } : { stills: times.map(t => ({ t, data: 'QUJD', w: 8, h: 8 })) }) }), it = clip('odd.braw', 4);
  try {
    const A = planOf({ vision: model('lfm') });
    await U.analyse(it, { plan: A, only: ['vision'] });
    assert.deepStrictEqual([W.log.grabs[0].quiet, U.peek(it.path).vision.waiting, U.needs(U.peek(it.path), A).vision], [true, 'editor', true]);
    U.queue.items = [it]; U.queue.listed = true; U.queue.project = US.ctx.project.path;
    const B = U.backlog(A); assert.deepStrictEqual([B.vision, B.visionWaits], [0, 1], 'not tried again every few seconds');
    await U.analyse(it, { plan: A, only: ['vision'], job });
    assert.ok(U.peek(it.path).vision.done, 'asked for by the editor: done');
  } finally { W.undo(); }
});

test('three listeners, one list: quick checks never replace what a listening model said in words, whichever came first', async () => {
  const W = world({ told: [{ from: 1, to: 4, type: 'laughter', what: 'two people giggle softly' }] });
  try {
    const both = planOf({ listenModel: model('gemma'), quick: model('d1') });
    for (const order of [['listenModel', 'quick'], ['quick', 'listenModel']]) {
      const it = clip(order[0] + '.mp4', 10); for (const o of order) await U.analyse(it, { plan: both, only: [o] });
      assert.deepStrictEqual(U.peek(it.path).sounds.filter(s => s.type === 'laughter').map(s => [s.start, s.end, s.text]), [[1, 4, 'two people giggle softly']], order.join(' then '));
    }
  } finally { W.undo(); }
});

test('finding shots: a clip that fails is left out and the next one done; three in a row stop it, said in the status; starting the model isn’t its speed; a moment beats a whole-clip time', async () => {
  const W = world(), keep = Object.assign({}, F.routes), jobs0 = M.jobs, get0 = M.get, use0 = M.use;
  const m = { id: 'finder', name: 'Finder', version: '1', use: ['find'] };
  M.jobs = () => Object.assign(jobs0(), { find: 'finder' }); M.get = id => (id === 'finder' ? m : get0(id));
  M.use = async (id, o, fn) => { await new Promise(r => setTimeout(r, 400)); return fn('http://127.0.0.1:1'); };   // a slow start
  F.routes.prove = async () => {}; F.routes.embed = async () => F._pure.tidy(new Array(F._pure.FULL).fill(1)); F.routes.sound = async () => { throw new Error('does not contain any stream'); };
  let broken = new Set();
  F.routes.grab = async (item, times) => { if (broken.has(item.name)) throw new Error('broken file'); return { stills: times.map(t => ({ t, data: 'QUJD' })) }; };
  const items = ['1.mp4', '2.mp4', '3.mp4', '4.mp4'].map(n => clip(n, 4));
  try {
    F.reset(); US.settings.set('understand.findSpeed', {}); broken = new Set(['1.mp4']);
    assert.strictEqual(await F.slice(items, () => true), true); assert.strictEqual(await F.slice(items, () => true), true);
    assert.ok(F.needs(items[0].path) && !F.needs(items[1].path), 'the second clip is done all the same');
    assert.ok(US.settings.get('understand.findSpeed', {}).still < 0.15, 'the 0.4 s start isn’t counted: ' + JSON.stringify(US.settings.get('understand.findSpeed')));
    F.reset(); broken = new Set(['1.mp4', '3.mp4', '4.mp4']);
    for (let i = 0; i < 3; i++) await F.slice(items, () => true);
    assert.strictEqual(await F.slice(items, () => true), false); assert.ok(/has stopped/.test(F.note(items)), F.note(items));
    const word = { path: 'x', start: 0, end: 3600, score: 1, kind: 'shot', text: 'a long day' }, seen = { path: 'x', start: 751, end: 755, score: 0.4, kind: 'looks' };
    assert.deepStrictEqual(F.join([word], [seen], 9).map(r => [r.start, r.end, r.text]), [[751, 755, 'a long day']]);
  } finally { Object.assign(F.routes, keep); M.jobs = jobs0; M.get = get0; M.use = use0; F.reset(); US.settings.set('understand.findSpeed', {}); W.undo(); }
});
