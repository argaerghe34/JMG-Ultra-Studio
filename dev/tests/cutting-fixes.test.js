// Cutting tools review fixes (CU1, CU3–CU12, ST1): stale analyses, Resolve in one call, half-cut copies, inward
// rounding for word cuts, Beat Cut without black gaps, WAV In/Out, Selects sequence places, Resolve subclips at speed.
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { load, test, ROOT } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const US = load(['time', 'audio', 'dsp', 'ui', 'app', 'js/tools/11-audio-kit.js', 'js/tools/20-silence-words.js', 'js/tools/20-silence.js', 'js/tools/21-beats.js', 'js/tools/12-songs.js']);
const kit = US.audioKit;
const job = () => ({ set() { return this; }, progress() { return this; }, check() {}, range() { return this; } });
const seqInfo = (dur, clips) => ({ duration: dur, video: [{ index: 0, clips: clips.map(([s, e]) => ({ start: s, end: e })) }], audio: [] });

test('CU1: a cut copy stops when the sequence changed since the pauses or words were found – nothing is copied', async () => {
  const was = US.host.call, calls = [];
  let info = seqInfo(60, [[0, 30], [30, 60]]);
  US.host.call = async (fn, a) => { calls.push(fn); if (fn === 'sequenceInfo') return info; if (fn === 'lockedTracksWithClips') return []; if (fn === 'cloneSequence') return { id: 'c1', name: a.name }; if (fn === 'extractRanges') return { removed: 0.4, duration: 59.6 }; return true; };
  try {
    const target = { id: 's1', name: 'Interview', duration: 60, fps: 25, kind: 'sequence' };
    const fp = await kit.fingerprint('s1');
    const an = { target, locked: [], fp, env: {}, duration: 60 };
    const words = Object.assign([{ start: 2, end: 2.4, on: true }], { fp });
    info = seqInfo(40, [[0, 10], [10, 40]]);   // a 20 s answer ripple-deleted
    await assert.rejects(US.silenceCut.cutCopy(an, {}, job(), { words, pauses: false }), e => e.code === 'BAD_INPUT' && /changed since it was analysed/.test(e.title));
    assert.ok(!calls.includes('cloneSequence'), 'no copy made');
    info = seqInfo(60, [[0, 30], [30, 60]]);
    const r = await US.silenceCut.cutCopy(an, {}, job(), { words, pauses: false });
    assert.ok(/Cut 1 filler/.test(r.summary), r.summary);
  } finally { US.host.call = was; }
});

test('CU4 + CU12: Resolve gets every cut in one call; Premiere 20 at a time; word cuts are rounded inwards', async () => {
  const was = US.host.call, wasIs = US.app.is, ex = [];
  US.host.call = async (fn, a) => { if (fn === 'lockedTracksWithClips') return []; if (fn === 'cloneSequence') return { id: 'c1', name: a.name }; if (fn === 'extractRanges') { ex.push(a); return { removed: a.ranges.reduce((n, r) => n + r[1] - r[0], 0), duration: 10 }; } return true; };
  const words = Array.from({ length: 45 }, (_, i) => ({ start: i * 2, end: i * 2 + 0.3, on: true }));
  const an = { target: { id: 's1', name: 'Interview', duration: 100, fps: 25 }, locked: [] };
  try {
    US.app.is = x => x === 'resolve';
    await US.silenceCut.cutCopy(an, {}, job(), { words, pauses: false });
    assert.deepStrictEqual(ex.map(a => a.ranges.length), [45]);
    assert.strictEqual(ex[0].round, 'inward');
    ex.length = 0; US.app.is = () => false;
    await US.silenceCut.cutCopy(an, {}, job(), { words, pauses: false });
    assert.deepStrictEqual(ex.map(a => a.ranges.length), [20, 20, 5]);
  } finally { US.host.call = was; US.app.is = wasIs; }
});

test('CU10: a cut that fails part-way deletes the half-cut copy and says so', async () => {
  const was = US.host.call, calls = [];
  let n = 0;
  US.host.call = async (fn, a) => {
    calls.push([fn, a]);
    if (fn === 'lockedTracksWithClips') return []; if (fn === 'cloneSequence') return { id: 'c1', name: a.name };
    if (fn === 'extractRanges') { if (++n === 2) throw new US.UserError('HOST_SCRIPT', { title: 'Premiere didn’t make a cut where expected.', action: 'Nothing in your original sequence changed.' }); return { removed: 1, duration: 10 }; }
    return true;
  };
  try {
    const words = Array.from({ length: 30 }, (_, i) => ({ start: i * 2, end: i * 2 + 0.3, on: true }));
    await assert.rejects(US.silenceCut.cutCopy({ target: { id: 's1', name: 'Interview', duration: 100, fps: 25 }, locked: [] }, {}, job(), { words, pauses: false }),
      e => /half-cut copy “Interview – fillers cut” was deleted/.test(e.action) && /stopped after 20 of 30 cuts/.test(e.detail));
    assert.ok(calls.some(c => c[0] === 'deleteSequence' && c[1].seqId === 'c1'));
  } finally { US.host.call = was; }
});

