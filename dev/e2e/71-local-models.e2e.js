// The models on this computer, in the real editor: LFM3-VL looks, d1-Omni makes quick checks, EmbeddingGemma 2 finds
// shots – on the test clips, through the panel's own ways of taking stills and sound. Uses copies of the models from the
// folder in the setting dev.modelsFrom (one folder per model, named <id>-v<version>, and helper-<version>); without it,
// what is downloaded in Settings is used, and a job with no model is skipped and said so. Nothing is downloaded or sent.
const U = US.understand, M = US.models, D = US.find, fs = require('fs');
T.assert(U && M && D && US.ai.helper && US.selectsLook, 'the engines are loaded');
const K = ['modelsDir', 'visionModel', 'decideModel', 'findModel', 'listenModel', 'bench', 'findSpeed', 'findProved', 'quickHearing', 'background', 'catalogue', 'cataloguePending'].map(k => 'understand.' + k).concat('footage.localModel');
const keep = Object.fromEntries(K.map(k => [k, US.settings.get(k)])), from = US.settings.get('dev.modelsFrom', '');
for (let i = 0; i < 100 && US.jobs.current; i++) await T.sleep(200);
const release = await U.pause(), log = [], job = US.jobs.testJob('local models');
const store = US.projectStore(US.ctx.project.path || US.ctx.project.name), index = store.get('understand.index'), route = store.get('understand.route');
let saved = [];
const seqs = async () => (await US.host.call('listSequences')).map(s => s.name).sort().join('|'), before = await seqs(), active = (US.ctx.sequence || {}).name;
try {
  US.settings.set('understand.background', false); if (from) US.settings.set('understand.modelsDir', from);
  U.setRoute('local'); U.reset(); D.reset();
  const has = id => M.installed(id) && M.runtime.installed();
  M.setJob('look', has('lfm3-vl-2b') ? 'us:lfm3-vl-2b' : ''); M.setJob('decide', has('d1-omni-2b') ? 'd1-omni-2b' : ''); M.setJob('find', has('embeddinggemma-2') ? 'embeddinggemma-2' : ''); M.setJob('listen', 'builtin');
  const items = await T.importOnce([['concert', 'C001_sharp_static.mp4'], ['concert', 'C002_blurry.mp4'], ['concert', 'C003_dark.mp4'], ['interview', 'I001_interview.mp4']].map(x => T.media(...x)), 'Test – Local models');
  const full = (await US.host.call('itemsInfo', { ids: items.map(i => i.id) })).map(i => ({ id: i.id, path: i.path, name: i.name, duration: i.duration }));
  saved = full.map(c => U.forget(c.path));
  const P = U.plan(); log.push(`looks: ${P.vision.label || 'no model'}; quick checks: ${P.quick ? P.quick.label : 'no model'}; finds: ${D.on() ? 'yes' : 'no model'}`);
  const t0 = Date.now(), r = await U.runAll(job, { heavy: false, items: full }); log.push(`${Math.round((Date.now() - t0) / 1000)} s – ${r.summary}`);
  T.assert(r.done === 4 && !r.failed, 'every clip done: ' + r.summary);
  if (P.vision.kind === 'helper') T.assert(full.every(c => (U.peek(c.path).shots || []).length), 'every clip described');
  log.push(U.peek(full[3].path).summary);
  if (D.on()) {
    const q = async s => { const t = Date.now(), h = await D.search(s, { paths: full.map(c => c.path) }); return [h.state, (h.hits[0] || {}).name || '', Date.now() - t]; };
    const man = await q('a man being interviewed in front of a bookshelf'), horse = await q('a horse on a beach'); await q('a man being interviewed in front of a bookshelf');
    T.assert(man[0] === 'found' && /I001/.test(man[1]), 'the interview is found: ' + man); T.assert(horse[0] === 'nothing', 'nothing made up: ' + horse);
    log.push(`search: ${man[2]} ms`);
    const all = await U.search('bookshelf', { paths: full.map(c => c.path) }); T.assert(all.length && /I001/.test(all[0].name), 'and through the search everything uses');
  }
  if (P.quick) {
    const L = US.selectsLook, W = L.local(), look = async c => L._pure.tidy(await L.routes.ask(W, L._pure.request({ start: 1, end: 4, clipName: c.name }, (await L.routes.grab(c, [1.5, 2.5, 3.5], W)).stills), { job }));
    const v = []; for (const c of full.slice(0, 3)) v.push((await look(c)).usable); T.assert(v[0] !== 'no' && v[1] === 'no' && v[2] === 'no', 'sharp kept, blurred and dark not: ' + v); log.push('usable: ' + v.join(', '));
  }
  T.assert(await seqs() === before && (US.ctx.sequence || {}).name === active, 'no sequence made or changed by looking');
} finally {
  M.stop(); D.reset(); U.reset(); saved.forEach(s => U.unforget(s));
  for (const k of K) US.settings.set(k, keep[k]); store.set('understand.index', index); store.set('understand.route', route); U.reset(); release();
}
return log.join(' | ');
