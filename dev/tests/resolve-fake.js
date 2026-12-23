// A small in-memory stand-in for DaVinci Resolve's scripting API (the JavaScript one a Workflow Integration plugin
// gets), so resolve/host/*.js can be unit-tested on any computer. It follows the documented behaviour in
// "Developer/Scripting/README.txt" (Resolve 20). What it can't prove – how real Resolve behaves – the e2e tests check.
//
//   const F = require('./resolve-fake').make();         // a project "Test" with one empty timeline-less Media Pool
//   F.addMedia('/m/I001.mp4', { fps: 25, frames: 2500 }) // a clip in the root bin (or { bin: 'Interviews' })
//   const host = require('../../resolve/host').connect({ api: F.resolve });
//   await host.run('listBins')                           // → { ok: true, data: [...] }
'use strict';
const fs = require('fs'), path = require('path');
// mVFX looks are copied into Resolve's LUT folder: in the tests, a temporary folder, never the real one
if (!process.env.JMG_RESOLVE_LUT_ROOT) process.env.JMG_RESOLVE_LUT_ROOT = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'us-lut-'));
/** Metadata fields the stand-in accepts (a subset of Resolve's Metadata panel). */
const METADATA_FIELDS = new Set(['Description', 'Comments', 'Keywords', 'People', 'Scene', 'Shot', 'Take', 'Good Take', 'Location', 'Date Recorded']);

/**
 * Like Resolve 21.1 (measured): an odd value sent to the API (undefined / null / NaN, as an argument or inside a dict or
 * list) can abort the whole app. The fake throws instead and remembers it in crashes, and dev/tests/run.js fails the
 * test even when the host code caught the throw (tryCall) – so such a value never goes unnoticed.
 */
const crashes = [];
function badValue(v, depth) {
  if (v === undefined || v === null || (typeof v === 'number' && !isFinite(v))) return true;
  if (typeof v !== 'object' || depth > 3 || Buffer.isBuffer(v)) return false;
  if (Array.isArray(v)) return v.some(x => badValue(x, depth + 1));
  if (Object.values(v).some(x => typeof x === 'function')) return false;   // an API object (clip, timeline…)
  return Object.values(v).some(x => badValue(x, depth + 1));
}
const describe = a => (a && typeof a === 'object' ? (Object.values(a).some(x => typeof x === 'function') ? '<object>' : '{' + Object.entries(a).map(([k, v]) => k + ':' + describe(v)).join(',') + '}') : String(a));

