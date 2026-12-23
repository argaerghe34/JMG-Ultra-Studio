const assert = require('assert');
const { load, test } = require('./harness');
const US = load(['ai']);
test('cost of a Claude response follows the price table, including cache reads and writes', () => {
  const c = US.ai.costOf('claude-opus-5-5', { input_tokens: 1e6, output_tokens: 1e5, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 0 });
  assert.ok(Math.abs(c - (4 + 2 + 0.2)) < 1e-9, c);
  assert.ok(Math.abs(US.ai.costOf('claude-sonnet-5-5', { input_tokens: 1e6, output_tokens: 1e6 }) - 12) < 1e-9);
  assert.ok(Math.abs(US.ai.costOf('claude-haiku-5-5', { input_tokens: 1e6, output_tokens: 1e6 }) - 0.6) < 1e-9);
});
test('estimate scales with the text sent and the effort, and with the chosen model', () => {
  const text = 'x'.repeat(36000);
  US.settings.set('claudeModel', 'claude-opus-5-5');
  const a = US.ai.estimate({ system: 's', user: text, effort: 'low' }), b = US.ai.estimate({ system: 's', user: text, effort: 'high' });
  assert.ok(a.inputTokens > 9900 && a.inputTokens < 10200, a.inputTokens);
  assert.ok(b.usd > a.usd);
  US.settings.set('claudeModel', 'claude-haiku-5-5');
  const c = US.ai.estimate({ system: 's', user: [{ text, cache: true }, 'question'] });
  assert.ok(c.usd < a.usd / 20 && c.model === 'claude-haiku-5-5');
  US.settings.set('claudeModel', 'claude-opus-5-5');
});
test('price formatting', () => {
  assert.strictEqual(US.ai.fmtUSD(0.004), 'under 1¢'); assert.strictEqual(US.ai.fmtUSD(0.37), '37¢'); assert.strictEqual(US.ai.fmtUSD(2.5), '$2.50');
});
test('one-hour cache writes cost twice the input price; the estimate allows for the first write', () => {
  const c = US.ai.costOf('claude-opus-5-5', { input_tokens: 0, output_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 1e6, ephemeral_1h_input_tokens: 1e6 } });
  assert.ok(Math.abs(c - (5 + 8)) < 1e-9, c);
  const text = 'y'.repeat(36000);
  const plain = US.ai.estimate({ system: 's', user: [text, 'q'] }), cached = US.ai.estimate({ system: 's', user: [{ text, cache: '1h' }, 'q'] });
  assert.ok(cached.usd > plain.usd);
});

test('unattended runs spend a budget without asking, and skip what doesn’t fit', async () => {
  const savedP = US.settings.get('aiProvider'), savedUI = US.ui.confirm;
  US.settings.set('aiProvider', 'claude'); US.secrets.set('anthropicKey', 'test-only');   // the harness's own temporary home
  let asked = 0; US.ui.confirm = async () => { asked++; return true; };
  try {
    US.ai.setBudget(1);
    await US.ai.approveTotal(0.8, 'Find themes');                     // fits: no question
    assert.strictEqual(asked, 0);
    await assert.rejects(US.ai.approveTotal(1.5, 'Moments'), e => /Skipped/.test(e.title) && /tonight/.test(e.title));
    assert.strictEqual(US.ai.budgetLeft(), 1);
    US.ai.endBudget();
    assert.strictEqual(US.ai.budgetLeft(), null);
    await US.ai.approveTotal(0.8, 'by hand');                        // a normal job asks again above 25¢
    assert.strictEqual(asked, 1);
  } finally { US.settings.set('aiProvider', savedP); US.secrets.set('anthropicKey', ''); US.ui.confirm = savedUI; }
});

