// Timeline Footage (Advanced): every clip used in an edit into a new bin of full-length copies, and the string out –
// each clip end to end at full length, in order of first use, ignoring the cut's edits and the clips' own In/Out.
// The plan in the panel; jsx/tools/footagetl.jsx against a small stand-in for Premiere's ExtendScript objects; and
// resolve/host/footagetl.js against the stand-in Resolve – each time the whole job run through the panel's make().
// Real Premiere: dev/e2e/45-footagetl.e2e.js.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { load, test, ROOT } = require('./harness');
const US = load(['ui', 'app', 'js/tools/45-advanced.js', 'js/tools/49-footagetl.js']);
const T = US.footageTl;
const TICKS = 254016000000;
const job = () => ({ set() { return this; }, progress() { return this; }, check() {} });
// the panel's host calls go to the stand-in for one test, and back afterwards (other tests use the real one)
const ORIGINAL_CALL = US.host.call;
const viaHost = call => { US.host.call = call; };
const restore = () => { US.host.call = ORIGINAL_CALL; };
const testHost = (name, fn) => test(name, async () => { try { await fn(); } finally { restore(); } });

test('timeline footage: in order of first use, totals, what was left out in plain words; names never clash', () => {
  const p = T.plan({ clips: [
    { id: 'b', name: 'B.mp4', kind: 'video', first: 12, start: 0, end: 60 },
    { id: 'w', name: 'Music.wav', kind: 'audio', first: 0, start: 0, end: 30, offline: true },
    { id: 'a', name: 'A.mp4', kind: 'video', first: 4, start: 2, end: 22 },
    { id: 's', name: 'Photo.jpg', kind: 'still', first: 12, start: 0, end: 5 }],
  skipped: [{ name: 'Title 1', why: 'title or graphic', n: 2 }, { name: 'Adjust', why: 'adjustment layer', n: 1 }, { name: 'Title 2', why: 'title or graphic', n: 1 }], nested: ['Montage'] });
  assert.deepStrictEqual(p.clips.map(c => c.id), ['w', 'a', 'b', 's'], 'first use, then name');
  assert.strictEqual(p.total, 30 + 20 + 60 + 5);
  assert.deepStrictEqual(p.kinds, { video: 2, audio: 1, still: 1 });
  assert.deepStrictEqual(p.skipped, [{ why: 'titles and graphics', names: ['Title 1', 'Title 2'] }, { why: 'adjustment layers', names: ['Adjust'] }]);
  assert.strictEqual(p.offline, 1);
  assert.strictEqual(T.binNameFor('My Cut', ['JMG Ultra Studio', 'JMG Ultra Studio / My Cut – Footage', 'Other / My Cut – Footage 2']), 'My Cut – Footage 2');
  assert.strictEqual(T.binNameFor('A/B: v2', []), 'A-B- v2 – Footage');
  assert.strictEqual(T.stringNameFor('My Cut', ['String out – footage from My Cut']), 'String out – footage from My Cut 2');
  assert.ok(US.ADVANCED_TOOLS.indexOf('footagetl') === US.ADVANCED_TOOLS.indexOf('subclips') + 1, 'listed in Advanced, beside Subclip Maker');
  assert.ok(US.tools.get('footagetl').tour.length >= 3);
  const a = US.actions.list().find(x => x.id === 'footagetl.make');
  assert.ok(a.match('make a bin of all the footage in this timeline'));
  assert.strictEqual(a.match('string out of every clip used in my edit').stringOut, true);
  assert.strictEqual(a.match('make a bin called Music'), null);
});