function make({ fps = 25, width = 1920, height = 1080, projectName = 'Test', legacy = false } = {}) {
  let nextId = 1;
  const uid = p => `${p}-${(nextId++).toString(16).padStart(6, '0')}`;
  const media = {}; // path -> {fps, frames, width, height, audioCh, type}
  const log = [];   // what was asked of "Resolve", for tests that check calls
  /**
   * Every API method (Capitalised) of o is checked when called: no bad values (badValue), not on a deleted object
   * ("Unable to find proxy object", as after DeleteClips / DeleteTimelines), and F.fail[name] = 'why' makes it throw
   * the way Resolve 21 reports errors. A test that replaces a method later is checked too.
   */
  function strict(o) {
    for (const k of Object.keys(o)) {
      if (typeof o[k] !== 'function' || !/^[A-Z]/.test(k)) continue;
      const wrap = fn => (typeof fn !== 'function' ? fn : (...args) => {
        if (o._dead) throw new Error(`${k}: Unable to find proxy object`);
        if (F.fail && F.fail[k]) throw new Error(`Execute: ${k}: Error response (errorStr:${F.fail[k]})`);
        if (args.some(x => badValue(x, 0))) { const c = `${k}(${args.map(describe).join(', ')})`; crashes.push(c); throw new Error('Resolve would abort: ' + c); }
        return fn(...args);
      });
      let w = wrap(o[k]);
      Object.defineProperty(o, k, { configurable: true, enumerable: true, get: () => w, set: v => { w = wrap(v); } });
    }
    return o;
  }

  function markerHost(o, ownerName) {
    o._markers = {};
    o.AddMarker = (frame, color, name, note, duration, customData) => {
      frame = Number(frame);
      if (o._markers[frame] != null) return false; // one marker per frame, like Resolve
      o._markers[frame] = { color, name, note, duration: Number(duration) || 1, customData: customData || '' };
      log.push(['AddMarker', ownerName(), frame]);
      return true;
    };
    // like Resolve 21.1: GetMarkers reports each marker one frame before where it is (AddMarker/DeleteMarkerAtFrame use the real frame)
    o.GetMarkers = () => { const r = {}; for (const [k, v] of Object.entries(o._markers)) r[Number(k) - 1] = JSON.parse(JSON.stringify(v)); return r; };
    o.DeleteMarkerAtFrame = f => { if (o._markers[Number(f)] == null) return false; delete o._markers[Number(f)]; return true; };
    o.DeleteMarkersByColor = c => { for (const k of Object.keys(o._markers)) if (c === 'All' || o._markers[k].color === c) delete o._markers[k]; return true; };
    o.GetMarkerByCustomData = cd => { const k = Object.keys(o._markers).find(k => o._markers[k].customData === cd); return k == null ? {} : { [k]: o._markers[k] }; };
    o.DeleteMarkerByCustomData = cd => { const k = Object.keys(o._markers).find(k => o._markers[k].customData === cd); if (k == null) return false; delete o._markers[k]; return true; };
    o.UpdateMarkerCustomData = (f, cd) => { if (!o._markers[f]) return false; o._markers[f].customData = cd; return true; };
    return o;
  }

  /* ---------- Media Pool ---------- */
  function folder(name) {
    const f = { _name: name, _clips: [], _subs: [], _id: uid('folder') };
    f.GetName = () => f._name;
    f.GetClipList = () => f._clips.slice();
    f.GetSubFolderList = () => f._subs.slice();
    f.GetUniqueId = () => f._id;
    f.GetIsFolderStale = () => false;
    return strict(f);
  }
  function clip(file, info, startFrame, endFrame) {
    const m = Object.assign({ fps, frames: 250, width, height, audioCh: 2, type: 'Video + Audio' }, info || {});
    const it = { _id: uid('clip'), _file: file, _color: '', _mark: {}, _m: m, _proxy: '' };
    it._name = m.name || path.basename(file);
    it._start = startFrame != null ? startFrame : 0;
    it._end = endFrame != null ? endFrame : m.frames - 1;
    it._props = () => {
      const isTl = /timeline/i.test(m.type), frames = isTl ? m.frames : it._end - it._start + 1;
      const p = { 'Clip Name': it._name, 'File Path': isTl ? '' : file, 'FPS': m.fps, 'Frames': String(frames), 'Type': m.type,
        'Resolution': /^audio$/i.test(m.type) ? '' : `${m.width}x${m.height}`, 'Audio Ch': String(m.audioCh), 'Start': String(it._start), 'End': String(it._end),
        'Proxy Media Path': it._proxy || '', 'Video Codec': /video|timeline/i.test(m.type) ? 'H.264' : '' };
      return p;
    };
    it.GetName = () => it._name;
    it.SetName = n => { it._name = n; return true; };
    // like Resolve 21.1: a subtitle file answers GetClipProperty() with Type "Subtitle" (measured in 21.1.2, its name
    // without “.srt”), but one named “….srt” once aborted the app when asked; asking it for one property isn't measured,
    // so the stand-in treats both as fatal
    it.GetClipProperty = k => { if (/^subtitle$/i.test(m.type) && (k || /\.srt$/i.test(it._name))) { crashes.push('GetClipProperty of subtitle ' + it._name); throw new Error('Resolve would abort: GetMediaFrameExtentsWithFrameRate'); } return k ? it._props()[k] : it._props(); };
    it.SetClipProperty = (k, v) => { if (k === 'Clip Name') { it._name = v; return true; } return false; };
    // metadata: Resolve's known fields only (an unknown one makes the whole dict fail, as in Resolve), and third-party
    // metadata (any key), both strings
    it._md = {}; it._tp = {};
    it.GetMetadata = k => (k == null ? Object.assign({}, it._md) : it._md[k] || '');
    it.SetMetadata = (md, v) => { const o = typeof md === 'string' ? { [md]: v } : md; if (Object.keys(o).some(k => !METADATA_FIELDS.has(k)) || Object.values(o).some(x => typeof x !== 'string')) return false; Object.assign(it._md, o); return true; };
    it.GetThirdPartyMetadata = k => (k == null ? Object.assign({}, it._tp) : it._tp[k] || '');
    it.SetThirdPartyMetadata = (md, v) => { const o = typeof md === 'string' ? { [md]: v } : md; if (Object.values(o).some(x => typeof x !== 'string')) return false; Object.assign(it._tp, o); return true; };
    // like the README: the clip's asset and metadata are replaced
    it.ReplaceClip = p => { if (!media[p] && !fs.existsSync(p)) return false; file = p; it._md = {}; it._tp = {}; return true; };
    it.GetUniqueId = () => it._id;
    it.GetMediaId = () => 'media-' + file;
    it.GetClipColor = () => it._color;
    it.SetClipColor = c => { it._color = c; return true; };
    it.ClearClipColor = () => { it._color = ''; return true; };
    it.GetMarkInOut = () => JSON.parse(JSON.stringify(it._mark));
    it.SetMarkInOut = (a, b, type = 'all') => { const v = { in: a, out: b }; if (type === 'all') it._mark = { video: v, audio: v }; else it._mark[type] = v; return true; };
    it.ClearMarkInOut = () => { it._mark = {}; return true; };
    it.LinkProxyMedia = p => { it._proxy = p; return true; };
    it.UnlinkProxyMedia = () => { it._proxy = ''; return true; };
    it.GetFlagList = () => [];
    markerHost(it, () => 'clip:' + it._name);
    return strict(it);
  }

  const root = folder('Master');
  let current = root;
  function findItemFolder(item) { let r = null; (function walk(f) { if (f._clips.includes(item)) r = f; f._subs.forEach(walk); })(root); return r; }

  /* ---------- timelines ---------- */
  const timelines = [];
  let currentTl = null;
  function timeline(name) {
    const tl = { _name: name, _id: uid('timeline'), _start: 86400, _v: [[]], _a: [[]], _vOn: [true], _aOn: [true], _vLock: [false], _aLock: [false], _vName: ['Video 1'], _aName: ['Audio 1'], _settings: {}, _playhead: 86400 };
    tl.GetName = () => tl._name;
    tl.SetName = n => { if (timelines.some(t => t !== tl && t._name === n)) return false; tl._name = n; return true; };
    tl.GetUniqueId = () => tl._id;
    tl.GetStartFrame = () => tl._start;
    tl.GetEndFrame = () => Math.max(tl._start, ...tl._v.concat(tl._a).flat().map(i => i._end));
    tl.GetStartTimecode = () => '01:00:00:00';
    tl.GetSetting = k => (k == null ? Object.assign({ timelineFrameRate: String(fps) }, tl._settings) : k in tl._settings ? tl._settings[k] : k === 'timelineFrameRate' ? String(fps) : k === 'timelineResolutionWidth' ? String(width) : k === 'timelineResolutionHeight' ? String(height) : '');
    tl.SetSetting = (k, v) => { tl._settings[k] = String(v); return true; };
    const arr = t => (t === 'video' ? tl._v : t === 'audio' ? tl._a : []);
    tl.GetTrackCount = t => arr(t).length;
    tl.AddTrack = (t) => { const a = arr(t); a.push([]); (t === 'video' ? tl._vOn : tl._aOn).push(true); (t === 'video' ? tl._vLock : tl._aLock).push(false); (t === 'video' ? tl._vName : tl._aName).push((t === 'video' ? 'Video ' : 'Audio ') + a.length); return true; };
    tl.DeleteTrack = (t, i) => { const a = arr(t); if (i < 1 || i > a.length) return false; a.splice(i - 1, 1); return true; };
    tl.GetItemListInTrack = (t, i) => (arr(t)[i - 1] || []).slice().sort((a, b) => a._start - b._start);
    tl.SetTrackEnable = (t, i, on) => { (t === 'video' ? tl._vOn : tl._aOn)[i - 1] = !!on; return true; };
    tl.GetIsTrackEnabled = (t, i) => (t === 'video' ? tl._vOn : tl._aOn)[i - 1] !== false;
    tl.SetTrackLock = (t, i, on) => { (t === 'video' ? tl._vLock : tl._aLock)[i - 1] = !!on; return true; };
    tl.GetIsTrackLocked = (t, i) => !!(t === 'video' ? tl._vLock : tl._aLock)[i - 1];
    tl.GetTrackName = (t, i) => (t === 'video' ? tl._vName : tl._aName)[i - 1] || '';
    tl.SetTrackName = (t, i, n) => { (t === 'video' ? tl._vName : tl._aName)[i - 1] = n; return true; };
    tl.DeleteClips = (items, ripple) => {
      if (currentTl && currentTl !== tl) return false;   // real Resolve refuses for a timeline that isn't open (21.2, 23 Dec 2026)
      for (const it of items) {
        const a = arr(it._type)[it._track - 1], i = a.indexOf(it); if (i < 0) continue;
        a.splice(i, 1); it._dead = true;
        if (ripple) { const len = it._end - it._start; for (const tr of tl._v.concat(tl._a)) for (const o of tr) if (o._start >= it._end) { o._start -= len; o._end -= len; } }
      }
      return true;
    };
    tl.GetCurrentTimecode = () => require('../../resolve/host/base').framesToTC(tl._playhead, fps, false);
    tl.SetCurrentTimecode = tc => { tl._playhead = require('../../resolve/host/base').tcToFrames(tc, fps); return true; };
    tl.GetCurrentVideoItem = () => tl._v.flat().find(i => !i._transition && i._start <= tl._playhead && i._end > tl._playhead) || null;
    tl.DuplicateTimeline = n => { const c = timeline(n || tl._name + ' copy'); for (const k of ['_v', '_a']) c[k] = tl[k].map(tr => tr.map(it => cloneItem(it, c))); c._settings = Object.assign({}, tl._settings); c._markers = JSON.parse(JSON.stringify(tl._markers)); timelines.push(c); return c; };
    tl.GetMediaPoolItem = () => tl._mpi;
    tl.GetMarkInOut = () => JSON.parse(JSON.stringify(tl._mark || {}));
    // marks are offsets from the timeline's first frame, the Out frame included (measured in Resolve 21.2: In 2 s / Out 6 s
    // at 25 fps are 50 and 149). Real Resolve takes frames past the end without a word and reads them back an hour late;
    // the stand-in refuses them, so a command that sends absolute frames (from 01:00:00:00) is caught
    tl.SetMarkInOut = (a, b) => {
      const last = tl.GetEndFrame() - tl._start - 1;
      if (!(a >= 0 && b >= a && b <= Math.max(0, last))) { log.push(['SetMarkInOut refused', a, b]); return false; }
      tl._mark = { video: { in: a, out: b }, audio: { in: a, out: b } }; return true;
    };
    tl.ClearMarkInOut = () => { tl._mark = {}; return true; };
    tl.InsertGeneratorIntoTimeline = () => null;
    // Fusion titles/generators from the Effects Library: laid at the playhead on the first video track with room, 5 s
    // long (as Resolve does), with a Fusion comp whose tools take SetInput/GetInput. Any name is "installed" here;
    // tl._inserted lists what was asked for.
    tl._inserted = [];
    const insertFusion = (kind) => (name) => {
      tl._inserted.push([kind, name]);
      if (!name || /no such/i.test(name)) return null;
      // like Resolve 21.2 (seen 15 Dec 2026): a ripple insert on the lowest unlocked video track – a clip under the
      // playhead is split (here: logged in tl._splits) and everything after it on that track moves along
      const at = tl._playhead, len = 5 * fps; let track = 1;
      while (track <= tl._v.length && tl._vLock[track - 1]) track++;
      while (tl._v.length < track) tl.AddTrack('video');
      for (const o of tl._v[track - 1] || []) {
        if (o._start < at && o._end > at) (tl._splits = tl._splits || []).push(o.GetName());
        else if (o._start >= at) { o._start += len; o._end += len; }
      }
      const ti = timelineItem(tl, 'video', track, clip('', { type: 'Fusion Title', name, frames: len }), 0, len, at);
      const tools = {};
      const comp = strict({ GetToolList: () => Object.assign({}, tools), FindTool: n => tools[n] || null, _add: (n, inputs) => { tools[n] = strict({ _inputs: Object.assign({}, inputs), GetInput: k => tools[n]._inputs[k], SetInput: (k, v) => { tools[n]._inputs[k] = v; return true; }, GetAttrs: () => ({ TOOLS_Name: n }) }); return tools[n]; } });
      ti._comp = comp; ti.GetFusionCompCount = () => 1; ti.GetFusionCompByIndex = i => (i === 1 ? comp : null); ti.GetFusionCompNameList = () => ['Composition 1'];
      // Resolve's own Text+ title: one TextPlus tool ("Template") holding the words; a title can be as long as you like
      if (name === 'Text+') comp._add('Template', { StyledText: 'Custom Title' });
      // like Resolve 21.2's JavaScript API (measured 19 Nov 2026), with F.luaOnly: Fusion tools come back without
      // GetInput/SetInput; the comp's Execute runs Lua (here: just the two scripts Ultra Studio sends) – only in the
      // open timeline – and then throws because its result can't be passed back
      if (F.luaOnly) {
        comp.GetToolList = () => Object.fromEntries(Object.keys(tools).map((k, i) => [String(i), {}]));
        comp.Execute = lua => {
          if (currentTl === tl) {
            const set = /SetInput\("StyledText", \[(=*)\[([\s\S]*?)\]\1\]\)/.exec(lua), get = /io\.open\(\[(=*)\[([\s\S]*?)\]\1\], "w"\)/.exec(lua);
            if (set && tools.Template) tools.Template._inputs.StyledText = set[2];
            const ren = /os\.rename\(\[(=*)\[([\s\S]*?)\]\1\], \[(=*)\[([\s\S]*?)\]\3\]\)/.exec(lua);
            // (Resolve runs the script a moment after Execute returns, in its own process; here at once)
            if (get) { fs.writeFileSync(get[2], tools.Template ? String(tools.Template._inputs.StyledText || '') : ''); if (ren) fs.renameSync(ren[2], ren[4]); }
          }
          throw new Error('Execute: Parse - Unknown object type detected for key:result (type:-1)');
        };
      }
      // like a title in Resolve: no Media Pool clip behind it (its name stays; GetMediaPoolItem throws, see timelineItem)
      ti._title = true; ti._name = name;
      tl._v[track - 1].push(ti);
      return ti;
    };
    tl.InsertFusionTitleIntoTimeline = insertFusion('title');
    tl.InsertFusionGeneratorIntoTimeline = insertFusion('generator');
    tl.InsertTitleIntoTimeline = name => (F.noPlainTitles ? null : insertFusion('plain title')(name));
    // Resolve 21.1.2: Timeline.MoveItems (here one item) – fails when the place is taken
    tl.MoveItems = (its, pos) => its.every(it => it.SetPosition(pos));
    tl.Export = (file) => { fs.writeFileSync(file, 'fake export of ' + tl._name); return true; };
    markerHost(tl, () => 'timeline:' + tl._name);
    // the timeline's own Media Pool entry
    tl._mpi = clip('', { type: 'Timeline', name, frames: 0 });
    tl._mpi._props = () => ({ 'Clip Name': tl._name, 'File Path': '', 'FPS': fps, 'Frames': String(tl.GetEndFrame() - tl._start), 'Type': 'Timeline', 'Resolution': `${width}x${height}`, 'Audio Ch': '2' });
    return strict(tl);
  }
  function timelineItem(tl, type, track, mpi, startFrame, endFrame, recordFrame) {
    const ti = { _id: uid('item'), _type: type, _track: track, _mpi: mpi, _srcStart: startFrame, _srcEnd: endFrame, _start: recordFrame, _end: recordFrame + (endFrame - startFrame) /* endFrame is exclusive here (measured in Resolve 21) */, _enabled: true, _color: '', _props: { ZoomX: 1, ZoomY: 1, Pan: 0, Tilt: 0, Opacity: 100 } };
    ti.GetName = () => (ti._name != null ? ti._name : mpi ? mpi._name : 'Item');
    // Resolve 20.2: a timeline item's own name
    ti.SetName = n => { if (F.fail.itemNames) return false; ti._name = String(n); return true; };
    ti.GetUniqueId = () => ti._id;
    ti.GetStart = () => ti._start;
    ti.GetEnd = () => ti._end;
    ti.GetDuration = () => ti._end - ti._start;
    // like Resolve 21.2.0.6 (measured 15 Dec): a title, a generator or a clip whose Media Pool clip was deleted is "not a
    // media" – GetMediaPoolItem, GetSourceStartFrame and GetSourceEndFrame throw rather than answer
    const noMedia = () => !mpi || !!ti._title || !!mpi._dead;
    const notMedia = k => { throw new Error(`Execute: ${k}: Error response (errorStr:Item is not a media)`); };
    ti.GetSourceStartFrame = () => (noMedia() ? notMedia('GetSourceStartFrame') : ti._srcStart);
    ti.GetSourceEndFrame = () => (noMedia() ? notMedia('GetSourceEndFrame') : ti._srcStart + (ti._end - ti._start));
    ti.GetLeftOffset = () => ti._srcStart;
    // a title or generator (no Media Pool clip – or one made by insertFusion, flagged _title) can be stretched far;
    // a Media Pool clip only as far as its media
    const isTitle = () => !!ti._title || !mpi;
    ti.GetRightOffset = () => (isTitle() ? 100000 - (ti._srcStart + ti._end - ti._start) : Math.max(0, ((mpi._m && mpi._m.frames) || 0) - (ti._srcStart + (ti._end - ti._start))));
    ti.GetMediaPoolItem = () => (noMedia() ? notMedia('GetMediaPoolItem') : mpi);
    ti.GetTrackTypeAndIndex = () => [ti._type, ti._track];
    ti.GetType = () => ti._type;
    // flags, and a grade (node count + effects) that CopyGrades / CopyAttributes copy
    ti._flags = []; ti._nodes = 1; ti._fx = 0;
    ti.GetFlagList = () => ti._flags.slice();
    ti.AddFlag = c => { ti._flags.push(c); return true; };
    ti.ClearFlags = c => { ti._flags = c === 'All' ? [] : ti._flags.filter(x => x !== c); return true; };
    ti.GetNodeGraph = () => ({ GetNumNodes: () => ti._nodes, GetLUT: n => ti._luts[n] || '' });
    ti.GetFusionCompCount = () => 0;
    ti.GetEffects = () => new Array(ti._fx).fill({});
    ti.CopyGrades = targets => { if (F.fail.CopyGradesQuietly) return false; for (const x of targets) { x._nodes = ti._nodes; x._luts = Object.assign({}, ti._luts); } log.push(['CopyGrades', targets.length]); return true; };
    // Resolve 21.1.2+: Paste Attributes (Edit and Cut pages only)
    ti.CopyAttributes = (targets, opts) => {
      if (F.noCopyAttributes || !/^(edit|cut)$/.test(F.page)) return false;
      for (const x of targets) { if (opts.allVideoAttributes) { x._nodes = ti._nodes; x._fx = ti._fx; x._luts = Object.assign({}, ti._luts); Object.assign(x._props, ti._props); } if (opts.allAudioAttributes) x._audio = ti._audio; }
      log.push(['CopyAttributes', targets.length, Object.keys(opts).join(',')]); return true;
    };
    // Resolve 21.1.2+: its position and edit points (refused when the place is taken, like Timeline.MoveItems);
    // F.noMoves / F.noTrims refuse them, make({legacy: true}) is a Resolve without them
    const room = (track, s, e) => !((ti._type === 'video' ? tl._v : tl._a)[track - 1] || []).some(o => o !== ti && !o._transition && o._start < e && o._end > s);
    if (!legacy) {
      // Resolve 21.1+: a transition at one end of the clip, which then shows among the track's items (see transitionItem)
      ti.AddTransition = o => {
        if (!['type', 'category', 'position', 'alignment'].every(k => typeof o[k] === 'string')) throw new Error('Execute: AddTransition: Error response (errorStr:type, category, position and alignment must be strings) (errorCode:2)');
        const len = Math.max(1, Math.round(Number(o.duration) || fps)), half = Math.floor(len / 2);
        const at = o.position === 'start' ? (o.alignment === 'center' ? ti._start - half : ti._start) : (o.alignment === 'center' ? ti._end - half : ti._end - len);
        const tr = transitionItem(tl, ti._type, ti._track, o.type, at, len);
        (ti._type === 'video' ? tl._v : tl._a)[ti._track - 1].push(tr);
        return tr;
      };
      // Resolve 21.1+: the clip's volume in dB (measured in 21.2: read 0, set 3, read 3)
      if (type === 'audio') Object.assign(ti._props, { AudioVolume: 0, AudioVolumeEnabled: true });
      ti.GetPosition = () => ({ trackType: ti._type, trackIndex: ti._track, startFrame: ti._start });
      ti.SetPosition = (pos) => {
        if (F.noMoves || F.fail.SetPositionQuietly) return false;
        const track = pos.trackIndex || ti._track, start = pos.startFrame != null ? Math.round(pos.startFrame) : ti._start, len = ti._end - ti._start;
        const a = ti._type === 'video' ? tl._v : tl._a;
        if (!a[track - 1] || !room(track, start, start + len)) return false;
        a[ti._track - 1].splice(a[ti._track - 1].indexOf(ti), 1); a[track - 1].push(ti);
        ti._track = track; ti._start = start; ti._end = start + len; log.push(['SetPosition', ti.GetName()]); return true;
      };
      ti.SetLeftOffset = x => { if (F.noTrims) return false; const d = x - ti.GetLeftOffset(); if (x < 0 || ti._start + d >= ti._end || (d < 0 && !room(ti._track, ti._start + d, ti._start))) return false; ti._start += d; ti._srcStart += d; return true; };
      ti.SetRightOffset = x => {
        if (F.noTrims || F.fail.SetRightOffsetQuietly) return false;
        const end = ti._end - (x - ti.GetRightOffset());
        if (x < 0 || end <= ti._start || (end > ti._end && !room(ti._track, ti._end, end))) return false;
        ti._end = end; return true;
      };
    }
    ti.SetClipEnabled = on => { ti._enabled = !!on; return true; };
    ti.GetClipEnabled = () => ti._enabled;
    ti.GetClipColor = () => ti._color;
    ti.SetClipColor = c => { ti._color = c; return true; };
    ti.ClearClipColor = () => { ti._color = ''; return true; };
    ti.GetProperty = k => (k ? ti._props[k] : Object.assign({}, ti._props));
    ti.SetProperty = (k, v) => { if (typeof k === 'object') { Object.assign(ti._props, k); return true; } ti._props[k] = v; return true; };
    ti.GetLinkedItems = () => tl._v.concat(tl._a).flat().filter(o => o !== ti && o._mpi === mpi && o._start === ti._start);
    ti.SmartReframe = () => true;
    ti._luts = {}; ti.SetLUT = (node, file) => { if (!(node >= 1) || !fs.existsSync(file)) return false; ti._luts[node] = file; return true; }; ti.GetLUT = node => ti._luts[node] || '';
    markerHost(ti, () => 'item:' + ti.GetName());
    return strict(ti);
  }
  /**
   * A transition as Resolve 21.1+ lists it among a track's items (measured in 21.2: two Cross Dissolves on V1 made 5
   * items): GetType 'transition', and like a title it is "not a media" – its Media Pool clip and source frames throw.
   */
  function transitionItem(tl, type, track, name, start, len) {
    const notMedia = k => () => { throw new Error(`Execute: ${k}: Error response (errorStr:Item is not a media)`); };
    const tr = { _id: uid('transition'), _transition: true, _type: type, _track: track, _name: String(name || 'Cross Dissolve'), _start: Math.round(start), _end: Math.round(start) + Math.max(1, Math.round(len)), _props: {} };
    tr.GetName = () => tr._name;
    tr.GetUniqueId = () => tr._id;
    tr.GetType = () => 'transition';
    tr.GetStart = () => tr._start;
    tr.GetEnd = () => tr._end;
    tr.GetDuration = () => tr._end - tr._start;
    tr.GetTrackTypeAndIndex = () => [tr._type, tr._track];
    tr.GetMediaPoolItem = notMedia('GetMediaPoolItem');
    tr.GetSourceStartFrame = notMedia('GetSourceStartFrame');
    tr.GetSourceEndFrame = notMedia('GetSourceEndFrame');
    tr.GetLeftOffset = () => 0;
    tr.GetRightOffset = () => 0;
    tr.GetClipEnabled = () => true;
    tr.GetClipColor = () => '';
    tr.GetProperty = k => (k ? undefined : {});
    // what a command does to a transition as if it were a clip is logged, so a test can say it never happens
    for (const k of ['SetClipEnabled', 'SetClipColor', 'SetProperty', 'SetName', 'AddMarker', 'SetPosition']) tr[k] = () => { log.push(['transition touched', k, tr._name]); return false; };
    return strict(tr);
  }
  function cloneItem(it, tl) { if (it._transition) return transitionItem(tl, it._type, it._track, it._name, it._start, it._end - it._start); const c = timelineItem(tl, it._type, it._track, it._mpi, it._srcStart, it._srcEnd, it._start); c._end = it._end; c._enabled = it._enabled; c._color = it._color; c._name = it._name; c._flags = it._flags.slice(); c._nodes = it._nodes; c._fx = it._fx; return c; }
  function place(tl, info, type, track, at) {
    const a = type === 'video' ? tl._v : tl._a;
    while (a.length < track) tl.AddTrack(type);
    const ti = timelineItem(tl, type, track, info.mediaPoolItem, info.startFrame, info.endFrame, at);
    // like Resolve 21 (measured): a still is always laid for the still length (5 s) – F.stillFrames turns this on
    if (F.stillFrames && /still/i.test(info.mediaPoolItem._m.type)) { ti._srcEnd = ti._srcStart + F.stillFrames; ti._end = ti._start + F.stillFrames; }
    // like Resolve 21 (measured): landing on an item, the new one keeps its end and starts where the space begins
    for (const o of a[track - 1]) if (o._start < ti._start && o._end > ti._start) { ti._srcStart += o._end - ti._start; ti._start = o._end; }
    if (ti._end <= ti._start) return null;
    // whatever it then covers is overwritten
    a[track - 1] = a[track - 1].filter(o => o._end <= ti._start || o._start >= ti._end);
    a[track - 1].push(ti);
    return ti;
  }

  /* ---------- project ---------- */
  const settings = { timelineFrameRate: String(fps), timelineResolutionWidth: String(width), timelineResolutionHeight: String(height) };
  const renderJobs = [];
  let renderSettings = {}, renderFormat = { format: 'mp4', codec: 'H264' }, renderMode = 1;
  const pool = {
    GetRootFolder: () => root,
    AddSubFolder: (parent, name) => { if (parent._subs.some(f => f._name === name)) return null; const f = folder(name); parent._subs.push(f); return f; },
    GetCurrentFolder: () => current,
    SetCurrentFolder: f => { current = f; return true; },
    CreateEmptyTimeline: name => { if (/[:/\\?*<>|]/.test(name)) throw new Error('Execute: CreateEmptyTimeline: Error response (errorStr:Unable to create a timeline)'); if (timelines.some(t => t._name === name)) return null; const tl = timeline(name); timelines.push(tl); current._clips.push(tl._mpi); currentTl = tl; return tl; },
    CreateTimelineFromClips: (name, clips) => { const tl = pool.CreateEmptyTimeline(name); if (!tl) return null; pool.AppendToTimeline(clips); return tl; },
    AppendToTimeline: (clips) => {
      const tl = currentTl; if (!tl) return [];
      const out = [];
      for (const c0 of [].concat(clips)) {
        const c = c0 && c0.mediaPoolItem ? c0 : { mediaPoolItem: c0, startFrame: c0._start, endFrame: c0._end + 1 };
        // like Resolve 21.1.2: laying a subtitle file by script aborts the app (28 Oct 2026, overnight prep)
        if (/^subtitle$/i.test(c.mediaPoolItem._m.type)) { crashes.push('AppendToTimeline of subtitle ' + c.mediaPoolItem._name); throw new Error('Resolve would abort: GetMediaFrameExtentsWithFrameRate'); }
        const m = c.mediaPoolItem._m, hasV = /video|still|timeline|multicam/i.test(m.type), hasA = /audio/i.test(m.type) || m.audioCh > 0;
        const track = c.trackIndex || 1;
        const end = Math.max(tl._start, ...((c.mediaType === 2 ? tl._a : tl._v)[track - 1] || []).map(i => i._end));
        const at = c.recordFrame != null ? Math.round(c.recordFrame) : end;
        if (hasV && c.mediaType !== 2) out.push(place(tl, c, 'video', track, at));
        if (hasA && c.mediaType !== 1 && !/still/i.test(m.type)) out.push(place(tl, c, 'audio', track, at));
      }
      log.push(['AppendToTimeline', out.length]);
      return out.filter(Boolean);
    },
    ImportMedia: (items) => [].concat(items).map(p => { const file = typeof p === 'string' ? p : p.FilePath; if (!media[file] && !fs.existsSync(file)) return null; const it = clip(file, media[file]); current._clips.push(it); return it; }).filter(Boolean),
    MoveClips: (items, target) => { for (const it of items) { const f = findItemFolder(it); if (f) f._clips.splice(f._clips.indexOf(it), 1); target._clips.push(it); } return true; },
    DeleteClips: (items) => { for (const it of items) { const f = findItemFolder(it); if (f) f._clips.splice(f._clips.indexOf(it), 1); it._dead = true; } return true; },
    DeleteTimelines: (tls) => { for (const t of tls) { t._dead = true; const i = timelines.indexOf(t); if (i >= 0) timelines.splice(i, 1); const f = findItemFolder(t._mpi); if (f) f._clips.splice(f._clips.indexOf(t._mpi), 1); if (currentTl === t) currentTl = timelines[0] || null; } return true; },
    DeleteFolders: (fs2) => { (function walk(f) { f._subs = f._subs.filter(s => !fs2.includes(s)); f._subs.forEach(walk); })(root); return true; },
    GetSelectedClips: () => F.selected.slice(),
    SetSelectedClip: it => { F.selected = [it]; return true; },
    ImportTimelineFromFile: () => null,
    GetUniqueId: () => 'pool-1'
  };
  strict(pool);
  const project = {
    GetName: () => projectName,
    GetUniqueId: () => 'project-1',
    GetMediaPool: () => pool,
    GetTimelineCount: () => timelines.length,
    GetTimelineByIndex: i => timelines[i - 1] || null,
    GetCurrentTimeline: () => currentTl,
    SetCurrentTimeline: tl => { if (!timelines.includes(tl)) return false; currentTl = tl; log.push(['SetCurrentTimeline', tl._name]); return true; },
    GetSetting: k => (k == null ? Object.assign({}, settings) : settings[k] || ''),
    SetSetting: (k, v) => { settings[k] = String(v); return true; },
    GetRenderFormats: () => ({ MP4: 'mp4', QuickTime: 'mov', Wave: 'wav', 'Audio Only': 'wav' }),
    GetRenderCodecs: f => (f === 'wav' ? { 'Linear PCM': 'LinearPCM' } : { 'H.264': 'H264', 'H.265': 'H265', 'Apple ProRes 422 HQ': 'ProRes422HQ' }),
    GetCurrentRenderFormatAndCodec: () => Object.assign({}, renderFormat),
    SetCurrentRenderFormatAndCodec: (format, codec) => {
      const f = Object.values(project.GetRenderFormats()), c = Object.values(project.GetRenderCodecs(format));
      if (!f.includes(format) || !c.includes(codec)) throw new Error('Execute: SetCurrentRenderFormatAndCodec: Error response (errorStr:Unknown render codec/format combination)');
      renderFormat = { format, codec }; return true;
    },
    GetCurrentRenderMode: () => renderMode,
    // like Resolve 21.1.2: choosing the render mode puts the output size back to the timeline's
    SetCurrentRenderMode: m => { renderMode = m; delete renderSettings.FormatWidth; delete renderSettings.FormatHeight; return true; },
    GetRenderPresetList: () => ['H.264 Master', 'YouTube - 1080p', 'Vimeo - 1080p', 'ProRes 422 HQ', 'Audio Only'],
    LoadRenderPreset: n => project.GetRenderPresetList().includes(n),
    SetRenderSettings: s => { renderSettings = Object.assign({}, renderSettings, s); return true; },
    GetRenderSettings: () => Object.assign({}, renderSettings),
    AddRenderJob: () => { const id = uid('job'); renderJobs.push({ JobId: id, settings: Object.assign({}, renderSettings), format: Object.assign({}, renderFormat), timeline: currentTl && currentTl._name, status: 'Ready' }); return id; },
    DeleteRenderJob: id => { const i = renderJobs.findIndex(j => j.JobId === id); if (i < 0) return false; renderJobs.splice(i, 1); return true; },
    DeleteAllRenderJobs: () => { renderJobs.length = 0; return true; },
    GetRenderJobList: () => renderJobs.map(j => ({ JobId: j.JobId, TargetDir: j.settings.TargetDir, OutputFilename: (j.settings.CustomName || j.timeline) + '.' + j.format.format, TimelineName: j.timeline, MarkIn: j.settings.MarkIn, MarkOut: j.settings.MarkOut })),
    // rendering writes each job's file at once ("Complete"), unless F.renderFails is set
    StartRendering: (...ids) => {
      const want = ids.flat().filter(x => typeof x === 'string');
      for (const j of renderJobs) if (!want.length || want.includes(j.JobId)) {
        if (F.renderFails) { j.status = 'Failed'; continue; }
        const file = path.join(j.settings.TargetDir || '/tmp', (j.settings.CustomName || j.timeline) + '.' + j.format.format);
        try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, F.renderContent ? F.renderContent(j) : 'fake render'); } catch (e) { j.status = 'Failed'; continue; }
        j.status = 'Complete'; j.file = file;
      }
      return true;
    },
    StopRendering: () => {},
    IsRenderingInProgress: () => false,
    GetRenderJobStatus: id => { const j = renderJobs.find(x => x.JobId === id); return j ? { JobStatus: j.status, CompletionPercentage: j.status === 'Complete' ? 100 : 0, Error: j.status === 'Failed' ? 'fake failure' : '' } : {}; },
    ExportCurrentFrameAsStill: file => { try { fs.writeFileSync(file, Buffer.from('89504e470d0a1a0a', 'hex')); return true; } catch (e) { return false; } },
    RefreshLUTList: () => true
  };
  strict(project);
  let saved = 0;
  const pm = {
    GetCurrentProject: () => (F.noProject ? null : project),
    SaveProject: () => { saved++; return true; },
    GetCurrentDatabase: () => ({ DbType: 'Disk', DbName: 'Local Database' }),
    GetCurrentFolder: () => ''
  };
  strict(pm);
  const storage = {
    GetMountedVolumeList: () => ['/'],
    AddItemListToMediaPool: (...items) => items.flat().map(x => {
      if (typeof x === 'string') { const it = clip(x, media[x]); current._clips.push(it); return it; }
      const it = clip(x.media, media[x.media], x.startFrame, x.endFrame); current._clips.push(it); return it;
    })
  };
  strict(storage);
  let page = 'edit';
  const resolve = {
    _settleMs: 0,   // renders here end at once and need no moment afterwards (resolve/host/render.js; its own test gives one)
    GetProjectManager: () => pm,
    GetMediaStorage: () => storage,
    GetProductName: () => 'DaVinci Resolve Studio',
    // the default stand-in has Resolve 21.2's calls (AddTransition, AudioVolume, SetPosition, trims, MoveItems,
    // CopyAttributes); make({legacy: true}) is a Resolve 20.3 without them
    GetVersion: () => (legacy ? [20, 3, 1, 0, ''] : [21, 2, 0, 6, '']),
    GetVersionString: () => (legacy ? '20.3.1' : '21.2.0.6'),
    GetCurrentPage: () => page,
    OpenPage: p => { page = p; return true; }
  };
  strict(resolve);

  const F = {
    resolve, project, pool, root, timelines, log, media, selected: [],
    get saved() { return saved; }, get page() { return page; }, get currentTimeline() { return currentTl; }, get renderJobs() { return renderJobs; },
    renderFails: false, renderContent: null, noProject: false, fail: {}, crashes,
    /** Register a media file (it needn't exist on disk) and import it: F.addMedia('/m/a.mp4', {fps, frames, type, bin}) */
    addMedia(file, info = {}) {
      media[file] = Object.assign({ fps, frames: 250, width, height, audioCh: 2, type: 'Video + Audio' }, info);
      const keep = current; current = info.bin ? F.bin(info.bin) : root;
      const [it] = pool.ImportMedia([file]); current = keep; return it;
    },
    bin(p) { let f = root; for (const n of p.split('/')) f = f._subs.find(s => s._name === n) || pool.AddSubFolder(f, n); return f; },
    /** A timeline made from clips laid end to end: F.addTimeline('Cut', [{item, in, out, track?, at?}]) with frames */
    /** A title / generator (no Media Pool clip) on a timeline: F.addTitle(tl, {track, at, len, name}) in frames */
    addTitle(tl, { track = 2, at = 0, len = 125, name = 'Title' } = {}) {
      while (tl._v.length < track) tl.AddTrack('video');
      const ti = timelineItem(tl, 'video', track, null, 0, len, tl._start + at); ti._name = name; ti._title = true; tl._v[track - 1].push(ti); return ti;
    },
    /** A transition among a track's items (Resolve 21.1+): F.addTransition(tl, {type, track, at, len, name}) in frames from the start */
    addTransition(tl, { type = 'video', track = 1, at = 0, len = 25, name = 'Cross Dissolve' } = {}) {
      const a = type === 'video' ? tl._v : tl._a;
      while (a.length < track) tl.AddTrack(type);
      const tr = transitionItem(tl, type, track, name, tl._start + at, len); a[track - 1].push(tr); return tr;
    },
    addTimeline(name, parts = []) {
      const tl = pool.CreateEmptyTimeline(name);
      for (const p of parts) pool.AppendToTimeline([Object.assign({ mediaPoolItem: p.item, startFrame: p.in, endFrame: p.out, trackIndex: p.track || 1 }, p.at != null ? { recordFrame: tl._start + p.at } : {}, p.mediaType ? { mediaType: p.mediaType } : {})]);
      return tl;
    }
  };
  return F;
}

module.exports = { make, crashes };
