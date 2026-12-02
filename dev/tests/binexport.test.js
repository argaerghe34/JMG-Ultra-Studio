// Export from Bin (js/tools/45-export-from-bin.js): the copy and export plans, the copy itself (progress, Stop), and the
// whole run against the stand-in Resolve (resolve/host/binexport.js) – reading a bin, copying, and rendering each
// clip between its In and Out with handles through the Render Queue.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { load, test } = require('./harness');
const { setup } = require('./resolve-render-kit');
global.addEventListener = global.addEventListener || (() => {});
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const US = load(['time', 'ui', 'app', 'encoder', 'js/tools/45-export-from-bin.js']);
const B = US.binExport;

const clip = (o) => Object.assign({ id: o.name, kind: 'video', offline: false, fps: 25, dur: 60, min: 0, max: 60, in: 0, out: 60, whole: true, subclip: false }, o);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'us-bex-'));

test('copy plan: each file once, clashing names get (2), offline / multicam / made-in-editor clips left out with why', () => {
  const sizes = { '/a/C0001.MP4': 100, '/b/C0001.MP4': 200, '/a/C0002.MP4': 50, '/dest/Old.mov': 7 };
  const io = { stat: p => (p.replace(/\\/g, '/') in sizes ? { size: sizes[p.replace(/\\/g, '/')] } : null) };
  const p = B.copyPlan([
    clip({ name: 'C0001.MP4', path: '/a/C0001.MP4' }),
    clip({ name: 'C0001 subclip', path: '/a/C0001.MP4', subclip: true }),
    clip({ name: 'Other card C0001.MP4', path: '/b/C0001.MP4' }),
    clip({ name: 'C0002.MP4', path: '/a/C0002.MP4' }),
    clip({ name: 'Gone.MP4', path: '/a/Gone.MP4', offline: true }),
    clip({ name: 'Missing.MP4', path: '/a/Missing.MP4' }),
    clip({ name: 'MC 1', path: '', kind: 'multicam' }),
    clip({ name: 'Adjustment Layer', path: '', kind: 'adjustment' })], '/dest', io);
  assert.deepStrictEqual(p.items.map(x => [x.name, path.basename(x.dst), x.size]), [['C0001.MP4', 'C0001.MP4', 100], ['Other card C0001.MP4', 'C0001 (2).MP4', 200], ['C0002.MP4', 'C0002.MP4', 50]]);
  assert.strictEqual(p.bytes, 350);
  const why = Object.fromEntries(p.skipped.map(s => [s.name, s.why]));
  assert.ok(/same file as “C0001.MP4”/.test(why['C0001 subclip']));
  assert.ok(/offline/.test(why['Gone.MP4']) && /offline/.test(why['Missing.MP4']));
  assert.ok(/multicam/.test(why['MC 1'])); assert.ok(/not a media file/.test(why['Adjustment Layer']));
});

test('copy plan: a file already in the folder with the same size is skipped (a second run copies only what’s new); a different one gets (2)', () => {
  const sizes = { '/a/A.mov': 10, '/a/B.mov': 20, '/dest/A.mov': 10, '/dest/B.mov': 99 };
  const p = B.copyPlan([clip({ name: 'A', path: '/a/A.mov' }), clip({ name: 'B', path: '/a/B.mov' })], '/dest', { stat: f => (sizes[f.replace(/\\/g, '/')] ? { size: sizes[f.replace(/\\/g, '/')] } : null) });
  assert.deepStrictEqual(p.items.map(x => path.basename(x.dst)), ['B (2).mov']);
  assert.ok(/already in the folder/.test(p.skipped[0].why));
});

