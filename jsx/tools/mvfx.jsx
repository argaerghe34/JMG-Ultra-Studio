// JMG Ultra Studio – mVFX (Premiere side, ES3): the Documentary pack as native, editable things in the sequence.
// mvfxApply lays a title's layers on tracks named "mVFX 1, 2, 3…" above the edit: each text layer is Premiere's own
// Basic Title template (Essential Graphics) with the words, font, size and colour set in its Source Text, the rules and
// bars are PNG stills the panel painted, and the in/out animation is keyframes on Opacity and Motion › Position.
// Motion › Position is a fraction of the frame in Premiere's scripting (0.5, 0.5 = the middle), never pixels: the panel
// sends pixels, and they are divided by the sequence's size here (sending pixels put every title far outside the picture).
// mvfxFreeze holds the frame at the playhead (exported as PNG, placed above). mvfxMove keyframes a camera move on
// clips; mvfxLook puts a Lumetri Color effect with a look's settings on them. mvfxTemplates is Resolve's (nothing here).
(function (U) {
    var fn = U.fn;
    var trim = function (x) { return String(x).replace(/^\s+|\s+$/g, ''); };
    var TRACK = 'mVFX';

    function component(ti, re) { try { for (var k = 0; k < ti.components.numItems; k++) { var c = ti.components[k]; if (re.test(String(c.displayName)) || re.test(String(c.matchName))) return c; } } catch (e) { } return null; }
    function property(c, re) { if (!c) return null; try { for (var p = 0; p < c.properties.numItems; p++) if (re.test(String(c.properties[p].displayName))) return c.properties[p]; } catch (e) { } return null; }
    function mediaTime(ti, seqSec) { var speed = 1; try { speed = Math.abs(ti.getSpeed()) || 1; } catch (e) { } var t = new Time(); t.seconds = ti.inPoint.seconds + (seqSec - ti.start.seconds) * speed; return t; }
    function timeObj(s) { var t = new Time(); t.seconds = s; return t; }
    /** A clip's end moved to `sec` – with a Time, and with plain seconds if this Premiere wants those (2027 does for markers). */
    function setEnd(ti, sec, log, what) {
        try { ti.end = timeObj(sec); } catch (e) { log.push((what || 'end') + ': ' + e); }
        var got = null; try { got = ti.end.seconds; } catch (e1) { }
        if (got != null && Math.abs(got - sec) < 0.02) return true;
        try { ti.end = sec; } catch (e2) { log.push((what || 'end') + ' (seconds): ' + e2); }
        try { got = ti.end.seconds; } catch (e3) { }
        return got != null && Math.abs(got - sec) < 0.02;
    }
    function clipAt(seq, kind, track, start) {
        var tr = (kind === 'audio' ? seq.audioTracks : seq.videoTracks)[track], half = 0.5 / U.seqFps(seq);
        if (!tr) return null;
        for (var c = 0; c < tr.clips.numItems; c++) if (Math.abs(tr.clips[c].start.seconds - start) <= half) return tr.clips[c];
        return null;
    }
    /** Is video track t one of ours ("mVFX 1, 2, 3…": titles, overlays, text layers, held frames)? */
    function isOurs(seq, t) { var nm = ''; try { nm = trim(seq.videoTracks[t].name); } catch (e) { } return /^mVFX \d+$/i.test(nm); }
    /** Our n-th track ("mVFX 1" is the lowest of ours, made above everything the first time). -> track index */
    function ourTrack(seq, n, log) {
        var want = TRACK + ' ' + n, t;
        for (t = 0; t < seq.videoTracks.numTracks; t++) { var nm = ''; try { nm = trim(seq.videoTracks[t].name); } catch (e) { } if (nm.toLowerCase() === want.toLowerCase()) return t; }
        t = seq.videoTracks.numTracks;
        U.labelParts.ensureVideoTracks(seq, t + 1);
        if (seq.videoTracks.numTracks <= t) throw U.err('HOST_SCRIPT', 'Could not add a video track', 'Premiere didn’t add a track.', 'Add a video track in the Timeline (right-click a track › Add Track), then try again.');
        try { U.openAndQE(seq).getVideoTrackAt(t).setName(want); } catch (e2) { log.push('track name: ' + e2); }
        return t;
    }
    /** Premiere's Basic Title template, or null. */
    function basicTitle() {
        var base = String(app.path || ''), tries = [base + '/Contents/Essential Graphics/Basic Title.mogrt', base + '/Essential Graphics/Basic Title.mogrt', base + '\\Essential Graphics\\Basic Title.mogrt'];
        for (var i = 0; i < tries.length; i++) { var f = new File(tries[i]); if (f.exists) return f.fsName; }
        return null;
    }
    /**
     * Premiere keeps a text layer's words and style as JSON in two places (both seen in Basic Title.mogrt and through
     * the API): the Essential Graphics control ("textEditValue", with "fontEditValue" / "fontSizeEditValue" when the
     * template allows them), and the Text component's Source Text ({"mTextParam": {"mStyleSheet": {"mText", "mFontName",
     * "mFontSize", "mFillColor" (0xRRGGBB), "mTracking" (1/1000 em), "mFauxBold"}, "mAlignment"}}) – sometimes after a
     * few binary bytes, which are kept. -> [{property, json, prefix, form}]
     */
    function textProperties(ti) {
        var out = [], seen = [];
        function look(c) {
            if (U.contains(seen, c)) return;   // the Essential Graphics component is in the clip's components too
            seen.push(c);
            try {
                for (var i = 0; i < c.properties.numItems; i++) {
                    var v = c.properties[i].getValue();
                    if (typeof v !== 'string') continue;
                    var form = v.indexOf('textEditValue') >= 0 ? 'edit' : v.indexOf('mTextParam') >= 0 ? 'param' : '';
                    if (!form) continue;
                    var k = v.indexOf('{'), o = null; try { o = JSON.parse(v.slice(k)); } catch (e) { continue; }
                    out.push({ property: c.properties[i], json: o, prefix: v.slice(0, k), form: form });
                }
            } catch (e2) { }
        }
        try { var mgt = ti.getMGTComponent(); if (mgt) look(mgt); } catch (e) { }
        try { for (var k = 0; k < ti.components.numItems; k++) look(ti.components[k]); } catch (e3) { }
        return out;
    }
    function setParam(sheet, key, val) { var p = sheet[key]; if (!p || !p.mParamValues || !p.mParamValues.length) return false; for (var i = 0; i < p.mParamValues.length; i++) p.mParamValues[i][1] = val; return true; }
    /**
     * Premiere 27.0 (seen 19 Nov 2026): the Text component's Source Text reads back as ONE character – the stored value is
     * binary (seemingly a 4-byte little-endian length, then the JSON) and ExtendScript cuts it at the first zero byte, so
     * it can't be read and edited. Instead the value is WRITTEN from scratch, by one of these routes:
     *   json         the JSON alone
     *   len32-utf16  the JSON's length as two UTF-16 units (low, high), then the JSON
     *   len32-bytes  the JSON's length as four characters, one byte each (little-endian), then the JSON
     *   (all three blank the text in 27.0 – probe, 19 Nov; kept so the probe can show it again)
     * The real format, read from a saved 27.0 project: a u64 length, then either UTF-16 JSON (the older format, still
     * inside Premiere's own .mogrt files: {"mTextParam":{…every key…},"mVersion":1}, length = its bytes) or the magic
     * 0x11223344 and a FlatBuffer (what 27.0 saves). A script's string seems to reach the value as UTF-16 units – what
     * reads back is the bytes taken two at a time up to the first zero – so:
     *   legacy-utf16 the u64 byte length as four UTF-16 units, then the full old JSON
     *   fb-utf16     27.0's FlatBuffer (L.fb, hex, made by the panel: US.mvfxPack.sourceTextFB), two bytes a unit
     *   fb-bytes     the same, one byte a character (if Premiere turns a script's string into bytes one per character)
     * What came back after each write is logged ("read" = the escaped first characters). dev/probes/mvfx-settext.js
     * tries every route on a real Basic Title and counts the text's pixels in an exported frame – the only true check.
     */
    var TEXT_ROUTES = ['json', 'len32-utf16', 'len32-bytes', 'legacy-utf16', 'fb-utf16', 'fb-bytes'];
    function sourceTextProperty(ti) {
        try {
            for (var k = 0; k < ti.components.numItems; k++) {
                var c = ti.components[k];
                if (!/^(Text|AE\.ADBE Text)$/.test(String(c.displayName)) && String(c.matchName) !== 'AE.ADBE Text') continue;
                for (var p = 0; p < c.properties.numItems; p++) if (String(c.properties[p].displayName) === 'Source Text') return c.properties[p];
            }
        } catch (e) { }
        return null;
    }
    function escFew(x) { var r = '', s = String(x == null ? '' : x); for (var k = 0; k < s.length && k < 12; k++) { var c = s.charCodeAt(k); r += (c < 32 || c > 126) ? '\\u' + ('000' + c.toString(16)).slice(-4) : s.charAt(k); } return r + (s.length > 12 ? '…(' + s.length + ')' : ''); }
    /** The Source Text JSON for a text layer, built from nothing. */
    function textJSON(L) {
        var rgb = hexRgb(L.colour || '#ffffff'), sheet = { mText: String(L.text) };
        if (L.font) sheet.mFontName = { mParamValues: [[0, String(L.font)]] };
        if (L.size) sheet.mFontSize = { mParamValues: [[0, Number(L.size)]] };
        sheet.mFillColor = { mParamValues: [[0, (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]]] };
        if (L.tracking != null) sheet.mTracking = { mParamValues: [[0, Math.round(Number(L.tracking) * 1000)]] };
        sheet.mFauxBold = { mParamValues: [[0, !!L.bold && !/bold|black|heavy/i.test(String(L.font || ''))]] };
        return JSON.stringify({ mTextParam: { mStyleSheet: sheet, mAlignment: 2 } });
    }
    /** The old (pre-27) Source Text JSON with every key Premiere's own Basic Title has, set to these words and style. */
    function legacyJSON(L) {
        var rgb = hexRgb(L.colour || '#ffffff'), pv = function (v) { return { mParamValues: [[0, v]] }; };
        return JSON.stringify({ mTextParam: { mAlignment: 2, mDefaultRun: [], mHeight: 0, mHindiDigits: false, mIndic: false, mIsVerticalText: false, mLeading: 0, mLigatures: false, mRTL: false, mShadowAngle: 135, mShadowBlur: 0, mShadowColor: 0, mShadowOffset: 10, mShadowOpacity: 100, mShadowSize: 0, mShadowVisible: false,
            mStyleSheet: { mBaselineOption: pv(0), mBaselineShift: pv(0), mCapsOption: pv(0), mFauxBold: pv(!!L.bold && !/bold|black|heavy/i.test(String(L.font || ''))), mFauxItalic: pv(false), mFillColor: pv((rgb[0] << 16) | (rgb[1] << 8) | rgb[2]), mFillOverStroke: pv(true), mFillVisible: pv(true), mFontName: pv(String(L.font || 'MyriadPro-Regular')), mFontSize: pv(Number(L.size) || 100), mKerning: pv(0), mStrokeColor: pv(16777215), mStrokeVisible: pv(false), mStrokeWidth: pv(1), mText: String(L.text), mTracking: pv(Math.round(Number(L.tracking || 0) * 1000)), mTsumi: pv(0) },
            mTabWidth: 400, mWidth: 0 }, mVersion: 1 });
    }
    /** Bytes (hex) as a string: two bytes a UTF-16 unit (little-endian), or one byte a character. */
    function hexString(hex, perUnit) {
        var s = '', n = String(hex || '').length / 2, b = function (k) { return parseInt(hex.substr(k * 2, 2), 16); };
        if (perUnit === 1) { for (var k = 0; k < n; k++) s += String.fromCharCode(b(k)); return s; }
        for (var j = 0; j + 1 < n; j += 2) s += String.fromCharCode(b(j) | (b(j + 1) << 8));
        if (n % 2) s += String.fromCharCode(b(n - 1));
        return s;
    }
    function routeValue(route, json, L) {
        if (route === 'legacy-utf16') { var lj = legacyJSON(L || {}), nb = lj.length * 2; return String.fromCharCode(nb & 0xFFFF, (nb >>> 16) & 0xFFFF, 0, 0) + lj; }
        if (route === 'fb-utf16' || route === 'fb-bytes') { if (!L || !L.fb) throw new Error('no FlatBuffer from the panel'); return hexString(L.fb, route === 'fb-bytes' ? 1 : 2); }
        var n = json.length;
        if (route === 'len32-utf16') return String.fromCharCode(n & 0xFFFF, (n >>> 16) & 0xFFFF) + json;
        if (route === 'len32-bytes') return String.fromCharCode(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255) + json;
        return json;
    }
    /**
     * Write the words into a Source Text that can't be read, by opts.route only (the probe). None of these routes is
     * proven: in Premiere 27.0 all three blank the text (probe, 19 Nov), so setText never calls this without a route.
     * -> {took, route, tries:[{route, read, error}]}
     */
    function writeBlob(prop, L, opts, log) {
        var json = textJSON(L), before = '', res = { took: false, route: '', tries: [] };
        try { before = String(prop.getValue()); } catch (e) { }
        var routes = opts && opts.route ? [opts.route] : TEXT_ROUTES;
        for (var i = 0; i < routes.length; i++) {
            var t = { route: routes[i], read: '', error: '' };
            try { prop.setValue(routeValue(routes[i], json, L), true); } catch (e1) { t.error = String(e1); }
            try { t.read = escFew(prop.getValue()); } catch (e2) { t.read = 'unreadable'; }
            res.tries.push(t);
            var after = ''; try { after = String(prop.getValue()); } catch (e3) { }
            if (!t.error && after.length && after !== before) { res.took = true; res.route = routes[i]; if (!(opts && opts.route)) break; }
        }
        log.push('Source Text written from scratch (was ' + escFew(before) + '): ' + (function () { var a = []; for (var k = 0; k < res.tries.length; k++) a.push(res.tries[k].route + ' → ' + (res.tries[k].error || res.tries[k].read)); return a.join('; '); })());
        return res;
    }
    /**
     * Words, font, size, colour, tracking and bold into a text layer: every Source Text JSON it has, only the keys that
     * exist – or, when the Source Text can't be read (Premiere 27.0), written from scratch (writeBlob). Reports what took
     * (and the template's base size, so the panel can scale the layer when the size can't be set). opts: {route}
     */
    function setText(ti, L, log, opts) {
        var list = textProperties(ti), out = { words: false, font: false, size: false, colour: false, keys: [], baseSize: 0, forms: [] };
        if (!list.length) {
            var st = sourceTextProperty(ti);
            if (!st) { log.push('no Source Text'); return out; }
            // unreadable (Premiere 27.0): leave the template's own text alone – writing it blanks the layer – unless a
            // route is asked for by name (dev/probes/mvfx-settext.js)
            if (!(opts && opts.route)) { log.push('Source Text can’t be read in this Premiere – the words were left for the Properties panel'); out.forms.push('unreadable'); return out; }
            var b = writeBlob(st, L, opts, log);
            out.forms.push('blob'); out.route = b.route; out.tries = b.tries;
            if (b.took) { out.words = true; out.font = !!L.font; out.size = !!L.size; out.colour = !!L.colour; }
            return out;
        }
        var rgb = hexRgb(L.colour || '#ffffff');
        for (var n = 0; n < list.length; n++) {
            var e = list[n], o = e.json;
            out.forms.push(e.form);
            if (e.form === 'edit') {
                for (var k in o) if (o.hasOwnProperty(k)) out.keys.push(k);
                o.textEditValue = String(L.text); out.words = true;
                if (o.hasOwnProperty('fontEditValue') && L.font) { o.fontEditValue = String(L.font); out.font = true; }
                if (o.hasOwnProperty('fontSizeEditValue') && L.size) { out.baseSize = out.baseSize || Number(o.fontSizeEditValue) || 0; o.fontSizeEditValue = Number(L.size); out.size = true; }
                if (o.hasOwnProperty('fontFSBoldValue') && L.bold != null) o.fontFSBoldValue = !!L.bold;
            } else {
                var tp = o.mTextParam || {}, sheet = tp.mStyleSheet || {};
                for (var k2 in sheet) if (sheet.hasOwnProperty(k2)) out.keys.push(k2);
                if (sheet.hasOwnProperty('mText')) { sheet.mText = String(L.text); out.words = true; }
                if (L.font && setParam(sheet, 'mFontName', String(L.font))) out.font = true;
                if (L.size) { var fs = sheet.mFontSize && sheet.mFontSize.mParamValues; out.baseSize = out.baseSize || (fs && fs.length ? Number(fs[0][1]) : 0) || 0; if (setParam(sheet, 'mFontSize', Number(L.size))) out.size = true; }
                if (L.colour && setParam(sheet, 'mFillColor', (rgb[0] << 16) | (rgb[1] << 8) | rgb[2])) out.colour = true;
                if (L.tracking != null) setParam(sheet, 'mTracking', Math.round(Number(L.tracking) * 1000));
                if (L.bold != null) setParam(sheet, 'mFauxBold', !!L.bold && !/bold|black|heavy/i.test(String(L.font || '')));
                if (tp.hasOwnProperty('mAlignment')) tp.mAlignment = 2;   // centred on its anchor: the layer is then placed by its centre
            }
            try { e.property.setValue(e.prefix + JSON.stringify(o), true); } catch (e4) { log.push('setValue (' + e.form + '): ' + e4); }
        }
        return out;
    }
    function hexRgb(hex) { var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '')); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255]; }
    /** Keyframes: an opacity fade in/out, a move in (rise/slide), a burst (0 → full → 0), a drift, a flicker.
        anim: {type, inSec, outSec, dx, dy (pixels), delay (s before it comes in), peak (0–1, its fullest strength)} */
    function animate(seq, ti, anim, pos, log) {
        if (!anim || anim.type === 'none') return;
        var fps = U.seqFps(seq), s = ti.start.seconds, e = ti.end.seconds, len = e - s, f = 1 / fps;
        var W = Number(seq.frameSizeHorizontal) || 1920, H = Number(seq.frameSizeVertical) || 1080;
        var ndx = Number(anim.dx || 0) / W, ndy = Number(anim.dy || 0) / H;   // pixels -> fractions of the frame
        var wait = Math.max(0, Math.min(Number(anim.delay) || 0, len / 2));   // a layer that comes in a little later
        var op = property(component(ti, /^Opacity$/), /^Opacity$/), full = 100;
        try { if (op && op.getValue() <= 1) full = 1; } catch (e0) { }
        var peak = anim.peak != null ? Math.max(0, Math.min(1, Number(anim.peak))) : 1;   // how strong it is at its fullest (an overlay's Strength)
        function okey(t, val) { var k = mediaTime(ti, t); op.addKey(k); op.setValueAtKey(k, val * peak * full / 100, true); }
        if (!op) { log.push('no Opacity'); return; }
        try {
            op.setTimeVarying(true);
            if (anim.type === 'burst') { okey(s, 0); okey(s + len / 2, 100); okey(e - f, 0); }
            else if (anim.type === 'flicker') { var n = Math.min(80, Math.floor(len * fps / 2)), seed = 7; for (var i = 0; i <= n; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; okey(s + i * 2 * f, 40 + (seed / 2147483648) * 60); } }
            else {
                var inS = Math.min(anim.inSec || 0.5, len / 2.5), outS = Math.min(anim.outSec || 0.5, len / 2.5);
                okey(s, 0); if (wait > f) okey(s + wait, 0);
                okey(s + wait + inS, 100); if (outS > 0) { okey(e - outS, 100); okey(e - f, 0); }
            }
        } catch (e1) { log.push('opacity keys: ' + e1); }
        var mv = (anim.dx || anim.dy) && (anim.type === 'rise' || anim.type === 'slide' || anim.type === 'drift');
        if (!mv) return;
        var posP = property(component(ti, /^Motion$/), /^Position$/);
        if (!posP) { log.push('no Position'); return; }
        try {
            posP.setTimeVarying(true);
            var x0 = pos ? pos[0] : posP.getValue()[0], y0 = pos ? pos[1] : posP.getValue()[1];
            function pkey(t, x, y) { var k = mediaTime(ti, t); posP.addKey(k); posP.setValueAtKey(k, [x, y], true); try { posP.setInterpolationTypeAtKey(k, 5, true); } catch (e3) { } }
            if (anim.type === 'drift') { var m = Math.max(2, Math.round(len / 1.5)), sd = 3; for (var j = 0; j <= m; j++) { sd = (sd * 1103515245 + 12345) % 2147483648; var rx = sd / 2147483648 - 0.5; sd = (sd * 1103515245 + 12345) % 2147483648; var ry = sd / 2147483648 - 0.5; pkey(s + (len * j) / m, x0 + (j ? rx * 2 * ndx : 0), y0 + (j ? ry * 2 * ndy : 0)); } }
            else { pkey(s, x0 + ndx, y0 + ndy); if (wait > f) pkey(s + wait, x0 + ndx, y0 + ndy); pkey(s + wait + Math.min(anim.inSec || 0.5, len / 2.5), x0, y0); }
        } catch (e2) { log.push('position keys: ' + e2); }
    }
    /** A still (PNG) laid for `seconds` at `start` on track t (stills are placed up to their own length, then stretched). */
    function placeStill(seq, t, it, start, seconds, log) {
        var tr = seq.videoTracks[t], full = 0;
        try { var cc = U.columns ? U.columns(it) : null; full = cc && cc['Column.Intrinsic.MediaDuration'] ? U.ticksToSec(cc['Column.Intrinsic.MediaDuration']) : 0; } catch (e) { }
        var want = full > 0 ? Math.min(seconds, full) : Math.min(seconds, 5);
        it.setInPoint(0, 4); it.setOutPoint(want, 4);
        tr.overwriteClip(it, start);
        try { it.clearInPoint(); it.clearOutPoint(); } catch (e1) { }
        var got = null, best = 1e9;
        for (var k = 0; k < tr.clips.numItems; k++) { var d = Math.abs(tr.clips[k].start.seconds - start); if (d < best) { best = d; got = tr.clips[k]; } }
        if (!got || best > 0.05) throw U.err('HOST_SCRIPT', 'Still not placed on V' + (t + 1), 'Premiere didn’t place the picture.', 'Check the track isn’t locked, then try again.');
        if (seconds > want + 0.02) setEnd(got, start + seconds, log, 'stretch');
        return got;
    }
    /** Strength and blend mode of a picture layer (Opacity › Opacity and Blend Mode). */
    function dress(ti, L, log) {
        var oc = component(ti, /^Opacity$/);
        if (L.alpha != null && L.alpha < 1) { var op = property(oc, /^Opacity$/); if (op) { try { op.setValue(Number(L.alpha) * (op.getValue() <= 1 ? 1 : 100), true); } catch (e0) { log.push('opacity: ' + e0); } } }
        if (L.blend && L.blend !== 'normal') { var bm = property(oc, /^Blend Mode$/); if (bm) { try { bm.setValue({ overlay: 17, screen: 10, multiply: 3, add: 11 }[L.blend] || 0, true); } catch (e1) { log.push('blend: ' + e1); } } else log.push('no Blend Mode'); }
    }
    /**
     * Lay a preset's layers, each on the lowest free "mVFX n" track above the one before (so a second title over the
     * same moment never lands on the first). a: {seqId, start, seconds, name, layers:[{kind:'still', itemId, anim, name,
     * blend?, alpha?} | {kind:'text', text, font, size (px), colour, bold, x, y (px, the text's centre), anim, name}]}
     * anim: {type, inSec, outSec, dx, dy (px), delay (s)}. a.textRoute: write Source Text by this route only (see writeBlob)
     * -> {placed, track (the first), trackName, tracks, start, end, text:[{words, font, size, colour, keys}], log}
     */
    fn.mvfxApply = function (a) {
        var seq = U.needSeq(a.seqId), log = [], out = { placed: 0, tracks: [], text: [], start: a.start, end: a.start + a.seconds, log: log };
        var W = Number(seq.frameSizeHorizontal) || 1920, H = Number(seq.frameSizeVertical) || 1080, mogrt = null, from = 1;
        for (var i = 0; i < a.layers.length; i++) {
            var L = a.layers[i], free = freeOurTrack(seq, a.start, a.seconds, log, from), t = free.t, ti = null;
            from = free.n + 1;
            if (L.kind === 'still') {
                ti = placeStill(seq, t, U.needItem(L.itemId), a.start, a.seconds, log);
                dress(ti, L, log);
                animate(seq, ti, L.anim, null, log);
            } else {
                if (!mogrt) { mogrt = basicTitle(); if (!mogrt) throw U.err('NOT_FOUND', 'Basic Title.mogrt not found under ' + app.path, 'Premiere’s Basic Title template isn’t installed.', 'Reinstall Premiere’s Essential Graphics templates, or make the text with the Type tool.'); }
                try { ti = seq.importMGT(mogrt, String(Math.round(a.start * U.TICKS)), t, 0); } catch (e2) { log.push('importMGT: ' + e2); }
                if (!ti) throw U.err('HOST_SCRIPT', 'importMGT refused on V' + (t + 1) + ': ' + log.join('; '), 'Premiere didn’t add the text layer.', 'Check the track isn’t locked, then try again.');
                setEnd(ti, a.start + a.seconds, log, 'end');
                // Premiere 27.0 showed no Source Text on the clip importMGT handed back (19 Nov): look again at the
                // clip on the track (a fresh object), after a moment if need be – dev/probes/mvfx-basic-title.js
                for (var tryN = 0; tryN < 3 && !textProperties(ti).length; tryN++) {
                    if (tryN) $.sleep(250);
                    var again = clipAt(seq, 'video', t, a.start);
                    if (again) ti = again;
                }
                var r = setText(ti, L, log, a.textRoute ? { route: a.textRoute } : null);
                out.text.push(r);
                // the words sit centred on the frame: move the whole graphic so they sit where the preset wants them.
                // Position is a fraction of the frame (0.5, 0.5 = the middle) – pixels would throw the words out of the picture.
                var m = component(ti, /^Motion$/), pos = property(m, /^Position$/), sc = property(m, /^Scale$/);
                var px = [Number(L.x) / W, Number(L.y) / H];
                if (pos) { try { pos.setValue(px, true); } catch (e4) { log.push('position: ' + e4); } } else log.push('no Position');
                if (!r.size && sc && L.size) { var base = r.baseSize || 100; try { sc.setValue(100 * Number(L.size) / base, true); } catch (e5) { log.push('scale: ' + e5); } }
                animate(seq, ti, L.anim, px, log);
            }
            try { ti.name = String(L.name || a.name || 'mVFX'); } catch (e6) { }
            out.placed++; out.tracks.push(t);
            if (i === 0) { out.track = t; try { out.trackName = String(seq.videoTracks[t].name); } catch (e7) { out.trackName = ''; } }
        }
        if (!out.placed) throw U.err('BAD_INPUT', 'No layers', 'There was nothing to add.', 'Type some words first.');
        if (out.text.length && !out.text[0].words) out.note = 'Premiere didn’t take the words – type them in the Properties panel';
        else if (out.text.length && !out.text[0].colour) out.note = 'Premiere kept the template’s colour – change it in the Properties panel';
        return out;
    };

    /** The lowest "mVFX n" track with nothing between start and start + seconds (a new one on top when all are busy). */
    function freeOurTrack(seq, start, seconds, log, from) {
        for (var n = from || 1; n <= 12; n++) {
            var t = ourTrack(seq, n, log), tr = seq.videoTracks[t], busy = false;
            for (var k = 0; k < tr.clips.numItems && !busy; k++) { var c = tr.clips[k]; if (c.start.seconds < start + seconds - 0.001 && c.end.seconds > start + 0.001) busy = true; }
            if (!busy) return { t: t, n: n };
        }
        throw U.err('BAD_INPUT', 'Twelve mVFX tracks are busy at ' + start, 'There are already twelve titles on top of each other here.', 'Move the playhead, or remove some.');
    }
    /**
     * An animated title: the PNG frames the panel drew, imported as one clip (numbered stills at the sequence's frame
     * rate) and laid on a free mVFX track. a: {seqId, first (the first frame's path), fps, start, seconds, name, binPath,
     * blend?, alpha?, anim? (a moving overlay: its blend mode, strength and fade)}
     * -> {itemId, track, trackName, start, end, existing, log}
     */
    fn.mvfxClip = function (a) {
        var seq = U.needSeq(a.seqId), log = [];
        var items = fn.importFiles({ paths: [a.first], binPath: a.binPath || 'JMG Ultra Studio/mVFX', asNumberedStills: true });
        if (!items.length) throw U.err('HOST_SCRIPT', 'Frames not imported: ' + a.first, 'Premiere didn’t import the title’s frames.', 'Try again – or import the folder by hand (File › Import, tick Image Sequence).');
        var it = U.needItem(items[0].id);
        // numbered stills come in at Preferences › Media › Indeterminate Media Timebase: make them the sequence's rate
        try { if (a.fps) it.setOverrideFrameRate(Number(a.fps)); } catch (e) { log.push('frame rate: ' + e); }
        // drawn from a frame of this sequence: its colours are the sequence's own. Read as web colour (sRGB) they would be
        // converted once more, and a freeze would jump lighter than the shot it holds (seen in 27.0)
        if (a.shot) try { var ws = seq.getSettings().workingColorSpace; if (ws && it.setOverrideColorSpace && it.isValidOverrideColorSpace(ws)) it.setOverrideColorSpace(ws); else log.push('colour space left as it was'); } catch (e0) { log.push('colour space: ' + e0); }
        if (a.name && !items[0].existing) { try { it.name = String(a.name); } catch (e1) { } }
        var t = freeOurTrack(seq, a.start, a.seconds, log).t;
        var ti = placeStill(seq, t, it, a.start, a.seconds, log);
        dress(ti, a, log);
        if (a.anim) animate(seq, ti, a.anim, null, log);
        var tn = ''; try { tn = String(seq.videoTracks[t].name); } catch (e2) { }
        return { itemId: items[0].id, track: t, trackName: tn, start: ti.start.seconds, end: ti.end.seconds, existing: !!items[0].existing, log: log };
    };

    /** Hold the frame at a.at: exported as PNG and laid above the edit for a.seconds. a: {seqId, at, seconds, outBase, binPath} -> {itemId, track, start, end, path} */
    fn.mvfxFreeze = function (a) {
        var seq = U.needSeq(a.seqId), log = [];
        var file = fn.exportFrame({ seqId: a.seqId, seconds: a.at, outBase: a.outBase });
        var items = fn.importFiles({ paths: [file], binPath: a.binPath || 'JMG Ultra Studio/mVFX' });
        if (!items.length) throw U.err('HOST_SCRIPT', 'Frame not imported: ' + file, 'Premiere didn’t import the frame.', 'Try again.');
        var it = U.needItem(items[0].id), t = freeOurTrack(seq, a.at, a.seconds, log).t;
        var ti = placeStill(seq, t, it, a.at, a.seconds, log);
        try { ti.name = 'Freeze ' + U.framesToTC(U.secToFrames(a.at, seq), seq); } catch (e) { }
        return { itemId: items[0].id, track: t, start: ti.start.seconds, end: ti.end.seconds, path: file, log: log };
    };

    /**
     * A camera move: Motion › Scale and Position keyframed. a: {seqId, targets:[{kind, track, start, end}], keys:[{at (s from
     * the clip's start), scale, x, y (fractions of the frame)}], ease, onlyPicture (leave our own mVFX tracks alone), layer (on the punch-in layer, keeping the clip's own framing)}
     * -> {done, skipped:[{start, why}], log}
     */
    fn.mvfxMove = function (a) {
        var seq = U.needSeq(a.seqId), out = { done: 0, skipped: [], log: [] };
        for (var i = 0; i < a.targets.length; i++) {
            var g = a.targets[i];
            if (a.onlyPicture && isOurs(seq, g.track)) { out.skipped.push({ start: g.start, why: 'a title or overlay of ours' }); continue; }
            var ti = clipAt(seq, g.kind || 'video', g.track, g.start);
            if (!ti) { out.skipped.push({ start: g.start, why: 'not on the timeline any more' }); continue; }
            try {
                // on the punch-in layer (a Transform effect on top), so the clip's own Fit / Set to Frame Size is kept
                var L = a.layer && U.punchLayer ? U.punchLayer(seq, g.kind || 'video', g.track, ti, true) : null;
                if (a.layer && !L) out.log.push('no Transform effect: the move went on Motion');
                var m = L ? null : component(ti, /^Motion$/), sc = L ? L.scale : property(m, /^Scale$/), pos = L ? L.pos : property(m, /^Position$/);
                if (L) ti = L.ti;
                if (!sc || !pos) throw new Error('no Motion');
                var base = L ? U.punchLayerPos(L, 0, 0) : pos.getValue(), bx = base[0], by = base[1], ux = L ? U.punchLayerPos(L, 1, 1)[0] - bx : 1, uy = L ? U.punchLayerPos(L, 1, 1)[1] - by : 1;
                var scs = L ? L.scales : [sc], w;   // the layer's height and width together, or the picture stretches
                for (w = 0; w < scs.length; w++) if (scs[w].isTimeVarying()) { var ks = scs[w].getKeys() || []; for (var r = 0; r < ks.length; r++) scs[w].removeKey(ks[r]); }
                if (pos.isTimeVarying()) { var kp = pos.getKeys() || []; for (var r2 = 0; r2 < kp.length; r2++) pos.removeKey(kp[r2]); }
                for (w = 0; w < scs.length; w++) scs[w].setTimeVarying(true);
                pos.setTimeVarying(true);
                for (var k = 0; k < a.keys.length; k++) {
                    var key = a.keys[k], t = mediaTime(ti, ti.start.seconds + key.at);
                    for (w = 0; w < scs.length; w++) { scs[w].addKey(t); scs[w].setValueAtKey(t, Number(key.scale), true); }
                    pos.addKey(t); pos.setValueAtKey(t, [bx + Number(key.x || 0) * ux, by + Number(key.y || 0) * uy], true);   // Position is already a fraction of the frame
                    if (a.ease) { try { for (w = 0; w < scs.length; w++) scs[w].setInterpolationTypeAtKey(t, 5, true); pos.setInterpolationTypeAtKey(t, 5, true); } catch (e1) { } }
                }
                out.done++;
            } catch (e) { out.skipped.push({ start: g.start, why: String(e.message || e) }); }
        }
        return out;
    };

    /**
     * A look: a Lumetri Color effect on each clip with the look's settings (the .cube is saved for its Input LUT by hand).
     * a: {seqId, targets, look:{id, lut, lumetri:{Temperature: 28, …}, label}, onlyPicture} -> {done, skipped, set:[names], log}
     */
    fn.mvfxLook = function (a) {
        var seq = U.needSeq(a.seqId), q = U.openAndQE(seq), out = { done: 0, skipped: [], set: [], log: [] };
        var eff = null; try { eff = qe.project.getVideoEffectByName('Lumetri Color'); } catch (e) { }
        for (var i = 0; i < a.targets.length; i++) {
            var g = a.targets[i];
            if (a.onlyPicture && isOurs(seq, g.track)) { out.skipped.push({ start: g.start, why: 'a title or overlay of ours' }); continue; }
            var ti = clipAt(seq, g.kind || 'video', g.track, g.start);
            if (!ti) { out.skipped.push({ start: g.start, why: 'not on the timeline any more' }); continue; }
            try {
                var lum = component(ti, /^Lumetri/);
                if (!lum) {
                    if (!eff) throw new Error('No Lumetri Color effect');
                    var tr = q.getVideoTrackAt(g.track), half = 0.5 / U.seqFps(seq), it = null;
                    for (var j = 0; j < tr.numItems && !it; j++) { var x = tr.getItemAt(j); if (!x || x.type === 'Empty') continue; var s = null; try { s = x.start.secs; } catch (e1) { } if (s == null) { try { s = U.ticksToSec(x.start.ticks); } catch (e2) { } } if (s != null && Math.abs(Number(s) - g.start) <= half) it = x; }
                    if (!it) throw new Error('No QE item');
                    it.addVideoEffect(eff);
                    ti = clipAt(seq, g.kind || 'video', g.track, g.start); lum = component(ti, /^Lumetri/);
                }
                if (!lum) throw new Error('Lumetri not added');
                var want = a.look.lumetri || {}, setNames = [];
                for (var name in want) if (want.hasOwnProperty(name)) {
                    var re = new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'), p = property(lum, re);
                    if (p) { try { p.setValue(Number(want[name]), true); setNames.push(name); } catch (e3) { out.log.push(name + ': ' + e3); } } else out.log.push('no ' + name);
                }
                if (!setNames.length) { var names = []; try { for (var pp = 0; pp < lum.properties.numItems && pp < 60; pp++) names.push(lum.properties[pp].displayName); } catch (e4) { } throw new Error('Lumetri has none of the settings; it has: ' + names.join(', ')); }
                if (out.set.length < setNames.length) out.set = setNames;
                out.done++;
            } catch (e) { out.skipped.push({ start: g.start, why: String(e.message || e) }); }
        }
        if (!out.done && out.skipped.length) throw U.err('HOST_SCRIPT', out.skipped[0].why, 'Premiere didn’t take the look.', 'Add Lumetri Color by hand and load the .cube (' + a.look.lut + ') as its Input LUT.');
        return out;
    };

    function samePath(a, b) { return String(a || '').replace(/\\/g, '/').toLowerCase() === String(b || '').replace(/\\/g, '/').toLowerCase(); }
    /**
     * A picture dragged from the mVFX tab and dropped on the timeline (Premiere placed the file itself, where it was
     * dropped): found by its file, then given its length (when nothing follows it on the track), blend mode, strength,
     * fade and name, and its project item moved into our bin. a: {path, seconds?, blend?, alpha?, anim?, name?, binPath?}
     * -> {found: false} | {found: true, seqId, track, trackName, start, end, log}
     */
    fn.mvfxDropped = function (a) {
        var seq = U.project().activeSequence, log = [];
        if (!seq) return { found: false };
        var hit = null, track = -1, t, k, c, p;
        for (t = 0; t < seq.videoTracks.numTracks && !hit; t++) {
            for (k = 0; k < seq.videoTracks[t].clips.numItems; k++) {
                c = seq.videoTracks[t].clips[k]; p = '';
                try { p = c.projectItem ? c.projectItem.getMediaPath() : ''; } catch (e) { }
                if (samePath(p, a.path)) { hit = c; track = t; break; }
            }
        }
        if (!hit) return { found: false };
        var start = hit.start.seconds;
        if (a.seconds) {
            var want = start + Number(a.seconds), next = 1e12, tr = seq.videoTracks[track];
            for (k = 0; k < tr.clips.numItems; k++) { var s2 = tr.clips[k].start.seconds; if (s2 > start + 0.001 && s2 < next) next = s2; }
            if (want <= next + 0.001) setEnd(hit, want, log, 'length');
            else log.push('kept its length: another clip follows on the track');
        }
        dress(hit, a, log);
        if (a.anim) animate(seq, hit, a.anim, null, log);
        if (a.name) { try { hit.name = String(a.name); } catch (e2) { } }
        try { hit.projectItem.moveBin(U.ensureBin(a.binPath || 'JMG Ultra Studio/mVFX')); } catch (e3) { log.push('bin: ' + e3); }
        var tn = ''; try { tn = String(seq.videoTracks[track].name); } catch (e4) { }
        return { found: true, seqId: seq.sequenceID, track: track, trackName: tn, start: start, end: hit.end.seconds, log: log };
    };

    /** Resolve's Fusion templates – nothing to install for Premiere. a: {write:[{name, kind, body}]} -> {dir, written, restart} */
    U.mvfxText = { setText: setText, textProperties: textProperties, animate: animate, sourceTextProperty: sourceTextProperty, textJSON: textJSON, routeValue: routeValue, legacyJSON: legacyJSON, hexString: hexString, ROUTES: TEXT_ROUTES };
    fn.mvfxTemplates = function (a) { return { dir: '', written: [], restart: false, note: 'Premiere needs no templates: titles are made with Basic Title.' }; };
})(UStudio);
