/* JMG Ultra Studio – Home: what each tool is for, and “Check my setup” (a real end-to-end self-test). */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;

  /** The guide shipped inside the extension (or the development copy). */
  /** The installed Resolve plugin's version (its manifest's <Version>), or '' when it isn't installed on this computer. */
  function resolvePluginVersion() {
    const path = require('path'), ID = 'com.jmgphotography.ultrastudio';
    const file = process.platform === 'win32'
      ? path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Blackmagic Design', 'DaVinci Resolve', 'Support', 'Workflow Integration Plugins', ID, 'manifest.xml')
      : path.join('/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins', ID, 'manifest.xml');
    try { const v = (/<Version>\s*([^<\s]+)\s*<\/Version>/.exec(require('fs').readFileSync(file, 'utf8')) || [])[1] || ''; return /^__/.test(v) ? '' : v; } catch (e) { return ''; }
  }
  function openGuide() {
    const path = require('path'), fs = require('fs'), dir = US.host.extensionDir();
    const f = [path.join(dir, 'docs', 'guide.html'), path.join(dir, 'dev', 'docs', 'Read me first.html')].find(x => fs.existsSync(x));
    if (!f) return ui.toast({ type: 'warn', title: 'The guide isn’t installed', text: 'It’s the “Read me first” file next to the installer.' });
    const url = 'file://' + (US.fsx.isWin ? '/' + f.replace(/\\/g, '/') : f).split('/').map(encodeURIComponent).join('/').replace(/%3A/g, ':');
    US.app.openUrl(url);
  }

  /**
   * The latest versions from the shipped “What's new” (docs/whats-new.md, or dev/docs in the development copy), as
   * plain text. -> [{version, items}] newest first; [] when the file isn't there.
   */
  function latestNews(n = 3) {
    try {
      const path = require('path'), fs = require('fs'), dir = US.host.extensionDir();
      const f = [path.join(dir, 'docs', 'whats-new.md'), path.join(dir, 'dev', 'docs', 'whats-new.md')].find(x => fs.existsSync(x));
      return f ? parseNews(fs.readFileSync(f, 'utf8'), n) : [];
    } catch (e) { return []; }
  }
  /** whats-new.md -> [{version, items}] (bullets, or the paragraph when a version has none), markdown taken out. */
  function parseNews(md, n = 3) {
    const plain = x => x.replace(/\*\*|__|`/g, '').replace(/(^|\W)[*_]([^*_]+)[*_](?=\W|$)/g, '$1$2').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
    const out = [];
    for (const part of String(md).split(/^## /m).slice(1)) {
      const lines = part.split('\n'), m = /(\d+(?:\.\d+)+)/.exec(lines[0]);
      if (!m) continue;
      const body = lines.slice(1), items = body.filter(l => /^\s*[-*] /.test(l)).map(l => plain(l.replace(/^\s*[-*] /, '')));
      const para = body.filter(l => l.trim() && !/^\s*[-*] /.test(l) && !/^#/.test(l)).map(plain);
      out.push({ version: m[1], items: items.length ? items : para.slice(0, 2) });
      if (out.length >= n) break;
    }
    return out;
  }
  US.homeNews = { parseNews };

  /* ---------- the guided Home (UI review, mock-up 1): where the project is, the next step, what you did last ---------- */
  /** The last results, kept across sessions (Settings' data folder): [{tool, title, summary, ok, t}] newest first. */
  const recent = () => US.settings.get('home.recent', []) || [];
  US.bus.on('jobend', (job, r) => {
    if (!job || !job.tool || job.tool === 'home' || r.cancelled) return;
    const list = recent().filter(x => !(x.tool === job.tool && x.title === job.title));
    list.unshift({ tool: job.tool, title: job.title, summary: String(r.summary || '').slice(0, 140), ok: !!r.ok, t: Date.now() });
    US.settings.set('home.recent', list.slice(0, 6));
  });
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  // the rail's working places (js/core/app.js US.PLACES): "Bring in" and "Finish" went on 19 Nov 2026
  const STAGES = [['story', 'Story'], ['cut', 'Edit'], ['deliver', 'Deliver']];
  /** Where the project is: each stage done / now / to do, from Story's counts and the tools that finished. */
  function stagesOf(c) {
    const ok = recent().filter(x => x.ok), ran = new Set(ok.map(x => US.placeOf ? US.placeOf(x.tool) : null));
    const done = {
      story: !!(c && c.narratives) || ran.has('story') && !!(c && c.themes),
      cut: ran.has('cut'), deliver: ok.some(x => x.tool === 'deliver')   // Final Check alone isn't delivering
    };
    const now = (STAGES.find(([id]) => !done[id]) || ['deliver'])[0];
    return STAGES.map(([id, name]) => ({ id, name, state: done[id] ? 'done' : id === now ? 'now' : 'todo' }));
  }
  /** The one suggested next step: {title, text, go: [label, fn], also?: [label, fn]} */
  function nextStep(c, open) {
    if (!US.ctx.project) return { title: 'Open a project', text: US.say('Open a project in Premiere – Ultra Studio follows whichever project and sequence are open.') };
    if (!c || !c.interviews) return { title: 'Read the interviews', text: 'Story starts from the transcripts – Premiere’s own, or files you import. Everything else in Story builds on them.', go: ['Open Story › 1 Interviews', () => open('transcripts')] };
    if (!c.themes) return { title: 'Find the themes', text: `Story has read ${US.plural(c.interviews, 'interview')} (${c.lines.toLocaleString()} lines). Next, group the best lines by what they’re about.`, go: ['Find the themes', () => open('themes')] };
    if (!c.narratives) return { title: 'Find the lines you need', text: `Story found ${US.plural(c.themes, 'theme')}. Look for anything they missed – a topic, a phrase, the funny or poignant moments – or go straight to building.`, go: ['Open Find', () => open('find')], also: ['Skip to Build', () => open('build')] };
    return { title: 'Build and check the cut', text: `${US.plural(c.narratives, 'narrative')} ready. Build it as a sequence, then catch flash frames and gaps with Final Check before you deliver.`, go: ['Open Build', () => open('build')], also: ['Final Check', () => US.tools.open('check')] };
  }

  US.tools.register({
    id: 'home', name: 'Home', icon: 'home', order: 0,
    create() {
      const v = ui.toolView({ icon: 'home', title: 'Home', blurb: 'Pick a tool, or check everything works on this computer.' });
      const ctxLine = h('p');
      const hero = h('div.hero', h('h2', 'Welcome to JMG Ultra Studio'), ctxLine,
        h('div.row', ui.button('Check my setup', { kind: 'primary', icon: 'check', onClick: () => selfTest() }), ui.button('Guide', { kind: 'ghost', icon: 'info', onClick: openGuide }), ui.button('Activity log', { kind: 'ghost', icon: 'log', onClick: () => US.toggleLog(true) })));
      // once per version: what changed, folded away so it doesn't push the tools down (open it to read)
      // the news comes only from the shipped whats-new.md (both builds copy it); without it, no card
      const notes = latestNews(3);
      const newsBody = notes.map(n => h('div.news-version', h('div.field-label', US.keep(`New in ${n.version}`)), h('ul.news', n.items.map(x => h('li', US.keep(x))))));
      const newsCount = notes.reduce((k, n) => k + n.items.length, 0);
      const news = US.settings.get('seenVersion') === US.version || !notes.length ? h('div') : ui.card(
        h('div.news-card', ui.section(`What's new in ${US.version}`, newsBody.concat([h('div.row', ui.button('Read the guide', { small: true, icon: 'info', onClick: openGuide }))]), { open: false, hint: US.plural(newsCount, 'change') }),
          ui.button('Got it', { small: true, kind: 'ghost', title: 'Hide this until the next version', onClick: () => { US.settings.set('seenVersion', US.version); const rest = US.motion.below(news); US.motion.glide(() => rest, () => US.motion.leave(news)); } })));
      const results = h('div');
      const groups = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });
      // Story is the heart of the app: what's in this project so far, and one click to each step
      const featuredCard = h('div');
      function storyCounts() {
        try {
          if (!US.story || !US.story.loadState || !US.ctx.project) return null;
          US.story.loadState(); const st = US.story.state();
          const lines = st.transcripts.reduce((n, t) => n + (t.lines ? t.lines.length : 0), 0);
          const narratives = (st.wall && st.wall.columns || []).filter(c => c.narrative).length;
          return { interviews: st.transcripts.length, lines, themes: st.themes.filter(t => t.name !== 'Other').length, narratives };
        } catch (e) { return null; }
      }
      /** Where this project's Story is saved, in a line. */
      function storyWhere() {
        const st = US.story && US.story.syncStatus ? US.story.syncStatus() : null;
        if (!st) return null;
        const text = st.where === 'project' ? 'Story is saved with the project, so it opens the same on your other computer.'
          : st.reason === 'off' ? 'Story is kept on this computer only (Settings › Story).'
          : st.reason === 'unwritable' ? 'Story is kept on this computer only: the project’s folder can’t be written to.'
          : st.reason === 'nomedia' ? (US.app.is('resolve') ? 'Story is kept on this computer only until the project has media, or you choose the project’s folder.' : 'Story is kept on this computer only until the project has media.')
          : st.reason === 'unreadable' ? 'The Story copy next to the project couldn’t be read, so this computer’s copy is used.' : '';
        return text ? h('div.field-hint', text) : null;
      }
      /** Resolve: where the project's “JMG Ultra Studio” folder is (a Resolve project has no file of its own), and a
          button to choose it – remembered for this project (US.projectFolder in js/core/store.js). */
      function folderLine() {
        if (!US.app.is('resolve') || !US.ctx.project || !US.projectFolder) return null;
        const f = US.projectFolder.known();
        const text = !f ? ['Looking for the project’s folder…']
          : f.folder ? [f.chosen ? 'Project folder (you chose it): ' : 'Project folder (next to its media): ', US.keep(f.folder)]
          : ['No project folder yet: Ultra Studio keeps this project’s work on this computer until the project has media, or you choose its folder.'];
        return h('div.row', { dataset: { section: 'project-folder' } }, h('div.field-hint', text),
          ui.button('Choose the project’s folder…', { small: true, kind: 'ghost', icon: 'folder', title: 'Where this project’s “JMG Ultra Studio” folder goes, so it opens the same on your other computer', onClick: chooseFolder }));
      }
      async function chooseFolder() {
        const f = US.projectFolder.known();
        const [dir] = US.app.pickFiles({ title: 'Choose the project’s folder', folder: true, start: (f && f.folder) || '' });
        if (!dir) return;
        try {
          const r = await US.projectFolder.choose(dir);
          ui.toast({ type: 'ok', title: 'Project folder chosen', text: r && r.folder ? [US.keep(r.folder), ' – Story and the tools’ data for this project are kept there.'] : 'Kept for this project.', timeout: 4000 });
        } catch (e) { ui.showError(e, { context: 'Choosing the project’s folder' }); }
        renderFeatured(); renderGuide();
      }
      US.bus.on('project-folder', () => { if (US.tools.current === 'home') { renderFeatured(); renderGuide(); } });
      const openSection = s => (US.story && US.story.open) ? US.story.open(s) : US.tools.open(US.FEATURED, { tab: s });
      const readTranscripts = () => (US.app.is('resolve') && US.story && US.story.transcribeResolve ? US.story.transcribeResolve() : US.actions.run('story.read', {})).then(() => { renderFeatured(); renderGuide(); });
      /** Classic rail only: Story's own big card. The guided Home has Story's steps folded into the next step (storySteps). */
      function renderFeatured() {
        US.clear(featuredCard);
        if (!classic()) return;
        const d = US.tools.get(US.FEATURED); if (!d) return;
        const c = storyCounts();
        const step = (label, icon, fn, primary) => ui.button(label, { kind: primary ? 'primary' : 'secondary', small: true, icon, onClick: fn });
        const hasTranscripts = c && c.interviews > 0;
        featuredCard.appendChild(h('div.card.featured-card',
          h('div.featured-head', h('div.tool-icon', US.icon(d.icon, 22)),
            h('div', h('div.tile-name', d.name + ' – the heart of Ultra Studio'), h('div.tile-blurb', 'Interviews and documentaries, step by step: read the transcripts, find the themes and the lines you need, build the cut and share the documents.'))),
          c ? ui.stats(ui.stat(c.interviews, 'interviews read'), ui.stat(c.lines.toLocaleString(), 'lines'), ui.stat(c.themes, 'themes'), ui.stat(c.narratives, c.narratives === 1 ? 'narrative' : 'narratives'))
            : h('div.field-hint', US.ctx.project ? 'Open Story to read this project’s transcripts.' : 'Open a project in Premiere to begin.'),
          c && c.interviews ? storyWhere() : null,
          folderLine(),
          h('div.row',
            step(hasTranscripts ? 'Read transcripts again' : (US.app.is('resolve') ? 'Read transcripts from Resolve' : 'Read Premiere’s transcripts'), 'refresh', readTranscripts, !hasTranscripts),
            step('2 Themes', 'story', () => openSection('themes'), hasTranscripts && !c.themes),
            step('3 Find', 'target', () => openSection('find')),
            step('4 Build', 'film', () => openSection('build'), hasTranscripts && c.themes > 0),
            step('5 Share', 'log', () => openSection('share')))));
      }
      // Overnight prep: the morning report up top, the set-up further down
      const nightReport = h('div'), nightSetup = h('div');
      const drawNight = () => { if (!US.overnight) return; US.clear(nightReport); const c = US.overnight.reportCard(); if (c) nightReport.appendChild(c); if (!nightSetup.firstChild) nightSetup.appendChild(US.overnight.setupCard()); };
      US.bus.on('overnight-report', drawNight);
      drawNight();
      // the guided Home's own parts: the project's stages with the next step, and what you did last
      const guide = h('div'), recentBox = h('div.home-recents');
      let stepsOpen = false;   // kept while Home redraws
      /** Story in this project, folded: how far it has got in the heading, and one click to each step inside. */
      function storySteps(c) {
        const go = (label, icon, fn) => ui.button(label, { small: true, icon, onClick: fn });
        const sec = ui.section('Story, step by step', [
          storyWhere(),
          h('div.row', go('1 Interviews', 'log', () => openSection('transcripts')), go('2 Themes', 'story', () => openSection('themes')), go('3 Find', 'target', () => openSection('find')), go('4 Build', 'film', () => openSection('build')), go('5 Share', 'log', () => openSection('share'))),
          h('div.row', go(c.interviews ? 'Read transcripts again' : US.app.is('resolve') ? 'Read transcripts from Resolve' : 'Read Premiere’s transcripts', 'refresh', readTranscripts))
        ], { open: stepsOpen, hint: c.interviews ? [US.plural(c.interviews, 'interview'), US.plural(c.themes, 'theme'), US.plural(c.narratives, 'narrative')].join(' · ') : 'nothing read yet' });
        sec.querySelector('.section-head').addEventListener('click', () => { stepsOpen = !sec.classList.contains('closed'); });
        return sec;
      }
      function renderGuide() {
        US.clear(guide); US.clear(recentBox);
        if (classic()) return;
        const c = storyCounts(), st = stagesOf(c), nx = nextStep(c, openSection), sq = US.ctx.sequence;
        guide.appendChild(h('div.card.featured-card.home-next', { dataset: { section: 'next' } },
          h('div.home-where', US.ctx.project ? [US.keep(US.ctx.project.name), sq ? [' · ', US.keep(sq.name), ' · ', US.fmtDur(sq.duration)] : ''] : US.say('No project open')),
          h('ol.home-stages', { 'aria-label': 'Where this project is' }, st.map((s, i) => h('li.' + s.state, h('button', { title: s.state === 'done' ? `${s.name}: done` : s.name, onclick: () => US.openPlace ? US.openPlace(s.id) : null },
            h('span.home-dot', s.state === 'done' ? US.icon('check', 11) : String(i + 1)), h('span', s.name))))),
          h('div.group-title', 'Next step'), h('div.tile-name.home-next-title', nx.title), h('div.muted', nx.text),
          nx.go ? h('div.row', ui.button(nx.go[0], { kind: 'primary', onClick: nx.go[1] }), nx.also ? ui.button(nx.also[0], { onClick: nx.also[1] }) : null) : null,
          folderLine(),
          c ? storySteps(c) : null));
        const rs = recent().slice(0, 3).filter(x => US.tools.get(x.tool));
        if (rs.length) recentBox.append(h('div.group-title', 'Pick up where you left off'), ...rs.map(x => {
          const d = US.tools.get(x.tool);
          return h('button.tile.home-recent', { dataset: { tool: x.tool }, title: US.keep(`${x.title} – ${x.summary}`).textContent, onclick: e => US.openFrom(e.currentTarget, x.tool) }, US.icon(d.icon, 15),
            h('span.tile-name', d.name), h('span.home-recent-what', US.keep(`${x.title} – ${x.summary}`)), x.ok ? null : h('span.pill.warnp', 'didn’t finish'), h('span.field-hint', ago(x.t)));
        }));
      }
      const classic = () => !!(US.classicRail && US.classicRail());
      /** Guided: the stages and next step first, the tools, then this computer's checks. Classic: as before. */
      function layout() {
        hero.classList.toggle('home-compact', !classic());
        if (classic()) v.body.append(hero, news, nightReport, featuredCard, results, nightSetup, groups);
        else { featuredCard.remove(); v.body.append(guide, nightReport, recentBox, groups, nightSetup, news, hero, results); }
        renderGuide();
      }
      layout();
      US.bus.on('context', US.debounce(() => { if (US.tools.current === 'home') renderGuide(); }, 300));

      function renderTiles() {
        US.clear(groups);
        const compact = !classic();   // guided: the name is enough – what each is for shows when you point at it
        const tile = d => compact ? h('button.tile.compact', { title: d.blurb || d.name, dataset: { tool: d.id }, onclick: e => US.openFrom(e.currentTarget, d.id) }, US.icon(d.icon, 15), h('span.tile-name', d.name)) : h('button.tile', { onclick: e => US.openFrom(e.currentTarget, d.id) }, h('div.tool-icon', US.icon(d.icon, 17)), h('div', h('div.tile-name', d.name), h('div.tile-blurb', d.blurb || '')));
        // the rail as places: the same places here, in the same order (Classic rail keeps the groups below)
        if (US.PLACES && US.classicRail && !US.classicRail()) {
          const more = [];   // Advanced and Ask are one button each: together at the end, not a heading apiece
          const place = (name, tools) => { if (tools.length) groups.appendChild(h('div.home-place', h('div.group-title', name), h('div.tiles.compact', tools.map(tile)))); };
          for (const p of US.PLACES.filter(p => p.id !== 'home')) {
            const tools = p.id === 'advanced' ? [US.tools.get('advanced')].filter(Boolean) : US.placeTools(p.id);
            if (tools.length === 1) more.push(tools[0]); else place(p.name, tools);
          }
          place('More', more);
          return;
        }
        for (const g of US.GROUPS) {
          const tools = US.tools.list().filter(d => d.group === g.id && US.onRail(d) && d.id !== US.FEATURED);
          if (!tools.length) continue;
          groups.appendChild(h('div.group-title', g.name));
          groups.appendChild(h('div.tiles', tools.map(d => h('button.tile', { onclick: e => US.openFrom(e.currentTarget, d.id) }, h('div.tool-icon', US.icon(d.icon, 17)), h('div', h('div.tile-name', d.name), h('div.tile-blurb', d.blurb || ''))))));
        }
        const other = US.tools.list().filter(d => d.id !== 'home' && US.onRail(d) && !US.GROUPS.some(g => g.id === d.group));
        if (other.length) {
          groups.appendChild(h('div.group-title', 'More'));
          groups.appendChild(h('div.tiles', other.map(d => h('button.tile', { onclick: e => US.openFrom(e.currentTarget, d.id) }, h('div.tool-icon', US.icon(d.icon, 17)), h('div', h('div.tile-name', d.name), h('div.tile-blurb', d.blurb || ''))))));
        }
      }
      function renderCtx() {
        const c = US.ctx;
        US.clear(ctxLine);
        // the project's and timeline's own names are shown as they are (US.keep), the rest in the editor's words
        US.append(ctxLine, !c.project ? ['Open a project in Premiere to get started.']
          : c.sequence ? ['Working in “', US.keep(c.project.name), '”. Active sequence: ', US.keep(c.sequence.name), ` (${US.fmtDur(c.sequence.duration)}).`]
            : ['Working in “', US.keep(c.project.name), '”. Open a sequence or select clips to begin.']);
      }
      US.bus.on('context', renderCtx);

      /* ---------- self-test ---------- */
      async function selfTest() {
        const rows = [];
        const add = (state, title, text) => { rows.push({ state, title, text }); draw(); };
        function draw() {
          US.clear(results);
          const okN = rows.filter(r => r.state === 'ok').length, bad = rows.filter(r => r.state === 'bad').length, warn = rows.filter(r => r.state === 'warn').length;
          results.appendChild(ui.card(
            h('div.card-title', 'Setup check', h('span.right', `${okN} passed${warn ? ` · ${warn} to look at` : ''}${bad ? ` · ${bad} failed` : ''}`)),
            h('div', rows.map(r => h('div.check-row', US.icon(r.state === 'ok' ? 'ok' : r.state === 'bad' ? 'error' : 'warn', 16), h('div', h('div', r.title), r.text && h('div.field-hint', r.text))))),
            h('div.row', ui.button('Copy report', { small: true, icon: 'log', onClick: () => { ui.copy(report()); ui.toast({ type: 'ok', title: 'Report copied', text: 'Paste it into a message to support.', timeout: 2500 }); } }))));
          US.$$('.check-row .icon', results).forEach((ic, i) => ic.classList.add(rows[i].state === 'ok' ? 'okc' : rows[i].state === 'bad' ? 'badc' : 'warnc'));
        }
        function report() {
          const p = US.premiere || {};
          return [`JMG Ultra Studio ${US.version} setup check – ${new Date().toLocaleString()}`, `${p.app || US.app.full} ${p.version} · ${p.os || process.platform + ' ' + require('os').release()} · panel engine ${navigator.userAgent.match(/Chrome\/[\d.]+/)} · Node ${process.version}`]
            .concat(rows.map(r => `${r.state === 'ok' ? '✓' : r.state === 'bad' ? '✗' : '!'} ${txt(r.title)}${r.text ? ' – ' + txt(r.text) : ''}`)).join('\n');
        }
        /** A row's title or text as plain text, as on screen: names (US.keep) as they are, the rest in the editor's words. */
        const txt = x => Array.isArray(x) ? x.map(txt).join('') : x && x.nodeType ? x.textContent : US.say(x == null ? '' : String(x));
        const resolve = US.app.is('resolve');

        await US.jobs.run({ title: 'Checking your setup', tool: 'home' }, async job => {
          const steps = resolve ? 9 : 8; let n = 0; const step = msg => job.progress(n++ / steps, msg);

          step('Talking to Premiere');
          try {
            const p = await US.host.call('ping', {}, { timeout: 10000 });
            if (!resolve) add('ok', `Connected to Premiere Pro ${p.version}`);
            else {
              // only Resolve Studio runs plugins; Ultra Studio is made for 19.1 and later
              const product = p.app || p.product || US.app.full, v = String(p.version || ''), [maj, min] = v.split('.').map(Number);
              if (!/Studio/i.test(product)) add('bad', `This is ${product} ${v}`, 'Ultra Studio needs DaVinci Resolve Studio (the paid version): the free DaVinci Resolve can’t run plugins.');
              else if (maj < 19 || (maj === 19 && min < 1)) add('warn', `Connected to ${product} ${v}`, 'Ultra Studio is made for DaVinci Resolve Studio 19.1 or later. Update Resolve (DaVinci Resolve › Check for Updates), then run the installer again.');
              else add('ok', `Connected to ${product} ${v}`);
            }
          } catch (e) { add('bad', 'Can’t talk to Premiere', US.errors.explain(e).action); return { summary: 'Premiere didn’t answer' }; }

          step('Checking the project');
          await US.refreshContext();
          if (US.ctx.project) add('ok', ['Project open: ', US.keep(US.ctx.project.name)]); else add('warn', 'No project open', 'Open a project to test the audio and video checks below.');

          if (resolve) {
            step('Checking the plugin');
            const fs = require('fs'), path = require('path'), dir = US.host.extensionDir();
            let pv = '';
            try { pv = (/<Version>\s*([^<\s]+)\s*<\/Version>/.exec(fs.readFileSync(path.join(dir, 'manifest.xml'), 'utf8')) || [])[1] || ''; } catch (e) { /* reported below */ }
            let linked = false; try { linked = fs.lstatSync(path.join(dir, 'index.html')).isSymbolicLink(); } catch (e) { /* not a link */ }
            if (!pv) add('warn', 'Couldn’t read the plugin’s version', 'Run the installer again, then restart Resolve.');
            else if (pv !== US.version) add('warn', `The plugin says ${pv}, the panel ${US.version}`, 'Run the installer again, then restart Resolve.');
            else add('ok', `JMG Ultra Studio ${US.version} plugin installed`, linked ? `Development copy, linked to the source folder (${dir}).` : dir);
            if (!fs.existsSync(path.join(dir, 'WorkflowIntegration.node'))) add('warn', 'Resolve’s connection file isn’t next to the plugin', 'Run the installer again: it copies WorkflowIntegration.node from DaVinci Resolve Studio.');
          }

          if (!resolve) {
            // the Resolve plugin on this computer too: its version next to Premiere's (nothing said when it isn't installed)
            const rv = resolvePluginVersion();
            if (rv) add(rv === US.version ? 'ok' : 'warn', `The Resolve plugin is installed too (${rv})`, rv === US.version ? '' : `Not the same version as this panel (${US.version}) – run the Resolve installer of this version so both match.`);
          }

          step(resolve ? 'Checking the Resolve commands' : 'Checking the Premiere scripts');
          let fns = [];
          try {
            fns = await US.host.call('listFns');
            // per tool, so it's clear which tool can't work yet
            const missing = US.tools.list().filter(d => !US.PAUSED_TOOLS.includes(d.id)).map(d => [d.name, (d.hostFns || []).filter(f => !fns.includes(f))]).filter(([, m]) => m.length);
            // the panel's own commands (Resolve-only ones only in Resolve)
            const core = (US.host.coreFns.both || []).concat(resolve ? US.host.coreFns.resolve || [] : []).filter(f => !fns.includes(f));
            if (core.length) missing.unshift(['The panel itself', core]);
            if (missing.length) add('bad', resolve ? 'Some tools are missing Resolve commands' : 'Some Premiere scripts didn’t load', missing.map(([name, m]) => `${name}: ${m.join(', ')}`).join(' · '));
            else add('ok', `All ${fns.length} Premiere commands loaded`);
          } catch (e) { add('bad', resolve ? 'The Resolve commands didn’t load' : 'Premiere scripts didn’t load', US.errors.explain(e).detail); }

          step('Checking disk access');
          try { const f = require('path').join(US.fsx.tempDir(), 'selftest.txt'); require('fs').writeFileSync(f, 'ok'); require('fs').unlinkSync(f); add('ok', 'Can save files', US.fsx.dataDir); }
          catch (e) { add('bad', 'Can’t save files', US.errors.explain(e).action); }

          let sample = [];
          if (US.ctx.project) { try { sample = await US.host.call('sampleItems', { max: 300 }); } catch (e) { /* reported below */ } }

          step('Testing sound analysis');
          // a clip long enough to time properly (10 s–10 min), else whatever has sound
          const audible = sample.filter(i => i.hasAudio && !i.offline && i.duration > 0);
          const withAudio = audible.filter(i => i.duration >= 10 && i.duration <= 600).sort((a, b) => Math.abs(a.duration - 60) - Math.abs(b.duration - 60))[0] || audible.sort((a, b) => b.duration - a.duration)[0];
          if (!withAudio) add('warn', 'Sound analysis not tested', 'No online clips with sound in this project yet.');
          else {
            try {
              const t0 = performance.now();
              const a = await US.audio.forItem(withAudio, { job });
              const secs = (performance.now() - t0) / 1000;
              const speed = a.duration / Math.max(0.05, secs);
              add('ok', `Sound analysis works (${US.fmtDur(a.duration)} of sound read in ${secs.toFixed(1)} s)`, a.duration >= 5 ? [`About ${Math.round(speed)}× real time, using “`, US.keep(withAudio.name), '”.'] : ['Using “', US.keep(withAudio.name), '” (too short to time).']);
            } catch (e) { const x = US.errors.explain(e); add('bad', 'Sound analysis failed', `${x.title} ${x.action}${x.detail ? ' (' + x.detail.slice(0, 160) + ')' : ''}`); }
          }

          step('Testing picture analysis');
          const vids = sample.filter(i => i.kind === 'video' && !i.offline);
          if (!vids.length) add('warn', 'Picture analysis not tested', 'No online video clips in this project yet.');
          else if (!US.vision) add('warn', 'Picture analysis not installed');
          else {
            let tested = 0, okN = 0, copyN = 0, failNames = [], why = '';
            for (const it of vids.slice(0, 6)) {
              tested++;
              try { const r = await US.vision.probe(it); if (r.ok) okN++; else { if (r.needsCopy) copyN++; failNames.push(it.name); why = why || r.reason || ''; } } catch (e) { failNames.push(it.name); why = why || US.errors.explain(e).detail; }
            }
            const fix = resolve ? 'Selects asks Resolve for small readable copies when it needs them.' : 'Selects makes small readable copies with Media Encoder when it needs them (or create H.264 proxies in Premiere).';
            // clips the panel can't decode itself (10-bit 4:2:2, HEVC, ProRes…) are fine if Media Encoder can make copies
            let copiesOk = false;
            if (copyN && okN + copyN === tested && US.vision.analysisPreset) { try { await US.vision.analysisPreset(); copiesOk = true; } catch (e) { /* preset missing: warn below */ } }
            if (okN === tested) add('ok', `Picture analysis works (${okN} of ${tested} sample clips readable)`);
            else if (copiesOk) add('ok', `Picture analysis works (${okN} of ${tested} sample clips read directly; ${copyN} through a quick copy Media Encoder makes automatically)`, ['Read through copies: ', US.keep(failNames.join(', ')), '. That’s normal for 10-bit, HEVC, ProRes and RAW footage.']);
            else if (okN) add('warn', `Picture analysis reads ${okN} of ${tested} sample clips directly`, ['Can’t read ', US.keep(failNames.join(', ')), `${why ? ' – ' + why : ''}. ${fix}`]);
            else add('warn', 'Picture analysis can’t read these clips directly', [US.keep(failNames.join(', ')), `${why ? ' – ' + why : ''}. ${fix}`]);
          }

          step('Checking Premiere presets');
          // Resolve: only when its commands have a presets check (render presets live in each project)
          if (!resolve || fns.includes('presets')) {
            try { const p = await US.host.call('presets'); const miss = Object.keys(p || {}).filter(k => !p[k]); if (miss.length) add('warn', 'Some Premiere presets are missing', miss.join(', ')); else add('ok', 'Premiere export presets found'); }
            catch (e) { add('bad', 'Couldn’t check presets', US.errors.explain(e).detail); }
          }

          step('Checking the AI (optional)');
          if (!US.ai || !US.ai.available()) add('ok', 'No AI key set – that’s fine', 'Everything works without one. A key adds AI to Story, Ask, Producer and translation – text only, unless you allow more for a project.');
          else {
            job.set({ who: 'ai', msg: 'Testing your AI key' });
            try { await US.ai.test(US.ai.provider()); add('ok', `${US.ai.label()} key works`); }
            catch (e) { const x = US.errors.explain(e); add('bad', `${US.ai.label()} key didn’t work`, `${x.title} ${x.action}${x.detail ? ' (' + x.detail.slice(0, 200) + ')' : ''}`); }
          }
          job.progress(1);
          const bad = rows.filter(r => r.state === 'bad').length;
          US.log(bad ? 'error' : 'ok', 'Setup check report', report(), 'home');
          return { summary: bad ? `${bad} problem${bad > 1 ? 's' : ''} found` : 'everything works' };
        });
      }

      return { el: v.el, onShow() { renderFeatured(); renderTiles(); renderCtx(); layout(); } };
    }
  });
})();
