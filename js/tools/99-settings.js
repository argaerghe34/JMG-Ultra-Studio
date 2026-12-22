/* JMG Ultra Studio – Settings (opened from the gear in the header). */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui, path = require('path');

  const HIDDEN_NAMES = 'Colour, Cameras, B-roll, Sound Check, Memory Box and Song Splitter';
  // a click on About: one of these (written for Ultra Studio, never fetched from anywhere)
  const JOKES = [
    'Final_v2_FINAL_actually-final_USE-THIS-ONE.mp4 – a love story.',
    'How many editors does it take to change a light bulb? None – they’ll fix it in the grade.',
    'How many clients does it take to change a light bulb? Could we see it in blue? And as a candle?',
    'How many producers does it take to change a light bulb? Does it have to be a bulb? What’s the budget?',
    '“It’s just a quick change” – the five most expensive words in post-production.',
    '“We’ll fix it in post.” Post would like a word.',
    'An editor walks into a bar. Then walks into the bar again, from a slightly better angle.',
    'A jump cut walks into a. Sits down. Leaves.',
    'An L-cut walks into a bar. You can still hear the car park.',
    'A J-cut walks into a bar. You heard it coming.',
    'My therapist asked how I handle conflict. I said: cut to the listener nodding.',
    'The interviewee said “to cut a long story short”. Reader, they did not. I did.',
    'I have 40 hours of footage and three usable minutes. The client’s favourite line is in neither.',
    '“I won’t need lighting, we’ll use the window.” – a man filmed entirely by one passing cloud.',
    'The sound recordist said “hold for the plane”. We have now been holding since 2019.',
    'Room tone: thirty seconds in which everyone on set discovers they have a stomach.',
    'A boom operator never drops the ball. Only the boom. Into shot. In the best take.',
    'The client loved the temp music. The temp music costs £80,000.',
    '“Can it be more dynamic, but also calmer?” – notes, page one of eleven.',
    '“No notes!” said the client. There were nine emails by lunch.',
    'The feedback was “make it pop”. I have added a balloon. We are awaiting sign-off.',
    'Everyone loved the cut. So naturally there’s a meeting about it.',
    'Picture lock is when everyone agrees to stop changing things, one at a time, forever.',
    'The deadline is fixed. The footage arrives “tomorrow”. It’s been tomorrow since Tuesday.',
    'My render said two minutes remaining. That was a different version of me.',
    'Rendering: the only job where staring at a bar is considered working.',
    'I backed up everything in three places. All three are the same desk.',
    'There are two kinds of editor: those who back up, and those who are about to.',
    'An offline clip isn’t lost. It’s on a drive called “Untitled”, inside a drawer, inside a former colleague.',
    'My bins are perfectly organised. There’s one, and it’s called “New Bin 47”.',
    'Track names: V1, V2, V3, V4 DO NOT TOUCH, V5 (touched).',
    'I nested a sequence in a sequence in a sequence. I can hear Hans Zimmer.',
    'I turned off snapping by accident and spent an hour believing in ghosts.',
    'One frame. The gap was one frame. It was on the client’s big screen, obviously.',
    'Undo is the only time machine that works, and I’ve only ever used it to go back four seconds.',
    'An editor’s signature dish: whatever was next to the keyboard at 2 a.m.',
    'I don’t have favourite interviewees. I have ones who finish their sentences.',
    '“Sorry, can I say that again?” – the four seconds before every great line, and every terrible one.',
    'He said “um” 214 times. I removed 213. He says he sounds different, but he can’t say why.',
    'The B-roll of hands is fine. We have hands. We have eleven minutes of hands. Whose hands are these?',
    'Slow motion: because the shot was only one second long and the song wasn’t.',
    'The drone shot isn’t in the story. The drone shot was hired for the day. The drone shot is in the film.',
    'I added a lens flare. My licence has been revoked.',
    'Colour grading is making it teal and orange, then spending a week making it look as if you didn’t.',
    'The vertical version is easy. You just decide which of the two people matters.',
    'Sound is half the picture, said the picture department, giving it four minutes.',
    'Every documentary has a moment of truth. It was said just after someone switched the camera off.',
    'The film is about family, loss and hope. The folder is called “thing for Dave”.',
    'A film is never finished, only exported at 23:58.',
    'Good editing is invisible. Please mention that when you ask what I’ve been doing all week.'
  ];

  // Search (⌘K): the sidebar's settings
  if (US.search) US.search.add(() => [{ kind: 'setting', id: 'setting:sidebar', title: 'Sidebar: your order and starred tabs', detail: 'Settings › Sidebar', icon: 'gear', words: 'rail sidebar order reorder favourite favorite star pin tabs', run: () => US.tools.open('settings', { section: 'sidebar' }) }]);

  US.tools.register({
    id: 'settings', name: 'Settings', icon: 'gear', hidden: true, order: 999,
    create() {
      const v = ui.toolView({ icon: 'gear', title: 'Settings', blurb: 'Updates, optional AI, the sidebar, notifications and where files are kept.' });

      /* AI */
      const provider = ui.segmented({
        options: [{ value: 'auto', label: 'Automatic' }, { value: 'claude', label: 'Claude' }, { value: 'gemini', label: 'Gemini' }, { value: 'local', label: 'On this computer', title: 'A model running on this computer (Ollama or LM Studio) – not even text leaves' }, { value: 'off', label: 'Off' }],
        value: US.settings.get('aiProvider', 'auto'), onChange: val => { US.settings.set('aiProvider', val); status(); }
      });
      const aiStatus = h('div.field-hint');
      function keyField(name, label, hint, which) {
        const input = ui.input({ type: 'password', placeholder: US.secrets.get(name) ? '•••••••• saved on this computer' : 'Paste key here' });
        // an empty box never deletes the saved key (that's what Remove is for)
        const save = ui.button('Save', { small: true, onClick: () => { if (!input.value.trim()) { ui.toast({ type: 'info', title: US.secrets.get(name) ? 'Your key is already saved – paste a new one to replace it.' : 'Paste a key first.', timeout: 3000 }); return; } US.secrets.set(name, input.value.trim()); input.value = ''; input.placeholder = US.secrets.get(name) ? '•••••••• saved on this computer' : 'Paste key here'; ui.toast({ type: 'ok', title: 'Key saved on this computer', timeout: 2000 }); status(); } });
        const test = ui.button('Test', { small: true, onClick: async () => {
          await US.jobs.run({ title: `Testing your ${label} key`, tool: 'settings', who: 'AI' }, async () => { await US.ai.test(which); ui.toast({ type: 'ok', title: `${label} key works` }); return { summary: 'works' }; });
        } });
        const remove = ui.button('Remove', { small: true, kind: 'ghost', onClick: () => { US.secrets.set(name, ''); input.placeholder = 'Paste key here'; status(); } });
        return ui.field(label, h('div.row', h('div.grow', input), save, test, remove), hint);
      }
      function status() {
        const p = US.ai.provider(), off = US.ai.projectOffline();
        aiStatus.textContent = (off ? `This project is set to keep everything on this computer – ${p === 'local' ? `${US.ai.label()} is used for it.` : 'no AI is used for it (choose a local model below to use one).'} ` : '') + (p === 'none' ? (off ? '' : 'AI is off. Every tool still works; the Assistant uses its built-in commands.') : off ? '' : `Using ${US.ai.label()} for AI requests.${p === 'gemini' ? ' Free within Google’s daily allowance (see the Gemini model below for what that means).' : p === 'local' ? ' Nothing leaves this computer – not even text.' : ''}`);
        drawGemini();
        renderSpend();
      }

      /* on this computer: a local model, and the per-project "nothing leaves" switch */
      /* Footage: may stills leave, who looks, and the optional models for this computer (never downloaded by default) */
      function footageField() {
        const F = US.footage; if (!F) return null;
        const box = h('div'), proj = US.ctx && US.ctx.project ? US.ctx.project.name : '';
        const set = (k, x) => { US.settings.set(k, x); draw(); };
        async function draw() {
          US.clear(box);
          const L = F.looker(), off = US.ai.projectOffline(), cloud = US.ai.choices().filter(c => c.provider === 'claude' || c.provider === 'gemini');
          const withSeg = ui.segmented({ options: [{ value: 'cloud', label: 'Claude or Gemini', title: 'Best descriptions. Small stills leave this computer – only for projects you switch it on for.' }, { value: 'local', label: 'A model on this computer', title: 'Nothing leaves this computer. Needs a model that can look – Settings › Vision & listening models.' }], value: off ? 'local' : US.settings.get('footage.with', 'cloud'), onChange: x => set('footage.with', x) });
          US.append(box, [
            h('div.field-hint', 'Ultra Studio can look at your footage so Ask can find shots by what’s in them (“the drone shots over water”) and answer questions about a clip. It looks at a few small stills of each clip – 512 pixels wide, one for a short clip, up to four for a long one – and keeps a description in words. Never video, never sound. Each clip is described once.'),
            ui.field('Who looks at the stills', withSeg, off ? `“${proj}” is set to “nothing leaves this computer”, so only a model on this computer can look.` : L.where === 'none' ? L.why : `Now: ${L.label}.`),
            !off && proj ? ui.toggle({ label: `“${proj}”: small stills may be sent to Claude or Gemini`, hint: 'Off until you switch it on, project by project. Ask still shows a card before it sends stills for a question. What was sent to AI lists every still that went (which clip and time) – the pictures themselves aren’t kept there.', value: US.ai.stillsOn(), onChange: x => { US.ai.setStills(x); draw(); } }) : null,
            !off && cloud.length ? ui.field('With', ui.select({ options: [{ value: '', label: 'The cheapest that does it well (automatic)' }].concat(cloud.map(c => ({ value: c.id, label: c.label }))), value: US.settings.get('footage.model', ''), onChange: x => set('footage.model', x) }),
              L.where === 'cloud' && L.provider === 'claude' ? `About ${US.ai.fmtUSD(F.costFor(100, 2, L.model))} for 100 clips with ${L.label} (stills in, a few lines out).` : L.where === 'cloud' ? 'Within Google’s free allowance for most projects.' : '') : null,
            ui.field('Stills from a long clip', ui.select({ options: [1, 2, 3, 4].map(n => ({ value: String(n), label: n === 1 ? 'One' : `Up to ${n}` })), value: String(US.settings.get('footage.stills', 4)), onChange: x => set('footage.stills', +x) }), 'More stills describe a long clip better and cost a little more.'),
            h('div.row', h('span.field-hint.grow', 'The model that looks on this computer – Ultra Studio’s own, or yours from Ollama or LM Studio – is chosen in one place, with every other model on this computer.'),
              ui.button('Choose the model that looks: Models on this computer', { small: true, onClick: () => US.tools.open('settings', { section: 'understand' }) }))]);
        }
        draw();
        const wrap = h('div', ui.section('Footage – what the AI may see', [box], { open: false }));
        wrap.dataset.section = 'footage';
        return wrap;
      }
      function localField() {
        const url = ui.input({ value: US.settings.get('ai.localUrl', US.ai.LOCAL_URL), placeholder: US.ai.LOCAL_URL, onInput: x => US.settings.set('ai.localUrl', x.trim()) });
        // the same picker as “Reading and writing” in Vision & listening models (one setting, each model listed once);
        // without that part of the app, the plain list as before
        const UI = US.understandUI && US.understandUI.jobPicker && US.models ? US.understandUI : null;
        const modelSel = UI ? UI.jobPicker('text', { onChange: () => status() }) : ui.select({ options: [{ value: US.settings.get('ai.localModel', ''), label: US.settings.get('ai.localModel', '') || 'Press Find models…' }], value: US.settings.get('ai.localModel', ''), onChange: x => { US.settings.set('ai.localModel', x); status(); } });
        const find = ui.button('Find models', { small: true, kind: 'ghost', onClick: async () => {
          const ms = Array.from(new Map((await US.ai.localModels()).map(m => [String(m).toLowerCase().replace(/:latest$/, ''), m])).values());   // each model once
          if (!ms.length) { ui.toast({ type: 'warn', title: 'No local AI found', text: 'Start Ollama (ollama.com) or LM Studio with a model, then try again.', timeout: 6000 }); return; }
          if (UI) { await modelSel.refresh(); if (!US.settings.get('ai.localModel', '')) { US.models.setJob('text', ms[0]); await modelSel.refresh(); } }
          else { modelSel.setOptions(ms.map(m => ({ value: m, label: m })), ms.includes(US.settings.get('ai.localModel', '')) ? US.settings.get('ai.localModel', '') : ms[0]); US.settings.set('ai.localModel', modelSel.get()); }
          status();
        } });
        const test = ui.button('Test', { small: true, onClick: () => US.jobs.run({ title: 'Testing the local AI', tool: 'settings', who: 'AI' }, async () => { await US.ai.test('local'); ui.toast({ type: 'ok', title: 'The local AI answers' }); return { summary: 'works' }; }) });
        const proj = US.ctx && US.ctx.project ? US.ctx.project.name : '';
        const offline = proj ? ui.toggle({ label: `“${proj}”: nothing leaves this computer`, hint: 'For NDA or broadcast work: this project uses only the model on this computer (or no AI) – never Claude or Gemini, whatever is chosen above.', value: US.ai.projectOffline(), onChange: x => { US.ai.setProjectOffline(x); status(); } }) : null;
        return ui.section('On this computer (offline)', [
          h('div.field-hint', 'A model running on this computer – Ollama (ollama.com) or LM Studio – so not even text leaves. Small models are fast but clearly weaker at story work: themes, narratives and edits come out simpler. Try an 8B model or larger.'),
          ui.field('Address', url, 'Ollama: http://localhost:11434 · LM Studio: http://localhost:1234 – it must be this computer.'),
          ui.field('Model for reading and writing', h('div.row', h('div.grow', modelSel), find, test), 'This is the model for story work and Ask. The models that look at footage and listen are chosen in Settings › Vision & listening models › Models on this computer – every model on this computer is listed there once, with what it’s used for.'),
          offline
        ], { open: US.settings.get('aiProvider', 'auto') === 'local' || US.ai.projectOffline() });
      }

      /* Gemini model: Google's newest Flash by default – named, so you know which one */
      const gemSel = ui.select({ options: [], onChange: x => { US.settings.set('geminiModel', x); status(); } });
      let gemList = null;
      function drawGemini() {
        const cur = US.settings.get('geminiModel', US.ai.GEMINI_DEFAULT), lite = US.ai.geminiName(US.settings.get('geminiFastModel', US.ai.GEMINI_FAST_DEFAULT));
        const latest = US.ai.geminiName(US.ai.GEMINI_DEFAULT);
        const opts = [{ value: US.ai.GEMINI_DEFAULT, label: `Google’s newest Flash${/latest/.test(latest) ? '' : ` – now ${latest}`}` }].concat((gemList || []).map(id => ({ value: id, label: US.ai.geminiName(id) })));
        if (!opts.some(o => o.value === cur)) opts.push({ value: cur, label: US.ai.geminiName(cur) });
        gemSel.setOptions(opts, cur);
        gemHint.textContent = `Story and the Assistant use ${US.ai.geminiName(cur)}; quick requests (the Assistant’s plans) use ${lite}.`;
      }
      const gemHint = h('span');
      const gemCheck = ui.button('Check models', { small: true, kind: 'ghost', title: 'Ask Google which Gemini models your key can use', onClick: async () => { gemList = await US.ai.geminiModels(); drawGemini(); ui.toast({ type: gemList.length ? 'ok' : 'warn', title: gemList.length ? `${gemList.length} Gemini models available` : 'Couldn’t list the models', text: gemList.length ? `Newest: ${US.ai.geminiName(gemList[0])}` : 'Check the Gemini key and the internet connection.', timeout: 4000 }); } });

      /* Claude model + cost controls */
      const M = US.ai.MODELS;
      const modelSel = ui.select({ options: Object.keys(M).map(k => ({ value: k, label: `${M[k].name.replace('Claude ', '')} – ${M[k].short}` })), value: US.ai.claudeModel(), onChange: v => { US.settings.set('claudeModel', v); status(); } });
      // changed from the top bar's AI menu while Settings is open
      US.bus.on('settings', (k, val) => { if (k === 'claudeModel') modelSel.set(US.ai.claudeModel()); else if (k === 'aiProvider') { provider.set(val); status(); } });
      const askSel = ui.select({ options: [{ value: '0.10', label: 'over 10¢' }, { value: '0.25', label: 'over 25¢' }, { value: '0.50', label: 'over 50¢' }, { value: '1', label: 'over $1' }, { value: '0', label: 'never ask' }], value: String(US.settings.get('aiConfirmAbove', 0.25)), onChange: v => US.settings.set('aiConfirmAbove', +v) });
      const capInput = ui.input({ type: 'number', value: US.settings.get('aiMonthlyCap', 0) || '', placeholder: 'No limit', onInput: v => US.settings.set('aiMonthlyCap', Math.max(0, +v || 0)) });
      const spendBox = h('div');
      function renderSpend() {
        const m = US.ai.spending();
        US.clear(spendBox);
        spendBox.appendChild(ui.stats(ui.stat(m.cost ? `$${m.cost.toFixed(2)}` : '$0', US.ai.geminiBilled && US.ai.geminiBilled() ? 'AI this month' : 'Claude this month'), ui.stat(m.calls, 'AI requests'), ui.stat(((m.tokensIn + m.tokensOut) / 1000).toFixed(0) + 'k', 'tokens')));
        const rows = Object.entries(m.byFeature || {}).sort((a, b) => b[1].cost - a[1].cost || b[1].calls - a[1].calls).slice(0, 8)
          .map(([name, f]) => ({ title: name, right: `${f.calls} × · ${f.cost ? '$' + f.cost.toFixed(2) : 'free'}` }));
        if (rows.length) spendBox.appendChild(ui.list(rows));
        renderKeys();
      }
      /** Gemini: free within Google's allowance, with what it would cost at the paid rate (a billed key: what it cost). */
      const geminiMoney = K => (K.cost > 0 ? `$${K.cost.toFixed(2)} (billed key)` : `no charge within Google’s free allowance${K.paid > 0.004 ? ` – about $${K.paid.toFixed(2)} at the paid rate` : ''}`);
      /* usage per API key: each key by when it was added (and the name you give it), its last 4 characters, what it used */
      const keysBox = h('div.settings-keys');
      const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const kTok = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1000) + 'k');
      function renderKeys() {
        US.clear(keysBox);
        let u; try { u = US.ai.keyUsage(); } catch (e) { return; }
        const PROV = { claude: 'Claude', gemini: 'Gemini' };
        const rows = u.keys.map(K => {
          const label = K.name || `${PROV[K.provider]} key ${K.added ? 'added ' + when(K.added) : `in use before ${when(u.before.since || K.first || Date.now())}`}`;
          const money = K.provider === 'gemini' ? geminiMoney(K) : `$${K.cost.toFixed(2)}`;
          return h('div.list-row',
            h('span.swatch', { style: { background: K.current ? 'var(--ok)' : 'var(--text-3)' }, title: K.current ? 'The key in use now' : 'Not in use now' }),
            h('div.list-main', h('div.list-title', label, K.current ? ui.pill('in use', 'var(--ok)') : null),
              h('div.list-sub', `${PROV[K.provider]} · …${K.last4}${K.name && K.added ? ` · added ${when(K.added)}` : ''} · ${US.plural(K.calls, 'request')} · ${kTok(K.tokensIn + K.tokensOut)} tokens · ${money}${K.last ? ` · last used ${when(K.last)}` : ' · not used yet'}`),
              K.thisMonth.calls ? h('div.list-sub', `This month: ${US.plural(K.thisMonth.calls, 'request')} · ${kTok(K.thisMonth.tokensIn + K.thisMonth.tokensOut)} tokens · ${K.provider === 'gemini' ? geminiMoney(K.thisMonth) : `$${K.thisMonth.cost.toFixed(2)}`}`) : null),
            ui.button(K.name ? 'Rename' : 'Name it', { small: true, kind: 'ghost', title: 'Claude and Google don’t tell apps the name you gave a key – type it here', onClick: async () => { const nm = await ui.promptText({ title: 'Name this key', label: `${PROV[K.provider]} key …${K.last4}`, value: K.name, ok: 'Save' }); if (nm != null) { US.ai.nameKey(K.id, nm); renderKeys(); } } }));
        });
        const b = u.before, old = [];
        if (b.claude.calls) old.push(`Claude ${US.plural(b.claude.calls, 'request')} · $${b.claude.cost.toFixed(2)}`);
        if (b.gemini.calls) old.push(`Gemini ${US.plural(b.gemini.calls, 'request')} · no charge`);
        US.append(keysBox, [h('div.field-label', 'By API key'),
          rows.length ? h('div.list', rows) : h('div.field-hint', 'No keys yet.'),
          old.length ? h('div.field-hint', `Before keys were tracked separately${b.since ? ` (until ${when(b.since)})` : ''}: ${old.join(' · ')} – which key isn’t known.`) : null,
          h('div.field-hint', 'Keys are told apart by a fingerprint and their last 4 characters – the keys themselves stay in this computer’s key store. Claude and Google don’t share a key’s name with apps, so give it one here.')]);
      }
      US.bus.on('ai-usage', renderSpend);
      status();

      const notify = ui.toggle({ label: 'Desktop notification when a long job finishes', value: US.settings.get('notifyDesktop', true), onChange: x => US.settings.set('notifyDesktop', x) });
      const sound = ui.toggle({ label: 'Play a sound with it', value: US.settings.get('notifySound', true), onChange: x => US.settings.set('notifySound', x) });

      const openFolder = p => require('child_process').exec((US.fsx.isWin ? 'explorer "' : 'open "') + p + '"');
      // AI: the choice and what's in use stay in view; keys, models, this computer, footage, cost and “without AI”
      // each open from their own line (the user's notes, 19 Nov 2026: far less scrolling, nothing removed)
      const hasKey = !!(US.secrets.get('anthropicKey') || US.secrets.get('geminiKey'));
      const sec = (id, title, kids, opts) => h('div', { dataset: { section: id } }, ui.section(title, kids, Object.assign({ open: false }, opts)));
      const aiCard = ui.card(h('div.card-title', 'AI (optional)'),
        h('div.muted', 'Story (themes, moments, best lines, the wiki, translation), Ask, Producer, Name the speakers, Episode text and Overnight prep use AI when it’s set up; each says so, and shows the cost first when it’s more than your limit below. Text (your request, or transcript lines) is sent, straight to the provider you choose. Your footage stays on this computer unless you allow it for a project: a few small stills (Footage, below), or stills and sound to a cloud model (Vision & listening models), or the sound of your interviews for Story’s Listen to delivery (its own choice, below). A project set to “nothing leaves this computer” sends nothing.'),
        provider, aiStatus,
        sec('ai-keys', 'API keys', [
          keyField('anthropicKey', 'Claude API key', 'From console.anthropic.com › API keys. Pay-as-you-go; typical requests cost a fraction of a penny.', 'claude'),
          keyField('geminiKey', 'Google Gemini API key', 'From aistudio.google.com › Get API key. Has a free daily allowance.', 'gemini')
        ], { open: !hasKey, hint: hasKey ? 'saved on this computer' : 'none yet' }),
        sec('ai-models', 'Models', [
          ui.field('Claude model', modelSel, 'Opus gives the best story judgement. Sonnet costs about half; Haiku a fortieth but is noticeably weaker at story work. 5.6 costs the same as 5.5. Ask can use a different model for each chat.'),
          ui.field('Gemini model', h('div.row', h('div.grow', gemSel), gemCheck), h('span', gemHint, ' Free tier: Google may use what you send to improve its products, and people there may read it – so not for interviews you’ve promised to keep private. Its daily limits are low (check aistudio.google.com › Rate limits). With billing switched on in Google AI Studio, Google doesn’t use it, and 3.8 Flash costs $0.75 / $3.75 per million tokens in / out until 31 Dec 2026, then $1.50 / $7.50.')),
          ui.toggle({ label: 'Read the interviews once and share them (Claude)', hint: 'Every Story AI feature and Ask start from the same copy of your transcripts, which Claude keeps for an hour – after the first request each reads them at a twentieth of the price. Off: each feature sends its own selection of lines (the “How much the AI reads” sliders).', value: US.settings.get('ai.shareTranscripts', true) !== false, onChange: x => US.settings.set('ai.shareTranscripts', x) })
        ], { hint: 'Claude, Gemini, shared transcripts' }),
        localField(),
        footageField(),
        sec('ai-cost', 'Cost', [
          spendBox, keysBox,
          h('div.grid2', ui.field('Ask before a request costing', askSel), ui.field('Monthly limit (US$)', capInput, 'Ultra Studio stops before going over it. Also set a limit at console.anthropic.com.')),
          ui.toggle({ label: 'My Gemini key is billed', hint: 'With billing switched on in Google AI Studio, Gemini is counted at Google’s paid rate – here and against the monthly limit. Off: counted as free (within Google’s allowance).', value: US.settings.get('ai.geminiBilled', false) === true, onChange: x => { US.settings.set('ai.geminiBilled', !!x); renderSpend(); } }),
          h('div.field-hint', 'Measured on a 54-interview project with Opus: Find themes ≈ 32¢, Find more ≈ 14¢, a narrative cut ≈ 28¢, Moments ≈ 31¢, an Assistant request 2–5¢ – about $5 for a whole documentary. Asking again soon after costs less. Gemini is free within its daily allowance.')
        ], { hint: 'spending, keys, limits' }));
      aiCard.dataset.section = 'ai';
      // sections other files add (US.settingsSections.register, js/core/app.js): each a closed dropdown under AI
      const extraBox = h('div.settings-extra');
      function drawExtra() {
        US.clear(extraBox);
        for (const x of US.settingsSections.list()) {
          let el;
          try { el = x.create(); } catch (e) { US.log('error', `Settings › ${x.title} couldn’t be shown`, e.stack, 'settings'); el = ui.note('This part of Settings couldn’t be shown. The activity log (☰) has the details.', 'warn'); }
          extraBox.appendChild(h('div', { dataset: { section: x.id } }, ui.card(ui.section(x.title, [el], { open: false }))));
        }
      }
      drawExtra();
      US.bus.on('settings-sections', US.debounce(drawExtra, 50));
      US.append(v.body, [
        updatesCard(),
        US.quickstart ? US.quickstart.card() : null,   // Quick start, near the top (js/tools/03-quickstart.js)
        aiCard,
        extraBox,
        sentCard(),
        tourCard(),
        sidebarCard(),
        layoutCard(),
        ui.card(h('div.card-title', 'Notifications'), notify, sound),
        US.app.is('resolve') ? ui.card(h('div.card-title', 'Listening to sound'),
          ui.toggle({ label: 'Read sound straight from the media files', value: US.settings.get('audio.fromFiles', true) !== false, onChange: x => US.settings.set('audio.fromFiles', !!x), hint: 'When a tool needs to hear a clip or timeline – Tell the voices apart, Silence Cut, Beat Cut, Song Splitter, Podcast – Ultra Studio reads the sound from the media files on this computer (with ffmpeg when it’s installed), laid out as the timeline plays them, and Resolve stays free to edit in. Nested timelines, compound or generated clips and files it can’t read are rendered by Resolve instead. Off: Resolve renders it each time, and is busy until it’s done.' }))
        : ui.card(h('div.card-title', 'Listening to sound'),
          ui.toggle({ label: 'Render sound in the background (Media Encoder)', value: US.settings.get('audio.background', true) !== false, onChange: x => US.settings.set('audio.background', !!x), hint: 'When a tool needs to hear a clip or sequence that isn’t a plain WAV – Tell the voices apart, Silence Cut, Beat Cut, Song Splitter, Podcast – Media Encoder renders its sound while you carry on editing in Premiere. Off (or if Media Encoder isn’t there): Premiere renders it itself, and is busy until it’s done.' })),
        ui.card(h('div.card-title', 'Markers'),
          ui.field('Markers go on', ui.segmented({ options: [{ value: 'sequence', label: 'Timeline' }, { value: 'clips', label: 'Clips' }, { value: 'both', label: 'Both' }], value: US.settings.get('markers.where', 'sequence'), onChange: x => US.settings.set('markers.where', x) }),
            'For every tool that marks a sequence (Story, Selects, Beats, Songs, Silence Cut, Final Check, Deliver notes). Clips: each marker goes on the source clip under it, so it shows wherever that clip is used. A marker with no clip under it stays on the timeline. Remove buttons take them off either way.')),
        ui.card(h('div.card-title', 'Story'),
          ui.toggle({ label: 'Keep Ultra Studio’s work with the project', value: US.settings.get('story.withProject', true) !== false, onChange: x => { US.settings.set('story.withProject', x); if (x && US.story && US.story.save) US.story.save(); }, hint: 'Everything Ultra Studio keeps for a project – Story’s transcripts, themes, wiki, narratives, Find searches and answers, and the other tools’ markers, Memory Box and your choices – is also saved in a “JMG Ultra Studio” folder next to the project (for Resolve, next to its media). The project opened on another computer – from the same drive, or a copy of the folder – finds it all, and nothing is made or paid for again. Anyone you share that folder with can read the transcripts. Switched off, it’s kept on this computer only.' })),
        ui.card(h('div.card-title', 'Files'),
          h('div.muted.small', 'Settings, analysis results and logs: ', h('span.mono', US.fsx.dataDir)),
          h('div.row', ui.button('Open data folder', { small: true, icon: 'folder', onClick: () => openFolder(US.fsx.dataDir) }),
            ui.button('Clear analysis cache', { small: true, kind: 'ghost', onClick: async () => { if (await ui.confirm({ title: 'Clear the analysis cache?', text: 'Clips will be analysed again next time. Nothing in your Premiere project changes.', ok: 'Clear it' })) { require('fs').rmSync(require('path').join(US.fsx.dataDir, 'cache'), { recursive: true, force: true }); ui.toast({ type: 'ok', title: 'Cache cleared' }); } } }))),
        // the editor's full name (US.app.full): "Premiere Pro 26.5" or "DaVinci Resolve Studio 20.3.1"
        about(),
        codeCard()
      ]);
      /* The tour: the whole app, or one tab (js/tools/03-tour.js) */
      function tourCard() {
        if (!US.tour) return null;
        const tours = US.tour.list().filter(t => t.id !== 'overview');
        const pick = ui.select({ options: tours.map(t => ({ value: t.id, label: t.name })), value: tours[0] && tours[0].id });
        return h('div', { dataset: { section: 'tour' } }, ui.card(h('div.card-title', 'Take the tour'),
          h('div.muted', 'Pop-ups that point at the real screen: what each part does, with tips. Esc stops it at any time.'),
          h('div.row', ui.button('Take the tour', { kind: 'primary', icon: 'info', title: 'One minute: the sidebar and the top bar', onClick: () => US.tour.start('overview') }),
            ui.button('Full guide', { icon: 'info', title: 'Everything: every place and tab on the sidebar, Ask, Deliver, Advanced and Settings, step by step', onClick: () => US.tour.start('full') })),
          h('div.field-hint', `Take the tour: one minute, the sidebar and the top bar. Full guide: every tab and tool, step by step${US.tour.get('full') ? ` (${US.tour.get('full').steps.length} steps – stop whenever you like)` : ''}.`),
          ui.field('Or a short tour of one tab', h('div.row', h('div.grow', pick.el || pick), ui.button('Show me', { small: true, onClick: () => US.tour.start((pick.value != null ? pick.value : (pick.el || pick).value) || tours[0].id) })))));
      }
      /* Layout: the rail as places (default) or one button per tool as before (UI review, 18 Nov 2026) */
      function layoutCard() {
        return h('div', { dataset: { section: 'layout' } }, ui.card(h('div.card-title', 'Layout'),
          ui.toggle({ label: 'Classic rail – one button per tool', value: US.classicRail(), hint: 'Off: the sidebar has a few places in the order of the work (Home, Story, Edit, Deliver, Advanced) with Ask at the bottom, each place shows its tools as tabs, and Home starts with where the project is and the next step. On: the rail and Home as they were before, one rail button for each tool.',
            onChange: x => { US.settings.set('ui.classicRail', !!x); US.rebuildRail && US.rebuildRail(); } }),
          ui.toggle({ label: 'Story › Build: one at a time', value: US.settings.get('story.buildChooser', true) !== false, hint: 'On: Build asks “What do you want to make?” and shows that card (Show all shows every card). Off: every Build card, one under the other, as before.',
            onChange: x => US.settings.set('story.buildChooser', !!x) })));
      }
      /* Sidebar: its order (Up / Down here, or drag the buttons themselves) and the starred tabs. Kept in this computer's
         settings – not with the project, and not in the folder an update replaces. */
      function sidebarCard() {
        const box = h('div.list.sidebar-list'), addRow = h('div');
        function draw() {
          US.clear(box); US.clear(addRow);
          const items = US.railOrder.items();
          items.forEach((it, i) => box.appendChild(h('div.list-row', { dataset: { key: it.key } },
            h('div.list-main', h('div.list-title', US.icon(it.icon, 15), it.place ? it.name : US.tools.get(it.tool).name, it.fav ? ui.pill('starred', 'var(--warn)') : null)),
            h('div.sidebar-moves',
              ui.button('Up', { small: true, kind: 'ghost', disabled: i === 0, title: `Move ${it.name} up`, onClick: () => US.railOrder.move(it.key, -1) }),
              ui.button('Down', { small: true, kind: 'ghost', disabled: i === items.length - 1, title: `Move ${it.name} down`, onClick: () => US.railOrder.move(it.key, 1) }),
              it.fav ? ui.button('Remove', { small: true, kind: 'ghost', title: `Take ${it.name} off the sidebar (it stays where it was)`, onClick: () => US.favs.toggle(it.tool, false) }) : null))));
          box.appendChild(h('div.list-row', h('div.list-main', h('div.list-title', US.icon('sparkle', 15), 'Ask'), h('div.list-sub', 'Always at the bottom.'))));
          const can = US.tools.list().filter(d => US.favs.can(d.id) && !US.favs.has(d.id));
          if (can.length) {
            const where = d => { const pid = US.placeOf(d.id), p = pid && US.PLACES.find(x => x.id === pid); return d.id === 'settings' ? '' : pid === 'advanced' ? (US.PAUSED_TOOLS.includes(d.id) ? 'Advanced › In development › ' : 'Advanced › ') : p ? p.name + ' › ' : ''; };
            const pick = ui.select({ options: can.map(d => ({ value: d.id, label: where(d) + d.name })), value: can[0].id });
            addRow.appendChild(ui.field('Add a tab to the sidebar', h('div.row', h('div.grow', pick), ui.button('Add', { small: true, icon: 'plus', onClick: () => US.favs.toggle(pick.get(), true) })), 'Or press the ☆ beside any tab’s title.'));
          }
        }
        draw();
        US.bus.on('rail', draw);
        return h('div', { dataset: { section: 'sidebar' } }, ui.card(h('div.card-title', 'Sidebar'),
          h('div.muted', 'Your own order, and any tab you want one click away. Drag the sidebar’s buttons, right-click one, or use Up and Down here. Kept on this computer, through updates.'),
          box, addRow,
          h('div.row', ui.button('Back to the usual order', { small: true, kind: 'ghost', onClick: () => US.railOrder.reset() }))));
      }
      /* Updates: one button checks GitHub for a newer version and installs it (js/tools/98-update.js) */
      function updatesCard() {
        if (!US.update) return null;
        const t = US.update.target(), signIn = h('div.field-hint');
        const drawSignIn = () => {
          const tk = US.update.token();
          signIn.textContent = tk.from === 'settings' ? 'Signed in to GitHub with the token below.' : tk.from === 'gh' ? 'Signed in to GitHub through the GitHub CLI on this computer – no token needed.' : 'No sign-in needed while the releases are public. If the repository is made private, paste a token here or sign in with the GitHub CLI (gh auth login).';
        };
        const tokIn = ui.input({ type: 'password', placeholder: US.secrets.get('githubToken') ? '•••••••• saved on this computer' : 'Paste a GitHub token' });
        const saveTok = ui.button('Save', { small: true, onClick: () => { if (!tokIn.value.trim()) { ui.toast({ type: 'info', title: US.secrets.get('githubToken') ? 'Your token is already saved – paste a new one to replace it.' : 'Paste a token first.', timeout: 3000 }); return; } US.secrets.set('githubToken', tokIn.value.trim()); tokIn.value = ''; tokIn.placeholder = US.secrets.get('githubToken') ? '•••••••• saved on this computer' : 'Paste a GitHub token'; drawSignIn(); } });
        const rmTok = ui.button('Remove', { small: true, kind: 'ghost', onClick: () => { US.secrets.set('githubToken', ''); tokIn.placeholder = 'Paste a GitHub token'; drawSignIn(); } });
        drawSignIn();
        const last = US.settings.get('update.lastInstalled', null);
        return h('div', { dataset: { section: 'updates' } }, ui.card(h('div.card-title', 'Updates'),
          h('div.muted', `This is version ${US.version}. One button checks GitHub for a newer version and, if there is one, shows what’s new and installs it${US.app.is('resolve') ? ` – ${process.platform === 'win32' ? 'Windows may ask you to click Yes' : 'your Mac may ask for your password'}, as Resolve’s plugin folder is shared by everyone on this computer` : ''}. Your settings and Story work are kept, and the previous version is put back if anything goes wrong.`),
          ui.actionButton('Check for updates and install', () => US.update.checkAndInstall(), { icon: 'refresh' }),
          t.dev ? h('div.field-hint', `This copy can check but isn’t updated from here – ${t.dev && t.why}.`) : null,
          versionsRow(),
          last && last.to === US.version ? h('div.field-hint', `Updated from ${last.from} on ${new Date(last.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.`) : null,
          ui.section('GitHub sign-in (only for a private repository)', [
            ui.field('GitHub token', h('div.row', h('div.grow', tokIn), saveTok, rmTok), 'github.com › Settings › Developer settings › Fine-grained tokens › access to JMG-Ultra-Studio, Contents: read-only. Kept in this computer’s key store and only ever sent to GitHub.'),
            signIn], { open: false })));
      }
      /** Install a particular version – to go back when an update misbehaves. The list comes from GitHub only when asked for. */
      function versionsRow() {
        let list = [];
        const sel = ui.select({ options: [{ value: '', label: 'Press “Show versions”' }], value: '', onChange: v => { install.disabled = !v || v === US.version; } });
        const install = ui.button('Install this version', { small: true, disabled: true, onClick: async () => {
          const v = list.find(x => x.version === sel.get());
          if (v) await US.update.installChosen({ latest: v.version, current: US.version, asset: v.asset, notes: v.notes, published: v.published, url: v.url });
        } });
        const show = ui.button('Show versions', { small: true, kind: 'ghost', onClick: async () => {
          await US.jobs.run({ title: 'Listing versions', tool: 'settings' }, async job => {
            job.set({ who: 'computer', msg: 'Asking GitHub which versions there are' });
            list = await US.update.versions();
            const day = d => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
            const opts = list.map(v => ({ value: v.version, label: `${v.version}${v.current ? ' – this one' : v.newer ? ' – newer' : ' – earlier'}${v.published ? ` · ${day(v.published)}` : ''}` }));
            const pick = (list.find(v => !v.current && !v.newer) || list[0] || {}).version || '';
            sel.setOptions(opts, pick);
            install.disabled = !pick || pick === US.version;
            return { summary: US.plural(list.length, 'version') };
          });
        } });
        return ui.field('Another version', h('div.row', h('div.grow', sel), show, install), 'Go back to an earlier version if an update gets in the way, or forward again. Only the list is fetched; a version is downloaded when you install it.');
      }
      /* About – click it for a joke */
      function about() {
        // one click: a joke; each click after it, a different one – all of them before any comes round again
        let deck = [], last = -1;
        const next = () => {
          if (!deck.length) { deck = JOKES.map((_, i) => i); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } if (deck.length > 1 && deck[0] === last) deck.push(deck.shift()); }
          return (last = deck.shift());
        };
        const joke = h('div.settings-joke.hidden');
        const card = ui.card(h('div.card-title', 'About'), h('div.muted', `JMG Ultra Studio ${US.version}${US.build ? ` (unpublished${US.build.from ? ' – ' + US.build.from : ''})` : ''} · ${(US.premiere && US.premiere.app && /Resolve/.test(US.premiere.app) ? US.premiere.app : US.app.full)} ${US.premiere ? US.premiere.version : ''}`), h('div.muted.small', 'Works on a copy: tools that change a sequence always make a new one first (Colour the selected clips changes the labels of the clips you selected). Nothing leaves this computer unless you choose AI, or Cloud for a project.'), joke);
        card.style.cursor = 'pointer';
        card.title = 'Click for a joke';
        card.addEventListener('click', () => { joke.textContent = JOKES[next()]; joke.classList.remove('hidden'); });
        return card;
      }
      /* a code that shows the hidden tabs (kept as a fingerprint, not the code itself) */
      function codeCard() {
        const shown = !!US.settings.get('showHidden', false);
        const reopen = () => { if (US.jobs.current) { ui.toast({ type: 'info', title: 'Close and reopen the panel when the job is done to see the change.' }); return; } setTimeout(() => location.reload(), 1200); };
        const input = ui.input({ type: 'password', placeholder: 'Have a code?', onEnter: x => {
          if (String(x || '').trim().toLowerCase() === 'game') { input.value = ''; playGame(); return; }
          if (US.fsx.hash(String(x || '').trim().toLowerCase()) !== 'fcddbeaeee0c4414') { ui.toast({ type: 'warn', title: 'That’s not it.', timeout: 2000 }); return; }
          input.value = '';
          if (US.settings.get('showHidden', false)) { ui.toast({ type: 'info', title: 'The hidden tabs are already showing.' }); return; }
          US.settings.set('showHidden', true);
          ui.toast({ type: 'ok', title: 'Hidden tabs unlocked', text: `${HIDDEN_NAMES} – reopening the panel…` });
          reopen();
        } });
        return h('div.settings-code', input, shown ? ui.button('Hide them again', { small: true, kind: 'ghost', onClick: () => { US.settings.set('showHidden', false); ui.toast({ type: 'ok', title: 'Hidden again – reopening the panel…' }); reopen(); } }) : null);
      }

      /* the hidden game: its file (js/extra/game.js – not in js/tools, so it isn't loaded at start-up) is read only now */
      function playGame() {
        if (US.game) { US.game.open(); return; }
        const sc = document.createElement('script');
        sc.src = 'js/extra/game.js';
        sc.onload = () => { if (US.game) US.game.open(); };
        sc.onerror = () => ui.toast({ type: 'warn', title: 'The game couldn’t be opened.', timeout: 3000 });
        document.body.appendChild(sc);
      }

      /* what was sent to AI: the exact text of every request, kept on this computer per project */
      function sentCard() {
        /** Who a request went to: Claude, Gemini, or a model on this computer (where nothing left it). */
        const provName = e => (e.provider === 'gemini' ? 'Gemini' : e.provider === 'local' ? 'On this computer' : 'Claude');
        const openGroups = new Set();   // jobs opened to show their requests
        const S = US.ai.sent, list = h('div'), count = h('span.section-hint'), projSel = ui.select({ options: [], onChange: () => draw() });
        const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        const kChars = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n));
        function fillProjects() {
          const here = S.project(), ps = S.projects();
          if (!ps.some(p => p.key === here.key)) ps.unshift({ key: here.key, name: here.name, count: 0 });
          projSel.setOptions(ps.map(p => ({ value: p.key, label: `${p.name}${p.key === here.key ? ' (open now)' : ''} – ${US.plural(p.count, 'request')}` })), projSel.get() && ps.some(p => p.key === projSel.get()) ? projSel.get() : here.key);
        }
        async function show(e) {
          const text = S.text(e);
          const v = await ui.modal({ title: `${e.feature || 'AI request'} · ${when(e.at)}`, wide: true,
            body: h('div', h('div.field-hint', `${e.provider === 'local' ? `${e.model || 'A model'} on this computer – nothing left it` : `${provName(e)} ${e.model || ''}`} · ${kChars(e.chars)} characters${e.tokensIn ? ` · ${e.tokensIn.toLocaleString('en-GB')} tokens in${e.cacheRead ? ` (${e.cacheRead.toLocaleString('en-GB')} from the cache)` : ''}, ${(e.tokensOut || 0).toLocaleString('en-GB')} out` : ''}${e.usd ? ` · $${e.usd.toFixed(3)}` : e.provider === 'gemini' ? ' · no charge' : ''}${e.ok === false ? ` · failed: ${e.error}` : ''}. ${e.provider === 'local' ? 'This is exactly the text the model on this computer was given.' : 'This is exactly the text that went to the provider – nothing else was sent.'}`),
              h('textarea.input.mono.ai-preview', { readOnly: true, rows: 18 }, text)),
            buttons: [{ label: 'Save as a text file', value: 'save' }, { label: 'Copy', value: 'copy' }, { label: 'Close', value: 'close', kind: 'primary' }] });
          if (v === 'copy') { ui.copy(text); ui.toast({ type: 'ok', title: 'Copied', timeout: 1500 }); }
          if (v === 'save') {
            const f = path.join(US.fsx.ensureDir(path.join(US.fsx.exportsDir(), 'Sent to AI')), `${(e.project || 'Project').replace(/[\\/:*?"<>|]+/g, '-')} – ${(e.feature || 'request').replace(/[\\/:*?"<>|]+/g, '-')} – ${new Date(e.at).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`);
            require('fs').writeFileSync(f, text); ui.toast({ type: 'ok', title: 'Saved', text: path.basename(f), action: { label: 'Show', fn: () => openFolder(path.dirname(f)) } });
          }
        }
        function draw() {
          US.clear(list);
          const items = S.list(projSel.get() || S.project().key);
          count.textContent = S.on() ? US.plural(items.length, 'request') : 'the log is off';
          if (!items.length) { list.appendChild(h('div.field-hint', S.on() ? 'Nothing sent from this project yet.' : 'The log is off.')); return; }
          const total = items.reduce((n, e) => n + (e.usd || 0), 0), chars = items.reduce((n, e) => n + e.chars, 0);
          const groups = S.groups(items), cost = (usd, est, prov) => (usd ? `$${usd.toFixed(usd < 0.1 ? 3 : 2)}` : prov === 'gemini' ? 'free' : prov === 'local' ? 'stayed here' : est ? `~$${est.toFixed(3)}` : '');
          const span = g => { const a = when(g.from), b = new Date(g.to).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); return g.to - g.from > 60000 ? `${a}–${b}` : a; };
          const reqRow = e => h('div.list-row.clickable.sent-req', { onclick: () => show(e) },
            h('span.swatch', { style: { background: e.ok === false ? 'var(--err)' : e.ok ? 'var(--ok)' : 'var(--text-3)' }, title: e.ok === false ? 'Failed' : e.ok ? 'Answered' : 'No answer recorded' }),
            h('div.list-main', h('div.list-title', e.feature || 'AI request'), h('div.list-sub', `${new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · ${provName(e)} · ${kChars(e.chars)} characters${e.parts && e.parts.some(p => p.cached) ? ' (part cached)' : ''}${e.ok === false && e.error ? ' · failed: ' + e.error : ''}`)),
            h('span.list-right', cost(e.usd, e.estUsd, e.provider)));
          const groupRow = g => {
            if (g.items.length === 1) return h('div.sent-group', reqRow(Object.assign({}, g.items[0], { feature: g.about ? `${g.title}` : g.items[0].feature })), g.about ? h('div.list-sub.sent-about', g.about) : null);
            const kids = h('div.sent-kids' + (openGroups.has(g.key) ? '' : '.hidden'), g.items.map(reqRow));
            const chev = h('span.sent-chev', openGroups.has(g.key) ? '▾' : '▸');
            const head = h('div.list-row.clickable.sent-head', { title: 'Show each request', onclick: () => { const on = !openGroups.has(g.key); if (on) openGroups.add(g.key); else openGroups.delete(g.key); kids.classList.toggle('hidden', !on); chev.textContent = on ? '▾' : '▸'; } },
              chev,
              h('div.list-main', h('div.list-title', g.title), g.about ? h('div.list-sub.sent-about', g.about) : null,
                h('div.list-sub', `${span(g)} · ${US.plural(g.items.length, 'request')}${g.features.length > 1 ? ` (${g.features.join(', ')})` : g.features[0] && g.features[0] !== g.title ? ` (${g.features[0]})` : ''} · ${kChars(g.chars)} characters${g.failed ? ` · ${g.failed} failed` : ''}`)),
              h('span.list-right', cost(g.usd, g.estUsd, g.provider)));
            return h('div.sent-group', head, kids);
          };
          // not list.append(…): Element.append() writes a null child as the word “null” (it showed above Refresh)
          US.append(list, [h('div.field-hint', `${US.plural(items.length, 'request')} in ${US.plural(groups.length, 'job')} · ${kChars(chars)} characters of text${total ? ` · $${total.toFixed(2)}` : ''}. Click a job to see its requests, and a request to read exactly what was sent.`),
            h('div.list.sent-list', groups.slice(0, 40).map(groupRow)),
            groups.length > 40 ? h('div.field-hint', `…and ${groups.length - 40} older jobs (kept for ${90} days).`) : null]);
        }
        const keepToggle = ui.toggle({ label: 'Keep a copy of everything sent to AI', hint: 'On this computer only, per project, for 90 days. Large parts sent again and again (the shared transcript) are kept once.', value: S.on(), onChange: x => { US.settings.set('ai.sentLog', x); draw(); } });
        const previewSeg = ui.segmented({ options: [{ value: 'cost', label: 'Only when it costs more than the limit above' }, { value: 'always', label: 'Always show me first' }], value: US.settings.get('ai.preview', 'cost'), onChange: x => US.settings.set('ai.preview', x) });
        const clearBtn = ui.button('Clear this project’s log', { small: true, kind: 'ghost', onClick: async () => { if (await ui.confirm({ title: 'Clear the log for this project?', text: 'The record of what was sent is deleted from this computer. Nothing changes at Claude or Google, or in a model on this computer.', ok: 'Clear', danger: true })) { S.clear(projSel.get()); fillProjects(); draw(); } } });
        const card = ui.card(h('div.card-title', 'What was sent to AI'),
          h('div.muted', 'Every AI request carries text – transcript lines, names, your request – and, only for projects where you allowed it, small stills or pieces of sound from the footage (each listed with its size; the pictures and sound themselves aren’t kept here). Here is exactly what went, request by request, so you (or a client) can check.'),
          ui.section('Show the requests', [
            ui.field('Project', projSel), list,
            h('div.row', ui.button('Refresh', { small: true, kind: 'ghost', icon: 'refresh', onClick: () => { fillProjects(); draw(); } }), clearBtn, ui.button('Open the folder', { small: true, kind: 'ghost', icon: 'folder', onClick: () => openFolder(S.dir()) }))
          ], { open: false }),
          ui.section('Keeping and previewing', [
            keepToggle, ui.field('Show the text and cost before sending', previewSeg, '“Always”: each request opens with the text and its cost first – Send, Send the rest of this job, or Cancel.')
          ], { open: false, hint: 'the log, and seeing a request before it goes' }));
        card.querySelector('.section-head').appendChild(count);
        card.dataset.section = 'sent';
        fillProjects(); draw();
        US.bus.on('ai-usage', US.debounce(() => { fillProjects(); draw(); }, 500));
        return card;
      }

      /* what works without AI – the notes on AI features link here */
      function withoutAI() {
        const row = (name, what, lose) => h('li', h('b', name + ': '), what, lose ? h('span.muted', ' Without AI you lose: ' + lose) : null);
        return h('div', { dataset: { section: 'without-ai' } }, ui.section('Without AI – what still works', [
          h('div.field-hint', 'Without a key, with AI switched Off, or when the AI can’t be reached, almost everything still works. The top bar says “No AI” then, and each AI feature shows “No AI – basic version”. Nothing about your interviews leaves this computer.'),
          h('div.field-label', 'Never use AI'),
          h('div.field-hint', 'Silence, Selects, Songs, Beats, Check, Safe Zones and Deliver – all their analysis runs on this computer. In Story: reading transcripts, Search (words, other forms of a word, related and mis-heard words), building sequences, bins, highlights, captions, the paper edit, the transcript of a sequence, How picky and the ★ strength rating.'),
          h('div.field-label', 'A basic version without AI'),
          h('ul.settings-noai', [
            row('Find themes', 'groups lines by built-in topic word lists (family, faith, community…); your own themes by word search.', 'smarter, better-named themes, and lines that touch a theme without its usual words.'),
            row('Find more', 'a word search on the topic, leaving out lines you already have.', 'lines that say it in other words.'),
            row('Moments', 'found from the words and timing – restarts, stumbles, “are we rolling?”, laughter, swearing, a second voice, the interviewer reacting, long pauses, emotional words.', 'each moment checked and described; expect more false alarms.'),
            row('Questions', 'lines sharing the question’s words, plus the speech around them (the answer after the question, when the interviewer is heard).', 'answers in other words, and exact answer boundaries.'),
            row('Narrative from a brief', 'a short strong line first, the most relevant lines (mixing voices), the most heartfelt line last, fitted to the length; the next-best lines as alternatives.', 'a shaped story, tightened lines, a purpose for each beat, the client notes and reasons for the alternatives.'),
            row('Interview log', 'everything – speakers, themes, strongest lines, moments, timecodes.', 'the summary of each interview.'),
            row('Overnight prep', 'runs the basic Themes, Moments and log.', '')]),
          h('div.field-label', 'Needs AI'),
          h('div.field-hint', 'Ask – anything in your own words: edits, questions about your interviews, several steps at once. Without AI, Ask still understands its built-in commands (“cut the silences”, “find the bloopers”…) and type “help” to list them.'),
          h('div.field-label', 'When the AI is set up but fails'),
          h('div.field-hint', 'No internet, a usage limit or a cost you decline: you get a message saying what happened and nothing is half done. Find themes has a “Without AI” button, the other features a switch to turn the AI off; the interview log leaves out the summaries; Find more falls back to its word search.')
        ], { open: false }));
      }
      aiCard.appendChild(withoutAI());

      return { el: v.el, onShow(opt) {
        status();
        const want = opt && opt.section;
        if (want) setTimeout(() => { const t = v.el.querySelector(`[data-section="${want}"]`); if (!t) return; const sec = t.querySelector('.section'); if (sec && want !== 'ai') sec.classList.remove('closed'); t.scrollIntoView({ block: 'start' }); }, 30);
      } };
    }
  });
})();
