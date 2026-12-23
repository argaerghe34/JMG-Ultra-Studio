// Client notes as the one place notes are pasted, in jsdom with a stand-in Premiere: “Just markers” on the sequence and
// on the selected clips (with no sequence open too), the colour for a batch, markers on “Both” the timeline and the clip
// (the stand-in gives two ids for each, as the real ones do), and the line in Add & export while Client notes is off.
// Run on its own or through markers-notes-ui.test.js.
const path = require('path'), assert = require('assert');
const { w, US, errors, boot } = require('./panel-dom');
w.addEventListener('error', e => errors.push(e.error ? e.error.stack : e.message)); w.addEventListener('unhandledrejection', e => errors.push(String(e.reason && e.reason.stack || e.reason)));
process.on('unhandledRejection', e => errors.push(String(e && e.stack || e)));
const N = US.markerNotes, wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
// clip a is on the timeline from 0 to 100 s, from 1000 s into its media; nothing after it
const S = { id: 's1', name: 'Film v1', markers: [] }, ITEMS = { a: [], b: [] };
let g = 0, playhead = 7, zero = 3600, chosen = []; const calls = [];
const put = (list, m, start = m.start) => { const x = { guid: 'g' + (++g), start, end: m.end ? start + m.end - m.start : start, name: m.name, comment: m.comment || '', color: m.color || 0 }; list.push(x); return x.guid; };
const listOf = guid => { const m = /^clip:(.+):([^:]+)$/.exec(guid); return m ? { list: ITEMS[m[1]], own: m[2] } : { list: S.markers, own: guid }; };
US.host.call = async (fn, a = {}) => {
  calls.push([fn, a]);
  switch (fn) {
    case 'context': return US.ctx;
    case 'listSequences': return [{ id: S.id, name: S.name }];
    case 'sequenceInfo': return { id: S.id, name: S.name, fps: 25, frame: 0.04, duration: 300, playhead, video: [{ index: 0, name: 'V1', clips: a.clips === false ? [] : [{ itemId: 'a', name: 'a.mov', start: 0, end: 100, in: 1000, out: 1100, speed: 1 }] }], audio: [], markers: S.markers.map(m => Object.assign({}, m)) };
    case 'storySequenceTiming': return { zero, fps: 25, drop: false };
    case 'selectionList': return chosen.map(id => ({ id, name: id + '.mov' }));
    case 'addClipMarkers': return a.markers.map(m => put(ITEMS[a.id], m));
    case 'clipMarkers': return ITEMS[a.id].map(m => Object.assign({}, m));
    case 'addSequenceMarkers': return a.markers.flatMap(m => { const where = a.where || US.settings.get('markers.where', 'sequence'), out = [], on = where !== 'sequence' && m.start < 100; if (on) out.push('clip:a:' + put(ITEMS.a, m, 1000 + m.start)); if (where !== 'clips' || !on) out.push(put(S.markers, m)); return out; });
    // as Resolve does it: a changed marker comes back with a new id
    case 'updateMarkers': { const out = { done: 0, guids: {} }; for (const c of a.markers) { const o = listOf(c.guid), x = o.list.find(y => y.guid === o.own); if (!x) continue; Object.assign(x, c, { guid: 'g' + (++g) }); out.done++; out.guids[c.guid] = c.guid.slice(0, c.guid.length - o.own.length) + x.guid; } return out; }
    case 'removeSequenceMarkers': { let n = 0; for (const id of a.guids) { const o = listOf(id), i = o.list.findIndex(y => y.guid === o.own); if (i >= 0) { o.list.splice(i, 1); n++; } } return n; }
    default: return {};
  }
};
US.refreshContext = async () => {};
const open = on => { US.ctx = { project: { name: 'P', path: path.join(process.env.HOME, 'P.prproj') }, sequence: on ? { id: S.id, name: S.name, fps: 25, duration: 300 } : null }; US.bus.emit('context', US.ctx); };
const brief = ms => ms.map(m => [m.start, m.name, m.comment, m.color]);
(async () => {
  await boot(); open(false); US.settings.set('markers.colour', 6); US.tools.open('markers', { view: 'notes' }); await wait();
  const el = w.document.querySelector('.marker-views').closest('.tool');
  const $ = s => el.querySelector(s), $$ = s => Array.from(el.querySelectorAll(s)), btn = (re, root = el) => Array.from(root.querySelectorAll('button')).find(b => re.test(b.textContent) && !b.closest('.hidden'));
  const type = (x, v, ev = 'change') => { x.value = v; x.dispatchEvent(new w.Event(ev, { bubbles: true })); };
  const paste = async t => { const more = btn(/Add another round/); if (more) more.click(); type($('.note-paste'), t, 'input'); await wait(320); };
  const shown = x => !!x && !x.closest('.hidden'), field = re => $$('.note-paste ~ div .field').find(f => re.test(f.querySelector('.field-label').textContent)), colour = () => field(/^Colour/).querySelector('select');

  // calm until something is pasted; a checklist needs a sequence, and says what to do without one
  assert.ok(shown($('.note-paste')) && !shown(field(/^Add as/)), 'no choices before there are notes');
  await paste('Timecode,Comment,Commenter,Color\n00:00:05:00,Too dark,Sam,Red\n00:00:09:00,Louder,Al,\n,Bigger logo,Al,');
  assert.ok(shown(field(/^Add as/)) && /belongs to a sequence/.test(el.textContent) && !$$('.nd-row').length);

  // just markers, on the selected clips, with no sequence open
  btn(/^Just markers$/).click(); await wait();
  assert.strictEqual(US.settings.get('markers.notesAs'), 'markers'); assert.strictEqual($$('.nd-row').length, 3);
  assert.ok(!btn(/^This sequence$/) && btn(/^Clips selected in the Project panel$/) && !shown(field(/^From$/)) && !shown(field(/^Round$/)));
  assert.ok($$('.nd-row')[2].querySelector('input[type=checkbox]').disabled && /1 left out: a marker needs a time/.test(el.textContent), 'no time, no marker – and it says so');
  assert.strictEqual(colour().value, '6', 'the last colour chosen'); assert.ok(/One has its own colour/.test(field(/^Colour/).textContent));
  type($$('.nd-text')[1], 'Louder please');
  btn(/^Add 2 markers$/).click(); await wait(60); assert.ok($$('.nd-row').length === 3 && $('.note-paste').value, 'no clips selected: nothing lost'); assert.deepStrictEqual([ITEMS.a.length, ITEMS.b.length], [0, 0]);
  chosen = ['a', 'b']; btn(/^Add 2 markers$/).click(); await wait(80);
  const want = [[5, 'Too dark', '– Sam', 1], [9, 'Louder please', '– Al', 6]];
  assert.deepStrictEqual([brief(ITEMS.a), brief(ITEMS.b)], [want, want], 'every selected clip, from its own start'); assert.ok(!calls.some(c => c[0] === 'addSequenceMarkers') && !N.rounds().length);
  assert.ok(!$('.note-paste').value && !$$('.nd-row').length, 'and the box is clear'); ITEMS.a.length = ITEMS.b.length = 0;

  // on the sequence: times past its start timecode counted from it; edits and ticks kept while choosing; no round, no line about one
  open(true); await wait(60);
  await paste('From: Sarah <s@x.com>\n\n01:00:10:00 too dark\n01:00:20:00 too loud\n01:00:30:00 [blue] logo\nmusic is lovely');
  assert.ok(btn(/^This sequence$/).classList.contains('on'));
  type($$('.nd-time')[0], '01:00:12:00'); await wait(); type($$('.nd-text')[0], 'Much too dark'); $$('.nd-row')[1].querySelector('input[type=checkbox]').click(); await wait();
  btn(/^Clips selected/).click(); await wait(); assert.deepStrictEqual([$$('.nd-time')[0].value, $$('.nd-text')[0].value], ['00:00:12:00', 'Much too dark']); assert.ok(!$$('.nd-row').some(r => /too loud/.test(r.querySelector('.nd-text').value) && r.querySelector('input').checked));
  btn(/^This sequence$/).click(); await wait(); assert.strictEqual($$('.nd-time')[0].value, '01:00:12:00');
  type(colour(), '3'); await wait(); assert.strictEqual(US.settings.get('markers.colour'), 3);
  btn(/^Add 2 markers$/).click(); await wait(80);
  assert.deepStrictEqual(brief(S.markers), [[12, 'Much too dark', '', 3], [30, 'logo', '', 6]], 'edited, unticked and written colours all honoured'); assert.strictEqual(N.rounds().length, 0); S.markers.length = 0;
  assert.strictEqual($$('.marker-add select.marker-colour')[0].value, '6'); btn(/^Add & export$/).click(); await wait(); assert.strictEqual($$('.marker-add select.marker-colour')[0].value, '3', 'Add & export shows the same last colour'); btn(/^Client notes/).click(); await wait();

  // a checklist: the gear's colour unless one is chosen for this batch; then back to the gear's
  await paste('From: Sarah <s@x.com>\nDate: 15 Dec 2026\n\n0:10 too dark\n[green] 0:20 lovely\n2:30 too loud'); btn(/^A checklist$/).click(); await wait();
  assert.strictEqual(colour().value, 'person'); assert.ok(shown(field(/^From$/))); type(colour(), '7'); await wait();
  // “Both”: two ids for a note with a clip under it, one for the last (no clip there) – each note keeps its own
  US.settings.set('markers.where', 'both'); btn(/^Add 3 notes$/).click(); await wait(120);
  const label = '— Sarah · Round 1 · 15 Dec 2026';
  assert.deepStrictEqual(brief(S.markers), [[10, 'too dark', label, 7], [20, 'lovely', label, 0], [150, 'too loud', label, 7]]); assert.deepStrictEqual(ITEMS.a.map(m => [m.start, m.name]), [[1010, 'too dark'], [1020, 'lovely']]);
  const notes = () => N.rounds()[0].notes, own = i => S.markers.find(m => m.guid === notes()[i].guid), twin = i => ITEMS.a.find(m => 'clip:a:' + m.guid === notes()[i].twin);
  const paired = () => [0, 1, 2].map(i => [own(i) && own(i).name, twin(i) && twin(i).name]);
  assert.deepStrictEqual(paired(), [['too dark', 'too dark'], ['lovely', 'lovely'], ['too loud', undefined]]);
  // done: both turn green, and both are found again under their new ids
  US.settings.set('markers.doneColour', 'green'); $$('.note-row')[0].querySelector('.note-tick').click(); await wait(80);
  assert.deepStrictEqual([own(0).color, twin(0).color], [0, 0]); assert.deepStrictEqual(paired()[0], ['too dark', 'too dark']);
  // the round's name is on both
  const nm = $('.nr-name'); type(nm, 'Final round'); await wait(80); assert.ok(/Final round/.test(own(0).comment) && /Final round/.test(twin(0).comment) && /Final round/.test(own(2).comment));
  // the clip's copy changed elsewhere in the panel (a new id): still found, by its words
  ITEMS.a.find(m => m.name === 'lovely').guid = 'elsewhere'; btn(/^All$/).click(); await wait();
  const row = re => $$('.note-row').find(r => re.test(r.textContent)), openRow = async re => { if (!row(re).querySelector('.note-more')) row(re).querySelector('.note-text').click(); await wait(); };
  await openRow(/lovely/); playhead = 40; btn(/^Move it to the playhead$/, row(/lovely/)).click(); await wait(80);
  assert.deepStrictEqual([own(1).start, twin(1).start, S.markers.length, ITEMS.a.length], [40, 1040, 3, 2], 'moved in both places, nothing left behind');
  playhead = 200; await openRow(/lovely/); btn(/^Move it to the playhead$/, row(/lovely/)).click(); await wait(80);
  assert.deepStrictEqual([own(1).start, notes()[1].twin, ITEMS.a.length], [200, undefined, 1], 'no clip there: on the timeline only');
  // taken off the timeline by hand: the clip's copy is the note's marker now; and deleting the note takes that off
  S.markers = S.markers.filter(m => m.name !== 'too dark'); US.tools.open('home'); US.tools.open('markers', { view: 'notes' }); await wait(80);
  const dark = () => notes().find(n => n.text === 'too dark'); assert.ok(/^clip:a:/.test(dark().guid) && !dark().twin && !dark().gone && dark().start === 10, JSON.stringify(dark()));
  US.ui.confirm = async () => true; await openRow(/too dark/); btn(/^Delete…$/, row(/too dark/)).click(); await wait(80); assert.strictEqual(ITEMS.a.length, 0);
  // a note on both, deleted: both go
  await paste('0:50 trim this'); assert.strictEqual(colour().value, 'person', 'the colour was for that batch'); btn(/^Add 1 note$/).click(); await wait(80); assert.ok(ITEMS.a.length === 1 && S.markers.length === 3);
  await openRow(/trim this/); btn(/^Delete…$/, row(/trim this/)).click(); await wait(80); assert.ok(ITEMS.a.length === 0 && S.markers.length === 2);
  US.settings.set('markers.where', 'sequence');

  // switched off: one line in Add & export, where Search and the tour land; one press brings it back
  N.setOn('notes', false); US.tools.open('home'); US.tools.open('markers', { view: 'notes' }); await wait(40);
  assert.ok(btn(/^Add & export$/).classList.contains('on') && !btn(/^Client notes/) && shown($('.notes-off')) && /which is switched off/.test($('.notes-off').textContent) && $$('.notes-off').length === 1);
  btn(/^Switch it on$/).click(); await wait(40); assert.ok(N.on('notes') && btn(/^Client notes/).classList.contains('on') && !shown($('.notes-off')));
  for (const q of ['paste notes', 'csv', 'edl', 'spreadsheet', 'review export']) assert.ok(US.search.results(q).some(e => e.id === 'setting:client-notes'), 'Search finds it: ' + q);
  assert.ok(!/null|undefined|NaN|\[object/.test(el.textContent), 'stray words'); assert.strictEqual(errors.join(), '');
  console.log('notes: just markers, clips, colours, both, switched off'); process.exit(0);
})().catch(e => { console.error(e.stack); console.error(errors.join('\n')); process.exit(1); });
