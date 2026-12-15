// dev/tests/run.js itself: a test that never finishes must fail the run (non-zero exit), never pass it silently.
const { test } = require('./harness');
const path = require('path'), { spawnSync } = require('child_process');
const RUN = path.join(__dirname, 'run.js');
const runIn = (dir, env = {}) => spawnSync(process.execPath, [RUN], { env: Object.assign({}, process.env, { TEST_DIR: path.join(__dirname, 'fixtures', dir) }, env), encoding: 'utf8', timeout: 30000 });

test('a test that never finishes times out and the run exits 1', () => {
  const r = runIn('runner-hang', { TEST_TIMEOUT: '1' });
  if (r.status !== 1) throw new Error('exit ' + r.status + '\n' + r.stdout);
  if (!/Timed out after 1 s/.test(r.stdout)) throw new Error('no time-out message:\n' + r.stdout);
  if (!/✓ hang › runs after the hung one/.test(r.stdout)) throw new Error('the next test did not run:\n' + r.stdout);
  if (!/^1 passed, 1 failed$/m.test(r.stdout)) throw new Error('summary:\n' + r.stdout);
});

test('a run that stops before its summary exits 1', () => {
  const r = runIn('runner-exit');
  if (r.status === 0) throw new Error('exit 0 without a summary:\n' + r.stdout);
  if (/passed, \d+ failed/.test(r.stdout)) throw new Error('printed a summary:\n' + r.stdout);
});
