/* JMG Ultra Studio – the guided tour (UI review, 18 Nov 2026): pop-ups that point at the real screen, one step at a
   time, with what it does, tips and suggestions. "Take the tour" is in Settings, in Search (⌘K), and offered once on
   first run; every tab has its own short tour (the ? at the top of the tab).

   The steps are data: js/tools/04-tour-steps.js (US.TOURS), or `tour: [...]` in a tool's own US.tools.register({...}).
   A step: { target, title, text, tip?, tool?, open? }  – `tool` is opened first (default: the tour's own tool), with
   `open` as its options when given (e.g. Story's {tab: 'transcripts'}).
   Targets: '@rail:story' (a rail place – or, with Classic rail, that place's first tool's button), '@tab:wiki' (a place's
   tab), '@head' (the open tab's title), '@search', '@settings', '@ai', '@project', '@status', '@log', '@reload',
   'text:Find the pauses' (the first button, title or label on the open tab with those words), or any CSS selector
   inside the open tab. dev/tests/tour.test.js fails when a tool has no tour or a step points at something that's gone –
   so a chat that adds or changes a tool updates its steps too. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;

  /** The tour for an id: the tool's own `tour`, else US.TOURS[id]. -> {title, steps} or null */
  function get(id) {
    if (id === 'full') return fullGuide();
    const d = US.tools.get(id), data = (US.TOURS || {})[id];
    // a step with app: 'premiere' (or 'resolve') is only for that editor
    const steps = ((d && d.tour) || (data && (data.steps || data)) || []).filter(s => !s.app || !US.app || !US.app.is || US.app.is(s.app));
    if (!steps.length) return null;
    return { id, title: (data && data.title) || (id === 'overview' ? 'Ultra Studio in a minute' : 'A tour of ' + (d ? d.name : id)), steps };
  }
  const has = id => !!get(id);
  /**
   * The full guide (the user's notes, 19 Nov 2026): everything, in the rail's order – each place, then every tab in it
   * step by step (Advanced's tools too), then the top bar and Settings. Made from the overview's steps and each tool's
   * own, so it is never out of date: change a tool's steps and the guide changes with them.
   */
  function fullGuide() {
    const ov = get('overview'); if (!ov) return null;
    const steps = [], of = id => { const t = get(id); return t ? t.steps.map(s => Object.assign({ tool: id }, s)) : []; };
    for (const p of US.PLACES || []) {
      const ids = p.id === 'advanced' ? (US.tools.get('advanced') ? ['advanced'].concat(US.ADVANCED_TOOLS.filter(id => US.tools.get(id))) : []) : US.placeTools(p.id).map(d => d.id);
      if (!ids.length) continue;
      const rail = ov.steps.find(s => s.target === '@rail:' + p.id);
      if (rail) steps.push(Object.assign({}, rail, { place: p.id, tool: null }));
      for (const id of ids) steps.push(...of(id));
    }
    // tools with a rail button of their own (no place claims them)
    for (const d of US.tools.list().filter(d => US.onRail(d) && !US.placeOf(d.id))) steps.push(...of(d.id));
    steps.push(...ov.steps.filter(s => !/^@rail:/.test(s.target)), ...of('settings'));
    return { id: 'full', title: 'The full guide', steps };
  }

  /** The open tab's root element. */
  const current = () => document.querySelector('.view > .tool:not(.hidden)') || document.querySelector('.view > :not(.hidden)');
  const visible = el => !!el && !el.closest('.hidden');
  /** A step's target -> an element on screen, or null. */
  function resolve(target) {
    if (!target || target === '@head') { const c = current(); return c && (c.querySelector('.tool-head') || c); }
    if (target === '@search') return document.querySelector('.header [data-search]');
    if (target === '@settings') return Array.from(document.querySelectorAll('.header .icon-btn')).find(b => b.title === 'Settings') || null;
    if (target === '@log') return Array.from(document.querySelectorAll('.header .icon-btn')).find(b => b.title === 'Activity log') || null;
    if (target === '@reload') return Array.from(document.querySelectorAll('.header .icon-btn')).find(b => /^Reload/.test(b.title)) || null;
    if (target === '@ai') return document.querySelector('.header .ai-chip');
    if (target === '@project') return document.querySelector('.header .ctx-chip');
    if (target === '@status') return document.querySelector('.status');
    if (target === '@tabs') { const t = document.querySelector('.place-tabs'); return t && !t.classList.contains('hidden') ? t : null; }
    let m;
    if ((m = /^@rail:(\w+)$/.exec(target))) {
      const byPlace = document.querySelector(`.rail .rail-btn[data-place="${m[1]}"]`);
      if (byPlace) return byPlace;
      // Classic rail: the button of the place's first tool (or a tool of that id)
      const p = (US.PLACES || []).find(x => x.id === m[1]);
      const ids = p ? (p.id === 'advanced' ? ['advanced'] : US.placeTools(p.id).map(d => d.id)) : [m[1]];
      for (const id of ids) { const b = document.querySelector(`.rail .rail-btn[data-id="${id}"]`); if (b) return b; }
      return null;
    }
    if ((m = /^@tab:([\w-]+)$/.exec(target))) {
      const t = document.querySelector(`.place-tabs:not(.hidden) .place-tab[data-tool="${m[1]}"]`);
      return t || document.querySelector(`.rail .rail-btn[data-id="${m[1]}"]`);   // Classic rail: the tool's own button
    }
    const root = current(); if (!root) return null;
    if ((m = /^text:(.+)$/.exec(target))) {
      const want = m[1].trim().toLowerCase();
      const els = root.querySelectorAll('button, .card-title, .section-title, .section-head, .field-label, .tile-name, .group-title, .empty-title, h2, h3, label');
      return Array.from(els).find(e => visible(e) && e.textContent.replace(/\s+/g, ' ').toLowerCase().includes(want)) || null;
    }
    try { return Array.from(root.querySelectorAll(target)).find(visible) || null; } catch (e) { return null; }
  }

  /* ---------- the pop-up ---------- */
  let run = null;   // {tour, i, el}
  function start(id, { at = 0 } = {}) {
    const tour = get(id); if (!tour) return false;
    stop();
    document.querySelectorAll('.tour-offer').forEach(e => e.remove());
    const ring = h('div.tour-ring'), card = h('div.tour-card', { role: 'dialog', 'aria-live': 'polite', style: { visibility: 'hidden' } });   // until it has its place
    const dim = ['top', 'left', 'right', 'bottom'].map(() => h('i.tour-dim'));   // four plain sheets round the ring: they only stretch, so moving the light costs nothing
    const el = h('div.tour-layer', dim, ring, card);
    document.body.appendChild(el);
    run = { tour, i: at, el, ring, card, dim };
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', placeNow);
    show();
    return true;
  }
  function stop() {
    if (!run) return;
    US.motion.leave(run.el, [{ opacity: 1 }, { opacity: 0 }], { z: 70 }); document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', placeNow); clearTimeout(run.soon); clearTimeout(run.again);
    run = null;
  }
  // keys typed into a field, or Enter on a focused button (Skip, Back…), do what they normally do
  const OWN_KEYS = 'input, textarea, select, button, a[href], [contenteditable=""], [contenteditable="true"], [role="button"]';
  function onKey(e) {
    if (!run) return;
    const t = e.target;
    if (e.key !== 'Escape' && t && t.closest && t.closest(OWN_KEYS)) return;
    if (e.key === 'Escape') { e.preventDefault(); stop(); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  }
  function go(d) { if (!run) return; const n = run.i + d; if (n < 0) return; if (n >= run.tour.steps.length) return stop(); run.i = n; show(); }
  function show() {
    const { tour, i, card } = run, s = tour.steps[i];
    const tool = s.tool || (tour.id !== 'overview' ? tour.id : null);
    if (tool && US.tools.get(tool) && (s.open || US.tools.current !== tool)) US.tools.open(tool, s.open);   // s.open: how to open it, e.g. {tab: 'transcripts'}
    if (s.place && US.openPlace) US.openPlace(s.place);
    US.clear(card);
    const last = i === tour.steps.length - 1;
    card.append(...[
      h('div.tour-count', `${i + 1} of ${tour.steps.length} · ${tour.title}`),
      h('div.tour-title', s.title),
      h('div.tour-text', s.text),
      s.tip ? h('div.tour-tip', US.icon('spark', 13), h('span', s.tip)) : null,
      h('div.tour-buttons',
        ui.button('Skip', { kind: 'ghost', small: true, onClick: stop }),
        h('span.grow'),
        i > 0 ? ui.button('Back', { small: true, onClick: () => go(-1) }) : null,
        ui.button(last ? 'Done' : 'Next', { kind: 'primary', small: true, onClick: () => go(1) }))].filter(Boolean));
    clearTimeout(run.soon); clearTimeout(run.again);
    run.soon = setTimeout(() => { place(); if (run && US.motion.on()) run.again = setTimeout(place, US.motion.T.settle + 60); }, 30);   // after the tab has drawn – and once more when anything in it that moved is where it stays
  }
  /** Ring round the target and the card next to it (below, else above), kept inside the panel. */
  const placeNow = () => place(true);
  function place(still) {
    if (!run) return;
    const { card } = run;
    if (still === true || card.style.visibility) putAt(true); else US.motion.glide(() => [card], () => putAt(false));   // the card glides from step to step
    card.style.visibility = '';
  }
  /** The light: the four sheets leave a hole where the ring is. */
  function light(r, still) {
    const W = window.innerWidth, H = window.innerHeight, in0 = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
    const l = r && in0(r.left, W), t = r && in0(r.top, H), x = r && in0(r.left + r.width, W), y = r && in0(r.top + r.height, H);
    const at = r && [[0, 0, W, t], [0, t, l, y - t], [x, t, W - x, y - t], [0, y, W, H - y]];
    run.dim.forEach((d, i) => { d.style.transition = still ? 'none' : ''; d.style.opacity = r ? '' : '0'; if (at) { const [a, b, w, hh] = at[i]; d.style.transform = `translate(${a}px,${b}px) scale(${w / W},${hh / H})`; } });
  }
  function putAt(still) {
    const s = run.tour.steps[run.i], el = resolve(s.target), { ring, card } = run;
    run.target = el;
    const W = window.innerWidth, H = window.innerHeight;
    if (!el) { ring.style.display = 'none'; light(null, still); card.style.left = Math.max(8, (W - card.offsetWidth) / 2) + 'px'; card.style.top = Math.max(8, (H - card.offsetHeight) / 3) + 'px'; return; }
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect(), pad = 4;
    const b = { left: Math.round(r.left - pad), top: Math.round(r.top - pad), width: Math.round(r.width + pad * 2), height: Math.round(r.height + pad * 2) }, at = JSON.stringify(b);
    light(b, still);
    Object.assign(ring.style, { display: 'block', left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' });
    if (!still && run.at !== at) US.motion.play(ring, [{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 1, transform: 'none' }], { t: 'move', delay: 90, key: 'enter' });   // the line lands as the light arrives
    run.at = at;
    const cw = Math.min(320, W - 16); card.style.width = cw + 'px';
    const ch = card.offsetHeight || 160;   // measured at the width it will have
    let left = r.right + 12 + cw < W && r.width < 80 ? r.right + 12 : Math.min(Math.max(8, r.left), W - cw - 8);
    let top = r.width < 80 && r.right + 12 + cw < W ? Math.min(Math.max(8, r.top - 8), H - ch - 8) : (r.bottom + 12 + ch < H ? r.bottom + 12 : Math.max(8, r.top - ch - 12));
    card.style.left = left + 'px'; card.style.top = top + 'px';
  }

  /** A short offer, once, on the first run: a strip above the tab, so it never covers a button or a message. */
  function offerOnce() {
    if (US.settings.get('tour.offered', false)) return;
    US.settings.set('tour.offered', true);
    const el = h('div.tour-offer',
      h('div.tour-text', 'See where everything is in a one-minute tour?'),
      h('div.tour-buttons', ui.button('Not now', { kind: 'ghost', small: true, onClick: () => el.remove() }),
        ui.button('Take the tour', { kind: 'primary', small: true, onClick: () => { el.remove(); start('overview'); } })));
    const content = document.querySelector('#app .content');
    if (content) content.prepend(el); else document.body.appendChild(el);
  }
  US.bus.on('ready', () => setTimeout(offerOnce, 1200));

  /** Tours as a list for Settings and Search: the overview first, then each tool with steps. */
  function list() {
    const tools = US.tools.list().filter(d => (!d.hidden || d.id === 'settings') && has(d.id));
    return [{ id: 'overview', name: get('overview') ? get('overview').title : 'Overview' }].filter(t => has(t.id)).concat(tools.map(d => ({ id: d.id, name: d.name })));
  }
  US.tour = { start, stop, get, has, list, resolve, get running() { return run && { id: run.tour.id, i: run.i, target: run.target, step: run.tour.steps[run.i] }; }, next: () => go(1), back: () => go(-1), place };

  // Search (⌘K): "Take the tour" and a tour for each tab
  if (US.search) US.search.add(q => {
    const out = [{ kind: 'help', id: 'tour:overview', title: 'Take the tour', detail: 'A one-minute tour of Ultra Studio', icon: 'info', words: 'help tour guide tutorial learn how', boost: 50, run: () => start('overview') },
      { kind: 'help', id: 'tour:full', title: 'Full guide', detail: 'A walk through every tab and tool, step by step', icon: 'info', words: 'help tour guide tutorial learn how complete walkthrough everything', boost: 40, run: () => start('full') }];
    if (q) for (const t of list().filter(t => t.id !== 'overview')) out.push({ kind: 'help', id: 'tour:' + t.id, title: 'Tour: ' + t.name, detail: 'What this tab does, step by step', icon: 'info', words: 'help tour guide tutorial', run: () => start(t.id) });
    return out;
  });
})();
