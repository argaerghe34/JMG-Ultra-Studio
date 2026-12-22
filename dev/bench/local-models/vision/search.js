#!/usr/bin/env node
// Finding a picture by words with an embedding model (EmbeddingGemma 2) run by llama-server --embeddings.
//   node search.js --label X --server … --model … --mmproj … --photos DIR --out results/X.json --answers /tmp/X.json [--width 512]
// 40 searches written by eye, one per photo, in the words an editor would type (a few in Hebrew, French and Spanish).
'use strict';
const { A, fs, path, med, r, need, readClips, still, start, stop, lock, cleanup, call, footprintOf } = require('./lib');
need('server', 'model', 'mmproj', 'photos');
const Q = { 139: 'a living room with a dining table by the windows', 285: 'a brown bear', 632: 'a bedroom with bookshelves', 724: 'an upside down stop sign', 776: 'teddy bears cuddling', 785: 'a woman skiing in a red jacket', 802: 'an empty kitchen', 872: 'two men running at a baseball game', 885: 'a tennis player serving in a stadium', 1000: 'children lined up on a tennis court',
  1268: 'people by the river under a bridge', 1296: 'a young woman looking at her phone', 1353: 'children on a fairground train', 1425: 'a half-eaten sandwich', 1490: 'a paddleboarder on calm water', 1503: 'a desk with two computers', 1532: 'motorway traffic under road signs', 1584: 'a London double-decker bus', 1675: 'a cat behind a laptop', 1761: 'planes flying over a bridge',
  1818: 'a zebra feeding its young', 1993: 'a bed next to a stone wall', 2006: 'a purple bus', 2149: 'green apples', 2153: 'a batter waiting for the pitch', 2157: 'a cake with berries on a party table', 2261: 'a boy bodyboarding in the waves', 2299: 'an old school class photograph', 2431: 'bread and red wine in a restaurant', 2473: 'a ski jump in mid air',
  2532: 'one person alone in the snow under a blue sky', 2587: 'a banana in a plastic bag', 2592: 'a pirate mug', 2685: 'people queuing for a drink at a bar', 2923: 'white birds in a field near a harbour', 3156: 'a man kneeling beside a toilet', 3255: 'a group of hikers on a snowy mountain', 3501: 'broccoli and rice', 3553: 'feet on a skateboard', 39769: 'two cats asleep on a pink sofa' };
const OTHER = { 285: 'דוב חום', 2149: 'des pommes vertes', 39769: 'שני חתולים ישנים על ספה', 1584: 'un autobús rojo de dos pisos', 2299: 'תמונת כיתה ישנה', 3255: 'des randonneurs dans la neige' };
const dot = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i] * b[i]; return n; };
(async () => {
  const width = +(A.width || 512), photos = readClips(A.photos).map(p => ({ id: +p.id.replace(/\D/g, ''), file: p.files[0] })).filter(p => Q[p.id]), out = { label: A.label, date: new Date().toISOString(), model: path.basename(A.model), width }, answers = {};
  for (const p of photos) still(p.file, width);
  await lock(); let s = null;
  try {
    s = await start(['--embeddings', '-b', '4096', '-ub', '4096'], 8192); out.loadMs = s.loadMs;
    const embed = async input => { const t0 = Date.now(), x = await call(s.port, 'POST', '/v1/embeddings', { model: 'x', input: [input], encoding_format: 'float' }); if (x.status !== 200) throw new Error(x.status + ': ' + x.text.slice(0, 400)); return { v: x.json.data[0].embedding, ms: Date.now() - t0 }; };
    const pic = p => embed({ content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + still(p.file, width) } }] });
    await pic(photos[0]);
    const pics = []; for (const p of photos) pics.push(Object.assign({ id: p.id }, await pic(p)));
    out.dimensions = pics[0].v.length; out.msPerPicture = r(med(pics.map(p => p.ms)), 1);
    for (const [name, set] of [['english', Q], ['other-languages', OTHER]]) {
      const rows = []; for (const [id, words] of Object.entries(set)) { const e = await embed('task: search result | query: ' + words), order = pics.map(p => ({ id: p.id, s: dot(e.v, p.v) })).sort((a, b) => b.s - a.s), place = order.findIndex(x => x.id === +id) + 1; rows.push({ words, id: +id, place, ms: e.ms, score: r(order[place - 1].s, 3), best: order.slice(0, 3).map(x => [x.id, r(x.s, 3)]) }); }
      answers[name] = rows; out[name] = { searches: rows.length, first: rows.filter(x => x.place === 1).length, topThree: rows.filter(x => x.place <= 3).length, msPerSearch: r(med(rows.map(x => x.ms)), 1), notFirst: rows.filter(x => x.place > 1).map(x => `${x.words} (${x.place})`) }; console.log(name, JSON.stringify(out[name]));
    }
    answers.vectors = pics.map(p => ({ id: p.id, v: p.v.slice(0, 768) }));
    out.footprintMB = r(await footprintOf(s.p.pid)); out.peakRssMB = r(s.peak); console.log(out.msPerPicture, 'ms per picture,', out.dimensions, 'numbers each');
  } catch (e) { out.error = String(e.message || e).slice(0, 800); console.error(out.error); } finally { if (s) await stop(s); cleanup(); }
  if (A.out) { fs.mkdirSync(path.dirname(path.resolve(A.out)), { recursive: true }); fs.writeFileSync(A.out, JSON.stringify(out, null, 1) + '\n'); }
  if (A.answers) fs.writeFileSync(A.answers, JSON.stringify(answers));
  process.exit(out.error ? 1 : 0);
})();
