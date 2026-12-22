/* JMG Ultra Studio – US.speakers: who is speaking when, heard by a small model on this computer (Settings › Vision &
   listening models › Who is speaking; use `speakers` in the catalogue). Story's “Tell the voices apart” uses it when it
   is here and chosen, and its own built-in way otherwise.

   The model runs in a small program of its own (NeMo-Speech.cpp – the helper can't run it): started hidden, at low
   priority and with a time limit for one piece of sound, and gone when that is done. The sound comes through US.audio
   like everywhere else and is written to a WAV in the temporary folder, deleted whatever happens. Nothing leaves this
   computer; What was sent to AI gets a line for each file all the same.

   What it heard is kept per media file (cache kind 'speakers'). Pure pieces first (unit-tested), then running it. */
(function () {
  'use strict';
  const US = window.US;
  const fs = require('fs'), path = require('path');
  const VERSION = 2;       // bump when what is kept for a file changes (it is listened to again)
  const SR = 16000;
  /* Measured 22 Dec 2026 (0.3.1, --preset v3-offline): every turn is reported this much too long at each end. Taking it
     off here is right for the whole file; the program's own --pad-onset 0 --pad-offset 0 is not (it wears off). */
  const LEAD = 0.24, TAIL = 0.09;
  /* The model expects a room round the voices. Where the sound between them is digitally silent (noise-gated or cut
     sound, made voices) it misses people or takes two for one, and which ones changes when the same sound starts a few
     hundredths of a second later – as it does between Premiere's render and Resolve's own reading of an AAC file (15 of
     16 lines right in one, 8 in the other). So a soft hiss is laid under everything it hears. Measured 22 Dec 2026, clean
     `say` chats, 240 lines: 191 right without, 228 with (a much softer one, -70 dB, makes it worse); recordings with a
     room of their own come out the same. The hiss is the same every time, so the same sound gives the same answer. */
  const HISS = 10 ** (-57 / 20) * Math.sqrt(3);   // the largest step of an even spread that is -57 dB on average
  /* The program's memory grows by about 20 MB a minute (1.4 GB for an hour), so a longer file is heard in parts. Each
     later part goes over the last minutes again, and ends with a few seconds of everyone heard so far: that is how the
     same person is known in every part. (At the end, not the start: the model needs a minute or two to tell people
     apart, and takes short samples it hears first for one person. For the same reason the part before is believed for
     most of the minutes heard twice.) */
  const PARTS = { whole: 62 * 60, part: 50 * 60, overlap: 5 * 60, sample: 20, gap: 1 };

  /* =================== pure pieces =================== */
  const bad = detail => new US.UserError('AI_FAILED', { title: 'The model that hears who is speaking gave an answer that can’t be used.', action: 'Try again. If it keeps happening, choose Built-in under Who is speaking (Settings › Vision & listening models).', detail });
  /** The program's JSON -> turns [{start, end, who}] in seconds, its lead-in and tail taken off, in time order. seconds: how long the sound is. */
  function parse(text, seconds = Infinity) {
    let j; try { j = JSON.parse(text); } catch (e) { throw bad('not JSON: ' + String(text).slice(0, 300)); }
    if (!j || !Array.isArray(j.segments)) throw bad('no segments: ' + String(text).slice(0, 300));
    return j.segments.map(s => {
      if (!s || !isFinite(s.start) || !isFinite(s.end) || typeof s.start !== 'number' || typeof s.end !== 'number' || !Number.isInteger(s.speaker)) throw bad('a segment that isn’t one: ' + JSON.stringify(s));
      // one that starts with the sound has no lead-in to take off
      return { start: s.start <= 0 ? 0 : s.start + LEAD, end: Math.min(seconds, s.end - TAIL), who: s.speaker };
    }).filter(s => s.end - s.start > 0.05).sort((a, b) => a.start - b.start || a.end - b.end);
  }
  const shared = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  /** The parts a long file is heard in: [[from, to]] seconds, each going over the end of the one before. */
  function partsOf(seconds, P = PARTS) {
    if (seconds <= P.whole) return [[0, seconds]];
    const n = Math.max(2, Math.ceil((seconds - P.overlap) / (P.part - P.overlap))), step = (seconds - P.overlap) / n;   // even parts: never a scrap at the end
    return Array.from({ length: n }, (_, i) => [i * step, i === n - 1 ? seconds : i * step + step + P.overlap]);
  }
  /** A few clear seconds of each person – their longest turns with nobody else speaking: [{who, pieces: [[from, to]]}] */
  function samples(turns, want = PARTS.sample) {
    const out = [];
    for (const who of Array.from(new Set(turns.map(t => t.who))).sort((a, b) => a - b)) {
      const others = turns.filter(t => t.who !== who);
      const clear = turns.filter(t => t.who === who && !others.some(o => shared(t.start, t.end, o.start, o.end) > 0)).sort((a, b) => (b.end - b.start) - (a.end - a.start));
      const pieces = []; let got = 0;
      for (const t of clear) { if (got >= want || t.end - t.start < 1) break; const len = Math.min(t.end - t.start, want - got); pieces.push([t.start, t.start + len]); got += len; }
      if (got >= 2) out.push({ who, pieces });
    }
    return out;
  }
  /**
   * The people of a later part, in the numbers used so far. votes: [{now, was, secs}] – how long they spoke at the same
   * moment (in the samples, and in the minutes heard twice). One to one, the longest first; someone who matches nobody
   * is new. -> Map(now -> number)
   */
  function match(people, votes, next) {
    const sum = new Map();
    for (const v of votes) { const k = v.now + '|' + v.was; sum.set(k, (sum.get(k) || 0) + v.secs); }
    const out = new Map(), taken = new Set();
    for (const [k, secs] of Array.from(sum).sort((a, b) => b[1] - a[1])) {
      const [now, was] = k.split('|').map(Number);
      if (secs < 1 || out.has(now) || taken.has(was)) continue;
      out.set(now, was); taken.add(was);
    }
    for (const p of people) if (!out.has(p)) out.set(p, next++);
    return out;
  }
  /** One person's turns that touch, joined; everyone's in time order. */
  function tidy(turns) {
    const out = [], last = new Map();
    for (const t of turns.slice().sort((a, b) => a.start - b.start)) {
      const l = last.get(t.who);
      if (l && t.start <= l.end + 0.05) { l.end = Math.max(l.end, t.end); continue; }
      const c = { start: t.start, end: t.end, who: t.who }; last.set(t.who, c); out.push(c);
    }
    return out.map(t => ({ start: Math.round(t.start * 100) / 100, end: Math.round(t.end * 100) / 100, who: t.who }));
  }
  /* A line needs a fifth of itself (or a third of a second) heard as speech, and one person with three fifths of what
     was heard; anything less is unsure, and an unsure line keeps the speaker it had. */
  const HEARD = 0.2, MOST = 0.6;
  /**
   * Who says each line: the one who speaks most of it. lines: [{id, start, end}] in the same seconds as the turns.
   * -> {lineId: {who, sure}} – sure 0–1 is their share of what was heard; a line nobody clearly says isn't in it.
   */
  function mapLines(lines, turns) {
    const out = {}, ts = turns.slice().sort((a, b) => a.start - b.start), ls = lines.slice().sort((a, b) => a.start - b.start);
    const longest = ts.reduce((m, t) => Math.max(m, t.end - t.start), 0);
    let from = 0;
    for (const l of ls) {
      while (from < ts.length && ts[from].start < l.start - longest) from++;
      const by = new Map(); let all = 0;
      for (let i = from; i < ts.length && ts[i].start < l.end; i++) { const s = shared(l.start, l.end, ts[i].start, ts[i].end); if (s > 0) { by.set(ts[i].who, (by.get(ts[i].who) || 0) + s); all += s; } }
      if (!by.size) continue;
      const [who, secs] = Array.from(by).sort((a, b) => b[1] - a[1])[0];
      if (secs / all < MOST || secs < Math.min(0.3, (l.end - l.start) * HEARD)) continue;
      out[l.id] = { who, sure: Math.round(secs / all * 100) / 100 };
    }
    return out;
  }

  /* =================== running it =================== */
  /** The model, when it is chosen, here and able to run; else null (Story then uses its built-in way). */
  const on = () => { const M = US.models, id = M && M.jobs ? M.jobs().speakers : ''; return id ? M.get(id) : null; };
  const live = new Set();
  US.bus.on('hard-stop', () => { for (const stop of Array.from(live)) stop(new US.UserError('CANCELLED')); });
  const args = (model, wav) => ['diarize', wav, '--model', model, '--preset', 'v3-offline', '--format', 'json', '--quiet'];
  /** A minute to start, and then as long as the sound lasts (it needs a hundredth of that on this year's computers, a fortieth on an old laptop). */
  const limitFor = seconds => Math.round(60 + seconds) * 1000;
  /** Run the program once on a WAV. -> what it printed. Stop, the time limit and the panel closing all end it. */
  function run(m, wav, { job = null, seconds = 0, limitMs = limitFor(seconds), spawn = require('child_process').spawn } = {}) {
    const M = US.models, exe = M.runtimeOf(m.runtime).exe();
    // Windows: the program reads its command line in the computer's old code page, so a user name in Hebrew would break a
    // whole path. From the folder both files are under, the short ones have no names of people in them.
    const cwd = path.dirname(US.fsx.tempDir()), short = f => { const r = path.relative(cwd, f); return r && r.length < f.length ? r : f; };
    return new Promise((resolve, reject) => {
      const out = []; let err = '', done = false, watch = null, limit = null, p = null;
      const end = (e, v) => { if (done) return; done = true; clearInterval(watch); clearTimeout(limit); live.delete(stop); if (e) reject(e); else resolve(v); };
      // told to stop: killed, and only over once it has gone (its WAV can't be deleted before, on Windows)
      let why = null;
      const stop = e => { if (why || done) return; why = e; try { p.kill('SIGKILL'); } catch (x) { /* gone */ } const t = setTimeout(() => end(why), 3000); if (t.unref) t.unref(); };
      const failed = detail => new US.UserError('AI_FAILED', { title: `${m.name} couldn’t listen to this.`, action: 'Try again. If it keeps happening, choose Built-in under Who is speaking (Settings › Vision & listening models).', detail });
      try { p = spawn(exe, args(short(M.fileOf(m, 'model')), short(wav)), { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return end(failed(String(e && e.message || e))); }
      live.add(stop); M.track(p, m.id);
      try { require('os').setPriority(p.pid, 10); } catch (e) { /* stays at the usual priority */ }
      p.stdout.on('data', b => out.push(b)); p.stderr.on('data', b => { err = (err + b).slice(-3000); });
      p.on('error', e => end(why || failed(String(e && e.message || e))));
      p.on('close', (code, signal) => end(why || (code === 0 ? null : failed(`ended with ${signal || code}: ${err.slice(-1200)}`)), Buffer.concat(out).toString('utf8')));
      if (job && job.check) watch = setInterval(() => { try { job.check(); } catch (e) { stop(e); } }, 200);
      limit = setTimeout(() => stop(new US.UserError('AI_FAILED', { title: `${m.name} took too long, so it was stopped.`, action: 'Try again when the computer is less busy, or choose Built-in under Who is speaking (Settings › Vision & listening models).', detail: `no answer in ${Math.round(limitMs / 1000)} s for ${Math.round(seconds)} s of sound` })), limitMs);
    });
  }
  /** Stretches of sound ([from, to] seconds; null: a second of quiet) one after another as a 16 kHz mono 16-bit WAV, a piece at a time so the panel stays quick. -> its length in seconds */
  async function writeWav(file, data, stretches, gap = PARTS.gap) {
    const cut = stretches.map(s => (s ? data.subarray(Math.max(0, Math.round(s[0] * SR)), Math.min(data.length, Math.round(s[1] * SR))) : new Float32Array(gap * SR)));
    const n = cut.reduce((t, c) => t + c.length, 0), head = US.audio.wavBytes(new Float32Array(0), SR);
    head.writeUInt32LE(36 + n * 2, 4); head.writeUInt32LE(n * 2, 40);
    const fd = fs.openSync(file, 'w');
    let seed = 7;
    const hiss = c => { const x = new Float32Array(c.length); for (let i = 0; i < c.length; i++) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; x[i] = c[i] + (seed / 0x3fffffff - 1) * HISS; } return x; };
    try {
      fs.writeSync(fd, head);
      for (const c of cut) for (let i = 0; i < c.length; i += 1 << 20) { fs.writeSync(fd, US.audio.wavBytes(hiss(c.subarray(i, i + (1 << 20))), SR), 44); await new Promise(r => setTimeout(r, 0)); }
    } finally { fs.closeSync(fd); }
    return n / SR;
  }
  let count = 0;
  /** Hear some stretches of the sound: written to a temporary WAV, run, and the WAV deleted whatever happens. -> turns, in that WAV's own seconds */
  async function hear(m, data, stretches, { job, P = PARTS, run: go = US.speakers.run }) {
    const wav = path.join(US.fsx.tempDir(), `speakers-${process.pid}-${Date.now()}-${++count}.wav`);
    try {
      const seconds = await writeWav(wav, data, stretches, P.gap);
      if (job && job.check) job.check();
      return parse(await go(m, wav, { job, seconds }), seconds);
    } finally { for (let i = 0; i < 5; i++) { try { fs.unlinkSync(wav); break; } catch (e) { if (e.code === 'ENOENT') break; await new Promise(r => setTimeout(r, 200)); } } }
  }
  /**
   * Who speaks when in 16 kHz mono sound -> {turns: [{start, end, who: 1…}], parts}. A long one in parts (PARTS), the
   * same people under the same numbers throughout.
   */
  async function turnsIn(data, { job = null, name = '', model = on(), P = PARTS, run: go } = {}) {
    if (!model) throw new US.UserError('AI_FAILED', { title: 'There’s no model for who is speaking on this computer.', action: 'Settings › Vision & listening models: download one, then choose it under Who is speaking.' });
    const seconds = data.length / SR, parts = partsOf(seconds, P), opts = { job, P }; if (go) opts.run = go;
    const S = US.ai.sent, line = S.begin({ provider: 'local', model: model.name, feature: 'Who is speaking', est: { usd: 0, inputTokens: 0 }, as: job && job.id ? job : undefined,
      req: { system: 'Hear who is speaking when.', user: `[the sound of ${name || 'a clip'}, ${US.fmtDur(seconds)}, on this computer; the sound itself isn’t kept here]` } });
    let all = [];
    try {
      for (let i = 0; i < parts.length; i++) {
        const [from, to] = parts[i];
        if (job && job.set) job.set({ who: 'computer', msg: `${model.name} is listening to ${name || 'the sound'}${parts.length > 1 ? ` – part ${i + 1} of ${parts.length}` : ''}` });
        if (!i) { all = (await hear(model, data, [[from, to]], opts)).map(t => ({ start: t.start + from, end: t.end + from, who: t.who })); continue; }
        // this part, then a little of everyone heard so far
        const known = samples(all, P.sample), stretches = [[from, to]], at = [], seam = parts[i - 1][1], len = to - from; let t = len;
        for (const k of known) for (const p of k.pieces) { t += P.gap; stretches.push(null, p); at.push({ who: k.who, start: t, end: t + p[1] - p[0] }); t += p[1] - p[0]; }
        const got = await hear(model, data, stretches, opts), votes = [];
        const same = (g, a) => { const secs = shared(g.start, g.end, a.start, a.end); if (secs) votes.push({ now: g.who, was: a.who, secs }); };
        for (const g of got) for (const a of at) same(g, a);
        const now = got.filter(g => g.start < len).map(g => ({ start: g.start + from, end: Math.min(g.end, len) + from, who: g.who })), half = (from + seam) / 2;
        for (const a of all) if (a.end > half) for (const g of now) if (g.start < seam && g.end > half) same({ start: Math.max(g.start, half), end: g.end, who: g.who }, a);
        const names = match(Array.from(new Set(now.map(g => g.who))), votes, Math.max(0, ...all.map(a => a.who)) + 1);
        const cut = seam - Math.min(10, (seam - from) / 4);
        all = all.filter(a => a.start < cut).map(a => Object.assign({}, a, { end: Math.min(a.end, cut) })).concat(now.filter(g => g.end > cut).map(g => ({ start: Math.max(g.start, cut), end: g.end, who: names.get(g.who) })));
      }
      S.end(line, { ok: true, model: model.name, usd: 0, requests: parts.length, tokensIn: 0, tokensOut: 0 });
    } catch (e) { S.end(line, { ok: false, error: e && e.code === 'CANCELLED' ? 'stopped' : String(e && (e.detail || e.title || e.message) || e) }); throw e; }
    return { turns: tidy(all), parts: parts.length };
  }
  /**
   * Who speaks when in a clip ({id, path, name…}), in the media's own seconds – from what was kept for this file, model
   * and stretch, or by listening now. -> {turns, parts, seconds, key: stands for this answer}
   */
  async function forItem(item, { job = null, model = on() } = {}) {
    if (!model) return turnsIn(new Float32Array(0), { model });   // says so
    let r = null; try { r = await US.host.call('audioClipRange', { id: item.id }); } catch (e) { /* the whole clip */ }
    const part = r && (r['in'] > 0.001 || r.subclip) ? `-${r['in'].toFixed(2)}-${(+r.out || 0).toFixed(2)}` : r && r.duration && r.out < r.duration - 0.05 ? `-0-${r.out.toFixed(2)}` : '';
    const media = item.path || String(item.id), version = `${VERSION}-${model.id}-${model.version}${part}`;
    const got = await US.cache.cached('speakers', media, version, async () => {
      const a = await US.audio.forItem(item, { job, targetRate: SR }), off = a.offset || 0;
      // a WAV at an odd rate comes back a little off 16 kHz, or below it
      const data = Math.abs(a.sr - SR) < 0.5 ? a.data : resample(a.data, a.sr);
      const x = await turnsIn(data, { job, name: item.name, model });
      return { turns: x.turns.map(t => ({ start: Math.round((t.start + off) * 100) / 100, end: Math.round((t.end + off) * 100) / 100, who: t.who })), parts: x.parts, seconds: data.length / SR };
    });
    return Object.assign({ key: US.fsx.hash(US.fsx.mediaKey(media) + '|' + version) }, got);
  }
  function resample(data, rate) {
    const n = Math.floor(data.length * SR / rate), out = new Float32Array(n), step = rate / SR;
    for (let i = 0; i < n; i++) { const p = i * step, j = Math.floor(p), f = p - j; out[i] = (data[j] || 0) * (1 - f) + (data[j + 1] || 0) * f; }
    return out;
  }

  US.speakers = { on, forItem, turnsIn, run, mapLines, _pure: { parse, partsOf, samples, match, tidy, args, limitFor, resample, writeWav, LEAD, TAIL, PARTS } };
})();
