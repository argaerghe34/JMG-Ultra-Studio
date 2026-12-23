/* JMG Ultra Studio – Markers › Client notes: the small “ticked off” moments (looks: css/tools/markers-done.css).
   Only decoration: every call takes elements already on screen, returns at once and changes nothing the notes depend on.
   Its name puts it before 35-markers-view.js, which uses it. */
(function () {
  'use strict';
  const US = window.US, h = US.h;
  // enough for someone ticking as fast as they can; past it the oldest goes, as the newest is the one being looked at
  const CAP = 6;
  const live = [];   // { host, end, over }
  // switched off in Settings › Layout › Animations, or the computer asks for less motion
  const still = () => !US.motion.wanted() || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const quiet = host => live.filter(d => d.host === host).forEach(d => d.end());

  /** Classes and decorations on `host` until its animation called `last` ends – or `ms` is up: animationend never comes
      when the element is taken away or its tab hidden half-way. */
  function play(host, last, ms, classes, extras) {
    quiet(host); while (live.length >= CAP) live[0].end();
    let over; const d = { host, over: new Promise(r => { over = r; }), end() {
      const i = live.indexOf(d); if (i < 0) return; live.splice(i, 1); over();
      clearTimeout(timer); host.removeEventListener('animationend', on);
      classes.forEach(([el, c]) => el.classList.remove(c)); extras.forEach(e => e.remove());
    } };
    const on = e => { if (e.animationName === last) d.end(); };
    const timer = setTimeout(d.end, ms);
    host.addEventListener('animationend', on); classes.forEach(([el, c]) => el.classList.add(c)); live.push(d);
  }
  const deco = (sel, ...kids) => { const e = h(sel, ...kids); e.setAttribute('aria-hidden', 'true'); return e; };
  const sparks = n => Array.from({ length: n }, () => h('i.md-spark'));

  /** A client note's row, straight after its box changed: ticked = the animation, unticked = quiet (and stops one that
      is still going), so it can be called for either. */
  function tick(row) {
    if (!row) return; const box = row.querySelector('.note-tick');
    if (!box || !box.checked || still()) { quiet(row); return; }
    const wash = deco('i.md-wash'), burst = deco('i.md-burst', h('i.md-ring'), sparks(6));
    row.appendChild(wash);
    box.after(burst);   // no position given: it sits where the box starts, so nothing has to be measured
    play(row, 'md-wash', 700, [[row, 'md-row']], [wash, burst]);
  }
  /** The last note of a round: the checklist's card, and what to say (“Round 2 – all done”). After the card is up to date. */
  function round(card, text) {
    if (!card || still()) return;
    const cut = text.lastIndexOf(' – '), words = (cut > 0 ? [text.slice(0, cut), text.slice(cut)] : [text]).map(t => h('span', US.keep ? US.keep(t) : t));   // a long name is cut short, never the “all done”
    const bar = card.querySelector('.note-bar'), shine = deco('i.md-shine'), say = deco('div.md-round', h('i.md-round-ring'), h('span.md-round-text', h('i.md-round-tick'), h('span.md-round-words', words)), h('i.md-round-burst', sparks(8)));
    if (bar) bar.appendChild(shine);
    card.appendChild(say);
    play(card, 'md-round', 1200, [[card, 'md-card']], [shine, say]);
  }
  /** A box that only chooses rows: a tiny pop when ticked. */
  function small(box) {
    if (!box || !box.checked || still()) { if (box) quiet(box); return; }
    play(box, 'md-small', 300, [[box, 'md-small']], []);
  }

  /** Is something playing on or inside this element – and a promise for when what plays there now is over. */
  const playing = el => !!el && live.some(d => el.contains(d.host));
  const idle = el => Promise.all(live.filter(d => el.contains(d.host)).map(d => d.over));

  /** When rows that no longer belong in a list may leave it. `list` must be an element that stays (its rows may change);
      `settle()` redraws it. wait() – something was ticked: settle once the pointer, and anyone typing or tabbing in the
      list, has been out of it for `ms`. now() – settle at once if anything waits (another filter chosen). busy() – is the list being used? off() – forget it. */
  function hold(list, settle, ms = 900) {
    let inside = false, due = false, timer = 0;
    // a mouse click leaves the focus on the box: only a focus that shows (keyboard, or a reply being typed) counts
    const busy = () => { if (inside) return true; const a = document.activeElement; if (!a || a === list || !list.contains(a)) return false; try { return a.matches(':focus-visible'); } catch (e) { return a.type !== 'checkbox'; } };
    const stop = () => { clearTimeout(timer); timer = 0; };
    const fire = () => { stop(); due = false; settle(); };
    const arm = () => { stop(); if (due && !inside) timer = setTimeout(() => { timer = 0; if (!busy()) fire(); }, ms); };
    const enter = () => { inside = true; stop(); }, leave = () => { inside = false; arm(); };
    const EV = [['pointerenter', enter], ['pointermove', enter], ['pointerdown', enter], ['pointerleave', leave], ['focusout', arm]];
    EV.forEach(([e, f]) => list.addEventListener(e, f));
    return { wait() { due = true; arm(); }, now() { if (due) fire(); }, waiting: () => due, busy, off() { stop(); due = false; EV.forEach(([e, f]) => list.removeEventListener(e, f)); } };
  }

  US.markerDone = { tick, round, small, quiet, playing, idle, hold, CAP, _live: live };
})();
