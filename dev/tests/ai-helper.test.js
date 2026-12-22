// US.ai.helper: numbers and quick checks from Ultra Studio's own helper – this computer only, two kinds of request,
// always with a line in “What was sent to AI”, and Stop ends it. A stand-in server; no model, no network.
const assert = require('assert'), http = require('http');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['ai', 'ai-helper']);

test('US.ai.helper asks only the helper on this computer, only what it is for, and only with a line in What was sent to AI', async () => {
  const seen = [], s = await new Promise(r => { const x = http.createServer((q, rs) => { let b = ''; q.on('data', c => { b += c; }); q.on('end', () => { seen.push([q.url, JSON.parse(b)]); if (b.includes('slow')) return; if (b.includes('odd')) { rs.statusCode = 500; return rs.end('not json'); } rs.end('{"ok":1}'); }); }); x.listen(0, '127.0.0.1', () => r(x)); });
  const url = 'http://127.0.0.1:' + s.address().port, ok = { url, path: '/v1/embeddings', body: { input: ['x'] }, record: {} };
  try {
    assert.deepStrictEqual(await US.ai.helper(ok), { status: 200, json: { ok: 1 }, text: '{"ok":1}' });
    assert.deepStrictEqual((await US.ai.helper(Object.assign({}, ok, { path: '/v1/systemone', body: { a: 'odd' } }))), { status: 500, json: null, text: 'not json' });
    assert.strictEqual((await US.ai.helper(Object.assign({}, ok, { record: null }))).status, 200, 'the list of what was sent is switched off: it still works, as every US.ai call does');
    const n = seen.length;
    for (const bad of [{ url: 'https://example.com' }, { url: 'http://127.0.0.1.example.com:80' }, { url: 'http://localhost:80' }, { url: url + '/x' }, { path: '/v1/chat/completions' }, { record: undefined }])
      await assert.rejects(() => US.ai.helper(Object.assign({}, ok, bad)), e => /refused/.test(e.detail), JSON.stringify(bad));
    assert.strictEqual(seen.length, n, 'nothing was sent');
    let stop = false; const p = US.ai.helper(Object.assign({}, ok, { body: 'slow', job: { check() { if (stop) throw new US.UserError('CANCELLED'); } } }));
    setTimeout(() => { stop = true; }, 50); await assert.rejects(() => p, e => e.code === 'CANCELLED');
    const q = US.ai.helper(Object.assign({}, ok, { body: 'slow' })); setTimeout(() => US.bus.emit('hard-stop'), 50); await assert.rejects(() => q, e => e.code === 'CANCELLED');
    await assert.rejects(() => US.ai.helper(Object.assign({}, ok, { body: 'slow', timeoutMs: 100 })), e => /didn’t answer/.test(e.title));
  } finally { s.closeAllConnections && s.closeAllConnections(); s.close(); }
});
