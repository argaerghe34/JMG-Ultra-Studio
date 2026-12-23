// Turns dev/docs/guide.md (+ tools.md) into "Read me first.html" – a self-contained, offline page shipped with the installer.
const fs = require('fs'), path = require('path');
const dir = __dirname;
const logo = fs.readFileSync(path.join(dir, '..', '..', 'assets', 'logo-one-colour.svg'), 'utf8').trim();   // white on the page's purple header
let md = fs.readFileSync(path.join(dir, 'guide.md'), 'utf8');
// the Tools section: every "### Name – …" section from tools-*.md, in the order of the panel's rail (later files win)
const sections = {};
for (const f of ['tools-cut.md', 'tools-find.md', 'tools-finish.md', 'tools-story.md', 'tools-broll.md', 'tools-cameras.md', 'tools-colour.md', 'tools-ask.md', 'tools-memorybox.md']) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const part of text.split(/^(?=### )/m)) { const m = /^### ([^–\n]+?) –/.exec(part); if (m) sections[m[1].trim()] = part.trim(); }
}
// the rail's order (js/core/app.js US.PLACES, 19 Nov 2026): Story, Edit, Deliver, Advanced, Ask – then the tools in development
const ORDER = [[null, ['Story']], ['Story', ['Story wiki', 'Word cloud']], ['Edit', ['Quick effects', 'Markers', 'Safe Zones', 'Silence Cut', 'Beat Cut', 'Producer']],
  ['Deliver', ['Final Check', 'Deliver']], ['Advanced', ['Selects', 'Subclip Maker', 'Timeline Footage', 'Export from Bin', 'MC Selects', 'Take Sets', 'Podcast', 'mVFX', 'B-roll finder', 'Auto Sync', 'Download']], ['Ask', ['Ask']],
  ['Advanced › In development', ['Colour', 'Camera Switch', 'B-roll', 'Sound Check', 'Song Splitter', 'Memory Box']]];
// every tool in Advanced (js/core/app.js US.ADVANCED_TOOLS, plus the ones a tool file adds itself) must be in ORDER
const advancedNames = (function () {
  const root = path.join(dir, '..', '..'), toolsDir = path.join(root, 'js', 'tools');
  const app = fs.readFileSync(path.join(root, 'js', 'core', 'app.js'), 'utf8');
  const ids = new Set(((/US\.ADVANCED_TOOLS = \[([^\]]*)\]/.exec(app) || [])[1] || '').match(/[\w-]+/g) || []);
  const names = {};
  for (const f of fs.readdirSync(toolsDir).filter(f => f.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(toolsDir, f), 'utf8');
    let m; const re = /US\.tools\.register\(\{\s*id: '([\w-]+)', name: '([^']+)'/g;
    while ((m = re.exec(src))) names[m[1]] = m[2];
    const add = /ADVANCED_TOOLS\.includes\('([\w-]+)'\)\)/g;
    while ((m = add.exec(src))) ids.add(m[1]);
  }
  return Array.from(ids).map(id => names[id] || id);
})();
const inAdvanced = (ORDER.find(([g]) => g === 'Advanced') || [null, []])[1];
const notInGuide = advancedNames.filter(n => !inAdvanced.includes(n));
if (notInGuide.length) throw new Error('Advanced has tools the guide leaves out (add a ### section in a tools-*.md and put it in ORDER): ' + notInGuide.join(', '));
const tools = ORDER.map(([group, names]) => (group ? `**${group}**\n\n` : '') + names.map(n => { if (!sections[n]) throw new Error('No guide section for ' + n); return sections[n]; }).join('\n\n')).join('\n\n');
md = md.replace('{{TOOLS}}', tools);
const aiCosts = fs.existsSync(path.join(dir, 'ai-costs.md')) ? fs.readFileSync(path.join(dir, 'ai-costs.md'), 'utf8') : '';
md = md.replace('{{AICOSTS}}', aiCosts);
// the quick start first (the user's note 57: the guide was buried under what's new) – from QUICKSTART.md at the
// repository root, the same page GitHub and Settings › Quick start show: its # title becomes this page's first ## and
// its own ## sections go one level down
const qsFile = path.join(dir, '..', '..', 'QUICKSTART.md');
const quick = fs.existsSync(qsFile) ? fs.readFileSync(qsFile, 'utf8').replace(/\r/g, '').replace(/^## /gm, '### ').replace(/^# /m, '## ') : '';
md = md.replace('{{QUICKSTART}}', quick);
// what's new after the guide, as one section (each version a ### under it, so the contents line stays short)
const whatsNew = fs.existsSync(path.join(dir, 'whats-new.md')) ? fs.readFileSync(path.join(dir, 'whats-new.md'), 'utf8') : '';
md = md.replace('{{WHATSNEW}}', whatsNew ? '## What\'s new\n\n' + whatsNew.replace(/\r/g, '').replace(/^## (?:What's new in )?/gm, '### ') : '');
const version = (fs.readFileSync(path.join(dir, '..', '..', 'CSXS', 'manifest.xml'), 'utf8').match(/ExtensionBundleVersion="([^"]+)"/) || [])[1];

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*(?![\s*])([^*]+?)\*(?![*\w])/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
const out = []; let list = null, para = [], table = null;
const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
const flushTable = () => { if (!table) return; const [head, ...rows] = table; out.push(`<table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); table = null; };
const flush = () => { flushTable(); if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } if (list) { out.push(`<${list.t}>${list.items.map(i => `<li>${inline(i.text)}${i.sub ? `<ul>${i.sub.map(x => `<li>${inline(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</${list.t}>`); list = null; } };
for (const line of md.split('\n')) {
  let m;
  if (/^\s*\|/.test(line)) { if (para.length || list) { const t = table; table = null; flush(); table = t; } if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue; (table = table || []).push(cells(line)); continue; }
  if (table) flushTable();
  if (!line.trim()) { flush(); continue; }
  if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) { flush(); const id = m[2].toLowerCase().replace(/[^a-z0-9]+/g, '-'); out.push(`<h${m[1].length} id="${id}">${inline(m[2])}</h${m[1].length}>`); continue; }
  // a bullet indented under a numbered step belongs to that step
  if (list && list.t === 'ol' && (m = /^\s{2,}[-*]\s+(.*)$/.exec(line))) { const last = list.items[list.items.length - 1]; (last.sub = last.sub || []).push(m[1]); continue; }
  if ((m = /^\s*[-*]\s+(.*)$/.exec(line))) { if (para.length) flush(); if (!list || list.t !== 'ul') { flush(); list = { t: 'ul', items: [] }; } list.items.push({ text: m[1] }); continue; }
  if ((m = /^\s*\d+\.\s+(.*)$/.exec(line))) { if (para.length) flush(); if (!list || list.t !== 'ol') { flush(); list = { t: 'ol', items: [] }; } list.items.push({ text: m[1] }); continue; }
  if (list && /^\s{2,}\S/.test(line)) { const last = list.items[list.items.length - 1]; if (last.sub) last.sub[last.sub.length - 1] += ' ' + line.trim(); else last.text += ' ' + line.trim(); continue; }
  if (list) flush();
  para.push(line.trim());
}
flush();
const toc = out.filter(x => x.startsWith('<h2')).map(x => { const m = /id="([^"]+)">(.*?)<\/h2>/.exec(x); return `<a href="#${m[1]}">${m[2]}</a>`; }).join('');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>JMG Ultra Studio – read me first</title>
<style>
:root { --bg:#fbfbfd; --text:#1c1c22; --muted:#5d5d6b; --accent:#6a5ae0; --card:#ffffff; --border:#e5e5ee; --code:#f1f0fb; }
@media (prefers-color-scheme: dark) { :root { --bg:#16161b; --text:#ececf1; --muted:#a3a3b2; --accent:#9b8cff; --card:#1f1f26; --border:#30303a; --code:#2a2840; } }
* { box-sizing: border-box; } body { margin:0; background:var(--bg); color:var(--text); font:16px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
header { padding:40px 20px 28px; background:linear-gradient(135deg,#7c6cf0,#c45cff); color:#fff; }
header .wrap { max-width:820px; margin:0 auto; display:flex; gap:16px; align-items:center; }
.mark { width:56px; height:56px; border-radius:15px; background:rgba(255,255,255,.18); display:grid; place-items:center; flex:none; }
.mark svg { width:36px; height:36px; display:block; }
header h1 { margin:0; font-size:28px; } header p { margin:2px 0 0; opacity:.9; }
nav { max-width:820px; margin:18px auto 0; padding:0 20px; display:flex; flex-wrap:wrap; gap:6px; }
nav a { font-size:14px; padding:4px 10px; border:1px solid var(--border); border-radius:99px; color:var(--text); text-decoration:none; background:var(--card); }
main { max-width:820px; margin:0 auto; padding:10px 20px 60px; }
h2 { margin:38px 0 10px; font-size:22px; padding-top:6px; border-top:1px solid var(--border); }
h3 { margin:26px 0 6px; font-size:18px; color:var(--accent); }
p, li { color:var(--text); } ul, ol { padding-left:22px; } li { margin:4px 0; }
code { background:var(--code); padding:1px 6px; border-radius:5px; font-size:.9em; word-break:break-word; }
strong { font-weight:650; } a { color:var(--accent); }
table { border-collapse:collapse; width:100%; margin:12px 0; font-size:14px; } th, td { text-align:left; padding:7px 10px; border-bottom:1px solid var(--border); vertical-align:top; } th { color:var(--muted); font-weight:600; }
footer { color:var(--muted); font-size:13px; text-align:center; padding:20px; }
</style></head><body>
<header><div class="wrap"><div class="mark">${logo}</div><div><h1>JMG Ultra Studio</h1><p>Your editing tools inside Premiere Pro and DaVinci Resolve Studio · version ${version}</p></div></div></header>
<nav>${toc}</nav>
<main>${out.join('\n')}</main>
<footer>JMG Ultra Studio ${version} · works offline · your footage stays on your computer unless you choose otherwise</footer>
</body></html>`;
// --check: build it and report, without writing the page (dev/tests/guide-sections.test.js)
if (process.argv.includes('--check')) console.log('OK', html.length, 'bytes');
else {
  fs.writeFileSync(path.join(dir, 'Read me first.html'), html);
  console.log('Wrote', path.join(dir, 'Read me first.html'), html.length, 'bytes');
}
