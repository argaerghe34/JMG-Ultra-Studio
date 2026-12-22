// Shots from the editor's own project (US.ownShots): what a line is looked for with, which found moments are offered, the
// stretch used and where it goes, the project's list of clips, and the B-roll engine laying chosen shots with the rest
// around them. The screens (B-roll finder, Story's promo, Moments) are clicked through in ownshots-ui.js.
const assert = require('assert'), path = require('path');
const { load, test } = require('./harness');
const US = load(['js/tools/14-ownshots.js', 'js/tools/22-story-broll.js']);
const O = US.ownShots, B = US.broll;
const words = s => s.split(' ').filter(Boolean).length;
const hit = (p, start, end, alike, o) => Object.assign({ path: p, name: path.basename(p), start, end, alike, kind: 'looks', dur: 60 }, o);

test('what a line is looked for with: as it was said, without “um” and notes; nothing when nothing in it can be pictured', () => {
  assert.strictEqual(O.question('We had two cats, um, and they slept on the sofa. [laughs]'), 'We had two cats, and they slept on the sofa.');
  for (const t of ['And that changed everything for me, honestly.', 'It was the hardest decision I ever made.', 'I never told anyone that before.', 'Our values are integrity, respect and teamwork.', '', null, '…', '[music]', 'Um, uh.']) assert.strictEqual(O.question(t), '', String(t));
  assert.deepStrictEqual(O._pure.concrete('My grandmother’s bowl of green apples was on the table'.replace('’', "'")), ['grandmother', 'bowl', 'green', 'apples', 'table']);
});

test('a long line is cut to its part with the most to see; one with no commas too; other alphabets go as they are', () => {
  const q = O.question('I think what people don’t understand is that you just accept things, and so every Saturday my mum would put us on the big red bus into town, and that was, you know, the highlight of the week for us really.');
  assert.ok(/red bus into town/.test(q) && !/understand/.test(q) && words(q) <= O._pure.MOST, q);
  const run = O.question('well it was one of those things where you never really know what is going on with anybody at all until the horse is already standing in the kitchen eating apples from the bowl on the table and then');
  assert.ok(run && words(run) <= O._pure.MOST, run);
  assert.strictEqual(O.question('סבתא שלי אפתה לחם כל יום שישי.'), 'סבתא שלי אפתה לחם כל יום שישי');
});

test('offered: pictures only, never the interviews, nor what is used nearby, nor much less alike than the best', () => {
  const hits = [hit('/f/bus.mp4', 10, 14, 0.78), hit('/f/ruth.mp4', 0, 9, 0.77), hit('/f/bus.mp4', 40, 44, 0.76), hit('/f/town.mp4', 5, 8, 0.75), hit('/f/school.mp4', 5, 8, 0.71), hit('/f/horn.mp4', 5, 10, 0.9, { kind: 'sounds' })];
  const got = o => O.offer(hits, o).map(h => h.name + h.start);
  assert.deepStrictEqual(got({ exclude: ['/f/ruth.mp4'] }), ['bus.mp410', 'bus.mp440', 'town.mp45']);
  assert.deepStrictEqual(got({ exclude: ['/f/ruth.mp4'], used: [hit('/f/bus.mp4', 16, 20)] }), ['bus.mp440', 'town.mp45'], 'the same shot, five seconds on');
  assert.deepStrictEqual(O.offer([]), []);
  assert.strictEqual(O.offer(hits, { limit: 1 }).length, 1);
});

test('the stretch used stays inside the clip; the shot stays over its line', () => {
  assert.deepStrictEqual(O.piece(hit('/a', 10, 20), 4), { in: 13, out: 17 });
  assert.deepStrictEqual(O.piece(hit('/a', 0, 2), 4), { in: 0, out: 4 });
  assert.deepStrictEqual(O.piece(hit('/a', 58, 60), 4), { in: 56, out: 60 });
  assert.deepStrictEqual(O.piece(hit('/a', 0, 2, 0.8, { dur: 2 }), 4), { in: 0, out: 2 });
  for (const [a, b] of [[10, 11], [10, 13], [10, 30]]) { const o = O.over(a, b); assert.ok(o.at >= a && o.at + o.len <= b + 1e-9 && o.len <= 4 && o.len >= 1, JSON.stringify(o)); }
  assert.strictEqual(O.over(5, 5), null);
});

