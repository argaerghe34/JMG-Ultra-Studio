// Timeline Footage (Advanced) in the real editor, on the test project's own media:
//  1. A small cut – C009 used twice (2–4 s and 6–8 s), C001 once (1–3 s), a music file under it – gives a new bin
//     "JMG Ultra Studio / Timeline Footage e2e – Footage" with each source once (3 clips, full length), and the clips stay
//     in the test bin they came from.
//  2. The string out "String out – footage from Timeline Footage e2e": every clip end to end at its FULL length from
//     its first frame, in order of first use (C009, then the music, then C001), with the cut's settings.
//  3. The cut itself is exactly as it was; the tab opens from Advanced; Ask understands the request.
// Nothing is downloaded and no AI is used. Premiere can't delete clips from a script, so each run leaves its footage bin
// (numbered "… 2", "… 3" on later runs) in the test project; the sequences it made are deleted.
const F = US.footageTl;
T.assert(F && US.tools.get('footagetl'), 'Timeline Footage is loaded');
T.assert(US.ADVANCED_TOOLS.includes('footagetl'), 'it lives in Advanced');
const fns = await US.host.call('listFns');
T.assert(['footageRead', 'footageEmptyCopy', 'createSubclips', 'placeClips'].every(f => fns.includes(f)), 'the editor has the commands');

const out = {}, made = [];
const BIN = 'Test – Timeline Footage';
const [c1, c9, music] = await T.importOnce([T.media('concert', 'C001_sharp_static.mp4'), T.media('concert', 'C009_slow_pan_good.mp4'), T.media('audio', 'music_92bpm.wav')], BIN);
const shape = s => JSON.stringify([s.video, s.audio].map(ts => ts.map(t => t.clips.map(c => [c.name, +c.start.toFixed(2), +c.end.toFixed(2), +c.in.toFixed(2)]))));
const clipsOn = (tracks, name) => [].concat(...tracks.map(t => t.clips.filter(c => c.name === name).map(c => Object.assign({ track: t.index }, c))));
try {
  const cut = await T.freshSequence('Timeline Footage e2e', c1.id, BIN);
  made.push(cut.id);
  await US.host.call('placeClips', { seqId: cut.id, clips: [
    { id: c9.id, in: 2, out: 4, at: 0, v: 0, a: 0 }, { id: c1.id, in: 1, out: 3, at: 2, v: 0, a: 0 }, { id: c9.id, in: 6, out: 8, at: 4, v: 0, a: 0 },
    { id: music.id, in: 0, out: 6, at: 0, v: 0, a: 1, video: false }] });
  const before = await US.host.call('sequenceInfo', { seqId: cut.id });
  T.assert(clipsOn(before.video, c9.name).length === 2 && clipsOn(before.video, c1.name).length === 1 && clipsOn(before.audio, music.name).length === 1, 'the cut is set up: ' + shape(before));

  // what it reads: each source once, full length, in order of first use
  const read = await US.host.call('footageRead', { seqId: cut.id }), p = F.plan(read);
  T.assert(p.clips.length === 3, 'three sources, each once: ' + p.clips.map(c => c.name).join(', '));
  T.assert(p.clips[2].name === c1.name, 'C001 comes last (first used at 2 s): ' + p.clips.map(c => `${c.name}@${c.first}`).join(', '));
  T.assert(p.clips.every(c => c.start === 0), 'every clip from its first frame');
  T.near(p.clips.find(c => c.name === c9.name).end, 10, 0.1, 'C009 at its full 10 s');
  T.near(p.clips.find(c => c.name === c1.name).end, 10, 0.1, 'C001 at its full 10 s');

  const r = await US.jobs.run({ title: 'Timeline Footage (e2e)', tool: 'footagetl' }, job => F.make({ seqId: cut.id, stringOut: true }, job));
  T.assert(r && r.made === 3 && !r.failed.length, 'three clips in the bin: ' + (r && r.summary));
  made.push(r.stringOut.id);
  out.summary = r.summary;

  // 1. the bin
  const bins = await US.host.call('listBins'), bin = bins.find(b => b.path === r.binPath.split('/').join(' / '));
  T.assert(bin && /^Timeline Footage e2e – Footage( \d+)?$/.test(r.binName), 'the new bin is there: ' + r.binPath);
  const inBin = await US.host.call('binItems', { binId: bin.id, kinds: [], recursive: false });
  const names = inBin.filter(i => i.kind !== 'sequence').map(i => i.name).sort();
  T.assert(JSON.stringify(names) === JSON.stringify([c1.name, c9.name, music.name].sort()), 'each clip once in the bin: ' + names.join(', '));
  const copies = await US.host.call('itemsInfo', { ids: inBin.filter(i => i.kind !== 'sequence').map(i => i.id) });
  T.assert(copies.every(x => x && (x.rangeEnd - x.rangeStart) > 9.9 || x.kind === 'audio'), 'the copies are full length: ' + copies.map(x => `${x.name} ${x.rangeStart}–${x.rangeEnd}`).join(', '));
  const home = await US.host.call('itemsInfo', { ids: [c1.id, c9.id, music.id] });
  T.assert(home.every(x => x && x.bin === BIN), 'the editor’s clips stay in their own bin: ' + home.map(x => x && x.bin).join(', '));

  // 2. the string out
  T.assert(/^String out – footage from Timeline Footage e2e( \d+)?$/.test(r.stringOut.name), 'named for the cut: ' + r.stringOut.name);
  const so = await US.host.call('sequenceInfo', { seqId: r.stringOut.id });
  const v9 = clipsOn(so.video, c9.name), v1 = clipsOn(so.video, c1.name), am = clipsOn(so.audio, music.name);
  T.assert(v9.length === 1 && v1.length === 1 && am.length === 1, 'each clip once on the string out: ' + shape(so));
  T.near(v9[0].start, 0, 0.05, 'C009 first'); T.near(v9[0].in, 0, 0.05, 'from its first frame'); T.near(v9[0].end - v9[0].start, 10, 0.1, 'all 10 s of it');
  const mLen = p.clips.find(c => c.name === music.name).end;
  T.near(am[0].start, 10, 0.05, 'then the music'); T.near(am[0].end - am[0].start, mLen, 0.1, `all ${mLen.toFixed(1)} s of it`);
  T.near(v1[0].start, 10 + mLen, 0.05, 'then C001'); T.near(v1[0].end - v1[0].start, 10, 0.1, 'all 10 s of it');
  T.assert(!so.markers || !so.markers.length, 'no markers');

  // 3. the cut and the tab
  const after = await US.host.call('sequenceInfo', { seqId: cut.id });
  T.assert(shape(after) === shape(before), 'the cut is exactly as it was');
  US.tools.open('advanced'); await T.sleep(100);
  const view = () => document.querySelector('.view > :not(.hidden)');
  const tile = view().querySelector('.tile[data-tool="footagetl"]');
  T.assert(tile, 'a Timeline Footage tile in Advanced');
  tile.click(); await T.sleep(200);
  T.assert(view().querySelector('[data-ftl="stringout"]') && /Timeline Footage/.test(view().querySelector('.tool-title').textContent), 'the tab opened');
  T.assert(US.actions.get('footagetl.make').match('make a bin of all the footage in this timeline'), 'Ask understands the request');
} finally {
  for (const id of made) { try { await US.host.call('deleteSequence', { seqId: id }); } catch (e) { /* already gone */ } }
  US.tools.open('home');
}
return out;
