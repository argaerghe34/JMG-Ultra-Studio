// Runs the headless Markers notes test (jsdom) in its own process.
const assert = require('assert'), cp = require('child_process'), path = require('path');
const { test } = require('./harness');
test('Markers: client notes, new cut, pictures and switches on screen (jsdom)', () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'markers-notes-ui.js')], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});
test('Markers: notes as just markers, on clips with no sequence open, colours, “Both”, Client notes switched off (jsdom)', () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'markers-paste-ui.js')], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});
test('Markers: ticking client notes off – in place, never under the pointer, a round celebrated once (jsdom)', () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'markers-ticks-ui.js')], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});
