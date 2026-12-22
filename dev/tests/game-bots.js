// Players for the hidden games' tests: each looks at a game's state and moves the mouse or presses keys, fairly well.
module.exports = {
  'rough-cut': (s, i) => { const c = s.clips.find(c => c.a <= s.x && s.x < c.b); i.hold = !!c && c.good; },
  boom: (s, i) => { const a = s.actors[s.talker], up = a.topTo < a.top - 3 || s.line < 70; i.x = a.x + s.mic.vx * -0.05; i.y = Math.max(6, Math.min(s.line, a.topTo - s.room) - (up ? 34 : 22) - Math.min(12, s.t / 8)); },
  'focus-puller': (s, i) => { const z = s.on === 'man' ? s.z : s.on === 'mug' ? 0.07 : 0.93; i.x += (40 + 480 * z - i.x) * 0.12; },
  'one-more-note': (s, i) => { s._w = (s._w || 0) - 1; if (s._w > 0) return; const n = s.notes.filter(n => n.kind !== 'praise' && n.y > 10).sort((a, b) => b.y - a.y)[0]; if (n) { i.typed = n.key; s._w = 26; } },
  'render-run': (s, i) => { const o = s.things.filter(o => o.kind !== 'ram' && !o.gone && o.at + o.w > s.x - 14).sort((a, b) => a.at - b.at)[0], d = o ? (o.at - s.x) / s.speed : 9; i.keys = { ArrowUp: !!o && o.kind !== 'call' && d < 0.2 && d > -0.12, ArrowDown: !!o && o.kind === 'call' && d < 0.22 }; }
};
