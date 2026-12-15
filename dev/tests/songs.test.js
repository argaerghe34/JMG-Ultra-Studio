const assert = require('assert');
const { load, test } = require('./harness');
const US = load(['js/tools/11-audio-kit.js', 'js/tools/12-songs.js']);
const S = US.songSplitter;

test('song layers: songs numbered 1, 2, 3 (with their title once named), talk and applause too, quiet left out, colour by kind', () => {
  const res = { segments: [
    { type: 'talk', start: 0, end: 10, name: 'Talk' }, { type: 'song', start: 10, end: 200, name: 'Song 1' },
    { type: 'applause', start: 200, end: 210, name: 'Applause' }, { type: 'silence', start: 210, end: 220, name: 'Quiet' },
    { type: 'song', start: 220, end: 400, name: 'Hallelujah', named: true }, { type: 'song', start: 400, end: 600, name: 'Song 3' }
  ] };
  const L = S.layerSections(res, 5);
  assert.deepStrictEqual(L.map(x => [x.name, x.start, x.end, x.label]), [
    ['Talk', 5, 15, S.LAYER_LABEL.talk], ['1', 15, 205, S.LAYER_LABEL.song], ['Applause', 205, 215, S.LAYER_LABEL.applause],
    ['2 Hallelujah', 225, 405, S.LAYER_LABEL.song], ['3', 405, 605, S.LAYER_LABEL.song]]);
  assert.strictEqual(new Set(Object.values(S.LAYER_LABEL)).size, 3, 'three different colours');
});

test('song layers: where they went last time is passed as prev, so only ours are replaced (ST6)', async () => {
  const calls = [], was = { call: US.host.call, ctx: US.ctx };
  US.host.call = async (fn, a) => { calls.push([fn, a]); if (fn === 'labelLayers') return { placed: a.sections.length, kind: 'adjustment', named: true }; return true; };
  US.ctx = { project: { name: 'P', path: '/tmp/songs-prev-' + process.pid + '.prproj' }, sequence: null };
  const job = { set() { return job; }, progress() { return job; }, range() { return job; }, check() {} };
  const res = { duration: 30, segments: [{ type: 'song', start: 1, end: 10, name: 'Song 1' }, { type: 'song', start: 12, end: 20, name: 'Song 2' }] };
  const target = { kind: 'sequence', id: 'seq-1', name: 'Gig' };
  try {
    await S.output(target, res, { layers: true }, job);
    assert.deepStrictEqual(calls[0][1].prev, [], 'nothing of ours there the first time');
    res.segments[1].end = 21;
    await S.output(target, res, { layers: true }, job);
    assert.deepStrictEqual(calls[1][1].prev, [{ start: 1, end: 10 }, { start: 12, end: 20 }]);
  } finally { US.host.call = was.call; US.ctx = was.ctx; }
});
