// Resolve: mVFX's commands against the stand-in Resolve (resolve/host/mvfx.js) – templates written where Resolve
// reads them, a title inserted at the playhead with its words set, a generator with its blend, a held frame, a look's
// LUT on the first node, and moves refused plainly.
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { load, test } = require('./harness');
const { setup } = require('./resolve-render-kit');
const US = load(['time', 'js/tools/36-quickfx.js', 'js/tools/39-mvfx-fusion.js', 'js/tools/39-mvfx-looks.js', 'js/tools/39-mvfx-motion.js', 'js/tools/39-mvfx-my-pictures.js', 'js/tools/39-mvfx-numbers.js', 'js/tools/39-mvfx-pack.js']);
const P = US.mvfxPack, F = US.mvfxFusion;

function withTimeline() {
  const S = setup();
  const file = path.join(S.dir, 'I001.mp4'); fs.writeFileSync(file, 'x');
  const clip = S.F.addMedia(file, { frames: 500 });
  const tl = S.F.addTimeline('Cut', [{ item: clip, in: 0, out: 250 }]);   // 10 s at 25 fps
  return Object.assign(S, { clip, tl, seqId: tl.GetUniqueId() });
}
const titlesDir = () => path.join(os.homedir(), 'Library', 'Application Support', 'Blackmagic Design', 'DaVinci Resolve', 'Fusion', 'Templates', 'Edit', 'Titles', 'JMG Ultra Studio');

test('mvfxTemplates: the files go to Resolve’s own Templates › Edit › Titles / Generators › JMG Ultra Studio; a new file means a restart', async () => {
  const S = withTimeline(), tpl = F.title(P.byId('hairline'), P.defaults(P.byId('hairline'))), gen = F.generator(P.byId('grain'), null);
  const r = await S.run('mvfxTemplates', { write: [tpl, gen] });
  assert.deepStrictEqual(r.written, ['JMG Hairline', 'JMG Film grain']);
  if (process.platform === 'darwin') {
    assert.ok(fs.existsSync(path.join(titlesDir(), 'JMG Hairline.setting')), 'title written');
    assert.ok(fs.existsSync(path.join(path.dirname(path.dirname(titlesDir())), 'Generators', 'JMG Ultra Studio', 'JMG Film grain.setting')), 'generator written');
    assert.strictEqual(fs.readFileSync(path.join(titlesDir(), 'JMG Hairline.setting'), 'utf8'), tpl.body);
  }
  assert.strictEqual(r.restart, true);
  const again = await S.run('mvfxTemplates', { write: [tpl] });
  assert.strictEqual(again.restart, false, 'rewriting a template needs no restart');
});

