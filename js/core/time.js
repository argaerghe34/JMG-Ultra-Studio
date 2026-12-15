/* JMG Ultra Studio – timecode helpers (panel side). */
(function () {
  'use strict';
  const US = window.US;
  const TICKS = 254016000000;

  /*
   * Timecode counts frames, not seconds: at 23.976 or 29.97, 01:00:00:00 is 3603.6 s, and 29.97 drop-frame
   * (01:00:00;00, or 01;00;00;00 as Premiere writes it) skips two frame numbers every minute but every tenth.
   * Markers (js/tools/35-markers.js) uses these too.
   */
  /** The exact rate for NTSC rates given rounded (23.976 → 24000/1001). */
  const exactFps = fps => { const f = +fps || 25, n = Math.round(f); return Math.abs(f - n * 1000 / 1001) < 0.01 && Math.abs(f - n) > 0.001 ? n * 1000 / 1001 : f; };
  const canDrop = fps => { const f = exactFps(fps), n = Math.round(f); return f !== n && n % 30 === 0; };
  /** hh:mm:ss:ff as a frame count -> seconds. */
  function tcToSec(hh, mm, ss, ff, fps = 25, drop = false) {
    const f = exactFps(fps), n = Math.round(f);
    let frames = ((hh * 60 + mm) * 60 + ss) * n + ff;
    if (drop && canDrop(f)) { const per = n / 15, mins = hh * 60 + mm; frames -= per * (mins - Math.floor(mins / 10)); }
    return frames / f;
  }
  /** Seconds -> "01:00:00:00" (drop-frame: "01;00;00;00" in Premiere, "01:00:00;00" in Resolve) at the rate given. */
  function toTC(sec, fps = 25, drop = false) {
    const f = exactFps(fps), n = Math.round(f) || 25, df = drop && canDrop(f);
    let frames = Math.round(Math.max(0, +sec || 0) * f);
    if (df) {
      const per = n / 15, perMin = n * 60 - per, per10 = n * 600 - per * 9;
      const d = Math.floor(frames / per10), m = frames % per10;
      frames += per * 9 * d + (m > per ? per * Math.floor((m - per) / perMin) : 0);
    }
    const ff = frames % n, s = Math.floor(frames / n), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60;
    const p = [hh, mm, ss, ff].map(x => String(x).padStart(2, '0'));
    const resolve = !!(US.app && typeof US.app.is === 'function' && US.app.is('resolve'));
    return df ? (resolve ? p.slice(0, 3).join(':') + ';' + p[3] : p.join(';')) : p.join(':');
  }
  /**
   * "01:02:03:12", "01:02:03;12" / "01;02;03;12" (drop-frame), "1:02:03", "02:03", "1:02:03.5", "75.5", "1h2m3s" ->
   * seconds; NaN if unreadable. Full timecodes (and hh:mm:ss) count frames at fps, as toTC writes them.
   */
  function parseTC(str, fps = 25, drop = false) {
    const s = String(str == null ? '' : str).trim();
    if (!s) return NaN;
    let m = /^(\d+)h\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?$/i.exec(s);
    if (m) return (+m[1]) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
    m = /^(\d+)m\s*(?:(\d+(?:\.\d+)?)s)?$/i.exec(s);
    if (m) return (+m[1]) * 60 + (+(m[2] || 0));
    const parts = s.split(/[:;]/);
    if (parts.some(p => !/^\d+(\.\d+)?$/.test(p))) return NaN;
    const n = parts.map(Number), whole = parts.every(p => /^\d+$/.test(p));
    if (n.length === 4 && whole) return tcToSec(n[0], n[1], n[2], n[3], fps, drop || s.includes(';'));
    if (n.length === 3 && whole) return tcToSec(n[0], n[1], n[2], 0, fps, drop);
    if (n.length === 3 && !/;/.test(s)) return n[0] * 3600 + n[1] * 60 + n[2];
    if (n.length === 2 && !/;/.test(s)) return n[0] * 60 + n[1];
    if (n.length === 1) return n[0];
    return NaN;
  }
  /** "1:02" style for YouTube chapters */
  function toYouTube(sec) {
    sec = Math.floor(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }
  US.time = { TICKS, toTC, parseTC, tcToSec, exactFps, canDrop, toYouTube, ticksToSec: t => Number(t) / TICKS, secToTicks: s => String(Math.round(s * TICKS)) };
})();
