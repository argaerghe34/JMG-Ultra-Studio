/* JMG Ultra Studio – US.memory: is the computer short of memory, and how hard may the panel work right now?
   Asked for on 31 Dec 2026, after Premiere closed itself while Ask was laying lines on a Mac that was short of memory.

   Three levels: 'ok' (work at full speed: nothing here changes anything), 'tight' (the computer has begun to squeeze
   memory) and 'critical' (it is running out). When it isn't ok, long builds
     - let a model on this computer go, but only when nobody is using it: the next question starts the same model again,
       with the same settings, so it only costs the seconds it takes to load;
     - hand the editor's app smaller pieces of work with a short rest between them;
     - when critical, first wait a little for memory to come back.
   Nothing is ever refused, left out or done differently because of this: only slower. A level that can't be read is 'ok'. */
(function () {
  'use strict';
  const US = window.US, os = require('os');
  const GB = 1024 * 1024 * 1024;

  /* ---------- reading it ---------- */
  /** macOS says it itself: 1 normal, 2 warning, 4 critical – what Activity Monitor draws as green, yellow and red. */
  function fromMac(out) {
    const n = String(out).trim().split(/\s+/).map(Number);
    return { level: n[0] === 4 ? 'critical' : n[0] === 2 ? 'tight' : 'ok', free: n[1] >= 0 && n[1] <= 100 ? n[1] / 100 : null };
  }
  /** Windows: from what is free to use. A share of the whole on small computers, a fixed amount on big ones. */
  function fromFree(free, total) {
    if (!(total > 0) || !(free >= 0)) return { level: 'ok', free: null };
    const tight = Math.max(GB, Math.min(total * 0.1, 3 * GB)), critical = Math.max(GB / 2, Math.min(total * 0.04, GB));
    return { level: free < critical ? 'critical' : free < tight ? 'tight' : 'ok', free: free / total };
  }
  function probe() {
    if (process.platform === 'win32') return Promise.resolve(fromFree(os.freemem(), os.totalmem()));
    if (process.platform !== 'darwin') return Promise.resolve({ level: 'ok', free: null });
    return new Promise(resolve => {
      try {
        require('child_process').execFile('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level', 'kern.memorystatus_level'], { timeout: 2000 },
          (e, out) => resolve(e ? { level: 'ok', free: null } : fromMac(out)));
      } catch (e) { resolve({ level: 'ok', free: null }); }
    });
  }
  let last = { level: 'ok', free: null, at: 0 };
  /** The memory now -> {level, free: 0–1 or null, at}. A reading is a few milliseconds' work, and good for a second. */
  async function read(maxAge = 1000) {
    if (last.at && Date.now() - last.at < maxAge) return last;
    let r = null; try { r = await US.memory._probe(); } catch (e) { /* can't be read */ }
    last = Object.assign({ level: 'ok', free: null }, r, { at: Date.now() });
    return last;
  }

  /* ---------- working to it ---------- */
  const wait = ms => new Promise(r => setTimeout(r, ms * US.memory._tick));
  const freeText = m => (m.free == null ? '' : ` (${Math.round(m.free * 100)}% free)`);
  let warned = 0, noted = { level: '', at: 0 };
  /** Running out: say so, once in ten minutes at most – it is the moment to save. */
  function warn() {
    if (warned && Date.now() - warned < 10 * 60000) return;
    warned = Date.now();
    if (US.ui && US.ui.toast) US.ui.toast({ type: 'warn', title: 'Your computer is running out of memory', text: 'Ultra Studio is working in smaller steps. It’s a good moment to save your project and close apps you don’t need.', timeout: 15000 });
  }
  /** Let the model on this computer go if nobody is using it. -> true when its memory came back */
  async function easeModel() {
    try { return !!(US.models && US.models.rest && await US.models.rest()); } catch (e) { return false; }
  }
  /** Before one big change in the editor's app: when memory is short, a model nobody is using makes room. */
  async function before(job) {
    const m = await read();
    if (m.level === 'ok') return m;
    const eased = await easeModel();
    if (eased || noted.level !== m.level || Date.now() - noted.at > 60000) US.log('info', `Memory is ${m.level === 'critical' ? 'very ' : ''}short${freeText(m)}${eased ? ': the AI model on this computer made room' : ''}`, '', job && job.tool);
    noted = { level: m.level, at: Date.now() };
    if (m.level === 'critical') warn();
    return m;
  }
  const WAIT_ALL = 20000;   // the longest one build waits, in all, for memory to come back
  /**
   * For a loop that hands the editor's app work in pieces: const pace = US.memory.pacer(job), then
   * `const n = await pace(full)` before each piece -> how many to do in it (full, when there is memory enough).
   */
  function pacer(job) {
    let said = 'ok', waited = 0, first = true;
    return async function pace(full) {
      let m = await read();
      if (m.level !== 'ok' && said !== m.level) { said = m.level; await before(job); }
      while (m.level === 'critical' && waited < WAIT_ALL) {
        if (job && job.check) job.check();
        if (job && job.set) job.set({ msg: 'Waiting a moment for memory to come free' });
        await wait(1000); waited += 1000;
        m = await read(0);
      }
      if (m.level === 'ok') { if (said !== 'ok') { said = 'ok'; US.log('info', `Memory is fine again${freeText(m)}: back to full speed`, '', job && job.tool); } first = false; return full; }
      if (!first) await wait(m.level === 'critical' ? 1000 : 300);   // the app gets a breath to tidy up after the last piece
      first = false;
      if (job && job.check) job.check();
      return Math.max(1, Math.ceil(full / (m.level === 'critical' ? 6 : 2)));
    };
  }

  US.memory = { read, now: () => last, before, pacer, fromMac, fromFree, _probe: probe, _tick: 1, _reset: () => { last = { level: 'ok', free: null, at: 0 }; warned = 0; noted = { level: '', at: 0 }; } };
})();
