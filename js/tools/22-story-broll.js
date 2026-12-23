/* JMG Ultra Studio – the B-roll engine, owned by Story: where cutaways help in a sequence, which moment of B-roll goes
   where, and laying them on a copy. Story's promo uses it (US.broll.cover) while the B-roll tab is paused in Advanced ›
   In development; js/tools/23-broll.js is that tab's screen, on the same engine. Loads before it (name order). */
(function () {
  'use strict';
  const US = window.US;

  /* ---------- where cutaways help (pure, unit-tested) ---------- */
  // tracks Ultra Studio uses for labels and guides never count as B-roll already in place
  const NOT_BROLL = /^(Selects|Themes|Guides|Letterbox)$/i;
  /** Is part of this stretch already covered by a real clip on a track above the talking heads? */
  function covered(info, track, at, len) {
    return info.video.some(t => t.index > track && !NOT_BROLL.test(t.name || '') && !t.muted &&
      t.clips.some(c => c.path && !c.disabled && !/^Ultra /.test(c.name) && c.start < at + len - 0.05 && c.end > at + 0.05));
  }
  /**
   * Spots for cutaways in a sequence. info: sequenceInfo. mode: 'jump' (cuts inside the same interview), 'cuts' (also
   * cuts to another person already introduced) or 'every' (every `every` seconds of continuous talking head).
   * len: cutaway length, lead: how long before the cut it starts, intro: seconds a speaker stays on screen when first seen.
   * Returns {spots:[{at, len, kind, label, cut?}], skipped:{covered, intro}}.
   */
  function findSpots(info, { track = 0, mode = 'jump', every = 10, len = 3, lead = 1, intro = 4 } = {}) {
    const fr = info.frame || 1 / 25, end = info.duration;
    const clips = ((info.video.find(t => t.index === track) || {}).clips || []).filter(c => !c.disabled).slice().sort((a, b) => a.start - b.start);
    const firstSeen = new Map(); for (const c of clips) if (!firstSeen.has(c.itemId)) firstSeen.set(c.itemId, c.start);
    const raw = [], skipped = { covered: 0, intro: 0 };
    if (mode === 'every') {
      let i = 0;
      while (i < clips.length) {
        let j = i; while (j + 1 < clips.length && clips[j + 1].start - clips[j].end <= fr * 1.5) j++;   // a run of touching clips
        const from = clips[i].start + Math.max(intro, every * 0.6), to = clips[j].end;
        for (let t = from; t + len <= to - 0.5; t += every) raw.push({ at: t, len, kind: 'stretch', label: `Long talking head at ${US.fmtDur(t)}` });
        i = j + 1;
      }
    } else {
      for (let i = 1; i < clips.length; i++) {
        const A = clips[i - 1], B = clips[i];
        if (Math.abs(B.start - A.end) > fr * 1.5) continue;              // a gap, not a cut
        const jump = !!A.itemId && A.itemId === B.itemId;
        if (!jump && (mode === 'jump' || firstSeen.get(B.itemId) >= B.start - fr)) { if (!jump && mode === 'cuts') skipped.intro++; continue; }
        raw.push({ at: B.start - lead, len, cut: B.start, kind: jump ? 'jump' : 'cut', label: jump ? `Jump cut in ${B.name} at ${US.fmtDur(B.start)}` : `Cut to ${B.name} at ${US.fmtDur(B.start)}` });
      }
    }
    const spots = [];
    for (const s of raw) {
      s.at = Math.max(0, s.at); s.len = Math.min(s.len, end - s.at);
      if (s.len < 1) continue;
      const prev = spots[spots.length - 1];
      if (prev && s.at < prev.at + prev.len + 0.5) {
        // two cuts close together: one longer cutaway over both (up to twice the length), otherwise start after it
        const merged = s.at + s.len - prev.at;
        if (merged <= len * 2) { prev.len = Math.min(merged, end - prev.at); prev.label += ' + 1 more'; continue; }
        s.at = prev.at + prev.len; s.len = Math.min(len, end - s.at); if (s.len < 1) continue;
      }
      if (covered(info, track, s.at, s.len)) { skipped.covered++; continue; }
      spots.push(s);
    }
    return { spots, skipped };
  }

  /** Moments to use when Selects isn't asked: a few evenly spaced stretches per clip, first ones of every clip first. */
  /** The part of a clip that can be used, in media time: a subclip's own range, else the whole file. */
  const rangeOf = it => (it.subclip && it.rangeEnd > it.rangeStart ? [it.rangeStart, it.rangeEnd] : [0, it.duration || 0]);
  function plainMoments(items, len) {
    const out = [];
    items.forEach((it, ci) => {
      const [a, b] = rangeOf(it), usable = b - a - 1;      // skip half a second at each end
      const n = Math.max(1, Math.min(4, Math.floor(usable / (len + 1))));
      for (let k = 0; k < n; k++) {
        const s = a + 0.5 + (usable / n) * k, e = Math.min(b - 0.5, s + Math.max(len, usable / n));
        if (e - s >= 1) out.push({ clipId: it.id, path: it.path, name: it.name, start: s, end: e, score: 100 - k * 10 - ci * 0.001 });
      }
    });
    return out;
  }
  /**
   * Give each spot a moment of B-roll: best score first, each moment once, not the same clip twice in a row, and a
   * shorter cutaway if no moment is long enough (down to 1.5 s). -> {shots:[{spot, clipId, name, in, out, at, score}], uncovered:[spot]}
   */
  function assignShots(spots, moments, { minLen = 1.5 } = {}) {
    const pool = moments.slice().sort((a, b) => b.score - a.score), used = new Set(), shots = [], uncovered = [];
    // the same footage never twice, even from a clip and its subclip: used stretches per file
    const usedSpans = [];
    const overlapsUsed = m => m.path && usedSpans.some(u => u.path === m.path && m.start < u.end - 0.1 && m.end > u.start + 0.1);
    let last = null;
    for (const spot of spots) {
      const fits = m => !used.has(m) && !overlapsUsed(m) && m.end - m.start >= spot.len - 0.05;
      let m = pool.find(x => fits(x) && x.clipId !== last) || pool.find(fits);
      let len = spot.len;
      if (!m) { m = pool.filter(x => !used.has(x) && !overlapsUsed(x) && x.end - x.start >= minLen).sort((a, b) => (b.end - b.start) - (a.end - a.start) || b.score - a.score)[0]; if (m) len = m.end - m.start; }
      if (!m) { uncovered.push(spot); continue; }
      used.add(m); last = m.clipId;
      const inP = m.start + Math.max(0, (m.end - m.start - len) / 2);   // the middle of the moment
      if (m.path) usedSpans.push({ path: m.path, start: inP, end: inP + len });
      shots.push({ spot, clipId: m.clipId, name: m.name, in: +inP.toFixed(3), out: +(inP + len).toFixed(3), at: +spot.at.toFixed(3), score: m.score });
    }
    return { shots, uncovered };
  }

  /** Moments without the seconds a chosen shot uses: what is left before and after it, when there's enough of it. */
  function without(moments, c) {
    return [].concat(...moments.map(m => (!c.path || c.path !== m.path || m.start >= c.out || m.end <= c.in ? [m]
      : [[m.start, c.in], [c.out, m.end]].filter(x => x[1] - x[0] >= 1.5).map(([start, end]) => Object.assign({}, m, { start, end })))));
  }

  /* ---------- running it ---------- */
  const V = () => US.vision;
  /** Moments from the B-roll clips: Selects' graded moments (analysing them, with Media Encoder copies if needed), or plain stretches. */
  async function brollMoments(items, { useSelects, footage, len }, job) {
    if (!useSelects || !V()) return { moments: plainMoments(items, len), failed: [] };
    job.set({ who: 'computer', msg: `Looking at ${US.plural(items.length, 'B-roll clip')}` });
    job.range(0.05, 0.6);
    items = items.map(it => (it.subclip ? Object.assign({}, it, { range: rangeOf(it) }) : it));   // a subclip: only its own stretch
    const res = await V().analyseMany(items, { job, parallel: US.settings.get('visionParallel', 3) });
    const data = new Map(res.results.map(r => [r.item.id, r.data]));
    let failed = res.failed;
    const need = failed.filter(f => f.needsCopy).map(f => f.item);
    if (need.length) {
      job.range(0.6, 0.8);
      job.set({ who: 'encoder', msg: `Making ${US.plural(need.length, 'small analysis copy', 'small analysis copies')} of clips the panel can’t read` });
      const copies = await V().makeAnalysisCopies(need, job, {});
      const res2 = await V().analyseMany(copies.made, { job, parallel: US.settings.get('visionParallel', 3) });
      for (const r of res2.results) data.set(r.item.id, r.data);
      const fixed = new Set(res2.results.map(r => r.item.id));
      failed = failed.filter(f => !fixed.has(f.item.id));
    }
    job.range(0, 1);
    const clips = items.filter(it => data.has(it.id)).map(it => ({ item: it, data: data.get(it.id) }));
    const st = Object.assign(V().settingsFor(footage, 'normal'), { minLen: Math.min(len, 2), movement: 'smooth' });   // smooth moves make good cutaways
    const sel = V().score(clips, st).selects;
    const pathOf = new Map(items.map(it => [it.id, it.path]));
    const moments = sel.map(s => ({ clipId: s.clipId, path: pathOf.get(s.clipId), name: s.clipName, start: s.start, end: s.end, score: s.score, tier: s.tier }));
    // clips Selects found nothing good in still offer a plain moment, after all the graded ones
    const withSel = new Set(moments.map(m => m.clipId));
    plainMoments(items.filter(it => data.has(it.id) && !withSel.has(it.id)), len).forEach(m => moments.push(Object.assign(m, { score: m.score - 100 })));
    return { moments, failed };
  }

  /**
   * Lay B-roll over a sequence (on a copy). getItems() -> {items}: the B-roll clips. opts.chosen: shots the editor picked
   * by hand, with their place – [{clipId, name, path, in, out, at}]: they go in as they are, and the rest goes around
   * them; opts.onlyChosen: nothing else is laid.
   */
  async function coverSequence(job, seqId, opts, getItems) {
    job.set({ who: 'premiere', msg: 'Reading the sequence' });
    const info = await US.host.call('sequenceInfo', { seqId });
    const chosen = opts.chosen || [], found = opts.onlyChosen ? { spots: [], skipped: { covered: 0, intro: 0 } } : findSpots(info, opts), skipped = found.skipped;
    const spots = found.spots.filter(s => !chosen.some(c => c.at < s.at + s.len + 0.5 && c.at + c.out - c.in > s.at - 0.5));
    // chosen shots stand by themselves when there is nothing left to cover (a promo tries “every few seconds” last)
    const alone = chosen.length && !spots.length && (opts.onlyChosen || opts.mode === 'every');
    if (!spots.length && !alone) throw new US.UserError('NOTHING_FOUND', { title: opts.mode === 'jump' ? 'No jump cuts to cover in this sequence.' : 'Nothing to cover in this sequence.', action: skipped.covered ? 'The spots already have B-roll over them.' : opts.mode === 'jump' ? 'Try “Cuts between people” or “Long stretches”, or check the talking-head track.' : 'Check the talking-head track is right.' });
    const { items } = alone ? { items: [] } : await getItems();
    const video = items.filter(it => it.kind === 'video' && !it.offline);
    if (!video.length && !alone) throw new US.UserError('NO_SELECTION', { title: 'No usable B-roll clips.', action: 'Pick a bin of B-roll (video clips), then try again.' });
    const { moments, failed } = alone ? { moments: [], failed: [] } : await brollMoments(video, opts, job);
    const given = assignShots(spots, chosen.reduce(without, moments)), uncovered = given.uncovered;
    const shots = chosen.map(c => Object.assign({ chosen: true, score: 0 }, c)).concat(given.shots).sort((a, b) => a.at - b.at);
    if (!shots.length) throw new US.UserError('NOTHING_FOUND', { title: 'None of the B-roll is long enough to use.', action: 'Use a shorter shot length, or add longer clips.' });
    job.check();
    job.set({ who: 'premiere' }).progress(0.85, `Laying ${US.plural(shots.length, 'shot')} on a copy of “${info.name}”`);
    const copy = await US.host.call('cloneSequence', { seqId, name: `${info.name} – B-roll` });
    const r = await US.host.call('brollPlace', { seqId: copy.id, shots: shots.map(x => ({ id: x.clipId, in: x.in, out: x.out, at: x.at })), keepSound: opts.keepSound });
    await US.host.call('openSequence', { seqId: copy.id }); await US.refreshContext();
    const result = { copy, track: r.track, shots, uncovered, failed, skipped };
    US.bus.emit('broll-made', result);
    return Object.assign(result, { summary: `${US.plural(r.placed, 'cutaway')} on V${r.track + 1} of “${copy.name}”` + (uncovered.length ? ` · ${uncovered.length} not covered (not enough B-roll)` : '') + (failed.length ? ` · ${failed.length} B-roll clips couldn’t be read` : '') });
  }

  /** For other tools (Story's promo): B-roll from a bin over a sequence. o: {seqId, binId, mode, len, lead, useSelects, footage, keepSound, chosen, onlyChosen} */
  async function cover(job, o) {
    const getItems = async () => {
      const list = await US.host.call('binList', { binId: o.binId, kinds: ['video'], recursive: true });
      const items = [];
      for (let i = 0; i < list.length; i += 40) items.push(...await US.host.call('itemsInfo', { ids: list.slice(i, i + 40).map(x => x.id) }));
      return { items: items.filter(Boolean) };
    };
    return coverSequence(job, o.seqId, Object.assign({ track: 0, mode: 'cuts', every: 10, len: 3, lead: 1, intro: 4, useSelects: true, footage: 'any', keepSound: false }, o), getItems);
  }
  US.broll = { NOT_BROLL, findSpots, assignShots, plainMoments, covered, rangeOf, brollMoments, coverSequence, cover };
})();
