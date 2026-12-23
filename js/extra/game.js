/* JMG Ultra Studio – the hidden games (Settings › Have a code? › game): a menu, and the screen every game shares –
   start, pause, score, ending, mouse and keys. Our own little games, made for Ultra Studio. Plain canvas: no libraries,
   no pictures, no sounds. Nothing here loads at start-up: this file is read when the code is typed, and each game's own
   file (js/extra/games/<id>.js) when it is first played. Best scores are kept in this computer's settings.

   A game: { id, name, icon, line, how, height, arrows, letters, ranks: [[score, title, line]],
             fresh(rand) -> state {t, score, lives, over, msg, msgT, pops, shake}, step(state, dt, input), draw(kit, state, input), tally(state) }
   input: { x, y (on the canvas), hold, mouse (held with the mouse, not Space), taps: [{x, y}], keys: {ArrowUp: true…}, typed: 'abc' } */
(function () {
  'use strict';
  const US = window.US, h = US.h, W = 560;
  const MENU = [
    { id: 'rough-cut', name: 'Rough Cut', icon: '✂️', line: 'Keep the good takes. Dodge the coughs.' },
    { id: 'boom', name: 'Boom!', icon: '🎤', line: 'Get the mic close. Never, ever in shot.' },
    { id: 'one-more-note', name: 'One More Note', icon: '📝', line: 'The client has feedback. All of it.' },
    { id: 'focus-puller', name: 'Focus Puller', icon: '👁️', line: 'He moves. You turn the ring. He moves again.' },
    { id: 'render-run', name: 'Render Run', icon: '🏃', line: '99% done. 99% done. 99% done.' }
  ];
  const defs = {};

  /* ---------- what the games share ---------- */
  const base = rand => ({ t: 0, score: 0, lives: 3, over: false, best: 0, pops: [], shake: 0, msg: '', msgT: 0, rand: rand || Math.random });
  const say = (s, text, secs) => { s.msg = text; s.msgT = secs || 1.6; };
  const pop = (s, text, hue, x, y) => { s.pops.push({ text, hue, x, y, t: 0.8 }); };
  /** The clock, messages and floating scores; every game calls it first. */
  function tick(s, dt) { s.t += dt; s.msgT -= dt; s.shake = Math.max(0, s.shake - dt); for (const p of s.pops) p.t -= dt; s.pops = s.pops.filter(p => p.t > 0); }
  /** One of three chances gone. */
  function strike(s, text) { s.lives--; s.shake = 0.35; say(s, text, 2); if (s.lives <= 0) { s.lives = 0; s.over = true; s.best = Math.max(s.best, Math.round(s.score)); } }
  const pick = (s, list) => list[Math.min(list.length - 1, Math.floor(s.rand() * list.length))];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rank = (def, score) => def.ranks.filter(r => score >= r[0]).pop();
  const bestKey = id => (id === 'rough-cut' ? 'game.best' : 'game.best.' + id);
  const best = id => +US.settings.get(bestKey(id), 0) || 0;

  /** The pens a game draws with. */
  function makeKit(g, css, H, dpr, still) {
    const kit = { g, css, W, H, dpr, still,
      font(px, w) { g.font = `${w || 600} ${px}px system-ui, sans-serif`; },
      text(t, x, y, colour, align) { g.fillStyle = colour; g.textAlign = align || 'left'; g.fillText(t, x, y); },
      box(x, y, w, hh, r, colour) { r = Math.min(r, w / 2, hh / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); if (colour) { g.fillStyle = colour; g.fill(); } },
      dot(x, y, r, colour) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); g.fillStyle = colour; g.fill(); },
      fade(y0, y1, a, b) { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; }
    };
    return kit;
  }
  function paint(kit, def, s, input, paused) {
    const { g, css, H, font, text, still } = kit;
    g.clearRect(0, 0, W, H); g.textBaseline = 'middle';
    g.save(); if (s.shake > 0 && !still && !s.over && !paused) g.translate(Math.sin(s.shake * 70) * 5 * (s.shake / 0.35), Math.cos(s.shake * 55) * 2);
    def.draw(kit, s, input);
    font(15, 700);
    for (const p of s.pops) { g.globalAlpha = Math.min(1, p.t * 2.5); text(p.text, p.x, p.y - (still ? 0 : (0.8 - p.t) * 24), css[p.hue] || css.text, 'center'); }
    g.globalAlpha = 1; g.restore();
    const ink = def.ink || css.text, ink2 = def.ink ? 'rgba(255,255,255,.75)' : css.text2;
    font(16, 700); text(String(Math.round(s.score)), W - 12, 18, ink, 'right');
    font(12); text(`best ${Math.max(s.best, Math.round(s.score))} · patience ${'●'.repeat(s.lives)}${'○'.repeat(3 - s.lives)}`, W - 12, 37, ink2, 'right');
    if (s.over || paused) {
      const mid = (t, y, c) => text(t, W / 2, y, c, 'center'), top = (H - 250) / 2;
      g.globalAlpha = 0.93; g.fillStyle = css.bg; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      if (s.over) {
        const r = rank(def, Math.round(s.score));
        font(12); mid('THAT’S A WRAP – YOU ARE', top + 42, css.text2); font(24, 700); mid(r[1], top + 70, css.text); font(13); mid(r[2], top + 97, css.text2);
        font(30, 700); mid(String(Math.round(s.score)), top + 135, s.record ? css.gold : css.text);
        font(12); mid(s.record ? '★ A new best' : `best ${s.best}`, top + 160, s.record ? css.gold : css.text2);
        mid(def.tally(s), top + 186, css.text2); mid('Space or click for take two', top + 218, css.text);
      } else {
        font(24, 700); mid(s.t ? 'Paused' : def.name, top + 88, css.text); font(13); mid(s.t ? 'The client is on the phone.' : def.line, top + 118, css.text2);
        font(12); mid(s.t ? 'Space or click to carry on' : 'Space or click to start', top + 156, css.text);
      }
    } else if (s.msgT > 0 && s.msg) {
      font(13, 700); const w = g.measureText ? (g.measureText(s.msg) || {}).width || 200 : 200, y = def.msgY || 54;
      g.globalAlpha = Math.min(1, s.msgT * 3) * 0.8; kit.box(W / 2 - w / 2 - 10, y - 12, w + 20, 24, 12, css.bg); g.globalAlpha = Math.min(1, s.msgT * 3); text(s.msg, W / 2, y, css.text, 'center'); g.globalAlpha = 1;
    }
  }

  /* ---------- playing ---------- */
  function play(id) {
    const def = defs[id], H = def.height || 300;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));   // sharp on a Retina screen
    const canvas = h('canvas.game-canvas', { width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true' });
    const g = canvas.getContext && canvas.getContext('2d'); if (g && g.scale) g.scale(dpr, dpr);
    const cs = getComputedStyle(document.documentElement), v = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
    const css = { bg: v('--bg', '#1e1e1e'), surface: v('--surface-2', '#333'), text: v('--text', '#eee'), text2: v('--text-2', '#aaa'), ok: v('--ok', '#3ecf8e'), err: v('--err', '#ff6363'), accent: v('--accent', '#7c6cf0'), accentHi: v('--accent-hi', '#9284ff'), gold: '#f5b942', coffee: '#c49a6c' };
    const still = !!(US.motion ? !US.motion.wanted() || US.motion.reduced() : window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const kit = g && makeKit(g, css, H, dpr, still);
    // the keys go to a box nobody sees: Premiere leaves the keyboard alone while something in a panel is being typed in
    const box = h('input.game-keys', { type: 'text', autocomplete: 'off', spellcheck: false, 'aria-label': `${def.name}: ${def.how}`, oninput: () => { box.value = ''; } });
    const grab = () => { if (box.focus) box.focus({ preventScroll: true }); };
    const input = { x: W / 2, y: H / 2, hold: false, mouse: false, taps: [], keys: {}, typed: '' };
    let s, paused, last = 0, alive = true, seen = false, ended = 0;
    const calm = () => { input.hold = false; input.taps = []; input.typed = ''; input.keys = {}; };
    const again = wait => { s = def.fresh(); s.best = best(id); paused = !!wait; calm(); };
    again(true);
    const pause = () => { calm(); if (!s.over) paused = true; };
    // a moment after the end before a press starts again: the last press would otherwise skip the score
    const down = tap => { if (s.over) { if (performance.now() - ended > 700) again(); } else if (paused) paused = false; else { input.hold = true; input.mouse = tap; if (tap) input.taps.push({ x: input.x, y: input.y }); } };
    const up = () => { input.hold = false; };
    const at = e => { const r = canvas.getBoundingClientRect(); if (r.width) { input.x = clamp((e.clientX - r.left) * W / r.width, 0, W); input.y = clamp((e.clientY - r.top) * H / r.height, 0, H); } };
    const key = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const space = e.code === 'Space' || e.key === ' ', p = /^p$/i.test(e.key), arrow = def.arrows && /^Arrow/.test(e.key), letter = def.letters && /^[a-z]$/i.test(e.key) && !p;
      if (!space && !p && !arrow && !letter) { if (e.key.length === 1 || /^(Delete|Backspace|Arrow\w+)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); } return; }   // any other key does nothing at all
      e.preventDefault(); e.stopPropagation();
      const press = e.type === 'keydown';
      if (arrow) { input.keys[e.key] = press && !paused; return; }
      if (press && e.repeat) return;
      if (space) { if (press) down(false); else up(); } else if (press && p) { if (paused) paused = false; else pause(); } else if (press && letter && !paused) input.typed += e.key.toLowerCase();
    };
    canvas.addEventListener('mousemove', at);
    canvas.addEventListener('mousedown', e => { e.preventDefault(); grab(); at(e); down(true); });
    window.addEventListener('mouseup', up); window.addEventListener('blur', pause);
    document.addEventListener('keydown', key, true); document.addEventListener('keyup', key, true);
    window.addEventListener('pagehide', stop); US.host.holdKeys(true);
    function stop() { if (!alive) return; alive = false; US.host.holdKeys(false); window.removeEventListener('pagehide', stop); window.removeEventListener('mouseup', up); window.removeEventListener('blur', pause); document.removeEventListener('keydown', key, true); document.removeEventListener('keyup', key, true); }
    (function frame(now) {
      if (!alive) return;
      if (canvas.isConnected) seen = true; else if (seen) return stop();   // the window was closed
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now;
      if (document.hidden) pause();
      if (seen && document.activeElement === document.body) grab();
      if (!paused && !s.over) {
        def.step(s, dt, input); input.taps = []; input.typed = '';
        if (s.over) { calm(); ended = performance.now(); s.record = s.best > best(id); if (s.record) US.settings.set(bestKey(id), s.best); }
      }
      if (kit) paint(kit, def, s, input, paused);
      requestAnimationFrame(frame);
    })(0);
    const shut = US.ui.modal({ title: def.name, wide: true,
      body: h('div.game-wrap', canvas, box, h('div.field-hint', def.how + ' P pauses.')),
      buttons: [{ label: 'All games', value: 'menu', kind: 'ghost' }, { label: 'Back to work', value: 1, kind: 'primary' }] }).then(x => { stop(); if (x === 'menu') open(); });
    setTimeout(grab, 50);
    return { canvas, stop, shut, input, def, get state() { return s; }, get paused() { return paused; }, set paused(x) { paused = x; } };
  }

  /* ---------- the menu ---------- */
  function open() {
    let chosen = '';
    const grid = h('div.game-menu', MENU.map(m => h('button.game-card', { dataset: { game: m.id }, onclick: () => { chosen = m.id; const b = grid.closest('.modal').querySelector('.modal-buttons .btn'); if (b) b.click(); } },
      h('span.game-icon', { 'aria-hidden': 'true' }, m.icon), h('span.game-text', h('strong', m.name), h('span', m.line), h('small', best(m.id) ? `Best ${best(m.id)}` : 'Not played yet')))));
    US.ui.modal({ title: 'Take five', wide: true, body: h('div', h('div.muted.game-menu-line', 'The render’s going anyway.'), grid), buttons: [{ label: 'Back to work', value: 1, kind: 'primary' }] }).then(async () => {
      if (!chosen) return;
      try { if (!defs[chosen]) await US.loadScript(`js/extra/games/${chosen}.js`); play(chosen); }
      catch (e) { US.ui.toast({ type: 'warn', title: 'That game couldn’t be opened.', timeout: 3000 }); }
    });
    setTimeout(() => { const c = grid.querySelector('button'); if (c) c.focus(); }, 50);
  }

  US.game = { open, play, defs, MENU, add: def => { defs[def.id] = def; }, rank, paint, makeKit, base, tick, say, pop, strike, pick, clamp };
})();
