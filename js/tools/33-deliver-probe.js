/* JMG Ultra Studio – Deliver › Other editors: what a media file really holds, read from the file itself (no other
   software needed): picture or not, how many sound streams and channels, sample rate, length, frame size and rate,
   and its start timecode. Final Cut Pro refuses to link a clip whose file doesn't match what the FCPXML says about it
   ("not compatible": media type, audio channels, length), and an editor's own clip settings – channels switched off
   or remapped in Premiere – aren't the file's. So the FCPXML describes each file as it is.
   Reads QuickTime / MP4 (.mov .mp4 .m4v .m4a .3gp – the 'moov' box, also when it's at the end of a large file) and
   WAV / BWF (channels, rate, length, and the BWF start time). Anything else returns null and the edit's own values are
   used. Pure Node fs; unit-tested in dev/tests/nle-probe.test.js. */
(function () {
  'use strict';
  const US = window.US = window.US || {};
  const fs = require('fs');
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const Q = (n, d) => { const g = gcd(n, d); return { n: n / g, d: d / g }; };
  const MAX_MOOV = 96 * 1024 * 1024;

  function readAt(fd, pos, len) { const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, pos); return n === len ? b : b.subarray(0, n); }
  /** boxes inside buf[from, to): [{type, start (of content), end}] */
  function boxes(buf, from = 0, to = buf.length) {
    const out = [];
    let p = from;
    while (p + 8 <= to) {
      let size = buf.readUInt32BE(p), head = 8;
      const type = buf.toString('latin1', p + 4, p + 8);
      if (size === 1) { if (p + 16 > to) break; size = Number(buf.readBigUInt64BE(p + 8)); head = 16; } else if (size === 0) size = to - p;
      if (size < head || p + size > to) break;
      out.push({ type, start: p + head, end: p + size });
      p += size;
    }
    return out;
  }
  const child = (buf, box, type) => (box ? boxes(buf, box.start, box.end).find(b => b.type === type) || null : null);
  const path = (buf, box, ...types) => types.reduce((b, t) => child(buf, b, t), box);

  /** QuickTime / MP4: the moov box, read on its own (the media data can be many GB). */
  function readMoov(fd, size) {
    let p = 0;
    while (p + 8 <= size) {
      const h = readAt(fd, p, 16);
      if (h.length < 8) break;
      let len = h.readUInt32BE(0);
      const type = h.toString('latin1', 4, 8);
      if (len === 1) len = Number(h.readBigUInt64BE(8)); else if (len === 0) len = size - p;
      if (len < 8) break;
      if (type === 'moov') return len > MAX_MOOV ? null : readAt(fd, p, len);
      p += len;
    }
    return null;
  }
  function fullBox(buf, b) { return { v: buf[b.start], at: b.start + 4 }; }
  function mdhd(buf, b) { const { v, at } = fullBox(buf, b); return v === 1 ? { scale: buf.readUInt32BE(at + 16), dur: Number(buf.readBigUInt64BE(at + 20)) } : { scale: buf.readUInt32BE(at + 8), dur: buf.readUInt32BE(at + 12) }; }

  function probeQuickTime(fd, size) {
    const moov = readMoov(fd, size);
    if (!moov) return null;
    const root = { start: 8, end: moov.length };
    const out = { kind: 'quicktime', hasVideo: false, hasAudio: false, audioSources: 0, channels: 0, streamChannels: [], sampleRate: 0, durationSec: null, rate: null, width: 0, height: 0, tcStartSec: null, tcDrop: false };
    const mvhd = child(moov, root, 'mvhd');
    if (mvhd) { const m = mdhd(moov, mvhd); if (m.scale) out.durationSec = Q(m.dur, m.scale); }
    for (const trak of boxes(moov, root.start, root.end).filter(b => b.type === 'trak')) {
      const tkhd = child(moov, trak, 'tkhd');
      if (tkhd && !(moov.readUInt32BE(tkhd.start) & 1)) continue;   // a switched-off track
      const mdia = child(moov, trak, 'mdia'), hd = child(moov, mdia, 'hdlr'), md = child(moov, mdia, 'mdhd');
      if (!hd || !md) continue;
      const handler = moov.toString('latin1', hd.start + 8, hd.start + 12), t = mdhd(moov, md);
      const stbl = path(moov, mdia, 'minf', 'stbl'), stsd = child(moov, stbl, 'stsd');
      const entry = stsd && moov.readUInt32BE(stsd.start + 4) > 0 ? { at: stsd.start + 8, fmt: moov.toString('latin1', stsd.start + 12, stsd.start + 16) } : null;
      if (handler === 'vide' && entry) {
        out.hasVideo = true;
        const e = entry.at + 16;   // after size, format, reserved, data reference
        out.width = moov.readUInt16BE(e + 16); out.height = moov.readUInt16BE(e + 18);
        const stts = child(moov, stbl, 'stts');
        if (stts && moov.readUInt32BE(stts.start + 4) > 0) { const delta = moov.readUInt32BE(stts.start + 12); if (delta) out.rate = Q(t.scale, delta); }
        if (t.scale && t.dur) out.durationSec = Q(t.dur, t.scale);   // the picture's length, when there is one
      } else if (handler === 'soun' && entry) {
        const e = entry.at + 16, ver = moov.readUInt16BE(e);
        let ch, rate;
        if (ver === 2) { rate = moov.readDoubleBE(e + 24); ch = moov.readUInt32BE(e + 32); }
        else { ch = moov.readUInt16BE(e + 8); rate = moov.readUInt32BE(e + 16) / 65536; }
        // a QuickTime channel layout ('chan') or MP4 'enda' don't change the count; mono tracks are one each
        out.hasAudio = true; out.audioSources++; out.channels += ch; out.streamChannels.push(ch);
        if (!out.sampleRate) out.sampleRate = Math.round(rate) || t.scale;
        if (!out.hasVideo && t.scale && t.dur) out.durationSec = Q(t.dur, t.scale);
      } else if (handler === 'tmcd' && entry && out.tcStartSec == null) {
        // the timecode counts nFrames a second (25 for a 50p Panasonic file, 30 for 29.97): frames ÷ nFrames, slowed by
        // 1000/1001 when the track's own frame duration says NTSC
        const e = entry.at + 16, flags = moov.readUInt32BE(e + 4), scale = moov.readUInt32BE(e + 8), fdur = moov.readUInt32BE(e + 12), nFrames = moov[e + 16] || Math.round(scale / fdur);
        const stco = child(moov, stbl, 'stco') || child(moov, stbl, 'co64');
        if (stco && scale && fdur && moov.readUInt32BE(stco.start + 4) > 0) {
          const off = stco.type === 'co64' ? Number(moov.readBigUInt64BE(stco.start + 8)) : moov.readUInt32BE(stco.start + 8);
          const s = readAt(fd, off, 4);
          if (s.length === 4) { const k = Math.round(scale / fdur); out.tcStartSec = Q(s.readUInt32BE(0) * fdur * k, nFrames * scale); out.tcDrop = !!(flags & 1); }
        }
      }
    }
    return out.hasVideo || out.hasAudio ? out : null;
  }

  /** WAV / BWF: channels, rate, length; the BWF time reference (samples since midnight) as its start. */
  function probeWav(fd, size) {
    const h = readAt(fd, 0, 12);
    if (h.length < 12 || h.toString('latin1', 0, 4) !== 'RIFF' || h.toString('latin1', 8, 12) !== 'WAVE') return null;
    const out = { kind: 'wav', hasVideo: false, hasAudio: true, audioSources: 1, channels: 0, streamChannels: [], sampleRate: 0, durationSec: null, rate: null, width: 0, height: 0, tcStartSec: null, tcDrop: false };
    let p = 12, byteRate = 0;
    while (p + 8 <= size) {
      const c = readAt(fd, p, 8), id = c.toString('latin1', 0, 4), len = c.readUInt32BE ? c.readUInt32LE(4) : 0;
      if (id === 'fmt ') { const f = readAt(fd, p + 8, 16); out.channels = f.readUInt16LE(2); out.sampleRate = f.readUInt32LE(4); byteRate = f.readUInt32LE(8); }
      else if (id === 'bext' && len >= 346) { const b = readAt(fd, p + 8 + 338, 8); const ref = Number(b.readBigUInt64LE(0)); if (out.sampleRate || ref === 0) out._ref = ref; }
      else if (id === 'data') { if (byteRate) out.durationSec = Q(Math.min(len, size - p - 8), byteRate); }
      p += 8 + len + (len & 1);
    }
    if (!out.channels) return null;
    out.streamChannels = [out.channels];
    if (out._ref != null && out.sampleRate) out.tcStartSec = Q(out._ref, out.sampleRate);
    delete out._ref;
    return out;
  }

  /** What the file holds, or null if it can't be read (missing, or a kind this doesn't read). */
  function probe(file) {
    let fd = null;
    try {
      fd = fs.openSync(file, 'r');
      const size = fs.fstatSync(fd).size;
      if (size < 12) return null;
      const head = readAt(fd, 0, 12);
      if (head.toString('latin1', 0, 4) === 'RIFF') return probeWav(fd, size);
      if (/^(ftyp|moov|mdat|wide|free|skip|pnot|uuid)$/.test(head.toString('latin1', 4, 8))) return probeQuickTime(fd, size);
      return null;
    } catch (e) { return null; } finally { if (fd != null) try { fs.closeSync(fd); } catch (e) { /* closed */ } }
  }
  /** probe(), once per file (several clips share one), for a list of paths -> {path: info|null} */
  function probeAll(paths, cache = {}) { for (const p of paths) if (p && !(p in cache)) cache[p] = probe(p); return cache; }

  US.mediaProbe = { probe, probeAll };
})();
