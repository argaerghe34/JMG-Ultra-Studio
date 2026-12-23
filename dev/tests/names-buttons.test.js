// UI review, 23 Dec 2026: a tool has one name everywhere (tab, title, sidebar); a place's tabs are never scrolled out of
// sight; and a tool's main button stays in view while its settings scroll (names-buttons-ui.js runs the panel in jsdom).
const { test } = require('./harness');
const cp = require('child_process'), fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', '..', 'css', 'app.css'), 'utf8');
let memo = null;
function ui() {
  if (memo) return memo;
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'names-buttons-ui.js')], { encoding: 'utf8', timeout: 120000 });
  const last = (r.stdout || '').trim().split('\n').pop();
  let out; try { out = JSON.parse(last); } catch (e) { throw new Error('names-buttons-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  if (out.crash) throw new Error(out.crash);
  return (memo = out);
}

test('one name per tool: the tab, the title and the sidebar say the same', () => {
  const o = ui();
  assert.deepStrictEqual(o.shorts, [], 'no second, shorter name');
  assert.ok(o.tabs.length >= 12 && o.titles.length > o.tabs.length);
  for (const [id, name, tab, n] of o.tabs) if (n > 1) assert.strictEqual(tab, name, `${id}: its tab`);
  for (const [id, name, title] of o.titles) if (title != null) assert.strictEqual(title, name, `${id}: its title`);
  assert.ok(o.titles.some(t => t[0] === 'assistant' && t[2] === 'Ask'));
  assert.strictEqual(o.railName, 'Subclip Maker');
});

test('every tab of a place is in sight: the row wraps, it never scrolls sideways', () => {
  const rule = /\.place-tabs \{([^}]*)\}/.exec(css)[1];
  assert.ok(/flex-wrap: wrap/.test(rule) && !/overflow-x/.test(rule));
});

test('the main button stays in view on the long screens', () => {
  assert.ok(/\.tool-body > \.main-action, \.main-action\.stay \{ position: sticky; bottom:/.test(css));
  // (Safe Zones too, but it draws on a canvas, which jsdom hasn’t got)
  assert.deepStrictEqual(ui().main, { selects: 'Find selects', brollfinder: 'Find B-roll', youtube: 'Download and import', mcselects: 'Make the MC Selects sequence' });
});
