// Markers: rows, pad and views move only for what the person did, and only after it has happened (on the real screen, jsdom).
const { test } = require('./harness');
const { spawnSync } = require('child_process'), path = require('path'), assert = require('assert');
test('Markers: right at once, then it moves; a look by itself moves nothing; switched off, the same without (jsdom)', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'markers-motion-ui.js')], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
});
