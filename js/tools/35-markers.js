/* JMG Ultra Studio – Markers: every marker on the open sequence, or on the clips selected in the Project panel / Media
   Pool, in one list to search, filter by colour, rename, recolour, comment, move and delete – one at a time or ticked
   together. Add markers at the playhead, every so often, at every cut or clip, or show the clips' own markers on the
   timeline. Notes are pasted in one place, Client notes (js/tools/35-markers-view.js), as a checklist or as plain
   markers. Export them as text, a spreadsheet or YouTube chapters, and tidy up duplicates. Pure logic (unit-tested) first, then the tab. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui, M = US.motion;
  const RES = US.app.is('resolve');

  /* ---------- colours: Premiere's marker colours 0–7 (Resolve's nearest names) ---------- */
  const COLOURS = [
    { i: 0, name: 'Green', hex: '#3fbf4a' }, { i: 1, name: 'Red', hex: '#e2483f' }, { i: 2, name: 'Purple', hex: '#a35bd6' }, { i: 3, name: 'Orange', hex: '#f08a24' },
    { i: 4, name: 'Yellow', hex: '#e2d33a' }, { i: 5, name: 'White', hex: '#d8d8d8' }, { i: 6, name: 'Blue', hex: '#3d7ff0' }, { i: 7, name: 'Cyan', hex: '#29c4d8' }
  ];
  const COLOUR_WORDS = { green: 0, red: 1, purple: 2, magenta: 2, orange: 3, sand: 3, yellow: 4, white: 5, cream: 5, blue: 6, cyan: 7, teal: 7 };
  const colourOf = w => { const k = String(w || '').toLowerCase().trim(); return k in COLOUR_WORDS ? COLOUR_WORDS[k] : /^\d$/.test(k) && +k < 8 ? +k : null; };

  /* ---------- timecodes ---------- */
  // Frame counting and drop-frame are US.time's (js/core/time.js): one rule for every timecode in the panel.
  /** Seconds -> "01:00:00:00" (drop-frame: "01:00:00;00", in Premiere "01;00;00;00") at the sequence's rate. */
  const secToTC = (sec, fps = 25, drop = false) => US.time.toTC(sec, fps, drop);
  const tcToSec = (hh, mm, ss, ff, fps, drop) => US.time.tcToSec(hh, mm, ss, ff, fps, drop);
  /**
   * "01:02:03:12", "01:02:03;12", "01;02;03;12", "1:02:03", "02:03", "2:03.5", "75s", "75" -> seconds (null if it
   * isn't one). Full timecodes count frames at fps; ";" (or drop: true) means drop-frame at 29.97 / 59.94.
   */
  function parseTime(str, fps = 25, drop = false) {
    const s = String(str || '').trim();
    let m = /^(\d{1,2})([:;])(\d{2})[:;](\d{2})([:;.])(\d{2})$/.exec(s);
    if (m) return tcToSec(+m[1], +m[3], +m[4], +m[6], fps, drop || m[2] === ';' || m[5] === ';');
    if ((m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(s))) return tcToSec(+m[1], +m[2], +m[3], 0, fps, drop);
    if ((m = /^(\d{1,2}):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(s))) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    if ((m = /^(\d{1,3}):(\d{2}(?:\.\d+)?)$/.exec(s))) return +m[1] * 60 + +m[2];
    if ((m = /^(\d+(?:\.\d+)?)\s*s(?:ec(?:onds?)?)?$/i.exec(s))) return +m[1];
    if ((m = /^(\d+(?:\.\d+)?)$/.exec(s))) return +m[1];
    return null;
  }
  /** Seconds -> "00:01:23:12" at the sequence's rate, from its start timecode (zero). */
  const tc = (t, fps = 25, zero = 0, drop = false) => secToTC(t + zero, fps, drop);

  /* ---------- markers from text ---------- */
  /**
   * Plain markers from a text, as Client notes › Just markers makes them. Reading is js/tools/35-markers-notes.js's
   * (an email, a chat, a spreadsheet, Frame.io's JSON, a Resolve marker EDL): every note with a time becomes a marker.
   * Times past the sequence's start timecode (01:00:00:00) are counted from it. -> [{start, end?, name, comment, color}]
   */
  const fromText = (text, o = {}) => US.markerNotes.asMarkers(text, o);

  /* ---------- markers out as text ---------- */
  const lineOf = (m, fps, zero, drop) => `${tc(m.start, fps, zero, drop)}${m.end > m.start + 1e-6 ? ` – ${tc(m.end, fps, zero, drop)}` : ''}\t${COLOURS[m.color] ? COLOURS[m.color].name : ''}\t${m.name || ''}${m.comment ? '\t' + m.comment.replace(/\s+/g, ' ') : ''}`;
  function toText(markers, { fps = 25, zero = 0, drop = false } = {}) { return markers.map(m => lineOf(m, fps, zero, drop)).join('\n') + '\n'; }
  function toCSV(markers, { fps = 25, zero = 0, drop = false } = {}) {
    const q = v => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    return ['In,Out,Duration,Colour,Name,Comment'].concat(markers.map(m => [tc(m.start, fps, zero, drop), m.end > m.start ? tc(m.end, fps, zero, drop) : '', m.end > m.start ? (m.end - m.start).toFixed(2) : '', COLOURS[m.color] ? COLOURS[m.color].name : '', m.name || '', m.comment || ''].map(q).join(','))).join('\r\n') + '\r\n';
  }
  /** YouTube chapters: the first at 0:00, at least 10 s apart (closer ones are skipped). */
  function toChapters(markers) {
    const out = []; let last = -Infinity;
    const fmt = t => { const s = Math.floor(t), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return `${hh ? hh + ':' + String(mm).padStart(2, '0') : mm}:${String(ss).padStart(2, '0')}`; };
    const ms = markers.slice().sort((a, b) => a.start - b.start);
    if (!ms.length) return '';
    if (ms[0].start > 0.5) out.push(`0:00 Intro`), last = 0;
    for (const m of ms) { if (m.start - last < 10) continue; out.push(`${fmt(m.start)} ${m.name || 'Chapter'}`); last = m.start; }
    return out.join('\n') + '\n';
  }

  /* ---------- making markers ---------- */
  /** Every `every` seconds from..to: "Every 30 s · 1", "… 2". */
  function every(seconds, { from = 0, to = 0, name = '', color = 0 } = {}) {
    const out = [], step = Math.max(1, +seconds || 0);
    for (let t = from, n = 1; t < to - 0.01 && out.length < 1000; t += step, n++) out.push({ start: t, end: null, name: `${name || 'Marker'} ${n}`, comment: '', color });
    return out;
  }
  /**
   * At every cut on a track (where one piece meets the next) or at the start of every clip, named after the clip.
   * -> [{start, name, comment, color}]
   */
  function atClips(clips, { mode = 'cuts', color = 0, frame = 1 / 25 } = {}) {
    const cs = (clips || []).filter(c => !c.disabled).slice().sort((a, b) => a.start - b.start), out = [];
    cs.forEach((c, i) => {
      const p = cs[i - 1];
      if (mode === 'cuts' && !(p && Math.abs(c.start - p.end) <= frame * 1.5)) return;
      out.push({ start: c.start, end: null, name: mode === 'cuts' ? `Cut ${out.length + 1}` : c.name, comment: mode === 'cuts' ? `${p.name} → ${c.name}` : '', color });
    });
    return out;
  }
  /** The clips' own markers where they show on the timeline (only those inside the part of the clip used). */
  function clipMarkersOnTimeline(uses, { tag = true } = {}) {
    const out = [];
    for (const u of uses) {
      const sp = Math.abs(u.clip.speed || 1) || 1;
      for (const m of u.markers || []) {
        if (m.start < u.clip.in - 1e-6 || m.start > u.clip.out + 1e-6) continue;
        const start = u.clip.start + (m.start - u.clip.in) / sp, end = m.end > m.start ? Math.min(u.clip.end, start + (m.end - m.start) / sp) : null;
        out.push({ start, end, name: m.name || '', comment: [m.comment, tag ? `From the clip “${u.clip.name}”` : ''].filter(Boolean).join('\n'), color: m.color || 0 });
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }
  /**
   * The clips' own markers as they show in a sequence: one row per clip marker, where it first shows, however often the
   * clip is used. byItem: Map(itemId -> the clip's markers, in the clip's own time).
   * -> [{guid: "clip:<item id>:<guid>", start, end, name, comment, color, itemId, onClip, uses, srcStart, srcEnd, speed}]
   */
  function clipMarkersInSequence(info, byItem) {
    const rows = new Map(), frame = info.frame || 1 / (info.fps || 25);
    for (const tr of (info.video || []).concat(info.audio || [])) for (const c of tr.clips || []) {
      if (!c.itemId || c.isSequence) continue;
      const sp = Math.abs(c.speed || 1) || 1;
      for (const m of byItem.get(c.itemId) || []) {
        if (m.start < c.in - 1e-6 || m.start > c.out + 1e-6) continue;
        const guid = `clip:${c.itemId}:${m.guid}`, start = c.start + (m.start - c.in) / sp;
        const end = m.end > m.start + 1e-6 ? Math.min(c.end, start + (m.end - m.start) / sp) : start;
        let r = rows.get(guid);
        if (!r) rows.set(guid, (r = { guid, start, end, name: m.name || '', comment: m.comment || '', color: m.color || 0, itemId: c.itemId, onClip: c.name || '', at: new Set(), srcStart: m.start, srcEnd: m.end, speed: sp }));
        else if (start < r.start) Object.assign(r, { start, end, onClip: c.name || r.onClip, speed: sp });
        r.at.add(Math.round(start / frame));   // a clip's picture and sound (V1 and A1) are one use
      }
    }
    return Array.from(rows.values()).map(r => { const o = Object.assign({}, r, { uses: r.at.size }); delete o.at; return o; }).sort((a, b) => a.start - b.start);
  }
  /** The fields that move a marker by `by` seconds of the timeline – a clip marker in the clip's own time. */
  function moveFields(m, by) {
    const sp = m.itemId ? m.speed || 1 : 1, s0 = m.itemId ? m.srcStart : m.start, e0 = m.itemId ? m.srcEnd : m.end;
    return { start: Math.max(0, s0 + by * sp), end: e0 > s0 + 1e-6 ? Math.max(0, e0 + by * sp) : null };
  }
  /** Duplicates: a marker at the same time (within a frame) with the same name as one before it, in the same place (the timeline or the same clip) -> guids. */
  function duplicates(markers, frame = 1 / 25) {
    const out = [], ms = markers.slice().sort((a, b) => a.start - b.start);
    ms.forEach((m, i) => { for (let j = i - 1; j >= 0 && m.start - ms[j].start <= frame; j--) if ((ms[j].name || '') === (m.name || '') && (ms[j].itemId || '') === (m.itemId || '') && !out.includes(ms[j].guid)) { out.push(m.guid); break; } });
    return out;
  }
  /** The markers a search and colour chips leave. */
  function filter(markers, { text = '', colours = null } = {}) {
    const q = String(text).trim().toLowerCase();
    return markers.filter(m => (!colours || colours.has(m.color)) && (!q || `${m.name} ${m.comment}`.toLowerCase().includes(q)));
  }
  /** The list in another order: 'time' | 'name' | 'colour' | 'length' (ties by time). */
  function sortBy(markers, by) {
    const len = m => Math.max(0, (m.end || 0) - m.start), f = { name: (a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }), colour: (a, b) => a.color - b.color, length: (a, b) => len(b) - len(a) }[by];
    return f ? markers.slice().sort((a, b) => f(a, b) || a.start - b.start) : markers;
  }
  /** Words replaced in names and comments (capitals don't matter; what's typed is plain words, not a pattern). -> [{marker, fields}] */
  function replaceIn(markers, find, put) {
    if (!find) return [];
    const re = new RegExp(String(find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), out = [];
    for (const m of markers) { const f = {}; for (const k of ['name', 'comment']) { const v = String(m[k] || ''), n = v.replace(re, () => put); if (n !== v) f[k] = n; } if (Object.keys(f).length) out.push({ marker: m, fields: f }); }
    return out;
  }
  /** New names from a pattern: {n} number, {name} the old name, {tc} its timecode. */
  function rename(markers, pattern, { fps = 25, zero = 0, from = 1, drop = false } = {}) {
    return markers.map((m, i) => ({ guid: m.guid, name: String(pattern).replace(/\{n\}/g, String(from + i)).replace(/\{name\}/g, m.name || '').replace(/\{tc\}/g, tc(m.start, fps, zero, drop)).trim() }));
  }

  /* ---------- the marker pad: big buttons that each make one kind of marker ---------- */
  const LENGTHS = { point: 'A point', secs: 'Seconds', clip: 'The clip under the playhead', inout: 'In to Out', toggle: 'Press to start, press to end' };
  const WHERES = { auto: 'Where new markers go', timeline: 'Timeline', clips: 'Clip', both: 'Both' };
  /** Settings › Markers (also in the tab's Add markers): 'sequence' | 'clips' | 'both' -> the pad's words. */
  const PLACE = { sequence: 'Timeline', clips: 'Clip', both: 'Both' };
  const PAD_DEFAULTS = [
    { id: 'good', label: 'Good', color: 0, length: 'point', secs: 2, where: 'auto', key: '1' },
    { id: 'fix', label: 'Fix', color: 1, length: 'point', secs: 2, where: 'auto', key: '2' },
    { id: 'note', label: 'Note…', color: 4, length: 'point', secs: 2, where: 'auto', key: '3', ask: true },
    { id: 'broll', label: 'B-roll here', color: 7, length: 'toggle', secs: 5, where: 'auto', key: '4' },
    { id: 'highlight', label: 'Highlight', color: 3, length: 'toggle', secs: 5, where: 'auto', key: '5' },
    { id: 'music', label: 'Music cue', color: 6, length: 'secs', secs: 4, where: 'auto', key: '6' },
    { id: 'chapter', label: 'Chapter', color: 2, length: 'point', secs: 2, where: 'auto', key: '7', chapter: true },
    { id: 'shot', label: 'Whole clip', color: 5, length: 'clip', secs: 2, where: 'auto', key: '8' },
    { id: 'select', label: 'Select on the clip', color: 0, length: 'secs', secs: 5, where: 'clips', key: '9' }
  ];
  const describePad = (b, place = 'sequence') => `${b.length === 'secs' ? `${b.secs} s` : LENGTHS[b.length]} · ${b.where === 'auto' ? PLACE[place] || 'Timeline' : WHERES[b.where] || 'Timeline'}${b.key ? ` · key ${b.key}` : ''}`;
  /** The clip seen at a time: the topmost enabled video clip there, else the first audio clip. */
  function clipAt(info, t) {
    const look = (tracks, top) => { const ts = (tracks || []).slice(); if (top) ts.reverse(); for (const tr of ts) for (const c of tr.clips || []) if (!c.disabled && t >= c.start - 1e-6 && t < c.end) return c; return null; };
    return look(info.video, true) || look(info.audio, false);
  }
  /**
   * What a pad button does at the playhead. info: sequenceInfo (with playhead); pending: when a start/stop button was
   * started. -> {start: t} (a start/stop button waiting for its end) | {marker, where} | {error}. where is undefined for a
   * button that follows Settings › Markers (the host fills it in).
   */
  function press(b, info, { pending = null, name = '' } = {}) {
    const t = info.playhead, frame = info.frame || 1 / (info.fps || 25), dur = info.duration || Infinity;
    if (t == null || !isFinite(t)) return { error: 'Couldn’t read where the playhead is.' };
    const mk = (start, end, extra = {}) => ({ marker: Object.assign({ start, end: end != null && end > start + frame / 2 ? end : null, name: name || b.name || b.label.replace(/…$/, ''), comment: '', color: b.color, chapter: !!b.chapter }, extra), where: b.where === 'auto' ? undefined : b.where || 'timeline' });
    if (b.length === 'toggle') {
      if (pending == null) return { start: t };
      return mk(Math.min(pending, t), Math.max(pending, t));
    }
    if (b.length === 'secs') return mk(t, Math.min(dur, t + Math.max(0.04, +b.secs || 1)));
    if (b.length === 'clip') { const c = clipAt(info, t); return c ? mk(c.start, c.end, { comment: c.name }) : { error: 'There’s no clip under the playhead.' }; }
    if (b.length === 'inout') {
      const a = +info.inPoint, z = +info.outPoint;
      if (!(isFinite(a) && isFinite(z) && z > a + frame) || (a < frame && z >= dur - frame)) return { error: 'Set In and Out points in the Timeline first (I and O).' };
      return mk(a, z);
    }
    return mk(t, null);
  }
  /**
   * "End it here" for the pad's last marker: a timeline marker ends at the playhead; one on a clip ends at the same
   * moment in the clip's own time (the clip it was put on – the one under its start).
   */
  function endFields(guids, info, start, t) {
    const c = clipAt(info, start), sp = c ? Math.abs(c.speed || 1) || 1 : 1;
    return guids.map(g => (/^clip:/.test(String(g)) && c && c.in != null ? { guid: g, end: Math.min(c.out != null ? c.out : Infinity, c.in + (t - c.start) * sp) } : { guid: g, end: t }));
  }
  /** The marker at the playhead: one that covers it (the latest to start), else the nearest within half a second. */
  function markerAt(markers, t, frame = 1 / 25) {
    const covering = markers.filter(m => m.start <= t + frame / 2 && t <= Math.max(m.end || m.start, m.start) + frame / 2).sort((a, b) => b.start - a.start);
    if (covering.length) return covering[0];
    const near = markers.map(m => ({ m, d: Math.abs(m.start - t) })).filter(x => x.d <= 0.5).sort((a, b) => a.d - b.d);
    return near.length ? near[0].m : null;
  }

  /* ---------- reading what's there ---------- */
  /** The open sequence: its markers, tracks and timing – with clipMarkers, the clips' own markers where they show too. */
  async function readSequence(seqId, { clipMarkers = false } = {}) {
    const [info, timing] = await Promise.all([US.host.call('sequenceInfo', { seqId }), US.host.call('storySequenceTiming', { seqId }).catch(() => ({ zero: 0 }))]);
    const fps = info.fps || (info.frame ? 1 / info.frame : 25);
    let markers = (info.markers || []).map(m => Object.assign({ color: 0 }, m, { owner: seqId }));
    if (clipMarkers) {
      const byItem = new Map();
      for (const tr of (info.video || []).concat(info.audio || [])) for (const c of tr.clips || []) {
        if (!c.itemId || c.isSequence || byItem.has(c.itemId) || byItem.size >= 400) continue;
        let ms = []; try { ms = (await US.host.call('clipMarkers', { id: c.itemId })) || []; } catch (e) { /* none */ }
        byItem.set(c.itemId, ms);
      }
      markers = markers.concat(clipMarkersInSequence(Object.assign({ frame: 1 / fps }, info), byItem).map(m => Object.assign(m, { owner: seqId }))).sort((a, b) => a.start - b.start);
    }
    return { kind: 'sequence', id: seqId, name: info.name, fps, zero: timing.zero || 0, drop: timing.drop != null ? !!timing.drop : !!info.drop, frame: info.frame || 1 / fps, duration: info.duration, info, markers };
  }
  /** The clips selected in the Project panel / Media Pool; then: what to press once some are. */
  async function selectedClips(then = 'Read again') {
    const items = (await US.host.call('selectionList', { kinds: ['video', 'audio', 'image'] })) || [];
    if (!items.length) throw new US.UserError('NOTHING_FOUND', { title: 'No clips are selected.', action: `Select clips in the ${RES ? 'Media Pool' : 'Project panel'}, then press ${then}.` });
    return items;
  }
  /** Those clips, each with its markers. */
  async function readClips() {
    const items = await selectedClips(), out = [];
    for (const it of items.slice(0, 200)) { let ms = []; try { ms = await US.host.call('clipMarkers', { id: it.id }); } catch (e) { /* no markers */ } out.push({ id: it.id, name: it.name, markers: ms.map(m => Object.assign({ color: 0 }, m, { owner: it.id, clip: it.name })) }); }
    return { kind: 'clips', items: out, fps: 25, zero: 0, markers: out.flatMap(x => x.markers) };
  }
  const newIds = new Map();   // a changed marker can get a new id: old -> new, so the list knows its row again (emptied when it's drawn)
  /** Markers changed on their owner (the sequence, or each clip). changes: [{marker, ...fields}] */
  async function update(src, changes) {
    const by = new Map();
    for (const c of changes) { const k = c.marker.owner; if (!by.has(k)) by.set(k, []); by.get(k).push(Object.assign({ guid: c.marker.guid }, c.fields)); }
    let done = 0;
    for (const [owner, list] of by) { const r = await US.host.call('updateMarkers', src.kind === 'sequence' ? { seqId: owner, markers: list } : { id: owner, markers: list }); done += r.done || 0; for (const [was, now] of Object.entries(r.guids || {})) if (was !== now) newIds.set(owner + '|' + was, owner + '|' + now); }
    return done;
  }
  async function remove(src, markers) {
    if (src.kind === 'sequence') return US.host.call('removeSequenceMarkers', { seqId: src.id, guids: markers.map(m => m.guid) });
    let n = 0; const by = new Map();
    for (const m of markers) { if (!by.has(m.owner)) by.set(m.owner, []); by.get(m.owner).push(m.guid); }
    for (const [id, guids] of by) n += await US.host.call('removeClipMarkers', { id, guids });
    return n;
  }

  /* ---------- the Assistant ---------- */
  const seqOrThrow = () => { const s = US.ctx.sequence; if (!s) throw new US.UserError('NO_SEQUENCE'); return s; };
  US.actions.register({
    id: 'markers.add', tool: 'markers', title: 'Add markers to the sequence', changes: true,
    describe: 'Adds markers to the open sequence: one at the playhead (with a name and colour), one every so many seconds, at every cut, or at the start of every clip.',
    params: { where: { type: 'enum', options: ['playhead', 'every', 'cuts', 'clips'], default: 'playhead', desc: 'At the playhead, every N seconds, at every cut, or at every clip' }, name: { type: 'string', default: '', desc: 'The marker’s name' }, seconds: { type: 'number', default: 30, desc: 'For every: how often' }, color: { type: 'number', default: 0, desc: 'Colour 0–7: green, red, purple, orange, yellow, white, blue, cyan' } },
    examples: ['add a red marker here called fix the sound', 'add a marker every 30 seconds', 'put a marker at every cut'],
    match(t) {
      if (!/\bmarkers?\b/i.test(t) || !/\b(add|put|drop|place|make|mark)\b/i.test(t) || /\b(remove|delete|clear|export|list|copy|save)\b/i.test(t) || /\b(beats?|bars?|tempo|bpm|music|songs?|pauses?|silences?|moments?)\b/i.test(t)) return null;   // those are Beat Cut's, Song Splitter's, Silence Cut's and Story's
      const cw = Object.keys(COLOUR_WORDS).find(w => new RegExp(`\\b${w}\\b`, 'i').test(t)), color = cw ? COLOUR_WORDS[cw] : 0;
      const ev = /\bevery\s+(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|mins?|minutes?)\b/i.exec(t);
      if (ev) return { where: 'every', seconds: +ev[1] * (/^m/i.test(ev[2]) ? 60 : 1), color, _score: 2.6 };
      if (/\b(every|each)\s+(cut|edit)/i.test(t)) return { where: 'cuts', color, _score: 2.6 };
      if (/\b(every|each)\s+(clip|shot)/i.test(t)) return { where: 'clips', color, _score: 2.6 };
      const nm = /\b(?:called|named|saying|that says)\s+["“']?(.+?)["”']?\s*$/i.exec(t);
      return { where: 'playhead', name: nm ? nm[1] : '', color, _score: 2.4 };
    },
    run: async p => {
      const s = seqOrThrow(), src = await readSequence(s.id);
      let ms;
      if (p.where === 'every') ms = every(p.seconds, { to: src.duration, name: p.name || `Every ${p.seconds} s`, color: p.color });
      else if (p.where === 'cuts' || p.where === 'clips') { const tr = (src.info.video || []).find(t => (t.clips || []).length) || (src.info.audio || [])[0]; ms = tr ? atClips(tr.clips, { mode: p.where, color: p.color, frame: src.frame }) : []; }
      else { await US.refreshContext(); const at = US.ctx.sequence && US.ctx.sequence.playhead; if (at == null) throw new US.UserError('NOTHING_FOUND', { title: 'Couldn’t read where the playhead is.' }); ms = [{ start: at, end: null, name: p.name || 'Marker', comment: '', color: p.color }]; }
      if (!ms.length) return { summary: 'No markers to add.' };
      await US.host.call('addSequenceMarkers', { seqId: s.id, markers: ms });
      return { summary: `${US.plural(ms.length, 'marker')} added to “${s.name}”${p.where === 'playhead' ? ` at ${tc(ms[0].start, src.fps, src.zero, src.drop)}` : ''}.` };
    }
  });
  US.actions.register({
    id: 'markers.export', tool: 'markers', title: 'List the sequence’s markers', changes: false,
    describe: 'Copies the open sequence’s markers as a list (timecode, colour, name, comment) – or as YouTube chapters – ready to paste.',
    params: { as: { type: 'enum', options: ['text', 'chapters'], default: 'text', desc: 'A list, or YouTube chapters' } },
    examples: ['copy the markers as a list', 'export my markers', 'markers as youtube chapters'],
    match: t => (/\bmarkers?\b/i.test(t) && /\b(list|export|copy|save|chapters?)\b/i.test(t) && !/\b(add|remove|delete)\b/i.test(t) ? { as: /\bchapters?\b|youtube/i.test(t) ? 'chapters' : 'text', _score: 2.5 } : null),
    run: async p => {
      const s = seqOrThrow(), src = await readSequence(s.id);
      if (!src.markers.length) return { summary: `“${s.name}” has no markers.` };
      ui.copy(p.as === 'chapters' ? toChapters(src.markers) : toText(src.markers, src));
      return { summary: `${US.plural(src.markers.length, 'marker')} copied${p.as === 'chapters' ? ' as YouTube chapters' : ''} – paste them anywhere.` };
    }
  });
  US.actions.register({
    id: 'markers.clean', tool: 'markers', title: 'Remove duplicate markers', changes: true,
    describe: 'Removes markers on the open sequence that repeat one at the same time with the same name.',
    examples: ['remove duplicate markers', 'clean up the markers'],
    match: t => (/\bmarkers?\b/i.test(t) && /\b(duplicates?|doubled|clean ?up|tidy)\b/i.test(t) ? { _score: 2.6 } : null),
    run: async () => {
      const s = seqOrThrow(), src = await readSequence(s.id), d = duplicates(src.markers, src.frame);
      if (!d.length) return { summary: `No duplicate markers on “${s.name}”.` };
      const n = await US.host.call('removeSequenceMarkers', { seqId: s.id, guids: d });
      return { summary: `${US.plural(n, 'duplicate marker')} removed from “${s.name}”.` };
    }
  });

  /* ---------- the tab ---------- */
  US.tools.register({
    id: 'markers', name: 'Markers', icon: 'target', group: 'finish', order: 29,
    blurb: 'Every marker in one list – search, recolour, rename, move and delete them; add them at cuts or every so often; export them. Client notes: paste an email, a list of times or a review export, as a checklist to tick off or just as markers; markers carried to a new cut. And colour the selected clips with one press.',
    hostFns: ['sequenceInfo', 'storySequenceTiming', 'addSequenceMarkers', 'removeSequenceMarkers', 'updateMarkers', 'clipMarkers', 'addClipMarkers', 'removeClipMarkers', 'selectionList', 'setPlayhead', 'showInSource', 'listSequences', 'exportFrame', 'clipColourFocus', 'clipColourApply'],
    create() {
      const v = ui.toolView({ icon: 'target', title: 'Markers', blurb: 'Every marker on the open sequence – or on the clips selected in the ' + (RES ? 'Media Pool' : 'Project panel') + ' – in one list. Search and filter by colour; rename, recolour, comment, move or delete them one at a time or ticked together. Add markers at the playhead, every so often or at every cut; paste notes and review exports in Client notes. Export them as a list, a spreadsheet or YouTube chapters.' });
      // what the list shows (its own setting: 'markers.where' is where new markers go – Settings › Markers)
      let where = US.settings.get('markers.list', 'sequence') === 'clips' ? 'clips' : 'sequence', src = null, text = '', colours = null, ticked = new Set(), err = null;
      const listBox = h('div'), head = h('div.field-hint');
      const run = (title, fn) => US.jobs.run({ title, tool: 'markers' }, fn);
      let lastRead = 0;
      /** moving: after something the person did, so the rows may glide; a look that nobody asked for changes the list quietly. */
      async function read(job, moving = false) {
        err = null;
        try {
          if (where === 'sequence') { const s = US.ctx.sequence; if (!s) throw new US.UserError('NO_SEQUENCE', { title: 'No sequence is open.', action: 'Open one in the Timeline, then press Read again.' }); src = await readSequence(s.id, { clipMarkers: showClip() }); }
          else src = await readClips();
        } catch (e) { src = null; err = e; }
        lastRead = Date.now();
        ticked = new Set(Array.from(ticked).filter(g => src && src.markers.some(m => m.guid === g)));
        draw({ moving });
        return { summary: src ? `${US.plural(src.markers.length, 'marker')}` : 'nothing read' };
      }
      const showClip = () => US.settings.get('markers.showClip', true) !== false;
      const placeNow = () => { const x = US.settings.get('markers.where', 'sequence'); return x === 'clips' || x === 'both' ? x : 'sequence'; };
      const N = US.markerNotes, NUI = US.markerNotesUI, has = id => !!NUI && N.on(id);
      const order = () => (has('list') ? US.settings.get('markers.sort', 'time') : 'time');
      const shown = () => (src ? sortBy(filter(src.markers, { text, colours }), order()) : []);
      let at = null;   // the marker Next and Previous are on
      const sel = () => (src ? src.markers.filter(m => ticked.has(m.guid)) : []);
      const after = async p => { await p; await read(null, true); };
      function jump(m) {
        if (src.kind === 'sequence') US.host.call('setPlayhead', { seqId: src.id, seconds: m.start }).catch(e => ui.showError(e));
        else US.host.call('showInSource', { id: m.owner, seconds: m.start }).catch(e => ui.showError(e));
      }
      const swatch = (c, onPick) => {
        const s = ui.select({ options: COLOURS.map(x => ({ value: String(x.i), label: x.name })), value: String(c), onChange: x => onPick(+x) });
        s.classList.add('marker-colour'); s.style.borderLeft = `6px solid ${(COLOURS[c] || COLOURS[0]).hex}`;
        return s;
      };
      function row(m) {
        const ch = fields => run('Changing the marker', () => after(update(src, [{ marker: m, fields }]))).catch(() => {});
        const name = h('input.input.marker-name', { value: m.name || '', placeholder: 'Name', onchange: e => ch({ name: e.target.value }) });
        const comment = h('input.input.marker-comment', { value: m.comment || '', placeholder: 'Comment', onchange: e => ch({ comment: e.target.value }) });
        return h('div.marker-row' + (ticked.has(m.guid) ? '.on' : '') + (at === m.guid ? '.now' : ''), { dataset: { key: m.owner + '|' + m.guid } },
          h('input', { type: 'checkbox', checked: ticked.has(m.guid), onchange: e => { if (e.target.checked) ticked.add(m.guid); else ticked.delete(m.guid); foldBulk(); US.markerDone.small(e.target); } }),
          swatch(m.color, c => ch({ color: c })),
          h('button.btn.small.ghost.marker-tc', { title: src.kind === 'sequence' ? 'Move the playhead here' : 'Show in the Source Monitor', onclick: () => { at = m.guid; jump(m); } }, tc(m.start, src.fps, src.zero, src.drop) + (m.end > m.start + 1e-6 ? ` · ${US.fmtDur(m.end - m.start, true)}` : '')),
          h('div.grow.marker-texts', m.clip ? h('div.field-hint', m.clip) : null,
            m.itemId ? h('div.field-hint.marker-on-clip', { title: 'A marker on the source clip: it shows in every sequence that uses this part of the clip, and moves with the clip' }, `On the clip “${m.onClip}”${m.uses > 1 ? ` · shows ${m.uses} times here` : ''}`) : null, name, comment),
          h('button.icon-btn', { title: m.itemId ? 'Delete this marker from the clip (it goes from every sequence that uses the clip)' : 'Delete this marker', onclick: () => run('Deleting the marker', () => after(remove(src, [m]))) }, US.icon('close', 14)));
      }
      const deleteWords = ms => (ms.some(m => m.itemId) ? 'Markers on clips go from every sequence that uses those clips. ' : '') + 'Undo in ' + (RES ? 'Resolve' : 'Premiere') + ' brings them back.';
      const plain = m => ({ start: m.start, end: m.end > m.start + 1e-6 ? m.end : null, name: m.name, comment: m.comment, color: m.color });
      /** Timeline markers onto the clips under them (one with no clip under it stays where it is). */
      async function toClips(ms) {
        const g = await US.host.call('addSequenceMarkers', { seqId: src.id, markers: ms.map(plain), where: 'clips' });
        const onClip = ms.filter((m, i) => /^clip:/.test((g || [])[i] || '')), stay = (g || []).filter(x => x && !/^clip:/.test(x));
        if (onClip.length || stay.length) await US.host.call('removeSequenceMarkers', { seqId: src.id, guids: onClip.map(m => m.guid).concat(stay) });   // the extra copies of those with no clip under them too
        await read(null, true);
        return { summary: `${US.plural(onClip.length, 'marker')} moved onto the clips${ms.length > onClip.length ? ` · ${ms.length - onClip.length} with no clip under ${ms.length - onClip.length === 1 ? 'it stays' : 'them stay'} on the timeline` : ''}` };
      }
      async function toTimeline(ms) {
        await US.host.call('addSequenceMarkers', { seqId: src.id, markers: ms.map(plain), where: 'sequence' });
        await US.host.call('removeSequenceMarkers', { seqId: src.id, guids: ms.map(m => m.guid) });
        await read(null, true);
        return { summary: `${US.plural(ms.length, 'marker')} moved onto the timeline` };
      }
      const bulk = h('div.row.marker-bulk');
      function drawBulk() {
        US.clear(bulk);
        const n = ticked.size; if (!src || !n) return;
        // US.append skips the buttons left out (the DOM's own append would write “null”)
        US.append(bulk, [h('b', `${n} ticked`),
          swatch(0, c => run('Recolouring', () => after(update(src, sel().map(m => ({ marker: m, fields: { color: c } })))))),
          ui.button('Rename…', { small: true, onClick: async () => { const pat = await ui.promptText({ title: 'Rename the ticked markers', label: '{n} a number · {name} the old name · {tc} its timecode', value: 'Shot {n}' }); if (pat) run('Renaming', () => after(update(src, rename(sel(), pat, src).map((x, i) => ({ marker: sel()[i], fields: { name: x.name } }))))); } }),
          has('list') ? ui.button('Find and replace…', { small: true, title: 'Change words in the ticked markers’ names and comments', onClick: async () => {
            const find = ui.input({ placeholder: 'Find' }), put = ui.input({ placeholder: 'Replace with' });
            if (!(await ui.modal({ title: 'Find and replace in the ticked markers', body: h('div', ui.field('Find', find), ui.field('Replace with', put)), buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Replace', value: true, kind: 'primary' }] }))) return;
            const ch = replaceIn(sel(), find.value, put.value); if (!ch.length) { ui.toast({ type: 'info', title: 'Those words aren’t in the ticked markers' }); return; }
            run('Replacing', () => after(update(src, ch)).then(() => ({ summary: `${US.plural(ch.length, 'marker')} changed` })));
          } }) : null,
          ui.button('Move…', { small: true, title: 'Shift them earlier or later', onClick: async () => { const s = await ui.promptText({ title: 'Move the ticked markers', label: 'Seconds – negative for earlier (e.g. -2.5)', value: '1' }); const by = parseFloat(s); if (s != null && isFinite(by) && by) run('Moving', () => after(update(src, sel().map(m => ({ marker: m, fields: moveFields(m, by) }))))); } }),
          ui.button('Copy as text', { small: true, kind: 'ghost', onClick: () => { ui.copy(toText(sel(), src)); ui.toast({ type: 'ok', title: `${US.plural(n, 'marker')} copied` }); } }),
          src.kind === 'sequence' && sel().some(m => !m.itemId) ? ui.button('Move onto the clips', { small: true, kind: 'ghost', title: 'Put them on the source clips under them instead of the timeline: they then show in every sequence that uses those clips, and move with the clips', onClick: () => run('Moving onto the clips', () => toClips(sel().filter(m => !m.itemId))) }) : null,
          src.kind === 'sequence' && sel().some(m => m.itemId) ? ui.button('Move onto the timeline', { small: true, kind: 'ghost', title: 'Take them off the clips and put them on this sequence’s timeline instead', onClick: async () => { const ms = sel().filter(m => m.itemId); if (await ui.confirm({ title: `Move ${US.plural(ms.length, 'clip marker')} onto the timeline?`, text: 'They come off the clips, so other sequences that use those clips no longer show them. Undo in ' + (RES ? 'Resolve' : 'Premiere') + ' brings them back.' })) run('Moving onto the timeline', () => toTimeline(ms)); } }) : null,
          ui.button('Delete', { small: true, kind: 'danger', onClick: async () => { if (await ui.confirm({ title: `Delete ${US.plural(n, 'marker')}?`, text: deleteWords(sel()) })) run('Deleting markers', () => after(remove(src, sel()))); } }),
          ui.button('Untick', { small: true, kind: 'ghost', onClick: () => { ticked.clear(); draw({ moving: true }); } })]);
      }
      /** The bar for the ticked ones, opening or closing under the box just ticked. */
      function foldBulk() { if (!!bulk.firstChild === ticked.size > 0) drawBulk(); else M.fold(bulk, drawBulk, bulk); }
      /** The rows glide to their new places when the person did something to the list (moving). Of a long list only the rows in sight move. */
      function draw({ moving = false, typing = false } = {}) {
        const was = listBox.querySelector('.marker-list');
        if (!moving || view !== 'list' || !was || !M.on()) { drawRows(); newIds.clear(); return; }
        const box = was.getBoundingClientRect(), old = Array.from(was.children), keyOf = e => newIds.get(e.dataset.key) || e.dataset.key;
        let first = true, n = 0;
        const rows = () => {
          if (first) { first = false; return old; }
          const l = listBox.querySelector('.marker-list'); if (!l) return [];
          const b = l.getBoundingClientRect(); return Array.from(l.children).filter(e => { const r = e.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; });
        };
        M.glide(rows, () => {
          // one or a few deleted: each fades where it was, while the others close up
          const stay = new Set(shown().map(m => m.owner + '|' + m.guid)), gone = src && !typing ? old.filter(e => !stay.has(keyOf(e))) : [];
          if (gone.length < 4) for (const e of gone.reverse()) { const r = e.getBoundingClientRect(); if (r.top < box.top - 1 || r.bottom > box.bottom + 1) continue; const o = e.querySelector('select').selectedOptions[0]; if (o) o.setAttribute('selected', ''); M.leave(e, null, { t: 'tap' }); }
          drawRows();
        }, { t: 'settle', key: keyOf, enter: typing ? null : e => M.play(e, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { delay: Math.min(n++, 7) * 18, key: 'enter' }) });
        newIds.clear();
      }
      let chips = null, chipsOf = '', listOf = '';
      function drawRows() {
        const place = (listBox.querySelector('.marker-list') || {}).scrollTop || 0;
        while (listBox.lastChild && (listBox.lastChild !== chips || err || !src)) listBox.lastChild.remove();
        if (err) { listBox.appendChild(ui.note(err.title || err.message, 'info')); if (err.action) listBox.appendChild(h('div.field-hint', err.action)); head.textContent = ''; drawBulk(); drawOut(); return; }
        if (!src) return;
        head.textContent = src.kind === 'sequence' ? `“${src.name}” · ${US.plural(src.markers.length, 'marker')}` : `${US.plural(src.items.length, 'clip')} · ${US.plural(src.markers.length, 'marker')}`;
        const list = shown();
        const counts = COLOURS.map(c => src.markers.filter(m => m.color === c.i).length);
        const there = COLOURS.filter(c => counts[c.i]), sameChips = chips && chips.parentNode === listBox && chipsOf === there.map(c => c.i).join();
        if (!sameChips) { if (chips) chips.remove(); chipsOf = there.map(c => c.i).join(); listBox.prepend(chips = h('div.row.marker-chips', there.map(c => h('button.marker-chip', { style: { borderColor: c.hex }, title: c.name, onclick: () => { colours = colours || new Set(COLOURS.map(x => x.i)); if (colours.has(c.i)) colours.delete(c.i); else colours.add(c.i); if (colours.size === 8) colours = null; draw({ moving: true }); } }, h('i', { style: { background: c.hex } }), h('span'))))); }
        there.forEach((c, i) => { const e = chips.children[i]; e.classList.toggle('on', !colours || colours.has(c.i)); e.lastChild.textContent = String(counts[c.i]); });
        const all = h('label.row.marker-all', h('input', { type: 'checkbox', checked: list.length > 0 && list.every(m => ticked.has(m.guid)), onchange: e => { for (const m of list) { if (e.target.checked) ticked.add(m.guid); else ticked.delete(m.guid); } draw({ moving: true }); US.markerDone.small(listBox.querySelector('.marker-all input')); } }), h('span.field-hint', `Tick all ${list.length} shown`));
        US.append(listBox, [list.length ? all : null,
          list.length ? h('div.marker-list', list.slice(0, 500).map(row)) : ui.empty(src.markers.length ? { title: 'No markers match.', text: 'Change the search or the colours above.' } : { title: 'No markers yet', text: 'Make one with the Pad, or add many at once.', action: ui.button('Add markers', { small: true, icon: 'plus', onClick: () => show('add') }) }),
          list.length > 500 ? h('div.field-hint', `Showing the first 500 of ${list.length}.`) : null]);
        // the same list read again stays where it was scrolled to; another search, colour or order starts at the top
        const now = JSON.stringify([src.kind, src.id, text, colours && Array.from(colours), order()]), l = listBox.querySelector('.marker-list'); if (l && place && now === listOf) l.scrollTop = place; listOf = now;
        drawBulk(); drawOut();
        if (src.kind === 'sequence') trackSel.setOptions(tracks(), trackSel.value || 'v0');
        drawPlace();
        if (!editing) drawPad();
      }
      function step(by) {
        const list = shown(); if (!list.length) return;
        let i = list.findIndex(m => m.guid === at); i = i < 0 ? (by > 0 ? 0 : list.length - 1) : (i + by + list.length) % list.length;
        at = list[i].guid; jump(list[i]); draw();
        const el = listBox.querySelector('.marker-row.now'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      }
      const sortSel = ui.select({ value: US.settings.get('markers.sort', 'time'), options: [{ value: 'time', label: 'In time order' }, { value: 'name', label: 'By name' }, { value: 'colour', label: 'By colour' }, { value: 'length', label: 'Longest first' }], onChange: x => { US.settings.set('markers.sort', x); draw({ moving: true }); } });
      const listTools = h('div.row.marker-tools', ui.button('‹ Previous', { small: true, onClick: () => step(-1) }), ui.button('Next ›', { small: true, onClick: () => step(1) }), h('div.grow'), sortSel);
      const search = ui.input({ placeholder: 'Search names and comments…', onInput: x => { text = x; draw({ moving: true, typing: true }); } });
      const showClipBox = h('label.row.marker-show-clip', { title: 'Markers on the source clips (put there by “Clips” in Add & export, in the Source Monitor, or by any tool) – they show in every sequence that uses the clip, and move with it' }, h('input', { type: 'checkbox', checked: showClip(), onchange: e => { US.settings.set('markers.showClip', e.target.checked); ticked.clear(); read(null, true); } }), h('span.field-hint', 'Include the markers on the clips'));
      search.classList.add('marker-search');
      const whereSeg = ui.segmented({ value: where, onChange: x => { where = x; US.settings.set('markers.list', x); ticked.clear(); colours = null; read(); }, options: [{ value: 'sequence', label: 'The open sequence' }, { value: 'clips', label: RES ? 'Clips selected in the Media Pool' : 'Clips selected in the Project panel' }] });

      /* adding */
      const addColour = { c: US.settings.get('markers.colour', 0) };
      const colourPick = swatch(addColour.c, c => { US.settings.set('markers.colour', c); drawColour(); });
      /** The last colour chosen – here, or for plain markers in Client notes. */
      function drawColour() { const c = US.settings.get('markers.colour', 0); addColour.c = COLOURS[c] ? c : 0; colourPick.set(String(addColour.c)); colourPick.style.borderLeft = `6px solid ${COLOURS[addColour.c].hex}`; }
      const nameIn = ui.input({ placeholder: 'Name (optional)' });
      const PLACE_HINT = { sequence: 'On this sequence’s timeline only.', clips: 'On the source clip under each marker: it shows in every sequence that uses that part of the clip, and moves with the clip. Where there’s no clip, it goes on the timeline.', both: 'On the timeline and on the clip under it.' };
      const placeHint = h('div.field-hint');
      const placeSeg = ui.segmented({ value: placeNow(), onChange: x => { US.settings.set('markers.where', x); drawPlace(); if (!editing) drawPad(); }, options: [{ value: 'sequence', label: 'Timeline' }, { value: 'clips', label: 'Clips' }, { value: 'both', label: 'Both' }] });
      const placeBox = h('div.marker-place', ui.field('New markers go on', placeSeg, placeHint));
      function drawPlace() {
        if (placeSeg.get() !== placeNow()) placeSeg.set(placeNow());
        placeHint.textContent = PLACE_HINT[placeNow()] + ' Every tool that marks a sequence follows this (also in Settings › Markers).';
        placeBox.classList.toggle('hidden', !!(src && src.kind !== 'sequence'));
      }
      const addTo = async (ms, what) => {
        if (!ms.length) return { summary: 'No markers to add.' };
        const onClips = ((await US.host.call('addSequenceMarkers', { seqId: src.id, markers: ms })) || []).filter(g => /^clip:/.test(String(g))).length;
        await read(null, true); return { summary: `${US.plural(ms.length, 'marker')} added${what ? ' ' + what : ''}${onClips ? ` · ${onClips === ms.length ? 'on the clips' : `${onClips} on the clips`}` : ''}` };
      };
      const needSeq = () => { if (!src || src.kind !== 'sequence') throw new US.UserError('BAD_INPUT', { title: 'This adds to the open sequence.', action: 'Choose “The open sequence” at the top.' }); };
      const hereBtn = ui.button('At the playhead', { small: true, icon: 'plus', onClick: () => run('Adding a marker', async () => { needSeq(); await US.refreshContext(); const at = US.ctx.sequence && US.ctx.sequence.playhead; if (at == null) throw new US.UserError('NOTHING_FOUND', { title: 'Couldn’t read where the playhead is.' }); return addTo([{ start: at, end: null, name: nameIn.value.trim() || 'Marker', comment: '', color: addColour.c }], `at ${tc(at, src.fps, src.zero, src.drop)}`); }) });
      const everyIn = ui.input({ value: US.settings.get('markers.every', '30'), placeholder: 'Seconds' }); everyIn.classList.add('marker-every');
      const everyBtn = ui.button('Every … seconds', { small: true, onClick: () => run('Adding markers', async () => { needSeq(); US.settings.set('markers.every', everyIn.value); const s = parseTime(everyIn.value, src.fps); if (!s) throw new US.UserError('BAD_INPUT', { title: 'Say how often – e.g. 30 or 1:00.' }); return addTo(every(s, { to: src.duration, name: nameIn.value.trim() || 'Marker', color: addColour.c })); }) });
      const tracks = () => (src && src.kind === 'sequence' ? (src.info.video || []).map(t => ({ value: 'v' + t.index, label: `V${t.index + 1}${t.name ? ' ' + t.name : ''} (${(t.clips || []).length})` })).concat((src.info.audio || []).map(t => ({ value: 'a' + t.index, label: `A${t.index + 1} (${(t.clips || []).length})` }))) : []);
      const trackOf = v => { const t = String(v || 'v0'); return ((t[0] === 'a' ? src.info.audio : src.info.video) || [])[+t.slice(1)]; };
      const trackSel = ui.select({ options: [], placeholder: 'Track…' });
      const cutsBtn = ui.button('At every cut', { small: true, onClick: () => run('Marking the cuts', async () => { needSeq(); const tr = trackOf(trackSel.value); return addTo(atClips(tr ? tr.clips : [], { mode: 'cuts', color: addColour.c, frame: src.frame }), 'at the cuts'); }) });
      const clipsBtn = ui.button('At every clip', { small: true, title: 'At the start of every clip on the track, named after the clip', onClick: () => run('Marking the clips', async () => { needSeq(); const tr = trackOf(trackSel.value); return addTo(atClips(tr ? tr.clips : [], { mode: 'clips', color: addColour.c, frame: src.frame }), 'at the clips'); }) });
      const fromClipsBtn = ui.button('Copy the clips’ markers onto the timeline', { small: true, title: 'Markers on the source clips (made in the Source Monitor) copied as timeline markers where those parts of the clips are used – a snapshot that stays put if the clips move. The list already shows the clips’ markers.', onClick: () => run('Reading the clips’ markers', async () => {
        needSeq(); const uses = [], seen = new Map();
        for (const tr of (src.info.video || []).concat(src.info.audio || [])) for (const c of tr.clips || []) {
          if (!c.itemId || c.isSequence) continue;
          if (!seen.has(c.itemId)) { let ms = []; try { ms = await US.host.call('clipMarkers', { id: c.itemId }); } catch (e) { /* none */ } seen.set(c.itemId, ms); }
          uses.push({ clip: c, markers: seen.get(c.itemId) });
        }
        const have = new Set(src.markers.filter(m => !m.itemId).map(m => `${Math.round(m.start / src.frame)}|${m.name}`));
        const ms = clipMarkersOnTimeline(uses).filter(m => !have.has(`${Math.round(m.start / src.frame)}|${m.name}`) && (have.add(`${Math.round(m.start / src.frame)}|${m.name}`), true));
        if (!ms.length) return { summary: 'No markers to add.' };
        await US.host.call('addSequenceMarkers', { seqId: src.id, markers: ms, where: 'sequence' });
        await read(null, true); return { summary: `${US.plural(ms.length, 'marker')} copied from the clips onto the timeline` };
      }) });

      /* out */
      const outRow = h('div.row.marker-out',
        ui.button('Copy as a list', { small: true, onClick: () => { if (!src) return; ui.copy(toText(shown(), src)); ui.toast({ type: 'ok', title: `${US.plural(shown().length, 'marker')} copied` }); } }),
        ui.button('Copy as YouTube chapters', { small: true, onClick: () => { if (!src) return; ui.copy(toChapters(shown())); ui.toast({ type: 'ok', title: 'Chapters copied', text: 'The first at 0:00, at least 10 s apart.' }); } }),
        ui.button('Save as spreadsheet', { small: true, icon: 'folder', onClick: () => { if (!src) return; try { const f = US.audioKit.saveText(`Markers – ${US.audioKit.safeName(src.name || 'clips')}.csv`, '﻿' + toCSV(shown(), src)); ui.toast({ type: 'ok', title: 'Markers saved', text: `In Documents › JMG Ultra Studio (${US.basename(f)}).`, action: { label: 'Open', fn: () => US.audioKit.open(f) } }); } catch (e) { ui.showError(new US.UserError('DISK', { detail: e.message })); } } }));
      const tidyRow = h('div.row',
        ui.button('Remove duplicates', { small: true, title: 'Markers at the same time with the same name as another', onClick: () => run('Removing duplicates', async () => { if (!src) return null; const d = duplicates(src.markers, src.frame || 0.04); if (!d.length) return { summary: 'No duplicates.' }; const n = await remove(src, src.markers.filter(m => d.includes(m.guid))); await read(null, true); return { summary: `${US.plural(n, 'duplicate')} removed` }; }) }),
        ui.button('Remove the ones shown…', { small: true, kind: 'ghost', title: 'Every marker the search and colours leave', onClick: async () => { const list = shown(); if (!list.length) return; if (await ui.confirm({ title: `Delete ${US.plural(list.length, 'marker')}?`, text: (text || colours ? 'Every marker the search and colours leave. ' : 'Every marker in the list. ') + deleteWords(list) })) run('Deleting markers', () => after(remove(src, list))); } }));

      const outHint = h('div.field-hint');
      /** What Export and tidy up will act on: the list is on another view now, so its search and colours are said here. */
      function drawOut() {
        const n = shown().length, all = src ? src.markers.length : 0;
        outHint.textContent = !src ? '' : !all ? 'No markers to export yet.' : n === all ? `Exports ${all === 1 ? 'the marker' : `all ${all} markers`} in the List.` : `Exports the ${n} of ${all} markers that the List’s search and colours leave.`;
      }

      /* the marker pad */
      let pad = (US.settings.get('markers.pad', null) || PAD_DEFAULTS).map(b => Object.assign({}, b)), editing = false, last = null, showing = false;
      // once: the pad’s standard buttons follow “New markers go on” – a saved pad from before only knew Timeline, Clip or Both
      if (!US.settings.get('markers.padFollows', false)) { const ids = new Set(PAD_DEFAULTS.filter(b => b.where === 'auto').map(b => b.id)); pad.forEach(b => { if (ids.has(b.id) && b.where === 'timeline') b.where = 'auto'; }); if (US.settings.get('markers.pad', null)) US.settings.set('markers.pad', pad); US.settings.set('markers.padFollows', true); }
      const pending = new Map(), padBox = h('div'), padStatus = h('div.pad-status');
      const savePad = () => US.settings.set('markers.pad', pad);
      /** pin: a marker has really been placed – its colour, whether it has a length, and the button it drops from. */
      function say(txt, kind = '', pin = null) {
        const words = h('span'), mark = pin ? h('i.pad-pin' + (pin.long ? '.long' : ''), { style: { background: pin.hex } }) : null; words.textContent = txt;
        const fill = () => { US.clear(padStatus); US.append(padStatus, [mark, words]); padStatus.className = 'pad-status' + (kind ? ' ' + kind : ''); };
        if (padStatus.parentNode === statusSlot && !padStatus.firstChild) M.fold(statusSlot, fill); else fill();   // on the other views the line opens when there's something to say
        M.play(words, [{ opacity: 0 }, { opacity: 1 }], { t: 'quick' });
        if (mark && pin.from && view === 'pad') dropPin(mark, pin.from);
      }
      /** The marker falls from its button onto the line below (or to the bottom of the panel, when the line is further down). */
      function dropPin(mark, from) {
        if (!M.on() || !from.isConnected) return;
        const a = from.getBoundingClientRect(), z = mark.getBoundingClientRect(), low = window.innerHeight; if (!z.width || a.bottom < 0 || a.top > low) return;
        const x0 = a.left + a.width / 2 - z.width / 2, y0 = a.top + a.height / 2 - z.height / 2, y1 = z.bottom > low ? low : z.top, hop = Math.min(18, Math.max(8, Math.abs(y1 - y0) * .1));
        const pin = mark.cloneNode(), fly = h('div.pad-fly', h('div', pin)); fly.setAttribute('aria-hidden', 'true'); document.body.appendChild(fly);
        const gone = () => { if (!fly.isConnected) return; fly.remove(); if (mark.isConnected) M.play(mark, [{ transform: 'translateY(2px) scaleY(.75)' }, { transform: 'none' }], { t: 'quick', ease: 'spring', key: 'land' }); };
        M.play(mark, [{ opacity: 0 }, { opacity: 0 }], { t: 'settle', key: 'hide' });
        M.play(fly, [{ transform: `translateX(${x0}px)` }, { transform: `translateX(${z.left}px)` }], { t: 'settle', ease: 'both', fill: 'both' });
        M.play(fly.firstChild, [{ transform: `translateY(${y0}px)`, easing: 'cubic-bezier(.2,.6,.4,1)' }, { transform: `translateY(${y0 - hop}px)`, offset: .3, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translateY(${y1}px)` }], { t: 'settle', ease: 'linear', fill: 'both' }).finished.then(gone);
        setTimeout(gone, 600);
      }
      async function seqNow() {
        let s = US.ctx.sequence;
        if (!s) { await US.refreshContext(); s = US.ctx.sequence; }
        if (!s) throw new US.UserError('NO_SEQUENCE', { title: 'No sequence is open.', action: 'Open one in the Timeline.' });
        const info = await US.host.call('sequenceInfo', { seqId: s.id });
        info.id = s.id; info.frame = info.frame || 1 / (info.fps || 25);
        return info;
      }
      async function hit(b) {
        try {
          const info = await seqNow(), fps = info.fps || 25;
          const r = press(b, info, { pending: pending.has(b.id) ? pending.get(b.id) : null });
          if (r.error) { say(r.error, 'warn'); return; }
          if (r.start != null) { pending.set(b.id, r.start); say(`${b.label}: started at ${tc(r.start, fps)} – press again at the end`); drawPad(); return; }
          pending.delete(b.id);
          if (b.ask) { const n = await ui.promptText({ title: b.label.replace(/…$/, ''), label: `At ${tc(r.marker.start, fps)}`, placeholder: 'What’s the note?' }); if (n == null) { drawPad(); return; } r.marker.comment = n; r.marker.name = n.split(/[.!?]\s/)[0].slice(0, 60) || r.marker.name; }
          const g = await US.host.call('addSequenceMarkers', { seqId: info.id, markers: [r.marker], where: r.where });
          last = { seqId: info.id, guids: g, start: r.marker.start, name: r.marker.name, fps };
          const nClip = (g || []).filter(x => /^clip:/.test(String(x))).length, nTl = (g || []).length - nClip;
          say(`${r.marker.name} · ${tc(r.marker.start, fps)}${r.marker.end ? ` – ${tc(r.marker.end, fps)}` : ''} · ${nClip && nTl ? 'on the timeline and the clip' : nClip ? 'on the clip' : 'on the timeline'}`, 'ok', { hex: (COLOURS[b.color] || COLOURS[0]).hex, long: !!r.marker.end, from: btnOf(b) });
          drawPad();
          if (src && src.kind === 'sequence' && src.id === info.id) read(null, true);
        } catch (e) { ui.showError(e); }
      }
      async function colourHere(c) {
        try {
          if (ticked.size && src) { const ms = sel(); await update(src, ms.map(m => ({ marker: m, fields: { color: c } }))); say(`${US.plural(ms.length, 'ticked marker')} made ${COLOURS[c].name.toLowerCase()}`, 'ok'); read(null, true); return; }
          const info = await seqNow(), t = info.playhead;
          // the timeline's markers, and the markers of the clip under the playhead where they show
          const all = (info.markers || []).map(m => Object.assign({ color: 0 }, m));
          const c0 = clipAt(info, t);
          if (c0 && c0.itemId) { let ms = []; try { ms = await US.host.call('clipMarkers', { id: c0.itemId }); } catch (e) { /* none */ } for (const m of ms) { const on = clipMarkersOnTimeline([{ clip: c0, markers: [m] }], { tag: false })[0]; if (on) all.push(Object.assign(on, { guid: `clip:${c0.itemId}:${m.guid}` })); } }
          const m = markerAt(all, t, info.frame);
          if (!m) { say('No marker at the playhead – move onto one, or tick some in the list.', 'warn'); return; }
          await US.host.call('updateMarkers', { seqId: info.id, markers: [{ guid: m.guid, color: c }] });
          say(`“${m.name || 'Marker'}” made ${COLOURS[c].name.toLowerCase()}`, 'ok');
          if (src && src.kind === 'sequence') read(null, true);
        } catch (e) { ui.showError(e); }
      }
      async function lastDo(what) {
        if (!last) { say('Make a marker with the pad first.', 'warn'); return; }
        try {
          if (what === 'delete') { await US.host.call('removeSequenceMarkers', { seqId: last.seqId, guids: last.guids }); say(`“${last.name}” deleted`, 'ok'); last = null; }
          else if (what === 'end') {
            const info = await seqNow();
            if (!(info.playhead > last.start)) { say('Move the playhead past the marker’s start first.', 'warn'); return; }
            const r = await US.host.call('updateMarkers', { seqId: last.seqId, markers: endFields(last.guids, info, last.start, info.playhead) });
            last.guids = last.guids.map(g => r.guids[g] || g);
            say(`“${last.name}” now ends at ${tc(info.playhead, last.fps)}`, 'ok');
          } else if (what === 'rename') {
            const n = await ui.promptText({ title: 'Rename the last marker', value: last.name }); if (!n) return;
            const r = await US.host.call('updateMarkers', { seqId: last.seqId, markers: last.guids.map(g => ({ guid: g, name: n })) });
            last.guids = last.guids.map(g => r.guids[g] || g); last.name = n; say(`Renamed “${n}”`, 'ok');
          }
          drawPad(); if (src && src.kind === 'sequence') read(null, true);
        } catch (e) { ui.showError(e); }
      }
      function editor(b, i) {
        const ch = (k, val) => { b[k] = val; savePad(); drawPad(); };
        const secs = h('input.input.pad-secs', { type: 'number', min: 0.1, step: 0.5, value: b.secs || 2, onchange: e => ch('secs', +e.target.value || 2) });
        return h('div.pad-edit', { style: { borderLeftColor: COLOURS[b.color].hex }, dataset: { key: b.id || i } },
          h('input.input', { value: b.label, placeholder: 'Button name', onchange: e => ch('label', e.target.value.trim() || 'Marker') }),
          ui.select({ options: COLOURS.map(c => ({ value: String(c.i), label: c.name })), value: String(b.color), onChange: x => ch('color', +x) }),
          ui.select({ options: Object.entries(LENGTHS).map(([value, label]) => ({ value, label })), value: b.length, onChange: x => ch('length', x) }),
          b.length === 'secs' ? secs : null,
          ui.select({ options: Object.entries(WHERES).map(([value, label]) => ({ value, label: 'On: ' + label })), value: b.where || 'timeline', onChange: x => ch('where', x) }),
          h('input.input.pad-key', { value: b.key || '', maxlength: 1, placeholder: 'Key', title: 'A key that presses this button while the panel has focus', onchange: e => ch('key', e.target.value.trim().slice(0, 1)) }),
          h('label.row', h('input', { type: 'checkbox', checked: !!b.ask, onchange: e => ch('ask', e.target.checked) }), h('span.field-hint', 'Ask for a note')),
          RES ? null : h('label.row', h('input', { type: 'checkbox', checked: !!b.chapter, onchange: e => ch('chapter', e.target.checked) }), h('span.field-hint', 'Chapter marker')),
          h('button.icon-btn', { title: 'Remove this button', onclick: () => glideEdits(() => { pad.splice(i, 1); savePad(); drawPad(); }) }, US.icon('close', 14)));
      }
      /** A button added or taken away while editing: the others make room. */
      const glideEdits = change => { const box = () => padBox.querySelector('.pad-edits'); M.glide(() => { const l = box(); return l ? Array.from(l.children).concat(M.below(l)) : []; }, change, { key: e => (e.dataset && e.dataset.key) || (e.parentNode === padBox ? 'under' : e), enter: e => M.enter(e, { from: 'above' }) }); };
      /** To the buttons' settings and back: what is below moves over, what comes fades in. */
      const editPad = on => M.fold(padBox, () => { editing = on; drawPad(); }, () => padBox.firstChild);
      // the pad stays as it is while its buttons are the same (a pressed button can spring back, and keeps the focus): only the words change
      let padOf = '', btns = [], colourWords = null, lastWords = null;
      const btnOf = b => { const x = btns.find(y => y.b === b); return x ? x.el : null; };
      function padWords() {
        for (const { b, el, name, sub } of btns) { const on = pending.has(b.id); el.classList.toggle('recording', on); name.textContent = on ? `● ${b.label}` : b.label; sub.textContent = US.say(on ? 'Press again at the end' : describePad(b, placeNow())); }
        colourWords.textContent = ticked.size ? `Colour the ${US.plural(ticked.size, 'ticked marker')}` : 'Colour the marker at the playhead';
        lastWords.textContent = last ? `Last: “${last.name}”` : 'The last marker:';
        putStatus();
      }
      function drawPad() {
        const now = editing ? '' : JSON.stringify([pad, placeNow()]);
        if (now && now === padOf && btns.every((x, i) => x.b === pad[i])) { padWords(); return; }
        padOf = now; btns = []; US.clear(padBox);
        if (editing) {
          padBox.append(h('div.pad-edits', pad.map(editor)),
            h('div.row', ui.button('Add a button', { small: true, icon: 'plus', onClick: () => glideEdits(() => { pad.push({ id: US.uid('p'), label: 'Marker', color: 6, length: 'point', secs: 2, where: 'timeline', key: '' }); savePad(); drawPad(); }) }),
              ui.button('Standard set', { small: true, kind: 'ghost', title: 'Put the standard buttons back', onClick: () => glideEdits(() => { pad = PAD_DEFAULTS.map(b => Object.assign({}, b)); savePad(); drawPad(); }) }),
              h('div.grow'), ui.button('Done', { small: true, kind: 'primary', onClick: () => editPad(false) })));
          return;
        }
        padBox.append(h('div.pad-grid', pad.map(b => {
          const name = h('span.pad-label'), sub = h('span.pad-sub'), el = h('button.pad-btn', { style: { background: (COLOURS[b.color] || COLOURS[0]).hex }, title: `${b.label}: ${describePad(b, placeNow())}`, onclick: () => hit(b) }, b.key ? h('span.pad-key-tag', b.key) : null, name, sub);
          btns.push({ b, el, name, sub }); return el;
        })),
        colourWords = h('div.field-label'),
        h('div.pad-colours', COLOURS.map(c => h('button.pad-colour', { style: { background: c.hex }, title: c.name, onclick: () => colourHere(c.i) }, c.name))),
        h('div.row.pad-last', lastWords = h('span.field-hint'),
          ui.button('End it here', { small: true, title: 'Make the last marker run to the playhead', onClick: () => lastDo('end') }),
          ui.button('Rename…', { small: true, onClick: () => lastDo('rename') }),
          ui.button('Delete it', { small: true, kind: 'ghost', onClick: () => lastDo('delete') }),
          h('div.grow'), ui.button('Edit buttons', { small: true, kind: 'ghost', icon: 'gear', onClick: () => editPad(true) })));
        padWords();
      }
      /** A key goes down like the pointer does, and comes back by itself. */
      function pressed(el) { if (!el) return; el.classList.add('down'); clearTimeout(el._up); el._up = setTimeout(() => el.classList.remove('down'), 110); }
      // the buttons' keys, while this tab is showing and nothing is being typed
      document.addEventListener('keydown', e => {
        if (!showing || e.metaKey || e.ctrlKey || e.altKey || !v.el.isConnected || v.el.classList.contains('hidden')) return;
        const at = e.target || {}; if ((/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName || '') && at.type !== 'checkbox') || at.isContentEditable) return;   // a box just ticked keeps the focus, and takes no letters
        if (view === 'notes') { if (pane.notes && pane.notes.key(String(e.key).toLowerCase())) e.preventDefault(); return; }
        if (!MAIN.includes(view) || editing) return;   // the pad’s keys work beside the List and Add & export too
        const b = pad.find(x => x.key && x.key.toLowerCase() === String(e.key).toLowerCase());
        if (b) { e.preventDefault(); if (view === 'pad') pressed(btnOf(b)); hit(b); }
      });
      const MAIN = ['pad', 'list', 'add'];
      let view = 'pad';
      const statusSlot = h('div');   // the pad's last message, shown here on the other two views (its keys work there too)
      function putStatus() { const to = view === 'pad' ? padBox : statusSlot; if (to.lastChild !== padStatus) to.appendChild(padStatus); }
      drawPad();
      const clipColours = US.clipColour ? US.clipColour.card() : null;

      // three views (UI review, 23 Dec 2026): it was one page, 2,500 px tall. Which markers – the sequence's or the clips' – is shared by List and Add & export
      const whereBox = h('div.marker-where', whereSeg);
      const notesOff = h('div.note-else.notes-off', h('span.grow.field-hint', 'Notes are pasted in Client notes, which is switched off.'), ui.button('Switch it on', { small: true, onClick: () => { N.setOn('notes', true); drawGear(); show('notes'); } }));
      const panes = { pad: h('div.marker-pane'), list: h('div.marker-pane'), add: h('div.marker-pane') };
      US.append(panes.pad, [
        ui.card(h('div.card-title', 'Marker pad', h('span.right.field-hint', 'At the playhead of the open sequence')), padBox),
        ...(clipColours ? [clipColours.el] : [])]);
      US.append(panes.list, [
        ui.card(h('div.row', h('div.grow', search), showClipBox, ui.button('Read again', { small: true, icon: 'refresh', onClick: () => run('Reading the markers', j => read(j, true)) })), listTools, head, bulk, listBox)]);
      US.append(panes.add, [notesOff,
        ui.card(h('div.card-title', 'Add markers'), placeBox, h('div.row.marker-add', colourPick, h('div.grow', nameIn)),
          h('div.row.marker-add', hereBtn, everyIn, everyBtn),
          h('div.row.marker-add', trackSel, cutsBtn, clipsBtn), h('div.row', fromClipsBtn)),
        ui.card(h('div.card-title', 'Export and tidy up'), outHint, outRow, tidyRow)]);

      /* the views: Pad, List and Add & export are always there; Client notes and More beside them (each made when first opened); the gear says which are there */
      const pane = {}, tabsBox = h('div.marker-views'), gearBox = h('div'), holder = h('div'); let gearOpen = false, checking = false;
      const three = [{ value: 'pad', label: 'Pad', title: 'Big buttons that make a marker at the playhead' }, { value: 'list', label: 'List', title: 'Every marker: search, rename, recolour, move, delete' }, { value: 'add', label: 'Add & export', title: 'Many markers at once, and markers out as a list, a spreadsheet or chapters' }];
      const views = () => (NUI ? three.concat(N.on('notes') ? [{ value: 'notes', label: notesLabel() }] : [], ['carry', 'search', 'pictures'].some(N.on) ? [{ value: 'more', label: 'More' }] : []) : three);
      function notesLabel() { let n = 0; try { const s = US.ctx.sequence; n = s ? N.tally(N.notesOn(s.id)).todo : 0; } catch (e) { /* no project yet */ } return n ? `Client notes (${n})` : 'Client notes'; }
      let seg = null, segOf = ''; const gearBtn = !NUI ? null : h('button.icon-btn', { title: 'What this tab shows', onclick: () => M.fold(gearBox, () => { gearOpen = !gearOpen; drawTabs(); drawGear(); }, () => gearBox.firstChild) }, US.icon('gear', 16));
      /** The same buttons stay (so the mark can slide): made again only when there are others. */
      function drawTabs() {
        const now = views(), of = now.map(o => o.value).join();
        notesOff.classList.toggle('hidden', !NUI || has('notes'));
        if (of !== segOf) { segOf = of; US.clear(tabsBox); US.append(tabsBox, [seg = ui.segmented({ value: view, onChange: x => show(x), options: now }), gearBtn]); }
        else { if (seg.get() !== view) seg.set(view); now.forEach((o, i) => { const b = seg.children[i]; if (b.textContent !== o.label) b.textContent = o.label; }); }
        if (gearBtn) gearBtn.classList.toggle('on', gearOpen);
      }
      function drawGear() { US.clear(gearBox); if (gearOpen) gearBox.appendChild(NUI.featuresCard(() => { drawTabs(); drawParts(); if (!views().some(x => x.value === view)) show('list'); else if (view === 'more') pane.more.show(); else if (view === 'notes') pane.notes.read(); })); }
      function drawParts() { listTools.classList.toggle('hidden', !has('list')); if (src) draw(); }
      function show(x, { quiet = false, moving = showing } = {}) {
        const had = view;
        // asked for Client notes while it's switched off (Search, the tour, Ask): the line in Add & export says so
        view = views().some(o => o.value === x) ? x : x === 'notes' ? 'add' : MAIN.includes(view) ? view : 'pad';
        if (view === 'add') drawColour();
        if (view === 'notes' && !pane.notes) pane.notes = NUI.notesPane({ onCount: drawTabs, onCarry: id => { show('more', { quiet: true }); pane.more.start(id); } });
        if (view === 'more' && !pane.more) pane.more = NUI.morePane({ onDone: () => { drawTabs(); if (pane.notes) pane.notes.read(); }, getTicked: () => (src && src.kind === 'sequence' ? sel() : []) });
        const el = panes[view] || pane[view].el;
        if (el.parentNode !== holder) holder.appendChild(el);
        Array.from(holder.children).forEach(c => c.classList.toggle('hidden', c !== el));
        whereBox.classList.toggle('hidden', view !== 'list' && view !== 'add'); statusSlot.classList.toggle('hidden', view !== 'list' && view !== 'add'); putStatus();
        drawTabs();
        if (moving && view !== had) { const o = views().map(y => y.value); M.enter(el, { from: o.indexOf(view) > o.indexOf(had) ? 'right' : 'left', by: 14 }); }
        if (quiet) return;
        if (MAIN.includes(view)) { drawPlace(); drawPad(); read(); } else if (view === 'notes') pane.notes.read(); else pane.more.show();
      }
      /** Back in the panel: read again only if the markers have changed – a quick look without the clips. */
      async function freshen() {
        if (!showing || checking || !has('auto') || view === 'more' || US.jobs.current || Date.now() - lastRead < 3000) return;
        const a = document.activeElement; if (a && v.el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox') return;   // never redraw under someone typing
        checking = true; lastRead = Date.now();
        try {
          if (view === 'notes') { if (await pane.notes.changed()) await pane.notes.read(); }
          else if (src && src.kind === 'sequence') { const s = US.ctx.sequence; if (s && (s.id !== src.id || NUI.stamp((await US.host.call('sequenceInfo', { seqId: s.id, clips: false })).markers) !== NUI.stamp(src.info.markers))) await read(); }
        } catch (e) { /* the next look, or Read again, says what's wrong */ } finally { checking = false; }
      }
      v.el.addEventListener('pointerenter', freshen); if (window.addEventListener) window.addEventListener('focus', freshen);
      let seqWas = null;
      US.bus.on('context', c => { const id = c && c.sequence && c.sequence.id; if (id === seqWas) return; seqWas = id; if (!showing) return; drawTabs(); lastRead = 0; if (view === 'notes') pane.notes.read(); else freshen(); });
      US.append(v.body, [tabsBox, gearBox, whereBox, statusSlot, holder]);
      US.append(holder, [panes.pad, panes.list, panes.add]); drawTabs(); drawParts(); drawPlace();
      return { el: v.el, onShow(o) { if (clipColours) clipColours.draw(); show((o && o.view) || view); showing = true; }, onHide() { showing = false; } };
    }
  });

  US.markerKit = { tc, secToTC, PAD_DEFAULTS, LENGTHS, WHERES, PLACE, press, endFields, clipMarkersInSequence, moveFields, markerAt, clipAt, describePad, COLOURS, colourOf, parseTime, fromText, toText, toCSV, toChapters, every, atClips, clipMarkersOnTimeline, duplicates, filter, sortBy, replaceIn, rename, readSequence, selectedClips, update };
})();
