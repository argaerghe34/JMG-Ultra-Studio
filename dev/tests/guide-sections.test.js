// The guide ("Read me first.html") has a section for every tool in Advanced, and no stale copies of a section
// (make-guide.js fails otherwise; --check builds it without writing the page).
const assert = require('assert');
const cp = require('child_process'), fs = require('fs'), path = require('path');
const { test, ROOT } = require('./harness');
const DOCS = path.join(ROOT, 'dev', 'docs');

test('make-guide.js builds the guide, with every Advanced tool in it', () => {
  const r = cp.spawnSync(process.execPath, [path.join(DOCS, 'make-guide.js'), '--check'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, (r.stderr || r.stdout).slice(-1500));
  assert.ok(/^OK /m.test(r.stdout), r.stdout);
});
test('each tool section is written once across the tools-*.md files', () => {
  const seen = {};
  for (const f of fs.readdirSync(DOCS).filter(f => /^tools-.*\.md$/.test(f))) {
    for (const m of fs.readFileSync(path.join(DOCS, f), 'utf8').matchAll(/^### ([^–\n]+?) –/gm)) (seen[m[1].trim()] = seen[m[1].trim()] || []).push(f);
  }
  const twice = Object.entries(seen).filter(([, fs]) => fs.length > 1).map(([n, fs]) => `${n} (${fs.join(', ')})`);
  assert.deepStrictEqual(twice, []);
});
test('the guide names settings and buttons that exist', () => {
  const guide = fs.readFileSync(path.join(DOCS, 'guide.md'), 'utf8') + fs.readFileSync(path.join(DOCS, 'tools-story.md'), 'utf8');
  assert.ok(!/Transcribe with Resolve/.test(guide), 'the Resolve button is “Read transcripts from Resolve…”');
  assert.ok(!/Settings › Listen to delivery/.test(guide), 'the Settings part is “Listening models for Story”');
});
