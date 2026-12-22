/* JMG Ultra Studio – US.deliveryNotes: what can truthfully be said on this computer about how an interview line is said.

   Two kinds of note, always told apart, and never a number for how good a line is:
     measured   – worked out from the sound itself, no model: louder or quieter, a higher or lower voice, faster or
                  slower than THIS speaker usually is in THIS recording; a long pause; a late start; no quiet to cut in before or after
                  it. Only what stands out.
     a guess    – set questions to the quick-checks model (US.models.decide) about the line's own sound, a few seconds
                  at a time and never with its words: hesitant, laughing.
   Why no score: on 22 Dec 2026 a small model on this computer gave nearly every line the same 1–5 whatever the voice did.

   Pure pieces and one question-asker; js/core/delivery.js decides when, keeps the results and shows them. */
(function () {
  'use strict';
  const US = window.US;

  /* =================== measured: no model =================== */
  /* All the limits, in one place. “Usual” is the middle value of the speaker's own lines in the recording; a line stands
     out when it is at least `least` away from it AND `times` as far as that speaker's lines usually are. */
  const FACTS = {
    v: 1,               // bump when a limit or a way of measuring changes: lines are measured again
    lines: 6,           // a speaker needs this many measurable lines before anything is “usual”
    secs: 1.2,          // seconds of sound a line needs to be compared
    times: 2.5,
    loud: 4,            // dB
    pitch: 3,           // semitones
    pace: 0.3,          // of the usual pace (as a ratio: 30% faster, or slower by the same)
    letters: 15,        // fewer letters than this say nothing about pace
    pause: 1.2,         // seconds of quiet between two words of one line
    late: 1,            // seconds of quiet after the line's own start
    gap: 0.1, near: 0.25,   // a clean place to cut: this many seconds of quiet, this near the line's start or end
    voiced: 0.25        // the part of the louder half of a line's sound that must have a voice's pitch; less is noise, a hiss or whispering
  };
  const HOP = 0.02;
  const WORDS = {
    loud: 'louder than usual', quiet: 'quieter than usual', high: 'higher voice than usual', low: 'lower voice than usual',
    fast: 'faster than usual', slow: 'slower than usual', pause: 'long pause', late: 'starts late',
    runsIn: 'no gap before it', runsOut: 'no gap after it'
  };
  const median = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
  const r1 = x => Math.round(x * 10) / 10;

  /** The sound's level every 20 ms, in dB, and the level under which it counts as quiet. */
  function levels(data, sr) {
    const hop = Math.max(1, Math.round(sr * HOP)), n = Math.floor(data.length / hop), db = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop, e = k + hop; k < e; k++) s += data[k] * data[k]; db[i] = s > 0 ? Math.max(-100, 10 * Math.log10(s / hop)) : -100; }
    const st = US.dsp.levelStats(db);
    return { db, thr: Math.max(-60, Math.min(st.auto, st.speech - 20)), dead: st.speech < -60 };
  }
  /** The pitch of a voice at a moment (Hz), or 0 when there is none there (noise, a consonant). */
  function pitchAt(data, sr, at) {
    const step = Math.max(1, Math.round(sr / 8000)), rate = sr / step, n = Math.round(rate * 0.04), lo = Math.floor(rate / 400), hi = Math.ceil(rate / 65);
    const from = Math.floor(at * sr), x = new Float32Array(n + hi + 1);
    if (from < 0 || from + (n + hi + 1) * step >= data.length) return 0;
    let mean = 0;
    for (let i = 0; i < x.length; i++) { let s = 0; for (let k = 0; k < step; k++) s += data[from + i * step + k]; x[i] = s / step; mean += x[i]; }
    mean /= x.length; for (let i = 0; i < x.length; i++) x[i] -= mean;
    const c = new Float32Array(hi + 2);
    let e0 = 0; for (let i = 0; i < n; i++) e0 += x[i] * x[i];
    if (!(e0 > 0)) return 0;
    let e1 = 0; for (let i = lo - 1; i < lo - 1 + n; i++) e1 += x[i] * x[i];
    let top = 0;
    for (let L = lo - 1; L <= hi; L++) {
      let s = 0; for (let i = 0; i < n; i++) s += x[i] * x[i + L];
      c[L] = e1 > 0 ? s / Math.sqrt(e0 * e1) : 0;
      if (L >= lo && c[L] > top) top = c[L];
      if (L + n < x.length) e1 += x[L + n] * x[L + n] - x[L] * x[L];
    }
    if (top < 0.6) return 0;
    // the first peak nearly as high as the highest: a later one is the same voice counted an octave down
    for (let L = lo; L < hi; L++) if (c[L] >= 0.88 * top && c[L] >= c[L - 1] && c[L] >= c[L + 1]) return rate / L;
    return 0;
  }
  /** One line's own numbers: {silent} or {db, hz, pace, pause, late, voice, secs} (null = can't be told). */
  function lineNumbers(data, sr, L, line) {
    const a = Math.max(0, Math.floor(line.start / HOP)), b = Math.min(L.db.length, Math.ceil(line.end / HOP)), on = [];
    for (let i = a; i < b; i++) if (L.db[i] >= L.thr) on.push(i);
    if (L.dead || on.length < Math.max(5, 0.08 * (b - a))) return { silent: true };
    // a click or a breath of under 60 ms on its own isn't the voice starting, stopping or breaking a pause
    const runs = []; for (const i of on) { const r = runs[runs.length - 1]; if (r && i - r[1] <= 3) r[1] = i; else runs.push([i, i]); }
    const voice = runs.filter(r => r[1] - r[0] >= 3); if (!voice.length) return { silent: true };
    let pause = 0, quiet = 0;
    for (let i = 1; i < voice.length; i++) { const g = (voice[i][0] - voice[i - 1][1] - 1) * HOP; pause = Math.max(pause, g); if (g > 0.3) quiet += g; }
    const first = voice[0][0], last = voice[voice.length - 1][1], secs = (last - first + 1) * HOP - quiet;
    let p = 0; for (const i of on) p += Math.pow(10, L.db[i] / 10);
    // the louder half (a voice is in the vowels; the rest can be the room), at most 60 looks a line, spread over it
    const mid = median(on.map(i => L.db[i])), loud = on.filter(i => L.db[i] >= mid), looks = loud.length > 60 ? Array.from({ length: 60 }, (_, k) => loud[Math.floor(k * loud.length / 60)]) : loud, hz = looks.map(i => pitchAt(data, sr, i * HOP)).filter(Boolean);
    const isVoice = hz.length >= FACTS.voiced * looks.length;
    const text = String(line.text || ''), letters = (text.match(/\p{L}/gu) || []).length;
    return { silent: false, voice: isVoice, secs, db: 10 * Math.log10(p / on.length), hz: isVoice && hz.length >= 8 ? median(hz) : null,
      pace: letters >= FACTS.letters && !/\d/.test(text) && secs >= FACTS.secs ? letters / secs : null,   // “1960” is said longer than it is written
      pause, late: (first - a) * HOP };
  }
  /** Is there sound right through from one moment to another – no quiet in or near it to cut in? (Not at the very start or end of the recording.) */
  function through(L, from, to = from) {
    const n = Math.round(FACTS.near / HOP), a = Math.round(from / HOP) - n, b = Math.round(to / HOP) + n, need = Math.round(FACTS.gap / HOP);
    if (a < 0 || b >= L.db.length) return false;
    for (let k = a, run = 0; k <= b; k++) { run = L.db[k] < L.thr ? run + 1 : 0; if (run >= need) return false; }
    return true;
  }
  const NOBODY = /^(|-|unknown|unknown speaker|speaker|\?+)$/i;   // a line nobody is named for: it could be anyone's voice
  /**
   * What stands out in each line's sound, against the same speaker's other lines in this recording. Works with no model.
   * lines: [{id, start, end, speaker, text}] -> {lineId: {say: [[kind, how much]], silent?, voice?: false}} – kinds as in
   * WORDS; an empty `say` = measured, and nothing stands out. A line outside the sound isn't in it.
   */
  async function measure(data, sr, lines, { check = null } = {}) {
    const L = levels(data, sr), out = {}, by = new Map();
    let t = Date.now();
    for (const l of lines || []) {
      if (!l || !l.id || !(+l.end > +l.start) || +l.start * sr >= data.length) continue;
      const n = lineNumbers(data, sr, L, l), say = [];
      if (n.silent) { out[l.id] = { say, silent: true }; continue; }
      out[l.id] = { say };
      if (!n.voice) { out[l.id].voice = false; continue; }   // sound, but not plainly a voice: nothing is said about it
      if (n.pause >= FACTS.pause) say.push(['pause', r1(n.pause)]);
      if (n.late >= FACTS.late) say.push(['late', r1(n.late)]);
      const who = String(l.speaker || '').trim();
      if (!NOBODY.test(who) && n.secs >= FACTS.secs) { if (!by.has(who)) by.set(who, []); by.get(who).push([l.id, n]); }
      if (Date.now() - t > 40) { await new Promise(r => setTimeout(r, 0)); if (check) check(); t = Date.now(); }   // the panel stays usable
    }
    for (const list of by.values()) {
      const compare = (value, least, up, down, shown) => {
        const v = list.map(([id, n]) => [id, value(n)]).filter(x => x[1] != null && isFinite(x[1]));
        if (v.length < FACTS.lines) return;
        const mid = median(v.map(x => x[1])), far = Math.max(least, FACTS.times * 1.4826 * median(v.map(x => Math.abs(x[1] - mid))));
        for (const [id, x] of v) if (Math.abs(x - mid) >= far) out[id].say.push([x > mid ? up : down, r1(shown(x - mid))]);
      };
      compare(n => n.db, FACTS.loud, 'loud', 'quiet', d => Math.abs(d));
      compare(n => (n.hz ? 12 * Math.log2(n.hz) : null), FACTS.pitch, 'high', 'low', d => Math.abs(d));
      compare(n => (n.pace ? Math.log(n.pace) : null), Math.log(1 + FACTS.pace), 'fast', 'slow', d => Math.exp(Math.abs(d)));
    }
    // last, as they are about cutting the line rather than the voice
    const ls = (lines || []).filter(l => l && out[l.id]).sort((x, y) => x.start - y.start);
    ls.forEach((l, i) => {
      const o = out[l.id], before = ls[i - 1], after = ls[i + 1]; if (o.silent || o.voice === false) return;
      if (through(L, before ? Math.min(+before.end, +l.start) : +l.start, +l.start)) o.say.push(['runsIn', 0]);
      if (through(L, +l.end, after ? Math.max(+after.start, +l.end) : +l.end)) o.say.push(['runsOut', 0]);
    });
    return out;
  }
  // where a line can be cut is about the edit, not about how it is said – and where speech runs on, most lines have it
  const CUTS = ['runsIn', 'runsOut'];
  /** The measured notes in plain words; cuts: also “no gap before it”, “no gap after it”. */
  const said = (say, { cuts = false } = {}) => (say || []).filter(x => cuts || !CUTS.includes(x[0])).map(x => WORDS[x[0]]).filter(Boolean);
  /** Only what needs no comparison with the speaker's other lines. */
  const alone = say => (say || []).filter(x => ['pause', 'late'].concat(CUTS).includes(x[0]));
  /** The same with how much, for a tooltip: “quieter than usual (6 dB)”. */
  const UNIT = { loud: 'dB', quiet: 'dB', high: 'semitones', low: 'semitones', pause: 's', late: 's' };
  const saidMuch = say => (say || []).filter(x => WORDS[x[0]]).map(x => WORDS[x[0]] + (!x[1] ? '' : ` (${UNIT[x[0]] ? `${x[1]} ${UNIT[x[0]]}` : `${x[1]} times`})`));

  /* =================== a model's guess: set questions about the line's own sound =================== */
  /* Set on 22 Dec 2026 with d1-Omni 2B, on pieces of up to 5 s: plain computer speech (`say`, a dozen voices, and the made-up
     test interview), 64 flat readings of sad and funny sentences, 60 acted sentences (CREMA-D), 20 everyday sounds (ESC-50),
     laughs put after and under speech, and 24 hesitating sentences made here. What `least` then does:
       hesitant   made to hesitate 0.41–0.89, everything else at most 0.67 -> finds 13 of 24, none wrongly
       laughing   asked on the sound played BACKWARDS (below): laughs alone up to 0.84, just after speech up to 0.76;
                  speech of every kind under 0.3 -> finds 4 of 5 and 12 of 20, none wrongly; hardly ever a laugh under speech
     Why backwards: this model listens to the words. Read flatly by a computer voice, 34 of 40 sad sentences were “close to
     tears” and 12 of 24 funny ones were “laughing”. Backwards there are no words left, and a laugh is still a laugh.
     Asked and left out, because no limit made them true:
       close to tears           backwards, acted sadness did no better than acted fear, and forwards it judges the words
       a clean start, a clean end   a line cut in the middle of a word got no more than one cut right at its words;
                  whether there is quiet to cut in is measured instead
     Then through this code, on 324 lines (192 of them new to it): no guess on any of the 300 without a hesitation or a
     laugh; 8 of 8 hesitating lines and 13 of 16 laughs at the end of a line found.
     A guess can still miss and be wrong, and is shown as “perhaps”. No real interview has been tried, nor real laughter
     within real speech. */
  const GUESS = {
    v: 1,            // bump when a question or a limit changes: lines are asked about again
    piece: 5,        // seconds at a time (longer pieces lose what little a small model hears)
    most: 8,         // pieces of one line at most, spread over it
    quiet: -55,      // dB: a piece below this isn't asked about
    asks: {
      hesitant: { word: 'hesitant', least: 0.7, q: { type: 'noul', instructions: 'Does the speaker hesitate: long pauses in the middle of the sentence, or “um” and “uh”?' } },
      laughing: { word: 'laughing', least: 0.4, backwards: true, answer: 'laughter', q: { type: 'choice', instructions: 'What can be heard besides plain talking?', criteria: { talk: 'a person talking', laughter: 'people laughing', crying: 'someone crying or sobbing', cough: 'coughing or clearing the throat', breath: 'breathing or sighing', music: 'music, instruments playing', silence: 'silence' } } }
    }
  };
  const loudness = d => { let t = 0; for (let i = 0; i < d.length; i++) t += d[i] * d[i]; return 10 * Math.log10(t / Math.max(1, d.length) + 1e-12); };
  /** How sure an answer is of what was asked (0–1) – 0 when it is one of a list and something else is likelier. */
  function sureness(ask, answer) {
    if (!answer) return 0;
    if (!ask.answer) return +answer.noul || 0;
    const p = answer.probabilities || {}, x = +p[ask.answer] || 0;
    return Object.keys(p).every(k => p[k] <= x) ? x : 0;
  }
  /** A line's sound in pieces of at most GUESS.piece seconds: [[from, to]…] in seconds, the last one ending with the line. */
  function piecesOf(line, duration) {
    const from = Math.max(0, line.start), to = Math.min(duration, line.end), n = Math.max(1, Math.ceil((to - from) / GUESS.piece - 0.02)), len = (to - from) / n;
    const all = Array.from({ length: n }, (_, i) => [from + i * len, from + (i + 1) * len]);
    return n <= GUESS.most ? all : Array.from({ length: GUESS.most }, (_, i) => all[Math.round(i * (n - 1) / (GUESS.most - 1))]);
  }
  /**
   * What the model guesses about one line. Its words are never sent, only its sound. ask(question, wavBase64) -> an answer
   * of US.models.decide. -> [[kind, how sure]] – only guesses it is sure enough of; [] = none.
   */
  async function guess(data, sr, line, ask) {
    const best = {}, ps = piecesOf(line, data.length / sr);
    for (let i = 0; i < ps.length; i++) {
      const d = data.subarray(Math.floor(ps[i][0] * sr), Math.floor(ps[i][1] * sr));
      if (d.length < sr * 0.8 || loudness(d) < GUESS.quiet) continue;
      const wav = {}, wavOf = back => wav[back] || (wav[back] = US.audio.wavBytes(back ? Float32Array.from(d).reverse() : d, sr).toString('base64'));
      for (const [k, a] of Object.entries(GUESS.asks)) {
        if (best[k] >= a.least) continue;   // said once is enough
        best[k] = Math.max(best[k] || 0, sureness(a, await ask(a.q, wavOf(!!a.backwards))));
      }
    }
    return Object.entries(GUESS.asks).filter(([k, a]) => best[k] >= a.least).map(([k]) => [k, Math.round(best[k] * 100) / 100]);
  }
  /** Is the model to be believed? Near-silence, a tone and a hum must give no guess. -> '' or what it claimed to hear */
  async function check(sr, ask) {
    const n = sr * GUESS.piece, bad = [];
    for (const [what, f] of [['near-silence', i => (((i * 1103515245 + 12345) >>> 8) % 1000 / 1000 - 0.5) * 0.02], ['a tone', i => 0.2 * Math.sin(2 * Math.PI * 440 * i / sr)], ['a hum', i => 0.2 * Math.sin(2 * Math.PI * 50 * i / sr)]]) {
      const got = await guess(Float32Array.from({ length: n }, (_, i) => f(i)), sr, { start: 0, end: GUESS.piece }, ask);
      if (got.length) bad.push(`${what}: ${guessed(got).join(', ')}`);
    }
    return bad.join('; ');
  }
  /** The guesses in plain words. */
  const guessed = say => (say || []).map(x => GUESS.asks[x[0]] && GUESS.asks[x[0]].word).filter(Boolean);

  US.deliveryNotes = { FACTS, WORDS, measure, said, saidMuch, alone, GUESS, guess, guessed, check, _pure: { sureness, piecesOf, levels, pitchAt, lineNumbers, through } };
})();
