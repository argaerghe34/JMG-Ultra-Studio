// “Find shots of…” in Ask, in the real editor: answered on this computer with the models downloaded in Settings, nothing
// sent and nothing spent; the shot found can be opened; more than a search still goes to the AI (here a stand-in, so
// this test never spends anything). Skipped when the model that finds shots isn't on this computer.
const U = US.understand, M = US.models, D = US.find, C = US.chat;
if (!M.installed('embeddinggemma-2') || !M.runtime.installed()) return 'skipped: EmbeddingGemma 2 isn’t on this computer (Settings › Vision & listening models)';
const K = ['understand.findModel', 'understand.background', 'understand.findSpeed'], keep = K.map(k => US.settings.get(k)), log = [], sent = [];
for (let i = 0; i < 100 && US.jobs.current; i++) await T.sleep(200);
const release = await U.pause(), job = US.jobs.testJob('ask shots'), real = C.send, grab0 = US.ownShots.clips;
let made = null;
try {
  US.settings.set('understand.background', false); M.setJob('find', 'embeddinggemma-2');
  const items = await T.importOnce([['concert', 'C001_sharp_static.mp4'], ['interview', 'I001_interview.mp4']].map(x => T.media(...x)), 'Test – Local models');
  const full = (await US.host.call('itemsInfo', { ids: items.map(i => i.id) })).map(i => ({ id: i.id, path: i.path, name: i.name, duration: i.duration }));
  await D.buildAll(full, job, {}); T.assert(full.every(c => !D.needs(c.path)), 'both clips are ready to be found');
  US.ownShots.reset(); US.ownShots.clips = async () => full;   // the other test clips aren't part of this
  C.send = async (c, text) => { sent.push(text); };
  const before = US.ai.spending().calls;
  US.tools.open('assistant'); await T.sleep(400);
  const box = document.querySelector('.chat-input'), all = q => Array.from(document.querySelectorAll(q));
  const plus = document.querySelector('.chat-new'); if (plus) { plus.click(); await T.sleep(200); made = true; }
  const ask = async t => { const n = all('.bubble').length; box.value = t; all('button').find(b => b.textContent.trim() === 'Send' && b.offsetParent).click(); for (let i = 0; i < 100; i++) { await T.sleep(200); if (all('.bubble').length > n + 1 || sent.length && !US.jobs.current) break; } await T.sleep(300); };
  const card = () => all('.bubble.bot').filter(b => /Searched on this computer, so no AI credits were used/.test(b.textContent)).pop();
  const t0 = Date.now(); await ask('find shots of a man in front of a bookshelf'); const el = card();
  T.assert(el, 'answered on this computer: ' + all('.bubble').slice(-2).map(b => b.textContent.slice(0, 160)).join(' / '));
  const rows = Array.from(el.querySelectorAll('[data-own]')).map(r => r.dataset.own); T.assert(/I001/.test(rows[0] || ''), 'the interview comes first: ' + rows);
  log.push(`“a man in front of a bookshelf”: ${rows[0]} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (let i = 0; i < 40 && !el.querySelector('[data-own] img'); i++) await T.sleep(250); T.assert(el.querySelector('[data-own] img'), 'with a small picture of the shot');
  await ask('find shots of a horse on a beach'); T.assert(/Nothing in your footage looks or sounds like “a horse on a beach”/.test(card().textContent), 'nothing made up: ' + card().textContent.slice(0, 120));
  T.assert(!sent.length && US.ai.spending().calls === before, 'nothing was sent to the AI and nothing counted');
  if (US.ai.available()) { await ask('find shots of a bookshelf and put them on the timeline'); T.assert(sent.length === 1, 'more than a search goes to the AI'); log.push('a request to do something went to the AI'); }
} finally {
  C.send = real; US.ownShots.clips = grab0; US.ownShots.reset();
  if (made) { const x = document.querySelector('.chat-tab.on .chat-tab-x'); if (x) x.click(); }
  M.stop(); D.reset(); K.forEach((k, i) => US.settings.set(k, keep[i])); release();
}
return log.join(' | ');