/* ---------- a stand-in Premiere ---------- */
function makePremiere() {
  let nextId = 1;
  const coll = (arr, key = 'numItems') => new Proxy({}, { get: (o, p) => (p === key ? arr.length : /^\d+$/.test(String(p)) ? arr[+p] : undefined) });
  const time = s => ({ seconds: s, ticks: String(Math.round(s * TICKS)) });
  const all = [];
  function item(name, o = {}) {
    const k = [];
    const it = { nodeId: 'n' + (nextId++), name, type: o.type || 1, children: coll(k), _kids: k, _parent: null, _in: o.in || 0, _out: o.out != null ? o.out : (o.dur || 0), dur: o.dur || 0, _video: o.video !== false, _audio: o.audio !== false, _path: o.path != null ? o.path : '/m/' + name, _sub: o.sub || null, _adj: !!o.adj,
      get treePath() { const parts = []; for (let p = it; p; p = p._parent) parts.unshift(p.name); return '\\P.prproj\\' + parts.slice(1).join('\\'); },
      getMediaPath: () => it._path, isSequence: () => !!it._seq, isOffline: () => false, isAdjustmentLayer: () => it._adj, getColorLabel: () => 0,
      getInPoint: () => time(it._in), getOutPoint: () => time(it._out), setInPoint(s) { it._in = s; }, setOutPoint(s) { it._out = s; }, clearInPoint() { it._in = it._sub ? it._sub[0] : 0; }, clearOutPoint() { it._out = it._sub ? it._sub[1] : it.dur; },
      getProjectColumnsMetadata: () => JSON.stringify([['MediaDuration', String(Math.round(it.dur * TICKS))], ['MediaTimebase', '25.00 fps'], ['VideoInfo', it._video ? '1920 x 1080 (1.0)' : ''], ['AudioInfo', it._audio ? '48000 Hz - Stereo' : ''],
        ['SubclipStart', it._sub ? String(Math.round(it._sub[0] * TICKS)) : ''], ['SubclipEnd', it._sub ? String(Math.round(it._sub[1] * TICKS)) : '']].map(([c, v]) => ({ ColumnID: 'Column.Intrinsic.' + c, ColumnValue: v }))),
      createBin(n) { const b = item(n, { type: 2 }); put(b, it); return b; },
      moveBin(bin) { put(it, bin); },
      createSubClip(n, inT, outT, hard, v, a) { if (/\.jpg$/.test(it._path)) return null; const sc = item(n, { dur: it.dur, path: it._path, video: it._video, audio: it._audio, sub: [Number(inT) / TICKS, Number(outT) / TICKS], in: Number(inT) / TICKS, out: Number(outT) / TICKS }); sc._hard = hard; sc._of = it; put(sc, root); return sc; } };
    all.push(it);
    return it;
  }
  function put(it, bin) { if (it._parent) it._parent._kids.splice(it._parent._kids.indexOf(it), 1); it._parent = bin; bin._kids.push(it); }
  const root = item('root', { type: 3 });
  const seqs = [];
  function piece(tr, it, at, inS, outS) { const c = { name: it ? it.name : 'Graphic', projectItem: it, start: time(at), end: time(at + outS - inS), inPoint: time(inS), outPoint: time(outS), remove() { tr._clips.splice(tr._clips.indexOf(c), 1); } }; tr._clips.push(c); tr._clips.sort((x, y) => x.start.seconds - y.start.seconds); return c; }
  function track(seq, isVideo) {
    const clips = [];
    const tr = { clips: coll(clips), _clips: clips, overwriteClip(it, at) {
      const inS = it._in, outS = it._out;
      if (it._video && isVideo) piece(tr, it, at, inS, outS); else if (!isVideo && it._audio) piece(tr, it, at, inS, outS);
      if (isVideo && it._audio) piece(seq._a[seq._v.indexOf(tr)] || seq._a[0], it, at, inS, outS);
      if (isVideo && !it._video && !it._audio) return false;
      return true; } };
    return tr;
  }
  function sequence(name) {
    const marks = [];
    const seq = { sequenceID: 's' + (nextId++), name, timebase: String(TICKS / 25), _v: [], _a: [], videoDisplayFormat: 101, _marks: marks,
      markers: { getFirstMarker: () => marks[0] || null, getNextMarker: m => marks[marks.indexOf(m) + 1] || null, deleteMarker(m) { marks.splice(marks.indexOf(m), 1); } },
      get end() { let e = 0; for (const t of seq._v.concat(seq._a)) for (const c of t._clips) e = Math.max(e, c.end.seconds); return String(Math.round(e * TICKS)); },
      clone() { const c = sequence(name + ' Copy'); c._v.forEach((t, i) => seq._v[i]._clips.forEach(x => piece(t, x.projectItem, x.start.seconds, x.inPoint.seconds, x.outPoint.seconds))); c._a.forEach((t, i) => seq._a[i]._clips.forEach(x => piece(t, x.projectItem, x.start.seconds, x.inPoint.seconds, x.outPoint.seconds))); c._marks.push(...marks.map(m => Object.assign({}, m))); return true; } };
    seq.videoTracks = coll(seq._v, 'numTracks'); seq.audioTracks = coll(seq._a, 'numTracks');
    for (let i = 0; i < 3; i++) { seq._v.push(track(seq, true)); seq._a.push(track(seq, false)); }
    seq.projectItem = item(name, { path: '' }); seq.projectItem._seq = seq; put(seq.projectItem, root);
    Object.defineProperty(seq.projectItem, 'name', { get: () => seq.name, set: v => { seq.name = v; } });
    seqs.push(seq);
    return seq;
  }
  let active = null;
  const project = { rootItem: root, path: '/p/P.prproj', get sequences() { return coll(seqs, 'numSequences'); }, get activeSequence() { return active; }, openSequence(id) { active = seqs.find(s => s.sequenceID === id); return true; } };
  const ctx = { app: { project, path: '/Applications/Premiere/', enableQE() {} }, qe: { project: { getActiveSequence: () => ({ addTracks() {} }) } }, $: { os: 'Macintosh' }, JSON, File: function (p) { return { exists: fs.existsSync(p) }; }, Time: function () { this.seconds = 0; } };
  vm.createContext(ctx);
  for (const f of ['jsx/host.jsx', 'jsx/tools/footagetl.jsx']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  const add = (name, o, bin) => { const it = item(name, o); put(it, bin || root); return it; };
  const call = async (name, a) => JSON.parse(JSON.stringify(ctx.UStudio.fn[name](a)));
  return { add, sequence, piece, seqs, root, call, project, item };
}

testHost('timeline footage in Premiere: every source once (video, sound, photo, nested), full-length copies in a new bin, the string out at full length in order of first use; the editor’s bins, clips and cut untouched', async () => {
  const P = makePremiere();
  const shoot = P.root.createBin('Shoot');
  const A = P.add('A.mp4', { dur: 40, in: 5, out: 25 }, shoot), B = P.add('B.mp4', { dur: 60 }, shoot), W = P.add('VO.wav', { dur: 30, video: false }, shoot);
  const S = P.add('Still.jpg', { dur: 0, audio: false }, shoot), N = P.add('Nested.mp4', { dur: 10 }, shoot), ADJ = P.add('Adjustment Layer', { adj: true, path: '' }, shoot), G = P.add('Lower third', { path: '' }, shoot);
  const inner = P.sequence('Montage');
  P.piece(inner._v[0], N, 0, 2, 4);
  const cut = P.sequence('My Cut');
  P.piece(cut._v[0], B, 0, 10, 14); P.piece(cut._a[0], B, 0, 10, 14);
  P.piece(cut._v[0], A, 4, 8, 12); P.piece(cut._a[0], A, 4, 8, 12);
  P.piece(cut._v[0], B, 8, 30, 33);                       // B used twice: once in the bin
  P.piece(cut._v[1], inner.projectItem, 11, 1, 3);        // the nested sequence: N used from 11 - 1 + 0 = 10
  P.piece(cut._a[1], W, 2, 0, 9);
  P.piece(cut._v[2], ADJ, 0, 0, 5); P.piece(cut._v[2], G, 6, 0, 3); P.piece(cut._v[2], null, 9, 0, 2); P.piece(cut._v[1], S, 13, 0, 2);
  cut._marks.push({ name: 'note' });
  const before = JSON.stringify([cut._v, cut._a].map(ts => ts.map(t => t._clips.map(c => [c.name, c.start.seconds, c.inPoint.seconds]))));

  const read = await P.call('footageRead', { seqId: cut.sequenceID });
  const p = T.plan(read);
  assert.deepStrictEqual(p.clips.map(c => [c.name, c.kind, c.first, c.start, c.end]), [['B.mp4', 'video', 0, 0, 60], ['VO.wav', 'audio', 2, 0, 30], ['A.mp4', 'video', 4, 0, 40], ['Nested.mp4', 'video', 10, 0, 10], ['Still.jpg', 'still', 13, 0, 5]],
    'full media, not the parts used nor the clip’s own In/Out (A has 5–25 set)');
  assert.deepStrictEqual(read.nested, ['Montage']);
  assert.deepStrictEqual(p.skipped.map(s => s.why).sort(), ['adjustment layers', 'titles and graphics']);
  assert.deepStrictEqual(p.skipped.find(s => s.why === 'titles and graphics').names.sort(), ['Graphic', 'Lower third']);

  viaHost(P.call);
  const r = await T.make({ seqId: cut.sequenceID, stringOut: true }, job());
  // the bin: full-length subclips without fixed ends; the photo can't be one in this stand-in and is reported
  const bin = P.root._kids.find(b => b.name === 'JMG Ultra Studio')._kids.find(b => b.name === 'My Cut – Footage');
  assert.ok(bin, 'JMG Ultra Studio / My Cut – Footage');
  const subs = bin._kids.filter(x => x._of);
  assert.deepStrictEqual(subs.map(x => [x.name, x._sub[0], x._sub[1], x._hard]), [['B.mp4', 0, 60, 0], ['VO.wav', 0, 30, 0], ['A.mp4', 0, 40, 0], ['Nested.mp4', 0, 10, 0]]);
  assert.deepStrictEqual(r.failed, ['Still.jpg']);
  assert.strictEqual(r.count, 5); assert.strictEqual(r.total, 60 + 30 + 40 + 10 + 5);
  // the string out: the cut's settings (a copy), empty but for the clips at full length, end to end, originals used
  const so = P.seqs.find(s => s.sequenceID === r.stringOut.id);
  assert.strictEqual(so.name, 'String out – footage from My Cut');
  assert.strictEqual(so.projectItem._parent, bin, 'kept in the footage bin');
  assert.deepStrictEqual(so._marks, [], 'no markers from the cut');
  assert.deepStrictEqual(so._v[0]._clips.map(c => [c.projectItem.name, c.start.seconds, c.inPoint.seconds, c.outPoint.seconds]), [['B.mp4', 0, 0, 60], ['A.mp4', 90, 0, 40], ['Nested.mp4', 130, 0, 10], ['Still.jpg', 140, 0, 5]]);
  assert.deepStrictEqual(so._a.map(t => t._clips.map(c => [c.projectItem.name, c.start.seconds])), [[['B.mp4', 0], ['VO.wav', 60], ['A.mp4', 90], ['Nested.mp4', 130]], [], []]);
  assert.ok([...so._v, ...so._a].every(t => t._clips.every(c => c.projectItem === B || c.projectItem === W || c.projectItem === A || c.projectItem === N || c.projectItem === S)), 'the original clips, not the copies');
  assert.strictEqual(r.stringOut.placed, 5); assert.strictEqual(r.stringOut.length, 145);
  // nothing of the editor's changed: the cut, the clips' own In/Out, the bins they're in
  assert.strictEqual(JSON.stringify([cut._v, cut._a].map(ts => ts.map(t => t._clips.map(c => [c.name, c.start.seconds, c.inPoint.seconds])))), before);
  assert.deepStrictEqual([A._in, A._out, B._in, B._out], [5, 25, 0, 60]);
  assert.ok([A, B, W, S, N, ADJ, G].every(x => x._parent === shoot));
  assert.deepStrictEqual(cut._marks, [{ name: 'note' }]);
  // again: a new bin and a new string out beside the first ones
  const r2 = await T.make({ seqId: cut.sequenceID, stringOut: false }, job());
  assert.strictEqual(r2.binName, 'My Cut – Footage 2'); assert.strictEqual(r2.stringOut, null);
});

testHost('timeline footage in Premiere: a sequence with only titles says so plainly', async () => {
  const P = makePremiere();
  const s = P.sequence('Titles only');
  P.piece(s._v[0], null, 0, 0, 5);
  viaHost(P.call);
  await assert.rejects(T.make({ seqId: s.sequenceID, stringOut: true }, job()), e => e.code === 'NOTHING_FOUND' && /no footage/.test(e.title));
  await assert.rejects(T.make({ seqId: '', stringOut: true }, job()), e => e.code === 'NO_SEQUENCE');
});

/* ---------- Resolve ---------- */
const Fake = require('./resolve-fake');
const HOST = require('../../resolve/host');
function resolveSetup() {
  const F = Fake.make();
  const host = HOST.connect({ api: F.resolve });
  const run = async (name, args) => { const r = await host.run(name, args); if (!r.ok) throw Object.assign(new Error(`${name}: ${r.error.code} ${r.error.detail}`), { code: r.error.code }); return r.data; };
  return { F, run };
}

testHost('timeline footage in Resolve: same results – each source once from all tracks and nested timelines, titles left out, full-length copies in a new bin, the string out end to end at full length', async () => {
  const { F, run } = resolveSetup();
  const a = F.addMedia('/m/A.mp4', { frames: 1000, bin: 'Shoot' }), b = F.addMedia('/m/B.mp4', { frames: 1500, bin: 'Shoot' }), w = F.addMedia('/m/VO.wav', { frames: 750, type: 'Audio', bin: 'Shoot' }), n = F.addMedia('/m/N.mp4', { frames: 250, bin: 'Shoot' });
  a.SetMarkInOut(100, 199);   // the editor's own Mark In/Out: ignored
  const inner = F.addTimeline('Montage', [{ item: n, in: 50, out: 100 }]);
  const cut = F.addTimeline('My Cut', [{ item: b, in: 250, out: 350 }, { item: a, in: 200, out: 300 }, { item: b, in: 750, out: 825 }]);
  F.pool.AppendToTimeline([{ mediaPoolItem: w, startFrame: 0, endFrame: 225, trackIndex: 2, recordFrame: cut._start + 50, mediaType: 2 }]);
  F.pool.AppendToTimeline([{ mediaPoolItem: inner.GetMediaPoolItem(), startFrame: 25, endFrame: 75, trackIndex: 2, recordFrame: cut._start + 275, mediaType: 1 }]);
  F.addTitle(cut, { track: 3, at: 0, len: 50, name: 'Lower third' });
  F.project.SetCurrentTimeline(cut);

  const read = await run('footageRead', { seqId: cut.GetUniqueId() });
  const p = T.plan(read);
  assert.deepStrictEqual(p.clips.map(c => [c.name, c.kind, c.first, c.start, c.end]), [['B.mp4', 'video', 0, 0, 60], ['VO.wav', 'audio', 2, 0, 30], ['A.mp4', 'video', 4, 0, 40], ['N.mp4', 'video', 10, 0, 10]]);
  assert.deepStrictEqual(read.nested, ['Montage']);
  assert.deepStrictEqual(p.skipped, [{ why: 'titles and generators', names: ['Lower third'] }]);

  viaHost(run);
  const r = await T.make({ seqId: cut.GetUniqueId(), stringOut: true }, job());
  assert.deepStrictEqual([r.count, r.made, r.failed, r.total], [4, 4, [], 140]);
  const bin = F.bin('JMG Ultra Studio/My Cut – Footage');
  assert.deepStrictEqual(bin._clips.filter(c => !/String out/.test(c.GetName())).map(c => [c.GetName(), c._start, c._end]), [['B.mp4', 0, 1499], ['VO.wav', 0, 749], ['A.mp4', 0, 999], ['N.mp4', 0, 249]]);
  const so = F.timelines.find(t => t.GetUniqueId() === r.stringOut.id);
  assert.strictEqual(so.GetName(), 'String out – footage from My Cut');
  const v1 = so.GetItemListInTrack('video', 1).map(i => [i.GetMediaPoolItem().GetName(), i.GetStart() - so._start, i.GetSourceStartFrame(), i.GetDuration()]);
  assert.deepStrictEqual(v1, [['B.mp4', 0, 0, 1500], ['A.mp4', 2250, 0, 1000], ['N.mp4', 3250, 0, 250]]);
  assert.ok(so.GetItemListInTrack('audio', 1).some(i => i.GetMediaPoolItem() === w && i.GetStart() - so._start === 1500), 'the sound file after B, on the audio track');
  assert.strictEqual(so.GetItemListInTrack('video', 3).length, 0, 'no title from the cut');
  assert.strictEqual(r.stringOut.placed, 4);
  // the cut and the editor's clips untouched
  assert.strictEqual(cut.GetItemListInTrack('video', 1).length, 3);
  assert.deepStrictEqual(a.GetMarkInOut().video, { in: 100, out: 199 });
  assert.ok([a, b, w, n].every(c => F.bin('Shoot')._clips.includes(c)));
});
