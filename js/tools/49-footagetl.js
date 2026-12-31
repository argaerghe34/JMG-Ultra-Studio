/* JMG Ultra Studio – Timeline Footage: pick an edit you've made and get a bin holding every clip used in it, and – if
   switched on – a "String out" sequence with each of those clips laid end to end at its full length, without the cut's
   edits or the In/Out points.
   Premiere keeps a project item in one bin only, so the bin holds full-length copies (subclips without fixed ends) of
   the clips: the editor's own bins and clips are never moved or changed. The string out uses the original clips, so
   Match Frame and relinking lead back to them. Host commands: footageRead, footageEmptyCopy (jsx/tools/footagetl.jsx,
   resolve/host/footagetl.js), createSubclips, placeClips, listBins, listSequences. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;

  const STILL_SECS = 5;   // a photo has no length of its own: it goes on the string out for this long
  const WHY = {
    'title or graphic': 'titles and graphics', 'title or generator': 'titles and generators', 'adjustment layer': 'adjustment layers',
    'not footage': 'not footage', 'length unknown': 'length unknown', 'nested sequence not found': 'nested sequence not found',
    'nested timeline not found': 'nested timeline not found', 'nested too deep': 'nested more than 5 deep',
    'multicam clip': 'multicam clips (Resolve can’t look inside them from a script)', 'compound clip': 'compound clips (Resolve can’t look inside them from a script – decompose them first)'
  };

  /** Pure: the clips in order of first use, with totals and a plain list of what was left out. */
  function plan(read) {
    const clips = (read.clips || []).slice().sort((a, b) => (a.first - b.first) || String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
    const total = clips.reduce((s, c) => s + Math.max(0, c.end - c.start), 0);
    const kinds = { video: 0, audio: 0, still: 0 };
    for (const c of clips) kinds[c.kind in kinds ? c.kind : 'video']++;
    const groups = new Map();
    for (const s of read.skipped || []) { const g = WHY[s.why] || s.why; if (!groups.has(g)) groups.set(g, new Set()); groups.get(g).add(s.name); }
    const skipped = [...groups].map(([why, names]) => ({ why, names: [...names] }));
    return { clips, total, kinds, skipped, nested: read.nested || [], offline: clips.filter(c => c.offline).length };
  }
  /** Pure: "Name", "Name 2", "Name 3"… – the first not in `used`. */
  function unique(name, used) {
    const have = new Set(used); let n = name, i = 2;
    while (have.has(n)) n = `${name} ${i++}`;
    return n;
  }
  const clean = s => String(s || '').replace(/[\\/:]+/g, '-').trim() || 'Sequence';
  const binNameFor = (seqName, binPaths) => unique(`${clean(seqName)} – Footage`, (binPaths || []).filter(p => /^JMG Ultra Studio \/ [^/]+$/.test(p)).map(p => p.replace(/^JMG Ultra Studio \/ /, '')));
  const stringNameFor = (seqName, seqNames) => unique(`String out – footage from ${clean(seqName)}`, seqNames || []);
  const kindsText = k => [k.video && US.plural(k.video, 'video clip'), k.audio && US.plural(k.audio, 'sound file'), k.still && US.plural(k.still, 'photo')].filter(Boolean).join(', ');
  const skippedText = p => p.skipped.map(s => `${s.why}: ${s.names.slice(0, 4).join(', ')}${s.names.length > 4 ? ` and ${s.names.length - 4} more` : ''}`).join(' · ');

  const opts = () => Object.assign({ stringOut: true }, US.settings.get('footagetl', {}));
  const saveOpts = o => US.settings.set('footagetl', o);

  /** The whole job: the bin, then (when asked) the string out. -> {summary, binPath, made, failed, stringOut?} */
  async function make({ seqId, stringOut }, job) {
    if (!seqId) throw new US.UserError('NO_SEQUENCE', { title: 'Choose a sequence first.', action: 'Pick the edit in “Sequence”, or open it in the Timeline.' });
    job.set({ who: 'premiere', msg: 'Reading the clips used in the sequence' });
    const read = await US.host.call('footageRead', { seqId }), p = plan(read);
    if (!p.clips.length) throw new US.UserError('NOTHING_FOUND', { title: `There’s no footage in “${read.sequence}”.`, action: 'Choose the sequence with your edit on it (titles, graphics and adjustment layers aren’t footage).', detail: skippedText(p) });
    job.check();
    const bins = (await US.host.call('listBins')).map(b => b.path), binName = binNameFor(read.sequence, bins), binPath = `JMG Ultra Studio/${binName}`;
    const ids = [], pace = US.memory.pacer(job);
    for (let i = 0, CH; i < p.clips.length; i += CH) {
      CH = await pace(20); job.check(); job.set({ who: 'premiere' }).progress(0.05 + 0.4 * i / p.clips.length, `Putting clips in the bin · ${Math.min(p.clips.length, i + CH)} of ${p.clips.length}`);
      const part = p.clips.slice(i, i + CH);
      ids.push(...await US.host.call('createSubclips', { binPath, items: part.map(c => ({ id: c.id, start: c.kind === 'still' ? 0 : c.start, end: c.kind === 'still' ? STILL_SECS : c.end, name: c.name })) }));
    }
    const failed = p.clips.filter((c, k) => !ids[k]).map(c => c.name), made = ids.filter(Boolean).length;
    let so = null;
    if (stringOut) {
      job.check(); job.set({ who: 'premiere', msg: 'Making the string out' }).progress(0.5, 'Making the string out');
      const seqNames = (await US.host.call('listSequences')).map(s => s.name);
      const seq = await US.host.call('footageEmptyCopy', { seqId: read.seqId, name: stringNameFor(read.sequence, seqNames), binPath });
      let cursor = 0, placed = 0; const notPlaced = [];
      for (let i = 0, PC; i < p.clips.length; i += PC) {
        PC = await pace(8); job.check(); job.progress(0.5 + 0.5 * i / p.clips.length, `Laying clips end to end · ${Math.min(p.clips.length, i + PC)} of ${p.clips.length}`);
        const part = p.clips.slice(i, i + PC);
        try {
          const r = await US.host.call('placeClips', { seqId: seq.id, cursor, clips: part.map(c => Object.assign({ id: c.id, in: c.start, out: c.end }, c.kind === 'audio' ? { video: false } : {})) });
          r.placed.forEach((x, k) => { if (x) placed++; else notPlaced.push(part[k].name); });
          cursor = r.cursor;
        } catch (e) {
          // one clip that won't go on: place the rest one by one, so a single bad clip doesn't stop the string out
          for (const c of part) {
            try { const r = await US.host.call('placeClips', { seqId: seq.id, cursor, clips: [Object.assign({ id: c.id, in: c.start, out: c.end }, c.kind === 'audio' ? { video: false } : {})] }); if (r.placed[0]) placed++; else notPlaced.push(c.name); cursor = r.cursor; } catch (e2) { notPlaced.push(c.name); }
          }
        }
      }
      so = { id: seq.id, name: seq.name, placed, notPlaced, length: cursor };
    }
    const skippedLine = skippedText(p);
    US.log(failed.length || (so && so.notPlaced.length) ? 'warn' : 'ok', `Timeline Footage: ${made} clips from “${read.sequence}” in “${binPath.replace(/\//g, ' / ')}”`,
      [so ? `String out “${so.name}”: ${so.placed} clips, ${US.fmtDur(so.length)}` : '', p.nested.length ? `Opened nested: ${p.nested.join(', ')}` : '', skippedLine ? 'Left out – ' + skippedLine : '', failed.length ? 'Not copied into the bin: ' + failed.join(', ') : '', so && so.notPlaced.length ? 'Not on the string out: ' + so.notPlaced.join(', ') : ''].filter(Boolean).join(' · '), 'footagetl');
    if (!made && !(so && so.placed)) throw new US.UserError('HOST_SCRIPT', { title: 'Premiere didn’t make the bin.', action: 'Check the clips aren’t offline, then try again.', detail: failed.join(', ') });
    return {
      summary: `${US.plural(p.clips.length, 'clip')} (${US.fmtDur(p.total)} in all) in the bin “${binName}”${so ? ` · string out “${so.name}”` : ''}${failed.length ? ` · ${failed.length} not copied into the bin` : ''}${so && so.notPlaced.length ? ` · ${so.notPlaced.length} not on the string out` : ''}${p.skipped.length ? ' · some items left out (see the list)' : ''}`,
      sequence: read.sequence, binPath, binName, made, failed, total: p.total, count: p.clips.length, kinds: p.kinds, skipped: p.skipped, nested: p.nested, stringOut: so
    };
  }

  US.tools.register({
    id: 'footagetl', name: 'Timeline Footage', icon: 'film', group: 'selects', order: 11.5,
    blurb: 'Every clip used in an edit, in a bin of its own – and a string out of them all at full length.',
    hostFns: ['listSequences', 'listBins', 'footageRead', 'footageEmptyCopy', 'createSubclips', 'placeClips'],
    tour: [
      { target: 'text:Sequence', title: 'Choose your edit', text: 'The sequence you cut – the open one to start with.' },
      { target: '[data-ftl="stringout"]', title: 'String out', text: 'Also makes “String out – footage from …”: every clip used, end to end at its full length, without your edits or In/Out points, in the order they first appear in the cut.' },
      { target: 'text:Make the footage bin', title: 'Make it', text: 'A new bin under “JMG Ultra Studio” with every clip used once. Your own bins, clips and sequence aren’t changed.' }
    ],
    create() {
      const v = ui.toolView({ icon: 'film', title: 'Timeline Footage', blurb: 'Choose an edit you’ve made: you get a bin holding every clip used in it, each once – video, sound and photos, from all tracks and from nested sequences. Switch on the string out to also get a new sequence with all of them end to end at their full length.',
        help: h('div',
          h('p', US.app.is('resolve')
            ? 'The bin is new, under “JMG Ultra Studio”, named after the timeline. A Media Pool clip lives in one bin only, so the bin holds full-length copies of your clips (new Media Pool clips of the same media files) – your own bins and clips stay exactly where they are. Compound and multicam clips can’t be looked inside from a script: they’re listed as left out.'
            : 'The bin is new, under “JMG Ultra Studio”, named after the sequence. Premiere keeps each clip in one bin only, so the bin holds full-length copies of your clips (subclips without fixed ends, pointing at the same media files) – your own bins and clips stay exactly where they are.'),
          h('p', 'The string out is a new sequence with the same settings as your edit. Every clip goes on at its full length – not the parts you used, and ignoring In/Out points set on the clips – one after another in the order they first appear in your cut. It uses your original clips, so Match Frame leads back to them.'),
          h('p', 'Left out: titles, graphics, adjustment layers, mattes and bars. Nested sequences are opened and their clips included. Photos go on the string out for 5 seconds.')) });
      const o = opts();
      const picker = ui.sourcePicker({ modes: ['sequence'], kinds: [], label: 'Sequence', onChange: () => look() });
      const so = h('div', { dataset: { ftl: 'stringout' } }, ui.toggle({ label: 'Also make a string out', hint: 'A new sequence “String out – footage from …”: every clip used, end to end, full length – without your edits or In/Out points. In order of first use in the cut.', value: !!o.stringOut, onChange: x => { o.stringOut = x; saveOpts(o); } }));
      const preview = h('div'), results = h('div');
      let lookN = 0;
      async function look() {
        const n = ++lookN; US.clear(preview);
        const seqId = picker.get().seqId; if (!seqId) return;
        try {
          const read = await US.host.call('footageRead', { seqId }); if (n !== lookN) return;
          const p = plan(read);
          if (!p.clips.length) { preview.appendChild(ui.note('No footage in this sequence – only titles, graphics or adjustment layers.', 'warn')); return; }
          preview.append(h('div.field-hint', `${US.plural(p.clips.length, 'clip')} used · ${kindsText(p.kinds)} · ${US.fmtDur(p.total)} at full length${p.nested.length ? ` · from ${US.plural(p.nested.length, 'nested sequence')} too` : ''}`),
            p.offline ? ui.note(`${US.plural(p.offline, 'clip is', 'clips are')} offline: ${p.offline === 1 ? 'it' : 'they'} may not copy into the bin.`, 'warn') : null,
            p.skipped.length ? h('div.field-hint', 'Left out – ' + skippedText(p)) : null);
        } catch (e) { if (n === lookN) ui.showError(e); }
      }
      function showResult(r) {
        US.clear(results);
        results.appendChild(ui.card(h('div.card-title', 'Done'),
          ui.stats(ui.stat(String(r.count), 'clips'), ui.stat(US.fmtDur(r.total), 'at full length'), r.stringOut ? ui.stat(String(r.stringOut.placed), 'on the string out') : null),
          h('div', 'Bin: ', US.keep(r.binPath.replace(/\//g, ' / '))),
          r.stringOut ? h('div', 'String out: ', US.keep(r.stringOut.name)) : null,
          r.nested.length ? h('div.field-hint', 'Opened nested: ', US.keep(r.nested.join(', '))) : null,
          r.skipped.length ? h('div.field-hint', 'Left out – ', US.keep(skippedText(r))) : null,
          r.failed.length ? ui.note(`Not copied into the bin: ${r.failed.join(', ')}`, 'warn') : null,
          r.stringOut && r.stringOut.notPlaced.length ? ui.note(`Not on the string out: ${r.stringOut.notPlaced.join(', ')}`, 'warn') : null,
          r.stringOut ? h('div.row', ui.button('Open the string out', { small: true, kind: 'ghost', onClick: () => US.host.call('openSequence', { seqId: r.stringOut.id }).catch(ui.showError) })) : null));
      }
      const go = ui.actionButton('Make the footage bin', () => US.jobs.run({ title: 'Footage from the timeline', tool: 'footagetl' }, async job => {
        const r = await make({ seqId: picker.get().seqId, stringOut: !!o.stringOut }, job);
        showResult(r); US.motion.enter(results.children); picker.refresh();
        return r;
      }), { icon: 'film' });
      v.body.append(ui.card(picker.el, so), preview, go, results);
      return { el: v.el, onShow() { picker.refresh(); look(); } };
    }
  });

  // Advanced lists it (beside Subclip Maker) – added here so js/core/app.js needn't change
  if (US.ADVANCED_TOOLS && !US.ADVANCED_TOOLS.includes('footagetl')) { const k = US.ADVANCED_TOOLS.indexOf('subclips'); US.ADVANCED_TOOLS.splice(k < 0 ? US.ADVANCED_TOOLS.length : k + 1, 0, 'footagetl'); }

  /* ---------- Ask: the same job, on the open sequence (or one named) ---------- */
  US.actions && US.actions.register && US.actions.register({
    id: 'footagetl.make', tool: 'footagetl', title: 'Bin of the footage in a timeline', changes: true,
    describe: 'Makes a new bin holding every clip used in a sequence (each once, full length; the editor’s own bins aren’t changed), and optionally a "String out – footage from …" sequence with all those clips end to end at full length, without the cut’s edits or In/Out points.',
    params: { sequence: { type: 'string', default: '', desc: 'The sequence’s name – leave out for the open one' }, stringOut: { type: 'boolean', default: true, desc: 'Also make the string out sequence' } },
    examples: ['make a bin of all the footage in this timeline', 'string out of every clip used in my edit'],
    match: t => (/\b(bin|string[- ]?out)\b/i.test(t) && /\b(footage|clips?|media)\b/i.test(t) && /\b(timeline|sequence|edit|cut|used)\b/i.test(t) ? { stringOut: /string[- ]?out/i.test(t) || undefined, _score: 2.4 } : null),
    run: async (p, job) => {
      let seqId = US.ctx.sequence && US.ctx.sequence.id;
      if (p.sequence) {
        const w = String(p.sequence).toLowerCase(), seqs = await US.host.call('listSequences');
        const hit = seqs.filter(s => s.name.toLowerCase() === w), one = hit.length ? hit : seqs.filter(s => s.name.toLowerCase().includes(w));
        if (one.length !== 1) throw new US.UserError('BAD_INPUT', { title: one.length ? `More than one sequence matches “${p.sequence}”.` : `There is no sequence “${p.sequence}”.`, action: 'Give the sequence’s full name.' });
        seqId = one[0].id;
      }
      const r = await make({ seqId, stringOut: p.stringOut == null ? opts().stringOut : !!p.stringOut }, job);
      return { summary: r.summary, binPath: r.binPath, stringOut: r.stringOut && r.stringOut.name };
    }
  });

  US.footageTl = { plan, unique, binNameFor, stringNameFor, make };
})();
