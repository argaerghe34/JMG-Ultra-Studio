// Resolve 21.2 timelines as they really are (measured 15 Dec 2026 in Resolve Studio 21.2.0.6): transitions are listed
// among a track's items, and titles, generators and clips whose Media Pool clip was deleted THROW ("Item is not a
// media") when asked for their clip or source frames. Every command that reads a timeline must take both in its stride.
// Also: the timeline's In/Out as offsets from its first frame (seqSet ↔ sequenceInfo), and Export from Bin's range render.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { test } = require('./harness');
const { setup } = require('./resolve-render-kit');

/** A, B, C end to end on V1/A1 (4 s each at 25 fps), two Cross Dissolves on V1 (5 items), a title on V2 at 1–3 s and
    a clip whose Media Pool clip was deleted on V3 at 0–2 s. */
function cut() {
  const S = setup();
  const file = n => { const f = path.join(S.dir, n); fs.writeFileSync(f, 'x'); return f; };
  const a = S.F.addMedia(file('A.mp4'), { frames: 2500 }), b = S.F.addMedia(file('B.mp4'), { frames: 2500 }), c = S.F.addMedia(file('C.mp4'), { frames: 2500 });
  const d = S.F.addMedia(file('D.mp4'), { frames: 2500 });
  const tl = S.F.addTimeline('Cut', [{ item: a, in: 100, out: 200, at: 0 }, { item: b, in: 0, out: 100, at: 100 }, { item: c, in: 50, out: 150, at: 200 }, { item: d, in: 0, out: 50, at: 0, track: 3, mediaType: 1 }]);
  S.F.addTransition(tl, { track: 1, at: 88, len: 25 }); S.F.addTransition(tl, { track: 1, at: 188, len: 25 });
  const title = S.F.addTitle(tl, { track: 2, at: 25, len: 50, name: 'Text+' });
  S.F.pool.DeleteClips([d]);   // its clip on V3 is left with no Media Pool clip
  return Object.assign(S, { a, b, c, d, tl, title, seqId: tl.GetUniqueId(), R: S.host.R });
}
const touched = S => S.F.log.filter(l => l[0] === 'transition touched');

test('resolve timeline items: the stand-in behaves like 21.2 – transitions among the items, titles and lost clips refuse', () => {
  const S = cut();
  assert.strictEqual(S.tl.GetItemListInTrack('video', 1).length, 5, '3 clips + 2 transitions');
  assert.throws(() => S.title.GetMediaPoolItem(), /Item is not a media/);
  assert.throws(() => S.title.GetSourceStartFrame(), /Item is not a media/);
  assert.throws(() => S.tl.GetItemListInTrack('video', 3)[0].GetMediaPoolItem(), /Item is not a media/);
  assert.throws(() => S.tl.GetItemListInTrack('video', 1).find(i => i.GetType() === 'transition').GetSourceEndFrame(), /Item is not a media/);
});

test('resolve timeline items: sequenceInfo and editRead read a timeline with titles, lost clips and transitions (PA7)', async () => {
  const S = cut();
  const o = await S.run('sequenceInfo', { seqId: S.seqId });
  assert.deepStrictEqual(o.video[0].clips.map(c => [c.name, c.start, c.end, c.in, c.out]), [['A.mp4', 0, 4, 4, 8], ['B.mp4', 4, 8, 0, 4], ['C.mp4', 8, 12, 2, 6]], 'transitions aren’t clips');
  const [t] = o.video[1].clips;
  assert.deepStrictEqual([t.name, t.start, t.end, t.in, t.out, t.itemId], ['Text+', 1, 3, 0, 2, undefined], 'a title: a piece with no media');
  const [lost] = o.video[2].clips;
  assert.deepStrictEqual([lost.name, lost.start, lost.end, lost.itemId], ['D.mp4', 0, 2, undefined], 'a clip whose Media Pool clip is gone');
  assert.strictEqual(o.audio[0].clips.length, 3);
  const e = await S.run('editRead', { seqId: S.seqId });
  assert.deepStrictEqual(e.video.map(tr => tr.clips.length), [3, 1, 1]);
  const tr = S.tl.GetItemListInTrack('video', 1).find(i => i.GetType() === 'transition');
  const it = S.R.itemTimes(S.tl, tr);
  assert.deepStrictEqual(Object.values(it).map(v => Math.round(v * 1000) / 1000), [3.52, 4.52, 0, 1, 1], 'itemTimes never throws: ' + JSON.stringify(it));
  assert.deepStrictEqual(touched(S), []);
});

