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
