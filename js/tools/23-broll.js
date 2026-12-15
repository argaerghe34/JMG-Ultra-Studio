/* JMG Ultra Studio – B-roll: cover jump cuts and long talking-head stretches with the best moments from a bin of
   B-roll, on a copy of the sequence. Shots go on their own "B-roll" track; nothing underneath is touched. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;
  US.addIcon('broll', 'M3 5h14v10H3zM3 8h14M3 12h14M6 5v3M10 5v3M14 5v3M6 12v3M10 12v3M14 12v3');

  /* the engine (where cutaways help, which moment goes where, laying them on a copy) is Story's: js/tools/22-story-broll.js */
  const { findSpots, coverSequence } = US.broll, V = () => US.vision;

  async function makeCopy(job, opts) {
    const s = US.ctx.sequence; if (!s) throw new US.UserError('NO_SEQUENCE');
    return coverSequence(job, s.id, opts, () => opts.source.resolve(job));
  }
  let tool = null;   // the screen, for the Assistant (it needs the chosen B-roll bin)
  US.actions.register({
    id: 'broll.cover', tool: 'broll', title: 'Cover jump cuts with B-roll', changes: true,
    describe: 'Makes a copy of the active sequence with the best moments from the chosen B-roll bin laid over its jump cuts (or long talking-head stretches) on a new B-roll track.',
    params: { mode: { type: 'enum', options: ['jump', 'cuts', 'every'], default: 'jump', desc: 'jump = cuts inside one interview; cuts = also cuts between people; every = long stretches' } },
    examples: ['cover the jump cuts with b-roll', 'add b-roll over the interviews', 'put cutaways over the long talking heads'],
    match(t) {
      if (!/\b(b-?roll|cutaways?|cover(ing)? (the )?(jump )?cuts)\b/i.test(t)) return null;
      return { mode: /long|stretch|every/i.test(t) ? 'every' : /between|people|all (the )?cuts|every cut/i.test(t) ? 'cuts' : 'jump' };
    },
    run: (p, job) => {
      if (!tool) throw new US.UserError('UNKNOWN', { title: 'Open the B-roll tool and pick your B-roll bin first.', action: 'Then ask again, or press “Make a B-roll copy” there.' });
      return makeCopy(job, Object.assign(tool.opts(), { mode: p.mode }));
    }
  });

  /* ---------- the tool ---------- */
  US.tools.register({
    id: 'broll', name: 'B-roll', short: 'B-roll', icon: 'broll', group: 'cut', order: 23,
    blurb: 'Cover jump cuts and long talking heads with your best B-roll.',
    hostFns: ['brollPlace', 'cloneSequence', 'sequenceInfo'],
    create() {
      const v = ui.toolView({ icon: 'broll', title: 'B-roll', blurb: 'Covers jump cuts and long talking heads with the best moments from your B-roll, on a copy of the sequence.',
        help: h('div', h('ul',
          h('li', 'A jump cut is two pieces of the same interview back to back – the picture jumps. A cutaway over the join hides it while the sound carries on.'),
          h('li', 'With “Pick the best moments with Selects” on, the B-roll is analysed like Selects does (sharp, steady, well exposed) and the best moments are used first, each only once.'),
          h('li', 'The cutaways go on a new track called B-roll in a copy of your sequence. Its sound track is chosen so no interview or music is ever overwritten.'),
          h('li', 'Spots that already have B-roll over them are left alone, and a person stays on screen for the first seconds you see them.'))) });
      const S = US.settings.get('broll', {});
      const save = () => US.settings.set('broll', S);
      const seqLine = h('div.field-hint');
      const trackSel = ui.select({ options: [{ value: '0', label: 'V1' }], value: String(S.track || 0), onChange: x => { S.track = +x; save(); found = null; drawSpots(); } });
      const mode = ui.segmented({ options: [{ value: 'jump', label: 'Jump cuts' }, { value: 'cuts', label: 'Cuts between people too' }, { value: 'every', label: 'Long stretches' }], value: S.mode || 'jump', onChange: x => { S.mode = x; save(); everyF.classList.toggle('hidden', x !== 'every'); found = null; drawSpots(); } });
      const every = ui.slider({ label: 'A cutaway every', min: 5, max: 30, step: 1, value: S.every || 10, fmt: x => x + ' s', onChange: x => { S.every = x; save(); found = null; drawSpots(); } });
      const everyF = h('div', every); everyF.classList.toggle('hidden', (S.mode || 'jump') !== 'every');
      const len = ui.slider({ label: 'Cutaway length', min: 1.5, max: 8, step: 0.5, value: S.len || 3, fmt: x => x.toFixed(1) + ' s', onChange: x => { S.len = x; save(); found = null; drawSpots(); } });
      const lead = ui.slider({ label: 'Starts before the cut', min: 0, max: 2, step: 0.25, value: S.lead != null ? S.lead : 1, fmt: x => x.toFixed(2).replace(/0$/, '') + ' s', onChange: x => { S.lead = x; save(); found = null; drawSpots(); } });
      const source = ui.sourcePicker({ modes: ['bin', 'selection'], kinds: ['video'], label: 'B-roll clips' });
      const footage = ui.select({ options: Object.entries((V() && V().FOOTAGE) || { travel: { label: 'Travel & B-roll' } }).map(([k, f]) => ({ value: k, label: f.label })), value: S.footage || 'any', onChange: x => { S.footage = x; save(); } });
      const useSel = ui.toggle({ label: 'Pick the best moments with Selects', value: S.useSelects !== false, hint: 'Analyses the B-roll (about 16× real time; remembered afterwards).', onChange: x => { S.useSelects = x; save(); footageF.classList.toggle('hidden', !x); } });
      const footageF = ui.field('Kind of footage', footage); footageF.classList.toggle('hidden', S.useSelects === false);
      const keepSound = ui.toggle({ label: 'Keep the B-roll’s own sound', value: !!S.keepSound, hint: 'Off: picture only, so the interview carries on underneath.', onChange: x => { S.keepSound = x; save(); } });
      const opts = () => ({ track: +trackSel.get(), mode: mode.get(), every: every.get(), len: len.get(), lead: lead.get(), intro: 4, source, useSelects: useSel.get(), footage: footage.get(), keepSound: keepSound.get() });

      let info = null, found = null;
      const spotList = h('div'), resultList = h('div');
      async function readSeq() {
        const s = US.ctx.sequence;
        seqLine.textContent = s ? `Sequence: ${s.name}` : 'Open a sequence in the Timeline first.';
        if (!s) { info = null; return; }
        info = await US.host.call('sequenceInfo', { seqId: s.id });
        const tracks = info.video.filter(t => t.clips.length && !NOT_BROLL.test(t.name || ''));
        trackSel.setOptions((tracks.length ? tracks : info.video.slice(0, 1)).map(t => ({ value: String(t.index), label: `V${t.index + 1}${t.name && !/^Video \d+$/.test(t.name) ? ' · ' + t.name : ''} · ${US.plural(t.clips.length, 'clip')}` })), String(S.track || 0));
        found = null; drawSpots();
      }
      function drawSpots() {
        US.clear(spotList);
        if (!info) return;
        found = found || findSpots(info, opts());
        const { spots, skipped } = found;
        const extra = [skipped.covered && `${skipped.covered} already covered`, skipped.intro && `${skipped.intro} cuts to someone new left on the speaker`].filter(Boolean).join(' · ');
        spotList.append(h('div.card-title', `${US.plural(spots.length, 'spot')} to cover`, extra && h('span.right', extra)),
          ui.list(spots.slice(0, 200).map(sp => ({ title: sp.label, sub: `Cutaway ${US.fmtDur(sp.at, true)}–${US.fmtDur(sp.at + sp.len, true)}`, color: sp.kind === 'jump' ? 'var(--warn)' : 'var(--info)', onClick: () => US.host.call('setPlayhead', { seqId: info.id, seconds: sp.cut != null ? sp.cut : sp.at }).catch(ui.showError) })), { empty: { icon: 'broll', title: 'Nothing to cover', text: mode.get() === 'jump' ? 'No jump cuts on this track.' : 'Nothing found on this track.' } }));
      }
      const refresh = ui.button('Re-read the sequence', { small: true, kind: 'ghost', onClick: () => readSeq().catch(ui.showError) });
      const make = ui.actionButton('Make a B-roll copy', () => US.jobs.run({ title: 'Adding B-roll', tool: 'broll' }, job => makeCopy(job, opts())), { icon: 'broll' });
      US.bus.on('broll-made', r => {
        US.clear(resultList).append(h('div.card-title', `In “${r.copy.name}”`),
          ui.list(r.shots.map(x => ({ title: x.name, sub: `${US.fmtDur(x.at, true)} · ${(x.out - x.in).toFixed(1)} s from ${US.fmtDur(x.in, true)}`, right: x.score != null && x.score > 0 ? Math.round(x.score) : '', onClick: () => US.host.call('setPlayhead', { seqId: r.copy.id, seconds: x.at }).catch(ui.showError) }))),
          r.uncovered.length ? ui.note(`${US.plural(r.uncovered.length, 'spot')} not covered – add more B-roll or use a shorter cutaway.`, 'warn') : '');
      });
      v.body.append(seqLine,
        ui.card(h('div.row', h('div.grow', ui.field('Talking heads on', trackSel)), refresh), ui.field('Cover', mode), everyF, h('div.grid2', len, lead), spotList),
        ui.card(source.el, useSel, footageF, keepSound),
        make, h('div.field-hint', 'Your sequence isn’t changed: the cutaways go into a copy, on their own B-roll track.'), resultList);
      US.bus.on('context', () => { if (!US.jobs.current && (!info || !US.ctx.sequence || info.id !== US.ctx.sequence.id)) readSeq().catch(() => {}); });
      tool = { opts };
      return { el: v.el, onShow() { source.refresh(); readSeq().catch(ui.showError); } };
    }
  });
})();