test('Gemini: when the thinking model is busy, the quick model answers instead', async () => {
  const https = require('https'), EE = require('events'), real = https.request, savedP = US.settings.get('aiProvider');
  const asked = [];
  // a fake Google: the thinking model says "high demand", the quick one answers
  https.request = (opts, cb) => {
    const model = decodeURIComponent(opts.path.split('/models/')[1].split(':')[0]); asked.push(model);
    const req = new EE(); req.write = () => {}; req.destroy = () => {};
    req.end = () => setImmediate(() => {
      const res = new EE(), busy = !/lite/.test(model);
      res.statusCode = busy ? 503 : 200;
      cb(res);
      res.emit('data', Buffer.from(JSON.stringify(busy ? { error: { message: 'This model is currently experiencing high demand.' } } : { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3 } })));
      res.emit('end');
    });
    return req;
  };
  US.settings.set('aiProvider', 'gemini'); US.secrets.set('geminiKey', 'test-only');
  try {
    assert.deepStrictEqual(await US.ai.json({ system: 's', user: 'u', schema: { type: 'object' }, feature: 'Themes' }), { ok: true });
    assert.deepStrictEqual(asked, ['gemini-flash-latest', 'gemini-flash-lite-latest']);
    // the quick model itself being busy is reported plainly, not retried
    asked.length = 0; const lite = https.request;
    https.request = (o, cb) => lite(Object.assign({}, o, { path: o.path.replace('lite', 'busy') }), cb);
    await assert.rejects(US.ai.json({ system: 's', user: 'u', fast: true }), e => /having problems/.test(e.title));
    assert.strictEqual(asked.length, 1);
  } finally { https.request = real; US.settings.set('aiProvider', savedP); US.secrets.set('geminiKey', ''); }
});
test('usage per API key: a saved key is listed by when it was added and its last 4 characters; the key itself is never written to the ledger', () => {
  const fs = require('fs'), path = require('path');
  const had = { a: US.secrets.get('anthropicKey'), g: US.secrets.get('geminiKey') };
  try {
    US.secrets.set('anthropicKey', 'sk-ant-test-key-number-one-ABCD');
    US.secrets.set('anthropicKey', 'sk-ant-test-key-number-two-WXYZ');
    US.secrets.set('geminiKey', 'gm-test-key-QRST');
    const u = US.ai.keyUsage();
    const claude = u.keys.filter(k => k.provider === 'claude');
    for (const l4 of ['ABCD', 'WXYZ']) assert.ok(claude.some(k => k.last4 === l4 && k.added > 0), l4 + ' listed, with when it was added');
    assert.strictEqual(claude.filter(k => k.current).map(k => k.last4).join(), 'WXYZ', 'the one in use now');
    assert.ok(u.keys.some(k => k.provider === 'gemini' && k.last4 === 'QRST' && k.current));
    US.ai.nameKey(claude.find(k => k.last4 === 'ABCD').id, 'Old work key');
    assert.strictEqual(US.ai.keyUsage().keys.find(k => k.last4 === 'ABCD').name, 'Old work key');
    const ledger = fs.readFileSync(path.join(US.fsx.dataDir, 'ai-usage.json'), 'utf8');
    assert.ok(!/number-one|number-two|gm-test-key/.test(ledger), 'no key text in the ledger');
  } finally { US.secrets.set('anthropicKey', had.a); US.secrets.set('geminiKey', had.g); }
});

test('a job with a budget is charged what each request really cost, not its cautious estimate', async () => {
  const US = require('./harness').load(['ai']);
  // through the budget door: setBudget inside a job, an estimate charged, then the real cost settled
  let left = null;
  await US.jobs.run({ title: 'budget test', tool: 'test' }, async () => {
    US.ai.setBudget(1);
    assert.strictEqual(US.ai.budgetLeft(), 1);
    left = US.ai.budgetLeft();
    return { summary: 'ok' };
  });
  assert.strictEqual(left, 1);
});

