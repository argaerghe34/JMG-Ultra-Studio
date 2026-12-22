// Punch-ins, slow zooms and camera moves on a Transform effect on top of the clip, so the clip's own Fit / Set to Frame
// Size is kept (Quick effects used to write Motion › Scale and put a fitted clip back to its own size); and Fit to
// frame for clips the wrong size for the sequence. Premiere: jsx/host.jsx + edit.jsx + mvfx.jsx against a small
// stand-in of its object model and QE; Resolve: resolve/host/edit.js against the stand-in Resolve. What real Premiere
// accepts (the Transform effect's names) is checked in the editor.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { test, ROOT } = require('./harness');
const TICKS = 254016000000;

function premiere({ transform = true, srcSize = '1920 x 1080' } = {}) {
  class Time { constructor() { this.ticks = '0'; } get seconds() { return Number(this.ticks) / TICKS; } set seconds(s) { this.ticks = String(Math.round(s * TICKS)); } }
  const T = s => { const t = new Time(); t.seconds = s; return t; };
  const coll = (arr, key) => new Proxy({ get [key]() { return arr.length; } }, { get: (o, p) => (p in o ? o[p] : /^\d+$/.test(String(p)) ? arr[+p] : undefined) });
  const prop = (name, value) => { const p = { displayName: name, value, keys: [], varying: false, getValue: () => p.value, setValue: v => { p.value = v; return true; }, isTimeVarying: () => p.varying, setTimeVarying: b => { p.varying = !!b; if (!b) p.keys = []; }, getKeys: () => p.keys.map(k => T(k.t)), removeKey: t => { p.keys = p.keys.filter(k => Math.abs(k.t - t.seconds) > 1e-6); }, addKey: t => { p.keys.push({ t: t.seconds, v: null }); }, setValueAtKey: (t, v) => { p.keys.find(k => Math.abs(k.t - t.seconds) < 1e-6).v = v; }, setInterpolationTypeAtKey() {} }; return p; };
  const comp = (name, props, matchName) => ({ displayName: name, matchName: matchName || name, properties: coll(props, 'numItems') });
  const clip = (name, start, end) => {
    const c = { name, _s: start, _e: end, get start() { return T(c._s); }, get end() { return T(c._e); }, get inPoint() { return T(0); }, getSpeed: () => 1,
      projectItem: { nodeId: 'p' + name, getProjectColumnsMetadata: () => JSON.stringify([{ ColumnID: 'Column.Intrinsic.VideoInfo', ColumnValue: srcSize + ' (1.0)' }]) } };
    c._comps = [comp('Motion', [prop('Position', [0.5, 0.5]), prop('Scale', 50), prop('Uniform Scale', true)]), comp('Opacity', [prop('Opacity', 100)])];
    c.components = coll(c._comps, 'numItems');
    return c;
  };
  const v1 = [clip('A.mp4', 0, 4), clip('B.mp4', 4, 8)];
  const seq = { sequenceID: 's1', name: 'Cut', timebase: String(TICKS / 25), frameSizeHorizontal: 3840, frameSizeVertical: 2160, videoTracks: coll([{ clips: coll(v1, 'numItems') }], 'numTracks'), audioTracks: coll([], 'numTracks'), markers: {} };
  const added = [];
  const qeItem = c => ({ type: 'Clip', start: { secs: c._s }, addVideoEffect(e) { added.push([c.name, e.name]); c._comps.push(comp('Transform', [prop('Anchor Point', [0.5, 0.5]), prop('Position', [0.5, 0.5]), prop('Uniform Scale', false), prop('Scale Height', 100), prop('Scale Width', 100)], 'AE.ADBE Geometry2')); } });
  const qeSeq = { getVideoTrackAt: () => ({ get numItems() { return v1.length; }, getItemAt: i => qeItem(v1[i]) }) };
  const ctx = { app: { version: '27.0', path: '/Applications/Adobe Premiere Pro 2027', project: { rootItem: { children: coll([], 'numItems') }, sequences: coll([seq], 'numSequences'), activeSequence: seq, openSequence() {} }, enableQE() {} },
    qe: { project: { getActiveSequence: () => qeSeq, getVideoEffectByName: n => (transform && n === 'Transform' ? { name: n } : null) } }, File: function (p) { this.exists = true; this.fsName = p; }, Folder: function () {}, Time, JSON, $: { writeln() {}, os: 'Macintosh' } };
  vm.createContext(ctx);
  for (const f of ['host.jsx', 'tools/edit.jsx', 'tools/mvfx.jsx']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'jsx', f), 'utf8'), ctx, { filename: f });
  const get = (c, e, n) => { const cm = c._comps.find(x => x.displayName === e); if (!cm) return null; for (let i = 0; i < cm.properties.numItems; i++) if (cm.properties[i].displayName === n) return cm.properties[i]; return null; };
  return { fn: ctx.UStudio.fn, v1, added, get };
}
const tg = start => ({ kind: 'video', track: 0, start });

