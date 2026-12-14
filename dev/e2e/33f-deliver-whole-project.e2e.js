// Deliver › Other editors › Move the whole project in the real editor (Premiere and Resolve): the test project is saved
// (every sequence as FCP 7 XML, project.json with its bins), then rebuilt in the same editor inside one bin named
// after it – the bins are made, the media imported into them and each sequence brought in into its bin. The project's
// own sequences are never changed; the rebuilt sequences are taken away again (the rebuilt bin and its clips stay).
const fs = require('fs'), path = require('path');
const [c1] = await T.importOnce([T.media('concert', 'C001_sharp_static.mp4')], 'Test – E2E');
const seq = await T.freshSequence('E2E Whole project', c1.id, 'Test – E2E');
await US.host.call('placeClips', { seqId: seq.id, clips: [{ id: c1.id, in: 1, out: 4 }] });   // a new sequence is empty (found in Premiere, 14 Dec 2026)
await US.host.call('addSequenceMarkers', { seqId: seq.id, markers: [{ start: 1, name: 'Whole' }] });
const keep = new Set((await US.host.call('listSequences')).map(s => s.id));
const tree = await US.host.call('projectTree', {});
T.assert(tree.items.some(i => i.kind === 'sequence' && i.seqId === seq.id && i.bin.join('/') === 'Test – E2E'), 'projectTree: the test sequence, in its bin');
T.assert(tree.items.some(i => i.kind === 'clip' && i.path && /C001_sharp_static/.test(i.path)), 'projectTree: the clip with its file');

// 1. out
const out = await T.action('deliver.projectOut', {});
const man = JSON.parse(fs.readFileSync(path.join(out.dir, 'project.json'), 'utf8'));
const mine = man.sequences.find(s => s.name === 'E2E Whole project');
T.assert(mine && mine.file && fs.existsSync(path.join(out.dir, mine.file)), 'the test sequence saved: ' + (mine && mine.file));
T.assert(man.sequences.filter(s => !s.error).length === out.sequences, 'project.json lists every saved sequence');

// 2. back in, in its own bin
const back = await T.action('deliver.projectIn', { folder: out.dir, intoBin: true });
const bins = (await US.host.call('listBins')).map(b => b.path);
T.assert(bins.some(p => p === back.top), 'the bin named after the project: ' + back.top);
T.assert(bins.some(p => p === `${back.top} / Test – E2E`), 'the test bin inside it');
const mineBack = back.sequences.find(s => s.name.startsWith('E2E Whole project'));
T.assert(mineBack && mineBack.clips >= 1, 'the test sequence rebuilt with its clip: ' + JSON.stringify(mineBack));
const info = await US.host.call('sequenceInfo', { seqId: mineBack.seqId });
T.assert(info.markers.some(m => m.name === 'Whole'), 'its marker came across');
T.assert(!keep.has(mineBack.seqId), 'a new sequence');

// 3. the project's own sequences are as they were; the rebuilt ones are taken away
T.assert((await US.host.call('sequenceInfo', { seqId: seq.id })).markers.length === 1, 'the original is unchanged');
for (const s of await US.host.call('listSequences')) if (!keep.has(s.id)) await US.host.call('deleteSequence', { seqId: s.id });
try { fs.rmSync(out.dir, { recursive: true, force: true }); } catch (e) { /* left in the exports folder */ }
return { saved: out.sequences, rebuilt: back.sequences.length, failed: back.failed.length, how: mineBack.how };
