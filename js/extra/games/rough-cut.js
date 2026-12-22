/* Rough Cut: the rushes roll past the playhead – hold to keep a good take in your cut, let go before a fluff gets in.
   Golden takes count triple, coffee wins back some patience, and letting go right on the cut is “frame-accurate”. */
(function () {
  'use strict';
  const G = window.US.game, W = 560, H = 250, HEAD = 190, LANE = 78, LANE_H = 64, GRACE = 6;   // GRACE: px of a fluff you can brush without it counting
  const FLUFFS = ['um…', 'cough', 'boom in shot', 'phone rings', 'out of focus', 'siren', '“sorry, again”', 'lens cap', 'blinked', 'plane overhead', 'crew laughing', 'looked at camera', 'battery died', 'leaf blower', '“is it on?”', 'finger on lens', 'wrong white balance', 'ice cream van'];
  const STAGES = [[0, 'Assembly'], [20, 'Rough cut'], [45, 'Fine cut'], [75, 'Picture lock'], [110, 'The premiere']];
  const WINCES = ['The client winces.', 'The client writes something down.', 'The client asks who did that.', 'The client opens another tab.'];
  function fresh(rand) { return Object.assign(G.base(rand), { x: 0, speed: 130, streak: 0, top: 0, exact: 0, stage: 0, clips: [], next: 320, n: 0, takes: 0, kept: [], msg: 'Hold to keep the good takes', msgT: 3 }); }
  /** More rushes: good takes and fluffs in turn (sometimes two takes back to back), shorter as it speeds up. */
  function feed(s) {
    while (s.next < s.x + W * 1.5) {
      const good = s.n % 2 === 0 || s.rand() < 0.22, tight = Math.max(0.55, 1 - s.t / 150);
      const len = good ? (110 + s.rand() * 170) * tight + 50 : (45 + s.rand() * 80) * tight + 30;
      const luck = s.rand(), kind = !good ? 'fluff' : s.n > 5 && s.lives < 3 && luck < 0.16 ? 'coffee' : s.n > 5 && luck > 0.89 ? 'gold' : 'take';
      let name = kind === 'coffee' ? 'Coffee ☕' : '';
      if (kind === 'fluff') { do name = G.pick(s, FLUFFS); while (name === s.lastFluff); s.lastFluff = name; }
      if (!name) name = (kind === 'gold' ? '★ Take ' : 'Take ') + (++s.takes);
      s.clips.push({ a: s.next, b: s.next + len, good, kind, name, got: 0, bad: 0, hit: false });
      s.next += len + 14 + s.rand() * 30; s.n++;
    }
    while (s.clips.length && s.clips[0].b < s.x - HEAD - 40) s.clips.shift();
  }
  function step(s, dt, input) {
    if (s.over) return s;
    const hold = input === true || !!(input && input.hold);
    G.tick(s, dt); s.speed = 130 + Math.min(260, s.t * 4);
    if (STAGES[s.stage + 1] && s.t >= STAGES[s.stage + 1][0]) { s.stage++; G.say(s, STAGES[s.stage][1] + ' – it gets quicker', 2.2); }
    const from = s.x, to = (s.x += s.speed * dt);
    feed(s);
    for (const c of s.clips) {
      const part = Math.max(0, Math.min(to, c.b) - Math.max(from, c.a));   // how much of it passed the playhead just now
      if (part > 0 && hold && !s.over) {
        if (c.good) { c.got += part; s.score += part * 0.1 * (1 + Math.min(s.streak, 8) * 0.5) * (c.kind === 'gold' ? 3 : 1); }
        else if (!c.hit && (c.bad += part) > GRACE) { c.hit = true; s.streak = 0; G.pop(s, '✕', 'err', HEAD + 20, LANE + LANE_H + 14); G.strike(s, `“${c.name}” is in the cut. ${G.pick(s, WINCES)}`); }
      }
      if (!c.done && to >= c.b) { c.done = true; if (c.good) finish(s, c); }
    }
    return s;
  }
  /** A good take has gone by: what it was worth. */
  function finish(s, c) {
    const len = c.b - c.a, share = c.got / len, exact = len - c.got < Math.max(5, s.speed * 0.045);   // within about a frame at each end
    const pop = (t, hue) => G.pop(s, t, hue, HEAD + 24, LANE + LANE_H + 14);
    if (c.kind === 'coffee') { if (share > 0.6) { if (s.lives < 3) s.lives++; pop('+♥', 'ok'); G.say(s, 'Coffee for the client. All is forgiven.'); } return; }
    if (share > 0.9) {
      const won = 5 * Math.min(++s.streak, 8) + (exact ? 15 : 0) + (c.kind === 'gold' ? 50 : 0);
      s.top = Math.max(s.top, s.streak); s.score += won; if (exact) s.exact++;
      pop('+' + won, c.kind === 'gold' ? 'gold' : 'ok');
      G.say(s, c.kind === 'gold' ? 'Golden take! That’s the trailer.' : (exact ? 'Frame-accurate' : 'Clean take') + (s.streak > 1 ? ` ×${s.streak}` : ''));
    } else if (share < 0.25) s.streak = 0;
    if (share > 0.25) s.kept.push(share);
  }
  function draw({ g, css, font, text }, s, input) {
    font(12); text('RUSHES', 12, LANE - 14, css.text2);
    g.fillStyle = css.surface; g.fillRect(0, LANE, W, LANE_H);
    for (const c of s.clips) {
      const x = HEAD + (c.a - s.x), w = c.b - c.a;
      if (x > W || x + w < 0) continue;
      g.globalAlpha = c.hit ? 1 : 0.85; g.fillStyle = { fluff: css.err, gold: css.gold, coffee: css.coffee, take: css.ok }[c.kind]; g.fillRect(x, LANE + 4, w, LANE_H - 8);
      if (c.good && c.got) { g.globalAlpha = 1; g.fillStyle = css.accent; g.fillRect(x, LANE + LANE_H - 13, Math.min(w, c.got), 6); }
      g.globalAlpha = 1; g.save(); g.beginPath(); g.rect(x, LANE, w, LANE_H); g.clip(); text(c.name, x + 6, LANE + LANE_H / 2 - 2, css.bg); g.restore();
    }
    g.fillStyle = css.bg;   // film perforations, rolling with the rushes
    for (let x = -(s.x % 14); x < W; x += 14) { g.fillRect(x, LANE + 1, 6, 3); g.fillRect(x, LANE + LANE_H - 4, 6, 3); }
    // the playhead, lit while you hold
    g.fillStyle = input.hold ? css.accentHi : css.text; g.fillRect(HEAD - 1, LANE - 8, input.hold ? 3 : 2, LANE_H + 16);
    g.beginPath(); g.moveTo(HEAD - 7, LANE - 8); g.lineTo(HEAD + 8, LANE - 8); g.lineTo(HEAD + 0.5, LANE + 2); g.fill();
    // your cut: one block per take kept, as tall as how much of it you got
    text('YOUR CUT', 12, 176, css.text2);
    s.kept.slice(-34).forEach((share, i) => { g.fillStyle = share > 0.9 ? css.ok : css.accent; g.fillRect(12 + i * 16, 232 - share * 40, 13, share * 40); });
    text(STAGES[s.stage][1], 12, 18, css.text2);
    if (s.streak > 1) text(`streak ×${s.streak}`, 12, 37, css.ok);
  }
  G.add({ id: 'rough-cut', name: 'Rough Cut', line: 'Keep the green. Dodge the red. Impress the client.', height: H, fresh, step, feed, draw,
    how: 'Hold Space (or the mouse button) while a green take passes the playhead; let go before a red fluff. Whole takes in a row score more, letting go right on the cut is a bonus, gold counts triple, and coffee wins back patience. Three fluffs and the client walks.',
    ranks: [[0, 'Runner', 'The tea was excellent.'], [250, 'Work experience', 'You found the power button.'], [700, 'Assistant editor', 'The bins have never looked so good.'], [1800, 'Editor', 'The client said “hm” in a nice way.'], [4000, 'Senior editor', 'Only two rounds of notes.'], [8000, 'Supervising editor', 'They want you for the sequel.'], [15000, 'Legend of the edit', 'No notes. Not one. Frame this.']],
    tally: s => `${s.kept.length} takes · best streak ×${s.top} · ${s.exact} frame-accurate` });
})();
