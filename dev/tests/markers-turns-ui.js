// Client notes when things overlap or go wrong: the whole panel in jsdom on the real Resolve commands (resolve/host) and
// the stand-in Resolve, one command at a time as the editors do it. One scenario a run – node markers-turns-ui.js <name> –
// so each fault has its own test (markers-turns-ui.test.js runs them all).
const path = require('path'), assert = require('assert');
const { w, US, errors, boot } = require('./panel-dom');
const Fake = require('./resolve-fake'), HOST = require('../../resolve/host');
process.on('unhandledRejection', e => errors.push('unhandled: ' + String(e && e.stack || e)));
const N = US.markerNotes, F = Fake.make({ projectName: 'T' }), host = HOST.connect({ api: F.resolve });
const ours = x => (x === undefined ? x : JSON.parse(JSON.stringify(x))), eq = (a, b, m) => assert.deepStrictEqual(ours(a), ours(b), m);   // the panel's lists come from another window
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms)), id = o => o.GetUniqueId();
const slow = {}, calls = [], shown = []; let before = null, after = null, chain = Promise.resolve();   // before/after(fn, args): true = the command fails, without or having done its work
US.host.call = (fn, a = {}) => {
  const p = chain.then(async () => {
    calls.push([fn, a]); if (fn === 'context') return US.ctx;
    const no = () => { throw new US.UserError('HOST_SCRIPT', { detail: 'test' }); };
    if (before && before(fn, a)) no();
    await wait(slow[fn] || 0); const r = await host.run(fn, a);
    if (!r.ok) throw new US.UserError(r.error.code, { detail: fn + ': ' + r.error.detail });
    if (after && after(fn, a)) no();
    return r.data;
  });
  chain = p.catch(() => {}); return p;
};
US.refreshContext = async () => {}; US.ui.showError = e => { shown.push(e && (e.code || e.message)); }; US.ui.confirm = async () => true;
const A = F.addMedia('/m/A.mp4', { frames: 5000 }), B = F.addMedia('/m/B.mp4', { frames: 5000 });
const s1 = F.addTimeline('Cut1', [{ item: A, in: 500, out: 3000 }, { item: B, in: 0, out: 1000 }]), s2 = F.addTimeline('Cut2', [{ item: B, in: 0, out: 200 }, { item: A, in: 500, out: 3000 }]);
const open = t => { US.ctx = { project: { name: 'P', path: path.join(process.env.HOME, 'P.prproj') }, sequence: t ? { id: id(t), name: t.GetName(), fps: 25, duration: 100 } : null }; US.bus.emit('context', US.ctx); };
const el = () => w.document.querySelector('.marker-views').closest('.tool'), $$ = s => Array.from(el().querySelectorAll(s));
const btn = (re, root) => Array.from((root || el()).querySelectorAll('button')).find(b => re.test(b.textContent) && !b.closest('.hidden'));
const type = (x, v, ev = 'change') => { x.value = v; x.dispatchEvent(new w.Event(ev, { bubbles: true })); };
const row = re => $$('.note-row').find(r => re.test(r.textContent));
const paste = async t => { const m = btn(/Add another round/); if (m) m.click(); type($$('.note-paste')[0], t, 'input'); await wait(320); };
const marks = o => Object.entries(o._markers).map(([f, m]) => [+f, m.name]).sort((a, b) => a[0] - b[0]), notes = (i = 0) => N.rounds()[i].notes;
const openRow = async re => { if (!row(re).querySelector('.note-more')) row(re).querySelector('.note-text').click(); await wait(); };
const again = async () => { US.tools.open('home'); US.tools.open('markers', { view: 'notes' }); await wait(200); };
const ph = async (t, seconds) => US.host.call('setPlayhead', { seqId: id(t), seconds });
const THREE = 'From: Sarah <s@x.com>\n\n0:10 too dark\n0:20 lovely\n0:30 too loud', ALL3 = [[250, 'too dark'], [500, 'lovely'], [750, 'too loud']], CLIP3 = ALL3.map(([f, n]) => [f + 500, n]);
const three = async where => { US.settings.set('markers.where', where); await ph(s2, 3); await ph(s1, 5); await paste(THREE); btn(/^Add 3 notes/).click(); await wait(300); assert.strictEqual(notes().length, 3); };
const failOn = (name, nth) => { let n = 0; before = fn => fn === name && ++n === nth; };
const refuse = (where, nth) => { const o = where === 'clips' ? A : s1, real = o.AddMarker; let n = 0; o.AddMarker = (...a) => { if (++n !== nth) return real(...a); o.AddMarker = real; return false; }; };   // once
const stopSoon = async ms => { await wait(ms); US.jobs.current.cancelled = true; };
const plainOn = async (text, where) => { await paste(text); btn(/^Just markers$/).click(); await wait(); btn(where).click(); await wait(); };
const many = Array.from({ length: 60 }, (_, i) => `${Math.floor((i + 1) / 60)}:${String((i + 1) % 60).padStart(2, '0')} note ${i + 1}`).join('\n');