test('resolve timeline items: commands that walk the tracks skip transitions and take titles and lost clips as not media (PA3)', async () => {
  const S = cut();
  const u = await S.run('selectsSequenceUses', { seqId: S.seqId, allTracks: true });
  assert.deepStrictEqual(u.uses.map(x => [x.name, x.in, x.out]), [['A.mp4', 4, 8], ['B.mp4', 0, 4], ['C.mp4', 2, 6]]);
  assert.strictEqual(u.skipped.graphics, 2, 'the title and the lost clip – not the transitions');
  assert.strictEqual((await S.run('selectsSequenceUses', { seqId: S.seqId })).uses.length, 3, 'V1 only');
  const [st] = await S.run('askStamp', { seqIds: [S.seqId] });
  assert.strictEqual(st.clips, 3 + 1 + 1 + 3, 'clips only');
  assert.deepStrictEqual((await S.run('storyMulticamsIn', { seqId: S.seqId })).multicams, []);
  // a line across a cut with a Cross Dissolve on it: both clips, nothing named as missing
  const out = S.F.addTimeline('Selects', []);
  let r = await S.run('storyPlaceFromSequence', { seqId: out.GetUniqueId(), srcSeqId: S.seqId, cursor: 0, ranges: [{ start: 3.5, end: 4.5 }] });
  assert.deepStrictEqual([r.missing, r.layers], [[], 4], JSON.stringify(r));
  // the title and the lost clip are named, as in Premiere
  r = await S.run('storyPlaceFromSequence', { seqId: out.GetUniqueId(), srcSeqId: S.seqId, ranges: [{ start: 1, end: 2 }] });
  assert.deepStrictEqual(r.missing.sort(), ['D.mp4', 'Text+']);
  assert.deepStrictEqual(touched(S), [], 'nothing done to a transition as if it were a clip');
});

test('resolve timeline items: Other editors, MC Selects and the guide/title layout leave transitions out (R.items)', async () => {
  const S = cut();
  const m = (await S.run('nleExport', { seqId: S.seqId })).model;
  assert.ok(!Object.keys(m.lost).some(k => /Cross Dissolve/.test(k)), 'a transition isn’t a lost title: ' + JSON.stringify(m.lost));
  assert.ok(Object.keys(m.lost).some(k => /Text\+/.test(k)), 'the real title still is: ' + JSON.stringify(m.lost));
  assert.strictEqual(m.video[0].clips.length, 3, 'three clips on V1');
  const mc = await S.run('mcRead', { seqId: S.seqId });
  assert.strictEqual(mc.other, 3, 'V1’s three clips, not its two transitions');
  assert.deepStrictEqual(touched(S), []);
});

