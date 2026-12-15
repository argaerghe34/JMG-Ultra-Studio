// Story's hostFns (what Home › Check my setup checks) lists every editor command Story's files call, and every one of
// them exists on both sides: Premiere (jsx/) and Resolve (resolve/host/). Resolve-only commands are listed apart.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { test } = require('./harness');
const ROOT = path.join(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const storyFiles = fs.readdirSync(path.join(ROOT, 'js/tools')).filter(f => /^22-story.*\.js$/.test(f)).map(f => 'js/tools/' + f);

function hostFns() {
  const src = read('js/tools/22-story.js');
  const m = /hostFns:\s*\[([\s\S]*?)\]\.concat\(RES \? \[([\s\S]*?)\]/.exec(src);
  assert.ok(m, 'Story’s hostFns list is where this test expects it');
  const names = s => (s.match(/'([A-Za-z]+)'/g) || []).map(x => x.slice(1, -1));
  return { both: names(m[1]), resolveOnly: names(m[2]) };
}
const called = () => Array.from(new Set(storyFiles.flatMap(f => (read(f).match(/host\.call\('([A-Za-z]+)'/g) || []).map(x => x.slice(11, -1)))));
const allText = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(d => (d.isDirectory() ? allText(path.join(dir, d.name)) : /\.(jsx|js)$/.test(d.name) ? [read(path.join(dir, d.name))] : [])).join('\n');

test('every command Story calls is in its hostFns', () => {
  const { both, resolveOnly } = hostFns(), listed = new Set(both.concat(resolveOnly));
  const missing = called().filter(n => !listed.has(n));
  assert.deepStrictEqual(missing, [], 'add these to Story’s hostFns');
});

test('every command in Story’s hostFns exists in Premiere and in Resolve', () => {
  const { both, resolveOnly } = hostFns(), jsx = allText('jsx'), res = allText('resolve/host');
  const inJsx = n => new RegExp(`fn\\.${n}\\s*=`).test(jsx), inRes = n => new RegExp(`(^|[\\s,{])(async\\s+)?${n}\\s*(\\(|:)`, 'm').test(res);
  assert.deepStrictEqual(both.filter(n => !inJsx(n)), [], 'missing in jsx/');
  assert.deepStrictEqual(both.concat(resolveOnly).filter(n => !inRes(n)), [], 'missing in resolve/host/');
});

test('the panel’s own commands (US.host.coreFns, checked by Home › Check my setup) exist in Premiere and in Resolve; Selects and Deliver list the ones they call (PA5)', () => {
  const src = read('js/core/host.js'), m = /const coreFns = \{ both: \[([^\]]*)\], resolve: \[([^\]]*)\] \}/.exec(src);
  assert.ok(m, 'coreFns is where this test expects it');
  const names = s => (s.match(/'([A-Za-z]+)'/g) || []).map(x => x.slice(1, -1));
  const both = names(m[1]), resolveOnly = names(m[2]), jsx = allText('jsx'), res = allText('resolve/host');
  const inJsx = n => new RegExp(`fn\\.${n}\\s*=`).test(jsx), inRes = n => new RegExp(`(^|[\\s,{])(async\\s+)?${n}\\s*(\\(|:)`, 'm').test(res);
  assert.ok(both.length >= 4 && resolveOnly.length >= 2);
  assert.deepStrictEqual(both.filter(n => !inJsx(n)), [], 'missing in jsx/');
  assert.deepStrictEqual(both.concat(resolveOnly).filter(n => !inRes(n)), [], 'missing in resolve/host/');
  assert.deepStrictEqual(resolveOnly.filter(inJsx), [], 'Resolve-only ones aren’t in jsx/');
  assert.ok(/check my setup|coreFns/i.test(read('js/tools/00-home.js')) && read('js/tools/00-home.js').includes('US.host.coreFns'), 'Home checks them');
  for (const [file, fn] of [['js/tools/10-selects.js', 'selectsStills'], ['js/tools/33-deliver.js', 'fitToSize']]) {
    const s = read(file);
    assert.ok(s.includes(`host.call('${fn}'`) && new RegExp(`hostFns:[^\\n]*'${fn}'`).test(s), `${file} lists ${fn}`);
  }
});
