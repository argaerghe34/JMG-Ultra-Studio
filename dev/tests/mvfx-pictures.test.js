// mVFX › Pictures: a phrase found in a page as it was read (misreadings forgiven), the camera's moves staying on the
// picture, routes opening their places as the line arrives, which pictures a preset still needs, and the values that
// name a title's folder.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { load, test } = require('./harness');
const US = load(['time', 'js/tools/39-mvfx-motion.js', 'js/tools/39-mvfx-my-pictures.js', 'js/tools/39-mvfx-numbers.js', 'js/tools/39-mvfx-pack.js', 'js/tools/39-mvfx-pics.js']);
const M = US.mvfxMotion, P = US.mvfxPack, X = US.mvfxMine, PX = US.mvfxPics;
const row = (text, line, y = 0.1 + line * 0.05) => text.split(' ').map((t, i) => [t, 0.1 + i * 0.1, y, 0.08, 0.03, line]);

test('a phrase is found over two lines as one box a line; capitals, punctuation and a misread letter don’t matter; what isn’t there isn’t found', () => {
  const words = row('It was agreed that the', 0).concat(row('vilIage would build the bridge', 1), row('itself, with its own hands', 2));
  const b = X.findPhrase(words, 'The village would build the bridge itself');
  assert.strictEqual(b.length, 3); assert.ok(Math.abs(b[0][0] - 0.5) < 1e-9, 'starts at “the” on the first line'); assert.ok(Math.abs(b[1][0] - 0.1) < 1e-9 && Math.abs(b[1][2] - 0.48) < 1e-9, 'the whole second line');
  assert.deepStrictEqual(X.findPhrase(words, 'the mayor resigned today'), []); assert.deepStrictEqual(X.findPhrase(words, ''), []); assert.deepStrictEqual(X.findPhrase(null, 'x'), []);
  assert.strictEqual(X.findPhrase(row('Café Été', 0), 'cafe ete').length, 1, 'accents');
});
test('the camera never shows past the edge of a picture larger than the frame, and arrives where it was sent', () => {
  const keys = [{ at: 0, x: 0.5, y: 0.5, s: 1 }, { at: 2, x: 0.98, y: 0.02, s: 2 }], W = 1920, H = 1080, w = 2000, h = 1200;
  for (let t = 0; t <= 3; t += 0.1) { const c = X.inside(X.camAt(keys, t, 0.04, 3), w, h, W, H); assert.ok(c.x * w * c.s >= W / 2 - 1e-6 && (1 - c.x) * w * c.s >= W / 2 - 1e-6 && c.y * h * c.s >= H / 2 - 1e-6, 'inside at ' + t.toFixed(1)); }
  assert.ok(Math.abs(X.camAt(keys, 3, 0, 3).s - 2) < 1e-9);
  assert.ok(X.steady(0) === 0 && Math.abs(X.steady(1) - 1) < 1e-9 && Math.abs(X.steady(0.5) - 0.5) < 1e-9); let was = 0; for (let p = 0; p <= 1; p += 0.01) { assert.ok(X.steady(p) >= was); was = X.steady(p); }
  assert.ok(Math.abs(M.easeInOut(X.unease(0.3)) - 0.3) < 1e-4, 'a place opens when the line is there');
});
test('what a preset still needs: its pictures, all but the optional ones and the held frame', () => {
  const need = (id, pics) => { const m = PX.missing(P.byId(id), { pics }); return m && m.id; };
  assert.strictEqual(need('pc-slow', {}), 'a'); assert.strictEqual(need('pc-then', { a: 'x' }), 'b'); assert.strictEqual(need('pc-wall', { many: [] }), 'many'); assert.strictEqual(need('pc-wall', { many: ['x'] }), null);
  assert.strictEqual(need('pc-news', {}), null, 'the photo on a front page is optional'); assert.strictEqual(need('fz-cut', {}), null, 'the frame is taken when it’s added');
});
test('a changed picture is a different title: the file and when it was changed name the folder; a missing file says so', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'us-pics-')), 'a.jpg'), p = P.byId('pc-slow'); fs.writeFileSync(f, 'one'); const a = PX.sign(p, { pics: { a: f } });
  fs.writeFileSync(f, 'three'); assert.notDeepStrictEqual(PX.sign(p, { pics: { a: f } }), a);
  await assert.rejects(PX.load(path.join(path.dirname(f), 'gone.jpg')), e => /isn’t there any more/.test(e.title));
});
test('pictures fill the frame except the photo card; the cut-out freeze frames ask for a Mac; none becomes text layers', () => {
  for (const p of P.PRESETS.filter(x => x.pics)) { assert.strictEqual(!!p.opaque, p.id !== 'pc-card', p.id); assert.ok(p.drawnOnly, p.id); }
  assert.deepStrictEqual(P.PRESETS.filter(p => p.mac).map(p => p.id), ['fz-cut', 'fz-behind']);
  assert.ok(P.PRESETS.filter(p => p.group === 'freeze').length === 6);
});
test('pictures in memory: a title being drawn holds its own; a chosen picture that isn’t loaded is an error, never the stand-in', async () => {
  const p = P.byId('pc-slow'), v = { pics: { a: '/x/a.jpg' } }, mine = { w: 1, h: 1 };
  assert.strictEqual(PX.resolver(p, v, new Map([['/x/a.jpg', mine]]))('a'), mine); assert.throws(() => PX.resolver(p, v, new Map())('a'), e => /wasn’t ready/.test(e.title));
  assert.strictEqual(typeof PX.trim(0), 'number');
  const small = { cap: PX._sizeFor({ multi: 12 }), long: 6000 }, full = PX._sizeFor({});
  assert.ok(PX._short(small, full), 'a 6000-pixel photo loaded small for a table is loaded again to fill the frame'); assert.ok(!PX._short({ cap: small.cap, long: 1800 }, full), 'one that was small to begin with isn’t'); assert.ok(!PX._short({ cap: full, long: 6000 }, small.cap));
});
if (process.platform === 'darwin' && PX.canCut()) test('macOS answers: a blank picture has nobody in it and no words (Apple’s Vision, on this computer)', async () => {
  const was = US.fsx.tempDir; US.fsx.tempDir = () => os.tmpdir();
  const w = 64, h = 64, b = Buffer.alloc(54 + w * h * 3, 200); b.fill(0, 0, 54); b.write('BM'); b.writeUInt32LE(b.length, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28); b.writeUInt32LE(0, 30); b.writeUInt32LE(w * h * 3, 34);
  let r; try { r = await PX._look(b, 'cr'); } finally { US.fsx.tempDir = was; } assert.strictEqual(r.n, 0); assert.deepStrictEqual(r.words, []); assert.strictEqual(r.mask, null);
});

test('nothing in the panel asks createImageBitmap for an option Premiere’s Chromium 99 doesn’t have (it refuses the whole call: no photo loads)', () => {
  const root = path.join(__dirname, '..', '..', 'js'), bad = []; for (const d of ['core', 'tools']) for (const f of fs.readdirSync(path.join(root, d)).filter(x => x.endsWith('.js'))) if (/createImageBitmap\([^;]*imageOrientation\s*:\s*'from-image'/.test(fs.readFileSync(path.join(root, d, f), 'utf8'))) bad.push(f);
  assert.deepStrictEqual(bad, []);
});
