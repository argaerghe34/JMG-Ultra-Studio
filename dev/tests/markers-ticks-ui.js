// Ticking client notes off, on the real screen in jsdom with a stand-in Premiere that takes its time and gives a marker a
// new id with every change (as Resolve does): only the ticked row changes, it stays until the list is let go, nothing
// typed is lost, quick ticks don't mix up markers, a round is celebrated once. Run on its own or through
// markers-notes-ui.test.js. TICK_TIMES=1 prints how long a tick takes with 300 notes.
const path = require('path'), assert = require('assert');
const { w, US, errors, boot } = require('./panel-dom');
w.addEventListener('error', e => errors.push(e.error ? e.error.stack : e.message)); process.on('unhandledRejection', e => errors.push(String(e && e.stack || e)));
const N = US.markerNotes, wait = (ms = 20) => new Promise(r => setTimeout(r, ms)), calls = [];
const S = { id: 's1', name: 'Film', markers: [] }; let g = 0, slow = 25;
const copy = () => S.markers.map(m => Object.assign({}, m)).sort((a, b) => a.start - b.start);
US.host.call = async (fn, a = {}) => {
  calls.push([fn, a]);
  switch (fn) {
    case 'context': return US.ctx;
    case 'sequenceInfo': { const markers = copy(); await wait(2); return { id: 's1', name: 'Film', fps: 25, frame: 0.04, duration: 3000, playhead: 0, video: [], audio: [], markers }; }
    case 'storySequenceTiming': return { zero: 0, fps: 25, drop: false };
    case 'updateMarkers': { await wait(slow); const out = { done: 0, guids: {} }; for (const c of a.markers) { const m = S.markers.find(y => y.guid === c.guid); if (!m) continue; Object.assign(m, c, { guid: 'g' + (++g) }); out.done++; out.guids[c.guid] = m.guid; } await wait(slow); return out; }
    default: return [];
  }
};
US.refreshContext = async () => {};
const T0 = 10;
function rounds(...lists) {   // each: [name, how many notes]
  S.markers = []; let at = T0;
  const l = lists.map(([name, n], i) => { const r = { id: 'r' + i, name, from: ['Sarah', 'Tom'][i], date: '2026-12-15', added: 1, source: '', seqId: 's1', seqName: 'Film', notes: [] }; for (let k = 0; k < n; k++) { const x = { id: `n${k}`, start: at, end: null, name: `${name} note ${k}`, text: `${name} note ${k}`, raw: '', lines: [], who: '', kind: 'change', how: 'said', seqId: 's1', status: 'todo', color: 1, guid: 'g' + (++g) }; S.markers.push({ guid: x.guid, start: at, end: at, name: x.name, comment: N.commentOf(r, x), color: 1 }); r.notes.push(x); at += 10; } return r; });
  N.save(l);
}
(async () => {
  await boot(); US.ctx = { project: { name: 'P', path: path.join(process.env.HOME, 'P.prproj') }, sequence: { id: 's1', name: 'Film', fps: 25, duration: 3000 } }; US.bus.emit('context', US.ctx);
  rounds(['Round 1', 4], ['Round 2', 2]); US.tools.open('markers', { view: 'notes' }); US.bus.emit('context', US.ctx); await wait(60);
  const el = w.document.querySelector('.marker-views').closest('.tool'), $ = s => el.querySelector(s), $$ = s => Array.from(el.querySelectorAll(s)), btn = re => $$('button').find(b => re.test(b.textContent) && !b.closest('.hidden'));
  const fire = (e, type, o = {}) => e.dispatchEvent(new w.Event(type, Object.assign({ bubbles: /^(input|change|focusout)$/.test(type) }, o))), tick = r => r.querySelector('.note-tick').click(), words = () => $$('.note-row').map(r => r.querySelector('.note-text').textContent.replace('Round ', '').replace(' note ', '.')).join(' ');
  const again = async () => { await US.markerDone.idle(el); US.tools.open('home'); US.tools.open('markers', { view: 'notes' }); await wait(60); }, cheers = []; { const real = US.markerDone.round; US.markerDone.round = (c, t) => { cheers.push(t); real(c, t); }; }
  const list = $('.note-list').parentNode, card = $('.note-bar').closest('.card'), note = i => N.rounds()[0].notes[i], marker = n => S.markers.find(m => m.guid === n.guid);
  assert.strictEqual(words(), '1.0 1.1 1.2 1.3 2.0 2.1');

  // ticked: the same elements, in the same places, with the decoration; the numbers follow
  let rows = $$('.note-row'); fire(list, 'pointerenter'); tick(rows[1]); tick(rows[2]);
  assert.deepStrictEqual($$('.note-row').map((r, i) => r === rows[i]), Array(6).fill(true), 'nothing was made again'); assert.ok(rows[1].matches('.closed.md-row') && rows[2].matches('.closed.md-row.now') && !rows[1].matches('.now') && rows[1].querySelector('.md-wash'));
  assert.ok(/2 of 6 finished/.test(card.textContent) && $('.note-bar i').style.transform === 'scaleX(0.33)' && /To do \(4\)/.test($('.note-filters').textContent) && /Client notes \(4\)/.test($('.marker-views').textContent));
  await wait(1100); assert.strictEqual($$('.note-row').length, 6, 'never taken away under the pointer'); assert.ok(!$('.md-wash'));
  // unticking: quiet, still in its place
  tick(rows[2]); assert.ok(!rows[2].matches('.closed') && !$('.md-wash') && !rows[2].matches('.md-row')); assert.strictEqual(note(2).doneAt, undefined);
  fire(list, 'pointerleave'); await wait(400); assert.strictEqual($$('.note-row').length, 6, 'not at once'); await wait(650); assert.strictEqual(words(), '1.0 1.2 1.3 2.0 2.1'); assert.ok($$('.note-row')[0] === rows[0] && $$('.note-row')[1] === rows[2], 'and the others are the same rows');
  // another filter: at once
  fire(list, 'pointerenter'); tick(rows[0]); btn(/^Done \(/).click(); assert.strictEqual(words(), '1.0 1.1'); tick($$('.note-row')[0]); assert.strictEqual(words(), '1.0 1.1', 'unticked under Done: stays too'); btn(/^To do \(/).click(); assert.strictEqual(words(), '1.0 1.2 1.3 2.0 2.1'); fire(list, 'pointerleave');

  // a reply half typed: kept through a tick elsewhere, a read, and a change of its own row
  $$('.note-row')[1].querySelector('.note-text').click(); let reply = $('.note-reply'); reply.focus(); reply.value = 'Swapped it '; fire(reply, 'input'); reply.setSelectionRange(3, 3);
  btn(/^Rounds of feedback/).click(); assert.ok(!$('.nr-name').closest('.section').classList.contains('closed'));
  tick($$('.note-row')[2]); await US.markerDone.idle(el); assert.ok($('.note-reply') === reply && w.document.activeElement === reply);
  S.markers.push({ guid: 'x', start: 1, end: 1, name: 'Mine', comment: '', color: 0 }); marker(note(2)).start = 31; await again(); reply = $('.note-reply'); assert.strictEqual(reply.value.trim(), 'Swapped it'); assert.strictEqual(note(2).reply, 'Swapped it');
  assert.ok(!$('.nr-name').closest('.section').classList.contains('closed'), 'what was open stays open'); reply.focus(); reply.value = 'Swapped it, look'; fire(reply, 'input'); reply.setSelectionRange(4, 4); marker(note(2)).start = 32;
  fire(w, 'focus'); const pane = () => $('.note-reply'); await wait(30); assert.ok(pane() === reply, 'not read again under someone typing');
  note(2).context = 'Something new'; btn(/^All$/).click(); assert.ok(pane() !== reply && w.document.activeElement === pane() && pane().value === 'Swapped it, look' && pane().selectionStart === 4, 'its row made again: the words, the focus and the cursor go with it');
  pane().blur(); btn(/^To do \(/).click();

  // “Turns green”: two quick ticks, and a tick taken back, each on its own marker – and our own change isn't read back as news
  rounds(['Round 1', 4], ['Round 2', 2]); await again(); US.settings.set('markers.doneColour', 'green'); rows = $$('.note-row'); fire(list, 'pointerenter');
  tick(rows[0]); tick(rows[1]); tick(rows[2]); tick(rows[2]); await wait(10); const reads0 = calls.filter(c => c[0] === 'sequenceInfo').length; $('.marker-views').closest('.tool').dispatchEvent(new w.Event('pointerenter')); await wait(5 * 2 * slow + 60);
  assert.deepStrictEqual(N.rounds()[0].notes.map(n => [marker(n) && marker(n).name === n.name, marker(n) && marker(n).color, n.status]), [[true, 0, 'done'], [true, 0, 'done'], [true, 1, 'todo'], [true, 1, 'todo']]);
  assert.strictEqual(new Set(N.rounds()[0].notes.map(n => n.guid)).size, 4); assert.ok(!N.rounds()[0].notes.some(n => n.gone));
  const now = w.Date.now; w.Date.now = () => now() + 20000; const reads = () => calls.filter(c => c[0] === 'sequenceInfo').length; let n = reads(); fire(el, 'pointerenter'); await wait(60); assert.strictEqual(reads(), n + 1, 'looked, and found nothing new'); assert.ok($$('.note-row').every((r, i) => r === rows[i]) && $$('.note-row').length === 6);
  // something really new, while a tick plays: read, but the list waits for the tick
  S.markers.find(m => m.name === 'Round 2 note 1').start = 5; w.Date.now = () => now() + 40000; tick(rows[3]); await wait(130); fire(el, 'pointerenter'); await wait(60); assert.strictEqual(words()[0], '1', 'not in the middle of it'); assert.ok($('.md-wash')); await wait(900); assert.ok(/^2\.1/.test(words()), words()); w.Date.now = now;
  fire(list, 'pointerleave'); US.settings.set('markers.doneColour', 'keep');

  // Done, next – with the button, through to the end; a round is celebrated when its last note is done, once
  cheers.length = 0; rounds(['Round 1', 3], ['Round 2', 2]); await again(); btn(/^Start$/).click(); assert.ok(/note 0/.test($('.note-row.now').textContent));
  let was = $('.note-row.now'), main = btn(/^Done, next$/); main.focus(); main.click(); assert.ok(was.isConnected && was.matches('.closed.md-row'), 'the finished one shows its tick'); assert.ok(/note 1/.test($('.note-row.now').textContent)); assert.ok(w.document.activeElement === main && main.isConnected);
  main.click(); assert.strictEqual(cheers.length, 0); main.click(); assert.deepStrictEqual(cheers, ['Round 1 – all done']); assert.ok($('.md-round') && /all done/.test($('.md-round').textContent)); assert.ok(calls.filter(c => c[0] === 'setPlayhead').length >= 3);
  btn(/^Skip$/).click(); assert.strictEqual(cheers.length, 1); main.click(); assert.deepStrictEqual(cheers, ['Round 1 – all done', 'Round 2 – all done']); assert.ok(/^Start$/.test(main.textContent) && /That was the last one/.test(w.document.querySelector('#toasts').textContent));
  main.click(); main.click(); await wait(1500); assert.strictEqual(cheers.length, 2, 'once each'); assert.ok(/Nothing left to do here/.test(card.textContent) && !$$('.note-row').length && !$$('[aria-hidden]').length);
  // finished by a skip: no celebration
  rounds(['Round 1', 2]); await again(); btn(/^Start$/).click(); btn(/^Done, next$/).click(); btn(/^Skip$/).click(); assert.strictEqual(cheers.length, 2); assert.ok(/2 of 2 finished · 1 skipped/.test(card.textContent));
  // ticked by hand, its row gone: Done, next goes on from there
  rounds(['Round 1', 5]); await again(); tick($$('.note-row')[2]); await wait(1000); assert.strictEqual(words(), '1.0 1.1 1.3 1.4'); btn(/^Done, next$/).click(); assert.ok(/note 3/.test($('.note-row.now').textContent)); assert.strictEqual(N.rounds()[0].notes.filter(x => x.status === 'done').length, 1);

  // 300 notes: a tick makes no row again
  rounds(['Round 1', 300]); await again(); rows = $$('.note-row'); assert.strictEqual(rows.length, 300); let made = 0; const h0 = w.document.createElement; w.document.createElement = function (t) { made++; return h0.apply(this, arguments); }; tick(rows[150]); w.document.createElement = h0; assert.ok(made < 60, `${made} elements for one tick`);
  if (process.env.TICK_TIMES) { const t = []; for (let i = 0; i < 20; i++) { const t0 = performance.now(); tick(rows[i]); t.push(performance.now() - t0); } t.sort((a, b) => a - b); console.log(`a tick with 300 notes: ${t[10].toFixed(1)} ms (jsdom)`); }
  // the boxes that only choose
  US.settings.set('markers.notesAs', 'checklist'); btn(/^List$/).click(); await wait(60); let b = $('.marker-row input'); b.click(); assert.ok(b.isConnected && b.matches('.md-small')); $('.marker-all input').click(); assert.ok($('.marker-all input').matches('.md-small')); assert.strictEqual($$('.marker-row .md-small').length, 0, 'Tick all: that box alone');
  btn(/^Client notes/).click(); await wait(60); btn(/Add another round/).click(); const paste = $('.note-paste'); paste.value = 'Sarah:\n1:18 too dark\n2:03 swap it'; fire(paste, 'input'); await wait(320); b = () => $$('.nd-row > input')[1]; b().click(); assert.ok(!b().checked && !b().matches('.md-small')); b().click(); assert.ok(b().checked && b().matches('.md-small') && w.document.activeElement === b()); assert.strictEqual($$('.md-small').length, 1);
  assert.strictEqual(errors.join('\n'), ''); console.log('ticking: in place, let go, typed words, green, Done next, rounds, 300 notes, small boxes'); process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
