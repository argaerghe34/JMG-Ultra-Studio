// Privacy and safety of the AI layer (review findings AI1–AI13): Ollama's cloud models never count as on this
// computer; “nothing leaves this computer” survives Save As, a move and the other computer; two panels don't undo each
// other's settings; plain messages for a bad key, no credit and no AI; Overnight prep keeps the screen awake and has
// one AI limit; the Premiere MCP's “unknown outcome” is explained.
const assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
const US = load(['ai']);
// Overnight prep's file, run here without marking it loaded (overnight.test.js loads it again after other tests reset US)
require('vm').runInThisContext(fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'tools', '01-overnight.js'), 'utf8'), { filename: '01-overnight.js' });
const M = require('../../js/core/mcp.js');

function server(handler) { return new Promise(res => { const s = http.createServer((req, rs) => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => handler(req, b ? JSON.parse(b) : null, rs)); }); s.listen(0, '127.0.0.1', () => res(s)); }); }

test('AI1: Ollama’s cloud models are never offered or used as “on this computer”', async () => {
  assert.ok(US.ai.isCloudModel('gpt-oss:120b-cloud') && US.ai.isCloudModel('glm-4.6:cloud') && US.ai.isCloudModel('kimi-k2:1t-cloud:latest'));
  assert.ok(!US.ai.isCloudModel('qwen3:8b') && !US.ai.isCloudModel('llama3.2') && !US.ai.isCloudModel('cloudy-model'));
  const posts = [];
  const s = await server((req, body, rs) => {
    rs.setHeader('content-type', 'application/json');
    if (req.url === '/api/tags') return rs.end(JSON.stringify({ models: [{ name: 'qwen3:8b' }, { name: 'gpt-oss:120b-cloud' }, { name: 'deepseek:671b', remote_host: 'https://ollama.com:443', remote_model: 'deepseek' }] }));
    posts.push([req.url, body]);
    rs.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }], usage: {} }));
  });
  US.settings.set('ai.localUrl', `http://localhost:${s.address().port}`);
  try {
    assert.deepStrictEqual(await US.ai.localModels(), ['qwen3:8b'], 'only the model that runs here is listed');
    // chosen by name before: refused, nothing sent
    await assert.rejects(() => US.ai.json({ system: 's', user: 'u', schema: { type: 'object' }, use: { provider: 'local', model: 'gpt-oss:120b-cloud' } }), e => /Ollama’s cloud/.test(e.title));
    // a name that doesn't say so, but Ollama does (remote_host)
    await assert.rejects(() => US.ai.json({ system: 's', user: 'u', schema: { type: 'object' }, use: { provider: 'local', model: 'deepseek:671b' } }), e => /Ollama’s cloud/.test(e.title));
    assert.strictEqual(posts.length, 0, 'nothing was sent');
    assert.deepStrictEqual(await US.ai.json({ system: 's', user: 'u', schema: { type: 'object' }, use: { provider: 'local', model: 'qwen3:8b' } }), { ok: true });
  } finally { s.close(); }
});

test('AI2: “nothing leaves this computer” survives Save As, a move and the other computer', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-proj-'));
  const A = path.join(dir, 'Interview doc.prproj'), B = path.join(dir, 'Interview doc v2.prproj');
  const clearHere = () => { US.settings.set('ai.offlineProjects', {}); US.settings.set('ai.offlineNames', {}); };
  const wait = () => new Promise(r => setTimeout(r, 2100));   // the slower places are looked at every 2 s
  US.ctx = { project: { name: 'Interview doc', path: A } };
  assert.strictEqual(US.ai.projectOffline(), false);
  US.ai.setProjectOffline(true);
  assert.strictEqual(US.ai.projectOffline(), true);
  const note = path.join(dir, 'JMG Ultra Studio', 'Nothing leaves this computer.json');
  assert.ok(fs.existsSync(note), 'a note next to the project');
  assert.strictEqual(US.ai.nameStem('Interview doc v2'), 'interview doc');
  assert.strictEqual(US.ai.nameStem('Interview doc_copy (3)'), 'interview doc');
  return wait().then(() => {
    // Save As in the same folder, on another computer (nothing in this computer's settings): the note says so
    clearHere();
    US.ctx = { project: { name: 'Interview doc v2', path: B } };
    assert.strictEqual(US.ai.projectOffline(), true, 'Save As keeps it');
    // the same project, this computer knowing nothing: the project's own data says so
    US.ctx = { project: { name: 'Interview doc', path: A } };
    return wait();
  }).then(() => {
    clearHere();
    fs.unlinkSync(note);
    assert.strictEqual(US.ai.projectOffline(), true, 'kept with the project');
    // switched off: off everywhere for this project
    US.ai.setProjectOffline(false);
    assert.strictEqual(US.ai.projectOffline(), false);
  }).finally(() => { US.ctx = {}; clearHere(); });
});

