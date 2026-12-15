// Keyboard use (dev/tests/keys-ui.js runs it in the real panel): switches take focus and Enter flips them; during a
// tour, Enter on a focused button is that button's, not "next step". Plus the CSS: a switch's checkbox isn't display:none.
const assert = require('assert');
const cp = require('child_process'), fs = require('fs'), path = require('path');
const { test, ROOT } = require('./harness');

let result = null;
function run() {
  if (result) return result;
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'keys-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  try { result = JSON.parse(last); } catch (e) { throw new Error('keys-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (result.crash) throw new Error(result.crash);
  return result;
}
test('a switch is reachable with Tab and has a focus ring (css/app.css)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'app.css'), 'utf8');
  assert.ok(!/\.toggle input\s*\{[^}]*display:\s*none/.test(css), '.toggle input must not be display:none – Tab skips it');
  assert.ok(/\.toggle input:focus-visible \+ \.toggle-track/.test(css), 'no focus ring on the switch');
});
test('Enter flips a focused switch', () => {
  const r = run();
  assert.ok(r.focused, 'the switch didn’t take focus');
  assert.ok(r.flipped, 'Enter didn’t flip it');
});
test('during a tour, Enter goes on – but Enter on a focused button presses that button', () => {
  const r = run();
  assert.ok(r.enterNext, 'Enter with nothing focused should go to the next step');
  assert.ok(r.skipKept, 'Enter on Skip moved the tour on');
});
