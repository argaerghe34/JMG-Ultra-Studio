// For runner.test.js only: a test that waits on a promise that never settles.
const { test } = require('../../harness');
test('never finishes', () => new Promise(() => {}));
test('runs after the hung one', () => {});
