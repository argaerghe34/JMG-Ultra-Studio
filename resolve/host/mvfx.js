// JMG Ultra Studio – mVFX (Resolve side): the same commands as jsx/tools/mvfx.jsx. The Documentary pack is a set of
// Fusion templates (.setting files the panel writes from the presets): mvfxTemplates puts them in Resolve's own
// Fusion › Templates › Edit › Titles / Generators folder (so they also sit in the Effects Library), mvfxApply inserts
// one at the playhead (InsertFusionTitleIntoTimeline / InsertFusionGeneratorIntoTimeline) and sets its Text+ inputs,
// mvfxFreeze holds the frame at the playhead (exportFrame → a still above the edit), mvfxLook puts a look's .cube on
// each clip's first node (SetLUT). Resolve doesn't let add-ons keyframe, so mvfxMove says so – the panel sets a still
// punch-in through editApply instead.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');

module.exports = (R, fns) => {
  const tryCall = (f, d) => { try { const v = f(); return v == null ? d : v; } catch (e) { return d; } };
  /** Resolve's master LUT folder (it reads LUTs only from there): Mac /Library/…, Windows ProgramData. */
  const lutRoot = () => process.env.JMG_RESOLVE_LUT_ROOT || (process.platform === 'win32'
    ? path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Blackmagic Design', 'DaVinci Resolve', 'Support', 'LUT')
    : '/Library/Application Support/Blackmagic Design/DaVinci Resolve/LUT');   // JMG_RESOLVE_LUT_ROOT: unit tests
  /** The look's .cube copied into Resolve's LUT folder (subfolder "JMG Ultra Studio"), the list refreshed -> the path to
      give SetLUT; the original path when the folder can't be written (then Resolve may refuse it, said plainly). */
  function lutInResolve(file, log) {
    try {
      const dir = path.join(lutRoot(), 'JMG Ultra Studio'), to = path.join(dir, path.basename(file));
      fs.mkdirSync(dir, { recursive: true });
      const text = fs.readFileSync(file);
      if (!fs.existsSync(to) || !fs.readFileSync(to).equals(text)) fs.writeFileSync(to, text);
      tryCall(() => R.project().RefreshLUTList(), false);
      return to;
    } catch (e) { log && log.push('LUT folder not writable: ' + String(e && e.message || e)); return file; }
  }
  const TRACK = 'mVFX', SUB = 'JMG Ultra Studio';
  /** Where Resolve reads a person's own Fusion templates from (made if missing). kind: 'titles' | 'generators' */
  function templatesDir(kind) {
    const base = process.platform === 'win32'
      ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Blackmagic Design', 'DaVinci Resolve', 'Support', 'Fusion', 'Templates', 'Edit')
      : path.join(os.homedir(), 'Library', 'Application Support', 'Blackmagic Design', 'DaVinci Resolve', 'Fusion', 'Templates', 'Edit');
    return path.join(base, kind === 'generators' ? 'Generators' : 'Titles', SUB);
  }
  function clipAt(tl, kind, track, start) {
    const half = 0.5 / R.fps(tl);
    for (const ti of R.items(tl, kind === 'audio' ? 'audio' : 'video', track + 1)) if (Math.abs(R.tlSec(tl, ti.GetStart()) - start) <= half) return ti;
    return null;
  }
  /** Our n-th video track ("mVFX 1" the lowest), made on top when missing. -> 1-based index */
  function ourTrack(tl, n) {
    const want = (TRACK + ' ' + n).toLowerCase();
    for (let t = 1, c = tl.GetTrackCount('video'); t <= c; t++) if (String(tl.GetTrackName('video', t) || '').trim().toLowerCase() === want) return t;
    const c = tl.GetTrackCount('video');
    if (!tl.AddTrack('video') || tl.GetTrackCount('video') <= c) throw R.err('HOST_SCRIPT', 'AddTrack video refused', 'Resolve didn’t add a video track.', 'Check the timeline isn’t locked, then try again.');
    const t = tl.GetTrackCount('video');
    try { tl.SetTrackName('video', t, TRACK + ' ' + n); } catch (e) { /* a help only */ }
    return t;
  }
  /**
   * Resolve's InsertFusionTitle/GeneratorIntoTimeline is a ripple insert at the playhead on its destination track (seen
   * in 21.2 on 15 Dec 2026: it split the picture clip on V1 and pushed the rest along), and it can't be pointed at a
   * track (with that track locked it refuses). So: insert at the very end of the timeline, where nothing can move, then
   * put the item on an mVFX track that is free for its length, at `fromFrame` (TimelineItem.SetPosition, Resolve
   * 21.1.2+; else Timeline.MoveItems). insert() -> the timeline item. -> {ti, track (1-based), moved}
   */
  function insertOnOwnTrack(tl, fromFrame, insert, log, prepare) {
    const endTc = R.framesToTC(tl.GetEndFrame(), R.fps(tl), R.dropFrame(tl));
    if (!tryCall(() => tl.SetCurrentTimecode(endTc), false)) log.push('playhead not moved to the end');
    const ti = insert();
    if (!ti) return { ti: null, track: -1, moved: false };
    // the words and colours are set while it is still where Resolve put it, before it is moved
    if (prepare) prepare(ti);
    const len = ti.GetEnd() - ti.GetStart(), to = fromFrame + len;
    const free = t => R.items(tl, 'video', t).every(i => i === ti || i.GetEnd() <= fromFrame || i.GetStart() >= to);
    let target = -1;
    for (let n = 1; n <= 9 && target < 0; n++) {
      const want = (TRACK + ' ' + n).toLowerCase();
      let t = -1;
      for (let k = 1, c = tl.GetTrackCount('video'); k <= c; k++) if (String(tl.GetTrackName('video', k) || '').trim().toLowerCase() === want) t = k;
      if (t < 0) target = ourTrack(tl, n);            // made on top, empty
      else if (free(t) && !tryCall(() => tl.GetIsTrackLocked('video', t), false)) target = t;
    }
    if (target < 0) target = ourTrack(tl, 10);
    const pos = { trackIndex: target, startFrame: fromFrame };
    if (!tryCall(() => ti.SetPosition(pos, false), false)) tryCall(() => tl.MoveItems([ti], pos, false), false);
    const moved = trackOf(ti) === target && ti.GetStart() === fromFrame;
    if (!moved) log.push(`Resolve didn’t move it to V${target} at the playhead – it is at the end of the timeline`);
    return { ti, track: moved ? target : trackOf(ti), moved };
  }
  /** The track a timeline item sits on (Resolve 19+ tells; else -1). */
  function trackOf(ti) { const r = tryCall(() => ti.GetTrackTypeAndIndex(), null); if (!r) return -1; const i = Array.isArray(r) ? r[1] : r.trackIndex != null ? r.trackIndex : r[1]; return Number(i) > 0 ? Number(i) : -1; }
  /** The Edit page, where titles can be inserted (put back afterwards). */
  async function onEditPage(fn) {
    const api = R.api, page = api.GetCurrentPage ? api.GetCurrentPage() : '';
    if (!/^(edit|cut)$/.test(page || '')) api.OpenPage('edit');
    try { return await fn(); } finally { try { if (page && api.GetCurrentPage && api.GetCurrentPage() !== page && page !== 'media') api.OpenPage(page); } catch (e) { /* stays */ } }
  }
  /** The playhead at `sec` of a timeline (frames from its start). */
  function setPlayhead(tl, sec) {
    const fps = R.fps(tl), f = Math.max(tl.GetStartFrame(), R.tlFrame(tl, Math.max(0, Number(sec) || 0)));
    const tc = R.framesToTC(f, fps, R.dropFrame(tl));
    if (!tryCall(() => tl.SetCurrentTimecode(tc), false)) throw R.err('HOST_SCRIPT', 'SetCurrentTimecode ' + tc + ' refused', 'Resolve wouldn’t move the playhead.', 'Open the timeline on the Edit page, then try again.');
    return f;
  }

  const MODES = { overlay: 'Overlay', screen: 'Screen', multiply: 'Multiply', add: 'Add' };
  /** Blend mode and strength of a clip on the timeline (Inspector › Composite). What Resolve refuses goes in the log. */
  function dress(ti, a, log) {
    if (a.blend && a.blend !== 'normal' && !tryCall(() => ti.SetProperty('CompositeMode', MODES[a.blend] || 'Normal'), false)) log.push('blend mode not set (' + a.blend + ')');
    if (a.alpha != null && a.alpha < 1 && !tryCall(() => ti.SetProperty('Opacity', Math.round(Number(a.alpha) * 100)), false)) log.push('strength not set');
  }

  return {
    /**
     * Write the pack's template files where Resolve looks for them. a: {write:[{name, kind: 'titles'|'generators', body}]}
     * -> {dir, written:[names], restart: true when a file is new (the Effects Library lists it after a restart)}
     */
    mvfxTemplates(a) {
      const written = [], dirs = new Set(); let restart = false;
      for (const t of a.write || []) {
        const dir = templatesDir(t.kind); fs.mkdirSync(dir, { recursive: true }); dirs.add(dir);
        const file = path.join(dir, String(t.name).replace(/[\\/:*?"<>|]+/g, '-') + '.setting');
        if (!fs.existsSync(file)) restart = true;
        fs.writeFileSync(file, String(t.body), 'utf8');
        written.push(t.name);
      }
      return { dir: dirs.size === 1 ? Array.from(dirs)[0] : path.dirname(templatesDir('titles')), written, restart };
    },

    /**
     * Insert a title or generator of the pack at `start`. a: {seqId, start, seconds, name, title?: {name, inputs:{op:{input: value}}},
     * generator?: {name, blend}} -> {placed, track (0-based), trackName, start, end, note, log}
     */
    async mvfxApply(a) {
      const tl = R.needSeq(a.seqId), log = [], pr = R.project(), was = pr.GetCurrentTimeline();
      const spec = a.title || a.generator;
      if (!spec) return { placed: 0, log: ['Resolve takes a title or generator; Premiere’s layers aren’t used here'], note: '' };
      try {
        return await onEditPage(async () => {
          R.open(tl);
          const at = setPlayhead(tl, a.start);
          const tries = [spec.name, SUB + '/' + spec.name, SUB + '\\' + spec.name];
          // inserted where nothing moves (Resolve's insert ripples its track), then put on an mVFX track of its own
          const { ti, moved } = insertOnOwnTrack(tl, at, () => {
            for (const name of tries) {
              const got = tryCall(() => (a.title ? tl.InsertFusionTitleIntoTimeline(name) : tl.InsertFusionGeneratorIntoTimeline(name)), null);
              if (got) { log.push('inserted as ' + name); return got; }
              log.push('not found as ' + name);
            }
            return null;
          }, log, ti => {
            // the words and colours again, in case Resolve inserted an older copy of the template
            const inputs = (a.title && a.title.inputs) || {};
            if (!Object.keys(inputs).length) return;
            const comp = tryCall(() => ti.GetFusionCompByIndex(1), null);
            if (!comp) log.push('no Fusion comp to set the words in');
            else for (const [op, vals] of Object.entries(inputs)) {
              const tool = tryCall(() => comp.FindTool(op), null);
              if (!tool) { log.push('no tool ' + op); continue; }
              for (const [k, v] of Object.entries(vals)) if (!tryCall(() => { tool.SetInput(k, v); return true; }, false)) log.push(`${op}.${k} not set`);
            }
          });
          if (!ti) throw R.err('NOT_FOUND', 'Insert refused: ' + log.join('; '), `Resolve couldn’t find “${spec.name}” in its Effects Library.`, 'Press “Install the whole pack”, restart Resolve, then try again – or drag it from Effects Library › ' + (a.title ? 'Titles' : 'Generators') + ' › JMG Ultra Studio.');
          if (a.generator && a.generator.blend && a.generator.blend !== 'normal') {
            const mode = { overlay: 'Overlay', screen: 'Screen', multiply: 'Multiply', add: 'Add' }[a.generator.blend];
            if (!tryCall(() => ti.SetProperty('CompositeMode', mode), false)) log.push('blend mode not set (' + mode + ')');
          }
          try { ti.SetClipColor && ti.SetClipColor('Tan'); } catch (e) { /* a help only */ }
          const t = trackOf(ti), fps = R.fps(tl);
          const start = R.tlSec(tl, ti.GetStart()), end = R.tlSec(tl, ti.GetEnd());
          const note = Math.abs((end - start) - Number(a.seconds)) > 0.5 ? `Resolve laid it ${Math.round((end - start) * 10) / 10} s long – trim it in the Timeline` : '';
          const where = moved ? '' : 'Resolve put it at the end of the timeline (Resolve 21.1.2 or later moves it into place) – drag it to the playhead';
          return { placed: 1, track: t > 0 ? t - 1 : -1, trackName: t > 0 ? String(tl.GetTrackName('video', t) || '') : '', start, end, note: [note, where].filter(Boolean).join(' · '), log, fps };
        });
      } finally { if (was && R.id(was) !== R.id(tl)) await R.restoreTimeline(was); }
    },

    /**
     * An animated title: the PNG frames the panel drew, imported as one image-sequence clip and laid on a free mVFX
     * track. a: {seqId, first (the first frame's path), frames, fps, start, seconds, name, binPath, blend?, alpha?,
     * anim? (Premiere's fade keyframes – Resolve doesn't let add-ons keyframe, so it's left out here)}
     * -> {itemId, track (0-based), trackName, start, end, note, log}
     */
    async mvfxClip(a) {
      const tl = R.needSeq(a.seqId), pr = R.project(), was = pr.GetCurrentTimeline(), log = [];
      const m = /^(.*?)(\d+)(\.[a-z0-9]+)$/i.exec(path.basename(a.first));
      if (!m || !R.exists(a.first)) throw R.err('NOTHING_FOUND', 'No frames at ' + a.first, 'The title’s frames aren’t there.', 'Try again.');
      const first = Number(m[2]), n = Math.max(1, Number(a.frames) || 1), pattern = path.join(path.dirname(a.first), m[1] + '%0' + m[2].length + 'd' + m[3]);
      const folder = R.ensureBin(a.binPath || 'JMG Ultra Studio/mVFX');
      let got = R.inFolder(folder, () => R.list(R.pool().ImportMedia([{ FilePath: pattern, StartIndex: first, EndIndex: first + n - 1 }])).filter(Boolean));
      if (!got.length) { log.push('sequence import gave nothing; importing the first frame'); got = R.inFolder(folder, () => R.list(R.pool().ImportMedia([a.first])).filter(Boolean)); }
      if (!got.length) throw R.err('HOST_SCRIPT', 'ImportMedia gave nothing for ' + pattern, 'Resolve didn’t import the title’s frames.', 'Try again – or drag the folder into the Media Pool by hand.');
      const item = got[0];
      if (a.name) tryCall(() => item.SetClipProperty('Clip Name', String(a.name)), false);
      // Resolve gives an image sequence the project's frame rate, not the timeline's (24 in a new project): a title
      // drawn at 25 would then play at 24 and its entrance land a frame or so off the timeline's frames (PA9). The
      // clip is told the rate the frames were drawn at.
      const want = Number(a.fps) || R.fps(tl), had = R.clipFps(item);
      if (Math.abs(had - want) > 0.001) {
        for (const v of [want, String(want)]) { if (Math.abs(R.clipFps(item) - want) <= 0.001) break; tryCall(() => item.SetClipProperty('FPS', v), false); }
        const now = R.clipFps(item);
        log.push(Math.abs(now - want) <= 0.001 ? `frame rate set to ${want} (came in at ${had})` : `the frames came in at ${had} fps, not ${want} – set the clip’s frame rate in Clip Attributes`);
      }
      try {
        R.open(tl);
        const half = 0.5 / R.fps(tl), end = Number(a.start) + Number(a.seconds);
        let t = 0;
        for (let k = 1; k <= 12 && !t; k++) { const c = ourTrack(tl, k); if (!R.items(tl, 'video', c).some(ti => R.tlSec(tl, ti.GetStart()) < end - half && R.tlSec(tl, ti.GetEnd()) > Number(a.start) + half)) t = c; }
        if (!t) throw R.err('BAD_INPUT', 'Twelve mVFX tracks are busy at ' + a.start, 'There are already twelve titles on top of each other here.', 'Move the playhead, or remove some.');
        const placed = R.list(R.pool().AppendToTimeline([R.clipInfo(item, 0, Number(a.seconds), { trackIndex: t, recordFrame: R.tlFrame(tl, a.start), mediaType: 1 })])).filter(Boolean);
        if (!placed.length) throw R.err('HOST_SCRIPT', 'AppendToTimeline placed nothing on V' + t, 'Resolve didn’t place the title.', 'Check the track isn’t locked, then try again.');
        const ti = placed[0], start = R.tlSec(tl, ti.GetStart()), stop = R.tlSec(tl, ti.GetEnd());
        try { ti.SetClipColor && ti.SetClipColor('Tan'); } catch (e) { /* a help only */ }
        dress(ti, a, log);
        return { itemId: R.id(item), track: t - 1, trackName: String(tl.GetTrackName('video', t) || ''), start, end: stop, log, note: Math.abs((stop - start) - Number(a.seconds)) > 0.2 ? `Resolve laid it ${Math.round((stop - start) * 10) / 10} s long` : '' };
      } finally { if (was && R.id(was) !== R.id(tl)) await R.restoreTimeline(was); }
    },

    /** Hold the frame at a.at: exportFrame → a still on an mVFX track at the playhead (Resolve lays stills 5 s long). a: {seqId, at, seconds, outBase, binPath} */
    async mvfxFreeze(a) {
      const tl = R.needSeq(a.seqId), pr = R.project(), was = pr.GetCurrentTimeline();
      const file = await fns.exportFrame({ seqId: a.seqId, seconds: a.at, outBase: a.outBase });
      const items = fns.importFiles({ paths: [file], binPath: a.binPath || 'JMG Ultra Studio/mVFX' });
      if (!items.length) throw R.err('HOST_SCRIPT', 'Frame not imported: ' + file, 'Resolve didn’t import the frame.', 'Try again.');
      const item = R.needItem(items[0].id);
      try {
        R.open(tl);
        const t = ourTrack(tl, 1), fps = R.fps(tl), rec = R.tlFrame(tl, a.at);
        const got = R.list(R.pool().AppendToTimeline([R.clipInfo(item, 0, Math.min(5, Number(a.seconds) || 3), { trackIndex: t, recordFrame: rec, mediaType: 1 })])).filter(Boolean);
        if (!got.length) throw R.err('HOST_SCRIPT', 'AppendToTimeline placed nothing on V' + t, 'Resolve didn’t place the held frame.', 'Check the track isn’t locked, then try again.');
        const ti = got[0], start = R.tlSec(tl, ti.GetStart()), end = R.tlSec(tl, ti.GetEnd());
        return { itemId: items[0].id, track: t - 1, start, end, path: file, note: Math.abs((end - start) - Number(a.seconds)) > 0.5 ? `Resolve holds stills ${Math.round((end - start) * 10) / 10} s – trim it in the Timeline` : '' };
      } finally { if (was && R.id(was) !== R.id(tl)) await R.restoreTimeline(was); }
    },

    /**
     * A picture dragged from the mVFX tab and dropped on the timeline (Resolve placed the file itself): found by its
     * file, then given its blend mode and strength. Resolve keeps the still's own length (trim it in the Timeline) and
     * takes no fade keyframes. a: {path, seconds?, blend?, alpha?, anim?, name?, binPath?}
     * -> {found: false} | {found: true, seqId, track (0-based), trackName, start, end, log}
     */
    mvfxDropped(a) {
      let tl = null; try { tl = R.project().GetCurrentTimeline(); } catch (e) { /* no project */ }
      if (!tl) return { found: false };
      const same = (x, y) => String(x || '').replace(/\\/g, '/').toLowerCase() === String(y || '').replace(/\\/g, '/').toLowerCase();
      const hit = R.trackItems(tl, 'video').find(o => { const mpi = R.mpiOf(o.ti);
 return mpi && same(R.prop(mpi, 'File Path'), a.path); });
      if (!hit) return { found: false };
      const log = [], start = R.tlSec(tl, hit.ti.GetStart()), end = R.tlSec(tl, hit.ti.GetEnd());
      dress(hit.ti, a, log);
      try { hit.ti.SetClipColor && hit.ti.SetClipColor('Tan'); } catch (e) { /* a help only */ }
      if (a.seconds && Math.abs((end - start) - Number(a.seconds)) > 0.2) log.push('Resolve kept the still’s own length');
      return { found: true, seqId: R.id(tl), track: hit.track - 1, trackName: String(tl.GetTrackName('video', hit.track) || ''), start, end, log };
    },

    /** Resolve doesn't let add-ons keyframe: said plainly (the panel sets a still punch-in through editApply). */
    mvfxMove(a) { return { done: 0, skipped: [], unsupported: true, why: 'Resolve doesn’t let add-ons keyframe moves – add them on the Edit page (Inspector › Transform keyframes), or use Premiere.' }; },

    /** A look: its .cube on the first node of each clip. a: {seqId, targets, look:{id, lut, label}, onlyPicture (leave our
        own mVFX tracks alone)} -> {done, skipped, log} */
    mvfxLook(a) {
      const tl = R.needSeq(a.seqId), out = { done: 0, skipped: [], log: [] };
      if (!R.exists(a.look && a.look.lut)) throw R.err('NOT_FOUND', 'LUT missing: ' + (a.look && a.look.lut), 'The look’s LUT file isn’t there.', 'Try again – the panel writes it to Documents › JMG Ultra Studio › Looks.');
      // Resolve 21.2 takes only LUTs inside its own LUT folders ("Unable to resolve the path provided" for any other
      // path, seen 15 Dec 2026): copy the look into the LUT folder's "JMG Ultra Studio" subfolder and refresh the list
      const lut = lutInResolve(a.look.lut, out.log);
      const ours = t => /^mVFX \d+$/i.test(String(tryCall(() => tl.GetTrackName('video', t + 1), '') || '').trim());
      for (const g of a.targets || []) {
        if (a.onlyPicture && ours(g.track)) { out.skipped.push({ start: g.start, why: 'a title or overlay of ours' }); continue; }
        const ti = clipAt(tl, g.kind || 'video', g.track, g.start);
        if (!ti) { out.skipped.push({ start: g.start, why: 'not on the timeline any more' }); continue; }
        // titles and generators (no Media Pool clip) are ours or the editor's graphics, not picture: no look on them
        if (a.onlyPicture && !R.mpiOf(ti)) { out.skipped.push({ start: g.start, why: 'a title or generator, not a picture clip' }); continue; }
        if (tryCall(() => ti.SetLUT(1, lut), false)) out.done++;
        else out.skipped.push({ start: g.start, why: 'Resolve refused the LUT on node 1' });
      }
      if (!out.done && out.skipped.length) throw R.err('HOST_SCRIPT', out.skipped[0].why, 'Resolve didn’t take the look.', 'On the Color page, right-click a node › LUTs › JMG Ultra Studio and pick ' + path.basename(a.look.lut) + ' (also in Documents › JMG Ultra Studio › Looks).');
      return out;
    }
  };
};
