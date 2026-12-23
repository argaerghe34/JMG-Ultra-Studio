// Headless check of “find shots of…” in Ask (jsdom, a stand-in Premiere). Prints JSON on the last line (ask-shots.test.js).
const { w, US, $$, tick, boot, errors } = require('./panel-dom');
(async () => {
  const out = { errors };
  try {
    await boot();
    const clips = [['b1', 'Bus.mp4'], ['m1', 'Market.mp4'], ['o1', 'Old red bus.mp4']].map(([id, name]) => ({ id, name, path: '/f/' + name, bin: 'Footage' }));
    US.ownShots.clips = async () => clips; US.footage.grab = async () => ({ stills: [] });
    let known = new Set(['/f/Bus.mp4', '/f/Market.mp4']);
    US.understand.peek = p => (known.has(p) ? { path: p } : null);
    US.understand.search = async q => { const r = /bus/.test(q) && known.size ? [{ path: '/f/Bus.mp4', name: 'Bus.mp4', start: 3, end: 9, kind: 'shot', text: 'A red bus turns a corner.', score: 1 }, { path: '/f/Market.mp4', name: 'Market.mp4', start: 1, end: 5, dur: 20, kind: 'looks', meaning: true, text: 'Looks like' }] : []; r.meaning = r.length ? 'found' : 'nothing'; return r; };
    US.secrets.set('anthropicKey', 'k-test');
    const sent = []; const C = US.chat;
    const real = C.send; C.send = async (c, text) => { sent.push({ text, aside: c.aside || '' }); c.items.push({ k: 'me', text }); };
    US.tools.open('assistant'); await tick();
    const box = w.document.querySelector('.chat-input'), send = async t => { box.value = t; const b = $$('button').find(x => x.textContent.trim() === 'Send'); b.click(); for (let i = 0; i < 12; i++) { await tick(); await new Promise(r => setTimeout(r, 15)); } };
    const card = () => $$('.bubble.bot.wide').filter(b => /Searched on this computer/.test(b.textContent)).pop(), btns = el => $$('button.btn', el).map(b => b.textContent.trim());
    await send('find shots of a red bus');
    out.found = { sent: sent.length, rows: $$('[data-own]', card()).map(x => x.dataset.own), text: card().textContent, buttons: btns(card()) };
    $$('button.btn', card()).find(b => /instead/.test(b.textContent)).click(); await tick(); await tick();
    out.instead = { sent: sent.length, text: sent[0] && sent[0].text, aside: /answered on their computer without you: 1\. Bus\.mp4/.test((sent[0] || {}).aside) };
    sent.length = 0; await send('find shots of a zebra'); out.nothing = { text: card().textContent, sent: sent.length };
    const count = re => $$('.bubble').filter(b => re.test(b.textContent)).length, c0 = count(/Searched on this computer/), p0 = count(/Here’s what I’ll do/);
    await send('find shots of people laughing'); out.laughing = { cards: count(/Searched on this computer/) - c0, plans: count(/Here’s what I’ll do/) - p0 };
    out.taken = US.actions.list().flatMap(x => x.examples || []).filter(x => US.assistant.shotSearch(x));
    await send('find shots of a red bus and put them on the timeline'); out.edit = { sent: sent.length };
    sent.length = 0; known = new Set(); clips.pop(); const n = $$('.bubble').filter(b => /Searched on this computer/.test(b.textContent)).length;
    await send('find shots of a red bus'); out.unknown = { sent: sent.length, cards: $$('.bubble').filter(b => /Searched on this computer/.test(b.textContent)).length - n };
    // clips only the model for finding shots has been through count as looked at too: nothing found is said here, not sent on
    { const F = US.find; US.find = Object.assign({}, F, { on: () => true, needs: p => p !== '/f/Bus.mp4' }); sent.length = 0; await send('find shots of a giraffe'); out.indexed = { sent: sent.length, text: card().textContent }; US.find = F; }
    sent.length = 0; US.secrets.set('anthropicKey', ''); await send('find shots of a tram'); out.noAI = { sent: sent.length, text: card().textContent, buttons: btns(card()) };
    // kept with the chat
    const it = { k: 'shots', q: 'x', text: 'find shots of x', rows: [], ready: 1, of: 1 };
    out.stored = C.toStored(C.newChat({ items: [it], aside: 'seen' }));
    out.stored = { items: out.stored.items.map(x => x.k), aside: out.stored.aside };
    C.send = real;
  } catch (e) { out.errors.push(String(e && e.stack || e)); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
