// Run by shell-motion.test.js, in its own process: moving around the whole panel (jsdom) with a stand-in way to animate.
// What was asked for is there at once, and nothing moves on a redraw, a poll or the screen already open.
const assert = require('assert'), { w, US, $$, tick, boot } = require('./panel-dom');
const M = US.motion, d = w.document, played = [], on = M.on;
w.Element.prototype.getBoundingClientRect = function () { const i = this.parentNode ? Array.from(this.parentNode.children).indexOf(this) : 0; return { left: i * 50, top: i * 20, width: 50, height: 20, right: i * 50 + 50, bottom: i * 20 + 20 }; };
w.Element.prototype.animate = function (frames, o) { let done; const a = { finished: new Promise(r => { done = r; }), cancel: () => done(), el: this, frames, o }; played.push(a); return a; };
const wait = ms => new Promise(r => setTimeout(r, ms)), rail = p => $$('.rail-btn').find(b => b.dataset.place === p), tab = t => $$('.place-tab').find(b => b.dataset.tool === t);
const cls = () => played.map(a => a.el.className || a.el.tagName), entered = () => played.filter(a => a.frames[0].opacity === 0 && a.el.closest('.view')), thumbs = () => $$('.thumb').length;
(async () => {
  M.on = () => true;
  US.settings.set('tour.offered', true); await boot();
  assert.strictEqual(entered().length, 0, 'the first screen doesn’t come in by itself'); assert.strictEqual(thumbs(), 0);

  // changing place: the state is right at once, one bar travels, the screen comes in
  played.length = 0; rail('cut').click();
  assert.ok(rail('cut').classList.contains('on') && !rail('home').classList.contains('on')); assert.strictEqual($$('.rail > .thumb').length, 1); assert.ok(entered().length >= 1 && entered().length <= 9);
  assert.ok(/translate\(0,10px\)/.test(entered()[0].frames[0].transform), 'further down the rail: from below');
  rail('deliver').click(); rail('home').click(); assert.strictEqual($$('.rail > .thumb').length, 1, 'the newest press takes over'); assert.strictEqual(US.tools.current, 'home');
  assert.ok(/translate\(0,-10px\)/.test(played.filter(a => entered().includes(a)).pop().frames[0].transform), 'back up: from above');

  // tabs: the same buttons stay, the underline travels
  US.tools.open('quickfx'); const one = tab('markers'); played.length = 0; one.click();
  assert.strictEqual(tab('markers'), one); assert.strictEqual($$('.place-tab.on').length, 1); assert.ok(one.classList.contains('on')); assert.strictEqual($$('.place-tabs > .thumb').length, 1);
  assert.ok(/translate\(10px,0\)/.test(entered()[0].frames[0].transform), 'the next tab: from the right');

  // the screen already open, a poll, a job: nothing moves
  await wait(720); assert.strictEqual($$('.thumb, .sliding, .flying').length, 0, 'nothing left behind');
  played.length = 0; US.tools.open('markers'); rail('cut').click(); US.rebuildRail(); assert.strictEqual(played.length, 0, 'already open: ' + cls());
  US.tools.open('home'); await wait(720); played.length = 0;
  await US.refreshContext(); US.bus.emit('context', US.ctx); await wait(350);
  for (let i = 0; i < 5; i++) US.bus.emit('job', { who: 'x', title: 'y', frac: i / 5, elapsed: 1, eta: 1, tool: 'silence' });
  assert.deepStrictEqual(cls(), [], 'Home redraws without moving');

  // opened at a certain spot: it only fades, so what is scrolled to is where it will stay
  US.tools.open('settings', { section: 'layout' }); assert.ok(entered().length && entered().every(a => /translate\(0,0\.01px\)/.test(a.frames[0].transform)));

  // the rail's order: right at once, the two that changed places glide, in the rail and in Settings' list
  const keys = US.railOrder.keys(); played.length = 0; US.railOrder.move(keys[1], -1);
  assert.strictEqual($$('.rail-btn')[0].dataset.key, keys[1]); assert.strictEqual(played.filter(a => a.el.classList.contains('rail-btn')).length, 2); assert.strictEqual(played.filter(a => a.el.classList.contains('list-row')).length, 2);
  US.railOrder.reset();

  // a tile's icon goes along, and lands
  US.tools.open('home'); $$('.tool:not(.hidden) .tile.compact').find(t => t.dataset.tool === 'silence').click(); assert.strictEqual(US.tools.current, 'silence'); assert.strictEqual($$('.tool-icon.flying').length, 1);

  // search: arrow keys move the choice at once; closing removes the box at once, and it opens again
  US.search.open('mark'); const key = k => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  key('ArrowDown'); key('ArrowDown'); assert.strictEqual(d.querySelector('.search-item.on').dataset.i, '2'); assert.strictEqual($$('.search-list > .thumb').length, 1);
  key('Escape'); assert.strictEqual($$('.search-scrim:not(.leaving)').length, 0); assert.strictEqual(d.querySelector('.search-scrim.leaving input').value, 'mark', 'the picture keeps the words');
  US.search.open(); assert.strictEqual($$('.search-scrim:not(.leaving)').length, 1); key('Escape');

  // under a tour nothing comes in: the ring finds things where they stay
  await wait(720); assert.strictEqual($$('.leaving, .thumb, .flying').length, 0, 'nothing left behind');
  US.tools.open('home'); US.tour.start('markers'); await tick(); played.length = 0; US.tour.start('silence'); assert.strictEqual(US.tools.current, 'silence'); assert.strictEqual(entered().filter(a => !a.el.closest('.tour-layer')).length, 0);
  await wait(50); assert.strictEqual($$('.tour-layer:not(.leaving) .tour-dim').length, 4); assert.strictEqual(d.querySelector('.tour-layer:not(.leaving) .tour-card').style.visibility, ''); US.tour.stop(); assert.strictEqual($$('.tour-layer:not(.leaving)').length, 0);

  // switched off: the same, and nothing moves
  M.on = on; US.settings.set('ui.motion', false); await wait(720); played.length = 0;
  rail('home').click(); rail('cut').click(); tab('quickfx').click(); US.railOrder.move(keys[1], -1); US.railOrder.reset(); US.search.open('mark'); key('ArrowDown'); key('Escape');
  assert.strictEqual(US.tools.current, 'quickfx'); assert.strictEqual($$('.search-scrim, .thumb, .leaving').length, 0); assert.strictEqual(played.length, 0);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
