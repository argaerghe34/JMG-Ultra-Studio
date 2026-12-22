/* Boom!: you hold the boom pole. The microphone hangs on it and swings; closer to whoever is talking is better sound,
   but below the top of the frame it is in shot. Actors walk, sit and stand up without telling anybody. */
(function () {
  'use strict';
  const G = window.US.game, { clamp } = G, W = 560, H = 300, FLOOR = 284, MIC = 9;
  const LINES = ['I never loved the lasagne, Greg.', 'You can’t handle the cheese!', 'It was the drone all along.', 'We’ll always have Slough.', 'Say it again, but wetter.', 'I’m not your real producer.', 'The invoice… it was coming from inside the house.', 'That’s no moon. That’s a lens cap.', 'Hold me like a C-stand.', 'I’ll be back. After lunch.', 'There is no catering.', 'You had me at “rolling”.', 'My father was a grip.', 'Nobody puts Barry in the credits.'];
  const YELLS = ['BOOM IN SHOT!', 'I CAN SEE THE BOOM!', 'WHOSE FLUFFY THING IS THAT?', 'CUT! Boom. Again.'];
  const SHOTS = [['Wide', 36], ['Mid shot', 24], ['Close-up', 13]];
  const actor = (x, name, coat, skin, hair) => ({ x, to: x, top: 150, topTo: 150, name, coat, skin, hair, walk: 0 });
  function fresh(rand) {
    return Object.assign(G.base(rand), { tip: { x: 280, y: 40 }, mic: { x: 280, y: 70, vx: 0, vy: 0 }, actors: [actor(190, 'Her', '#b5476b', '#e8b796', '#4a2c2a'), actor(380, 'Him', '#3f6f9f', '#c98d62', '#1d1a1a')], talker: 0, line: 100, room: 36, shot: 0, next: 4, words: LINES[0], q: 0, quiet: 0, inShot: 0, safe: 3.5, caught: 0, run: 0, good: 0, takes: 1, msg: 'Get close. Stay above the red line.', msgT: 3 });
  }
  const mouth = a => ({ x: a.x, y: a.top + 21 });
  function change(s) {
    const a = s.actors[s.talker], hard = clamp(s.t / 60, 0, 1), roll = s.rand();
    if (roll < 0.34) { s.talker = 1 - s.talker; s.words = G.pick(s, LINES); }
    else if (roll < 0.62) a.to = clamp(a.x + (s.rand() < 0.5 ? -1 : 1) * (70 + s.rand() * 130), 60, 500);
    else if (roll < 0.86) { a.topTo = a.topTo > 170 ? 150 : 198; if (a.topTo === 150) G.say(s, 'Standing up!', 0.9); s.words = G.pick(s, LINES); }
    else { const n = Math.floor(s.rand() * 3); s.shot = n; s.room = SHOTS[n][1]; G.say(s, SHOTS[n][0] + '!', 0.9); }
    if (s.rand() < 0.3 + hard * 0.4) { const o = s.actors[1 - s.talker]; o.to = clamp(o.x + (s.rand() - 0.5) * 200, 60, 500); }
    const [p, q] = s.actors; if (Math.abs(p.to - q.to) < 74) q.to = clamp(p.to + (p.to < 280 ? 100 : -100), 60, 500);
    s.next = (3.4 - hard * 1.9) * (0.7 + s.rand() * 0.6);
  }
  function step(s, dt, i) {
    if (s.over) return s;
    G.tick(s, dt); if ((s.next -= dt) <= 0) change(s);
    const quick = 1 + Math.min(1, s.t / 70);
    for (const a of s.actors) { const d = a.to - a.x, v = clamp(d * 4, -85 * quick, 85 * quick) * dt; a.x += Math.abs(v) > Math.abs(d) ? d : v; a.walk = Math.abs(d) > 2 ? a.walk + dt * 9 * quick : 0; a.top += (a.topTo - a.top) * Math.min(1, dt * 4.2 * quick); }
    const a = s.actors[s.talker];
    s.line += (a.top - s.room - s.line) * Math.min(1, dt * 5);
    // the pole's tip goes where the mouse is; arms get tired
    const k = i.keys; if (k.ArrowLeft || k.ArrowRight || k.ArrowUp || k.ArrowDown) { i.x = clamp(i.x + ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * 300 * dt, 0, W); i.y = clamp(i.y + ((k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0)) * 240 * dt, 0, H); }
    const ache = Math.min(7, s.t / 14), tx = i.x + Math.sin(s.t * 2.3) * ache, ty = i.y - 26 + Math.sin(s.t * 3.7) * ache * 0.6, m = s.mic;
    s.tip.x += (tx - s.tip.x) * Math.min(1, dt * 14); s.tip.y += (ty - s.tip.y) * Math.min(1, dt * 14);
    m.vx += ((s.tip.x - m.x) * 95 - m.vx * 6.5) * dt; m.vy += ((s.tip.y + 26 - m.y) * 150 - m.vy * 11) * dt; m.x += m.vx * dt; m.y += m.vy * dt;
    // how well do we hear them?
    const at = mouth(a), dist = Math.hypot(m.x - at.x, m.y - at.y); s.q = clamp(1 - (dist - 48) / 130, 0, 1);
    s.safe = Math.max(0, s.safe - dt); s.caught = Math.max(0, s.caught - dt);   // nobody shouts in the first moments, or twice at once
    if (m.y + MIC > s.line && !s.safe) { if ((s.inShot += dt) > 0.14) { s.inShot = 0; s.safe = s.caught = 1.6; s.run = 0; s.takes++; G.strike(s, G.pick(s, YELLS)); } } else s.inShot = 0;
    if (s.q < 0.2) { s.run = 0; if ((s.quiet += dt) > 1.6 && s.msgT < 0.2) G.say(s, `“${a.name === 'Her' ? 'She' : 'He'}’s off mic!”`, 0.8); if (s.quiet > 4) { s.quiet = 0; s.takes++; G.strike(s, '“We got none of that. Again.”'); } } else s.quiet = 0;
    if (s.q > 0.6 && !s.safe) { s.run += dt; s.good += dt; }
    s.score += s.q * s.q * dt * 22 * (1 + Math.min(3, s.run / 6));
    return s;
  }
  /* ---------- the picture ---------- */
  function person(kit, s, a, talking) {
    const { g, dot, box } = kit, x = a.x, y = a.top, sit = clamp((y - 150) / 48, 0, 1), swing = Math.sin(a.walk) * 9, bob = a.walk ? Math.abs(Math.sin(a.walk)) * -2 : Math.sin(s.t * 1.6 + x) * 0.8;
    g.strokeStyle = '#23222b'; g.lineWidth = 10; g.lineCap = 'round';
    const hip = y + 88 - sit * 6; g.beginPath(); g.moveTo(x - 6, hip); g.lineTo(x - 7 - swing + sit * 22, hip + 24); g.lineTo(x - 7 - swing + sit * 22, FLOOR); g.moveTo(x + 6, hip); g.lineTo(x + 7 + swing + sit * 22, hip + 24); g.lineTo(x + 7 + swing + sit * 22, FLOOR); g.stroke();
    if (sit > 0.3) { g.globalAlpha = sit; box(x - 24, hip + 8, 48, 7, 3, '#7a5532'); g.fillStyle = '#7a5532'; g.fillRect(x - 21, hip + 12, 4, FLOOR - hip - 12); g.fillRect(x + 17, hip + 12, 4, FLOOR - hip - 12); g.globalAlpha = 1; }
    box(x - 19, y + 34 + bob, 38, 62 - sit * 6, 13, a.coat);
    g.strokeStyle = a.coat; g.lineWidth = 9; g.beginPath(); g.moveTo(x - 16, y + 46 + bob); g.lineTo(x - 24 + (talking ? Math.sin(s.t * 5) * 6 : 0), y + 74 + (talking ? Math.cos(s.t * 4) * 8 : 0)); g.moveTo(x + 16, y + 46 + bob); g.lineTo(x + 24, y + 78 - swing * 0.4); g.stroke();
    dot(x, y + 16 + bob, 16, a.hair); dot(x, y + 19 + bob, 13.5, a.skin);
    const look = clamp((s.mic.x - x) / 60, -1, 1) * 2; dot(x - 5 + look, y + 17 + bob, 1.7, '#1c1c22'); dot(x + 5 + look, y + 17 + bob, 1.7, '#1c1c22');
    g.fillStyle = '#5b1f24'; const open = talking ? 1.5 + Math.abs(Math.sin(s.t * 13)) * 4 : 1; g.beginPath(); g.ellipse(x + look * 0.6, y + 25 + bob, 3.6, open, 0, 0, Math.PI * 2); g.fill();
  }
  function draw(kit, s) {
    const { g, css, font, text, box, dot, fade } = kit, line = s.line, m = s.mic, a = s.actors[s.talker];
    // the set: a flat with a window, a lamp and a floor
    g.fillStyle = fade(0, FLOOR, '#2b3350', '#6d5a72'); g.fillRect(0, 0, W, H); g.fillStyle = fade(FLOOR - 26, H, '#3a2c33', '#241b22'); g.fillRect(0, FLOOR - 26, W, 60);
    box(60, 112, 96, 92, 4, '#e7dcc6'); g.fillStyle = fade(118, 198, '#0e1a3a', '#40558f'); g.fillRect(66, 118, 84, 80); dot(126, 138, 9, '#f4eecb'); g.fillStyle = '#e7dcc6'; g.fillRect(106, 118, 3, 80); g.fillRect(66, 156, 84, 3);
    g.fillStyle = 'rgba(255,214,140,.16)'; g.beginPath(); g.moveTo(452, 176); g.lineTo(400, FLOOR); g.lineTo(524, FLOOR); g.lineTo(484, 176); g.fill(); g.fillStyle = '#caa15a'; g.beginPath(); g.moveTo(448, 180); g.lineTo(458, 152); g.lineTo(478, 152); g.lineTo(488, 180); g.fill(); g.fillStyle = '#54443a'; g.fillRect(466, 180, 4, FLOOR - 182);
    for (const p of [s.actors[1 - s.talker], a]) person(kit, s, p, p === a);
    // what is said, near the foot of the picture
    font(12); const w = Math.min(W - 40, ((g.measureText && g.measureText(s.words)) || { width: 200 }).width); g.globalAlpha = 0.7; box(W / 2 - w / 2 - 8, H - 25, w + 16, 19, 4, '#000'); g.globalAlpha = 1; text(s.words, W / 2, H - 15, '#fff', 'center');
    // above the frame: the studio nobody is meant to see
    g.fillStyle = '#0b0b10'; g.globalAlpha = 0.82; g.fillRect(0, 0, W, line); g.globalAlpha = 1;
    g.strokeStyle = '#34343f'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 22); g.lineTo(W, 22); for (let x = 20; x < W; x += 60) { g.moveTo(x, 22); g.lineTo(x + 30, 8); g.lineTo(x + 60, 22); } g.stroke();
    for (const x of [96, 300]) { g.fillStyle = '#23232c'; g.fillRect(x - 10, 24, 20, 14); g.fillStyle = 'rgba(255,240,200,.75)'; g.fillRect(x - 8, 38, 16, 3); }
    const hot = m.y + MIC > line - 9; g.strokeStyle = hot ? '#ff4d4d' : 'rgba(255,99,99,.75)'; g.lineWidth = hot ? 2.5 : 1.5; g.setLineDash([9, 6]); g.beginPath(); g.moveTo(0, line); g.lineTo(W, line); g.stroke(); g.setLineDash([]);
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, line + 20); g.lineTo(8, line + 6); g.lineTo(24, line + 6); g.moveTo(W - 24, line + 6); g.lineTo(W - 8, line + 6); g.lineTo(W - 8, line + 20); g.stroke();
    // the pole bends under the weight; the mic is a fluffy thing that hates being moved
    const bx = W + 40, by = -46; g.lineCap = 'round'; g.strokeStyle = '#111'; g.lineWidth = 6; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo((bx + s.tip.x) / 2, (by + s.tip.y) / 2 - 16, s.tip.x, s.tip.y); g.stroke(); g.strokeStyle = '#8b8f9c'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = '#444'; g.lineWidth = 2; g.beginPath(); g.moveTo(s.tip.x, s.tip.y); g.lineTo(m.x, m.y - 6); g.stroke();
    g.save(); g.translate(m.x, m.y); g.rotate(clamp(m.vx / 420, -0.7, 0.7));
    g.strokeStyle = s.caught ? '#ff8f8f' : '#a9a6a0'; g.lineWidth = 2; g.beginPath();
    for (let k = 0; k < 30; k++) { const an = k / 30 * Math.PI * 2, cx = Math.cos(an) * 19, cy = Math.sin(an) * 7, r = 1.35 + Math.sin(k * 7.3) * 0.12; g.moveTo(cx * 0.7, cy * 0.7); g.lineTo(cx * r - clamp(m.vx / 45, -9, 9), cy * r - clamp(m.vy / 45, -7, 7) + 1.5); }
    g.stroke(); g.fillStyle = s.caught ? '#c96a6a' : '#7d7a75'; g.beginPath(); g.ellipse(0, 0, 18, 7.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
    // the sound meter, REC and the take
    for (let k = 0; k < 12; k++) { const lit = k < Math.round(s.q * 12 * (0.82 + Math.abs(Math.sin(s.t * 11)) * 0.18)); g.fillStyle = lit ? (k > 9 ? '#f5b942' : '#3ecf8e') : 'rgba(255,255,255,.14)'; g.fillRect(12 + k * 9, 30, 7, 9); }
    font(12, 700); if (Math.floor(s.t * 2) % 2 === 0) dot(17, 17, 4, '#ff4d4d'); text(`REC · Take ${s.takes} · ${SHOTS[s.shot][0]}`, 27, 17, '#fff');
  }
  G.add({ id: 'boom', name: 'Boom!', line: 'Closer is better sound. In shot is a very bad day.', height: H, arrows: true, ink: '#fff', msgY: 62, fresh, step, draw,
    how: 'Move the mouse (or the arrow keys) to swing the microphone over whoever is talking. The closer, the better – but never below the red line, and mind the swing. Three ruined takes and you’re making the tea.',
    ranks: [[0, 'Tea and biscuits', 'You were in more of the film than the lead.'], [250, 'Pole holder', 'Nobody shouted. For a bit.'], [800, 'Boom operator', 'They only mentioned your arms once.'], [2000, 'Sound assistant', 'You could hear the regret in his voice.'], [4000, 'Sound recordist', 'The dead cat is purring.'], [8000, 'Voice of an angel', 'They cut the music so people could hear it.']],
    tally: s => `${Math.round(s.good)} s of lovely sound · ${s.takes} takes` });
})();
