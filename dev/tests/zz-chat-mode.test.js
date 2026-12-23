// Ask – when it stops (23 Dec 2026: “the plan should still be presented … but it should work through it autonomously”).
// “Ask only when it matters”, how it starts: reading, new things, copies, markers and the tidying of clips in bins run by
// themselves; the editor's own timelines, files and stills leaving stop first, and so does everything risky. A plan of
// three steps in “Ask before changes” is approved once, at its first change – reading never waits. The plan on the
// screen ticks itself off. And every panel tool that changes something has been put on one side or the other on purpose.
const assert = require('assert'), path = require('path'), cp = require('child_process');
const { load, test, ROOT } = require('./harness');
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
global.addEventListener = global.addEventListener || (() => {});
const US = load(['time', 'audio', 'dsp', 'transcript', 'ui', 'app', 'ai', 'js/tools/11-audio-kit.js', 'js/tools/22-story-glossary.js', 'js/tools/22-story-board.js', 'js/tools/22-story-export.js', 'js/tools/22-story-timeline.js', 'js/tools/22-story-narrative.js', 'js/tools/22-story-moments.js', 'js/tools/22-story-ai.js', 'js/tools/22-story-context.js', 'js/tools/22-story-ask.js', 'js/tools/22-story-voices.js', 'js/tools/22-story.js', 'js/tools/40-assistant-chat.js', 'js/tools/40-assistant-agent.js', 'js/tools/41-edit.js']);
const C = US.chat; C._tick = 2;

test('Ask only when it matters: the first choice, and what it lets run by itself', () => {
  assert.strictEqual(C.MODES[0].id, 'smart');
  const grid = (m, a) => ['read', 'ai', 'new', 'tidy', 'own', 'out', 'sees'].map(r => (C.asksFirst(r, m, a) ? r : '')).filter(Boolean).join();
  assert.strictEqual(grid('smart'), 'own,out,sees');
  assert.strictEqual(grid('ask'), 'new,tidy,own,out,sees', 'as before: everything that changes something');
  assert.strictEqual(grid('own'), 'tidy,own,out,sees', 'as before: their own clips and sequences');
  assert.strictEqual(grid('never'), ''); assert.strictEqual(grid('smart', true), 'sees');
});

test('every panel tool that changes something is placed on purpose: what makes something new runs by itself, what changes the open timeline asks', () => {
  const fs = require('fs'), src = fs.readdirSync(path.join(ROOT, 'js', 'tools')).filter(f => /\.js$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, 'js', 'tools', f), 'utf8')).join('\n');
  const ids = [...new Set((src.match(/\bid: '[a-z]+\.[a-zA-Z]+'/g) || []).map(x => x.slice(5, -1)))];
  const risk = id => C.riskOf('action', { id }, { action: { changes: true } });
  const YOURS = ['story.englishSubtitles', 'story.captions', 'safezones.add', 'safezones.letterbox', 'safezones.hide', 'colour.match', 'colour.grade', 'colour.log', 'markers.clean', 'recipes.run', 'edit.ask', 'mvfx.add', 'mvfx.names', 'mvfx.markers'];
  for (const id of YOURS) { assert.ok(ids.includes(id), 'still a tool: ' + id); assert.strictEqual(risk(id), 'own', id); }
  for (const id of ['silence.cut', 'story.build', 'story.promo', 'cameras.cut', 'markers.add', 'beats.markers', 'sound.duck']) { assert.ok(ids.includes(id), id); assert.strictEqual(risk(id), 'new', id); }
  assert.strictEqual(C.riskOf('action', { id: 'mvfx.add' }, { action: { changes: true, onCopy: true } }), 'new', 'run on a copy');
  assert.strictEqual(risk('binexport.run'), 'out', 'copies files');
  assert.strictEqual(risk('some.newtool'), 'own', 'a tool nobody has placed yet asks');
  assert.strictEqual(C.riskOf('action', { id: 'check.run' }, { action: { changes: false } }), 'read');
  // the panel's whole list, as it loads: nothing that changes something is on neither list
  const out = cp.spawnSync(process.execPath, ['-e', `const { US } = require(${JSON.stringify(path.join(__dirname, 'panel-dom.js'))}); process.stdout.write('\\n@' + JSON.stringify(US.actions.list().filter(a => a.changes).map(a => [a.id, US.chat.riskOf('action', { id: a.id }, { action: a })]))); process.exit(0);`], { encoding: 'utf8', timeout: 60000 }).stdout;
  const all = JSON.parse(out.slice(out.lastIndexOf('\n@') + 2)); assert.ok(all.length > 25, String(all.length));
  assert.deepStrictEqual(all.filter(([id, r]) => r === 'own' && !YOURS.includes(id)), [], 'a new tool that changes something: add it to MAKES_NEW (40-assistant-chat.js) or to YOURS here');
});