test('mvfxApply: a title inserted at the playhead on the Edit page, its words set again in the Fusion comp; a generator with its blend; unknown names say what to do', async () => {
  const S = withTimeline(), tpl = F.title(P.byId('hairline'), Object.assign(P.defaults(P.byId('hairline')), { text: { name: 'Mira Haddad', role: 'Nurse' } }));
  S.F.resolve.OpenPage('color');
  const r = await S.run('mvfxApply', { seqId: S.seqId, start: 4, seconds: 5, name: 'Hairline', title: { name: tpl.name, inputs: tpl.inputs, kind: 'titles' } });
  assert.strictEqual(r.placed, 1); assert.strictEqual(r.start, 4); assert.strictEqual(r.end, 9);
  assert.deepStrictEqual(S.tl._inserted, [['title', 'JMG Hairline']]);
  // inserted at the end of the timeline (Resolve's insert ripples its track), then moved to 4 s on an mVFX track
  assert.strictEqual(S.tl._playhead, 86400 + 250, 'the insert happened at the end of the timeline');
  assert.ok(/^mVFX \d+$/.test(r.trackName), 'moved to an mVFX track: ' + r.trackName);
  assert.strictEqual(S.F.resolve.GetCurrentPage(), 'color', 'the page is put back');
  const ti = S.tl.GetItemListInTrack('video', 2)[0];
  assert.ok(ti && ti._mpi._name === 'JMG Hairline', 'on the first track with room above the clip');
  assert.strictEqual(r.track, 1);
  assert.ok(r.log.includes('no tool T2'), 'the inserted comp had no tools to set – said in the log: ' + r.log.join('; '));
  // a comp with the tools: the words are set again
  const S2 = withTimeline();
  const wasInsert = S2.tl.InsertFusionTitleIntoTimeline;
  S2.tl.InsertFusionTitleIntoTimeline = n => { const t = wasInsert(n); if (t) { t._comp._add('T2', { StyledText: 'Ruth Adler' }); t._comp._add('T3', { StyledText: 'x' }); } return t; };
  const r2 = await S2.run('mvfxApply', { seqId: S2.seqId, start: 0, seconds: 5, name: 'Hairline', title: { name: tpl.name, inputs: tpl.inputs, kind: 'titles' } });
  const t2 = S2.tl.GetItemListInTrack('video', 2)[0]._comp;
  assert.strictEqual(t2.FindTool('T2').GetInput('StyledText'), 'Mira Haddad'); assert.strictEqual(t2.FindTool('T3').GetInput('StyledText'), 'NURSE');
  assert.ok(!r2.log.some(l => /not set/.test(l)), r2.log.join('; '));
  // a generator, on a track above the title
  const g = await S2.run('mvfxApply', { seqId: S2.seqId, start: 0, seconds: 5, name: 'Film grain', generator: { name: 'JMG Film grain', blend: 'overlay', kind: 'generators' } });
  assert.strictEqual(g.track, 2); assert.deepStrictEqual(S2.tl._inserted.slice(-1), [['generator', 'JMG Film grain']]);
  assert.strictEqual(S2.tl.GetItemListInTrack('video', 3)[0].GetProperty('CompositeMode'), 'Overlay');
  // nothing in the library
  let err = null;
  try { await S2.run('mvfxApply', { seqId: S2.seqId, start: 0, seconds: 5, name: 'x', title: { name: 'No such title', inputs: {}, kind: 'titles' } }); } catch (e) { err = e; }
  assert.ok(err && /couldn’t find “No such title”/.test(err.title || err.message) && /Install the whole pack/.test(err.action || ''), String(err && (err.title + ' | ' + err.action)));
  // Premiere's layers mean nothing here
  const none = await S2.run('mvfxApply', { seqId: S2.seqId, start: 0, seconds: 5, name: 'x', layers: [{ kind: 'text' }] });
  assert.strictEqual(none.placed, 0);
});

test('mvfxFreeze: the frame at the playhead exported, imported into the mVFX bin and laid on an "mVFX 1" track (5 s, as Resolve does)', async () => {
  const S = withTimeline();
  const r = await S.run('mvfxFreeze', { seqId: S.seqId, at: 3, seconds: 3, outBase: path.join(S.dir, 'freeze-3000'), binPath: 'JMG Ultra Studio/mVFX' });
  assert.ok(fs.existsSync(r.path) && /freeze-3000\.png$/.test(r.path));
  assert.strictEqual(r.start, 3); assert.ok(r.end > 3);
  assert.strictEqual(S.tl.GetTrackName('video', r.track + 1), 'mVFX 1');
  assert.strictEqual(S.tl.GetItemListInTrack('video', r.track + 1).length, 1);
  assert.ok(S.F.pool.GetRootFolder().GetSubFolderList().some(f => f.GetName() === 'JMG Ultra Studio'), 'the mVFX bin');
});

