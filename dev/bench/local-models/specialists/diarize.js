#!/usr/bin/env node
// Runs nemo-speech over the conversations from dialogue.js and scores who-speaks-when.
//   ./turn.sh node diarize.js <nemo-speech> <model.gguf> <conversations folder> <out.json> [--only a,b] [--modes metal,cpu,offline,wide,widecpu,nopad]
//   --keep saves the segments; --rescore <that file> scores them again without running; --trim 0.24,0.09 takes the model's fixed lead-in and tail off first.
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const [BIN, MODEL, DIR, OUTF] = process.argv.slice(2), opt = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
const MODES = { metal: ['--device', 'metal'], cpu: ['--device', 'cpu'], offline: ['--device', 'metal', '--offline'], wide: ['--device', 'metal', '--preset', 'v3-offline'], nopad: ['--device', 'metal', '--pad-onset', '0', '--pad-offset', '0'], widecpu: ['--device', 'cpu', '--preset', 'v3-offline'] };
const r = (x, n = 1) => x == null ? null : Math.round(x * 10 ** n) / 10 ** n, med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;

function runOne(wav, mode) {
  const t = process.hrtime.bigint(), p = spawnSync('/usr/bin/time', ['-l', BIN, 'diarize', wav, '--model', MODEL, '--format', 'rttm', '--quiet', ...MODES[mode]], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const sec = Number(process.hrtime.bigint() - t) / 1e9, foot = /(\d+)\s+peak memory footprint/.exec(p.stderr), rss = /(\d+)\s+maximum resident/.exec(p.stderr);
  if (p.status) throw new Error(path.basename(wav) + ' ' + mode + ': ' + p.stderr.slice(0, 600));
  return { sec, footMB: foot && foot[1] / 1048576, rssMB: rss && rss[1] / 1048576, segs: p.stdout.split('\n').filter(l => /^SPEAKER/.test(l)).map(l => l.split(/\s+/)).map(f => ({ spk: f[7], start: +f[3], end: +f[3] + +f[4] })) };
}
const perms = (a, k) => k === 0 ? [[]] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)], k - 1).map(p => [x, ...p]));
/** Diarisation error in 10 ms steps, overlaps counted, best naming of the speakers. collar = seconds left out round each true edge. */
function score(turns, segs, seconds, collar) {
  const n = Math.ceil(seconds * 100), R = [...new Set(turns.map(t => t.spk))], H = [...new Set(segs.map(s => s.spk))], fill = () => new Uint8Array(n);
  const ref = R.map(fill), hyp = H.map(fill), skip = fill();
  for (const t of turns) for (const [a, b] of t.parts) { ref[R.indexOf(t.spk)].fill(1, Math.round(a * 100), Math.round(b * 100)); if (collar) for (const e of [a, b]) skip.fill(1, Math.max(0, Math.round((e - collar) * 100)), Math.round((e + collar) * 100)); }
  for (const s of segs) hyp[H.indexOf(s.spk)].fill(1, Math.round(s.start * 100), Math.round(s.end * 100));
  const both = R.map((_, i) => H.map((_, j) => { let c = 0; for (let k = 0; k < n; k++) if (!skip[k] && ref[i][k] && hyp[j][k]) c++; return c; }));
  const slots = H.map((_, j) => j); while (slots.length < R.length) slots.push(-1);
  let best = -1, map = []; for (const p of perms(slots, R.length)) { const s = p.reduce((a, j, i) => a + (j < 0 ? 0 : both[i][j]), 0); if (s > best) { best = s; map = p; } }
  let tot = 0, miss = 0, fa = 0, wrong = 0;
  for (let k = 0; k < n; k++) { if (skip[k]) continue; let a = 0, b = 0, ok = 0; for (const x of ref) a += x[k]; for (const x of hyp) b += x[k]; map.forEach((j, i) => { if (j >= 0 && ref[i][k] && hyp[j][k]) ok++; }); tot += a; miss += Math.max(0, a - b); fa += Math.max(0, b - a); wrong += Math.min(a, b) - ok; }
  const pc = x => tot ? r(100 * x / tot) : null, of = {}; R.forEach((s, i) => of[s] = map[i] < 0 ? null : H[map[i]]);
  return { der: pc(miss + fa + wrong), miss: pc(miss), falseSpeech: pc(fa), wrongPerson: pc(wrong), heardSpeakers: H.length, of, hyp, H, falseSec: r(fa / 100, 2) };
}
/** Per turn: was most of it given to the right person, and how far off are its start and end? */
function edges(turns, segs, m) {
  const st = [], en = [], found = { short: [0, 0], long: [0, 0] };
  for (const t of turns) {
    const len = t.parts.reduce((a, p) => a + p[1] - p[0], 0), mine = segs.filter(s => s.spk === m.of[t.spk] && s.end > t.start && s.start < t.end), cov = mine.reduce((a, s) => a + Math.min(s.end, t.end) - Math.max(s.start, t.start), 0);
    const b = len < 1 ? found.short : found.long; b[1]++; if (cov < len / 2) continue; b[0]++;
    // Skip an edge that runs into the same person's neighbouring turn.
    const near = (e, k) => !turns.some(o => o !== t && o.spk === t.spk && Math.abs(o[k === 'start' ? 'end' : 'start'] - e) < 0.6);
    if (near(t.start, 'start')) st.push(mine[0].start - t.start); if (near(t.end, 'end')) en.push(mine[mine.length - 1].end - t.end);
  }
  return { st, en, found };
}
const saved = opt('rescore') && JSON.parse(fs.readFileSync(opt('rescore'))), trim = opt('trim') && opt('trim').split(',').map(Number);
const files = fs.readdirSync(DIR).filter(f => /\.wav$/.test(f)).map(f => f.slice(0, -4)).filter(f => !opt('only') || opt('only').split(',').some(o => f.startsWith(o))), res = {};
const prev = fs.existsSync(OUTF) ? JSON.parse(fs.readFileSync(OUTF)) : {};
for (const mode of (opt('modes') || 'metal').split(',')) for (const f of files) {
  if (mode === 'offline' && /^(long|concert)/.test(f)) continue;
  const truth = JSON.parse(fs.readFileSync(path.join(DIR, f + '.json'))), old = saved && saved[mode + ' ' + f]; if (saved && !(old && old.raw)) continue;
  const run = old ? { sec: old.took, footMB: old.peakMB, rssMB: old.rssMB, segs: old.raw } : runOne(path.join(DIR, f + '.wav'), mode);
  if (trim) run.segs = run.segs.map(s => ({ ...s, start: s.start + trim[0], end: s.end - trim[1] })).filter(s => s.end - s.start > 0.05);
  const m = score(truth.turns, run.segs, truth.seconds, 0), c = score(truth.turns, run.segs, truth.seconds, 0.25), e = edges(truth.turns, run.segs, m);
  const row = { mode, file: f, seconds: truth.seconds, took: r(run.sec, 2), xRealTime: r(truth.seconds / run.sec), peakMB: r(run.footMB, 0), rssMB: r(run.rssMB, 0), speakers: truth.speakers, heardSpeakers: m.heardSpeakers, der: m.der, der25: c.der, miss: m.miss, falseSpeech: m.falseSpeech, falseSec: m.falseSec, wrongPerson: m.wrongPerson, turnsShort: e.found.short.join('/'), turnsLong: e.found.long.join('/'), startOff: r(med(e.st.map(Math.abs)), 2), endOff: r(med(e.en.map(Math.abs)), 2), startWithin100ms: r(100 * e.st.filter(x => Math.abs(x) <= 0.1).length / (e.st.length || 1), 0), endWithin100ms: r(100 * e.en.filter(x => Math.abs(x) <= 0.1).length / (e.en.length || 1), 0), startWorst: r(Math.max(0, ...e.st.map(Math.abs)), 2), endWorst: r(Math.max(0, ...e.en.map(Math.abs)), 2), segs: run.segs.length, st: e.st.map(x => r(x, 2)), en: e.en.map(x => r(x, 2)) };
  if (process.argv.includes('--keep')) row.raw = run.segs;
  prev[mode + ' ' + f] = row; fs.writeFileSync(OUTF, JSON.stringify(prev, null, 0).replace(/\},"/g, '},\n"'));
  console.log([mode, f, row.took + 's', row.xRealTime + 'x', row.peakMB + 'MB', 'spk ' + row.heardSpeakers + '/' + row.speakers, 'DER ' + row.der + ' (' + row.der25 + ')', 'miss ' + row.miss, 'false ' + row.falseSpeech + ' (' + row.falseSec + 's)', 'wrong ' + row.wrongPerson, 'short ' + row.turnsShort, 'long ' + row.turnsLong, 'edges ' + row.startOff + '/' + row.endOff].join('  '));
}
