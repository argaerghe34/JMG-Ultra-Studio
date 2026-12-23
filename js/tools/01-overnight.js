/* JMG Ultra Studio – Overnight prep: runs the long jobs on a project unattended (Story transcripts, themes, moments and
   the interview log, Selects analysis of all the footage) and leaves a morning report on Home. Nothing in the edit is changed; any AI use
   comes out of a limit agreed before it starts, so it never stops to ask in the night. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;

  const resolve = US.app.is('resolve');
  // labels are written the Premiere way; US.say puts them in Resolve's words ("Read the transcripts")
  const STEPS = [
    { id: 'transcripts', label: 'Read Premiere’s transcripts', hint: resolve ? 'Story · the interviews in this project' : 'Story · saves the project first (not when the Premiere MCP reads them)' },
    { id: 'themes', label: 'Find themes', hint: 'Story · themes you added yourself are kept' },
    { id: 'moments', label: 'Find moments', hint: 'Story · bloopers, funny, off camera, poignant' },
    { id: 'log', label: 'Write the interview log', hint: 'Story · a Word document: each interview’s themes, strongest lines and moments (with AI, a short summary too)' },
    { id: 'beats', label: 'Make the beat map', hint: 'Story · every passage scored on what you chose in Build › Beat map' },
    { id: 'clips', label: 'Find clips for social', hint: 'Story · from the interviews, as set in Build › Clips for social' },
    { id: 'look', label: 'Describe the footage', hint: 'A few small stills of each clip are looked at and described in words, so Ask can find shots by what’s in them. Who looks is in Settings › Vision & listening models › Questions about a clip: a model on this computer, or Claude or Gemini (stills leave this computer; switch it on there for this project). Each clip is done once. No Media Encoder: clips the panel can’t read wait for the Selects step’s copies.' },
    { id: 'understand', label: 'Look at and listen to all the footage', hint: 'What each clip shows over time (shots, reactions, gestures) and what can be heard (music, applause, laughter, wind, a raised voice), so Ask, Story and Selects know what’s in the footage. Who does it is in Settings › Vision & listening models: on this computer (nothing leaves) or, only if you chose it for this project, the cloud – within the AI limit below. Each clip is done once.' },
    { id: 'delivery', label: 'Listen to the delivery of the interviews', hint: 'Story · what stands out in how each interview line is said (a pause, quieter than usual…; a score only from the cloud) and the words the transcript got wrong – Hebrew, Yiddish, names, sarcasm. Only for a project with Listen to delivery switched on (Story › 1 Interviews): on this computer, or – only if you chose Cloud for it there – Gemini, stopping before it goes over the AI limit below. Each interview is done once.' },
    { id: 'englishListen', label: 'Translate interviews with no usable transcript, by listening', hint: 'Story · for interviews whose transcript isn’t in their language (Hebrew written down as nonsense) or has no words: the original words and their English made from the sound, with the listening model chosen in Settings › Listening models for Story – on this computer, or Gemini if you chose Cloud there, stopping before it goes over the AI limit below. AI transcription and translation: check before publishing.' },
    { id: 'recipe', label: 'Then run a recipe', hint: 'One of your recipes (Ask › Recipes) – edit steps are left for the morning, as they need checking' },
    { id: 'selects', label: 'Analyse all the footage for Selects', hint: resolve ? 'Resolve makes small copies of clips the panel can’t read; afterwards Selects grades any bin instantly' : 'Makes Media Encoder copies of clips the panel can’t read; afterwards Selects grades any bin instantly' }
  ];
  const settings = () => { const o = Object.assign({ steps: ['transcripts', 'themes', 'moments', 'log', 'selects'], useAI: false, limit: 2, footage: 'any', recipe: '' }, US.settings.get('overnight', {})); if (!o.anyFirst) Object.assign(o, { footage: 'any', anyFirst: true }); return o; };

  /** Video clips worth analysing: everything except Ultra Studio's own bins, subclips, stills and offline media. */
  function footageOf(items) {
    return items.filter(it => it && it.kind === 'video' && !it.offline && !it.subclip && !/^JMG Ultra Studio\b/.test(it.bin || '') && !/\.(png|jpe?g|tiff?|psd|gif|bmp)$/i.test(it.path || ''));
  }
  async function allFootage(job) {
    const root = (await US.host.call('listBins'))[0];
    const list = await US.host.call('binList', { binId: root.id, kinds: ['video'], recursive: true });
    const out = [];
    for (let i = 0; i < list.length; i += 40) {
      job.check();
      job.set({ who: 'premiere', msg: `Listing the footage · ${Math.min(list.length, i + 40)} of ${list.length}` });
      out.push(...await US.host.call('itemsInfo', { ids: list.slice(i, i + 40).map(x => x.id) }));
    }
    return footageOf(out);
  }

  /** What is left of tonight's one AI limit: the running budget (US.ai), or the whole limit when none is running. */
  function limitLeft(o) { const l = US.ai && US.ai.budgetLeft ? US.ai.budgetLeft() : null; return l != null ? l : Math.max(0, +o.limit || 0); }
  /** Which ticked steps may spend on cloud AI tonight. -> {claude, look, understand, delivery, any} */
  function cloudSpend(o) {
    const has = id => o.steps.includes(id), D = US.delivery, dcloud = !!(D && D.settings().where === 'cloud');
    const c = {
      claude: !!(o.useAI && US.ai && US.ai.available() && US.ai.provider() === 'claude'),
      look: !!(has('look') && US.footage && US.footage.looker().where === 'cloud'),
      understand: !!(has('understand') && US.understand && US.understand.route() === 'cloud'),
      delivery: !!((has('delivery') && D && D.settings().on && dcloud) || (has('englishListen') && US.storyListen && dcloud && US.storyListen.waiting().length))
    };
    c.any = c.claude || c.look || c.understand || c.delivery;
    return c;
  }
  const RUNNERS = {
    async transcripts(job) { return US.story.readPremiereTranscripts(job); },
    async themes(job, o) { return US.actions.get('story.themes').run({ useAI: o.useAI && US.ai && US.ai.available() }, job); },
    async moments(job, o) {
      const r = await US.story.findMoments(job, { useAI: o.useAI && US.ai && US.ai.available() });
      return r && r.summary ? r : { summary: 'Moments found' };
    },
    async log(job, o) { return US.story.interviewLog(job, { summaries: !!(o.useAI && US.ai && US.ai.available()), format: 'docx' }); },
    async beats(job, o) { return US.story.scoreBeats(job, { crit: US.settings.get('story.heatCrit', ['emotion', 'humour', 'information']), useAI: !!(o.useAI && US.ai && US.ai.available()) }); },
    async clips(job, o) {
      const c = Object.assign({ length: 'standard', count: 8, brief: '' }, US.settings.get('story.clips', {})), L = { short: [15, 30], standard: [30, 60], long: [60, 90] }[c.length] || [30, 60];
      return US.story.findClips(job, { source: 'interviews', count: c.count, min: L[0], max: L[1], brief: c.brief, useAI: !!(o.useAI && US.ai && US.ai.available()) });
    },
    async look(job) {
      const F = US.footage, items = F.describable(await F.listClips(job));
      if (!items.length) throw new US.UserError('NOTHING_FOUND', { title: 'There’s no footage in this project yet.', action: 'Import your footage, then try again.' });
      return F.describe(job, items, { ask: false });
    },
    async understand(job) {
      if (!US.understand) throw new US.UserError('NOTHING_FOUND', { title: 'Seeing and hearing isn’t available.', action: 'Update or reinstall JMG Ultra Studio (Settings › Updates), then try again.' });
      // the cloud stops before what is left of tonight's limit (Claude at its price, Gemini at Google's paid rate)
      return US.understand.runAll(job, { heavy: true, limitUsd: US.understand.route() === 'cloud' ? limitLeft(o) : null });
    },
    async delivery(job, o) {
      if (!US.delivery) throw new US.UserError('NOTHING_FOUND', { title: 'Listen to delivery isn’t available.', action: 'Update or reinstall JMG Ultra Studio (Settings › Updates), then try again.' });
      if (!US.delivery.settings().on) throw new US.UserError('NOTHING_FOUND', { title: 'Listen to delivery is switched off for this project.', action: 'Switch it on in Story › 1 Interviews.' });
      // the cloud stops before tonight's limit (counted at Google's paid rate); this computer costs nothing
      return US.delivery.runAll(job, { heavy: true, limitUsd: US.delivery.settings().where === 'cloud' ? limitLeft(o) : null });
    },
    async englishListen(job, o) {
      const LI = US.storyListen;
      if (!LI || !US.delivery) throw new US.UserError('NOTHING_FOUND', { title: 'Translating by listening isn’t available.' });
      const keys = LI.waiting();
      if (!keys.length) return { summary: 'No interview needs translating by listening' };
      // the cloud's yes was given when Overnight prep started; it stops before tonight's limit (at Google's paid rate)
      return LI.run(job, { keys, confirmed: true, limitUsd: US.delivery.settings().where === 'cloud' ? limitLeft(o) : null });
    },
    async recipe(job, o) {
      const r = US.recipes && US.recipes.list().find(x => x.id === o.recipe);
      if (!r) throw new US.UserError('NOTHING_FOUND', { title: 'No recipe chosen.', action: 'Choose one in Overnight prep on Home.' });
      job.alone = true; let out;   // nobody is there to say yes to sending footage: such a step stops instead of waiting all night
      try { out = await US.recipes.run(r, { job }); } finally { job.alone = false; }
      if (out.stoppedAt >= 0) return { summary: `“${r.name}”: ${out.done} of ${out.of} steps done – step ${out.stoppedAt + 1} is an edit, left for you to check (Ask › Recipes)` };
      return { summary: `“${r.name}”: all ${US.plural(out.of, 'step')} done` };
    },
    async selects(job, o) {
      const items = await allFootage(job);
      if (!items.length) throw new US.UserError('NOTHING_FOUND', { title: 'There’s no video footage in this project yet.' });
      // the kind of footage chosen here stays (Selects shows the overnight result graded with it);
      // copies are forced on just for the run, and the editor's own choice is put back before saving
      const S = US.selects.state.settings, keepCopies = S.autoCopies;
      Object.assign(S, { footage: o.footage || S.footage, autoCopies: true });
      try { return await US.selects.analyse(items, 'All footage (overnight)', job); } finally { S.autoCopies = keepCopies; US.selects.saveSettings && US.selects.saveSettings(); }
    }
  };

  /** Keep the computer – and its screen – awake while it runs (a locked screen stalls Premiere's scripted exports and
      imports), ending with the job, or with the panel's process (Premiere's or Resolve's) if anything goes wrong.
      Mac: caffeinate -d -i. Windows: a hidden PowerShell holding SetThreadExecutionState(ES_CONTINUOUS |
      ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED). */
  function stayAwake() {
    const cp = require('child_process');
    let p = null;
    try {
      if (process.platform === 'darwin') p = cp.spawn('caffeinate', ['-d', '-i', '-w', String(process.pid)], { stdio: 'ignore' });
      else if (process.platform === 'win32') {
        const ps = `Add-Type -Namespace UltraStudio -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'; ` +
          `[UltraStudio.Power]::SetThreadExecutionState(0x80000003) | Out-Null; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 30 }`;
        p = cp.spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps], { stdio: 'ignore', windowsHide: true });
      }
    } catch (e) { p = null; }
    return () => { try { p && p.kill(); } catch (e) { /* gone */ } };
  }

  /** Run the chosen steps one after another; one failing doesn't stop the rest. -> report */
  async function run(job, o = settings()) {
    if (!US.ctx.project) await US.refreshContext();
    if (!US.ctx.project) throw new US.UserError('NO_PROJECT');
    const steps = STEPS.filter(s => o.steps.includes(s.id));
    if (!steps.length) throw new US.UserError('NOTHING_FOUND', { title: 'No steps ticked.', action: 'Tick at least one thing to prepare.' });
    // cloud seeing and hearing: agreed now, with the estimate, while someone is there
    if (o.steps.includes('understand') && US.understand && US.understand.route() === 'cloud' && US.understandUI && !(await US.understandUI.confirmCloud({ overnight: true }))) throw new US.UserError('CANCELLED');
    // cloud listening to delivery: the same – its own yes, with the estimate and tonight's limit
    if (o.steps.includes('delivery') && US.delivery && US.delivery.settings().on && US.delivery.settings().where === 'cloud' && US.storyDelivery && !(await US.storyDelivery.confirmCloud({ overnight: true, limit: +o.limit || 0 }))) throw new US.UserError('CANCELLED');
    if (o.steps.includes('englishListen') && US.storyListen && US.delivery && US.delivery.settings().where === 'cloud' && US.storyListen.waiting().length && !(await US.storyListen.confirmCloud(US.storyListen.waiting().map(US.storyListen.target), { overnight: true, limit: +o.limit || 0 }))) throw new US.UserError('CANCELLED');
    // one limit for the whole night, whichever step spends it: themes with Claude, Describe the footage with a cloud
    // model, Look and listen in the cloud, Listen to delivery in the cloud
    const C = cloudSpend(o);
    if (C.claude || C.look || C.understand) {
      // agreed now, while someone is there; nothing asks later (cloud listening to delivery asked its own question above)
      const what = [C.claude ? 'the text of transcript lines' : '', C.look ? `a few small stills of each clip (Describe the footage, ${US.footage.looker().label})` : '', C.understand ? 'stills and sound of the footage (Look at and listen to all the footage)' : ''].filter(Boolean);
      const ok = await ui.confirm({ title: `Allow up to $${(+o.limit || 0).toFixed(2)} of ${C.claude && !C.look && !C.understand ? 'Claude' : 'AI'} tonight?`, text: `Overnight prep won’t stop to ask. AI steps that would go over this limit are skipped or stop early, and the morning report says so. Sent: ${what.join('; ')}${C.understand ? '' : ' – no video or sound'}.`, ok: 'Allow and start' });
      if (!ok) throw new US.UserError('CANCELLED');
    }
    if (C.any) US.ai.setBudget(+o.limit || 0);
    const release = stayAwake(), t0 = Date.now();
    const report = { project: US.ctx.project.name, started: t0, finished: null, steps: [], ai: o.useAI || C.any ? (US.ai && US.ai.label()) || '' : '' };
    try {
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i], s0 = Date.now();
        job.range(i / steps.length, (i + 1) / steps.length);
        job.set({ msg: `${i + 1} of ${steps.length}: ${s.label}` });
        try {
          const r = await RUNNERS[s.id](job, o);
          // Gemini is counted at Google's paid rate against tonight's limit too (Claude is taken off as it's spent)
          if (r && r.paidUsd > 0 && US.ai && US.ai.budgetLeft && US.ai.budgetLeft() != null) US.ai.setBudget(Math.max(0, US.ai.budgetLeft() - r.paidUsd));
          report.steps.push({ id: s.id, label: s.label, ok: true, summary: (r && r.summary) || 'Done', secs: (Date.now() - s0) / 1000, file: (r && r.file) || undefined });
        } catch (e) {
          const x = US.errors.explain(e);
          if (x.code === 'CANCELLED' && job.cancelled) { report.steps.push({ id: s.id, label: s.label, ok: false, summary: 'Stopped', secs: (Date.now() - s0) / 1000 }); break; }
          report.steps.push({ id: s.id, label: s.label, ok: false, summary: x.title, action: x.action, secs: (Date.now() - s0) / 1000 });
          US.log('warn', `Overnight prep: ${s.label} – ${x.title}`, x.detail, 'overnight');
        }
      }
    } finally {
      release();
      if (US.ai && US.ai.endBudget) { const left = US.ai.budgetLeft(); if (left != null) report.aiSpent = Math.max(0, +o.limit - left); US.ai.endBudget(); }
      report.finished = Date.now();
      US.settings.set('overnight.report', report);
      US.bus.emit('overnight-report', report);
    }
    job.range(0, 1);
    const ok = report.steps.filter(s => s.ok).length;
    US.tools.open('home');
    return { summary: `Overnight prep: ${ok} of ${report.steps.length} done in ${US.fmtDur((report.finished - t0) / 1000)}`, report };
  }

  US.actions.register({
    id: 'overnight.run', tool: 'home', title: 'Overnight prep: get the project ready', changes: false,
    describe: 'Reads Premiere’s transcripts, finds themes and moments, and analyses all the footage for Selects, one after another, leaving a report on Home.',
    examples: ['get this project ready overnight', 'prepare everything while I’m away'],
    match: t => (/\b(overnight|while i'?m away|over ?night|prepare (everything|the project))\b/i.test(t) ? {} : null),
    run: (p, job) => run(job)
  });

  /* ---------- Home cards ---------- */
  function reportCard() {
    const r = US.settings.get('overnight.report');
    if (!r || r.dismissed) return null;
    const card = ui.card(
      h('div.card-title', 'Overnight prep', h('span.right', US.keep(r.project), ` · ${new Date(r.finished || r.started).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} · ${US.fmtDur(((r.finished || Date.now()) - r.started) / 1000)}`)),
      ui.list(r.steps.map(s => ({ title: s.label, sub: s.summary + (s.action && !s.ok ? ` – ${s.action}` : ''), right: US.fmtDur(s.secs), color: s.ok ? 'var(--ok)' : 'var(--warn)' }))),
      r.aiSpent != null ? h('div.field-hint', `AI used about $${r.aiSpent.toFixed(2)} (${r.ai}).`) : null,
      ...r.steps.filter(s => s.ok && s.file && US.fsx.exists(s.file)).map(s => h('div.row', h('span.field-hint.grow', US.basename(s.file)), ui.button('Open', { small: true, onClick: () => US.story.openFile(s.file) }))),
      h('div.row', ui.button('Open Story', { small: true, icon: 'story', onClick: () => US.story && US.story.open('themes') }), ui.button('Open Selects', { small: true, onClick: () => US.tools.open('selects') }),
        ui.button('Dismiss', { small: true, kind: 'ghost', onClick: () => { US.settings.set('overnight.report', Object.assign({}, r, { dismissed: true })); const rest = US.motion.below(card); US.motion.glide(() => rest, () => US.motion.leave(card)); } })));
    return card;
  }
  function setupCard() {
    const o = settings(), save = () => US.settings.set('overnight', o);
    const toggles = STEPS.map(s => ui.toggle({ label: s.label, hint: s.hint, value: o.steps.includes(s.id), onChange: x => { o.steps = x ? Array.from(new Set(o.steps.concat(s.id))) : o.steps.filter(y => y !== s.id); save(); showLimit(); } }));
    const footage = ui.select({ options: Object.entries((US.vision && US.vision.FOOTAGE) || {}).map(([k, f]) => ({ value: k, label: f.label })), value: o.footage, onChange: x => { o.footage = x; save(); } });
    const aiOn = US.ai && US.ai.available();
    const limit = ui.select({ options: [0.5, 1, 2, 5, 10].map(v => ({ value: String(v), label: `Up to $${v.toFixed(2)}` })), value: String(o.limit), onChange: x => { o.limit = +x; save(); } });
    const limitF = ui.field('AI limit for the night', limit, 'Asked once when you press Start; nothing asks later.');
    // shown whenever a ticked step may spend on cloud AI (not only themes with Claude)
    function showLimit() { let any = false; try { any = cloudSpend(o).any; } catch (e) { any = !!(aiOn && o.useAI); } limitF.classList.toggle('hidden', !any); }
    const useAI = aiOn ? ui.toggle({ label: `Use ${US.ai.label()} for themes, moments and interview summaries`, value: o.useAI, hint: 'Sharper themes and checked moments. Off: Ultra Studio’s own grouping, free.', onChange: x => { o.useAI = x; save(); showLimit(); } }) : null;
    showLimit();
    const recipes = US.recipes ? US.recipes.list() : [];
    const recipeSel = ui.select({ options: [{ value: '', label: 'Choose a recipe…' }].concat(recipes.map(r => ({ value: r.id, label: r.name }))), value: o.recipe || '', onChange: x => { o.recipe = x; save(); } });
    return ui.section('Overnight prep – get this project ready while you’re away', [
      h('div.field-hint', 'Runs the long jobs one after another, keeps the computer and its screen awake while it runs (a locked screen can stall Premiere), and leaves a report here. Your edit isn’t changed (a recipe makes new sequences, never changes yours). Leave Premiere open with this project.'),
      ...toggles, ui.field('Recipe to run', recipeSel, 'For example “Podcast episode” on the open sequence.'), ui.field('Kind of footage (for Selects)', footage), useAI, limitF,
      ui.actionButton('Start overnight prep', () => US.jobs.run({ title: 'Overnight prep', tool: 'home' }, job => run(job, settings())), { icon: 'check' })
    ], { open: false });
  }

  US.overnight = { STEPS, RUNNERS, run, footageOf, reportCard, setupCard, settings, cloudSpend, limitLeft, stayAwake };
})();
