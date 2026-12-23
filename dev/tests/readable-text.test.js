// The small grey text stays readable (UI review, 23 Dec 2026): at least 4.5 : 1 on every surface it sits on, in the dark
// default (Resolve), the light theme, and on Premiere's own panel greys (US.greyOn, used by applySkin in js/core/app.js).
// And Pro View's rows: two rows of text each by default, the details pane that folds (readable-text-ui.js).
const { test } = require('./harness');
const cp = require('child_process'), fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', '..', 'css', 'app.css'), 'utf8');

const lum = rgb => rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = s => { s = s.length === 4 ? '#' + s.slice(1).split('').map(c => c + c).join('') : s; return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); };
const varsOf = sel => { const at = css.indexOf(sel + ' {'), block = css.slice(at, css.indexOf('}', at)), out = {}; for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})\b/gi)) out[m[1]] = hex(m[2]); return out; };

let memo = null;
function ui() {
  if (memo) return memo;
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'readable-text-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let out; try { out = JSON.parse(last); } catch (e) { throw new Error('readable-text-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (out.crash) throw new Error(out.crash);
  return (memo = out);
}

for (const [name, sel] of [['dark', ':root'], ['light', ':root.light']]) {
  test(`the grey text is readable in the ${name} colours`, () => {
    const v = varsOf(sel);
    for (const t of ['text-2', 'text-3']) for (const b of ['bg', 'surface', 'surface-2']) {
      assert.ok(v[t] && v[b], `${sel} has --${t} and --${b}`);
      const c = contrast(v[t], v[b]);
      assert.ok(c >= 4.5, `--${t} on --${b}: ${c.toFixed(2)} : 1`);
    }
    assert.ok(contrast(v['text-2'], v.bg) > contrast(v['text-3'], v.bg) + 0.8, 'the two greys still look different');
  });
}

test('on Premiere’s own panel greys the text follows the background, and a change of theme leaves nothing behind', () => {
  for (const s of ui().skins) {
    const px = k => (s.vars[k].match(/\d+/g) || []).map(Number);
    if (s.grey > 140) { assert.ok(s.light && Object.values(s.vars).every(x => !x), 'light: the stylesheet’s own colours, none left over from the dark theme'); continue; }
    assert.ok(!s.light);
    for (const t of ['--text-2', '--text-3']) for (const b of ['--bg', '--surface', '--surface-2']) assert.ok(contrast(px(t), px(b)) >= 4.5, `${t} on ${b} at ${s.grey}: ${contrast(px(t), px(b)).toFixed(2)}`);
  }
});

test('Pro View: two rows for each line by default, one when switched off; the drawn height matches the stylesheet', () => {
  const p = ui().pro;
  assert.ok(new RegExp(`\\.pv-two \\.pv-rows > \\.pv-row \\{ height: ${p.H2}px`).test(css) && new RegExp(`\\.pv-row \\{[^}]*height: ${p.H1}px`).test(css), 'the row heights in the stylesheet');
  assert.deepStrictEqual(p.two, { cls: true, step: p.H2, height: p.rows * p.H2 });
  assert.deepStrictEqual(p.one, { cls: false, step: p.H1, height: p.rows * p.H1 });
  assert.ok(p.titles, 'the whole line shows on hover');
});

test('Pro View: the details fold away and come back, and both choices are remembered', () => {
  const p = ui().pro;
  assert.deepStrictEqual(p.details, [['Hide the details', false], ['Show the details', true], ['Hide the details', false]]);
  assert.deepStrictEqual(p.saved, { detailsHidden: true, oneRow: true });
});
