// One name per tool, every tab of a place in sight, and main buttons that stay in view – on the real panel in jsdom.
// Prints JSON on the last line; names-buttons.test.js checks it.
const { US, $$, tick, boot, loadStory } = require('./panel-dom');
(async () => {
  const out = { tabs: [], titles: [], main: {} };
  try {
    await boot(); await loadStory();
    out.shorts = US.tools.list().filter(d => 'short' in d).map(d => d.id);
    const shown = () => $$('.view > *').find(e => !e.classList.contains('hidden'));
    const titleOf = d => { const t = shown() && shown().querySelector('.tool-title'); return t ? t.textContent : null; };
    for (const p of US.PLACES) {
      const tools = p.id === 'advanced' ? [] : US.placeTools(p.id);
      for (const d of tools) {
        US.tools.open(d.id); await tick();
        const tab = $$('.place-tabs:not(.hidden) .place-tab').find(t => t.dataset.tool === d.id);
        out.tabs.push([d.id, d.name, tab ? tab.textContent : null, tools.length]);
        out.titles.push([d.id, d.name, titleOf(d)]);
      }
    }
    for (const id of US.ADVANCED_TOOLS) { const d = US.tools.get(id); if (!d) continue; US.tools.open(id); await tick(); out.titles.push([id, d.name, titleOf(d)]); }
    for (const id of ['selects', 'brollfinder', 'youtube', 'mcselects']) {
      US.tools.open(id); await tick();
      const b = Array.from(shown().querySelectorAll('.main-action')).find(x => x.parentElement.classList.contains('tool-body') || x.classList.contains('stay'));
      out.main[id] = b ? b.textContent : null;
    }
    US.favs.toggle('subclips', true);
    const fav = $$('.rail-btn[data-id="subclips"] > span')[0]; out.railName = fav ? fav.textContent : null;
    US.favs.toggle('subclips', false);
  } catch (e) { out.crash = e.stack || String(e); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
