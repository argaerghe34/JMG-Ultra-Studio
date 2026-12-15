// For runner.test.js only: the run stops without printing its summary (as when nothing is left to wait for).
const { test } = require('../../harness');
test('stops the run early', () => { process.exit(0); });