/* ---------- conversations with a scripted AI ---------- */
const clip = (start, end, name) => ({ start, end, in: 0, out: end - start, name, path: '/m/' + name, itemId: 'it-' + name, disabled: false, effects: [], label: 3 });
function setup(answers) {
  const host = [], ai = [], was = { call: US.host.call, ai: US.ai, ctx: US.ctx, refresh: US.refreshContext, toast: US.ui.toast }, names = { mine: 'My cut' };
  let open = { id: 'mine', name: 'My cut' };
  US.ctx = { project: { name: 'Bakery film', path: '/tmp/none-mode.prproj' }, sequence: open, selection: 0 };
  US.refreshContext = async () => { US.ctx = Object.assign({}, US.ctx, { sequence: open }); }; US.ui.toast = () => {};
  US.host.call = async (fn, a = {}) => {
    host.push([fn, a]);
    if (fn === 'editRead' || fn === 'sequenceInfo') return { id: a.seqId, name: names[a.seqId], fps: 25, duration: 14, markers: [], video: [{ index: 0, clips: [clip(0, 6, 'RUTH.MP4'), clip(6, 14, 'SAM.MP4')] }], audio: [{ index: 0, clips: [clip(0, 6, 'RUTH.MP4'), clip(6, 14, 'SAM.MP4')] }] };
    if (fn === 'editProject') return { bins: ['Interviews'], sequences: Object.keys(names).map(id => ({ id, name: names[id], bin: '', duration: 14, video: 1, audio: 1 })), clips: [{ id: 'it-RUTH.MP4', name: 'RUTH.MP4', bin: 'Interviews', kind: 'video' }] };
    if (fn === 'cloneSequence') { const id = 'copy' + host.filter(x => x[0] === 'cloneSequence').length; names[id] = a.name; return { id, name: a.name }; }
    if (fn === 'listSequences') return Object.keys(names).map(id => ({ id, name: names[id] }));
    if (fn === 'openSequence') { if (!names[a.seqId]) throw new Error('No such sequence'); open = { id: a.seqId, name: names[a.seqId] }; return true; }
    if (fn === 'editApply') return { done: a.targets.length, skipped: [], log: [] };
    return /^(list|bin|ask)/.test(fn) ? [] : {};
  };
  const list = answers.slice();
  US.ai = Object.assign({}, was.ai, { available: () => true, label: () => 'Claude', provider: () => 'claude', fmtUSD: x => '$' + x, json: async r => { ai.push(JSON.parse(JSON.stringify(Object.assign({}, r, { onUsage: undefined })))); if (!list.length) throw new Error('no more scripted answers'); return list.shift(); } });
  return { host, ai, names, click(id, name) { names[id] = name; open = { id, name }; }, did: fn => host.filter(x => x[0] === fn).length, restore() { US.host.call = was.call; US.ai = was.ai; US.ctx = was.ctx; US.refreshContext = was.refresh; US.ui.toast = was.toast; } };
}
const T = (tool, args = {}, doing = 0, extra = {}) => Object.assign({ say: '', understood: '', plan: [], doing, tool, argsJson: JSON.stringify(args) }, extra);
const hooks = (log, o = {}) => ({ event: it => log.push(it.k), plan: it => log.push(`${it.now}/${it.plan.length} ${it.state}`), approve: async c => { log.push('CARD ' + c.risk); return o.approve || { ok: true }; }, warn: async () => { log.push('WARN'); return o.warn || 'continue'; }, planApprove: async p => { log.push('PLAN? ' + p.plan.length); return o.plan || { ok: true }; }, choose: async () => { log.push('QUESTION'); return 'Yes'; } });
const asked = log => log.filter(x => /^(CARD|WARN|PLAN|QUESTION)/.test(x)), PLAN = { understood: 'Dissolves.', plan: ['Read it', 'Add the dissolves', 'Check them'] };
const DISSOLVE = { where: 'sequence', steps: [{ op: 'transition', targets: { tracks: ['V1'], every: 'cuts' }, params: { name: 'Cross Dissolve', at: 'start' } }] };

