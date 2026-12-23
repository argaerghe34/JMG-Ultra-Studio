// Headless check of Deliver › Bin export and Ask › Edit's question card: both screens drawn in jsdom with a stubbed
// Premiere bridge; fails on any exception or missing text. Run on its own (node dev/tests/deliver-bin-ui.js).
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'us-ui-'));
process.env.APPDATA = process.env.LOCALAPPDATA = process.env.HOME;
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div><div id="toasts"></div></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only', url: 'file://' + path.join(ROOT, 'index.html') });
const w = dom.window;
w.require = require; w.process = process; w.Buffer = Buffer; w.console = console;
w.ResizeObserver = function () { return { observe() {}, disconnect() {} }; };
w.IntersectionObserver = function () { return { observe() {}, disconnect() {} }; };
w.HTMLCanvasElement.prototype.getContext = () => null;
w.document.elementsFromPoint = () => [];
w.Element.prototype.scrollIntoView = function () {};
const errors = [];
w.addEventListener('error', e => errors.push(e.error ? e.error.stack : e.message));
const ctx = dom.getInternalVMContext();
const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
for (const f of ['util', 'platform', 'store', 'host', 'jobs', 'motion', 'ui', 'app', 'time', 'transcript']) run(`js/core/${f}.js`);
const US = w.US;
const calls = [];
const PR = { bins: ['All Songs'], more: 0, sequences: [{ id: 's1', name: 'Song 1', bin: 'All Songs', duration: 200, video: 4, audio: 2 }], clips: [{ id: 'e1', name: 'End screen.mp4', file: 'End screen.mp4', bin: 'Graphics', kind: 'video' }] };
US.host.call = async (fn, a) => {
  calls.push(fn);
  switch (fn) {
    case 'listBins': return [{ id: 'r', path: '(Project root)' }, { id: 'b', path: 'All Songs' }];
    case 'binSequences': return [{ id: 's1', name: 'Song 1', width: 3840, height: 2160, duration: 200, bin: 'All Songs' }, { id: 's2', name: 'Song 2', width: 3840, height: 2160, duration: 150, bin: 'All Songs' }];
    case 'deliverPresets': return { h264: '/p/h264.epr' };
    case 'binItems': return [{ id: 'n1', name: 'Song 1', kind: 'sequence', bin: 'All Songs' }];
    case 'editProject': return PR;
    default: return {};
  }
};
US.ctx = { project: { name: 'Test', path: path.join(process.env.HOME, 'test.prproj') }, sequence: null };
US.tools.open = () => {};
run('js/tools/22-story-ignore.js'); run('js/tools/44-youtube.js'); run('js/tools/33-deliver-nlexml.js'); run('js/tools/33-deliver-move.js'); run('js/tools/33-deliver-project.js'); run('js/tools/33-deliver.js'); run('js/tools/41-edit.js'); run('js/tools/40-assistant.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fail = m => { console.error('✗ ' + m); process.exitCode = 1; };

(async () => {
  // Deliver › Bin export
  US.settings.set('deliver.bin', { binId: 'b', skip: ['s2'] });
  const d = US.tools.get('deliver').create();
  w.document.body.appendChild(d.el);
  d.onShow({ tab: 'bin' });
  await sleep(200);
  const txt = d.el.textContent;
  for (const want of ['Bin export', 'Include the bins inside it', 'Song 1', 'Song 2', '1 of 2 sequences will export', 'Export the sequences', 'Start rendering straight away']) if (!txt.includes(want)) fail(`Deliver: “${want}” missing`);
  if (!calls.includes('binSequences')) fail('Deliver: the bin wasn’t read');
  // Deliver › Other editors, with Move the whole project
  d.onShow({ tab: 'move' });
  await sleep(100);
  const mt = d.el.textContent;
  for (const want of ['Send this sequence to another editor', 'Move the whole project', 'Save the whole project', 'Rebuild a project saved in DaVinci Resolve', 'Put it all in one bin named after the project', 'Rebuild it here']) if (!mt.includes(want)) fail(`Other editors: “${want}” missing`);
  if (/\bnull\b|undefined/.test(mt)) fail('Other editors: “null” or “undefined” on screen');
  // Ask › Edit: a plan with questions shows a card with pickers
  US.ai = { available: () => true, label: () => 'Claude', json: async () => ({ reply: 'A few things first.', done: false, steps: [], questions: [{ ask: 'Which clip?', kind: 'clip', options: [] }, { ask: 'Which track?', kind: 'track', options: [] }, { ask: 'Sound?', kind: 'choice', options: ['Picture only', 'Picture and sound'] }] }) };
  US.settings.set('editAsk.where', 'bin'); US.settings.set('editAsk.bin', 'b');
  const a = US.tools.get('assistant').create();
  w.document.body.appendChild(a.el);
  a.onShow();
  const seg = Array.from(a.el.querySelectorAll('button.seg')).find(b => /Edit/.test(b.textContent));
  if (seg) seg.click(); else fail('Ask: no Edit mode button');
  await sleep(50);
  const input = a.el.querySelector('.chat-bar textarea, .chat-bar input');
  input.value = 'end screen on every sequence'; input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  const sendBtn = a.el.querySelector('.chat-bar button'); if (sendBtn) sendBtn.click();
  await sleep(400);
  const at = a.el.textContent;
  for (const want of ['A few questions first', 'Which clip?', 'Which track?', 'Picture only', 'Answer']) if (!at.includes(want)) fail(`Ask: “${want}” missing`);
  const sel = Array.from(a.el.querySelectorAll('.edit-question select'));
  if (sel.length !== 2 || !Array.from(sel[0].options).some(o => /End screen\.mp4/.test(o.textContent)) || !Array.from(sel[1].options).some(o => o.value === 'V5')) fail('Ask: the clip and track pickers aren’t filled');
  // YouTube: no sign-in on screen; a blocked video brings the question, and the answer is remembered
  const y = US.tools.get('youtube').create(); w.document.body.appendChild(y.el); y.onShow(); await sleep(100);
  for (const want of ['Paste links from YouTube', 'Best for editing', 'Download and import']) if (!y.el.textContent.includes(want)) fail(`YouTube: “${want}” missing`);
  if (/age-restricted|signed in/i.test(y.el.textContent)) fail('YouTube: the sign-in shows before it’s needed');
  // a folder and a bin (as before), or a folder only: the bin picker hides and the button says Download
  const segFolder = Array.from(y.el.querySelectorAll('button.seg')).find(b => /A folder only/.test(b.textContent));
  if (!segFolder || !y.el.textContent.includes('A folder and a bin')) fail('Download: no folder / bin switch');
  else {
    segFolder.click(); await sleep(30);
    const binField = Array.from(y.el.querySelectorAll('select')).find(sl => Array.from(sl.options).some(o => /All Songs/.test(o.textContent)));
    if (!binField || binField.closest('div[style*="none"]') == null) fail('Download: the bin picker still shows with “A folder only”');
    if (!/nothing is added to the project/.test(y.el.textContent) || !Array.from(y.el.querySelectorAll('button')).some(b => b.textContent.trim() === 'Download')) fail('Download: folder only isn’t said');
    if ((US.settings.get('youtube', {}) || {}).toBin !== false) fail('Download: folder only not remembered');
    Array.from(y.el.querySelectorAll('button.seg')).find(b => /A folder and a bin/.test(b.textContent)).click(); await sleep(30);
  }
  const realRun = US.jobs.run, runs = [];
  US.jobs.run = async (o, fn) => { runs.push(o.title); return runs.length === 1 ? { done: [], failed: [{ url: 'https://youtu.be/AGEAGE12', title: 'Concert', why: 'age', signIn: true }], summary: '' } : { done: [{}], failed: [], summary: '' }; };
  y.el.querySelector('textarea').value = 'https://youtu.be/AGEAGE12';
  Array.from(y.el.querySelectorAll('button')).find(b => /Download and import/.test(b.textContent)).click();
  await sleep(150);
  const dlg = w.document.body.textContent;
  for (const want of ['YouTube wants a signed-in account', '“Concert” is age-restricted', 'Signed in to a browser', 'A cookies file', 'Firefox (most reliable)', 'Sign in and try again', 'Skip them']) if (!dlg.includes(want)) fail(`YouTube sign-in: “${want}” missing`);
  const ok = Array.from(w.document.querySelectorAll('button')).find(b => /Sign in and try again/.test(b.textContent));
  if (ok) ok.click(); else fail('YouTube sign-in: no button');
  await sleep(150);
  if (runs.length !== 2 || !/need a sign-in/.test(runs[1])) fail('YouTube sign-in: not tried again: ' + runs.join(' | '));
  if ((US.settings.get('youtube', {}) || {}).signIn !== 'browser' || !/signed in with Firefox/.test(y.el.textContent)) fail('YouTube sign-in: not remembered');
  US.jobs.run = realRun;
  if (errors.length) fail('errors:\n' + errors.join('\n'));
  if (!process.exitCode) console.log('ok – Bin export, the question card and Story’s Leave out and YouTube draw');
  setTimeout(() => process.exit(process.exitCode || 0), 50);
})().catch(e => { fail(e.stack); process.exit(1); });
