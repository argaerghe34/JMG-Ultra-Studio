// US.memory: how hard the panel works when the computer is short of memory (31 Dec 2026: Premiere closed itself while
// Ask was laying lines on a Mac that was squeezing memory). Slower, never less: nothing is refused or left out.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { load, test, ROOT } = require('./harness');
const US = load(['time', 'audio', 'dsp', 'vision', 'ai', 'ai-helper', 'understand-models', 'understand']);
const Me = US.memory, GB = 1024 ** 3;
/** Run fn with the memory at these levels, one a reading (the last one stays). */
async function at(levels, fn) {
  const was = [Me._probe, Me._tick, US.models.rest, US.ui.toast], seen = { rests: 0, toasts: [] }, list = levels.slice();
  Me._reset(); Me._tick = 0.001;
  Me._probe = async () => ({ level: list.length > 1 ? list.shift() : list[0], free: 0.2 });
  US.models.rest = async () => { seen.rests++; return true; }; US.ui.toast = t => { seen.toasts.push(t.title); };
  try { return await fn(seen); } finally { [Me._probe, Me._tick, US.models.rest, US.ui.toast] = was; Me._reset(); }
}

test('memory: what macOS says, and what Windows has free, as three levels; what can’t be read is fine', async () => {
  assert.deepStrictEqual(Me.fromMac('1\n62\n25769803776\n'), { level: 'ok', free: 0.62 });
  assert.strictEqual(Me.fromMac('2\n30\n').level, 'tight');
  assert.strictEqual(Me.fromMac('4\n4\n').level, 'critical');
  assert.deepStrictEqual(Me.fromMac(''), { level: 'ok', free: null });
  const lv = (free, total) => Me.fromFree(free * GB, total * GB).level;
  assert.deepStrictEqual([lv(8, 16), lv(1.5, 16), lv(0.6, 16), lv(4, 64), lv(2.5, 64), lv(0.9, 64), lv(2, 8), lv(0.4, 8)], ['ok', 'tight', 'critical', 'ok', 'tight', 'critical', 'ok', 'critical']);
  const was = Me._probe; Me._reset(); Me._probe = async () => { throw new Error('no'); };
  try { assert.strictEqual((await Me.read()).level, 'ok'); } finally { Me._probe = was; Me._reset(); }
});

test('memory: with enough of it nothing changes – full pieces, no rest, the model stays', () => at(['ok'], async seen => {
  const pace = Me.pacer(US.jobs.testJob());
  assert.deepStrictEqual([await pace(6), await pace(6), await pace(20)], [6, 6, 20]);
  await Me.before(null);
  assert.deepStrictEqual([seen.rests, seen.toasts], [0, []]);
}));

test('memory: tight – smaller pieces, and a model nobody uses makes room once', () => at(['tight'], async seen => {
  const pace = Me.pacer(US.jobs.testJob());
  assert.deepStrictEqual([await pace(6), await pace(6), await pace(1)], [3, 3, 1]);
  assert.deepStrictEqual([seen.rests, seen.toasts], [1, []]);
}));

test('memory: critical – it waits a little, says so once, then carries on one at a time; Stop works while it waits', async () => {
  await at(['critical'], async seen => {
    const said = [], pace = Me.pacer({ check() {}, set: o => said.push(o.msg) });
    assert.deepStrictEqual([await pace(6), await pace(6)], [1, 1], 'never refused');
    assert.strictEqual(said.length, 20, 'twenty seconds in all, not for each piece');
    assert.strictEqual(seen.toasts.length, 1);
  });
  await at(['critical', 'critical', 'ok'], async () => { assert.strictEqual(await Me.pacer(US.jobs.testJob())(6), 6, 'back to full speed when memory is back'); });
  await at(['critical'], async () => { await assert.rejects(() => Me.pacer({ set() {}, check() { throw new US.UserError('CANCELLED'); } })(6), e => e.code === 'CANCELLED'); });
});

test('memory: automatic background looking and listening waits while it is short', () => {
  const m = { job: null, cpu: 0, lag: 0, load1: 0, battery: null };
  assert.ok(US.understand.calm(Object.assign({ memory: 'ok' }, m)).ok);
  assert.ok(/short of memory/.test(US.understand.calm(Object.assign({ memory: 'tight' }, m)).why));
});

test('memory: the panel loads it before anything that uses it', () => {
  assert.ok(/const engines = \['memory',/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));
});
