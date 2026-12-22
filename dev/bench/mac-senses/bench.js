#!/usr/bin/env node
// How well the Mac's own hearing and seeing (js/core/mac-senses.js) do, next to the built-in listener. Needs a Mac and
// ffmpeg. The sounds and photos are not in the repository; see the README next to this file.
//   node bench.js sounds <esc50 folder> <samples.json>      every clip: found and wrongly found, against the built-in listener
//   node bench.js speech <folder of spoken WAVs>            nothing should be found
//   node bench.js events <file.wav> <truth.json>            how far off the starts and ends are
//   node bench.js show <file…>                              what is heard in any files, with the speed
//   node bench.js faces <photos folder> <faces-truth.json>  faces found, whole picture and with crops
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const US = require('../../tests/harness').load(['time', 'audio', 'dsp', 'mac-senses']), S = US.macSenses, P = S._pure;
const [what, A, B] = process.argv.slice(2), wavs = d => fs.readdirSync(d).filter(f => /\.wav$/i.test(f)).sort().map(f => path.join(d, f));
const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
const clipOf = async f => US.audio.fileAudio(f);
async function mac(a) { const out = []; for (const p of S.pieces(a.duration)) out.push(...P.place(await P.hearRaw(a.data.subarray(Math.floor(p.from * a.sr), Math.floor(p.to * a.sr)), a.sr), p)); return S.join(out); }
const own = async a => (await US.dsp.soundEvents(a.data, a.sr)).events;
const list = s => s.map(x => `${x.type} ${x.start.toFixed(1)}–${x.end.toFixed(1)}`).join(', ') || 'nothing';
(async () => {
  console.log('check:', JSON.stringify(await S.check()));
  if (what === 'sounds') {
    const label = Object.fromEntries(JSON.parse(fs.readFileSync(B)).files.map(f => [path.basename(f.file), f.label])), want = { laughing: 'laughter', clapping: 'applause', 'crying baby': 'crying' }, T = {};
    for (const f of wavs(A)) {
      const l = label[path.basename(f)], a = await clipOf(f);
      for (const [who, r] of [['mac', await mac(a)], ['built-in', await own(a)]]) for (const type of Object.keys(S.KINDS)) {
        const t = T[who + ' ' + type] = T[who + ' ' + type] || { found: 0, of: 0, wrong: [] }, has = r.some(x => x.type === type);
        if (want[l] === type) { t.of++; t.found += has; } else if (has) t.wrong.push(l);
      }
    }
    for (const k of Object.keys(T).sort()) console.log(k.padEnd(20), T[k].of ? `${T[k].found} of ${T[k].of}` : '      ', ' wrongly:', T[k].wrong.length, T[k].wrong.join(', '));
  } else if (what === 'speech') {
    const n = {}; let files = 0; for (const f of wavs(A)) { const a = await clipOf(f); files++; for (const [who, r] of [['mac', await mac(a)], ['built-in', await own(a)]]) for (const x of r) if (S.KINDS[x.type]) (n[who + ' ' + x.type] = n[who + ' ' + x.type] || []).push(path.basename(f)); }
    console.log(files, 'files;', JSON.stringify(n));
  } else if (what === 'events') {
    const a = await clipOf(A), truth = JSON.parse(fs.readFileSync(B)), want = { laughing: 'laughter', clapping: 'applause', 'crying baby': 'crying' };
    for (const [who, r] of [['mac', await mac(a)], ['built-in', await own(a)]]) for (const l of Object.keys(want)) {
      const mine = truth.filter(t => t.label === l), got = r.filter(x => x.type === want[l]), over = (x, t) => x.start < t.end && x.end > t.start, hit = mine.map(t => got.filter(x => over(x, t)));
      if (mine.length) console.log(who, l, `found ${hit.filter(h => h.length).length} of ${mine.length}; made up ${got.filter(x => !mine.some(t => over(x, t))).length}; start off ${med(hit.map((h, i) => h.length ? Math.abs(h[0].start - mine[i].start) : null).filter(x => x != null))}; end off ${med(hit.map((h, i) => h.length ? Math.abs(h[h.length - 1].end - mine[i].end) : null).filter(x => x != null))}`);
    }
  } else if (what === 'show') {
    for (const f of process.argv.slice(3)) { const a = await clipOf(f), t = Date.now(), m = await mac(a), ms = Date.now() - t, t2 = Date.now(), o = await own(a); console.log(`${path.basename(f)} (${a.duration.toFixed(0)} s)\n  mac, ${ms} ms: ${list(m)}\n  built-in, ${Date.now() - t2} ms: ${list(o)}`); }
  } else if (what === 'faces') {
    const truth = JSON.parse(fs.readFileSync(B)).photos, names = Object.keys(truth), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ms-'));
    const crop = (f, R, i) => { const o = path.join(dir, `${i}.jpg`); cp.execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(A, f), '-vf', `crop=iw*${R[2]}:ih*${R[3]}:iw*${R[0]}:ih*${R[1]}`, '-q:v', '3', o]); return fs.readFileSync(o); };
    const pics = names.map(f => ({ crops: S.SEE.rects.map((R, i) => crop(f, R, i)) })); fs.rmSync(dir, { recursive: true });
    const t = Date.now(), all = await S.see(pics), ms = Date.now() - t;
    let clear = 0, found = 0, hard = 0, hardFound = 0, wrong = 0, right = 0, withFaces = 0; const keep = [], drop = [];
    names.forEach((f, n) => {
      const T = truth[f], hit = new Set();
      for (const [X, Y, w, h] of all[n].faces) { const m = T.faces.map((p, i) => i).filter(i => !hit.has(i) && T.faces[i].x >= X - 0.2 * w && T.faces[i].x <= X + 1.2 * w && T.faces[i].y >= Y - 0.2 * h && T.faces[i].y <= Y + 1.2 * h); if (m.length) hit.add(m[0]); else wrong++; }
      const c = T.faces.filter(p => p.kind === 'clear').length; T.faces.forEach((p, i) => { if (p.kind === 'clear') { clear++; found += hit.has(i); } else { hard++; hardFound += hit.has(i); } });
      if (c) { withFaces++; right += all[n].faces.length >= c && all[n].faces.length <= T.faces.length; }
      if (T.keep) keep.push(all[n].quality); if (T.drop) drop.push(all[n].quality);
    });
    const pairs = [].concat(...keep.map(k => drop.map(d => k > d)));
    console.log(`clear faces ${found} of ${clear}; hard ones ${hardFound} of ${hard}; made up ${wrong}; right count on ${right} of ${withFaces} photos with faces; ${ms} ms for ${names.length} photos; a photo to keep scores above one to drop in ${pairs.filter(Boolean).length} of ${pairs.length} pairs`);
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
