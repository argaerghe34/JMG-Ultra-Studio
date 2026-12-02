// JMG Ultra Studio – Export from Bin (Premiere side, ES3): every clip in a bin, with its media file, In/Out and the
// limits of the media, so the panel can copy the files or render each clip through Media Encoder.
// Resolve: resolve/host/binexport.js (same commands, arguments and results).
(function (U) {
    var fn = U.fn;

    /**
     * The clips in a bin. a: {binId, recursive}
     * -> {bin, clips:[{id, name, path, bin, kind, offline, fps, dur, min, max, in, out, whole, subclip}]}
     * Times are media seconds. min/max: the part of the file the clip may use (a subclip's own range, else the whole
     * file), so handles never go past it. whole: no In/Out set (In/Out cover min–max). Sequences and bins are left out.
     */
    fn.bexRead = function (a) {
        var bin = U.needItem(a.binId), out = [];
        U.walk(bin, function (c, d) {
            if (c.type === 2 || c.type === 3) return;
            if (!a.recursive && d > 0) return;
            if (c.type !== 1) return;
            var i = U.itemInfo(c);
            if (i.kind === 'sequence' || i.kind === 'bin') return;
            var min = i.subclip ? i.rangeStart : 0, max = i.subclip ? i.rangeEnd : i.duration, ip = min, op = max;
            try { ip = c.getInPoint().seconds; op = c.getOutPoint().seconds; } catch (e) { }
            // nothing set: Premiere reports the whole clip (In at the start, Out at the end)
            var whole = Math.abs(ip - min) < 0.02 && (max <= 0 || Math.abs(op - max) < 0.05);
            out.push({ id: i.id, name: i.name, path: i.path || '', bin: i.bin, kind: i.multicam ? 'multicam' : i.merged ? 'merged' : i.kind,
                offline: !!i.offline, fps: i.fps || 0, dur: i.duration || 0, min: min, max: max, 'in': ip, out: op, whole: whole, subclip: !!i.subclip });
        });
        return { bin: U.binPath(bin), clips: out };
    };

    /**
     * Queue part of a clip in Media Encoder: its In/Out are set to start–end (media seconds) for the queueing – Media
     * Encoder takes its own copy then – and put back straight after. a: {id, out, preset, start, end}
     * -> {id: job id, restored, hadIn, hadOut}
     */
    fn.bexQueueRange = function (a) {
        var it = U.needItem(a.id);
        try { if (it.isOffline()) throw U.err('OFFLINE', it.getMediaPath()); } catch (e) { if (e.usCode) throw e; }
        var hadIn = 0, hadOut = 0, full = 0, id, restored = true;
        try { hadIn = it.getInPoint().seconds; hadOut = it.getOutPoint().seconds; } catch (e) { }
        try { var c = U.columns(it); full = c['Column.Intrinsic.MediaDuration'] ? U.ticksToSec(c['Column.Intrinsic.MediaDuration']) : 0; } catch (e) { }
        app.encoder.launchEncoder();
        try {
            it.setInPoint(Number(a.start), 4); it.setOutPoint(Number(a.end), 4);
            id = app.encoder.encodeProjectItem(it, a.out, a.preset, 1 /* in to out */, 1);
        } finally {
            try {
                it.clearInPoint(); it.clearOutPoint();
                if (hadIn > 0.0001) it.setInPoint(hadIn, 4);
                if (hadOut > 0 && (!full || hadOut < full - 0.05)) it.setOutPoint(hadOut, 4);
            } catch (e) { restored = false; }
        }
        return { id: id, restored: restored, hadIn: hadIn, hadOut: hadOut };
    };
})(UStudio);
