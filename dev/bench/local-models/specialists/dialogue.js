#!/usr/bin/env node
// Builds conversations whose turns are known to the sample:  node dialogue.js <out folder> <cremad folder> <dev/test-media/audio>
// Voices are macOS `say` and CREMA-D actors. The truth is where each voice is really heard: a clip's own pauses over 0.3 s are not speech.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { SR, readWav, wavBytes, rms, gain, silence, join, mix } = require('../audio/wav.js');
const [OUT, CREMA, MEDIA] = process.argv.slice(2); fs.mkdirSync(path.join(OUT, 'clips'), { recursive: true });
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = a => a[Math.floor(rnd() * a.length)];

function say(voice, text) {
  const f = path.join(OUT, 'clips', require('crypto').createHash('md5').update(voice + text).digest('hex').slice(0, 12) + '.wav');
  if (!fs.existsSync(f)) execFileSync('say', ['-v', voice, '--data-format=LEI16@16000', '-o', f, text]);
  return readWav(f);
}
/** Only 300 to 3500 Hz, where the voice is and the actors' room rumble isn't (measuring only; the test hears the clip untouched). */
function voiceBand(x) {
  let y = Float32Array.from(x);
  for (const [hp, f] of [[1, 300], [1, 300], [0, 3500]]) {
    const w = 2 * Math.PI * f / SR, c = Math.cos(w), al = Math.sin(w) / 1.4142, k = hp ? (1 + c) / 2 : (1 - c) / 2, a0 = 1 + al, b0 = k / a0, b1 = (hp ? -2 : 2) * k / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0; y = y.map(v => { const o = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; return o; });
  }
  return y;
}
/** [from, to] seconds where the clip is heard: 10 ms steps within 35 dB of its loud parts and 8 dB over its own hiss (many actors' clips are noisy), gaps under 0.3 s closed. */
function heard(whole) {
  const x = voiceBand(whole);
  const n = Math.floor(x.length / 160), e = []; for (let i = 0; i < n; i++) e.push(rms(x.subarray(i * 160, i * 160 + 160)));
  const s = [...e].sort((a, b) => b - a), top = s[Math.floor(n * 0.1)], floor = s[Math.floor(n * 0.9)], on = e.map(v => v > Math.min(top / 2, Math.max(top * Math.pow(10, -35 / 20), floor * 2.5))), seg = [];
  for (let i = 0; i < n; i++) if (on[i]) { const l = seg[seg.length - 1]; if (l && i - l[1] < 30) l[1] = i + 1; else seg.push([i, i + 1]); }
  return seg.filter(s => s[1] - s[0] >= 8).map(s => [s[0] / 100, s[1] / 100]);
}
/** turns: [speaker, samples, gap before in s (minus = talks over the last one)] */
function build(name, turns, o = {}) {
  const put = [], truth = []; let end = 0.5, total = 0;
  for (const [spk, whole, gap] of turns) {
    const w = heard(whole), x = whole.slice(Math.max(0, Math.floor((w[0][0] - 0.15) * SR)), Math.ceil((w[w.length - 1][1] + 0.15) * SR)), cut = Math.max(0, Math.floor((w[0][0] - 0.15) * SR)) / SR, h = w.map(p => [p[0] - cut, p[1] - cut]), a = h[0][0], z = h[h.length - 1][1], start = Math.max(0, end + gap), at = start - a, lvl = rms(x.subarray(Math.floor(a * SR), Math.floor(z * SR)));
    put.push([Math.max(0, Math.round(at * SR)), gain(x, 20 * Math.log10(Math.pow(10, (o.level || -24) / 20) / lvl))]);
    truth.push({ spk, start: +start.toFixed(2), end: +(at + z).toFixed(2), parts: h.map(p => [+(at + p[0]).toFixed(2), +(at + p[1]).toFixed(2)]) });
    end = Math.max(end, at + z); total = Math.max(total, end);
  }
  let y = new Float32Array(Math.ceil((total + (o.tail || 0.7)) * SR));
  for (let i = 0; i < y.length; i++) y[i] = (rnd() - 0.5) * 0.002;                                   // about -64 dB of room, never digital silence
  for (const [s, x] of put) for (let i = 0; i < x.length && s + i < y.length; i++) y[s + i] += x[i];
  if (o.bed) y = mix(y, o.bed, o.bedDb);
  save(name, y, truth, o.about);
}
function save(name, y, turns, about) {
  fs.writeFileSync(path.join(OUT, name + '.wav'), wavBytes(y)); fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ about, seconds: +(y.length / SR).toFixed(2), speakers: new Set(turns.map(t => t.spk)).size, turns }));
  console.log(name, (y.length / SR).toFixed(1) + ' s', turns.length + ' turns', about || '');
}

