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
  const flat = x => String(x || '').replace(/\s+/g, ' ').trim().toLowerCase();
  /**
   * The words of every title of ours in a sequence: from the title.json beside a drawn one's frames; a text layer (or a
   * title with nothing beside it) by its clip's name, which is its first 40 letters. -> [{words: [each line], start, cut}]
   */
  function wordsIn(info, read = readTitle) {
    const out = [];
    for (const t of (info.video || []).filter(ours)) for (const c of t.clips || []) {
      const made = c.path ? read(path.dirname(String(c.path))) : null;
      if (made && made.values && made.values.text) out.push({ words: Object.values(made.values.text).map(flat).filter(Boolean), start: c.start });
      else if (c.name) {   // a title made of text layers: one clip a line, all starting together – its lines belong together
        const with_ = out.find(x => x.cut && Math.abs(x.start - c.start) < 0.03);
        if (with_) with_.words.push(flat(c.name)); else out.push({ words: [flat(c.name)], start: c.start, cut: true });
      }
    }
    return out;
  }
  /** Is there a title with exactly these lines (any order, others allowed beside them)? near: only one that starts within 2 s of this. */
  const titled = (titles, parts, near) => { const want = parts.map(flat).filter(Boolean); return !!want.length && titles.some(t => (near == null || Math.abs(t.start - near) <= 2) && want.every(w => t.words.includes(w) || (t.cut && w.length > 40 && t.words.includes(flat(w.slice(0, 40)))))); };

  /**
   * Where each person's name goes. people: [{name, keys: [speakerKey…]}]; entries: Story's lines on the timeline
   * ({start, end, speakerKey, clipKey}); fileOf(clipKey) -> the interview's file; o: {seconds (how long it stays),
   * delay (after they start speaking)}. The first place the person speaks and is seen for long enough; failing that the
   * first time they speak at all (seen: false – there's other footage over them there).
   * -> [{name, start, seconds, seen, have}] in time order
   */
  function planNames(people, entries, info, fileOf, o = {}) {
    const want = o.seconds || 5, delay = o.delay != null ? o.delay : 0.6, least = 2.4, gap = 0.2, titles = o.titles || wordsIn(info, o.read), taken = [], out = [];
    // every place a person could be named: from a moment after they start speaking on screen until just before that picture ends
    const places = people.map(p => {
      const own = entries.filter(e => p.keys.includes(e.speakerKey)).sort((a, b) => a.start - b.start), at = [];
      for (const e of own) for (const [a, b] of onScreen(info, fileOf(e.clipKey))) if (b > e.start && a < e.end) at.push([Math.max(e.start, a) + delay, b - 0.35]);
      return { p, own, seen: at.length > 0, first: at.length ? at[0][0] : own.length ? own[0].start : 0, at: at.filter(([a, b]) => b - a >= least) };
    }).filter(x => x.own.length).sort((x, y) => x.first - y.first);
    /** The first room for a name in [from, until], clear of the names already placed. */
    const room = (from, until) => {
      let s = from;
      for (const t of taken) {   // in time order
        if (t.end + gap <= s || t.start >= s + want + gap) continue;
        const short = from - gap - t.start;   // the one before makes way, if it still has long enough
        if (t.start < from && t.end <= from + want && short >= least) { t.end = from - gap; continue; }
        if (t.start > s && t.start - gap - s >= least) { until = Math.min(until, t.start - gap); break; }
        s = Math.max(s, t.end + gap);
      }
      const end = Math.min(s + want, until);
      return end - s >= least ? { start: s, end } : null;
    };
    for (const x of places) {
      let hit = null; const seen = x.seen;
      for (const [a, b] of x.at) { hit = room(a, b); if (hit) break; }
      if (!hit && !seen) hit = room(x.own[0].start + delay, Infinity);   // only ever heard under other footage
      const t = Object.assign({ name: x.p.name, seen, fits: !!hit, have: titled(titles, [String(x.p.name).replace(/ \(not sure\)$/, '')]) }, hit || { start: x.first, end: x.first + least });
      out.push(t); if (hit) { taken.push(t); taken.sort((a, b) => a.start - b.start); }
    }
    return out.sort((a, b) => a.start - b.start).map(t => ({ name: t.name, start: r2(t.start), seconds: r2(t.end - t.start), seen: t.seen, fits: t.fits, have: t.have }));
  }
  /** A card for each marker with a name. -> [{text, start, seconds, colour, have}] */
  const planMarkers = (markers, info, seconds, read) => {
    const titles = wordsIn(info, read), named = (markers || []).filter(m => String(m.name || '').trim()).sort((a, b) => a.start - b.start), twice = m => named.filter(x => flat(x.name) === flat(m.name)).length > 1;
    // the same words at two markers: each looks for a card near it; otherwise the card may have been moved
    return named.map(m => ({ text: String(m.name).trim(), start: r2(m.start), seconds: m.end > m.start + 1 ? r2(Math.min(15, m.end - m.start)) : seconds, colour: m.color || m.colour || '', have: titled(titles, partsOf(m.name), twice(m) ? m.start : null) }));
  };
  /** “Chapter two / The flood” -> the words for a card's lines. */
  const partsOf = text => String(text || '').split(/\s+\/\s+/).map(s => s.trim());
  /** Every animated title in a sequence, read back from what's beside its frames. read(dir) -> title.json's contents or null. */
  function titlesIn(info, read) {
    const out = [];
    for (const t of (info.video || []).filter(ours)) for (const c of t.clips || []) {
      const made = c.path && read(path.dirname(String(c.path))), preset = made && !made.artOnly && !made.drawn && P().byId(made.preset);
      if (preset && preset.kind === 'motion') out.push({ preset, made, name: c.name, target: { kind: 'video', track: t.index, start: c.start, end: c.end, dir: path.dirname(String(c.path)), name: c.name } });
    }
    return out.sort((a, b) => a.target.start - b.target.start);
  }
  /** A title's values with other fonts and colours (its words, size and place kept). */
  const restyled = (made, style) => Object.assign({ scale: 1, dx: 0, dy: 0 }, made.values, { fonts: Object.assign({}, made.values.fonts, style.fonts), colours: Object.assign({}, made.values.colours, style.colours) });
  const readTitle = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'title.json'), 'utf8')); } catch (e) { return null; } };

  /* ---------- with the editor ---------- */
  async function openSeq(seqId) {
    if (seqId) return US.host.call('sequenceInfo', { seqId });
    await US.refreshContext();
    if (!US.ctx.sequence) throw new US.UserError('NO_SEQUENCE', { title: 'No sequence is open.', action: 'Open the cut in the Timeline first.' });
    return US.host.call('sequenceInfo', { seqId: US.ctx.sequence.id });
  }
  /** Everyone who speaks in the open sequence (or o.seqId) and where their name would go. -> {seq, people: planNames' list with roles} */
  async function findPeople(job, o = {}) {
    const info = await openSeq(o.seqId), S = US.story;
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

  /**
   * Add a list of titles, one after another, all to one sequence (o.seqId) – whatever the editor opens meanwhile.
   * items: [{preset, values, at}]; o.into: filled as it goes, so a job stopped halfway still knows what it put on.
   * -> {titles, added: [every clip they're made of, to take off again], failed: [{at, why}]}
   */
  async function addAll(items, job, o = {}) {
    const out = Object.assign(o.into || {}, { titles: 0, added: (o.into && o.into.added) || [], failed: (o.into && o.into.failed) || [] });
    if (!o.seqId) throw new Error('addAll needs the sequence it works on');
    for (let i = 0; i < items.length; i++) {
      job && job.check && job.check();
      const it = items[i]; if (job) job.set({ who: 'computer', msg: `Title ${i + 1} of ${items.length}` });
      try { const r = await X().apply(it.preset, it.values, { at: it.at, seqId: o.seqId }, null); out.titles++; out.added.push(...X().layersOf(r.result)); }
      catch (e) { if (e && e.code === 'CANCELLED') throw e; out.failed.push({ at: it.at, i, why: e.title || e.message || String(e) }); }
      job && job.progress((i + 1) / items.length);
    }
    return out;
  }
  /** Take what addAll put on off the same sequence again. -> {done: clips that went, skipped: [{start, why}] (moved since, or something else there)} */
  async function takeOff(seqId, targets) { const r = await X().removeOurs(seqId, targets); return { done: r.done || 0, skipped: r.skipped || [] }; }
  /** What Ask is told after naming people: who was named, whose title didn't go on, and who was left out and why. r: addAll's result for `list`, or null when nobody was tried. */
  function saidNames(found, list, r) {
    const bad = new Set(((r && r.failed) || []).map(f => f.i)), names = l => l.map(x => x.name).join(', '), left = found.list.filter(x => !list.includes(x)), has = left.filter(x => x.have), unsure = left.filter(x => !x.have && !x.sure), tight = left.filter(x => !x.have && x.sure && !x.fits), on = list.filter((x, i) => !bad.has(i)), off = list.filter((x, i) => bad.has(i));
    return [on.length ? `${US.plural(on.length, 'name')} added: ${names(on)}` : 'No names were added', off.length ? `didn’t go on: ${names(off)} (${r.failed[0].why})` : '', has.length ? `already had a title: ${names(has)}` : '', unsure.length ? `left out because the AI wasn’t sure of the name: ${names(unsure)}` : '',
      tight.length ? `no room before the next cut, so add by hand: ${names(tight)}` : '', found.unnamed ? `${US.plural(found.unnamed, 'voice')} with no name in Story` : ''].filter(Boolean).join(' · ');
  }
  /** Is a clip's Scale keyframed (the slow push)? It then reads as no one value. */
  const pushedIn = (read, t) => { const tr = read && (read.video || []).find(x => x.index === t.track), c = tr && (tr.clips || []).find(x => Math.abs(x.start - t.start) < 0.03); return !!c && c.scale == null; };
  /** Every animated title in the open sequence in the style given. -> {done, kept (already that way), failed} */
  async function restyleAll(style, job, o = {}) {
    const info = await openSeq(o.seqId), read = US.app && US.app.is && US.app.is('resolve') ? null : await US.host.call('editRead', { seqId: info.id }).catch(() => null), list = titlesIn(info, readTitle), out = { done: 0, kept: 0, failed: [], total: list.length };
    if (!list.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no animated titles in this sequence.', action: 'Only titles this tab drew can be restyled – they sit on the mVFX tracks.' });
    for (let i = 0; i < list.length; i++) {
      job && job.check && job.check();
      const t = list[i], v = Object.assign({}, X().valuesFor(t.preset), restyled(t.made, style), { push: !t.preset.opaque && pushedIn(read, t.target), duration: r2(t.target.end - t.target.start) })   /* as long as it is now: it may have been trimmed */, was = t.made.values;
      if (JSON.stringify([v.fonts, v.colours]) === JSON.stringify([was.fonts, was.colours])) { out.kept++; continue; }
      job && job.set({ who: 'computer', msg: `${t.name || t.preset.label} (${i + 1} of ${list.length})` });
      try { await X().apply(t.preset, v, { replace: t.target, seqId: info.id }, null); out.done++; } catch (e) { if (e && e.code === 'CANCELLED') throw e; out.failed.push({ at: t.target.start, why: (e.title || e.message || String(e)) + (e.action ? ' ' + e.action : '') }); }
      job && job.progress((i + 1) / list.length);
    }
    return out;
  }
  US.mvfxFilm = { onScreen, wordsIn, titled, planNames, planMarkers, partsOf, titlesIn, restyled, readTitle, openSeq, findPeople, addAll, takeOff, saidNames, restyleAll, rolesNow, rememberRole };
})();
