// The logo: one drawing everywhere. The panel's own copy (US.logo in js/core/util.js) and its colours (css/app.css) match the
// files in assets/, both places in the panel use it, and the icon pictures are the sizes Premiere and Resolve expect.
const { test } = require('./harness');
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..', '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const shapes = f => Array.from(read('assets/' + f).matchAll(/<path[^>]*\bd="([^"]+)"/g), m => m[1]);

test('the logo in the panel is the same drawing as assets/logo.svg and logo-small.svg', () => {
  const js = read('js/core/util.js');
  for (const f of ['logo.svg', 'logo-small.svg']) {
    const d = shapes(f);
    assert.strictEqual(d.length, 2, f + ' has two shapes: before the cut and after it');
    d.forEach(s => assert.ok(js.includes(`'${s}'`), 'US.logo has the shapes of ' + f));
  }
  assert.ok(shapes('logo-one-colour.svg').length && !/#[0-9a-f]{3,6}/i.test(read('assets/logo-one-colour.svg')), 'the one-colour logo has no colour of its own');
});
test('the logo has the same two purples in the panel and in the files', () => {
  const css = read('css/app.css'), of = v => (new RegExp(`--logo-${v}: (#[0-9a-f]{6})`).exec(css) || [])[1];
  for (const f of ['logo.svg', 'logo-small.svg', 'logo-with-name.svg']) for (const v of ['before', 'after']) assert.ok(of(v) && read('assets/' + f).includes(of(v)), `${f} uses --logo-${v}`);
});
test('the logo is in the top bar and on the opening screen, and the old letters are gone', () => {
  const app = read('js/core/app.js');
  assert.ok(app.includes("els.mark = h('div.brand-mark', US.logo(22))") && /wireLogo\(els\.mark/.test(app), 'top bar, still clickable');
  assert.ok(app.includes("h('div.brand-mark', US.logo(40))"), 'opening screen');
  for (const f of ['js/core/app.js', 'dev/docs/make-guide.js', 'dev/docs/Read me first.html']) assert.ok(!/'JU'|>JU</.test(read(f)), f + ' has no JU mark');
});
test('the icon pictures have the right sizes', () => {
  for (const [f, size] of [['icon-dark.png', 23], ['icon-dark@2x.png', 46], ['icon-256.png', 256]]) {
    const b = fs.readFileSync(path.join(ROOT, 'assets', f));
    assert.deepStrictEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [size, size], f);
  }
});