const EN = ['We opened the shop in the spring of nineteen eighty two, and nobody came for a week.', 'Yes.', 'I remember standing by the window with a cup of tea, waiting.', 'Right.', 'And then the baker from across the road walked in and bought three lamps.',
  'Really?', 'He said the light in his kitchen was terrible.', 'How long did you stay there?', 'Eleven years, more or less. My brother kept the books and I did everything else.', 'No.', 'It was cold in the winter, but we were happy.', 'Tell me about the day you closed.',
  'It rained. We carried the last boxes out to the van and I locked the door.', 'Okay.', 'My mother cried, and then she laughed, because the key broke.', 'What did you do next?', 'I went home and slept for two days.', 'I see.', 'Would you do it again?', 'Tomorrow, if somebody asked me.'];
const chat = (voices, order, gaps, texts = EN) => order.map((s, i) => [voices[s], say(voices[s], texts[i % texts.length]), i ? gaps[i % gaps.length] : 0]);
const AB = [...EN.keys()].map(i => i % 2 ? 1 : 0).map(i => 1 - i), G = [0.3, 0.6, 0.15, 1.2, 0.4, 0.2, 2.5, 0.5];
build('say-2-man-woman', chat(['Daniel', 'Samantha'], AB, G), { about: 'say: Daniel and Samantha, ten turns each, eight of them one or two words' });
build('say-2-women', chat(['Karen', 'Samantha'], AB, G), { about: 'say: two women, Karen and Samantha' });
build('say-2-women-b', chat(['Moira', 'Samantha'], AB, G), { about: 'say: two women, Moira and Samantha' });
build('say-2-women-c', chat(['Tessa', 'Karen'], AB, G), { about: 'say: two women, Tessa and Karen' });
build('say-2-men', chat(['Daniel', 'Rishi'], AB, G), { about: 'say: two men, Daniel and Rishi' });
build('say-2-overlap', chat(['Daniel', 'Samantha'], AB, [0.3, -0.5, 0.2, -1, 0.4, -0.3, 0.5]), { about: 'say: as the first, but often talking over each other' });
const O3 = [0, 1, 2, 0, 2, 1, 0, 2, 1, 1, 2, 0, 1, 2, 0, 1, 0, 2, 1, 0];
build('say-3', chat(['Daniel', 'Samantha', 'Moira'], O3, G), { about: 'say: three people' });
build('say-3-overlap', chat(['Rishi', 'Karen', 'Daniel'], O3, [0.3, -0.6, 0.2, -1, 0.4, 0.1]), { about: 'say: three people, often at once' });
build('say-5', chat(['Daniel', 'Samantha', 'Moira', 'Rishi', 'Karen'], [0, 1, 2, 3, 4, 0, 2, 4, 1, 3, 2, 0, 3, 1, 4, 0, 2, 1, 3, 4], G), { about: 'say: five people' });
build('say-1', chat(['Samantha'], EN.map(() => 0), G), { about: 'say: one person only' });
const music = readWav(path.join(MEDIA, 'music_92bpm.wav'));
build('say-2-music-under', chat(['Daniel', 'Samantha'], AB, G), { bed: music, bedDb: -15, about: 'say: as the first, with music 15 dB below' });
build('say-2-music-loud', chat(['Daniel', 'Samantha'], AB, G), { bed: music, bedDb: -5, about: 'say: as the first, with music 5 dB below' });

// Hebrew: macOS has one Hebrew voice (Carmit). The "man" is Carmit played lower and slower, so he is only a stand-in.
const HE = ['פתחנו את החנות באביב, ובמשך שבוע אף אחד לא נכנס.', 'כן.', 'אני זוכרת שעמדתי ליד החלון עם כוס תה וחיכיתי.', 'באמת?', 'ואז האופה ממול נכנס וקנה שלוש מנורות.', 'כמה זמן נשארתם שם?', 'אחת עשרה שנים, פחות או יותר.', 'לא.', 'היה קר בחורף, אבל היינו מאושרים.', 'ספרי לי על היום שבו סגרתם.', 'ירד גשם. לקחנו את הקופסאות האחרונות ונעלתי את הדלת.', 'בסדר.'];
const { resample } = require('../audio/wav.js'), lower = x => resample(x, SR * 0.8);   // read as if 12.8 kHz: deeper and slower
build('he-1', HE.map((t, i) => ['Carmit', say('Carmit', t), i ? G[i % 8] : 0]), { about: 'Hebrew: Carmit alone' });
build('he-2-shifted', HE.map((t, i) => i % 2 ? ['Carmit-low', lower(say('Carmit', t)), G[i % 8]] : ['Carmit', say('Carmit', t), i ? G[i % 8] : 0]), { about: 'Hebrew: Carmit and a lowered Carmit' });
build('he-en', HE.map((t, i) => i % 2 ? ['Daniel', say('Daniel', EN[i + 1]), G[i % 8]] : ['Carmit', say('Carmit', t), i ? G[i % 8] : 0]), { about: 'Carmit in Hebrew, Daniel in English' });

