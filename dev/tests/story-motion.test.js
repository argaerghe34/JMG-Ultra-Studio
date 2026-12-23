// Motion in Story and Pro View (dev/CONVENTIONS.md › Motion): the change is there at once, and typing, ticking, scrolling
// and redraws move nothing. story-motion-ui.js clicks through the real panel in jsdom.
const { test } = require('./harness');
const { spawnSync } = require('child_process'), path = require('path'), assert = require('assert');
test('story motion: what was asked for is there at once; redraws, typing, ticks and scrolling move nothing', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'story-motion-ui.js')], { encoding: 'utf8', timeout: 120000 });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
});