test('AI3: a panel writes only what it changed – another panel’s settings survive, and are read fresh', () => {
  const file = path.join(US.fsx.dataDir, 'settings.json');
  US.settings.flush();
  // another panel saves a choice (as it would, writing the whole file)
  const other = Object.assign(JSON.parse(fs.readFileSync(file, 'utf8')), { 'ai.offlineProjects': { abc: 'NDA film' }, 'other.panel': 'x'.repeat(17) });
  fs.writeFileSync(file, JSON.stringify(other));
  assert.deepStrictEqual(US.settings.fresh('ai.offlineProjects', {}), { abc: 'NDA film' }, 'read fresh');
  // this panel changes something else, from its older copy
  US.settings.set('lastTool', 'story');
  US.settings.flush();
  const now = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepStrictEqual(now['ai.offlineProjects'], { abc: 'NDA film' }, 'the other panel’s switch is still there');
  assert.strictEqual(now.lastTool, 'story');
  US.settings.set('ai.offlineProjects', {}); US.settings.flush();
});

test('AI7/AI8: a bad Gemini key, no Anthropic credit and no AI are said plainly', () => {
  const E = US.ai._errors;
  const k = E.httpError('Gemini', { status: 400, json: { error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }, text: '' });
  assert.ok(k.code === 'AI_KEY' && /turned down/.test(k.title), k.title);
  const c = E.httpError('Claude', { status: 400, json: { error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, text: '' });
  assert.ok(/no credit left/.test(c.title) && /Billing/.test(c.action));
  const o = E.httpError('Claude', { status: 400, json: { error: { message: 'messages: something else' } }, text: '' });
  assert.ok(/didn’t accept/.test(o.title));
  US.ctx = {};
  US.settings.set('aiProvider', 'off');
  return assert.rejects(() => US.ai.json({ system: 's', user: 'u' }), e => e.code === 'AI_KEY' && /switched off/.test(e.title))
    .finally(() => US.settings.set('aiProvider', 'auto'));
});

test('AI4: Overnight prep sees every step that may spend on cloud AI, not only themes with Claude', () => {
  const keep = US.footage;
  US.footage = { looker: () => ({ where: 'cloud', label: 'Claude Haiku 5.5', provider: 'claude' }) };
  try {
    const c = US.overnight.cloudSpend({ steps: ['look'], useAI: false });
    assert.ok(c.look && c.any && !c.claude);
    US.footage.looker = () => ({ where: 'local' });
    assert.strictEqual(US.overnight.cloudSpend({ steps: ['look', 'themes'], useAI: false }).any, false);
  } finally { US.footage = keep; }
  assert.strictEqual(US.overnight.limitLeft({ limit: 2 }), 2);
  US.ai.setBudget(0.75);
  try { assert.strictEqual(US.overnight.limitLeft({ limit: 2 }), 0.75, 'what is left of the night’s budget'); } finally { US.ai.endBudget(); }
});

test('AI11: Overnight prep keeps the screen awake too, and lets go when it ends', () => {
  const cp = require('child_process'), real = cp.spawn, got = [];
  let killed = 0;
  cp.spawn = (cmd, args) => { got.push([cmd, args]); return { kill() { killed++; } }; };
  try { const release = US.overnight.stayAwake(); release(); } finally { cp.spawn = real; }
  if (process.platform === 'darwin') { assert.strictEqual(got[0][0], 'caffeinate'); assert.ok(got[0][1].includes('-d') && got[0][1].includes('-i')); }
  if (process.platform === 'win32') assert.ok(/0x80000003/.test(got[0][1].join(' ')));
  if (got.length) assert.strictEqual(killed, 1);
});

test('AI13: the Premiere MCP’s “unknown outcome” refusal is recognised and can be acknowledged with what was inspected', () => {
  assert.ok(M.needsRecovery('HOST_RECOVERY_REQUIRED: inspect current Premiere state and acknowledge the matching recovery revision before another edit'));
  assert.ok(M.needsRecovery('An earlier mutation has unknown outcome'));
  assert.ok(!M.needsRecovery('Sequence not found'));
  const cep = M.recoveryOf({ recoveryRequired: true, recoveryRevision: 'r1', hostStateRevision: 'h1', reason: 'lease lost' }, 'cep');
  assert.deepStrictEqual(cep.args, { backend: 'cep', reviewed: true, expected_host_state_revision: 'h1', expected_recovery_revision: 'r1' });
  assert.ok(cep.required && /lease lost/.test(cep.what));
  const uxp = M.recoveryOf({ data: { recoveryRequired: true, hostStateRevision: 'h2', panel: { recoveryRevision: 'p2', operations: [{ id: 'o1', tool: 'split_clip' }] }, transport: { recoveryRevision: 't2' }, shared: { recoveryRequired: false } } }, 'uxp');
  assert.strictEqual(uxp.args.expected_recovery_revision, 't2'); assert.strictEqual(uxp.args.expected_panel_recovery_revision, 'p2');
  assert.ok(!('expected_shared_recovery_revision' in uxp.args) && /split_clip/.test(uxp.what));
  assert.strictEqual(M.recoveryOf({ recoveryRequired: false }, 'cep').required, false);
  assert.ok(/Settings › Premiere MCP/.test(M.RECOVERY_NOTE));
});
