#!/usr/bin/env node
// How right a vision model is, on photos of real scenes (one still per ask), and whether it can tell a usable frame from
// a spoilt one. The photos stay where they are; only file numbers and scores are kept.
//
//   node quality.js --label X --server … --model … --mmproj … --photos DIR --out results/X-quality.json --answers /tmp/X.json
//        [--sampling '{"temperature":0.1}'] [--limit 40] [--forms app,text] [--thinking yes] [--flags "…"] [--what describe,usable] [--width 512]
//
// describe: each photo with the app's request, and with the short one: how many of the things in photos-truth.json are named.
//           (A word count, not a judge: read the answers in --answers too.)
// usable:   8 photos, each as it is and spoilt in four ways by ffmpeg (blurred, dark, blown out, camera shake), with the
//           app's Selects request: is the good one kept, and is each spoilt one marked down for the right reason?
'use strict';
const { A, fs, os, path, execFileSync, med, r, need, readClips, start, stop, lock, cleanup, ask, footprintOf } = require('./lib');
need('server', 'model', 'mmproj', 'photos');
const truth = JSON.parse(fs.readFileSync(path.join(__dirname, 'photos-truth.json'), 'utf8'));
const what = (A.what || 'describe,usable').split(','), width = +(A.width || 512);
const photos = readClips(A.photos).filter(p => truth[String(+p.id.replace(/\D/g, ''))]).slice(0, +(A.limit || 99));
const num = p => String(+p.id.replace(/\D/g, ''));
const SPOIL = { good: 'null', blurred: 'gblur=sigma=14', dark: 'lutrgb=r=val*0.10:g=val*0.10:b=val*0.10', 'blown out': "lutrgb=r='min(255,120+val*2.6)':g='min(255,120+val*2.6)':b='min(255,120+val*2.6)'", shake: 'avgblur=sizeX=26:sizeY=2' };
const RIGHT = { blurred: /blurry/, dark: /dark/, 'blown out': /bright|glare/, shake: /blurry|shaky/ };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'us-quality-')), out = { label: A.label, date: new Date().toISOString(), model: path.basename(A.model), flags: A.flags.replace(/\S*[\/\\]/g, ''), sampling: A.sampling || 'as the app (temperature 0.2)', thinking: !!A.thinking, width, describe: [], usable: null }, answers = {};
  const spoilt = [];
  if (what.includes('usable')) for (const p of photos.filter((_, i) => i % 5 === 2)) for (const [k, vf] of Object.entries(SPOIL)) {
    const f = path.join(tmp, `${num(p)}-${k.replace(' ', '-')}.png`);
    execFileSync(A.ffmpeg, ['-v', 'error', '-y', '-i', p.files[0], '-vf', `scale=640:-2,format=rgb24,${vf}`, '-frames:v', '1', f]);
    spoilt.push({ id: num(p) + ' ' + k, k, name: 'clip ' + num(p) + '.mp4', files: [f], times: [2], duration: 4 });
  }
  await lock();
  let s = null;
  try {
    s = await start([], 8192);
    if (what.includes('describe')) for (const c of [{ id: 'app', answer: 'app' }, { id: 'app-one-line', answer: 'app', oneLine: true }, { id: 'short-one-line', answer: 'short', oneLine: true }, { id: 'text', answer: 'text' }].filter(c => !A.forms || A.forms.split(',').includes(c.id))) {
      const rows = [];
      for (const p of photos) {
        const x = await ask(s, Object.assign({ stills: 1, width }, c), Object.assign({}, p, { name: 'clip ' + num(p) + '.mp4' }));
        const t = String(x.text || '').toLowerCase(), all = truth[num(p)], hit = all.filter(q => new RegExp(q).test(t));
        rows.push(Object.assign({ photo: num(p), missed: all.filter(q => !hit.includes(q)), hits: hit.length, of: all.length }, x));
      }
      answers['describe-' + c.id] = rows; const h = rows.reduce((n, x) => n + x.hits, 0), n = rows.reduce((q, x) => q + x.of, 0);
      out.describe.push({ id: c.id, photos: rows.length, named: h, of: n, percent: r(100 * h / n, 1), allNamed: rows.filter(x => x.hits === x.of).length, secPerPhoto: r(med(rows.map(x => x.wall)) / 1000, 2), promptTokensNew: med(rows.map(x => x.promptN)), answerTokens: med(rows.map(x => x.answerN)), badJson: rows.filter(x => !x.ok).length, empty: rows.filter(x => !x.text).length, failed: rows.filter(x => x.error).length, missed: rows.filter(x => x.missed.length).map(x => x.photo + ': ' + x.missed.join(', ')) });
      const q = out.describe[out.describe.length - 1]; console.log(q.id, `${q.named}/${q.of} named (${q.percent}%), ${q.secPerPhoto} s, ${q.answerTokens} tokens, bad ${q.badJson}, empty ${q.empty}, failed ${q.failed}`);
    }
    if (what.includes('usable')) {
      const rows = [];
      for (const p of spoilt) { const x = await ask(s, { kind: 'selects', answer: 'app', stills: 1, width: 640 }, p); let j = {}; try { j = JSON.parse(x.text); } catch (e) { /* bad */ } rows.push({ id: p.id, k: p.k, usable: j.usable, score: j.score, problems: j.problems || [], good: j.good || [], note: j.note, wall: x.wall, answerN: x.answerN, error: x.error }); }
      answers.usable = rows; const of = k => rows.filter(x => x.k === k);
      out.usable = { secPerFrame: r(med(rows.map(x => x.wall)) / 1000, 2), kinds: Object.keys(SPOIL).map(k => ({ kind: k, frames: of(k).length, yes: of(k).filter(x => x.usable === 'yes').length, maybe: of(k).filter(x => x.usable === 'maybe').length, no: of(k).filter(x => x.usable === 'no').length, meanScore: r(of(k).reduce((n, x) => n + (+x.score || 0), 0) / of(k).length, 1), rightReason: RIGHT[k] ? of(k).filter(x => x.problems.some(q => RIGHT[k].test(q))).length : null })) };
      console.log(JSON.stringify(out.usable));
    }
    out.footprintMB = r(await footprintOf(s.p.pid));
  } catch (e) { out.error = String(e.message || e).slice(0, 600); console.error(out.error); } finally { if (s) await stop(s); cleanup(); fs.rmSync(tmp, { recursive: true, force: true }); }
  if (A.out) { fs.mkdirSync(path.dirname(path.resolve(A.out)), { recursive: true }); fs.writeFileSync(A.out, JSON.stringify(out, null, 1) + '\n'); }
  if (A.answers) fs.writeFileSync(A.answers, JSON.stringify(answers, null, 1));
  process.exit(out.error ? 1 : 0);
})();