test('mvfxLook: the .cube on the first node of each clip; a missing file or clip is said', async () => {
  const S = withTimeline(), lut = path.join(S.dir, 'JMG Faded memory.cube'); fs.writeFileSync(lut, US.mvfxLooks.cube('faded', 3));
  const r = await S.run('mvfxLook', { seqId: S.seqId, targets: [{ kind: 'video', track: 0, start: 0 }, { kind: 'video', track: 0, start: 7 }], look: { id: 'faded', lut, label: 'Faded memory' } });
  assert.strictEqual(r.done, 1); assert.deepStrictEqual(r.skipped.map(s => s.why), ['not on the timeline any more']);
  // copied into Resolve's LUT folder first (21.2 takes no other path): the copy, same name and content
  { const got = S.tl.GetItemListInTrack('video', 1)[0].GetLUT(1); assert.strictEqual(got, path.join(process.env.JMG_RESOLVE_LUT_ROOT, 'JMG Ultra Studio', path.basename(lut))); assert.strictEqual(fs.readFileSync(got, 'utf8'), fs.readFileSync(lut, 'utf8')); }
  let err = null; try { await S.run('mvfxLook', { seqId: S.seqId, targets: [], look: { id: 'faded', lut: lut + '.missing' } }); } catch (e) { err = e; }
  assert.ok(err && /LUT file isn’t there/.test(err.title || err.message));
});

test('mvfxMove: refused plainly (no keyframes by script)', async () => {
  const S = withTimeline();
  const r = await S.run('mvfxMove', { seqId: S.seqId, targets: [{ kind: 'video', track: 0, start: 0 }], keys: [] });
  assert.ok(r.unsupported && /Resolve doesn’t let add-ons keyframe/.test(r.why));
});

test('mvfxClip: the drawn frames come in as one image-sequence clip in the mVFX bin and land on a free mVFX track; a second at the same time takes the next track', async () => {
  const S = withTimeline(), dir = path.join(S.dir, 'nm-rule-abc');
  fs.mkdirSync(dir); for (let i = 1; i <= 125; i++) fs.writeFileSync(path.join(dir, `nm-rule_${String(i).padStart(4, '0')}.png`), 'x');
  const first = path.join(dir, 'nm-rule_0001.png');
  const r = await S.run('mvfxClip', { seqId: S.seqId, first, frames: 125, fps: 25, start: 2, seconds: 5, name: 'Ruled · Mira Haddad' });
  assert.strictEqual(r.trackName, 'mVFX 1'); assert.ok(Math.abs(r.start - 2) < 0.05, 'at 2 s: ' + r.start);
  const again = await S.run('mvfxClip', { seqId: S.seqId, first, frames: 125, fps: 25, start: 4, seconds: 5, name: 'Ruled · Mira Haddad' });
  assert.strictEqual(again.trackName, 'mVFX 2', 'the first track is busy from 2 to 7 s');
  const later = await S.run('mvfxClip', { seqId: S.seqId, first, frames: 125, fps: 25, start: 8, seconds: 2, name: 'x' });
  assert.strictEqual(later.trackName, 'mVFX 1', 'free again after 7 s');
  await assert.rejects(() => S.run('mvfxClip', { seqId: S.seqId, first: path.join(dir, 'missing_0001.png'), frames: 10, fps: 25, start: 0, seconds: 1 }), /NOTHING_FOUND|aren’t there/);
});

test('mvfxDropped: a picture dragged from the tab is found on the open timeline by its file; nothing there says so; a moving overlay’s clip takes blend and strength without failing', async () => {
  const S = withTimeline(), file = path.join(S.dir, 'vignette-dropped-abc.png'); fs.writeFileSync(file, 'x');
  assert.strictEqual((await S.run('mvfxDropped', { path: file })).found, false);
  const still = S.F.addMedia(file, { frames: 125 });
  S.F.pool.AppendToTimeline([{ mediaPoolItem: still, startFrame: 0, endFrame: 124, trackIndex: 1, recordFrame: S.tl.GetStartFrame() + 300, mediaType: 1 }]);
  const r = await S.run('mvfxDropped', { path: file.toUpperCase(), seconds: 5, blend: 'screen', name: 'Vignette' });
  assert.ok(r.found && r.seqId === S.seqId && Math.abs(r.start - 12) < 0.05 && Array.isArray(r.log), JSON.stringify(r));
  const dir = path.join(S.dir, 'grain-film-abc'); fs.mkdirSync(dir); for (let i = 1; i <= 50; i++) fs.writeFileSync(path.join(dir, `grain_${String(i).padStart(4, '0')}.png`), 'x');
  const g = await S.run('mvfxClip', { seqId: S.seqId, first: path.join(dir, 'grain_0001.png'), frames: 50, fps: 25, start: 1, seconds: 2, name: 'Film grain', blend: 'overlay', alpha: 0.35, anim: { type: 'fade', peak: 0.35 } });
  assert.strictEqual(g.trackName, 'mVFX 1'); assert.ok(Array.isArray(g.log));
});

