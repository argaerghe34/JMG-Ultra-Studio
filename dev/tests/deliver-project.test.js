// Deliver › Other editors › Move the whole project (js/tools/33-deliver-project.js): every sequence with the bins it
// and its clips are in, saved from one editor and rebuilt in the other. The Resolve side runs against the stand-in
// Resolve; Premiere's commands are stubbed (their shape is checked in the last test).
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { load, test, ROOT } = require('./harness');
const { setup, asResolve, fakeJob } = require('./resolve-render-kit');
const { connect } = require('../../resolve/host');
const US = load(['js/tools/33-deliver-nlexml.js', 'js/tools/33-deliver-move.js', 'js/tools/33-deliver-project.js']);
const P = US.deliverProject;
const FIX = path.join(ROOT, 'dev', 'tests', 'fixtures', 'nle');
const fixture = f => fs.readFileSync(path.join(FIX, f), 'utf8');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'us-proj-'));

function asPremiere(stub) {
  const keep = { is: US.app.is, call: US.host.call }, calls = [];
  US.app.is = w => w === 'premiere';
  US.host.call = async (fn, a) => { calls.push([fn, a]); if (!stub[fn]) throw new Error('unexpected host call ' + fn); return stub[fn](a); };
  return { calls, restore() { US.app.is = keep.is; US.host.call = keep.call; } };
}

/** A Premiere project as projectTree gives it: two bins deep, a clip in two bins, two sequences of the same name. */
function premiereTree(media) {
  return {
    name: 'Wedding',
    bins: [['Footage'], ['Footage', 'Cam A'], ['Footage', 'Cam B'], ['Edits'], ['Empty / old']],
    items: [
      { kind: 'clip', name: 'C0012.MP4', bin: ['Footage', 'Cam A'], path: media.a },
      { kind: 'clip', name: 'C0015.MP4', bin: ['Footage', 'Cam A'], path: media.b },
      { kind: 'clip', name: 'B_rings.mov', bin: ['Footage', 'Cam B'], path: media.c },
      { kind: 'clip', name: 'C0012.MP4', bin: ['Edits'], path: media.a },
      { kind: 'sequence', name: 'First look', bin: ['Edits'], seqId: 'S1' },
      { kind: 'sequence', name: 'First look', bin: [], seqId: 'S2' },
      { kind: 'sequence', name: 'Broken', bin: ['Edits'], seqId: 'S3' },
      { kind: 'other', name: 'Title 01', bin: ['Edits'], why: 'no media file (title, matte, adjustment layer…)' },
      { kind: 'other', name: 'Black Video', bin: [], why: 'no media file (title, matte, adjustment layer…)' }
    ]
  };
}
function mediaFiles(dir) {
  const m = { a: path.join(dir, 'Cam A', 'C0012.MP4'), b: path.join(dir, 'Cam A', 'C0015.MP4'), c: path.join(dir, 'B cam', 'B_rings.mov') };
  for (const f of Object.values(m)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); }
  return m;
}

/** Save the Premiere project (stubbed) into dir/out. */
async function savePremiere(dir, media) {
  const Pm = asPremiere({
    projectTree: () => premiereTree(media),
    nleExport: a => {
      if (a.seqId === 'S3') throw new US.UserError('HOST_SCRIPT', { title: 'Premiere didn’t write the XML file.' });
      fs.mkdirSync(path.dirname(a.path), { recursive: true }); fs.writeFileSync(a.path, fixture('premiere-wedding.xml'));
      return { path: a.path, native: 'xmeml', report: '' };
    }
  });
  try { return { r: await P.projectOut({ folder: path.join(dir, 'out') }, fakeJob()), calls: Pm.calls }; } finally { Pm.restore(); }
}