test('CU3: Beat Cut fills every gap – short clips are chained, each gap ends on the next cut point, nothing black', async () => {
  const fps = 25, clips = [{ id: 'a', duration: 3.2 }, { id: 'b', duration: 4 }, { id: 'c', duration: 3.6 }];
  const pts = [0, 5.32, 10.64, 16];
  const shots = await US.beatCut.planShots(clips, pts, fps, null);
  // every gap covered from its start to its end with no hole
  for (let s = 0; s + 1 < pts.length; s++) {
    const inGap = shots.filter(x => x.at >= pts[s] - 1e-6 && x.at < pts[s + 1] - 1e-6).sort((x, y) => x.at - y.at);
    let t = pts[s];
    for (const x of inGap) { assert.ok(Math.abs(x.at - t) < 1e-6, `gap ${s}: shot at ${x.at}, expected ${t}`); t = x.at + (x.out - x['in']); }
    assert.ok(t >= pts[s + 1] - 1e-6, `gap ${s} ends at ${t}, not ${pts[s + 1]}`);
  }
  // starts on whole frames; no clip used past its end
  for (const x of shots) { assert.ok(Math.abs(x.at * fps - Math.round(x.at * fps)) < 1e-6); assert.ok(x.out <= clips.find(c => c.id === x.id).duration + 1e-6); }
  // the last shot doesn't run past the music
  const last = shots[shots.length - 1];
  assert.ok(last.at + (last.out - last['in']) <= 16 + 1e-6);
  // long enough clips: one shot per gap, a frame over into the next
  const one = await US.beatCut.planShots([{ id: 'x', duration: 60 }], [0, 2, 4], fps, null);
  assert.deepStrictEqual(one.map(x => [x.at, +(x.out - x['in']).toFixed(3)]), [[0, 2.04], [2, 2]]);
});

test('CU5: a WAV with an In point is cut to it, and the offset says where it starts', () => {
  const sr = 100, data = new Float32Array(1000).map((_, i) => i);
  const a = kit.wavRange({ data, sr, duration: 10 }, { 'in': 2, out: 5, duration: 10 });
  assert.deepStrictEqual([a.offset, a.duration, a.data[0], a.partial], [2, 3, 200, true]);
  const whole = kit.wavRange({ data, sr, duration: 10 }, { 'in': 0, out: 10, duration: 10 });
  assert.deepStrictEqual([whole.offset, whole.data.length], [0, 1000]);
});

test('CU7: Selects sequence markers last as long as the select at the use’s speed; a reversed use is mapped from its end', () => {
  const S = load(['js/tools/10-selects.js']).selects;
  const was = S.state.clips;
  try {
    S.state.clips = [
      { item: { id: 'p1#0', srcId: 'p1', range: [10, 20], seq: { start: 100, speed: 0.5, track: 0 } } },
      { item: { id: 'p2#0', srcId: 'p2', range: [10, 20], seq: { start: 200, speed: 1, track: 0, reversed: true } } }
    ];
    // slow motion: 4 s of source runs 8 s
    assert.deepStrictEqual(S.seqSpan({ clipId: 'p1', start: 12, end: 16, dur: 4, tl: 104 }), { start: 104, end: 112 });
    // reversed: the end of the source range plays first
    assert.deepStrictEqual(S.seqSpan({ clipId: 'p2', start: 12, end: 14, dur: 2, tl: 202 }), { start: 206, end: 208 });
    assert.strictEqual(S.seqSpan({ clipId: 'p3', start: 1, end: 2, dur: 1 }), null);
  } finally { S.state.clips = was; }
});

