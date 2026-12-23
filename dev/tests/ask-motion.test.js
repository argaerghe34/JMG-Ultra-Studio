// Ask's own moves (js/tools/40-assistant.js): once, for what is new – never for a redraw or a status.
const { test } = require('./harness');
const cp = require('child_process'), path = require('path'), assert = require('assert');
test('Ask: messages and ticks move once, redraws and statuses don’t, and off means still', () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'ask-motion-ui.js')], { encoding: 'utf8', timeout: 50000 });
  assert.strictEqual(r.status, 0, ((r.stdout || '') + (r.stderr || '')).slice(-1800));
});
