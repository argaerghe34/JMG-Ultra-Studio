/* JMG Ultra Studio – finding shots by meaning: “a red bus”, “people clapping”, in English, Hebrew and other languages,
   also in clips nobody has described.

   A small model (Settings › Vision & listening models › Finding shots) turns small stills of a clip, five-second pieces
   of its sound, and the words typed into rows of numbers; things that mean the same get rows that point the same way.
   Each clip's rows are worked out once and kept on this computer per media file (cache kind 'find'), never in the
   project's own folder. A search then only turns the question into numbers and compares – plain JavaScript, a few
   thousandths of a second for ten hours of footage.

   Everything runs in Ultra Studio's own helper (US.models.use) and is asked through US.ai.helper, which refuses any
   address but this computer's own, so nothing leaves it. Building is asked for by US.understand: small slices of its quiet background queue, and Overnight
   prep's “Look at and listen to all the footage”. Nothing is built or asked unless the model is here and chosen.

   Pure pieces first (unit-tested), then asking the model, the kept rows, building, searching. */
(function () {
  'use strict';
  const US = window.US;
  const VERSION = 1;       // bump when what is kept for a clip changes (it is built again)
  const FULL = 768;        // how many numbers the model gives
  const DIM = 256;         // how many are kept, a byte each: on 40 photos no English search changed place, 1 of 37 Hebrew ones did (128 is clearly worse)
  const HEAR_LEN = 5;      // seconds of sound in one piece
  const PREFIX = 'task: search result | query: ';   // the model's own way of marking a question; pictures and sound get none
  /* How alike a question and a moment must be to count: anything less is “nothing close”. Measured 22 Dec 2026 with
     EmbeddingGemma 2 (Q8, 256 numbers, 8 bits) on 40 photos and 80 short sounds. Pictures, English, long and one-word
     searches: 66 of 67 best photos score 0.70 or more, and of 70 things that weren't there only one does (“a lion” finds
     the bear). Hebrew scores lower: at 0.685 51 of 57 are found and 2 of 36 wrongly. Plain black, grey and white
     pictures stay under both. Sound is told apart much less well (a cat finds the dog), so its limit is strict and some
     real ones are missed. Not tried on hours of real footage: more stills mean more chance likenesses. */
  const LIMIT = { see: { latin: 0.7, other: 0.685 }, hear: { latin: 0.75, other: 0.72 } };
  const BATCH = 8;         // stills or pieces of sound asked for in one go: the most another request has to wait for

  /* =================== pure pieces =================== */
  /** When to take stills: every 2 seconds in a short clip, 4 in one over two minutes, 8 in one over twenty (a long interview). */
  const everyFor = d => (d <= 120 ? 2 : d <= 1200 ? 4 : 8);
  function seeTimes(seconds) {
    const d = Math.max(0, +seconds || 0), every = everyFor(d);
    if (d <= every) return [Math.round(d * 50) / 100];
    const n = Math.floor(d / every);
    return Array.from({ length: n }, (_, i) => Math.round(d * (i + 0.5) / n * 100) / 100);
  }
  /** Starts of the pieces of sound; a last scrap under a second and a half is left out. */
  function hearStarts(seconds) {
    const d = Math.max(0, +seconds || 0), out = [];
    for (let s = 0; s < d && (d - s >= 1.5 || !out.length); s += HEAR_LEN) out.push(s);
    return out;
  }
  const bad = detail => new US.UserError('AI_FAILED', { title: 'The model that finds shots gave an answer that can’t be used.', action: 'Search by words still works. If it keeps happening, delete the model and download it again (Settings › Vision & listening models).', detail });
  /** The model's numbers, checked, cut to DIM and made length 1. Throws when they are too few, not numbers, or all nought. */
  function tidy(v, full = FULL) {
    if (!Array.isArray(v) || v.length !== full) throw bad(`expected ${full} numbers, got ${Array.isArray(v) ? v.length : typeof v}`);
    for (let i = 0; i < full; i++) if (typeof v[i] !== 'number' || !isFinite(v[i])) throw bad(`number ${i} is ${v[i]}`);
    const out = new Float32Array(DIM); let n = 0;
    for (let i = 0; i < DIM; i++) n += v[i] * v[i];
    n = Math.sqrt(n); if (!(n > 1e-6)) throw bad('all the numbers are nought');
    for (let i = 0; i < DIM; i++) out[i] = v[i] / n;
    return out;
  }
  /** One row as bytes: its largest number becomes 127. */
  function toBytes(v) {
    let m = 0; for (let i = 0; i < v.length; i++) { const a = Math.abs(v[i]); if (a > m) m = a; }
    const out = new Int8Array(v.length); for (let i = 0; i < v.length; i++) out[i] = Math.round(v[i] * 127 / m);
    return out;
  }
  const pack = rows => Buffer.concat(rows.map(r => Buffer.from(r.buffer, r.byteOffset, r.length))).toString('base64');
  /** Kept rows, ready to compare: {q: all the bytes, inv: one over each row's length, n}, or null when they don't add up. */
  function unpack(b64, count) {
    const b = Buffer.from(String(b64 || ''), 'base64');
    if (b.length !== count * DIM) return null;
    const q = new Int8Array(b.buffer, b.byteOffset, b.length), inv = new Float32Array(count);
    for (let r = 0; r < count; r++) { let s = 0; for (let i = r * DIM, e = i + DIM; i < e; i++) s += q[i] * q[i]; if (!s) return null; inv[r] = 1 / Math.sqrt(s); }
    return { q, inv, n: count };
  }
  /** How alike the question is to each kept row, 0..1. */
  function compare(set, v) {
    const out = new Float32Array(set.n), q = set.q;
    for (let r = 0; r < set.n; r++) {
      const o = r * DIM; let a = 0, b = 0, c = 0, d = 0;
      for (let i = 0; i < DIM; i += 4) { a += q[o + i] * v[i]; b += q[o + i + 1] * v[i + 1]; c += q[o + i + 2] * v[i + 2]; d += q[o + i + 3] * v[i + 3]; }
      out[r] = (a + b + c + d) * set.inv[r];
    }
    return out;
  }
  /** Mostly written in Latin letters? (The model scores other alphabets lower.) */
  function limitFor(query, kind) {
    const all = String(query).match(/\p{L}/gu) || [], latin = all.filter(c => /[A-Za-zÀ-ɏ]/.test(c)).length;
    return LIMIT[kind][!all.length || latin >= all.length / 2 ? 'latin' : 'other'];
  }
  /** Rows alike enough, neighbours together as one moment. spans: [[start, end]] per row. -> [{start, end, alike}] */
  function moments(alike, spans, limit) {
    const out = []; let open = null;
    for (let i = 0; i < spans.length; i++) {
      if (alike[i] < limit) { open = null; continue; }
      if (open && spans[i][0] <= open.end + 0.1) { open.end = Math.max(open.end, spans[i][1]); open.alike = Math.max(open.alike, alike[i]); } else out.push(open = { start: spans[i][0], end: spans[i][1], alike: alike[i] });
    }
    return out;
  }
  const over = (a, b) => a.path === b.path && Math.min(a.end, b.end) - Math.max(a.start, b.start) > 0;
  /** Lists joined by place, not by score (a picture's score and a sound's can't be compared): 1/(60+place), added up where two lists have the same moment. */
  function byPlace(lists) {
    const out = [];
    for (const list of lists) list.forEach((x, i) => { const same = out.find(y => y.kind !== x.kind && over(x, y)), p = 1 / (61 + i); if (same) { same.place += p; same.both = true; } else out.push(Object.assign({ place: p }, x)); });
    return out.sort((a, b) => b.place - a.place);
  }
  /**
   * Word results and meaning results as one list: every word result first, in its order (of equal ones, those the
   * pictures or sound agree with lead); then the moments only the meaning found, scored under any word match.
   */
  function join(words, found, limit = 20) {
    // a description of a whole long clip, and the moment in it that looks like the words: the moment's time is the useful one
    const w = words.map(x => { const f = found.find(f => over(x, f)); return !f ? x : Object.assign({}, x, { alsoMeaning: true }, x.end - x.start > 15 && x.end - x.start > 3 * (f.end - f.start) ? { start: f.start, end: f.end } : {}); });
    w.sort((a, b) => b.score - a.score || (b.alsoMeaning ? 1 : 0) - (a.alsoMeaning ? 1 : 0));
    const rest = found.filter(f => !w.some(x => over(x, f)));
    return w.concat(rest).slice(0, limit);
  }

  /* =================== asking the model =================== */
  const on = () => { const M = US.models, id = M && M.jobs ? M.jobs().find : ''; return id ? M.get(id) : null; };
  const idOf = m => m.id + '@' + m.version;
  /** One thing to the helper at url -> its row of numbers. Through US.ai.helper: only ever this computer, with its line in What was sent to AI (record; null when the editor keeps no such list). count(tokens): told how much it read. */
  async function post(url, input, { record, job = null, count = null } = {}) {
    const r = await US.ai.helper({ url, path: '/v1/embeddings', body: { input: [input], encoding_format: 'float' }, record, job, timeoutMs: 300000 });
    if (r.status !== 200 || !r.json) throw bad(`${r.status}: ${r.text.slice(0, 300)}`);
    if (count) count((r.json.usage && r.json.usage.prompt_tokens) || 0);
    return tidy(r.json.data && r.json.data[0] && r.json.data[0].embedding);
  }
  const asText = q => PREFIX + q;
  const asPicture = b64 => ({ content: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } }] });
  const asSound = wav => ({ content: [{ type: 'input_audio', input_audio: { data: wav.toString('base64'), format: 'wav' } }] });
  /* On some computers this kind of model gives wrong numbers without an error (its makers warn of it). So before its first
     clip here it is shown a plain red and a plain green picture, and must tell which is which. Once per model and helper.
     (Measured on the Mac: 0.80 against 0.68, and 0.78 against 0.70.) */
  const RED = '/9j/4AAQSkZJRgABAgAAAQABAAD//gAPTGF2YzYzLjEuMTAyAP/bAEMACBAQExATFhYWFhYWGhgaGxsbGhoaGhsbGx0dHSIiIh0dHRsbHR0gICIiJSYlIyMiIyYmKCgoMDAuLjg4OkVFU//EAE0AAQEAAAAAAAAAAAAAAAAAAAAGAQEBAQAAAAAAAAAAAAAAAAAABgcQAQAAAAAAAAAAAAAAAAAAAAARAQAAAAAAAAAAAAAAAAAAAAD/wAARCABAAEADASIAAhEAAxEA/9oADAMBAAIRAxEAPwCLASbfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/2Q==';
  const GREEN = '/9j/4AAQSkZJRgABAgAAAQABAAD//gAPTGF2YzYzLjEuMTAyAP/bAEMACBAQExATFhYWFhYWGhgaGxsbGhoaGhsbGx0dHSIiIh0dHRsbHR0gICIiJSYlIyMiIyYmKCgoMDAuLjg4OkVFU//EAEwAAQEAAAAAAAAAAAAAAAAAAAAGAQEBAAAAAAAAAAAAAAAAAAAABhABAAAAAAAAAAAAAAAAAAAAABEBAAAAAAAAAAAAAAAAAAAAAP/AABEIAEAAQAMBIgACEQADEQD/2gAMAwEAAhEDEQA/AIsBKIkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//Z';
  async function prove(url, m, o) {
    const key = idOf(m) + '|' + US.models.runtime.info().version; if (US.settings.get('understand.findProved', '') === key) return;
    const at = async x => routes.embed(url, x, o), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
    const red = await at(asPicture(RED)), green = await at(asPicture(GREEN)), r = await at(asText('a plain red picture')), g = await at(asText('a plain green picture'));
    if (!(dot(red, r) > dot(red, g) + 0.02 && dot(green, g) > dot(green, r) + 0.02)) throw new US.UserError('AI_FAILED', { title: `${m.name} doesn’t work properly on this computer, so it isn’t used.`, action: 'Search by words still works. Settings › Vision & listening models › Choose the models yourself › Finding shots: choose Off.', detail: `red ${dot(red, r).toFixed(3)}/${dot(red, g).toFixed(3)}, green ${dot(green, g).toFixed(3)}/${dot(green, r).toFixed(3)}` });
    US.settings.set('understand.findProved', key);
  }
  // tests put a stand-in here
  const routes = { prove, embed: (url, input, o) => post(url, input, o), grab: (item, times, o) => US.understand.routes.grab(item, times, o), sound: (item, o) => US.understand.routes.sound(item, o) };
  /* Building asks thousands of small things, and that list keeps 500 lines: so one line for a whole run of building – a
     job's own, or for the background one per project while the panel is open – its totals brought up to date as it goes
     (at most every two seconds, and at the end of each clip). */
  const jobLines = new WeakMap(), quietLines = new Map();
  function buildLine(m, job) {
    const S = US.ai.sent, p = US.ctx && US.ctx.project, by = job && typeof job === 'object' ? (jobLines.get(job) || jobLines.set(job, new Map()).get(job)) : quietLines, key = `${idOf(m)}|${(p && (p.path || p.name)) || ''}`;
    let L = by.get(key);
    if (!S.on()) return { h: null, count() {}, write() {} };   // the editor keeps no list
    if (!L || !L.h) {
      L = { h: S.begin({ provider: 'local', model: m.id, feature: 'Finding shots', req: { user: 'Stills and sound of the footage, turned into numbers on this computer so its shots can be found. The pictures and the sound themselves aren’t kept here.' }, est: { usd: 0, inputTokens: 0 }, as: job && job.id ? job : undefined }), n: 0, tokens: 0, clips: new Set(), at: Date.now() };
      L.write = error => { L.at = Date.now(); S.end(L.h, { ok: !error, error: error || '', model: m.id, usd: 0, requests: L.n, clips: L.clips.size, tokensIn: L.tokens, tokensOut: 0 }); };
      L.count = tokens => { L.n++; L.tokens += tokens; if (Date.now() - L.at > 2000) L.write(); };
      by.set(key, L);
    }
    return L;
  }
  /** A question's own line in “What was sent to AI” (it says: on this computer), given to fn to ask with. */
  async function logged(m, feature, what, fn) {
    const log = US.ai.sent, e = log.begin({ provider: 'local', model: m.id, feature, req: { user: what }, est: { usd: 0, inputTokens: 0 } });
    try { const r = await fn(e); log.end(e, { ok: true, usd: 0 }); return r; } catch (x) { log.end(e, { ok: false, error: String(x && (x.detail || x.title || x.message) || x) }); throw x; }
  }

  /* =================== the kept rows =================== */
  const keyOf = p => US.fsx.mediaKey(p) + '-v' + VERSION;   // changes with the file: a changed file is built again
  const mem = new Map();   // path -> {key, rec, see, hear}
  const blank = (item, by) => ({ v: VERSION, by, dim: DIM, dur: item.duration || 0, see: { next: 0, t: [], q: '' }, hear: { next: 0, s: [], len: HEAR_LEN, q: '' }, done: false });
  /** What is kept for a file with the model in use, ready to compare, or null. */
  function read(p, m = on()) {
    if (!p || !m) return null;
    const key = keyOf(p), had = mem.get(p);
    if (had && had.key === key && had.rec.by === idOf(m)) return had;
    let rec = null; try { rec = US.cache.get('find', key); } catch (e) { rec = null; }
    if (!rec || rec.v !== VERSION || rec.by !== idOf(m) || rec.dim !== DIM || !rec.see || !rec.hear) { mem.delete(p); return null; }
    return keep(p, key, rec);
  }
  function keep(p, key, rec) {
    const see = unpack(rec.see.q, rec.see.t.length), hear = unpack(rec.hear.q, rec.hear.s.length);
    if (!see || !hear) return null;   // damaged: built again
    const x = { key, rec, see, hear }; mem.set(p, x); return x;
  }
  /** Does a clip still want building? heavy: also what couldn't be read without the editor's app. */
  function needs(p, m = on(), heavy = false) {
    if (!m || !p || !US.fsx.exists(p)) return false;
    const x = read(p, m); if (!x || !x.rec.done) return true;
    return heavy && !x.rec.heavy && !!(x.rec.see.cant || x.rec.hear.waiting);
  }

  /* =================== building =================== */
  let sound = null, soundT = null;   // the clip in hand: its sound is read once, not once a slice
  const dropSound = () => { sound = null; clearTimeout(soundT); };
  async function soundOf(item, o) {
    const key = keyOf(item.path);
    if (!sound || sound.key !== key) { dropSound(); sound = { key, a: await routes.sound(item, o) }; }
    clearTimeout(soundT); soundT = setTimeout(dropSound, 120000); if (soundT && soundT.unref) soundT.unref();
    return sound.a;
  }
  const NO_TRACK = /matches no streams|does not contain any stream|no audio stream|no sound track/i;
  const quiet = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return s / Math.max(1, d.length) < 1e-6; };   // under -60 dB: silence is like nothing
  const speed = () => Object.assign({ still: 0.25, piece: 0.15 }, US.settings.get('understand.findSpeed') || {});
  function noteSpeed(k, secs) { const s = US.settings.get('understand.findSpeed') || {}; US.settings.set('understand.findSpeed', Object.assign({}, s, { [k]: Math.round((s[k] ? s[k] * 0.7 + secs * 0.3 : secs) * 1000) / 1000 })); }
  /**
   * Work out a clip's rows, or carry on with them: keepGoing() false stops between batches and the rest is picked up
   * next time. -> {did: rows made, more: stopped early}
   */
  async function build(item, { job = null, heavy = false, keepGoing = () => true } = {}) {
    const m = on(); if (!m) return { did: 0, more: false };
    const by = idOf(m), key = keyOf(item.path), x = read(item.path, m), out = { did: 0, more: false };
    const rec = x ? JSON.parse(JSON.stringify(x.rec)) : blank(item, by);
    if (heavy && rec.done && !rec.heavy) { if (rec.see.cant) rec.see = blank(item, by).see; if (rec.hear.waiting) rec.hear = blank(item, by).hear; rec.done = false; }
    const rowsOf = set => { const a = []; for (let i = 0; set && i < set.n; i++) a.push(set.q.subarray(i * DIM, (i + 1) * DIM)); return a; };
    const see = rec.see.q ? rowsOf(x.see) : [], hear = rec.hear.q ? rowsOf(x.hear) : [];
    const store = () => { rec.see.q = pack(see); rec.hear.q = pack(hear); rec.at = Date.now(); keep(item.path, key, rec); try { US.cache.set('find', key, rec); } catch (e) { /* disk full: kept in memory */ } };
    const line = buildLine(m, job), o = { record: line.h, job, count: line.count };
    const embed = inputs => US.models.use(m.id, { job }, async url => {
      await routes.prove(url, m, o);
      const a = [], t = Date.now(); for (const i of inputs) { if (job && job.check) job.check(); a.push(toBytes(await routes.embed(url, i, o))); }
      a.secs = (Date.now() - t) / 1000; return a;   // the asking alone: starting the model, or waiting for another, isn't its speed
    });
    const say = (what, t) => job && job.set && job.set({ who: 'computer', msg: `${what} ${item.name} so its shots can be found · ${US.fmtDur(t)}` });
    try {
      await (async () => {
        const times = seeTimes(rec.dur || item.duration);
        while (!rec.see.cant && rec.see.next < times.length) {
          if (!keepGoing()) { out.more = true; return; }
          if (job && job.check) job.check();
          const want = times.slice(rec.see.next, rec.see.next + BATCH), t0 = Date.now(); say('Looking at', want[0]);
          const g = await routes.grab(item, want, { quiet: !heavy }), grabbed = (Date.now() - t0) / 1000;
          if (!g.stills.length && !see.length) { rec.see.cant = g.why || 'can’t be read'; break; }
          const got = await embed(g.stills.map(s => asPicture(s.data)));
          got.forEach((r, i) => { see.push(r); rec.see.t.push(g.stills[i].t); }); out.did += got.length;
          rec.see.next += want.length; if (got.length) noteSpeed('still', (grabbed + got.secs) / got.length);
        }
        if (!rec.hear.done && !rec.hear.waiting) {
          if (!keepGoing()) { out.more = true; return; }
          let a = null;
          try { a = await soundOf(item, { heavy, job }); } catch (e) {
            if (e && e.code === 'CANCELLED') throw e;
            if (NO_TRACK.test(String(e && (e.message || e.detail) || e))) rec.hear.done = true; else rec.hear.waiting = true;   // its sound needs a render: Overnight prep
          }
          const starts = a ? hearStarts(a.duration) : [];
          while (rec.hear.next < starts.length) {
            if (!keepGoing()) { out.more = true; return; }
            const some = [], at = []; say('Listening to', starts[rec.hear.next]);
            while (rec.hear.next < starts.length && some.length < BATCH) { const s = starts[rec.hear.next++], d = a.data.subarray(Math.floor(s * a.sr), Math.floor((s + HEAR_LEN) * a.sr)); if (!quiet(d)) { some.push(asSound(US.audio.wavBytes(d, a.sr))); at.push(s); } }
            const from = rec.hear.next; let got;
            try { got = await embed(some); } catch (e) { rec.hear.next = at.length ? at[0] / HEAR_LEN : from; throw e; }
            got.forEach((r, i) => { hear.push(r); rec.hear.s.push(at[i]); }); out.did += got.length;
            if (got.length) noteSpeed('piece', got.secs / got.length);
          }
          if (a) { rec.hear.done = true; if (!rec.dur) rec.dur = a.duration; }
        }
        rec.done = true; if (heavy) rec.heavy = true; dropSound();
      })();
      if (out.did) { line.clips && line.clips.add(item.path); line.write(); }
    } catch (e) { line.write(e && e.code === 'CANCELLED' ? '' : String(e && (e.detail || e.title || e.message) || e)); throw e; } finally { store(); }   // also when stopped or failed: what is worked out is kept
    return out;
  }
  /** What is left in some clips: {todo: [items], done, secs: about how long here} */
  function backlog(items, { heavy = false } = {}) {
    const m = on(), todo = m ? items.filter(it => needs(it.path, m, heavy)) : [], sp = speed();
    let secs = 0; for (const it of todo) { const x = read(it.path, m), d = it.duration || 0; secs += Math.max(0, seeTimes(d).length - (x ? x.rec.see.next : 0)) * sp.still + Math.max(0, hearStarts(d).length - (x ? x.rec.hear.next : 0)) * sp.piece; }
    return { todo, done: m ? items.length - todo.length : 0, secs };
  }
  const tooMuch = B => B.secs > US.understand._pure.HEAVY_SECS && US.settings.get('understand.heavyInBackground') !== true;
  // the background: a clip that fails is left alone for this session, and three in a row stop it – the rest of the queue goes on
  const skip = new Set(); let inRow = 0, stopped = '';
  const again = () => { skip.clear(); inRow = 0; stopped = ''; };
  US.bus.on('models', again);
  /** One slice for the background queue. -> true when something was done */
  async function slice(items, keepGoing) {
    if (!on() || stopped) return false;
    const B = backlog(items), next = B.todo.find(it => !skip.has(keyOf(it.path))); if (!next || tooMuch(B)) return false;
    try { await build(next, { keepGoing }); inRow = 0; return true; } catch (e) {
      if (e && e.code === 'CANCELLED') return false;
      const why = (US.errors && US.errors.explain(e).title) || String(e && e.message || e);
      skip.add(keyOf(next.path)); if (++inRow >= 3) stopped = why;
      US.log('info', `Finding shots (background): ${next.name} was left out – ${why}`, String(e && e.detail || ''), 'understand');
      return true;   // on to the next one
    }
  }
  /** Everything left, as part of a job (Run now, Overnight prep). -> {done, failed, error} */
  async function buildAll(items, job, { heavy = true } = {}) {
    again();
    const out = { done: 0, failed: 0, error: null }, todo = backlog(items, { heavy }).todo;
    for (let i = 0; i < todo.length; i++) {
      job.check(); job.progress(i / todo.length, `Finding shots: ${i + 1} of ${todo.length} · ${todo[i].name}`);
      try { await build(todo[i], { job, heavy }); out.done++; } catch (e) { if (e && e.code === 'CANCELLED') throw e; out.failed++; out.error = out.error || e; if (out.failed >= 3 && !out.done) break; }
    }
    return out;
  }
  /** Where building stands, in a sentence ('' when there is nothing to say). */
  function note(items) {
    if (!on() || !items.length) return '';
    const B = backlog(items); if (!B.todo.length) return '';
    return `Finding shots by meaning works for ${B.done} of ${US.plural(items.length, 'clip')} so far${stopped ? `, and has stopped: ${stopped.replace(/\.$/, '')}` : tooMuch(B) ? `; the rest (about ${US.fmtDur(B.secs)}) waits for Overnight prep or Run now` : ''}.`;
  }

  /* =================== searching =================== */
  const KEEP_Q = 200;
  let asked = null, askedFor = '';   // the last questions as numbers: question -> base64
  const asking = new Map();
  const questions = m => { if (askedFor !== idOf(m)) { askedFor = idOf(m); let a = null; try { a = US.cache.get('find', 'questions-' + US.fsx.hash(askedFor)); } catch (e) { a = null; } asked = new Map(Array.isArray(a) ? a : []); } return asked; };
  const plain = q => String(q || '').replace(/\s+/g, ' ').trim().toLowerCase();
  /** Is this question's row of numbers at hand (so a search needs no model)? */
  const knows = q => { const m = on(); return !!m && questions(m).has(plain(q)); };
  async function vectorOf(query, m, job) {
    const q = plain(query), Q = questions(m), had = Q.get(q);
    if (had) { Q.delete(q); Q.set(q, had); const b = Buffer.from(had, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
    if (asking.has(q)) return asking.get(q);
    const p = logged(m, 'Finding shots', q, record => US.models.use(m.id, { job }, url => routes.embed(url, asText(q), { record, job }))).then(v => {
      Q.set(q, Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')); while (Q.size > KEEP_Q) Q.delete(Q.keys().next().value);
      try { US.cache.set('find', 'questions-' + US.fsx.hash(idOf(m)), Array.from(Q)); } catch (e) { /* asked again next time */ }
      return v;
    }).finally(() => asking.delete(q));
    asking.set(q, p); return p;
  }
  /**
   * Moments that look or sound like the words, best first. -> {state, hits, clips}
   * state: 'off' (no model chosen) | 'empty' (no clip built yet) | 'nothing' (nothing close) | 'found' | 'late' (not ready
   * within waitMs: the model is starting or busy; it carries on, so the question is ready next time)
   * hits: [{path, name, start, end, text, kind: 'looks'|'sounds', alike (0..1; a picture's and a sound's
   * can't be compared), dur: the clip's length, score (under any word match's), meaning: true}]
   */
  function search(query, { waitMs = 0, ...o } = {}) {
    if (!waitMs) return searchNow(query, o);
    let t = null; const late = new Promise(r => { t = setTimeout(() => r({ state: 'late', hits: [], clips: 0 }), waitMs); });
    return Promise.race([searchNow(query, o), late]).finally(() => clearTimeout(t));
  }
  async function searchNow(query, { paths = [], limit = 20, job = null } = {}) {
    const m = on(), out = { state: 'off', hits: [], clips: 0 };
    if (!m || !plain(query) || (US.understand && US.understand.route() === 'off')) return out;
    const have = []; let t = Date.now();
    const breathe = async () => { if (Date.now() - t > 15) { await new Promise(r => setTimeout(r, 0)); t = Date.now(); } };
    for (const p of paths) { const x = read(p, m); if (x && (x.see.n || x.hear.n)) have.push([p, x]); await breathe(); }
    out.clips = have.length; if (!have.length) return Object.assign(out, { state: 'empty' });
    const v = await vectorOf(query, m, job), looks = [], sounds = [], sl = limitFor(query, 'see'), hl = limitFor(query, 'hear');
    for (const [p, x] of have) {
      const d = x.rec.dur || 0, name = US.basename(p), add = (list, kind) => o => list.push({ path: p, name, start: Math.round(o.start * 10) / 10, end: Math.round(o.end * 10) / 10, kind, alike: o.alike, dur: d });
      const T = x.rec.see.t, half = Math.max(0.5, d && x.rec.see.next ? d / seeTimes(d).length / 2 : 1);
      if (x.see.n) moments(compare(x.see, v), T.map(s => [Math.max(0, s - half), d ? Math.min(d, s + half) : s + half]), sl).forEach(add(looks, 'looks'));
      if (x.hear.n) moments(compare(x.hear, v), x.rec.hear.s.map(s => [s, d ? Math.min(d, s + HEAR_LEN) : s + HEAR_LEN]), hl).forEach(add(sounds, 'sounds'));
      await breathe();
    }
    const best = (a, b) => b.alike - a.alike;
    out.hits = byPlace([looks.sort(best).slice(0, 200), sounds.sort(best).slice(0, 200)]).slice(0, limit).map((h, i) => {
      const said = US.understand && US.understand.peek ? US.understand.describeRange(US.understand.peek(h.path), h.start, h.end) : null;
      return { path: h.path, name: h.name, start: h.start, end: h.end, kind: h.kind, alike: Math.round(h.alike * 1000) / 1000, dur: h.dur, meaning: true, score: Math.round(490 / (1 + i / 20)) / 1000, text: `${h.both ? 'Looks and sounds' : h.kind === 'sounds' ? 'Sounds' : 'Looks'} like “${String(query).trim()}”${said ? ` · ${said.text}` : ''}` };
    });
    out.state = out.hits.length ? 'found' : 'nothing';
    return out;
  }

  US.find = {
    on: () => !!on(), model: on, needs, build, backlog, slice, buildAll, note, search, knows, join, routes,
    /** Forget what's in memory (tests; another project). The files stay. */
    reset() { mem.clear(); again(); asked = null; askedFor = ''; dropSound(); },
    _pure: { VERSION, FULL, DIM, LIMIT, KEEP_Q, seeTimes, hearStarts, tidy, toBytes, pack, unpack, compare, limitFor, moments, byPlace, join, keyOf, post, read, prove }
  };
})();