test('looking: one entry per file, no sound or pictures or Ultra Studio’s own clips, interviews left out; every way it can go has its sentence', async () => {
  const keep = [US.host, US.find, US.ctx, US.log], asked = []; let calls = 0;
  US.ctx = { project: { path: '/p/film.prproj' } }; US.log = () => {};
  US.host = { call: async fn => { calls++; assert.strictEqual(fn, 'storyClips'); return [{ id: 's', path: '/f/bus.mp4', name: 'sub', sub: true }, { id: 'b', path: '/f/bus.mp4', name: 'bus' }, { id: 'r', path: '/f/ruth.mov' }, { id: 'm', path: '/f/song.wav' }, { id: 'g', path: '/f/logo.PNG' }, { id: 'u', path: '/f/x.mp4', bin: 'JMG Ultra Studio/Story' }]; } };
  let answer = { state: 'found', clips: 1, hits: [hit('/f/bus.mp4', 1, 3, 0.8)] };
  US.find = { on: () => true, search: async (q, o) => { asked.push([q, o.paths, o.waitMs]); if (answer instanceof Error) throw answer; return answer; } };
  try {
    O.reset();
    const r = await O.look('a red bus', { exclude: ['/f/ruth.mov'] });
    assert.deepStrictEqual([r.state, r.ready, r.of, r.hits[0].id, asked[0][1]], ['found', 1, 1, 'b', ['/f/bus.mp4']]);
    assert.ok(asked[0][2] > 0, 'never without a time limit');
    assert.strictEqual(O.sentence(r), '1 of 1 clip ready');
    answer = { state: 'nothing', clips: 1, hits: [] }; assert.ok(/^Nothing close in your own footage \(1 of 2 clips ready\)/.test(O.sentence(await O.look('a lion'))));
    assert.strictEqual(calls, 1, 'the editor is asked for the list once');
    answer = { state: 'empty', clips: 0, hits: [] }; assert.ok(/None of your 2 clips is ready/.test(O.sentence(await O.look('a lion'))));
    answer = { state: 'late', clips: 0, hits: [] }; assert.ok(/still starting/.test(O.sentence(await O.look('a lion'))));
    answer = new Error('boom'); assert.strictEqual((await O.look('a lion')).state, 'failed');
    answer = Object.assign(new Error('stop'), { code: 'CANCELLED' }); await assert.rejects(O.look('a lion'), e => e.code === 'CANCELLED');
    const n = asked.length; assert.strictEqual((await O.look('  ')).state, 'blank'); US.find.on = () => false; assert.strictEqual((await O.look('bus')).state, 'off'); assert.strictEqual(asked.length, n, 'nothing asked');
  } finally { [US.host, US.find, US.ctx, US.log] = keep; O.reset(); }
});

test('laying them: chosen shots go in as picked, the bin covers the rest around them without the same footage; alone they need no bin', async () => {
  const keep = [US.host, US.refreshContext, US.bus]; const placed = [];
  const clip = (itemId, start, end) => ({ name: itemId, itemId, path: '/x/' + itemId, start, end, in: 0, out: end - start });
  const info = { id: 's', name: 'Cut', frame: 0.04, duration: 40, audio: [], video: [{ index: 0, name: 'V1', clips: [clip('r', 0, 10), clip('r', 10, 20), clip('r', 20, 40)] }] };
  US.refreshContext = async () => {}; US.bus = { emit() {} };
  US.host = { call: async (fn, a) => { if (fn === 'sequenceInfo') return info; if (fn === 'cloneSequence') return { id: 'copy', name: a.name }; if (fn === 'brollPlace') { placed.push(a); return { track: 1, placed: a.shots.length }; } if (fn === 'binList') return [{ id: 'c' }]; if (fn === 'itemsInfo') return [{ id: 'c', kind: 'video', path: '/f/bus.mp4', name: 'bus', duration: 8 }]; return {}; } };
  const job = { set() { return job; }, progress() { return job; }, check() {}, range() {} };
  const chosen = [{ clipId: 'k', name: 'bus', path: '/f/bus.mp4', in: 1, out: 4, at: 9 }];
  try {
    let r = await B.cover(job, { seqId: 's', chosen, onlyChosen: true });
    assert.deepStrictEqual([placed[0].seqId, placed[0].shots, placed[0].keepSound], ['copy', [{ id: 'k', in: 1, out: 4, at: 9 }], false], 'on a copy, picture only, nothing else');
    r = await B.cover(job, { seqId: 's', binId: 'b', mode: 'cuts', useSelects: false, chosen });
    assert.deepStrictEqual(r.shots.map(s => [s.clipId, s.at]), [['k', 9], ['c', 19]], 'the cut at 10 is covered already');
    assert.ok(r.shots[1].in >= 4, 'not the seconds the chosen shot uses');
    info.video[0].clips = [clip('r', 0, 20)]; info.duration = 20;
    await assert.rejects(B.cover(job, { seqId: 's', binId: 'b', mode: 'cuts', useSelects: false, chosen }), e => e.code === 'NOTHING_FOUND', 'the promo then tries every few seconds');
  } finally { [US.host, US.refreshContext, US.bus] = keep; }
});

test('on the real screens (jsdom): the finder’s own footage beside the web search, Story’s shots for each line, and what listening would add to Moments', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'ownshots-ui.js')], { encoding: 'utf8', timeout: 55000 });
  let o; try { o = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch (e) { throw new Error('ownshots-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  assert.deepStrictEqual(o, { problems: [], errors: [] });
});
