// The logo's click animation and hidden extras (js/extra/logo.js), clicked in the whole panel (jsdom). Run by logo-play.test.js.
const { US, w, boot, ROOT } = require('./panel-dom');
const fs = require('fs'), path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const D = w.document, out = {}, moved = [];
  // jsdom draws nothing: stand-ins for the animation and size calls (the paths' boxes come from their own points)
  w.Element.prototype.animate = function (frames, o) { moved.push(this); const a = { cancel() {}, onfinish: null }; return a; };
  w.Element.prototype.getAnimations = () => [];
  w.SVGElement.prototype.getBBox = function () { const n = (this.getAttribute('d') || '0 0').match(/-?[\d.]+/g).map(Number), x = n.filter((_, i) => i % 2 === 0), y = n.filter((_, i) => i % 2); return { x: Math.min(...x), y: Math.min(...y), width: Math.max(...x) - Math.min(...x), height: Math.max(...y) - Math.min(...y) }; };
  const loaded = [];
  US.loadScript = async src => { loaded.push(src); w.eval(fs.readFileSync(path.join(ROOT, src), 'utf8')); };
  await boot();
  const mark = D.querySelector('.header .brand-mark'), ver = D.querySelector('.brand-name small'), dot = D.querySelector('.status-dot');
  const ev = (el, type, o) => el.dispatchEvent(Object.assign(new w.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true }, o || {})), o && o.deltaY ? { deltaY: o.deltaY } : {}));
  out.before = loaded.slice();
  ev(mark, 'pointerenter'); await wait(10); out.loaded = loaded.slice();
  const d0 = Array.from(mark.querySelectorAll('path')).map(p => p.getAttribute('d')).join('');
  mark.click(); await wait(5);
  out.roll = { moved: moved.length > 0, clips: mark.querySelectorAll('.logo-before:not(.logo-extra),.logo-after:not(.logo-extra)').length, same: Array.from(mark.querySelectorAll('.logo-before:not(.logo-extra),.logo-after:not(.logo-extra)')).map(p => p.getAttribute('d')).join('') === d0 };
  // right-click: no browser menu, the logo on its stage; Escape ends it
  out.menuStopped = !ev(mark, 'contextmenu'); await wait(10);
  out.without = D.querySelector('.logo-stage').textContent;
  D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(250); out.escaped = D.querySelectorAll('.logo-stage').length;
  // the version number, and back again
  ver.click(); await wait(5); const a = ver.textContent; ver.click(); await wait(5); out.names = [a, ver.textContent]; await wait(2700); out.nameBack = ver.textContent === 'v' + US.version;
  // the status dot: one click opens the log, two are the joke and leave the log shut
  const log = () => D.querySelector('.drawer').classList.contains('open');
  ev(dot, 'click', { detail: 1 }); await wait(400); out.logOnOne = log(); US.toggleLog(false);
  ev(dot, 'click', { detail: 1 }); ev(dot, 'click', { detail: 2 }); await wait(400); out.logOnTwo = log(); out.after = D.querySelector('.logo-stage').textContent; US.logoPlay.close(); await wait(200);
  // scroll alone does nothing; with Option it grows; the real logo waits, hidden
  ev(mark, 'wheel', { deltaY: -20 }); await wait(10); out.plainScroll = D.querySelectorAll('.logo-big').length;
  ev(mark, 'wheel', { deltaY: -20, altKey: true }); await wait(10); out.big = [D.querySelectorAll('.logo-big').length, D.querySelector('.logo-note').textContent, mark.style.opacity];
  await wait(4100); out.bigGone = [D.querySelectorAll('.logo-big,.logo-note').length, mark.style.opacity];
  // held: the game; its clicks don't count towards the clapperboard
  ev(mark, 'pointerdown', { button: 0, clientX: 5, clientY: 5 }); await wait(700); ev(mark, 'pointerup'); mark.click();
  out.game = D.querySelector('.logo-stage').textContent; for (let i = 0; i < 3; i++) { mark.click(); await wait(20); } out.gameEnd = D.querySelector('.logo-stage').textContent;
  await wait(20); out.clapInGame = D.querySelectorAll('.clap').length; US.logoPlay.close(); await wait(200);
  // the card takes every click on it: on its words the game counts one, and when there's no game the card goes away
  ev(mark, 'pointerdown', { button: 0, clientX: 5, clientY: 5 }); await wait(700); ev(mark, 'pointerup'); mark.click();
  const press = () => { const t = D.querySelector('.logo-stage-text'); ev(t, 'pointerdown'); ev(t, 'click'); };
  const g0 = D.querySelector('.logo-stage').textContent; press(); await wait(20); out.cardCounts = g0 !== D.querySelector('.logo-stage').textContent; press(); press(); await wait(20); out.cardVerdict = D.querySelectorAll('.logo-stage').length;
  press(); await wait(250); out.cardAway = D.querySelectorAll('.logo-stage').length;
  ev(mark, 'contextmenu'); await wait(10); press(); await wait(250); out.jokeAway = D.querySelectorAll('.logo-stage').length;
  // a drag isn't a hold
  ev(mark, 'pointerdown', { button: 0, clientX: 5, clientY: 5 }); ev(mark, 'pointermove', { clientX: 40, clientY: 5 }); await wait(700); out.drag = D.querySelectorAll('.logo-stage').length; ev(mark, 'pointerup');
  // the tick: a long export that worked, nothing else
  const X = (tool, title, r) => US.logoPlay.exported({ tool, title }, Object.assign({ ok: true, secs: 60, summary: '3 files' }, r));
  out.queued = [X('deliver', 'Exporting the delivery pack', { summary: '6 exports queued in Media Encoder – press its green Start button' }), X('deliver', 'Rendering the render ranges', { summary: '3 renders added to Resolve’s Render Queue – press Render All on the Deliver page' })];
  out.exports = { pack: X('deliver', 'Exporting the delivery pack'), ranges: X('deliver', 'Rendering the render ranges'), bin: X('binexport', 'Exporting the clips'), copy: X('binexport', 'Copying the clips'), transcript: X('story', 'Exporting the transcript'), quick: X('deliver', 'Exporting the delivery pack', { secs: 4 }), failed: X('deliver', 'Exporting the delivery pack', { ok: false }), some: X('binexport', 'Exporting the clips', { summary: '3 clips exported · 1 failed' }), stopped: X('binexport', 'Exporting the clips', { summary: '3 clips exported (stopped)' }) };
  US.bus.emit('jobend', { tool: 'deliver', title: 'Exporting the delivery pack', elapsed: 60 }, { ok: true, secs: 60, summary: 'Done' }); await wait(20);
  out.tick = mark.querySelectorAll('.logo-extra').length; out.stageOnExport = D.querySelectorAll('.logo-stage').length;
  out.verdicts = [[0, 0, 0], [0, 0, 34], [70, -70, 0], [130, 130, -130], [0, null, null]].map(v => US.logoPlay.verdict(v)[0]);
  console.log(JSON.stringify(out)); process.exit(0);
})().catch(e => { console.log(JSON.stringify({ crash: e.stack })); process.exit(1); });