test('deliver-project: which media goes into which bin – moved files found by name, missing ones listed, one file in two bins goes in both', () => {
  const exists = p => p.startsWith('/here/');
  const clips = [
    { name: 'A', bin: ['Footage'], path: '/here/A.mov' },
    { name: 'B', bin: ['Footage'], path: 'C:\\Shoot\\Card 2\\B.MOV' },
    { name: 'C', bin: ['Footage'], path: '/gone/C.mov' },
    { name: 'A', bin: ['Edits'], path: '/here/A.mov' },
    { name: 'A', bin: ['Edits'], path: '/here/A.mov' }
  ];
  const r = P.planMedia(clips, exists, ['/moved/x/b.mov', '/moved/y/A.mov'], parts => ['Top'].concat(parts).join('/'));
  assert.deepStrictEqual([...r.groups.entries()], [['Top/Footage', ['/here/A.mov', '/moved/x/b.mov']], ['Top/Edits', ['/here/A.mov']]]);
  assert.deepStrictEqual(r.missing, ['C']);
  assert.strictEqual(r.found, 1);
  const used = new Set();
  assert.deepStrictEqual(['Cut', 'cut', 'A/B: C?'].map(n => P.uniqueFile(n, used)), ['Cut.xml', 'cut (2).xml', 'A-B- C-.xml']);
});

test('deliver-project: Premiere – every sequence saved with Premiere’s own XML, project.json lists the bins, clips and what had no file', async () => {
  const dir = tmpDir(), media = mediaFiles(path.join(dir, 'Shoot'));
  const { r, calls } = await savePremiere(dir, media);
  assert.deepStrictEqual(calls.map(c => c[0]), ['projectTree', 'nleExport', 'nleExport', 'nleExport'], 'reads only');
  assert.strictEqual(r.sequences, 2); assert.strictEqual(r.bins, 5); assert.strictEqual(r.clips, 4);
  assert.deepStrictEqual(r.failed.map(f => f.name), ['Broken']);
  assert.ok(/^Saved 2 sequences, 5 bins and 4 clips; 1 sequence couldn’t be saved/.test(r.summary), r.summary);
  const m = JSON.parse(fs.readFileSync(path.join(r.dir, 'project.json'), 'utf8'));
  assert.strictEqual(m.format, P.FORMAT); assert.strictEqual(m.from, 'premiere'); assert.strictEqual(m.name, 'Wedding');
  assert.deepStrictEqual(m.sequences.map(s => [s.name, s.file, s.bin.join('/'), s.clips]), [['First look', 'Sequences/First look.xml', 'Edits', 6], ['First look', 'Sequences/First look (2).xml', '', 6], ['Broken', undefined, 'Edits', undefined]]);
  assert.strictEqual(fs.readFileSync(path.join(r.dir, 'Sequences', 'First look.xml'), 'utf8'), fixture('premiere-wedding.xml'), 'Premiere’s own XML, untouched');
  assert.ok(m.sequences[0].lost.some(l => /transitions/.test(l)), 'what didn’t come across, per sequence');
  assert.strictEqual(m.other.length, 2);
  assert.ok(fs.existsSync(path.join(r.dir, 'Read me.txt')));
});

