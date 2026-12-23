// Run by motion-tools.test.js, in its own process: Silence Cut and Deliver › Render ranges in jsdom with a stand-in
// animate(). What the person did moves, once; sliders, the 3-second look at the Timeline and reopening a tab never do.
const path = require('path'), fs = require('fs'), os = require('os'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..', '..'), { JSDOM } = require(path.join(ROOT, 'dev', 'node_modules', 'jsdom'));
process.env.HOME = process.env.APPDATA = process.env.LOCALAPPDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'us-motion-tools-'));
const dom = new JSDOM('<!doctype html><body><div id="app"></div><div id="toasts"></div></body>', { pretendToBeVisual: true, runScripts: 'outside-only', url: 'file://' + ROOT + '/index.html' }), w = dom.window;
Object.assign(w, { require, process, Buffer, console, ResizeObserver: function () { this.observe = () => {}; } });
w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
let played = [];
w.Element.prototype.getBoundingClientRect = function () { const i = this.parentNode ? Array.from(this.parentNode.children).indexOf(this) : 0; return { left: 0, top: i * 20, width: 50, height: 20, right: 50, bottom: i * 20 + 20 }; };
w.Element.prototype.animate = function () { let done; const f = new Promise(r => { done = r; }); played.push(this); return { finished: f, cancel: () => done() }; };
let clock = null; const every = w.setInterval;
w.setInterval = (fn, ms) => { if (ms === 3000) { clock = fn; return 0; } return every.call(w, fn, ms); };
const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), dom.getInternalVMContext(), { filename: f });
for (const f of ['util', 'platform', 'store', 'host', 'jobs', 'motion', 'ui', 'app', 'time', 'audio', 'dsp']) run(`js/core/${f}.js`);
for (const f of ['11-audio-kit', '20-silence-punch', '20-silence-words', '20-silence', '33-deliver']) run(`js/tools/${f}.js`);
const US = w.US, $$ = (el, s) => Array.from(el.querySelectorAll(s)), tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
const button = (el, t) => $$(el, 'button').find(b => b.textContent.trim().startsWith(t));
const three = () => ['a', 'b', 'c'].map((k, i) => ({ nodeId: k, name: k, start: i * 5, end: i * 5 + 4, label: 2 }));
let ranges = three();
US.ctx = { project: { name: 'T', path: path.join(process.env.HOME, 't.prproj') }, sequence: { id: 's1', name: 'Cut', fps: 25, duration: 60, width: 1920, height: 1080 } };
US.host.call = async (fn, a) => {
  if (fn === 'renderRanges') return { ranges: JSON.parse(JSON.stringify(ranges)) };
  if (fn === 'rangeTracks') return { tracks: [{ index: 2, name: 'Renders', count: ranges.length }] };
  if (fn === 'removeRenderRange') { ranges = ranges.filter(r => r.nodeId !== a.nodeId); return {}; }
  if (fn === 'storySequenceTiming') return { zero: 0 };
  return ['lockedTracksWithClips', 'listSequences', 'listBins'].includes(fn) ? [] : {};
};
const sr = 16000, data = new Float32Array(sr * 60).map((_, i) => ((i / sr) % 6 < 4 ? 0.3 : 0.0004) * Math.sin(i * 0.12));
Object.assign(US.audioKit, { loadAudio: async () => ({ data, sr, duration: 60 }), resolveTarget: async () => ({ kind: 'sequence', id: 's1', name: 'Cut', duration: 60, fps: 25 }), fingerprint: async () => 'x' });

async function silence(on) {
  US.settings.set('silence.settings', {});   // the slider below is remembered
  const s = US.tools.get('silence').create(), box = w.document.createElement('div'); w.document.body.appendChild(box); box.appendChild(s.el);
  const vals = () => $$(s.el, '.stat-val').map(e => e.textContent);
  played = []; button(s.el, 'Find the pauses').click();
  for (let i = 0; i < 200 && !vals().length; i++) await tick(10);
  if (on) { assert.strictEqual($$(s.el, '.strip-cover').length, 1); assert.strictEqual($$(w.document, '.empty.leaving').length, 1, 'the empty state gives way'); } else assert.strictEqual(played.length, 0, 'off: nothing moves');
  await tick(800); assert.strictEqual($$(w.document, '.strip-cover, .leaving').length, 0, 'nothing left behind');
  assert.strictEqual(vals()[0], '10');
  played = []; const sl = $$(s.el, '.slider-field').find(e => /Shortest/.test(e.textContent)).querySelector('input');
  sl.value = 3; sl.dispatchEvent(new w.Event('input'));
  assert.strictEqual(vals()[0], '0', 'a slider changes the numbers at once'); assert.strictEqual(played.length, 0);
  s.onShow(); await tick(); assert.strictEqual(played.length, 0, 'reopening the tab moves nothing');
}
async function deliver(on) {
  ranges = three();
  const d = US.tools.get('deliver').create(); w.document.body.appendChild(d.el);
  button(d.el, 'Render ranges').click(); await tick(100);
  const keys = () => $$(d.el, '.ranges-list > .list-row').map(e => e.dataset.key).join('');
  assert.strictEqual(keys(), 'abc');
  played = []; clock(); await tick(); ranges[1].name = 'changed in the Timeline'; clock(); await tick();
  assert.ok(/changed in the Timeline/.test(d.el.querySelector('.ranges-list').textContent));
  assert.strictEqual(played.length, 0, 'the look at the Timeline never animates');
  button(d.el.querySelector('.ranges-list'), 'Delete').click(); await tick(100); assert.strictEqual(keys(), 'bc');
  assert.strictEqual(played.some(e => e.dataset.key === 'b') && played.some(e => e.classList.contains('leaving')), on, 'a range deleted here: the others glide');
  await tick(700); assert.strictEqual($$(w.document, '.leaving').length, 0);
}
(async () => {
  for (const on of [true, false]) { US.settings.set('ui.motion', on); await silence(on); await deliver(on); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
