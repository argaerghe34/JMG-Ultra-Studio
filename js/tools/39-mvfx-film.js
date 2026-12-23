/* JMG Ultra Studio – mVFX › For the whole film: what a template pack can't do for you.
   · Name everyone – from Story's transcripts: the first time each person speaks while they're on screen, their name goes
     on for a few seconds, never running over the cut.
   · Titles from markers – a chapter card, date or place at every marker.
   · Restyle every title – the chosen fonts and colours on every animated title already in the sequence.
   The planning is pure (unit-tested in dev/tests/mvfx-film.test.js); adding goes through US.mvfx.apply. */
(function () {
  'use strict';
  const US = window.US, fs = require('fs'), path = require('path');
  const P = () => US.mvfxPack, X = () => US.mvfx;
  const ours = t => /^mVFX \d+$/i.test(String((t && t.name) || '').trim());
  const same = (a, b) => String(a || '').replace(/\\/g, '/').toLowerCase() === String(b || '').replace(/\\/g, '/').toLowerCase();
  const r2 = x => Math.round(x * 100) / 100;

  /* ---------- who is on screen ---------- */
  /** The stretches where a recording's own picture is what's seen: its clips, less whatever lies above them (our own tracks aside). -> [[from, to]…] */
  function onScreen(info, file) {
    const tracks = (info.video || []).filter(t => !ours(t) && !t.muted).slice().sort((a, b) => (a.index || 0) - (b.index || 0)), out = [];
    tracks.forEach((t, k) => {
      for (const c of t.clips || []) {
        if (c.disabled || !same(c.path, file)) continue;
        let left = [[c.start, c.end]];
        for (const above of tracks.slice(k + 1)) for (const o of above.clips || []) if (!o.disabled) left = left.reduce((n, [a, b]) => (o.end <= a || o.start >= b ? n.concat([[a, b]]) : n.concat(o.start > a ? [[a, o.start]] : [], o.end < b ? [[o.end, b]] : [])), []);
        out.push(...left);
      }
    });
    return out.sort((a, b) => a[0] - b[0]);
  }
  /** Are these words already in one of our titles here? (a title's clip is named after its first words) */
  const titled = (info, text) => { const n = String(text || '').trim().toLowerCase(); return !!n && (info.video || []).filter(ours).some(t => (t.clips || []).some(c => String(c.name || '').toLowerCase().includes(n))); };

  /**
   * Where each person's name goes. people: [{name, keys: [speakerKey…]}]; entries: Story's lines on the timeline
   * ({start, end, speakerKey, clipKey}); fileOf(clipKey) -> the interview's file; o: {seconds (how long it stays),
   * delay (after they start speaking)}. The first place the person speaks and is seen for long enough; failing that the
   * first time they speak at all (seen: false – there's other footage over them there).
   * -> [{name, start, seconds, seen, have}] in time order
   */
  function planNames(people, entries, info, fileOf, o = {}) {
    const want = o.seconds || 5, delay = o.delay != null ? o.delay : 0.6, least = 2.4, out = [];
    for (const p of people) {
      const own = entries.filter(e => p.keys.includes(e.speakerKey)).sort((a, b) => a.start - b.start);
      if (!own.length) continue;
      let hit = null;
      for (const e of own) {
        for (const [a, b] of onScreen(info, fileOf(e.clipKey))) {
          if (b <= e.start || a >= e.end) continue;
          const start = Math.max(e.start, a) + delay, room = b - 0.35 - start;
          if (room >= least) { hit = { start, seconds: Math.min(want, room), seen: true }; break; }
        }
        if (hit) break;
      }
      if (!hit) hit = { start: own[0].start + delay, seconds: want, seen: false };
      out.push({ name: p.name, start: r2(hit.start), seconds: r2(hit.seconds), seen: hit.seen, have: titled(info, p.name) });
    }
    // two people introduced one straight after the other: never both at once
    out.sort((a, b) => a.start - b.start);
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1], b = out[i], gap = 0.2;
      if (b.start >= a.start + a.seconds + gap) continue;
      a.seconds = r2(Math.max(least, Math.min(a.seconds, b.start - gap - a.start)));   // the first makes way…
      const late = a.start + a.seconds + gap - b.start;
      if (late > 0) { b.start = r2(b.start + late); b.seconds = r2(Math.max(1.5, b.seconds - late)); }   // …and if it can't in time, the second comes a little later
    }
    return out;
  }
  /** A card for each marker with a name. -> [{text, start, seconds, colour, have}] */
  const planMarkers = (markers, info, seconds) => (markers || []).filter(m => String(m.name || '').trim()).sort((a, b) => a.start - b.start).map(m => ({ text: String(m.name).trim(), start: r2(m.start), seconds: m.end > m.start + 1 ? r2(Math.min(15, m.end - m.start)) : seconds, colour: m.color || m.colour || '', have: titled(info, m.name) }));
  /** “Chapter two / The flood” -> the words for a card's lines. */
  const partsOf = text => String(text || '').split(/\s+\/\s+/).map(s => s.trim());
  /** Every animated title in a sequence, read back from what's beside its frames. read(dir) -> title.json's contents or null. */
  function titlesIn(info, read) {
    const out = [];
    for (const t of (info.video || []).filter(ours)) for (const c of t.clips || []) {
      const made = c.path && read(path.dirname(String(c.path))), preset = made && !made.artOnly && !made.drawn && P().byId(made.preset);
      if (preset && preset.kind === 'motion') out.push({ preset, made, name: c.name, target: { kind: 'video', track: t.index, start: c.start, end: c.end } });
    }
    return out.sort((a, b) => a.target.start - b.target.start);
  }
  /** A title's values with other fonts and colours (its words, size and place kept). */
  const restyled = (made, style) => Object.assign({ scale: 1, dx: 0, dy: 0 }, made.values, { fonts: Object.assign({}, made.values.fonts, style.fonts), colours: Object.assign({}, made.values.colours, style.colours) });
  const readTitle = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'title.json'), 'utf8')); } catch (e) { return null; } };

  /* ---------- with the editor ---------- */
  async function openSeq() {
    await US.refreshContext();
    if (!US.ctx.sequence) throw new US.UserError('NO_SEQUENCE', { title: 'No sequence is open.', action: 'Open the cut in the Timeline first.' });
    return US.host.call('sequenceInfo', { seqId: US.ctx.sequence.id });
  }
  /** Everyone who speaks in the open sequence and where their name would go. -> {seq, people: planNames' list with roles} */
  async function findPeople(job, o) {
    const info = await openSeq(), S = US.story;
    if (!S) throw new US.UserError('BAD_INPUT', { title: 'Story isn’t loaded, so there are no speakers to name.' });
    const tl = await S.timelineTranscript(job, { seqId: info.id }), names = S.namesFor(tl), all = US.storyTimeline.people(tl.result.speakers, names);
    const known = all.filter(p => p.name && !/^Speaker [A-Z]+$/.test(p.name) && !S.isInterviewer({ speaker: p.name, speakerKey: p.keys[0], text: '' }));
    if (!all.length) throw new US.UserError('NOTHING_FOUND', { title: `No interviews with a transcript were found in “${info.name}”.`, action: 'Read the transcripts in Story first.' });
    if (!known.length) throw new US.UserError('NOTHING_FOUND', { title: 'Story doesn’t know anyone’s name here yet.', action: 'Type the names in Story › Timeline › Who is who, then try again.' });
    const st = S.state(), roles = rolesNow();
    const list = planNames(known, tl.result.entries, info, k => ((st.transcripts || []).find(t => t.key === k) || {}).path || '', o).map(p => Object.assign(p, { name: p.name.replace(/ \(not sure\)$/, ''), sure: !/ \(not sure\)$/.test(p.name), role: roles[p.name.replace(/ \(not sure\)$/, '').toLowerCase()] || '' }));
    return { seq: info, list, unnamed: all.length - known.length };
  }
  const store = () => US.projectStore((US.ctx.project && US.ctx.project.path) || 'none');
  const rolesNow = () => { try { return store().get('mvfx.roles') || {}; } catch (e) { return {}; } };
  function rememberRole(name, role) { try { const r = Object.assign({}, rolesNow()); r[String(name).toLowerCase()] = role; store().set('mvfx.roles', r); } catch (e) { /* only a help */ } }

  /** Add a list of titles, one after another. items: [{preset, values, at}] -> {added: [targets], failed: [{at, why}]} */
  async function addAll(items, job) {
    const added = [], failed = [];
    for (let i = 0; i < items.length; i++) {
      job && job.check && job.check();
      const it = items[i]; if (job) job.set({ who: 'computer', msg: `Title ${i + 1} of ${items.length}` });
      try { const r = await X().apply(it.preset, it.values, { at: it.at }, null); const t = r.result; added.push({ kind: 'video', track: t.track, start: t.start, end: t.end }); }
      catch (e) { if (e && e.code === 'CANCELLED') throw e; failed.push({ at: it.at, why: e.title || e.message || String(e) }); }
      job && job.progress((i + 1) / items.length);
    }
    return { added, failed };
  }
  /** Take a list of titles off again. -> how many went */
  async function takeOff(targets) { const s = await openSeq(), r = await US.host.call('editApply', { seqId: s.id, op: 'remove', params: { ripple: false }, targets }); return r.done || 0; }
  /** Every animated title in the open sequence in the style given. -> {done, kept (already that way), failed} */
  async function restyleAll(style, job) {
    const info = await openSeq(), list = titlesIn(info, readTitle), out = { done: 0, kept: 0, failed: [], total: list.length };
    if (!list.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no animated titles in this sequence.', action: 'Only titles this tab drew can be restyled – they sit on the mVFX tracks.' });
    for (let i = 0; i < list.length; i++) {
      job && job.check && job.check();
      const t = list[i], v = Object.assign({}, X().valuesFor(t.preset), restyled(t.made, style), { push: false, duration: r2(t.target.end - t.target.start) })   /* as long as it is now: it may have been trimmed */, was = t.made.values;
      if (JSON.stringify([v.fonts, v.colours]) === JSON.stringify([was.fonts, was.colours])) { out.kept++; continue; }
      job && job.set({ who: 'computer', msg: `${t.name || t.preset.label} (${i + 1} of ${list.length})` });
      try { await X().apply(t.preset, v, { replace: t.target }, null); out.done++; } catch (e) { out.failed.push({ at: t.target.start, why: e.title || e.message || String(e) }); }
      job && job.progress((i + 1) / list.length);
    }
    return out;
  }
  US.mvfxFilm = { onScreen, titled, planNames, planMarkers, partsOf, titlesIn, restyled, readTitle, openSeq, findPeople, addAll, takeOff, restyleAll, rolesNow, rememberRole };
})();
