#!/usr/bin/env node
// A “decision” model (d1-Omni: no text written, typed answers with probabilities) asked about photos and spoilt frames
// through llama-server's POST /v1/systemone.
//   node decide.js --label X --server … --model … --mmproj … --photos DIR --out results/X.json --answers /tmp/X.json [--width 512]
// Truth: looked at by eye, at full size (1761 has a small crowd in its bottom left corner) (people, indoors); the spoilt frames are made by ffmpeg, so what is wrong with them is known.
'use strict';
const { A, fs, os, path, execFileSync, med, r, need, readClips, still, start, stop, lock, cleanup, call, footprintOf, L } = require('./lib');
need('server', 'model', 'mmproj', 'photos');
const num = p => String(+p.id.replace(/\D/g, '')), width = +(A.width || 512);
const PEOPLE = { yes: [139, 1761, 785, 872, 885, 1000, 1268, 1296, 1353, 1490, 2153, 2261, 2299, 2473, 2532, 2685, 3156, 3255, 3553], no: [285, 632, 724, 776, 802, 1425, 1503, 1675, 1818, 1993, 2149, 2157, 2587, 2592, 2923, 3501, 39769] };
const INDOORS = { yes: [139, 632, 802, 1353, 1503, 1675, 1993, 2592, 2685, 3156, 39769], no: [285, 724, 785, 872, 885, 1000, 1268, 1490, 1532, 1584, 1761, 1818, 2006, 2153, 2261, 2299, 2473, 2532, 2923, 3255, 3553] };
const ONE = { people: { type: 'noul', instructions: 'Is at least one person visible in the picture?' } };
const LOG = Object.assign({}, ONE, {
  indoors: { type: 'noul', instructions: 'Was this picture taken indoors?' },
  shot: { type: 'choice', instructions: 'What kind of shot is this?', criteria: { wide: 'The whole scene or place, people small or full length', medium: 'People from about the waist up, or a few things', 'close-up': 'A face or one thing fills the picture' } },
  setting: { type: 'choice', instructions: 'Where is it?', criteria: { home: 'Inside a home', 'work or shop': 'An office, shop, bar or public building', street: 'A street or road', nature: 'Countryside, snow, forest or field', water: 'Sea, river or lake', sport: 'A sports ground or court', other: 'None of these' } },
  writing: { type: 'noul', instructions: 'Is there readable writing in the picture?' } });
const EXTRA = { number: { q: { type: 'number', instructions: 'How many people are visible?', range: [0, 30], step: 1 } }, 'several choices': { q: { type: 'choice', multiple: true, instructions: 'What is in the picture?', criteria: { people: 'One person or more', animal: 'An animal', vehicle: 'A car, bus, plane or boat', food: 'Food or drink' } } }, box: { q: { type: 'box', instructions: 'Where is the main subject?' } } };
const USE = { blurred: { type: 'noul', instructions: 'Is the picture clearly blurred or out of focus?' }, dark: { type: 'noul', instructions: 'Is the picture much too dark?' }, bright: { type: 'noul', instructions: 'Is the picture blown out, much too bright?' }, shake: { type: 'noul', instructions: 'Is the picture smeared by camera movement?' },
  usable: { type: 'score', instructions: 'How usable is this frame as B-roll in a film?', criteria: ['Unusable', 'Poor', 'Usable at a push', 'Good', 'Excellent'] } };
