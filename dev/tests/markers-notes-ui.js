// The Markers tab's Client notes and More, in jsdom with a stand-in Premiere that keeps its markers: an email pasted,
// checked and added; ticked off; the AI's answer reviewed; carried to a new cut; pictures; and the switches – with the
// marker pad and the list opening just as they did. Run on its own or through markers-notes-ui.test.js.
// The whole panel, its files loaded in the panel's own order (panel-dom.js): loading them by hand hid a file that ran
// before the one it needs.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { w, US, errors, boot } = require('./panel-dom');
w.addEventListener('error', e => errors.push(e.error ? e.error.stack : e.message)); w.addEventListener('unhandledrejection', e => errors.push(String(e.reason && e.reason.stack || e.reason)));
process.on('unhandledRejection', e => errors.push(String(e && e.stack || e)));
const N = US.markerNotes, wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
const clip = (itemId, start, end, i = 0) => ({ itemId, name: itemId + '.mov', start, end, in: i, out: i + end - start, speed: 1 });
const SEQS = { s1: { id: 's1', name: 'Film v1', clips: [clip('a', 0, 100), clip('b', 100, 300)], markers: [] }, s2: { id: 's2', name: 'Film v2', clips: [clip('b', 0, 200), clip('a', 200, 300)], markers: [] } };
let g = 0, playhead = 7; const calls = [];
const info = (s, a) => ({ id: s.id, name: s.name, fps: 25, frame: 0.04, duration: 300, playhead, video: [{ index: 0, name: 'V1', clips: a.clips === false ? [] : s.clips }], audio: [], markers: s.markers.map(m => Object.assign({}, m)).sort((x, y) => x.start - y.start) });
US.host.call = async (fn, a = {}) => {
  calls.push([fn, a]); const s = SEQS[a.seqId];
  switch (fn) {
    case 'context': return US.ctx;
    case 'listSequences': return Object.values(SEQS).map(x => ({ id: x.id, name: x.name }));
    case 'sequenceInfo': return info(s, a);
    case 'storySequenceTiming': return { zero: 0, fps: 25, drop: false };
    case 'addSequenceMarkers': return a.markers.map(m => { const x = { guid: 'g' + (++g), start: m.start, end: m.end || m.start, name: m.name, comment: m.comment || '', color: m.color || 0 }; s.markers.push(x); return x.guid; });
    case 'updateMarkers': { const out = { done: 0, guids: {} }; for (const m of a.markers) { const x = s.markers.find(y => y.guid === m.guid); if (x) { Object.assign(x, m); out.done++; out.guids[m.guid] = m.guid; } } return out; }
    case 'removeSequenceMarkers': s.markers = s.markers.filter(m => !a.guids.includes(m.guid)); return a.guids.length;
    case 'exportFrame': fs.writeFileSync(a.outBase + '.png', 'x'); return a.outBase + '.png';
    default: return fn === 'clipMarkers' ? [] : {};
  }
};
US.refreshContext = async () => {};
const open = id => { US.ctx = { project: { name: 'P', path: path.join(process.env.HOME, 'P.prproj') }, sequence: { id, name: SEQS[id].name, fps: 25, duration: 300 } }; US.bus.emit('context', US.ctx); };
(async () => {
  await boot(); open('s1'); US.tools.open('markers'); await wait();
  const t = { el: w.document.querySelector('.marker-views').closest('.tool'), onShow: () => { US.tools.open('home'); US.tools.open('markers'); } };
  assert.strictEqual(errors.join(), '', 'every file loads in the panel’s order');
  const $ = s => t.el.querySelector(s), $$ = s => Array.from(t.el.querySelectorAll(s)), btn = (re, root = t.el) => Array.from(root.querySelectorAll('button')).find(b => re.test(b.textContent) && !b.closest('.hidden'));
  const type = (el, v, ev = 'change') => { el.value = v; el.dispatchEvent(new w.Event(ev, { bubbles: true })); };
  const seg = re => $$('.marker-views .seg').find(b => re.test(b.textContent));
  // as it always opened: the pad first, nothing of the new things on it
  assert.strictEqual($$('.pad-btn').length, 9); assert.ok(!$('.note-paste'), 'client notes aren’t made until opened');
  assert.deepStrictEqual($$('.marker-views .seg').map(b => b.textContent), ['Pad', 'List', 'Add & export', 'Client notes', 'More']);
  // three views: one shows at a time; which markers is shared by List and Add & export; the pad's message and keys go with you
  const showing = () => ['.pad-btn', '.marker-search', '.marker-out'].map(s => !$(s).closest('.hidden'));
  assert.deepStrictEqual(showing(), [true, false, false]);
  seg(/^List$/).click(); await wait(); assert.deepStrictEqual(showing(), [false, true, false]); assert.ok(!$('.marker-where').classList.contains('hidden'));
  assert.ok(/No markers yet/.test($('.empty').textContent)); btn(/^Add markers$/, $('.empty')).click(); await wait();
  assert.deepStrictEqual(showing(), [false, false, true]); assert.ok(!$('.marker-where').classList.contains('hidden') && btn(/^At every cut$/) && btn(/^Remove duplicates$/));
  assert.ok(/No markers to export yet/.test(t.el.textContent));
  const n0 = SEQS.s1.markers.length; w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: '1', bubbles: true })); await wait(60);
  assert.ok(SEQS.s1.markers.length === n0 + 1, 'the pad’s keys work beside Add & export'); assert.ok(!$('.pad-status').closest('.hidden') && $('.pad-status').textContent, 'and its message shows there');
  assert.ok(/Exports the marker in the List/.test(t.el.textContent)); SEQS.s1.markers.length = n0; g--;
  assert.ok(!$('textarea') && $('.notes-off').classList.contains('hidden'), 'nothing about notes in Add & export while Client notes is on');
  seg(/^Pad$/).click(); await wait(); assert.ok($('.marker-where').classList.contains('hidden') && $('.pad-status').closest('.marker-pane'));
  // an email, pasted and checked
  seg(/Client notes/).click(); await wait();
  type($('.note-paste'), 'From: Sarah Miller <s@x.com>\nDate: 15 Dec 2026\n\n1:18 too dark\naround 2:03ish swap the shot\n\nBigger logo please\nThanks\nSarah', 'input'); await wait(320);
  let rows = $$('.nd-row'); assert.strictEqual(rows.length, 3, t.el.textContent);
  assert.deepStrictEqual(rows.map(r => r.querySelector('input[type=checkbox]').checked), [true, true, false], 'a line with no time isn’t added unless ticked');
  rows[2].querySelector('input[type=checkbox]').click(); await wait();
  btn(/^Add 3 notes$/).click(); await wait(80);
  assert.deepStrictEqual(SEQS.s1.markers.map(m => [m.start, m.name, m.comment, m.color]), [[78, 'too dark', '— Sarah Miller · Round 1 · 15 Dec 2026', 1], [123, 'swap the shot', '— Sarah Miller · Round 1 · 15 Dec 2026', 1]]);
  assert.strictEqual($$('.note-row').length, 3); assert.ok(/0 of 3 finished/.test(t.el.textContent) && seg(/Client notes \(3\)/));
  // a second person's round about the same moment
  btn(/Add another round/).click(); type($('.note-paste'), 'Notes from Tom:\n1:19 too bright', 'input'); await wait(320); btn(/^Add 1 note$/).click(); await wait(80);
  assert.ok(/Also here – Tom \(Round 2\): too bright/.test($('.note-row').textContent), $('.note-row').textContent);
  assert.notStrictEqual(SEQS.s1.markers[2].color, 1, 'another person, another colour');
  // through them one by one, green when done
  US.settings.set('markers.doneColour', 'green');
  btn(/^Start$/).click(); await wait(); assert.ok(calls.some(c => c[0] === 'setPlayhead' && c[1].seconds === 78));
  btn(/^Done, next$/).click(); await wait(60);
  assert.strictEqual(SEQS.s1.markers[0].color, 0); assert.ok(/1 of 4 finished/.test(t.el.textContent) && /too bright/.test($('.note-row.now').textContent));
  assert.strictEqual(N.closedGuids('s1').join(), 'g1', 'Final check doesn’t call it open');
  // where it came from, and a reply
  $('.note-row.now .note-text').click(); await wait(); assert.ok($('.note-source .own') && /1:19 too bright/.test($('.note-source .own').textContent));
  type($('.note-more input.input'), 'Kept – it matches the next shot'); btn(/^Skip$/, $('.note-more')).click(); await wait();
  let copied = ''; US.ui.copy = x => { copied = x; }; btn(/Copy the reply/).click();
  assert.ok(/Done:\n- 00:01:18:00 too dark/.test(copied) && /Not changed:\n- 00:01:19:00 too bright – Kept – it matches/.test(copied), copied);
  // the AI, asked only when pressed; text only; checked before anything is added
  const asked = []; Object.assign(US.ai, { available: () => true, label: () => 'Claude', json: async q => { asked.push(q); return { from: '', date: '', summary: 'One change.', notes: [{ lines: [1], text: 'Hold the shot longer when she talks about her mother.', start: 140, end: -1, how: 'worked', why: 'she says “my mother” at 2:20', who: 'Ruth', kind: 'change', context: '' }] }; } });
  Object.assign(US.story, { timelineTranscript: async () => ({ result: { entries: [{ start: 140, end: 142, text: 'my mother', speakerKey: 'k' }] } }), namesFor: () => new Map([['k', 'Ruth']]) });
  btn(/Add another round/).click(); type($('.note-paste'), 'when she talks about her mum hold it longer', 'input'); await wait(320); assert.strictEqual(asked.length, 0);
  btn(/unclear ones with AI/).click(); await wait(80);
  assert.ok(asked.length === 1 && typeof asked[0].user === 'string' && /my mother/.test(asked[0].user)); assert.ok(/Worked out from the cut/.test($('.nd-row').textContent) && /“when she talks about her mum hold it longer”/.test($('.nd-row').textContent), $('.nd-row').textContent);
  assert.strictEqual(SEQS.s1.markers.length, 3, 'nothing added yet'); btn(/^Add 1 note$/).click(); await wait(80); assert.strictEqual(SEQS.s1.markers[3].start, 140);
  // a new cut: offered there, carried with its ticks
  SEQS.s2.markers = []; open('s2'); await wait(60); assert.ok(/5 client notes on “Film v1”/.test(t.el.textContent), t.el.textContent.slice(0, 600));
  btn(/Bring them to this cut/).click(); await wait(80); btn(/^Put 4 markers on the new cut$/).click(); await wait(80);
  assert.deepStrictEqual(SEQS.s2.markers.map(m => m.start).sort((a, b) => a - b), [23, 40, 278, 279]); assert.strictEqual(SEQS.s1.markers.length, 4, 'the old cut keeps its markers');
  seg(/Client notes/).click(); await wait(60); assert.ok(/2 of 5 finished/.test(t.el.textContent) && !/isn’t on this cut/.test(t.el.textContent));
  // the switches: pictures only when switched on, and only when pressed
  $('.marker-views .icon-btn').click(); const tog = re => $$('.toggle').find(x => re.test(x.textContent)).querySelector('input');
  assert.strictEqual(tog(/Pictures of markers/).checked, false); tog(/Pictures of markers/).click(); seg(/More/).click(); await wait(40);
  assert.ok(!calls.some(c => c[0] === 'exportFrame')); type($$('select').find(s => /still to do/.test(s.textContent) && !s.closest('.hidden')), 'todo'); btn(/^Save the pictures$/).click(); await wait(80);
  assert.strictEqual(calls.filter(c => c[0] === 'exportFrame').length, 2); const dir = path.dirname(calls.find(c => c[0] === 'exportFrame')[1].outBase); assert.ok(/swap the shot/.test(fs.readFileSync(path.join(dir, 'Markers.html'), 'utf8')) && fs.readdirSync(dir).length === 3);
  for (const re of [/^Client notes/, /Carry markers/, /Pictures of markers/]) tog(re).click();
  assert.deepStrictEqual($$('.marker-views .seg').map(b => b.textContent), ['Pad', 'List', 'Add & export'], 'all off: just the three'); assert.ok($$('.pad-btn').length === 9); $('.marker-views .icon-btn').click();
  // sorting, next, replace; and coming back to the panel reads again only when something changed
  t.onShow(); await wait(40); type($('.marker-tools select'), 'name'); await wait(); assert.strictEqual($('.marker-name').value, 'Hold the shot longer when she talks about her mother.'.slice(0, 60)); type($('.marker-tools select'), 'time'); btn(/^Next ›$/).click(); await wait(); assert.ok($('.marker-row.now'));
  assert.strictEqual(JSON.stringify(US.markerKit.replaceIn([{ name: 'A (x)', comment: 'a (X)' }], '(x)', '$&').map(c => c.fields)), JSON.stringify([{ name: 'A $&', comment: 'a $&' }]));
  const realNow = w.Date.now; let ahead = 0; w.Date.now = () => realNow() + ahead; const reads = () => calls.filter(c => c[0] === 'sequenceInfo' && c[1].clips !== false).length;
  let n = reads(); ahead = 10000; t.el.dispatchEvent(new w.Event('pointerenter')); await wait(40); assert.strictEqual(reads(), n, 'nothing changed: no full read'); SEQS.s2.markers.push({ guid: 'x', start: 1, end: 1, name: 'New', comment: '', color: 0 }); ahead = 20000; t.el.dispatchEvent(new w.Event('pointerenter')); await wait(40); assert.strictEqual(reads(), n + 1); assert.strictEqual($$('.marker-row').length, 5); w.Date.now = realNow;
  assert.ok(!/null|undefined|NaN|\[object/.test(t.el.textContent), 'stray words'); assert.strictEqual(errors.join(), '');
  console.log('client notes: pasted, reviewed, ticked, replied, AI, carried, pictures, switches'); process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
