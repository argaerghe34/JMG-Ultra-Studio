// Ask › Edit: the timeline as text, which clips a query picks, the plan checked, run on a copy, and the result read
// back for the AI to check (stage 2). Then Resolve's side against the stand-in Resolve.
const assert = require('assert');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const US = load(['time', 'ui', 'app', 'js/tools/36-quickfx.js', 'js/tools/41-edit.js']);
const E = US.editAsk;
const job = { set() { return job; }, progress() {}, check() {}, log() {} };

const clip = (start, end, name, extra = {}) => Object.assign({ start, end, in: 0, out: end - start, name, path: '/m/' + name, itemId: 'it-' + name, disabled: false, effects: [], label: 3 }, extra);
const INFO = { id: 's1', name: 'Cut', fps: 25, duration: 30, markers: [{ start: 12, end: 12, name: 'Chapter 2', color: 6 }],
  video: [{ index: 0, name: 'V1', clips: [clip(0, 5, 'RUTH.MP4'), clip(5, 9, 'SAM.MP4'), clip(9, 15, 'RUTH.MP4', { effects: ['Lumetri Color'] }), clip(15, 30, 'DRONE.MP4', { label: 5 })] }, { index: 1, name: 'V2', clips: [clip(3, 6, 'BROLL.MP4')] }],
  audio: [{ index: 0, name: 'A1', clips: [clip(0, 5, 'RUTH.MP4'), clip(5, 9, 'SAM.MP4'), clip(9, 15, 'RUTH.MP4')] }, { index: 1, name: 'A2', clips: [clip(15, 30, 'Song.wav')] }] };
const HEARD = [{ start: 0.5, end: 4.5, speaker: 'Ruth', text: 'My grandmother baked every Friday.', lineId: 'a2' }, { start: 5.2, end: 8.8, speaker: 'Sam', text: 'She spoke four languages.', lineId: 'b1' }, { start: 9.5, end: 14, speaker: 'Ruth', text: 'We moved in 1962.', lineId: 'a5' }];

