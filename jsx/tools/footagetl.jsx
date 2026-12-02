// JMG Ultra Studio – Footage from a Timeline (Premiere side, ES3): every source clip used in a sequence, once each, in
// order of first use; and an empty sequence with the cut's own settings for the string out. The bin itself is made with
// createSubclips (full-length, unrestricted subclips, so the editor's own clips never move) and the string out with
// placeClips, both in jsx/host.jsx. Same commands and results as resolve/host/footagetl.js.
(function (U) {
    var fn = U.fn, STILL_SECS = 5;

    function seqOfItem(pi) {
        var seqs = U.project().sequences;
        for (var i = 0; i < seqs.numSequences; i++) { var s = seqs[i]; try { if (s.projectItem && s.projectItem.nodeId === pi.nodeId) return s; } catch (e) { } }
        return null;
    }
    function kindOf(pi) {
        var info = null;
        try { info = U.itemInfo(pi); } catch (e) { info = null; }
        return info;
    }

    /**
     * Every source clip used on a sequence's video and audio tracks, once each, in order of first use; nested sequences
     * are opened and their clips taken too (up to 5 deep). Titles, graphics, adjustment layers, mattes and bars aren't
     * footage and are listed as skipped.
     * a: {seqId} -> {seqId, sequence, clips:[{id, name, kind, first, start, end, path, offline, subclip, nested}], skipped:[{name, why, n}], nested:[names]}
     *   start/end: the whole clip in media seconds (a subclip: its own range; a photo: STILL_SECS).
     */
    fn.footageRead = function (a) {
        var top = U.needSeq(a.seqId), byId = {}, order = [], skipped = {}, skipOrder = [], nested = [], seen = {};
        function skip(name, why) { var k = why + '|' + name; if (!skipped[k]) { skipped[k] = { name: name, why: why, n: 0 }; skipOrder.push(k); } skipped[k].n++; }
        function walkSeq(seq, offset, depth, via) {
            seen[seq.sequenceID] = true;
            var lists = [seq.videoTracks, seq.audioTracks];
            for (var L = 0; L < 2; L++) {
                var tracks = lists[L];
                for (var t = 0; t < tracks.numTracks; t++) {
                    var tr = tracks[t];
                    for (var c = 0; c < tr.clips.numItems; c++) {
                        var ti = tr.clips[c], pi = null, isSeq = false, at = offset + ti.start.seconds;
                        try { pi = ti.projectItem; } catch (e) { pi = null; }
                        if (!pi) { skip(ti.name || 'Graphic', 'title or graphic'); continue; }
                        try { isSeq = pi.isSequence(); } catch (e) { }
                        if (isSeq) {
                            var inner = seqOfItem(pi);
                            if (!inner) { skip(pi.name, 'nested sequence not found'); continue; }
                            if (seen[inner.sequenceID]) continue;
                            if (depth >= 5) { skip(pi.name, 'nested too deep'); continue; }
                            nested.push(pi.name);
                            walkSeq(inner, at - ti.inPoint.seconds, depth + 1, pi.name);
                            continue;
                        }
                        var adj = false; try { adj = !!pi.isAdjustmentLayer(); } catch (e) { }
                        if (adj) { skip(pi.name, 'adjustment layer'); continue; }
                        var prev = byId[pi.nodeId];
                        if (prev) { if (at < prev.first) prev.first = at; continue; }
                        var info = kindOf(pi);
                        if (!info || !info.path) { skip(pi.name, 'title or graphic'); continue; }
                        if (info.kind === 'other') { skip(pi.name, 'not footage'); continue; }
                        var start = info.subclip ? info.rangeStart : 0, end = info.subclip ? info.rangeEnd : info.duration;
                        if (info.kind === 'still') { start = 0; end = STILL_SECS; }
                        if (!(end > start)) { skip(pi.name, 'length unknown'); continue; }
                        byId[pi.nodeId] = { id: pi.nodeId, name: pi.name, kind: info.kind, first: at, start: start, end: end, path: info.path, offline: !!info.offline, subclip: !!info.subclip, nested: via || '' };
                        order.push(pi.nodeId);
                    }
                }
            }
        }
        walkSeq(top, 0, 0, '');
        var clips = [], i;
        for (i = 0; i < order.length; i++) clips.push(byId[order[i]]);
        var skips = [];
        for (i = 0; i < skipOrder.length; i++) skips.push(skipped[skipOrder[i]]);
        return { seqId: top.sequenceID, sequence: top.name, clips: clips, skipped: skips, nested: nested };
    };

    /**
     * An empty sequence with the same settings and tracks as the cut, for the string out: a copy of it with every clip
     * and marker taken off (the original isn't touched). a: {seqId, name, binPath} -> {id, name}
     */
    fn.footageEmptyCopy = function (a) {
        var made = fn.cloneSequence({ seqId: a.seqId, name: a.name, binPath: a.binPath }), seq = U.needSeq(made.id), t, k;
        for (t = 0; t < seq.videoTracks.numTracks; t++) for (k = seq.videoTracks[t].clips.numItems - 1; k >= 0; k--) seq.videoTracks[t].clips[k].remove(false, false);
        for (t = 0; t < seq.audioTracks.numTracks; t++) for (k = seq.audioTracks[t].clips.numItems - 1; k >= 0; k--) seq.audioTracks[t].clips[k].remove(false, false);
        var m = seq.markers.getFirstMarker(), del = [];
        while (m) { del.push(m); m = seq.markers.getNextMarker(m); }
        for (var i = 0; i < del.length; i++) seq.markers.deleteMarker(del[i]);
        return { id: seq.sequenceID, name: seq.name };
    };
})(UStudio);
