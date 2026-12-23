/* JMG Ultra Studio – Markers › Client notes and More: the screens (logic: js/tools/35-markers-notes.js). Client notes is
   the one place notes are pasted: as a checklist, or just as markers (on the sequence or the selected clips). They sit beside
   the marker pad and the list, never above them: Markers opens as it always did, and the gear chooses which of these
   are there at all. Each is made the first time it's opened, and nothing here reads the sequence until it's shown. */
(function () {
  'use strict';
  // the panel loads js/tools in name order: this file's name puts it after 35-markers-notes.js and before 35-markers.js
  const US = window.US, h = US.h, ui = US.ui, N = US.markerNotes;
  const K = () => US.markerKit;
  const RES = US.app.is('resolve');
  const job = (title, fn) => US.jobs.run({ title, tool: 'markers' }, fn);
  const hex = c => (K().COLOURS[c] || K().COLOURS[0]).hex;
  const keep = s => (US.keep ? US.keep(String(s == null ? '' : s)) : String(s == null ? '' : s));
  const jump = (seqId, seconds) => US.host.call('setPlayhead', { seqId, seconds }).catch(e => ui.showError(e));
  const curSeq = () => US.ctx && US.ctx.sequence;
  const noSeq = () => new US.UserError('NO_SEQUENCE', { title: 'No sequence is open.', action: 'Open one in the Timeline.' });

  /** The open sequence without its clips – quick, whatever its length: timing, length, playhead and markers. */
  async function light(seqId) {
    const [info, timing] = await Promise.all([US.host.call('sequenceInfo', { seqId, clips: false }), US.host.call('storySequenceTiming', { seqId }).catch(() => ({ zero: 0 }))]);
    const fps = info.fps || 25;
    return { id: seqId, name: info.name, fps, frame: info.frame || 1 / fps, zero: timing.zero || 0, drop: timing.drop != null ? !!timing.drop : !!info.drop, duration: info.duration, playhead: info.playhead, info, markers: info.markers || [] };
  }
  /** What the markers look like now, to tell whether they changed. */
  const stamp = ms => (ms || []).map(m => [m.guid, Math.round(m.start * 1000), Math.round((m.end || 0) * 1000), m.name, m.comment, m.color].join('|')).join('\n');

  /* ---------- the gear: what the tab shows ---------- */
  function featuresCard(onChange) {
    return ui.card(h('div.card-title', 'What this tab shows'), h('div.field-hint', 'The Pad, the List and Add & export are always here. Switch the rest on or off.'),
      N.FEATURES.map(f => ui.toggle({ label: f.name, hint: f.hint, value: N.on(f.id), onChange: x => { N.setOn(f.id, x); onChange(f.id); } })),
      ui.field('When a client note is done, its marker', ui.segmented({ value: US.settings.get('markers.doneColour', 'keep'), onChange: x => US.settings.set('markers.doneColour', x), options: [{ value: 'keep', label: 'Stays as it is' }, { value: 'green', label: 'Turns green' }] })),
      ui.field('Colour of new client notes', ui.segmented({ value: US.settings.get('markers.noteColour', 'person'), onChange: x => US.settings.set('markers.noteColour', x), options: [{ value: 'person', label: 'One for each person' }, { value: 'red', label: 'All red' }] }), 'A colour written in the notes – [blue] – always wins.'));
  }

  /* ---------- client notes ---------- */
  function notesPane({ onCarry, onCount }) {
    const el = h('div.marker-pane');
    const F = { status: 'todo', round: '', who: '' };
    const looked = new Set();   // notes whose clip copy has been looked for, so a big sequence's clips are read once for them, not every time
    let seq = null, xs = [], cur = '', err = null, draft = null, open = new Set(), busy = false, tokens = 0;
    const checklist = h('div'), addBox = h('div'), elsewhere = h('div'), roundsBox = h('div');
    const tcOf = (t, s = seq) => K().tc(t, s ? s.fps : 25, s ? s.zero : 0, s ? s.drop : false);
    const keyOf = x => x.round.id + '/' + x.note.id;
    const list = st => N.rounds(st);
    const personOf = x => x.note.who || x.round.from || '';
    const chosen = () => xs.filter(x => (!F.round || x.round.id === F.round) && (!F.who || personOf(x) === F.who));
    const fits = x => F.status === 'all' || x.note.status === F.status;
    const stay = new Set();   // notes just ticked (or unticked): their rows stay where they are until the list is let go (hold, below)
    const shown = () => chosen().filter(x => fits(x) || stay.has(keyOf(x)));
    const curNote = () => xs.find(x => keyOf(x) === cur);
    /* What changes or reads markers goes one at a time: a marker can get a new id with every change, and two at once – two
       quick ticks, or a tick while the markers are read – could each be left holding the other's old one. */
    let marks = Promise.resolve();
    const inTurn = fn => { const p = marks.then(fn); marks = p.catch(() => {}); return p; };

    async function read() {
      const token = ++tokens, s = curSeq(); err = null;
      if (!s) { seq = null; xs = []; stay.clear(); err = noSeq(); draw(); return; }
      const same = !!seq && seq.id === s.id;
      await inTurn(async () => {
        if (token !== tokens) return;
        const st = N.store(), mine = N.notesOn(s.id, list(st));
        try {
          // only notes on the clips themselves need the clips read
          const full = mine.some(x => /^clip:/.test(String(x.note.guid || ''))), now = full ? await K().readSequence(s.id, { clipMarkers: true }) : await light(s.id);
          if (token !== tokens) return;
          seq = now; xs = mine;
          let moved = N.relink(xs, now.markers);
          const lost = xs.filter(x => x.note.gone && x.note.twin && !looked.has(s.id + keyOf(x)));
          if (lost.length && !full) {   // off the timeline: is its copy still on the clip?
            const all = await K().readSequence(s.id, { clipMarkers: true }); if (token !== tokens) return;
            lost.forEach(x => looked.add(s.id + keyOf(x))); moved = N.relink(xs, all.markers) || moved;
          }
          if (moved) { saveIn(st); xs = N.notesOn(s.id, list(st)); }
        } catch (e) { if (token !== tokens) return; seq = null; xs = mine; err = e; }
      });
      if (same) await US.markerDone.idle(checklist);   // rows may come and go: not in the middle of a tick
      if (token !== tokens) return;
      if (!same) stay.clear();
      if (!curNote()) cur = '';
      draw();
    }
    /* Work on markers waits its turn, and by then another sequence (or project) may be open, or the note gone: so it takes
       what was clicked – the note, its sequence's id, the project's store – and looks the note up again when it starts. */
    const isNow = st => st === N.store();
    /** A stored round as it is now (the one on screen when it's there); null when it has been removed. */
    function roundNow(id, st) { const r = list(st).find(y => y.id === id); if (!r) return null; const on = isNow(st) && xs.find(x => x.round.id === id); return on ? on.round : r; }
    function noteNow(x, st, seqId) { const round = roundNow(x.round.id, st), note = round && round.notes.find(n => n.id === x.note.id); return note && note.seqId === seqId ? { round, note } : null; }
    /** Saves the stored rounds with the ones on screen, and those given, in place. One that has been removed isn't brought back. */
    function saveIn(st, rs = []) { const m = new Map((isNow(st) ? xs.map(x => x.round) : []).concat(rs).map(r => [r.id, r])); N.save(list(st).map(r => m.get(r.id) || r), st); if (isNow(st) && onCount) onCount(); }
    const saveNow = () => saveIn(N.store());

    async function setMarker(x, fields, seqId, st) {
      const g = x.note.guid; if (!g || x.note.gone) return;
      const r = await US.host.call('updateMarkers', { seqId, markers: [Object.assign({ guid: g }, fields)] }), to = (r && r.guids && r.guids[g]) || g;
      x.note.guid = to;
      // our own change isn't news: changed() compares with these
      if (seq && seq.id === seqId) for (const ms of new Set([seq.markers, seq.info && seq.info.markers])) for (const m of ms || []) if (m.guid === g) Object.assign(m, fields, { guid: to });
      await setTwins([x], () => fields, seqId, st);
    }
    /** The notes whose marker also has a copy on its clip, with the copies' ids as they are now; one that isn't on its clip any more is let go. words: what the copies say, when the note has just changed. */
    async function findTwins(those, st, words = x => N.commentOf(x.round, x.note)) {
      const by = new Map(), taken = new Set(list(st).flatMap(r => r.notes.map(n => n.twin)).filter(Boolean));
      for (const x of those) { const id = N.clipOf(x.note.twin); if (!id) continue; if (!by.has(id)) by.set(id, []); by.get(id).push(x); }
      const out = [];
      for (const [id, its] of by) {
        let ms = []; try { ms = (await US.host.call('clipMarkers', { id })) || []; } catch (e) { if (e.code !== 'NOT_FOUND') throw e; /* the clip has left the project, and its markers with it */ }
        for (const x of its) { const g = N.twinIn(x.note, words(x), id, ms, taken); if (g) { taken.add(g); x.note.twin = g; out.push(x); } else delete x.note.twin; }
      }
      return out;
    }
    async function setTwins(those, fields, seqId, st, words) {
      try {
        const ts = await findTwins(those, st, words); if (!ts.length) return;
        const r = await US.host.call('updateMarkers', { seqId, markers: ts.map(x => Object.assign({ guid: x.note.twin }, fields(x))) });
        for (const x of ts) if (r && r.guids && r.guids[x.note.twin]) x.note.twin = r.guids[x.note.twin];
      } catch (e) { saveIn(st, those.map(x => x.round)); throw e; }   // the timeline's marker has changed already, and may have a new id
    }
    /** Only the note's row and the numbers change; the row stays where it is for now. */
    function setStatus(x, status) {
      const n = x.note, was = n.status; if (was === status) return;
      n.status = status; if (status === 'done') n.doneAt = N.today(); else delete n.doneAt;
      stay.add(keyOf(x)); saveNow(); hold.wait();
      const row = rowOf(keyOf(x)); if (row) { row._sync(); US.markerDone.tick(row); }
      drawHead(); countRounds();
      if (status === 'done' && was === 'todo' && x.round.notes.every(y => y.status !== 'todo')) US.markerDone.round(card, `${x.round.name} – all done`);
      if (US.settings.get('markers.doneColour', 'keep') === 'green' && (was === 'done') !== (status === 'done')) {
        const st = N.store(), seqId = n.seqId;   // the colour goes by what the note says when its turn comes
        inTurn(async () => { const y = noteNow(x, st, seqId); if (!y) return; await setMarker(y, { color: y.note.status === 'done' ? 0 : y.note.color != null ? y.note.color : 1 }, seqId, st); saveIn(st, [y.round]); }).catch(e => ui.showError(e));
      }
    }
    function setNow(k) { for (const [key, on] of [[cur, false], [k, true]]) { const row = rowOf(key); if (row) row.classList.toggle('now', on); } cur = k; drawHead(); }
    /** Where a row is in the panel's scrolling part: how far to scroll to see all of it (0: it's in view). */
    const outBy = (row, by = 0) => { const v = row.closest('.view'); if (!v) return 0; const a = row.getBoundingClientRect(), z = v.getBoundingClientRect(); return a.top - by < z.top ? a.top - by - z.top : a.bottom - by > z.bottom ? a.bottom - by - z.bottom : 0; };
    /** Scrolls to a note – after the tick of the one just finished has been seen, when there's no room for both. */
    async function reveal(k, from) {
      const row = rowOf(k), by = row ? outBy(row) : 0; if (!by) return;
      // the button being pressed mustn't slide from under the pointer: once the finished row has gone, the next is often in view as it is
      const pressing = !!from && [mainBtn, skipBtn].some(b => b.matches(':hover'));
      if (from && (pressing || (!outBy(from) && outBy(from, by)))) {
        if (US.markerDone.playing(from)) await US.markerDone.idle(from); else await US.sleep(450);
        if (cur !== k) return; if (pressing && !hold.busy()) settle();
        if (!rowOf(k) || !outBy(rowOf(k))) return;
      }
      const r = rowOf(k); if (r) r.scrollIntoView({ block: 'nearest' });
    }
    function go(x, from) { if (!x) return; setNow(keyOf(x)); if (x.note.start != null && seq) jump(seq.id, x.note.start); reveal(cur, from); }
    function step(by) {
      // from where the current note is, even when its row has gone; past those only waiting to leave
      const s = chosen().filter(x => fits(x) || keyOf(x) === cur), i = s.findIndex(x => keyOf(x) === cur); if (!s.some(fits)) return;
      go(s[i < 0 ? (by > 0 ? 0 : s.length - 1) : (i + by + s.length) % s.length]);
    }
    function finish(status) {
      const x = curNote(); if (!x) { step(1); return; }
      // working down with the button: the ones finished before this one needn't wait, or the next would wander down the screen
      if (!hold.busy()) { const n = stay.size; for (const k of Array.from(stay)) if (k !== cur && !US.markerDone.playing(rowOf(k))) stay.delete(k); if (stay.size < n) drawList(); }
      const i = xs.indexOf(x), todo = chosen().filter(y => y !== x && y.note.status === 'todo'), next = todo.find(y => xs.indexOf(y) > i) || todo[0];
      setStatus(x, status);
      if (next) go(next, rowOf(keyOf(x))); else { setNow(''); ui.toast({ type: 'ok', title: 'That was the last one', text: 'Copy the reply for the client when you’re ready.' }); }
    }
    /** The note's marker put at the playhead – or made there, when it has none. */
    const here = clicked => { const st = N.store(), seqId = clicked.note.seqId; return inTurn(async () => {
      try {
        const x = noteNow(clicked, st, seqId); if (!x) return;
        const now = await light(seqId), t = now.playhead; if (t == null) throw new US.UserError('NOTHING_FOUND', { title: 'Couldn’t read where the playhead is.' });
        const n = x.note, end = n.end != null && n.start != null && n.end > n.start ? t + n.end - n.start : null, there = !!n.guid && !n.gone, onClip = N.onClip(n.guid), both = !!n.twin;
        const moved = () => { n.start = t; n.end = end; n.how = 'you'; delete n.why; };
        if (both) await findTwins([x], st);
        if (there && Math.abs(n.start - t) < now.frame / 2) moved();   // it's there already (and a second marker can't share its frame in Resolve)
        else if (there && !onClip && !both) { await setMarker(x, { start: t, end: end != null ? end : t }, seqId, st); moved(); }
        else {
          // another moment is another place on a clip, or another clip: put on afresh, and only then is the old one taken off
          const off = [n.twin, there ? n.guid : ''].filter(Boolean), m = N.markerOf(x.round, Object.assign({}, n, { start: t, end })); if (n.status === 'done' && US.settings.get('markers.doneColour', 'keep') === 'green') m.color = 0;
          const put = N.placed(await US.host.call('addSequenceMarkers', { seqId, markers: [m], where: both ? 'both' : onClip ? 'clips' : 'sequence' }));
          delete n.twin; delete n.both; delete n.gone; Object.assign(n, put); moved(); looked.delete(seqId + keyOf(x)); saveIn(st, [x.round]);
          if (off.length) await US.host.call('removeSequenceMarkers', { seqId, guids: off });
        }
        saveIn(st, [x.round]); read();
      } catch (e) { ui.showError(e); }
    }); };

    const saveSoon = US.debounce(() => saveNow(), 400);
    /** What a row shows, its status apart: the same means the row on screen can stay. */
    const sigOf = (x, near) => JSON.stringify([x.note.start == null ? '' : tcOf(x.note.start), x.note.text, N.label(x.round, x.note), x.note.kind, x.note.how, x.note.why, x.note.context, x.note.gone, x.note.color, open.has(keyOf(x)), near.slice(0, 3).map(y => [personOf(y), y.round.name, y.note.text])]);
    function noteRow(x, near) {
      const { round: r, note: n } = x, k = keyOf(x), isOpen = open.has(k), skipped = h('span'), skipAt = isOpen ? h('span.note-skip') : null;
      const box = h('input.note-tick', { type: 'checkbox', onchange: e => { setNow(k); setStatus(x, e.target.checked ? 'done' : 'todo'); } });
      const kind = n.kind && n.kind !== 'change' && N.KINDS[n.kind];
      const row = h('div.note-row', { style: { borderLeftColor: hex(n.color != null ? n.color : 1) } },
        h('div.note-top', box,
          n.start != null ? h('button.btn.small.ghost.marker-tc', { title: 'Move the playhead here', onclick: () => go(x) }, tcOf(n.start)) : h('span.note-whole', 'Whole film'),
          h('button.note-text', { title: isOpen ? 'Hide what they wrote' : 'Show what they wrote and where it came from', onclick: () => { if (isOpen) open.delete(k); else open.add(k); drawList(); } }, keep(n.text))),
        h('div.note-meta', keep(N.label(r, n)), kind ? ` · ${kind}` : '', n.how === 'guess' ? ' · place is a guess' : '', skipped, n.gone ? ' · its marker isn’t on this cut' : ''),
        near.length ? h('div.note-near', near.slice(0, 3).map(y => h('div', `Also here – ${personOf(y) || y.round.name}${y.round !== r ? ` (${y.round.name})` : ''}: `, keep(y.note.text.slice(0, 140))))) : null,
        isOpen ? h('div.note-more',
          n.context ? h('div', h('b', 'Worth knowing: '), keep(n.context)) : null,
          n.why ? h('div.field-hint', `${N.HOW[n.how] || 'Placed'}: `, keep(n.why)) : null,
          h('div.note-source', N.around(r, n).map(l => h('div' + (l.own ? '.own' : ''), keep(l.text)))),
          n.raw && !(n.lines || []).length && /\n/.test(n.raw) ? h('div.field-hint', keep(n.raw.split('\n').slice(1).join(' · '))) : null,
          h('input.input.note-reply', { value: n.reply || '', placeholder: 'What you did, or why not – goes in the reply to the client', oninput: e => { n.reply = e.target.value.trim(); saveSoon(); }, onchange: e => { n.reply = e.target.value.trim(); saveNow(); } }),
          h('div.row.note-acts', ui.button(n.start != null && !n.gone ? 'Move it to the playhead' : 'Put it at the playhead', { small: true, onClick: () => here(x) }),
            skipAt,
            ui.button('The whole message', { small: true, kind: 'ghost', onClick: () => showSource(r) }),
            ui.button('Delete…', { small: true, kind: 'ghost', onClick: async () => { if (await ui.confirm({ title: 'Delete this note?', text: 'The note and its marker go. To keep a record of it, skip it instead.', ok: 'Delete', danger: true })) drop([x]); } }))) : null);
      let was = null;
      row._sync = () => {
        const s = n.status; if (s === was) return; was = s;
        row.classList.toggle('closed', s !== 'todo'); box.checked = s === 'done'; box.title = s === 'done' ? 'Done – untick to put it back' : 'Tick when it’s done';
        skipped.textContent = s === 'skipped' ? ' · skipped' : '';
        if (!skipAt) return;
        const had = skipAt.contains(document.activeElement), b = s === 'skipped' ? ui.button('Not skipped', { small: true, kind: 'ghost', onClick: () => setStatus(x, 'todo') }) : ui.button('Skip', { small: true, kind: 'ghost', onClick: () => { setNow(k); setStatus(x, 'skipped'); } });
        US.clear(skipAt); skipAt.appendChild(b); if (had) b.focus({ preventScroll: true });
      };
      return row;
    }
    const drop = (clicked, roundId) => { const st = N.store(), seqId = clicked.length ? clicked[0].note.seqId : ''; return inTurn(async () => {
      try {
        const gone = clicked.map(x => noteNow(x, st, seqId)).filter(Boolean), g = gone.filter(x => x.note.guid && !x.note.gone).map(x => x.note.guid).concat((await findTwins(gone, st)).map(x => x.note.twin));
        if (g.length) await US.host.call('removeSequenceMarkers', { seqId, guids: g });
        const ids = new Set(gone.map(keyOf)), l = list(st).map(r => roundNow(r.id, st)); for (const r of l) r.notes = r.notes.filter(n => !ids.has(r.id + '/' + n.id));
        N.save(l.filter(r => r.notes.length && r.id !== roundId), st); if (isNow(st) && onCount) onCount(); read();
      } catch (e) { ui.showError(e); }
    }); };
    const showSource = r => ui.modal({ title: `${r.name}${r.from ? ` – ${r.from}` : ''}`, wide: true, body: h('div', r.date ? h('div.field-hint', N.niceDate(r.date), r.subject ? ' · ' : '', keep(r.subject || '')) : null, r.summary ? h('p', keep(r.summary)) : null, h('div.note-source.whole', keep(r.source || ''))), buttons: [{ label: 'Close', value: true, kind: 'primary' }] });

    /* The checklist is made once; after that only what changed is touched, so a tick can play out, and nobody's typing,
       focus or place in the list is lost when something else is read. */
    const count = h('span.right.field-hint'), fill = h('i'), rowsBox = h('div.note-list'), noneBox = h('div'), listBox = h('div', rowsBox, noneBox), rows = new Map();   // rows: key -> { el, note, round, sig }
    const mainBtn = ui.button('Start', { kind: 'primary', onClick: () => (curNote() ? finish('done') : step(1)) }), skipBtn = ui.button('Skip', { title: 'Leave this one, and go to the next', onClick: () => finish('skipped') });
    const statusPick = ui.segmented({ value: F.status, onChange: x => { F.status = x; refilter(); }, options: [{ value: 'todo', label: 'To do' }, { value: 'done', label: 'Done' }, { value: 'all', label: 'All' }] }), filters = h('div.row.note-filters', statusPick);
    const card = ui.card(
      h('div.card-title', 'Client notes', count), h('div.note-bar', fill),
      h('div.note-go', ui.button('‹', { title: 'The note before', onClick: () => step(-1) }), mainBtn, skipBtn, ui.button('›', { title: 'The next note', onClick: () => step(1) })),
      filters, listBox,
      h('div.row.note-acts', ui.button('Copy the reply for the client', { small: true, title: 'What’s done, what wasn’t changed and what’s still to do, with your replies – for the round and person chosen above', onClick: () => { ui.copy(N.reply(chosen(), seq || {})); ui.toast({ type: 'ok', title: 'Reply copied', text: 'Paste it into your email.' }); } }),
        ui.button('Save as spreadsheet', { small: true, kind: 'ghost', onClick: () => { try { const f = US.audioKit.saveText(`Client notes – ${US.audioKit.safeName(seq ? seq.name : 'sequence')}.csv`, '\ufeff' + N.notesCSV(chosen(), seq || {})); ui.toast({ type: 'ok', title: 'Client notes saved', text: `In Documents › JMG Ultra Studio (${US.basename(f)}).`, action: { label: 'Open', fn: () => US.audioKit.open(f) } }); } catch (e) { ui.showError(new US.UserError('DISK', { detail: e.message })); } } })));
    const rowOf = k => { const r = rows.get(k); return r ? r.el : null; };
    const hold = US.markerDone.hold(listBox, settle);
    /** The ticked rows leave – with the current note kept in view, if it was. */
    function settle() { const a = rowOf(cur), seen = a && !outBy(a); stay.clear(); drawList(); const b = rowOf(cur); if (seen && b && outBy(b)) b.scrollIntoView({ block: 'nearest' }); }
    function refilter() { if (hold.waiting()) hold.now(); else settle(); }
    /** true the first time, and when what's shown there has changed. */
    const fresh = (el, sig) => { sig = JSON.stringify(sig); if (el._sig === sig) return false; el._sig = sig; return true; };
    function drawHead() {
      const t = N.tally(xs), closed = t.done + t.skipped, c = !!curNote();
      count.textContent = `${closed} of ${t.all} finished${t.skipped ? ` · ${t.skipped} skipped` : ''}`; fill.style.width = `${t.all ? Math.round(closed / t.all * 100) : 0}%`;
      if (fresh(mainBtn, c)) { US.clear(mainBtn); US.append(mainBtn, [c ? US.icon('check', 16) : null, h('span', c ? 'Done, next' : 'Start')]); mainBtn.title = c ? 'Tick this note and go to the next one' : 'Go to the first note'; }
      skipBtn.disabled = !c;
      statusPick.set(F.status); statusPick.children[0].textContent = `To do (${t.todo})`; statusPick.children[1].textContent = `Done (${t.done})`;
    }
    function drawFilters() {
      const rs = Array.from(new Map(xs.map(x => [x.round.id, x.round])).values()), people = Array.from(new Set(xs.map(personOf).filter(Boolean)));
      if (F.round && !rs.some(r => r.id === F.round)) F.round = ''; if (F.who && !people.includes(F.who)) F.who = '';
      const ro = rs.map(r => ({ value: r.id, label: [r.name, r.from, N.niceDate(r.date)].filter(Boolean).join(' · ') }));
      if (!fresh(filters, [ro, people, F.round, F.who])) return;
      while (filters.children.length > 1) filters.lastChild.remove();
      const pick = (k, first, options) => (options.length > 1 ? ui.select({ value: F[k], onChange: v => { F[k] = v; filters._sig = JSON.stringify([ro, people, F.round, F.who]); refilter(); }, options: [{ value: '', label: first }].concat(options) }) : null);
      US.append(filters, [pick('round', 'Every round', ro), pick('who', 'Everyone', people.map(p => ({ value: p, label: p })))]);
    }
    /** A row made afresh in the place of the old one, with the focus and the reply being typed. */
    function swap(old, el) {
      const a = document.activeElement, had = a && old.contains(a) ? ['.note-tick', '.marker-tc', '.note-text', '.note-reply'].find(s => a.matches(s)) : '', from = old.querySelector('.note-reply'), to = el.querySelector('.note-reply');
      const at = had === '.note-reply' ? [a.selectionStart, a.selectionEnd] : null; if (from && to && from.value.trim() === to.value) to.value = from.value;
      old.replaceWith(el); const b = had && el.querySelector(had); if (b) { b.focus({ preventScroll: true }); if (at) b.setSelectionRange(at[0], at[1]); }
    }
    function drawList() {
      if (!xs.length) { rows.clear(); US.clear(rowsBox); US.clear(checklist); if (err) checklist.appendChild(ui.card(ui.note(err.title || err.message, 'info'), err.action ? h('div.field-hint', err.action) : null)); return; }
      if (card.parentNode !== checklist) { US.clear(checklist); checklist.appendChild(card); }
      drawFilters(); drawHead();
      const all = shown(), s = all.slice(0, 300), keys = new Set(s.map(keyOf));
      for (const [k, r] of Array.from(rows)) if (!keys.has(k)) { r.el.remove(); rows.delete(k); }
      let at = rowsBox.firstChild;
      for (const x of s) {
        const k = keyOf(x), near = N.nearby(x, xs), sig = sigOf(x, near); let r = rows.get(k);
        if (!r || r.note !== x.note || r.round !== x.round || r.sig !== sig) { const el = noteRow(x, near); if (r) { if (at === r.el) at = el; swap(r.el, el); } r = { el, note: x.note, round: x.round, sig }; rows.set(k, r); }
        r.el._sync(); r.el.classList.toggle('now', k === cur);
        if (r.el === at) at = at.nextSibling; else rowsBox.insertBefore(r.el, at);
      }
      rowsBox.classList.toggle('hidden', !s.length);
      if (fresh(noneBox, [all.length > 300 ? all.length : !all.length, F.status])) { US.clear(noneBox); US.append(noneBox, [!all.length ? ui.empty({ icon: 'ok', title: F.status === 'todo' ? 'Nothing left to do here' : 'No notes here' }) : all.length > 300 ? h('div.field-hint', `Showing the first 300 of ${all.length}.`) : null]); }
    }

    function drawElsewhere() {
      const by = new Map(); if (seq && N.on('carry')) for (const r of list()) for (const n of r.notes) if (n.seqId !== seq.id) by.set(n.seqId, { name: r.seqNames && r.seqNames[n.seqId] || r.seqName || 'another cut', n: ((by.get(n.seqId) || {}).n || 0) + 1 });
      if (!fresh(elsewhere, Array.from(by))) return;
      US.clear(elsewhere); for (const [id, o] of by) elsewhere.appendChild(h('div.note-else', h('span.grow', `${US.plural(o.n, 'client note')} on `, keep(`“${o.name}”`)), ui.button('Bring them to this cut…', { small: true, onClick: () => onCarry(id) })));
    }

    const roundWords = r => `${US.plural(r.notes.length, 'note')} · ${r.notes.filter(n => n.status !== 'todo').length} finished · on `;
    function countRounds() { for (const r of list()) { const e = roundsBox.querySelector(`[data-count="${r.id}"]`); if (e) e.firstChild.nodeValue = roundWords(r); } }
    let roundsWere = [];
    function drawRounds() {
      const rs = list(), same = roundsWere.length === rs.length && rs.every((r, i) => r === roundsWere[i]);
      if (!fresh(roundsBox, rs.map(r => [r.id, r.summary, r.seqName])) && same) {   // the same rounds: only what they're called, never under someone typing
        Array.from(roundsBox.querySelectorAll('.note-round')).forEach((e, i) => { const r = rs[rs.length - 1 - i]; for (const [c, v] of [['.nr-name', r.name], ['.nr-from', r.from || ''], ['.nr-date', r.date || '']]) { const f = e.querySelector(c); if (f !== document.activeElement) f.value = v; } });
        countRounds(); return;
      }
      const wasOpen = !!roundsBox.querySelector('.section:not(.closed)'); roundsWere = rs.slice();
      US.clear(roundsBox); if (!rs.length) return;
      const change = (was, k, v) => { const st = N.store(), clicked = xs.filter(x => x.round.id === was.id), seqId = clicked.length ? clicked[0].note.seqId : ''; return inTurn(async () => {
        const r = roundNow(was.id, st); if (!r) return;
        const live = clicked.map(x => noteNow(x, st, seqId)).filter(Boolean), said = new Map(live.map(x => [x, N.commentOf(x.round, x.note)]));
        r[k] = v; saveIn(st, [r]);
        // the marker's own words say whose note it is and which round
        try { const ms = live.filter(x => x.note.guid && !x.note.gone); if (ms.length) { const a = await US.host.call('updateMarkers', { seqId, markers: ms.map(x => ({ guid: x.note.guid, comment: N.commentOf(x.round, x.note) })) }); for (const x of ms) if (a && a.guids && a.guids[x.note.guid]) x.note.guid = a.guids[x.note.guid]; await setTwins(ms, x => ({ comment: N.commentOf(x.round, x.note) }), seqId, st, x => said.get(x)); saveIn(st, [r]); } } catch (e) { ui.showError(e); }
        draw();
      }); };
      roundsBox.appendChild(ui.section(`Rounds of feedback (${rs.length})`, rs.slice().reverse().map(r => h('div.note-round',
        h('div.row', h('input.input.nr-name', { value: r.name, title: 'The round’s name', onchange: e => change(r, 'name', e.target.value.trim() || r.name) }), h('input.input.nr-from', { value: r.from || '', placeholder: 'From', title: 'Who it came from', onchange: e => change(r, 'from', e.target.value.trim()) }), h('input.input.nr-date', { type: 'date', value: r.date || '', title: 'When it came', onchange: e => change(r, 'date', e.target.value) })),
        r.summary ? h('div.field-hint', keep(r.summary)) : null,
        h('div.row', h('span.field-hint.grow', { dataset: { count: r.id } }, roundWords(r), keep(`“${r.seqName || ''}”`)), ui.button('Read the message', { small: true, kind: 'ghost', onClick: () => showSource(r) }),
          ui.button('Remove…', { small: true, kind: 'ghost', onClick: async () => { if (await ui.confirm({ title: `Remove “${r.name}”?`, text: `Its ${US.plural(r.notes.length, 'note')} and their markers on the open sequence go. This can’t be undone here.`, ok: 'Remove', danger: true })) drop(xs.filter(x => x.round.id === r.id), r.id); } })))), { open: wasOpen }));
    }

    /* adding notes: as a round to tick off, or just as markers – on the open sequence, or on each clip selected in the Project panel */
    const CLIPS = { id: 'clips', clips: true, fps: 25, zero: 0, drop: false, duration: 0 };   // times counted from each clip's start
    let as = US.settings.get('markers.notesAs', 'checklist') === 'markers' ? 'markers' : 'checklist', put = US.settings.get('markers.list', 'sequence') === 'clips' ? 'clips' : 'sequence', picked = {}, held = null;
    const plain = () => as === 'markers', onClips = () => plain() && (!curSeq() || put === 'clips');
    /** What the pasted times are counted against: the clips, or the open sequence (null when there's none). */
    const basis = () => (onClips() ? CLIPS : seq);
    const box = h('textarea.input.note-paste', { rows: 6, placeholder: 'Paste the email or chat here – the whole thing, as it came.\n\n1:18 love this opening\naround 2:03ish can we swap the shot\n[red] 3:05 wrong name on screen\n9m30s music too hot\nwhen she talks about her mum, hold it longer' });
    const from = ui.input({ placeholder: 'From' }), name = ui.input({ placeholder: 'Round' }), date = h('input.input', { type: 'date', title: 'When it came' }), off = ui.input({ placeholder: '0' });
    const touched = { from: false, date: false, name: false };
    from.addEventListener('input', () => { touched.from = true; }); date.addEventListener('input', () => { touched.date = true; }); name.addEventListener('input', () => { touched.name = true; });
    const review = h('div'), aiRow = h('div'), details = h('div.note-choices.hidden'), putBox = h('div'), colourHint = h('div.field-hint');
    const offset = () => { const s = off.value.trim(), neg = /^[-–−]/.test(s), v = K().parseTime(s.replace(/^[-–−+]\s*/, ''), (basis() || CLIPS).fps, (basis() || CLIPS).drop); return v ? (neg ? -v : v) : 0; };
    function readBox() {
      const b = basis(), was = draft || held;
      held = box.value.trim() && !b ? was : null;   // no sequence for a checklist: what was changed by hand waits
      if (!box.value.trim() || !b) { draft = null; drawDraft(); return; }
      setDraft(N.read(box.value, { fps: b.fps, zero: b.zero, drop: b.drop, duration: b.duration, offset: offset() }), b, was);
    }
    const warnOf = (t, b) => (t == null ? '' : t < -0.001 ? 'before the start' : b.duration > 0 && t > b.duration + 0.001 ? 'after the end of the sequence' : '');
    /** What was changed by hand in the list, kept when the same words are read again (for the clips, or another sequence). */
    function keepEdits(old, r) {
      const key = n => n.lines.join() + '|' + n.raw, by = new Map(); for (const n of old.notes) { if (!by.has(key(n))) by.set(key(n), []); by.get(key(n)).push(n); }
      for (const n of r.notes) {
        const o = (by.get(key(n)) || []).shift(); if (!o || !o.mine) continue;
        if (o.mine.time) { Object.assign(n, { start: o.start, end: o.end, how: o.how, why: o.why, approx: false, warn: warnOf(o.start, r.seq) }); n.take = !n.warn && (n.start != null || n.take); }
        if (o.mine.words) { n.text = o.text; n.name = o.name; } if (o.mine.who) n.who = o.who; if (o.mine.take) n.take = o.take;
        n.mine = o.mine;
      }
    }
    /** What has already gone on from these notes, when adding them was stopped or failed half-way – kept when they're read again, so Add goes on from there: put, plain markers by where they went; rounds, the round begun on a sequence (rids: the notes in it). */
    function follow(old, r) {
      r.put = old ? old.put : {}; r.rounds = old ? old.rounds : {}; if (!old) return;
      const left = old.notes.slice(), take = f => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; };
      const pairs = r.notes.map(n => [n, take(o => o.raw === n.raw && o.lines.join() === n.lines.join())]);   // the same words in the same place first, or a repeated line could take another's
      for (const [n, o] of pairs) { const p = o || take(q => q.text === n.text && q.start === n.start); if (p && p.rids) n.rids = p.rids; }
    }
    function setDraft(r, b, was) {
      draft = Object.assign(r, { seq: b }); follow(was, r);
      for (const n of r.notes) n.take = n.warn ? false : n.start != null || r.ai || n.apart ? true : !!n.bullet || r.kind === 'table' || r.kind === 'json';
      if (!touched.from) from.value = r.from || ''; if (!touched.date) date.value = r.date || N.today(); if (!touched.name) name.value = N.nextName(list());
      if (was && !was.ai && !r.ai) keepEdits(was, r);
      drawDraft();
    }
    /** The notes counted against somewhere else: read again from the words – but what the AI worked out for this cut is kept as it is. */
    function recount() {
      const b = basis();
      if (!draft || !b || !draft.ai || !(b.clips || b.id === draft.cut)) { readBox(); return; }
      draft.seq = b; for (const n of draft.notes) { n.warn = warnOf(n.start, b); if (n.warn && !(n.mine && n.mine.take)) n.take = false; }
      drawDraft();
    }
    const again = () => { const b = basis(); if (draft && b && draft.seq.id === b.id) drawDraft(); else recount(); };
    box.addEventListener('input', US.debounce(readBox, 250)); off.addEventListener('change', readBox);
    async function askAI() {
      const d = draft, s = d.seq, bd = box.value;
      await job('Reading the client’s notes', async j => {
        j.set({ who: 'premiere', msg: 'Reading the cut' });
        const full = await K().readSequence(s.id);
        let entries = [];
        if (US.story && US.story.timelineTranscript) try { const tl = await US.story.timelineTranscript(j, { seqId: s.id }), who = US.story.namesFor ? US.story.namesFor(tl) : new Map(); entries = tl.result.entries.map(e => ({ start: e.start, end: e.end, text: e.text, speaker: (who.get && who.get(e.speakerKey)) || '' })); } catch (e) { entries = []; }
        j.check(); j.set({ who: 'ai', msg: `${US.ai.label()} is reading the notes${entries.length ? ' and what’s said in the cut' : ''}` });
        const plain = N.read(bd, { fps: s.fps, zero: s.zero, drop: s.drop, duration: s.duration, offset: offset() });
        const ans = await US.ai.json(N.aiRequest(plain, { info: full.info, entries, markers: full.markers, zero: s.zero, offset: offset(), brief: String(US.settings.get('story.brief', '') || '') }));
        j.check();
        if (box.value !== bd) return { summary: 'The notes changed meanwhile – press it again.' };
        const r = N.fromAI(plain, ans, { duration: s.duration });
        if (!r.notes.length) return { summary: 'It found no notes in that.' };
        if (!basis() || basis().id !== s.id) return { summary: 'The notes are going somewhere else now – press it again.' };
        r.saidRead = entries.length > 0; r.cut = s.id; setDraft(r, s, draft);
        const g = r.notes.filter(n => n.how === 'guess').length;
        return { summary: `${US.plural(r.notes.length, 'note')} found${g ? ` · ${g} to check` : ''}` };
      });
    }
    function drawDraft() {
      US.clear(review); US.clear(aiRow); details.classList.toggle('hidden', !box.value.trim()); drawChoices();
      if (!draft) { if (box.value.trim() && !curSeq()) review.appendChild(ui.note('A checklist belongs to a sequence: open the one these notes are about. Or choose “Just markers”, for the clips selected in the Project panel.', 'info'));
        else if (box.value.trim() && err) { const e = US.errors.explain(err); review.append(ui.note(h('span', 'The notes can’t be listed yet: the sequence couldn’t be read. ', e.title, e.action ? ' ' + e.action : ''), 'warn'), h('div.row.note-acts', ui.button('Read it again', { small: true, icon: 'refresh', onClick: () => read() }))); }
        else if (box.value.trim()) review.appendChild(h('div.field-hint', 'Reading the sequence…'));
        return; }
      const d = draft, can = n => !plain() || N.canMark(n), take = d.notes.filter(n => n.take && can(n)), left = d.notes.filter(n => !can(n)).length, timed = take.filter(n => n.start != null).length, unclear = d.notes.filter(n => n.start == null || n.approx || n.many || n.warn).length;
      if (N.on('ai') && !d.seq.clips) {
        if (US.ai && US.ai.available()) aiRow.appendChild(h('div.note-ai', ui.button(d.ai ? 'Ask the AI again' : 'Work out the unclear ones with AI', { small: true, icon: 'spark', disabled: busy, onClick: async () => { if (US.jobs.current) return; busy = true; try { await askAI(); } catch (e) { /* the job showed it */ } busy = false; drawDraft(); } }),
          h('div.field-hint', d.ai ? `Read by ${US.ai.label()}${d.saidRead ? ', with what’s said in the cut' : ' – this cut has no transcript, so it went by the clip names'}. Check the places before adding.` : `${unclear ? `${unclear} ${unclear === 1 ? 'isn’t' : 'aren’t'} clear. ` : ''}${US.ai.label()} gets the message, the clip names and what’s said in this cut – text only.`)));
        else aiRow.appendChild(ui.needsAI('Working out unclear notes needs AI. The rest works without.'));
      }
      if (d.summary) review.appendChild(ui.note(keep(d.summary), 'info'));
      const redraw = () => drawDraft();
      /** After a box was ticked: the list is made again, so the pop and the focus go to the new box. */
      const popped = i => { redraw(); const b = review.querySelectorAll('.nd-row > input')[i]; if (b) { b.focus({ preventScroll: true }); US.markerDone.small(b); } };
      review.append(h('div.note-draft', d.notes.slice(0, 300).map((n, i) => {
        const time = h('input.input.nd-time', { value: n.start != null ? K().tc(n.start, d.seq.fps, d.seq.zero, d.seq.drop) : '', placeholder: 'No time', title: 'Where it goes – empty for the whole film', onchange: e => {
          const v = e.target.value.trim(); (n.mine = n.mine || {}).time = true; if (!v) { n.start = n.end = null; n.warn = ''; redraw(); return; }
          let t = K().parseTime(v, d.seq.fps, d.seq.drop); if (t == null) { redraw(); return; }
          if (d.seq.zero > 0 && t >= d.seq.zero - 0.001) t -= d.seq.zero;
          const len = n.end != null && n.start != null ? n.end - n.start : 0; n.start = t; n.end = len ? t + len : null; n.how = 'you'; n.why = ''; n.approx = false; n.warn = warnOf(t, d.seq); n.take = !n.warn; redraw(); } });
        const tag = n.warn ? h('span.note-tag.warn', n.warn) : n.how && n.how !== 'said' ? h('span.note-tag' + (n.how === 'guess' ? '.warn' : ''), { title: n.why || '' }, N.HOW[n.how]) : n.missed ? h('span.note-tag', 'The AI left this out') : n.approx ? h('span.note-tag', 'About here') : n.start == null && n.apart ? h('span.note-tag.warn', 'No time written – where?') : null;
        const theirs = String(n.raw || '').trim(), differs = d.ai && theirs && theirs.replace(/\W+/g, '') !== n.text.replace(/\W+/g, '');
        return h('div.nd-row' + (n.take && can(n) ? '' : '.off'),
          h('input', { type: 'checkbox', checked: !!n.take && can(n), disabled: !can(n), title: can(n) ? 'Add this note' : 'A marker needs a time in the film', onchange: e => { n.take = e.target.checked; (n.mine = n.mine || {}).take = true; popped(i); } }),
          h('div.grow', h('div.nd-line', time, n.start != null && !n.warn && !d.seq.clips ? h('button.icon-btn', { title: 'Look at this place in the sequence', onclick: () => jump(d.seq.id, n.start) }, US.icon('play', 13)) : null, plain() && !/table|json/.test(d.kind) && colourPick.get() !== 'person' ? null : h('input.input.nd-who', { value: n.who || '', placeholder: from.value || 'Who', title: 'Whose note it is, when it isn’t the sender’s', onchange: e => { n.who = e.target.value.trim(); (n.mine = n.mine || {}).who = true; } }), tag),
            h('input.input.nd-text', { value: n.text, onchange: e => { const v = e.target.value.trim(); if (v) { n.text = v; n.name = v.slice(0, 60); (n.mine = n.mine || {}).words = true; } } }),
            n.why ? h('div.field-hint', keep(n.why)) : null, differs ? h('div.field-hint.nd-theirs', keep(`“${theirs}”`)) : null));
      })));
      const begun = soFar(d, take); if (begun) review.appendChild(ui.note(begun, 'info'));
      review.append(plain() ? h('div.row.note-acts', ui.button(take.length ? `Add ${US.plural(take.length, 'marker')}` : left === d.notes.length ? 'None of these has a time' : 'Tick the notes to add', { kind: 'primary', disabled: !take.length, onClick: addPlain }),
        h('span.field-hint', !take.length ? '' : d.seq.clips ? 'on every clip selected in the Project panel' : 'on ', take.length && !d.seq.clips ? keep(`“${d.seq.name}”`) : '', left ? `${take.length ? ' · ' : ''}${left} left out: a marker needs a time in the film` : ''))
      : h('div.row.note-acts', ui.button(take.length ? `Add ${US.plural(take.length, 'note')}` : 'Tick the notes to add', { kind: 'primary', disabled: !take.length, onClick: addRound }), h('span.field-hint', take.length ? `${US.plural(timed, 'marker')} on `: '', take.length ? keep(`“${d.seq.name}”`) : '', take.length > timed ? ` · ${take.length - timed} for the whole film` : '')));
    }
    /** The colour for each note: one written in the notes always wins; then the choice in the card. all: the rounds, to give each person their own. */
    const colourer = (from, all) => { const c = colourPick.get(); return n => (n.color != null ? n.color : c === 'person' ? N.colourFor(n.who || from, all) : +c); };
    function cleared() { box.value = ''; off.value = ''; draft = held = null; picked = {}; touched.from = touched.date = touched.name = false; from.value = date.value = name.value = ''; adding = false; drawDraft(); }
    const WHERE = () => { const w = US.settings.get('markers.where', 'sequence'); return w === 'clips' || w === 'both' ? w : 'sequence'; };
    const marked = n => !!n.guid && !n.gone;
    /** The round these notes were being added to on this sequence, when that was left half-way. */
    function begunRound(d, st = N.store()) { const r = roundNow(d.rounds[d.seq.id], st); return r && d.notes.some(n => inRound(n, r, d)) ? r : null; }
    const inRound = (n, r, d) => (r && n.rids && r.notes.find(y => y.id === n.rids[d.seq.id])) || null;
    const sigOfMarker = m => JSON.stringify([Math.round(m.start * 1000), Math.round((m.end || 0) * 1000), m.name, m.comment]);
    /** The markers in ms that haven't gone on there yet (two of the same words and time count as two). ms: [{ m, sig }] */
    function rest(T, ms) { const had = T ? T.got.map(g => g.sig) : []; return ms.filter(p => { const i = had.indexOf(p.sig); if (i < 0) return true; had.splice(i, 1); return false; }); }
    /** Among the markers there now, the one that is m (Resolve moves one on by a frame when its place is taken). */
    const same = (now, m, used, clip) => { const x = now.find(y => !used.has(y.guid) && (clip == null || N.onClip(y.guid) === clip) && (y.name || '') === m.name && String(y.comment || '').trim() === String(m.comment || '').trim() && Math.abs(y.start - m.start) < 0.3); if (x) used.add(x.guid); return x; };
    /** What went on earlier may have been undone since: only what's still there counts. */
    const still = (T, now) => { const ids = new Set(now.map(y => y.guid)), used = new Set(T.got.flatMap(g => g.guids)); T.got = T.got.filter(g => { if (g.guids.some(x => ids.has(x))) return true; const x = same(now, g.m, used); if (x) g.guids = [x.guid]; return !!x; }); };
    /** What to say above the button when some are on already. */
    function soFar(d, take) {
      const more = 'Add goes on with the rest – nothing is added twice.';
      if (d.seq.clips) { const on = Object.values(d.put).filter(T => T.clip && T.got.length); return on.length ? h('span', 'Already on ', on.slice(0, 3).map((T, i) => [i ? ', ' : '', keep(`“${T.name}”`)]), on.length > 3 ? ` and ${on.length - 3} more` : '', `. ${more}`) : null; }
      const r = begunRound(d), T = d.put[d.seq.id];
      if (plain()) { const ms = take.filter(n => !marked(inRound(n, r, d) || {})).map(n => ({ sig: sigOfMarker(N.plainMarker(n, d.kind)) })), on = take.length - rest(T, ms).length; return on ? h('span', `${on} of ${US.plural(take.length, 'marker')} ${on === 1 ? 'is' : 'are'} on `, keep(`“${d.seq.name}”`), ` already. ${more}`) : null; }
      if (!r) return null;
      const timed = take.filter(n => n.start != null), on = timed.filter(n => marked(inRound(n, r, d) || {})).length;
      return h('span', keep(`“${r.name}”`), ` was left half-way: ${on} of ${US.plural(timed.length, 'marker')} ${on === 1 ? 'is' : 'are'} on `, keep(`“${d.seq.name}”`), `. ${more}`);
    }
    /**
     * Markers onto a sequence in lots, each in its turn, so a tick or a Remove in between is never lost. make(k) gives
     * the marker as it should be by then (null: not wanted any more); done(k, ids) is told of each as soon as it's on –
     * those of a lot that failed half-way too. “Both” answers with two ids for a marker with a clip under it and one for
     * a marker without, so those go one at a time.
     */
    async function putOn(j, seqId, where, total, make, done) {
      const lot = where === 'both' ? 1 : 50;
      for (let i = 0; i < total; i += lot) {
        j.check(); j.progress(i / total, lot === 1 ? `Adding marker ${i + 1} of ${total}` : `Adding markers ${i + 1}–${Math.min(total, i + lot)} of ${total}`);
        await inTurn(async () => {
          const ks = [], ms = []; for (let k = i; k < Math.min(total, i + lot); k++) { const m = make(k); if (m) { ks.push(k); ms.push(m); } }
          if (!ms.length) return;
          let g; try { g = await US.host.call('addSequenceMarkers', { seqId, markers: ms, where }); } catch (e) { await landed(seqId, where, ms, (x, ids) => done(ks[x], ids)); throw e; }
          ks.forEach((k, x) => done(k, lot === 1 ? g || [] : [(g || [])[x]].filter(Boolean)));
        });
      }
    }
    /** After a lot failed: which of its markers did go on. */
    async function landed(seqId, where, ms, done) {
      try {
        const now = (await K().readSequence(seqId, { clipMarkers: where !== 'sequence' })).markers, used = new Set(list().flatMap(r => r.notes.flatMap(n => [n.guid, n.twin])).concat(Object.values((draft || {}).put || {}).flatMap(T => T.got.flatMap(g => g.guids)))), half = [];
        ms.forEach((m, x) => { const clip = where === 'sequence' ? null : same(now, m, used, true), own = same(now, m, used, false); if (where === 'both' && clip && !own) half.push(clip.guid); else if (clip || own) done(x, [clip, own].filter(Boolean).map(y => y.guid)); });
        if (half.length) await US.host.call('removeSequenceMarkers', { seqId, guids: half });   // on the clip only, of the two: it goes on again with its other half
      } catch (e) { /* the editor isn't answering: what it said first is shown */ }
    }
    /** An add as a job. Stop pressed three times ends the job at once, with the last call still on its way: the next Add waits for that. */
    async function adder(title, fn) {
      if (busy) return; busy = true; let over = null;
      try { await job(title, j => (over = fn(j))); } catch (e) { /* the job showed it; the notes are still in the box */ } finally { if (over) await over.catch(() => {}); busy = false; }
      await read(); if (draft) drawDraft();
    }
    function addPlain() {
      const d = draft, words = box.value, st = N.store(); if (!d) return null;
      return adder('Adding the notes as markers', async j => {
        const r = { from: d.from || '', notes: [] }, colour = colourer(r.from, list(st).concat([r]));
        const all = d.notes.filter(n => n.take && N.canMark(n)).map(n => { r.notes.push({ who: n.who }); const m = N.plainMarker(n, d.kind, colour(n)); return { n, m, sig: sigOfMarker(m) }; }), what = US.plural(all.length, 'marker');
        const target = (id, name, clip) => (d.put[id] = d.put[id] || { name, clip, got: [] }), got = (T, p, guids) => T.got.push({ sig: p.sig, m: p.m, guids });
        j.set({ who: 'premiere' });
        if (d.seq.clips) {
          const items = await K().selectedClips('Add');
          for (let i = 0; i < items.length; i++) {
            const { id, name: clip } = items[i], T = target('clip:' + id, clip, true); j.check(); j.progress(i / items.length, `Clip ${i + 1} of ${items.length} · ${clip}`);
            await inTurn(async () => {
              if (T.got.length) still(T, (await US.host.call('clipMarkers', { id })) || []);
              const ms = rest(T, all); if (!ms.length) return;
              try { const g = (await US.host.call('addClipMarkers', { id, markers: ms.map(p => p.m) })) || []; ms.forEach((p, k) => got(T, p, [g[k]])); } catch (e) {
                try { const now = (await US.host.call('clipMarkers', { id })) || [], used = new Set(T.got.flatMap(x => x.guids)); for (const p of ms) { const x = same(now, p.m, used); if (x) got(T, p, [x.guid]); } } catch (e2) { /* the first error is the one to show */ }
                throw e;
              }
            });
          }
          if (box.value === words) cleared(); return { summary: `${what} added to ${items.length === 1 ? `“${items[0].name}”` : `each of ${items.length} clips`}` };
        }
        const seqId = d.seq.id, T = target(seqId, d.seq.name); let ms, clips = 0;
        await inTurn(async () => {
          if (T.got.length) still(T, (await K().readSequence(seqId, { clipMarkers: T.got.some(g => g.guids.some(N.onClip)) })).markers);
          const b = begunRound(d, st); ms = rest(T, all.filter(p => !marked(inRound(p.n, b, d) || {})));   // those a half-added checklist put on are there too
        });
        await putOn(j, seqId, WHERE(), ms.length, k => ms[k].m, (k, ids) => { got(T, ms[k], ids); clips += ids.filter(N.onClip).length; });
        if (box.value === words) cleared(); return { summary: `${what} added to “${d.seq.name}”${clips ? ` · ${clips === all.length ? 'on the clips' : `${clips} on the clips`}` : ''}` };
      });
    }
    function addRound() {
      const d = draft, words = box.value, st = N.store(), REMOVED = {}; if (!d) return null;
      return adder('Adding the client’s notes', async j => {
        const seqId = d.seq.id, where = WHERE(), T = d.put[seqId], put = []; let r, at, timed, taken;
        j.set({ who: 'premiere' });
        // kept before the markers go on, so a Stop half-way leaves nothing without its note – and Add goes on with the same round
        await inTurn(async () => {
          r = begunRound(d, st); const goesOn = !!r;
          if (r || (T && T.got.length)) { const ids = (r ? r.notes.flatMap(n => [n.guid, n.twin]) : []).concat(T ? T.got.flatMap(g => g.guids) : []), now = (await K().readSequence(seqId, { clipMarkers: where !== 'sequence' || ids.some(N.onClip) })).markers; if (r) N.relink(N.notesOn(seqId, list(st)), now); if (T) still(T, now); }
          if (!r) r = { id: US.uid('r'), name: name.value.trim() || N.nextName(list(st)), from: from.value.trim(), date: date.value || N.today(), added: Date.now(), subject: d.subject || '', summary: d.summary || '', source: d.source, seqId, seqName: d.seq.name, notes: [] };
          else if (r.source !== d.source) { r.source = d.source; for (const n of r.notes) n.lines = []; }   // the message was changed meanwhile: its lines have other numbers
          const colour = colourer(r.from, goesOn ? list(st) : list(st).concat([r])), kept = new Set(), had = [];
          for (const n of d.notes.filter(x => x.take)) {
            let y = inRound(n, r, d); if (y) y.lines = n.lines;
            if (y && marked(y)) { kept.add(y); continue; }
            if (!y) { y = { id: r.notes.some(q => q.id === n.id) ? US.uid('n') : n.id, seqId, guid: '', status: n.done ? 'done' : 'todo' }; r.notes.push(y); (n.rids = n.rids || {})[seqId] = y.id; }
            Object.assign(y, { start: n.start, end: n.end, name: n.name, text: n.text, raw: n.raw, lines: n.lines, who: n.who && n.who !== r.from ? n.who : '', kind: n.kind || 'change', how: n.how || (n.start != null ? 'said' : 'none'), why: n.why || '', context: n.context || '' });
            y.color = colour({ color: n.color, who: y.who }); kept.add(y);
            // put on just now as a plain marker, before “A checklist” was chosen: that marker becomes the note's
            const sig = n.start != null && sigOfMarker(N.plainMarker(n, d.kind)), i = T && sig ? T.got.findIndex(g => g.sig === sig) : -1;
            if (i >= 0) { delete y.gone; Object.assign(y, N.placed(T.got.splice(i, 1)[0].guids)); had.push(y); }
          }
          r.notes = r.notes.filter(y => kept.has(y) || marked(y) || y.status !== 'todo' || y.reply || y.seqId !== seqId);   // left out this time, and nothing on the sequence yet
          d.rounds[seqId] = r.id; taken = kept.size; timed = Array.from(kept).filter(y => y.start != null).length; at = r.notes.filter(y => kept.has(y) && y.start != null && !marked(y)).map(y => y.id);
          if (goesOn) saveIn(st, [r]); else { N.save(list(st).concat([r]), st); if (isNow(st) && onCount) onCount(); }
          for (const y of had) await setMarker({ round: r, note: y }, { comment: N.commentOf(r, y), color: y.color }, seqId, st);
        });
        const noteOf = k => { const rn = roundNow(r.id, st); if (!rn) throw REMOVED; return { round: rn, note: rn.notes.find(y => y.id === at[k]) }; };
        try {
          await putOn(j, seqId, where, at.length, k => { const x = noteOf(k); return x.note ? N.markerOf(x.round, x.note) : null; }, (k, ids) => { put.push(...ids); const x = noteOf(k); delete x.note.gone; Object.assign(x.note, N.placed(ids)); saveIn(st, [x.round]); });
        } catch (e) {
          if (e !== REMOVED) throw e;
          delete d.rounds[seqId]; if (put.length) await inTurn(() => US.host.call('removeSequenceMarkers', { seqId, guids: put }));   // Remove took off the ones it knew of
          return { summary: `${r.name} was removed, so its notes weren’t added` };
        }
        try { st.flush(); } catch (e) { /* saved in a moment anyway */ }
        if (box.value === words) cleared(); F.round = ''; F.who = ''; F.status = 'todo';
        return { summary: `${r.name}: ${US.plural(taken, 'note')} added${timed ? `, ${US.plural(timed, 'marker')} on “${d.seq.name}”` : ''}` };
      });
    }
    let adding = false;
    const load = ui.button('Load a file…', { small: true, kind: 'ghost', icon: 'folder', onClick: () => { const f = US.app.pickFiles({ title: 'Choose the feedback', ext: ['txt', 'csv', 'tsv', 'md', 'json', 'edl', 'eml'] }); if (f && f.length) try { box.value = require('fs').readFileSync(US.normPath(f[0]), 'utf8'); readBox(); } catch (e) { ui.showError(new US.UserError('DISK', { detail: e.message })); } } });
    /* what's chosen once something is pasted: as a checklist or just markers; then where (plain markers only) and the colour */
    const asPick = ui.segmented({ value: as, onChange: x => { as = x; US.settings.set('markers.notesAs', x); again(); }, options: [{ value: 'checklist', label: 'A checklist', title: 'Kept as a round of feedback, to tick off: who said what, and when' }, { value: 'markers', label: 'Just markers', title: 'Plain markers – nothing is kept as a round' }] });
    const colourPick = ui.select({ options: [], onChange: x => { if (plain() && x !== 'person') { delete picked.markers; US.settings.set('markers.colour', +x); } else picked[as] = x; drawDraft(); } });
    const roundOnly = [ui.field('From', from), ui.field('Round', name), ui.field('Came on', date)], offBox = ui.field('Times are off by', off);
    offBox.title = 'When the client’s copy starts later or earlier than yours – e.g. 5, or -1:00:00';
    US.append(details, [ui.field('Add as', asPick), putBox, h('div.note-details', roundOnly, ui.field('Colour', colourPick, colourHint), offBox)]);
    function drawChoices() {
      const goesOn = !plain() && !!draft && !!begunRound(draft);   // a round already begun has its name and sender (changed under Rounds of feedback)
      roundOnly.forEach(f => f.classList.toggle('hidden', plain() || goesOn));
      US.clear(putBox);
      if (plain()) putBox.appendChild(ui.field('Put them on', ui.segmented({ value: onClips() ? 'clips' : 'sequence', onChange: x => { put = x; again(); }, options: (curSeq() ? [{ value: 'sequence', label: 'This sequence' }] : []).concat([{ value: 'clips', label: 'Clips selected in the Project panel' }]) }), onClips() ? 'Every selected clip gets them, counted from the start of the clip.' : null));
      const last = US.settings.get('markers.colour', 0), c = picked[as] || (plain() ? String(K().COLOURS[last] ? last : 0) : US.settings.get('markers.noteColour', 'person') === 'red' ? '1' : 'person');
      colourPick.setOptions([{ value: 'person', label: 'One for each person' }].concat(K().COLOURS.map(x => ({ value: String(x.i), label: `All ${x.name.toLowerCase()}` }))), c);
      colourPick.style.borderLeft = c === 'person' ? '' : `6px solid ${hex(+c)}`;
      const own = draft ? draft.notes.filter(n => n.color != null).length : 0; colourHint.textContent = own ? `${own === 1 ? 'One has its' : `${own} have their`} own colour in the notes, and ${own === 1 ? 'keeps' : 'keep'} it.` : '';
    }
    const addCard = ui.card(h('div.card-title', 'Add feedback'), box, h('div.row', load, h('span.field-hint.grow', 'An email, a WhatsApp chat, a list of times, a spreadsheet (CSV), or an export from Frame.io or Resolve.')), details, aiRow, review);
    const addBtn = ui.button('Add another round of feedback', { icon: 'plus', block: true, onClick: () => { adding = true; drawAdd(); box.focus(); } });
    function drawAdd() {
      // out of the way once there are notes to work through
      const want = xs.length && !adding && !draft ? addBtn : addCard;
      if (addBox.firstChild !== want) { US.clear(addBox); addBox.appendChild(want); }
    }
    function draw() { drawList(); drawElsewhere(); drawAdd(); drawRounds(); const b = basis(); if (box.value.trim() && (!draft || (b && draft.seq.id !== b.id))) recount(); }
    US.append(el, [checklist, elsewhere, addBox, roundsBox]);
    return { el, read, _: { state: () => ({ xs, draft, seq }), box }, key(k) { if (k === 'n') step(1); else if (k === 'p') step(-1); else if (k === 'd') finish('done'); else return false; return true; }, 
      /** Have the markers changed, other than by us? One of ours on its way while we look: the next look tells. */
      async changed() { await marks; if (!seq) return true; const s = seq, m = marks, now = await light(s.id); return m === marks && s === seq && stamp(now.markers) !== stamp(s.info ? s.info.markers : s.markers); } };
  }

  /* ---------- more: a new cut, every sequence, pictures ---------- */
  function carryCard({ onDone }) {
    const oldSel = ui.select({ options: [] }), newSel = ui.select({ options: [] }), out = h('div'); let plan = null;
    async function fill(fromId) {
      try {
        const seqs = (await US.host.call('listSequences')) || [], cur = curSeq(), o = seqs.map(s => ({ value: s.id, label: s.name }));
        const g = cur && US.check && US.check.guessOld ? US.check.guessOld(seqs, cur) : null;
        newSel.setOptions(o, (fromId ? cur && cur.id : newSel.get() || (cur && cur.id)) || ''); oldSel.setOptions(o, fromId || oldSel.get() || (g && g.id) || '');
      } catch (e) { /* no project open */ }
    }
    async function find() {
      if (!oldSel.get() || !newSel.get() || oldSel.get() === newSel.get()) { ui.showError(new US.UserError('BAD_INPUT', { title: 'Pick two different sequences.', action: 'Choose the cut the markers are on, and the new one.' })); return; }
      await job('Finding where the markers go', async j => {
        j.set({ who: 'premiere', msg: 'Reading both cuts' });
        const A = await US.host.call('sequenceInfo', { seqId: oldSel.get() }), B = await K().readSequence(newSel.get());
        j.check();
        const rows = N.carry(A, B.info, A.markers || []); rows.forEach(r => { r.take = r.state === 'sure' || r.state === 'check'; });
        plan = { A, B, rows }; draw();
        const n = s => rows.filter(r => r.state === s).length;
        return { summary: rows.length ? `${n('sure')} found, ${n('check')} to check, ${n('gone')} gone${n('there') ? `, ${n('there')} already there` : ''}` : 'No markers on that cut’s timeline' };
      });
    }
    /** After a box was ticked: the list is made again – in the same place, with the pop and the focus on the new box. */
    function popped(i) { const was = out.querySelector('.marker-list').scrollTop; draw(); const l = out.querySelector('.marker-list'), b = l.querySelectorAll('.marker-row > input')[i]; l.scrollTop = was; b.focus({ preventScroll: true }); US.markerDone.small(b); }
    const WORD = { sure: 'Found', check: 'Please check', gone: 'Not in this cut', there: 'Already there' };
    const notesOf = () => { const l = N.rounds(), xs = N.notesOn(plan.A.id, l); return { l, xs }; };
    function draw() {
      US.clear(out); if (!plan) return;
      const { A, B, rows } = plan, tc = t => K().tc(t, B.fps, B.zero, B.drop), take = rows.filter(r => r.take && r.state !== 'there').length, mine = notesOf().xs.length;
      out.appendChild(rows.length ? h('div.marker-list', rows.slice().sort((a, b) => ['check', 'gone', 'sure', 'there'].indexOf(a.state) - ['check', 'gone', 'sure', 'there'].indexOf(b.state) || a.marker.start - b.marker.start).slice(0, 500).map((r, i) => h('div.marker-row', { style: { borderLeft: `5px solid ${hex(r.marker.color || 0)}` } },
        h('input', { type: 'checkbox', checked: !!r.take && r.state !== 'there', disabled: r.state === 'there', onchange: e => { r.take = e.target.checked; popped(i); } }),
        h('button.btn.small.ghost.marker-tc', { title: 'Look at this place in the new cut', onclick: () => jump(B.id, r.to) }, tc(r.to)),
        h('div.grow.marker-texts', h('div', keep(r.marker.name || 'Marker')), h('div.field-hint', `${WORD[r.state]} · `, keep(r.why))),
        r.options.length > 1 ? ui.select({ value: String(r.to), onChange: v => { const len = r.end != null ? r.end - r.to : 0; r.to = +v; r.end = len ? r.to + len : null; draw(); }, options: r.options.map(t => ({ value: String(t), label: tc(t) })) }) : null)))
        : ui.empty({ title: 'No markers on that cut’s timeline', text: 'Markers on the clips already show in every cut.' }));
      if (rows.length || mine) US.append(out, [h('div.row.note-acts', ui.button(take ? `Put ${US.plural(take, 'marker')} on the new cut` : mine ? 'Move the client notes over' : 'Tick the markers to carry', { kind: 'primary', disabled: !take && !mine, onClick: apply })),
        h('div.field-hint', 'The old cut keeps its markers.', mine ? ` Its ${US.plural(mine, 'client note')} move to the new cut’s checklist, ticks and all.` : '')]);
    }
    async function apply() {
      const { A, B, rows } = plan, put = rows.filter(r => r.take && r.state !== 'there');
      await job('Carrying the markers over', async j => {
        j.set({ who: 'premiere' });
        for (let i = 0; i < put.length; i += 50) { j.progress(i / put.length); const part = put.slice(i, i + 50), g = await US.host.call('addSequenceMarkers', { seqId: B.id, where: 'sequence', markers: part.map(r => ({ start: r.to, end: r.end, name: r.marker.name, comment: r.marker.comment, color: r.marker.color || 0 })) }); part.forEach((r, k) => { r.guid = (g || [])[k] || ''; r.state = 'there'; }); }
        const { l, xs } = notesOf(), by = new Map(rows.map(r => [r.marker.guid, r]));
        for (const { round, note: n } of xs) {
          const r = by.get(n.guid);
          n.seqId = B.id; round.seqId = B.id; round.seqName = B.name;
          if (r && r.guid) { n.guid = r.guid; n.start = r.to; n.end = r.end; delete n.gone; }
          else if (n.start != null && !/^clip:/.test(String(n.guid || ''))) { n.guid = ''; n.gone = true; if (r && r.to != null) { n.start = r.to; n.end = r.end; } }
        }
        if (xs.length) N.save(l);
        plan = null; draw(); if (onDone) onDone();
        return { summary: `${US.plural(put.length, 'marker')} put on “${B.name}”${xs.length ? ` · ${US.plural(xs.length, 'client note')} moved over` : ''}` };
      });
    }
    const card = ui.card(h('div.card-title', 'Carry markers to a new cut'), h('div.grid2', ui.field('From the older cut', oldSel), ui.field('To the new cut', newSel)), h('div.field-hint', 'Each marker follows the shot, or the words, it sits on. You see where each one goes before anything is added.'),
      h('div.row.note-acts', ui.button('Find where they go', { onClick: find })), out);
    return { el: card, fill, start: async id => { await fill(id); await find(); } };
  }
  function searchCard() {
    const out = h('div'), box = ui.input({ placeholder: 'Words in a marker’s name or comment…', onEnter: () => go() });
    async function go() {
      const q = box.value.trim().toLowerCase(); if (!q) return;
      await job('Searching every sequence', async j => {
        const seqs = (await US.host.call('listSequences')) || [], hits = [];
        for (let i = 0; i < seqs.length; i++) { j.check(); j.set({ who: 'premiere' }).progress(i / seqs.length, `Sequence ${i + 1} of ${seqs.length} · ${seqs[i].name}`); let s = null; try { s = await US.host.call('sequenceInfo', { seqId: seqs[i].id, clips: false }); } catch (e) { continue; } for (const m of s.markers || []) if (`${m.name || ''} ${m.comment || ''}`.toLowerCase().includes(q)) hits.push({ s: seqs[i], m, fps: s.fps || 25 }); }
        US.clear(out);
        out.appendChild(hits.length ? h('div.marker-list', hits.slice(0, 300).map(x => h('button.note-hit', { style: { borderLeftColor: hex(x.m.color || 0) }, title: 'Open the sequence here', onclick: () => jump(x.s.id, x.m.start) }, h('b', keep(x.m.name || 'Marker')), h('span.field-hint', keep(x.s.name), ` · ${US.fmtDur(x.m.start)}`)))) : ui.empty({ title: 'No markers match' }));
        return { summary: `${US.plural(hits.length, 'marker')} in ${US.plural(new Set(hits.map(x => x.s.id)).size, 'sequence')}` };
      });
    }
    return { el: ui.card(h('div.card-title', 'Search every sequence'), h('div.row', h('div.grow', box), ui.button('Search', { small: true, onClick: go })), out) };
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** The page that goes with the pictures: one row per marker – picture, time, name and note. rows: [{file, tc, name, comment, color}] */
  const picturePage = (title, rows) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:14px/1.45 system-ui,sans-serif;margin:24px auto;max-width:900px;padding:0 16px;color:#222}h1{font-size:20px}article{display:flex;gap:16px;padding:12px 0;border-top:1px solid #ddd;break-inside:avoid}img{width:320px;max-width:45%;height:auto;align-self:flex-start}p{white-space:pre-wrap;margin:4px 0}time{font-family:ui-monospace,monospace;color:#666}</style><h1>${esc(title)}</h1>${rows.map(r => `<article>${r.file ? `<img src="${encodeURIComponent(r.file)}" alt="">` : ''}<div><time>${esc(r.tc)}</time><p><b style="border-left:5px solid ${r.color};padding-left:6px">${esc(r.name)}</b></p><p>${esc(r.comment)}</p></div></article>`).join('')}</html>\n`;
  function picturesCard({ getTicked }) {
    let which = 'ticked'; const hint = h('div.field-hint');
    const sel = ui.select({ value: which, options: [{ value: 'ticked', label: 'The markers ticked in the list' }, { value: 'todo', label: 'Client notes still to do' }, { value: 'all', label: 'Every marker on the timeline' }].concat(K().COLOURS.map(c => ({ value: String(c.i), label: `The ${c.name.toLowerCase()} ones` }))), onChange: x => { which = x; } });
    async function save() {
      const s = curSeq(); if (!s) { ui.showError(noSeq()); return; }
      let now; try { now = await light(s.id); } catch (e) { ui.showError(e); return; }
      const ticked = getTicked(), todo = new Set(N.notesOn(s.id).filter(x => x.note.status === 'todo').map(x => x.note.guid));
      const ms = which === 'ticked' ? ticked : now.markers.filter(m => which === 'all' || (which === 'todo' ? todo.has(m.guid) : m.color === +which));
      if (!ms.length) { ui.toast({ type: 'info', title: 'No markers to save', text: which === 'ticked' ? 'Tick some in the list first, under Markers.' : '' }); return; }
      if (ms.length > 40 && !(await ui.confirm({ title: `Save ${ms.length} pictures?`, text: `${RES ? 'Resolve' : 'Premiere'} is busy while they’re saved. You can stop it at any time.` }))) return;
      await job('Saving pictures of the markers', async j => {
        const path = require('path'), fs = require('fs'), dir = US.encoder.unique(path.join(US.fsx.exportsDir(), US.audioKit.safeName(`Marker pictures – ${now.name}`).slice(0, 60).trim())); fs.mkdirSync(dir, { recursive: true });
        const rows = [], had = new Map(); let failed = 0;
        for (let i = 0; i < ms.length; i++) {
          j.check(); const m = ms[i], t = K().tc(m.start, now.fps, now.zero, now.drop), f = Math.round(m.start / now.frame); j.set({ who: 'premiere' }).progress(i / ms.length, `Picture ${i + 1} of ${ms.length}`);
          if (!had.has(f)) try { const p = await US.host.call('exportFrame', { seqId: now.id, seconds: Math.min(m.start, Math.max(0, now.duration - now.frame)), outBase: path.join(dir, US.audioKit.safeName(`${String(i + 1).padStart(3, '0')} ${t.replace(/[:;]/g, '-')} ${m.name || ''}`).slice(0, 50).trim().replace(/\.+$/, '')) }); had.set(f, path.basename(p)); } catch (e) { failed++; had.set(f, ''); }
          rows.push({ file: had.get(f), tc: t, name: m.name || 'Marker', comment: m.comment || '', color: hex(m.color || 0) });
        }
        if (failed && failed >= had.size) throw new US.UserError('RENDER_FAILED', { title: 'Couldn’t save the pictures.', action: `Check ${RES ? 'Resolve' : 'Premiere'} can show the sequence, then try again.` });
        const page = path.join(dir, 'Markers.html'); if (withPage.get()) fs.writeFileSync(page, picturePage(now.name, rows));
        ui.toast({ type: 'ok', title: `${US.plural(had.size - failed, 'picture')} saved`, text: 'In Documents › JMG Ultra Studio.', action: { label: 'Open', fn: () => US.audioKit.open(withPage.get() ? page : dir) } });
        return { summary: `${US.plural(had.size - failed, 'picture')} saved${failed ? ` · ${failed} couldn’t be` : ''}` };
      });
    }
    const withPage = ui.toggle({ label: 'A page with the notes too', hint: 'Picture, time and note for each – to send, or print as a PDF.', value: US.settings.get('markers.picturePage', true), onChange: x => US.settings.set('markers.picturePage', x) });
    return { el: ui.card(h('div.card-title', 'Pictures of markers'), ui.field('Which', sel), withPage, h('div.row.note-acts', ui.button('Save the pictures', { onClick: save })), hint) };
  }
  function morePane({ onDone, getTicked }) {
    const el = h('div.marker-pane'); let carry = null;
    const parts = {};
    function draw() {
      US.clear(el);
      if (N.on('carry')) { carry = parts.carry = parts.carry || carryCard({ onDone }); el.appendChild(carry.el); }
      if (N.on('search')) el.appendChild((parts.search = parts.search || searchCard()).el);
      if (N.on('pictures')) el.appendChild((parts.pictures = parts.pictures || picturesCard({ getTicked })).el);
    }
    return { el, show() { draw(); if (N.on('carry')) carry.fill(); }, start(id) { draw(); return carry.start(id); } };
  }
  US.markerNotesUI = { light, stamp, featuresCard, notesPane, morePane, picturePage };
})();
