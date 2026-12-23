// The faults the UI review of 23 Dec 2026 found, on the real panel started as index.html starts it (the paused tools
// not loaded yet) with a sequence that has clips. Prints JSON on the last line; small-faults.test.js checks it.
process.env.PANEL_DOM_LAZY = '1';
const { US, $$, tick, boot, loadStory, w } = require('./panel-dom');
(async () => {
  const out = {};
  try {
    const clip = { name: 'Interview.mp4', path: '/media/Interview.mp4', start: 0, end: 60, inPoint: 0, outPoint: 60 };
    const info = { id: 's1', name: 'Main Cut', fps: 25, width: 1920, height: 1080, duration: 60, audio: [], markers: [],
      video: [{ index: 0, name: 'Video 1', clips: [clip] }, { index: 1, name: 'Guides', clips: [clip] }] };
    const call = US.host.call; US.host.call = async (fn, ...a) => (fn === 'sequenceInfo' ? info : call(fn, ...a));
    const now = Date.now();
    US.settings.set('home.recent', [{ tool: 'cameras', title: 'Reading', summary: '1 angle', ok: true, t: now }, { tool: 'beats', title: 'Beats', summary: '12', ok: true, t: now }]);
    // a script tag loads a moment after it is added, never while the stand-in is still being made
    const load = US.loadScript; US.loadScript = async src => { await tick(); return load(src); };
    await boot();
    const d = name => US.icon(name).querySelector('path').getAttribute('d');
    // before any paused tool is opened
    out.noIcon = US.tools.list().filter(t => t.icon !== 'info' && d(t.icon) === d('info')).map(t => t.id + ': ' + t.icon);
    US.tools.open('home'); await tick();
    out.recents = $$('.home-recents > .home-recent').length;
    out.recentText = $$('.home-recents').map(e => e.textContent).join('');
    await new Promise(r => setTimeout(r, 1300));
    const offer = w.document.querySelector('.tour-offer');
    out.offer = offer && { inFlow: offer.parentNode.classList.contains('content'), buttons: $$('button', offer).map(b => b.textContent.trim()) };
    if (offer) {
      $$('button', offer).find(b => /Take the tour/.test(b.textContent)).click(); await tick();
      out.offerGone = !w.document.querySelector('.tour-offer'); out.touring = !!w.document.querySelector('.tour-card');
      US.tour.stop();
    }
    await loadStory();
    US.settings.set('aiProvider', 'off');
    out.provider = US.ai.provider(); out.costOff = US.story.contextLine();
    US.tools.open('wiki'); await tick();
    out.wiki = $$('.tool:not(.hidden)').map(e => e.textContent).join('');
    US.secrets.get = k => (k === 'anthropicKey' ? 'test' : ''); US.settings.set('aiProvider', 'claude');
    out.costOn = US.story.contextLine();
    US.settings.set('aiProvider', 'off');
    const open = async id => { US.tools.open(id); for (let i = 0; i < 40 && US.tools.get(id).standIn; i++) await tick(); await new Promise(r => setTimeout(r, 60)); };
    const title = () => $$('.tool:not(.hidden) .tool-head').map(e => e.textContent).join('');   // the real tab, not its stand-in
    await open('memorybox'); out.memoryTitle = title();
    out.emptyCards = $$('.tool:not(.hidden) .card').filter(c => !c.classList.contains('hidden') && !c.textContent.trim() && !c.querySelector('input,select,button')).length;
    US.ctx.sequence = info;
    const before = $$('#toasts > *').length;
    await open('broll');
    out.broll = { real: /^B-roll/.test(title()), errors: $$('#toasts > *').slice(before).map(t => t.textContent), tracks: $$('.tool:not(.hidden) option').map(o => o.textContent).filter(t => /^V\d/.test(t)) };
  } catch (e) { out.crash = e.stack || String(e); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
