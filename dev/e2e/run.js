// End-to-end tests in the real editor: runs every dev/e2e/*.e2e.js inside the panel and prints pass/fail.
// Premiere: port 8890 (dev/link-dev.sh); it only runs with the test project dev/test-project/UltraStudioTest.prproj
// (or dev/test-project-win/UltraStudioTest-win.prproj on the PC) open. DaVinci Resolve Studio: --resolve, port 8892
// (dev/resolve/link-dev.sh); it only runs with the test project "JMG Ultra Studio Test" open. Never the user's own projects.
// Each file is the body of an async function that receives `T` (helpers below) and throws on failure. A file with a
// line `// premiere-only` (or `// resolve-only`) is skipped in the other editor.
// Usage: node dev/e2e/run.js [--resolve] [name-filter]
const WebSocket = require('ws'), fs = require('fs'), path = require('path'), http = require('http');
const RESOLVE = process.argv.includes('--resolve');
const PORT = RESOLVE ? 8892 : 8890;
const EDITOR = RESOLVE ? 'DaVinci Resolve Studio' : 'Premiere Pro';
const TEST_PROJECT = 'JMG Ultra Studio Test';
// Premiere's test projects (Mac and PC), by their path inside this repository
const TEST_PRPROJ = [path.join(__dirname, '..', 'test-project', 'UltraStudioTest.prproj'), path.join(__dirname, '..', 'test-project-win', 'UltraStudioTest-win.prproj')];
const samePath = (a, b) => { const n = p => { try { p = fs.realpathSync(p); } catch (e) { /* not on disk */ } return path.resolve(p).replace(/\\/g, '/').toLowerCase(); }; return !!a && n(a) === n(b); };
const isTestPrproj = p => TEST_PRPROJ.some(t => samePath(p, t));
const only = process.argv.slice(2).filter(a => a !== '--resolve');

function targets() { return new Promise((res, rej) => http.get(`http://127.0.0.1:${PORT}/json`, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej)); }

// helpers available to every test as T.*
const HELPERS = `
const T = {
  fs: require('fs'), path: require('path'), dir: US.host.extensionDir(),
  media: (...p) => require('path').join(require('fs').realpathSync(US.host.extensionDir()), 'dev', 'test-media', ...p),
  assert(c, msg) { if (!c) throw new Error('Assertion failed: ' + msg); },
  near(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new Error((msg || 'value') + ': expected ' + b + ' ± ' + tol + ', got ' + a); },
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  // file:// URL for a path on this computer (C:\\… on Windows, /… on the Mac)
  fileUrl: p => require('url').pathToFileURL(p).href,
  // the text of a .docx (paragraphs on their own lines) – works on Windows too, where there is no textutil
  docxText(file) {
    const b = require('fs').readFileSync(file), zlib = require('zlib');
    let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    for (let o = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10); n-- > 0;) {
      const len = b.readUInt16LE(o + 28), name = b.toString('utf8', o + 46, o + 46 + len), at = b.readUInt32LE(o + 42);
      if (name === 'word/document.xml') {
        const data = b.subarray(at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28) + b.readUInt32LE(o + 20));
        const xml = (b.readUInt16LE(o + 10) === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
        return xml.replace(/<\\/w:p>/g, '\\n').replace(/<w:tab\\/>/g, '\\t').replace(/<w:br\\/>/g, '\\n').replace(/<[^>]+>/g, '')
          .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
      }
      o += 46 + len + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32);
    }
    throw new Error('No word/document.xml in ' + file);
  },
  // caption tracks in the whole project: Premiere's are in the .prproj; Resolve's are subtitle tracks (asked through the
  // development-only devEval command, resolve/host/zz-dev.js)
  // Resolve only (development): run a snippet with R against Resolve (resolve/host/zz-dev.js)
  async devEval(code) { const r = await require('electron').ipcRenderer.invoke('ultra-studio:run', 'devEval', { code }); if (!r.ok) throw new Error(r.error.detail); return r.data; },
  // a sequence's In and Out points (seconds), in either editor
  async setInOut(seqId, a, b) {
    if (US.app.is('resolve')) return T.devEval('const t = R.needSeq(' + JSON.stringify(seqId) + '), f = R.fps(t); return t.SetMarkInOut(Math.round(' + Number(a) + ' * f), Math.round(' + Number(b) + ' * f) - 1);');
    return US.host.rawEval('(function(){ var ss=app.project.sequences; for (var i=0;i<ss.numSequences;i++) if (ss[i].sequenceID==' + JSON.stringify(seqId) + ') { ss[i].setInPoint(' + Number(a) + '); ss[i].setOutPoint(' + Number(b) + '); return "ok"; } })()');
  },
  async captionTracks() {
    if (US.app.is('resolve')) { const r = await require('electron').ipcRenderer.invoke('ultra-studio:run', 'devEval', { code: "return R.timelines().reduce((n, t) => n + (t.GetTrackCount('subtitle') || 0), 0)" }); if (!r.ok) throw new Error(r.error.detail); return r.data; }
    await US.host.call('saveProject'); const ctx = await US.host.call('context');
    return (require('zlib').gunzipSync(require('fs').readFileSync(ctx.project.path)).toString('utf8').match(/<CaptionDataClipTrack /g) || []).length;
  },
  async seqByName(name) { return (await US.host.call('listSequences')).find(s => s.name === name); },
  async importOnce(paths, binPath) {
    // reuse clips already imported into this bin
    const bins = await US.host.call('listBins'); const bin = bins.find(b => b.path === binPath.split('/').join(' / '));
    const have = bin ? await US.host.call('binItems', { binId: bin.id, kinds: [], recursive: false }) : [];
    const out = [];
    for (const p of paths) { const hit = have.find(i => i.path === p); out.push(hit || (await US.host.call('importFiles', { paths: [p], binPath }))[0]); }
    return out;
  },
  async freshSequence(name, likeId, binPath) {
    const old = await T.seqByName(name); if (old) await US.host.call('deleteSequence', { seqId: old.id });
    return US.host.call('newSequence', { name, likeId, binPath });
  },
  async open(seqId) { await US.host.call('openSequence', { seqId }); await US.refreshContext(); },
  async action(id, params) {
    const a = US.actions.get(id); if (!a) throw new Error('No action ' + id);
    const job = US.jobs.testJob(id);
    return a.run(US.actions.normalize(a, params), job);
  }
};`;

