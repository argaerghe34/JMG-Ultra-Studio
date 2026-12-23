// Pro View's rows and details pane, and the greys on Premiere's own panel colours, on the real panel in jsdom.
// Prints JSON on the last line; readable-text.test.js checks it.
const { US, $$, tick, boot, loadStory, w } = require('./panel-dom');
(async () => {
  const out = { skins: [], pro: {} };
  try {
    let grey = 29, changed = null;
    const env = () => JSON.stringify({ appSkinInfo: { panelBackgroundColor: { color: { red: grey, green: grey, blue: grey } } } });
    w.__adobe_cep__ = Object.assign(w.__adobe_cep__ || {}, { getHostEnvironment: env, addEventListener: (type, fn) => { if (/ThemeColorChanged/.test(type)) changed = fn; } });
    await boot();
    const root = w.document.documentElement, keys = ['--bg', '--surface', '--surface-2', '--text-2', '--text-3'];
    for (grey of [29, 38, 50, 65, 225, 29]) { changed(); out.skins.push({ grey, light: root.classList.contains('light'), vars: Object.fromEntries(keys.map(k => [k, root.style.getPropertyValue(k)])) }); }

    await loadStory();
    US.tools.open('storylines'); await tick();
    const body = $$('.pv .sl-body')[0], P = US.proView, rows = () => $$('.pv-rows > .pv-row');
    const state = () => ({ cls: body.classList.contains('pv-two'), step: parseInt(rows()[1].style.top, 10) - parseInt(rows()[0].style.top, 10), height: parseInt($$('.pv-rows')[0].style.height, 10) });
    const n = /(\d+) lines?/.exec($$('.sl-sum')[0].textContent);
    Object.assign(out.pro, { H1: P.ROW_H, H2: P.ROW_H2, rows: Number(n && n[1]), two: state(), titles: rows().every(r => (r.querySelector('.sl-text').title || '').length > 0) });
    const btn = $$('.pv-inspbtn')[0], shown = () => [btn.textContent.trim(), body.classList.contains('pv-noinsp')];
    out.pro.details = [shown()]; btn.click(); out.pro.details.push(shown());
    const saved = { detailsHidden: US.settings.get('proview.detailsHidden') };
    btn.click(); out.pro.details.push(shown());
    const box = $$('.pv-opts label, .pv-opts .toggle').find(l => /on two rows/.test(l.textContent));
    (box.querySelector('input, button, [role="switch"]') || box).click(); await tick();
    out.pro.one = state(); saved.oneRow = US.settings.get('proview.oneRow'); out.pro.saved = saved;
  } catch (e) { out.crash = e.stack || String(e); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
