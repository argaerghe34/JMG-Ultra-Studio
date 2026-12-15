// Runs every dev/tests/*.test.js (or the ones named on the command line). Exit code 1 if any test fails.
// A test that never finishes fails too: each one has a time limit (TEST_TIMEOUT seconds, default 60), and a run that
// stops before printing its summary (Node exits when nothing is left to wait for) exits with 1, not 0.
const fs = require('fs'), path = require('path');
const H = require('./harness');
const only = process.argv.slice(2);
// TEST_DIR: run the *.test.js of another folder (runner.test.js uses it to check the runner itself)
const DIR = process.env.TEST_DIR ? path.resolve(process.env.TEST_DIR) : __dirname;
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.test.js') && (!only.length || only.some(o => f.includes(o))));
const LIMIT = Math.max(1, Number(process.env.TEST_TIMEOUT) || 60) * 1000;
// keep our own timer functions: a test may fake the global ones
const realSetTimeout = setTimeout, realClearTimeout = clearTimeout;
let finished = false, current = '';
process.exitCode = 1;
process.on('exit', code => {
  if (!finished) { console.log(`\n✗ The run stopped before it finished${current ? ' (in ' + current + ')' : ''} – a test is waiting on something that never answers.`); process.exitCode = 1; }
});
function withLimit(p, name) {
  let timer;
  const limit = new Promise((_, reject) => { timer = realSetTimeout(() => reject(new Error(`Timed out after ${LIMIT / 1000} s – the test never finished (${name})`)), LIMIT); });
  return Promise.race([Promise.resolve(p), limit]).finally(() => realClearTimeout(timer));
}
(async () => {
  let pass = 0, fail = 0;
  for (const f of files) {
    const before = H.tests.length;
    require(path.join(DIR, f));
    for (const t of H.tests.slice(before)) {
      const t0 = Date.now();
      current = `${f.replace('.test.js', '')} › ${t.name}`;
      // the stand-in Resolve saw a value that could abort real Resolve (even if the host code caught the throw)
      const aborts = () => { const fake = require.cache[require.resolve('./resolve-fake')]; return fake ? fake.exports.crashes.splice(0) : []; };
      aborts();
      try {
        await withLimit(Promise.resolve().then(() => t.fn()), current);
        const bad = aborts();
        if (bad.length) throw new Error('Sent to Resolve, would abort it: ' + bad.slice(0, 5).join(' | '));
        pass++; console.log(`  ✓ ${current} (${Date.now() - t0} ms)`); }
      catch (e) { fail++; console.log(`  ✗ ${current}\n      ${String(e && e.stack || e).split('\n').slice(0, 4).join('\n      ')}`); }
    }
  }
  current = '';
  finished = true;
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