test('deliver-project: Resolve – projectTree lists bins under Master, clips with their files and timelines with their ids; reads only', async () => {
  const S = setup(), dir = tmpDir();
  const a = path.join(dir, 'A001.mov'), b = path.join(dir, 'B002.wav'); fs.writeFileSync(a, 'x'); fs.writeFileSync(b, 'x');
  const ca = S.F.addMedia(a, { frames: 500, bin: 'Footage/Day 1' }); S.F.addMedia(b, { frames: 500, type: 'Audio', bin: 'Sound' });
  S.F.bin('Empty');
  const tl = S.F.addTimeline('Doc cut', [{ item: ca, in: 0, out: 100 }]);
  const host = connect({ api: S.F.resolve });
  const t = (await host.run('projectTree', {})).data;
  assert.strictEqual(t.name, S.F.project.GetName());
  assert.deepStrictEqual(t.bins.map(p => p.join('/')).sort(), ['Empty', 'Footage', 'Footage/Day 1', 'Sound']);
  const by = Object.fromEntries(t.items.map(i => [i.name, i]));
  assert.deepStrictEqual([by['A001.mov'].kind, by['A001.mov'].bin, by['A001.mov'].path], ['clip', ['Footage', 'Day 1'], a]);
  assert.deepStrictEqual([by['B002.wav'].kind, by['B002.wav'].bin], ['clip', ['Sound']]);
  assert.deepStrictEqual([by['Doc cut'].kind, by['Doc cut'].seqId, by['Doc cut'].bin], ['sequence', tl.GetUniqueId(), []]);
  assert.ok(!S.F.log.some(l => /Import|Create|Delete|Move|Add/.test(l[0])), 'nothing made or changed: ' + S.F.log.map(l => l[0]).join(','));
});

test('deliver-project: Resolve – rebuilds a Premiere project: bins (inside one named after it), media into its bins, each timeline in its bin linked to those clips, markers added', async () => {
  const dir = tmpDir(), media = mediaFiles(path.join(dir, 'Shoot'));
  const { r: saved } = await savePremiere(dir, media);
  const S = setup(), F = S.F;
  for (const f of Object.values(media)) F.media[f] = { fps: 25, frames: 500, width: 1920, height: 1080, audioCh: 2, type: 'Video + Audio' };
  const asked = [];
  const clipsIn = f => f._clips.concat(...f._subs.map(clipsIn));
  F.pool.ImportTimelineFromFile = (p, o) => {
    asked.push({ ext: path.extname(p), o, folder: F.pool.GetCurrentFolder().GetName() });
    const tl = F.pool.CreateEmptyTimeline(o.timelineName);
    const have = clipsIn(F.root).filter(c => !/timeline/i.test(c._m.type)).slice(0, 2);
    F.pool.AppendToTimeline(have);
    return tl;
  };
  const host = connect({ api: F.resolve }), X = asResolve(US, host);
  try {
    const r = await P.projectIn({ folder: saved.dir }, fakeJob());
    assert.strictEqual(r.top, 'Wedding (from Premiere)');
    const top = F.root._subs.find(f => f._name === 'Wedding (from Premiere)');
    assert.ok(top, 'one bin named after the project');
    const sub = (f, n) => f._subs.find(s => s._name === n);
    assert.deepStrictEqual(top._subs.map(f => f._name).sort(), ['Edits', 'Empty - old', 'Footage']);
    assert.deepStrictEqual(sub(sub(top, 'Footage'), 'Cam A')._clips.map(c => c._name).sort(), ['C0012.MP4', 'C0015.MP4']);
    assert.deepStrictEqual(sub(sub(top, 'Footage'), 'Cam B')._clips.map(c => c._name), ['B_rings.mov']);
    assert.strictEqual(r.imported, 4, 'a clip in two bins is in both');
    assert.deepStrictEqual(sub(top, 'Edits')._clips.filter(c => !/timeline/i.test(c._m.type)).map(c => c._name), ['C0012.MP4']);
    assert.deepStrictEqual(r.sequences.map(s => s.name), ['First look', 'First look 2']);
    assert.deepStrictEqual(asked.map(a => [a.o.importSourceClips, a.folder]), [[false, 'Edits'], [false, 'Wedding (from Premiere)']], 'linked to the clips already there, each in its bin');
    assert.ok(r.sequences.every(s => s.how === 'linked to the clips in the bins' && s.clips >= 3));
    assert.deepStrictEqual(r.failed.map(f => f.name), ['Broken']);
    assert.ok(X.calls.some(c => c[0] === 'addSequenceMarkers'), 'markers Resolve’s import left out are added');
    assert.ok(/^2 sequences, \d+ bins and 4 clips brought in; 1 sequence didn’t come across/.test(r.summary), r.summary);
    assert.strictEqual(r.other.length, 2);
  } finally { X.restore(); }
});