test('a plan on a copy: shown, worked through with nothing asked, and ticked off line by line', async () => {
  const x = setup([T('timeline', {}, 1, PLAN), T('edit', DISSOLVE, 2), T('timeline', {}, 3), T('finish', { reply: 'Done.' }, 3)]);
  try {
    const log = [], chat = C.newChat(); await C.send(chat, 'dissolves on every cut', hooks(log), { mode: 'smart' });
    assert.deepStrictEqual(asked(log), []);
    assert.ok(log.indexOf('plan') >= 0 && log.indexOf('plan') < log.indexOf('step'), 'the plan is on the screen before the first step');
    assert.deepStrictEqual(log.filter(l => /^\d/.test(l)), ['1/3 live', '2/3 live', '3/3 live', '3/3 done']);
    assert.strictEqual(x.did('cloneSequence'), 1, 'on a copy'); assert.ok(x.host.filter(h => h[0] === 'editApply').every(h => h[1].seqId === 'copy1'));
    assert.ok(x.ai[0].schema.required.includes('doing') && /"doing"/.test(x.ai[0].system[0].text) && /could reasonably be read in two ways/.test(x.ai[0].system[0].text));
    assert.ok(/PERMISSION: work through your plan by yourself/.test(x.ai[0].user[0].text));
    const p = C.fromStored(C.toStored(chat)).items.find(i => i.k === 'plan'); assert.deepStrictEqual([p.now, p.state], [3, 'done'], 'kept with the chat');
  } finally { x.restore(); }
});

test('it still stops: the sequence itself, a tool that changes the open timeline, deleting clips of the project; a question when it isn’t sure', async () => {
  const run = async (step, o) => { const x = setup([T(...step), T('finish', { reply: 'ok' })]); const log = []; try { await C.send(C.newChat(), 'do it', hooks(log, o), { mode: 'smart' }); return { asked: asked(log), x }; } finally { x.restore(); } };
  let r = await run(['edit', Object.assign({ inPlace: true }, DISSOLVE)]); assert.deepStrictEqual(r.asked, ['WARN'], 'the sequence itself');
  r = await run(['edit', Object.assign({ inPlace: true }, DISSOLVE)], { warn: 'change' }); assert.strictEqual(r.x.did('editApply'), 0, 'and nothing runs when they change course');
  r = await run(['edit', { where: 'project', steps: [{ op: 'label', targets: { nameContains: 'RUTH' }, params: { label: 5 } }] }]); assert.deepStrictEqual(r.asked, [], 'a label on a clip: just done');
  r = await run(['edit', Object.assign({ inPlace: true }, DISSOLVE), 1, PLAN]); assert.deepStrictEqual(r.asked, ['WARN'], 'with a plan of three steps too: one stop, for the step that matters (seen with a real AI, 23 Dec 2026: the plan was asked about as well)');
  r = await run(['ask', { question: 'Picture only?', options: ['Yes', 'No'] }]); assert.deepStrictEqual(r.asked, ['QUESTION']);
  const was = US.actions.get('story.captions'); let ran = 0;
  US.actions.register({ id: 'story.captions', tool: 'story', title: 'Captions', describe: 'Adds captions to the open sequence.', changes: true, params: {}, run: async () => { ran++; return { summary: 'Added' }; } });
  try {
    r = await run(['action', { id: 'story.captions' }], { approve: { ok: false } }); assert.deepStrictEqual([r.asked, ran], [['CARD own'], 0], 'their own timeline: asked, and not run when skipped');
    // on a copy this chat made, the same tool is free to run
    const x = setup([T('edit', DISSOLVE), T('action', { id: 'story.captions' }), T('finish', { reply: 'ok' })]), log = [];
    try { await C.send(C.newChat(), 'dissolves, then captions', hooks(log), { mode: 'smart' }); assert.deepStrictEqual([asked(log), ran], [[], 1]); } finally { x.restore(); }
  } finally { if (was) US.actions.register(was); }
});

