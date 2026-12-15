// A small stand-in for Premiere's ExtendScript objects, to run jsx/host.jsx and jsx/tools/*.jsx commands in Node.
// It runs them as ExtendScript would: in their own engine (a vm context) where the ES5 helpers ExtendScript (ES3)
// doesn't have – Array forEach/map/filter/indexOf/…, String trim, Object.keys, Array.isArray, Function bind – are
// removed, so a command that uses one fails here as it would in Premiere.
// Usage: const P = require('./premiere-fake').makePremiere(['jsx/tools/tidy.jsx']);
//        const shoot = P.bin('Shoot'); const a = P.clip('A.mp4', { dur: 10 }, shoot);
//        const s = P.sequence('Cut'); P.place(s.audioTracks[0], a, 0, 0, 5);
//        const r = P.call('tidyMove', { ids: [a.nodeId], binPath: 'Done' });   // {ok, data} or {ok:false, error}
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const TICKS = 254016000000;
const ES5_ONLY = [
  'Array.prototype.forEach', 'Array.prototype.map', 'Array.prototype.filter', 'Array.prototype.reduce', 'Array.prototype.reduceRight',
  'Array.prototype.some', 'Array.prototype.every', 'Array.prototype.indexOf', 'Array.prototype.lastIndexOf', 'Array.prototype.find',
  'Array.prototype.findIndex', 'Array.prototype.includes', 'Array.prototype.fill', 'Array.isArray', 'Array.from', 'Array.of',
  'String.prototype.trim', 'String.prototype.trimStart', 'String.prototype.trimEnd', 'String.prototype.includes',
  'String.prototype.startsWith', 'String.prototype.endsWith', 'String.prototype.repeat', 'String.prototype.padStart',
  'Object.keys', 'Object.values', 'Object.entries', 'Object.assign', 'Object.create', 'Function.prototype.bind'
];

