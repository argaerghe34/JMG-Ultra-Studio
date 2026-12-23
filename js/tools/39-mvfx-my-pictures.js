/* JMG Ultra Studio – mVFX › Pictures: presets made from the user's own photos, scans and held frames – a slow photo, a
   photo with depth (the person cut out and moved apart from the background), a photo card, a wall of photos, then and
   now, a newspaper, a page with a phrase found and marked, a route on a map – and the freeze frames that cut the person
   out of the shot, with the name beside or behind them. They are animated titles like the others (39-mvfx-motion.js);
   this file adds the kinds of item they need. The pictures come in as assets {img, w, h, behind?, subject?, centre?,
   words?} from 39-mvfx-pics.js; before one is chosen a drawn stand-in shows what the preset does.
   Nothing leaves the computer: photos are read and cut out here. Drawing only – no editor. */
(function () {
  'use strict';
  const US = window.US, M = US.mvfxMotion;
  if (!M) return;
  const { make, field: F, CAP, lines, easeOut, easeInOut, clamp01, rng, cssFont, smooth, hasRtl, dirOf } = M;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const pen = c => (c.getContext ? c.getContext('2d') : null);   // no canvas in the unit tests
  /** A steady move with soft ends – what a rostrum camera does: no creeping start, no stop with a jerk. */
  const steady = (p, a = 0.22) => { p = clamp01(p); return p < a ? p * p / (2 * a) / (1 - a) : p < 1 - a ? (p - a / 2) / (1 - a) : 1 - (1 - p) * (1 - p) / (2 * a) / (1 - a); };
  const mix = (a, b, k) => a + (b - a) * k;
  const filtered = (ctx, f) => { if ('filter' in ctx) ctx.filter = f || 'none'; };

  /* ---------- grounds: what a picture lies on ---------- */
  const GROUND = { dark: ['#1d1e21', '#08090a'], table: ['#2a2520', '#0b0908'], paper: ['#e9e2d2', '#bfb49c'] };
  function ground(W, H, style) {
    const c = canvas(W, H), x = pen(c); if (!x) return null;
    const [a, b] = GROUND[style] || GROUND.dark, g = x.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, W * 0.72);
    g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const r = rng('ground' + style), n = Math.round(W * H / 900);   // a little tooth, so a wide gradient doesn't band
    for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.05)'; x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
    return c;
  }
  function vignette(ctx, W, H, a) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.66);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  /** The picture through a CSS filter, once, on a canvas of its own (at most `max` pixels wide). */
  function treat(img, w, h, filter, max = 2600) {
    const k = Math.min(1, max / Math.max(w, h)), c = canvas(w * k, h * k), x = pen(c); if (!x) return null;
    filtered(x, filter); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); filtered(x, 'none');
    return c;
  }

  /* ---------- stand-ins: drawn pictures for the tiles and for a preset with no photo yet ---------- */
  const made = new Map();
  const STAND = {
    /** Someone by a window: the room and the person on layers of their own. */
    person(w, h) {
      const room = canvas(w, h), who = canvas(w, h), all = canvas(w, h), r = pen(room), p = pen(who), a = pen(all); if (!r) return null;
      let g = r.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#9fa9a8'); g.addColorStop(0.45, '#6f7470'); g.addColorStop(1, '#3a3834'); r.fillStyle = g; r.fillRect(0, 0, w, h);
      r.fillStyle = '#dfe6e2'; r.fillRect(w * 0.06, h * 0.1, w * 0.2, h * 0.5); r.fillStyle = '#6b706c'; r.fillRect(w * 0.155, h * 0.1, w * 0.012, h * 0.5); r.fillRect(w * 0.06, h * 0.34, w * 0.2, h * 0.016);
      r.fillStyle = '#54504a'; r.fillRect(w * 0.7, h * 0.2, w * 0.2, h * 0.28); r.fillStyle = '#8b8273'; r.fillRect(w * 0.715, h * 0.225, w * 0.17, h * 0.23);
      r.fillStyle = '#46413a'; r.fillRect(0, h * 0.8, w, h * 0.2);
      const cx = w * 0.5, body = () => { p.beginPath(); p.moveTo(cx - h * 0.4, h); p.bezierCurveTo(cx - h * 0.38, h * 0.68, cx - h * 0.2, h * 0.64, cx - h * 0.08, h * 0.61); p.lineTo(cx + h * 0.08, h * 0.61); p.bezierCurveTo(cx + h * 0.2, h * 0.64, cx + h * 0.38, h * 0.68, cx + h * 0.4, h); p.closePath(); };
      p.fillStyle = '#b98f74'; p.fillRect(cx - h * 0.055, h * 0.5, h * 0.11, h * 0.14);
      g = p.createLinearGradient(cx - h * 0.4, 0, cx + h * 0.4, 0); g.addColorStop(0, '#5a6b78'); g.addColorStop(1, '#232c34'); p.fillStyle = g; body(); p.fill();
      p.fillStyle = '#2b221d'; p.beginPath(); p.ellipse(cx, h * 0.33, h * 0.165, h * 0.2, 0, 0, Math.PI * 2); p.fill();
      g = p.createLinearGradient(cx - h * 0.13, 0, cx + h * 0.13, 0); g.addColorStop(0, '#e2b89a'); g.addColorStop(1, '#94694f'); p.fillStyle = g; p.beginPath(); p.ellipse(cx, h * 0.385, h * 0.12, h * 0.158, 0, 0, Math.PI * 2); p.fill();
      p.fillStyle = '#2b221d'; p.beginPath(); p.ellipse(cx, h * 0.235, h * 0.135, h * 0.075, 0, 0, Math.PI * 2); p.fill();
      a.drawImage(room, 0, 0); a.drawImage(who, 0, 0);
      return { img: all, w, h, behind: room, subject: who, centre: 0.5, stand: true };
    },
    /** Hills and a road at evening. seed changes the light and the shape. */
    place(w, h, seed) {
      const c = canvas(w, h), x = pen(c); if (!x) return null;
      const r = rng('place' + seed * 7919 + 'x'), warm = seed % 2 === 0, g = x.createLinearGradient(0, 0, 0, h * 0.7);
      g.addColorStop(0, warm ? '#8a8f9a' : '#7f97a3'); g.addColorStop(1, warm ? '#e2c49a' : '#d5dcd6'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) {
        const base = h * (0.42 + k * 0.14), f1 = 1.5 + r() * 2, f2 = 4 + r() * 4, o = r() * 6; x.beginPath(); x.moveTo(0, h);
        for (let i = 0; i <= 60; i++) { const u = i / 60; x.lineTo(u * w, base - h * 0.07 * Math.sin(u * f1 * Math.PI + o) - h * 0.025 * Math.sin(u * f2 * Math.PI + o * 2)); }
        x.lineTo(w, h); x.closePath(); x.fillStyle = warm ? ['#9c8f86', '#7a6c60', '#574a40', '#332b26'][k] : ['#8fa09f', '#67797a', '#46565a', '#263238'][k]; x.fill();
      }
      return { img: c, w, h, stand: true };
    },
    /** A typed page, its words known. */
    page(w, h) {
      const c = canvas(w, h), x = pen(c); if (!x) return null;
      x.fillStyle = '#ebe5d6'; x.fillRect(0, 0, w, h);
      const r = rng('page'); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(90,70,40,${r() * 0.05})`; x.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4); }
      const words = [], px = w * 0.0285, lh = px * 1.75, left = w * 0.12, right = w * 0.88; let y = h * 0.1, line = 0;
      const put = (text, size, bold) => { x.font = cssFont(size, 'Courier New', { bold }); let cx = left; for (const t of text.split(' ')) { const n = x.measureText(t).width; if (cx + n > right) { cx = left; y += lh; line++; } x.fillText(t, cx, y); words.push([t, cx / w, (y - size * 0.8) / h, n / w, size / h, line]); cx += n + size * 0.6; } y += lh; line++; };
      x.fillStyle = '#2b2622';
      put('MINUTES OF THE VALLEY COUNCIL', px * 1.25, true); y += lh * 0.4; put('14 March 1991', px); y += lh * 0.6;
      put('The council met at noon. Eleven members were present and the hall was full. The engineer reported that the old crossing could not be repaired before the rains.', px); y += lh * 0.5;
      put('After some discussion it was agreed that the village would build the bridge itself, with its own hands and its own timber, and that work would begin on Monday.', px); y += lh * 0.5;
      put('The treasurer asked who would pay. Nobody answered for some time. The meeting closed at four.', px);
      return { img: c, w, h, words, stand: true };
    },
    /** A piece of coast with hills, a river and towns. */
    map(w, h) {
      const c = canvas(w, h), x = pen(c); if (!x) return null;
      x.fillStyle = '#c9d2cf'; x.fillRect(0, 0, w, h);
      const r = rng('coast'), pts = []; for (let i = 0; i <= 26; i++) { const u = i / 26; pts.push([w * (0.3 + 0.1 * Math.sin(u * 5) + (r() - 0.5) * 0.05), h * u]); }
      const shore = smooth(pts, 8), land = d => { x.beginPath(); x.moveTo(w, 0); x.lineTo(shore[0][0] + d, 0); for (const p of shore) x.lineTo(p[0] + d, p[1]); x.lineTo(w, h); x.closePath(); };
      for (let k = 4; k > 0; k--) { land(-k * w * 0.012); x.strokeStyle = `rgba(110,130,130,${0.32 - k * 0.06})`; x.lineWidth = w * 0.0012; x.stroke(); }
      land(0); x.fillStyle = '#e6dcc3'; x.fill(); x.strokeStyle = '#7d7460'; x.lineWidth = w * 0.0025; x.stroke();
      x.save(); land(0); x.clip();
      for (let k = 0; k < 9; k++) { const cx = w * (0.55 + r() * 0.4), cy = h * r(), n = 3 + Math.floor(r() * 3); for (let i = n; i > 0; i--) { x.beginPath(); x.ellipse(cx, cy, w * 0.022 * i, h * 0.026 * i, r(), 0, Math.PI * 2); x.strokeStyle = 'rgba(140,115,75,0.35)'; x.lineWidth = w * 0.001; x.stroke(); } }
      const river = smooth([[w * 0.95, h * 0.1], [w * 0.78, h * 0.32], [w * 0.62, h * 0.38], [w * 0.5, h * 0.55], [w * 0.36, h * 0.6]], 12); x.beginPath(); river.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.strokeStyle = '#8fa5a6'; x.lineWidth = w * 0.004; x.stroke(); x.restore();
      return { img: c, w, h, stand: true };
    }
  };
  /** A drawn stand-in: kind 'person' | 'place' | 'page' | 'map'. Kept once drawn. */
  function standIn(kind, seed = 0) {
    const key = kind + seed;
    if (!made.has(key)) made.set(key, kind === 'page' ? STAND.page(1240, 1640) : kind === 'map' ? STAND.map(1600, 1100) : STAND[kind](1280, seed % 3 === 2 ? 1500 : 720, seed));
    return made.get(key);
  }

  /* ---------- finding a phrase in a page ---------- */
  const plain = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
  function near(a, b) {   // the same word, forgiving a letter or two misread
    if (a === b) return 1;
    if (!a || !b) return 0;
    const m = a.length, n = b.length; if (Math.abs(m - n) > 2 || Math.min(m, n) < 4) return 0;
    let row = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) { const next = [i]; for (let j = 1; j <= n; j++) next.push(Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); row = next; }
    const d = row[n]; return d <= Math.max(1, Math.floor(Math.max(m, n) / 5)) ? 1 - d / Math.max(m, n) : 0;
  }
  /**
   * Where a phrase is in a page. words: [[text, x, y, w, h, line]…] in reading order, fractions of the picture.
   * -> [[x, y, w, h]…], one box a line, top to bottom – or [] when it isn't there.
   */
  function findPhrase(words, phrase) {
    const want = String(phrase || '').split(/\s+/).map(plain).filter(Boolean), have = (words || []).map(w => Object.assign([plain(w[0])], { w: w })).filter(x => x[0]);
    if (!want.length || !have.length) return [];
    let best = 0, at = -1;
    for (let i = 0; i + want.length <= have.length; i++) { let s = 0; for (let k = 0; k < want.length; k++) s += near(want[k], have[i + k][0]); s /= want.length; if (s > best + 1e-9) { best = s; at = i; } }
    if (best < 0.7) return [];
    const rows = new Map();
    for (let k = 0; k < want.length; k++) { const [, x, y, w, h, line] = have[at + k].w; if (!rows.has(line)) rows.set(line, [x, y, x + w, y + h]); else { const b = rows.get(line); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + w); b[3] = Math.max(b[3], y + h); } }
    return Array.from(rows.values()).map(b => [b[0], b[1], b[2] - b[0], b[3] - b[1]]);
  }

  /* ---------- the camera over a picture ---------- */
  /** Where the camera is at t. keys: [{at, x, y (the point at the middle of the frame, fractions of the picture), s (screen pixels a picture pixel)}]. */
  function camAt(keys, t, creep, total) {
    let a = keys[0], b = keys[0], k = 0;
    for (let i = 1; i < keys.length; i++) if (t >= keys[i - 1].at) { a = keys[i - 1]; b = keys[i]; k = (b.steady ? steady : easeInOut)(clamp01((t - a.at) / Math.max(1e-6, b.at - a.at))); }
    return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), s: Math.exp(mix(Math.log(a.s), Math.log(b.s), k)) * (1 + (creep || 0) * t / total) };
  }
  /** Keep the frame inside the picture where the picture is larger than the frame. */
  function inside(c, pw, ph, W, H) {
    const hx = W / 2 / (pw * c.s), hy = H / 2 / (ph * c.s);
    return Object.assign({}, c, { x: hx >= 0.5 ? 0.5 : Math.min(1 - hx, Math.max(hx, c.x)), y: hy >= 0.5 ? 0.5 : Math.min(1 - hy, Math.max(hy, c.y)) });
  }

  Object.assign(M.TYPES, {
    /** The whole frame filled: a ground (dark, table, paper) or a picture out of focus. {style, pic} */
    ground: {
      lay(it, e) { const p = it.pic && e.pic(it.pic); let c = null; if (p) { c = canvas(e.W, e.H); const x = pen(c), s = Math.max(e.W / p.w, e.H / p.h) * 1.15; if (x) { filtered(x, `blur(${Math.round(e.unit * 0.035)}px) brightness(0.42) saturate(0.8)`); x.drawImage(p.img, (e.W - p.w * s) / 2, (e.H - p.h * s) / 2, p.w * s, p.h * s); filtered(x, 'none'); } } else c = ground(e.W, e.H, it.style); return c ? { c } : null; },
      draw(ctx, it, t, how) { how.shadow(false); ctx.globalAlpha = 1; ctx.drawImage(it.c, 0, 0); }
    },
    /**
     * A picture under a moving camera, with what's marked on it. {pic, go(p, e) -> {keys, creep}, look (a CSS filter),
     * marks: boxes, mark ('marker' | 'underline' | 'light'), markAt, route: points, names, routeAt, routeDur, shade, page (a sheet lying on the ground)}
     */
    camera: {
      uses: it => ({ roles: it.names ? ['serif'] : [], colours: it.route ? ['pen'] : it.marks ? [it.mark === 'underline' ? 'pen' : 'accent'] : [] }),
      lay(it, e) {
        const p = it.sheet ? it.sheet(e) : e.pic(it.pic); if (!p) return null;
        const go = it.go(p, e), marks = (typeof it.marks === 'function' ? it.marks(p, e) : it.marks) || [];
        e.scene.busy.push([0, e.total]);
        const img = it.look ? treat(p.img, p.w, p.h, it.look, 4200) || p.img : p.img, r = it.route && it.route.length > 1 ? smooth(it.route.map(q => [q[0] * p.w, q[1] * p.h]), 24) : null, len = [0];
        if (r) for (let i = 1; i < r.length; i++) len.push(len[i - 1] + Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]));
        const stops = (it.route || []).map((q, i) => { if (!r) return 0; const k = Math.min(r.length - 1, it.route.length < 3 ? (i ? r.length - 1 : 0) : i * 24); return len[k] / (len[len.length - 1] || 1); });
        return { p, img, keys: go.keys, creep: go.creep || 0, tilt: it.tilt || 0, total: e.total, page: !!it.page, shade: it.shade != null ? it.shade : 0.35, marks, mark: it.mark || 'marker', markAt: it.markAt || 0, route: r, pts: it.route || [], len, stops, names: it.names || [], routeAt: it.routeAt || 0, routeDur: it.routeDur || 2,
          accent: e.colour(it.route || it.mark === 'underline' ? 'pen' : 'accent'), font: cssFont(Math.round(e.unit * 0.026 * e.sc), e.fonts.serif, {}), px: Math.round(e.unit * 0.026 * e.sc) };
      },
      draw(ctx, it, t, how) {
        const { W, H, unit } = how.scene, { p } = it, c = inside(camAt(it.keys, t, it.creep, it.total), p.w, p.h, W, H);
        how.shadow(false); ctx.globalAlpha = 1; ctx.imageSmoothingQuality = 'high';
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(it.tilt * Math.PI / 180); ctx.scale(c.s, c.s); ctx.translate(-c.x * p.w, -c.y * p.h);
        if (it.page) { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = unit * 0.05; ctx.shadowOffsetY = unit * 0.015; }
        ctx.drawImage(it.img, 0, 0, p.w, p.h); how.shadow(false);
        if (it.marks.length) {
          const pad = it.marks.map(b => [b[0] * p.w - b[3] * p.h * 0.18, b[1] * p.h - b[3] * p.h * 0.12, b[2] * p.w + b[3] * p.h * 0.36, b[3] * p.h * 1.24]);
          const dim = easeInOut((t - it.markAt + 0.3) / 0.9);
          if (dim > 0) {   // everything but the phrase falls back
            filtered(ctx, `blur(${(pad[0][3] * c.s * 0.22).toFixed(1)}px)`); ctx.beginPath(); ctx.rect(-p.w, -p.h, p.w * 3, p.h * 3);
            for (const b of pad) { ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + b[3]); ctx.lineTo(b[0] + b[2], b[1] + b[3]); ctx.lineTo(b[0] + b[2], b[1]); ctx.closePath(); }
            ctx.fillStyle = `rgba(0,0,0,${((it.mark === 'light' ? 0.68 : 0.27) * dim).toFixed(3)})`; ctx.fill('evenodd'); filtered(ctx, 'none');
          }
          if (it.mark !== 'light') pad.forEach((b, i) => {
            const k = easeInOut((t - it.markAt - i * 0.45) / 0.55); if (k <= 0) return;
            const r = rng('mark' + i), j = () => (r() - 0.5) * b[3] * 0.14, w = b[2] * k;
            if (it.mark === 'underline') { ctx.strokeStyle = it.accent; ctx.lineWidth = b[3] * 0.09; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(b[0], b[1] + b[3] * 0.98 + j()); ctx.quadraticCurveTo(b[0] + w / 2, b[1] + b[3] * 1.04 + j(), b[0] + w, b[1] + b[3] * 0.97 + j()); ctx.stroke(); return; }
            ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.8; ctx.fillStyle = it.accent; ctx.beginPath(); ctx.moveTo(b[0] + j(), b[1] + j()); ctx.lineTo(b[0] + w, b[1] + j()); ctx.lineTo(b[0] + w + j(), b[1] + b[3] + j()); ctx.lineTo(b[0] + j(), b[1] + b[3] + j()); ctx.closePath(); ctx.fill();
            ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
          });
        }
        if (it.route) {
          const k = easeInOut((t - it.routeAt) / it.routeDur), want = it.len[it.len.length - 1] * k, lw = unit * 0.006 / c.s;
          if (k > 0) {
            ctx.beginPath(); ctx.moveTo(it.route[0][0], it.route[0][1]); let head = it.route[0];
            for (let i = 1; i < it.route.length; i++) { if (it.len[i] <= want) { head = it.route[i]; ctx.lineTo(head[0], head[1]); } else { const u = (want - it.len[i - 1]) / Math.max(1e-6, it.len[i] - it.len[i - 1]); head = [mix(it.route[i - 1][0], it.route[i][0], u), mix(it.route[i - 1][1], it.route[i][1], u)]; ctx.lineTo(head[0], head[1]); break; } }
            ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = lw * 1.7; ctx.stroke(); ctx.strokeStyle = it.accent; ctx.lineWidth = lw; ctx.stroke();
            if (k < 1) { ctx.fillStyle = it.accent; ctx.beginPath(); ctx.arc(head[0], head[1], lw * 1.7, 0, Math.PI * 2); ctx.fill(); }
          }
        }
        // the places: a pin and a name, the same size however close the camera is
        const pts = it.route ? it.pts : it.pts.slice(0, 1);
        pts.forEach((q, i) => {
          const on = it.route ? it.routeAt + it.routeDur * unease(it.stops[i]) - (i ? 0.05 : 0.35) : it.routeAt, k = easeOut((t - on) / 0.45); if (k <= 0) return;
          const u = 1 / c.s, x = q[0] * p.w, y = q[1] * p.h, rr = unit * 0.0085 * u * (0.5 + 0.5 * k); ctx.globalAlpha = k;
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, rr * 1.35, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = it.accent; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
          const name = it.names[i]; if (name) { ctx.save(); ctx.translate(x, y); ctx.rotate(-it.tilt * Math.PI / 180); ctx.scale(u, u); ctx.font = it.font; ctx.direction = dirOf(name); ctx.textBaseline = 'middle'; const right = (x / p.w - c.x) * p.w * c.s > W * 0.24; ctx.textAlign = right ? 'right' : 'left'; const dx = unit * 0.022 * (right ? -1 : 1); ctx.lineJoin = 'round'; ctx.lineWidth = it.px * 0.3; ctx.strokeStyle = 'rgba(12,12,12,0.72)'; ctx.strokeText(name, dx, 0); ctx.fillStyle = '#fbf8f0'; ctx.fillText(name, dx, 0); ctx.restore(); }
          ctx.globalAlpha = 1;
        });
        ctx.restore();
        if (it.shade) vignette(ctx, W, H, it.shade);
      }
    },
    /**
     * A picture in two layers: the background, and the person cut out in front, moving a little more than it – so a flat
     * photo has depth. Two of these make a scene (part 'behind', then 'front'), with words between them when wanted.
     * {pic, part, near, far (how much larger each gets), slide (−1…1), style ('photo' | 'drained' | 'dark' | 'paper'), hold (a held frame: starts as the shot itself)}
     */
    layers: {
      lay(it, e) {
        const p = e.pic(it.pic); if (!p) return null;
        e.scene.busy.push([0, e.total]);
        const flat = !p.subject, o = { p, part: it.part, hold: !!it.hold, total: e.total, near: it.near != null ? it.near : 0.1, far: it.far != null ? it.far : 0.04, slide: it.slide || 0, back: !!it.back, flat };
        const back = p.behind || p.img, style = it.style || 'photo', blur = k => Math.max(1, Math.round(Math.min(2600, Math.max(p.w, p.h)) * k));
        if (it.part === 'behind') {
          if (style === 'paper') { o.treated = canvas(p.w, p.h); const x = pen(o.treated), g = ground(p.w, p.h, 'paper'); if (x && g) x.drawImage(g, 0, 0); }
          else o.treated = style === 'photo' ? (flat ? null : treat(back, p.w, p.h, `blur(${blur(0.0022)}px)`)) : treat(back, p.w, p.h, style === 'dark' ? `grayscale(0.7) brightness(0.17) blur(${blur(0.005)}px)` : `grayscale(0.9) brightness(0.5) contrast(0.92) blur(${blur(0.0035)}px)`);
        } else {
          if (flat) return null;
          o.front = style === 'paper' ? treat(p.subject, p.w, p.h, 'grayscale(1) contrast(1.08) brightness(1.04)') : p.subject;
          if (it.edge) {   // a white paper edge, as if cut out with scissors
            const k = Math.min(1, 2600 / Math.max(p.w, p.h)), c = canvas(p.w * k, p.h * k), x = pen(c), n = 28, d = Math.max(2, Math.max(c.width, c.height) * 0.0042);
            if (x) { for (let i = 0; i < n; i++) x.drawImage(p.subject, Math.cos(i / n * Math.PI * 2) * d, Math.sin(i / n * Math.PI * 2) * d, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#f6f2e8'; x.fillRect(0, 0, c.width, c.height); o.rim = c; }
          }
        }
        return o;
      },
      draw(ctx, it, t, how) {
        const { W, H, unit } = how.scene, { p } = it, k0 = it.hold ? clamp01((t - 0.04) / 0.7) : 1, on = easeInOut(k0), move = steady(t / it.total), m = it.back ? 1 - move : move;
        const cover = Math.max(W / p.w, H / p.h), axis = 0.62;   // grown about the chest: the head stays in the frame, and the lower edge only ever goes further out of it
        const put = (img, grow, slide) => { const s = cover * (1 + grow * m), x = W / 2 - (p.centre != null ? p.centre : 0.5) * p.w * s + ((p.centre != null ? p.centre : 0.5) - 0.5) * p.w * cover + slide * W * (m - 0.5), y = (H - p.h * cover) / 2 + axis * p.h * (cover - s); ctx.drawImage(img, x, y, p.w * s, p.h * s); };
        how.shadow(false); ctx.imageSmoothingQuality = 'high';
        const room = Math.abs(it.slide) * 0.06;   // a sideways move needs picture to spare at the edges
        if (it.part === 'behind') {
          ctx.globalAlpha = 1; put(p.img, it.hold ? 0 : it.flat ? it.near * 0.8 + room : it.far + room, 0);
          if (it.treated) { ctx.globalAlpha = it.hold ? on : 1; put(it.treated, it.far + room, it.slide * 0.012); }
          if (it.hold) { ctx.globalAlpha = on; vignette(ctx, W, H, 0.45); }
        } else {
          if (it.rim) { ctx.globalAlpha = on; ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = unit * 0.03; put(it.rim, it.near + room, -it.slide * 0.02); how.shadow(false); }
          ctx.globalAlpha = 1; put(it.front, it.near + room, -it.slide * 0.02);
          if (!it.hold) { ctx.globalAlpha = 1; vignette(ctx, W, H, 0.3); }
        }
      }
    },
    /** One photo laid on the frame, with a border and a shadow. {pic, x, y, w, h (the most it may take), edge ('white' | 'thin' | 'none'), tilt, at} */
    photo: {
      lay(it, e) {
        const p = e.pic(it.pic); if (!p) return null;
        const s = Math.min(it.w * e.W / p.w, it.h * e.H / p.h) * e.sc, [x, y] = e.px(it.x, it.y, false); e.seen((it.at || 0) + 0.9);
        const big = p.w * s < p.w * 0.6 ? treat(p.img, p.w, p.h, 'none', Math.ceil(Math.max(p.w, p.h) * s)) || p.img : p.img;   // scaled once, well, not every frame
        return { img: big, x, y, w: p.w * s, h: p.h * s, edge: it.edge || 'white', tilt: it.tilt || 0, at: it.at || 0 };
      },
      draw(ctx, it, t, how) {
        const k = easeOut((t - it.at) / 0.9), a = k * how.leave, { unit } = how.scene; if (a <= 0.003) return;
        const b = it.edge === 'white' ? unit * 0.016 : it.edge === 'thin' ? Math.max(1.5, unit * 0.002) : 0;
        ctx.translate(it.x, it.y + (1 - k) * unit * 0.025); ctx.rotate(it.tilt * Math.PI / 180); const s = 0.97 + 0.03 * k; ctx.scale(s, s); ctx.globalAlpha = a;
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = unit * 0.045; ctx.shadowOffsetY = unit * 0.014; ctx.fillStyle = '#f4f0e6'; ctx.fillRect(-it.w / 2 - b, -it.h / 2 - b, it.w + b * 2, it.h + b * 2);
        how.shadow(false); ctx.drawImage(it.img, -it.w / 2, -it.h / 2, it.w, it.h);
      }
    },
    /** Photos along a table, the camera going from one to the next. {names, count} */
    wall: {
      uses: () => ({ roles: ['serif'], colours: ['text'] }),
      lay(it, e) {
        const W = e.W, H = e.H, list = []; let x = 0;
        for (let i = 0; i < it.count; i++) {
          const p = e.pic(`${it.pic}:${i}`); if (!p) continue;
          const r = rng('wall' + i), s = Math.min(H * 0.62 / p.h, W * 0.56 / p.w), w = p.w * s, h = p.h * s;
          x += list.length ? w / 2 + H * 0.16 : 0;
          list.push({ img: treat(p.img, p.w, p.h, 'none', Math.ceil(Math.max(w, h) * 1.25)) || p.img, x, y: (r() - 0.5) * H * 0.07, w, h, tilt: (r() - 0.5) * 4.4, name: it.names[i] || '' }); x += w / 2;
        }
        e.scene.busy.push([0, e.total]);
        return list.length ? { list, total: e.total, font: cssFont(Math.round(e.unit * 0.026 * e.sc), e.fonts.serif, {}), colour: e.colour('text') } : null;
      },
      draw(ctx, it, t, how) {
        const { W, H, unit } = how.scene, n = it.list.length, each = it.total / n, go = Math.min(1.1, each * 0.45), i = Math.min(n - 1, Math.floor(t / each)), into = t - i * each;
        const k = i < n - 1 ? easeInOut((into - (each - go)) / go) : 0, a = it.list[i], b = it.list[Math.min(n - 1, i + 1)], cx = mix(a.x, b.x, k) + (into / each - 0.5) * W * 0.012, cy = mix(a.y, b.y, k), near = 1.03 + 0.035 * Math.sin(Math.PI * clamp01(into / each)) - 0.09 * Math.sin(Math.PI * k);
        how.shadow(false); ctx.imageSmoothingQuality = 'high'; ctx.translate(W / 2, H * 0.47); ctx.scale(near, near); ctx.translate(-cx, -cy);
        it.list.forEach((p, j) => {
          const lit = j === i ? 1 - k : j === i + 1 ? k : 0, m = unit * 0.013; if (Math.abs(p.x - cx) > W * 1.1 + p.w) return;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.tilt * Math.PI / 180);
          ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = unit * 0.04; ctx.shadowOffsetY = unit * 0.012; ctx.fillStyle = '#efeadd'; ctx.fillRect(-p.w / 2 - m, -p.h / 2 - m, p.w + m * 2, p.h + m * 2); how.shadow(false);
          ctx.drawImage(p.img, -p.w / 2, -p.h / 2, p.w, p.h);
          if (lit < 1) { ctx.fillStyle = `rgba(8,7,6,${(0.55 * (1 - lit)).toFixed(3)})`; ctx.fillRect(-p.w / 2 - m, -p.h / 2 - m, p.w + m * 2, p.h + m * 2); }
          ctx.restore();
          if (p.name && lit > 0.01) { ctx.globalAlpha = lit * Math.min(1, t / 0.6); ctx.font = it.font; ctx.fillStyle = it.colour; ctx.textAlign = 'center'; ctx.direction = dirOf(p.name); ctx.fillText(p.name, p.x, p.y + p.h / 2 + unit * 0.075); ctx.globalAlpha = 1; }
        });
        ctx.setTransform(1, 0, 0, 1, 0, 0); vignette(ctx, W, H, 0.5);
      }
    },
    /** Two pictures of the same place, one drawn across the other. {a, b, at, dur} */
    across: {
      lay(it, e) { const a = e.pic(it.a), b = e.pic(it.b); if (!a || !b) return null; e.scene.busy.push([0, e.total]); return { a, b, at: it.at, dur: it.dur, total: e.total }; },
      draw(ctx, it, t, how) {
        const { W, H, unit } = how.scene, z = 1 + 0.035 * steady(t / it.total), k = easeInOut((t - it.at) / it.dur), x = W * k;
        how.shadow(false); ctx.imageSmoothingQuality = 'high'; ctx.globalAlpha = 1;
        const put = p => { const s = Math.max(W / p.w, H / p.h) * z; ctx.drawImage(p.img, (W - p.w * s) / 2, (H - p.h * s) / 2, p.w * s, p.h * s); };
        put(it.a); if (k > 0) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x, H); ctx.clip(); put(it.b); ctx.restore(); }
        if (k > 0 && k < 1) { ctx.fillStyle = '#f4f1ea'; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = unit * 0.02; ctx.fillRect(x - unit * 0.0015, 0, unit * 0.003, H); how.shadow(false); }
        const g = ctx.createLinearGradient(0, H * 0.7, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)'); ctx.fillStyle = g; ctx.fillRect(0, H * 0.7, W, H * 0.3);
      }
    }
  });
  /** When an eased line has got as far as `want` of its length (easeInOut turned round). */
  function unease(want) { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (easeInOut(m) < want) lo = m; else hi = m; } return (lo + hi) / 2; }

  /* ---------- a newspaper ---------- */
  /** The front page as a picture: masthead, date line, headline, the story in columns (then lines that only look like type), a photo. */
  function newspaper(v, e, photo) {
    const w = 1500, h = 1900, c = canvas(w, h), x = pen(c); if (!x) return null;
    const T = v.text || {}, serif = e.fonts.serif, r = rng('news' + (T.head || '')), left = 90, right = w - 90, ink = '#24211d';
    x.fillStyle = '#e7e0cf'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { x.fillStyle = r() < 0.6 ? `rgba(110,90,55,${r() * 0.06})` : `rgba(255,255,255,${r() * 0.12})`; x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
    const fit = (text, px, max, bold) => { x.font = cssFont(px, serif, { bold }); const n = x.measureText(text).width; if (n > max) { px = Math.floor(px * max / n); x.font = cssFont(px, serif, { bold }); } return px; };
    const rule = (y, t) => { x.fillStyle = ink; x.fillRect(left, y, right - left, t); };
    x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    fit(T.paper || '', 128, right - left, true); x.direction = dirOf(T.paper); x.fillText(T.paper || '', w / 2, 185);
    rule(222, 3); x.fillStyle = ink; x.font = cssFont(27, serif, {}); x.direction = dirOf(T.date); x.fillText(T.date || '', w / 2, 262); rule(282, 3); rule(289, 1);
    // the headline: up to three lines, as large as fits
    const words = String(T.head || '').split(/\s+/).filter(Boolean); let size = 150, rows = [];
    for (; size > 54; size -= 6) { x.font = cssFont(size, serif, { bold: true }); rows = []; let cur = ''; for (const q of words) { const next = cur ? cur + ' ' + q : q; if (cur && x.measureText(next).width > right - left) { rows.push(cur); cur = q; } else cur = next; } if (cur) rows.push(cur); if (rows.length <= 3 && rows.every(q => x.measureText(q).width <= right - left)) break; }
    let y = 300; x.fillStyle = ink; x.font = cssFont(size, serif, { bold: true }); const headTop = y + size * 0.25; x.direction = dirOf(T.head); for (const q of rows) { y += size * 1.04; x.fillText(q, w / 2, y); } const headFoot = y + size * 0.25;
    y = headFoot + 20; rule(y, 1); y += 46;
    // the story in three columns, round the photo
    const cols = 3, gap = 40, cw = (right - left - gap * (cols - 1)) / cols, px = 27, lh = 37, rtl = dirOf(T.story || T.head) === 'rtl', colX = k => left + (rtl ? cols - 1 - k : k) * (cw + gap), px0 = rtl ? left : left + cw + gap;   // a Hebrew or Arabic page runs from its right column
    x.textAlign = 'left'; x.direction = 'ltr';
    let photoFoot = 0; if (photo) { const pw = cw * 2 + gap, ph = Math.min(560, pw * photo.h / photo.w), s = Math.max(pw / photo.w, ph / photo.h); x.save(); x.beginPath(); x.rect(px0, y - 20, pw, ph); x.clip(); filtered(x, 'grayscale(1) contrast(1.15) brightness(1.02) sepia(0.15)'); x.drawImage(photo.img, px0 + (pw - photo.w * s) / 2, y - 20 + (ph - photo.h * s) / 2, photo.w * s, photo.h * s); filtered(x, 'none'); x.restore(); photoFoot = y - 20 + ph + 44; }
    const story = String(T.story || '').split(/\s+/).filter(Boolean); let at = 0;
    for (let k = 0; k < cols; k++) {
      const cx = colX(k); let cy = (k && photoFoot) || y;
      if (k) { x.fillStyle = 'rgba(36,33,29,0.35)'; x.fillRect(rtl ? cx + cw + gap / 2 : cx - gap / 2, cy - 20, 1, h - cy - 60); }
      for (; cy < h - 70; cy += lh) {
        x.font = cssFont(px, serif, {}); x.fillStyle = 'rgba(36,33,29,0.9)';
        if (at < story.length) { const row = [story[at++]]; while (at < story.length && x.measureText(row.join(' ') + ' ' + story[at]).width <= cw) row.push(story[at++]); if (rtl || hasRtl(row.join(' '))) { x.direction = rtl ? 'rtl' : 'ltr'; x.fillText(row.join(' '), rtl ? cx + cw - x.measureText(row.join(' ')).width : cx, cy); x.direction = 'ltr'; continue; } const n = x.measureText(row.join('')).width, sp = at < story.length && row.length > 1 ? (cw - n) / (row.length - 1) : x.measureText(' ').width; let q = cx; for (const t of row) { x.fillText(t, q, cy); q += x.measureText(t).width + sp; } } else { x.fillStyle = 'rgba(36,33,29,0.42)'; let q = cx; while (q < cx + cw - 14) { const n = Math.min(18 + r() * 74, cx + cw - q); x.fillRect(q, cy - px * 0.4, n, px * 0.3); q += n + 9; } if (r() < 0.12) cy += lh * 0.35; }
      }
    }
    return { img: c, w, h, head: [left / w, headTop / h, (right - left) / w, (headFoot - headTop) / h] };
  }

  /* ---------- the presets ---------- */
  const cap = o => Object.assign({ t: 'text', reveal: 'letters' }, CAP, o);
  const contain = (p, e) => Math.min(e.W / p.w, e.H / p.h), cover = (p, e) => Math.max(e.W / p.w, e.H / p.h);
  const Pc = (id, label, sub, pics, fields, build, extra) => make(id, 'pictures', label, sub, fields, build, Object.assign({ duration: 6, outSec: 0.5, shadow: 0.6, opaque: true, drawnOnly: true, pics }, extra));
  const photo = (o) => Object.assign({ id: 'a', label: 'Photo', stand: 'place' }, o);
  const opt = (v, id, d) => ((v.opt || {})[id] || d);
  const MOVE = { id: 'move', label: 'The camera', value: 'in', choices: [{ value: 'in', label: 'Goes in' }, { value: 'out', label: 'Goes out' }, { value: 'left', label: 'To the left' }, { value: 'right', label: 'To the right' }] };

  const PRESETS = [
    Pc('pc-slow', 'Slow photo', 'a steady move over a photo, upright ones on their own blur', [photo()], [F('caption', 'Caption (optional)', '')], (v, total, pic) => {
      const go = opt(v, 'move', 'in');
      return [{ t: 'ground', pic: 'a' }, { t: 'camera', pic: 'a', shade: 0.28, go(p, e) {
        const tall = p.w / p.h < e.W / e.H * 0.72, s = tall ? contain(p, e) * 0.94 : cover(p, e), side = go === 'left' || go === 'right', a = side ? 1.16 : 1.0, b = side ? 1.16 : 1.13, dx = side ? (go === 'left' ? 1 : -1) * 0.07 : 0;
        const from = { at: 0, x: 0.5 + dx, y: 0.5, s: s * (go === 'out' ? b : a) }, to = { at: total, x: 0.5 - dx, y: 0.5 - (side ? 0 : 0.012), s: s * (go === 'out' ? a : b), steady: true };
        return { keys: [from, to] };
      } }, cap({ field: 'caption', size: 0.022, x: 0.5, y: 0.915, align: 'centre', at: 0.5 }, { track: 0.2 })];
    }, { options: [MOVE], anchor: [0.5, 0.915] }),
    Pc('pc-depth', 'Photo with depth', 'the person lifted off the background, both moving', [photo({ stand: 'person', cut: true })], [F('caption', 'Caption (optional)', '')], (v) => {
      const go = opt(v, 'move', 'in'), slide = go === 'left' ? 1 : go === 'right' ? -1 : 0, o = { pic: 'a', near: slide ? 0.05 : 0.12, far: slide ? 0.05 : 0.03, slide, back: go === 'out' };
      return [Object.assign({ t: 'layers', part: 'behind' }, o), Object.assign({ t: 'layers', part: 'front' }, o), cap({ field: 'caption', size: 0.022, x: 0.5, y: 0.915, align: 'centre', at: 0.5 })];
    }, { options: [MOVE], anchor: [0.5, 0.915] }),
    Pc('pc-card', 'Photo card', 'a photo laid over the picture, see-through round it', [photo()], [F('caption', 'Caption (optional)', 'Riverside, 1987')], (v) => {
      const side = opt(v, 'side', 'right'), x = side === 'left' ? 0.28 : side === 'right' ? 0.72 : 0.5, has = String((v.text || {}).caption || '').trim();
      return [{ t: 'photo', pic: 'a', x, y: has ? 0.46 : 0.5, w: side === 'centre' ? 0.6 : 0.4, h: 0.62, edge: opt(v, 'edge', 'white'), tilt: side === 'left' ? -1.4 : side === 'right' ? 1.4 : 0, at: 0 }, cap({ field: 'caption', size: 0.022, x, y: 0.855, align: 'centre', at: 0.6 })];
    }, { opaque: false, duration: 5, options: [{ id: 'side', label: 'Where', value: 'right', choices: [{ value: 'left', label: 'Left' }, { value: 'centre', label: 'Middle' }, { value: 'right', label: 'Right' }] }, { id: 'edge', label: 'Border', value: 'white', choices: [{ value: 'white', label: 'White print' }, { value: 'thin', label: 'Thin' }, { value: 'none', label: 'None' }] }] }),
    Pc('pc-wall', 'Photos on a table', 'the camera goes from one photo to the next', [photo({ id: 'many', label: 'Photos (up to 12)', multi: 12 })], [F('names', 'Captions, one a line (optional)', '', { multiline: true })], (v) => {
      const n = Math.max(1, Math.min(12, ((v.pics || {}).many || []).length || 4));
      return [{ t: 'ground', style: 'table' }, { t: 'wall', pic: 'many', count: n, names: String((v.text || {}).names || '').split(/\r?\n/).map(s => s.trim()) }];
    }, { duration: 12 }),
    Pc('pc-then', 'Then and now', 'one photo drawn across another of the same place', [photo({ label: 'Then' }), photo({ id: 'b', label: 'Now' })], [F('then', 'Under the first', '1962'), F('now', 'Under the second', 'Today')], (v, total) => {
      const at = Math.max(1.2, total * 0.36), dur = Math.min(1.8, total * 0.3);
      return [{ t: 'across', a: 'a', b: 'b', at, dur }, cap({ field: 'then', size: 0.036, x: 0.5, y: 0.89, align: 'centre', at: 0.3, until: at + dur * 0.35 }), cap({ field: 'now', size: 0.036, x: 0.5, y: 0.89, align: 'centre', at: at + dur * 0.75 })];
    }, { duration: 7, anchor: [0.5, 0.89] }),
    Pc('pc-news', 'Newspaper', 'a front page with your headline, the camera going in', [photo({ id: 'n', label: 'Photo on the page (optional)', optional: true })], [F('paper', 'Name of the paper', 'The Valley Courier'), F('date', 'Date line', 'Thursday 14 March 1991'), F('head', 'Headline', 'Village builds its own bridge'), F('story', 'Story (optional)', 'With their own hands and their own timber, the people of the valley have begun work on a crossing the county said could not be built before the rains.', { multiline: true })], (v, total, pic) => [
      { t: 'ground', style: 'table' },
      { t: 'camera', sheet: e => newspaper(v, e, (v.pics || {}).n && e.pic('n')), page: true, shade: 0.5, tilt: -3, mark: opt(v, 'mark', 'none'), markAt: 2.4, marks: p => (opt(v, 'mark', 'none') === 'none' ? [] : [p.head]), go: (p, e) => ({ creep: 0.05, keys: [{ at: 0, x: 0.5, y: 0.34, s: e.W * 0.62 / p.w }, { at: Math.min(2.6, total * 0.5), x: 0.5, y: p.head[1] + p.head[3] / 2 + 0.05, s: e.W * 0.86 / p.w }] }) }
    ], { roles: ['serif'], options: [{ id: 'mark', label: 'The headline', value: 'none', choices: [{ value: 'none', label: 'As printed' }, { value: 'marker', label: 'Marked' }, { value: 'light', label: 'In light' }] }] }),
    Pc('pc-page', 'Page, marked', 'finds your phrase in a scan, goes to it and marks it', [photo({ label: 'Scan or photo of the page', stand: 'page', read: true })], [F('phrase', 'Phrase to mark', 'the village would build the bridge itself')], (v, total) => {
      const boxes = p => ((v.boxes || []).length && !p.stand ? v.boxes : findPhrase(p.words, (v.text || {}).phrase)), arrive = Math.min(2.5, total * 0.42);
      return [{ t: 'ground', style: 'table' }, { t: 'camera', pic: 'a', page: true, shade: 0.42, tilt: -1.2, mark: opt(v, 'mark', 'marker'), markAt: arrive - 0.1, marks: boxes, go(p, e) {
        const b = boxes(p), wide = Math.max(contain(p, e) * 0.92, e.W * 0.56 / p.w);
        if (!b.length) return { keys: [{ at: 0, x: 0.5, y: 0.3, s: wide }, { at: total, x: 0.5, y: 0.5, s: wide * 1.12, steady: true }] };
        const x0 = Math.min(...b.map(q => q[0])), x1 = Math.max(...b.map(q => q[0] + q[2])), y0 = Math.min(...b.map(q => q[1])), y1 = Math.max(...b.map(q => q[1] + q[3])), cy = (y0 + y1) / 2;
        const close = Math.max(wide * 1.04, Math.min(wide * 2.4, e.W * 0.74 / ((x1 - x0) * p.w), e.H * 0.5 / ((y1 - y0) * p.h)));
        return { creep: 0.04, keys: [{ at: 0, x: 0.5, y: mix(cy, 0.4, 0.55), s: wide }, { at: 0.35, x: 0.5, y: mix(cy, 0.4, 0.55), s: wide }, { at: arrive, x: (x0 + x1) / 2, y: cy, s: close }] };
      } }];
    }, { duration: 7, boxes: true, options: [{ id: 'mark', label: 'Mark it with', value: 'marker', choices: [{ value: 'marker', label: 'A marker' }, { value: 'underline', label: 'A line' }, { value: 'light', label: 'Light' }] }] }),
    Pc('pc-route', 'Route on a map', 'your own map, a line drawn from place to place', [photo({ label: 'Map (a scan or picture)', stand: 'map' })], [F('places', 'Places, one a line', 'The coast\nRiver camp\nHebron Valley', { multiline: true })], (v, total, pic) => {
      const pts = (v.points || []).length && (v.pics || {}).a ? v.points : [[0.4, 0.6], [0.6, 0.5], [0.78, 0.26]], look = { paper: 'sepia(0.55) saturate(0.8) contrast(0.96) brightness(0.98)', dark: 'grayscale(1) invert(0.9) brightness(0.62) contrast(1.05)' }[opt(v, 'look', 'plain')] || '';
      const one = pts.length < 2, at = one ? 1.6 : 1.3, dur = one ? 0 : Math.max(1.2, Math.min(total - 2.6, 1.1 * pts.length));
      return [{ t: 'ground', style: 'table' }, { t: 'camera', pic: 'a', look, shade: 0.4, names: lines((v.text || {}).places), route: pts, routeAt: at, routeDur: dur, go(p, e) {
        const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), w = Math.max(0.12, Math.max(...xs) - Math.min(...xs)), h = Math.max(0.12, Math.max(...ys) - Math.min(...ys)), wide = cover(p, e);
        const close = Math.max(wide * 1.03, Math.min(wide * 3, e.W * 0.6 / (w * p.w), e.H * 0.58 / (h * p.h)));
        return { creep: 0.04, keys: [{ at: 0, x: 0.5, y: 0.5, s: wide }, { at: Math.min(2.4, total * 0.45), x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, s: close }] };
      } }];
    }, { duration: 7, points: true, options: [{ id: 'look', label: 'The map', value: 'plain', choices: [{ value: 'plain', label: 'As it is' }, { value: 'paper', label: 'Old paper' }, { value: 'dark', label: 'Dark' }] }] })
  ];

  /* ---------- freeze frames that cut the person out (they sit with the other freeze frames) ---------- */
  const STYLE = { id: 'style', label: 'Behind the person', value: 'drained', choices: [{ value: 'drained', label: 'Drained' }, { value: 'dark', label: 'Dark' }, { value: 'paper', label: 'Paper' }] };
  const Fz = (id, label, sub, fields, build, extra) => make(id, 'freeze', label, sub, fields, build, Object.assign({ duration: 4, outSec: 0.4, shadow: 0.5, opaque: true, drawnOnly: true, pics: [{ id: 'frame', label: 'Frame', stand: 'person', cut: true, frame: true }], options: [STYLE], mac: true }, extra));
  const cut = (v) => { const style = opt(v, 'style', 'drained'); return { pic: 'frame', style, hold: true, near: 0.07, far: 0.05, edge: style === 'paper' }; };
  const inkOn = v => (opt(v, 'style', 'drained') === 'paper' ? '#2a2620' : 'text');
  const FREEZE = [
    Fz('fz-cut', 'Freeze · cut out', 'the person stands out, the name beside them', [F('name', 'Name', 'Ruth Adler'), F('role', 'Title or role', 'Founder, Riverside Trust')], (v, total, pic) => {
      const p = pic && pic('frame'), c = p && p.centre != null ? p.centre : 0.5, right = c < 0.44, x = right ? 0.93 : 0.07, align = right ? 'right' : 'left', ink = inkOn(v);
      return [Object.assign({ t: 'layers', part: 'behind' }, cut(v)), Object.assign({ t: 'layers', part: 'front' }, cut(v)),
        cap({ field: 'name', size: 0.052, x, y: 0.76, align, at: 0.45, colour: ink }), { t: 'line', x1: right ? 0.93 : 0.07, y1: 0.805, x2: right ? 0.71 : 0.29, y2: 0.805, w: 0.0016, colour: ink, at: 0.4, dur: 0.9 },
        cap({ field: 'role', size: 0.021, track: 0.24, x, y: 0.845, align, at: 0.8, colour: ink === 'text' ? 'muted' : ink })];
    }, { anchor: [0.07, 0.8] }),
    Fz('fz-behind', 'Freeze · name behind', 'the name in large letters, behind the person', [F('name', 'Name', 'Ruth'), F('role', 'Smaller line', 'Founder, Riverside Trust')], (v) => {
      const n = Math.max(1, Array.from(String((v.text || {}).name || '')).length), ink = inkOn(v);
      return [Object.assign({ t: 'layers', part: 'behind' }, cut(v)),
        { t: 'text', field: 'name', role: 'serif', bold: true, caps: 'upper', size: Math.min(0.42, 2.05 / n), track: 0.02, x: 0.5, y: 0.36, align: 'centre', reveal: 'letters', at: 0.3, dur: 0.9, spread: 0.6, colour: ink },
        Object.assign({ t: 'layers', part: 'front' }, cut(v)), cap({ field: 'role', size: 0.024, track: 0.2, x: 0.95, y: 0.92, align: 'right', at: 0.9, colour: ink })];
    }, { anchor: [0.5, 0.36] })
  ];
  M.add(PRESETS.concat(FREEZE), [{ id: 'pictures', name: 'Pictures & pages', hint: 'your photos, scans, maps and headlines' }], Object.assign({ 'fz-behind': 1, 'fz-cut': 1.5 }, Object.fromEntries(PRESETS.map(p => [p.id, 1.4]))));
  US.mvfxMine = { standIn, findPhrase, steady, camAt, inside, unease, newspaper };
})();
