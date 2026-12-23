// US.motion (js/core/motion.js): with animations off – or no way to animate, as here – everything simply happens.
const { test } = require('./harness');
const { spawnSync } = require('child_process'), path = require('path'), assert = require('assert');
test('motion: off means at once; on means the state is right before anything moves', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'motion-ui.js')], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
});