test('export plan: In to Out (whole when none set), handles in seconds or frames never past the media, whole when Keep In/Out is off', () => {
  const clips = [
    clip({ name: 'C0001.MP4', in: 10, out: 20, whole: false }),
    clip({ name: 'C0002.MP4', in: 0.5, out: 59.5, whole: false }),
    clip({ name: 'C0003.MP4' }),
    clip({ name: 'Sub', in: 12, out: 14, whole: false, min: 11, max: 30, subclip: true }),
    clip({ name: 'Still.jpg', kind: 'still', path: '/s.jpg' }),
    clip({ name: 'Zero', in: 5, out: 5, whole: false })].map(c => Object.assign({ path: '/m/' + c.name }, c));
  const none = B.exportPlan(clips, { keepInOut: true, handles: false }, '/out', 'mp4');
  assert.deepStrictEqual(none.items.map(x => [path.basename(x.out), x.range ? [x.range.start, x.range.end] : 'whole']),
    [['C0001.mp4', [10, 20]], ['C0002.mp4', [0.5, 59.5]], ['C0003.mp4', 'whole'], ['Sub.mp4', [12, 14]]]);
  assert.deepStrictEqual(none.skipped.map(s => s.name), ['Still.jpg', 'Zero']);
  const secs = B.exportPlan(clips, { keepInOut: true, handles: true, handleAmount: 2, handleUnit: 'sec' }, '/out', 'mp4');
  assert.deepStrictEqual(secs.items.map(x => x.range ? [x.range.start, x.range.end] : 'whole'), [[8, 22], [0, 60], 'whole', [11, 16]]);
  assert.ok(secs.items[0].handled && !secs.items[2].handled);
  assert.strictEqual(secs.secs, 14 + 60 + 60 + 5);
  const frames = B.exportPlan(clips, { keepInOut: true, handles: true, handleAmount: 25, handleUnit: 'frames' }, '/out', 'mov');
  assert.deepStrictEqual(frames.items[0].range, { start: 9, end: 21 }, '25 frames at 25 fps = 1 s');
  assert.ok(/\.mov$/.test(frames.items[0].out));
  const off = B.exportPlan(clips, { keepInOut: false, handles: true, handleAmount: 2 }, '/out', 'mp4');
  assert.ok(off.items.every(x => !x.range), 'Keep In/Out off: every clip whole');
});

test('export plan: names from the clip without its file ending, no two alike', () => {
  const p = B.exportPlan([clip({ name: 'A.MP4', path: '/1/A.MP4' }), clip({ name: 'A.mov', path: '/2/A.mov' }), clip({ name: 'a', path: '/3/a.mxf' })], { keepInOut: true }, '/out', 'mp4');
  assert.deepStrictEqual(p.items.map(x => path.basename(x.out)), ['A.mp4', 'A (2).mp4', 'a (3).mp4']);
});

test('copyOne: the bytes as they are, the modified date kept; Stop removes the half-copied file', async () => {
  const d = tmp(), src = path.join(d, 'src.bin'), dst = path.join(d, 'out', 'src.bin');
  fs.mkdirSync(path.dirname(dst));
  const data = Buffer.alloc(3 * 1024 * 1024, 7); data[5] = 1; fs.writeFileSync(src, data);
  const when = new Date('2025-05-01T10:00:00Z'); fs.utimesSync(src, when, when);
  let seen = 0;
  await B.copyOne(src, dst, n => { seen += n; }, () => false);
  assert.ok(fs.readFileSync(dst).equals(data)); assert.strictEqual(seen, data.length);
  assert.strictEqual(Math.round(fs.statSync(dst).mtimeMs / 1000), Math.round(when.getTime() / 1000));
  const dst2 = path.join(d, 'out', 'stopped.bin');
  await assert.rejects(B.copyOne(src, dst2, () => {}, () => true), e => e.code === 'CANCELLED');
  assert.ok(!fs.existsSync(dst2) && !fs.existsSync(dst2 + '.part'), 'nothing half-copied is left');
});

test('free space: a number for a real folder (or its nearest existing parent)', () => {
  const f = B.freeSpace(path.join(tmp(), 'not', 'made', 'yet'));
  assert.ok(f === null || f > 0);
});

/* ---------- the whole run against the stand-in Resolve ---------- */
function resolveBin() {
  const S = setup();
  const media = path.join(S.dir, 'media'); fs.mkdirSync(media);
  const files = ['C0001.mp4', 'C0002.mp4'].map((n, i) => { const f = path.join(media, n); fs.writeFileSync(f, Buffer.alloc(1000 * (i + 1), i)); return f; });
  const a = S.F.addMedia(files[0], { frames: 500, bin: 'Shoot/Day 1' }), b = S.F.addMedia(files[1], { frames: 500, bin: 'Shoot/Day 1' });
  S.F.addMedia(path.join(media, 'gone.mp4'), { frames: 500, bin: 'Shoot/Day 1' });
  const c = S.F.addMedia(files[0], { frames: 500, bin: 'Shoot/Day 1/Selects' });   // the same file again, in a bin inside
  a.SetMarkInOut(100, 199);   // 4 s – 8 s
  return Object.assign(S, { a, b, c, files });
}

