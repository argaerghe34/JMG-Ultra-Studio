// Run by story-motion.test.js, in its own process: Story, Pro View and the wiki in the whole panel (jsdom) with a
// stand-in for animations. What a click asks for is there at once; what the person didn't ask for never moves.
const { w, US, $$, tick, boot, loadStory, errors } = require('./panel-dom');
const assert = require('assert');
let played = [];
w.Element.prototype.getBoundingClientRect = function () { let i = 0; for (let e = this; e && e.parentNode && !e.matches('.view > *'); e = e.parentNode) i += Array.from(e.parentNode.children || []).indexOf(e); return { left: 0, top: i * 5, width: 300, height: 5, right: 300, bottom: i * 5 + 5 }; };   // further down the page, further down
w.Element.prototype.animate = function () { let done; played.push(this); return { finished: new Promise(r => { done = r; }), cancel() { done(); } }; };
const view = () => $$('.view > :not(.hidden)')[0], $ = (s, r = view()) => $$(s, r)[0];
const btn = (t, r = view()) => $$('button', r).find(b => b.textContent.trim().startsWith(t) && !b.closest('.hidden'));
const moved = f => { played = []; f(); return played.slice(); };
const has = (list, sel) => list.some(e => e.matches(sel));
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await boot(); await loadStory(); assert.deepStrictEqual(errors, []);
  const st = () => US.story.state();
  let on = true; US.motion.on = () => on;   // the kit looked for a way to animate before the stand-in was there
  US.tools.open('story', { tab: 'themes' }); await tick();

  // themes: opening one, taking a line out, moving one – the state is right before anything ends
  const ids = () => $$('.story-theme', view()).map(x => x.dataset.theme), first = ids()[0], card = () => $(`[data-theme="${first}"]`);
  assert.ok(ids().length > 1);
  let p = moved(() => btn('Show all', card()).click());
  const n = $$('.story-row', card()).length, line = $('.story-row', card()).dataset.line;
  assert.ok(n > 2, 'open at once'); assert.ok(has(p, '.story-row'), 'its lines come in');
  p = moved(() => $('.story-row button[title^="Take this line"]', card()).click());
  assert.strictEqual($$('.story-row', card()).length, n - 1); assert.ok(!$$('.story-row', card()).some(x => x.dataset.line === line));
  assert.ok(p.length, 'the line fades, the ones below close the gap');
  moved(() => btn('Show less', card()).click()); assert.strictEqual($$('.story-row', card()).length, 0);
  const was = ids(); moved(() => $('button[title="More"]', card()).click());
  p = moved(() => $$('.story-menu-item').find(b => b.textContent === 'Move down').click());
  assert.deepStrictEqual(ids().slice(0, 2), [was[1], was[0]]); assert.ok(has(p, '.story-theme'));
  assert.deepStrictEqual(moved(() => { US.bus.emit('story-replaced'); US.bus.emit('context', US.ctx); }), [], 'drawn again for any other reason: still');

  // steps: only a change of step brings something in
  p = moved(() => btn('3 Find').click()); assert.ok(has(p, '.story-pane > *'));
  assert.ok(!has(moved(() => btn('3 Find').click()), '.story-pane > *'), 'the same step again');
  // ticking: the bar comes once, no line moves
  const pane = '.story-pane:not(.hidden) ', q = $(pane + 'input.input');
  q.value = 'family'; q.dispatchEvent(new w.Event('input', { bubbles: true })); q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick();
  p = moved(() => $$(pane + '.story-row input', view())[0].click());
  assert.strictEqual(st().picked.length, 1); assert.ok(p.length === 1 && p[0].matches('.story-picked'));
  assert.ok($(pane + '.story-row').classList.contains('on'), 'the ticked line shows it at once');
  assert.deepStrictEqual(moved(() => $$(pane + '.story-row input', view())[1].click()), []);

  // Pro View
  US.tools.open('storylines'); await wait(50);
  const src = $$('.sl-theme', view()).find(x => /^theme:/.test(x.dataset.source)).dataset.source, entry = () => $(`[data-source="${src}"]`);
  p = moved(() => entry().click());
  assert.ok(entry().classList.contains('on')); assert.ok(has(p, '.pv-thumb'), 'the mark slides'); assert.ok(p.length <= 82, 'never more than the rows drawn');
  assert.ok(has(moved(() => { const b = $$('.pv-th[data-col="text"] .pv-thb', view())[0]; b.click(); $$('.pv-th[data-col="text"] .pv-thb', view())[0].click(); }), '.pv-row'), 'a sort glides');
  const f = $('.sl-find'), type = v => { f.value = v; f.dispatchEvent(new w.Event('input')); };
  for (const [what, go] of [['typing', () => { type('the'); type(''); }], ['ticking', () => $$('.pv-rows input', view())[1].click()], ['picking', () => $$('.pv-rows .pv-row', view())[2].click()],
    ['scrolling', () => $('.pv-table').dispatchEvent(new w.Event('scroll'))], ['J held down', () => { for (let i = 0; i < 4; i++) $('.pv-table').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'j' })); }]])
    assert.ok(!has(moved(go), '.pv-row'), what + ' moves no row');
  played = []; US.bus.emit('context', US.ctx); await wait(450); assert.deepStrictEqual(played, [], 'a redraw of its own moves nothing');
  const groups = $$('.pv-group', view()).length; moved(() => $('[data-group="themes"]').click());
  assert.strictEqual($$('.pv-group', view()).length, groups - 1); assert.strictEqual($('[data-group="themes"]').getAttribute('aria-expanded'), 'false');
  moved(() => $('[data-group="themes"]').click()); assert.strictEqual($$('.pv-group', view()).length, groups);

  // switched off: the same, still
  on = false; US.tools.open('story', { tab: 'themes' }); await tick();
  assert.deepStrictEqual(moved(() => { btn('Show all', card()).click(); btn('Show less', card()).click(); btn('4 Build').click(); }), []);
  await wait(750); assert.strictEqual($$('.leaving, .thumb').length, 0, 'nothing left behind');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
