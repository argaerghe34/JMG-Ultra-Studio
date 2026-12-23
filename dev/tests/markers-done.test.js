// Markers › Client notes: the “ticked off” animation (js/tools/35-markers-done.js, css/tools/markers-done.css) – what it
// adds goes again, it never piles up, less motion means none, and its styles move only transform and opacity.
const { test, ROOT } = require('./harness');
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { JSDOM } = require(path.join(ROOT, 'dev', 'node_modules', 'jsdom'));
const css = fs.readFileSync(path.join(ROOT, 'css', 'tools', 'markers-done.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));

function page({ reduced = false, rows = 1, wanted = true } = {}) {
  const dom = new JSDOM(`<!doctype html><body><div class="card"><div class="card-title">Client notes<span class="right">1 of 3</span></div><div class="note-bar"><i></i></div><div class="note-list">${'<div class="note-row"><div class="note-top"><input class="note-tick" type="checkbox"><button class="note-text">Too dark</button></div></div>'.repeat(rows)}</div></div><input id="pick" type="checkbox"><input id="other"></body>`, { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.US = { motion: { wanted: () => wanted } }; w.matchMedia = q => ({ matches: reduced && /reduce/.test(q) });
  for (const f of ['js/core/util.js', 'js/tools/35-markers-done.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), dom.getInternalVMContext(), { filename: f });
  const $ = s => w.document.querySelector(s), $$ = s => Array.from(w.document.querySelectorAll(s)), html = $('.card').outerHTML;
  const ended = (el, name) => { const e = new w.Event('animationend', { bubbles: true }); e.animationName = name; el.dispatchEvent(e); };
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: type === 'focusout' }));
  return { w, D: w.US.markerDone, $, $$, ended, ev, html, deco: () => $$('[aria-hidden]').length, tick: (row, on = true) => { row.querySelector('.note-tick').checked = on; w.US.markerDone.tick(row); } };
}

test('a tick: decorations nobody can click or hear, gone when the animation ends', () => {
  const p = page(), row = p.$('.note-row'); p.tick(row);
  assert.ok(row.classList.contains('md-row') && p.$('.md-wash') && p.$('.note-tick + .md-burst') && p.$$('.md-spark').length === 6);
  for (const e of p.$$('.md-wash, .md-burst')) assert.strictEqual(e.getAttribute('aria-hidden'), 'true');
  p.ended(p.$('.md-ring'), 'md-ring'); assert.strictEqual(p.deco(), 2, 'a shorter part ending doesn’t cut the rest off');
  p.ended(p.$('.md-wash'), 'md-wash'); assert.strictEqual(p.$('.card').outerHTML.replace(' class="note-row"', ''), p.html.replace(' class="note-row"', '')); assert.strictEqual(p.D._live.length, 0);
});
test('and gone after a moment when animationend never comes, even for a row taken away', async () => {
  const p = page({ rows: 2 }), [a, b] = p.$$('.note-row'); p.tick(a); p.tick(b); b.remove(); p.D.round(p.$('.card'), 'Round 2 – all done');
  await wait(850); assert.strictEqual(p.$$('.md-wash').length, 0); assert.ok(!b.querySelector('[aria-hidden]') && p.$('.md-round'));
  await wait(500); assert.strictEqual(p.deco(), 0); assert.strictEqual(p.D._live.length, 0);
});
test('many quick ticks overlap up to a cap, the oldest going first; the same row never twice', () => {
  const p = page({ rows: 20 }), rows = p.$$('.note-row'); rows.forEach(r => p.tick(r));
  assert.strictEqual(p.D._live.length, p.D.CAP); assert.strictEqual(p.$$('.md-wash').length, p.D.CAP); assert.strictEqual(p.$$('.md-row').length, p.D.CAP);
  assert.ok(rows[19].classList.contains('md-row') && !rows[0].classList.contains('md-row'));
  p.tick(rows[19]); p.tick(rows[19]); assert.strictEqual(rows[19].querySelectorAll('.md-wash').length, 1);
  p.D._live.slice().forEach(d => d.end()); assert.strictEqual(p.deco(), 0);
});
test('unticking is quiet, and stops a tick still going', () => {
  const p = page(), row = p.$('.note-row'); p.tick(row, false); assert.strictEqual(p.deco(), 0);
  p.tick(row); p.tick(row, false); assert.strictEqual(p.deco(), 0); assert.ok(!row.classList.contains('md-row') && !p.D._live.length);
  const box = p.$('#pick'); p.D.small(box); assert.ok(!box.classList.contains('md-small'));
});
test('a round finished: the bar shines and its name shows, then all is as it was', () => {
  const p = page(), card = p.$('.card'); p.D.round(card, 'Round 2 – all done');
  assert.ok(p.$('.note-bar > .md-shine') && p.$('.md-round').textContent === 'Round 2 – all done' && p.$('.md-round-words').lastChild.textContent === ' – all done' && p.$('.md-round').getAttribute('aria-hidden') === 'true');
  p.tick(p.$('.note-row')); p.ended(p.$('.md-wash'), 'md-wash'); assert.ok(p.$('.md-round'), 'a row’s end isn’t the card’s');
  p.ended(p.$('.md-round'), 'md-round'); assert.strictEqual(p.deco(), 0); assert.ok(!card.classList.contains('md-card'));
});
test('a box that only chooses rows: a pop, nothing added', () => {
  const p = page(), box = p.$('#pick'); box.checked = true; p.D.small(box);
  assert.ok(box.classList.contains('md-small') && p.deco() === 0); p.ended(box, 'md-small'); assert.ok(!box.classList.contains('md-small') && !p.D._live.length);
});
test('less motion asked for: nothing moves and nothing is added; and nothing at all is no error', () => {
  const p = page({ reduced: true }), box = p.$('#pick'); p.tick(p.$('.note-row')); p.D.round(p.$('.card'), 'x'); box.checked = true; p.D.small(box);
  assert.strictEqual(p.deco(), 0); assert.strictEqual(p.$$('.md-row, .md-card, .md-small').length, 0); assert.strictEqual(p.D._live.length, 0); assert.ok(p.$('.note-tick').checked);
  p.D.tick(null); p.D.round(null, ''); p.D.small(null);
});
test('switched off in Settings › Layout › Animations: the same, whatever the computer says', () => {
  const p = page({ wanted: false }), box = p.$('#pick'); p.tick(p.$('.note-row')); p.D.round(p.$('.card'), 'x'); box.checked = true; p.D.small(box);
  assert.strictEqual(p.deco(), 0); assert.strictEqual(p.$$('.md-row, .md-card, .md-small').length, 0); assert.strictEqual(p.D._live.length, 0);
});
test('ticked rows leave the list only once the pointer and the typing have left it', async () => {
  const p = page(), list = p.$('.note-list'); let n = 0; const H = p.D.hold(list, () => n++, 30);
  p.ev(list, 'pointerenter'); p.ev(list, 'pointerleave'); await wait(60); assert.strictEqual(n, 0, 'nothing ticked, nothing to do');
  p.ev(list, 'pointerenter'); H.wait(); await wait(60); assert.strictEqual(n, 0, 'the pointer is on it');
  p.ev(list, 'pointerleave'); await wait(10); p.ev(list, 'pointerenter'); await wait(60); assert.strictEqual(n, 0, 'it came back');
  p.ev(list, 'pointerleave'); await wait(60); assert.strictEqual(n, 1); await wait(60); assert.strictEqual(n, 1, 'once');
  const reply = list.appendChild(p.w.document.createElement('input')); reply.focus(); H.wait(); await wait(60); assert.strictEqual(n, 1, 'a reply is being typed');
  p.$('#other').focus(); await wait(60); assert.strictEqual(n, 2);
  H.wait(); H.now(); H.now(); assert.strictEqual(n, 3); H.wait(); H.off(); await wait(60); assert.strictEqual(n, 3);
});
test('the styles move only transform and opacity, and use nothing Chromium 99 lacks', () => {
  const frames = css.match(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})*\s*\}/g) || []; assert.strictEqual(frames.length, (css.match(/@keyframes/g) || []).length); assert.ok(frames.length > 8);
  const names = new Set(frames.map(f => /@keyframes ([\w-]+)/.exec(f)[1]));
  for (const f of frames) for (const [, body] of f.slice(f.indexOf('{') + 1).matchAll(/\{([^{}]*)\}/g)) for (const d of body.split(';').map(x => x.trim()).filter(Boolean)) assert.ok(/^(transform|opacity):/.test(d), d);
  for (const [, n] of css.matchAll(/animation: (md-[\w-]+)/g)) assert.ok(names.has(n), `${n} has its keyframes`);
  for (const [re, what] of [[/:has\(/, ':has()'], [/color-mix/, 'color-mix'], [/@container|container-type/, 'container queries'], [/@layer/, '@layer'], [/[{;]\s*(translate|scale|rotate)\s*:/, 'translate:/scale:/rotate:'], [/&/, 'nesting'], [/transition/, 'transitions'], [/infinite/, 'endless animation'], [/dashoffset|box-shadow|filter|will-change/, 'costly things'], [/#[0-9a-f]{3,8}\b|rgba?\(/i, 'its own colours']]) assert.ok(!re.test(css), what);
  let depth = 0; for (const m of css.replace(/@media[^{]*\{([\s\S]*?\})\s*\}/g, '$1').replace(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '').matchAll(/[{}]/g)) { depth += m[0] === '{' ? 1 : -1; assert.ok(depth >= 0 && depth < 2, 'nested rules'); }
  for (const c of ['wash', 'burst', 'ring', 'spark', 'shine', 'round']) assert.ok(new RegExp(`\\.md-${c}[^{}]*\\{ position: absolute; pointer-events: none; \\}`).test(css), c);
});
