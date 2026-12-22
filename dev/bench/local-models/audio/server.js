// Starts a llama-server with a model, asks it things, and takes turns with the other benches on this Mac
// (/tmp/jmg-model-bench.lock, held for at most 8 minutes; the server is stopped whenever the lock is let go).
'use strict';
const cp = require('child_process'), http = require('http'), net = require('net'), fs = require('fs'), os = require('os'), path = require('path');
const LOCK = '/tmp/jmg-model-bench.lock', WANT = '/tmp/jmg-model-bench.want-audio', others = () => fs.readdirSync('/tmp').some(f => /^jmg-model-bench\.want-/.test(f) && f !== path.basename(WANT)), HOLD = 8 * 60000, sleep = ms => new Promise(r => setTimeout(r, ms));
// the app's own flags (js/core/understand-models.js); a decision model reads its whole prompt in one batch
const APP_FLAGS = ['--ctx-size', '8192', '--threads', String(Math.max(2, Math.floor(os.cpus().length / 2))), '--reasoning', 'off', '--reasoning-budget', '0'];
const SYSTEMONE_FLAGS = ['-np', '1', '--ctx-size', '8192', '--batch-size', '4096', '--ubatch-size', '4096'];
function post(url, body, ms = 180000) {
  return new Promise((ok, no) => {
    const b = Buffer.from(JSON.stringify(body)), r = http.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': b.length }, timeout: ms }, s => { const c = []; s.on('data', x => c.push(x)); s.on('end', () => { const t = Buffer.concat(c).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* said below */ } if (s.statusCode === 200 && j) ok(j); else { const e = new Error(`HTTP ${s.statusCode}: ${t.slice(0, 400)}`); e.status = s.statusCode; no(e); } }); });
    r.on('timeout', () => r.destroy(new Error('no answer in ' + ms / 1000 + ' s'))); r.on('error', no); r.end(b);
  });
}
class Server {
  constructor(o) { this.o = o; this.proc = null; this.held = false; this.loads = []; this.rss = 0; process.on('exit', () => this.stopNow()); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1)); }
  stopNow() { this.unwant(); if (this.proc) { try { this.proc.kill(); } catch (e) { /* gone */ } this.proc = null; } if (this.held) { try { fs.rmdirSync(LOCK); } catch (e) { /* gone */ } this.held = false; } }
  async stop() { const p = this.proc; if (p) { const gone = new Promise(r => p.once('exit', r)); this.proc = null; p.kill(); await Promise.race([gone, sleep(8000)]); if (p.exitCode == null && p.signalCode == null) p.kill('SIGKILL'); } if (this.held) { fs.rmdirSync(LOCK); this.held = false; this.let = Date.now(); } }
  /** Waits for its turn: says it wants one (want-audio), and lets another bench go first when one is waiting. */
  async take() {
    if (process.env.JMG_LOCK_HELD) { this.since = Infinity; return; }   // an outer script (lock.sh) already holds the turn and limits the time
    if (this.let && others()) await sleep(Math.max(0, 15000 - (Date.now() - this.let)));
    try { fs.mkdirSync(WANT); } catch (e) { /* already there */ }
    this.wants = true; let said = false;
    for (;;) { try { fs.mkdirSync(LOCK); break; } catch (e) { if (!said) { console.error('waiting for the other bench…'); said = true; } await sleep(1000); } }
    this.held = true; this.since = Date.now(); this.unwant();
  }
  unwant() { if (this.wants) { try { fs.rmdirSync(WANT); } catch (e) { /* gone */ } this.wants = false; } }
  async ready() {
    if (this.o.url) return this.o.url;
    if (this.proc && (this.pinned || Date.now() - this.since < HOLD)) return this.url;   // pinned: never in the middle of a timed answer
    if (this.proc) await this.stop();
    await this.take();
    const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
    const args = ['-m', this.o.model, '--mmproj', this.o.mmproj, '--host', '127.0.0.1', '--port', String(port)].concat(this.o.flags), t0 = Date.now(); let err = '';
    const p = this.proc = cp.spawn(this.o.helper, args, { cwd: path.dirname(this.o.helper), stdio: ['ignore', 'ignore', 'pipe'] }); p.stderr.on('data', b => { err = (err + b).slice(-6000); });
    this.url = `http://127.0.0.1:${port}`;
    for (;;) {
      if (p.exitCode != null || p.signalCode != null) { this.proc = null; await this.stop(); throw new Error('the server did not start:\n' + err.slice(-2500)); }
      if (await new Promise(r => http.get(this.url + '/health', s => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false)))) break;
      if (Date.now() - t0 > 180000) { await this.stop(); throw new Error('the server took over 3 minutes to start'); }
      await sleep(150);
    }
    this.loads.push(Date.now() - t0); return this.url;
  }
  memory() { try { this.rss = Math.max(this.rss, +cp.execFileSync('ps', ['-o', 'rss=', '-p', String(this.proc.pid)]).toString() / 1024); } catch (e) { /* not known */ } return Math.round(this.rss); }
}
module.exports = { Server, post, APP_FLAGS, SYSTEMONE_FLAGS };
