// The paused tools aren't loaded at start-up (the user asked, 16 Dec 2026): stand-ins in Advanced › In development load
// the real tool when opened (dev/tests/paused-lazy-ui.js runs the panel in jsdom as index.html starts it).
const { test } = require('./harness');
const cp = require('child_process'), path = require('path'), fs = require('fs');
const assert = require('assert');

function run() {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'paused-lazy-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let out; try { out = JSON.parse(last); } catch (e) { throw new Error('paused-lazy-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (out.crash) throw new Error(out.crash);
  return out;
}

test('paused tools: not loaded at start-up, a stand-in each, and opening one loads the real tab', () => {
  const r = run();
  assert.deepStrictEqual(r.errors, []);
  assert.deepStrictEqual(r.standIns.slice().sort(), r.paused.slice().sort(), 'every paused tool has a stand-in');
  assert.ok(r.paused.length >= 6, 'six paused tools: ' + r.paused);
  assert.deepStrictEqual(r.before, { songSplitter: false, cameras: false, soundCheck: false, colour: false, songsAction: false }, 'none of their code ran at start-up');
  for (const [id, o] of Object.entries(r.opened)) assert.deepStrictEqual(o, { real: true, current: id, head: true, crumb: true }, id + ' opened as its real tab, with the way back to Advanced');
  assert.ok(Object.values(r.after).every(Boolean), 'their code is there once opened');
  assert.strictEqual(r.again, true, 'loading twice is harmless');
});

test('paused tools: index.html leaves their files out and US.PAUSED_FILES names real files', () => {
  const root = path.join(__dirname, '..', '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(/!skip\.has\(f\)/.test(html) && /registerPausedStandIns\(paused\)/.test(html), 'the loader skips them and registers the stand-ins');
  const app = fs.readFileSync(path.join(root, 'js', 'core', 'app.js'), 'utf8');
  const files = [...app.match(/US\.PAUSED_FILES = \{([^}]*)\}/)[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
  assert.strictEqual(files.length, 6);
  for (const f of files) assert.ok(fs.existsSync(path.join(root, 'js', 'tools', f)), f + ' exists');
});
