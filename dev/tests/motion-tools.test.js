// Motion in the tools (js/tools): only what the person just did moves – see motion-tools-ui.js.
const { test } = require('./harness');
const path = require('path'), cp = require('child_process');

test('tools: results come in once; sliders, polls and reopening a tab never animate', () => {
  cp.execFileSync(process.execPath, [path.join(__dirname, 'motion-tools-ui.js')], { stdio: 'pipe', timeout: 60000 });
});
