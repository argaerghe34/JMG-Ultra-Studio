// jsx/tools/finish.jsx's Safe Zones guides against a small stand-in for Premiere's objects: placing a guide again only
// removes the guide clips (an editor's title on the Guides track stays, and the guide goes on a new track), and hiding
// guides on a track the editor also used disables just the guide clips, so the rest still exports (FI1, FI3).
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { test, ROOT } = require('./harness');

function premiere() {
  const coll = arr => new Proxy({}, { get: (o, p) => (p === 'numItems' ? arr.length : /^\d+$/.test(String(p)) ? arr[+p] : undefined) });
  const tracks = [];
  function track(name) {
    const clips = [];
    const tr = { name, _muted: false, _clips: clips, clips: coll(clips), isMuted: () => tr._muted, setMute(v) { tr._muted = !!v; },
      overwriteClip(it, at) { add(tr, it.name, at, it._out - it._in); } };
    return tr;
  }
  function add(tr, name, start, len) {
    const c = { name, disabled: false, start: { seconds: start }, end: { seconds: start + len }, remove() { tr._clips.splice(tr._clips.indexOf(c), 1); } };
    tr._clips.push(c); tr._clips.sort((a, b) => a.start.seconds - b.start.seconds); return c;
  }
  const seq = { end: 10, videoTracks: new Proxy({}, { get: (o, p) => (p === 'numTracks' ? tracks.length : /^\d+$/.test(String(p)) ? tracks[+p] : undefined) }), audioTracks: { numTracks: 1 } };
  tracks.push(track('Video 1')); add(tracks[0], 'Interview', 0, 10);
  const qe = { addTracks(n) { for (let i = 0; i < n; i++) tracks.push(track('Video ' + (tracks.length + 1))); }, getVideoTrackAt: i => ({ setName(n) { tracks[i].name = n; } }) };
  const guide = { name: 'Ultra Guide 9x16 TikTok 1920x1080.png', _in: 0, _out: 0, setInPoint(s) { this._in = s; }, setOutPoint(s) { this._out = s; }, clearInPoint() {}, clearOutPoint() {} };
  const U = { fn: {}, needSeq: () => seq, needItem: () => guide, ticksToSec: s => s, openAndQE: () => qe, err: (c, m) => new Error(c + ': ' + m) };
  const ctx = vm.createContext({ UStudio: U });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'jsx', 'tools', 'finish.jsx'), 'utf8'), ctx);
  return { fn: U.fn, tracks, add };
}

test('finish.jsx placeGuide: placed again, only the guide goes – an editor’s title on the Guides track stays and the guide takes a new track', () => {
  const P = premiere();
  assert.strictEqual(P.fn.placeGuide({ seqId: 's', itemId: 'g' }).track, 1);
  assert.strictEqual(P.tracks[1].name, 'Guides');
  assert.strictEqual(P.fn.placeGuide({ seqId: 's', itemId: 'g' }).track, 1, 'its own track is reused');
  assert.strictEqual(P.tracks[1]._clips.length, 1);
  P.add(P.tracks[1], 'End card', 10, 2);
  const r = P.fn.placeGuide({ seqId: 's', itemId: 'g' });
  assert.deepStrictEqual(P.tracks[1]._clips.map(c => c.name), ['End card'], 'the title is still there');
  assert.strictEqual(r.track, 2); assert.strictEqual(P.tracks[2]._clips.length, 1);
});

test('finish.jsx showGuides: a track of guides only is hidden whole; on a shared track only the guide clips are switched off', () => {
  const P = premiere();
  P.fn.placeGuide({ seqId: 's', itemId: 'g' });
  P.fn.showGuides({ seqId: 's', show: false });
  assert.strictEqual(P.tracks[1]._muted, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(P.fn.guideStatus({ seqId: 's' }))), [{ track: 1, count: 1, hidden: true, shared: false }]);
  P.fn.showGuides({ seqId: 's', show: true });
  P.add(P.tracks[1], 'End card', 10, 2);
  P.fn.showGuides({ seqId: 's', show: false });
  assert.strictEqual(P.tracks[1]._muted, false, 'the track still exports');
  assert.deepStrictEqual(P.tracks[1]._clips.map(c => [c.name, c.disabled]), [['Ultra Guide 9x16 TikTok 1920x1080.png', true], ['End card', false]]);
  assert.strictEqual(P.fn.guideStatus({ seqId: 's' })[0].hidden, true);
  P.fn.showGuides({ seqId: 's', show: true });
  assert.strictEqual(P.tracks[1]._clips[0].disabled, false);
  assert.strictEqual(P.fn.guideStatus({ seqId: 's' })[0].hidden, false);
});