test('mvfxLook with onlyPicture: our own mVFX tracks are left alone; the picture clips get the LUT', async () => {
  const S = withTimeline(), lut = path.join(S.dir, 'JMG Warm archive.cube'); fs.writeFileSync(lut, US.mvfxLooks.cube('warm', 3));
  const dir = path.join(S.dir, 'nm-x'); fs.mkdirSync(dir); for (let i = 1; i <= 25; i++) fs.writeFileSync(path.join(dir, `nm-x_${String(i).padStart(4, '0')}.png`), 'x');
  const t = await S.run('mvfxClip', { seqId: S.seqId, first: path.join(dir, 'nm-x_0001.png'), frames: 25, fps: 25, start: 0, seconds: 1, name: 'x' });
  assert.strictEqual(t.trackName, 'mVFX 1');
  const r = await S.run('mvfxLook', { seqId: S.seqId, onlyPicture: true, targets: [{ kind: 'video', track: 0, start: 0 }, { kind: 'video', track: t.track, start: t.start }], look: { id: 'warm', lut, label: 'Warm archive' } });
  assert.strictEqual(r.done, 1); assert.deepStrictEqual(r.skipped.map(s => s.why), ['a title or overlay of ours']);
  // copied into Resolve's LUT folder first (21.2 takes no other path): the copy, same name and content
  { const got = S.tl.GetItemListInTrack('video', 1)[0].GetLUT(1); assert.strictEqual(got, path.join(process.env.JMG_RESOLVE_LUT_ROOT, 'JMG Ultra Studio', path.basename(lut))); assert.strictEqual(fs.readFileSync(got, 'utf8'), fs.readFileSync(lut, 'utf8')); }
});

test('mvfxClip: an image sequence that comes in at the project’s rate (24) is set to the rate its frames were drawn at (PA9)', async () => {
  const S = withTimeline(), dir = path.join(S.dir, 'nm-rate'); fs.mkdirSync(dir);
  for (let i = 1; i <= 50; i++) fs.writeFileSync(path.join(dir, `nm-rate_${String(i).padStart(4, '0')}.png`), 'x');
  const imp = S.F.pool.ImportMedia, made = [];
  S.F.pool.ImportMedia = items => imp(items).map(it => { const props = it._props, rate = { fps: 24 }; it._props = () => Object.assign(props(), { FPS: rate.fps }); const set = it.SetClipProperty; it.SetClipProperty = (k, v) => (k === 'FPS' ? ((rate.fps = Number(v)), true) : set(k, v)); made.push(it); return it; });
  const r = await S.run('mvfxClip', { seqId: S.seqId, first: path.join(dir, 'nm-rate_0001.png'), frames: 50, fps: 25, start: 1, seconds: 2, name: 'x' });
  assert.strictEqual(made[0].GetClipProperty('FPS'), 25);
  assert.ok(r.log.some(l => /frame rate set to 25 \(came in at 24\)/.test(l)), r.log.join('; '));
  assert.ok(Math.abs(r.end - r.start - 2) < 0.05, 'two seconds long: ' + (r.end - r.start));
});

