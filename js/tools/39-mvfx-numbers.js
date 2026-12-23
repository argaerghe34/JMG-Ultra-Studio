/* JMG Ultra Studio – mVFX › Numbers: figures that count up, percentages, bars, a line over the years, two numbers side
   by side, “7 in 10” people and the events of a life along a line – quiet, documentary versions of a news graphic.
   They are animated titles like the others (39-mvfx-motion.js draws them; this file adds the kinds of item they need),
   so the preview, the clip and “Change the selected title” work the same. Pure: unit-tested in dev/tests/mvfx-numbers.test.js. */
(function () {
  'use strict';
  const US = window.US, M = US.mvfxMotion;
  if (!M) return;
  const { make, field: F, CAP, lines, pair, easeOut, easeInOut, cssFont } = M;
  const settle = x => { x = M.clamp01(x); return Math.pow(1 - Math.pow(1 - x, 2.6), 1.25); };   // off gently, then slowing onto the figure

  /* ---------- figures as people write them ---------- */
  /**
   * "£1,250,000", "12.5%", "about 3.4 million", "1994" -> {pre, value, post, decimals, group} or null when there's no
   * figure. A comma groups thousands; a point is a decimal point.
   */
  function figure(text) {
    const s = String(text == null ? '' : text).trim(), m = /-?\d[\d,\u00a0]*(?:\.\d+)?/.exec(s);
    if (!m) return null;
    const raw = m[0].replace(/[,\u00a0]+$/, ''), digits = raw.replace(/[,\u00a0]/g, ''), value = Number(digits);
    if (!isFinite(value)) return null;
    return { pre: s.slice(0, m.index), value, post: s.slice(m.index + raw.length), decimals: (digits.split('.')[1] || '').length, group: /\d[,\u00a0]\d{3}/.test(raw) };
  }
  /** A value in the same style as the figure typed. */
  function written(f, value) {
    let s = Math.abs(value).toFixed(f.decimals);
    if (f.group) { const p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = p.join('.'); }
    return f.pre + (value < 0 && Number(s.replace(/,/g, '')) !== 0 ? '-' : '') + s + f.post;
  }
  /** "7 in 10", "7 of 10", "7/10", "70%" -> {of, all} (at most 20 people), or null. */
  function share(text) {
    const s = String(text || ''), m = /(\d+)\s*(?:in|of|out of|\/)\s*(\d+)/i.exec(s);
    if (m) { const all = Math.max(1, Math.min(20, +m[2])); return { of: Math.max(0, Math.min(all, +m[1])), all }; }
    const p = /(\d+(?:\.\d+)?)\s*%/.exec(s);
    return p ? { of: Math.max(0, Math.min(10, Math.round(+p[1] / 10))), all: 10 } : null;
  }
  /** "1990: 12" lines -> [{label, value, fig}], lines without a figure left out. */
  const rowsOf = (text, max) => lines(text).map(pair).map(([label, val]) => ({ label: label || val, fig: figure(val) })).filter(r => r.fig).slice(0, max).map(r => Object.assign(r, { value: r.fig.value }));

  /* ---------- the kinds of item ---------- */
  Object.assign(M.TYPES, {
    /** A figure that counts from `from` to its value. {text, role, size, x, y, align, colour, at, dur, from, bold} */
    count: {
      uses: it => ({ roles: [it.role || 'serif'], colours: [it.colour || 'text'] }),
      lay(it, e) {
        const f = figure(it.text); if (!f) return null;
        const px = Math.max(4, Math.round(it.size * e.unit * e.sc)), family = e.fonts[it.role || 'serif'] || e.fonts.serif, font = cssFont(px, family, { bold: it.bold });
        const digit = Math.max(...Array.from('0123456789').map(d => e.width(font, d)));   // every digit as wide as the widest: a counting figure doesn't shiver
        const wide = ch => (/\d/.test(ch) ? digit : e.width(font, ch)), [x, y] = e.px(it.x, it.y, false), at = it.at || 0, dur = it.dur || 2.2;
        e.seen(at + dur);
        return { f, font, px, wide, digit, own: ch => e.width(font, ch), x, y: y + px * 0.34, align: it.align || 'centre', colour: e.colour(it.colour || 'text'), at, dur, from: it.from != null ? it.from : 0 };
      },
      draw(ctx, it, t, how) {
        if (how.scene.noText) return;
        const p = (t - it.at) / it.dur, a = Math.min(1, Math.max(0, (t - it.at) / 0.35)) * how.leave;
        if (a <= 0.003) return;
        const text = written(it.f, it.from + (it.f.value - it.from) * settle(p));
        ctx.globalAlpha = a; ctx.fillStyle = it.colour; ctx.font = it.font;
        if (M.hasRtl(text)) {   // “1,250 איש”: whole, so its words read the right way
          const w = ctx.measureText(text).width; ctx.direction = M.dirOf(text); ctx.fillText(text, it.align === 'centre' ? it.x - w / 2 : it.align === 'right' ? it.x - w : it.x, it.y); return;
        }
        const chars = Array.from(text), w = chars.reduce((n, c) => n + it.wide(c), 0);
        let x = it.align === 'centre' ? it.x - w / 2 : it.align === 'right' ? it.x - w : it.x;
        ctx.direction = 'ltr';
        for (const c of chars) { const n = it.wide(c); ctx.fillText(c, x + (n - it.own(c)) / 2, it.y); x += n; }
      }
    },
    /** Part of a circle that draws round from the top. {x, y, r, frac, w, colour, alpha, at, dur} */
    arc: {
      uses: it => ({ colours: [it.colour || 'accent'] }),
      lay(it, e) { const [x, y] = e.px(it.x, it.y, false); e.seen((it.at || 0) + (it.dur || 1.6)); return { x, y, r: it.r * e.unit * e.sc, frac: it.frac, lw: Math.max(1, it.w * e.unit * e.sc), colour: e.colour(it.colour || 'accent'), alpha: it.alpha != null ? it.alpha : 1, at: it.at || 0, dur: it.dur || 1.6 }; },
      draw(ctx, it, t, how) {
        const p = settle((t - it.at) / it.dur) * it.frac;
        if (p <= 0 || how.leave <= 0.003) return;
        ctx.globalAlpha = how.leave * it.alpha; ctx.strokeStyle = it.colour; ctx.lineWidth = it.lw; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.arc(it.x, it.y, it.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); ctx.stroke();
      }
    },
    /** A solid block that grows from its left end or its foot. {x, y (its left end / foot, middle), w, h, colour, alpha, at, dur, up} */
    block: {
      uses: it => ({ colours: [it.colour || 'accent'] }),
      lay(it, e) { const a = e.px(it.x, it.y, false); e.seen((it.at || 0) + (it.dur || 1)); return { x: a[0], y: a[1], w: it.w * e.W * e.sc, h: it.h * e.H * e.sc, colour: e.colour(it.colour || 'accent'), alpha: it.alpha != null ? it.alpha : 1, at: it.at || 0, dur: it.dur || 1, up: !!it.up }; },
      draw(ctx, it, t, how) {
        const p = settle((t - it.at) / it.dur);
        if (p <= 0 || how.leave <= 0.003) return;
        ctx.globalAlpha = how.leave * it.alpha; ctx.fillStyle = it.colour;
        if (it.up) ctx.fillRect(it.x - it.w / 2, it.y - it.h * p, it.w, it.h * p); else ctx.fillRect(it.x, it.y - it.h / 2, it.w * p, it.h);
      }
    },
    /** A dot that opens. {x, y, r, colour, at, ring} */
    dot: {
      uses: it => ({ colours: [it.colour || 'text'] }),
      lay(it, e) { const [x, y] = e.px(it.x, it.y, false); e.seen((it.at || 0) + 0.4); return { x, y, r: it.r * e.unit * e.sc, colour: e.colour(it.colour || 'text'), at: it.at || 0, ring: !!it.ring }; },
      draw(ctx, it, t, how) {
        const p = easeOut((t - it.at) / 0.4);
        if (p <= 0 || how.leave <= 0.003) return;
        ctx.globalAlpha = how.leave * p; ctx.beginPath(); ctx.arc(it.x, it.y, it.r * (0.4 + 0.6 * p), 0, Math.PI * 2);
        if (it.ring) { ctx.strokeStyle = it.colour; ctx.lineWidth = Math.max(1, it.r * 0.3); ctx.stroke(); } else { ctx.fillStyle = it.colour; ctx.fill(); }
      }
    },
    /** A small standing figure of a person. {x, y (feet), h, colour, alpha, at} */
    person: {
      uses: it => ({ colours: [it.colour || 'text'] }),
      lay(it, e) { const [x, y] = e.px(it.x, it.y, false); e.seen((it.at || 0) + 0.5); return { x, y, h: it.h * e.unit * e.sc, colour: e.colour(it.colour || 'text'), alpha: it.alpha != null ? it.alpha : 1, at: it.at || 0 }; },
      draw(ctx, it, t, how) {
        const p = easeOut((t - it.at) / 0.5);
        if (p <= 0 || how.leave <= 0.003) return;
        const h = it.h, w = h * 0.3, y = it.y + (1 - p) * h * 0.06, r = h * 0.095, leg = w * 0.44, q = w * 0.3;
        ctx.globalAlpha = how.leave * p * it.alpha; ctx.fillStyle = it.colour;
        ctx.beginPath(); ctx.arc(it.x, y - h + r, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(it.x - w / 2, y - h * 0.36);   // shoulders, then two legs
        ctx.lineTo(it.x - w / 2, y - h * 0.76 + q); ctx.quadraticCurveTo(it.x - w / 2, y - h * 0.76, it.x - w / 2 + q, y - h * 0.76); ctx.lineTo(it.x + w / 2 - q, y - h * 0.76); ctx.quadraticCurveTo(it.x + w / 2, y - h * 0.76, it.x + w / 2, y - h * 0.76 + q);
        ctx.lineTo(it.x + w / 2, y - h * 0.36); ctx.lineTo(it.x + w / 2 - w * 0.03, y); ctx.lineTo(it.x + w / 2 - w * 0.03 - leg, y); ctx.lineTo(it.x, y - h * 0.34); ctx.lineTo(it.x - w / 2 + w * 0.03 + leg, y); ctx.lineTo(it.x - w / 2 + w * 0.03, y); ctx.closePath(); ctx.fill();
      }
    }
  });

  /* ---------- the presets ---------- */
  const small = (o) => Object.assign({ t: 'text', size: 0.02, colour: 'muted', align: 'centre', reveal: 'letters' }, CAP, { track: 0.28 }, o);
  const N = (id, label, sub, fields, build, extra) => make(id, 'numbers', label, sub, fields, build, Object.assign({ duration: 6, outSec: 0.8, shadow: 0.3, drawnOnly: true }, extra));
  const PRESETS = [
    N('nb-count', 'Count up', 'one figure that counts up to its value', [F('value', 'Figure', '1,250,000'), F('label', 'Under it', 'people crossed the border that year')], v => [
      { t: 'count', text: v.text.value, size: 0.15, x: 0.5, y: 0.47, at: 0.1, dur: 2.6 },
      { t: 'line', x1: 0.42, y1: 0.585, x2: 0.58, y2: 0.585, w: 0.0014, colour: 'muted', at: 0.6, dur: 1, from: 'centre' },
      small({ field: 'label', x: 0.5, y: 0.635, at: 0.9, maxWidth: 0.7 })
    ]),
    N('nb-percent', 'Percentage', 'a ring that draws round as the figure counts', [F('value', 'Percentage', '68%'), F('label', 'Under it', 'never returned home')], v => {
      const f = figure(v.text.value) || { value: 0 }, frac = Math.max(0, Math.min(1, f.value / 100));
      return [
        { t: 'arc', x: 0.5, y: 0.44, r: 0.17, frac: 1, w: 0.0016, colour: 'muted', alpha: 0.5, at: 0, dur: 0.9 },
        { t: 'arc', x: 0.5, y: 0.44, r: 0.17, frac, w: 0.009, colour: 'accent', at: 0.2, dur: 2 },
        { t: 'count', text: v.text.value, size: 0.09, x: 0.5, y: 0.44, at: 0.2, dur: 2 },
        small({ field: 'label', x: 0.5, y: 0.7, at: 0.9, maxWidth: 0.6 })
      ];
    }),
    N('nb-people', 'So many in ten', 'a row of people, some of them lit', [F('value', 'How many', '7 in 10'), F('label', 'Under it', 'families lost someone')], v => {
      const s = share(v.text.value) || { of: 0, all: 10 }, two = s.all > 10, per = two ? Math.ceil(s.all / 2) : s.all, gap = Math.min(0.062, 0.7 / per), out = [];
      for (let i = 0; i < s.all; i++) {
        const row = Math.floor(i / per), inRow = row ? s.all - per : per, k = i - row * per;
        out.push({ t: 'person', x: 0.5 + (k - (inRow - 1) / 2) * gap, y: two ? 0.42 + row * 0.19 : 0.5, h: two ? 0.15 : 0.2, colour: i < s.of ? 'accent' : 'muted', alpha: i < s.of ? 1 : 0.45, at: 0.1 + i * 0.07 });
      }
      out.push(Object.assign({ t: 'text', field: 'value', size: 0.045, x: 0.5, y: two ? 0.7 : 0.6, align: 'centre', reveal: 'letters', at: 0.6 }, CAP, { track: 0.14 }));
      out.push(small({ field: 'label', x: 0.5, y: two ? 0.76 : 0.665, at: 0.9, maxWidth: 0.7 }));
      return out;
    }),
    N('nb-bars', 'Bars', 'up to eight things compared, the largest lit', [F('title', 'Heading (optional)', 'Rainfall, millimetres'), F('list', 'Lines (name: figure)', '1983: 412\n1984: 96\n1985: 228\n1986: 377', { multiline: true })], v => {
      const rows = rowsOf(v.text.list, 8), n = rows.length || 1, top = Math.max(...rows.map(r => Math.abs(r.value)), 1e-9), gap = Math.min(0.09, 0.56 / n), out = [];
      const y0 = 0.53 - (n - 1) * gap / 2, best = rows.findIndex(r => Math.abs(r.value) === top);
      if (String(v.text.title || '').trim()) out.push(small({ field: 'title', x: 0.5, y: y0 - 0.085, size: 0.022, at: 0.1, colour: 'text' }));
      rows.forEach((r, i) => {
        const y = y0 + i * gap, w = Math.max(0.002, 0.42 * Math.abs(r.value) / top), at = 0.35 + i * 0.14, lit = i === best;
        out.push(small({ text: r.label, x: 0.28, y, align: 'right', at, spread: 0.4, colour: lit ? 'text' : 'muted' }));
        out.push({ t: 'block', x: 0.3, y, w, h: Math.min(0.03, gap * 0.42), colour: lit ? 'accent' : 'muted', alpha: lit ? 1 : 0.55, at: at + 0.1, dur: 1.3 });
        out.push({ t: 'count', text: written(r.fig, r.value), size: 0.026, x: 0.3 + w + 0.012, y, align: 'left', colour: lit ? 'text' : 'muted', at: at + 0.1, dur: 1.3 });
      });
      return out;
    }, { duration: 7 }),
    N('nb-line', 'Over the years', 'a line that draws through the years', [F('title', 'Heading (optional)', 'People in the village'), F('list', 'Lines (year: figure)', '1960: 2,400\n1970: 2,150\n1980: 1,300\n1990: 640\n2000: 210\n2010: 38', { multiline: true })], v => {
      const rows = rowsOf(v.text.list, 14), n = rows.length, out = [];
      if (n < 2) return [small({ text: 'Two or more lines like “1990: 640”', x: 0.5, y: 0.5, at: 0.1 })];
      const lo = Math.min(0, ...rows.map(r => r.value)), hi = Math.max(...rows.map(r => r.value), lo + 1e-9), x = i => 0.18 + 0.64 * i / (n - 1), y = val => 0.68 - 0.34 * (val - lo) / (hi - lo), draw = Math.min(2.6, 0.9 + n * 0.22);
      const along = [0]; for (let i = 1; i < n; i++) along.push(along[i - 1] + Math.hypot((x(i) - x(i - 1)) * 16 / 9, y(rows[i].value) - y(rows[i - 1].value)));   // how far the line has gone at each year, so a dot opens as it gets there
      if (String(v.text.title || '').trim()) out.push(small({ field: 'title', x: 0.18, y: 0.24, align: 'left', size: 0.022, at: 0.1, colour: 'text' }));
      out.push({ t: 'line', x1: 0.16, y1: 0.7, x2: 0.84, y2: 0.7, w: 0.0012, colour: 'muted', at: 0, dur: 0.9, from: 'start' });
      out.push({ t: 'stroke', pts: rows.map((r, i) => [x(i), y(r.value)]), straight: true, w: 0.0035, colour: 'accent', at: 0.5, dur: draw, even: true });
      const every = Math.ceil(n / 8);
      rows.forEach((r, i) => {
        const at = 0.5 + draw * along[i] / along[n - 1], end = i === 0 || i === n - 1;
        out.push({ t: 'dot', x: x(i), y: y(r.value), r: end ? 0.006 : 0.0035, colour: end ? 'text' : 'accent', at });
        if (i % every === 0 || i === n - 1) out.push({ t: 'text', text: r.label, role: 'serif', size: 0.018, track: 0.1, colour: 'muted', x: x(i), y: 0.735, align: 'centre', reveal: 'fade', at: 0.3 + i * 0.06, dur: 0.6 });
        if (end) out.push({ t: 'text', text: written(r.fig, r.value), role: 'serif', size: 0.034, track: 0.04, x: x(i), y: y(r.value) - 0.05, align: 'centre', reveal: 'fade', at: at + 0.1, dur: 0.6 });
      });
      return out;
    }, { duration: 7 }),
    N('nb-two', 'Then and now, in figures', 'two figures side by side', [F('a', 'First', '312'), F('al', 'Under it', 'pupils in 1978'), F('b', 'Second', '4'), F('bl', 'Under it', 'pupils today')], v => [
      { t: 'count', text: v.text.a, size: 0.13, x: 0.31, y: 0.46, at: 0.1, dur: 1.6 }, small({ field: 'al', x: 0.31, y: 0.585, at: 0.6, maxWidth: 0.3 }),
      { t: 'line', x1: 0.5, y1: 0.36, x2: 0.5, y2: 0.61, w: 0.0014, colour: 'muted', at: 0.8, dur: 0.9, from: 'centre' },
      { t: 'count', text: v.text.b, size: 0.13, x: 0.69, y: 0.46, at: 1.5, dur: 1.4, colour: 'accent', from: (figure(v.text.a) || { value: 0 }).value }, small({ field: 'bl', x: 0.69, y: 0.585, at: 2, maxWidth: 0.3 })
    ], { duration: 7 }),
    N('nb-events', 'A life in dates', 'up to six events along a line', [F('list', 'Lines (year: what happened)', '1962: Born in Hebron Valley\n1984: The long drought\n1991: The bridge opens\n2006: Elected mayor', { multiline: true })], v => {
      const rows = lines(v.text.list).map(pair).slice(0, 6), n = rows.length || 1, out = [{ t: 'line', x1: 0.1, y1: 0.5, x2: 0.9, y2: 0.5, w: 0.0014, colour: 'muted', at: 0, dur: 0.6 + n * 0.55, from: 'start', even: true }];
      rows.forEach((r, i) => {
        const x = n === 1 ? 0.5 : 0.16 + 0.68 * i / (n - 1), at = 0.35 + i * 0.6;
        out.push({ t: 'dot', x, y: 0.5, r: 0.0055, colour: i === n - 1 ? 'accent' : 'text', at });
        out.push({ t: 'text', text: r[0] || '', role: 'serif', size: 0.036, track: 0.12, x, y: 0.44, align: 'centre', reveal: 'letters', at: at + 0.05 });
        out.push({ t: 'text', text: r[1], role: 'serif', size: 0.019, track: 0.02, colour: 'muted', x, y: 0.54, valign: 'top', align: 'centre', reveal: 'fade', at: at + 0.25, dur: 0.7, maxWidth: Math.min(0.24, 0.62 / n), lineHeight: 1.45 });
      });
      return out;
    }, { duration: 8 })
  ];
  M.add(PRESETS, [{ id: 'numbers', name: 'Numbers', hint: 'figures, shares, bars and dates' }],
    { 'nb-count': 1.25, 'nb-percent': 1.25, 'nb-people': 1.25, 'nb-bars': 1.15, 'nb-line': 1.1, 'nb-two': 1.2, 'nb-events': 1.12 });
  US.mvfxNumbers = { figure, written, share, rowsOf };
})();
