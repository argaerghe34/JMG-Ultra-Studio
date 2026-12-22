// The top bar's project and AI menus, clicked in the whole panel (jsdom). Run by project-switch.test.js.
const { US, w, boot } = require('./panel-dom');
const assert = require('assert');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await boot();
  const D = w.document, real = US.host.call, calls = [];
  let target = '/a/One.prproj', chosen = false; const P = [{ name: 'One', path: '/a/One.prproj' }, { name: 'Two', path: '/b/Two.prproj' }];
  US.host.call = async (fn, a) => {
    if (fn === 'listProjects') return P.map(p => Object.assign({ id: p.path, target: p.path === target, chosen: chosen && p.path === target }, p));
    if (fn === 'chooseProject') { calls.push(a.id); chosen = !!a.id; if (a.id) target = a.id; return { name: P.find(p => p.path === target).name, front: true }; }
    if (fn === 'context') { const p = P.find(x => x.path === target); return p ? { project: { name: p.name, path: p.path, chosen }, sequence: null, selection: 0 } : { project: { name: 'One', path: '/a/One.prproj' }, sequence: null, selection: 0 }; }
    return real(fn, a);
  };
  await US.refreshContext();
  const chip = D.querySelector('button.ctx-chip'), rows = () => [...D.querySelectorAll('.bar-menu button')];
  const text = () => rows().map(b => (b.classList.contains('on') ? '*' : '') + b.querySelector('.bar-menu-text span').textContent);
  chip.click(); await wait(20);
  assert.deepStrictEqual(text(), ['*One', 'Two', 'Follow Premiere']);
  rows()[1].click(); await wait(30);
  assert.deepStrictEqual(calls, ['/b/Two.prproj']); assert.ok(/Two/.test(chip.textContent) && chip.classList.contains('picked') && !D.querySelector('.bar-menu'));
  US.chatsBusy = () => true; chip.click(); await wait(20); rows()[0].click(); await wait(30);
  assert.strictEqual(calls.length, 1, 'not while a chat is working'); assert.ok(/still running/.test(D.querySelector('#toasts').textContent)); US.chatsBusy = () => false;
  P.pop(); target = 'gone'; chosen = false; await US.refreshContext();
  assert.ok(/“Two” isn’t open any more/.test(D.querySelector('#toasts').textContent), 'said when the picked project is closed');
  // the AI button
  const ai = D.querySelector('.ai-chip');
  US.secrets.set('anthropicKey', 'test-only'); US.settings.set('aiProvider', 'claude'); US.settings.set('claudeModel', 'claude-opus-5-5');
  assert.strictEqual(ai.textContent, 'AI · Opus 5.5');
  ai.click(); await wait(10);
  assert.ok(text().includes('*Claude Opus 5.5') && text()[0] === 'Claude Opus 5.6' && /AI settings/.test(text().pop()), text().join());
  rows()[0].click(); await wait(10);
  assert.strictEqual(US.settings.get('claudeModel'), 'claude-opus-5-6'); assert.strictEqual(ai.textContent, 'AI · Opus 5.6');
  ai.click(); D.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' })); assert.ok(!D.querySelector('.bar-menu'), 'Esc closes it');
  US.secrets.set('anthropicKey', '');
  process.exit(0);
})().catch(e => { console.log(e.stack || e); process.exit(1); });
