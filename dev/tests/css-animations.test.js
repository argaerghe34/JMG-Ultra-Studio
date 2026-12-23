// Every animation a style uses must exist: when two pieces of work were combined (23 Dec 2026), one took away an
// @keyframes the other still used – nothing complains about that, the thing just stops moving.
const { test } = require('./harness');
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..', '..');
const files = (dir, ext) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(dir, e.name), ext) : e.name.endsWith(ext) ? [path.join(dir, e.name)] : []));
const WORDS = /^(none|infinite|linear|ease|ease-in|ease-out|ease-in-out|both|forwards|backwards|alternate|alternate-reverse|reverse|normal|running|paused|step-start|step-end|inherit|initial|unset|important)$/;

test('every animation the styles use has its @keyframes', () => {
  const css = files(path.join(ROOT, 'css'), '.css').map(f => [path.relative(ROOT, f), fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]);
  const js = files(path.join(ROOT, 'js'), '.js').map(f => fs.readFileSync(f, 'utf8')).join('\n');
  const known = new Set(Array.from((css.map(x => x[1]).join('\n') + js).matchAll(/@keyframes\s+([\w-]+)/g), m => m[1])), missing = [];
  let used = 0;
  for (const [f, s] of css) for (const m of s.matchAll(/animation(?:-name)?\s*:\s*([^;}]+)/g)) {
    for (const w of m[1].replace(/[\w-]+\([^)]*\)/g, ' ').split(/[\s,!]+/)) if (/^[a-z][\w-]*$/i.test(w) && !WORDS.test(w)) { used++; if (!known.has(w)) missing.push(`${f}: ${w}`); }
  }
  assert.ok(used > 20, 'found the animations (' + used + ')');
  assert.deepStrictEqual(missing, []);
});
test('what shrinks under the finger still takes the click where it was (23 Dec 2026: half the presses on a button’s edge did nothing)', () => {
  const rules = files(path.join(ROOT, 'css'), '.css').map(f => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n').match(/[^{}]+\{[^{}]*\}/g).map(r => [r.slice(0, r.indexOf('{')).trim(), r.slice(r.indexOf('{'))]);
  const catcher = rules.filter(([s, b]) => /:active::after/.test(s) && /position: absolute/.test(b) && /inset: -/.test(b) && /z-index: -1/.test(b)).map(r => r[0]).join();
  // buttons that move themselves while pressed (not something inside them, like the rail's icon)
  const moved = rules.filter(([s, b]) => /:active$|:active,/.test(s) && !/slider/.test(s) && /transform: (?!none)/.test(b)).flatMap(([s]) => s.match(/\.[a-z][\w-]*(?=[^,]*:active)/g) || []).filter(c => !['.still', '.down', '.block', '.primary', '.main-action'].includes(c));
  assert.ok(moved.length >= 8, moved.join());
  assert.deepStrictEqual([...new Set(moved)].filter(c => !catcher.includes(c) && !/rail-btn|toggle/.test(c)), [], 'add it to the ::after rule in css/app.css');
  // laid over nothing but its own button: only where the press really gives it a transform
  const app = fs.readFileSync(path.join(ROOT, 'css', 'app.css'), 'utf8'); assert.ok(/:where\(:root:not\(\.still\)\) :where\(\.btn, [^)]*\):not\(:disabled\):active \{ transform/.test(app) && /:where\(:root:not\(\.still\)\) :where\(\.btn, [^)]*\):not\(:disabled\):active::after/.test(app));
});
test('Animations off: mVFX’s tiles and the hidden games stand still too', () => {
  const m = fs.readFileSync(path.join(ROOT, 'js', 'tools', '39-mvfx.js'), 'utf8'), g = fs.readFileSync(path.join(ROOT, 'js', 'extra', 'game.js'), 'utf8');
  assert.ok(/if \(calm\(\) && !once\) \{ stand\(\); return; \}/.test(m) && /k === 'ui\.motion'/.test(m)); assert.ok(/US\.motion\.wanted\(\)/.test(g));
});
