// Clappy on the Ask button, in the real panel (jsdom, dev/tests/panel-dom.js): what he shows as a chat works, asks,
// finishes and fails, on both sidebars and on Producer's button, and the joke on a right-click. Prints JSON on the last
// line (ask-icon.test.js reads it).
const { w, US, $$, tick, boot, errors } = require('./panel-dom');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await boot();
  const out = { errors };
  const ask = () => w.document.querySelector('.rail-ask'), icon = () => ask().querySelector('.askicon');
  const see = () => ({ state: icon().dataset.state, word: ask().querySelector('.ask-word').textContent, also: icon().classList.contains('also-working'), title: ask().title });
  out.rest = see();

  /* ---- a chat from the request to the end: only the AI's side (US.chat.send) is stood in for ---- */
  US.ai = Object.assign({}, US.ai, { available: () => true, label: () => 'Claude', provider: () => 'claude', choices: () => [{ id: 'auto', label: 'Automatic' }] });
  const as = US.tools.get('assistant').create(); w.document.body.appendChild(as.el);   // jsdom has no layout, so this screen counts as not on show
  const real = US.chat.send;
  const run = async how => {
    const seen = {};
    US.chat.send = async (chat, text, h) => {
      try {
        chat.status = 'thinking'; h.status(); await wait(70); seen.think = see();
        chat.status = 'working'; h.status(); await wait(70); seen.work = see();
        chat.status = 'asking'; h.status(); await wait(70); seen.ask = see();
        // the sidebar is rebuilt while he waits (a tab is starred, or the other sidebar is chosen)
        US.settings.set('ui.classicRail', true); US.rebuildRail(); seen.classic = see();
        US.settings.set('ui.classicRail', false); US.rebuildRail(); seen.rebuilt = see();
        if (how === 'throw') throw new US.UserError('AI', { title: 'The AI didn’t answer.', action: 'Try again.' });
        chat.items.push({ k: how, text: 'x', at: Date.now() });
      } finally { chat.status = 'idle'; h.status(); }
    };
    await as._submit('Please have a think about the shape of this film for me');
    await wait(90);
    seen.end = see(); seen.toasts = $$('.toast .toast-title').map(t => t.textContent);
    $$('.toast').forEach(t => t.remove());
    as.onShow(); await wait(90); seen.opened = see();
    return seen;
  };
  out.done = await run('end'); out.fail = await run('warn'); out.thrown = await run('throw'); out.paused = await run('paused');
  US.chat.send = real; as.el.remove();

  /* ---- Producer's own button, starred on the sidebar ---- */
  US.favs.toggle('producer', true); await tick();
  const prod = () => w.document.querySelector('.rail-btn[data-id="producer"]');
  const pSee = () => { const i = prod().querySelector('.askicon.mini'); return { state: i ? i.dataset.state : '', own: prod().classList.contains('has-clappy'), name: /Producer/.test(prod().textContent), title: prod().title }; };
  out.producer = { rest: pSee() };
  US.askIcon.set('producer', { state: 'ask' }); out.producer.ask = pSee(); out.producer.askButton = see().state;
  US.rebuildRail(); out.producer.rebuilt = pSee();
  US.askIcon.set('producer', { state: 'rest' }); out.producer.back = pSee();

  /* ---- a joke ---- */
  const right = () => { const e = new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true }); ask().dispatchEvent(e); return e; };
  const boxes = () => $$('.ask-joke'), words = () => Array.from(boxes()[0].children).map(x => x.textContent).join('|');
  const at = US.tools.current;
  out.joke = { prevented: right().defaultPrevented, shown: boxes().length, toldAtOnce: boxes()[0].classList.contains('told') };
  await wait(1200); out.joke.toldLater = boxes()[0].classList.contains('told'); out.joke.laughs = icon().classList.contains('laugh');
  const told = [words()];
  for (let i = 1; i < US.askIcon.JOKES.length; i++) { right(); told.push(words()); }
  out.joke.different = new Set(told).size; out.joke.count = US.askIcon.JOKES.length;
  right(); out.joke.sameTwice = words() === told[told.length - 1]; out.joke.atOnce = boxes().length;
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); out.joke.afterEscape = boxes().length;
  right(); w.document.body.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true })); out.joke.afterClick = boxes().length;
  out.joke.laughEnds = !icon().classList.contains('laugh'); out.joke.stayed = US.tools.current === at;
  console.log(JSON.stringify(out)); process.exit(0);
})().catch(e => { console.log(JSON.stringify({ crash: e.stack })); process.exit(0); });
