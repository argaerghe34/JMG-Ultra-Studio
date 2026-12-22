// JMG Ultra Studio – Premiere side (ExtendScript, ES3: no let/const, arrow functions or array helpers).
// Every call goes through UStudio.run(name, jsonArgs) and returns {"ok":true,"data":...} or {"ok":false,"error":{...}}.
// Tool scripts in jsx/tools/*.jsx add functions with UStudio.fn.<name> = function (args) {...}.
var UStudio = (function () {
    var TICKS = 254016000000;
    var fn = {};

    function err(code, detail, title, action) {
        var e = new Error(detail || code);
        e.usCode = code; e.usTitle = title; e.usAction = action;
        return e;
    }

    function run(name, argsJson) {
        try {
            var f = fn[name];
            if (!f) throw err('HOST_SCRIPT', 'Unknown host function: ' + name);
            var args = argsJson ? JSON.parse(argsJson) : {};
            var data = f(args || {});
            return JSON.stringify({ ok: true, data: data === undefined ? null : data });
        } catch (e) {
            return JSON.stringify({ ok: false, error: {
                code: e.usCode || 'UNKNOWN', title: e.usTitle, action: e.usAction,
                detail: String(e.message || e) + (e.line ? ' (line ' + e.line + (e.fileName ? ' of ' + String(e.fileName).split('/').pop() : '') + ')' : '')
            } });
        }
    }

    /* ---------- basics ---------- */
    /*
     * Several projects open: app.project is “the active one”, and Premiere has no command to make another active. The
     * project picked in the panel's top bar (chooseProject) is found again in app.projects each time and used by every
     * command instead; '' follows Premiere. A picked project that has been closed is dropped, and the panel says so.
     */
    var chosen = '', chosenId = '';   // its file, and Premiere's id for it (a copied project can carry the same id, so the file comes first)
    function projectKey(p) { try { return String(p.path || ''); } catch (e) { return ''; } }
    function docId(p) { try { return String(p.documentID || ''); } catch (e) { return ''; } }
    function openProjects() {
        var out = [], n = 0; try { n = Number(app.projects.numProjects) || 0; } catch (e) { }
        for (var i = 0; i < n; i++) { var p = null; try { p = app.projects[i]; if (p && p.rootItem && p.path) out.push(p); } catch (e2) { } }
        return out;
    }
    function targetProject() {
        if (chosen) {
            if (app.project && projectKey(app.project) === chosen) return app.project;
            var all = openProjects();
            for (var i = 0; i < all.length; i++) if (projectKey(all[i]) === chosen) return all[i];
            var same = [];   // saved under another name since: the only one with its id
            for (var j = 0; chosenId && j < all.length; j++) if (docId(all[j]) === chosenId) same.push(all[j]);
            if (same.length === 1) { chosen = projectKey(same[0]); return same[0]; }
            chosen = ''; chosenId = '';
        }
        return app.project;
    }
    function project() {
        var p = targetProject();
        if (!p || !p.rootItem) throw err('NO_PROJECT');
        return p;
    }
    /** What's selected in the Project panel – with several projects open, only in this project's own (clip ids repeat between projects). */
    function viewSelection() {
        if (openProjects().length < 2) return app.getCurrentProjectViewSelection();
        var ids = null, want = projectKey(project()); try { ids = app.getProjectViewIDs(); } catch (e) { }
        for (var i = 0; ids && i < ids.length; i++) {
            try {
                var p = app.getProjectFromViewID(ids[i]);
                if (!p || projectKey(p) !== want) continue;
                var s = app.getProjectViewSelection(ids[i]);
                if (s && s.length) return s;
            } catch (e2) { }
        }
        return [];
    }
    function secToTicks(s) { return String(Math.round(s * TICKS)); }
    function ticksToSec(t) { return Number(t) / TICKS; }
    function timeObj(s) { var t = new Time(); t.seconds = s; return t; }
    function contains(arr, v) { for (var i = 0; i < arr.length; i++) if (arr[i] === v) return true; return false; }

    function walk(item, cb, depth) {
        depth = depth || 0;
        if (!item || !item.children) return;
        for (var i = 0; i < item.children.numItems; i++) {
            var c = item.children[i];
            if (cb(c, depth) === false) return false;
            if (c.type === 2 /* BIN */) { if (walk(c, cb, depth + 1) === false) return false; }
        }
    }
    function itemById(id) {
        var found = null;
        if (!id) return null;
        if (project().rootItem.nodeId === id) return project().rootItem;
        walk(project().rootItem, function (c) { if (c.nodeId === id) { found = c; return false; } });
        return found;
    }
    function needItem(id) { var it = itemById(id); if (!it) throw err('NOT_FOUND', 'Project item ' + id); return it; }
    function binPath(item) {
        // treePath looks like "\\Project.prproj\\Bin\\Sub" (for a clip, the last part is the clip itself)
        var p = String(item.treePath || item.name).split('\\');
        var parts = [], last = item.type === 2 ? p.length : p.length - 1;
        for (var i = 2; i < last; i++) if (p[i]) parts.push(p[i]);
        return parts.length ? parts.join(' / ') : '(Project root)';
    }

    function seqById(id) {
        var seqs = project().sequences;
        for (var i = 0; i < seqs.numSequences; i++) if (seqs[i].sequenceID === id) return seqs[i];
        return null;
    }
    function needSeq(id) {
        var s = id ? seqById(id) : project().activeSequence;
        if (!s) throw err(id ? 'NOT_FOUND' : 'NO_SEQUENCE', 'Sequence ' + (id || '(active)'));
        return s;
    }
    function seqFps(seq) { return TICKS / Number(seq.timebase); }

    /* ---------- item details ---------- */
    var STILL_EXT = /\.(jpe?g|png|tiff?|psd|ai|bmp|gif|heic|webp|dng|exr|tga)$/i;
    /** "00:01:02:12" / "00:01:02;12" (drop-frame) / "00:00:03:24000" (audio samples) -> seconds, using "25.00 fps" or "48000 Hz". */
    function tcToSec(tc, timebase) {
        var m = /([\d.]+)\s*(fps|Hz)/i.exec(String(timebase || ''));
        var p = String(tc || '').split(/[:;]/);
        if (!m || p.length < 4) return NaN;
        var rate = Number(m[1]), h = Number(p[0]), mi = Number(p[1]), se = Number(p[2]), f = Number(p[3]);
        if (/hz/i.test(m[2])) return h * 3600 + mi * 60 + se + f / rate;
        var base = Math.round(rate), frames = (h * 3600 + mi * 60 + se) * base + f;
        if (String(tc).indexOf(';') >= 0 && (base === 30 || base === 60)) { var d = base === 60 ? 4 : 2, mins = h * 60 + mi; frames -= d * (mins - Math.floor(mins / 10)); }
        return frames / rate;
    }
    /**
     * Project panel columns for an item, as {ColumnID: value}. getProjectColumnsMetadata() only answers while a
     * Project panel is open, so fall back to the item's project metadata (XMP) and convert its timecodes to ticks.
     */
    function columns(item) {
        var o = {}, n = 0;
        try {
            var cols = JSON.parse(item.getProjectColumnsMetadata());
            for (var i = 0; i < cols.length; i++) { o[cols[i].ColumnID] = cols[i].ColumnValue; n++; }
        } catch (e) { }
        if (n) return o;
        try {
            var x = String(item.getProjectMetadata());
            var get = function (name) { var mm = new RegExp('Column\\.Intrinsic\\.' + name + '>([^<]*)<').exec(x); return mm ? mm[1] : ''; };
            var tb = get('MediaTimebase');
            o['Column.Intrinsic.MediaTimebase'] = tb;
            o['Column.Intrinsic.VideoInfo'] = get('VideoInfo');
            o['Column.Intrinsic.AudioInfo'] = get('AudioInfo');
            var names = ['MediaDuration', 'MediaStart', 'SubclipStart', 'SubclipEnd'];
            for (var k = 0; k < names.length; k++) {
                var sec = tcToSec(get(names[k]), tb);
                o['Column.Intrinsic.' + names[k]] = isNaN(sec) ? '' : String(Math.round(sec * TICKS));
            }
            o.__fromXMP = true;
        } catch (e2) { }
        return o;
    }
    function itemInfo(item, withCols) {
        var o = { id: item.nodeId, name: item.name, type: item.type };
        if (item.type === 2 || item.type === 3) { o.kind = 'bin'; return o; }
        var isSeq = false; try { isSeq = item.isSequence(); } catch (e) { }
        o.path = ''; try { o.path = item.getMediaPath() || ''; } catch (e) { }
        o.bin = binPath(item);
        try { o.label = item.getColorLabel(); } catch (e) { }
        try { o.offline = item.isOffline(); } catch (e) { o.offline = false; }
        try { o.proxy = item.hasProxy() ? item.getProxyPath() : ''; } catch (e) { o.proxy = ''; }
        try { o.merged = item.isMergedClip(); o.multicam = item.isMulticamClip(); } catch (e) { }
        var c = columns(item);
        o.duration = c['Column.Intrinsic.MediaDuration'] ? ticksToSec(c['Column.Intrinsic.MediaDuration']) : 0;
        var vi = c['Column.Intrinsic.VideoInfo'] || '';
        var m = /(\d+)\s*x\s*(\d+)/.exec(vi);
        o.width = m ? Number(m[1]) : 0; o.height = m ? Number(m[2]) : 0;
        o.hasVideo = !!vi; o.hasAudio = !!c['Column.Intrinsic.AudioInfo'];
        o.fpsText = c['Column.Intrinsic.MediaTimebase'] || '';
        try { var fi = item.getFootageInterpretation(); o.fps = fi.frameRate >= 1 ? fi.frameRate : 0; } catch (e) { o.fps = 0; }
        o.isSequence = isSeq;
        // subclips: duration above is the whole file; rangeStart/rangeEnd give the part the subclip uses (media time)
        var ss = c['Column.Intrinsic.SubclipStart'], se = c['Column.Intrinsic.SubclipEnd'];
        o.subclip = !!(ss && se);
        o.rangeStart = o.subclip ? ticksToSec(ss) : 0;
        o.rangeEnd = o.subclip ? ticksToSec(se) : o.duration;
        o.kind = isSeq ? 'sequence' : (o.hasVideo ? (STILL_EXT.test(o.path) ? 'still' : 'video') : (o.hasAudio ? 'audio' : 'other'));
        // made in Premiere, not footage: adjustment layers, and bars, mattes or transparent video (no media file)
        var adj = false; try { adj = !!item.isAdjustmentLayer(); } catch (e) { }
        if (adj) o.kind = 'adjustment';
        else if (o.kind === 'video' && !o.path && !o.multicam && !o.merged) o.kind = 'synthetic';
        if (withCols) o.columns = c;
        return o;
    }
    function kindOk(info, kinds) {
        if (!kinds || !kinds.length) return info.kind !== 'bin';
        if (contains(kinds, info.kind)) return true;
        // a video clip also counts when the tool wants audio and the clip has sound
        if (contains(kinds, 'audio') && info.kind === 'video' && info.hasAudio) return true;
        return false;
    }
    function collect(items, kinds) {
        var out = [], skipped = 0, why = {};
        for (var i = 0; i < items.length; i++) {
            var info = itemInfo(items[i]);
            if (info.kind === 'bin') continue;
            if (kindOk(info, kinds)) out.push(info);
            else { skipped++; why[info.kind] = (why[info.kind] || 0) + 1; }
        }
        var whyText = []; for (var k in why) whyText.push(why[k] + ' ' + k + (why[k] > 1 ? 's' : ''));
        return { items: out, skipped: skipped, skippedWhy: whyText.join(', ') };
    }
    function selectionRaw() {
        var sel = viewSelection();
        var out = [];
        if (!sel) return out;
        for (var i = 0; i < sel.length; i++) {
            var it = sel[i];
            if (it.type === 2) walk(it, function (c) { if (c.type !== 2) out.push(c); });
            else out.push(it);
        }
        return out;
    }

    /* ---------- bins ---------- */
    function findChildBin(parent, name) {
        for (var i = 0; i < parent.children.numItems; i++) {
            var c = parent.children[i];
            if (c.type === 2 && c.name === name) return c;
        }
        return null;
    }
    /** "JMG Ultra Studio/Selects" -> bin (created if missing) */
    function ensureBin(path) {
        var bin = project().rootItem;
        var parts = String(path || '').split('/');
        for (var i = 0; i < parts.length; i++) {
            var n = parts[i].replace(/^\s+|\s+$/g, '');
            if (!n) continue;
            bin = findChildBin(bin, n) || bin.createBin(n);
        }
        return bin;
    }

    /* ---------- timecode for QE calls ---------- */
    // videoDisplayFormat: 100 24, 101 25, 102 29.97DF, 103 29.97ND, 104 30, 105 50, 106 59.94DF, 107 59.94ND, 108 60, 110 23.976, 113 48
    function pad2(n) { return (n < 10 ? '0' : '') + n; }
    function framesToTC(frames, seq) {
        var fmt = seq.videoDisplayFormat, fps = seqFps(seq);
        var drop = (fmt === 102 || fmt === 106);
        var base = Math.round(fps);
        if (drop) {
            var d = base === 60 ? 4 : 2, perMin = base * 60 - d, per10 = base * 600 - d * 9;
            var tens = Math.floor(frames / per10), rem = frames % per10;
            frames += 9 * d * tens + (rem > d ? d * Math.floor((rem - d) / perMin) : 0);
        }
        var ff = frames % base, s = Math.floor(frames / base), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
        var sep = drop ? ';' : ':';
        return pad2(hh) + sep + pad2(mm) + sep + pad2(ss) + sep + pad2(ff);
    }
    function secToFrames(sec, seq) { return Math.round(sec * seqFps(seq)); }

    function openAndQE(seq) {
        project().openSequence(seq.sequenceID);
        app.enableQE();
        var q = qe.project.getActiveSequence();
        if (!q) throw err('HOST_SCRIPT', 'Could not open the sequence for editing.');
        // several projects open: what QE edits is whatever is in front, so make sure that is this sequence before touching it
        var all = openProjects();
        if (all.length > 1) {
            var wrong = q.name !== undefined && String(q.name) !== String(seq.name), mine = projectKey(project());
            if (!wrong && app.project && projectKey(app.project) !== mine) {   // the same name in the project in front (a copy of this one)?
                for (var i = 0; i < all.length && !wrong; i++) {
                    if (projectKey(all[i]) === mine) continue;
                    var ss = all[i].sequences;
                    for (var k = 0; k < ss.numSequences; k++) if (String(ss[k].name) === String(seq.name)) { wrong = true; break; }
                }
            }
            if (wrong) throw err('HOST_SCRIPT', 'QE has “' + q.name + '” in front, not “' + seq.name + '”', 'Premiere still has another project in front, so nothing was changed.', 'Click this project’s timeline in Premiere, then try again.');
        }
        return q;
    }

    /* ---------- presets ---------- */
    function appContents() {
        // Mac: ".../Adobe Premiere Pro 2026.app/" -> ".../Contents/"; Windows: "C:\\Program Files\\Adobe\\Adobe Premiere Pro 2026\\" -> "C:/Program Files/.../"
        var p = String(app.path || '').replace(/\\/g, '/').replace(/\/+$/, '');
        if ($.os.indexOf('Mac') >= 0 && !/\/Contents$/.test(p)) p += '/Contents';
        return p + '/';
    }
    function findPreset(rel) {
        var cands = [appContents() + rel, String(app.path).replace(/\\/g, '/').replace(/\/+$/, '') + '/' + rel];
        // fsName: the system's own form of the path (backslashes on Windows) for Media Encoder
        for (var i = 0; i < cands.length; i++) { var f = new File(cands[i]); if (f.exists) return f.fsName; }
        return '';
    }

    /* ================= public functions ================= */
    fn.ping = function () {
        return { app: 'Premiere Pro', version: app.version, build: app.build, os: $.os, hostScript: '1.0.0', project: !!(app.project && app.project.path) };
    };

    fn.context = function () {
        var o = { project: null, sequence: null, selection: 0, app: app.version };
        var pr = targetProject();
        if (!pr || !pr.rootItem || !pr.path) return o;
        o.project = { name: String(pr.name).replace(/\.prproj$/i, ''), path: pr.path };
        if (chosen) o.project.chosen = true;
        var s = null; try { s = pr.activeSequence; } catch (e0) { }
        if (s) {
            o.sequence = { id: s.sequenceID, name: s.name, fps: seqFps(s), duration: ticksToSec(s.end), width: s.frameSizeHorizontal, height: s.frameSizeVertical };
            try { o.sequence.playhead = s.getPlayerPosition().seconds; } catch (e) { }
        }
        try { var sel = viewSelection(); o.selection = sel ? sel.length : 0; } catch (e) { }
        return o;
    };

    /** Every open project, for the top bar's menu: [{id, name, path, target (the tools work on it), chosen (picked, not followed)}] */
    fn.listProjects = function () {
        var all = openProjects(), t = targetProject(), key = t ? projectKey(t) : '', out = [];
        if (!all.length && t && t.path) all = [t];
        for (var i = 0; i < all.length; i++) { var k = projectKey(all[i]); out.push({ id: k, name: String(all[i].name).replace(/\.prproj$/i, ''), path: all[i].path, target: k === key, chosen: !!chosen && k === chosen }); }
        return out;
    };
    /**
     * Work on this open project from now on (id from listProjects; '' = follow Premiere again). Its timeline is brought
     * to the front when it has one, so what you see is what the tools change. -> {name, front}
     */
    fn.chooseProject = function (a) {
        if (!a.id) { chosen = ''; chosenId = ''; var f = targetProject(); return { name: f ? String(f.name).replace(/\.prproj$/i, '') : '', front: true }; }
        var all = openProjects(), p = null, i;
        for (i = 0; i < all.length; i++) if (projectKey(all[i]) === String(a.id)) p = all[i];
        if (!p) throw err('NOT_FOUND', 'Project ' + a.id, 'That project isn’t open any more.', 'Open it in Premiere, then pick it again.');
        chosen = projectKey(p); chosenId = docId(p);
        var front = !!app.project && projectKey(app.project) === chosen;
        if (!front) {
            try { var s = p.activeSequence || (p.sequences.numSequences ? p.sequences[0] : null); if (s) p.openSequence(s.sequenceID); } catch (e) { }
            front = !!app.project && projectKey(app.project) === chosen;
        }
        return { name: String(p.name).replace(/\.prproj$/i, ''), front: front };
    };

    fn.listBins = function () {
        var out = [{ id: project().rootItem.nodeId, path: '(Project root)' }];
        walk(project().rootItem, function (c) { if (c.type === 2) out.push({ id: c.nodeId, path: binPath(c) }); });
        return out;
    };

    fn.listSequences = function () {
        var out = [], seqs = project().sequences;
        for (var i = 0; i < seqs.numSequences; i++) out.push({ id: seqs[i].sequenceID, name: seqs[i].name });
        return out;
    };

    /* Cheap kind guess from the file name only – no metadata reads, so it's fast even for thousands of clips. */
    var AUDIO_EXT = /\.(wav|bwf|mp3|aiff?|m4a|aac|flac|ogg|wma|caf)$/i;
    function quickKind(c) {
        if (c.type === 2 || c.type === 3) return 'bin';
        var isSeq = false; try { isSeq = c.isSequence(); } catch (e) { }
        if (isSeq) return 'sequence';
        var p = ''; try { p = c.getMediaPath() || ''; } catch (e) { }
        if (!p) return 'other';
        return STILL_EXT.test(p) ? 'still' : AUDIO_EXT.test(p) ? 'audio' : 'video';
    }
    function quickOk(kind, kinds) {
        if (!kinds || !kinds.length) return kind !== 'bin';
        return contains(kinds, kind) || (contains(kinds, 'audio') && kind === 'video');
    }
    function quickList(raw, kinds, max) {
        var out = [], skipped = 0;
        for (var i = 0; i < raw.length; i++) {
            var k = quickKind(raw[i]);
            if (k === 'bin') continue;
            if (quickOk(k, kinds)) { if (out.length < (max || 1e9)) out.push({ id: raw[i].nodeId, name: raw[i].name, kind: k }); }
            else skipped++;
        }
        return { items: out, skipped: skipped };
    }
    /** Polled whenever the selection changes, so it must stay fast: counts by file type only. */
    fn.selectionSummary = function (a) {
        project();
        var raw = selectionRaw(), n = 0, skipped = 0;
        for (var i = 0; i < raw.length; i++) { var k = quickKind(raw[i]); if (k === 'bin') continue; if (quickOk(k, a.kinds)) n++; else skipped++; }
        return { count: n, skipped: skipped, skippedWhy: skipped ? 'not the right kind of clip' : '' };
    };
    /** Light list of the selected clips ({id,name,kind}); the panel then asks itemsInfo for details in small batches. */
    fn.selectionList = function (a) { project(); return quickList(selectionRaw(), a.kinds).items; };
    fn.binList = function (a) {
        var bin = needItem(a.binId), raw = [];
        walk(bin, function (c, d) { if (c.type !== 2 && (a.recursive !== false || d === 0)) raw.push(c); });
        return quickList(raw, a.kinds).items;
    };
    fn.selectedItems = function (a) { project(); return collect(selectionRaw(), a.kinds).items; };

    fn.binSummary = function (a) {
        var bin = needItem(a.binId), raw = [], sub = false;
        walk(bin, function (c, d) { if (c.type !== 2) { raw.push(c); if (d > 0) sub = true; } });
        var n = 0;
        for (var i = 0; i < raw.length; i++) if (quickOk(quickKind(raw[i]), a.kinds)) n++;
        return { count: n, skipped: raw.length - n, sub: sub };
    };
    fn.binItems = function (a) {
        var bin = needItem(a.binId), raw = [];
        walk(bin, function (c, d) { if (c.type !== 2 && (a.recursive || d === 0)) raw.push(c); });
        return collect(raw, a.kinds).items;
    };

    fn.itemInfo = function (a) { return itemInfo(needItem(a.id), a.columns); };
    fn.itemsInfo = function (a) { var out = []; for (var i = 0; i < a.ids.length; i++) { var it = itemById(a.ids[i]); out.push(it ? itemInfo(it) : null); } return out; };

    /**
     * What a timeline clip is, for checks that treat them differently (as resolve/host/core.js sequenceInfo):
     * 'adjustment', 'graphic' (a Motion Graphics template, or no media file: titles, mattes), 'sequence' (nested),
     * 'still' (a picture file) or 'footage'.
     */
    function clipKind(ti, pi, path) {
        try { if (ti.isMGT && ti.isMGT()) return 'graphic'; } catch (e) { }
        if (!pi) return 'graphic';
        try { if (pi.isAdjustmentLayer && pi.isAdjustmentLayer()) return 'adjustment'; } catch (e) { }
        try { if (pi.isSequence()) return 'sequence'; } catch (e) { }
        if (!path) return 'graphic';
        if (/\.(jpe?g|png|tiff?|psd|gif|bmp|heic|webp|ai|eps)$/i.test(path)) return 'still';
        return 'footage';
    }
    fn.sequenceInfo = function (a) {
        var s = needSeq(a.seqId), o = { id: s.sequenceID, name: s.name, fps: seqFps(s), frame: Number(s.timebase) / TICKS, duration: ticksToSec(s.end), width: s.frameSizeHorizontal, height: s.frameSizeVertical, displayFormat: s.videoDisplayFormat, video: [], audio: [], markers: [] };
        try { o.itemId = s.projectItem.nodeId; } catch (e) { }
        // the sequence's In and Out points (when none are set Premiere reports the whole sequence or nothing)
        try { o.playhead = s.getPlayerPosition().seconds; } catch (e) { }
        try { o.inPoint = s.getInPointAsTime().seconds; o.outPoint = s.getOutPointAsTime().seconds; } catch (e) { try { o.inPoint = Number(s.getInPoint()); o.outPoint = Number(s.getOutPoint()); } catch (e2) { } }
        function tracks(coll, out, isVideo) {
            for (var t = 0; t < coll.numTracks; t++) {
                var tr = coll[t], tt = { index: t, name: tr.name, muted: false, locked: false, clips: [] };
                try { tt.muted = tr.isMuted(); } catch (e) { }
                try { tt.locked = tr.isLocked(); } catch (e) { }
                if (a.clips !== false) for (var c = 0; c < tr.clips.numItems; c++) {
                    var ti = tr.clips[c], pi = null, ci = { name: ti.name, start: ti.start.seconds, end: ti.end.seconds, 'in': ti.inPoint.seconds, out: ti.outPoint.seconds, disabled: !!ti.disabled, nodeId: ti.nodeId };
                    try { pi = ti.projectItem; } catch (e) { }
                    if (pi) { ci.itemId = pi.nodeId; try { ci.path = pi.getMediaPath(); } catch (e) { } try { ci.offline = pi.isOffline(); } catch (e) { } try { ci.isSequence = pi.isSequence(); } catch (e) { } }
                    try { ci.speed = ti.getSpeed(); } catch (e) { }
                    ci.kind = clipKind(ti, pi, ci.path);
                    tt.clips.push(ci);
                }
                out.push(tt);
            }
        }
        tracks(s.videoTracks, o.video, true);
        tracks(s.audioTracks, o.audio, false);
        var m = s.markers.getFirstMarker();
        while (m) {
            o.markers.push({ guid: m.guid, start: m.start.seconds, end: m.end.seconds, name: m.name, comment: m.comments, color: m.getColorByIndex() });
            m = s.markers.getNextMarker(m);
        }
        return o;
    };

    fn.openSequence = function (a) { var s = needSeq(a.seqId); project().openSequence(s.sequenceID); return true; };
    fn.setPlayhead = function (a) {
        var s = needSeq(a.seqId);
        if (project().activeSequence !== s) project().openSequence(s.sequenceID);
        s.setPlayerPosition(secToTicks(a.seconds));
        return true;
    };
    /** Show a source clip in the Source Monitor at a time (seconds from the start of the media). */
    fn.showInSource = function (a) {
        var it = needItem(a.id);
        app.sourceMonitor.openProjectItem(it);
        if (a.seconds != null) {
            // app.sourceMonitor has no setPosition in 26.x; the QE source player is scrubbed instead
            var c = columns(it), fps = 25, m = /([\d.]+)\s*fps/i.exec(String(c['Column.Intrinsic.MediaTimebase'] || ''));
            if (m) fps = Number(m[1]);
            var start = c['Column.Intrinsic.MediaStart'] ? ticksToSec(c['Column.Intrinsic.MediaStart']) : 0;
            var drop = false; try { drop = /MediaStart>[^<]*;/.test(it.getProjectMetadata()); } catch (e) { }
            var pseudo = { videoDisplayFormat: drop ? (Math.round(fps) === 60 ? 106 : 102) : 0, timebase: String(Math.round(TICKS / fps)) };
            try {
                app.enableQE();
                var pl = qe.source.player;
                try { pl.stop(); } catch (e) { }
                // the Source Monitor counts from the clip's first frame, whatever its camera timecode (Premiere 26.5.2: a jump in
                // camera timecode is echoed back but ignored) – camera timecode only if counting from the first frame fails
                var want = Math.max(0, a.seconds);
                pl.startScrubbing(); pl.scrubTo(framesToTC(Math.round(want * fps), pseudo)); pl.endScrubbing();
                var at = app.sourceMonitor.getPosition().seconds;
                if (start > 0 && Math.abs(at - want) > 0.12) { pl.startScrubbing(); pl.scrubTo(framesToTC(Math.round((start + want) * fps), pseudo)); pl.endScrubbing(); }
            } catch (e) { }
        }
        return true;
    };
    fn.revealItem = function (a) { var it = needItem(a.id); try { it.select(); } catch (e) { } return true; };

    fn.ensureBin = function (a) { return ensureBin(a.path).nodeId; };
    fn.moveItems = function (a) {
        var bin = a.binId ? needItem(a.binId) : ensureBin(a.binPath);
        for (var i = 0; i < a.ids.length; i++) { var it = itemById(a.ids[i]); if (it) it.moveBin(bin); }
        return bin.nodeId;
    };
    fn.setLabels = function (a) {
        // a.items: [{id, label}]
        var n = 0;
        for (var i = 0; i < a.items.length; i++) { var it = itemById(a.items[i].id); if (it) { it.setColorLabel(a.items[i].label); n++; } }
        return n;
    };
    fn.renameItem = function (a) { var it = needItem(a.id); it.name = a.name; return true; };

    function addMarkers(coll, list) {
        var guids = [];
        for (var i = 0; i < list.length; i++) {
            // Premiere 2027 takes plain numbers for a marker's times and colour ("Illegal Parameter type" otherwise), so
            // whatever came in is made a number; and a marker that can't be finished isn't left behind half-made
            var mk = list[i], st = Number(mk.start), en = mk.end != null ? Number(mk.end) : NaN;
            var m = coll.createMarker(st);
            try {
                if (isFinite(en) && en > st) m.end = en;
                if (mk.name) m.name = String(mk.name);
                if (mk.comment) m.comments = String(mk.comment);
                if (mk.color != null && isFinite(Number(mk.color))) m.setColorByIndex(Number(mk.color));
            } catch (e) { try { coll.deleteMarker(m); } catch (e2) { } throw e; }
            if (mk.chapter) { try { m.setTypeAsChapter(); } catch (e3) { } }
            guids.push(m.guid);
        }
        return guids;
    }
    function removeMarkers(coll, guids) {
        var n = 0, m = coll.getFirstMarker(), del = [];
        while (m) { if (contains(guids, m.guid)) del.push(m); m = coll.getNextMarker(m); }
        for (var i = 0; i < del.length; i++) { coll.deleteMarker(del[i]); n++; }
        return n;
    }
    /**
     * The source clip under a sequence time: the topmost enabled video clip there, else the first audio clip.
     * Returns {item, at: media seconds, until: media seconds where this use of the clip ends} or null.
     */
    function clipUnder(seq, t) {
        function look(coll, fromTop) {
            for (var k = 0; k < coll.numTracks; k++) {
                var tr = coll[fromTop ? coll.numTracks - 1 - k : k];
                for (var c = 0; c < tr.clips.numItems; c++) {
                    var ti = tr.clips[c];
                    if (ti.disabled || t < ti.start.seconds - 1e-6 || t >= ti.end.seconds) continue;
                    var pi = null; try { pi = ti.projectItem; } catch (e) { }
                    if (!pi) continue;
                    var sp = 1; try { sp = ti.getSpeed() || 1; } catch (e) { }
                    return { item: pi, at: ti.inPoint.seconds + (t - ti.start.seconds) * sp, until: ti.outPoint.seconds, speed: Math.abs(sp) };
                }
            }
            return null;
        }
        return look(seq.videoTracks, true) || look(seq.audioTracks, false);
    }
    /**
     * Sequence markers can go on the timeline, on the clips under them, or both (a.where: 'sequence' | 'clips' | 'both').
     * A clip marker's id is "clip:<item id>:<guid>", so removeSequenceMarkers removes it too and the tools need not know.
     * With 'clips', a marker with no clip under it stays on the timeline, so nothing is lost.
     */
    function addSequenceMarkers(seq, list, where) {
        if (where !== 'clips' && where !== 'both') return addMarkers(seq.markers, list);
        var out = [];
        for (var i = 0; i < list.length; i++) {
            var mk = list[i], u = clipUnder(seq, mk.start), placed = false;
            if (u) {
                var cm = {}; for (var k in mk) cm[k] = mk[k];
                cm.start = u.at;
                cm.end = mk.end != null && mk.end > mk.start ? Math.min(u.until, u.at + (mk.end - mk.start) * u.speed) : null;
                var g = addMarkers(u.item.getMarkers(), [cm]);
                out.push('clip:' + u.item.nodeId + ':' + g[0]); placed = true;
            }
            if (where === 'both' || !placed) out.push(addMarkers(seq.markers, [mk])[0]);
        }
        return out;
    }
    /** Markers on a source clip (visible in the Source Monitor and on every use of the clip). */
    fn.addClipMarkers = function (a) { return addMarkers(needItem(a.id).getMarkers(), a.markers); };
    fn.addSequenceMarkers = function (a) { return addSequenceMarkers(needSeq(a.seqId), a.markers, a.where); };
    fn.removeClipMarkers = function (a) { return removeMarkers(needItem(a.id).getMarkers(), a.guids); };
    fn.removeSequenceMarkers = function (a) {
        var plain = [], byItem = {}, n = 0;
        for (var i = 0; i < a.guids.length; i++) {
            var m = /^clip:(.+):([^:]+)$/.exec(a.guids[i]);
            if (m) (byItem[m[1]] = byItem[m[1]] || []).push(m[2]); else plain.push(a.guids[i]);
        }
        for (var id in byItem) { var it = itemById(id); if (it) n += removeMarkers(it.getMarkers(), byItem[id]); }
        if (plain.length) n += removeMarkers(needSeq(a.seqId).markers, plain);
        return n;
    };
    /**
     * Change markers in place: a.markers [{guid, name?, comment?, color?, start?, end?}] on the sequence (a.seqId), a
     * clip (a.id), or a clip marker shown on a timeline ("clip:<item id>:<guid>"). -> {done, guids: {old: new}, remade}
     * Each change is read back from a fresh copy of the markers; where it didn't stick (Premiere 2027 left a clip's own
     * marker as it was), the marker is made again with the new values, so its guid changes (as in Resolve).
     */
    function findMarker(coll, guid) { var m = coll.getFirstMarker(); while (m && m.guid !== guid) m = coll.getNextMarker(m); return m || null; }
    function markerWants(m, want) {
        var s0 = m.start.seconds, e0 = m.end.seconds, ns = want.start != null ? Number(want.start) : s0;
        var ne = want.end != null ? Number(want.end) : ns + (e0 - s0);
        if (ne < ns) ne = ns;
        var col = 0; try { col = m.getColorByIndex(); } catch (e) { }
        var chapter = false; try { chapter = String(m.type) === 'Chapter'; } catch (e) { }
        return { start: ns, end: ne, moved: want.start != null || want.end != null,
            name: want.name != null ? String(want.name) : String(m.name || ''), comment: want.comment != null ? String(want.comment) : String(m.comments || ''),
            color: want.color != null ? Number(want.color) : col, chapter: chapter };
    }
    function markerIs(m, w) {
        var col = -1; try { col = m.getColorByIndex(); } catch (e) { }
        return m && String(m.name || '') === w.name && String(m.comments || '') === w.comment && col === w.color &&
            Math.abs(m.start.seconds - w.start) < 0.03 && Math.abs(m.end.seconds - w.end) < 0.03;
    }
    // plain ifs, called afresh each time: in Premiere 2027 the chained ?: in a closure here went to the sequence even for a clip marker
    function markerColl(a, cm) {
        if (cm) return needItem(cm[1]).getMarkers();
        if (a.seqId) return needSeq(a.seqId).markers;
        return needItem(a.id).getMarkers();
    }
    fn.updateMarkers = function (a) {
        var out = { done: 0, guids: {}, remade: 0 }, list = a.markers || [];
        for (var i = 0; i < list.length; i++) {
            var ch = list[i], cm = /^clip:(.+):([^:]+)$/.exec(ch.guid), want = cm ? cm[2] : ch.guid;
            var c = markerColl(a, cm), m = findMarker(c, want);
            if (!m) continue;
            var w = markerWants(m, ch);
            if (ch.name != null) m.name = w.name;
            if (ch.comment != null) m.comments = w.comment;
            if (ch.color != null) { try { m.setColorByIndex(w.color); } catch (e) { } }
            if (w.moved) {
                // later: the end moves first, so the start never passes it
                // seconds, not Time objects: Premiere 2027 refuses a Time here ("Illegal Parameter type")
                if (w.start > m.start.seconds) { m.end = w.end; m.start = w.start; } else { m.start = w.start; m.end = w.end; }
            }
            var g = want, c2 = markerColl(a, cm), back = findMarker(c2, want);
            if (!markerIs(back, w)) {
                // didn't stick: make it again with the new values
                if (back) c2.deleteMarker(back);
                g = addMarkers(c2, [{ start: w.start, end: w.end > w.start ? w.end : null, name: w.name, comment: w.comment, color: w.color, chapter: w.chapter }])[0];
                out.remade++;
            }
            out.done++; out.guids[ch.guid] = cm ? 'clip:' + cm[1] + ':' + g : g;
        }
        return out;
    };
    fn.clipMarkers = function (a) {
        var c = needItem(a.id).getMarkers(), out = [], m = c.getFirstMarker();
        while (m) { out.push({ guid: m.guid, start: m.start.seconds, end: m.end.seconds, name: m.name, comment: m.comments, color: m.getColorByIndex() }); m = c.getNextMarker(m); }
        return out;
    };

    /** Subclips: a.items [{id, start, end, name, label}], a.binPath */
    fn.createSubclips = function (a) {
        var bin = a.binId ? needItem(a.binId) : ensureBin(a.binPath), out = [];
        for (var i = 0; i < a.items.length; i++) {
            var s = a.items[i], it = needItem(s.id);
            var sc = it.createSubClip(s.name, secToTicks(s.start), secToTicks(s.end), 0, 1, 1);
            if (sc) { sc.moveBin(bin); if (s.label != null) sc.setColorLabel(s.label); out.push(sc.nodeId); } else out.push(null);
        }
        return out;
    };

    /**
     * New empty sequence with the same settings as a clip: createNewSequenceFromClips, then clear it.
     * a: {name, binPath, likeId}
     */
    fn.newSequence = function (a) {
        var like = needItem(a.likeId), bin = ensureBin(a.binPath || 'JMG Ultra Studio');
        var name = a.name, n = 2, existing = {};
        var seqs = project().sequences; for (var i = 0; i < seqs.numSequences; i++) existing[seqs[i].name] = true;
        while (existing[name]) name = a.name + ' ' + (n++);
        var seq = project().createNewSequenceFromClips(name, [like], bin);
        if (!seq) throw err('HOST_SCRIPT', 'createNewSequenceFromClips returned nothing');
        clearSequence(seq);
        return { id: seq.sequenceID, name: seq.name };
    };
    function clearSequence(seq) {
        var t, k;
        for (t = 0; t < seq.videoTracks.numTracks; t++) for (k = seq.videoTracks[t].clips.numItems - 1; k >= 0; k--) seq.videoTracks[t].clips[k].remove(false, false);
        for (t = 0; t < seq.audioTracks.numTracks; t++) for (k = seq.audioTracks[t].clips.numItems - 1; k >= 0; k--) seq.audioTracks[t].clips[k].remove(false, false);
        var m = seq.markers.getFirstMarker(), del = [];
        while (m) { del.push(m); m = seq.markers.getNextMarker(m); }
        for (var i = 0; i < del.length; i++) seq.markers.deleteMarker(del[i]);
    }
    function ensureTracks(seq, vNeeded, aNeeded) {
        var addV = Math.max(0, vNeeded - seq.videoTracks.numTracks), addA = Math.max(0, aNeeded - seq.audioTracks.numTracks);
        if (!addV && !addA) return;
        var q = openAndQE(seq);
        // addTracks(numVideo, videoIndex, numAudio, audioType, audioIndex, numSubmix, submixType, submixIndex)
        q.addTracks(addV, seq.videoTracks.numTracks, addA, 1, seq.audioTracks.numTracks, 0, 0, 0);
    }

    /* Lock every track of one kind so the half of a clip that isn't wanted has nowhere to land (Premiere 2027 respects
       track locks while it lays a clip; story.jsx placeHalf does the same) -> what to put back. */
    function lockKind(tracks) {
        var was = [];
        for (var t = 0; t < tracks.numTracks; t++) {
            var tr = tracks[t], l = null;
            try { if (typeof tr.isLocked === 'function' && typeof tr.setLocked === 'function') { l = !!tr.isLocked(); if (!l) tr.setLocked(1); } } catch (e) { l = null; }
            was.push(l);
        }
        return was;
    }
    function unlockKind(tracks, was) {
        for (var t = 0; t < was.length && t < tracks.numTracks; t++) if (was[t] === false) { try { tracks[t].setLocked(0); } catch (e) { } }
    }
    function kindIds(tracks) {
        var s = [];
        for (var t = 0; t < tracks.numTracks; t++) { var o = {}; for (var k = 0; k < tracks[t].clips.numItems; k++) o[tracks[t].clips[k].nodeId] = true; s.push(o); }
        return s;
    }
    /* Take away the pieces of this project item laid on tracks of one kind since "before" (the half overwriteClip laid
       although it wasn't wanted, when the tracks couldn't be locked). */
    function removeNewOf(tracks, before, itemId) {
        for (var t = 0; t < tracks.numTracks; t++) {
            var old = before[t] || {};
            for (var k = tracks[t].clips.numItems - 1; k >= 0; k--) {
                var c = tracks[t].clips[k], id = null;
                if (old[c.nodeId]) continue;
                try { id = c.projectItem.nodeId; } catch (e) { id = null; }
                if (id === itemId) { try { c.remove(false, false); } catch (e2) { } }
            }
        }
    }
    /* Lay one half (or both) of a clip: the other kind's tracks are locked while it's laid, so a picture-only clip never
       writes its sound over what's on the audio tracks (and the reverse). -> what overwriteClip said */
    function layHalf(seq, it, track, at, lockOthers, isVideo) {
        var others = isVideo ? seq.audioTracks : seq.videoTracks, before = kindIds(others), was = lockOthers ? lockKind(others) : [], ok = false;
        try { ok = track.overwriteClip(it, at); }
        finally { unlockKind(others, was); }
        if (lockOthers) removeNewOf(others, before, it.nodeId);
        return ok;
    }
    function nearest(track, at) {
        var got = null, best = 1e9;
        for (var k = 0; k < track.clips.numItems; k++) { var d = Math.abs(track.clips[k].start.seconds - at); if (d < best) { best = d; got = track.clips[k]; } }
        return best < 0.02 ? got : null;
    }

    /**
     * Lay clip ranges into a sequence. a: {seqId, clips:[{id, in, out, at?, v?:0, a?:0, video?:true, audio?:true}], cursor?}
     * Without "at", clips go one after another from a.cursor (or the end of the sequence).
     * Only the halves asked for are laid, each on its own track: picture only (audio:false) locks the sound tracks while
     * it's laid, so nothing already on them is overwritten; picture and sound on different track numbers are laid one
     * after the other (Premiere would put the sound on the track with the picture's number).
     * Returns {cursor, placed:[{start,end}]}. The source clip's own in/out points are restored afterwards.
     */
    fn.placeClips = function (a) {
        var seq = needSeq(a.seqId);
        var maxV = 1, maxA = 1, i;
        for (i = 0; i < a.clips.length; i++) {
            var ci = a.clips[i];
            if (ci.video !== false) maxV = Math.max(maxV, (ci.v || 0) + 1);
            if (ci.audio !== false) maxA = Math.max(maxA, (ci.a || 0) + 1);
        }
        ensureTracks(seq, maxV, maxA);
        var cursor = a.cursor != null ? a.cursor : ticksToSec(seq.end), placed = [];
        for (i = 0; i < a.clips.length; i++) {
            var c = a.clips[i], it = needItem(c.id);
            var hadIn = 0, hadOut = 0, full = 0, ok = false, got = null;
            var wantV = c.video !== false, wantA = c.audio !== false, vi = c.v || 0, ai = c.a || 0;
            try { hadIn = it.getInPoint().seconds; hadOut = it.getOutPoint().seconds; } catch (e) { }
            try { var cc = columns(it); full = cc['Column.Intrinsic.MediaDuration'] ? ticksToSec(cc['Column.Intrinsic.MediaDuration']) : 0; } catch (e) { }
            it.setInPoint(c['in'], 4); it.setOutPoint(c.out, 4);
            var at = c.at != null ? c.at : cursor;
            try {
                if (wantV && wantA && vi === ai) {
                    // both halves on the same number: one overwrite, as Premiere lays a clip
                    ok = layHalf(seq, it, seq.videoTracks[vi], at, false, true);
                    got = nearest(seq.videoTracks[vi], at) || nearest(seq.audioTracks[ai], at);
                } else {
                    if (wantV) { ok = layHalf(seq, it, seq.videoTracks[vi], at, true, true); got = nearest(seq.videoTracks[vi], at); }
                    if (wantA) { var okA = layHalf(seq, it, seq.audioTracks[ai], at, true, false); ok = ok || okA; got = got || nearest(seq.audioTracks[ai], at); }
                }
            } finally {
                // restore the clip's own in/out
                try {
                    it.clearInPoint(); it.clearOutPoint();
                    if (hadIn > 0.0001) it.setInPoint(hadIn, 4);
                    if (full && hadOut > 0 && hadOut < full - 0.05) it.setOutPoint(hadOut, 4);
                } catch (e) { }
            }
            if (got) { placed.push({ start: got.start.seconds, end: got.end.seconds }); if (c.at == null) cursor = got.end.seconds; }
            else { placed.push(null); if (c.at == null) cursor = at + (c.out - c['in']); }
            if (!ok && !got && (wantV || wantA)) throw err('HOST_SCRIPT', 'Premiere would not place ' + it.name + ' at ' + at);
        }
        return { cursor: cursor, placed: placed, end: ticksToSec(seq.end) };
    };

    /** Duplicate a sequence (for "works on a copy"). Returns {id, name}. */
    fn.cloneSequence = function (a) {
        var s = needSeq(a.seqId), before = {}, seqs = project().sequences, i;
        for (i = 0; i < seqs.numSequences; i++) before[seqs[i].sequenceID] = true;
        s.clone();
        seqs = project().sequences;
        var copy = null;
        for (i = 0; i < seqs.numSequences; i++) if (!before[seqs[i].sequenceID]) copy = seqs[i];
        if (!copy) throw err('HOST_SCRIPT', 'Clone did not create a sequence');
        if (a.name) { try { copy.name = a.name; } catch (e) { } }
        if (a.binPath) { try { copy.projectItem.moveBin(ensureBin(a.binPath)); } catch (e) { } }
        return { id: copy.sequenceID, name: copy.name };
    };

    /* The end of the last clip on every track that has clips: {name: seconds} */
    function trackEnds(seq) {
        var o = {}, t, n;
        for (t = 0; t < seq.videoTracks.numTracks; t++) { n = seq.videoTracks[t].clips.numItems; if (n) o['V' + (t + 1)] = seq.videoTracks[t].clips[n - 1].end.seconds; }
        for (t = 0; t < seq.audioTracks.numTracks; t++) { n = seq.audioTracks[t].clips.numItems; if (n) o['A' + (t + 1)] = seq.audioTracks[t].clips[n - 1].end.seconds; }
        return o;
    }
    /**
     * Ripple-delete time ranges across all tracks (like Extract). a: {seqId, ranges:[[start,end],...], round?:'inward'} in seconds.
     * Works from the end backwards so earlier times stay valid. Checks each cut and stops if Premiere disagrees.
     * round 'inward' (word cuts): a range's start is rounded up and its end down to whole frames, so a cut never takes
     * a frame of the speech either side; otherwise both go to the nearest frame.
     * Every track that runs past a cut should get shorter with it: one that doesn't (its sync lock is off, so Extract
     * left it alone) is named in notes – the copy is then out of sync there.
     * -> {cuts, removed, duration, notes}
     */
    fn.extractRanges = function (a) {
        var seq = needSeq(a.seqId), q = openAndQE(seq);
        var r = a.ranges.slice(0).sort(function (x, y) { return y[0] - x[0]; });
        var done = 0, removed = 0, fps = seqFps(seq), fr = 1 / fps, inward = a.round === 'inward', stuck = {}, notes = [];
        for (var i = 0; i < r.length; i++) {
            var f0 = inward ? Math.ceil(r[i][0] * fps - 0.001) : secToFrames(r[i][0], seq), f1 = inward ? Math.floor(r[i][1] * fps + 0.001) : secToFrames(r[i][1], seq);
            if (f1 - f0 < 1) continue;
            var before = ticksToSec(seq.end), endsBefore = trackEnds(seq);
            q.extract(framesToTC(f0, seq), framesToTC(f1, seq));
            var cut = before - ticksToSec(seq.end), want = (f1 - f0) * fr;
            if (f0 * fr < before && Math.abs(cut - Math.min(want, before - f0 * fr)) > fr * 1.5) {
                throw err('HOST_SCRIPT', 'Extract removed ' + cut.toFixed(3) + 's but expected ' + want.toFixed(3) + 's at ' + r[i][0].toFixed(2) + 's (display format ' + seq.videoDisplayFormat + ')', 'Premiere didn’t make a cut where expected.', 'Nothing in your original sequence changed. Send the activity log to support.');
            }
            // a track that ran past the cut but kept its length wasn't cut with the rest
            var endsAfter = trackEnds(seq);
            for (var k in endsBefore) {
                if (!endsBefore.hasOwnProperty(k) || endsBefore[k] <= f1 * fr + fr) continue;
                if (endsAfter[k] != null && Math.abs((endsBefore[k] - endsAfter[k]) - want) > fr * 1.5) stuck[k] = true;
            }
            removed += cut; done++;
        }
        var names = [];
        for (var n in stuck) if (stuck.hasOwnProperty(n)) names.push(n);
        if (names.length) notes.push('Track' + (names.length > 1 ? 's ' : ' ') + names.join(', ') + (names.length > 1 ? ' weren’t' : ' wasn’t') + ' cut with the rest (is sync lock off there?), so ' + (names.length > 1 ? 'they are' : 'it is') + ' out of sync in the copy.');
        return { cuts: done, removed: removed, duration: ticksToSec(seq.end), notes: notes };
    };

    /** Track output on/off (eye / speaker icon). a: {seqId, video:true, index, mute:true} */
    fn.muteTrack = function (a) {
        var s = needSeq(a.seqId), tr = a.video ? s.videoTracks[a.index] : s.audioTracks[a.index];
        if (!tr) throw err('NOT_FOUND', 'Track ' + a.index);
        tr.setMute(a.mute ? 1 : 0); return true;
    };

    /* ---------- import / render / export ---------- */
    fn.importFiles = function (a) {
        var bin = a.binId ? needItem(a.binId) : ensureBin(a.binPath || 'JMG Ultra Studio');
        var before = {}, paths = [], missing = [];
        // a file that isn't there can stop Premiere on Windows (an error it waits on, even with its dialogs off): leave it out
        for (var i = 0; i < a.paths.length; i++) { if (new File(a.paths[i]).exists) paths.push(a.paths[i]); else missing.push(a.paths[i]); }
        if (!paths.length) throw err('NOTHING_FOUND', 'Not on disk: ' + missing.join(', '), missing.length > 1 ? 'Those files aren’t there any more.' : 'That file isn’t there any more.', 'Check the drive is connected, then try again.');
        walk(bin, function (c) { before[c.nodeId] = true; });
        project().importFiles(paths, true, bin, !!a.asNumberedStills);
        // each new clip with the same details as a bin listing (duration, size, fps…) – a test or tool that places it right away needs them
        var info = function (c) { var o = null; try { o = itemInfo(c); } catch (e) { o = null; } return o || { id: c.nodeId, name: c.name, path: (function () { try { return c.getMediaPath(); } catch (e2) { return ''; } })() }; };
        var fresh = [];
        walk(bin, function (c) { if (!before[c.nodeId] && c.type !== 2) fresh.push(info(c)); });
        // Premiere (2027 and later) doesn't import a file that's already in the project: hand back the clip that's there,
        // marked existing – a whole clip of the file (never a subclip, a merged or multicam clip), the one with the
        // file's own name first, then one in this bin. Results come in the order of a.paths.
        var norm = function (x) { return String(x || '').replace(/\\/g, '/').toLowerCase(); };
        var byPath = {}, g, q;
        for (g = 0; g < fresh.length; g++) { var fk = norm(fresh[g].path); (byPath[fk] = byPath[fk] || []).push(fresh[g]); }
        var left = {}, nLeft = 0;
        for (q = 0; q < paths.length; q++) if (!byPath[norm(paths[q])] && !left[norm(paths[q])]) { left[norm(paths[q])] = { file: paths[q].replace(/^.*[\/\\]/, ''), best: null, score: -1 }; nLeft++; }
        if (nLeft) {
            var inBin = {}, byName = {};
            for (var lk in left) if (left.hasOwnProperty(lk)) byName[left[lk].file.toLowerCase()] = left[lk];
            walk(bin, function (c) { inBin[c.nodeId] = true; });
            walk(project().rootItem, function (c) {
                if (c.type === 2) return;
                var m = ''; try { m = c.getMediaPath(); } catch (e) { return; }
                var l = left[norm(m)], same = !!l;
                // Premiere 2027 also refuses a copy of a file it already has somewhere else (another drive, a copied
                // folder): failing the exact file, a clip of a file with the same name will do
                if (!l) { l = byName[String(m).replace(/^.*[\/\\]/, '').toLowerCase()]; if (!l || l.exact) return; }
                try { if (c.isMulticamClip() || c.isMergedClip()) return; } catch (e1) { }
                try { var md = c.getProjectMetadata(); if (/SubclipStart>[^<]+</.test(md) && /SubclipEnd>[^<]+</.test(md)) return; } catch (e2) { }
                var score = (same ? 4 : 0) + (c.name === l.file ? 2 : 0) + (inBin[c.nodeId] ? 1 : 0);
                if (same) l.exact = true;
                if (score > l.score) { l.best = c; l.score = score; l.same = same; }
            });
        }
        var out = [], used = {};
        for (q = 0; q < paths.length; q++) {
            var key = norm(paths[q]);
            if (used[key]) continue;
            used[key] = true;
            if (byPath[key]) { for (g = 0; g < byPath[key].length; g++) out.push(byPath[key][g]); }
            else if (left[key] && left[key].best) {
                // the clip there is offline but its file is back (a drive reconnected, a temporary file made again):
                // link it to the file again, or the tool would get a clip it can't read
                var bc = left[key].best;
                try { if (left[key].same && bc.isOffline && bc.isOffline() && bc.canChangeMediaPath()) bc.changeMediaPath(paths[q], true); } catch (eR) { }
                var ex = info(bc); ex.existing = true; out.push(ex);
            }
        }
        // anything Premiere made that isn't one of the paths (a file it renamed): kept, after the rest
        for (g = 0; g < fresh.length; g++) if (!used[norm(fresh[g].path)]) out.push(fresh[g]);
        return out;
    };

    fn.presets = function () {
        return {
            wav16k: findPreset('Settings/EncoderPresets/WAV_Mono_16bit_16kHz.epr'),
            wav48: findPreset('Settings/EncoderPresets/Wave48mono16.epr'),
            h264proxy: findPreset('Settings/IngestPresets/Proxy/02_H.264 MP4.epr')
        };
    };

    /** Render the sound of a sequence or clip to a WAV file. a: {seqId | id, out, preset?} */
    fn.renderAudio = function (a) {
        var preset = a.preset || findPreset('Settings/EncoderPresets/WAV_Mono_16bit_16kHz.epr');
        if (!preset) throw err('PRESET_MISSING', 'WAV_Mono_16bit_16kHz.epr not found under ' + app.path);
        var seq, temp = null, tempBin = null, active = null;
        try { active = project().activeSequence; } catch (e) { }
        if (a.seqId) seq = needSeq(a.seqId);
        else {
            var it = needItem(a.id);
            try { if (it.isOffline()) throw err('OFFLINE', it.getMediaPath()); } catch (e) { if (e.usCode) throw e; }
            tempBin = ensureBin('JMG Ultra Studio/.temp');
            temp = project().createNewSequenceFromClips('Ultra Studio temp ' + new Date().getTime(), [it], tempBin);
            if (!temp) throw err('RENDER_FAILED', 'Could not make a temporary sequence for ' + it.name);
            seq = temp;
        }
        var f = new File(a.out); if (f.exists) f.remove();
        var res = '', was = null;
        // soloAudio: only that audio track is heard (the others muted for the render, then put back) – one mic at a time
        if (a.seqId && a.soloAudio != null) {
            was = [];
            for (var t = 0; t < seq.audioTracks.numTracks; t++) { var m = false; try { m = seq.audioTracks[t].isMuted(); } catch (e) { } was.push(m); seq.audioTracks[t].setMute(t === a.soloAudio ? 0 : 1); }
        }
        try { res = seq.exportAsMediaDirect(a.out, preset, 0); } catch (e) { res = 'threw: ' + e; } // Premiere can throw even when the file was written
        if (was) for (var k = 0; k < was.length; k++) { try { seq.audioTracks[k].setMute(was[k] ? 1 : 0); } catch (e) { } }
        var ok = new File(a.out).exists && new File(a.out).length > 44;
        if (temp) { try { project().deleteSequence(temp); } catch (e) { } try { if (tempBin.children.numItems === 0) tempBin.deleteBin(); } catch (e) { } }
        if (active) { try { project().openSequence(active.sequenceID); } catch (e) { } }
        if (!ok) throw err('RENDER_FAILED', 'exportAsMediaDirect: ' + res);
        return { path: a.out, size: new File(a.out).length };
    };

    /** Export one frame of a sequence as PNG. a: {seqId, seconds, outBase} -> path */
    fn.exportFrame = function (a) {
        var seq = needSeq(a.seqId), q = openAndQE(seq);
        var tc = framesToTC(secToFrames(a.seconds, seq), seq);
        var r = q.exportFramePNG(tc, a.outBase);
        var p = a.outBase.replace(/\.png$/i, '') + '.png';
        if (!new File(p).exists) throw err('RENDER_FAILED', 'exportFramePNG ' + tc + ' -> ' + r);
        return p;
    };

    /* ---------- Media Encoder (exports run there, so Premiere never blocks; progress comes back as events) ---------- */
    var ENC_EVENT = 'com.jmgphotography.ultrastudio.encoder';
    function sendEvent(obj) {
        try {
            if (!$.global.__usPlugPlug) $.global.__usPlugPlug = new ExternalObject('lib:PlugPlugExternalObject');
            var ev = new CSXSEvent(); ev.type = ENC_EVENT; ev.data = JSON.stringify(obj); ev.dispatch();
        } catch (e) { }
    }
    /** Forward Media Encoder job events to the panel (once per session). */
    fn.encoderListen = function () {
        if ($.global.__usEncoderBound) return true;
        app.encoder.bind('onEncoderJobQueued', function (id) { sendEvent({ kind: 'queued', job: id }); });
        app.encoder.bind('onEncoderJobProgress', function (id, p) { sendEvent({ kind: 'progress', job: id, progress: p }); });
        app.encoder.bind('onEncoderJobComplete', function (id, path) { sendEvent({ kind: 'complete', job: id, path: path }); });
        app.encoder.bind('onEncoderJobError', function (id, msg) { sendEvent({ kind: 'error', job: id, message: msg }); });
        app.encoder.bind('onEncoderJobCanceled', function (id) { sendEvent({ kind: 'cancelled', job: id }); });
        $.global.__usEncoderBound = true;
        return true;
    };
    fn.encoderPresets = function () {
        return {
            h264: findPreset('MediaIO/systempresets/4E49434B_48323634/01 - Match Source - High bitrate.epr'),
            proxy: findPreset('Settings/IngestPresets/Proxy/02_H.264 MP4.epr'),          // ingest preset: not usable for plain exports
            analysis: findPreset('MediaIO/systempresets/4E49434B_48323634/High Quality 720 HD.epr'), // small H.264 copies for analysis
            wav: findPreset('MediaIO/systempresets/3F3F3F3F_57415645/Waveform Audio 48kHz 16-bit.epr')
        };
    };
    /** Queue a project item (whole clip, ignoring its In/Out) in Media Encoder. a: {id, out, preset} -> job id */
    fn.queueItemExport = function (a) {
        var it = needItem(a.id);
        app.encoder.launchEncoder();
        return app.encoder.encodeProjectItem(it, a.out, a.preset, 0 /* entire */, a.removeWhenDone === false ? 0 : 1);
    };

    /** Queue a sequence in Media Encoder. a: {seqId, out, preset, workArea:0 entire|1 in-out|2 work area} */
    fn.queueExport = function (a) {
        var seq = needSeq(a.seqId);
        app.encoder.launchEncoder();
        var id = app.encoder.encodeSequence(seq, a.out, a.preset, a.workArea || 0, a.removeWhenDone === false ? 0 : 1);
        return id;
    };
    fn.startEncoderBatch = function () { app.encoder.startBatch(); return true; };
    /**
     * Queue the sound of a clip or a sequence in Media Encoder, so Premiere stays free while it renders (the panel follows
     * the job's events). a: {id | seqId, out, preset, soloAudio?: track index heard alone}. A clip renders between its
     * In and Out (all of it when none are set). Muting for soloAudio is undone straight after queueing – Media Encoder
     * takes its own copy of the project when the job is queued. -> job id
     */
    fn.queueAudioExport = function (a) {
        var preset = a.preset || findPreset('Settings/EncoderPresets/WAV_Mono_16bit_16kHz.epr');
        if (!preset) throw err('PRESET_MISSING', 'WAV_Mono_16bit_16kHz.epr not found under ' + app.path);
        var f = new File(a.out); if (f.exists) f.remove();
        app.encoder.launchEncoder();
        if (!a.seqId) {
            var it = needItem(a.id);
            try { if (it.isOffline()) throw err('OFFLINE', it.getMediaPath()); } catch (e) { if (e.usCode) throw e; }
            return app.encoder.encodeProjectItem(it, a.out, preset, 1 /* in to out */, 1);
        }
        var seq = needSeq(a.seqId), was = null, id;
        if (a.soloAudio != null) {
            was = [];
            for (var t = 0; t < seq.audioTracks.numTracks; t++) { var m = false; try { m = seq.audioTracks[t].isMuted(); } catch (e) { } was.push(m); seq.audioTracks[t].setMute(t === a.soloAudio ? 0 : 1); }
        }
        try { id = app.encoder.encodeSequence(seq, a.out, preset, 0 /* entire */, 1); }
        finally { if (was) for (var k = 0; k < was.length; k++) { try { seq.audioTracks[k].setMute(was[k] ? 1 : 0); } catch (e) { } } }
        return id;
    };

    fn.autoReframe = function (a) {
        var seq = needSeq(a.seqId);
        // motion 'none': a copy at the new shape (same height) with nothing reframed – the panel places each clip itself
        if (a.motion === 'none') {
            var cp = fn.cloneSequence({ seqId: a.seqId, name: a.name, binPath: a.binPath }), ns = needSeq(cp.id), st = ns.getSettings();
            var h = seq.frameSizeVertical, w = Math.round(h * a.num / a.den / 2) * 2;
            st.videoFrameWidth = w; st.videoFrameHeight = h; ns.setSettings(st);
            return { id: ns.sequenceID, name: ns.name, width: ns.frameSizeHorizontal, height: ns.frameSizeVertical, reframed: 0 };
        }
        var r = seq.autoReframeSequence(a.num, a.den, a.motion || 'default', a.name, !!a.nested);
        if (!r) throw err('HOST_SCRIPT', 'Auto Reframe did not create a sequence');
        if (a.binPath) { try { r.projectItem.moveBin(ensureBin(a.binPath)); } catch (e) { } }
        return { id: r.sequenceID, name: r.name };
    };

    /** The part of a clip Premiere will use (its In/Out points) and its full length, in seconds. */
    fn.audioClipRange = function (a) {
        var it = needItem(a.id), c = columns(it);
        var full = c['Column.Intrinsic.MediaDuration'] ? ticksToSec(c['Column.Intrinsic.MediaDuration']) : 0;
        var start = c['Column.Intrinsic.MediaStart'] ? ticksToSec(c['Column.Intrinsic.MediaStart']) : 0;
        var i = 0, o = full;
        try { i = it.getInPoint().seconds; o = it.getOutPoint().seconds; } catch (e) { }
        var ss = c['Column.Intrinsic.SubclipStart'], se = c['Column.Intrinsic.SubclipEnd'];
        if (ss !== undefined && ss !== '' && se !== undefined && se !== '') return { 'in': ticksToSec(ss), out: ticksToSec(se), duration: full, mediaStart: start, subclip: true };
        return { 'in': i, out: o, duration: full, mediaStart: start, subclip: false };
    };

    /**
     * Usable range of each clip in media time: a subclip's own start/end, otherwise the whole media.
     * (placeClips takes media time, and itemInfo().duration is the whole file even for subclips.)
     */
    fn.clipRanges = function (a) {
        var out = [];
        for (var i = 0; i < a.ids.length; i++) {
            var it = itemById(a.ids[i]);
            if (!it) { out.push(null); continue; }
            var c = columns(it);
            var full = c['Column.Intrinsic.MediaDuration'] ? ticksToSec(c['Column.Intrinsic.MediaDuration']) : 0;
            var ss = c['Column.Intrinsic.SubclipStart'], se = c['Column.Intrinsic.SubclipEnd'];
            if (ss !== undefined && ss !== '' && se !== undefined && se !== '') out.push({ id: it.nodeId, start: ticksToSec(ss), end: ticksToSec(se), subclip: true });
            else out.push({ id: it.nodeId, start: 0, end: full, subclip: false });
        }
        return out;
    };

    fn.listFns = function () { var o = []; for (var k in fn) if (fn.hasOwnProperty(k)) o.push(k); return o; };
    /** Up to a.max (default 200) clips from anywhere in the project, for self-tests and pickers. */
    fn.sampleItems = function (a) {
        var out = [], max = a.max || 200;
        walk(project().rootItem, function (c) {
            if (out.length >= max) return false;
            if (c.type === 1) { var i = itemInfo(c); if (i.kind !== 'sequence' && i.kind !== 'bin' && i.kind !== 'other') out.push(i); }
        });
        return out;
    };
    fn.deleteSequence = function (a) { var s = needSeq(a.seqId); project().deleteSequence(s); return true; };
    fn.saveProject = function () { project().save(); return true; };

    return {
        fn: fn, run: run, err: err, TICKS: TICKS, project: project, projectKey: projectKey, walk: walk, itemById: itemById, needItem: needItem, needSeq: needSeq,
        seqById: seqById, seqFps: seqFps, itemInfo: itemInfo, ensureBin: ensureBin, binPath: binPath, secToTicks: secToTicks, ticksToSec: ticksToSec,
        timeObj: timeObj, framesToTC: framesToTC, tcToSec: tcToSec, secToFrames: secToFrames, openAndQE: openAndQE, findPreset: findPreset, contains: contains, columns: columns, ensureTracks: ensureTracks
    };
})();
