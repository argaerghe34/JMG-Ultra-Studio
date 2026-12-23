// What the panel's animations cost, in real Premiere on a Mac: processor and graphics time of Premiere, of the panel and
// of the screen (WindowServer), with animations on and off, at rest and while the sequence plays.
//   node dev/perf/motion.js [seconds per run, 12] [results file]
// Needs the dev link (dev/link-dev.sh) and the test project open, a sequence of a minute or more open in it, the panel in
// view, and nobody using the computer for about four minutes. It clicks through the panel's screens (nothing is
// changed in the project), plays the sequence, and puts the Animations setting back. Apple silicon.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const WebSocket = require('ws'), http = require('http');
const SECS = +process.argv[2] || 12, OUT = process.argv[3], PORT = 8890;
const TEST = [path.join(__dirname, '..', 'test-project', 'UltraStudioTest.prproj')].map(p => fs.realpathSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sh = (c, a) => { try { return execFileSync(c, a, { encoding: 'utf8', maxBuffer: 64e6 }); } catch (e) { return String(e.stdout || ''); } };
const cpuSecs = t => { const [d, r] = t.includes('-') ? t.split('-') : [0, t]; return d * 86400 + r.split(':').reduce((a, x) => a * 60 + +x, 0); };

function processes() {
  return sh('ps', ['-Ao', 'pid=,ppid=,time=,comm=']).split('\n').map(l => l.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean).map(m => ({ pid: +m[1], ppid: +m[2], cpu: cpuSecs(m[3]), name: m[4] }));
}
/** The panel's own process and its helpers; Premiere; the screen. */
function groups() {
  const ps = processes(), panel = new Set(sh('lsof', ['-nP', '-t', `-iTCP:${PORT}`, '-sTCP:LISTEN']).trim().split('\n').map(Number).filter(Boolean));
  let n; do { n = panel.size; ps.forEach(p => { if (panel.has(p.ppid)) panel.add(p.pid); }); } while (panel.size !== n);
  const prem = ps.filter(p => /\/Adobe Premiere Pro[^/]*$/.test(p.name)).map(p => p.pid);
  return { panel: [...panel], premiere: prem, screen: ps.filter(p => /\/WindowServer$/.test(p.name)).map(p => p.pid) };
}
function gpuTimes() {   // nanoseconds of graphics time so far, for each process
  const out = {}; let used = 0;
  for (const l of sh('ioreg', ['-r', '-l', '-w0', '-c', 'AGXDeviceUserClient']).split('\n')) {
    if (l.includes('"AppUsage"')) used = Array.from(l.matchAll(/"accumulatedGPUTime"=(\d+)/g)).reduce((a, m) => a + +m[1], 0);
    const m = l.match(/"IOUserClientCreator" = "pid (\d+)/); if (m) { out[m[1]] = (out[m[1]] || 0) + used; used = 0; }
  }
  return out;
}
function reading(g) {
  const ps = new Map(processes().map(p => [p.pid, p.cpu])), gpu = gpuTimes(), t = process.hrtime.bigint(), r = { t: Number(t) / 1e9 };
  for (const k in g) r[k] = { cpu: g[k].reduce((a, p) => a + (ps.get(p) || 0), 0), gpu: g[k].reduce((a, p) => a + (gpu[p] || 0), 0) / 1e9 };
  return r;
}
const usage = (a, b, g) => Object.fromEntries(Object.keys(g).map(k => [k, { cpu: (b[k].cpu - a[k].cpu) / (b.t - a.t) * 100, gpu: (b[k].gpu - a[k].gpu) / (b.t - a.t) * 100 }]));

(async () => {
  const list = await new Promise((r, j) => http.get(`http://127.0.0.1:${PORT}/json`, s => { let d = ''; s.on('data', c => { d += c; }); s.on('end', () => r(JSON.parse(d))); }).on('error', () => j(new Error('The panel isn’t open in Premiere with the dev link.'))));
  const ws = new WebSocket(list.find(x => x.type === 'page').webSocketDebuggerUrl, { perMessageDeflate: false }); await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let id = 0; const wait = {}; ws.on('message', m => { m = JSON.parse(m); if (wait[m.id]) { wait[m.id](m); delete wait[m.id]; } });
  const js = async src => { const r = await new Promise(res => { wait[++id] = res; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async () => { ${src} })()`, awaitPromise: true, returnByValue: true } })); }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
  const jsx = src => js(`return await new Promise(r => window.__adobe_cep__.evalScript(${JSON.stringify(src)}, r))`);

  const proj = await jsx('app.project ? app.project.path : ""');
  if (!proj || !fs.existsSync(proj) || !TEST.includes(fs.realpathSync(proj))) { console.error(`Premiere has “${proj || 'no project'}” open. Open the test project first – this never runs in another project.`); process.exit(2); }
  const len = +(await jsx('app.project.activeSequence ? String(Number(app.project.activeSequence.end) / 254016000000) : "0"'));
  if (!(len > SECS + 2)) { console.error(`Open a sequence longer than ${SECS + 2} seconds first (this one: ${len} s).`); process.exit(2); }
  const g = groups(); if (!g.panel.length || !g.premiere.length) { console.error('Couldn’t find Premiere’s or the panel’s process.'); process.exit(2); }
  // is anything being drawn at all? Asleep, locked, and hidden behind something else are different problems
  const drawn = () => js('return await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))), new Promise(r => setTimeout(() => r(false), 1500))])');
  if (!(await drawn())) {
    const [asleep, locked] = sh('osascript', ['-l', 'JavaScript', '-e', "ObjC.import('CoreGraphics'); const d = ObjC.deepUnwrap(ObjC.castRefToObject($.CGSessionCopyCurrentDictionary())) || {}; [$.CGDisplayIsAsleep($.CGMainDisplayID()) ? 1 : 0, d.CGSSessionScreenIsLocked ? 1 : 0].join(' ')"]).trim().split(' ').map(Number);
    console.error(asleep ? 'The display is asleep. Wake it, then run this again.' : locked ? 'The Mac is locked. Unlock it, then run this again.' : 'The display is awake, but the panel isn’t being drawn: it’s behind another window or a cover, or in a closed tab. Bring it into view (a cover must let some of it through), then run this again.');
    process.exit(2);
  }
  const version = await js('return US.version + " " + (US.build && US.build.from || "")'), was = await js('return US.settings.get("ui.motion", null)'), wasTool = await js('return US.tools.current');
  await js(`window.__work = { stop: false, n: 0 };
    window.__steps = [() => US.tools.open('markers'), () => seg(1), () => seg(0), () => US.tools.open('silence'), () => US.tools.open('home'), () => fold(), () => US.tools.open('deliver'), () => seg(1), () => seg(0), () => US.tools.open('settings'), () => seg(2), () => seg(0), () => US.ui.toast({ title: 'Measuring', type: 'info', timeout: 900 }), () => US.toggleLog(true), () => US.toggleLog(false), () => US.tools.open('assistant')];
    const here = () => document.querySelector('.view > :not(.hidden)');
    const seg = i => { const s = here() && here().querySelector('.segmented'); if (s && s.children[i]) s.children[i].click(); };
    const fold = () => { const s = here() && here().querySelector('.section-head'); if (s) s.click(); };`);
  const play = async on => jsx(on ? 'app.enableQE(); app.project.activeSequence.setPlayerPosition("0"); qe.startPlayback();' : 'app.enableQE(); qe.stopPlayback(); String(Number(app.project.activeSequence.getPlayerPosition().ticks) / 254016000000);');
  const clicks = on => js(on ? 'clearInterval(window.__t); window.__i = 0; window.__t = setInterval(() => { window.__steps[window.__i++ % window.__steps.length](); }, 400);' : 'clearInterval(window.__t); US.toggleLog(false); return window.__i;');

  const isTest = async () => { const p = await jsx('app.project ? app.project.path : ""'); return !!p && fs.existsSync(p) && TEST.includes(fs.realpathSync(p)); };
  const same = async () => { if (!(await isTest())) throw new Error('Another project was opened in Premiere, so this stopped. Nothing in it was touched.'); };
  let tidied = false;
  /** However it ends – finished, failed or stopped with Ctrl-C – the panel stops clicking and the setting goes back. */
  const tidy = async () => {
    if (tidied) return; tidied = true;
    await clicks(false); if (await isTest()) await play(false);
    await js(`${was === null ? "delete US.settings.all()['ui.motion']; US.settings.set('ui.motion', true)" : `US.settings.set('ui.motion', ${was})`}; US.tools.open(${JSON.stringify(wasTool)})`);
  };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => tidy().then(() => { console.error('\nStopped; the panel is as it was.'); process.exit(130); }, () => process.exit(1)));
  const cases = [['Nothing happening', false, false], ['Clicking around', false, true], ['Playing', true, false], ['Playing and clicking', true, true]], rows = [];
  try {
    await js('for (const s of window.__steps) { s(); await new Promise(r => setTimeout(r, 250)); }');   // every screen made once, so neither side pays for that
    for (const [name, playing, clicking] of cases) for (const motion of [true, false, false, true]) {
      await same(); await js(`US.settings.set('ui.motion', ${motion})`);
      if (!clicking) await js("US.tools.open('markers')");
      if (playing) await play(true);
      if (clicking) await clicks(true);
      await sleep(1500);
      const a = reading(g); await sleep(SECS * 1000); const b = reading(g);
      const n = clicking ? await clicks(false) : 0, at = playing ? (await same(), +(await play(false))) : null;
      const u = usage(a, b, g); if (clicking && !(await drawn())) throw new Error('The panel stopped being drawn during the measurement, so the numbers would mean nothing.');
      rows.push({ name, motion, u, clicks: n, played: at, secs: b.t - a.t });
      console.log(`${name.padEnd(22)} animations ${motion ? 'on ' : 'off'}  ` + Object.keys(u).map(k => `${k}: processor ${u[k].cpu.toFixed(1)}%, graphics ${u[k].gpu.toFixed(1)}%`).join('  |  ') + (playing ? `  |  played ${at.toFixed(1)} s` : ''));
      await sleep(700);
    }
    // late frames in the panel while playing and clicking: counted apart, as counting makes the panel draw all the time
    for (const motion of [true, false]) {
      await same(); await js(`US.settings.set('ui.motion', ${motion})`); await play(true); await clicks(true);
      const f = await js(`const d = []; let last = performance.now(); const end = last + 8000; await new Promise(r => (function f(t) { d.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else r(); })(last)); d.shift(); d.sort((a, b) => a - b); const mid = d[d.length >> 1]; return { frames: d.length, usual: mid, late: d.filter(x => x > mid * 1.6).length, worst: d[d.length - 1] }`);
      await clicks(false); await play(false); rows.push({ name: 'Frames', motion, f }); console.log(`Panel frames, animations ${motion ? 'on ' : 'off'}: ${f.frames} drawn, ${f.late} late, longest ${f.worst.toFixed(0)} ms (usual ${f.usual.toFixed(1)})`);
    }
  } finally {
    await tidy();
  }
  console.log('\nWhat animations add (percent of one processor core / of the graphics chip):');
  for (const [name] of cases) {
    const avg = (m, k, x) => { const v = rows.filter(r => r.name === name && r.motion === m).map(r => r.u[k][x]); return v.reduce((a, b) => a + b, 0) / v.length; };
    const spread = (k, x) => Math.max(...[true, false].map(m => { const v = rows.filter(r => r.name === name && r.motion === m).map(r => r.u[k][x]); return Math.max(...v) - Math.min(...v); }));
    console.log('  ' + name.padEnd(22) + Object.keys(g).map(k => ['cpu', 'gpu'].map(x => { const d = avg(true, k, x) - avg(false, k, x); return `${k} ${x === 'cpu' ? 'processor' : 'graphics'} ${d >= 0 ? '+' : ''}${d.toFixed(1)} (runs differ by ${spread(k, x).toFixed(1)})`; }).join(', ')).join('  |  '));
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ version, secs: SECS, chip: sh('sysctl', ['-n', 'machdep.cpu.brand_string']).trim(), rows }, null, 1));
  ws.close(); process.exit(0);
})().catch(e => { console.error(e.message || e); process.exit(1); });