test('deliver-project: Resolve – a timeline that won’t link to the clips is made again with its own copies; media that moved is found by name; top level when asked', async () => {
  const dir = tmpDir(), media = mediaFiles(path.join(dir, 'Shoot'));
  const { r: saved } = await savePremiere(dir, media);
  const moved = path.join(dir, 'Moved'); fs.renameSync(path.join(dir, 'Shoot'), moved);
  const S = setup(), F = S.F;
  const now = f => path.join(moved, path.relative(path.join(dir, 'Shoot'), f));
  for (const f of Object.values(media)) F.media[now(f)] = { fps: 25, frames: 500, width: 1920, height: 1080, audioCh: 2, type: 'Video + Audio' };
  const asked = [];
  const clipsIn = f => f._clips.concat(...f._subs.map(clipsIn));
  F.pool.ImportTimelineFromFile = (p, o) => {
    asked.push(o.importSourceClips);
    const tl = F.pool.CreateEmptyTimeline(o.timelineName);
    if (o.importSourceClips) F.pool.AppendToTimeline(clipsIn(F.root).filter(c => !/timeline/i.test(c._m.type)).slice(0, 2));
    return tl;
  };
  const host = connect({ api: F.resolve }), X = asResolve(US, host);
  try {
    const r = await P.projectIn({ folder: saved.dir, mediaFolder: moved, intoBin: false }, fakeJob());
    assert.strictEqual(r.top, '');
    assert.ok(F.root._subs.some(f => f._name === 'Footage') && F.root._subs.some(f => f._name === 'Edits'), 'bins at the top level');
    assert.strictEqual(r.found, 4, 'every clip found by name in the media folder');
    assert.deepStrictEqual(r.missing, []);
    assert.deepStrictEqual(asked, [false, true, false, true]);
    assert.ok(r.sequences.every(s => s.how === 'with its own copies of the clips'));
    assert.strictEqual(X.calls.filter(c => c[0] === 'deleteSequence').length, 2, 'the empty try is taken away');
    assert.strictEqual(F.timelines.length, 2);
  } finally { X.restore(); }
});

test('deliver-project: Premiere – rebuilds a project: bins, media into bins, each sequence’s XML imported into its bin; a folder that isn’t a saved project is refused', async () => {
  const dir = tmpDir(), media = mediaFiles(path.join(dir, 'Shoot'));
  const { r: saved } = await savePremiere(dir, media);
  const Pm = asPremiere({ ensureBin: a => 'bin:' + a.path, importFiles: a => a.paths.map(p => ({ id: p, path: p })), nleImport: a => ({ seqId: 'N-' + a.name, name: a.name, clips: 6 }),
    sequenceInfo: () => ({ markers: [] }), addSequenceMarkers: () => [] });
  try {
    const r = await P.projectIn({ folder: path.join(saved.dir, 'project.json') }, fakeJob());
    const ofKind = k => Pm.calls.filter(c => c[0] === k).map(c => c[1]);
    assert.deepStrictEqual(ofKind('ensureBin').map(a => a.path), ['Wedding (from Premiere)', 'Wedding (from Premiere)/Footage', 'Wedding (from Premiere)/Footage/Cam A', 'Wedding (from Premiere)/Footage/Cam B', 'Wedding (from Premiere)/Edits', 'Wedding (from Premiere)/Empty - old']);
    assert.deepStrictEqual(ofKind('importFiles').map(a => [a.binPath, a.paths.length]), [['Wedding (from Premiere)/Footage/Cam A', 2], ['Wedding (from Premiere)/Footage/Cam B', 1], ['Wedding (from Premiere)/Edits', 1]]);
    assert.deepStrictEqual(ofKind('nleImport').map(a => [a.name, a.binPath, !!a.linkOnly]), [['First look', 'Wedding (from Premiere)/Edits', false], ['First look', 'Wedding (from Premiere)', false]]);
    assert.ok(r.sequences.every(s => s.how === 'Premiere’s XML import'));
  } finally { Pm.restore(); }
  await assert.rejects(() => P.projectIn({ folder: dir }, fakeJob()), /isn’t a project saved by Move the whole project/);
});

