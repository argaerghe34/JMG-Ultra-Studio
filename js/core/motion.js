/* JMG Ultra Studio – motion. Every animation a script starts goes through US.motion; the styles use the same times
   (--t-…, --e-… in css/app.css). The rules, and why it costs next to nothing: dev/CONVENTIONS.md › Motion.
   What was asked for happens at once and the movement follows: nothing may wait for an animation to end. With animations
   off (Settings › Layout, or the computer set to reduce motion) every function here simply does the change. */
(function () {
  'use strict';
  const US = window.US;
  const T = { tap: 90, quick: 140, move: 200, settle: 280, reward: 420 };
  const E = { out: 'cubic-bezier(.2,.8,.2,1)', in: 'cubic-bezier(.4,0,1,1)', both: 'cubic-bezier(.4,0,.2,1)', spring: 'cubic-bezier(.34,1.4,.5,1)' };
  const M = US.motion = { T, E };
  const live = new WeakMap(), counts = new WeakMap(), thumbs = new WeakMap();
  const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const canMove = typeof window.Element === 'function' && !!window.Element.prototype.animate;

  /** The person's choice, and the computer's. */
  M.wanted = () => US.settings.get('ui.motion', true) !== false;
  M.reduced = () => !!(media && media.matches);
  /** May something move now? Not when switched off, and not in a panel nobody can see. */
  M.on = () => canMove && M.wanted() && !M.reduced() && !document.hidden;
  M.apply = () => { const r = document.documentElement; if (r && r.classList && r.classList.toggle) r.classList.toggle('still', !M.wanted() || M.reduced()); };
  M.apply();
  US.bus.on('settings', k => { if (k === 'ui.motion') M.apply(); });
  if (media && media.addEventListener) media.addEventListener('change', M.apply);

  /** Play frames on one element: {t: a name in T or ms, ease: a name in E, delay, key, fill}. A new move with the same
      key takes over from the old one, so nothing queues up. Only transform and opacity, please. */
  M.play = function (el, frames, o = {}) {
    if (!el || !M.on()) return { finished: Promise.resolve(), cancel() {} };
    const key = o.key || 'main'; let m = live.get(el); if (!m) live.set(el, m = {});
    if (m[key]) m[key].cancel();
    const a = m[key] = el.animate(frames, { duration: T[o.t] || o.t || T.move, delay: o.delay || 0, easing: E[o.ease] || o.ease || E.out, fill: o.fill || 'backwards' });
    const finished = a.finished.then(() => {}, () => {}).then(() => { if (m[key] === a) m[key] = null; });
    return { finished, cancel: () => a.cancel() };
  };

  const seen = r => r.width && r.bottom > 0 && r.top < window.innerHeight;
  /** Do `change` (it may even rebuild the list), then let what moved glide from where it was.
      els: a function giving the elements, before and after. o.key(el): what says it is the same row when the elements are
      made anew (default: the element itself). o.enter(el): for a row that wasn't there. Only rows in sight move. */
  M.glide = function (els, change, o = {}) {
    if (!M.on()) return change();
    const key = o.key || (e => e), was = new Map(), list = () => Array.from(els() || []);
    const before = list();
    if (before.length > 1500) return change();
    before.forEach(e => was.set(key(e), e.getBoundingClientRect()));
    before.forEach(e => { const m = live.get(e); if (m && m.glide) { m.glide.cancel(); m.glide = null; } });   // interrupted: from where it is on screen, to where it belongs
    const out = change(), moves = [];
    list().forEach(e => { const r = e.getBoundingClientRect(), b = was.get(key(e));
      if (!b) { if (o.enter && seen(r)) moves.push([e]); return; }
      const x = b.left - r.left, y = b.top - r.top;
      if ((Math.abs(x) > .5 || Math.abs(y) > .5) && (seen(r) || seen(b))) moves.push([e, x, y, window.getComputedStyle(e).transform]); });
    moves.slice(0, 80).forEach(([e, x, y, own]) => {   // every reading first, then every move
      if (x === undefined) return o.enter(e);
      const far = Math.max(-900, Math.min(900, y));
      M.play(e, [{ transform: `translate(${x}px,${far}px)${own === 'none' ? '' : ' ' + own}` }, { transform: own }], { t: o.t || 'move', ease: o.ease, key: 'glide' });
    });
    return out;
  };

  /** A small wave: fn(el, delay) – at most 7 steps of 18 ms, so a long list never makes anyone wait. */
  M.wave = (els, fn, o = {}) => Array.from(els).slice(0, 24).forEach((e, i) => fn(e, Math.min(i, o.max || 7) * (o.gap || 18)));
  /** Things arriving, in a small wave, each ending as it is drawn (a dimmed row stays dim, a tilted note tilted). from: 'below' | 'above' | 'left' | 'right'. */
  M.enter = function (els, o = {}) {
    if (!M.on()) return;
    const d = o.by || 8, at = { below: `0,${d}px`, above: `0,${-d}px`, left: `${-d}px,0`, right: `${d}px,0` }[o.from || 'below'];
    M.wave(els && els.nodeType ? [els] : els || [], (e, delay) => M.play(e, [{ opacity: 0, transform: `translate(${at})` }], { t: o.t || 'move', delay, key: 'enter' }), o);
  };
  /** Something leaving: it is removed at once, and a picture of it fades on its own (nobody can press the picture). */
  M.leave = function (el, frames, o = {}) {
    if (!M.on() || !el.isConnected) return el.remove();
    const r = el.getBoundingClientRect(); if (!seen(r)) return el.remove();
    const c = el.cloneNode(true); c.removeAttribute('id'); c.setAttribute('aria-hidden', 'true');
    c.querySelectorAll('[id], [data-key], [data-id]').forEach(x => { x.removeAttribute('id'); x.removeAttribute('data-key'); x.removeAttribute('data-id'); });
    c.querySelectorAll('button, input, select, textarea, a').forEach(x => { x.tabIndex = -1; });
    const picks = el.querySelectorAll('select'); c.querySelectorAll('select').forEach((x, i) => { x.value = picks[i].value; });   // a copy forgets these
    Object.assign(c.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, pointerEvents: 'none', zIndex: o.z || 55 });
    c.classList.add('leaving'); el.remove(); (o.into || document.body).appendChild(c);
    const gone = () => c.remove();
    M.play(c, frames || [{ opacity: 1 }, { opacity: 0, transform: 'scale(.98)' }], { t: o.t || 'quick', ease: 'in', fill: 'both' }).finished.then(gone);
    setTimeout(gone, 600);   // whatever happens to the animation
  };

  /** The mark of what is chosen (a segment's fill, the bar on the rail, a tab's underline) slides from the old one to the
      new. Call with where it was; the styles draw it at rest, a stand-in <i class="thumb …"> only travels.
      box: the parent (position: relative). from: a rectangle (M.box) or null. to: the element now chosen. */
  M.box = el => (el && el.isConnected ? el.getBoundingClientRect() : null);
  M.slide = function (box, from, to, o = {}) {
    if (!box || !to || !M.on()) return;
    const now = thumbs.get(box), here = !!now && now.isConnected;   // the box may have been drawn afresh, and the mark on its way gone with it
    if (now) { if (here) from = now.getBoundingClientRect(); now.remove(); thumbs.delete(box); box.classList.remove('sliding'); }
    const b = box.getBoundingClientRect(); let r = to.getBoundingClientRect();
    if (!from || !from.width || !r.width) return;
    if (o.part) { r = o.part(r); if (!here) from = o.part(from); }   // the bar or underline inside the button
    if (Math.abs(from.left - r.left) < 1 && Math.abs(from.top - r.top) < 1) return;
    const i = document.createElement('i'); i.className = 'thumb ' + (o.cls || ''); i.setAttribute('aria-hidden', 'true');
    Object.assign(i.style, { left: (r.left - b.left - box.clientLeft + box.scrollLeft) + 'px', top: (r.top - b.top - box.clientTop + box.scrollTop) + 'px', width: r.width + 'px', height: r.height + 'px' });
    box.appendChild(i); box.classList.add('sliding'); thumbs.set(box, i);
    const gone = () => { if (thumbs.get(box) !== i) return; thumbs.delete(box); i.remove(); box.classList.remove('sliding'); };
    M.play(i, [{ transform: `translate(${from.left - r.left}px,${from.top - r.top}px) scale(${from.width / r.width},${from.height / r.height})` }, { transform: 'none' }], { t: o.t || 'move', fill: 'both' }).finished.then(gone);
    setTimeout(gone, 700);
  };

  /** Everything below an element, up to the part that scrolls: what glides when the element opens, closes or grows. */
  M.below = function (el) {
    const out = [];
    for (let e = el; e && e.parentElement && !e.classList.contains('view') && !e.classList.contains('modal') && e !== document.body; e = e.parentElement) {
      for (let s = e.nextElementSibling; s; s = s.nextElementSibling) out.push(s);
      if (e.parentElement.classList.contains('view')) break;
    }
    return out;
  };
  /** Open or close something in place: `change` does it, what is below glides, `body` (what appeared) comes in. */
  M.fold = function (el, change, body) {
    if (!M.on() || !el.isConnected) return change();
    const out = M.glide(() => M.below(el), change, { t: 'settle' });
    const b = typeof body === 'function' ? body() : body;
    if (b && b.isConnected && b.getClientRects().length) M.play(b, [{ opacity: 0, transform: 'translateY(-6px)' }], { t: 'move', key: 'enter' });
    return out;
  };

  /** A number counting to its new value (only when it changed; the newest call wins). fmt(v) writes it. */
  M.count = function (el, from, to, fmt = v => String(Math.round(v)), t = 'reward') {
    const mine = (counts.get(el) || 0) + 1; counts.set(el, mine);
    if (!M.on() || from === to || !isFinite(from) || !isFinite(to)) { el.textContent = fmt(to); return; }
    const d = T[t] || t, s = performance.now();
    (function step() {
      if (counts.get(el) !== mine) return;
      const p = Math.min(1, (performance.now() - s) / d); el.textContent = p < 1 ? fmt(from + (to - from) * (1 - Math.pow(1 - p, 3))) : fmt(to);
      if (p < 1) { if (el.isConnected || p === 0) window.requestAnimationFrame(step); else el.textContent = fmt(to); }
    })();
    setTimeout(() => { if (counts.get(el) === mine) el.textContent = fmt(to); }, d + 80);   // a hidden panel draws no frames
  };
})();
