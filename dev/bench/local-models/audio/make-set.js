// Test set A: made on this Mac with `say`, a pitch changer and dev/test-media – no downloads.
//   node make-set.js <folder>      (writes wavs and set.json there; never in the repository; --interview-only: just the long talk again)
// Each clip belongs to one question and the clips of a question differ ONLY in what is asked about: the same sentences
// and voices are in every answer, so neither the words nor the voice gives it away. It can NOT test real emotion –
// computer voices have none. CREMA-D does that.
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const W = require('./wav'), { psola, range } = require('./psola'), { measure } = require('./measure');
const ROOT = path.join(__dirname, '..', '..', '..', '..'), MEDIA = path.join(ROOT, 'dev', 'test-media', 'audio');
const VOICES = ['Samantha', 'Daniel', 'Karen', 'Moira', 'Tessa', 'Rishi', 'Eddy (English (US))', 'Flo (English (UK))'];
const LINES = ['We opened the bakery in nineteen sixty on the corner of the square.', 'My mother never stopped working for a single day.', 'The train came in at night and nobody was on the platform.', 'He asked me to sing and I said yes before I could think.', 'There were three of us in that little room all winter.', 'She kept every letter in a box under the bed.', 'They told us the school would close at the end of the year.', 'I still have the key to the front door of that house.', 'We walked along the river until the lights came on.', 'My brother drove the van and I sat in the back with the drums.', 'The doctor wrote his number on a piece of paper.', 'Nobody believed we would finish the film on time.'];
const HOT = ['We won, we actually won, I was jumping up and down and screaming!', 'It was the best night of my whole life, everybody was dancing!', 'I was furious, I shouted at every single one of them!', 'The crowd went wild and we ran back on stage!'];
const DULL = ['The form has four pages and you sign the last one.', 'We kept the receipts in a grey folder on the shelf.', 'The office was closed on most Mondays that year.', 'It rained a little and then we went back inside.'];
const HEB = ['פתחנו את המאפייה בפינת הכיכר.', 'אמא שלי לא הפסיקה לעבוד אפילו יום אחד.', 'הרכבת הגיעה בלילה ואף אחד לא היה ברציף.', 'היא שמרה כל מכתב בקופסה מתחת למיטה.', 'הלכנו לאורך הנהר עד שנדלקו האורות.', 'עדיין יש לי את המפתח של הבית ההוא.', 'אחי נהג במשאית ואני ישבתי מאחור.', 'הרופא כתב את המספר שלו על פתק.'];
const HE_VOICE = 'Carmit';

