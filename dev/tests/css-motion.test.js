// The rules that keep animation light (dev/CONVENTIONS.md › Motion): only transform and opacity move, the times come from
// css/app.css, nothing loops unless it is listed here with its reason, and scripts animate only through US.motion.
const { test } = require('./harness');
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..', '..');
const all = (dir, ext) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? all(path.join(dir, e.name), ext) : e.name.endsWith(ext) && e.name[0] !== '.' ? [path.join(dir, e.name)] : []));
const css = all(path.join(ROOT, 'css'), '.css').map(f => [path.basename(f), fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]);

// drawn before these rules, with their own careful timing: Clappy, the tick on a client note, mVFX's own previews
const OWN_TIMES = ['ask-icon.css', 'markers-done.css', 'mvfx.css'];
// files not gone through yet – take the line out when the file follows the rules, never add one
const OLD = [
  'assistant.css',
  'audio.css',
  'producer.css',
  'quickfx.css',
  'selects.css',
  'shell.css',
  'story.css',
  'words.css',
];
const done = css.filter(([f]) => !OLD.includes(f) && !OWN_TIMES.includes(f));
// what may loop, and why
const LOOPS = { pulse: 'a job is running', slide: 'a job that can’t say how far it is', spin: 'waiting for the editor', 'chat-pulse': 'a chat is working or recording', 'chat-spin': 'the step being done', 'chat-bounce': 'an answer is on its way', 'pad-pulse': 'a marker is running until its end is pressed' };

test('transitions move only transform and opacity (small colour changes are fine), with the shared times', () => {
  const bad = [];
  for (const [f, s] of done) for (const m of s.matchAll(/transition\s*:\s*([^;}]+)/g)) {
    if (/^none/.test(m[1].trim())) continue;
    for (const part of m[1].split(/,(?![^(]*\))/)) {
      const p = part.trim().split(/\s+/)[0];
      if (!/^(transform|opacity|color|background-color|border-color|visibility)$/.test(p)) bad.push(`${f}: ${part.trim()}`);
      if (/(^|[\s(])[\d.]*[1-9]\d*m?s\b/.test(part)) bad.push(`${f}: a time of its own – ${part.trim()}`);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test('@keyframes move only transform and opacity', () => {
  const bad = [];
  for (const [f, s] of done) for (const m of s.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)/g))
    for (const d of m[2].matchAll(/([\w-]+)\s*:/g)) if (!/^(transform|opacity|animation-timing-function)$/.test(d[1])) bad.push(`${f}: ${m[1]} moves ${d[1]}`);
  assert.deepStrictEqual(bad, []);
});

test('nothing loops without a reason', () => {
  const bad = [];
  for (const [f, s] of done) for (const m of s.matchAll(/animation\s*:\s*([^;}]*\binfinite\b[^;}]*)/g)) if (!Object.keys(LOOPS).some(k => new RegExp('(^|\\s)' + k + '\\s').test(m[1]))) bad.push(`${f}: ${m[1].trim()}`);
  assert.deepStrictEqual(bad, []);
});

test('no style the panel’s browser (Chromium 99) doesn’t know', () => {
  const bad = [];
  for (const [f, s] of css) for (const re of [/@starting-style/, /:has\(/, /\blinear\(/, /color-mix\(/, /animation-timeline/, /view-transition/, /[;{]\s*(?:translate|scale|rotate)\s*:/]) if (re.test(s)) bad.push(`${f}: ${re.source}`);
  assert.deepStrictEqual(bad, []);
});

test('scripts animate through US.motion, which knows when animations are off', () => {
  const bad = all(path.join(ROOT, 'js'), '.js').filter(f => !/core.motion\.js$|js.extra/.test(f) && /\.animate\(|startViewTransition/.test(fs.readFileSync(f, 'utf8')));
  assert.deepStrictEqual(bad.map(f => path.basename(f)), []);
});

test('the times in css/app.css and js/core/motion.js are the same', () => {
  const app = css.find(([f]) => f === 'app.css')[1], US = require('./harness').load([]);
  for (const k in US.motion.T) assert.ok(app.includes(`--t-${k}: ${US.motion.T[k]}ms`), k);
  for (const k in US.motion.E) assert.ok(app.includes(`--e-${k}: ${US.motion.E[k]}`), k);
});