test('Premiere – a punch-in with layer goes on a Transform effect on top: Motion (a Fit at 50%) is untouched; a second punch reuses it; 100 takes it off; none there to take off says so', () => {
  const P = premiere(), [a, b] = P.v1;
  let r = P.fn.editApply({ seqId: 's1', op: 'motion', params: { scale: 110, layer: true }, targets: [tg(0), tg(4)] });
  assert.strictEqual(r.done, 2, JSON.stringify(r));
  assert.strictEqual(P.get(a, 'Motion', 'Scale').value, 50, 'the clip’s own fit is kept');
  assert.strictEqual(P.get(a, 'Transform', 'Scale Height').value, 110);
  P.fn.editApply({ seqId: 's1', op: 'motion', params: { scale: 120, layer: true }, targets: [tg(0)] });
  assert.strictEqual(a._comps.filter(c => c.displayName === 'Transform').length, 1, 'no second Transform');
  assert.strictEqual(P.get(a, 'Transform', 'Scale Height').value, 120);
  r = P.fn.editApply({ seqId: 's1', op: 'motion', params: { scale: 100, layer: true }, targets: [tg(0)] });
  assert.ok(r.done === 1 && P.get(a, 'Transform', 'Scale Height').value === 100 && P.get(a, 'Motion', 'Scale').value === 50);
  const Q = premiere();
  r = Q.fn.editApply({ seqId: 's1', op: 'motion', params: { scale: 100, layer: true }, targets: [tg(0)] });
  assert.ok(r.done === 0 && /No punch-in on it/.test(r.skipped[0].why) && Q.added.length === 0, JSON.stringify(r));
  // without layer, Motion itself is set (Ask's “scale to 80%”)
  P.fn.editApply({ seqId: 's1', op: 'motion', params: { scale: 80 }, targets: [tg(4)] });
  assert.strictEqual(P.get(b, 'Motion', 'Scale').value, 80);
});

test('Premiere – a slow zoom keyframes the Transform layer, not Motion; with no Transform effect in this Premiere it falls back to Motion and says so', () => {
  const P = premiere(), a = P.v1[0];
  const r = P.fn.editApply({ seqId: 's1', op: 'zoom', params: { from: 100, to: 110 }, targets: [tg(0)] });
  const sc = P.get(a, 'Transform', 'Scale Height');
  assert.ok(r.done === 1 && sc.varying && sc.keys.length === 2 && sc.keys[1].v === 110, JSON.stringify(sc.keys));
  assert.ok(!P.get(a, 'Motion', 'Scale').varying && P.get(a, 'Motion', 'Scale').value === 50);
  const Q = premiere({ transform: false });
  const r2 = Q.fn.editApply({ seqId: 's1', op: 'motion', params: { scale: 110, layer: true }, targets: [tg(0)] });
  assert.ok(r2.done === 1 && Q.get(Q.v1[0], 'Motion', 'Scale').value === 110 && /no Transform effect/.test(r2.log.join()), JSON.stringify(r2));
});

