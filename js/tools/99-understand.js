/* JMG Ultra Studio – Settings › Vision & listening models: who looks at and listens to the footage.

   One button downloads the recommended models, one for each job, and puts them to use (US.models.theSet). Then the open
   project: what is being done, and where – on this computer, in the cloud (a deliberate choice, asked with the
   estimate; off until then), or not at all. Closed underneath: the two compared, who answers Ask's questions about a
   clip, and every choice of model for whoever wants one. Nothing is downloaded before its size has been shown.

   The screen registers itself with US.settingsSections (99-settings.js); US.understandUI also gives the status line
   other screens show (Selects) and the cloud confirmation (Overnight prep). */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;
  // until 99-settings.js has its registry (and in the unit tests): a list anyone can read
  if (!US.settingsSections) { const all = []; US.settingsSections = { list: () => all.slice(), register(s) { const i = all.findIndex(x => x.id === s.id); if (i >= 0) all.splice(i, 1); all.push(s); all.sort((a, b) => (a.order || 0) - (b.order || 0)); return s; } }; }

  const U = () => US.understand, M = () => US.models;
  const money = r => (r[1] < 0.005 ? 'under 1¢' : r[0] === r[1] || US.ai.fmtUSD(r[0]) === US.ai.fmtUSD(r[1]) ? US.ai.fmtUSD(r[1]) : `${US.ai.fmtUSD(r[0])}–${US.ai.fmtUSD(r[1])}`);
  const dur = s => (s < 90 ? 'about a minute' : US.fmtDur(s));
  const durRange = r => (Math.abs(r[0] - r[1]) < 30 ? dur(r[1]) : `${US.fmtDur(r[0])}–${US.fmtDur(r[1])}`);

  /** The numbers for this project's footage (as last counted), for both routes. -> {footage, e} or null when not counted yet */
  function numbers() {
    const f = U().footage(), q = U().queue;
    const clips = q.listed && q.items.length ? q.items : f ? { minutes: f.minutes, clips: f.clips } : null;
    if (!clips) return null;
    const P = U().plan(), v = US.settings.get('understand.visionModel', ''), vm = (M().get(v) || P.vision.model || M().recommended('vision'));
    const cloud = US.ai.mediaModel();
    return { footage: f || { clips: q.items.length, minutes: Math.round(q.items.reduce((n, c) => n + c.duration, 0) / 6) / 10 }, e: U().estimate(clips, { bench: U().bench(), visionModel: vm, cloud: cloud.provider === 'none' ? null : cloud, prices: US.ai.MEDIA_PRICES }), vm, cloud };
  }
  /** The plain sentences of an estimate. */
  function estimateText(n) {
    const e = n.e, L = e.local, out = {};
    out.footage = `${US.plural(n.footage.clips, 'clip')}, ${US.fmtDur(e.minutes * 60)} of footage`;
    out.local = `Listening (built in): ${dur(L.listenSecs)}${L.listenMeasured ? ', measured on this computer' : ' – an estimate, press Measure for this computer’s real speed'}. ` +
      (L.visionSecs ? `Looking with ${L.visionModel}: ${L.visionMeasured ? dur(L.visionSecs[1]) + ', measured on this computer' : durRange(L.visionSecs) + ' – an estimate (' + (n.vm.assume || [2, 15]).join('–') + ' seconds a still, ' + e.stills + ' stills); it isn’t measured here until the model has run'}. ` : 'Looking: needs a vision model (below). ') + 'Cost: nothing.';
    if (e.cloud) {
      const c = e.cloud;
      out.cloud = `${c.label}: ${durRange(c.secs)} with a good connection, about ${c.megabytes} MB uploaded. ` +
        (c.provider === 'gemini' ? `Cost at Google’s paid rate: ${money(c.usd)} (prices read on ${c.date}; a range because Google’s own pages give two token rates). On Google’s free allowance it costs nothing – but Google may then use what is sent to improve its products.` : `Cost: ${money(c.usd)} (prices read on ${c.date}). Claude looks at stills only – listening stays on this computer.`);
      out.usd = c.usd;
    } else out.cloud = 'Needs a Gemini key (sees and hears) or a Claude key (sees stills only) in Settings › AI.';
    return out;
  }

  /**
   * Choosing the cloud for this project: say exactly what leaves, what it costs for this project, and ask.
   * -> true when the editor says yes (and the choice is made).
   */
  async function confirmCloud({ overnight = false } = {}) {
    if (US.ai.projectOffline()) { ui.toast({ type: 'warn', title: 'This project is set to “nothing leaves this computer”', text: 'Its footage is only looked at and listened to here. Change that in Settings › AI first if you mean to.' }); return false; }
    const C = US.ai.mediaModel();
    if (C.provider === 'none') { ui.toast({ type: 'warn', title: 'No cloud AI is set up', text: 'Add a Gemini key (sees and hears) or a Claude key (stills only) in Settings › AI.' }); return false; }
    if (!U().queue.listed) { try { await U().listProject(); } catch (e) { /* estimate without the count */ } }
    const n = numbers(), t = n ? estimateText(n) : null, name = (US.ctx.project && US.ctx.project.name) || 'this project';
    const ok = await ui.modal({ title: overnight ? `Send this project’s footage to ${C.label} tonight?` : `Let ${C.label} see and hear “${name}”?`,
      body: h('div',
        h('p', C.hears ? 'Small stills of each clip (512 pixels wide, about one every ten seconds) and its sound (as plain 16 kHz audio) are sent from this computer to Google, a piece at a time.' : 'Small stills of each clip (512 pixels wide, about one every ten seconds) are sent from this computer to Anthropic. Claude can’t listen: sound stays here.'),
        t ? h('p', h('b', t.footage + '. '), t.cloud) : h('p', 'The footage hasn’t been counted yet, so there’s no estimate – count it first in Settings › Vision & listening models if you want one.'),
        h('p.field-hint', 'This is for this project only, on this computer, until you switch it back. Every request is listed in Settings › What was sent to AI with its size. A project set to “nothing leaves this computer” never sends anything.')),
      buttons: [{ label: 'Keep it on this computer', value: false, kind: 'ghost' }, { label: t && t.usd ? `Yes – up to about ${US.ai.fmtUSD(t.usd[1])}` : 'Yes, use the cloud', value: true, kind: 'primary' }] });
    if (ok) { if (U().route() !== 'cloud') U().setRoute('cloud'); else US.ai.setMedia(true); }
    return !!ok;
  }

  const runNow = () => US.jobs.run({ title: 'Looking at and listening to the footage', tool: 'settings' }, async job => {
    if (U().route() === 'cloud' && !(await confirmCloud())) throw new US.UserError('CANCELLED');
    return U().runAll(job, { heavy: true });
  });
  /** Look again, with the model chosen now, at the clips another one did. */
  const lookAgainNow = () => US.jobs.run({ title: 'Looking at the footage again', tool: 'settings' }, job => U().runAll(job, { heavy: false, again: true }));
  function addToOvernight() {
    const o = US.overnight ? US.overnight.settings() : { steps: [] };
    if (!o.steps.includes('understand')) { o.steps = o.steps.concat('understand'); US.settings.set('overnight', o); }
    ui.toast({ type: 'ok', title: 'Added to Overnight prep', text: '“Look at and listen to all the footage” is ticked. Start Overnight prep on Home when you leave.', action: { label: 'Open Home', fn: () => US.tools.open('home') } });
  }

  /**
   * The status line: a pill saying where things stand, a plain note when something is waiting (what, why, how long),
   * and the buttons that go with it. It keeps itself up to date.
   */
  function chip({ compact = false } = {}) {
    const el = h('div.und-chip');
    const COLOR = { working: 'var(--accent-hi)', 'up-to-date': 'var(--ok)', paused: 'var(--text-2)', scheduled: 'var(--warn)', 'cloud-waiting': 'var(--warn)', 'needs-model': 'var(--text-2)', off: 'var(--text-3)', starting: 'var(--text-2)', 'no-project': 'var(--text-3)' };
    function draw(st) {
      if (el.isConnected) shown = true; else if (shown) { off(); return; }   // taken off the screen: stop following
      st = st && st.state ? st : U().status();
      US.clear(el);
      el.dataset.state = st.state;
      const btns = (st.offers || []).map(o => o === 'overnight' ? ui.button('Do it in Overnight prep', { small: true, onClick: addToOvernight }) : o === 'now' ? ui.button(st.state === 'scheduled' ? 'Run now anyway' : 'Run now', { small: true, kind: compact ? 'ghost' : 'secondary', onClick: runNow }) : ui.button('Open Settings', { small: true, kind: 'ghost', onClick: () => US.tools.open('settings', { section: 'understand' }) }));
      el.append(h('div.row', ui.pill(st.text, COLOR[st.state]), h('span.grow'), ...(compact ? btns.slice(0, 2) : [])));
      if (st.note) el.append(h('div.field-hint', st.note));
      if (!compact && btns.length) el.append(h('div.row', btns));
    }
    let shown = false;
    const off = US.bus.on('understand', draw);
    draw();
    return el;
  }

  /* ---------- the Settings section ----------
     In the order someone new needs it: what this is; one button that installs everything; what it is doing with this
     project; where it happens. Everything that asks for a choice between models is in closed dropdowns underneath, and
     nothing in them has to be opened. */
  // what each of the recommended models is for, in words that need no knowledge of models
  const FOR = {
    look: ['Sees what’s in your shots', 'Describes each shot, and spots ones that are soft, too dark or blown out. Used by Selects, Ask and Story.'],
    decide: ['Checks quality and listens for reactions', 'Is this shot usable? Is someone laughing, clapping or crying? Used by Selects and Story.'],
    find: ['Finds shots when you type', 'Type “a red bus” or “people hugging” and see the moments that match. Used by Ask, Selects, Story and the B-roll finder.'],
    speakers: ['Tells voices apart', 'Who is speaking when, up to eight people. Used by Story.']
  };
  const openAI = () => US.tools.open('settings', { section: 'ai' });

  function create() {
    const box = h('div.und-settings');
    let counting = false;
    const open = {};   // which dropdowns are open, however they were opened: they stay so when the section is drawn again
    const set = (k, v) => { US.settings.set('understand.' + k, v); US.bus.emit('models', {}); draw(); };
    function drop(id, title, kids, hint) {
      return h('div', { dataset: { section: id } }, ui.section(title, kids, { open: !!open[id], hint }));
    }

    /* ----- 1. the models: one button ----- */
    async function getSet() {
      const Mo = M(), S = Mo.theSet(), lic = S.items.filter(x => !x.here && x.model.licenceNote);
      if (lic.length && !(await ui.confirm({ title: `Download the recommended models (${Mo.fmtSize(S.bytes)})?`, text: `One thing to agree to first. ${lic.map(x => x.model.name).join(' and ')}: ${lic[0].model.licenceNote} (${lic[0].model.licence})`, ok: 'I agree – download' }))) return;
      await US.jobs.run({ title: 'Downloading the recommended models', tool: 'settings' }, job => Mo.downloadSet(job)).catch(() => {});   // the job has said what went wrong
      lookAgain();
    }
    function setCard() {
      const Mo = M(), S = Mo.theSet(), missing = S.items.filter(x => !x.here), some = S.items.length - missing.length, size = Mo.fmtSize(S.bytes);
      if (!S.items.length) return h('div.und-block', h('div.und-head', 'The AI models'), ui.note('The recommended models can’t run on this kind of computer. A model you have in Ollama or LM Studio still works (Choose the models yourself, below), and so does the cloud.', 'warn'));
      const state = S.used ? ['Installed and in use', 'var(--ok)'] : S.here ? ['Installed', 'var(--ok)'] : some ? [`${some} of ${S.items.length} installed`, 'var(--warn)'] : ['Not installed', 'var(--text-2)'];
      const name = x => (/^own:/.test(x.other) ? x.other.slice(4) : (Mo.get(x.other.replace(/^us:/, '')) || { name: x.other }).name);
      const rows = S.items.map(x => h('div.list-row', { dataset: { set: x.job } },
        h('span.und-tick' + (x.used ? '.on' : ''), { title: x.used ? 'Installed and in use' : x.here ? 'Installed, not in use' : 'Not installed' }, x.used ? '✓' : ''),
        h('div.list-main', h('div.list-title', FOR[x.job][0], x.other ? ui.pill('now: ' + name(x), 'var(--warn)') : null), h('div.list-sub', FOR[x.job][1]), h('div.list-sub.und-model', `${x.model.name} · ${Mo.fmtSize(Mo.totalBytes(x.model))}`))));
      const extra = S.used ? Mo.list().filter(m => Mo.installed(m.id) && !S.items.some(x => x.model.id === m.id)) : [];
      return h('div.und-block', { dataset: { set: 'card' } }, h('div.und-head', 'The AI models', h('span.right', ui.pill(state[0], state[1]))),
        h('div.field-hint', S.used ? 'Ultra Studio picked these for you and switches between them by itself. There is nothing else to set.' : `Ultra Studio has picked the best small models for footage, one for each job. One button installs ${missing.length === 1 ? 'what’s missing' : 'them all'} and sets everything up.`),
        missing.length ? h('div.row.und-get', ui.button(some ? `Download the ${missing.length === 1 ? 'missing model' : `${missing.length} missing models`} (${size})` : `Download all ${missing.length} (${size})`, { kind: 'primary', onClick: getSet })) : null,
        missing.length ? h('div.field-hint', 'Downloaded once, then free to use, with no AI credits and no internet needed. You can stop it and carry on later. Nothing else needs installing.') : null,
        !missing.length && !S.used ? h('div.row.und-get', ui.button('Use the recommended models', { kind: 'primary', onClick: () => { Mo.useSet(); lookAgain(); } })) : null,
        h('div.list.und-set', rows),
        extra.map(m => h('div.row', { dataset: { spare: m.id } }, h('span.field-hint.grow', m.use.includes('listening') && !m.retired ? `You also have ${m.name}. It isn’t needed for any of this: only for dictation in Ask, and for putting right words an interview’s transcript got wrong.` : `You also have ${m.name}, which isn’t needed any more.`),
          ui.button(`Delete it (frees ${Mo.fmtSize(Mo.totalBytes(m))})`, { small: true, kind: 'ghost', onClick: () => deleteModel(m) }))));
    }
    async function deleteModel(m) {
      if (!(await ui.confirm({ title: `Delete ${m.name} from this computer?`, text: `It frees ${M().fmtSize(M().totalBytes(m))}. You can download it again later.`, ok: 'Delete', danger: true }))) return;
      M().remove(m.id); lookAgain();
    }

    /* ----- 2. this project: what it's doing, and where ----- */
    function projectCard() {
      const off = US.ai.projectOffline(), r = U().route(), name = (US.ctx.project && US.ctx.project.name) || '';
      const o = r === 'local' ? U().others() : { clips: 0 }, now = U().plan().vision.label;
      const seg = ui.segmented({ options: [{ value: 'local', label: 'On this computer', title: 'Nothing leaves this computer' }, { value: 'cloud', label: 'Cloud', title: 'Stills and sound are sent to Gemini (or stills to Claude) – asked first, with the cost' }, { value: 'off', label: 'Off' }], value: r,
        onChange: async x => { if (x === 'cloud') { if (!(await confirmCloud())) { draw(); return; } } else U().setRoute(x); draw(); } });
      return h('div.und-block', h('div.und-head', 'This project', name ? h('span.right', US.keep(name)) : null),
        h('div.field-hint', 'Each clip is looked at and listened to once. After that, it can be searched and sorted.'),
        chip(),
        o.clips ? h('div.row', { dataset: { again: '1' } }, h('span.field-hint.grow', `${US.plural(o.clips, 'clip')} looked at by ${o.by}: kept as ${o.clips === 1 ? 'it is' : 'they are'}. ${now} can look again${o.secs ? ` – ${durRange(o.secs)}` : ''}.`), ui.button('Look again', { small: true, kind: 'ghost', title: `Replaces what ${o.by} said about these clips with what ${now} sees. What was heard stays.`, onClick: () => lookAgainNow().then(draw) })) : null,
        US.ctx.project ? ui.field('Where it happens', seg, off ? 'This project is set to “nothing leaves this computer” (Settings › AI): the cloud can’t be chosen for it.' : r === 'cloud' ? `Cloud is on for this project: ${US.ai.mediaModel().label}. Switch back any time.` : r === 'off' ? 'Off: new clips aren’t looked at or listened to.' : 'Recommended: free, and nothing leaves this computer. Choosing Cloud asks first and shows the cost.') : ui.note('Open a project to choose.', 'info'),
        ui.toggle({ label: 'Work in the background while the computer is quiet', hint: 'A little at a time, only when nothing else is running. It stops the moment you start something.', value: U().backgroundOn(), onChange: x => set('background', x) }));
    }

    /* ----- 3. for whoever wants to know more, or choose ----- */
    function compareCard() {
      const off = US.ai.projectOffline(), n = numbers(), t = n ? estimateText(n) : null;
      const pros = (title, good, bad, est) => h('div.und-route', h('div.list-title', title), h('ul', good.map(g => h('li.und-pro', g)), bad.map(b => h('li.und-con', b))), est ? h('div.field-hint', est) : null);
      return drop('und-compare', 'This computer or the cloud?', [
        h('div.grid2',
          pros('On this computer', ['Nothing leaves this computer – right for client work under NDA', 'Free, and works offline', 'Finds shots by what they look or sound like'], ['Needs the models above, downloaded once', 'Uses this computer while it works – big jobs wait for a quiet moment or Overnight prep', 'Plainer descriptions than the cloud’s'], t ? t.local : null),
          pros('Cloud', ['The fullest descriptions, and the better ear for tone of voice', 'Nothing to download; this computer stays free for editing', 'Quick: minutes for most projects'], ['Stills and sound of your footage leave this computer (to Google; stills only to Anthropic)', 'Costs money beyond Google’s free allowance – and on the free allowance Google may use what’s sent', 'Needs the internet, and your own key'], t ? t.cloud : null)),
        h('div.field-hint', t ? `For this project: ${t.footage}${n.footage.at ? `, counted ${new Date(n.footage.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}.` : 'Time and cost need this project’s footage counted (a quick look through the project’s bins – nothing is analysed).'),
        h('div.row', US.ctx.project ? ui.button(counting ? 'Counting…' : t ? 'Count again' : 'Count this project’s footage', { small: true, disabled: counting, onClick: async () => { counting = true; draw(); try { await U().listProject(); } finally { counting = false; draw(); } } }) : null,
          ui.button('Measure this computer', { small: true, kind: 'ghost', title: 'A few seconds: how fast this computer listens and, when the models are here, looks', onClick: () => US.jobs.run({ title: 'Measuring this computer', tool: 'settings' }, job => U().benchmark(job)).then(draw) })),
        US.ai.mediaModel().provider !== 'none' && !off ? ui.field('Cloud model', ui.select({ options: [{ value: '', label: 'Automatic – the quick, cheap Gemini (or Claude Haiku without a Gemini key)' }].concat((US.ai.choices() || []).filter(c => c.provider === 'gemini' || c.provider === 'claude').map(c => ({ value: c.provider + ':' + c.model, label: c.label + (c.provider === 'claude' ? ' – stills only' : ' – sees and hears') }))), value: US.settings.get('understand.cloudModel', ''), onChange: x => set('cloudModel', x) })) : null
      ], 'time, cost and privacy');
    }

    /** Ask looking at a particular clip to answer a question, and “Describe the footage”: who does it, and may stills leave. */
    function clipCard() {
      const F = US.footage; if (!F) return null;
      const put = (k, x) => { US.settings.set(k, x); draw(); };
      const proj = US.ctx && US.ctx.project ? US.ctx.project.name : '', L = F.looker(), off = US.ai.projectOffline(), cloud = US.ai.choices().filter(c => c.provider === 'claude' || c.provider === 'gemini');
      const where = off ? 'local' : US.settings.get('footage.with', '') || (L.where === 'cloud' ? 'cloud' : 'local');
      return drop('footage', 'Questions about a clip', [
        h('div.field-hint', 'Ask can look at one clip to answer a question about it (“is the logo in shot?”), and Overnight prep’s “Describe the footage” writes a line or two about each clip. Both look at a few small stills, never video or sound.'),
        ui.field('Who looks', ui.segmented({ options: [{ value: 'local', label: 'This computer', title: 'Free. Nothing leaves this computer.' }, { value: 'cloud', label: 'Claude or Gemini', title: 'Small stills leave this computer – only for projects you allow it for.' }], value: where, onChange: x => put('footage.with', x) }),
          off ? `“${proj}” is set to “nothing leaves this computer”, so only a model on this computer can look.` : L.where === 'none' ? L.why : `Now: ${L.label}.${L.where === 'local' ? ' Free, and nothing leaves this computer.' : ''}`),
        where === 'cloud' && !off && proj ? ui.toggle({ label: `“${proj}”: small stills may be sent to Claude or Gemini`, hint: 'Off until you switch it on, project by project. Ask still asks you before it sends any. Settings › What was sent to AI lists every still that went.', value: US.ai.stillsOn(), onChange: x => { US.ai.setStills(x); draw(); } }) : null,
        where === 'cloud' && !off && cloud.length ? ui.field('Which one', ui.select({ options: [{ value: '', label: 'The cheapest that does it well (automatic)' }].concat(cloud.map(c => ({ value: c.id, label: c.label }))), value: US.settings.get('footage.model', ''), onChange: x => put('footage.model', x) }),
          L.where === 'cloud' && L.provider === 'claude' ? `About ${US.ai.fmtUSD(F.costFor(100, 2, L.model))} for 100 clips with ${L.label}.` : L.where === 'cloud' ? 'Within Google’s free allowance for most projects.' : '') : null,
        ui.field('Stills from a long clip', ui.select({ options: [1, 2, 3, 4].map(n => ({ value: String(n), label: n === 1 ? 'One' : `Up to ${n}` })), value: String(US.settings.get('footage.stills', 4)), onChange: x => put('footage.stills', +x) }))
      ], L.where === 'none' ? 'needs the models' : where === 'cloud' ? 'Claude or Gemini' : 'on this computer');
    }

    // what is on this computer (Ultra Studio's own models, and Ollama's or LM Studio's): asked for when the section is
    // drawn, when a model comes or goes, and with “Look again”
    let inv = M() ? M().inventoryFrom({ chosen: M().jobs() }) : { server: { running: false, app: '' }, models: [] }, asked = false;
    async function lookAgain() { try { inv = await M().inventory(); } catch (e) { /* as it was */ } asked = true; draw(); }

    function chooseCard() {
      const Mo = M(), rt = Mo.runtime, now = Mo.jobs(), P = Mo.pickers(inv, now), S = Mo.theSet();
      const job = (id, name, hint) => h('div.und-job', h('div.und-job-name', name, h('div.field-hint', hint)), h('div.und-job-pick', { dataset: { job: id } }, ui.select({ options: P[id].options, value: P[id].value, onChange: x => { Mo.setJob(id, x); draw(); } })));
      const using = m => { const us = m.from === 'Ultra Studio'; return [!us && now.text && Mo.sameId(now.text) === Mo.sameId(m.id) ? 'reading and writing' : '', now.look === m.key || (!us && /^own:/.test(now.look) && Mo.sameId(now.look.slice(4)) === Mo.sameId(m.id)) ? 'looking' : '', us && now.listen === m.id ? 'listening' : '', us && now.decide === m.id ? 'quick checks' : '', us && now.find === m.id ? 'finding shots' : '', us && now.speakers === m.id ? 'who is speaking' : ''].filter(Boolean); };
      const here = inv.models.filter(m => m.here).map(m => {
        const u = using(m), cat = m.from === 'Ultra Studio' ? Mo.get(m.id) : null;
        return h('div.list-row', { dataset: { model: m.key } },
          h('div.list-main', h('div.list-title', US.keep(m.name), cat ? null : ui.pill('from ' + m.from, 'var(--text-2)'), u.length ? ui.pill('used for ' + u.join(' and '), 'var(--ok)') : ui.pill('not used', 'var(--text-3)')),
            h('div.list-sub', [m.size, cat ? `needs ${cat.memory} of memory` : '', cat ? cat.licence : '', !cat && m.can.look === false ? 'text only' : ''].filter(Boolean).join(' · ')),
            cat && cat.retired ? h('div.list-sub', 'Still works, but the recommended models are better.') : null),
          h('div.sel-right',
            m.removable === 'us' ? ui.button('Delete', { small: true, kind: 'ghost', title: `Frees ${m.size} on this computer`, onClick: () => deleteModel(cat) })
              : m.removable === 'ollama' ? ui.button('Remove', { small: true, kind: 'ghost', title: 'Removes it from Ollama on this computer', onClick: async () => { if (!(await ui.confirm({ title: `Remove ${m.name} from Ollama?`, text: `${m.size ? 'It frees ' + m.size + '. ' : ''}It goes from Ollama itself, for every app that uses it. You can get it again in Ollama.`, ok: 'Remove', danger: true }))) return; try { await US.ai.removeLocal(m.tag); if (Mo.sameId(now.text) === Mo.sameId(m.tag)) Mo.setJob('text', ''); if (Mo.sameId(now.lookOwn) === Mo.sameId(m.tag)) US.settings.set('footage.localModel', ''); } catch (e) { ui.showError(e); } lookAgain(); } })
                : null));
      });
      const get = async m => {
        if (m.licenceNote && !(await ui.confirm({ title: `Download ${m.name}?`, text: `${m.licenceNote} (${m.licence})`, ok: 'I agree – download' }))) return;
        await US.jobs.run({ title: `Downloading ${m.name}`, tool: 'settings' }, job => Mo.download(m.id, job)); lookAgain();
      };
      const rec = m => S.items.find(x => x.model.id === m.id);
      const more = Mo.list().filter(m => !Mo.installed(m.id) && !m.retired).map(m => {
        const rt = Mo.runtimeOf(m.runtime), size = Mo.fmtSize(Mo.totalBytes(m)), extra = (!rt.installed() || Mo.tooOld(m)) && rt.supported() ? ` + ${Mo.fmtSize(rt.bytes())} helper, once` : '';
        return h('div.list-row', { dataset: { more: m.id } },
          h('div.list-main', h('div.list-title', m.name, ui.pill(rec(m) ? 'recommended' : 'optional extra', rec(m) ? 'var(--ok)' : 'var(--text-2)')),
            h('div.list-sub', m.what),
            h('div.list-sub', `Needs ${m.memory} of memory · ${m.licence} · `, h('a', { href: '#', onclick: e => { e.preventDefault(); US.app.openUrl ? US.app.openUrl(m.source) : US.host.openUrl(m.source); } }, 'where it comes from'))),
          h('div.sel-right', ui.button(`Download (${size}${extra})`, { small: true, disabled: !rt.supported(), title: rt.supported() ? `From ${new URL(m.files[0].url).hostname}, checked before it’s used` : 'The program that runs it isn’t available for this kind of computer', onClick: () => get(m) })));
      });
      const p = Mo.pendingUpdates(), chk = US.settings.get('understand.updateCheck', null);
      return drop('und-choose', 'Choose the models yourself', [
        h('div.field-hint', 'You don’t need anything here: the recommended models are chosen for you. Change one if you’d like to try another, or use a model you already have in Ollama or LM Studio.'),
        S.here && !S.used ? h('div.row', h('span.field-hint.grow', 'You’ve changed what was recommended.'), ui.button('Back to the recommended models', { small: true, onClick: () => { Mo.useSet(); lookAgain(); } })) : null,
        h('div.und-jobs',
          job('look', 'Seeing', 'What’s in each shot.'),
          job('decide', 'Quick checks', 'Usable or not; laughing, clapping, crying.'),
          job('find', 'Finding shots', 'Matching what you type to pictures and sound.'),
          job('speakers', 'Who is speaking', 'Telling voices apart in an interview.'),
          job('listen', 'Listening', 'Music, silence, wind and noise are built in. Another model only adds a plainer, slower opinion.')),
        h('div.field-hint', 'The model that writes (Story, Ask, Producer) is a different choice: ', h('a', { href: '#', onclick: e => { e.preventDefault(); openAI(); } }, 'AI (optional)'), '.'),
        h('div.field-label', 'On this computer now'),
        here.length ? h('div.list.und-here', here) : h('div.field-hint', 'No models yet.'),
        h('div.row', h('span.field-hint.grow', inv.server.running ? `${inv.server.app} is running, so its models are listed too.` : asked ? 'Ollama or LM Studio isn’t running. Start it and press Look again to list its models.' : 'Looking for Ollama or LM Studio…'), ui.button('Look again', { small: true, kind: 'ghost', onClick: lookAgain })),
        more.length ? h('div.field-label', 'Download one at a time') : null,
        more.length ? h('div.list.und-more', more) : null,
        h('div.field-label', 'Housekeeping'),
        ui.toggle({ label: 'Let big jobs run in the background too', hint: 'Off: more than about 20 minutes’ worth of looking waits for Overnight prep, or for you to press Run now. On: it works through it in quiet moments.', value: US.settings.get('understand.heavyInBackground', false) === true, onChange: x => set('heavyInBackground', x) }),
        US.macSenses && US.macSenses.supported() ? ui.toggle({ label: 'Use this Mac’s own hearing and face finding', hint: 'macOS can already tell laughter, clapping, crying, music and singing, and see faces. Nothing to download; nothing leaves this computer.', value: US.macSenses.on(), onChange: x => { set('macSenses', x); if (!x) US.macSenses.stop(); } }) : null,
        ui.toggle({ label: 'Update models automatically', hint: 'Off: you’re told here when a newer one is available. On: new versions of the models you have are downloaded when the computer is quiet and plugged in.', value: Mo.autoUpdate(), onChange: x => set('autoUpdate', x) }),
        p.length ? ui.note(`Updates available: ${p.map(u => `${u.name} (${Mo.fmtSize(u.bytes)})`).join(', ')}.`, 'info') : null,
        h('div.field-hint', chk ? `Last checked ${new Date(chk.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${chk.ok ? (p.length ? '' : ' – up to date') : ' – couldn’t be reached'}.` : 'Not checked yet. Checking reads a short list from Ultra Studio’s page on GitHub; nothing about you is sent.'),
        h('div.row', p.length ? ui.button(`Download ${US.plural(p.length, 'update')}`, { small: true, kind: 'primary', onClick: () => US.jobs.run({ title: 'Updating the models', tool: 'settings' }, job => Mo.applyUpdates(job)).then(draw) }) : null,
          ui.button('Check for updates', { small: true, onClick: async () => { const r = await Mo.checkUpdates(); if (!r.checked) ui.toast({ type: 'warn', title: 'Couldn’t check for model updates', text: 'Check the internet connection and try again.', detail: r.why }); draw(); } })),
        h('div.field-hint', `Kept in: ${US.fsx.pretty(Mo.dir())}${rt.installed() ? ` · helper ${rt.info().version}` : ''}`),
        h('div.row', ui.button(US.fsx.isWin ? 'Open folder' : 'Show in Finder', { small: true, kind: 'ghost', onClick: () => (US.app.reveal ? US.app.reveal(Mo.dir()) : require('child_process').exec((US.fsx.isWin ? 'explorer "' : 'open "') + Mo.dir() + '"')) }),
          ui.button('Move…', { small: true, kind: 'ghost', title: 'Keep the models on another disk', onClick: async () => { const d = await ui.promptText({ title: 'Folder for the models', label: 'A folder on a disk with room (models already downloaded stay where they are – move them by hand or download again)', value: Mo.dir() }); if (d && require('fs').existsSync(d)) set('modelsDir', d); else if (d) ui.toast({ type: 'warn', title: 'That folder doesn’t exist', text: d }); } }))
      ], 'optional');
    }

    function draw() {
      box.querySelectorAll('.und-drops > [data-section]').forEach(d => { open[d.dataset.section] = !d.firstElementChild.classList.contains('closed'); });
      US.clear(box);
      if (!U() || !M()) { box.append(ui.note('Seeing and hearing isn’t available in this copy.', 'warn')); return; }
      US.append(box, [
        h('div.field-hint', 'Ultra Studio can look at your footage and listen to it, so you can search it in plain words, sort good shots from bad, and find where people laugh or clap. It happens on this computer with small free AI models. It’s separate from “AI (optional)” above, which does the writing and thinking.'),
        setCard(), projectCard(), h('div.und-block.und-drops', compareCard(), clipCard(), chooseCard())]);
    }
    draw();
    if (M()) lookAgain();
    US.bus.on('context', () => { if (box.isConnected !== false) draw(); });
    US.bus.on('settings', k => { if (box.isConnected && (k === 'ai.localModel' || k === 'ai.localUrl')) (k === 'ai.localUrl' ? lookAgain : draw)(); });
    // Settings puts it in its own closed dropdown, in a [data-section="understand"] box (US.tools.open('settings', {section: 'understand'}))
    return box;
  }

  /* automatic updates: checked once a day at most, taken only when the editor asked for that, the computer is quiet and plugged in */
  async function autoUpdateTick() {
    const Mo = M(); if (!Mo || !Mo.autoUpdate() || US.jobs.current) return;
    const chk = US.settings.get('understand.updateCheck', null);
    if (!chk || Date.now() - chk.at > 86400e3) await Mo.checkUpdates();
    if (!Mo.pendingUpdates().length || !U().calm().ok) return;
    let plugged = true; try { if (navigator.getBattery) plugged = (await navigator.getBattery()).charging; } catch (e) { plugged = true; }
    if (plugged) await US.jobs.run({ title: 'Updating the models', tool: 'settings' }, job => Mo.applyUpdates(job));
  }
  US.bus.on('ready', () => { const t = setInterval(() => autoUpdateTick().catch(() => {}), 30 * 60000); if (t.unref) t.unref(); });

  /** One job's picker for another screen: fills itself from what is on this computer, and sets the same setting. */
  function jobPicker(job, { onChange } = {}) {
    const Mo = M(), first = Mo.pickers(Mo.inventoryFrom({ chosen: Mo.jobs() }))[job];
    const sel = ui.select({ options: first.options, value: first.value, onChange: x => { Mo.setJob(job, x); if (onChange) onChange(x); } });
    sel.refresh = async () => { let inv; try { inv = await Mo.inventory(); } catch (e) { return null; } const P = Mo.pickers(inv)[job]; sel.setOptions(P.options, P.value); return inv; };
    sel.refresh();
    const off = US.bus.on('models', () => { if (sel.isConnected === false) return; const P = Mo.pickers(Mo.inventoryFrom({ chosen: Mo.jobs() }))[job]; if (P.value !== sel.value) sel.refresh(); });
    sel.dispose = off;
    return sel;
  }

  US.understandUI = { jobPicker, chip, confirmCloud, numbers, estimateText, runNow, addToOvernight, create, autoUpdateTick };
  US.settingsSections.register({ id: 'understand', title: 'Vision & listening models', order: 35, create });

  /** The cloud is never used without the estimate and a yes, whoever asks. Nobody there to ask (overnight): it doesn't run. */
  async function yesToCloud(job) {
    if (U().route() !== 'cloud') return;
    if (job && job.alone) throw new US.UserError('BAD_INPUT', { title: 'Sending footage to the cloud needs your yes, so this step didn’t run.', action: 'Choose “Look at and listen to the footage” in Overnight itself: it asks before you leave.' });
    if (!(await confirmCloud())) throw new US.UserError('CANCELLED');
  }
  /* Ask, recipes and the offline parser: “look at and listen to my footage” */
  US.actions.register({
    id: 'understand.run', tool: 'settings', title: 'Look at and listen to the footage', changes: false, cloudNow: () => U().route() === 'cloud',
    describe: 'Builds the footage understanding for every clip not yet done: what each shot shows over time, reactions and gestures, and what can be heard (music, applause, laughter, wind, a raised voice). On this computer or – only when chosen for this project in Settings › Vision & listening models – in the cloud.',
    examples: ['look at and listen to my footage', 'understand the footage'],
    match: t => (/\b(understand|listen to|watch|look at and listen)\b.*\b(footage|clips|rushes|project)\b/i.test(t) && !/\binterview/i.test(t) ? { _score: 2.4 } : null),
    run: async (p, job) => { if (U().route() === 'cloud' && !US.ai.mediaOn()) throw new US.UserError('AI_FAILED', { title: 'The cloud isn’t switched on for this project.', action: 'Settings › Vision & listening models.' }); await yesToCloud(job); return U().runAll(job, { heavy: true }); }
  });
  US.actions.register({
    id: 'understand.search', tool: 'settings', title: 'Find moments by what’s seen or heard', changes: false,
    describe: 'Searches the footage understanding (shot descriptions, reactions, gestures, sounds) and – when the model for finding shots is here – the pictures and sound themselves, and lists the matching moments with clip and time. “Looks like” marks a moment found by its picture, not by a description: a likeness, not a certainty.',
    params: { query: { type: 'string', default: '', desc: 'What to look for, in plain words: “people laughing”, “the market at dusk”' } },
    examples: ['find shots where people are laughing', 'where is the applause'],
    match: () => null,
    run: async (p, job) => { const r = await U().search(p.query, { limit: 30, job, onWords: w => { if (US.find && US.find.on() && job && job.set) job.set({ who: 'computer', msg: `${US.plural(w.length, 'moment')} found by words – now looking for shots like it` }); } }); return { summary: r.length ? `${US.plural(r.length, 'moment')} found:\n` + r.map(x => `${x.name} ${US.fmtDur(x.start)}–${US.fmtDur(x.end)}\t${x.text}`).join('\n') : 'Nothing seen or heard matches that (clips not yet looked at can’t be found this way).' + (r.meaning === 'nothing' ? ' Nothing close in the pictures or sound either.' : r.meaning === 'late' ? ' The model that finds shots was still starting: ask again in a moment.' : ''), results: r }; }
  });
})();