const SPOIL = { good: 'null', blurred: 'gblur=sigma=14', dark: 'lutrgb=r=val*0.10:g=val*0.10:b=val*0.10', bright: "lutrgb=r='min(255,120+val*2.6)':g='min(255,120+val*2.6)':b='min(255,120+val*2.6)'", shake: 'avgblur=sizeX=26:sizeY=2' };
(async () => {
  const photos = readClips(A.photos), answers = {}, out = { label: A.label, date: new Date().toISOString(), model: path.basename(A.model), width, runs: [] }, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'us-decide-'));
  const spoilt = []; for (const p of photos.filter((_, i) => i % 5 === 2)) for (const [k, vf] of Object.entries(SPOIL)) { const f = path.join(tmp, `${num(p)}-${k}.png`); execFileSync(A.ffmpeg, ['-v', 'error', '-y', '-i', p.files[0], '-vf', `scale=640:-2,format=rgb24,${vf}`, '-frames:v', '1', f]); spoilt.push({ id: num(p) + ' ' + k, k, files: [f] }); }
  for (const p of photos) still(p.files[0], width); for (const p of spoilt) still(p.files[0], 640);
  await lock(); let s = null;
  try {
    s = await start(['-np', '1', '-b', '4096', '-ub', '4096'], 8192); out.loadMs = s.loadMs;
    const ask = async (p, questions, w) => { const t0 = Date.now(), x = await call(s.port, 'POST', '/v1/systemone', { state: null, files: ['data:image/jpeg;base64,' + still(p.files[0], w)], questions }); if (x.status !== 200) throw new Error(x.status + ': ' + x.text.slice(0, 400)); return { id: p.k ? p.id : num(p), k: p.k, wall: Date.now() - t0, tokens: (x.json.usage || {}).input_tokens, a: x.json.answers }; };
    await ask(photos[0], ONE, width);
    for (const [id, list, q, w] of [['one-question', photos, ONE, width], ['five-questions', photos, LOG, width], ['usable-five-questions', spoilt, USE, 640]]) {
      const rows = []; for (const p of list) rows.push(await ask(p, q, w));
      answers[id] = rows; const run = { id, pictures: rows.length, msPerPicture: r(med(rows.map(x => x.wall)), 1), tokens: med(rows.map(x => x.tokens)) };
      const right = (truth, key) => { const y = rows.filter(x => truth.yes.includes(+x.id)), n = rows.filter(x => truth.no.includes(+x.id)); return { yesRight: y.filter(x => x.a[key].noul >= 0.5).length, yesOf: y.length, noRight: n.filter(x => x.a[key].noul < 0.5).length, noOf: n.length, wrong: y.filter(x => x.a[key].noul < 0.5).concat(n.filter(x => x.a[key].noul >= 0.5)).map(x => x.id) }; };
      if (id !== 'usable-five-questions') run.people = right(PEOPLE, 'people');
      if (id === 'five-questions') run.indoors = right(INDOORS, 'indoors');
      if (id === 'usable-five-questions') run.kinds = Object.keys(SPOIL).map(k => { const g = rows.filter(x => x.k === k), y = q2 => g.filter(x => x.a[q2].noul >= 0.5).length; return { kind: k, frames: g.length, saysBlurred: y('blurred'), saysDark: y('dark'), saysBright: y('bright'), saysShake: y('shake'), meanUsable0to4: r(g.reduce((n, x) => n + x.a.usable.score, 0) / g.length, 2) }; });
      out.runs.push(run); console.log(JSON.stringify(run));
    }
    out.extra = {}; answers.extra = {};
    for (const [k, q] of Object.entries(EXTRA)) { try { const x = []; for (const p of photos.slice(0, 40)) x.push(await ask(p, q, width)); answers.extra[k] = x; out.extra[k] = 'answered, ' + r(med(x.map(y => y.wall)), 1) + ' ms'; } catch (e) { out.extra[k] = 'refused: ' + e.message.slice(0, 300); } console.log(k, out.extra[k]); }
    out.footprintMB = r(await footprintOf(s.p.pid)); out.peakRssMB = r(s.peak);
  } catch (e) { out.error = String(e.message || e).slice(0, 800); console.error(out.error); } finally { if (s) await stop(s); cleanup(); fs.rmSync(tmp, { recursive: true, force: true }); }
  if (A.out) { fs.mkdirSync(path.dirname(path.resolve(A.out)), { recursive: true }); fs.writeFileSync(A.out, JSON.stringify(out, null, 1) + '\n'); }
  if (A.answers) fs.writeFileSync(A.answers, JSON.stringify(answers, null, 1));
  process.exit(out.error ? 1 : 0);
})();
