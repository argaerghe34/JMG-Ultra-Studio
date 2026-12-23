/* JMG Ultra Studio – the logo in the top bar comes alive (js/core/app.js reads this file the first time the pointer
   reaches it, or when a long export has finished). A click rolls the cut. The hidden extras, chosen by the user on
   23 Dec 2026: right-click (without the cut), Option-scroll (make it bigger), hold (line up the cut), double-click the
   status dot (after we'd cut), click the version number (final_FINAL), and a tick when a long export is done.
   Only drawing: nothing here touches the project, and the status line is left to the real jobs. */
(function () {
  'use strict';
  const US = window.US, h = US.h, NS = 'http://www.w3.org/2000/svg';
  const SPRING = 'cubic-bezier(.3,1.7,.5,1)', OUT = 'cubic-bezier(.2,.8,.3,1)';
  const X = x => `translateX(${x}px)`;
  // Settings › Layout › Animations, or the computer’s own setting (js/core/motion.js)
  const still = () => !!(US.motion ? !US.motion.wanted() || US.motion.reduced() : window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const mark = () => document.querySelector('.header .brand-mark');

  /* ---------- the drawing ---------- */
  /** The logo with its six clips as separate shapes, so that each can move. It looks exactly the same. */
  function split(svg) {
    if (svg.querySelectorAll('path').length === 2) {
      Array.from(svg.querySelectorAll('path')).forEach(p => {
        p.getAttribute('d').split('M').filter(Boolean).forEach(d => p.before(shape('path', { class: p.getAttribute('class'), d: 'M' + d })));
        p.remove();
      });
    }
    return svg;
  }
  function shape(tag, at) { const e = document.createElementNS(NS, tag); Object.keys(at).forEach(k => e.setAttribute(k, at[k])); return e; }
  /** A shape that's only there for the show: `rest` takes it away again. */
  function add(svg, tag, at) { const e = shape(tag, Object.assign({}, at, { class: ('logo-extra ' + (at.class || '')).trim() })); svg.append(e); return e; }
  const clips = svg => { const own = c => Array.from(svg.querySelectorAll('path.' + c + ':not(.logo-extra)')); return { before: own('logo-before'), after: own('logo-after') }; };
  const both = svg => { const p = clips(svg); return p.before.concat(p.after); };
  const rowsOf = svg => { const p = clips(svg); return [0, 1, 2].map(i => [p.before[i], p.after[i]]); };
  function rest(svg) {
    svg.getAnimations({ subtree: true }).forEach(a => a.cancel());
    svg.querySelectorAll('.logo-extra').forEach(e => e.remove());
    both(svg).forEach(e => { e.style.transform = ''; });
  }

  /* ---------- a click: roll the cut ---------- */
  /** 0 to 1 as a spring that overshoots: w is how fast, z how soon it settles. */
  function spring(ms, w, z) {
    if (ms <= 0) return 0;
    const t = ms / 1000, d = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t));
  }
  /** The cut slides left, right and settles, while the clips' outer ends stay where they are – a roll edit. */
  function roll(svg) {
    const p = clips(svg), D = 680;
    p.before.forEach((b, i) => {
      const a = p.after[i], B = b.getBBox(), A = a.getBBox(), id = US.uid('roll-'), half = B.height / 2;
      const win = add(svg, 'clipPath', { id }), outline = shape('path', { d: b.getAttribute('d').replace(/(L[\d. ]+)(L[\d. ]+)(?=L[\d. ]+Q)/, a.getAttribute('d').replace('M', 'L').replace(/Z\s*$/, '')) });
      win.append(outline);
      const g = add(svg, 'g', { 'clip-path': `url(#${id})` }), top = B.y, bot = B.y + B.height, r = B.x + B.width;
      const sides = [['logo-before', `M${B.x - 300} ${top}L${r} ${top}L${r - half} ${bot}L${B.x - 300} ${bot}Z`],
        ['logo-after', `M${A.x + half} ${top}L${A.x + A.width + 300} ${top}L${A.x + A.width + 300} ${bot}L${A.x} ${bot}Z`]].map(([cls, d]) => { const e = shape('path', { class: 'logo-extra ' + cls, d }); g.append(e); return e; });
      const frames = [];
      for (let k = 0; k <= 68; k++) {
        const t = k * 10, at = t - i * 30, end = Math.max(0, Math.min(1, (D - t) / 90));
        frames.push({ transform: X((end * end * (3 - 2 * end) * (-64 * spring(at, 27, .55) + 112 * spring(at - 170, 27, .55) - 48 * spring(at - 370, 27, .55))).toFixed(2)) });
      }
      const run = sides.map(e => e.animate(frames, { duration: D, easing: 'linear' }));
      [a, b].forEach(e => e.animate([{ opacity: 0 }, { opacity: 0 }], { duration: D }));
      if (i === 2) run[0].onfinish = () => svg.querySelectorAll('.logo-extra').forEach(e => e.remove());
    });
  }
  /** A blade of light down the cut, and the two sides jump apart. */
  function slice(svg) {
    const p = clips(svg), l = add(svg, 'line', { x1: 396, y1: -24, x2: 116, y2: 536, stroke: '#fff', 'stroke-width': 26, 'stroke-linecap': 'round', pathLength: 1, 'stroke-dasharray': '1 1' });
    l.animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: .55 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'both' }).onfinish = () => l.remove();
    [[p.before, -84], [p.after, 84]].forEach(([side, x]) => side.forEach(e => e.animate([{ transform: X(0) }, { transform: X(x), offset: .34, easing: 'cubic-bezier(.4,1.5,.5,1)' }, { transform: X(0) }], { duration: 500, delay: 170, easing: OUT })));
  }

  /* ---------- the stage: the logo steps out of the top bar, large enough to see ---------- */
  let show = null;   // the scene that's on; only one at a time
  function close() { if (show) show.close(); }
  /** The card takes the clicks on it – what is under it can't be seen: the game's (s.stop), or else one that puts it away.
      The rest of the panel can be used all the while. */
  function stage() {
    close();
    const svg = split(US.logo(96)), dot = h('span.logo-dot'), who = h('b'), msg = h('span');
    svg.style.overflow = 'visible';
    const el = h('div.logo-stage', { role: 'status' }, h('div.logo-stage-art', svg), h('div.logo-stage-text', dot, h('div', who, msg)));
    const m = mark(), box = m ? m.getBoundingClientRect() : { left: 12, bottom: 30 };
    el.style.left = Math.max(8, box.left - 4) + 'px'; el.style.top = box.bottom + 14 + 'px';
    document.body.appendChild(el);
    el.animate([{ opacity: 0, transform: 'translateY(-14px) scale(.4)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,1.3,.4,1)' });
    const timers = [], key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key, true);
    const s = { svg, el, live: true,
      say(a, b) { who.textContent = a; msg.textContent = b || ''; },
      rec(on) { dot.classList.toggle('on', !!on); },
      at(ms, f) { timers.push(setTimeout(f, ms)); },
      close() {
        if (!s.live) return; s.live = false; if (show === s) show = null;
        timers.forEach(clearTimeout); document.removeEventListener('keydown', key, true);
        el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px) scale(.4)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
        setTimeout(() => el.remove(), 180);
      } };
    let away = false;
    el.addEventListener('pointerdown', e => { e.preventDefault(); away = !s.stop; if (s.stop) s.stop(); });
    el.addEventListener('click', () => { if (away) s.close(); });   // not the click that ends the game: its verdict is worth reading
    return (show = s);
  }
  const go = (e, frames, ms, o) => e.animate(frames, Object.assign({ duration: ms, easing: OUT, fill: 'both' }, o || {}));

  /* ---------- right-click: "can we see it without the cut?" ---------- */
  function withoutCut() {
    if (still()) return;
    const s = stage(), THIN = .56, p = clips(s.svg), T = [];
    const m = (x, k, y, t) => `translate(${x}px,${(y || 0) * (1 - (t == null ? 1 : t))}px) scale(${k},${t == null ? 1 : t})`;
    s.say('Quick note', 'Can we see it without the cut?');
    p.before.forEach((b, i) => {
      const a = p.after[i], d = a.getAttribute('d'), B = b.getBBox(), A = a.getBBox();
      const shut = (+/^M([\d.]+)/.exec(d)[1] - B.x - B.width) / 2 + 12, y = A.y + A.height / 2, l = B.x + shut, k = 424 / (A.x + A.width - shut - l), tx = 44 - k * l;
      const dark = add(s.svg, 'path', { d, class: 'logo-before', opacity: 0 });
      T.push([b, shut, k, tx, y, ''], [a, -shut, k, tx, y, 'light'], [dark, -shut, k, tx, y, 'dark']);
    });
    s.at(1000, () => T.forEach(([e, x, k, tx, y, part]) => {
      go(e, [{ transform: m(0, 1) }, { transform: m(x, 1), offset: .3, easing: 'linear' }, { transform: m(x, 1), offset: .55, easing: 'cubic-bezier(.3,1.4,.5,1)' }, { transform: m(tx + k * x, k, y, THIN) }], 800, { easing: 'ease-in' });
      if (part === 'dark') go(e, [{ opacity: 0 }, { opacity: 1 }], 180, { delay: 260 });
      if (part === 'light') go(e, [{ opacity: 1 }, { opacity: 0 }], 1, { delay: 440 });
    }));
    s.at(2000, () => s.say('Without the cut', 'It’s a menu.'));
    s.at(3700, () => {
      s.say('Cut’s back in', 'Good note, though.');
      T.forEach(([e, x, k, tx, y, part]) => {
        go(e, [{ transform: m(tx + k * x, k, y, THIN) }, { transform: m(0, 1) }], 260);
        if (part === 'dark') go(e, [{ opacity: 1 }, { opacity: 0 }], 160);
        if (part === 'light') go(e, [{ opacity: 0 }, { opacity: 1 }], 1);
      });
      slice(s.svg);
    });
    s.at(5400, s.close);
  }

  /* ---------- double-click the status dot: the best line comes after the cut ---------- */
  function afterCut() {
    if (still()) return;
    const s = stage(), star = clips(s.svg).after[1], others = both(s.svg).filter(e => e !== star), M = (x, y) => `translate(${x}px,${y}px)`;
    s.rec(true); s.say('Rolling', '“Yes. It was… nice.”');
    go(star, [0, 22, 0, 0, 22, 0].map(x => ({ transform: M(x, 0) })), 900, { delay: 250, easing: 'linear' });
    s.at(1500, () => { s.rec(false); s.say('And cut', 'Lovely, thank you.'); others.forEach(e => go(e, [{ transform: M(0, 0), opacity: 1 }, { transform: M(0, 16), opacity: .25 }], 350)); });
    s.at(2500, () => { s.say('Not rolling', '“And that’s when I found the letters.”'); go(star, [0, 80, 48, 88, 52, 84, 48, 90, 56, 80].map((x, i) => ({ transform: M(x, i % 2 ? -14 : 0) })), 1500, { easing: 'linear' }); });
    s.at(4150, () => {
      s.rec(true); s.say('Rolling!', '“Sorry, what was I saying?”');
      others.forEach(e => go(e, [{ transform: M(0, 16), opacity: .25 }, { transform: M(0, -44), opacity: 1, offset: .4, easing: 'ease-in' }, { transform: M(0, 0), opacity: 1 }], 340));
      go(star, [{ transform: M(80, -14) }, { transform: M(0, 0) }], 260, { delay: 120 });
    });
    s.at(5900, s.close);
  }

  /* ---------- hold the logo: line up the cut ---------- */
  const WAVE = [2400, 2000, 1700], START = [.6, 2.6, 4.4], NAMES = ['Top track', 'Middle track', 'Bottom track'], NEAR = 18, FRAME = 34;
  /** What it says for where the three tracks stopped (null = never stopped). */
  function verdict(at) {
    if (at.some(v => v === null)) return ['Out of sync', 'It happens.'];
    const off = at.reduce((n, v) => n + (Math.abs(v) < NEAR ? 0 : Math.max(1, Math.round(Math.abs(v) / FRAME))), 0);
    return off ? [off === 1 ? 'One frame out' : off + ' frames out', off < 4 ? 'Nobody will notice.' : 'Call it a style.'] : ['Frame accurate', 'Every track.'];
  }
  function lineUp() {
    if (still()) return;
    const s = stage(), rows = rowsOf(s.svg), at = [null, null, null], now = [0, 0, 0], t0 = performance.now();
    let n = 0;
    const blade = add(s.svg, 'line', { x1: 396, y1: -24, x2: 116, y2: 536, stroke: 'currentColor', 'stroke-width': 12, 'stroke-linecap': 'round' });
    const put = (i, x) => rows[i].forEach(e => { e.style.transform = X(x); });
    const hint = () => s.say(NAMES[n], 'Click when the cut lines up.');
    const end = () => {
      s.stop = null; const [a, b] = verdict(at), good = a === 'Frame accurate'; s.say(a, b);
      s.at(good ? 250 : 900, () => {
        blade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' });
        rows.forEach((r, i) => r.forEach((e, side) => {
          const x = at[i] === null ? now[i] : at[i]; e.style.transform = '';
          e.animate(good ? [{ transform: X(x) }, { transform: X(side ? 70 : -70), offset: .3, easing: SPRING }, { transform: X(0) }] : [{ transform: X(x) }, { transform: X(0) }],
            { duration: good ? 520 : 380, delay: good ? 0 : i * 60, easing: good ? OUT : SPRING, fill: 'backwards' });
        }));
      });
      s.at(2900, s.close);
    };
    s.stop = () => {
      at[n] = Math.abs(now[n]) < NEAR ? 0 : now[n]; put(n, at[n]);
      rows[n].forEach(e => e.animate([{ transform: `translate(${at[n]}px,-22px)` }, { transform: X(at[n]) }], { duration: 200, easing: SPRING }));
      n++; if (n < 3) hint(); else end();
    };
    const tick = t => {
      if (!s.live || !s.stop) return;
      t = Math.max(t, t0);
      if (t - t0 > 9000) return end();   // it gives up politely
      for (let i = n; i < 3; i++) { now[i] = 130 * Math.sin((t - t0) / WAVE[i] * 2 * Math.PI + START[i]) * Math.min(1, (t - t0) / 250); put(i, now[i]); }
      requestAnimationFrame(tick);
    };
    hint(); requestAnimationFrame(tick);
  }

  /* ---------- Option-scroll: make the logo bigger ---------- */
  const NOTES = ['Could the logo be a bit bigger?', 'A bit bigger.', 'It’s still quite small.', 'Nearly.'];
  let big = null;
  function bigger() {
    if (still()) return;
    const m = mark(); if (!m) return;
    const now = performance.now();
    if (!big) {
      close();
      const box = m.getBoundingClientRect(), svg = US.logo(400), el = h('div.logo-big', svg), note = h('div.logo-note', { role: 'status' }, h('b'), h('span'));
      const full = Math.max(120, Math.min(window.innerWidth - box.left - 12, window.innerHeight - box.top - 60, 400));
      Object.assign(el.style, { left: box.left + 'px', top: box.top + 'px' });
      document.body.append(el, note); m.style.opacity = '0';
      big = { el, note, n: 0, size: 22, last: -1e9, sizes: [.16, .34, .64, 1].map(k => Math.max(34, full * k)), timer: 0 };
    }
    if (big.n >= 4 || big.done || now - big.last < 450) return;
    big.last = now; scale(big.sizes[big.n], 380, SPRING); say(big.n + 1, NOTES[big.n]); big.n++;
    clearTimeout(big.timer);
    big.timer = setTimeout(() => {
      big.done = true; say(big.n + 1, 'Actually, the first one was better.'); scale(22, 420, 'cubic-bezier(.3,1.25,.5,1)');
      setTimeout(() => { m.style.opacity = ''; big.el.remove(); }, 430);
      setTimeout(() => { big.note.remove(); big = null; }, 2100);
    }, 1700);
    function say(i, t) { big.note.firstChild.textContent = 'Note ' + i; big.note.lastChild.textContent = t; }
    function scale(to, ms, easing) { const f = v => `scale(${v / 400})`; big.el.animate([{ transform: f(big.size) }, { transform: f(to) }], { duration: ms, easing, fill: 'forwards' }); big.size = to; }
  }

  /* ---------- the version number: how everybody names an export ---------- */
  const FINALS = ['final', 'final_v2', 'final_FINAL', 'final_FINAL_client notes', 'final_FINAL_use this one', 'final_FINAL_use this one (1)'];
  let named = -1, nameTimer = 0;
  function rename(el) {
    const real = `v${US.version}`;
    named = (named + 1) % FINALS.length; el.textContent = FINALS[named];
    if (el.animate && !still()) el.animate([{ opacity: .2 }, { opacity: 1 }], { duration: 160 });
    clearTimeout(nameTimer); nameTimer = setTimeout(() => { named = -1; el.textContent = real; }, 2600);
  }

  /* ---------- a long export is done: all in one piece ---------- */
  /** Only real exports that took a while and worked – not ones only put in a queue, not transcripts, not copies, not something you stopped. */
  function exported(job, r) { return !!(r && r.ok && r.secs >= 20 && /^(deliver|binexport)$/.test(job.tool) && /^(exporting|rendering)\b/i.test(job.title) && !/fail|couldn|didn|stopped|queued|render queue/i.test(r.summary || '')); }
  function whole() {
    const m = mark(), svg = m && m.querySelector('svg.logo'); if (!svg || still()) return;
    split(svg); rest(svg);
    const p = clips(svg), D = 2300, shut = 41;
    [[p.before, 1], [p.after, -1]].forEach(([side, k]) => side.forEach((e, i) => e.animate([{ transform: X(0), easing: 'ease-out' }, { transform: X(-k * 50), offset: .08, easing: 'cubic-bezier(.6,0,.9,.6)' },
      { transform: X(k * shut), offset: .17 }, { transform: X(k * shut), offset: .8, easing: OUT }, { transform: X(-k * 56), offset: .88, easing: SPRING }, { transform: X(0) }], { duration: D, delay: i * 60 })));
    const tick = add(svg, 'path', { d: 'M100 290L188 392L336 96', fill: 'none', stroke: '#fff', 'stroke-width': 66, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': '1 1.2' });
    tick.animate([{ strokeDashoffset: 1.1, opacity: 0 }, { strokeDashoffset: 1.1, opacity: 1, offset: .01, easing: 'cubic-bezier(.5,0,.2,1)' }, { strokeDashoffset: 0, opacity: 1, offset: .24 }, { strokeDashoffset: 0, opacity: 1, offset: .86 }, { strokeDashoffset: 0, opacity: 0 }],
      { duration: 1340, delay: 560, fill: 'both' }).onfinish = () => tick.remove();
  }

  /* ---------- the pointer on the logo ---------- */
  let hold = 0, held = false, from = null;
  /** Pressed: held for a moment it's the game, otherwise it's a click. */
  function down(e) {
    held = false; from = [e.clientX, e.clientY]; clearTimeout(hold);
    if (e.button || (show && show.stop)) return;
    hold = setTimeout(() => { held = true; lineUp(); }, 600);
  }
  function move(e) { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 5) clearTimeout(hold); }
  function up() { clearTimeout(hold); from = null; }
  /** True when the click belonged to the game (or ended the hold that started it), so it isn't one of the clapperboard's five. */
  function click() {
    if (held) { held = false; return true; }
    if (show && show.stop) { show.stop(); return true; }
    const m = mark(), svg = m && m.querySelector('svg.logo');
    if (svg && svg.animate && !still()) { split(svg); rest(svg); roll(svg); }
    return false;
  }

  US.logoPlay = { down, move, up, click, withoutCut, afterCut, lineUp, bigger, rename, whole, exported, close, verdict };
})();
