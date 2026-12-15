// Parses every .jsx as ES3 (what Premiere's ExtendScript understands) and every panel .js as ES2021.
// ES3 also forbids reserved words as object keys or after a dot (e.g. {in: 1} or a.class), which acorn allows, so we check that too.
const acorn = require('acorn'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const RESERVED = new Set(('break case catch continue default delete do else finally for function if in instanceof new return switch this throw try typeof var void while with ' +
  'class const enum export extends import super null true false ' +
  // ES3's "future reserved" words: ExtendScript refuses them too (a {native: …} key stopped nle.jsx loading, 19 Nov 2026)
  'abstract boolean byte char debugger double final float goto implements int interface long native package private protected public short static synchronized throws transient volatile').split(' '));
let bad = 0;

function walkAst(node, fn) {
  if (!node || typeof node.type !== 'string') return;
  fn(node);
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (Array.isArray(v)) v.forEach(c => c && typeof c.type === 'string' && walkAst(c, fn));
    else if (v && typeof v.type === 'string') walkAst(v, fn);
  }
}

function check(file, ecmaVersion) {
  const src = fs.readFileSync(file, 'utf8');
  let ast;
  try { ast = acorn.parse(src, { ecmaVersion, allowReserved: true, locations: true }); }
  catch (e) { bad++; console.log(`✗ ${path.relative(root, file)}:${e.loc ? e.loc.line + ':' + e.loc.column : ''} ${e.message}`); return; }
  if (ecmaVersion !== 3) return;
  // ES5-only helpers ExtendScript hasn't got (as dev/tests/jsx-premiere.test.js checks): array helpers by name (strings
  // have indexOf in ES3, so .indexOf only on an array literal), Object.keys & co., Array.isArray/from, String trim/pad…
  const ES5 = /\.(forEach|map|filter|reduce|reduceRight|some|every|find|findIndex|includes|trim|trimStart|trimEnd|startsWith|endsWith|padStart|repeat)\s*\(|\b(Object\.(keys|values|entries|assign|create)|Array\.(isArray|from))\s*\(|\]\s*\.\s*indexOf\s*\(/;
  src.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, '""');
    if (ES5.test(code)) { bad++; console.log(`✗ ${path.relative(root, file)}:${i + 1} ES5-only call (ExtendScript is ES3): ${line.trim().slice(0, 100)}`); }
  });
  walkAst(ast, n => {
    let name = null;
    if (n.type === 'Property' && !n.computed && n.key.type === 'Identifier') name = n.key.name;
    if (n.type === 'MemberExpression' && !n.computed && n.property.type === 'Identifier') name = n.property.name;
    if (name && RESERVED.has(name)) { bad++; console.log(`✗ ${path.relative(root, file)}:${n.loc.start.line} reserved word "${name}" used as a property name (quote it for ExtendScript)`); }
    if (n.type === 'VariableDeclaration' && n.kind !== 'var') { bad++; console.log(`✗ ${path.relative(root, file)}:${n.loc.start.line} "${n.kind}" is not ES3`); }
  });
}
function walk(dir, ext, v) { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (fs.statSync(p).isDirectory()) walk(p, ext, v); else if (p.endsWith(ext)) check(p, v); } }
walk(path.join(root, 'jsx'), '.jsx', 3);
walk(path.join(root, 'js'), '.js', 2021);
console.log(bad ? `${bad} problem(s)` : 'All scripts parse.');
process.exit(bad ? 1 : 0);