test('resolve bexRead: Mark In/Out as media seconds, whole when none set, offline files, the bins inside only when asked', async () => {
  const S = resolveBin();
  const bin = (await S.run('listBins')).find(x => x.path === 'Shoot / Day 1');
  const r = await S.run('bexRead', { binId: bin.id, recursive: false });
  assert.strictEqual(r.bin, 'Shoot / Day 1');
  assert.deepStrictEqual(r.clips.map(c => [c.name, c.in, c.out, c.whole, c.offline, c.min, c.max]),
    [['C0001.mp4', 4, 8, false, false, 0, 20], ['C0002.mp4', 0, 20, true, false, 0, 20], ['gone.mp4', 0, 20, true, true, 0, 20]]);
  assert.strictEqual((await S.run('bexRead', { binId: bin.id, recursive: true })).clips.length, 4);
});

test('resolve: Copy – each file once into the folder; Export – each clip rendered between its In and Out with handles, the clip’s marks untouched', async () => {
  const S = resolveBin();
  // the panel in Resolve, its commands answered by the stand-in
  const keep = { is: US.app.is, call: US.host.call };
  US.app.is = w => w === 'resolve';
  US.host.call = async (fn, args) => S.run(fn, args);
  const keepPoll = US.encoder.pollMs; US.encoder.pollMs = 1;
  try {
    const bin = (await S.run('listBins')).find(x => x.path === 'Shoot / Day 1');
    const out = path.join(S.dir, 'copies');
    const o = { binId: bin.id, recursive: true, folder: out, mode: 'copy' };
    let p = await B.prepare(o);
    assert.deepStrictEqual(p.plan.items.map(x => path.basename(x.dst)), ['C0001.mp4', 'C0002.mp4']);
    assert.deepStrictEqual(p.plan.skipped.map(s => s.name), ['gone.mp4', 'C0001.mp4']);
    let r = await B.run(p, o, US.jobs.testJob());
    assert.strictEqual(r.done.length, 2); assert.ok(!r.stopped);
    assert.ok(fs.readFileSync(path.join(out, 'C0002.mp4')).equals(fs.readFileSync(S.files[1])));
    assert.ok(/2 clips copied/.test(r.summary));
    // again: both already there, nothing to copy
    assert.strictEqual((await B.prepare(o)).plan.items.length, 0);

    const eo = { binId: bin.id, recursive: false, folder: path.join(S.dir, 'renders'), mode: 'export', preset: 'resolve:h264', keepInOut: true, handles: true, handleAmount: 1, handleUnit: 'sec' };
    p = await B.prepare(eo);
    assert.strictEqual(p.ext, 'mp4');
    assert.deepStrictEqual(p.plan.items.map(x => [path.basename(x.out), x.range]), [['C0001.mp4', { start: 3, end: 9 }], ['C0002.mp4', undefined]]);
    const timelines = S.F.timelines.length;
    r = await B.run(p, eo, US.jobs.testJob());
    assert.deepStrictEqual(r.done.map(d => path.basename(d.file)), ['C0001.mp4', 'C0002.mp4'], JSON.stringify(r.failed));
    const [j1, j2] = S.F.jobLog;
    assert.ok(/^Ultra Studio temp /.test(j1.timeline));
    assert.strictEqual(j1.settings.SelectAllFrames, false);
    assert.strictEqual(j1.settings.MarkOut - j1.settings.MarkIn + 1, 150, '3 s to 9 s = 150 frames');
    assert.strictEqual(j2.settings.SelectAllFrames, true, 'no In/Out: the whole clip');
    assert.strictEqual(S.F.timelines.length, timelines, 'the temporary timelines are gone');
    assert.deepStrictEqual(S.a.GetMarkInOut().video, { in: 100, out: 199 }, 'the clip’s own marks are untouched');
  } finally { US.app.is = keep.is; US.host.call = keep.call; US.encoder.pollMs = keepPoll; }
});
