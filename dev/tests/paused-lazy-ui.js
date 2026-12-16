// The paused tools (Advanced › In development) aren't loaded at start-up (16 Dec 2026): the panel starts as index.html
// does (PANEL_DOM_LAZY=1), each paused tab is a stand-in, and opening it loads the real tool. Prints JSON on the last line.
process.env.PANEL_DOM_LAZY = '1';
const { US, tick, boot, errors, w } = require('./panel-dom');
(async () => {
  const out = { errors, standIns: [], before: {}, after: {}, opened: {} };
  try {
    await boot();
    out.paused = US.PAUSED_TOOLS.slice();
    out.standIns = US.PAUSED_TOOLS.filter(id => US.tools.get(id) && US.tools.get(id).standIn);
    out.before = { songSplitter: !!US.songSplitter, cameras: !!US.cameras, soundCheck: !!US.soundCheck, colour: !!US.colour, songsAction: !!US.actions.get('songs.split') };
    for (const id of US.PAUSED_TOOLS) {
      US.tools.open(id);
      for (let i = 0; i < 40 && US.tools.get(id).standIn; i++) await tick();
      await tick();
      const view = w.document.querySelector('.tool:not(.hidden)') || w.document.querySelector('#app');
      out.opened[id] = { real: !US.tools.get(id).standIn, current: US.tools.current, head: !!(view && view.querySelector('.tool-head')), crumb: !!(view && view.querySelector('.advanced-crumb')) };
    }
    out.after = { songSplitter: !!US.songSplitter, cameras: !!US.cameras, soundCheck: !!US.soundCheck, colour: !!US.colour };
    out.again = await US.loadPaused('songs');
  } catch (e) { out.crash = e.stack || String(e); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
