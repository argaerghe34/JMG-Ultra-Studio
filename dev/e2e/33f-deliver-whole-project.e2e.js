// Deliver › Other editors › Move the whole project in the real editor (Premiere and Resolve): the test project is saved
// (every sequence as FCP 7 XML, project.json with its bins), then rebuilt in the same editor inside one bin named
// after it – the bins are made, the media imported into them and each sequence brought in into its bin. The project's
// own sequences are never changed; the rebuilt bin – its sequences and clips – is taken away again.
// The whole test project (hundreds of sequences, over a thousand clips) is too big to save and rebuild in one test, so
// the editor's project tree is cut down to the bin 'Test – E2E' while the test runs – as the run by hand on 14 Dec did.
const fs = require('fs'), path = require('path');
const [c1] = await T.importOnce([T.media('concert', 'C001_sharp_static.mp4')], 'Test – E2E');
const seq = await T.freshSequence('E2E Whole project', c1.id, 'Test – E2E');
await US.host.call('placeClips', { seqId: seq.id, clips: [{ id: c1.id, in: 1, out: 4 }] });   // a new sequence is empty (found in Premiere, 14 Dec 2026)
await US.host.call('addSequenceMarkers', { seqId: seq.id, markers: [{ start: 1, name: 'Whole' }] });
const keep = new Set((await US.host.call('listSequences')).map(s => s.id));
const tree = await US.host.call('projectTree', {});
T.assert(tree.items.some(i => i.kind === 'sequence' && i.seqId === seq.id && i.bin.join('/') === 'Test – E2E'), 'projectTree: the test sequence, in its bin');
T.assert(tree.items.some(i => i.kind === 'clip' && i.path && /C001_sharp_static/.test(i.path)), 'projectTree: the clip with its file');

// only the test bin (and the bins inside it) goes out
const BIN = 'Test – E2E';
const inBin = b => { const k = Array.isArray(b) ? b.join('/') : String(b || '').split(' / ').join('/'); return k === BIN || k.startsWith(BIN + '/'); };
const hostCall = US.host.call;
US.host.call = async function (name) {
  const r = await hostCall.apply(this, arguments);
  if (name !== 'projectTree' || !r) return r;
  return Object.assign({}, r, { items: (r.items || []).filter(i => inBin(i.bin)), bins: (r.bins || []).filter(inBin) });
};
let out, back;
const removeRebuilt = async top => {
  if (!top) return;
  // the rebuilt bin sits at the top of the project: remove it with everything in it (the media files stay on disk)
  if (US.app.is('resolve')) await T.devEval(`const f = R.list(R.root().GetSubFolderList()).find(x => x.GetName() === ${JSON.stringify(top)}); if (f) R.pool().DeleteFolders([f]); if (R.forget) R.forget(); return !!f;`);
  else await US.host.rawEval(`(function(){ var r = app.project.rootItem, n = 0; for (var i = r.children.numItems - 1; i >= 0; i--) { var c = r.children[i]; if (c.type === ProjectItemType.BIN && c.name === ${JSON.stringify(top)}) { c.deleteBin(); n++; } } return String(n); })()`);
};
try {

// 1. out
out = await T.action('deliver.projectOut', {});
const man = JSON.parse(fs.readFileSync(path.join(out.dir, 'project.json'), 'utf8'));
const mine = man.sequences.find(s => s.name === 'E2E Whole project');
T.assert(mine && mine.file && fs.existsSync(path.join(out.dir, mine.file)), 'the test sequence saved: ' + (mine && mine.file));
T.assert(man.sequences.filter(s => !s.error).length === out.sequences, 'project.json lists every saved sequence');
T.assert(man.sequences.every(s => inBin(s.bin)), 'only the test bin was saved');

// 2. back in, in its own bin
back = await T.action('deliver.projectIn', { folder: out.dir, intoBin: true });
const bins = (await US.host.call('listBins')).map(b => b.path);
T.assert(bins.some(p => p === back.top), 'the bin named after the project: ' + back.top);
T.assert(bins.some(p => p === `${back.top} / Test – E2E`), 'the test bin inside it');
const mineBack = back.sequences.find(s => s.name.startsWith('E2E Whole project'));
T.assert(mineBack && mineBack.clips >= 1, 'the test sequence rebuilt with its clip: ' + JSON.stringify(mineBack));
const info = await US.host.call('sequenceInfo', { seqId: mineBack.seqId });
T.assert(info.markers.some(m => m.name === 'Whole'), 'its marker came across');
T.assert(!keep.has(mineBack.seqId), 'a new sequence');

// 3. the project's own sequences are as they were
T.assert((await US.host.call('sequenceInfo', { seqId: seq.id })).markers.length === 1, 'the original is unchanged');
} finally {
  // the real projectTree again; then everything this test made is taken away, even when it failed half-way
  US.host.call = hostCall;
  for (const s of await US.host.call('listSequences')) if (!keep.has(s.id)) { try { await US.host.call('deleteSequence', { seqId: s.id }); } catch (e) { /* already gone with its bin */ } }
  try { await removeRebuilt(back && back.top); } catch (e) { console.warn('33f: the rebuilt bin was left in the project', e); }
  try { if (out && out.dir) fs.rmSync(out.dir, { recursive: true, force: true }); } catch (e) { /* left in the exports folder */ }
}
const after = (await US.host.call('listBins')).map(b => b.path);
T.assert(!after.includes(back.top), 'the rebuilt bin was taken away: ' + back.top);
return { saved: out.sequences, rebuilt: back.sequences.length, failed: back.failed.length, how: back.sequences.find(s => s.name.startsWith('E2E Whole project')).how };