test('Ask before changes: reading never waits; the plan is approved once, when its first change comes up; turned down, nothing is changed', async () => {
  const steps = () => [T('timeline', {}, 1, PLAN), T('edit', DISSOLVE, 2), T('version', { name: 'v1' }, 3), T('finish', { reply: 'Done.' }, 3)];
  let x = setup(steps());
  try { const log = []; await C.send(C.newChat(), 'dissolves', hooks(log), { mode: 'ask' }); assert.deepStrictEqual(asked(log), ['PLAN? 3']); assert.ok(log.indexOf('PLAN? 3') > log.indexOf('step'), 'after it has read the sequence'); } finally { x.restore(); }
  x = setup([T('timeline', {}, 1, PLAN), T('project', {}, 2), T('finish', { reply: 'It is 14 s.' }, 3)]);
  try { const log = []; await C.send(C.newChat(), 'how long is it?', hooks(log), { mode: 'ask' }); assert.deepStrictEqual(asked(log), [], 'only reading: nothing to approve'); } finally { x.restore(); }
  x = setup([T('edit', DISSOLVE, 1, PLAN), T('finish', { reply: 'What instead?' })]);
  try { const log = []; await C.send(C.newChat(), 'dissolves', hooks(log, { plan: { note: 'only the first cut' } }), { mode: 'ask' }); assert.strictEqual(x.did('cloneSequence') + x.did('editApply'), 0); assert.ok(/nothing in it ran\. Instead they say: “only the first cut”/.test(x.ai[1].turns[0].user)); } finally { x.restore(); }
});

test('the plan’s last look: something left over, stopped, or a newer plan', async () => {
  const last = async (answers, during) => { const x = setup(answers), log = [], chat = C.newChat(); try { const h = hooks(log); if (during) h.plan = it => { log.push(`${it.now}/${it.plan.length} ${it.state}`); during(chat, it); }; await C.send(chat, 'go', h, { mode: 'smart' }); return chat.items.filter(i => i.k === 'plan').map(i => `${i.now}/${i.plan.length} ${i.state}`); } finally { x.restore(); } };
  assert.deepStrictEqual(await last([T('timeline', {}, 1, PLAN), T('finish', { reply: 'Some.', notDone: ['The dissolves'] }, 2)]), ['1/3 part']);
  assert.deepStrictEqual(await last([T('timeline', {}, 1, PLAN), T('timeline', {}, 2)], (c, it) => { if (it.now === 2) C.stop(c); }), ['2/3 stopped']);
  assert.deepStrictEqual(await last([T('timeline', {}, 1, PLAN), T('project', {}, 1, { plan: ['Just look'] }), T('finish', { reply: 'ok' }, 1)]), ['1/3 changed', '1/1 done']);
});

/* ---------- found by reading the code before 1.3.55 (23 Dec 2026): ways round the stops ---------- */
/** Panel tools stood in for the time of a test: {id: {changes…, run}}. */
async function withTools(tools, fn) {
  const was = Object.keys(tools).map(id => [id, US.actions.get(id)]);
  for (const [id, t] of Object.entries(tools)) US.actions.register(Object.assign({ id, tool: 'zz', title: id, describe: id, changes: true, params: {} }, t));
  try { return await fn(); } finally { for (const [, a] of was) if (a) US.actions.register(a); }
}
const go = async (answers, { mode = 'smart', chat = C.newChat(), before = null, opts = {}, o = {} } = {}) => { const x = setup(answers), log = []; if (before) before(x); try { await C.send(chat, 'go', hooks(log, o), Object.assign({ mode }, opts)); return { x, log, chat, asked: asked(log), plans: log.filter(l => /^\d/.test(l)) }; } finally { x.restore(); } };

