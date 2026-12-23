// UI review, 23 Dec 2026: Home was 2,500 px tall and suggested two different next steps. Now one suggestion, Story's steps
// folded into it, the last things you ran on a line each, and every tool by its name (home-short-ui.js runs the panel).
const { test } = require('./harness');
const cp = require('child_process'), path = require('path'), assert = require('assert');
let memo = null;
function ui() {
  if (memo) return memo;
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'home-short-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let out; try { out = JSON.parse(last); } catch (e) { throw new Error('home-short-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (out.crash) throw new Error(out.crash);
  return (memo = out);
}
test('Home makes one suggestion, with Story’s steps folded into the same card', () => {
  const o = ui();
  assert.deepStrictEqual([o.cards, o.primary, o.closed], [1, 1, true]);
  assert.ok(/interviews? · \d+ themes? · \d+ narratives?/.test(o.hint), o.hint);
  assert.deepStrictEqual(o.steps.slice(0, 5), ['1 Interviews', '2 Themes', '3 Find', '4 Build', '5 Share']);
  assert.ok(/transcripts/i.test(o.steps[5]) && o.staysOpen, 'it stays open while Home redraws');
});
test('Home still lists every tool by name, the last things you ran, and this computer’s checks', () => {
  const o = ui();
  assert.deepStrictEqual(o.tools.slice().sort(), o.want.slice().sort());
  assert.deepStrictEqual(o.places, ['Story', 'Edit', 'Deliver', 'More']);
  assert.ok(o.titles && o.opened === 'silence');
  assert.deepStrictEqual(o.recent, [['markers', true], ['silence', false]]);
  for (const t of ['Check my setup', 'Guide', 'Activity log', 'Overnight prep']) assert.ok(o.text.includes(t), t);
});
test('with Classic rail, Home is as it was before', () => { assert.deepStrictEqual(ui().classic, { story: true, blurbs: true, guide: 0 }); });