test('resolve seqSet: In/Out written as offsets from the timeline’s first frame, read back the same by sequenceInfo; one point keeps the other (PA1)', async () => {
  const S = cut(), info = () => S.run('sequenceInfo', { seqId: S.seqId, clips: false }).then(o => [o.inPoint, o.outPoint]);
  assert.deepStrictEqual(await info(), [0, 12], 'none set: the whole timeline');
  let r = await S.run('seqSet', { seqId: S.seqId, inPoint: 2, outPoint: 6 });
  assert.deepStrictEqual(r.done, ['in', 'out']);
  assert.deepStrictEqual(S.tl.GetMarkInOut().video, { in: 50, out: 149 }, 'as measured in Resolve 21.2');
  assert.deepStrictEqual(await info(), [2, 6]);
  r = await S.run('seqSet', { seqId: S.seqId, outPoint: 8 });
  assert.deepStrictEqual([r.done, await info()], [['out'], [2, 8]], 'the In stays');
  r = await S.run('seqSet', { seqId: S.seqId, inPoint: 1 });
  assert.deepStrictEqual([r.done, await info()], [['in'], [1, 8]], 'the Out stays');
  await S.run('seqSet', { seqId: S.seqId, inPoint: 10 });
  assert.deepStrictEqual(await info(), [10, 10.04], 'an In past the Out takes the Out with it');
  await S.run('seqSet', { seqId: S.seqId, outPoint: 99 });
  assert.deepStrictEqual(await info(), [10, 12], 'held at the end of the timeline');
  // a timeline with no marks: only the Out asked for, the In at the start
  const S2 = cut();
  await S2.run('seqSet', { seqId: S2.seqId, outPoint: 4 });
  assert.deepStrictEqual(S2.tl.GetMarkInOut().video, { in: 0, out: 99 });
  assert.ok(!S.F.log.some(l => l[0] === 'SetMarkInOut refused'));
});

test('resolve bexQueueRange: a whole clip and a subclip rendered from the right frames; the temporary timeline goes when it’s done (TE9)', async () => {
  const S = setup();
  const file = path.join(S.dir, 'C0001.mp4'); fs.writeFileSync(file, 'x');
  const clip = S.F.addMedia(file, { frames: 500 });
  const [sub] = S.F.resolve.GetMediaStorage().AddItemListToMediaPool([{ media: file, startFrame: 100, endFrame: 349 }]);   // 4 s – 14 s
  const timelines = S.F.timelines.length, out = n => path.join(S.dir, 'renders', n);
  const start = 86400;   // the stand-in's timelines start at 01:00:00:00
  // the whole clip: 4 s – 8 s of the media
  const j1 = await S.run('bexQueueRange', { id: clip.GetUniqueId(), out: out('whole.mp4'), preset: 'resolve:h264', start: 4, end: 8 });
  // the subclip: 6 s – 10 s of the media = 2 s – 6 s into the subclip, which starts the temporary timeline
  const j2 = await S.run('bexQueueRange', { id: sub.GetUniqueId(), out: out('sub.mp4'), preset: 'resolve:h264', start: 6, end: 10 });
  const [a, b] = S.F.jobLog;
  assert.ok(/^Ultra Studio temp /.test(a.timeline) && /^Ultra Studio temp /.test(b.timeline));
  assert.deepStrictEqual([a.settings.SelectAllFrames, a.settings.MarkIn - start, a.settings.MarkOut - start], [false, 100, 199], 'frames 100–199 of the clip');
  assert.deepStrictEqual(a.audio.map(x => x.src), [0], 'the whole clip laid from its first frame');
  assert.deepStrictEqual([b.settings.SelectAllFrames, b.settings.MarkIn - start, b.settings.MarkOut - start], [false, 50, 149], 'offset by the subclip’s start');
  assert.deepStrictEqual(b.audio.map(x => x.src), [100], 'the subclip laid whole, from its own start');
  assert.strictEqual(S.F.timelines.length, timelines + 2, 'a temporary timeline per render until it’s done');
  assert.deepStrictEqual(clip.GetMarkInOut(), {}, 'the clip’s own marks untouched');
  await S.run('startEncoderBatch', { ids: [j1.id, j2.id] });
  const st = await S.run('renderJobStatus', { ids: [j1.id, j2.id] });
  assert.deepStrictEqual(st.map(x => x.status), ['complete', 'complete']);
  assert.strictEqual(S.F.timelines.length, timelines, 'the temporary timelines are gone');
  assert.ok(!S.F.root._subs.some(f => f._name === 'JMG Ultra Studio' && f._subs.some(s => s._name === 'Temp' && s._clips.length)), 'nothing left in the Temp bin');
});
