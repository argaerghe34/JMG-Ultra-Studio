// Run by ask-motion.test.js, in its own process: Ask in the whole panel (jsdom) with a stand-in way to animate. What
// moves when a request is sent and worked through, and what must not: redraws, statuses, reopening, animations off.
const { w, US, $$, tick, boot, errors } = require('./panel-dom');
const assert = require('assert'), wait = ms => new Promise(r => setTimeout(r, ms));
const played = [], took = re => played.filter(x => re.test(x)).length;
w.Element.prototype.animate = function (frames, o) { let done; const finished = new Promise(r => { done = r; }); setTimeout(done, o.duration); played.push(String(this.className)); return { finished, cancel: done }; };
w.Element.prototype.getBoundingClientRect = function () { const i = this.parentNode ? Array.from(this.parentNode.children).indexOf(this) : 0; return { left: i * 50, top: i * 20, width: 50, height: 20, right: i * 50 + 50, bottom: i * 20 + 20 }; };
Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.isConnected && !this.closest('.hidden') ? w.document.body : null; } });
US.motion.on = () => US.motion.wanted();   // jsdom had no way to animate when the kit loaded
const text = 'Please have a think about the shape of this film for me';
(async () => {
  await boot();
  US.ai = Object.assign({}, US.ai, { available: () => true, label: () => 'Claude', provider: () => 'claude', choices: () => [{ id: 'auto', label: 'Automatic' }] });
  const v = w.document.createElement('div'); v.className = 'view'; w.document.body.appendChild(v);
  const as = US.tools.get('assistant').create(); v.appendChild(as.el); await wait(400);
  const gate = {}, stop = k => new Promise(r => { gate[k] = r; });
  US.chat.send = async (c, said, hooks) => {
    const put = it => { c.items.push(it); hooks.event(it); return it; };
    c.status = 'thinking'; put({ k: 'me', text: said }); hooks.status(c); await stop('a');
    const p = put({ k: 'plan', at: 1, plan: ['One', 'Two', 'Three'], now: 1, state: 'live' }); await stop('b');
    p.now = 2; hooks.plan(p); await stop('c');
    hooks.plan(p); hooks.status(c); hooks.trace(); hooks.journal(); await stop('d');
    p.state = 'done'; hooks.plan(p); put({ k: 'end', reply: 'There.', trace: [], steps: 3, spent: 0, total: 0 }); c.status = 'idle'; hooks.status(c);
  };
  const box = $$('.chat-input', v)[0], tabs = () => $$('.chat-tabs > .chat-tab:not(.chat-new)', v);
  const send = async () => { box.value = text; $$('button', v).find(x => x.textContent.trim() === 'Send').click(); await tick(); };

  assert.strictEqual(took(/bubble/), 0, 'the greeting is drawn, not brought in');
  await send(); assert.strictEqual(box.value, '', 'the box is empty at once');
  assert.strictEqual($$('.bubble.me', v).length, 1); assert.strictEqual(took(/bubble me/), 1);
  gate.a(); await tick(); assert.strictEqual(took(/chat-plan/), 1); assert.strictEqual(took(/plan-mark/), 0, 'a new plan has nothing to tick');
  played.length = 0; gate.b(); await tick(); assert.deepStrictEqual(played, ['plan-mark'], 'the step just finished, only that one');
  played.length = 0; const tab = tabs()[0]; gate.c(); await tick();
  assert.deepStrictEqual(played, [], 'drawn again, a status, a line of the trace: nothing moves'); assert.strictEqual(tabs()[0], tab, 'the same tab, so a click on it is never lost');
  gate.d(); await tick(); assert.strictEqual(took(/plan-mark/), 2); assert.strictEqual(took(/chat-end/), 1);
  played.length = 0; as.onShow(); US.bus.emit('settings', 'x'); US.bus.emit('secrets', 'x'); await wait(400);
  assert.strictEqual(took(/bubble|plan-mark|chat-tab|thumb/), 0, 'opened again: nothing is new');

  // another chat, and back: the mark slides; many clicks leave nothing behind
  $$('.chat-new', v)[0].click(); assert.strictEqual(tabs().length, 2);
  tabs()[0].click(); assert.ok(tabs()[0].classList.contains('on')); assert.strictEqual($$('.chat-mark', v).length, 1);
  for (let i = 0; i < 7; i++) tabs()[i % 2].click();
  assert.ok($$('.chat-mark', v).length <= 1); await wait(750); assert.strictEqual($$('.thumb, .leaving, .sliding').length, 0, 'nothing left behind');

  // behind the scenes; closing a chat
  const why = $$('.chat-why-btn', v).pop(), body = $$('.chat-why', v).pop();
  why.click(); assert.ok(!body.classList.contains('hidden') && why.classList.contains('open')); why.click(); assert.ok(body.classList.contains('hidden'));
  $$('.chat-tab-x', v)[1].click(); assert.strictEqual(tabs().length, 1, 'closed at once'); await wait(750);

  // Ask is working while the person is on another screen, which shares what scrolls: theirs stays where it is
  let scrolled = 0; v.scrollTo = () => { scrolled++; };
  await send(); assert.ok(scrolled > 0, 'on screen: to the newest message'); as.el.classList.add('hidden'); scrolled = 0;
  for (const k of 'abcd') { gate[k](); await tick(); }
  US.bus.emit('context', US.ctx); await wait(400); assert.strictEqual(scrolled, 0, 'the screen in front never jumps'); as.el.classList.remove('hidden');
  $$('.chat-new', v)[0].click(); $$('.chat-tab-x', v)[0].click(); await wait(750);

  // animations off: everything works the same and nothing moves
  US.settings.set('ui.motion', false); played.length = 0;
  await send(); for (const k of 'abcd') { gate[k](); await tick(); }
  $$('.chat-new', v)[0].click(); tabs()[0].click(); assert.ok(tabs()[0].classList.contains('on'));
  const mine = $$('.bubble.me', v).length; assert.ok(mine >= 1); assert.strictEqual($$('.p-done', v).length, mine * 3); assert.deepStrictEqual(played, []);
  assert.ok(US.askIcon.tell($$('.rail-ask')[0]).classList.contains('told'), 'the joke and its end together');
  assert.deepStrictEqual(errors, []);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