test('Premiere – an mVFX camera move with layer keyframes the Transform layer’s Scale and Position; Motion’s fit and position are kept', () => {
  const P = premiere(), a = P.v1[0];
  const r = P.fn.mvfxMove({ seqId: 's1', targets: [{ kind: 'video', track: 0, start: 0, end: 4 }], keys: [{ at: 0, scale: 110, x: -0.03, y: 0 }, { at: 3.9, scale: 110, x: 0.03, y: 0 }], ease: true, layer: true });
  assert.strictEqual(r.done, 1, JSON.stringify(r));
  const sc = P.get(a, 'Transform', 'Scale Height'), pos = P.get(a, 'Transform', 'Position');
  assert.deepStrictEqual(sc.keys.map(k => k.v), [110, 110]);
  assert.ok(Math.abs(pos.keys[0].v[0] - 0.47) < 1e-9 && Math.abs(pos.keys[1].v[0] - 0.53) < 1e-9, JSON.stringify(pos.keys));
  assert.ok(P.get(a, 'Motion', 'Scale').value === 50 && !P.get(a, 'Motion', 'Position').varying);
});

test('Premiere – Fit to frame: a 1080 clip on a 4K sequence goes to 200% (all of it shows), Fill as well; a 4K clip is left alone', () => {
  const P = premiere({ srcSize: '1920 x 1080' }), [a, b] = P.v1;
  let r = P.fn.editApply({ seqId: 's1', op: 'fit', params: {}, targets: [tg(0), tg(4)] });
  assert.ok(r.done === 2 && P.get(a, 'Motion', 'Scale').value === 200, JSON.stringify(r));
  const V = premiere({ srcSize: '1080 x 1920' });
  V.fn.editApply({ seqId: 's1', op: 'fit', params: {}, targets: [tg(0)] });
  assert.strictEqual(V.get(V.v1[0], 'Motion', 'Scale').value, 112.5, 'a vertical clip fits its height');
  V.fn.editApply({ seqId: 's1', op: 'fit', params: { fill: true }, targets: [tg(4)] });
  assert.strictEqual(V.get(V.v1[1], 'Motion', 'Scale').value, 355.6, 'fill: its width');
  const K = premiere({ srcSize: '3840 x 2160' });
  r = K.fn.editApply({ seqId: 's1', op: 'fit', params: {}, targets: [tg(0)] });
  assert.ok(r.done === 0 && /already the sequence’s size/.test(r.skipped[0].why) && K.get(K.v1[0], 'Motion', 'Scale').value === 50, JSON.stringify(r));
});

test('Premiere – the picture is never stretched: every push, zoom, camera move and Back to 100% sets Scale Width with Scale Height (Premiere adds the Transform with Uniform Scale off)', () => {
  const P = premiere(), a = P.v1[0];
  const both = what => { const g = n => { const x = P.get(a, 'Transform', n); return x.varying ? x.keys.map(k => [k.t, k.v]) : x.value; }; assert.deepStrictEqual(g('Scale Width'), g('Scale Height'), what); return g('Scale Width'); };
  const go = (op, params) => assert.strictEqual(P.fn.editApply({ seqId: 's1', op, params, targets: [tg(0)] }).done, 1);
  go('motion', { scale: 110, layer: true }); assert.strictEqual(both('punch-in'), 110);
  go('zoom', { from: 100, to: 110 }); assert.deepStrictEqual(both('slow zoom').map(k => k[1]), [100, 110]);
  go('zoom', { from: 110, to: 100 }); assert.deepStrictEqual(both('slow zoom out over it').map(k => k[1]), [110, 100]);
  P.fn.mvfxMove({ seqId: 's1', targets: [{ kind: 'video', track: 0, start: 0, end: 4 }], keys: [{ at: 0, scale: 100 }, { at: 3.9, scale: 112 }], ease: true, layer: true });
  assert.deepStrictEqual(both('camera move').map(k => k[1]), [100, 112]);
  go('motion', { scale: 100, layer: true }); assert.strictEqual(both('Back to 100%'), 100);
  // a clip 1.3.48.1 stretched: pressing again puts it right
  P.get(a, 'Transform', 'Scale Height').value = 110; go('motion', { scale: 110, layer: true }); assert.strictEqual(both('mended'), 110);
});
