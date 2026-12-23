// The logo moves when it's clicked, and its hidden extras (js/extra/logo.js), clicked through in logo-play-ui.js.
const { test } = require('./harness');
const cp = require('child_process'), path = require('path'), assert = require('assert');
let memo = null;
function ui() {
  if (memo) return memo;
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'logo-play-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let out; try { out = JSON.parse(last); } catch (e) { throw new Error('logo-play-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (out.crash) throw new Error(out.crash);
  return (memo = out);
}
test('the logo’s file is read only when the pointer reaches it', () => { const o = ui(); assert.deepStrictEqual(o.before, []); assert.deepStrictEqual(o.loaded, ['js/extra/logo.js']); });
test('a click rolls the cut, and the logo is still the same drawing', () => { const o = ui().roll; assert.ok(o.moved); assert.strictEqual(o.clips, 6); assert.ok(o.same); });
test('right-click: “without the cut”, instead of the browser’s menu; Escape ends it', () => { const o = ui(); assert.ok(o.menuStopped); assert.ok(/without the cut/.test(o.without)); assert.strictEqual(o.escaped, 0); });
test('the version number names itself like an export, and comes back', () => { const o = ui(); assert.deepStrictEqual(o.names, ['final', 'final_v2']); assert.ok(o.nameBack); });
test('the status dot: one click opens the log, two are the joke and leave it shut', () => { const o = ui(); assert.strictEqual(o.logOnOne, true); assert.strictEqual(o.logOnTwo, false); assert.ok(/Rolling/.test(o.after)); });
test('Option-scroll makes the logo bigger, a plain scroll doesn’t, and the real one comes back', () => {
  const o = ui(); assert.strictEqual(o.plainScroll, 0); assert.deepStrictEqual(o.big, [1, 'Note 1Could the logo be a bit bigger?', '0']); assert.deepStrictEqual(o.bigGone, [0, '']);
});
test('held, it’s the game: three clicks end it, none of them count for the clapperboard, and a drag isn’t a hold', () => {
  const o = ui(); assert.ok(/Top track/.test(o.game), o.game); assert.ok(/accurate|out|sync/i.test(o.gameEnd), o.gameEnd); assert.strictEqual(o.clapInGame, 0); assert.strictEqual(o.drag, 0);
});
test('the tick is only for long exports that worked, small, in the top bar', () => {
  const o = ui(); assert.deepStrictEqual(o.exports, { pack: true, ranges: true, bin: true, copy: false, transcript: false, quick: false, failed: false, some: false, stopped: false });
  assert.strictEqual(o.tick, 1); assert.strictEqual(o.stageOnExport, 0);
});
test('line up the cut: what it says for how near you were', () => assert.deepStrictEqual(ui().verdicts, ['Frame accurate', 'One frame out', '4 frames out', '12 frames out', 'Out of sync']));
test('the card takes the clicks on it, so nothing under it is pressed: the game counts them, otherwise it goes away', () => {
  const o = ui(); assert.deepStrictEqual([o.cardCounts, o.cardVerdict, o.cardAway, o.jokeAway], [true, 1, 0, 0]);
  assert.ok(!/\.logo-stage \{[^}]*pointer-events: none/.test(require('fs').readFileSync(path.join(__dirname, '..', '..', 'css', 'tools', 'shell.css'), 'utf8')));
});
test('exports that were only put in a queue aren’t done yet: no tick', () => assert.deepStrictEqual(ui().queued, [false, false]));