// a test that uses a paused tool's code loads the paused tools first (they aren't loaded at start-up)
const PAUSED_RE = /US\.(songSplitter|cameras|soundCheck|colour)\b|action\('(songs|sound|cameras|colour|broll|memorybox)\.|open\('(songs|sound|cameras|colour|broll|memorybox)'/;
async function runOne(ws, file) {
  const body = fs.readFileSync(file, 'utf8');
  // exports go to the test project's folder, not the real Documents › JMG Ultra Studio; the settings Jacob's installed
  // copy shares (Selects' footage type, Overnight, B-roll) are put back after every test
  // the person's own choices that change what Story builds and exports (shared with the installed panel): each test
  // starts from the defaults, and the person's choices are put back afterwards
  const RESET = JSON.stringify(['story.keepOrder', 'story.narrativeFrom', 'story.strongFirst', 'story.strong', 'story.strongHighlight', 'story.seqPerTheme', 'story.themeNames', 'story.handles', 'story.colourThemes', 'story.markers', 'story.tlInterviews', 'story.tlClips', 'story.tlAINames', 'story.moreAI', 'story.brief', 'story.bites', 'story.fromSequence', 'story.buildTarget', 'story.placeMode', 'story.placeHandles', 'story.placeColour', 'story.hlUse', 'story.wallPerTheme', 'story.makeLabelClips', 'story.strongLabel', 'story.narrativeAlts', 'story.narrativeAltCount', 'story.colourMethod']);
  const expr = `(async () => { ${HELPERS}\n const RESET = ${RESET};\n const __keep = { sel: US.selects ? JSON.parse(JSON.stringify(US.selects.state.settings)) : null, other: Object.fromEntries(['overnight', 'broll', 'story.tab', 'story.narrativeAI', 'deliver.ranges', 'lastTool', 'src.bin', 'assistant.mode', 'editAsk.where', 'agent.goal', 'agent.maxSteps', 'agent.budget', 'story.proofAI', 'quickfx.scope', 'quickfx.seconds', 'quickfx.where', 'quickfx.favs'].concat(RESET).map(k => [k, US.settings.get(k)])) };\n for (const k of RESET) delete US.settings.all()[k];\n const __exp = US.fsx.exportsDir; US.fsx.exportsDir = () => { const d = require('path').join(require('fs').realpathSync(US.host.extensionDir()), 'dev', 'test-project', 'exports', 'Documents'); require('fs').mkdirSync(d, { recursive: true }); return d; };\n if (US.loadPaused && ${JSON.stringify(PAUSED_RE.test(body))}) await Promise.all(Object.keys(US.PAUSED_FILES || {}).map(US.loadPaused));\n const t0 = performance.now(); try { const info = await (async (T) => { ${body}\n })(T); return JSON.stringify({ ok: true, ms: performance.now() - t0, info }); } catch (e) { return JSON.stringify({ ok: false, ms: performance.now() - t0, error: (e && (e.detail ? e.message + ' | ' + e.detail : e.stack || e.message)) || String(e) }); } finally { US.fsx.exportsDir = __exp; if (__keep.sel) { for (const k of Object.keys(US.selects.state.settings)) delete US.selects.state.settings[k]; Object.assign(US.selects.state.settings, __keep.sel); US.selects.saveSettings(); } for (const [k, v] of Object.entries(__keep.other)) { if (v != null) US.settings.set(k, v); else if (US.settings.get(k) != null) { delete US.settings.all()[k]; US.settings.set('lastTool', US.settings.get('lastTool')); } } } })()`;
  return new Promise(resolve => {
    const id = Math.floor(Math.random() * 1e9), t0 = Date.now();
    // stall guard: a test that runs longer than E2E_TIMEOUT minutes (default 20), or whose editor has gone (crashed or
    // quit – the panel can outlive Resolve, so its page still answers), fails and stops the run instead of waiting forever
    const limit = (Number(process.env.E2E_TIMEOUT) || 20) * 60000;
    let done = false;
    const finish = r => { if (done) return; done = true; clearInterval(watch); ws.off('message', onMsg); ws.off('close', onClose); resolve(r); };
    const onMsg = m => { const msg = JSON.parse(m); if (msg.id !== id) return; const v = msg.result && msg.result.result && msg.result.result.value; finish(v ? JSON.parse(v) : { ok: false, error: JSON.stringify(msg.result && msg.result.exceptionDetails || msg) }); };
    const onClose = () => finish({ ok: false, ms: Date.now() - t0, fatal: true, error: 'The panel closed during the test (the editor quit or crashed).' });
    const watch = setInterval(() => {
      if (Date.now() - t0 > limit) return finish({ ok: false, ms: Date.now() - t0, fatal: true, error: `Stalled: no result after ${limit / 60000} minutes (E2E_TIMEOUT). The run stops here – look at the editor.` });
      if (!editorRunning()) finish({ ok: false, ms: Date.now() - t0, fatal: true, error: EDITOR + ' is no longer running (crashed or quit) – the run stops here.' });
    }, 15000);
    ws.on('message', onMsg); ws.on('close', onClose);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
  });
}

// is the editor itself still running? (Mac and Windows; elsewhere, or if the check fails, assume yes)
function editorRunning() {
  const { execFileSync } = require('child_process');
  try {
    if (process.platform === 'darwin') { execFileSync('pgrep', ['-f', RESOLVE ? 'DaVinci Resolve.app/Contents/MacOS/Resolve' : 'Adobe Premiere Pro.*/Contents/MacOS/Adobe Premiere Pro'], { stdio: 'ignore' }); return true; }
    if (process.platform === 'win32') return /\.exe/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq ' + (RESOLVE ? 'Resolve.exe' : 'Adobe Premiere Pro.exe'), '/NH'], { encoding: 'utf8' }));
    return true;
  } catch (e) { return process.platform !== 'darwin'; }
}

function evaluate(ws, expression) {
  return new Promise(resolve => {
    const id = Math.floor(Math.random() * 1e9);
    const onMsg = m => { const msg = JSON.parse(m); if (msg.id !== id) return; ws.off('message', onMsg); resolve(msg.result && msg.result.result && msg.result.result.value); };
    ws.on('message', onMsg);
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
}

(async () => {
  const t = (await targets()).find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise(r => ws.on('open', r));
  if (RESOLVE) {
    // Resolve keeps every project in one database: only ever test in the test project
    const r = await evaluate(ws, `(async () => { if (!window.US || !US.app || !US.app.is('resolve')) return 'not-resolve'; const c = await US.host.call('context'); return (c && c.project && c.project.name) || ''; })()`);
    if (r === 'not-resolve') { console.error(`The panel on port ${PORT} isn’t running in Resolve.`); ws.close(); process.exit(2); }
    if (r !== TEST_PROJECT) { console.error(`Resolve has “${r || 'no project'}” open. Open the test project “${TEST_PROJECT}” first – the tests never run in other projects.`); ws.close(); process.exit(2); }
  }
  // Premiere: the same rule – the tests import media, make bins and sequences, delete sequences by name and rebuild the
  // whole project, so they only ever run in the test project (checked again before every test, in case one switched)
  const premiereProject = () => evaluate(ws, `(async () => { if (!window.US || !US.app || US.app.is('resolve')) return JSON.stringify({ wrong: true }); const c = await US.host.call('context'); return JSON.stringify({ path: (c && c.project && c.project.path) || '' }); })()`).then(v => { try { return JSON.parse(v); } catch (e) { return { path: '' }; } });
  const premiereGuard = async () => {
    if (RESOLVE) return;
    const p = await premiereProject();
    if (p.wrong) { console.error(`The panel on port ${PORT} isn’t running in Premiere.`); ws.close(); process.exit(2); }
    if (!isTestPrproj(p.path)) { console.error(`Premiere has “${p.path || 'no project'}” open. Open the test project ${path.relative(process.cwd(), TEST_PRPROJ[0])} first – the tests never run in other projects.`); ws.close(); process.exit(2); }
  };
  await premiereGuard();
  // Colour, Camera Switch, Sound, B-roll and Song Splitter are paused (US.PAUSED_TOOLS; mVFX came back on 19 Nov 2026): their tests run only when named, e.g. `run.js colour`
  const paused = f => /^(24[b-d]?-(cameras|broll)|34[a-z]?-colour|23[a-z]?-sound|22-songs)/.test(f);
  // tests written for the other editor only
  const other = f => new RegExp('^\\s*// ' + (RESOLVE ? 'premiere' : 'resolve') + '-only\\b', 'm').test(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  // tests that spend real AI money (a line `// costs-ai`) run only when named, or with E2E_AI=1
  const costs = f => /^\s*\/\/ costs-ai\b/m.test(fs.readFileSync(path.join(__dirname, f), 'utf8'));
  // E2E_SKIP=a,b leaves out tests whose names contain those (e.g. ones that need the screen unlocked)
  const skip = (process.env.E2E_SKIP || '').split(',').map(x => x.trim()).filter(Boolean);
  const all = fs.readdirSync(__dirname).filter(f => f.endsWith('.e2e.js') && !skip.some(x => f.includes(x)) && (only.length ? only.some(o => f.includes(o)) : !paused(f) && (process.env.E2E_AI === '1' || !costs(f)))).sort();
  // E2E_FROM=name starts at the first test whose name contains it (e.g. to carry on after a crash)
  const from = process.env.E2E_FROM ? all.findIndex(f => f.includes(process.env.E2E_FROM)) : 0;
  const files = all.slice(Math.max(0, from)).filter(f => !other(f));
  if (all.length > files.length) console.log(`  (skipped, ${RESOLVE ? 'Premiere' : 'Resolve'} only: ${all.filter(other).map(f => f.replace('.e2e.js', '')).join(', ')})`);
  // E2E_RETRY=1: a failing test runs once more, and is reported as passing on the second try (never hidden)
  const retry = process.env.E2E_RETRY === '1';
  let pass = 0, fail = 0; const second = [];
  for (const f of files) {
    const name = f.replace('.e2e.js', '');
    await premiereGuard();
    let r = await runOne(ws, path.join(__dirname, f));
    if (!r.ok && retry) {
      console.log(`  ↻ ${name} failed (${String(r.error).split('\n')[0]}) – trying once more`);
      r = await runOne(ws, path.join(__dirname, f));
      if (r.ok) second.push(name);
    }
    if (r.ok) { pass++; console.log(`  ✓ ${name} (${(r.ms / 1000).toFixed(1)} s)${second.includes(name) ? ' [on the second try]' : ''}${r.info ? '  ' + JSON.stringify(r.info) : ''}`); }
    else { fail++; console.log(`  ✗ ${name} (${((r.ms || 0) / 1000).toFixed(1)} s)\n      ${String(r.error).split('\n').slice(0, 5).join('\n      ')}`); }
    if (r.fatal) { const left = files.slice(files.indexOf(f) + 1).map(x => x.replace('.e2e.js', '')); console.log(`  ⚠ stopped – not run: ${left.join(', ') || 'none'}${left.length ? ` (carry on with E2E_FROM=${left[0]})` : ''}`); break; }
  }
  console.log(`\n${pass} passed, ${fail} failed (real ${EDITOR})${second.length ? ` · passed on the second try: ${second.join(', ')}` : ''}`);
  ws.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Could not reach the panel on port ' + PORT + ': ' + e.message); process.exit(2); });
