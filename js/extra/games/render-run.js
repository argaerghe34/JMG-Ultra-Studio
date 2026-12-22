/* Render Run: the export has legs. Jump the pop-ups, duck the calls, grab the memory, and get the bar to 100%. The last
   one per cent takes as long as it always does. */
(function () {
  'use strict';
  const G = window.US.game, { clamp } = G, W = 560, H = 300, GROUND = 236, X = 96, TALL = 42, LOW = 23;
  const POPUPS = ['Not responding', 'Update now?', 'Rate this app!', 'Font missing', 'Relink media?', 'Trial expired', 'Are you sure?'], CALLS = ['Quick call?', 'You free?', 'Mum calling', 'Teams: 9 unread', '“How long left?”'];
  const HITS = ['Render failed. Retrying…', 'Unknown error (−1)', 'An error has occurred. That’s all we know.', 'Low-level exception. Rude.'];
  const LEFT = [[0, 'About 2 minutes left'], [12, 'About 4 minutes left'], [25, 'About 2 minutes left'], [38, 'About 5 hours left'], [50, 'Halfway! (It isn’t)'], [62, 'About 1 minute left'], [74, 'About 1 minute left (still)'], [86, 'Any second now'], [94, 'Nearly there. Honest'], [99, 'About 3 days left']];
  function fresh(rand) { return Object.assign(G.base(rand), { x: 0, y: 0, vy: 0, duck: false, legs: 0, speed: 200, things: [], next: 820, pct: 0, stuck: 0, exports: 0, ram: 0, hurt: 0, wasDown: false, cheer: 0, msg: 'Jump: Space or click. Duck: ↓ or click low.', msgT: 3.5 }); }
  function add(s) {
    const roll = s.rand(), at = s.next;
    if (roll < 0.36) s.things.push({ kind: 'popup', at, w: 78, h: 36, y: 0, text: G.pick(s, POPUPS) });
    else if (roll < 0.55) s.things.push({ kind: 'disk', at, w: 42, h: 46, y: 0, text: 'FULL' });
    else if (roll < 0.66) s.things.push({ kind: 'coffee', at, w: 46, h: 13, y: 0, text: '' });
    else s.things.push({ kind: 'call', at, w: 92, h: 26, y: LOW + 9, text: G.pick(s, CALLS) });
    if (s.rand() < 0.4) s.things.push({ kind: 'ram', at: at + s.speed * 0.42, w: 24, h: 18, y: 26 + s.rand() * 52, text: '' });
    s.next += s.speed * (0.98 + s.rand() * 0.75);
  }
  function step(s, dt, i) {
    if (s.over) return s;
    G.tick(s, dt); s.hurt = Math.max(0, s.hurt - dt); s.cheer = Math.max(0, s.cheer - dt);
    s.speed = 200 + Math.min(210, s.t * 2.3); s.x += s.speed * dt; s.legs += s.speed * dt / 13;
    const low = i.hold && i.mouse && i.y > GROUND - 6 && !i.keys.ArrowUp, jump = i.keys.ArrowUp || (i.hold && !low); s.duck = !!(i.keys.ArrowDown || low);
    if (jump && !s.wasDown && s.y <= 0) { s.vy = 500; s.y = 0.01; } s.wasDown = jump;
    if (s.y > 0) { s.vy -= (s.vy > 0 && jump ? 1050 : s.duck ? 3000 : 1750) * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; } }   // hold to go higher
    while (s.next < s.x + W * 1.3) add(s);
    const tall = s.duck ? LOW : TALL;
    for (const o of s.things) {
      const ox = o.at - s.x + X; if (o.gone || ox > X + 15 || ox + o.w < X - 15) continue;
      const over = s.y < o.y + o.h - 5 && s.y + tall > o.y + 5 && ox + 6 < X + 13 && ox + o.w - 6 > X - 13;
      if (o.kind === 'ram') { if (s.y < o.y + o.h + 8 && s.y + tall > o.y - 8) { o.gone = true; s.ram++; s.score += 25; if (s.pct < 99) s.pct = Math.min(99, s.pct + 2.5); G.pop(s, '+RAM', 'gold', X + 20, GROUND - o.y - 30); } continue; }
      if (over && !s.hurt) { o.gone = true; s.hurt = 1.3; s.pct = Math.max(0, s.pct - 6); G.pop(s, '−6%', 'err', X + 24, GROUND - 60); G.strike(s, G.pick(s, HITS)); if (s.over) return s; }
    }
    s.things = s.things.filter(o => o.at + o.w > s.x - X - 20);
    if (s.pct < 99) s.pct = Math.min(99, s.pct + dt * 2.3); else if ((s.stuck += dt) > 9) { s.pct = 0; s.stuck = 0; s.exports++; s.score += 400; s.cheer = 2.2; if (s.lives < 3) s.lives++; G.say(s, `Export ${s.exports} done! They’ve sent changes.`, 2.4); G.pop(s, '+400', 'gold', X + 40, GROUND - 90); }
    s.score += dt * 9 * s.speed / 200;
    return s;
  }
  /* ---------- the picture ---------- */
  function draw(kit, s) {
    const { g, css, font, text, box, dot, fade } = kit, pct = Math.floor(s.pct);
    g.fillStyle = fade(0, GROUND, '#1a1636', '#5a2f63'); g.fillRect(0, 0, W, GROUND);
    dot(440, 96, 42, 'rgba(255,190,120,.92)'); g.fillStyle = '#4a2a5c'; for (let k = 0; k < 6; k++) g.fillRect(396, 98 + k * 8, 90, 1.5 + k * 0.9);
    // a skyline of sound, at two distances
    for (const [far, col, tall, wide] of [[0.18, '#33214f', 74, 13], [0.42, '#271a40', 52, 9]]) { g.fillStyle = col; const off = s.x * far, first = Math.floor(off / wide); for (let k = first; k * wide < off + W + wide; k++) { const hh = (0.25 + Math.abs(Math.sin(k * 0.73) * Math.sin(k * 0.21 + 1))) * tall; g.fillRect(k * wide - off, GROUND - hh, wide - 2, hh); } }
    // you run on the progress bar itself
    g.fillStyle = '#15121f'; g.fillRect(0, GROUND, W, H - GROUND); box(10, GROUND + 4, W - 20, 17, 8, '#2c2740'); const bw = Math.max(16, (W - 20) * s.pct / 100); g.save(); box(10, GROUND + 4, bw, 17, 8); g.clip(); g.fillStyle = s.pct >= 99 ? '#f5b942' : '#7c6cf0'; g.fillRect(10, GROUND + 4, bw, 17); g.fillStyle = 'rgba(255,255,255,.17)'; for (let x = -((s.x * 1) % 24) - 24; x < W + 24; x += 24) { g.beginPath(); g.moveTo(x, GROUND + 21); g.lineTo(x + 9, GROUND + 4); g.lineTo(x + 20, GROUND + 4); g.lineTo(x + 11, GROUND + 21); g.fill(); } g.restore();
    font(12, 700); text(`Exporting film_v${s.exports + 1}.mp4 · ${pct}%`, 14, GROUND + 36, '#fff'); font(12); text(LEFT.filter(l => s.pct >= l[0]).pop()[1], W - 14, GROUND + 36, 'rgba(255,255,255,.7)', 'right');
    for (const o of s.things) {
      const x = o.at - s.x + X, y = GROUND - o.y - o.h; if (o.gone || x > W + 10 || x + o.w < -10) continue;
      if (o.kind === 'popup') { box(x, y, o.w, o.h, 5, '#eceaf2'); g.save(); box(x, y, o.w, 10, 5); g.fillStyle = '#c9c5d8'; g.fill(); g.restore(); dot(x + 7, y + 5, 2.4, '#ff5f57'); dot(x + 14, y + 5, 2.4, '#febc2e'); dot(x + 21, y + 5, 2.4, '#28c840'); font(9, 700); text(o.text, x + o.w / 2, y + 20, '#2a2440', 'center'); box(x + o.w / 2 - 12, y + 27, 24, 6, 3, '#7c6cf0'); }
      else if (o.kind === 'disk') { box(x, y, o.w, o.h, 6, '#aeb4c2'); box(x + 5, y + 6, o.w - 10, 20, 3, '#d6dae4'); dot(x + o.w / 2, y + 16, 7, '#8d94a5'); dot(x + o.w / 2, y + 16, 2, '#3c4150'); font(10, 900); text(o.text, x + o.w / 2, y + 36, '#c2212f', 'center'); }
      else if (o.kind === 'coffee') { g.fillStyle = '#6b4022'; g.beginPath(); g.ellipse(x + 26, GROUND - 2, 22, 4, 0, 0, Math.PI * 2); g.fill(); g.save(); g.translate(x + 10, GROUND - 7); g.rotate(-1.4); box(-6, -8, 12, 14, 2, '#f3efe6'); g.restore(); }
      else if (o.kind === 'call') { const ring = kit.still ? 0 : Math.sin(s.t * 40) * 1.4; box(x + ring, y, o.w, o.h, 13, '#23c160'); dot(x + 14 + ring, y + 13, 8, '#fff'); font(11); text('📞', x + 14 + ring, y + 14, '#111', 'center'); font(10, 700); text(o.text, x + 27 + ring, y + 13.5, '#fff'); }
      else { const yy = y + (kit.still ? 0 : Math.sin(s.t * 5 + o.at) * 3); g.save(); g.shadowColor = '#f5b942'; g.shadowBlur = 10; box(x, yy, o.w, 13, 2, '#1f8f5f'); g.restore(); for (let k = 0; k < 3; k++) { g.fillStyle = '#0d2b20'; g.fillRect(x + 3 + k * 7, yy + 3, 5, 6); } g.fillStyle = '#f5b942'; for (let k = 0; k < 5; k++) g.fillRect(x + 2 + k * 4.5, yy + 13, 2.5, 3); }
    }
    runner(kit, s);
    if (s.cheer && !kit.still) for (let k = 0; k < 40; k++) { g.fillStyle = ['#ff5a6a', '#ffc93c', '#4cc9f0', '#b26bff'][k % 4]; g.fillRect((k * 97 + s.cheer * 40) % W, ((k * 53) + (2.2 - s.cheer) * 190) % GROUND, 4, 7); }
  }
  /** A clapperboard with somewhere to be. */
  function runner(kit, s) {
    const { g, box, dot, font, text } = kit, up = s.y > 0, y = GROUND - s.y, squash = s.duck ? 0.5 : 1, top = y - (s.duck ? LOW : TALL), a = s.legs;
    if (s.hurt && Math.floor(s.hurt * 12) % 2) return;
    g.save(); g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(X, GROUND + 1, 17 - s.y * 0.06, 3, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = '#f3f1ea'; g.lineWidth = 4; g.lineCap = 'round'; const hip = y - 12 * squash; g.beginPath(); for (const p of [0, Math.PI]) { const f = up ? (p ? -7 : 8) : Math.sin(a + p) * 9, lift = up ? 4 : Math.max(0, Math.cos(a + p)) * 6; g.moveTo(X + (p ? -4 : 4), hip); g.lineTo(X + f, y - lift - 1); } g.stroke();
    g.translate(X, top + (up ? 0 : Math.abs(Math.sin(a)) * 1.5)); g.rotate(up ? -0.08 : 0.06); const bh = (s.duck ? LOW : TALL) - 12 * squash;
    box(-16, 8 * squash, 32, bh - 8 * squash, 3, '#23222b'); g.strokeStyle = '#f3f1ea'; g.lineWidth = 1.5; g.stroke();
    g.save(); g.translate(-16, 8 * squash); g.rotate(-(up ? 0.5 : 0.12 + Math.abs(Math.sin(a)) * 0.16)); g.beginPath(); g.rect(0, -7, 32, 7); g.fillStyle = '#f3f1ea'; g.fill(); g.clip(); g.fillStyle = '#23222b'; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(k * 9 - 3, 0); g.lineTo(k * 9 + 2, -7); g.lineTo(k * 9 + 6, -7); g.lineTo(k * 9 + 1, 0); g.fill(); } g.restore();
    const ey = 8 * squash + (bh - 8 * squash) * 0.45; dot(1, ey, 4, '#fff'); dot(10, ey, 4, '#fff'); dot(2.5, ey + (s.hurt ? -1 : 0.5), 1.8, '#111'); dot(11.5, ey + (s.hurt ? -1 : 0.5), 1.8, '#111'); if (s.pct >= 99) { font(9, 800); text('99', -8, ey, '#f5b942', 'center'); } g.restore();
  }
  G.add({ id: 'render-run', name: 'Render Run', line: 'Two minutes left. It has always been two minutes.', height: H, arrows: true, ink: '#fff', msgY: 62, fresh, step, draw,
    how: 'Space, ↑ or a click jumps (hold to go higher); ↓, or holding the mouse on the progress bar, ducks. Memory speeds the export up, a crash sets it back. Get to 100% and they’ll send changes. Three crashes and it’s “we’ll pick this up on Monday”.',
    ranks: [[0, 'Crashed on launch', 'Have you tried turning it off?'], [150, 'Preview quality', 'A quarter resolution, a quarter effort.'], [450, 'Background render', 'Nobody noticed. That’s the job.'], [1100, 'Export complete', 'One spelling mistake. In the title.'], [2300, 'Overnight queue', 'You finished before the fans did.'], [4500, 'Hardware accelerated', 'The laptop is now a cooker.']],
    tally: s => `${s.exports} export${s.exports === 1 ? '' : 's'} · ${s.ram} memory · ${Math.floor(s.pct)}% of the next one` });
})();
