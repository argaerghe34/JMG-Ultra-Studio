/* JMG Ultra Studio – the clapperboard: click the JU mark five times (js/core/app.js) and it snaps shut on the sequence
   that's open. Read only when that happens. Nothing is added to the project; the take number is kept in settings. */
(function () {
  'use strict';
  const US = window.US, h = US.h;
  const DIRECTORS = ['You, apparently', 'Whoever’s loudest', 'The client’s nephew', 'Out to lunch', 'See invoice', 'A committee'];
  /** What goes on the slate: the same sequence again is the next take. */
  function slate(ctx, last, now) {
    const seq = ctx && ctx.sequence, key = seq ? String(seq.id || seq.name) : '', take = last && last.key === key ? (+last.take || 0) + 1 : 1;
    return { key, take, production: (ctx && ctx.project && ctx.project.name) || 'Untitled masterpiece', scene: seq ? seq.name : 'No scene. Improvise', fps: seq && seq.fps ? String(+Number(seq.fps).toFixed(2)) : '24ish', director: DIRECTORS[(take - 1) % DIRECTORS.length], date: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) };
  }
  let open = null;
  function snap() {
    if (open) open();
    const s = slate(US.ctx, US.settings.get('clapper.last', null), new Date());
    US.settings.set('clapper.last', { key: s.key, take: s.take });
    const cell = (label, value, cls) => h('div.clap-cell' + (cls || ''), h('small', label), h('span', value));
    const back = h('div.clap-back', { role: 'img', 'aria-label': `Clapperboard: ${s.scene}, take ${s.take}` },
      h('div.clap', h('div.clap-arm'), h('div.clap-bar'),
        h('div.clap-slate', cell('Production', s.production, '.wide'), cell('Scene', s.scene, '.wide'), cell('Roll', 'A00' + (1 + s.take % 9)), cell('Take', String(s.take), '.big'), cell('FPS', s.fps), cell('Director', s.director, '.two'), cell('Date', s.date))));
    let gone = false; const close = () => { if (gone) return; gone = true; open = null; clearTimeout(timer); document.removeEventListener('keydown', close, true); back.classList.add('out'); setTimeout(() => back.remove(), 220); };
    const timer = setTimeout(close, 3400); open = close;
    back.addEventListener('click', close); document.addEventListener('keydown', close, true);
    document.body.appendChild(back);
    return back;
  }
  US.clapper = { snap, slate };
})();
