// Run by markers-motion.test.js, in its own process: Markers on the real screen in jsdom with a stand-in way to animate.
// What was asked for is there at once; rows move for the person's own changes, never for a look nobody asked for.
const assert = require('assert'), { w, US, errors, boot } = require('./panel-dom'), M = US.motion, d = w.document;
process.on('unhandledRejection', e => errors.push(String(e && e.stack || e)));
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms)), S = [], played = []; let g = 0, answer = null;
for (const [start, name, color] of [[1, 'Cherry', 0], [2, 'Apple', 1], [3, 'Banana', 0]]) S.push({ guid: 'g' + (++g), start, end: start, name, comment: '', color });
US.host.call = async (fn, a = {}) => {
  switch (fn) {
    case 'context': return US.ctx;
    case 'sequenceInfo': return { id: 's1', name: 'Film', fps: 25, frame: .04, duration: 300, playhead: 9, video: [], audio: [], markers: S.map(m => Object.assign({}, m)).sort((x, y) => x.start - y.start) };
    case 'storySequenceTiming': return { zero: 0, fps: 25, drop: false };
    case 'addSequenceMarkers': await new Promise(r => { answer = r; }); return a.markers.map(m => { S.push(Object.assign({}, m, { end: m.end || m.start, guid: 'g' + (++g) })); return 'g' + g; });
    case 'removeSequenceMarkers': for (const x of a.guids) S.splice(S.findIndex(m => m.guid === x), 1); return a.guids.length;
    // as in Resolve: a changed marker has a new id
    case 'updateMarkers': { const out = { done: 0, guids: {} }; for (const c of a.markers) { const m = S.find(y => y.guid === c.guid); Object.assign(m, c, { guid: 'g' + (++g) }); out.done++; out.guids[c.guid] = m.guid; } return out; }
    default: return [];
  }
};
US.refreshContext = async () => {};
w.Element.prototype.getBoundingClientRect = function () { const i = this.parentNode ? Array.from(this.parentNode.children).indexOf(this) : 0, row = this.matches('.marker-row'), top = row ? i * 20 : 0; return { left: 0, top, width: 50, height: 20, right: 50, bottom: row ? top + 20 : 700 }; };
w.Element.prototype.animate = function (frames) { let done; const a = { finished: new Promise(r => { done = r; }), cancel() { done(); } }; played.push([this, frames]); setTimeout(done, 10); return a; };
(async () => {
  await boot(); US.ctx.sequence = { id: 's1', name: 'Film' }; M.on = () => M.wanted();
  US.tools.open('markers'); await wait(60);
  const el = d.querySelector('.marker-views').closest('.tool'), $ = s => el.querySelector(s), $$ = s => Array.from(el.querySelectorAll(s)), names = () => $$('.marker-row .marker-name').map(i => i.value).join(), rows = () => played.filter(([e]) => e.matches('.marker-row:not(.leaving)')).length;
  const seg = $('.marker-views .segmented'), press = f => { played.length = 0; f(); };

  // the pad: nothing is said or dropped before the editor has answered, and the button stays the same button
  const btn = $('.pad-btn'); btn.focus(); btn.click(); await wait(); assert.ok(!$('.pad-pin') && !d.querySelector('.pad-fly') && !$('.pad-status').textContent, 'not before it is really there');
  answer(); await wait(5); assert.ok($('.pad-pin') && d.querySelector('.pad-fly') && /on the timeline/.test($('.pad-status').textContent)); assert.ok(btn.isConnected && d.activeElement === btn); await wait(700); assert.ok(!d.querySelector('.pad-fly'));
  // a key goes down and up again
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: '1', bubbles: true })); assert.ok(btn.matches('.down')); await wait(150); assert.ok(!btn.matches('.down')); answer(); await wait();
  // start and stop: running until its end is pressed
  const run = $$('.pad-btn').find(b => /Press to start/.test(b.textContent)); run.click(); await wait(); assert.ok(run.matches('.recording') && /● /.test(run.textContent) && /started at/.test($('.pad-status').textContent) && !$('.pad-pin'));
  US.ctx.sequence = { id: 's1', name: 'Film' }; run.click(); await wait(); answer(); await wait(); assert.ok(run.isConnected && !run.matches('.recording')); S.length = 3;

  // the views: the same control
  seg.children[1].click(); assert.ok($('.marker-views .segmented') === seg && seg.children[1].matches('.on')); await wait(60); assert.strictEqual(names(), 'Cherry,Apple,Banana');
  // sort, filter, search, delete, a new name (and id): right at once, and they move
  const sort = $('.marker-tools select'); press(() => { sort.value = 'name'; sort.dispatchEvent(new w.Event('change')); }); assert.strictEqual(names(), 'Apple,Banana,Cherry'); assert.strictEqual(rows(), 3);
  const chip = $('.marker-chip'); press(() => chip.click()); assert.strictEqual(names(), 'Apple'); assert.ok(chip.isConnected && !chip.matches('.on')); chip.click(); assert.strictEqual(names(), 'Apple,Banana,Cherry'); await wait(700);
  const search = $('.marker-search'); search.focus(); press(() => { search.value = 'an'; search.dispatchEvent(new w.Event('input')); }); assert.strictEqual(names(), 'Banana'); assert.ok(d.activeElement === search && !d.querySelector('.leaving'), 'nothing fades while typing'); search.value = ''; search.dispatchEvent(new w.Event('input')); search.blur();
  const name = $$('.marker-name')[0]; played.length = 0; name.value = 'Zebra'; name.dispatchEvent(new w.Event('change')); await wait(); assert.strictEqual(names(), 'Banana,Cherry,Zebra'); assert.strictEqual(rows(), 3); assert.ok(!played.some(([, f]) => /-8px/.test(f[0].transform)), 'a new id isn’t a new row');
  played.length = 0; $('.marker-row > .icon-btn').click(); await wait(); assert.strictEqual(names(), 'Cherry,Zebra'); assert.ok(rows() >= 2);

  // a look by itself: the same markers – the same rows; others – shown, and nothing moves
  const now = w.Date.now; let on = 0; const look = async () => { on += 20000; w.Date.now = () => now() + on; played.length = 0; el.dispatchEvent(new w.Event('pointerenter')); await wait(60); };
  await wait(700); const was = $('.marker-row'); await look(); assert.ok($('.marker-row') === was); assert.strictEqual(played.length, 0);
  S.push({ guid: 'x', start: 0, end: 0, name: 'Aa', comment: '', color: 2 }); await look(); assert.strictEqual(names(), 'Aa,Cherry,Zebra'); assert.strictEqual(played.length, 0, 'nobody asked for it'); w.Date.now = now;

  // the pad's settings: a button taken away
  seg.children[0].click(); await wait(); $$('.pad-last button').pop().click(); const n = $$('.pad-edit').length; assert.ok(n > 3); $('.pad-edit > .icon-btn').click(); assert.strictEqual($$('.pad-edit').length, n - 1); $$('button').find(b => b.textContent === 'Done').click(); assert.strictEqual($$('.pad-btn').length, n - 1);
  // switched off: the same, still
  US.settings.set('ui.motion', false); played.length = 0; seg.children[1].click(); await wait(60); sort.value = 'time'; sort.dispatchEvent(new w.Event('change')); assert.strictEqual(names(), 'Aa,Cherry,Zebra'); $('.marker-row > .icon-btn').click(); await wait(); assert.strictEqual(names(), 'Cherry,Zebra'); assert.strictEqual(played.length, 0);
  await wait(700); assert.strictEqual(d.querySelectorAll('.leaving, .thumb, .pad-fly').length, 0);
  assert.strictEqual(errors.join('\n'), ''); console.log('ok'); process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
