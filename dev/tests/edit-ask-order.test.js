// Ask › Edit running a plan: deletes that leave gaps and ripple deletes are never merged into one kind, and a step
// after one that moves clips (a speed change, a slide) aims at where the clips are now, not where they were.
const assert = require('assert');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const US = load(['time', 'ui', 'app', 'js/tools/36-quickfx.js', 'js/tools/41-edit.js']);
const E = US.editAsk;
const job = { set() { return job; }, progress() {}, check() {}, log() {} };
const clip = (start, end, name) => ({ start, end, in: 0, out: end - start, name, path: '/m/' + name, itemId: 'it-' + name, disabled: false, effects: [], label: 3 });
const INFO = { id: 's1', name: 'Cut', fps: 25, duration: 20,
  video: [{ index: 0, name: 'V1', clips: [clip(0, 4, 'A.MP4'), clip(4, 8, 'B.MP4'), clip(8, 12, 'C.MP4')] }, { index: 1, name: 'V2', clips: [clip(2, 3, 'BROLL.MP4')] }],
  audio: [{ index: 0, name: 'A1', clips: [clip(0, 4, 'A.MP4'), clip(4, 8, 'B.MP4'), clip(8, 12, 'C.MP4')] }] };

async function runPlan(steps, { after } = {}) {
  const host = [], was = US.host.call;
  let now = JSON.parse(JSON.stringify(INFO));
  US.host.call = async (fn, a) => {
    host.push([fn, a]);
    if (fn === 'editRead') return JSON.parse(JSON.stringify(now));
    if (fn === 'cloneSequence') return { id: 's2', name: 'Cut – Ask' };
    if (fn === 'editApply') { if (after) now = after(a, now) || now; return { done: a.targets.length, skipped: [], log: [] }; }
    return {};
  };
  try {
    const m = E.timelineModel(INFO);
    const p = E.checkPlan({ reply: '', done: true, steps }, m);
    await E.run(job, { model: m }, p.steps, { copy: true });
  } finally { US.host.call = was; }
  return host.filter(h => h[0] === 'editApply').map(h => h[1]);
}

test('a delete that leaves its gap stays one when another delete in the plan ripples', async () => {
  const applies = await runPlan([
    { op: 'remove', targetsJson: '{"tracks":["V2"]}', paramsJson: '{"ripple":false}', why: 'B-roll out, keep the gap' },
    { op: 'remove', targetsJson: '{"tracks":["A1"],"nameContains":"C.MP4"}', paramsJson: '{"ripple":true}', why: 'last answer out' }]);
  const rm = applies.filter(a => a.op === 'remove');
  assert.deepStrictEqual(rm.map(a => [!!a.params.ripple, a.targets.map(t => `${t.kind[0]}${t.track + 1}@${t.start}`).join(',')]), [[false, 'v2@2'], [true, 'a1@8']], 'gap-leaving first, then the ripple');
});

test('after a speed change that ripples V1, a later delete aims at where the last clip is now', async () => {
  // slowing A.MP4 to 50% makes it 8 s long, so B and C move 4 s later
  const after = (a, now) => {
    if (a.op !== 'speed') return null;
    const v1 = now.video[0].clips;
    v1[0].end = 8; v1[1].start = 8; v1[1].end = 12; v1[2].start = 12; v1[2].end = 16;
    return now;
  };
  const applies = await runPlan([
    { op: 'speed', targetsJson: '{"tracks":["V1"],"every":"first"}', paramsJson: '{"percent":50}', why: '' },
    { op: 'remove', targetsJson: '{"tracks":["V1"],"every":"last"}', paramsJson: '{"ripple":false}', why: '' }], { after });
  assert.deepStrictEqual(applies.map(a => a.op), ['speed', 'remove']);
  assert.deepStrictEqual(applies[1].targets.map(t => [t.start, t.end]), [[12, 16]], 'C.MP4 where it is after the speed change');
});

test('retarget: a whole clip stays whole; a piece of a clip moves with it; a clip no longer there is left as it was', () => {
  const prev = E.timelineModel(INFO), moved = JSON.parse(JSON.stringify(INFO));
  moved.video[0].clips[1].start = 5; moved.video[0].clips[1].end = 9;
  const next = E.timelineModel(moved);
  assert.deepStrictEqual(E.retarget(prev, next, { kind: 'video', track: 0, start: 4, end: 8 }), { kind: 'video', track: 0, start: 5, end: 9 });
  assert.deepStrictEqual(E.retarget(prev, next, { kind: 'video', track: 0, start: 5, end: 6 }), { kind: 'video', track: 0, start: 6, end: 7 });
  assert.deepStrictEqual(E.retarget(prev, next, { kind: 'video', track: 0, start: 30, end: 31 }), { kind: 'video', track: 0, start: 30, end: 31 });
});