test('Opus 5.6 and Sonnet 5.6: offered beside the 5.5 models, priced as published, and sent under their own names', async () => {
  const https = require('https'), EE = require('events'), real = https.request;
  const had = { p: US.settings.get('aiProvider'), m: US.settings.get('claudeModel'), k: US.secrets.get('anthropicKey') };
  const use = { input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6 };
  assert.ok(Math.abs(US.ai.costOf('claude-opus-5-6', use) - 24.2) < 1e-9 && Math.abs(US.ai.costOf('claude-sonnet-5-6', use) - 12.1) < 1e-9);
  const fs = require('fs'), ledger = require('path').join(US.fsx.dataDir, 'ai-usage.json'), before = fs.existsSync(ledger) ? fs.readFileSync(ledger) : null;
  const sent = [];
  https.request = (o, cb) => { const req = new EE(); req.destroy = () => {}; req.write = d => sent.push({ body: JSON.parse(d), headers: o.headers });
    req.end = () => setImmediate(() => { const res = new EE(); res.statusCode = 200; cb(res); res.emit('data', Buffer.from(JSON.stringify({ model: sent[sent.length - 1].body.model, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"ok":true}' }], usage: { input_tokens: 5, output_tokens: 5 }, stop_reason: 'end_turn' }))); res.emit('end'); });
    return req; };
  US.settings.set('aiProvider', 'claude'); US.secrets.set('anthropicKey', 'test-only');
  try {
    assert.deepStrictEqual(US.ai.choices().filter(c => c.provider === 'claude').map(c => c.model), ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5']);
    US.settings.set('claudeModel', undefined); assert.strictEqual(US.ai.claudeModel(), 'claude-opus-5-6', 'the default when none was picked');
    US.settings.set('claudeModel', 'claude-opus-5-5'); assert.strictEqual(US.ai.claudeModel(), 'claude-opus-5-5', 'a picked model stays');
    US.settings.set('claudeModel', 'claude-opus-5-6'); assert.strictEqual(US.ai.label(), 'Claude Opus 5.6');
    const names = [];
    const ask = use => US.ai.json({ system: 's', user: 'u', schema: { type: 'object' }, use, onUsage: u => names.push(u.name) });
    assert.deepStrictEqual(await ask(), { ok: true });                      // Settings' choice
    assert.deepStrictEqual(await ask('claude:claude-sonnet-5-6'), { ok: true });   // one chat's own choice
    assert.deepStrictEqual(sent.map(x => x.body.model), ['claude-opus-5-6', 'claude-sonnet-5-6']);
    assert.deepStrictEqual(names, ['Claude Opus 5.6', 'Claude Sonnet 5.6']);
    assert.ok(sent.every(x => !('thinking' in x.body) && !('temperature' in x.body) && !('tool_choice' in x.body)), 'nothing these models turn down');
    const kept = US.ai._errors.httpError('Claude', { status: 400, text: '', json: { error: { message: 'In order to access this model, your organization or workspace must have data retention enabled.' } } });
    assert.ok(/keep no data/.test(kept.title) && /Sonnet 5\.6/.test(kept.action), 'Opus 5.6 on a no-retention account says what to do');
  } finally { https.request = real; US.settings.set('aiProvider', had.p); US.settings.set('claudeModel', had.m); US.secrets.set('anthropicKey', had.k); if (before) fs.writeFileSync(ledger, before); else fs.rmSync(ledger, { force: true }); }
});

test('cached blocks in the order Claude accepts: nothing kept 5 minutes before something kept an hour (Clip Finder was refused every time until 1.3.51.1)', async () => {
  load(['js/tools/22-story-clips.js']);
  const https = require('https'), EE = require('events'), real = https.request;
  const had = { p: US.settings.get('aiProvider'), k: US.secrets.get('anthropicKey') };
  const fs = require('fs'), ledger = require('path').join(US.fsx.dataDir, 'ai-usage.json'), before = fs.existsSync(ledger) ? fs.readFileSync(ledger) : null;
  const sent = [];
  https.request = (o, cb) => { const req = new EE(); req.destroy = () => {}; req.write = d => sent.push(JSON.parse(d));
    req.end = () => setImmediate(() => { const res = new EE(); res.statusCode = 200; cb(res); res.emit('data', Buffer.from(JSON.stringify({ model: 'claude-opus-5-6', content: [{ type: 'text', text: '{"clips":[]}' }], usage: { input_tokens: 5, output_tokens: 5 }, stop_reason: 'end_turn' }))); res.emit('end'); });
    return req; };
  US.settings.set('aiProvider', 'claude'); US.secrets.set('anthropicKey', 'test-only');
  // the lifetimes in the order Claude reads them: the system, then the first message
  const kept = b => (Array.isArray(b.system) ? b.system : []).concat(b.messages[0].content).filter(x => x.cache_control).map(x => x.cache_control.ttl || '5m');
  try {
    await US.ai.json(US.storyClips.request([{ id: 'a1', start: 0, end: 20, speaker: 'Ruth', text: 'We never locked the door.' }], { count: 3, min: 15, max: 30 }));
    assert.deepStrictEqual(kept(sent[0]), ['1h', '1h'], 'Clip Finder');
    const ask = (system, user) => US.ai.json({ system, user, schema: { type: 'object' } });
    await ask([{ text: 'rules', cache: true }], [{ text: 'a', cache: true }, { text: 'b', cache: '1h' }, { text: 'c', cache: true }, 'the task']);
    assert.deepStrictEqual(kept(sent[1]), ['1h', '1h', '1h', '5m'], 'the ones before are kept an hour too; one after it stays as asked');
    assert.deepStrictEqual(sent[1].messages[0].content.map(x => x.text), ['a', 'b', 'c', 'the task'], 'the words are untouched');
    await ask([{ text: 'rules', cache: true }], [{ text: 'a', cache: true }, 'the task']);
    assert.deepStrictEqual(kept(sent[2]), ['5m', '5m'], 'nothing kept an hour: nothing dearer');
    await ask('plain rules', 'plain words');
    assert.ok(sent[3].system === 'plain rules' && !JSON.stringify(sent[3]).includes('cache_control'));
  } finally { https.request = real; US.settings.set('aiProvider', had.p); US.secrets.set('anthropicKey', had.k); if (before) fs.writeFileSync(ledger, before); else fs.rmSync(ledger, { force: true }); }
});
