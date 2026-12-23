// Moving around the panel: the state is right at once, and nothing animates on a redraw or a poll (shell-motion-ui.js).
const { test } = require('./harness');
const path = require('path'), assert = require('assert'), { spawnSync } = require('child_process');

test('changing screens, tabs, the rail’s order, search and the tour: right at once, still on a redraw, still when off', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'shell-motion-ui.js')], { encoding: 'utf8', timeout: 90000, env: Object.assign({}, process.env, { NODE_OPTIONS: '' }) });
  assert.strictEqual(r.status, 0, (r.stderr || r.stdout || '').slice(-1500));
});
