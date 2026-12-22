/* JMG Ultra Studio – Story › Interviews: tell the voices apart. Premiere's transcripts don't say who speaks, so each line
   gets a voice print from its own sound, on this computer (nothing is sent anywhere): the shape of the voice (MFCCs –
   mean and spread over the line's speech) and its pitch. Lines are grouped into voices per interview, the same voice is
   found again across interviews, and the editor names each voice once (“Ruth”) – every line of it follows. The maths is
   pure and unit-tested; reading the sound and changing Story's speakers is below.
   When the model for it is on this computer and chosen (Settings › Vision & listening models › Who is speaking), it says
   who speaks when instead (js/core/speakers.js), and only the naming, joining and undoing here are used. */
(function () {
  'use strict';
  const US = window.US;
  const S = () => US.story, D = () => US.dsp;
  if (US.addIcon) US.addIcon('voices', 'M3 8.5v3M6 6v8M9 8v4M12 4v12M15 7v6M18 9v2');

  /* ---------- a line's voice print ---------- */
  const SR = 16000, N = 512, HOP = 160, MELS = 26, CEPS = 12, F0_MIN = 70, F0_MAX = 400;
  let melBank = null, dctM = null;
  function tables() {
    if (melBank) return;
    const mel = f => 2595 * Math.log10(1 + f / 700), hz = m => 700 * (10 ** (m / 2595) - 1);
    const lo = mel(100), hi = mel(7600), pts = [];
    for (let i = 0; i < MELS + 2; i++) pts.push(Math.floor((N + 1) * hz(lo + (hi - lo) * i / (MELS + 1)) / SR));
    melBank = [];
    for (let m = 1; m <= MELS; m++) {
      const w = new Float64Array(N / 2 + 1);
      for (let k = pts[m - 1]; k < pts[m]; k++) w[k] = (k - pts[m - 1]) / Math.max(1, pts[m] - pts[m - 1]);
      for (let k = pts[m]; k <= pts[m + 1]; k++) w[k] = (pts[m + 1] - k) / Math.max(1, pts[m + 1] - pts[m]);
      melBank.push(w);
    }
    dctM = [];
    for (let c = 1; c <= CEPS; c++) { const r = new Float64Array(MELS); for (let m = 0; m < MELS; m++) r[m] = Math.cos(Math.PI * c * (m + 0.5) / MELS); dctM.push(r); }
  }

  /**
   * The sound of a stretch (from..to seconds of 16 kHz mono data) -> its statistics, kept so the interview's own average
   * can be taken off later: {n (speech frames), sum[12], sq[12], f0: [log pitch of voiced frames]} or null (no speech).
   * Only frames within 30 dB of the loudest count – pauses and breaths are left out.
   */
  function stats(data, from, to) {
    tables();
    const a = Math.max(0, Math.floor(from * SR)), b = Math.min(data.length, Math.floor(to * SR));
    if (b - a < N) return null;
    const win = D().hann(N), re = new Float64Array(N), im = new Float64Array(N), frames = [];
    for (let s = a; s + N <= b; s += HOP) {
      let e = 0;
      for (let i = 0; i < N; i++) { const v = data[s + i]; re[i] = v * win[i]; im[i] = 0; e += v * v; }
      D().fft(re, im);
      const pw = new Float64Array(N / 2 + 1);
      for (let k = 0; k <= N / 2; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
      frames.push({ e: 10 * Math.log10(e / N + 1e-12), pw });
    }
    if (!frames.length) return null;
    const top = Math.max(...frames.map(f => f.e)), sum = new Float64Array(CEPS), sq = new Float64Array(CEPS), f0 = [];
    let n = 0;
    const lm = new Float64Array(MELS);
    frames.forEach((f, idx) => {
      if (f.e < top - 30 || f.e < -70) return;
      for (let m = 0; m < MELS; m++) { let t = 0; const w = melBank[m]; for (let k = 0; k <= N / 2; k++) t += w[k] * f.pw[k]; lm[m] = Math.log(t + 1e-10); }
      for (let c = 0; c < CEPS; c++) { let t = 0; const r = dctM[c]; for (let m = 0; m < MELS; m++) t += r[m] * lm[m]; sum[c] += t; sq[c] += t * t; }
      n++;
      if (idx % 2 === 0) { const p = pitch(f.pw); if (p) f0.push(Math.log(p)); }
    });
    return n ? { n, sum: Array.from(sum), sq: Array.from(sq), f0 } : null;
  }
  /** Pitch of one frame from its power spectrum (autocorrelation = inverse FFT of the power) -> Hz, or 0 when unvoiced. */
  function pitch(pw) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let k = 0; k <= N / 2; k++) { re[k] = pw[k]; if (k && k < N / 2) re[N - k] = pw[k]; }
    D().fft(re, im); // a real, even spectrum: the forward transform gives the autocorrelation (times N)
    const r0 = re[0];
    if (!(r0 > 0)) return 0;
    const lo = Math.floor(SR / F0_MAX), hi = Math.min(N / 2, Math.ceil(SR / F0_MIN));
    let best = 0, lag = 0;
    for (let l = lo; l <= hi; l++) { const v = re[l] / r0; if (v > best) { best = v; lag = l; } }
    return best > 0.45 ? SR / lag : 0;
  }
  const median = a => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const MIN_FRAMES = 80; // ~0.8 s of speech: shorter lines are told by their neighbours
  /**
   * One interview's line statistics -> voice prints: {lineId: [12 means less the interview's average, 12 spreads, pitch]}.
   * Taking the interview's average off cancels the mic and room, so the same person matches across interviews.
   */
  function prints(lineStats) {
    const ids = Object.keys(lineStats).filter(id => lineStats[id] && lineStats[id].n >= 8);
    if (!ids.length) return {};
    const tot = new Float64Array(CEPS);
    let n = 0;
    for (const id of ids) { const s = lineStats[id]; for (let c = 0; c < CEPS; c++) tot[c] += s.sum[c]; n += s.n; }
    const avg = Array.from(tot, t => t / n), out = {};
    for (const id of ids) {
      const s = lineStats[id], mu = s.sum.map(x => x / s.n), sd = s.sq.map((x, c) => Math.sqrt(Math.max(0, x / s.n - mu[c] * mu[c])));
      const p = median(s.f0);
      out[id] = { v: mu.map((m, c) => m - avg[c]).concat(sd, [isFinite(p) ? p : NaN]), n: s.n };
    }
    return out;
  }

  /* ---------- grouping prints into voices ---------- */
  const PITCH_WEIGHT = 3;
  /** Scale every dimension the same (mean 0, spread 1 over these prints; a missing pitch becomes the average). -> {mu, sd} */
  function scaler(vs) {
    const d = vs[0].length, mu = new Array(d).fill(0), sd = new Array(d).fill(0), cnt = new Array(d).fill(0);
    for (const v of vs) v.forEach((x, i) => { if (isFinite(x)) { mu[i] += x; cnt[i]++; } });
    mu.forEach((x, i) => { mu[i] = cnt[i] ? x / cnt[i] : 0; });
    for (const v of vs) v.forEach((x, i) => { if (isFinite(x)) sd[i] += (x - mu[i]) ** 2; });
    sd.forEach((x, i) => { sd[i] = Math.sqrt(x / Math.max(1, cnt[i])) || 1; });
    return { mu, sd };
  }
  /** A print scaled and made unit length, so distances compare the shape of the voice, not how much was said. */
  function scaled(v, { mu, sd }) {
    const d = v.length, out = new Array(d);
    for (let i = 0; i < d; i++) out[i] = (isFinite(v[i]) ? (v[i] - mu[i]) / sd[i] : 0) * (i === d - 1 ? PITCH_WEIGHT : 1);
    const len = Math.sqrt(out.reduce((t, x) => t + x * x, 0)) || 1;
    return out.map(x => x / len);
  }
  const dist = (a, b) => { let t = 0; for (let i = 0; i < a.length; i++) t += (a[i] - b[i]) ** 2; return Math.sqrt(t); };
  function centroid(vs, ws) {
    const c = new Array(vs[0].length).fill(0); let W = 0;
    vs.forEach((v, j) => { const w = ws ? ws[j] : 1; W += w; v.forEach((x, i) => { c[i] += x * w; }); });
    const m = c.map(x => x / (W || 1)), len = Math.sqrt(m.reduce((t, x) => t + x * x, 0)) || 1;
    return m.map(x => x / len);
  }
  /** k-means from the most spread-out starting points, tried from a few first points (deterministic). -> {labels, centres} */
  function kmeans(vs, k, ws) {
    let best = null;
    const starts = Array.from(new Set([0, Math.floor(vs.length / 3), Math.floor(vs.length * 2 / 3), vs.length - 1]));
    for (const s0 of starts) {
      const centres = [vs[s0]];
      while (centres.length < k) { let far = -1, at = 0; vs.forEach((v, i) => { const d = Math.min(...centres.map(c => dist(v, c))); if (d > far) { far = d; at = i; } }); centres.push(vs[at]); }
      let labels = new Array(vs.length).fill(-1);
      for (let it = 0; it < 30; it++) {
        const next = vs.map(v => { let b = 0, bd = Infinity; centres.forEach((c, j) => { const d = dist(v, c); if (d < bd) { bd = d; b = j; } }); return b; });
        const same = next.every((x, i) => x === labels[i]);
        labels = next;
        for (let j = 0; j < k; j++) { const idx = vs.map((_, i) => i).filter(i => labels[i] === j); if (idx.length) centres[j] = centroid(idx.map(i => vs[i]), ws && idx.map(i => ws[i])); }
        if (same) break;
      }
      const cost = vs.reduce((t, v, i) => t + dist(v, centres[labels[i]]) ** 2 * (ws ? ws[i] : 1), 0);
      if (!best || cost < best.cost - 1e-9) best = { labels, centres: centres.slice(), cost };
    }
    return { labels: best.labels, centres: best.centres };
  }
  /** How well the groups stand apart: mean silhouette (−1..1). */
  function silhouette(vs, labels, k) {
    if (k < 2) return 0;
    if (vs.length > 500) { const step = vs.length / 500, pick = Array.from({ length: 500 }, (_, i) => Math.floor(i * step)); return silhouette(pick.map(i => vs[i]), pick.map(i => labels[i]), k); }
    let t = 0;
    vs.forEach((v, i) => {
      const per = new Array(k).fill(0), cnt = new Array(k).fill(0);
      vs.forEach((u, j) => { if (j !== i) { per[labels[j]] += dist(v, u); cnt[labels[j]]++; } });
      const own = cnt[labels[i]] ? per[labels[i]] / cnt[labels[i]] : 0;
      const other = Math.min(...per.map((p, j) => (j === labels[i] || !cnt[j] ? Infinity : p / cnt[j])));
      t += cnt[labels[i]] && isFinite(other) ? (other - own) / Math.max(own, other) : 0;
    });
    return t / vs.length;
  }
  /**
   * Do these groups really belong to different people? Scaling an interview to itself makes one person's small changes
   * look big, and on lines of a few seconds what's being said moves the voice's shape about as much as who says it.
   * So each pair of groups must differ in pitch by 2 semitones or more, or differ clearly in the shape of the voice
   * (≥ 0.8 of the spread among one group's lines, and ≥ 4 in all) and also be the one asking against the one
   * answering. (Measured on test voices: different people 8–16 apart, one person's halves 3–14 – shape alone can't tell.)
   */
  function apart(raws, labels, k, qs, at) { return notApart(raws, labels, k, qs, at).length === 0; }
  /**
   * The pairs of groups that don't stand apart (see apart), closest first: [[a, b], …]. at: each line's time – at an
   * event (speeches between songs, a panel) each person speaks a turn of several lines in a row, which a content split
   * of one person never does; that counts like asking against answering.
   */
  function notApart(raws, labels, k, qs, at) {
    const groups = Array.from({ length: k }, (_, j) => raws.map((v, i) => i).filter(i => labels[i] === j));
    const mean = g => { const c = new Array(CEPS).fill(0), f = []; g.forEach(i => { const v = raws[i]; for (let d = 0; d < CEPS; d++) c[d] += v[d] / g.length; if (isFinite(v[v.length - 1])) f.push(v[v.length - 1]); }); return { c, f0: median(f), q: qs ? g.filter(i => qs[i]).length / g.length : 0 }; };
    const spread = (g, m) => Math.sqrt(g.reduce((t, i) => t + raws[i].slice(0, CEPS).reduce((u, x, d) => u + (x - m.c[d]) ** 2, 0), 0) / g.length);
    const ms = groups.map(mean), sp = groups.map((g, j) => spread(g, ms[j]));
    const order = at ? raws.map((v, i) => i).sort((x, y) => at[x] - at[y]) : null, out = [];
    // both groups speak in turns of 3 lines or more (lines of only these two groups, in time order)
    const turns = (a, b) => {
      if (!order) return false;
      const runs = [0, 0], cnt = [0, 0]; let prev = -1;
      for (const i of order) { const l = labels[i] === a ? 0 : labels[i] === b ? 1 : -1; if (l < 0) continue; cnt[l]++; if (l !== prev) runs[l]++; prev = l; }
      return runs[0] > 0 && runs[1] > 0 && cnt[0] / runs[0] >= 3 && cnt[1] / runs[1] >= 3;
    };
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) {
      const semis = isFinite(ms[a].f0) && isFinite(ms[b].f0) ? 12 * Math.abs(ms[a].f0 - ms[b].f0) / Math.LN2 : 0;
      const d = Math.sqrt(ms[a].c.reduce((t, x, i) => t + (x - ms[b].c[i]) ** 2, 0)), shape = d / (Math.sqrt((sp[a] ** 2 + sp[b] ** 2) / 2) || 1);
      const asks = Math.abs(ms[a].q - ms[b].q) >= 0.5;
      if (semis < 2 && !(shape >= 0.8 && d >= 4 && (asks || turns(a, b)))) out.push({ a, b, d });
    }
    return out.sort((x, y) => x.d - y.d).map(x => [x.a, x.b]);
  }
  const SPLIT = 0.12; // the groups must stand apart at least this well, or it's one voice
  /**
   * One interview's prints (scaled) -> its voices: [{centre, ids}] (2–4 voices when they stand apart, else 1).
   * Each voice must hold at least 4% of the speech, so a cough or a laugh doesn't become a person.
   */
  function voicesIn(ps, maxVoices = 12) {
    const ids = Object.keys(ps).filter(id => ps[id].n >= MIN_FRAMES);
    if (ids.length < 4) return ids.length ? [{ centre: centroid(ids.map(id => ps[id].s)), ids }] : [];
    const vs = ids.map(id => ps[id].s), ws = ids.map(id => ps[id].n), all = ws.reduce((a, b) => a + b, 0);
    let best = { k: 1, score: SPLIT, labels: new Array(ids.length).fill(0), centres: [centroid(vs, ws)] };
    const raws = ids.map(id => ps[id].raw), qs = ids.map(id => !!ps[id].q), at = ids.every(id => isFinite(ps[id].at)) ? ids.map(id => ps[id].at) : null;
    const tried = new Set();
    for (let k = 2; k <= Math.min(maxVoices, ids.length - 1); k++) {
      const r = kmeans(vs, k, ws);
      let labels = r.labels.slice(), kk = k;
      // groups that are one person after all are joined (the closest first), rather than losing the whole split
      for (;;) {
        const share = Array.from({ length: kk }, (_, j) => labels.reduce((t, l, i) => t + (l === j ? ws[i] : 0), 0) / all);
        const tiny = share.findIndex(x => x < 0.02);
        let pair = null;
        if (tiny >= 0) {   // a cough or a laugh isn't a person: into the nearest group
          const c = centroid(vs.filter((_, i) => labels[i] === tiny));
          let bd = Infinity; for (let j = 0; j < kk; j++) if (j !== tiny) { const idx = vs.map((_, i) => i).filter(i => labels[i] === j); if (!idx.length) continue; const dd = dist(c, centroid(idx.map(i => vs[i]))); if (dd < bd) { bd = dd; pair = [j, tiny]; } }
        } else pair = notApart(raws, labels, kk, qs, at)[0];
        if (!pair || kk < 2) break;
        const [keep, gone] = pair[0] < pair[1] ? pair : [pair[1], pair[0]];
        labels = labels.map(l => (l === gone ? keep : l > gone ? l - 1 : l)); kk--;
      }
      if (kk < 2) continue;
      const sig = labels.join(',');
      if (tried.has(sig)) continue;
      tried.add(sig);
      const centres = Array.from({ length: kk }, (_, j) => { const idx = vs.map((_, i) => i).filter(i => labels[i] === j); return centroid(idx.map(i => vs[i]), idx.map(i => ws[i])); });
      const sc = silhouette(vs, labels, kk) - (kk - 2) * 0.01; // a little against more voices than needed
      if (sc > best.score) best = { k: kk, score: sc, labels, centres };
    }
    return best.centres.map((c, j) => ({ centre: c, ids: ids.filter((_, i) => best.labels[i] === j) })).filter(v => v.ids.length);
  }
  /** The nearest voice for every print (short lines too). -> {lineId: {voice index, sure 0..1}} */
  function assign(ps, centres) {
    const out = {};
    for (const id of Object.keys(ps)) {
      const ds = centres.map(c => dist(ps[id].s, c)), order = ds.map((d, j) => j).sort((a, b) => ds[a] - ds[b]);
      const sure = centres.length < 2 ? 1 : Math.max(0, Math.min(1, (ds[order[1]] - ds[order[0]]) / (ds[order[1]] || 1) * 2));
      out[id] = { voice: order[0], sure: ps[id].n >= MIN_FRAMES ? sure : sure * 0.6 };
    }
    return out;
  }
  const SAME = 0.55; // voices from different interviews this close sound like the same person (offered as “Same as…?”)
  // Joined across interviews without asking: only the interviewer (found by the questions). Two interviewees with
  // similar voices were joined in real tests, so the editor joins those with one click (“Same as…?”) instead.
  const AUTO_SAME = 0;
  /**
   * Voices from all interviews -> people: [{centre, members: [{iv, j}]}]. The closest pairs are joined first; two voices
   * of the same interview are never joined (they were told apart there).
   */
  function across(perInterview, same = SAME) {
    let groups = [];
    perInterview.forEach((vs, iv) => vs.forEach((v, j) => groups.push({ centre: v.centre, members: [{ iv, j }], w: v.ids.length, asks: !!v.asks })));
    // the one asking the questions is the same interviewer in every interview
    const askers = groups.filter(g => g.asks);
    if (askers.length > 1) groups = groups.filter(g => !g.asks).concat([{ centre: centroid(askers.map(g => g.centre), askers.map(g => g.w)), members: askers.flatMap(g => g.members), w: askers.reduce((t, g) => t + g.w, 0), asks: true }]);
    for (;;) {
      let bi = -1, bj = -1, bd = same;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        const A = groups[i], B = groups[j];
        if (A.members.some(a => B.members.some(b => b.iv === a.iv))) continue;
        const d = dist(A.centre, B.centre);
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
      if (bi < 0) break;
      const A = groups[bi], B = groups[bj];
      groups[bi] = { centre: centroid([A.centre, B.centre], [A.w, B.w]), members: A.members.concat(B.members), w: A.w + B.w, asks: A.asks || B.asks };
      groups.splice(bj, 1);
    }
    return groups.sort((a, b) => b.members.length - a.members.length || b.w - a.w);
  }
  /**
   * Which voice is the interviewer: the one asking questions – in the most interviews, with the most question lines.
   * lines: [{voice, text}] -> voice key or null.
   */
  function interviewer(lines, isQuestion) {
    const by = new Map();
    for (const l of lines) { const v = by.get(l.voice) || { q: 0, n: 0 }; v.n++; if (isQuestion(l.text)) v.q++; by.set(l.voice, v); }
    let best = null, bs = 0.25;
    for (const [k, v] of by) { const s = v.q / v.n; if (v.n >= 3 && s > bs) { bs = s; best = k; } }
    return best;
  }

  /**
   * The whole step, pure: per interview {key, prints: {lineId: {v, n}}, questions?: {lineId: true}} ->
   * {voices: [{key, centre, interviews}], lines: {lineId: {voice, sure}}, scale, interviewer}.
   * Voices are told apart within each interview, scaled to that interview (the room is the same, so small differences
   * count). Across interviews the room changes the sound about as much as a different person does, so only voices
   * that are very close are joined – and the one asking the questions in each interview is the interviewer, joined
   * by that. old: an earlier result's voices, so a voice keeps its key (and its name).
   */
  function solve(interviews, { old = [], same = AUTO_SAME } = {}) {
    const flat = [];
    interviews.forEach(t => Object.values(t.prints).forEach(p => flat.push(p.v)));
    if (!flat.length) return { voices: [], lines: {}, scale: null, interviewer: null };
    const sc = scaler(flat);
    const found = interviews.map(t => {
      const own = Object.values(t.prints).map(p => p.v), sc1 = own.length > 3 ? scaler(own) : sc, ps = {};
      for (const [id, p] of Object.entries(t.prints)) ps[id] = { s: scaled(p.v, sc1), g: scaled(p.v, sc), n: p.n, raw: p.v, q: !!(t.questions && t.questions[id]), at: t.times ? t.times[id] : NaN };
      const vs = voicesIn(ps);
      // each voice's place among all interviews, and how much of it is questions
      vs.forEach(v => {
        v.g = centroid(v.ids.map(id => ps[id].g), v.ids.map(id => ps[id].n));
        v.q = v.ids.filter(id => t.questions && t.questions[id]).length / v.ids.length;
      });
      const asker = vs.length > 1 ? vs.slice().sort((x, y) => y.q - x.q)[0] : null;
      if (asker && asker.q >= 0.3) asker.asks = true;
      return { ps, vs };
    });
    const people = across(found.map(f => f.vs.map(v => ({ centre: v.g, ids: v.ids, asks: v.asks }))), same);
    const used = new Set();
    let next = Math.max(0, ...old.map(v => +(/(\d+)$/.exec(v.key) || [0, 0])[1])) + 1;
    const voices = people.map(p => {
      const near = old.filter(o => !used.has(o.key) && o.centre && o.centre.length === p.centre.length && !!o.asks === !!p.asks).map(o => ({ o, d: dist(o.centre, p.centre) })).sort((a, b) => a.d - b.d)[0];
      // the voice heard before keeps its key (and so its name) – recognised at the “sounds like” distance
      const key = near && (near.d < SAME || (p.asks && near.o.asks)) ? near.o.key : `Voice ${next++}`;
      used.add(key);
      return { key, centre: p.centre, asks: !!p.asks, interviews: Array.from(new Set(p.members.map(m => interviews[m.iv].key))), members: p.members };
    });
    const lines = {};
    found.forEach((f, iv) => {
      const mine = voices.map(v => ({ v, m: v.members.find(m => m.iv === iv) })).filter(x => x.m);
      if (!mine.length) return;
      const got = assign(f.ps, mine.map(x => f.vs[x.m.j].centre));
      const asker = mine.find(x => x.v.asks);
      for (const [id, a] of Object.entries(got)) {
        // a question the sound can't place (unsure) goes to the voice asking the questions in this interview
        if (asker && f.ps[id] && f.ps[id].q && a.sure < 0.3 && mine[a.voice].v !== asker.v) { lines[id] = { voice: asker.v.key, sure: 0.3 }; continue; }
        lines[id] = { voice: mine[a.voice].v.key, sure: Math.round(a.sure * 100) / 100 };
      }
    });
    const ask = voices.find(v => v.asks);
    return { voices: voices.map(v => ({ key: v.key, asks: v.asks, centre: v.centre.map(x => Math.round(x * 1e4) / 1e4), interviews: v.interviews })), lines, scale: sc, interviewer: ask ? ask.key : null };
  }
  const voiceNo = key => +(/^Voice (\d+)$/.exec(key) || [0, 0])[1];
  /**
   * The same, from a model that heard who speaks when. interviews: [{key, lines, turns, questions, heard (stands for
   * what was heard: the same sound and model give the same numbers)}]; old: the voices of before; people: {heard#person:
   * voice} as kept then – so a person keeps their voice, with its name and whatever the editor joined it to; taken: voice
   * keys not to give out again. A person not met before takes the voice most of their lines had, if nobody else in that
   * interview did more; the ones asking the questions are one interviewer, as above.
   * -> {voices, lines, interviewer, people, unsure: the lines nobody clearly says}
   */
  function solveHeard(interviews, { old = [], people = {}, taken = [], map = (US.speakers || {}).mapLines } = {}) {
    let next = Math.max(0, ...old.map(v => voiceNo(v.key)), ...taken.map(voiceNo)) + 1;
    const known = new Set(old.map(v => v.key)), wasAsker = (old.find(v => v.asks) || {}).key, unsure = [], lines = {}, all = [];
    for (const t of interviews) {
      const says = map(t.lines, t.turns), who = new Map();
      for (const l of t.lines) {
        const a = says[l.id]; if (!a) { unsure.push(l.id); continue; }
        if (!who.has(a.who)) who.set(a.who, { iv: t, id: t.heard + '#' + a.who, secs: 0, n: 0, q: 0, had: new Map(), ls: [], key: '' });
        const p = who.get(a.who), secs = Math.max(0.01, l.end - l.start);
        p.secs += secs; p.n++; if (t.questions && t.questions[l.id]) p.q++; p.ls.push([l.id, a.sure]);
        if (known.has(l.speaker)) p.had.set(l.speaker, (p.had.get(l.speaker) || 0) + secs);
      }
      const ps = Array.from(who.values()), used = new Set();
      const give = (p, key) => { p.key = key; used.add(key); };
      for (const p of ps) if (known.has(people[p.id])) give(p, people[p.id]);   // two of them joined by the editor stay joined
      const asker = ps.length > 1 ? ps.slice().sort((a, b) => b.q / b.n - a.q / a.n)[0] : null;
      if (asker && asker.q / asker.n >= 0.3) asker.asks = true;
      const had = ps.flatMap(p => (p.key ? [] : Array.from(p.had, ([key, secs]) => ({ p, key, secs })))).filter(x => x.secs >= x.p.secs / 2).sort((a, b) => b.secs - a.secs);
      for (const x of had) if (!x.p.key && !used.has(x.key)) give(x.p, x.key);
      all.push(...ps); t.used = used;
    }
    const askers = all.filter(p => p.asks), one = (askers.find(p => p.key === wasAsker) || askers.find(p => p.key) || {}).key || (askers.length ? (known.has(wasAsker) ? wasAsker : `Voice ${next++}`) : '');
    for (const p of askers) if (!p.key && !p.iv.used.has(one)) { p.key = one; p.iv.used.add(one); }
    const voices = [], kept = {};
    for (const p of all) {
      if (!p.key) p.key = `Voice ${next++}`;
      kept[p.id] = p.key;
      let v = voices.find(x => x.key === p.key); if (!v) voices.push(v = { key: p.key, asks: false, interviews: [] });
      if (p.asks && p.key === one) v.asks = true;
      if (!v.interviews.includes(p.iv.key)) v.interviews.push(p.iv.key);
      for (const [id, sure] of p.ls) lines[id] = { voice: p.key, sure };
    }
    for (const t of interviews) delete t.used;
    voices.sort((a, b) => b.interviews.length - a.interviews.length);
    return { voices, lines, interviewer: (voices.find(v => v.asks) || {}).key || null, people: kept, unsure };
  }
  /** What solve found, with the voice keys (and so the names) the same lines had before: the model's voices have no prints to know them by. ts: the interviews, with their lines. */
  function keepKeys(res, ts, old) {
    const known = new Set(old.map(v => v.key)), had = new Map(), total = new Map(), to = new Map(), used = new Set(res.voices.map(v => v.key).filter(k => known.has(k)));
    for (const t of ts) for (const l of t.lines) { const a = res.lines[l.id]; if (!a) continue; const secs = l.end - l.start; total.set(a.voice, (total.get(a.voice) || 0) + secs); if (known.has(l.speaker)) { const k = a.voice + '|' + l.speaker; had.set(k, (had.get(k) || 0) + secs); } }
    for (const [k, secs] of Array.from(had).sort((a, b) => b[1] - a[1])) { const [now, was] = k.split('|'); if (known.has(now) || to.has(now) || used.has(was) || secs < total.get(now) / 2) continue; to.set(now, was); used.add(was); }
    const name = k => to.get(k) || k;
    return Object.assign({}, res, { voices: res.voices.map(v => Object.assign({}, v, { key: name(v.key) })), lines: Object.fromEntries(Object.entries(res.lines).map(([id, a]) => [id, Object.assign({}, a, { voice: name(a.voice) })])), interviewer: res.interviewer && name(res.interviewer) });
  }
  /** Voices of other interviews that sound like this one, closest first: [{key, d}] (for “Same person?”). */
  function soundsLike(voices, key, max = 3) {
    const me = voices.find(v => v.key === key);
    if (!me || !me.centre) return [];
    return voices.filter(v => v !== me && v.centre && v.centre.length === me.centre.length && !v.interviews.some(k => me.interviews.includes(k)))
      .map(v => ({ key: v.key, d: Math.round(dist(v.centre, me.centre) * 100) / 100 })).sort((a, b) => a.d - b.d).slice(0, max);
  }

  /* ---------- in the panel: read the sound, then change Story's speakers ---------- */
  function cachePath(t, item) {
    const path = require('path');
    return path.join(US.fsx.cacheDir ? US.fsx.cacheDir() : US.fsx.tempDir(), `voices-${US.fsx.hash((item.path || item.id) + '|' + US.fsx.mediaKey(item.path || '') + '|' + t.lines.length + '|' + (t.lines[0] && t.lines[0].id) + '|v1')}.json`);
  }
  /** Line statistics for one interview, from the cache or by reading its sound. */
  async function statsFor(job, t, item) {
    const fs = require('fs'), file = cachePath(t, item);
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* not read yet */ }
    const a = await US.audio.forItem(item, { job, targetRate: SR });
    const off = a.offset || 0, out = {};
    job.set({ who: 'computer', msg: `Listening to the voices in ${t.name}` });
    for (let i = 0; i < t.lines.length; i++) {
      const l = t.lines[i];
      out[l.id] = stats(a.data, l.start - off, l.end - off);
      if (i % 40 === 39) { job.check(); await new Promise(r => setTimeout(r, 0)); }
    }
    try { fs.writeFileSync(file, JSON.stringify(out)); } catch (e) { /* the cache is a convenience */ }
    return out;
  }
  const isQuestion = text => /\?\s*["”')]*\s*$/.test(String(text || '')) || (US.transcript && (!!US.transcript.askedQuestion(text) || (US.transcript.asks && US.transcript.asks(text))));

  /**
   * Listen to every linked interview and give each line its voice. The lines' old speakers are kept (undo puts them
   * back); voice names the editor gave earlier stay with their voices. -> {voices, summary}
   */
  async function listen(job, { keys = null } = {}) {
    S().loadState();
    const st = S().state(), ts = st.transcripts.filter(t => (t.lines || []).length && (!keys || keys.includes(t.key)));
    if (!ts.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no transcripts yet.', action: 'Read or import them in Story › 1 Interviews first.' });
    const ids = await S().resolveItems(ts), clips = await US.host.call('storyClips', {}).catch(() => []), byId = new Map((clips || []).map(c => [c.id, c]));
    const got = [], skipped = [], model = US.speakers ? US.speakers.on() : null;
    let why = null;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i], id = ids.get(t.key);
      job.check(); job.progress(i / ts.length);
      if (!id) { skipped.push(t.name); continue; }
      job.set({ who: 'computer', msg: `Listening to ${t.name} (${i + 1} of ${ts.length})` });
      const questions = {};
      const times = {};
      for (const l of t.lines) { if (isQuestion(l.text)) questions[l.id] = true; times[l.id] = l.start; }
      const item = Object.assign({ id, name: t.name, path: t.path }, byId.get(id) || {});
      try {
        if (model) { const r = await US.speakers.forItem(item, { job, model }); if (r.turns.length) got.push({ key: t.key, t, questions, lines: t.lines, turns: r.turns, heard: r.key }); else skipped.push(t.name); }
        else got.push({ key: t.key, t, questions, times, prints: prints(await statsFor(job, t, item)) });
      } catch (e) { if (e && e.code === 'CANCELLED') throw e; skipped.push(t.name); if (e && e.code === 'AI_FAILED') why = e; US.log('warn', `Voices: couldn’t read the sound of ${t.name}`, String(e && (e.title || e.message)), 'story'); }
    }
    if (!got.length && why) throw why;   // the model itself couldn't: its own message says what to do
    if (!got.length) throw new US.UserError('NOT_FOUND', { title: 'Couldn’t hear any of the interviews.', action: 'Link each transcript to its clip in Story › 1 Interviews › Interviews and speakers, then try again.', detail: skipped.join(', ') });
    const prev = st.voiceID || {}, old = prev.voices || [], heardNow = got.map(g => g.t);
    const res = model ? solveHeard(got, { old, people: prev.people, taken: Object.keys(st.speakers || {}) }) : prev.people ? keepKeys(solve(got, { old }), heardNow, old) : solve(got, { old });
    apply(st, heardNow, res);
    const ask = res.interviewer;
    if (model) {
      // a line nobody clearly says stays as it was – unless what it had was a voice that isn't one any more
      const now = new Set(res.voices.map(v => v.key)), gone = new Set(old.map(v => v.key).filter(k => !now.has(k)));
      for (const t of heardNow) for (const l of t.lines) if (!res.lines[l.id] && gone.has(l.speaker) && 'speakerWas' in l) { l.speaker = l.speakerWas; delete l.speakerWas; delete l.voiceSure; }
      // the voices of interviews that weren't heard this time stay too
      for (const v of old) { const left = v.interviews.filter(k => !heardNow.some(t => t.key === k) && st.transcripts.some(t => t.key === k)), v2 = res.voices.find(x => x.key === v.key); if (left.length) { if (v2) v2.interviews = Array.from(new Set(v2.interviews.concat(left))); else res.voices.push(Object.assign({}, v, { interviews: left })); } }
    }
    st.voiceID = Object.assign({ at: Date.now(), voices: res.voices, scale: res.scale || null, interviewer: ask, skipped }, model ? { by: model.name, people: Object.assign({}, prev.people, res.people) } : {});
    if (ask && st.speakers[ask] && st.speakers[ask].name === ask) st.speakers[ask].name = 'Interviewer';
    S().reindex(); S().save();
    const n = res.voices.length;
    return { voices: res.voices, summary: `${US.plural(n, 'voice')} in ${US.plural(got.length, 'interview')}${skipped.length ? ` · ${skipped.length} not heard` : ''}${res.unsure && res.unsure.length ? ` · ${US.plural(res.unsure.length, 'line')} not clear, left as ${res.unsure.length === 1 ? 'it was' : 'they were'}` : ''}` };
  }
  /** Give the lines their voices (keeping what they had before, once) and make sure each voice has a speaker entry. */
  function apply(st, ts, res) {
    for (const t of ts) for (const l of t.lines) {
      const a = res.lines[l.id];
      if (!a) continue;
      if (!('speakerWas' in l)) l.speakerWas = l.speaker || '';
      l.speaker = a.voice; l.voiceSure = a.sure;
    }
    st.speakers = st.speakers || {};
    res.voices.forEach((v, i) => { if (!st.speakers[v.key]) st.speakers[v.key] = { name: v.key, color: (Object.keys(st.speakers).length + i) % 8 }; });
  }
  /** Put every line's speaker back as it was before voices were told apart. */
  function undo() {
    S().loadState();
    const st = S().state();
    let n = 0;
    for (const t of st.transcripts) for (const l of t.lines || []) if ('speakerWas' in l) { l.speaker = l.speakerWas; delete l.speakerWas; delete l.voiceSure; n++; }
    for (const v of (st.voiceID && st.voiceID.voices) || []) delete st.speakers[v.key];
    delete st.voiceID;
    S().reindex(); S().save();
    return n;
  }
  /** Two voices are the same person: move every line of `from` to `to`. */
  function merge(from, to) {
    const st = S().state();
    if (from === to) return 0;
    let n = 0;
    for (const t of st.transcripts) for (const l of t.lines || []) if (l.speaker === from) { l.speaker = to; n++; }
    if (st.voiceID) {
      const vs = st.voiceID.voices, a = vs.find(v => v.key === from), b = vs.find(v => v.key === to);
      if (a && b) { b.interviews = Array.from(new Set(b.interviews.concat(a.interviews))); st.voiceID.voices = vs.filter(v => v !== a); }
      if (st.voiceID.interviewer === from) { st.voiceID.interviewer = to; if (b) b.asks = true; }
      for (const [k, v] of Object.entries(st.voiceID.people || {})) if (v === from) st.voiceID.people[k] = to;   // and they stay one when listened to again
    }
    delete st.speakers[from];
    S().reindex(); S().save();
    return n;
  }
  /** One line said by someone else: give it that voice. */
  function setLine(lineId, voice) {
    const l = S().lineOf(lineId);
    if (!l) return false;
    if (!('speakerWas' in l)) l.speakerWas = l.speaker || '';
    l.speaker = voice; l.voiceSure = 1;
    S().reindex(); S().save();
    return true;
  }
  /** A clear line of each voice to hear it by (long and sure), per voice key. */
  function samples(st) {
    const out = {};
    for (const t of st.transcripts) for (const l of t.lines || []) {
      if (!l.speaker || !('speakerWas' in l)) continue;
      const len = l.end - l.start, s = (l.voiceSure == null ? 0.5 : l.voiceSure) * Math.min(len, 12);
      const cur = out[l.speaker];
      if (!cur || s > cur.s) out[l.speaker] = { s, line: l, t };
    }
    return out;
  }

  /* ---------- the card in Story › 1 Interviews › Interviews and speakers ---------- */
  /**
   * The button that tells voices apart and, once it has, every voice: its name, a line to hear it by, how many lines,
   * “Same person as…” and Undo. o: {render, speakerColor, speakerName, list (Story's own speaker list, shown before)}.
   */
  /* ---------- the names into Premiere's own transcripts ---------- */
  // Add-ons can't write Premiere's transcripts (only Premiere's newer UXP plug-ins can), but its Text panel imports a
  // transcript file (Text panel › Transcript › … › Import). So each interview is written in Premiere's own transcript
  // format – the words and their times as they are, now with the speakers' names – to bring in with two clicks. Resolve
  // gets subtitles with the names (“RUTH: …”).
  /** A steady id for a speaker's name, in the form Premiere uses (8-4-4-4-12 hex). */
  function speakerId(name) {
    const hex = require('crypto').createHash('md5').update('us-speaker:' + String(name)).digest('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }
  const r2 = x => Math.round(x * 100) / 100;
  /**
   * An interview as Premiere's transcript JSON: {language, segments:[{start, duration, speaker, language, words:[…]}],
   * speakers:[{id, name}]}. One segment per line; word times from the line (exact when Premiere gave them, else spread
   * over the line). nameOf(line) -> the speaker's name.
   */
  function premiereTranscript(t, nameOf) {
    const T = US.transcript, language = String(t.language || 'en-us').toLowerCase(), speakers = new Map(), segments = [];
    for (const l of (t.lines || []).slice().sort((a, b) => a.start - b.start)) {
      const words = T.wordTimes(l).words.filter(w => String(w.text).trim());
      if (!words.length) continue;
      const name = String(nameOf(l) || 'Unknown').trim() || 'Unknown';
      if (!speakers.has(name)) speakers.set(name, speakerId(name));
      const ws = words.map((w, i) => ({ confidence: 1, duration: r2(Math.max(0.01, w.e - w.s)), eos: i === words.length - 1 || /[.?!…]["”’)]?$/.test(w.text), start: r2(w.s), tags: [], text: String(w.text).replace(/ /g, ' '), type: 'word' }));
      segments.push({ duration: r2(ws[ws.length - 1].start + ws[ws.length - 1].duration - ws[0].start), language, speaker: speakers.get(name), start: ws[0].start, words: ws });
    }
    return { language, segments, speakers: Array.from(speakers, ([name, id]) => ({ id, name })) };
  }
  /** Subtitles with the speaker's name before each line (“RUTH: …”), for Resolve's subtitle track. */
  function namedSRT(t, nameOf) {
    const ts = x => { const ms = Math.max(0, Math.round(x * 1000)), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
    return (t.lines || []).slice().sort((a, b) => a.start - b.start).filter(l => String(l.text || '').trim())
      .map((l, i) => `${i + 1}\n${ts(l.start)} --> ${ts(l.end)}\n${String(nameOf(l) || '').trim() ? String(nameOf(l)).trim().toUpperCase() + ': ' : ''}${String(l.text).trim()}\n`).join('\n');
  }
  /** Where the files go: next to the project (“JMG Ultra Studio/Transcripts with speakers”), else Ultra Studio's own folder. */
  function namedDir() {
    const path = require('path'), proj = S().sharedProjectPath ? S().sharedProjectPath() : '';
    return US.fsx.ensureDir(proj ? path.join(path.dirname(proj), 'JMG Ultra Studio', 'Transcripts with speakers') : path.join(US.fsx.dataDir, 'Transcripts with speakers'));
  }
  /** Write every interview's file (Premiere: .json; Resolve: .srt). -> {dir, files:[{t, file, speakers}]} */
  function exportNamed({ dir = namedDir(), resolve = US.app && US.app.is && US.app.is('resolve'), keys = null } = {}) {
    const path = require('path'), fs = require('fs'), st = S().state(), out = [];
    const nameOf = l => (l.speaker ? S().speakerName(l.speaker) : '');
    for (const t of st.transcripts || []) {
      if (!(t.lines || []).length || (keys && !keys.includes(t.key))) continue;
      const base = String(t.name || t.key).replace(/[\\/:*?"<>|]/g, '').slice(0, 80) || t.key;
      const file = path.join(dir, base + (resolve ? ' – speakers.srt' : ' – speakers.json'));
      const body = resolve ? namedSRT(t, nameOf) : JSON.stringify(premiereTranscript(t, nameOf));
      fs.writeFileSync(file, body, 'utf8');
      out.push({ t, file, speakers: [...new Set(t.lines.map(nameOf).filter(Boolean))] });
    }
    if (!out.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no transcripts yet.', action: 'Read or add the transcripts in Story › 1 Interviews first.' });
    return { dir, files: out };
  }
  /** Write the files, then show how to bring each one in (with a button that opens the interview in the Source Monitor). */
  async function namesToEditor({ keys = null, title = '' } = {}) {
    const h = US.h, ui = US.ui, path = require('path'), res = US.app && US.app.is && US.app.is('resolve');
    const r = exportNamed({ keys });
    const unnamed = r.files.filter(f => f.speakers.some(n => /^(Voice|Speaker) \d+$/.test(n)));
    const rows = r.files.map(f => h('div.row.story-named', h('span.grow', h('b', f.t.name), h('span.field-hint', ` – ${f.speakers.join(', ') || 'no speakers'}`)),
      res ? null : ui.button('Open in Source', { small: true, kind: 'ghost', title: 'Opens this interview in the Source Monitor, ready for the Text panel', onClick: () => { const l = (f.t.lines || [])[0]; if (l) S().openInSource(l); } })));
    const steps = res
      ? h('ol', h('li', 'In Resolve: File › Import › Subtitle…, and choose the interview’s “– speakers.srt” file from the folder that opens.'), h('li', 'Drag it onto the timeline over the interview: every subtitle starts with who is speaking.'))
      : h('ol', h('li', 'Press “Open in Source” next to an interview.'), h('li', 'In Premiere’s Text panel › Transcript, open the … menu › Import › Import transcript… and choose that interview’s “– speakers.json” file from the folder that opens.'), h('li', 'The transcript is the same words and times as before, now with the names – Captions made from it, and Text-Based Editing, show them too (if the Text panel doesn’t show the names, look in its … menu › Transcript view options). The “um”s and “uh”s Story leaves out aren’t in it, so Premiere’s filler-word removal won’t find them in that interview.'));
    US.app.reveal(r.dir);
    await ui.modal({ title: title || (res ? 'Subtitles with the speakers’ names are ready' : 'The names are ready for Premiere’s transcripts'), wide: true,
      body: h('div', h('p', `${US.plural(r.files.length, 'file')} saved in ${path.basename(path.dirname(r.dir)) === 'JMG Ultra Studio' ? 'the “JMG Ultra Studio / Transcripts with speakers” folder next to your project' : r.dir}. ${res ? 'Resolve doesn’t let add-ons change its transcripts, so they’re subtitles with the names.' : 'Add-ons can’t write into Premiere’s transcripts directly, so bring each one in from the Text panel – two clicks per interview.'}`),
        unnamed.length ? ui.note(`Some voices still have no name (${[...new Set(unnamed.flatMap(f => f.speakers.filter(n => /^(Voice|Speaker) \d+$/.test(n))))].slice(0, 4).join(', ')}). Name them above and press this again first.`, 'warn') : null,
        steps, h('div', ...rows)),
      buttons: [{ label: 'Done', value: true, kind: 'primary' }] });
    return { summary: `${US.plural(r.files.length, 'transcript')} with speakers’ names saved – bring each in from ${res ? 'File › Import › Subtitle' : 'the Text panel › … › Import › Import transcript…'}`, dir: r.dir };
  }

  function card({ render, speakerColor, speakerName, list }) {
    const h = US.h, ui = US.ui, st = S().state(), vid = st.voiceID;
    const go = () => US.jobs.run({ title: 'Telling the voices apart', tool: 'story' }, job => listen(job)).then(r => { if (r) { ui.toast({ type: 'ok', title: r.summary, text: 'Name each voice once – every line of it follows.', timeout: 4000 }); render(); } });
    const model = US.speakers && US.speakers.on();
    const how = h('div.field-hint', model ? `${model.name} listens to each interview on this computer and gives every line its speaker – nothing is sent anywhere. It takes a few seconds per hour of interview on a recent computer, once its sound has been read. A line it isn’t sure of stays as it is.` : 'Listens to each interview on this computer and gives every line its voice – nothing is sent anywhere. The first time takes about a minute per hour of interview; after that it’s instant.');
    if (!vid) return h('div.story-voices', list, h('div.row', { style: { marginTop: '8px' } }, ui.button('Tell the voices apart', { small: true, kind: 'secondary', icon: 'voices', onClick: go })), how);
    const count = new Map(), lowSure = new Map();
    for (const t of st.transcripts) for (const l of t.lines || []) { count.set(l.speaker, (count.get(l.speaker) || 0) + 1); if (l.voiceSure != null && l.voiceSure < 0.25) lowSure.set(l.speaker, (lowSure.get(l.speaker) || 0) + 1); }
    const vs = vid.voices.filter(v => count.get(v.key)), smp = samples(st), others = v => vs.filter(x => x.key !== v.key);
    const ivName = k => { const i = st.transcripts.findIndex(t => t.key === k); return i < 0 ? '' : st.transcripts[i].name; };
    const rows = vs.map(v => {
      const sm = smp[v.key], like = soundsLike(vs, v.key, 1)[0];
      const sel = ui.select({ options: [{ value: '', label: 'Same person as…' }].concat(others(v).map(o => ({ value: o.key, label: speakerName(o.key) }))), value: '', onChange: to => {
        if (!to) return;
        const n = merge(v.key, to);
        ui.toast({ type: 'ok', title: `${US.plural(n, 'line')} now ${speakerName(to)}`, timeout: 2500 }); render();
      } });
      return h('div.story-voice',
        h('div.row', h('span.swatch', { style: { background: speakerColor(v.key) } }),
          h('div.grow', ui.input({ value: speakerName(v.key), placeholder: v.key, onInput: val => { st.speakers[v.key].name = val.trim() || v.key; S().save(); } })),
          sm ? h('button.icon-btn', { title: `Hear ${speakerName(v.key)}: “${String(sm.line.text).slice(0, 80)}”`, onclick: async () => { try { await S().cueLine(sm.line); } catch (e) { ui.showError(e); } } }, US.icon('play', 15)) : null),
        h('div.row.story-voice-sub', h('span.field-hint.grow', `${v.asks ? 'Asks the questions · ' : ''}${US.plural(count.get(v.key) || 0, 'line')} · ${v.interviews.length > 2 ? US.plural(v.interviews.length, 'interview') : v.interviews.map(ivName).join(', ')}${lowSure.get(v.key) ? ` · ${lowSure.get(v.key)} unsure` : ''}`),
          like && like.d < 0.9 && !v.asks ? ui.button(`Same as ${speakerName(like.key)}?`, { small: true, kind: 'ghost', title: 'They sound alike, in different interviews', onClick: () => { merge(like.key, v.key); render(); } }) : null,
          sel));
    });
    return h('div.story-voices',
      h('div.field-hint', `${US.plural(vs.length, 'voice')} heard – name each one once and every line of it follows. Two voices that are the same person: choose “Same person as…”.`),
      ...rows,
      vid.skipped && vid.skipped.length ? ui.note(`Not heard (not linked to a clip, or the sound couldn’t be read): ${vid.skipped.join(', ')}`, 'warn') : null,
      h('div.row', { style: { marginTop: '8px' } },
        ui.button('Listen again', { small: true, kind: 'ghost', icon: 'refresh', title: 'For new interviews – names you gave stay with their voices', onClick: go }),
        ui.button('Put the speakers back', { small: true, kind: 'ghost', title: 'Every line gets the speaker it had before', onClick: () => { undo(); render(); } })),
      h('div.row', { style: { marginTop: '6px' } },
        ui.button(US.app && US.app.is && US.app.is('resolve') ? 'Subtitles with the names' : 'Names into Premiere’s transcripts', { small: true, kind: 'secondary', icon: 'voices', title: US.app && US.app.is && US.app.is('resolve') ? 'Subtitles that start with who is speaking, for each interview' : 'A transcript file per interview with the speakers’ names, to bring in from the Text panel', onClick: () => namesToEditor().catch(e => ui.showError(e)) })));
  }

  if (US.actions) US.actions.register({
    id: 'story.voices', tool: 'story', title: 'Tell the voices apart', changes: false,
    describe: 'Listens to every interview on this computer and gives each line its speaker by voice (the interviewer is found by the questions). Nothing is sent anywhere. Then name each voice once in Story › 1 Interviews › Interviews and speakers.',
    params: {},
    examples: ['tell the voices apart', 'who is speaking in each line', 'identify the speakers', 'separate the interviewer from the interviewee'],
    match: t => (/\b(tell (the )?(voices|speakers) apart|identify (the )?(speakers|voices)|who'?s (speaking|talking)|who is (speaking|talking)|speaker (id|identification|detection|labels?)|label (the )?speakers|separate (the )?(speakers|voices|interviewer))\b/i.test(t) ? { _score: 3 } : null),
    run: async (p, job) => { const r = await listen(job); S().open('transcripts'); return { summary: r.summary }; }
  });

  if (US.actions) US.actions.register({
    id: 'story.speakerNames', tool: 'story', title: 'Put the speakers’ names into the transcripts', changes: false,
    describe: 'Saves each interview’s transcript with the speakers’ names (from Story) in Premiere’s own transcript format, to bring in from the Text panel › … › Import – or, in Resolve, subtitles that start with who is speaking. Tell the voices apart and name them first.',
    params: {},
    examples: ['add the speaker names to the transcripts in Premiere', 'put the names in Premiere’s transcript'],
    match: t => (/\b(speaker'?s?'? names?|names? of (the )?speakers?|who'?s speaking|speakers?)\b.*\b(premiere'?s?|text panel|transcripts?|captions?)\b/i.test(t) && /\b(add|put|write|send|into|to|in|update|show)\b/i.test(t) && !/\b(tell|identify|separate)\b/i.test(t) ? { _score: 3.2 } : null),
    run: async () => namesToEditor()
  });

  US.storyVoices = { card, speakerId, premiereTranscript, namedSRT, exportNamed, namesToEditor, stats, pitch, prints, scaler, scaled, kmeans, silhouette, voicesIn, assign, across, interviewer, solve, soundsLike, listen, apply, undo, merge, setLine, samples, solveHeard, keepKeys, isQuestion, SR, MIN_FRAMES };
})();