test('a saved recipe is as risky as what is in it: one that exports stops first, also when Ask is working on its own copy', async () => {
  const was = US.recipes; let ran = 0;
  US.recipes = { find: n => (n === 'Out' ? { name: 'Out', steps: [{ action: 'check.run' }, { action: 'deliver.pack' }] } : n === 'Look' ? { name: 'Look', steps: [{ action: 'check.run' }] } : n === 'Titles' ? { name: 'Titles', steps: [{ action: 'mvfx.add' }] } : null) };
  try {
    await withTools({ 'check.run': { changes: false, run: async () => ({ summary: 'ok' }) }, 'deliver.pack': { run: async () => ({ summary: 'ok' }) }, 'mvfx.add': { onCopy: true, run: async () => ({ summary: 'ok' }) }, 'recipes.run': { params: { name: { type: 'string', default: '' } }, run: async () => { ran++; return { summary: 'Recipe done' }; } } }, async () => {
      const risk = name => C.riskOf('action', { id: 'recipes.run', params: { name } }, { action: { changes: true } });
      assert.deepStrictEqual([risk('Out'), risk('Look'), risk('Titles'), risk('nobody knows')], ['out', 'read', 'own', 'own'], 'a tool Ask would run on a copy isn’t, inside a recipe');
      assert.ok(C.dangerOf('action', { id: 'recipes.run', params: { name: 'Out' } }, { action: {} }).reasons.map(r => r.id).join().includes('heavy'));
      for (const mode of ['smart', 'own', 'never']) { ran = 0; const r = await go([T('edit', DISSOLVE), T('action', { id: 'recipes.run', params: { name: 'Out' } }), T('finish', { reply: 'ok' })], { mode, o: { warn: 'change' } }); assert.deepStrictEqual([r.asked, ran], [['WARN'], 0], mode); }
    });
  } finally { US.recipes = was; }
});

test('a timeline the editor clicks on while a tool runs stays theirs: the next change goes on a copy', async () => {
  for (const changes of [false, true]) await withTools({ 'markers.add': { changes, run: async () => { cur.click('theirs', 'Client cut'); return { summary: 'ok' }; } } }, async () => {
    const r = await go([T('action', { id: 'markers.add' }), T('edit', DISSOLVE), T('finish', { reply: 'ok' })], { before: x => { cur = x; x.names.theirs = 'Client cut'; } });
    assert.deepStrictEqual(r.asked, []); assert.ok(r.x.did('editApply') > 0 && r.x.host.filter(h => h[0] === 'editApply').every(h => /^copy/.test(h[1].seqId)), 'never on theirs');
  });
  // what the tool itself made is Ask's, as before
  await withTools({ 'silence.cut': { run: async () => { cur.click('fresh', 'My cut – tight'); return { summary: 'ok' }; } } }, async () => {
    const r = await go([T('action', { id: 'silence.cut' }), T('edit', DISSOLVE), T('finish', { reply: 'ok' })], { before: x => { cur = x; } });
    assert.ok(r.x.host.filter(h => h[0] === 'editApply').every(h => h[1].seqId === 'fresh') && r.x.did('cloneSequence') === 0);
  });
});
let cur = null;

test('Ask’s copy was deleted by hand: a tool that changes the open timeline asks again, and one that works on a copy makes a new one', async () => {
  let on = [];
  await withTools({ 'safezones.add': { run: async () => { on.push(US.ctx.sequence.id); return { summary: 'ok' }; } }, 'mvfx.add': { onCopy: true, run: async () => { on.push(US.ctx.sequence.id); return { summary: 'ok' }; } } }, async () => {
    const work = () => Object.assign(C.newChat(), { work: { seqId: 'gone', name: 'My cut – Ask', ours: true } });
    let r = await go([T('action', { id: 'safezones.add' }), T('finish', { reply: 'ok' })], { chat: work(), o: { approve: { ok: false } } });
    assert.deepStrictEqual([r.asked, on], [['CARD own'], []]);
    r = await go([T('action', { id: 'mvfx.add' }), T('finish', { reply: 'ok' })], { chat: work() });
    assert.deepStrictEqual([r.asked, on], [[], ['copy1']]);
  });
});

test('a step that was turned down or failed doesn’t end as “All done” – unless another way worked', async () => {
  let fail = true;
  await withTools({ 'safezones.add': { run: async () => ({ summary: 'ok' }) }, 'markers.add': { run: async () => { if (fail) { fail = false; throw new Error('no'); } return { summary: 'ok' }; } } }, async () => {
    const end = async (answers, x) => (await go(answers, x)).plans.pop();
    assert.strictEqual(await end([T('action', { id: 'safezones.add' }, 2, PLAN), T('finish', { reply: 'ok' }, 3)], { o: { approve: { ok: false } } }), '2/3 part');
    assert.strictEqual(await end([T('edit', DISSOLVE, 1, PLAN), T('finish', { reply: 'ok' }, 3)], { mode: 'ask', o: { plan: {} } }), '1/3 part');
    assert.strictEqual(await end([T('action', { id: 'markers.add' }, 2, PLAN), T('finish', { reply: 'ok' }, 3)]), '2/3 part');
    fail = true; assert.strictEqual(await end([T('action', { id: 'markers.add' }, 2, PLAN), T('action', { id: 'markers.add' }, 2), T('finish', { reply: 'ok' }, 3)]), '3/3 done');
  });
});