// CREMA-D: real people, one sentence each time ("It's eleven o'clock"), so only the voice tells them apart.
const by = {}; for (const f of fs.readdirSync(CREMA).filter(f => /\.wav$/.test(f)).sort()) (by[f.slice(0, 4)] = by[f.slice(0, 4)] || []).push(f);
const two = Object.keys(by).filter(a => by[a].length > 1), clip = (a, i) => readWav(path.join(CREMA, by[a][i % by[a].length]));
for (let k = 0; k < 6; k++) { const s = [two[k * 2], two[k * 2 + 1]]; build('crema-2-' + (k + 1), Array.from({ length: 14 }, (_, i) => [s[i % 2], clip(s[i % 2], i >> 1), i ? [0.3, 0.8, 0.1, -0.4][i % 4] : 0]), { about: 'CREMA-D actors ' + s.join(' and ') }); }
for (let k = 0; k < 6; k++) { const s = [two[k * 2], two[k * 2 + 1]], both = a => join(clip(a, 0), clip(a, 1)); build('crema-long-' + (k + 1), Array.from({ length: 10 }, (_, i) => [s[i % 2], both(s[i % 2]), i ? [0.3, 0.8, 0.1, -0.4][i % 4] : 0]), { about: 'CREMA-D actors ' + s.join(' and ') + ', two sentences a turn' }); }
for (let k = 0; k < 4; k++) { const s = [0, 1, 2].map(j => two[12 + (k * 3 + j) % (two.length - 12)]); build('crema-3-' + (k + 1), Array.from({ length: 18 }, (_, i) => [s[(i + (i > 8 ? 1 : 0)) % 3], clip(s[(i + (i > 8 ? 1 : 0)) % 3], i), i ? [0.3, 0.8, 0.1, -0.4][i % 4] : 0]), { about: 'CREMA-D actors ' + s.join(', ') }); }

// Nobody speaking.
const noise = Float32Array.from({ length: 60 * SR }, () => (rnd() - 0.5) * 0.01);
save('none-digital-silence', silence(60), [], 'digital silence'); save('none-room-noise', noise, [], 'soft hiss'); save('none-music', readWav(path.join(MEDIA, 'music_120bpm.wav')), [], 'music only');
save('concert', readWav(path.join(MEDIA, 'concert_set.wav')), [], 'made songs and applause; its "talk" is speech-like noise, so nobody speaks');

// Half an hour: four people, 3 min of music from about 10 min and a silent minute from about 20 min.
{ const v = ['Daniel', 'Samantha', 'Rishi', 'Moira'], parts = [], truth = []; let at = 0, block = 0, last = -1;
  while (at < 1800) {
    const turns = []; let t = 0; while (t < 118) { let s; do s = Math.floor(rnd() * 4); while (s === last); last = s; const x = say(v[s], pick(EN)); turns.push([v[s], x, turns.length ? (rnd() < 0.1 ? -0.5 : 0.1 + rnd() * 1.4) : 0]); t += x.length / SR + 0.6; }
    build('tmp', turns); const x = readWav(path.join(OUT, 'tmp.wav')), j = JSON.parse(fs.readFileSync(path.join(OUT, 'tmp.json')));
    for (const q of j.turns) truth.push({ spk: q.spk, start: q.start + at, end: q.end + at, parts: q.parts.map(p => p.map(z => +(z + at).toFixed(2))) }); parts.push(x); at += x.length / SR; block++;
    const add = block === 5 ? join(music, music, music).subarray(0, 180 * SR) : block === 9 ? silence(60) : null; if (add) { parts.push(gain(Float32Array.from(add), -6)); at += add.length / SR; }
  }
  fs.unlinkSync(path.join(OUT, 'tmp.wav')); fs.unlinkSync(path.join(OUT, 'tmp.json')); save('long-30min', join(...parts), truth, 'say: four people for half an hour, with 3 min of music and a silent minute'); }
