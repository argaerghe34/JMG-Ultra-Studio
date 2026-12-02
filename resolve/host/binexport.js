// JMG Ultra Studio – Export from Bin (Resolve side): every clip in a bin with its media file, Mark In/Out and the limits
// of the media; and a render of part of a clip through Resolve's Render Queue (on a temporary timeline, as
// queueItemExport). Same commands, arguments and results as jsx/tools/binexport.jsx.
'use strict';
const { engine } = require('./render');

module.exports = (R) => {
  const E = engine(R);
  return {
    /**
     * The clips in a bin. a: {binId, recursive}
     * → {bin, clips:[{id, name, path, bin, kind, offline, fps, dur, min, max, in, out, whole, subclip}]} (media seconds)
     */
    bexRead(a) {
      const folder = R.needFolder(a.binId), clips = [];
      for (const c of R.clipsIn(folder, !!a.recursive)) {
        const info = R.itemInfo(c.item, c.parts);
        if (info.isSequence) continue;
        const fps = info.fps || 25, min = info.subclip ? info.rangeStart : 0, max = info.subclip ? info.rangeEnd : info.duration;
        const mk = R.clipMarks(c.item), m = mk.video || mk.audio || {}, i = R.num(m.in), o = R.num(m.out);
        const inS = i != null ? Math.max(min, i / fps) : min, outS = o != null ? Math.min(max, (o + 1) / fps) : max;
        clips.push({ id: info.id, name: info.name, path: info.path || '', bin: info.bin, kind: info.multicam ? 'multicam' : info.kind,
          offline: !!info.offline, fps: info.fps || 0, dur: info.duration || 0, min, max, in: inS, out: outS, whole: i == null && o == null, subclip: !!info.subclip });
      }
      return { bin: R.binPath(R.partsOf(folder)), clips };
    },

    /**
     * Queue part of a clip (start–end, media seconds) in Resolve's Render Queue, on a temporary timeline that goes when
     * the render is over. The clip's own marks aren't touched. a: {id, out, preset, start, end} → {id, restored}
     */
    async bexQueueRange(a) {
      const item = R.needItem(a.id);
      return E.withRestore(async () => {
        const tl = E.scratchTimeline(item, { whole: true });
        const info = R.itemInfo(item), base = info.subclip ? info.rangeStart : 0;
        let job;
        try { job = E.addJob(tl, a.out, a.preset, { start: Math.max(0, Number(a.start) - base), end: Number(a.end) - base }); } catch (e) { E.dropScratch(tl); throw e; }
        E.scratch.set(job.id, R.id(tl));
        return { id: job.id, restored: true };
      });
    }
  };
};
