/* JMG Ultra Studio – what a Mac can already hear and see (US.macSenses).

   macOS comes with a sound classifier (SoundAnalysis) and a face finder (Vision). They are asked here through
   /usr/bin/osascript, in JavaScript: nothing is downloaded or installed, and nothing leaves the computer.

     hear(data, sr)      laughter, applause, cheering, crying, music and singing, with their times
     see(pictures)       faces (whole picture plus overlapping crops, so small faces are found too) and picture quality

   One hidden, low-priority process at a time, for a whole batch, with a time limit. Sound and stills go through a
   folder in Ultra Studio's temp folder that is always deleted afterwards. Before it is believed, once per version of
   macOS, it is checked: near-silence and a tone must give nothing, a drawn face must be found and an empty picture
   must not. On Windows, on an older macOS, switched off, or when the check or a run fails, the answer is null and
   everything works as it does without this file.

   Used by js/core/understand.js (hearing), js/core/vision.js (faces, when the panel has no face finder of its own) and
   js/tools/10-selects.js (which of a few near-equal frames makes the best still). */
(function () {
  'use strict';
  const US = window.US;
  const fs = require('fs'), path = require('path'), os = require('os');
  const VERSION = 1;          // bump when the scripts or the limits change: the check runs again
  const OLDEST = 21;          // Darwin 21 = macOS 12, the first with this sound classifier

  /* ---------- hearing: which of Apple's labels make each of our sounds, and how sure it must be ---------- */
  const KINDS = {
    laughter: ['laughter', 'giggling', 'belly_laugh', 'chuckle_chortle', 'snicker', 'baby_laughter'],
    applause: ['applause', 'clapping'],
    cheering: ['cheering'],
    crying: ['crying_sobbing', 'baby_crying'],
    music: ['music'],
    singing: ['singing', 'choir_singing']
  };
  const HEAR = {
    piece: 600, lap: 3,       // seconds of sound per process, and how much of its neighbours each piece hears as well
    wide: 3, fine: 1,         // seconds: the wide windows decide what a sound is, the fine ones say where it starts and ends
    least: 0.5, edge: 0.3,    // how sure a wide window must be, and a fine one
    gap: { music: 6, singing: 6 }, gapElse: 1.5,   // a shorter break than this doesn't end a sound
    tone: 1                   // dB: “music” that varies less than this is a tone or a hum
  };
  const SEE = { batch: 400, rects: [[0, 0, 1, 1], [0, 0, 0.6, 0.6], [0.4, 0, 0.6, 0.6], [0, 0.4, 0.6, 0.6], [0.4, 0.4, 0.6, 0.6]] };

  /* ---------- the scripts (run by osascript, not here) ---------- */
  // argv: folder, how many WAVs, the kinds as JSON, wide, fine, least. The fine pass runs only where the wide one heard something.
  const HEAR_JXA = `ObjC.import('SoundAnalysis'); ObjC.import('Foundation');
function run(argv) {
  const dir = argv[0], count = +argv[1], kinds = JSON.parse(argv[2]), names = Object.keys(kinds), least = +argv[5];
  let rows = [], err = '';
  ObjC.registerSubclass({ name: 'JMGSoundObserver', superclass: 'NSObject', protocols: ['SNResultsObserving'], methods: {
    'request:didProduceResult:': { types: ['void', ['id', 'id']], implementation: function (q, r) {
      try { rows.push(names.map(k => { let m = 0; for (const id of kinds[k]) { const c = r.classificationForIdentifier(id); if (!c.isNil()) m = Math.max(m, Number(c.confidence)); } return Math.round(m * 1000) / 1000; })); } catch (e) { err = String(e); } } },
    'request:didFailWithError:': { types: ['void', ['id', 'id']], implementation: function (q, e) { err = ObjC.unwrap(e.localizedDescription) || 'failed'; } },
    'requestDidComplete:': { types: ['void', ['id']], implementation: function (q) {} } } });
  // a CMTime can't be made in JavaScript: its 24 raw bytes (milliseconds, a timescale of 1000, "valid") go in through an NSValue
  const cmtime = sec => {
    const ms = Math.round(sec * 1000), by = [ms & 255, (ms >> 8) & 255, 0, 0, 0, 0, 0, 0, 232, 3, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let s = '';
    for (let i = 0; i < 24; i += 3) { const n = by[i] << 16 | by[i + 1] << 8 | by[i + 2]; s += A[n >> 18] + A[n >> 12 & 63] + A[n >> 6 & 63] + A[n & 63]; }
    return $.NSValue.valueWithBytesObjCType($.NSData.alloc.initWithBase64EncodedStringOptions(s, 0).bytes, '{?=qiIq}'); };
  const listen = (f, win) => {
    rows = [];
    const an = $.SNAudioFileAnalyzer.alloc.initWithURLError($.NSURL.fileURLWithPath(f), null), q = $.SNClassifySoundRequest.alloc.initWithClassifierIdentifierError('com.apple.SoundAnalysis.classifier.v1', null), ob = $.JMGSoundObserver.alloc.init;
    if (an.isNil() || q.isNil()) { err = 'no classifier'; return []; }
    q.setValueForKey(cmtime(win), 'windowDuration'); q.overlapFactor = 0.5;
    if (!an.addRequestWithObserverError(q, ob, null)) { err = 'not accepted'; return []; }
    an.analyze; return rows; };
  const out = [];
  for (let i = 0; i < count; i++) {
    const f = dir + '/' + i + '.wav', wide = listen(f, +argv[3]);
    out.push({ wide: wide, fine: wide.some(r => r.some(v => v >= least)) ? listen(f, +argv[4]) : [] });
  }
  return JSON.stringify({ err: err, files: out });
}`;
  // argv: folder, how many JPEGs, what to look for in each ('f' faces, 'q' quality, 'fq' both; comma-separated)
  const SEE_JXA = `ObjC.import('Vision'); ObjC.import('Foundation');
function run(argv) {
  const dir = argv[0], count = +argv[1], want = argv[2].split(','), out = []; let err = '';
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const ask = (h, r) => { const a = []; if (!h.performRequestsError($([r]), null)) { err = 'a picture could not be looked at'; return null; } if (!r.results.isNil()) for (let i = 0; i < Number(r.results.count); i++) a.push(r.results.objectAtIndex(i)); return a; };
  let scores = false; try { scores = !$.NSClassFromString('VNCalculateImageAestheticsScoresRequest').isNil(); } catch (e) { scores = false; }
  for (let i = 0; i < count; i++) {
    const h = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(dir + '/' + i + '.jpg'), $({})), w = want[i] || want[want.length - 1], o = { faces: null, quality: null };
    // Vision counts y from the bottom; here from the top, all as fractions of the picture
    if (w.indexOf('f') >= 0) { const a = ask(h, $.VNDetectFaceRectanglesRequest.alloc.init); if (a) o.faces = a.map(x => { const b = x.boundingBox; return [r4(b.origin.x), r4(1 - b.origin.y - b.size.height), r4(b.size.width), r4(b.size.height)]; }); }
    if (scores && w.indexOf('q') >= 0) { try { const a = ask(h, $.VNCalculateImageAestheticsScoresRequest.alloc.init); if (a && a.length) o.quality = r4(a[0].overallScore); } catch (e) { scores = false; } }
    out.push(o);
  }
  return JSON.stringify({ err: err, pictures: out });
}`;

  /* =================== pure pieces =================== */
  const r2 = x => Math.round(x * 100) / 100;
  /** Stretches of windows that heard something: each window speaks for its middle, the first and last also for the ends. */
  function runs(rows, k, least, win, hop, gap) {
    const out = [];
    rows.forEach((r, i) => {
      if (!(r[k] >= least)) return;
      const a = i ? i * hop + (win - hop) / 2 : 0, b = i < rows.length - 1 ? i * hop + (win + hop) / 2 : i * hop + win, l = out[out.length - 1];
      if (l && a - l.end <= gap + 1e-6) { l.end = b; l.conf = Math.max(l.conf, r[k]); l.last = i; } else out.push({ start: a, end: b, conf: r[k], first: i, last: i });
    });
    return out;
  }
  /**
   * The two passes over one piece as sounds: a stretch counts when the wide windows are sure; the fine windows inside
   * it then say where it starts and ends (and whether it is two), and without one the wide edges stay.
   * -> [{type, start, end, conf}] in seconds from the start of the piece
   */
  function sounds(file, seconds, H = HEAR) {
    const names = Object.keys(KINDS), out = [];
    names.forEach((type, k) => {
      const gap = H.gap[type] || H.gapElse, wide = runs(file.wide || [], k, H.least, H.wide, H.wide / 2, 0), fine = runs(file.fine || [], k, H.edge, H.fine, H.fine / 2, gap);
      const found = [];
      for (const w of wide) {
        const a = w.first * H.wide / 2, b = w.last * H.wide / 2 + H.wide;   // everything those windows listened to
        const inside = fine.map(f => ({ start: Math.max(a, f.start), end: Math.min(b, f.end) })).filter(f => f.end - f.start > 0.2);
        for (const f of inside.length ? inside : [w]) found.push({ type, start: f.start, end: f.end, conf: w.conf });
      }
      found.sort((x, y) => x.start - y.start);
      for (const f of found) { const l = out[out.length - 1]; if (l && l.type === type && f.start - l.end <= (inGap(type, H))) { l.end = Math.max(l.end, f.end); l.conf = Math.max(l.conf, f.conf); } else out.push(f); }
    });
    return out.map(s => ({ type: s.type, start: r2(Math.min(s.start, seconds)), end: r2(Math.min(s.end, seconds)), conf: r2(s.conf) })).filter(s => s.end - s.start > 0.1).sort((a, b) => a.start - b.start);
  }
  const inGap = (type, H) => H.gap[type] || H.gapElse;
  /**
   * A plain tone or a mains hum keeps exactly the same level; music never does. (Apple calls a 440 Hz tone and a 50 Hz
   * hum “music”, 0.71 and 0.80: line-up tone and a bad cable aren't.)
   */
  function steady(data, sr, start, end) {
    const n = Math.round(sr / 10), L = [];
    for (let i = Math.ceil(start * sr); i + n <= Math.min(data.length, end * sr); i += n) { let t = 0; for (let k = i; k < i + n; k++) t += data[k] * data[k]; L.push(10 * Math.log10(t / n + 1e-12)); }
    if (L.length < 5) return false;
    L.sort((a, b) => a - b);
    return L[Math.floor(L.length * 0.95)] - L[Math.floor(L.length * 0.05)] < HEAR.tone;
  }
  /** Pieces of a long clip: [{start, end, from, to}] – from/to: what is listened to, a little more than the piece itself. */
  function pieces(seconds, H = HEAR) {
    const n = Math.max(1, Math.ceil((seconds - 1) / H.piece));
    return Array.from({ length: n }, (_, i) => { const start = i * H.piece, end = i === n - 1 ? seconds : (i + 1) * H.piece; return { start, end, from: Math.max(0, start - H.lap), to: Math.min(seconds, end + H.lap) }; });
  }
  /** Sounds of one piece at their place in the clip, without what belongs to its neighbours. */
  const place = (list, p) => list.map(s => Object.assign({}, s, { start: r2(Math.max(p.start, p.from + s.start)), end: r2(Math.min(p.end, p.from + s.end)) })).filter(s => s.end - s.start > 0.1);
  /** The same sound carrying on over a join between pieces is one sound. */
  function join(list) {
    const out = [];
    for (const s of list.slice().sort((a, b) => a.start - b.start)) { const l = out.slice().reverse().find(x => x.type === s.type); if (l && s.start - l.end <= inGap(s.type, HEAR)) { l.end = Math.max(l.end, s.end); l.conf = Math.max(l.conf, s.conf); } else out.push(Object.assign({}, s)); }
    return out;
  }
  /** Boxes found in the whole picture and its crops as one list, biggest first: one box per face. found: [[rect, [box]]] */
  function faces(found) {
    const all = [], keep = [];
    for (const [R, boxes] of found) for (const b of boxes || []) all.push([R[0] + b[0] * R[2], R[1] + b[1] * R[3], b[2] * R[2], b[3] * R[3]]);
    for (const b of all.sort((x, y) => y[2] * y[3] - x[2] * x[3])) { const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2; if (!keep.some(k => cx >= k[0] && cx <= k[0] + k[2] && cy >= k[1] && cy <= k[1] + k[3])) keep.push(b); }
    return keep;
  }

  /* =================== the process =================== */
  const setting = k => US.settings.get('understand.' + k);
  const supported = () => process.platform === 'darwin' && parseInt(os.release(), 10) >= OLDEST && fs.existsSync('/usr/bin/osascript');
  const on = () => api.supported() && setting('macSenses') !== false;
  let running = null, line = Promise.resolve(), failures = 0;
  const stopped = () => Object.assign(new Error('stopped'), { code: 'STOPPED' });

  /** One osascript: the script and its files in a folder of its own, which is deleted whatever happens. */
  async function osascript({ script, files, args, ms, job }) {
    const dir = fs.mkdtempSync(path.join(US.fsx.tempDir(), 'mac-senses-'));
    try {
      fs.writeFileSync(path.join(dir, 'ask.js'), script);
      for (const [name, body] of files) await fs.promises.writeFile(path.join(dir, name), body);
      return await new Promise((resolve, reject) => {
        const p = require('child_process').spawn('/usr/bin/nice', ['-n', '15', '/usr/bin/osascript', '-l', 'JavaScript', path.join(dir, 'ask.js'), dir].concat(args.map(String)), { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '', err = '', done = false;
        const end = (e, v) => { if (done) return; done = true; clearTimeout(limit); clearInterval(watch); running = null; if (e) { try { p.kill('SIGKILL'); } catch (x) { /* gone */ } reject(e); } else resolve(v); };
        const limit = setTimeout(() => end(new Error(`no answer in ${Math.round(ms / 1000)} s`)), ms);
        const watch = setInterval(() => { if (job && job.cancelled) end(new US.UserError('CANCELLED')); }, 200);
        running = { stop: () => end(stopped()) };
        p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err = (err + d).slice(-600); });
        p.on('error', e => end(e));
        p.on('close', code => { if (code !== 0) return end(new Error(err.trim() || 'it stopped with code ' + code)); try { end(null, JSON.parse(out)); } catch (e) { end(new Error('an answer that can’t be read')); } });
      });
    } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* cleaned at the next start (US.fsx.cleanTemp) */ } }
  }
  /** One at a time, whoever asks. */
  function ask(o) {
    const mine = line.then(() => { if (o.job && o.job.cancelled) throw new US.UserError('CANCELLED'); return api.routes.osascript(o); });
    line = mine.catch(() => {});
    return mine;
  }
  const passOn = e => e && (e.code === 'CANCELLED' || e.code === 'STOPPED');

  /* ---------- the questions ---------- */
  async function hearRaw(data, sr, job) {
    // the classifier needs a whole window, and says nothing about a last part shorter than one: some silence after the end
    const seconds = data.length / sr, n = Math.ceil(Math.max(seconds + HEAR.wide / 2, HEAR.wide + 0.1) * sr), padded = new Float32Array(n); padded.set(data);
    const r = await ask({ script: HEAR_JXA, files: [['0.wav', US.audio.wavBytes(padded, sr)]], args: [1, JSON.stringify(KINDS), HEAR.wide, HEAR.fine, HEAR.least], ms: 40000 + seconds * 150, job });
    const f = r && r.files && r.files[0];
    if (!f || r.err || !f.wide.length) throw new Error((r && r.err) || 'nothing came back');
    return sounds(f, seconds).filter(s => !(/^(music|singing)$/.test(s.type) && steady(data, sr, s.start, s.end)));
  }
  /** pictures: [[jpeg Buffer, 'f' | 'q' | 'fq']] -> [{faces, quality}] */
  async function seeRaw(pictures, job) {
    const out = [];
    for (let i = 0; i < pictures.length; i += SEE.batch) {
      const some = pictures.slice(i, i + SEE.batch);
      const r = await ask({ script: SEE_JXA, files: some.map((p, k) => [k + '.jpg', p[0]]), args: [some.length, some.map(p => p[1]).join(',')], ms: 40000 + some.length * 200, job });
      if (!r || r.err || !r.pictures || r.pictures.length !== some.length) throw new Error((r && r.err) || 'nothing came back');
      out.push(...r.pictures);
    }
    return out;
  }

  /* ---------- the check, once per version of macOS ---------- */
  const here = () => `${os.release()}/${VERSION}`;
  /** A drawn face (or only its background) as a small BMP: no canvas and no picture file needed. */
  function drawn(face) {
    const w = 320, h = 320, b = Buffer.alloc(54 + w * h * 3);
    b.write('BM'); b.writeUInt32LE(b.length, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(-h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28); b.writeUInt32LE(w * h * 3, 34);
    const oval = (x, y, cx, cy, rx, ry, soft) => Math.max(0, Math.min(1, (1 - Math.hypot((x - cx) / rx, (y - cy) / ry)) / soft + 0.5));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let c = [70 + 60 * y / h, 95 + 50 * y / h, 120 + 40 * x / w];
      if (face) {
        const u = (x - w / 2) / 96, v = (y - h / 2) / 96, lit = 1 - 0.22 * Math.abs(u) - 0.08 * v;
        const put = (k, to, cx, cy, rx, ry, soft) => { k *= oval(u, v, cx, cy, rx, ry, soft); if (k) c = c.map((q, i) => q + (to[i] - q) * k); };
        put(1, [50, 60, 90], 0, 1.75, 1.5, 0.75, 0.08); put(1, [185, 135, 110], 0, 1, 0.36, 0.6, 0.08); put(1, [45, 30, 22], 0, -0.22, 0.86, 1.02, 0.08);   // shoulders, neck, hair
        put(1, [222 * lit, 172 * lit, 145 * lit], 0, 0.05, 0.72, 0.95, 0.08);
        for (const s of [-0.29, 0.29]) {
          put(0.55, [120, 80, 65], s, -0.1, 0.22, 0.15, 0.6); put(1, [50, 32, 24], s, -0.27, 0.19, 0.035, 0.5); put(1, [240, 238, 235], s, -0.09, 0.14, 0.062, 0.2);
          put(1, [60, 40, 30], s, -0.09, 0.062, 0.062, 0.2); put(1, [10, 10, 10], s, -0.09, 0.03, 0.03, 0.3); put(1, [60, 35, 28], s, -0.15, 0.16, 0.025, 0.5); put(0.7, [90, 50, 40], s * 0.24, 0.27, 0.04, 0.025, 0.5);
        }
        put(0.4, [130, 85, 68], 0.09, 0.1, 0.05, 0.25, 0.8); put(0.4, [235, 185, 160], 0, 0.24, 0.15, 0.08, 0.8); put(0.45, [110, 65, 52], 0, 0.33, 0.16, 0.03, 0.8);   // the nose
        put(1, [175, 85, 80], 0, 0.5, 0.25, 0.075, 0.25); put(1, [80, 30, 30], 0, 0.495, 0.23, 0.014, 0.5); put(0.3, [120, 75, 62], 0, 0.63, 0.16, 0.04, 0.9);
      }
      const o = 54 + (y * w + x) * 3; b[o] = c[2]; b[o + 1] = c[1]; b[o + 2] = c[0];
    }
    return b;
  }
  let checking = null, today = null;   // today: the check couldn't be finished (a busy computer): not asked again until the panel is opened again
  const verdict = () => (setting('macSensesCheck') || {})[here()] || today;
  /** -> {hear, see, quality, at, detail}: what can be believed on this macOS. Kept, so it runs once. */
  function check(job = null) {
    const had = verdict();
    if (had) return Promise.resolve(had);
    if (checking) return checking;
    checking = (async () => {
      const r = { hear: false, see: false, quality: false, at: Date.now(), detail: '' }, bad = [], sr = 16000, n = sr * 6; let unfinished = false;
      try {
        for (const [what, f] of [['silence', i => (((i * 1103515245 + 12345) >>> 8) % 1000 / 1000 - 0.5) * 0.004], ['a tone', i => 0.2 * Math.sin(2 * Math.PI * 440 * i / sr)]]) {
          const s = await hearRaw(Float32Array.from({ length: n }, (_, i) => f(i)), sr, job); if (s.length) bad.push(`${what} was heard as ${s[0].type}`);
        }
        r.hear = !bad.length;
      } catch (e) { if (passOn(e)) throw e; unfinished = true; bad.push('hearing: ' + (e.message || e)); }
      try {
        const [a, b] = await seeRaw([[drawn(true), 'fq'], [drawn(false), 'fq']], job);
        r.see = a.faces.length === 1 && b.faces.length === 0; r.quality = r.see && a.quality != null && b.quality != null && a.quality > b.quality;
        if (!r.see) bad.push(`${a.faces.length} faces in the drawn face, ${b.faces.length} in the empty picture`);
      } catch (e) { if (passOn(e)) throw e; unfinished = true; bad.push('seeing: ' + (e.message || e)); }
      r.detail = bad.join('; ');
      if (unfinished) today = r; else US.settings.set('understand.macSensesCheck', { [here()]: r });   // only this macOS: an older one isn't coming back
      if (bad.length) US.log('info', 'This Mac’s own hearing or seeing isn’t used: the check didn’t pass', r.detail, 'understand');
      return r;
    })().finally(() => { checking = null; });
    return checking;
  }

  /** Something went wrong: written down, and after three in a row left alone until the panel is opened again. */
  function failed(what, e) { failures++; US.log('info', `This Mac’s own ${what} didn’t work${failures >= 3 ? ' three times: not used until the panel is opened again' : ''}`, String(e && e.message || e), 'understand'); }
  const usable = () => api.on() && failures < 3;

  const api = {
    VERSION, supported, on, check, KINDS, HEAR, SEE,
    /** Who hears, for a record – or null when this Mac doesn't (known without asking; the check may still say no). */
    ear() { if (!usable()) return null; const c = verdict(); return c && !c.hear ? null : { id: 'mac:' + here(), label: 'This Mac' }; },
    /** Can faces (and picture quality) be asked for? Runs the check the first time. -> {faces, quality} */
    async eyes(job) { if (!usable()) return { faces: false, quality: false }; const c = await check(job).catch(e => { if (e.code === 'CANCELLED') throw e; return {}; }); return { faces: !!c.see, quality: !!c.quality }; },
    pieces, join,
    /**
     * What is heard in one piece of a clip (see pieces). -> [{type, start, end, conf}] in seconds of the clip, or null
     * when it couldn't be done. Throws only when stopped.
     */
    async hear(data, sr, piece, { job = null } = {}) {
      if (!usable() || !(await check(job)).hear) return null;
      try { const r = place(await hearRaw(data.subarray(Math.floor(piece.from * sr), Math.floor(piece.to * sr)), sr, job), piece); failures = 0; return r; }
      catch (e) { if (passOn(e)) throw e; failed('hearing', e); return null; }
    },
    /**
     * pictures: [{crops: [jpeg Buffer, …] in the order of SEE.rects (the whole picture first)}]
     * -> [{faces: [[x, y, w, h]] as fractions from the top left, biggest first, quality: −1…1 or null}], or null.
     */
    async see(pictures, { job = null, faces: wantFaces = true, quality = true } = {}) {
      const can = await api.eyes(job); if ((wantFaces && !can.faces) || (!wantFaces && !can.quality)) return null;
      const list = [], at = [];
      for (const p of pictures) { at.push(list.length); (wantFaces ? p.crops : p.crops.slice(0, 1)).forEach((c, i) => list.push([c, (wantFaces ? 'f' : '') + (!i && quality && can.quality ? 'q' : '')])); }
      try {
        const r = await seeRaw(list, job); failures = 0;
        return pictures.map((p, i) => ({ faces: wantFaces ? faces(p.crops.map((c, k) => [SEE.rects[k], r[at[i] + k].faces])) : null, quality: r[at[i]].quality }));
      } catch (e) { if (passOn(e)) throw e; failed('seeing', e); return null; }
    },
    /** A picture on a canvas as the JPEGs see() wants. source: a <video>, an image or a canvas; w, h: its size in pixels. */
    crops(source, w, h, { faces: wantFaces = true, size = 640 } = {}) {
      return (wantFaces ? SEE.rects : SEE.rects.slice(0, 1)).map(R => {
        const sw = w * R[2], sh = h * R[3], k = Math.min(1, size / Math.max(sw, sh)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
        c.getContext('2d').drawImage(source, w * R[0], h * R[1], sw, sh, 0, 0, c.width, c.height);
        return Buffer.from(c.toDataURL('image/jpeg', 0.88).split(',')[1], 'base64');
      });
    },
    /** Stop what is running now (switched off, the panel closing). */
    stop() { if (running) running.stop(); },
    routes: { osascript },   // tests put stand-ins here
    _pure: { runs, sounds, steady, place, faces, drawn, hearRaw, seeRaw, here, reset() { failures = 0; checking = null; today = null; } }
  };
  window.addEventListener('beforeunload', () => api.stop());
  US.macSenses = api;
})();