test('the timeline as text: video tracks top first, then audio; who speaks and what they say; lines and markers', () => {
  const m = E.timelineModel(INFO, HEARD);
  assert.deepStrictEqual(m.clips.map(c => c.id + ' ' + c.trackName + ' ' + c.name), ['c1 V2 BROLL.MP4', 'c2 V1 RUTH.MP4', 'c3 V1 SAM.MP4', 'c4 V1 RUTH.MP4', 'c5 V1 DRONE.MP4', 'c6 A1 RUTH.MP4', 'c7 A1 SAM.MP4', 'c8 A1 RUTH.MP4', 'c9 A2 Song.wav']);
  assert.deepStrictEqual([m.clips[1].speaker, m.clips[2].speaker, m.clips[4].speaker], ['Ruth', 'Sam', undefined]);
  const t = E.outline(m);
  assert.ok(/SEQUENCE “Cut”/.test(t) && /c4\tV1\t0:09.00–0:15.00\t6s\tRUTH.MP4\t3\tLumetri Color\tRuth: We moved in 1962\./.test(t), t);
  assert.ok(/MARKERS\n0:12.00\tcolour 6\tChapter 2/.test(t) && /l2\t0:05.20–0:08.80\tSam\tShe spoke four languages\./.test(t));
  assert.ok(!/\/m\//.test(t), 'no file paths sent – only names');
});

test('which clips: tracks, kinds, length, label, effects, speakers, words, where the speaker changes, the joins; lines; ids', () => {
  const m = E.timelineModel(INFO, HEARD), ids = q => E.select(m, q).map(x => x.id || x.line);
  assert.deepStrictEqual(ids({ tracks: ['V1'] }), ['c2', 'c3', 'c4', 'c5']);
  assert.deepStrictEqual(ids({ tracks: ['V1'], every: 'cuts' }), ['c3', 'c4', 'c5'], 'every join: all but the first');
  assert.deepStrictEqual(ids({ kind: 'video', speakerChange: true }), ['c3', 'c4']);
  assert.deepStrictEqual(ids({ speakers: ['ruth'], kind: 'video' }), ['c2', 'c1', 'c4'], 'B-roll over Ruth talking counts as Ruth');
  assert.deepStrictEqual(ids({ says: 'languages' }), ['c1', 'c7', 'c3']);
  assert.deepStrictEqual(ids({ minSeconds: 6, tracks: ['V1', 'A2'] }), ['c4', 'c9', 'c5'], 'in time order');
  assert.deepStrictEqual(ids({ label: 5 }), ['c5']);
  assert.deepStrictEqual(ids({ effect: 'lumetri' }), ['c4']);
  assert.deepStrictEqual(ids({ noEffect: 'lumetri', tracks: ['V1'], every: 'first' }), ['c2']);
  assert.deepStrictEqual(ids({ nameContains: 'drone' }), ['c5']);
  assert.deepStrictEqual(ids({ lines: true, speakers: ['Ruth'] }), ['l1', 'l3']);
  assert.deepStrictEqual(ids({ ids: ['c9', 'zz'] }), ['c9']);
  const items = E.itemsModel([{ id: 'p1', name: 'DJI_0001.MP4', kind: 'video', bin: 'Footage / Drone', duration: 40, label: 1 }, { id: 'p2', name: 'Song.wav', kind: 'audio', bin: 'Music', duration: 200 }], 'the whole project');
  assert.deepStrictEqual(E.select(items, { bin: 'drone' }).map(x => x.itemId), ['p1']);
  assert.deepStrictEqual(E.select(items, { kind: 'audio' }).map(x => x.name), ['Song.wav']);
});

test('the plan checked: unknown edits and empty picks left out (and said); cuts first, deletions last', () => {
  const m = E.timelineModel(INFO, HEARD);
  const p = E.checkPlan({ reply: 'Dissolves on the joins.', done: false, steps: [
    { op: 'remove', targetsJson: '{"nameContains":"drone"}', paramsJson: '{"ripple":true}', why: 'no drone' },
    { op: 'transition', targetsJson: '{"tracks":["V1"],"every":"cuts"}', paramsJson: '{"name":"Cross Dissolve","at":"start","frames":12}', why: 'smooth joins' },
    { op: 'teleport', targetsJson: '{}', paramsJson: '{}', why: '' },
    { op: 'enable', targetsJson: '{"nameContains":"nothing like this"}', paramsJson: '{"on":false}', why: '' },
    { op: 'label', targetsJson: '{"tracks":["V1"]}', paramsJson: '{"label":2}', why: 'green' },
    { op: 'razor', targetsJson: '{"lines":["l2"]}', paramsJson: '{}', why: 'cut around Sam' }] }, m);
  assert.deepStrictEqual(p.steps.map(s => [s.op, s.targets.length]), [['remove', 1], ['transition', 3], ['razor', 1]]);
  assert.deepStrictEqual(p.dropped, ['teleport: not something I can do here', 'Switch on/off: nothing matched', 'label: Premiere can’t colour clips on a timeline from a script – colour the clips in their bin instead (that colours every use of them)']);
  assert.deepStrictEqual(E.runOrder(p.steps).map(s => s.op), ['razor', 'transition', 'remove']);
  assert.strictEqual(E.describe(p.steps[1]), 'Cross Dissolve at the start (12 frames) · 3 clips on V1');
  assert.deepStrictEqual(E.clipTargets(m, { op: 'label', targets: [{ start: 5.2, end: 8.8, line: 'l2' }] }).map(t => t.id), ['c1', 'c3', 'c7'], 'a line stands for the clips under it');
  assert.ok(E.opsFor('timeline', true, '21.0').every(k => E.OPS[k].resolve) && !E.opsFor('timeline', true, '21.0').includes('transition'), 'Resolve: only what Resolve allows');
  assert.deepStrictEqual(['transition', 'speed', 'volume', 'effect', 'rename', 'zoom', 'text', 'razor'].filter(k => E.opsFor('timeline', true, '21.2.0.6').includes(k)), ['transition', 'speed', 'volume', 'effect', 'rename'], 'Resolve 21.2: transitions, speed, volume, effects and names too – never keyframes, text or cuts');
  assert.deepStrictEqual(['transition', 'effect', 'rename'].filter(k => E.opsFor('timeline', true, '21.1').includes(k)), ['transition', 'rename'], 'effects came with 21.1.2');
  assert.ok(E.opsFor('items', true, '19.0').includes('rename') && !E.opsFor('timeline', true, '19.0').includes('rename'), 'renaming bin clips works in any Resolve; timeline clips from 20.2');
  assert.ok(E.opsFor('items', false).includes('move') && !E.opsFor('items', false).includes('transition'));
  assert.ok(!E.opsFor('timeline', false).includes('label') && E.opsFor('items', false).includes('label') && E.opsFor('timeline', true).includes('label'), 'colour labels: in a bin everywhere; on a timeline only in Resolve');
});

test('plan → run on a copy (made once) → read back → the AI checks and plans what’s left; the outline is cached and sent once', async () => {
  const calls = [], host = [], was = { ai: US.ai, call: US.host.call, ctx: US.ctx, story: US.story };
  US.ctx = { sequence: { id: 's1', name: 'Cut' } };
  US.story = { timelineTranscript: async () => ({ result: { entries: HEARD } }), namesFor: () => new Map() };
  US.host.call = async (fn, a) => {
    host.push([fn, a]);
    if (fn === 'editRead') return JSON.parse(JSON.stringify(a.seqId === 's1' ? INFO : Object.assign({}, INFO, { id: a.seqId, name: 'Cut – Ask' })));
    if (fn === 'cloneSequence') return { id: 's2', name: 'Cut – Ask' };
    if (fn === 'editApply') return { done: a.targets.length, skipped: [], log: [] };
    return {};
  };
  const answers = [
    { reply: 'A dissolve on each join and a lower third for each speaker.', done: false, steps: [{ op: 'transition', targetsJson: '{"tracks":["V1"],"every":"cuts"}', paramsJson: '{"name":"Cross Dissolve","at":"start"}', why: '' }, { op: 'text', targetsJson: '{"lines":["l1","l2"]}', paramsJson: '{"text":"{speaker}","style":"lowerThird"}', why: '' }] },
    { reply: 'Also audio fades on A1.', done: false, steps: [{ op: 'transition', targetsJson: '{"tracks":["A1"],"every":"cuts"}', paramsJson: '{"name":"Constant Power","at":"start"}', why: '' }] }];
  US.ai = { available: () => true, label: () => 'Claude', json: async req => { calls.push(req); return answers[calls.length - 1]; } };
  try {
    const p1 = await E.plan(job, { request: 'dissolves on every cut and name the speakers', scope: { where: 'sequence' } });
    assert.strictEqual(calls[0].user[0].cache, '1h'); assert.ok(/SEQUENCE “Cut”/.test(calls[0].user[0].text));
    assert.ok(/The editor asks: “dissolves on every cut/.test(calls[0].user[1]));
    assert.deepStrictEqual(p1.plan.steps.map(s => s.op), ['transition', 'text'], JSON.stringify(p1.plan.dropped));
    const out = await E.run(job, p1.conv, p1.plan.steps, { copy: true });
    assert.deepStrictEqual(host.filter(h => h[0] === 'cloneSequence').length, 1);
    const applies = host.filter(h => h[0] === 'editApply');
    assert.ok(applies.every(h => h[1].seqId === 's2'), 'edits go to the copy');
    assert.deepStrictEqual(applies.filter(h => h[1].op === 'text').map(h => h[1].params.text), ['Ruth', 'Sam'], 'each text says its own speaker');
    assert.strictEqual(out.copyName, 'Cut – Ask');
    const c = await E.check(job, p1.conv, out);
    assert.strictEqual(calls[1].user[0].text, calls[0].user[0].text, 'the same cached outline');
    assert.strictEqual(calls[1].turns.length, 1);
    assert.ok(/RESULT of your plan \(run on the copy “Cut – Ask”\)/.test(calls[1].turns[0].user) && /The sequence now/.test(calls[1].turns[0].user));
    assert.deepStrictEqual(c.plan.steps.map(s => s.op), ['transition']);
    host.length = 0;
    await E.run(job, c.conv, c.plan.steps, { copy: true });
    assert.strictEqual(host.filter(h => h[0] === 'cloneSequence').length, 0, 'the second round edits the same copy');
    assert.ok(host.filter(h => h[0] === 'editApply').every(h => h[1].seqId === 's2'));
  } finally { Object.assign(US, { ai: was.ai, ctx: was.ctx, story: was.story }); US.host.call = was.call; }
});

test('project edits: labels, names and bins put back with Undo', async () => {
  const host = [], was = US.host.call;
  US.host.call = async (fn, a) => { host.push([fn, a]); return fn === 'setLabels' ? a.items.length : true; };
  try {
    const m = E.itemsModel([{ id: 'p1', name: 'A.MP4', kind: 'video', bin: 'Footage', label: 4 }, { id: 'p2', name: 'B.MP4', kind: 'video', bin: 'Footage', label: 2 }], 'the bin Footage');
    const p = E.checkPlan({ reply: '', done: true, steps: [{ op: 'label', targetsJson: '{}', paramsJson: '{"label":13}', why: '' }, { op: 'rename', targetsJson: '{}', paramsJson: '{"name":"Roam {n}"}', why: '' }, { op: 'move', targetsJson: '{"ids":["i2"]}', paramsJson: '{"bin":"Selects / Roaming"}', why: '' }] }, m);
    const out = await E.run(job, { model: m }, p.steps);
    assert.deepStrictEqual(host.filter(h => h[0] === 'renameItem').map(h => h[1].name), ['Roam 1', 'Roam 2']);
    assert.deepStrictEqual(host.find(h => h[0] === 'moveItems')[1], { ids: ['p2'], binPath: 'Selects/Roaming' });
    host.length = 0;
    await E.undoItems(out.undo);
    assert.deepStrictEqual(host.map(h => h[0]), ['moveItems', 'renameItem', 'renameItem', 'setLabels']);
    assert.deepStrictEqual(host[3][1].items, [{ id: 'p1', label: 4 }, { id: 'p2', label: 2 }]);
    assert.deepStrictEqual(host[0][1], { ids: ['p2'], binPath: 'Footage' });
  } finally { US.host.call = was; }
});

/* ---------- Resolve ---------- */
const Fake = require('./resolve-fake'), HOST = require('../../resolve/host');
test('Ask › Edit in Resolve: framing, opacity, colour, on/off, markers, delete; transitions and effects said to be Premiere only', async () => {
  const F = Fake.make({ legacy: true }), host = HOST.connect({ api: F.resolve });
  const run = async (n, a) => { const r = await host.run(n, a); if (!r.ok) throw new Error(`${n}: ${r.error.code} ${r.error.detail}`); return r.data; };
  const a = F.addMedia('/m/A.mp4', { frames: 2500 }), b = F.addMedia('/m/B.mp4', { frames: 2500 });
  const tl = F.addTimeline('Cut', [{ item: a, in: 0, out: 100 }, { item: b, in: 0, out: 50 }]), seqId = tl.GetUniqueId();
  const info = await run('editRead', { seqId });
  assert.deepStrictEqual(info.video[0].clips.map(c => [c.name, c.start, c.end, c.scale]), [['A.mp4', 0, 4, 100], ['B.mp4', 4, 6, 100]]);
  const v1 = start => ({ kind: 'video', track: 0, start });
  assert.strictEqual((await run('editApply', { seqId, op: 'motion', params: { scale: 110, x: 0.5, y: 0.5 }, targets: [v1(0)] })).done, 1);
  const it0 = tl.GetItemListInTrack('video', 1)[0];
  assert.deepStrictEqual([it0.GetProperty('ZoomX'), it0.GetProperty('ZoomY'), it0.GetProperty('Pan'), it0.GetProperty('Tilt')], [1.1, 1.1, 0, 0]);
  await run('editApply', { seqId, op: 'opacity', params: { value: 50 }, targets: [v1(4)] });
  await run('editApply', { seqId, op: 'label', params: { label: 7 }, targets: [v1(4)] });
  await run('editApply', { seqId, op: 'enable', params: { on: false }, targets: [v1(0)] });
  const it1 = tl.GetItemListInTrack('video', 1)[1];
  assert.deepStrictEqual([it1.GetProperty('Opacity'), it1.GetClipColor(), it0.GetClipEnabled()], [50, 'Orange', false]);
  assert.strictEqual((await run('editApply', { seqId, op: 'marker', params: { name: 'Look', color: 1 }, targets: [v1(4)] })).done, 1);
  // the stand-in is Resolve 20.3: no AddTransition on its clips, so a transition is refused plainly with nothing changed
  const no = await run('editApply', { seqId, op: 'transition', params: { name: 'Cross Dissolve' }, targets: [v1(0)] });
  assert.ok(no.unsupported && /Resolve 21\.1 or later lets add-ons make transitions/.test(no.why) && no.done === 0, no.why);
  const kf = await run('editApply', { seqId, op: 'zoom', params: { from: 100, to: 110 }, targets: [v1(0)] });
  assert.ok(kf.unsupported && /keyframed zooms/.test(kf.why));
  assert.strictEqual((await run('editApply', { seqId, op: 'remove', params: { ripple: false }, targets: [v1(4)] })).done, 1);
  assert.strictEqual(tl.GetItemListInTrack('video', 1).length, 1);
  assert.deepStrictEqual((await run('editSelection', { seqId })).map(x => [x.name, x.underPlayhead]), [['A.mp4', true]], 'Resolve has no timeline selection: the clip under the playhead');
});

test('cut around a line, then delete it: the delete takes the line’s piece; deletes go in one batch per kind (gaps, then ripple)', async () => {
  const host = [], was = US.host.call;
  US.host.call = async (fn, a) => { host.push([fn, a]); if (fn === 'cloneSequence') return { id: 'c9', name: 'Cut – Ask' }; if (fn === 'editApply') return { done: a.targets.length, skipped: [], log: [] }; return {}; };
  try {
    const m = E.timelineModel(INFO, HEARD);
    const p = E.checkPlan({ reply: '', done: false, steps: [
      { op: 'remove', targetsJson: '{"lines":["l2"]}', paramsJson: '{"ripple":true}', why: '' },
      { op: 'razor', targetsJson: '{"lines":["l2"]}', paramsJson: '{}', why: '' },
      { op: 'remove', targetsJson: '{"nameContains":"drone"}', paramsJson: '{"ripple":false}', why: '' }] }, m);
    await E.run(job, { model: m }, p.steps, { copy: true });
    const applies = host.filter(h => h[0] === 'editApply');
    assert.deepStrictEqual(applies.map(h => h[1].op), ['razor', 'remove', 'remove'], 'the cut first; the gap-leaving delete, then the ripple one');
    const gap = applies[1][1], del = applies[2][1];
    assert.ok(!gap.params.ripple && gap.targets.some(t => t.start === 15), 'the drone clip leaves its gap – another step’s ripple doesn’t change that');
    assert.ok(del.params.ripple, 'the rippling delete ripples');
    const v1 = del.targets.find(t => t.kind === 'video' && t.track === 0 && t.start >= 5 && t.start < 9);
    assert.strictEqual(v1.start, 5.2, 'Sam’s line, cut out of its clip, starts where the line starts');
  } finally { US.host.call = was; }
});

/* ---------- other sequences: a clip at the end of many, asking when it isn't sure ---------- */
const PROJECT = {
  bins: ['(Project root)', 'Graphics', 'Shorts', 'Shorts / Old', 'Long'],
  sequences: [{ id: 'q1', itemId: 'n1', name: 'Short 1', bin: 'Shorts', duration: 30, video: 1, audio: 2 }, { id: 'q2', itemId: 'n2', name: 'Short 2', bin: 'Shorts', duration: 42, video: 2, audio: 2 },
    { id: 'q3', itemId: 'n3', name: 'Old short', bin: 'Shorts / Old', duration: 20, video: 1, audio: 1 }, { id: 'q4', itemId: 'n4', name: 'Full film', bin: 'Long', duration: 900, video: 3, audio: 4 }],
  clips: [{ id: 'g1', name: 'Logo sting.mov', file: 'Logo sting.mov', bin: 'Graphics', kind: 'video' }, { id: 'g2', name: 'Logo still.png', file: 'Logo still.png', bin: 'Graphics', kind: 'still' }, { id: 'g3', name: 'Interview.MP4', file: 'Interview.MP4', bin: 'Long', kind: 'video' }],
  more: 0
};
const withProject = () => Object.assign(E.timelineModel(INFO, null), { project: E.projectModel(PROJECT) });
const append = (targets, params) => ({ reply: '', done: false, questions: [], steps: [{ op: 'append', targetsJson: JSON.stringify(targets), paramsJson: JSON.stringify(params), why: '' }] });

test('the project goes with every request: sequences s1… with their bin and tracks, clips p1…', () => {
  const t = E.outline(withProject());
  assert.ok(/SEQUENCE “Cut”/.test(t) && /SEQUENCES \(4\)/.test(t) && /s2\tShort 2\tShorts\t0:42.00\tV2 A2/.test(t) && /p1\tLogo sting.mov\tvideo\tGraphics/.test(t), t);
  assert.ok(E.opsFor('timeline').includes('append') && E.opsFor('items').includes('append') && E.opsFor('timeline', true).includes('append'), 'in any scope, and in Resolve');
  assert.ok(E.PLAN_SCHEMA.required.includes('questions'));
});

test('adding a clip to the end of sequences: one bin (not one that only contains the word), the clip, the track', () => {
  const m = withProject();
  const p = E.checkPlan(append({ bin: 'Shorts' }, { clip: 'logo sting', track: 'V2', audio: false }), m);
  assert.deepStrictEqual(p.questions, []);
  assert.deepStrictEqual(p.steps[0].targets.map(t => t.seqId), ['q1', 'q2'], '“Shorts / Old” isn’t the Shorts bin');
  assert.deepStrictEqual([p.steps[0].params.clipId, p.steps[0].params.v, p.steps[0].params.video, p.steps[0].params.audio], ['g1', 1, true, false]);
  assert.strictEqual(E.describe(p.steps[0]), 'Add “Logo sting.mov” at the end on V2, picture only · 2 sequences');
  const s = E.checkPlan(append({ sequences: ['s3', 's4'] }, { clip: 'p1', track: 'V3', audio: true }), m).steps[0];
  assert.deepStrictEqual([s.targets.map(t => t.name), s.params.a, E.describe(s)], [['Old short', 'Full film'], 2, 'Add “Logo sting.mov” at the end on V3 (sound on A3) · 2 sequences']);
  assert.strictEqual(E.checkPlan(append({ bin: 'Shorts' }, { clip: 'Logo still.png', track: 'V2' }), m).steps[0].params.audio, false, 'a still has no sound – no question about it');
});

test('not sure → questions, not a guess: which clip, which bin, which track, sound or not; the AI’s own questions too', () => {
  const m = withProject(), q = r => E.checkPlan(r, m).questions.map(x => x.kind);
  assert.deepStrictEqual(q(append({ bin: 'Shorts' }, { clip: 'logo', track: 'V2', audio: false })), ['clip'], 'two clips are called logo-something');
  assert.deepStrictEqual(E.checkPlan(append({ bin: 'Shorts' }, { clip: 'logo', track: 'V2' }), m).questions[0].options, ['Logo sting.mov', 'Logo still.png']);
  assert.deepStrictEqual(q(append({ bin: 'Exports' }, { clip: 'p1', track: 'V2', audio: false })), ['sequences']);
  assert.deepStrictEqual(q(append({ bin: 'Shorts' }, { clip: 'p1', audio: false })), ['track']);
  assert.deepStrictEqual(q(append({ bin: 'Shorts' }, { clip: 'p1', track: 'V2' })), ['choice'], 'a video clip: with its sound or not?');
  assert.deepStrictEqual(q(append({}, {})), ['clip', 'sequences', 'track']);
  const p = E.checkPlan({ reply: 'Which track?', done: true, steps: [], questions: [{ ask: 'Which track should the logo go on?', kind: 'track', options: [] }, { ask: 'Odd', kind: 'weird', options: [] }] }, m);
  assert.deepStrictEqual([p.questions.map(x => x.kind), p.done], [['track', 'text'], false], 'not done while asking; unknown kinds become a text answer');
});

test('runs in the sequences themselves (no copies), at the end on the track asked, back to the open sequence; taken out again exactly', async () => {
  const host = [], was = { call: US.host.call, ctx: US.ctx };
  US.ctx = { sequence: { id: 's1', name: 'Cut' } };
  US.host.call = async (fn, a) => {
    host.push([fn, a]);
    if (fn === 'itemsInfo') return [{ id: 'g1', rangeStart: 0, rangeEnd: 4, duration: 4 }];
    if (fn === 'placeClips') { const d = PROJECT.sequences.find(x => x.id === a.seqId).duration; return { placed: [{ start: d, end: d + 4 }], cursor: d + 4 }; }
    if (fn === 'editApply') return { done: a.targets.length, skipped: [] };
    return true;
  };
  try {
    const m = withProject(), p = E.checkPlan(append({ bin: 'Shorts' }, { clip: 'Logo sting.mov', track: 'V2', audio: false }), m);
    const out = await E.run(job, { model: m }, p.steps, { copy: true });
    assert.strictEqual(host.filter(h => h[0] === 'cloneSequence').length, 0, 'no copies');
    assert.deepStrictEqual(host.filter(h => h[0] === 'placeClips').map(h => [h[1].seqId, h[1].cursor, h[1].clips[0]]), [
      ['q1', undefined, { id: 'g1', in: 0, out: 4, v: 1, a: 0, video: true, audio: false }], ['q2', undefined, { id: 'g1', in: 0, out: 4, v: 1, a: 0, video: true, audio: false }]], 'at the end of each');
    assert.deepStrictEqual(host[host.length - 1], ['openSequence', { seqId: 's1' }], 'back to the sequence that was open');
    assert.strictEqual(out.summary, 'Added to 2 sequences');
    assert.deepStrictEqual(out.unplace.map(x => [x.seqId, x.start, x.end]), [['q1', 30, 34], ['q2', 42, 46]]);
    host.length = 0;
    assert.strictEqual(await E.unplace(out.unplace), 2);
    assert.deepStrictEqual(host.map(h => [h[1].seqId, h[1].op, h[1].params.ripple, h[1].targets]), [['q1', 'remove', false, [{ kind: 'video', track: 1, start: 30, end: 34 }]], ['q2', 'remove', false, [{ kind: 'video', track: 1, start: 42, end: 46 }]]]);
  } finally { US.host.call = was.call; US.ctx = was.ctx; }
});

test('Resolve: the project overview, and a clip laid at the end of a timeline on V2 (track made), then taken out', async () => {
  const F = Fake.make(), host = HOST.connect({ api: F.resolve });
  const run = async (n, a) => { const r = await host.run(n, a); if (!r.ok) throw new Error(`${n}: ${r.error.code} ${r.error.detail}`); return r.data; };
  const a = F.addMedia('/m/A.mp4', { frames: 2500 }), logo = F.addMedia('/m/Logo.mov', { frames: 100, bin: 'Graphics' });
  const tl = F.addTimeline('Short 1', [{ item: a, in: 0, out: 250 }]), seqId = tl.GetUniqueId();
  const pr = await run('editProject', {});
  assert.ok(pr.bins.includes('Graphics'));
  assert.deepStrictEqual(pr.sequences.map(x => [x.id, x.name, x.duration, x.video]), [[seqId, 'Short 1', 10, 1]]);
  assert.deepStrictEqual(pr.clips.map(x => [x.name, x.kind, x.bin]), [['A.mp4', 'video', '(Project root)'], ['Logo.mov', 'video', 'Graphics']]);
  const r = await run('placeClips', { seqId, clips: [{ id: logo.GetUniqueId(), in: 0, out: 4, v: 1, a: 1, video: true, audio: false }] });
  assert.deepStrictEqual(r.placed, [{ start: 10, end: 14 }]);
  assert.deepStrictEqual(tl.GetItemListInTrack('video', 2).map(i => i.GetName()), ['Logo.mov']);
  assert.strictEqual(tl.GetItemListInTrack('audio', 2).length, 0, 'picture only');
  assert.strictEqual((await run('editApply', { seqId, op: 'remove', params: { ripple: false }, targets: [{ kind: 'video', track: 1, start: 10, end: 14 }] })).done, 1);
  assert.strictEqual(tl.GetItemListInTrack('video', 2).length, 0);
});

test('any timeline edit in many sequences: a 2-second Dip to Black on the first V1 clip of every “All Songs” sequence, asked from a bin', async () => {
  const PR = { bins: ['Concerts', 'Concerts / Night 1', 'Concerts / Night 2'], more: 0, clips: [],
    sequences: [{ id: 'a1', name: 'All Songs', bin: 'Concerts / Night 1', duration: 60, video: 2, audio: 2 }, { id: 'a2', name: 'All Songs', bin: 'Concerts / Night 2', duration: 80, video: 1, audio: 2 }, { id: 'b1', name: 'Highlights', bin: 'Concerts', duration: 30, video: 1, audio: 1 }] };
  const seqInfo = id => ({ id, name: 'All Songs', fps: 25, duration: 60, markers: [], video: [{ index: 0, clips: [clip(0, 20, 'Song 1.MP4'), clip(20, 60, 'Song 2.MP4')] }, { index: 1, clips: [clip(5, 9, 'Logo.mov')] }], audio: [{ index: 0, clips: [clip(0, 60, 'Mix.wav')] }] });
  const host = [], calls = [], was = { ai: US.ai, call: US.host.call, ctx: US.ctx };
  US.ctx = { sequence: { id: 'b1', name: 'Highlights' } };
  US.host.call = async (fn, a) => {
    host.push([fn, a]);
    if (fn === 'binItems') return [{ id: 'n1', name: 'All Songs', kind: 'sequence', bin: 'Concerts / Night 1' }];
    if (fn === 'editProject') return PR;
    if (fn === 'editRead') return seqInfo(a.seqId);
    if (fn === 'editApply') return { done: a.targets.length, skipped: [] };
    return true;
  };
  const answers = [
    { reply: 'Which ones?', done: false, steps: [{ op: 'transition', sequencesJson: '{"nameContains":"All Song"}', targetsJson: '{}', paramsJson: '{}', why: '' }], questions: [] },
    { reply: 'A Dip to Black at the start of each.', done: false, questions: [], steps: [{ op: 'transition', sequencesJson: '{"nameContains":"All Songs"}', targetsJson: '{"tracks":["V1"],"every":"first","ids":["c9"]}', paramsJson: '{"name":"Dip to Black","at":"start","seconds":2}', why: '' }] }];
  US.ai = { available: () => true, label: () => 'Claude', json: async req => { calls.push(req); return answers[calls.length - 1]; } };
  try {
    const p0 = await E.plan(job, { request: 'dip to black', scope: { where: 'bin', binId: 'x', binName: 'Concerts' } });
    assert.ok(/EDITS FOR SEQUENCES/.test(calls[0].system[0].text) && /- transition:/.test(calls[0].system[0].text), 'timeline edits offered for other sequences, from a bin');
    assert.ok(p0.plan.steps[0].multi);
    const r = await E.plan(job, { request: 'a 2-second dip to black at the start of the first V1 clip in each All Songs sequence', scope: { where: 'bin', binId: 'x', binName: 'Concerts' }, conv: p0.conv });
    const st = r.plan.steps[0];
    assert.deepStrictEqual([st.op, st.multi, st.perSeq.map(x => x.seqId), st.targets.map(t => [t.seqId, t.name, t.start])], ['transition', true, ['a1', 'a2'], [['a1', 'Song 1.MP4', 0], ['a2', 'Song 1.MP4', 0]]], 'the first V1 clip in each – not the logo on V2, not Highlights; a stray c… id is ignored');
    assert.strictEqual(E.describe(st), 'Dip to Black at the start (2 s) · 2 clips in 2 sequences');
    assert.strictEqual(host.filter(h => h[0] === 'editRead').length, 2, 'each sequence read once in the conversation');
    host.length = 0;
    const out = await E.run(job, r.conv, r.plan.steps, { copy: true });
    assert.strictEqual(host.filter(h => h[0] === 'cloneSequence').length, 0, 'in the sequences themselves');
    assert.deepStrictEqual(host.filter(h => h[0] === 'editApply').map(h => [h[1].seqId, h[1].op, h[1].params, h[1].targets]), [
      ['a1', 'transition', { name: 'Dip to Black', at: 'start', seconds: 2 }, [{ kind: 'video', track: 0, start: 0, end: 20 }]],
      ['a2', 'transition', { name: 'Dip to Black', at: 'start', seconds: 2 }, [{ kind: 'video', track: 0, start: 0, end: 20 }]]]);
    assert.deepStrictEqual(host[host.length - 1], ['openSequence', { seqId: 'b1' }], 'back to the sequence that was open');
    assert.strictEqual(out.summary, '2 changes in 2 sequences');
    // a name that matches nothing: asked, not guessed
    const q = E.checkPlan({ reply: '', done: false, questions: [], steps: [{ op: 'transition', sequencesJson: '{"nameContains":"Encore"}', targetsJson: '{}', paramsJson: '{}', why: '' }] }, r.conv.model, r.conv.others);
    assert.deepStrictEqual([q.steps.length, q.questions.map(x => x.kind)], [0, ['sequences']]);
  } finally { Object.assign(US, { ai: was.ai, ctx: was.ctx }); US.host.call = was.call; }
});

test('a clip lined up with another in each sequence (its end at the end of “Contrast 1” on V3), on V5, with a 2-second Cross Dissolve at its start', async () => {
  const PR = { bins: ['All Songs'], more: 0, clips: [{ id: 'e1', name: 'Bishnat-Be-the-Light-end-screen-4K-animated-v2.mp4', file: 'Bishnat-Be-the-Light-end-screen-4K-animated-v2.mp4', bin: 'Graphics', kind: 'video' }],
    sequences: [{ id: 'a1', name: 'Song 1', bin: 'All Songs', duration: 200, video: 4, audio: 2 }, { id: 'a2', name: 'Song 2', bin: 'All Songs', duration: 150, video: 4, audio: 2 }, { id: 'a3', name: 'Song 3', bin: 'All Songs', duration: 90, video: 1, audio: 2 }] };
  const ends = { a1: 180, a2: 140 };
  const seqInfo = id => ({ id, name: id, fps: 25, duration: 200, markers: [], audio: [],
    video: [{ index: 0, clips: [clip(0, 190, 'Song.MP4')] }, { index: 1, clips: [] }, { index: 2, clips: ends[id] ? [clip(0, 60, 'Contrast 2'), clip(60, ends[id], 'Contrast 1')] : [] }] });
  const host = [], calls = [], was = { ai: US.ai, call: US.host.call, ctx: US.ctx };
  US.ctx = { sequence: null };
  US.host.call = async (fn, a) => {
    host.push([fn, a]);
    if (fn === 'binItems') return [{ id: 'n1', name: 'Song 1', kind: 'sequence', bin: 'All Songs' }];
    if (fn === 'editProject') return PR;
    if (fn === 'editRead') return seqInfo(a.seqId);
    if (fn === 'itemsInfo') return [{ id: 'e1', rangeStart: 0, rangeEnd: 12, duration: 12 }];
    if (fn === 'placeClips') { const c = a.clips[0]; return { placed: [{ start: c.at, end: c.at + (c.out - c.in) }] }; }
    if (fn === 'editApply') return { done: a.targets.length, skipped: [] };
    return true;
  };
  US.ai = { available: () => true, label: () => 'Claude', json: async req => { calls.push(req); return { reply: 'On V5 in each sequence, ending with Contrast 1, with a 2-second Cross Dissolve.', done: false, questions: [], steps: [{ op: 'append', sequencesJson: '', targetsJson: '{"bin":"All Songs"}', paramsJson: JSON.stringify({ clip: 'Bishnat-Be-the-Light-end-screen-4K-animated-v2.mp4', track: 'V5', audio: false, place: 'endAt', anchor: { tracks: ['V3'], nameContains: 'Contrast 1' }, anchorEdge: 'end', transition: { name: 'Cross Dissolve', at: 'start', seconds: 2 } }), why: '' }] }; } };
  try {
    const r = await E.plan(job, { request: 'end screen on V5…', scope: { where: 'bin', binId: 'x', binName: 'All Songs' } });
    assert.ok(/endAt/.test(calls[0].system[0].text), 'the AI is told it can line a clip up');
    assert.deepStrictEqual(r.plan.questions, []);
    const st = r.plan.steps[0];
    assert.deepStrictEqual(st.targets.map(t => [t.seqId, t.anchor.time, t.anchor.name, t.anchor.track]), [['a1', 180, 'Contrast 1', 'V3'], ['a2', 140, 'Contrast 1', 'V3']]);
    assert.ok(/Song 3/.test(r.plan.dropped.join(' ')), 'a sequence without Contrast 1 is left out and said: ' + r.plan.dropped.join(' | '));
    assert.strictEqual(E.describe(st), 'Add “Bishnat-Be-the-Light-end-screen-4K-animated-v2.mp4” ending where “Contrast 1” (V3) ends on V5, picture only, Cross Dissolve at its start (2 s) · 2 sequences');
    host.length = 0;
    const out = await E.run(job, r.conv, r.plan.steps, {});
    assert.deepStrictEqual(host.filter(h => h[0] === 'placeClips').map(h => [h[1].seqId, h[1].clips[0].at, h[1].clips[0].v, h[1].cursor]), [['a1', 168, 4, undefined], ['a2', 128, 4, undefined]], 'its end on Contrast 1’s end (12 s clip)');
    assert.deepStrictEqual(host.filter(h => h[0] === 'editApply').map(h => [h[1].seqId, h[1].op, h[1].params, h[1].targets]), [
      ['a1', 'transition', { name: 'Cross Dissolve', at: 'start', seconds: 2 }, [{ kind: 'video', track: 4, start: 168, end: 180 }]],
      ['a2', 'transition', { name: 'Cross Dissolve', at: 'start', seconds: 2 }, [{ kind: 'video', track: 4, start: 128, end: 140 }]]]);
    assert.deepStrictEqual(out.unplace.map(x => [x.seqId, x.start, x.end]), [['a1', 168, 180], ['a2', 128, 140]]);
  } finally { Object.assign(US, { ai: was.ai, ctx: was.ctx }); US.host.call = was.call; }
});
