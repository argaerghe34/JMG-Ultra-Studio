// Headless check of Ask's menu and its plan on the screen (jsdom, a stand-in Premiere and a scripted chat): the menu
// starts on “Ask only when it matters”, a choice made before is kept, and the plan ticks itself off. Prints JSON on the
// last line (zz-chat-mode.test.js).
const { w, US, $$, tick, boot, errors } = require('./panel-dom');
(async () => {
  const out = { errors };
  try {
    await boot(); US.secrets.set('anthropicKey', 'k-test');
    const menu = () => { const v = US.chatView({ key: 'assistant', tool: 'assistant' }), d = w.document.createElement('div'); d.append(...v.parts.filter(Boolean)); return $$('select', d).find(s => [...s.options].some(o => o.value === 'smart')).value; };
    out.first = menu(); US.settings.set('assistant.permission', 'ask'); out.kept = menu();
    US.settings.set('assistant.permission', 'gone'); out.odd = menu(); US.settings.set('assistant.permission', 'smart');
    const C = US.chat, real = C.send, marks = el => $$('li', el).map(li => (li.className.match(/p-(\w+)/) || ['', ''])[1]);
    const plan = () => $$('.chat-plan').pop(), says = el => el.querySelector('.field-hint').textContent;
    let mode = '', end = 'done';
    C.send = async (c, text, h, o) => { mode = o.mode; const it = { k: 'plan', at: 1, plan: ['Read it', 'Add the dissolves', 'Check them'], now: 0, state: 'live' }; c.items.push({ k: 'me', text }); c.items.push(it); h.event(it); it.now = 2; h.plan(it); await tick(); const li = $$('li', plan())[0]; out.during = { marks: marks(plan()), says: says(plan()), heard: li.textContent }; it.state = end; if (end === 'done') it.now = 3; h.plan(it); };
    US.tools.open('assistant'); await tick();
    const send = async t => { w.document.querySelector('.chat-input').value = t; $$('button').find(x => x.textContent.trim() === 'Send').click(); for (let i = 0; i < 10; i++) await tick(); };
    await send('please tidy up the dissolves in this cut for me, on a copy'); const during = out.during; out.mode = mode; out.after = { marks: marks(plan()), says: says(plan()) };
    end = 'stopped'; await send('and once more on the other one, if you would'); out.stopped = marks(plan()); out.during = during;
    // a plan kept from an older version has no ticks
    C.send = async (c, text, h) => { h.event({ k: 'plan', at: 1, plan: ['One', 'Two'] }); }; await send('something quite different this time, thank you'); out.old = marks(plan());
    C.send = real;
  } catch (e) { out.errors.push(String((e && e.stack) || e)); }
  console.log(JSON.stringify(out)); process.exit(0);
})();
