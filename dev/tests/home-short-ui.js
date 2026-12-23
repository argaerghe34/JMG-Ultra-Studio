// The guided Home, short: one next step with Story's steps folded into it, tools by name – and Classic rail as it was.
// Prints JSON on the last line; home-short.test.js checks it.
const { US, $$, tick, boot, loadStory } = require('./panel-dom');
(async () => {
  const out = {};
  try {
    await boot(); await loadStory();
    const home = async () => { US.tools.open('home'); await tick(); return $$('.view > *').find(e => !e.classList.contains('hidden')); };
    US.bus.emit('jobend', { tool: 'silence', title: 'Cutting pauses' }, { ok: true, summary: '14 pauses cut' });
    US.bus.emit('jobend', { tool: 'markers', title: 'Reading the markers' }, { ok: false, summary: 'No sequence is open.' });
    const el = await home(), q = s => Array.from(el.querySelectorAll(s));
    out.cards = q('.featured-card').length;
    out.primary = q('.featured-card .btn.primary').length;
    const sec = () => q('.home-next .section')[0];
    out.closed = sec().classList.contains('closed'); out.hint = sec().querySelector('.section-hint').textContent;
    out.steps = Array.from(sec().querySelectorAll('.section-body .btn')).map(b => b.textContent);
    sec().querySelector('.section-head').click(); await home(); out.staysOpen = !sec().classList.contains('closed');
    out.places = q('.home-place .group-title').map(e => e.textContent);
    out.tools = q('.tile.compact').map(b => b.dataset.tool);
    out.want = US.PLACES.filter(p => p.id !== 'home').flatMap(p => (p.id === 'advanced' ? ['advanced'] : US.placeTools(p.id).map(d => d.id)));
    out.titles = q('.tile.compact').every(b => b.title.length > 3);
    out.recent = q('.home-recent').map(b => [b.dataset.tool, /didn’t finish/.test(b.textContent)]);
    out.text = el.textContent;
    q('.tile.compact').find(b => b.dataset.tool === 'silence').click(); out.opened = US.tools.current;
    US.settings.set('ui.classicRail', true); US.rebuildRail(); await home();
    out.classic = { story: /the heart of Ultra Studio/.test(el.textContent), blurbs: q('.tile .tile-blurb').length > 6, guide: q('.home-next').length };
  } catch (e) { out.crash = e.stack || String(e); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
