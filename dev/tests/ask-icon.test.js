// Clappy, the Ask button's icon (js/tools/02-ask-icon.js, css/tools/ask-icon.css): which state wins with several chats,
// what he shows through a whole request (dev/tests/ask-icon-ui.js runs the real panel in jsdom), the jokes, and the
// promises his stylesheet makes: still while resting, a still version for reduced motion, nothing too new for Premiere.
const { test, load } = require('./harness');
const cp = require('child_process'), fs = require('fs'), path = require('path'), assert = require('assert');

const top = path.join(__dirname, '..', '..');
const css = fs.readFileSync(path.join(top, 'css', 'tools', 'ask-icon.css'), 'utf8');
let result = null;
function ui() {
  if (result) return result;
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'ask-icon-ui.js')], { encoding: 'utf8', timeout: 50000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  try { result = JSON.parse(last); } catch (e) { throw new Error('ask-icon-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (result.crash) throw new Error(result.crash);
  return result;
}

test('several chats, one icon: needs you, then stopped, then working, then finished', () => {
  const { sum } = load(['ui', 'app', 'js/tools/02-ask-icon.js']).askIcon;
  const s = (...chats) => { const r = sum(chats.map(c => (Array.isArray(c) ? { status: 'idle', ended: c[0] } : { status: c }))); return r.state + (r.also ? '+' : ''); };
  assert.strictEqual(s(), 'rest');
  assert.strictEqual(s('idle', 'idle'), 'rest');
  assert.strictEqual(s('thinking'), 'think');
  assert.strictEqual(s('thinking', 'working'), 'work');
  assert.strictEqual(s('waiting'), 'work', 'waiting its turn for the editor is work, not a question');
  assert.strictEqual(s('working', 'asking'), 'ask+', 'needing the user wins, with a sign that another chat goes on');
  assert.strictEqual(s(['stop'], 'asking'), 'ask');
  assert.strictEqual(s(['stop'], 'working'), 'stop+');
  assert.strictEqual(s(['stop'], ['done']), 'stop', 'a failure never hides behind a success');
  assert.strictEqual(s(['done'], 'working'), 'work');
  assert.strictEqual(s(['done'], 'idle'), 'done');
  assert.strictEqual(s(['ask']), 'ask');
});

test('a whole request: thinking, working, your turn, done – then resting once Ask is opened', () => {
  const r = ui();
  assert.deepStrictEqual(r.errors, []);
  assert.deepStrictEqual([r.rest.state, r.rest.word], ['rest', 'Ask']);
  assert.deepStrictEqual(['think', 'work', 'ask', 'end', 'opened'].map(k => r.done[k].state), ['think', 'work', 'ask', 'done', 'rest']);
  assert.deepStrictEqual(['think', 'work', 'ask', 'end', 'opened'].map(k => r.done[k].word), ['Thinking', 'Working', 'Your turn', 'Done', 'Ask']);
  assert.ok(/waiting for you/.test(r.done.ask.title), 'the tooltip says it in words too');
  assert.ok(r.done.toasts.some(t => /has finished/.test(t)));
});

test('he keeps his state when the sidebar is rebuilt, on the Classic one too', () => {
  const r = ui();
  assert.strictEqual(r.done.classic.state, 'ask'); assert.strictEqual(r.done.classic.word, 'Your turn');
  assert.strictEqual(r.done.rebuilt.state, 'ask');
});

test('a failure never looks like success: a warning at the end, an error, and a step left for the user', () => {
  const r = ui();
  for (const k of ['fail', 'thrown']) {
    assert.deepStrictEqual([r[k].end.state, r[k].end.word, r[k].opened.state], ['stop', 'Stopped', 'rest'], k);
    assert.ok(!r[k].toasts.some(t => /has finished/.test(t)), k + ': ' + r[k].toasts.join(' / '));
  }
  assert.strictEqual(r.paused.end.state, 'ask', 'it stopped at a step only the user can decide');
  assert.ok(r.paused.toasts.some(t => /is waiting for you/.test(t)));
});

test('Producer’s own button keeps its icon, and shows Clappy only while there is something to show', () => {
  const p = ui().producer;
  assert.deepStrictEqual([p.rest.state, p.rest.own], ['', false]);
  assert.deepStrictEqual([p.ask.state, p.ask.own, p.ask.name], ['ask', true, true]);
  assert.ok(/^Producer – waiting for you/.test(p.ask.title));
  assert.strictEqual(p.askButton, 'rest', 'Ask’s own button is not changed by Producer');
  assert.strictEqual(p.rebuilt.state, 'ask');
  assert.deepStrictEqual(p.back, p.rest);
});

test('a right-click tells a joke: the punchline a moment later, every one before any repeats', () => {
  const j = ui().joke;
  assert.ok(j.prevented && j.stayed, 'no browser menu, and Ask isn’t opened');
  assert.deepStrictEqual([j.shown, j.toldAtOnce, j.toldLater, j.laughs], [1, false, true, true]);
  assert.ok(j.count >= 20 && j.different === j.count, `${j.different} different jokes of ${j.count}`);
  assert.deepStrictEqual([j.sameTwice, j.atOnce], [false, 1]);
  assert.deepStrictEqual([j.afterEscape, j.afterClick, j.laughEnds], [0, 0, true]);
});

test('his stylesheet: still while resting, finished or stopped; only transform and opacity move; reduced motion stops everything', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/infinite/.test(m[2])) assert.ok(m[1].split(',').every(s => /data-state="?(think|work|ask)|also-working/.test(s)), 'loops outside a busy state: ' + m[1].trim());
  }
  for (const m of rules.matchAll(/@keyframes ([\w-]+) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) for (const step of m[2].matchAll(/\{([^{}]*)\}/g)) for (const p of step[1].split(';').map(x => x.split(':')[0].trim()).filter(Boolean)) assert.ok(['transform', 'opacity', 'animation-timing-function'].includes(p), `${m[1]} animates ${p}`);
  assert.ok(/prefers-reduced-motion: reduce\) \{\s*\.askicon, \.askicon \*[^}]*animation: none !important; transition: none !important/.test(css));
  assert.ok(!/linear\(|:has\(|@property|color-mix|oklch|@container|[;{ ](translate|rotate|scale):/.test(rules), 'too new for Premiere’s Chromium 99');
});
