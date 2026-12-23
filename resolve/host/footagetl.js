// JMG Ultra Studio – Footage from a Timeline (Resolve side): every source clip used in a timeline, once each, in order
// of first use; and an empty timeline with the cut's own settings for the string out. Same commands, arguments and
// results as jsx/tools/footagetl.jsx. The bin is made with createSubclips and the string out with placeClips (core.js).
'use strict';

const STILL_SECS = 5;

module.exports = (R, fns) => {
  const tryCall = (f, d) => { try { return f(); } catch (e) { return d; } };

  return {
    /**
     * a: {seqId} -> {seqId, sequence, clips:[{id, name, kind, first, start, end, path, offline, subclip, nested}], skipped:[{name, why, n}], nested:[names]}
     * Nested timelines are opened (up to 5 deep). Titles, generators, Fusion clips, compound and multicam clips are
     * skipped and listed (Resolve's scripting can't look inside compound or multicam clips).
     */
    footageRead(a) {
      const top = R.needSeq(a.seqId), byId = new Map(), skipped = new Map(), nested = [], seen = new Set();
      const tlByItem = new Map();
      for (const tl of R.timelines()) { const mpi = tryCall(() => tl.GetMediaPoolItem(), null); if (mpi) tlByItem.set(R.id(mpi), tl); }
      const skip = (name, why) => { const k = why + '|' + name; if (!skipped.has(k)) skipped.set(k, { name, why, n: 0 }); skipped.get(k).n++; };
      const walk = (tl, offset, depth, via) => {
        seen.add(R.id(tl));
        const t0 = tl.GetStartFrame(), tfps = R.fps(tl);
        for (const type of ['video', 'audio']) for (const { ti } of R.trackItems(tl, type)) {
          const at = offset + (ti.GetStart() - t0) / tfps;
          const mpi = tryCall(() => ti.GetMediaPoolItem(), null);
          if (!mpi) { skip(String(tryCall(() => ti.GetName(), '') || 'Title'), 'title or generator'); continue; }
          const id = R.id(mpi), prev = byId.get(id);
          if (prev) { if (at < prev.first) prev.first = at; continue; }
          const info = R.itemInfo(mpi);
          if (info.isSequence) {
            const inner = tlByItem.get(id);
            if (!inner) { skip(info.name, 'nested timeline not found'); continue; }
            if (seen.has(R.id(inner))) continue;
            if (depth >= 5) { skip(info.name, 'nested too deep'); continue; }
            let left = tryCall(() => ti.GetSourceStartFrame(), null);
            if (left == null || !isFinite(left)) left = tryCall(() => ti.GetLeftOffset(), 0) || 0;
            nested.push(info.name);
            walk(inner, at - left / R.fps(inner), depth + 1, info.name);
            continue;
          }
          if (info.multicam) { skip(info.name, 'multicam clip'); continue; }
          if (/compound/i.test(String(R.prop(mpi, 'Type')))) { skip(info.name, 'compound clip'); continue; }
          if (info.kind === 'synthetic' || info.kind === 'subtitle' || !info.path) { skip(info.name, 'title or generator'); continue; }
          if (info.kind === 'other') { skip(info.name, 'not footage'); continue; }
          let start = info.subclip ? info.rangeStart : 0, end = info.subclip ? info.rangeEnd : info.duration;
          if (info.kind === 'still') { start = 0; end = STILL_SECS; }
          if (!(end > start)) { skip(info.name, 'length unknown'); continue; }
          byId.set(id, { id, name: info.name, kind: info.kind, first: at, start, end, path: info.path, offline: !!info.offline, subclip: !!info.subclip, nested: via || '' });
        }
      };
      walk(top, 0, 0, '');
      return { seqId: R.id(top), sequence: String(top.GetName() || ''), clips: [...byId.values()], skipped: [...skipped.values()], nested };
    },

    /** An empty timeline with the cut's settings and tracks: a copy with every clip and marker taken off. a: {seqId, name, binPath} -> {id, name} */
    footageEmptyCopy(a) {
      const made = fns.cloneSequence({ seqId: a.seqId, name: a.name, binPath: a.binPath }), tl = R.needSeq(made.id);
      R.open(tl);   // Resolve only deletes from the timeline that's open
      for (const type of ['video', 'audio', 'subtitle']) {
        const items = R.trackItems(tl, type).map(x => x.ti);
        if (items.length && !tryCall(() => tl.DeleteClips(items, false), false)) throw R.err('HOST_SCRIPT', 'DeleteClips refused on the copy', 'Resolve didn’t empty the new timeline.', 'Delete the timeline “' + made.name + '” and try again.');
      }
      tryCall(() => tl.DeleteMarkersByColor('All'));
      return made;
    }
  };
};
