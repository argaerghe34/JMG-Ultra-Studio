// Run by motion.test.js, in its own process: the kit in jsdom, first without a way to animate, then with a stand-in one.
const path = require('path'), fs = require('fs'), os = require('os'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..', '..'), { JSDOM } = require(path.join(ROOT, 'dev', 'node_modules', 'jsdom'));
process.env.HOME = process.env.APPDATA = process.env.LOCALAPPDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'us-motion-'));
function panel(animate) {
  const dom = new JSDOM('<!doctype html><body><div id="app"></div><div id="toasts"></div></body>', { pretendToBeVisual: true, runScripts: 'outside-only', url: 'file://' + ROOT + '/index.html' }), w = dom.window;
  Object.assign(w, { require, process, Buffer, console, ResizeObserver: function () { this.observe = () => {}; } });
  w.played = [];
  w.Element.prototype.getBoundingClientRect = function () { const i = this.parentNode ? Array.from(this.parentNode.children).indexOf(this) : 0; return { left: i * 50, top: i * 20, width: 50, height: 20, right: i * 50 + 50, bottom: i * 20 + 20 }; };
  if (animate) w.Element.prototype.animate = function (frames, o) { let done; const a = { finished: new Promise(r => { done = r; }), cancelled: false, cancel() { a.cancelled = true; done(); }, end: () => done(), el: this, frames, o }; w.played.push(a); return a; };
  for (const f of ['util', 'platform', 'store', 'host', 'jobs', 'motion', 'ui']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'core', f + '.js'), 'utf8'), dom.getInternalVMContext(), { filename: f });
  return w;
}
const $$ = (w, s) => Array.from(w.document.querySelectorAll(s));
(async () => {
  for (const mode of ['no way to animate', 'switched off', 'on']) {
    const w = panel(mode !== 'no way to animate'), { US } = w, d = w.document, M = US.motion;
    if (mode === 'switched off') { US.settings.set('ui.motion', false); assert.ok(d.documentElement.classList.contains('still'), 'the styles stand still too'); }
    assert.strictEqual(M.on(), mode === 'on', mode);
    // a dialog: its answer and its going never wait
    const p = US.ui.confirm({ title: 'Sure?', text: 'x' }); $$(w, '.modal .btn')[1].click(); assert.strictEqual(await p, true);
    assert.strictEqual($$(w, '.modal-back:not(.leaving)').length, 0, 'gone at once');
    assert.strictEqual($$(w, '.leaving').length, mode === 'on' ? 1 : 0, mode + ': a picture of it fades');
    // a segmented control
    let got; const s = US.ui.segmented({ options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], value: 'a', onChange: v => { got = v; } }); d.body.appendChild(s);
    s.children[1].click(); assert.ok(got === 'b' && s.get() === 'b' && s.children[1].classList.contains('on'));
    assert.strictEqual(s.querySelectorAll('.thumb').length, mode === 'on' ? 1 : 0);
    s.children[0].click(); assert.ok(s.querySelectorAll('.thumb').length <= 1, 'the newest move takes over'); assert.strictEqual(s.get(), 'a');
    // rows made anew: matched by key
    const box = d.createElement('div'); d.body.appendChild(box); const draw = ks => { box.innerHTML = ks.map(k => `<p data-key="${k}"></p>`).join(''); }; draw(['x', 'y', 'z']); w.played.length = 0;
    let entered = 0; M.glide(() => box.children, () => draw(['z', 'x', 'n']), { key: e => e.dataset.key, enter: () => { entered++; } });
    assert.strictEqual(Array.from(box.children).map(e => e.dataset.key).join(''), 'zxn');
    if (mode === 'on') { assert.strictEqual(entered, 1); assert.strictEqual(w.played.length, 2, 'the two that moved'); assert.ok(/translate\(100px,40px\)/.test(w.played[0].frames[0].transform)); }
    // a section, a number, a toast
    const sec = US.ui.section('More', [d.createElement('b')], { open: false }); d.body.appendChild(sec); sec.querySelector('.section-head').click(); assert.ok(!sec.classList.contains('closed'));
    const n = d.createElement('b'); d.body.appendChild(n); M.count(n, 0, 9); M.count(n, 9, 4); await new Promise(r => setTimeout(r, 560)); assert.strictEqual(n.textContent, '4', 'the newest number wins');
    const close = US.ui.toast({ title: 'Hi', timeout: 0 }); assert.strictEqual($$(w, '.toast').length, 1); close(); close(); assert.strictEqual($$(w, '.toast:not(.leaving)').length, 0);
    await new Promise(r => setTimeout(r, 750)); assert.strictEqual($$(w, '.leaving, .thumb').length, 0, mode + ': nothing left behind, even if an animation never ends');
    US.settings.set('ui.motion', true); US.settings.flush();
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