const T = {
  // 1: clicked while the sequence is switching: what was clicked is what's done, on its own sequence
  async move() {
    await three('sequence'); await openRow(/too dark/); slow.sequenceInfo = 120; open(s2); await wait(20);
    btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(700);
    eq([marks(s1), marks(s2)], [[[125, 'too dark'], ALL3[1], ALL3[2]], []]); assert.strictEqual(notes()[0].start, 5);
    slow.sequenceInfo = 0; open(s1); await wait(150); assert.ok(notes().every(n => !n.gone && s1._markers[Math.round(n.start * 25)].customData === n.guid), 'each note still holds its marker');
  },
  async delete() {
    await three('both'); await openRow(/too dark/); slow.sequenceInfo = 120; open(s2); await wait(20);
    btn(/^Delete…/, row(/too dark/)).click(); await wait(700);
    eq([marks(s1), marks(A), notes().length], [ALL3.slice(1), CLIP3.slice(1), 2]);
  },
  async rename() {
    await three('both'); slow.sequenceInfo = 120; open(s2); await wait(20); type($$('.nr-name')[0], 'Final'); await wait(700);
    for (const o of [s1, A]) assert.ok(Object.values(o._markers).every(m => /Final/.test(m.note)), JSON.stringify(o._markers)); assert.strictEqual(N.rounds()[0].name, 'Final');
  },
  async close() {
    await three('both'); await openRow(/too dark/); slow.sequenceInfo = 120; btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(20); open(null); await wait(700);
    eq([shown, marks(s1), marks(A)], [[], [[125, 'too dark'], ALL3[1], ALL3[2]], [[625, 'too dark'], CLIP3[1], CLIP3[2]]]);
  },
  async moveFails() {
    await three('both'); await openRow(/too dark/); failOn('addSequenceMarkers', 1); btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(200);
    eq([shown, marks(s1), marks(A), notes()[0].start], [['HOST_SCRIPT'], ALL3, CLIP3, 10], 'the old marker is only taken off once the new one is on');
    before = null; const at = calls.length; btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(200);
    const did = calls.slice(at).map(c => c[0]); assert.ok(did.indexOf('addSequenceMarkers') < did.indexOf('removeSequenceMarkers')); eq(marks(A)[0], [625, 'too dark']);
    btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(200); eq([marks(s1)[0], marks(A)[0], marks(A).length], [[125, 'too dark'], [625, 'too dark'], 3], 'already there: not moved on by a frame');
  },
  // 2: a box just ticked keeps the focus, and the keys work on
  async keys() {
    await three('sequence'); const tick = row(/too dark/).querySelector('.note-tick'); tick.focus(); tick.click(); await wait(50); assert.strictEqual(w.document.activeElement, tick);
    const key = (t, k) => { const e = new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); t.dispatchEvent(e); return e.defaultPrevented; };
    assert.ok(key(tick, 'n')); await wait(); assert.ok(row(/lovely/).classList.contains('now')); assert.ok(key(tick, 'd')); await wait(50); eq(notes().map(n => n.status), ['done', 'done', 'todo']);
    assert.ok(!key(tick, ' '), 'Space is still the box’s'); await openRow(/too loud/); assert.ok(!key(row(/too loud/).querySelector('.note-reply'), 'd'), 'typing stays typing');
    US.tools.open('markers', { view: 'list' }); await wait(80); const box = $$('.marker-row input[type=checkbox]')[0], n = marks(s1).length; key(box, '1'); await wait(80); assert.strictEqual(marks(s1).length, n + 1, 'the pad’s keys too');
  },
  // 3: just markers, stopped or failed half-way, then Add again
  async plainClips() {
    await plainOn('0:10 one\n0:20 two', /^Clips selected/); F.selected = [A, B]; slow.addClipMarkers = 100; btn(/^Add 2 markers/).click(); await stopSoon(60); await wait(250);
    eq([marks(A).length, marks(B).length], [2, 0]); assert.ok(/Already on “A\.mp4”\. Add goes on with the rest/.test(el().textContent), el().textContent.slice(-500));
    type($$('.note-choices select')[0], '3'); await wait(); btn(/^Add 2 markers/).click(); await wait(400);
    eq([marks(A), marks(B)], [[[250, 'one'], [500, 'two']], [[250, 'one'], [500, 'two']]]); assert.strictEqual($$('.note-paste')[0].value, '');
  },
  async plainSequence() {
    await plainOn(many, /^This sequence$/); failOn('addSequenceMarkers', 2); btn(/^Add 60 markers/).click(); await wait(300); assert.strictEqual(marks(s1).length, 50); assert.ok(/50 of 60 markers are on “Cut1” already/.test(el().textContent));
    // changed in between: one of the rest gets other words, and there's one more line in the message
    before = null; type($$('.nd-text')[54], 'other words'); type($$('.note-paste')[0], many + '\n1:05 one more', 'input'); await wait(320); btn(/^Add 61 markers/).click(); await wait(300);
    const m = marks(s1); assert.strictEqual(m.length, 61); assert.strictEqual(new Set(m.map(x => x[1])).size, 61); assert.ok(m.some(x => x[1] === 'other words'));
  },
  async plainLanded() {   // the command failed after doing its work: what went on is found
    await plainOn('0:10 one\n0:20 two', /^This sequence$/); let n = 0; after = fn => fn === 'addSequenceMarkers' && ++n === 1; btn(/^Add 2 markers/).click(); await wait(250); btn(/^Add 2 markers/).click(); await wait(250);
    eq(marks(s1), [[250, 'one'], [500, 'two']]);
    await plainOn('0:10 one\n0:20 two', /^Clips selected/); F.selected = [A]; n = 0; after = fn => fn === 'addClipMarkers' && ++n === 1; btn(/^Add 2 markers/).click(); await wait(250); btn(/^Add 2 markers/).click(); await wait(250);
    eq(marks(A), [[250, 'one'], [500, 'two']]);
  },
  async plainUndone() {   // undone by hand before Add again: those go on again
    await plainOn(many, /^This sequence$/); failOn('addSequenceMarkers', 2); btn(/^Add 60 markers/).click(); await wait(300); before = null; s1.DeleteMarkerAtFrame(25); s1.DeleteMarkerAtFrame(50); btn(/^Add 60 markers/).click(); await wait(300); assert.strictEqual(marks(s1).length, 60);
  },
  async target() {   // another place in between gets them all; back at the first, only the rest
    await plainOn('0:10 one\n0:20 two', /^Clips selected/); F.selected = [A, B]; failOn('addClipMarkers', 2); btn(/^Add 2 markers/).click(); await wait(200); before = null;
    btn(/^This sequence$/).click(); await wait(); failOn('addSequenceMarkers', 1); btn(/^Add 2 markers/).click(); await wait(200); before = null; eq(marks(s1), []);
    btn(/^Clips selected/).click(); await wait(); btn(/^Add 2 markers/).click(); await wait(250); eq([marks(A).length, marks(B).length, marks(s1).length], [2, 2, 0]);
  },
  async listThenPlain() {
    US.settings.set('markers.where', 'both'); await paste(THREE); failOn('addSequenceMarkers', 2); btn(/^Add 3 notes/).click(); await wait(250); before = null;
    btn(/^Just markers$/).click(); await wait(); btn(/^Add 3 markers/).click(); await wait(300); eq([marks(s1), marks(A)], [ALL3, CLIP3]);
  },
  async plainThenList() {
    US.settings.set('markers.where', 'both'); await plainOn(THREE, /^This sequence$/); failOn('addSequenceMarkers', 2); btn(/^Add 3 markers/).click(); await wait(250); before = null;
    btn(/^A checklist$/).click(); await wait(); btn(/^Add 3 notes/).click(); await wait(350);
    eq([marks(s1), marks(A)], [ALL3, CLIP3]); for (const o of [s1, A]) assert.ok(Object.values(o._markers).every(m => /— Sarah · Round 1/.test(m.note)), 'the plain one became the round’s'); assert.ok(notes().every(n => n.guid && n.twin && !n.gone));
  },
  // 4: a round removed while another is added
  async removeOther() {
    await three('both'); await paste('From: Tom <t@x.com>\n\n0:40 a\n0:45 b\n0:50 c'); slow.addSequenceMarkers = 60; btn(/^Add 3 notes/).click(); await wait(40);
    row(/lovely/).querySelector('.note-tick').click(); btn(/^Remove…/, $$('.note-round')[0]).click(); await wait(700);
    eq(N.rounds().map(r => [r.from, r.notes.length]), [['Tom', 3]]); eq(marks(s1).map(m => m[1]), ['a', 'b', 'c']); assert.strictEqual(marks(A).length, 3);
  },
  async removeOwn() {
    US.settings.set('markers.where', 'both'); await paste(THREE.replace(/$/, '\n0:35 four\n0:40 five\n0:45 six')); slow.addSequenceMarkers = 60; btn(/^Add 6 notes/).click(); await wait(80); US.bus.emit('context', US.ctx); US.tools.open('home'); US.tools.open('markers', { view: 'notes' });
    for (let i = 0; i < 20 && !$$('.note-round').length; i++) await wait(10);
    btn(/^Remove…/, $$('.note-round')[0]).click(); await wait(900); eq([N.rounds(), marks(s1), marks(A)], [[], [], []]); assert.ok(calls.filter(c => c[0] === 'addSequenceMarkers').length < 6, 'it stopped adding'); eq(shown, []);
  },
  // 5: a checklist left half-way goes on with the same round
  async resume() {
    US.settings.set('markers.where', 'both'); await paste(THREE + '\n- Bigger logo'); failOn('addSequenceMarkers', 2); btn(/^Add 4 notes/).click(); await wait(300); before = null;
    assert.ok(/“Round 1” was left half-way: 1 of 3 markers is on “Cut1”\. Add goes on with the rest – nothing is added twice/.test(el().textContent), el().textContent.slice(-600));
    type($$('.nd-text')[1], 'really lovely'); $$('.nd-row')[2].querySelector('input[type=checkbox]').click(); await wait(); btn(/^Add 3 notes/).click(); await wait(350);
    eq(N.rounds().map(r => [r.name, r.notes.map(n => n.text)]), [['Round 1', ['too dark', 'really lovely', 'Bigger logo']]]); eq(marks(s1), [[250, 'too dark'], [500, 'really lovely']]); assert.strictEqual(marks(A).length, 2);
    // another message after one left half-way is its own round
    await paste('0:50 a\n0:55 b'); failOn('addSequenceMarkers', 2); btn(/^Add 2 notes/).click(); await wait(250); before = null; type($$('.note-paste')[0], '1:00 other', 'input'); await wait(320); btn(/^Add 1 note$/).click(); await wait(250); eq(N.rounds().map(r => r.notes.length), [3, 2, 1]);
  },
  async stopOnce() {
    US.settings.set('markers.where', 'both'); await paste(THREE); slow.addSequenceMarkers = 60; btn(/^Add 3 notes/).click(); await stopSoon(90); await wait(250); const n = marks(s1).length; assert.ok(n >= 1 && n < 3, 'one Stop is enough: ' + n); assert.ok(!US.jobs.current);
    btn(/^Add 3 notes/).click(); await wait(500); eq([marks(s1), marks(A), N.rounds().length], [ALL3, CLIP3, 1]);
  },
  // 6: the timeline's marker deleted, then back with Undo: the pair again – but never with a stranger
  async undo() {
    await three('both'); US.settings.set('markers.doneColour', 'green'); const was = s1._markers[250]; s1.DeleteMarkerAtFrame(250); await again(); assert.ok(/^clip:/.test(notes()[0].guid)); s1._markers[250] = was; await again();
    row(/too dark/).querySelector('.note-tick').click(); await wait(200); eq([s1._markers[250].color, A._markers[750].color], ['Green', 'Green']);
  },
  // 7: a marker another program made has no id of ours: Resolve's commands call it “frame:750”
  async frame() {
    await three('both'); US.settings.set('markers.doneColour', 'green'); A._markers[750].customData = ''; row(/too dark/).querySelector('.note-tick').click(); await wait(200); eq([shown, A._markers[750].color], [[], 'Green']);
    A._markers[1000].customData = 'their:own:id'; A._markers[1250].customData = ''; const item = id(A), seqId = id(s1);
    const u = await US.host.call('updateMarkers', { seqId, markers: [{ guid: `clip:${item}:their:own:id`, name: 'Theirs' }] }); eq([u.done, A._markers[1000].name], [1, 'Theirs']);
    assert.strictEqual(await US.host.call('removeSequenceMarkers', { seqId, guids: [`clip:${item}:frame:1250`] }), 1); assert.ok(!A._markers[1250]);
  },
  // A: only an id that wasn't there before is ours: the same words at the same time, from before, are the user's
  async stranger() {
    US.settings.set('markers.where', 'both'); const two = '0:02 one\n0:03 two', s3 = F.addTimeline('Cut3', [{ item: A, in: 500, out: 3000 }]);
    await plainOn(two, /^This sequence$/); btn(/^Add 2 markers/).click(); await wait(250); const clip = marks(A); eq(clip, [[550, 'one'], [575, 'two']]);
    open(s3); await wait(150); await plainOn(two, /^This sequence$/); failOn('addSequenceMarkers', 1); btn(/^Add 2 markers/).click(); await wait(250); before = null; eq([marks(A), marks(s3)], [clip, []], 'the user’s own are left alone');
    btn(/^Add 2 markers/).click(); await wait(250); eq([marks(A).length, marks(s3)], [4, [[50, 'one'], [75, 'two']]], 'and never counted as the new ones');
  },
  async strangerSequence() {
    const two = '0:02 one\n0:03 two'; await plainOn(two, /^This sequence$/); btn(/^Add 2 markers/).click(); await wait(250); await plainOn(two, /^This sequence$/); failOn('addSequenceMarkers', 1); btn(/^Add 2 markers/).click(); await wait(250); before = null;
    assert.ok(!/are on “Cut1” already/.test(el().textContent)); btn(/^Add 2 markers/).click(); await wait(250); assert.strictEqual(marks(s1).length, 4);
  },
  async repeated() {   // the same line twice, over a clip with picture and sound: each note gets its own marker, never both
    for (const where of ['sequence', 'clips', 'both']) {
      US.settings.set('markers.where', where); await plainOn('0:10 trim\n0:10 trim\n0:20 other', /^This sequence$/); refuse(where, 3); btn(/^Add 3 markers/).click(); await wait(300); btn(/^A checklist$/).click(); await wait(); btn(/^Add 3 notes/).click(); await wait(400);
      for (const o of where === 'both' ? [s1, A] : [where === 'clips' ? A : s1]) eq(marks(o).map(m => m[1]), ['trim', 'trim', 'other']);
      assert.ok(notes().every(n => n.guid && !!n.twin === (where === 'both')), JSON.stringify(notes())); btn(/^Remove…/, $$('.note-round')[0]).click(); await wait(300); eq([marks(s1), marks(A)], [[], []]);
    }
  },
  // B: a note that's on isn't changed in the box; one changed in the text is a new note, and it says so
  async editOn() {
    for (const as of [/^A checklist$/, /^Just markers$/]) for (const where of ['sequence', 'clips', 'both']) {
      US.settings.set('markers.where', where); await paste(THREE); btn(as).click(); await wait(); refuse(where, 2); btn(/^Add 3/).click(); await wait(250);
      const r = $$('.nd-row')[0]; assert.ok(/Already on/.test(r.textContent) && Array.from(r.querySelectorAll('input')).every(i => i.disabled) && r.querySelector('input').checked, r.outerHTML); assert.ok(!/Already on/.test($$('.nd-row')[1].textContent) && !$$('.nd-text')[1].disabled);
      type($$('.note-paste')[0], THREE.replace('too dark', 'much too dark'), 'input'); await wait(320); type($$('.note-paste')[0], THREE, 'input'); await wait(320); assert.ok($$('.nd-text')[0].disabled && /nothing is added twice/.test(el().textContent), 'typed and put back: still on');
      type($$('.note-paste')[0], THREE.replace('too dark', 'much too dark') , 'input'); await wait(320); assert.ok(!$$('.nd-text')[0].disabled); refuse(where, 2); btn(/^Add 3/).click(); await wait(250);
      assert.ok(/1 of 3 markers is on/.test(el().textContent) && /A line you have changed in the text is a new note, and the marker it had stays/.test(el().textContent) && !/added twice/.test(el().textContent), el().textContent.slice(-500));
      btn(/^Add 3/).click(); await wait(300); for (const o of where === 'both' ? [s1, A] : [where === 'clips' ? A : s1]) eq(marks(o).map(m => m[1]), ['too dark', 'much too dark', 'lovely', 'too loud']); for (const o of [s1, A]) for (const f of Object.keys(o._markers)) o.DeleteMarkerAtFrame(+f);
    }
  },
  // C: where the marker is, not where it was when the list was read
  async moveStale() {
    await three('both'); await openRow(/too dark/); await ph(s1, 10); s1._markers[600] = s1._markers[250]; delete s1._markers[250]; btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(300); eq([marks(s1), marks(A)], [ALL3, CLIP3]);
  },
  async moveStaleSequence() {
    await three('sequence'); await openRow(/too dark/); await ph(s1, 10); s1._markers[600] = s1._markers[250]; delete s1._markers[250]; btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(300); eq(marks(s1), ALL3);
  },
  async moveStaleClips() {
    await three('clips'); await openRow(/too dark/); await ph(s1, 10); A._markers[1100] = A._markers[750]; delete A._markers[750]; btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(300); eq([marks(s1), marks(A)], [[], CLIP3]);
  },
  // D: Add waits behind a slow read, and the text is typed in meanwhile
  async lateRids() {
    US.settings.set('markers.where', 'both'); await paste(THREE); slow.sequenceInfo = 600; US.bus.emit('context', US.ctx); US.tools.open('home'); US.tools.open('markers', { view: 'notes' }); await wait(20); failOn('addSequenceMarkers', 2); btn(/^Add 3 notes/).click(); await wait(30);
    type($$('.note-paste')[0], THREE + '\n0:35 four', 'input'); await wait(3200); slow.sequenceInfo = 0; before = null; btn(/^Add 4 notes/).click(); await wait(500); eq([N.rounds().map(r => r.notes.length), marks(s1).length, marks(A).length], [[4], 4, 4]);
  },
  // E: a move that fails half-way leaves nothing behind – and what couldn't be taken off is, next time
  async halfMove() {
    await three('both'); await openRow(/too dark/); const real = s1.AddMarker; let n = 0; s1.AddMarker = (...a) => (++n === 1 ? false : real(...a)); btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(300); eq([marks(s1), marks(A), notes()[0].off], [ALL3, CLIP3, undefined]);
    btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(300); eq([marks(s1)[0], marks(A)[0], marks(A).length], [[125, 'too dark'], [625, 'too dark'], 3]);
  },
  async moveOff() {
    for (const next of [/Move it to the playhead/, /^Delete…/]) {
      await three('both'); const i = N.rounds().length - 1; await openRow(/too dark/); before = fn => fn === 'removeSequenceMarkers'; btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(300); before = null;
      eq([marks(A).length, notes(i)[0].off.length], [4, 1]); await again(); await openRow(/too dark/); btn(next, row(/too dark/)).click(); await wait(300); const gone = next.source[0] === '^' ? 1 : 0; eq([marks(s1).length, marks(A).length], [3 - gone, 3 - gone]);
      btn(/^Remove…/, $$('.note-round')[0]).click(); await wait(300); eq([marks(s1), marks(A)], [[], []]);
    }
  },
  // F: another message says nothing about the one before it
  async otherText() {
    await plainOn('0:10 one\n0:20 two', /^Clips selected/); F.selected = [A, B]; failOn('addClipMarkers', 2); btn(/^Add 2 markers/).click(); await wait(200); before = null; assert.ok(/Already on “A/.test(el().textContent)); type($$('.note-paste')[0], '0:40 quite another message', 'input'); await wait(320); assert.ok(!/Already on|added twice/.test(el().textContent));
  },
  // G: half a checklist, finished as plain markers: the round is only taken away when asked, and the markers stay
  async offer() {
    US.settings.set('markers.where', 'both'); await paste(THREE); failOn('addSequenceMarkers', 2); btn(/^Add 3 notes/).click(); await wait(250); before = null; btn(/^Just markers$/).click(); await wait(); btn(/^Add 3 markers/).click(); await wait(300);
    assert.strictEqual(N.rounds().length, 1); const t = Array.from(w.document.querySelectorAll('.toast')).find(x => /half-added round is still in the checklist/.test(x.textContent)); assert.ok(t && /Round 1/.test(t.textContent)); btn(/^Remove the round$/, t).click(); await wait(300);
    eq([N.rounds(), marks(s1), marks(A)], [[], ALL3, CLIP3]); for (const o of [s1, A]) assert.ok(Object.values(o._markers).every(m => !/Round/.test(m.note)), 'plain ones now');
  },
  // a move Resolve refuses puts the old marker back under a new id: Delete still takes it
  async refusedThenDelete() {
    await three('sequence'); await openRow(/too dark/); refuse('sequence', 1); btn(/Move it to/, row(/too dark/)).click(); await wait(400);
    await openRow(/too dark/); btn(/^Delete…/, row(/too dark/)).click(); await wait(400); eq([marks(s1), notes().length], [ALL3.slice(1), 2]);
  },
  // … and says what goes with it first, as the round is when it's pressed; No keeps it all
  async offerAsks() {
    US.settings.set('markers.where', 'both'); await paste(THREE + '\n\n- Make the logo bigger'); failOn('addSequenceMarkers', 2); btn(/^Add 4 notes/).click(); await wait(250); before = null; btn(/^Just markers$/).click(); await wait(); btn(/^Add 3 markers/).click(); await wait(300);
    const t = Array.from(w.document.querySelectorAll('.toast')).find(x => /still in the checklist/.test(x.textContent)), n = notes().find(x => x.start === 10); n.status = 'done'; n.reply = 'Graded it'; N.save(N.rounds());
    const was = JSON.stringify(N.rounds()); let asked = ''; US.ui.confirm = async o => { asked = o.text; return false; }; btn(/^Remove the round$/, t).click(); await wait(300);
    assert.ok(/1 reply you wrote, 1 tick or skip, 1 note without a time/.test(asked), asked); eq([JSON.stringify(N.rounds()), marks(s1)], [was, ALL3], 'No changes nothing');
  },
  // H: plain markers taken into a checklist: one that couldn't be told whose it is, is told by the next Add
  async adoptFails() {
    US.settings.set('markers.where', 'both'); await plainOn(THREE, /^This sequence$/); failOn('addSequenceMarkers', 3); btn(/^Add 3 markers/).click(); await wait(250); btn(/^A checklist$/).click(); await wait(); failOn('updateMarkers', 3); btn(/^Add 3 notes/).click(); await wait(300); before = null; assert.ok(!/Round 1/.test(s1._markers[500].note));
    btn(/^Add 3 notes/).click(); await wait(400); eq([marks(s1), marks(A), N.rounds().length], [ALL3, CLIP3, 1]); for (const o of [s1, A]) assert.ok(Object.values(o._markers).every(m => /— Sarah · Round 1/.test(m.note)), JSON.stringify(o._markers));
  },
  // the everyday way, wherever markers go
  async ordinary() {
    US.settings.set('markers.doneColour', 'green');
    for (const where of ['sequence', 'clips', 'both']) {
      const own = where !== 'clips', clip = where !== 'sequence'; await three(where); eq([marks(s1), marks(A)], [own ? ALL3 : [], clip ? CLIP3 : []]);
      row(/lovely/).querySelector('.note-tick').click(); await wait(100); for (const [o, f, on] of [[s1, 500, own], [A, 1000, clip]]) if (on) assert.strictEqual(o._markers[f].color, 'Green');
      await openRow(/too dark/); btn(/Move it to the playhead/, row(/too dark/)).click(); await wait(200); eq([marks(s1)[0] || 0, marks(A)[0] || 0], [own ? [125, 'too dark'] : 0, clip ? [625, 'too dark'] : 0]);
      await openRow(/too loud/); btn(/^Delete…/, row(/too loud/)).click(); await wait(200); eq([marks(s1).length, marks(A).length], [own ? 2 : 0, clip ? 2 : 0]);
      btn(/^Remove…/, $$('.note-round')[0]).click(); await wait(200); eq([marks(s1), marks(A), N.rounds(), shown], [[], [], [], []]);
    }
  },
  // 8: the sequence is open but couldn't be read: it says so, and one press tries again
  async unread() {
    before = fn => fn === 'sequenceInfo'; await again(); await paste(THREE); assert.ok(!$$('.nd-row').length && /can’t be listed yet: the sequence couldn’t be read/.test($$('.note-paste')[0].closest('.card').textContent), el().textContent.slice(-400));
    before = null; btn(/^Read it again$/).click(); await wait(100); assert.strictEqual($$('.nd-row').length, 3);
  }
};
module.exports = Object.keys(T);
if (require.main === module) (async () => {
  await boot(); US.settings.set('markers.notesAs', 'checklist'); open(s1); US.tools.open('markers', { view: 'notes' }); await wait(80);
  await T[process.argv[2]](); assert.ok(!/null|undefined|NaN|\[object/.test(el().textContent), 'stray words'); eq(errors, []); process.exit(0);
})().catch(e => { console.error(e.stack, '\nshown', shown, errors); process.exit(1); });
