// JMG Ultra Studio – Story (Premiere side). ES3 only.
(function () {
    var U = UStudio, fn = U.fn;

    function xmpField(item, name) {
        try { var m = new RegExp('Column\\.Intrinsic\\.' + name + '>([^<]*)<').exec(item.getProjectMetadata()); return m ? m[1] : ''; } catch (e) { return ''; }
    }
    function clipTiming(item) {
        var c = U.columns(item), fps = 25, drop = false;
        var tb = String(c['Column.Intrinsic.MediaTimebase'] || '');
        var m = /([\d.]+)\s*fps/i.exec(tb);
        if (m) fps = Number(m[1]);
        // the media's own start (camera timecode such as 14:22:10:05): Premiere gives it in ticks, or as a timecode –
        // read either, or a start of 0 makes ▶ jump before the first frame and Premiere ignores the jump
        var raw = String(c['Column.Intrinsic.MediaStart'] || ''), xmp = xmpField(item, 'MediaStart'), start = 0;
        if (/^-?\d+(\.\d+)?$/.test(raw)) start = Number(raw) / U.TICKS;
        else { var sec = U.tcToSec(raw || xmp, tb); if (isFinite(sec)) start = sec; }
        drop = xmp.indexOf(';') >= 0 || raw.indexOf(';') >= 0;
        return { fps: fps, drop: drop, start: start, audioOnly: !m, startRaw: raw, startXmp: xmp };
    }
    function pad2(n) { return (n < 10 ? '0' : '') + n; }
    /** seconds of media timecode -> "HH:MM:SS:FF" (drop-frame aware for 29.97/59.94) */
    function tc(sec, t) {
        var base = Math.round(t.fps) || 25, frames = Math.round(sec * (t.fps || 25));
        if (t.drop && (base === 30 || base === 60)) {
            var d = base === 60 ? 4 : 2, perMin = base * 60 - d, per10 = base * 600 - d * 9;
            var tens = Math.floor(frames / per10), rem = frames % per10;
            frames += 9 * d * tens + (rem > d ? d * Math.floor((rem - d) / perMin) : 0);
        }
        var ff = frames % base, s = Math.floor(frames / base);
        var sep = t.drop ? ';' : ':';
        return pad2(Math.floor(s / 3600)) + sep + pad2(Math.floor((s % 3600) / 60)) + sep + pad2(s % 60) + sep + pad2(ff);
    }

    // Windows paths match in any letter case and with either slash (a .prproj and getMediaPath can spell them differently)
    var WIN = $.os.indexOf('Windows') >= 0;
    function pathKey(p) { return WIN ? String(p).replace(/\//g, '\\').toLowerCase() : String(p); }

    /** Every clip with media (no sequences). Subclips are flagged when they share a path with their master. a.paths optional filter. */
    fn.storyClips = function (a) {
        var byPath = {}, out = [], want = null, i;
        if (a && a.paths && a.paths.length) { want = {}; for (i = 0; i < a.paths.length; i++) want[pathKey(a.paths[i])] = true; }
        U.walk(U.project().rootItem, function (c) {
            if (c.type !== 1) return;
            var isSeq = false; try { isSeq = c.isSequence(); } catch (e) { }
            if (isSeq) return;
            var p = ''; try { p = c.getMediaPath() || ''; } catch (e) { }
            if (!p) return;
            if (want && !want[pathKey(p)]) return;
            var o = { id: c.nodeId, name: c.name, path: p, bin: U.binPath(c), sub: false };
            out.push(o);
            (byPath[p] = byPath[p] || []).push({ o: o, item: c });
        });
        for (var p in byPath) {
            if (!byPath.hasOwnProperty(p) || byPath[p].length < 2) continue;
            for (i = 0; i < byPath[p].length; i++) {
                var cc = U.columns(byPath[p][i].item);
                byPath[p][i].o.sub = !!cc['Column.Intrinsic.SubclipStart'];
            }
        }
        return out;
    };

    /** Media start (timecode offset in seconds) and frame rate for clips: a.ids */
    fn.storyTiming = function (a) {
        var out = {};
        for (var i = 0; i < a.ids.length; i++) { var it = U.itemById(a.ids[i]); if (it) out[a.ids[i]] = clipTiming(it); }
        return out;
    };

    /** Open a clip in the Source Monitor at a time (seconds from the start of the media) and optionally play. */
    /** Cue (and play) a clip in the Source Monitor at a.seconds from the start of its media. a.open === false skips
        opening it again (the panel calls this again until the monitor has loaded the clip and lands on the time). */
    fn.storyCue = function (a) {
        var it = U.needItem(a.id);
        if (a.open !== false) app.sourceMonitor.openProjectItem(it);
        var t = clipTiming(it), want = Math.max(0, a.seconds || 0), tries = [];
        app.enableQE();
        var p = qe.source.player;
        try { p.stop(); } catch (e) { }
        // The Source Monitor counts from the clip's first frame (0), whatever the camera timecode (measured in Premiere
        // 26.5.2, 29 Oct 2026, on a clip starting 19:39:28:20): a jump given in camera timecode is reported back as if it
        // had worked, but the playhead stays at the first frame and plays from there. So jump counting from the first
        // frame; camera timecode is only a fallback for a Premiere that does it the other way.
        var go = function (sec, how) {
            var code = tc(sec, t);
            try { p.startScrubbing(); p.scrubTo(code); p.endScrubbing(); } catch (e) { tries.push(how + ' ' + code + ': ' + e); }
            var at = app.sourceMonitor.getPosition().seconds;
            tries.push(how + ' ' + code + ' -> ' + at);
            return at;
        };
        var near = function (x) { return Math.abs(x - want) < 0.12 || Math.abs(x - (t.start + want)) < 0.12; };
        var order = a.mode === 'media' ? ['media', 'clip'] : ['clip', 'media'], pos = null, mode = '';
        // already there (the panel checked): just play – jumping again straight before playing made Premiere 26.5 play
        // from the clip's first frame (measured 29 Oct 2026)
        if (a.play && a.there) order = [];
        for (var i = 0; i < order.length; i++) {
            if (!(t.start > 0) && i > 0) break;   // no camera timecode: both ways are the same
            pos = go(order[i] === 'media' ? t.start + want : want, order[i]);
            // counting from the first frame, the monitor must say exactly that; camera timecode it only echoes back
            if (order[i] === 'clip' ? Math.abs(pos - want) < 0.12 : near(pos)) { mode = order[i]; break; }
        }
        var before = app.sourceMonitor.getPosition().seconds, after = null;
        if (a.play) {
            $.sleep(300);
            app.sourceMonitor.play(1);
            $.sleep(350);
            after = app.sourceMonitor.getPosition().seconds;
            tries.push('play from ' + before + ' -> ' + after);
            // playing from somewhere else: jump again counting from the first frame, wait for it, and play
            if (Math.abs(after - want) > 2 && !(after >= before - 0.3 && after <= before + 2)) {
                try { p.stop(); } catch (e1) { }
                var code = tc(want, t);
                try { p.startScrubbing(); p.scrubTo(code); p.endScrubbing(); } catch (e2) { }
                $.sleep(600);
                app.sourceMonitor.play(1);
                $.sleep(350);
                after = app.sourceMonitor.getPosition().seconds;
                tries.push('again from ' + code + ' -> ' + after);
            }
        }
        var loaded = ''; try { var pi = app.sourceMonitor.getProjectItem(); loaded = pi ? pi.nodeId : ''; } catch (e) { loaded = '?'; }
        return { position: before, playing: after, timing: t, loaded: loaded, mode: mode, tries: tries };
    };
    fn.storyStop = function () { try { app.enableQE(); qe.source.player.stop(); } catch (e) { } return true; };

    /* ---------- a line dragged from the panel onto the timeline ----------
       A panel can only hand Premiere a file to drop, so the panel drags a silent stand-in exactly as long as the
       line(s). Once it lands, this swaps it for the interview clip itself – its video and audio, cut to the line's In
       and Out – at the same time, on the matching tracks. */
    function samePath(a, b) { return String(a || '').replace(/\\/g, '/').toLowerCase() === String(b || '').replace(/\\/g, '/').toLowerCase(); }
    /** a: {path (the stand-in), clips:[{id, in, out}]} -> {found:false} | {found:true, seqId, start, end, track} */
    fn.storyDropSwap = function (a) {
        var seq = U.project().activeSequence;
        if (!seq) return { found: false };
        var hit = null, track = 0, t, k, c, p;
        for (t = 0; t < seq.audioTracks.numTracks && !hit; t++) {
            for (k = 0; k < seq.audioTracks[t].clips.numItems; k++) {
                c = seq.audioTracks[t].clips[k]; p = '';
                try { p = c.projectItem ? c.projectItem.getMediaPath() : ''; } catch (e) { }
                if (samePath(p, a.path)) { hit = c; track = t; break; }
            }
        }
        if (!hit) return { found: false };
        var at = hit.start.seconds, item = hit.projectItem;
        hit.remove(false, false);
        // the stand-in leaves the project again (a bin of its own, then the bin goes)
        try { var bin = U.ensureBin('JMG Ultra Studio/.dropped'); item.moveBin(bin); bin.deleteBin(); } catch (e) { }
        var r = placeRun(seq, a.clips, at, track, track, 'overwrite');
        return { found: true, seqId: seq.sequenceID, start: at, end: r.end, track: track, placed: r.placed };
    };
    /**
     * Lay ranges one after another from a time on a video/audio track pair – overwriting, or inserting (later clips
     * move along). A clip with a label is placed in that colour (the source clip keeps its own). -> {end, placed}
     */
    function placeRun(seq, clips, at, v, au, mode) {
        var cursor = at, placed = [], i;
        for (i = 0; i < clips.length; i++) {
            var c = clips[i], it = U.needItem(c.id), orig = null, changed = false, len = c.out - c['in'];
            if (c.label != null) { try { orig = it.getColorLabel(); if (orig !== c.label) { it.setColorLabel(c.label); changed = true; } } catch (e) { } }
            try {
                if (mode === 'insert') {
                    var hadIn = 0, hadOut = 0;
                    try { hadIn = it.getInPoint().seconds; hadOut = it.getOutPoint().seconds; } catch (e) { }
                    it.setInPoint(c['in'], 4); it.setOutPoint(c.out, 4);
                    try { seq.videoTracks[v].insertClip(it, cursor); }
                    finally { try { it.clearInPoint(); it.clearOutPoint(); if (hadIn > 0.0001) it.setInPoint(hadIn, 4); if (hadOut > 0) it.setOutPoint(hadOut, 4); } catch (e) { } }
                    var got = clipAt(seq.videoTracks[v], cursor);
                    placed.push(got ? { start: got.start.seconds, end: got.end.seconds } : null);
                } else {
                    placed.push(fn.placeClips({ seqId: seq.sequenceID, clips: [{ id: c.id, 'in': c['in'], out: c.out, at: cursor, v: v, a: au }] }).placed[0]);
                }
            } finally { if (changed) { try { it.setColorLabel(orig); } catch (e) { } } }
            cursor = placed[i] ? placed[i].end : cursor + len;
        }
        return { end: cursor, placed: placed };
    }
    function firstTargeted(tracks) {
        for (var t = 0; t < tracks.numTracks; t++) { try { if (tracks[t].isTargeted()) return t; } catch (e) { } }
        return 0;
    }
    /**
     * Lines at the playhead of the open sequence, on the targeted tracks (V1/A1 when none), inserting or overwriting;
     * the playhead then moves to the end, so the next press follows on.
     * a: {clips:[{id, in, out, label?}], mode:'insert'|'overwrite'} -> {seqId, start, end, track, mode}
     */
    fn.storyPlaceAtPlayhead = function (a) {
        var seq = U.needSeq(null), at = seq.getPlayerPosition().seconds;
        var v = firstTargeted(seq.videoTracks), au = firstTargeted(seq.audioTracks), mode = a.mode === 'insert' ? 'insert' : 'overwrite';
        var r = placeRun(seq, a.clips || [], at, v, au, mode);
        try { seq.setPlayerPosition(U.secToTicks(r.end)); } catch (e) { }
        return { seqId: seq.sequenceID, start: at, end: r.end, track: v, mode: mode, placed: r.placed };
    };
    /** A line in the Source Monitor with its In and Out set, ready to drag or edit in. a: {id, in, out} */
    fn.storySourceRange = function (a) {
        var it = U.needItem(a.id);
        it.setInPoint(a['in'], 4); it.setOutPoint(a.out, 4);
        app.sourceMonitor.openProjectItem(it);
        return { opened: true, name: it.name };
    };

    /* ---------- placing lines with a colour label ----------
       A timeline clip takes the label of its project item when it is placed.
       "relabel" (default): give the source clip the theme colour, place it, then put the clip's own label back (no clutter).
       "subclips" (fallback): make a labelled subclip per line and place it whole (the Selects way; leaves a bin of subclips). */
    function clipAt(track, t) {
        var got = null, best = 1e9;
        for (var k = 0; k < track.clips.numItems; k++) { var d = Math.abs(track.clips[k].start.seconds - t); if (d < best) { best = d; got = track.clips[k]; } }
        return best < 0.02 ? got : null;
    }
    /** a: {seqId, clips:[{id, in, out, label?, name?}], cursor, method:'relabel'|'subclips', binPath} -> {cursor, placed:[{start,end}|null], method} */
    fn.storyPlace = function (a) {
        var seq = U.needSeq(a.seqId), cursor = a.cursor, placed = [], i;
        if (a.method === 'subclips') return placeAsSubclips(a, seq);
        for (i = 0; i < a.clips.length; i++) {
            var c = a.clips[i], it = U.needItem(c.id), orig = null, changed = false, r = null;
            if (c.label != null) {
                try { orig = it.getColorLabel(); if (orig !== c.label) { it.setColorLabel(c.label); changed = true; } } catch (e) { }
            }
            try { r = fn.placeClips({ seqId: a.seqId, clips: [{ id: c.id, 'in': c['in'], out: c.out }], cursor: cursor }); }
            finally { if (changed) { try { it.setColorLabel(orig); } catch (e2) { } } }
            placed.push(r.placed[0]);
            cursor = r.cursor;
        }
        return { cursor: cursor, placed: placed, method: 'relabel' };
    };
    function placeAsSubclips(a, seq) {
        var bin = U.ensureBin(a.binPath || 'JMG Ultra Studio/Story/Story clips'), track = seq.videoTracks[0], cursor = a.cursor, placed = [];
        for (var i = 0; i < a.clips.length; i++) {
            var c = a.clips[i], it = U.needItem(c.id);
            var sc = it.createSubClip(c.name || it.name, U.secToTicks(c['in']), U.secToTicks(c.out), 0, 1, 1);
            if (!sc) throw U.err('HOST_SCRIPT', 'createSubClip failed for ' + it.name);
            try { sc.moveBin(bin); } catch (e) { }
            if (c.label != null) { try { sc.setColorLabel(c.label); } catch (e) { } }
            track.overwriteClip(sc, cursor);
            var got = clipAt(track, cursor);
            if (got) { placed.push({ start: got.start.seconds, end: got.end.seconds }); cursor = got.end.seconds; }
            else { placed.push(null); cursor += c.out - c['in']; }
        }
        return { cursor: cursor, placed: placed, method: 'subclips' };
    }

    /* ---------- lines with everything in the sequence they're heard in (multicam, every audio layer) ----------
       The transcript belongs to one audio clip, but the editor works in a sequence: a multicam clip on V1 and several
       mics on the audio tracks, or the multicam's own source sequence. Each line is taken from that sequence:
       - the multicam's source sequence: the multicam clip itself, cut to the line (its angles can still be switched,
         its audio comes with it);
       - any other sequence: everything on every track at that moment, each on the same track.
       Premiere lays both halves of a clip that has picture and sound; the half that isn't wanted is taken away again,
       and as that can cut into a layer placed before, every layer is checked afterwards and laid again if it was. */
    function trackIds(track) { var o = {}; for (var k = 0; k < track.clips.numItems; k++) o[track.clips[k].nodeId] = true; return o; }
    function snapshot(tracks) { var s = []; for (var t = 0; t < tracks.numTracks; t++) s.push(trackIds(tracks[t])); return s; }
    // How close a laid clip must be to where it is wanted. Premiere puts picture on whole frames but sound to the
    // sample, so a cut between frames left picture and sound up to a frame apart: a tolerance under a frame then took
    // a wanted half away as "unwanted" (lines built with picture but no sound, or sound but no picture – fixed 23 Nov 2026).
    // Ranges are now snapped to frames, and this allows just over half a frame.
    var NEAR = 0.025;
    function frameOf(seq) { var f = 0; try { f = Number(seq.timebase) / 254016000000; } catch (e) { } return f > 0.001 && f < 1 ? f : 0.04; }
    function snapTo(x, f) { return Math.round(x / f) * f; }
    /** Is this timeline clip one of the wanted layers, exactly (same clip, track, place and length)? */
    function wanted(c, isVideo, t, want) {
        var id = null; try { id = c.projectItem.nodeId; } catch (e) { return false; }
        for (var i = 0; i < want.length; i++) {
            var w = want[i];
            if (w.video === isVideo && w.index === t && (w.item.nodeId === id || w.subId === id) && Math.abs(c.start.seconds - w.at) < NEAR && Math.abs(c.end.seconds - (w.at + (w.to - w.from) / (w.speed || 1))) < NEAR) return true;
        }
        return false;
    }
    /** Remove the clips that weren't there before on the tracks of one kind (the half overwriteClip laid that we don't
        want) – unless it landed exactly where that half is wanted anyway (a camera clip's own sound on its track). */
    function removeNew(tracks, before, isVideo, want) {
        for (var t = 0; t < tracks.numTracks; t++) {
            var old = before[t] || {};
            for (var k = tracks[t].clips.numItems - 1; k >= 0; k--) {
                var c = tracks[t].clips[k];
                if (old[c.nodeId] || wanted(c, isVideo, t, want)) continue;
                try { c.remove(false, false); } catch (e) { }
            }
        }
    }
    /** Lock every track of one kind (the half that isn't wanted then has nowhere to land) -> what to put back. */
    function lockAll(tracks) {
        var was = [];
        for (var t = 0; t < tracks.numTracks; t++) {
            var tr = tracks[t], l = null;
            try { if (typeof tr.isLocked === 'function' && typeof tr.setLocked === 'function') { l = !!tr.isLocked(); if (!l) tr.setLocked(1); } } catch (e) { l = null; }
            was.push(l);
        }
        return was;
    }
    function unlockAll(tracks, was) {
        for (var t = 0; t < was.length && t < tracks.numTracks; t++) if (was[t] === false) { try { tracks[t].setLocked(0); } catch (e) { } }
    }
    /**
     * Place one wanted layer: p {item, from, to, at, video, index} – video or audio only, on that track. Premiere lays
     * both halves of a clip with picture and sound; the other kind's tracks are locked meanwhile, and whatever half
     * still lands there is taken away again. When picture and sound of a line come from different clips or are cut at
     * different times (a split edit, a camera over another file's sound), that half could overwrite a layer already laid
     * – such a layer is laid again from a one-half subclip (placeOneHalf).
     */
    function placeHalf(seq, p, want) {
        var it = p.item, hadIn = 0, hadOut = 0;
        try { hadIn = it.getInPoint().seconds; hadOut = it.getOutPoint().seconds; } catch (e) { }
        var track = p.video ? seq.videoTracks[p.index] : seq.audioTracks[p.index];
        var others = p.video ? seq.audioTracks : seq.videoTracks, before = snapshot(others), was = lockAll(others);
        try {
            it.setInPoint(p.from, 4); it.setOutPoint(p.to, 4);
            track.overwriteClip(it, p.at);
        } finally {
            unlockAll(others, was);
            try { it.clearInPoint(); it.clearOutPoint(); if (hadIn > 0.0001) it.setInPoint(hadIn, 4); if (hadOut > hadIn + 0.05) it.setOutPoint(hadOut, 4); } catch (e) { }
        }
        removeNew(others, before, !p.video, want);
    }
    /**
     * Lay a layer from a subclip with only its picture (or only its sound), so nothing else is laid with it. The
     * subclips go in one bin, "JMG Ultra Studio/Story/Layers"; they point at the same media (Match Frame finds the
     * moment in the subclip). -> true when laid
     */
    function placeOneHalf(seq, p, binPath) {
        var it = p.item, sc = null;
        try { sc = it.createSubClip(it.name + (p.video ? ' – picture' : ' – sound'), U.secToTicks(p.from), U.secToTicks(p.to), 0, p.video ? 1 : 0, p.video ? 0 : 1); } catch (e) { sc = null; }
        if (!sc) return false;
        try { sc.moveBin(U.ensureBin(binPath)); } catch (e) { }
        p.subId = sc.nodeId;
        var track = p.video ? seq.videoTracks[p.index] : seq.audioTracks[p.index];
        try { track.overwriteClip(sc, p.at); } catch (e) { return false; }
        return true;
    }
    /** Is the wanted layer there, whole? */
    function isThere(seq, p) {
        var track = p.video ? seq.videoTracks[p.index] : seq.audioTracks[p.index], len = (p.to - p.from) / (p.speed || 1);
        for (var k = 0; k < track.clips.numItems; k++) {
            var c = track.clips[k];
            if (Math.abs(c.start.seconds - p.at) > NEAR || Math.abs(c.end.seconds - (p.at + len)) > NEAR) continue;
            try { if (c.projectItem && (c.projectItem.nodeId === p.item.nodeId || c.projectItem.nodeId === p.subId)) return true; } catch (e) { }
        }
        return false;
    }
    function isMulticamSeq(src) { try { return !!src.projectItem.isMulticamClip(); } catch (e) { return false; } }
    /**
     * a: {seqId, srcSeqId, cursor, ranges:[{start, end}] (seconds on the source sequence)} -> {cursor, placed:[{start,end}|null],
     * how: 'multicam'|'tracks', layers, missing:[names]}. One range after another from a.cursor.
     */
    /**
     * The multicam clips used in a sequence, each with its own (source) sequence – most used first. a: {seqId} ->
     * {self: true when the sequence is itself a multicam's own sequence, multicams:[{id (sequenceID), name, itemId, uses, seconds}]}
     */
    fn.storyMulticamsIn = function (a) {
        var seq = U.needSeq(a.seqId), out = { self: isMulticamSeq(seq), multicams: [] }, found = {}, t, k;
        if (out.self) return out;
        var bySeqItem = {}, seqs = U.project().sequences;
        for (t = 0; t < seqs.numSequences; t++) { try { bySeqItem[seqs[t].projectItem.nodeId] = seqs[t]; } catch (e) { } }
        for (t = 0; t < seq.videoTracks.numTracks; t++) for (k = 0; k < seq.videoTracks[t].clips.numItems; k++) {
            var c = seq.videoTracks[t].clips[k], pi = null, mc = false;
            try { pi = c.projectItem; mc = !!pi.isMulticamClip(); } catch (e) { }
            if (!mc) continue;
            var src = bySeqItem[pi.nodeId], key = pi.nodeId;
            if (!found[key]) { found[key] = { id: src ? src.sequenceID : '', name: src ? src.name : pi.name, itemId: pi.nodeId, uses: 0, seconds: 0 }; out.multicams.push(found[key]); }
            found[key].uses++; found[key].seconds += c.end.seconds - c.start.seconds;
        }
        out.multicams.sort(function (x, y) { return y.seconds - x.seconds; });
        return out;
    };
    /**
     * What a sequence has on its tracks around some moments: picture tracks first, then sound. Going through a long
     * string-out makes thousands of short-lived objects in Premiere, so a build that lays its lines in several goes has
     * it read once: the same `keep` gets the same reading again. spans: [[start, end]] in seconds, of the whole build.
     */
    var KEPT = null;
    function layersOf(src, spans, keep) {
        if (keep && KEPT && KEPT.key === keep) return KEPT.rows;
        var rows = [], kinds = [{ tracks: src.videoTracks, video: true }, { tracks: src.audioTracks, video: false }];
        for (var q = 0; q < kinds.length; q++) {
            var coll = kinds[q].tracks;
            for (var t = 0; t < coll.numTracks; t++) {
                var clips = coll[t].clips, n = clips.numItems;
                for (var k = 0; k < n; k++) {
                    var c = clips[k], cs = c.start.seconds, ce = c.end.seconds, hit = false;
                    for (var i = 0; i < spans.length && !hit; i++) hit = ce > spans[i][0] + 0.001 && cs < spans[i][1] - 0.001;
                    if (!hit || c.disabled) continue;
                    var pi = null; try { pi = c.projectItem; } catch (e) { }
                    var sp = 1; try { sp = c.getSpeed() || 1; } catch (e2) { }
                    rows.push({ item: pi, name: c.name, video: kinds[q].video, index: t, start: cs, end: ce, from: c.inPoint.seconds, speed: sp });
                }
            }
        }
        if (keep) KEPT = { key: keep, rows: rows };
        return rows;
    }
    /**
     * Lines with everything in the sequence they are heard in. a: {seqId, srcSeqId, cursor, ranges: [{start, end}], layersBin}
     * For a build in several goes: all – every range of the build – with keep, a name for the build; last: true on its
     * last go (or forget: true, laying nothing, when it stops early).
     */
    fn.storyPlaceFromSequence = function (a) {
        if (a.forget) { KEPT = null; return { cursor: a.cursor || 0, placed: [], how: '', layers: 0, missing: [] }; }
        try { return placeFromSequence(a); } finally { if (a.last || !a.keep) KEPT = null; }
    };
    function placeFromSequence(a) {
        var seq = U.needSeq(a.seqId), src = U.needSeq(a.srcSeqId), cursor = a.cursor || 0, placed = [], missing = [], i, k;
        if (isMulticamSeq(src)) {
            for (i = 0; i < a.ranges.length; i++) {
                var r = fn.placeClips({ seqId: a.seqId, clips: [{ id: src.projectItem.nodeId, 'in': a.ranges[i].start, out: a.ranges[i].end }], cursor: cursor });
                placed.push(r.placed[0]); cursor = r.cursor;
            }
            return { cursor: cursor, placed: placed, how: 'multicam', layers: a.ranges.length, missing: missing };
        }
        U.ensureTracks(seq, src.videoTracks.numTracks, src.audioTracks.numTracks);
        // on whole frames: the ranges in the source sequence and the place in the new one
        var fs = frameOf(src), ft = frameOf(seq);
        NEAR = Math.max(0.02, ft * 0.6);
        cursor = snapTo(cursor, ft);
        // every layer of every range: picture first, then sound (sound-only files lay nothing else)
        var want = [], all = a.all || a.ranges, spans = [];
        for (i = 0; i < all.length; i++) spans.push([snapTo(Math.max(0, all[i].start), fs), snapTo(all[i].end, fs)]);
        var rows = layersOf(src, spans, a.keep);
        for (i = 0; i < a.ranges.length; i++) {
            var s0 = snapTo(Math.max(0, a.ranges[i].start), fs), s1 = snapTo(a.ranges[i].end, fs), mine = [];
            if (s1 <= s0) { placed.push(null); continue; }
            for (k = 0; k < rows.length; k++) {
                var c = rows[k], sp = c.speed;
                if (c.end <= s0 + 0.001 || c.start >= s1 - 0.001) continue;
                // a speed change (slow motion, a ramp) can't be copied as it is: the layer is listed as not copied
                if (!c.item || Math.abs(sp - 1) > 0.001) { missing.push(c.name + (c.item ? ' (speed changed)' : '')); continue; }
                var from = Math.max(s0, c.start), to = Math.min(s1, c.end);
                mine.push({ item: c.item, name: c.name, video: c.video, index: c.index, speed: sp, at: cursor + (from - s0), from: c.from + (from - c.start) * sp, to: c.from + (to - c.start) * sp });
            }
            want = want.concat(mine);
            placed.push(mine.length ? { start: cursor, end: cursor + (s1 - s0) } : null);
            cursor += s1 - s0;
        }
        for (i = 0; i < want.length; i++) if (!isThere(seq, want[i])) placeHalf(seq, want[i], want);
        // a layer cut into by another clip's unwanted half (a split edit, a camera over another file's sound): laid
        // again from a subclip with only that half, which lays nothing else – laying it the same way again would only
        // cut into the other layer once more (3 Dec 2026: picture missing over sound and sound under picture)
        var oneHalf = 0;
        for (i = 0; i < want.length; i++) if (!isThere(seq, want[i]) && placeOneHalf(seq, want[i], a.layersBin || 'JMG Ultra Studio/Story/Layers')) oneHalf++;
        for (i = 0; i < want.length; i++) if (!isThere(seq, want[i])) missing.push(want[i].name);
        return { cursor: cursor, placed: placed, how: 'tracks', layers: want.length, missing: missing, oneHalf: oneHalf };
    }

    /* ---------- theme names above the clips (adjustment layer, or invisible label clips) ---------- */
    var LABEL_CLIP_NAME = 'Ultra Studio theme label';
    function isAdj(it) { try { return !!it.isAdjustmentLayer(); } catch (e) { return false; } }
    function findAdjustmentLayer() {
        var found = null;
        U.walk(U.project().rootItem, function (c) { if (c.type === 1 && isAdj(c)) { found = c; return false; } });
        return found;
    }
    function findByName(name) {
        var found = null;
        U.walk(U.project().rootItem, function (c) { if (c.type === 1 && c.name === name) { found = c; return false; } });
        return found;
    }
    function snapshotIds() { var o = {}; U.walk(U.project().rootItem, function (c) { o[c.nodeId] = true; }); return o; }
    function newItemSince(before) { var hit = null; U.walk(U.project().rootItem, function (c) { if (c.type === 1 && !before[c.nodeId]) { hit = c; return false; } }); return hit; }
    // host methods may not support .apply, so call with an explicit number of arguments
    function callN(obj, name, args) {
        switch (args.length) {
            case 2: return obj[name](args[0], args[1]);
            case 3: return obj[name](args[0], args[1], args[2]);
            case 5: return obj[name](args[0], args[1], args[2], args[3], args[4]);
            default: return obj[name](args[0], args[1], args[2], args[3], args[4], args[5]);
        }
    }
    /** Make a clip to carry theme names: an adjustment layer if this Premiere exposes a way, else transparent video. */
    function makeLabelClip(seq, log) {
        U.openAndQE(seq);   // the new item goes in whichever project is in front: make sure it's this one
        var qp = qe.project, before = snapshotIds(), names = [], i, k, made;
        try { var ms = qp.reflect.methods; for (i = 0; i < ms.length; i++) names.push(ms[i].name); } catch (e) { log.push('reflect: ' + e); }
        var w = seq.frameSizeHorizontal, h = seq.frameSizeVertical, tb = String(seq.timebase);
        // fullest argument lists first; never call with none (a bare call could open a settings dialog and stall Premiere)
        // verified in 26.5: newTransparentVideo(width, height, ticksPerFrame, parNum, parDen) -> true, no dialog
        var shapes = [[w, h, Number(tb), 1, 1], [w, h, tb, 1, 1], [w, h, Number(tb)], [w, h]];
        var tries = [];
        for (i = 0; i < names.length; i++) if (/adjust/i.test(names[i])) tries.push(names[i]);
        tries.push('newTransparentVideo');
        for (i = 0; i < tries.length; i++) {
            if (typeof qp[tries[i]] !== 'function' && !U.contains(names, tries[i])) continue;
            for (k = 0; k < shapes.length; k++) {
                try { callN(qp, tries[i], shapes[k]); } catch (e) { log.push(tries[i] + '(' + shapes[k].length + ' args): ' + e); }
                made = newItemSince(before);
                if (made) return { item: made, kind: isAdj(made) ? 'adjustment' : 'transparent', how: tries[i] + '(' + shapes[k].length + ' args)' };
            }
        }
        return null;
    }
    function ensureVideoTracks(seq, n) {
        var add = n - seq.videoTracks.numTracks;
        if (add <= 0) return;
        var q = U.openAndQE(seq);
        q.addTracks(add, seq.videoTracks.numTracks, 0, 1, seq.audioTracks.numTracks, 0, 0, 0);
    }
    /**
     * a: {seqId, sections:[{name, start, end, label?}], binPath}. One clip per section on a new top video track,
     * named after the theme. Uses the project's adjustment layer (or makes an invisible label clip).
     * Returns {kind:'adjustment'|'transparent', how, track, placed, renamed, log}.
     */
    /** The clip that carries names: the project's adjustment layer, our label clip, or a new one. -> {src, kind, how} */
    function labelSource(seq, a, log, what) {
        var src = findAdjustmentLayer(), kind = 'adjustment', how = 'existing adjustment layer';
        if (!src) { src = findByName(LABEL_CLIP_NAME); if (src) { kind = isAdj(src) ? 'adjustment' : 'transparent'; how = 'reused label clip'; } }
        if (!src && a.create === false) throw U.err('NOTHING_FOUND', 'No adjustment layer and creating label clips is off.', 'There’s no adjustment layer in this project.', 'Add one with File › New › Adjustment Layer, then try again.');
        if (!src) {
            var made = makeLabelClip(seq, log);
            if (made) {
                src = made.item; kind = made.kind; how = made.how;
                try { src.name = LABEL_CLIP_NAME; } catch (e) { }
                try { src.moveBin(U.ensureBin(a.binPath || 'JMG Ultra Studio/Story')); } catch (e) { }
            }
        }
        if (!src) throw U.err('HOST_SCRIPT', 'No way to make a label clip. ' + log.join('; '), 'Couldn’t add the ' + (what || 'theme layer') + '.', 'Add an adjustment layer to the project (File › New › Adjustment Layer), then try again.');
        return { src: src, kind: kind, how: how };
    }
    function topFreeTrack(seq) { var top = 0; for (var t = 0; t < seq.videoTracks.numTracks; t++) if (seq.videoTracks[t].clips.numItems) top = t + 1; ensureVideoTracks(seq, top + 1); return top; }
    /** One label clip per section on a track: named and coloured per section, exact length. -> {placed, renamed} */
    function placeSections(track, src, sections, log) {
        var placed = 0, renamed = 0, origName = src.name, origLabel = null, i;
        try { origLabel = src.getColorLabel(); } catch (e) { }
        try {
            for (i = 0; i < sections.length; i++) {
                var s = sections[i], dur = s.end - s.start;
                if (!(dur > 0)) continue;
                // the timeline clip takes the item's name and label as it is placed
                try { src.name = s.name; } catch (e) { log.push('item rename: ' + e); }
                if (s.label != null) { try { src.setColorLabel(s.label); } catch (e) { } }
                try { src.setInPoint(0, 4); src.setOutPoint(dur, 4); } catch (e) { log.push('in/out: ' + e); }
                track.overwriteClip(src, s.start);
                var got = clipAt(track, s.start);
                if (!got) { log.push('not placed at ' + s.start); continue; }
                placed++;
                if (Math.abs(got.end.seconds - s.end) > 0.02) {
                    try { got.end = U.timeObj(s.end); } catch (e) { log.push('end (Time): ' + e); }
                    if (Math.abs(got.end.seconds - s.end) > 0.02) { try { got.end = U.secToTicks(s.end); } catch (e) { log.push('end (ticks): ' + e); } }
                    if (Math.abs(got.end.seconds - s.end) > 0.02) log.push('length ' + got.end.seconds + ' vs ' + s.end);
                }
                if (got.name !== s.name) { try { got.name = s.name; } catch (e) { log.push('clip rename: ' + e); } }
                if (got.name === s.name) renamed++;
            }
        } finally {
            try { src.name = origName; } catch (e) { }
            if (origLabel != null) { try { src.setColorLabel(origLabel); } catch (e) { } }
            try { src.clearInPoint(); src.clearOutPoint(); } catch (e) { }
        }
        return { placed: placed, renamed: renamed };
    }
    /**
     * a: {seqId, sections:[{name, start, end, label?}], binPath, create}. One clip per section on a new top video track,
     * named after the theme. Uses the project's adjustment layer (or makes an invisible label clip).
     * Returns {kind:'adjustment'|'transparent', how, track, placed, renamed, log}.
     */
    fn.storyThemeLayers = function (a) {
        var seq = U.needSeq(a.seqId), log = [], L = labelSource(seq, a, log);
        var top = topFreeTrack(seq);
        var r = placeSections(seq.videoTracks[top], L.src, a.sections, log);
        return { kind: L.kind, how: L.how, track: top, placed: r.placed, renamed: r.renamed, log: log };
    };

    /* ---------- highlights on a string-out ---------- */
    function trackByName(seq, name) { for (var t = 0; t < seq.videoTracks.numTracks; t++) { try { if (seq.videoTracks[t].name === name) return t; } catch (e) { } } return -1; }
    function isLabelItem(pi) { if (!pi) return false; if (isAdj(pi)) return true; try { return pi.name === LABEL_CLIP_NAME; } catch (e) { return false; } }
    /**
     * A clip we placed: our own label clip always; an adjustment layer only when it sits exactly where one of the
     * sections we placed last time sat (a.prev: [{start, end}]), so the editor's own grade or look layers are never
     * taken. Without a.prev (older saves, Song Splitter), an adjustment layer counts only when it carries a name of its
     * own (ours are named after the theme), not the adjustment layer's.
     */
    function isOurClip(ti, a) {
        var pi = null, k;
        try { pi = ti.projectItem; } catch (e) { }
        if (!pi || !isLabelItem(pi)) return false;
        try { if (pi.name === LABEL_CLIP_NAME) return true; } catch (e) { }
        var st = 0, en = 0;
        try { st = ti.start.seconds; en = ti.end.seconds; } catch (e) { return false; }
        var named = false;
        try { named = ti.name !== pi.name; } catch (e) { }
        if (a && a.prev && a.prev.length) {
            // where one of ours started (its end too, unless Premiere wouldn't take the exact length – then its name)
            for (k = 0; k < a.prev.length; k++) if (Math.abs(a.prev[k].start - st) < 0.05 && (Math.abs(a.prev[k].end - en) < 0.05 || named)) return true;
            return false;
        }
        return named;
    }
    /** Remove our label clips from a track; anything else stays (the editor's own adjustment layers too). -> count */
    function clearLabelClips(track, a) {
        var n = 0;
        for (var k = track.clips.numItems - 1; k >= 0; k--) { var ti = track.clips[k]; if (isOurClip(ti, a)) { ti.remove(false, false); n++; } }
        return n;
    }
    /** Our highlight track: one named a.trackName, else the index we used last time (if every clip on it is ours). */
    function highlightTrack(seq, a) {
        var idx = trackByName(seq, a.trackName || 'Selects');
        if (idx < 0 && a.trackIndex != null && a.trackIndex < seq.videoTracks.numTracks) {
            var tr = seq.videoTracks[a.trackIndex], ours = tr.clips.numItems > 0;
            for (var k = 0; k < tr.clips.numItems; k++) if (!isOurClip(tr.clips[k], a)) ours = false;
            if (ours) idx = a.trackIndex;
        }
        return idx;
    }
    /**
     * Highlight selected lines on a string-out. a: {seqId, sections:[{name, start, end, label}], trackName:'Selects', trackIndex?, prev?:[{start, end}], binPath, create}.
     * Re-running replaces the old highlights on that track. -> {kind, how, track, named, placed, renamed, removed, log}
     */
    fn.storyHighlights = function (a) {
        var seq = U.needSeq(a.seqId), log = [], name = a.trackName || 'Selects', removed = 0;
        var idx = highlightTrack(seq, a);
        if (idx >= 0) removed = clearLabelClips(seq.videoTracks[idx], a);
        else {
            idx = topFreeTrack(seq);
            try { var q = U.openAndQE(seq); q.getVideoTrackAt(idx).setName(name); } catch (e) { log.push('track name: ' + e); }
        }
        var L = labelSource(seq, a, log, 'highlights');
        var r = placeSections(seq.videoTracks[idx], L.src, a.sections, log);
        var named = false; try { named = seq.videoTracks[idx].name === name; } catch (e) { }
        return { kind: L.kind, how: L.how, track: idx, named: named, placed: r.placed, renamed: r.renamed, removed: removed, log: log };
    };
    /** a: {seqId, trackName, trackIndex?, prev?:[{start, end}]} -> {removed} */
    fn.storyRemoveHighlights = function (a) {
        var seq = U.needSeq(a.seqId), idx = highlightTrack(seq, a);
        return { removed: idx >= 0 ? clearLabelClips(seq.videoTracks[idx], a) : 0, track: idx };
    };

    /**
     * Named, coloured layers on a video track of their own – Song Splitter's songs, talk and applause – the same way
     * as Story's highlights: the project's adjustment layer (or a label clip), one per section; running it again
     * replaces ours on that track. a: {seqId, trackName, trackIndex?, sections:[{name, start, end, label}], binPath}
     */
    fn.labelLayers = function (a) { return fn.storyHighlights(a); };
    /** a: {seqId, trackName, trackIndex?} -> {removed, track} */
    fn.removeLabelLayers = function (a) { return fn.storyRemoveHighlights(a); };

    /** Timecode of a sequence: its start (zero point, seconds), frame rate and drop-frame display. */
    fn.storySequenceTiming = function (a) {
        var seq = U.needSeq(a.seqId), fmt = seq.videoDisplayFormat, zero = 0;
        try { zero = U.ticksToSec(seq.zeroPoint); } catch (e) { }
        return { zero: zero, fps: U.seqFps(seq), drop: fmt === 102 || fmt === 106, displayFormat: fmt, name: seq.name };
    };

    /** Path of the open project, saving it first when a.save is set (Premiere keeps its transcripts inside it). */
    fn.storyProjectFile = function (a) {
        var pr = U.project();
        if (!pr.path) throw U.err('NO_PROJECT', 'Project has no path (unsaved or a Team Project).', 'This project hasn’t been saved to a file yet.', 'Save the project in Premiere (File › Save), then try again.');
        if (a && a.save) pr.save();
        return { path: pr.path, name: pr.name };
    };

    /**
     * Premiere captions on a sequence from an SRT file: a caption track you can style (Essential Graphics) and edit.
     * a: {seqId, srt, binPath} -> {itemId}
     */
    fn.storyCaptions = function (a) {
        var seq = U.needSeq(a.seqId);
        var imp = JSON.parse(U.run('importFiles', JSON.stringify({ paths: [a.srt], binPath: a.binPath || 'JMG Ultra Studio/Captions' })));
        var id = imp.ok && imp.data && imp.data[0] ? imp.data[0].id : null;
        if (!id) throw U.err('HOST_SCRIPT', 'Caption file not imported: ' + a.srt, 'Premiere couldn’t read the captions file.', 'Try again. If it keeps happening, send the activity log.');
        U.project().openSequence(seq.sequenceID);
        if (!seq.createCaptionTrack(U.needItem(id), 0, Sequence.CAPTION_FORMAT_SUBTITLE)) throw U.err('HOST_SCRIPT', 'createCaptionTrack returned false', 'Premiere didn’t add the captions.', 'Check the sequence isn’t locked, then try again.');
        return { itemId: id };
    };

    // shared with Deliver's render ranges (finish.jsx)
    U.labelParts = { isAdj: isAdj, findAdjustmentLayer: findAdjustmentLayer, findByName: findByName, makeLabelClip: makeLabelClip, placeSections: placeSections, ensureVideoTracks: ensureVideoTracks, trackByName: trackByName };
})();
