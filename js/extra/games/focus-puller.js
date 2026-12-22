/* Focus Puller: he walks towards the lens and away again; you turn the ring to keep him sharp. Now and then the director
   wants the mug. Or the cat. The blur is real, and the lens gets faster (and less forgiving) as the night goes on. */
(function () {
  'use strict';
  const G = window.US.game, { clamp } = G, W = 560, H = 300, TAPE = 262;
  const STOPS = [[0, 'T4', 0.115], [20, 'T2.8', 0.095], [45, 'T2', 0.08], [75, 'T1.4', 0.066], [110, 'T0.95 – good luck', 0.054]];
  const SOFT = ['“Soft. Going again.”', '“Was that an artistic choice?”', '“The wall looked great.”', '“We’ll fix it in post.” We won’t.', '“He’s sharp in the behind-the-scenes.”'];
  const ON = { man: 'Back to HIM', mug: 'Rack to the MUG!', cat: 'Rack to the CAT!' };
  const Z = { mug: 0.07, cat: 0.93 };
  function fresh(rand) {
    const s = Object.assign(G.base(rand), { f: 0.5, v: 0, z: 0.5, zTo: 0.5, pace: 0.16, next: 2, on: 'man', rack: 9, grace: 1.5, q: 1, soft: 0, sharp: 0, run: 0, top: 0, racks: 0, stop: 0, walk: 0, lights: [], msg: 'Move the ring. Keep him sharp.', msgT: 3 });
    for (let i = 0; i < 26; i++) s.lights.push({ x: s.rand() * W, y: 24 + s.rand() * 128, r: 2 + s.rand() * 2.5, c: ['#ffce6b', '#ff7a5c', '#7ec8ff', '#ff5fa2', '#9dffb0'][i % 5], b: s.rand() * 6 });
    return s;
  }
  const depth = s => (s.on === 'man' ? s.z : Z[s.on]);
  function step(s, dt, i) {
    if (s.over) return s;
    G.tick(s, dt);
    if (STOPS[s.stop + 1] && s.t >= STOPS[s.stop + 1][0]) { s.stop++; G.say(s, `Opening up to ${STOPS[s.stop][1]}`, 1.8); }
    const hard = clamp(s.t / 80, 0, 1);
    if ((s.next -= dt) <= 0) { const far = s.rand() < 0.3 ? 0.12 : 0.3 + s.rand() * 0.45; s.zTo = clamp(s.z + (s.z > 0.5 ? -1 : 1) * far * (s.rand() < 0.25 ? -1 : 1), 0.16, 0.84); s.pace = (0.13 + s.rand() * 0.14) * (1 + hard * 1.3); s.next = (2.6 - hard * 1.4) * (0.6 + s.rand() * 0.8); }
    const d = s.zTo - s.z, v = clamp(d * 3, -s.pace, s.pace) * dt; s.z += Math.abs(v) > Math.abs(d) ? d : v; s.walk = Math.abs(d) > 0.012 ? s.walk + dt * 8 : 0;
    if ((s.rack -= dt) <= 0) { if (s.on === 'man') { s.on = s.rand() < 0.5 ? 'mug' : 'cat'; s.rack = 2.6 + s.rand(); s.racks++; } else { s.on = 'man'; s.rack = 6 + s.rand() * 5 - hard * 2; } s.grace = 1.25 - hard * 0.35; G.say(s, ON[s.on], 1.3); }
    const k = i.keys; if (k.ArrowLeft || k.ArrowRight) i.x = clamp(i.x + ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * 330 * dt, 0, W);
    const to = clamp((i.x - 40) / (W - 80), 0, 1), was = s.f; s.f += (to - s.f) * Math.min(1, dt * 11); s.v = dt ? (s.f - was) / dt : 0;
    const off = Math.abs(s.f - depth(s)), dof = STOPS[s.stop][2]; s.q = clamp(1.25 - off / dof / 1.6, 0, 1); s.grace = Math.max(0, s.grace - dt);
    if (s.q > 0.55) { s.sharp += dt; s.run += dt; s.top = Math.max(s.top, s.run); s.soft = Math.max(0, s.soft - dt * 2); }
    else if (!s.grace) { s.run = 0; if ((s.soft += dt) > 1.7) { s.soft = 0; s.grace = 1.6; G.strike(s, G.pick(s, SOFT)); } }
    s.score += s.q * dt * 14 * (1 + Math.min(3, s.run / 7));
    return s;
  }
  /* ---------- the picture ---------- */
  function draw(kit, s) {
    const { g, css, font, text, box, dot, fade, dpr } = kit, blur = z => clamp((Math.abs(s.f - z) - 0.03) * 34, 0, 13), breathe = 1 + (s.f - 0.5) * 0.035;
    const soft = (z, fn) => { const b = blur(z); g.save(); if (b > 0.4) g.filter = `blur(${(b * dpr).toFixed(1)}px)`; fn(); g.restore(); };
    g.save(); g.beginPath(); g.rect(0, 0, W, TAPE - 16); g.clip(); g.translate(W / 2, 130); g.scale(breathe, breathe); g.translate(-W / 2, -130);
    g.fillStyle = fade(0, 190, '#0a0f24', '#2c2448'); g.fillRect(-20, -20, W + 40, H);
    // the city: every light becomes a disc as the lens leaves it, as in a real one
    const far = Math.max(0, 1 - s.f) * 25; for (const l of s.lights) { const r = l.r + far; g.globalAlpha = clamp(0.95 - far * 0.028, 0.2, 1) * (0.85 + Math.sin(s.t * 1.7 + l.b) * 0.15); dot(l.x, l.y, r, l.c); if (far > 5) { g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke(); } } g.globalAlpha = 1;
    soft(0.96, () => { g.fillStyle = '#131629'; for (const [x, w, y] of [[-10, 90, 84], [84, 60, 112], [150, 76, 70], [420, 66, 98], [492, 90, 60]]) { g.fillRect(x, y, w, 120); } g.fillStyle = '#f5cf78'; for (let k = 0; k < 24; k++) if ((k * 7) % 5 < 2) g.fillRect([6, 24, 42, 60, 162, 180, 198, 430, 448, 502, 520, 540][k % 12], 122 + Math.floor(k / 12) * 18, 7, 9); });
    g.fillStyle = fade(178, 250, '#2a2740', '#12111c'); g.fillRect(-20, 178, W + 40, 90);
    soft(Z.cat, () => { g.fillStyle = '#4b3a43'; g.fillRect(430, 150, 140, 40); g.fillStyle = '#5c4a52'; for (let k = 0; k < 7; k++) g.fillRect(432 + k * 20, 153 + (k % 2) * 12, 17, 9); cat(kit, s, 486, 150); });
    soft(s.z, () => man(kit, s));
    soft(Z.mug, () => { g.fillStyle = '#3a2417'; g.beginPath(); g.moveTo(-30, 262); g.lineTo(-30, 226); g.lineTo(196, 230); g.lineTo(214, 262); g.fill(); mug(kit, s, 92, 226); });
    g.restore();
    // viewfinder: brackets round the one that matters, green when sharp
    const z = s.z, box4 = { man: [W * 0.5 - lerp(z, 62, 26), lerp(z, 14, 100), lerp(z, 124, 52), lerp(z, 130, 54)], mug: [54, 146, 92, 86], cat: [458, 100, 58, 54] }[s.on], good = s.q > 0.55, c = good ? '#3ecf8e' : s.grace ? '#f5b942' : '#ff6363';
    g.strokeStyle = c; g.lineWidth = 2; const [bx, by, bw, bh] = box4, n = 11; g.beginPath(); for (const [x, y, sx, sy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) { g.moveTo(x + n * sx, y); g.lineTo(x, y); g.lineTo(x, y + n * sy); } g.stroke();
    // the ring, with its tape marks
    g.fillStyle = '#17171d'; g.fillRect(0, TAPE - 16, W, H - TAPE + 16); g.fillStyle = '#d9d2bd'; g.fillRect(0, TAPE - 8, W, 20);
    font(10, 700); ['0.6', '1', '1.5', '2', '3', '5', '10', '∞'].forEach((t, k) => { const x = 40 + (W - 80) * k / 7; g.fillStyle = '#2a2622'; g.fillRect(x, TAPE - 8, 1.5, 6); text(t + (k < 7 ? ' m' : ''), x, TAPE + 5, '#2a2622', 'center'); });
    g.fillStyle = '#2b2b34'; for (let x = -((s.f * 900) % 9) - 9; x < W + 9; x += 9) g.fillRect(x, TAPE + 15, 5, 24);
    const fx = 40 + (W - 80) * s.f; g.fillStyle = '#ff5a3c'; g.fillRect(fx - 1.5, TAPE - 13, 3, 28); g.beginPath(); g.moveTo(fx - 7, TAPE - 14); g.lineTo(fx + 7, TAPE - 14); g.lineTo(fx, TAPE - 6); g.fill();
    font(12, 700); text(STOPS[s.stop][1].split(' ')[0], 12, 18, '#fff'); if (s.soft > 0.4) { g.fillStyle = 'rgba(255,99,99,.9)'; g.fillRect(12, 32, 90 * Math.min(1, s.soft / 1.7), 5); }
  }
  const lerp = (z, a, b) => a + (b - a) * z;
  function man(kit, s) {
    const { g, dot, box } = kit, k = lerp(s.z, 2.35, 0.95), x = W / 2 + Math.sin(s.walk * 0.5) * 2 * k, y = lerp(s.z, 78, 128) - (s.walk ? Math.abs(Math.sin(s.walk)) * 1.6 * k : 0), sw = Math.sin(s.walk) * 5;
    g.save(); g.translate(x, y); g.scale(k, k);
    g.strokeStyle = '#1b1b24'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(-6, 66); g.lineTo(-7 + sw, 104); g.moveTo(6, 66); g.lineTo(7 - sw, 104); g.stroke();
    box(-20, 19, 40, 56, 12, '#c8a24b'); g.fillStyle = '#9d7c33'; g.fillRect(-1, 24, 2, 48); g.fillStyle = '#6e2f36'; g.fillRect(-9, 17, 18, 7);   // the trench coat and scarf of somebody with a secret
    dot(0, 3, 15, '#e0ab86'); g.fillStyle = '#2b2320'; g.beginPath(); g.ellipse(0, -7, 23, 4, 0, 0, Math.PI * 2); g.fill(); box(-13, -20, 26, 13, 4, '#2b2320'); g.fillStyle = '#6e2f36'; g.fillRect(-13, -11, 26, 3);
    dot(-5, 3, 1.6, '#201a18'); dot(5, 3, 1.6, '#201a18'); g.strokeStyle = '#201a18'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-4, 11); g.quadraticCurveTo(0, 9 + Math.sin(s.t) * 2, 5, 10.5); g.stroke(); g.restore();
  }
  function cat({ g, dot }, s, x, y) {
    g.fillStyle = '#e58a3c'; g.beginPath(); g.ellipse(x, y - 14, 13, 16, 0, 0, Math.PI * 2); g.fill(); dot(x, y - 34, 10, '#e58a3c'); g.beginPath(); g.moveTo(x - 9, y - 38); g.lineTo(x - 7, y - 50); g.lineTo(x - 1, y - 42); g.moveTo(x + 9, y - 38); g.lineTo(x + 7, y - 50); g.lineTo(x + 1, y - 42); g.fill();
    g.strokeStyle = '#e58a3c'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 10, y - 4); g.quadraticCurveTo(x + 26, y - 6, x + 22 + Math.sin(s.t * 2) * 5, y - 24); g.stroke();
    const blink = Math.sin(s.t * 1.3) > 0.97; dot(x - 4, y - 35, blink ? 0.6 : 1.8, '#1b2a16'); dot(x + 4, y - 35, blink ? 0.6 : 1.8, '#1b2a16'); dot(x, y - 31, 1.2, '#7a3528');
  }
  function mug(kit, s, x, y) {
    const { g, box, font, text } = kit; g.strokeStyle = '#e9e4da'; g.lineWidth = 7; g.beginPath(); g.arc(x + 36, y - 30, 14, -1.3, 1.3); g.stroke(); box(x - 32, y - 60, 66, 62, 7, '#f3efe6'); g.fillStyle = '#4a2b1a'; g.beginPath(); g.ellipse(x + 1, y - 58, 30, 5, 0, 0, Math.PI * 2); g.fill(); font(10, 800); text('WORLD’S', x + 1, y - 38, '#c23b3b', 'center'); text('OK-EST', x + 1, y - 26, '#c23b3b', 'center'); text('DIRECTOR', x + 1, y - 14, '#c23b3b', 'center');
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 3; for (const d of [-12, 4, 18]) { g.beginPath(); g.moveTo(x + d, y - 66); g.quadraticCurveTo(x + d + Math.sin(s.t * 2 + d) * 8, y - 80, x + d, y - 94); g.stroke(); }
  }
  G.add({ id: 'focus-puller', name: 'Focus Puller', line: 'He moves. You turn the ring. He moves again.', height: H, arrows: true, ink: '#fff', msgY: 24, fresh, step, draw,
    how: 'Move the mouse left (near) and right (far), or use the arrow keys, to keep the bracketed one sharp. Green is sharp. When the director calls for the mug or the cat, get there. Too long soft, three times, and it’s somebody else’s lens.',
    ranks: [[0, 'Bit of a blur', 'Bold. Abstract. Fired.'], [200, 'Lens cap', 'You took it off. That’s a start.'], [600, 'Second assistant', 'The cat has never looked better.'], [1500, 'Focus puller', 'They checked the monitor and said nothing.'], [3000, 'First assistant', 'You heard him breathe and pulled two inches.'], [6000, 'Human autofocus', 'The lens now asks you.']],
    tally: s => `${Math.round(s.sharp)} s sharp · longest ${Math.round(s.top)} s · ${s.racks} racks` });
})();