function makePremiere(files = []) {
  const ctx = vm.createContext({ $: { os: 'Macintosh' } });
  vm.runInContext(ES5_ONLY.map(p => `delete ${p};`).join('\n') + '\nfunction Time() { this.seconds = 0; }', ctx);
  // lists handed to the commands are made in their engine, so they lack the ES5 helpers too
  const list = items => { const a = vm.runInContext('[]', ctx); for (const x of items || []) a.push(x); return a; };
  const coll = (arr, key = 'numItems') => new Proxy({}, { get: (o, p) => (p === key ? arr.length : /^\d+$/.test(String(p)) ? arr[+p] : undefined) });
  const time = s => { const t = vm.runInContext('new Time()', ctx); t.seconds = s; t.ticks = String(Math.round(s * TICKS)); return t; };
  let nextId = 1;
  const all = [];

  /* ---------- project items ---------- */
  function item(name, o = {}) {
    const kids = [];
    const it = {
      nodeId: 'n' + (nextId++), name, type: o.type || 1, children: coll(kids), _kids: kids, _parent: null, _path: o.path || '', dur: o.dur || 0,
      _offline: !!o.offline, _seq: null,
      get treePath() { const parts = []; for (let p = it; p; p = p._parent) parts.unshift(p.name); return '\\P.prproj\\' + parts.slice(1).join('\\'); },
      getMediaPath: () => it._path, isSequence: () => !!it._seq, isOffline: () => it._offline, isMulticamClip: () => !!o.multicam, isMergedClip: () => !!o.merged,
      getColorLabel: () => 0,
      getProjectColumnsMetadata: () => JSON.stringify([['MediaDuration', String(Math.round(it.dur * TICKS))], ['MediaTimebase', '25.00 fps'],
        ['VideoInfo', o.video === false ? '' : '1920 x 1080 (1.0)'], ['AudioInfo', '48000 Hz - Stereo'], ['SubclipStart', ''], ['SubclipEnd', '']]
        .map(([c, v]) => ({ ColumnID: 'Column.Intrinsic.' + c, ColumnValue: v }))),
      createBin(n) { const b = item(n, { type: 2 }); put(b, it); return b; },
      moveBin(bin) { put(it, bin); }
    };
    all.push(it);
    return it;
  }
  function put(it, bin) { if (it._parent) it._parent._kids.splice(it._parent._kids.indexOf(it), 1); it._parent = bin; bin._kids.push(it); }
  const root = item('root', { type: 3 });
  const bin = (name, parent = root) => { const b = item(name, { type: 2 }); put(b, parent); return b; };
  const clip = (name, o = {}, parent = root) => { const it = item(name, Object.assign({ path: '/media/' + name }, o)); put(it, parent); return it; };

  /* ---------- sequences, tracks, clips on them ---------- */
  const seqs = [];
  function level(value) {
    const keys = [];   // [{t (seconds), v}]
    const at = t => keys.find(k => Math.abs(k.t - t.seconds) < 1e-9);
    return { displayName: 'Level', _value: value, _keyed: false, _keys: keys,
      isTimeVarying() { return this._keyed; }, setTimeVarying(on) { this._keyed = !!on; if (!on) keys.length = 0; },
      getValue() { return this._value; }, setValue(v) { this._value = v; },
      getKeys() { return list(keys.map(k => time(k.t))); }, addKey(t) { if (!at(t)) keys.push({ t: t.seconds, v: this._value }); keys.sort((a, b) => a.t - b.t); },
      getValueAtKey(t) { const k = at(t); return k ? k.v : undefined; }, setValueAtKey(t, v) { const k = at(t); if (!k) throw new Error('no key at ' + t.seconds); k.v = v; } };
  }
  function place(track, it, at, inS, outS, o = {}) {
    const lvl = level(o.level != null ? o.level : 0.1778279410038923);   // Premiere's 0 dB
    const comps = o.noVolume ? [] : [{ displayName: 'Volume', properties: coll([{ displayName: 'Bypass' }, lvl]) }];
    const c = { name: it ? it.name : 'Graphic', projectItem: it, start: time(at), end: time(at + outS - inS), inPoint: time(inS), outPoint: time(outS),
      components: coll(comps), _level: lvl, getSpeed: () => o.speed || 1 };
    track._clips.push(c);
    track._clips.sort((a, b) => a.start.seconds - b.start.seconds);
    return c;
  }
  function track(o = {}) {
    const clips = [];
    return { clips: coll(clips), _clips: clips, _muted: !!o.muted, _locked: !!o.locked, isMuted() { return this._muted; }, isLocked() { return this._locked; } };
  }
  function sequence(name, parent = root) {
    const v = [track(), track()], a = [track(), track()];
    const seq = { sequenceID: 's' + (nextId++), name, timebase: String(TICKS / 25), videoDisplayFormat: 101, _v: v, _a: a,
      videoTracks: coll(v, 'numTracks'), audioTracks: coll(a, 'numTracks'), markers: { numMarkers: 0, getFirstMarker: () => null, getNextMarker: () => null } };
    seq.projectItem = item(name); seq.projectItem._seq = seq; put(seq.projectItem, parent);
    seqs.push(seq);
    return seq;
  }
  let active = null;
  const project = { rootItem: root, name: 'P.prproj', path: '/p/P.prproj',
    get sequences() { return coll(seqs, 'numSequences'); }, get activeSequence() { return active; },
    openSequence(id) { active = seqs.find(s => s.sequenceID === id) || null; return !!active; } };
  ctx.app = { project, path: '/Applications/Premiere/', version: '26.0', enableQE() {} };
  ctx.qe = { project: { getActiveSequence: () => ({ addTracks() {} }) } };
  for (const f of ['jsx/host.jsx'].concat(files)) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  /** Runs a command the way the panel does (UStudio.run with JSON in and out) -> {ok, data} or {ok:false, error}. */
  const call = (name, a) => JSON.parse(ctx.UStudio.run(name, JSON.stringify(a || {})));
  return { ctx, root, project, bin, clip, sequence, place, track, call, seqs, all, TICKS };
}

module.exports = { makePremiere, ES5_ONLY, TICKS };