test('mvfxApply: the title goes on an mVFX track of its own – the picture on V1 is not split or moved, and the locks are put back', async () => {
  const S = withTimeline();
  const before = S.tl.GetItemListInTrack('video', 1).map(i => [i.GetName(), i.GetStart(), i.GetEnd()]);
  S.tl.SetTrackLock('audio', 1, true);   // the editor's own lock stays
  const r = (await S.host.run('mvfxApply', { seqId: S.tl.GetUniqueId(), start: 1, seconds: 5, title: { name: 'JMG Hairline', inputs: {} } })).data;
  assert.strictEqual(r.placed, 1);
  assert.deepStrictEqual(S.tl.GetItemListInTrack('video', 1).map(i => [i.GetName(), i.GetStart(), i.GetEnd()]), before, 'V1 untouched');
  assert.ok(!(S.tl._splits || []).length, 'nothing split: ' + (S.tl._splits || []).join());
  assert.ok(/^mVFX \d+$/.test(r.trackName), 'on an mVFX track: ' + r.trackName);
  for (let t = 1; t <= S.tl.GetTrackCount('video'); t++) assert.strictEqual(S.tl.GetIsTrackLocked('video', t), false, 'V' + t + ' unlocked again');
  assert.strictEqual(S.tl.GetIsTrackLocked('audio', 1), true, 'the editor’s own lock kept');
});

test('removing with “ours”: only a clip on an mVFX track with its frames in the folder expected – never the editor’s own footage', async () => {
  const S = withTimeline(), dir = path.join(S.dir, 'nm-rule-x'); fs.mkdirSync(dir); for (let i = 1; i <= 50; i++) fs.writeFileSync(path.join(dir, `nm-rule_${String(i).padStart(4, '0')}.png`), 'x');
  const r = await S.run('mvfxClip', { seqId: S.seqId, first: path.join(dir, 'nm-rule_0001.png'), frames: 50, fps: 25, start: 0, seconds: 2, name: 'x' });
  const off = t => S.run('editApply', { seqId: S.seqId, op: 'remove', params: { ripple: false, ours: true }, targets: [t] }), count = () => S.tl.GetItemListInTrack('video', 1).length;
  const own = await off({ kind: 'video', track: 0, start: 0, dir }); assert.strictEqual(own.done, 0); assert.ok(/not on an mVFX track/.test(own.skipped[0].why)); assert.strictEqual(count(), 1, 'the interview is still there');
  const other = await off({ kind: 'video', track: r.track, start: 0, dir: '/somewhere/else' }); assert.strictEqual(other.done, 0); assert.ok(/another clip/.test(other.skipped[0].why));
  assert.strictEqual((await off({ kind: 'video', track: r.track, start: 0, dir })).done, 1);
});

test('removing from a timeline that isn’t the open one: Resolve refuses that, so it is opened for it, and the one the editor was looking at is put back', async () => {
  const S = withTimeline(), dir = path.join(S.dir, 'nm-rule-y'); fs.mkdirSync(dir); for (let i = 1; i <= 50; i++) fs.writeFileSync(path.join(dir, `nm-rule_${String(i).padStart(4, '0')}.png`), 'x');
  const r = await S.run('mvfxClip', { seqId: S.seqId, first: path.join(dir, 'nm-rule_0001.png'), frames: 50, fps: 25, start: 0, seconds: 2, name: 'x' });
  const other = await S.run('cloneSequence', { seqId: S.seqId, name: 'Client cut', binPath: 'Cuts' }); await S.run('openSequence', { seqId: other.id });
  const names = async id => JSON.stringify((await S.run('sequenceInfo', { seqId: id })).video.map(t => t.clips.map(c => c.name))), was = await names(other.id);
  const off = await S.run('editApply', { seqId: S.seqId, op: 'remove', params: { ripple: false, ours: true }, targets: [{ kind: 'video', track: r.track, start: 0, dir }] });
  assert.deepStrictEqual([off.done, off.skipped], [1, []]); assert.strictEqual(await names(other.id), was, 'the open one is as it was');
  assert.strictEqual((await S.run('context', {})).sequence.id, other.id, 'and still the one on screen');
});
