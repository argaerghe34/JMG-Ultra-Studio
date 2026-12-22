/* One More Note: the client's notes fall towards your timeline. Click one (or press its letter) and it is done – to the
   picture behind, where you can watch a perfectly good film become what was asked for. Leave the compliments alone. */
(function () {
  'use strict';
  const G = window.US.game, { clamp } = G, W = 560, H = 300, DOWN = 250, KEYS = 'asdfghjklqwertyuiozxcvbnm';
  // [what they say, what it does to the film]
  const NOTES = [['Can the logo be bigger?', 'logo'], ['Bigger logo', 'logo'], ['Is the logo ok? Bigger?', 'logo'], ['Make it pop', 'balloon'], ['It needs to pop more', 'balloon'], ['Can it snow?', 'snow'], ['More festive', 'snow'], ['My son says add a cat', 'cat'], ['Another cat', 'cat'], ['Warmer', 'warm'], ['Too warm. Cooler', 'cool'], ['Can he be taller?', 'tall'], ['Shorter, actually', 'short'], ['Give him a hat', 'hat'], ['A bigger hat', 'hat'], ['Lens flare!', 'flare'], ['More cinematic', 'flare'], ['Where’s the call to action?', 'sale'], ['Can we say SALE?', 'sale'], ['More dynamic', 'tilt'], ['Less dynamic', 'level'], ['Can we see a drone?', 'drone'], ['I liked version 1', 'level'], ['Is it too long?', ''], ['Is it too short?', ''], ['Could it be funnier?', 'nose'], ['But also sad', 'tear'], ['My wife hates green', 'purple'], ['Make the grass greener', 'green'], ['Like the Apple one', 'white'], ['Who is that man?', ''], ['Can the sun be on the left?', 'sun'], ['Other left', 'sun']];
  const URGENT = [['NEED THIS BY 5', ''], ['CALLING YOU NOW', ''], ['ONE TINY THING', 'logo'], ['CEO WANTS A CAT', 'cat'], ['LEGAL SAYS NO', ''], ['LOGO!!!', 'logo']];
  const PRAISE = ['Love it!', 'No notes!', 'Perfect. Don’t touch it', 'This made me cry (good)'];
  const LANDED = ['“As per my last email…”', '“Just bumping this!”', '“Did you see my note?”', '“Adding my boss to this.”'];
  const picture = () => ({ logo: 1, balloon: 0, snow: 0, cat: 0, warmth: 0, tall: 1, hat: 0, flare: 0, sale: 0, tilt: 0, drone: 0, nose: 0, tear: 0, grass: '#4f8f4a', sky: 0, sun: 1 });
  function fresh(rand) { return Object.assign(G.base(rand), { notes: [], wait: 0.6, streak: 0, top: 0, version: 1, praised: 0, film: picture(), kick: 0, last: '', msg: 'Click the notes before they land', msgT: 3 }); }
  function apply(s, what) {
    const f = s.film; s.kick = 0.35;
    if (what === 'logo') f.logo = Math.min(6.5, f.logo * 1.25); else if (what === 'warm') f.warmth = Math.min(3, f.warmth + 1); else if (what === 'cool') f.warmth = Math.max(-3, f.warmth - 1);
    else if (what === 'tall') f.tall = Math.min(1.9, f.tall + 0.25); else if (what === 'short') f.tall = Math.max(0.5, f.tall - 0.25); else if (what === 'tilt') f.tilt = clamp(f.tilt + 0.05, 0, 0.15); else if (what === 'level') f.tilt = 0;
    else if (what === 'purple') f.grass = '#8a5bb0'; else if (what === 'green') f.grass = '#2fe03a'; else if (what === 'white') f.sky = 1; else if (what === 'sun') f.sun = -f.sun; else if (what) f[what] = Math.min(8, f[what] + 1);
  }
  function add(s) {
    const roll = s.rand(), kind = s.t > 8 && roll < 0.12 ? 'praise' : s.t > 15 && roll < 0.12 + Math.min(0.2, s.t / 500) ? 'urgent' : 'note';
    let text, what = ''; do { if (kind === 'praise') text = G.pick(s, PRAISE); else [text, what] = G.pick(s, kind === 'urgent' ? URGENT : NOTES); } while (text === s.last); s.last = text;
    const w = clamp(text.length * 6.6 + 34, 84, 190), free = KEYS.split('').filter(k => !s.notes.some(n => n.key === k)), spots = [];
    for (let k = 0; k < 8; k++) { const x = 8 + s.rand() * (W - w - 16); spots.push({ x, room: Math.min(...s.notes.filter(n => n.x < x + w + 6 && n.x + n.w > x - 6).map(n => n.y), 999) }); }
    const spot = spots.sort((a, b) => b.room - a.room)[0], speed = (26 + Math.min(62, s.t * 0.62)) * (kind === 'urgent' ? 1.7 : 1) * (0.85 + s.rand() * 0.3);
    s.notes.push({ text, what, kind, x: spot.x, y: -36, w, h: 30, v: speed, key: free[Math.floor(s.rand() * Math.min(free.length, 12))] || '', lean: (s.rand() - 0.5) * 0.08 });
  }
  function done(s, n) {
    s.notes.splice(s.notes.indexOf(n), 1);
    const x = clamp(n.x + n.w / 2, 40, W - 40), y = n.y + 14;
    if (n.kind === 'praise') { s.streak = 0; G.pop(s, 'why?!', 'err', x, y); G.say(s, 'You argued with a compliment.'); return; }
    s.streak++; s.top = Math.max(s.top, s.streak); s.version++;
    const won = Math.round((10 + 10 * clamp(1 - n.y / DOWN, 0, 1)) * (n.kind === 'urgent' ? 2 : 1) * (1 + Math.min(2, s.streak / 12)));
    s.score += won; G.pop(s, '+' + won, n.kind === 'urgent' ? 'gold' : 'ok', x, y); apply(s, n.what);
    if (s.streak % 15 === 0) G.say(s, `${s.streak} notes done. “Just one more…”`);
  }
  function step(s, dt, i) {
    if (s.over) return s;
    G.tick(s, dt); s.kick = Math.max(0, s.kick - dt);
    if ((s.wait -= dt) <= 0) { add(s); s.wait = Math.max(0.5, 1.75 - s.t * 0.0135) * (0.8 + s.rand() * 0.4); }
    for (const t of i.taps) { const hit = s.notes.filter(n => t.x >= n.x - 5 && t.x <= n.x + n.w + 5 && t.y >= n.y - 6 && t.y <= n.y + n.h + 6).sort((a, b) => b.y - a.y)[0]; if (hit) done(s, hit); }
    for (const k of i.typed) { const hit = s.notes.find(n => n.key === k && n.y > -20); if (hit) done(s, hit); }
    for (const n of s.notes.slice()) {
      n.y += n.v * dt; if (n.y + n.h < DOWN || s.over) continue;
      s.notes.splice(s.notes.indexOf(n), 1);
      if (n.kind === 'praise') { s.praised++; s.score += 40; if (s.lives < 3 && s.praised % 2 === 0) s.lives++; G.pop(s, '+40 ♥', 'gold', n.x + n.w / 2, DOWN - 12); G.say(s, 'You took the compliment.'); }
      else { s.streak = 0; G.pop(s, '✕', 'err', n.x + n.w / 2, DOWN - 12); G.strike(s, G.pick(s, LANDED)); }
    }
    return s;
  }
  /* ---------- the picture ---------- */
  function film(kit, s, x, y, w, hh) {
    const { g, dot, box, font, text, fade } = kit, f = s.film, sway = kit.still ? 0 : Math.sin(s.t * 1.5);
    g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); g.translate(x + w / 2, y + hh / 2); g.rotate(f.tilt + (kit.still ? 0 : s.kick * 0.05 * Math.sin(s.t * 60))); const zoom = 1 + f.tilt * 1.6 + s.kick * 0.08; g.scale(zoom, zoom); g.translate(-w / 2, -hh / 2);
    g.fillStyle = f.sky ? fade(0, hh, '#ffffff', '#dfe3ea') : fade(0, hh, '#5b8fd0', '#e7c9a4'); g.fillRect(-60, -60, w + 120, hh + 120);
    const sx = f.sun > 0 ? w * 0.8 : w * 0.2; dot(sx, 34, 16, '#ffe9a3');
    g.fillStyle = f.grass; g.beginPath(); g.moveTo(-60, hh * 0.72); g.quadraticCurveTo(w * 0.35, hh * 0.56, w + 60, hh * 0.74); g.lineTo(w + 60, hh + 80); g.lineTo(-60, hh + 80); g.fill();
    // the man the film was about
    const mx = w * 0.42, feet = hh * 0.93, tall = f.tall; g.save(); g.translate(mx, feet); g.scale(1, tall); g.strokeStyle = '#2a2d3a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-5, -26); g.lineTo(-6, 0); g.moveTo(5, -26); g.lineTo(6, 0); g.stroke(); box(-13, -62, 26, 40, 9, '#3d6b8f'); g.restore();
    const hy = feet - 62 * tall - 12; dot(mx, hy, 12, '#e3ae88'); dot(mx - 4, hy - 1, 1.4, '#222'); dot(mx + 4, hy - 1, 1.4, '#222'); g.strokeStyle = '#7a3b34'; g.lineWidth = 1.5; g.beginPath(); g.arc(mx, hy + (f.tear ? 9 : 3), 4, f.tear ? Math.PI * 1.15 : 0.2, f.tear ? Math.PI * 1.85 : Math.PI - 0.2); g.stroke();
    if (f.nose) dot(mx, hy + 2, 2.5 + f.nose, '#e23b3b'); for (let k = 0; k < f.tear; k++) dot(mx + 5 + k * 2, hy + 4 + ((s.t * 26 + k * 13) % 30), 2, '#7cc6ff');
    for (let k = 0; k < Math.min(5, f.hat); k++) { const hw = 13 + k * 1.5, top = hy - 12 - k * 13; g.fillStyle = ['#2b2320', '#7a2f36', '#2f6b4a', '#b98a2c', '#4a3f8a'][k]; g.fillRect(mx - hw - 4, top, hw * 2 + 8, 3); g.fillRect(mx - hw + 3, top - 11, hw * 2 - 6, 12); }
    font(20); for (let k = 0; k < f.cat; k++) text('🐈', w * 0.62 + (k % 4) * 27 + sway * (k % 2 ? 2 : -2), feet - 4 - Math.floor(k / 4) * 22, '#000', 'center');
    for (let k = 0; k < f.balloon; k++) { const bx = 24 + ((k * 61) % (w - 40)), by = 46 + ((k * 37) % 44) + sway * 4; g.strokeStyle = 'rgba(60,60,70,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx, by + 12); g.lineTo(bx + sway * 3, by + 40); g.stroke(); g.fillStyle = ['#ff5a6a', '#ffc93c', '#4cc9f0', '#b26bff'][k % 4]; g.beginPath(); g.ellipse(bx, by, 10, 13, 0, 0, Math.PI * 2); g.fill(); }
    for (let k = 0; k < f.drone; k++) { const dx = (s.t * 34 + k * 90) % (w + 60) - 30, dy = 22 + k * 15; g.fillStyle = '#22252e'; g.fillRect(dx - 8, dy, 16, 5); g.fillRect(dx - 15, dy - 3, 10, 2); g.fillRect(dx + 5, dy - 3, 10, 2); }
    if (f.warmth) { g.globalAlpha = Math.abs(f.warmth) * 0.13; g.fillStyle = f.warmth > 0 ? '#ff8a1e' : '#1e6bff'; g.fillRect(-60, -60, w + 120, hh + 120); g.globalAlpha = 1; }
    for (let k = 0; k < f.flare; k++) { g.globalAlpha = 0.5; g.fillStyle = '#bfe3ff'; g.fillRect(-40, 34 + k * 13 - 1, w + 80, 2.5); g.globalAlpha = 0.25; dot(w - sx + k * 22 - 30, hh * 0.6 - k * 9, 9 + k * 3, '#9fd0ff'); g.globalAlpha = 1; }
    for (let k = 0; k < f.snow * 14; k++) dot((k * 53 + Math.sin(s.t + k) * 12) % w, (k * 31 + s.t * (22 + k % 5 * 6)) % hh, 1.4 + k % 3 * 0.5, '#fff');
    if (f.sale) { g.save(); g.translate(w * 0.2, hh * 0.4); g.rotate(-0.2 + sway * 0.04); font(16 + f.sale * 5, 900); g.lineWidth = 4; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.strokeText('SALE', 0, 0); text('SALE', 0, 0, '#e0122f', 'center'); g.restore(); }
    const lw = 26 * f.logo; g.save(); g.translate(w - 8 - lw / 2 - Math.max(0, lw - w * 0.5) * 0.35, 8 + lw * 0.22); box(-lw / 2, -lw * 0.2, lw, lw * 0.42, lw * 0.08, '#111827'); font(Math.max(6, lw * 0.27), 900); text('LOGO', 0, lw * 0.015, '#fff', 'center'); g.restore();
    g.restore();
  }
  function draw(kit, s) {
    const { g, css, font, text, box } = kit, mx = 118, my = 52, mw = 324, mh = 182;
    g.fillStyle = '#191a20'; g.fillRect(0, 0, W, H); box(mx - 6, my - 6, mw + 12, mh + 12, 6, '#0b0b0e'); film(kit, s, mx, my, mw, mh);
    font(12, 700); text(`advert_v${s.version}${s.version > 6 ? '_FINAL' : ''}${s.version > 20 ? '_final2' : ''}${s.version > 40 ? '_OK-THIS-ONE' : ''}.mp4`, 12, 18, '#fff'); if (s.streak > 2) text(`streak ×${s.streak}`, 12, 37, css.ok);
    // the timeline they are all heading for
    g.fillStyle = '#24252d'; g.fillRect(0, DOWN, W, H - DOWN); for (let k = 0, x = 4; x < W; k++) { const w = 26 + (k * 37) % 58; box(x, DOWN + 7, w, 14, 3, ['#5b7bd5', '#7c6cf0', '#4f9f8f'][k % 3]); box(x, DOWN + 25, w, 14, 3, '#3f7f56'); x += w + 3; } g.fillStyle = '#ff5a3c'; g.fillRect((s.t * 24) % W, DOWN, 2, H - DOWN); g.fillStyle = 'rgba(255,99,99,.8)'; g.fillRect(0, DOWN - 1, W, 2);
    for (const n of s.notes) {
      const near = clamp((n.y - 130) / 110, 0, 1); g.save(); g.translate(n.x + n.w / 2, n.y + n.h / 2); g.rotate(n.lean + (near > 0.7 && !kit.still ? Math.sin(s.t * 26) * 0.025 : 0));
      g.globalAlpha = 0.35; box(-n.w / 2 + 2, -n.h / 2 + 4, n.w, n.h, 4, '#000'); g.globalAlpha = 1; box(-n.w / 2, -n.h / 2, n.w, n.h, 4, { note: '#ffe27a', urgent: '#ff7b6b', praise: '#a7ecb0' }[n.kind]);
      if (n.kind !== 'praise') { box(-n.w / 2 + 6, -8, 16, 16, 3, 'rgba(0,0,0,.72)'); font(11, 800); text(n.key.toUpperCase(), -n.w / 2 + 14, 0.5, '#fff', 'center'); } else { font(13); text('♥', -n.w / 2 + 14, 0, '#c2314a', 'center'); }
      font(12, 700); text(n.text, -n.w / 2 + 27, 0.5, '#1c1a12'); g.restore();
    }
  }
  G.add({ id: 'one-more-note', name: 'One More Note', line: 'They love it. They just have a few thoughts.', height: H, letters: true, ink: '#fff', msgY: 236, fresh, step, draw, apply,
    how: 'Click a note, or press its letter, before it lands on your timeline – then watch what it does to the film. Red ones are urgent and worth double. Green ones are compliments: let them land. Three missed notes and the client rings.',
    ranks: [[0, 'Seen, 09:41', 'You left them on read.'], [200, 'Junior yes-person', '“Great question!”'], [700, 'Note taker', 'The logo is now visible from space.'], [1800, 'Account whisperer', 'You said “absolutely” 60 times.'], [3500, 'Client’s favourite', 'They have your personal number. Oh no.'], [7000, 'Final_FINAL_final', 'There are no more notes. There were always more notes.']],
    tally: s => `${s.version - 1} notes done · best streak ×${s.top} · ${s.praised} compliments taken` });
})();