test('CU6: clips read later (analysis copies) are rebuilt from the plan – one entry per use, each with its place', async () => {
  const S = load(['vision', 'js/tools/10-selects.js']).selects;
  const st = S.state, keep = { clips: st.clips, failed: st.failed, plan: st.plan, seq: st.seq };
  const V = US.vision; assert.ok(V, 'vision loaded');
  const wasV = { makeAnalysisCopies: V && V.makeAnalysisCopies, analyseMany: V && V.analyseMany };
  try {
    const uses = new Map([['p1', [{ lo: 0, hi: 5, start: 0, speed: 1, track: 0 }, { lo: 20, hi: 25, start: 5, speed: 1, track: 0 }]]]);
    st.plan = { makeClips: data => { const out = []; for (const [id, list] of uses) if (data.has(id)) list.forEach((u, k) => out.push({ item: { id: `${id}#${k}`, srcId: id, range: [u.lo, u.hi], seq: { start: u.start, speed: 1, track: 0 } }, data: data.get(id) })); return out; } };
    st.seq = { id: 's1', name: 'Assembly' }; st.clips = []; st.failed = [{ item: { id: 'p1', name: 'A.mov' }, needsCopy: true }];
    V.makeAnalysisCopies = async items => ({ made: items, failed: [] });
    V.analyseMany = async items => ({ results: items.map(it => ({ item: it, data: { scores: [] } })), failed: [] });
    await S.copyFailed(job()).catch(() => {});
    assert.deepStrictEqual(st.clips.map(c => [c.item.id, c.item.range, !!c.item.seq]), [['p1#0', [0, 5], true], ['p1#1', [20, 25], true]]);
  } finally { Object.assign(st, keep); if (V) Object.assign(V, wasV); }
});

test('CU9: a sequence per song stops before copying when a track with clips is locked; the cache key carries the Out point', async () => {
  const was = US.host.call, calls = [];
  US.host.call = async (fn) => { calls.push(fn); if (fn === 'lockedTracksWithClips') return ['A3']; return { id: 'x', name: 'x' }; };
  try {
    const res = { duration: 100, offset: 0, segments: [{ type: 'song', start: 10, end: 50, name: 'Song 1' }] };
    await assert.rejects(US.songSplitter.output({ kind: 'sequence', id: 's1', name: 'Gig' }, res, { sequences: true }, job()), e => /locked \(A3\)/.test(e.title));
    assert.ok(!calls.includes('cloneSequence'));
  } finally { US.host.call = was; }
  assert.ok(/range\.out/.test(fs.readFileSync(path.join(ROOT, 'js/tools/12-songs.js'), 'utf8')), 'the Out point is in the cache key');
});

test('CU11: “punch in on the jump cuts” from Ask works on a copy', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/tools/20-silence-punch.js'), 'utf8');
  assert.ok(/cloneSequence/.test(src) && /apply\(copy\.id/.test(src));
});

test('ST1 + CU2 + CU12 (Premiere host): picture-only placing locks the sound tracks; cuts round inwards on request; tracks left uncut are named', () => {
  const src = fs.readFileSync(path.join(ROOT, 'jsx/host.jsx'), 'utf8');
  const place = src.slice(src.indexOf('fn.placeClips = function'), src.indexOf('fn.cloneSequence = function'));
  assert.ok(/layHalf\(seq, it, seq\.videoTracks\[vi\], at, true, true\)/.test(place), 'picture only: sound tracks locked');
  assert.ok(/layHalf\(seq, it, seq\.audioTracks\[ai\], at, true, false\)/.test(place), 'sound on its own track: picture tracks locked');
  const ex = src.slice(src.indexOf('fn.extractRanges = function'), src.indexOf('fn.muteTrack'));
  assert.ok(/Math\.ceil\(r\[i\]\[0\] \* fps/.test(ex) && /Math\.floor\(r\[i\]\[1\] \* fps/.test(ex));
  assert.ok(/sync lock/.test(ex) && /notes: notes/.test(ex));
});

test('CU8: Resolve subclips from the timeline follow a speed change (the source frames used, not the timeline length)', async () => {
  const Fake = require('./resolve-fake'), HOST = require('../../resolve/host');
  const F = Fake.make(), host = HOST.connect({ api: F.resolve });
  const run = async (name, args) => { const r = await host.run(name, args); if (!r.ok) throw new Error(`${name}: ${r.error.code} ${r.error.detail}`); return r.data; };
  const a = F.addMedia('/m/D001.mp4', { frames: 2500, bin: 'Shoot' });
  const tl = F.addTimeline('Slow', [{ item: a, in: 250, out: 375 }]);
  // 50 % slow motion: the item covers 250 timeline frames but only 125 source frames (10 s to 15 s)
  for (const type of ['video', 'audio']) for (const ti of tl.GetItemListInTrack(type, 1) || []) { if (!ti) continue; ti._end = ti._start + 250; ti.GetSourceEndFrame = () => 375; ti.GetDuration = () => 250; }
  const read = await run('subRead', { from: 'timeline', seqId: tl.GetUniqueId() });
  assert.deepStrictEqual(read.clips.map(c => [c.in, c.out]), [[10, 15]]);
});
