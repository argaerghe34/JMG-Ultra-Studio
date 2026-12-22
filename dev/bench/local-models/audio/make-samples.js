// Writes samples.json: the exact public clips the emotion and sound tests use, with addresses, sizes and checksums.
// Reads listings and git-lfs pointers only – it fetches no sound.   node make-samples.js
'use strict';
const https = require('https'), fs = require('fs'), path = require('path');
const get = (url, method = 'GET') => new Promise((ok, no) => https.request(url, { method, headers: { 'User-Agent': 'curl/8' } }, r => {
  if (r.statusCode >= 300 && r.statusCode < 400) { r.resume(); return ok(get(r.headers.location, method)); }
  const b = []; r.on('data', c => b.push(c)); r.on('end', () => (r.statusCode === 200 ? ok({ h: r.headers, t: Buffer.concat(b).toString() }) : no(new Error(r.statusCode + ' ' + url)))); r.on('error', no);
}).on('error', no).end());
const EMO = { ANG: 'anger', DIS: 'disgust', FEA: 'fear', HAP: 'happy', NEU: 'neutral', SAD: 'sad' };
// ten classes near what interviews and events have, and two plain "other" ones
const ESC = { 26: 'laughing', 22: 'clapping', 20: 'crying baby', 23: 'breathing', 24: 'coughing', 25: 'footsteps', 16: 'wind', 10: 'rain', 44: 'engine', 42: 'siren', 30: 'door knock', 0: 'dog' };
(async () => {
  const files = [], C = 'CheyneyComputerScience/CREMA-D/master/AudioWAV/';
  // one sentence for all ("It's eleven o'clock"), so the words can never give the feeling away. Each of the five feelings:
  // four actors at LO and HI (pairs for "which is stronger?") and two more at MD; neutral: ten actors. 40 actors in all.
  let actor = 1001; const next = () => { const a = actor; actor += 2; return a; }, want = [];
  for (const e of ['ANG', 'DIS', 'FEA', 'HAP', 'SAD']) { for (let i = 0; i < 4; i++) { const a = next(); want.push([a, e, 'LO'], [a, e, 'HI']); } for (let i = 0; i < 2; i++) want.push([next(), e, 'MD']); }
  for (let i = 0; i < 10; i++) want.push([next(), 'NEU', 'XX']);
  await Promise.all(want.map(async ([a, e, l], i) => {
    const file = `${a}_IEO_${e}_${l}.wav`, url = 'https://media.githubusercontent.com/media/' + C + file;
    const [head, ptr] = await Promise.all([get(url, 'HEAD'), get('https://raw.githubusercontent.com/' + C + file)]);
    files[i] = { set: 'cremad', file, url, bytes: +head.h['content-length'], sha256: (ptr.t.match(/sha256:([0-9a-f]{64})/) || [])[1], label: EMO[e], level: l, actor: String(a) };
    if (+(ptr.t.match(/size (\d+)/) || [])[1] !== files[i].bytes) throw new Error('size mismatch ' + file);
  }));
  const tree = JSON.parse((await get('https://api.github.com/repos/karolpiczak/ESC-50/git/trees/master?recursive=1')).t).tree;
  for (const [c, name] of Object.entries(ESC)) for (let fold = 1; fold <= 5; fold++) {
    const t = tree.filter(x => new RegExp(`^audio/${fold}-.*-${c}\\.wav$`).test(x.path))[0];
    files.push({ set: 'esc50', file: path.basename(t.path), url: 'https://raw.githubusercontent.com/karolpiczak/ESC-50/master/' + t.path, bytes: t.size, gitBlobSha1: t.sha, label: name, class: +c, fold });
  }
  const sum = s => files.filter(f => f.set === s).reduce((n, f) => n + f.bytes, 0);
  fs.writeFileSync(path.join(__dirname, 'samples.json'), JSON.stringify({
    about: 'Public clips for the listening tests. Not in the repository: fetch each into <folder>/<set>/<file>.',
    sets: {
      cremad: { what: '60 acted clips: 6 feelings x 10, all the same sentence', words: 'It’s eleven o’clock.', files: 60, bytes: sum('cremad'), licence: 'Open Database License 1.0 (contents: Database Contents License 1.0)', source: 'https://github.com/CheyneyComputerScience/CREMA-D', note: 'raw.githubusercontent.com gives a git-lfs pointer for these; the media.githubusercontent.com addresses give the sound. People judging from the voice alone name the intended feeling 40.9% of the time (Cao et al. 2014).' },
      esc50: { what: '60 sounds of 5 s: 12 classes x 5 folds', files: 60, bytes: sum('esc50'), licence: 'CC BY-NC 3.0 (classes in ESC-10, here crying baby, rain and dog: CC BY) – for testing only, never shipped', source: 'https://github.com/karolpiczak/ESC-50', note: 'People get 81.3% right among all 50 classes.' }
    }, files
  }, null, 1) + '\n');
  console.log(files.length, 'files', sum('cremad'), sum('esc50'), 'bytes;', new Set(files.map(f => f.actor)).size - 1, 'actors');
})().catch(e => { console.error(e); process.exit(1); });