test('a yes covers the plan that was shown: other steps are asked about, the same ones aren’t; and it says when something has changed already', async () => {
  let ran = 0; const said = [];
  await withTools({ 'safezones.add': { run: async () => { ran++; return { summary: 'ok' }; } } }, async () => {
    const guides = plan => [T('edit', DISSOLVE, 2, PLAN), T('action', { id: 'safezones.add' }, 1, { plan }), T('finish', { reply: 'ok' })];
    const theirs = x => { x.names.theirs = 'Client cut'; };
    let r = await go(guides(['Add the dissolves', 'Check them']), { mode: 'ask', before: theirs }); assert.deepStrictEqual(r.asked, ['PLAN? 3'], 'what is left of the same plan');
    r = await go(guides(['Put guides on the original', 'Check them']), { mode: 'ask', before: theirs }); assert.deepStrictEqual(r.asked, ['PLAN? 3', 'CARD new'], 'a different one');
    const x = setup([T('edit', DISSOLVE, 1, { plan: ['Dissolves'] }), T('version', { name: 'v' }, 1, PLAN), T('finish', { reply: 'ok' })]), h = hooks([]); h.planApprove = async p => { said.push(p.changed); return { ok: true }; };
    try { await C.send(C.newChat(), 'go', h, { mode: 'ask' }); } finally { x.restore(); }
    assert.deepStrictEqual(said, [true]);
  });
  assert.ok(ran >= 2);
});

test('footage for the cloud: never while Ask works on its own; and a changed choice of how often to ask is told to the AI', async () => {
  let ran = 0;
  await withTools({ 'understand.run': { changes: false, cloudNow: () => true, run: async () => { ran++; return { summary: 'ok' }; } } }, async () => {
    const r = await go([T('action', { id: 'understand.run' }), T('finish', { reply: 'ok' })], { opts: { unattended: true } });
    assert.strictEqual(ran, 0); assert.ok(r.chat.items.some(i => i.k === 'paused'), 'it waits for the editor');
  });
  const src = f => require('fs').readFileSync(path.join(ROOT, 'js', 'tools', f), 'utf8');
  for (const [f, id] of [['99-understand.js', 'understand.run'], ['22-story-delivery.js', 'delivery.run']]) { const s = src(f), i = s.indexOf(`id: '${id}'`); assert.ok(i > 0 && /cloudNow:/.test(s.slice(i, i + 300)) && /job\.alone/.test(s) && /await confirmCloud\(\)/.test(s), id); }
  const chat = C.newChat(); await go([T('finish', { reply: 'ok' })], { chat, mode: 'ask' });
  const told = async mode => { const r = await go([T('finish', { reply: 'ok' })], { chat, mode }); return /PERMISSION: work through/.test(r.x.ai[0].turns.slice(-1)[0].user); };
  assert.deepStrictEqual([await told('smart'), await told('smart')], [true, false], 'once');
});

test('on the screen (jsdom): the menu starts on “Ask only when it matters”, a saved choice is kept, and the plan ticks itself off', () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'ask-plan-ui.js')], { encoding: 'utf8', timeout: 60000 });
  let o; try { o = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch (e) { throw new Error('ask-plan-ui.js gave no result:\n' + (r.stdout || '').slice(-800) + (r.stderr || '').slice(-1200)); }
  assert.deepStrictEqual(o.errors, []);
  assert.deepStrictEqual([o.first, o.kept, o.odd], ['smart', 'ask', 'smart']);
  assert.deepStrictEqual(o.during, { marks: ['done', 'now', 'todo'], says: 'Step 2 of 3', heard: 'Done: Read it' });
  assert.deepStrictEqual(o.after, { marks: ['done', 'done', 'done'], says: 'All done' });
  assert.deepStrictEqual(o.stopped, ['done', 'stopped', 'todo']); assert.deepStrictEqual(o.old, ['', '']);
});
