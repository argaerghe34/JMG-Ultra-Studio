// mVFX › Numbers: figures read and written as people type them, shares of ten, the rows of a chart, a count that ends on
// exactly the figure typed, and a chart whose dots open as the line reaches them.
const assert = require('assert');
const { load, test } = require('./harness');
const US = load(['time', 'js/tools/39-mvfx-motion.js', 'js/tools/39-mvfx-my-pictures.js', 'js/tools/39-mvfx-numbers.js', 'js/tools/39-mvfx-pack.js']);
const M = US.mvfxMotion, P = US.mvfxPack, N = US.mvfxNumbers;
function ctx() {
  const calls = [], c = { calls, font: '10px x', fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, filter: 'none', measureText(t) { return { width: Array.from(t).length * parseFloat(/(\d+)px/.exec(c.font)[1]) * 0.5 }; },
    fillText(t, x) { calls.push(['text', t, x, c.globalAlpha, c.font]); }, fillRect(x, y, w, h) { calls.push(['rect', x, y, w, h]); }, arc(x, y, r, a, b) { calls.push(['arc', x, y, r, b - a]); }, lineTo(x, y) { calls.push(['to', x, y]); }, moveTo() {} };
  for (const k of ['save', 'restore', 'beginPath', 'closePath', 'rect', 'clip', 'translate', 'rotate', 'stroke', 'fill', 'quadraticCurveTo', 'bezierCurveTo']) c[k] = () => {};
  return c;
}
const at = (id, text, t, W = 1920, H = 1080) => { const p = P.byId(id), v = P.defaults(p); Object.assign(v.text, text || {}); const c = ctx(), s = M.prepare(c, W, H, p, v, v.duration); c.calls.length = 0; M.draw(c, s, t); return { c: c.calls, s }; };
const big = d => { const px = x => parseFloat(/(\d+)px/.exec(x[4])[1]), t = d.c.filter(x => x[0] === 'text'), most = Math.max(...t.map(px)); return t.filter(x => px(x) === most).map(x => x[1]).join(''); };

test('figures: commas, decimals, money, words after; written back the same way; a line without one is null', () => {
  for (const s of ['1,250,000', '£3.4 million', '68%', 'about 12.50', '-4', '1994', '$1,000,000.50']) { const f = N.figure(s); assert.strictEqual(N.written(f, f.value), s, s); }
  assert.strictEqual(N.written(N.figure('1,250,000'), 1234.6), '1,235'); assert.strictEqual(N.figure('nobody'), null);
  assert.deepStrictEqual(N.share('7 in 10'), { of: 7, all: 10 }); assert.deepStrictEqual(N.share('70%'), { of: 7, all: 10 }); assert.deepStrictEqual(N.share('3/4'), { of: 3, all: 4 }); assert.strictEqual(N.share('most'), null);
  assert.deepStrictEqual(N.rowsOf('1983: 412\nnotes\n1984: 96', 8).map(r => [r.label, r.value]), [['1983', 412], ['1984', 96]]);
});
test('a count starts low, only ever rises, and ends on exactly what was typed', () => {
  const val = t => Number(big(at('nb-count', { value: '£1,250,000' }, t)).replace(/[^\d]/g, '') || 0), seen = [0.3, 0.6, 1, 1.5, 2, 2.5].map(val);
  assert.ok(seen[0] < 400000, 'still low early on: ' + seen[0]); for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1], seen.join(' '));
  assert.strictEqual(big(at('nb-count', { value: '£1,250,000' }, 4)), '£1,250,000');
});
test('percentage: the ring stops at the share; more than a hundred is a whole ring', () => {
  const ring = v => Math.max(...at('nb-percent', { value: v }, 4).c.filter(x => x[0] === 'arc').slice(-1).map(x => x[4])) / (Math.PI * 2);
  assert.ok(Math.abs(ring('25%') - 0.25) < 0.001); assert.ok(Math.abs(ring('130%') - 1) < 0.001);
});
test('bars are in proportion and the largest is as long as the space; a chart’s dots open where its line has got to', () => {
  const w = at('nb-bars', { title: '', list: 'A: 100\nB: 50\nC: 25' }, 4).c.filter(x => x[0] === 'rect').map(x => x[3]);
  assert.ok(Math.abs(w[1] / w[0] - 0.5) < 0.01 && Math.abs(w[2] / w[0] - 0.25) < 0.01, w.join(' '));
  for (const t of [0.9, 1.4, 1.9]) { const d = at('nb-line', { title: '', list: '1: 100\n2: 5\n3: 5\n4: 90' }, t).c, to = d.filter(x => x[0] === 'to'), head = to.length > 1 ? to[to.length - 1][1] : 0; for (const dot of d.filter(x => x[0] === 'arc')) assert.ok(dot[1] <= head + 25, `at ${t} s a dot at ${dot[1]} is ahead of the line at ${head}`); }
});
test('every Numbers preset draws at any size with awkward words, and with nothing typed', () => {
  for (const p of P.PRESETS.filter(x => x.group === 'numbers')) for (const [W, H] of [[1920, 1080], [1080, 1920]]) for (const text of [{}, Object.fromEntries(p.fields.map(f => [f.id, ''])), Object.fromEntries(p.fields.map(f => [f.id, 'words only']))])
    for (const t of [0, 0.5, 2, 5]) { const s = at(p.id, text, t, W, H).s; assert.ok(s.inEnd <= s.outStart + 1e-9, p.id); }
});

test('a figure with Hebrew words is drawn whole and ends as typed', () => { assert.deepStrictEqual(at('nb-count', { value: '1,250 איש', label: '' }, 5).c.filter(x => x[0] === 'text').map(x => x[1]), ['1,250 איש']); });