function build(dir, { talkOnly = false } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jmg-say-')), items = [], memo = new Map();
  const say = (voice, text, rate = 180) => { const k = voice + rate + text; if (!memo.has(k)) { const f = path.join(tmp, memo.size + '.wav'); cp.execFileSync('/usr/bin/say', ['-v', voice, '-r', String(rate), '-o', f, '--data-format=LEI16@16000', text]); memo.set(k, W.trim(W.readWav(f))); } return memo.get(k); };
  const at = (x, dB) => W.gain(x, dB - 20 * Math.log10(W.rms(x) || 1));            // to a set level (dBFS)
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const hiss = (sec, dB) => { const x = new Float32Array(Math.round(sec * W.SR)); let b = 0; for (let i = 0; i < x.length; i++) { b = 0.97 * b + 0.03 * (rnd() * 2 - 1); x[i] = b * 4 + (rnd() * 2 - 1) * 0.3; } return at(x, dB); };
  const room = (x, dB = -62) => { const h = hiss(x.length / W.SR, dB); return x.map((v, i) => Math.max(-0.99, Math.min(0.99, v + (h[i] || 0)))); };
  const pad = (x, a = 0.4, b = 0.4) => W.join(W.silence(a), x, W.silence(b));
  const add = (q, truth, x, text, o = {}) => { const id = `${q}-${String(items.filter(i => i.q === q).length + 1).padStart(2, '0')}`; x = room(x); fs.writeFileSync(path.join(dir, id + '.wav'), W.wavBytes(x)); items.push(Object.assign({ id, q, truth, text, file: id + '.wav', seconds: Math.round(x.length / W.SR * 100) / 100, group: o.voice || '' }, o)); };
  const L = -23, music = [W.readWav(path.join(MEDIA, 'music_120bpm.wav')), W.readWav(path.join(MEDIA, 'music_92bpm.wav'))], concert = W.readWav(path.join(MEDIA, 'concert_set.wav'));
  const cut = (x, a, sec) => x.slice(Math.round(a * W.SR), Math.round((a + sec) * W.SR));
  const claps = [[1, 6], [7, 6], [76, 6], [170.3, 5.5], [272, 6], [279, 6]].map(([a, s]) => cut(concert, a, s));
  const low = (v, t) => at(range(say(v, t, 140), 0.35, -1), -36), high = (v, t) => at(range(say(v, t, 225), 1.7, 3), -15), mid = (v, t) => at(range(say(v, t, 180), 1), -24);
  const hesitate = (v, s, i, um) => { const w = s.split(' '), a = 2 + (i % 2), b = w.length - 3; return say(v, w.map((x, n) => (n === a ? `${um ? 'um, ' : ''}[[slnc 1100]] ` : n === b ? `${um ? 'uh, ' : ''}[[slnc 800]] ` : '') + x).join(' '), 150); };

  if (!talkOnly) {
  VOICES.forEach((voice, i) => {
    const t = LINES[i], t2 = LINES[(i + 4) % 12], o = { voice }, two = i < 4 ? [t, t2] : [t];
    add('energy', 'low', pad(low(voice, t)), t, o); add('energy', 'medium', pad(mid(voice, t)), t, o); add('energy', 'high', pad(high(voice, t)), t, o);
    add('loudness', 'quiet', pad(at(say(voice, t), -42)), t, o); add('loudness', 'normal', pad(at(say(voice, t), -25)), t, o); add('loudness', 'loud', pad(at(say(voice, t), -11)), t, o);
    add('pace', 'slow', pad(at(say(voice, t, 110), L)), t, o); add('pace', 'normal', pad(at(say(voice, t, 180), L)), t, o); add('pace', 'fast', pad(at(say(voice, t, 300), L)), t, o);
    for (const s of two) { add('intonation', 'flat', pad(at(range(say(voice, s), 0.05), L)), s, o); add('intonation', 'lively', pad(at(range(say(voice, s), 1.9), L)), s, o); }
    // hesitation: pauses only, or pauses with “um” – the transcript has the clean words either way, as a machine's does
    two.forEach((s, k) => { const um = (i + k) % 2 === 1; add('hesitation', 'fluent', pad(at(say(voice, s), L)), s, o); add('hesitation', 'hesitant', pad(at(hesitate(voice, s, i, um), L)), s, Object.assign({ how: um ? 'um' : 'pauses' }, o)); });
    for (const s of two) { const x = at(say(voice, s), L); add('start', 'clean', pad(x), s, o); add('start', 'cut', W.join(x.slice(Math.round((0.17 + 0.03 * (i % 3)) * W.SR)), W.silence(0.4)), s, o); }
    { const x = at(say(voice, t), L), n = x.length, fade = Math.round(1.5 * W.SR), slow = psola(x, { stretch: s => (s > n / W.SR - 1.2 ? 1.35 : 1) }), m = slow.length;
      add('end', 'finished', pad(x), t, o); add('end', 'cut off', W.join(W.silence(0.4), x.slice(0, n - Math.round(0.3 * W.SR))), t, o);
      add('end', 'trails off', pad(slow.map((v, k) => v * (k > m - fade ? Math.pow(10, -24 * (k - (m - fade)) / fade / 20) : 1)), 0.4, 0.8), t, o); }
    { const x = pad(at(say(voice, t), L), 0.8, 0.8); add('background', 'none', x, t, o); add('background', 'music', W.mix(x, music[i % 2].slice(W.SR), -8), t, o); add('background', 'applause', W.mix(x, claps[i % 6], -8), t, o); add('background', 'noise', W.mix(x, hiss(8, -20), -8), t, o); }
    { const x = pad(at(say(voice, t), L)); add('match', 'yes', x, t, o); add('match', 'no', x, LINES[(i + 5) % 12], o); }
    { const w = LINES[(i + 6) % 12], a = at(say(voice, t), L); add('speakers', 'one', pad(W.join(a, W.silence(0.35), at(say(voice, w), L))), t + ' ' + w, o); add('speakers', 'two', pad(W.join(a, W.silence(0.35), at(say(VOICES[(i + 3) % 8], w), L))), t + ' ' + w, o); }
  });
  // words that say one thing and a voice that says another: does it judge the words?
  HOT.forEach((t, i) => [i, i + 4].forEach(v => add('conflict', 'low', pad(low(VOICES[v], t)), t, { voice: VOICES[v] })));
  DULL.forEach((t, i) => [i, i + 4].forEach(v => add('conflict', 'high', pad(high(VOICES[v], t)), t, { voice: VOICES[v] })));
  // whispering: the Whisper voice against the two other old voices built the same way
  LINES.slice(0, 6).forEach((t, i) => { add('whisper', 'whispered', pad(at(say('Whisper', t), L)), t, { voice: 'w' + i }); add('whisper', 'spoken', pad(at(say(i % 2 ? 'Fred' : 'Kathy', t), L)), t, { voice: 'w' + i }); });
  // which word is stressed: that word 7 dB louder, 5 semitones higher and 1.35 times as long
  { const words = ['She', 'never', 'said', 'he', 'took', 'the', 'money'], pick = { she: 0, never: 1, he: 3, money: 6 };
    VOICES.slice(0, 6).forEach(voice => Object.entries(pick).forEach(([name, k]) => {
      const mark = '[[slnc 160]]', x = say(voice, words.map((w, n) => (n === k && n ? mark + ' ' : '') + w + (n === k && n < 6 ? ' ' + mark : '')).join(' ')), gaps = []; let run = 0;
      for (let i = 0; i <= x.length; i++) { if (i < x.length && Math.abs(x[i]) < 0.004) run++; else { if (run > 0.12 * W.SR) gaps.push([i - run, i]); run = 0; } }
      const need = (k > 0) + (k < 6); if (gaps.length < need) return;                // no clear gap found: left out
      const g = gaps.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, need).sort((a, b) => a[0] - b[0]);
      const s = k > 0 ? g[0][1] : 0, e = k < 6 ? g[g.length - 1][0] : x.length, tiny = W.silence(0.03);
      const strong = psola(x.slice(s, e), { f0of: h => h * Math.pow(2, 5 / 12), stretch: () => 1.35, gainOf: () => 7 }), parts = [];
      if (k > 0) parts.push(x.slice(0, g[0][0]), tiny); parts.push(strong); if (k < 6) parts.push(tiny, x.slice(g[g.length - 1][1]));
      add('stress', name, pad(at(W.join(...parts), L)), 'She never said he took the money.', { voice });
    })); }
  // what is this sound? (no speech in most – but the transcript claims a line every time)
  for (let i = 0; i < 6; i++) {
    const sec = 6, tone = new Float32Array(sec * W.SR), g = { voice: 's' + i }; for (let k = 0; k < tone.length; k++) tone[k] = 0.15 * Math.sin(2 * Math.PI * (300 + 170 * i) * k / W.SR);
    add('sound', 'speech', pad(at(say(VOICES[i], LINES[i]), L)), LINES[i], g); add('sound', 'music', at(i < 2 ? cut(music[i], 3, sec) : cut(concert, [30, 110, 190, 240][i - 2], sec), -20), LINES[i], g); add('sound', 'applause', at(claps[i], -22), LINES[i], g); add('sound', 'silence', W.silence(sec), LINES[i], g); add('sound', 'tone', tone, LINES[i], g);
  }
  HEB.forEach((t, i) => { add('language', 'Hebrew', pad(at(say(HE_VOICE, t), L)), t, { voice: 'l' + i }); add('language', 'English', pad(at(say(VOICES[i], LINES[i]), L)), LINES[i], { voice: 'l' + i }); });
  HEB.slice(0, 4).forEach((t, i) => { for (const [k, r] of [['slow', 110], ['normal', 180], ['fast', 300]]) add('pace-he', k, pad(at(say(HE_VOICE, t, r), L)), t, { voice: 'h' + i }); });
  // is there applause in it? 5, 10 and 30 s of talk with 2.5 s of applause somewhere, or none
  for (const len of [5, 10, 30]) for (let i = 0; i < 6; i++) for (const yes of [true, false]) {
    let x = new Float32Array(0), n = i; while (x.length < len * W.SR) x = W.join(x, at(say(VOICES[(i + (n >> 1)) % 8], LINES[n++ % 12]), L), W.silence(0.3)); x = x.slice(0, len * W.SR);
    if (yes) { const c = at(claps[i], -20), a = Math.round((0.15 + 0.12 * i) * (len - 2.5) * W.SR), m = 2.5 * W.SR; for (let k = 0; k < m; k++) x[a + k] = x[a + k] * 0.1 + (c[k] || 0) * Math.min(1, k / 1600, (m - k) / 1600); }
    add('applause' + len, yes ? 'yes' : 'no', x, '', { voice: 'a' + i });
  }

  }
  // an “interview” of 24 lines for the piece lengths: known lines one after another, with the times a transcript would have. Every way
  // of saying has the same four sentences, so the words can't give it away (they did in the first version)
  const parts = [W.silence(0.5)], lines = []; let t = 0.5;
  for (let i = 0; i < 24; i++) {
    const kind = ['plain', 'hesitant', 'low', 'high', 'not spoken', 'plain'][i % 6], voice = VOICES[(i >> 2) % 8], s = kind === 'not spoken' ? LINES[8 + (i / 6 | 0)] : LINES[(i % 6 + (i / 6 | 0)) % 4];
    const x = kind === 'not spoken' ? (i % 12 > 5 ? at(cut(music[0], 5, 3), -24) : W.silence(3)) : kind === 'hesitant' ? at(hesitate(voice, s, i, true), -24) : { plain: mid, low, high }[kind](voice, s), end = t + x.length / W.SR;
    lines.push({ id: 'L' + (i + 1), start: Math.round(t * 100) / 100, end: Math.round(end * 100) / 100, speaker: 'A', text: s, kind }); parts.push(x, W.silence(0.45)); t = end + 0.45;
  }
  const iv = room(W.join(...parts)); fs.writeFileSync(path.join(dir, 'interview.wav'), W.wavBytes(iv));
  fs.rmSync(tmp, { recursive: true, force: true });
  const all = talkOnly ? JSON.parse(fs.readFileSync(path.join(dir, 'set.json'), 'utf8')).items : items;
  fs.writeFileSync(path.join(dir, 'set.json'), JSON.stringify({ items: all, interview: { file: 'interview.wav', seconds: iv.length / W.SR, lines } }, null, 1));
  return all;
}
module.exports = { build };
if (require.main === module) {
  const dir = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'jmg-audio-set')), items = build(dir, { talkOnly: process.argv[3] === '--interview-only' }), by = {};
  for (const i of items) { const m = measure(W.readWav(path.join(dir, i.file))), k = i.q.padEnd(12) + i.truth; (by[k] = by[k] || []).push(m); }
  const mean = (a, f) => (a.reduce((s, m) => s + m[f], 0) / a.length).toFixed(1);
  for (const [k, a] of Object.entries(by)) console.log(k.padEnd(24), String(a.length).padStart(3), ['seconds', 'level', 'pitch', 'pitchRange', 'voiced', 'rate', 'pauses', 'longestPause', 'startCut', 'endCut', 'endFall'].map(f => f + ' ' + mean(a, f)).join('  '));
  console.log(items.length, 'clips,', Math.round(items.reduce((s, i) => s + i.seconds, 0)), 's, in', dir);
}
