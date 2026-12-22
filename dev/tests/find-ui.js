// Headless check of the Selects search box with a model that finds shots by meaning (jsdom, a stand-in Premiere and a
// stand-in for US.find): the word matches are on screen at once, the look-alikes are added under them when the model
// answers – not drawn again, so what is typed meanwhile stays – and “nothing close” is said. Prints JSON on the last line.
const { w, US, $$, tick, boot, errors } = require('./panel-dom');
(async () => {
  const out = { errors };
  try {
    await boot();
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });   // jsdom can’t draw the chart
    const S = US.selects, sel = (clipId, name, start) => ({ clipId, clipName: name, start, end: start + 3, dur: 3, score: 80, tier: 'GOOD', move: 'static', flags: {}, issues: [], reasons: ['sharp'], shot: 'wide' });
    S.state.clips = [{ item: { id: 'a', path: '/f/A.mp4', name: 'A.mp4' } }, { item: { id: 'b', path: '/f/B.mp4', name: 'B.mp4' } }];
    S.state.result = { selects: [sel('a', 'A.mp4', 0), sel('b', 'B.mp4', 0), sel('b', 'B.mp4', 20)], rejected: [], stats: { kept: 3, best: 0, good: 3, ok: 0, reveals: 0, keptDur: 9, footage: 60 } };
    const REC = { path: '/f/A.mp4', name: 'A.mp4', duration: 30, shots: [{ start: 0, end: 30, text: 'A red bus.', shot: 'wide', setting: '', people: '', tags: [] }], events: [], sounds: [] };
    US.understand.peek = p => (p === '/f/A.mp4' ? REC : null);
    let answer; const asked = [];
    US.find.on = () => true; US.find.search = (q, o) => { asked.push([q, o.paths]); return new Promise(r => { answer = r; }); };
    US.tools.open('selects'); await tick();
    const root = w.document.querySelector('.tool:not(.hidden)') || w.document.body, box = () => root.querySelector('.sel-search input'), titles = () => $$('.sel-results .list-title', root).map(x => x.textContent);
    const type = async q => { box().value = q; box().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await tick(); };
    await type('bus');
    out.atOnce = titles(); out.waiting = /Looking for shots like it/.test(root.textContent); out.asked = asked.slice();
    box().value = 'something else';
    answer({ state: 'found', hits: [{ path: '/f/A.mp4', start: 0, end: 5, kind: 'looks' }, { path: '/f/B.mp4', start: 19, end: 24, kind: 'looks' }] }); await tick(); await tick();
    out.added = titles(); out.pill = $$('.sel-like .pill', root).map(x => x.textContent).filter(t => /like it/.test(t)); out.typed = box().value; out.stillWaiting = /Looking for shots like it/.test(root.textContent);
    await type('elephant'); out.noWords = titles(); answer({ state: 'nothing', hits: [] }); await tick(); await tick(); out.nothing = /Nothing close in the pictures or sound/.test(root.textContent);
    await type('coach'); answer({ state: 'found', hits: [{ path: '/f/A.mp4', start: 0, end: 5, kind: 'sounds' }] }); await tick(); await tick(); out.onlyLike = { titles: titles(), empty: /Nothing here/.test(root.textContent) };
  } catch (e) { out.errors.push(String(e && e.stack || e)); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
