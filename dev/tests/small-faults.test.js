// The small faults the UI review of 23 Dec 2026 found stay fixed (dev/tests/small-faults-ui.js clicks through the panel).
const { test } = require('./harness');
const cp = require('child_process'), path = require('path'), assert = require('assert');
let memo = null;
function run() {
  if (memo) return memo;
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'small-faults-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let out; try { out = JSON.parse(last); } catch (e) { throw new Error('small-faults-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (out.crash) throw new Error(out.crash);
  return (memo = out);
}

test('B-roll opens with a sequence: no error, and its track list leaves out the guides', () => {
  assert.deepStrictEqual(run().broll, { real: true, errors: [], tracks: ['V1 · 1 clip'] });
});

test('every tool has its own icon before any paused tool has been opened', () => assert.deepStrictEqual(run().noIcon, []));

test('Home: the last results are listed one under the other, not in a box of their own', () => {
  assert.strictEqual(run().recents, 2);
  assert.ok(!/\[object/.test(run().recentText));
});

test('the first-run tour offer is part of the page (covers nothing) and starts the tour', () => {
  assert.deepStrictEqual(run().offer, { inFlow: true, buttons: ['Not now', 'Take the tour'] });
  assert.ok(run().offerGone && run().touring);
});

test('without AI nothing speaks of what reading costs; with it, never “about under 1¢”', () => {
  const r = run();
  assert.strictEqual(r.provider, 'none');
  assert.strictEqual(r.costOff, '');
  assert.ok(/wiki/i.test(r.wiki) && !/No AI reads|¢/.test(r.wiki), 'the wiki without AI');
  assert.ok(/reads all \d+ lines once/.test(r.costOn) && !/about under/.test(r.costOn), r.costOn);
});

test('Memory Box shows no empty box before a family is open', () => {
  assert.ok(/^Memory Box/.test(run().memoryTitle), run().memoryTitle);
  assert.strictEqual(run().emptyCards, 0);
});
