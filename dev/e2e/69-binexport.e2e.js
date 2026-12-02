// Advanced › Export from Bin in the real editor: every clip in a bin (i) copied as it is to a temporary folder – each
// file once, the same bytes – then (ii) rendered (Premiere: Media Encoder; Resolve: the Render Queue), one clip between
// its In and Out with 0.5 s handles each side, the other whole; the clip's own In/Out stay as they were.
// Only the test project; small test clips; the temporary folder is removed at the end.
const fs = require('fs'), path = require('path'), os = require('os'), isR = US.app.is('resolve');
const BIN = 'Test – Export from Bin';
const [c1, c9] = await T.importOnce([T.media('concert', 'C001_sharp_static.mp4'), T.media('concert', 'C009_slow_pan_good.mp4')], BIN);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-e2e-binexport-'));
const setMarks = async (id, a, b) => (isR
  ? T.devEval(`const it = R.needItem(${JSON.stringify(id)}), f = R.itemInfo(it).fps || 25; ${a == null ? 'return it.ClearMarkInOut();' : `return it.SetMarkInOut(Math.round(${a} * f), Math.round(${b} * f) - 1);`}`)
  : US.host.rawEval(`(function(){ var it = UStudio.needItem(${JSON.stringify(id)}); it.clearInPoint(); it.clearOutPoint(); ${a == null ? '' : `it.setInPoint(${a}, 4); it.setOutPoint(${b}, 4);`} return 'ok'; })()`));
async function length(f) { const v = document.createElement('video'); v.muted = true; v.src = T.fileUrl(f); await new Promise(res => { v.onloadedmetadata = res; v.onerror = res; setTimeout(res, 5000); }); const d = v.duration; v.removeAttribute('src'); v.load(); return d; }
const saved = US.settings.get('binExport', {});
try {
  await setMarks(c9.id, null);
  await setMarks(c1.id, 1, 4);
  const bin = (await US.host.call('listBins')).find(b => b.path === BIN);
  const read = await US.host.call('bexRead', { binId: bin.id, recursive: false });
  const r1 = read.clips.find(c => c.id === c1.id), r9 = read.clips.find(c => c.id === c9.id);
  T.assert(r1 && r9, 'both clips read: ' + JSON.stringify(read.clips.map(c => c.name)));
  T.near(r1.in, 1, 0.05, 'In read'); T.near(r1.out, 4, 0.05, 'Out read'); T.assert(!r1.whole && r9.whole, 'C001 has In/Out, C009 is whole');

  // (i) copy
  US.settings.set('binExport', { binId: bin.id, recursive: false, folder: path.join(dir, 'copies'), mode: 'copy' });
  const copied = await T.action('binexport.run', { mode: 'copy' });
  T.assert(/2 clips copied/.test(copied.summary), copied.summary);
  for (const c of [r1, r9]) {
    const f = path.join(dir, 'copies', path.basename(c.path));
    T.assert(fs.existsSync(f) && fs.statSync(f).size === fs.statSync(c.path).size, 'copied as it is: ' + f);
  }

  // (ii) export: C001 1–4 s with 0.5 s handles = 4 s; C009 whole
  US.settings.set('binExport', { binId: bin.id, recursive: false, folder: path.join(dir, 'renders'), mode: 'export', preset: '', keepInOut: true, handles: true, handleAmount: 0.5, handleUnit: 'sec' });
  const rendered = await T.action('binexport.run', { mode: 'export', keepInOut: true, handles: 0.5 });
  T.assert(/2 clips exported/.test(rendered.summary), rendered.summary);
  const files = fs.readdirSync(path.join(dir, 'renders')).filter(f => !/\.part$/.test(f)).sort();
  T.assert(files.length === 2, 'two files: ' + files.join(', '));
  const l1 = await length(path.join(dir, 'renders', files.find(f => /^C001/.test(f))));
  const l9 = await length(path.join(dir, 'renders', files.find(f => /^C009/.test(f))));
  T.near(l1, 4, 0.15, 'C001: In to Out with handles');
  T.near(l9, r9.max - r9.min, 0.2, 'C009: the whole clip');
  const again = (await US.host.call('bexRead', { binId: bin.id, recursive: false })).clips.find(c => c.id === c1.id);
  T.near(again.in, 1, 0.05, 'In put back'); T.near(again.out, 4, 0.05, 'Out put back');
  return { copied: copied.summary, rendered: rendered.summary, lengths: [l1.toFixed(2), l9.toFixed(2)] };
} finally {
  US.settings.set('binExport', saved);
  try { await setMarks(c1.id, null); } catch (e) { /* leave it */ }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* leave it */ }
}