test('deliver-project: both editors have projectTree (reads only), Resolve’s nleImport can link to clips already there, the Assistant knows the requests', () => {
  const jsx = fs.readFileSync(path.join(ROOT, 'jsx', 'tools', 'nle.jsx'), 'utf8');
  assert.ok(jsx.includes('fn.projectTree = function'), 'Premiere projectTree');
  assert.strictEqual(typeof require('../../resolve/host/nle.js')({}).projectTree, 'function', 'Resolve projectTree');
  assert.ok(!/\.save\(|saveAs\(|createBin|importFiles\(/.test(jsx.slice(jsx.indexOf('fn.projectTree'))), 'projectTree reads only');
  const deliver = fs.readFileSync(path.join(ROOT, 'js', 'tools', '33-deliver.js'), 'utf8');
  assert.ok(/'projectTree'/.test(deliver), 'listed in Deliver’s commands (Check my setup)');
  assert.ok(US.actions.get('deliver.projectOut').match('move this whole project to Resolve'));
  assert.ok(US.actions.get('deliver.projectIn').match('rebuild the whole project from Premiere'));
  assert.ok(!US.actions.get('deliver.projectOut').match('send this sequence to Final Cut'));
});

test('deliver-project: two cards with the same file names – each clip gets its own card’s file, an unclear one is listed', () => {
  const clips = [
    { name: 'A-cam', bin: ['Footage'], path: '/Volumes/Shoot/A001/C0001.MP4' },
    { name: 'B-cam', bin: ['Footage'], path: '/Volumes/Shoot/B001/C0001.MP4' },
    { name: 'GoPro', bin: ['Footage'], path: '/Volumes/GoPro/GX010001.MP4' }
  ];
  const r = P.planMedia(clips, () => false, ['/m/A001/C0001.MP4', '/m/B001/C0001.MP4', '/m/x/GX010001.MP4', '/m/y/GX010001.MP4'], parts => parts.join('/'));
  assert.deepStrictEqual([...r.groups.entries()], [['Footage', ['/m/A001/C0001.MP4', '/m/B001/C0001.MP4']]]);
  assert.strictEqual(r.found, 2); assert.ok(/^GoPro \(more than one file/.test(r.missing[0]));
});

test('deliver-project: a sequence that times out stops the save there – it and the rest are named, with the locked-screen hint (AI11)', async () => {
  const dir = tmpDir(), media = mediaFiles(dir);
  let asked = 0;
  const Pm = asPremiere({
    projectTree: () => premiereTree(media),
    nleExport: a => {
      asked++;
      if (a.seqId === 'S2') throw new US.UserError('HOST_TIMEOUT', { detail: 'nleExport' });
      fs.mkdirSync(path.dirname(a.path), { recursive: true }); fs.writeFileSync(a.path, fixture('premiere-wedding.xml'));
      return { path: a.path, native: 'xmeml', report: '' };
    }
  });
  try {
    const r = await P.projectOut({ folder: path.join(dir, 'out') }, fakeJob());
    assert.strictEqual(asked, 2, 'the third sequence isn’t tried');
    assert.strictEqual(r.timedOut, 'First look');
    assert.deepStrictEqual(r.failed.map(f => /not tried/.test(f.error) ? 'skipped' : /too long/.test(f.error) ? 'slow' : f.error), ['slow', 'skipped'], JSON.stringify(r.failed));
    assert.ok(/took too long, so the rest weren’t tried – a locked screen/.test(r.summary), r.summary);
  } finally { Pm.restore(); }
});
