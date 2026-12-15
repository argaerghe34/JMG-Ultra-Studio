const assert = require('assert');
const { load, test } = require('./harness');
const US = load(['js/tools/32-check.js']);
const fr = 1 / 25;
function clip(name, start, end, extra) { return Object.assign({ name, start, end, in: 0, out: end - start, itemId: name, path: '/m/' + name + '.mp4', disabled: false, offline: false, speed: 1 }, extra); }
const seq = {
  id: 's', name: 'Test', fps: 25, frame: fr, duration: 30,
  video: [
    { index: 0, name: 'Video 1', muted: false, locked: false, clips: [clip('A', 0, 10), clip('B', 10.2, 10.24), clip('C', 10.24, 20, { in: 5, out: 14.76, itemId: 'A' }), clip('D', 20, 30, { offline: true })] },
    { index: 1, name: 'Guides', muted: false, locked: false, clips: [clip('Ultra Guide 9x16 1920x1080', 0, 29.96)] }
  ],
  audio: [{ index: 0, name: 'Audio 1', muted: false, locked: false, clips: [clip('A', 0, 10), clip('C', 12, 30)] }],
  markers: [{ start: 5, end: 5, name: 'TODO shorten', comment: '', color: 4 }]
};
test('finds gap, flash frame, repeat, offline, visible guide, sound hole and open note', () => {
  const issues = US.check.scan(seq, { longShot: 0, audioGap: 0.5, repeatMin: 0.5 });
  const kinds = issues.map(i => i.kind);
  for (const k of ['gap', 'flash', 'repeat', 'offline', 'guide', 'silence', 'note']) assert.ok(kinds.includes(k), 'missing ' + k + ' in ' + kinds);
  const gap = issues.find(i => i.kind === 'gap');
  assert.ok(Math.abs(gap.t - 10) < 1e-9 && Math.abs(gap.end - 10.2) < 1e-9);
  assert.strictEqual(issues[0].sev, 'error');
});
test('clean sequence has no issues', () => {
  const clean = { id: 'c', name: 'Clean', fps: 25, frame: fr, duration: 20, video: [{ index: 0, name: 'V1', muted: false, clips: [clip('A', 0, 10), clip('B', 10, 20)] }], audio: [{ index: 0, name: 'A1', muted: false, clips: [clip('A', 0, 10), clip('B', 10, 20)] }], markers: [] };
  assert.deepStrictEqual(US.check.scan(clean, { longShot: 0, audioGap: 0.5, repeatMin: 0.5 }), []);
});
test('compare finds added, removed, trimmed and moved shots', () => {
  const mk = (clips, markers = []) => ({ id: 'x', name: 'v', fps: 25, frame: 0.04, duration: clips.reduce((m, c) => Math.max(m, c[4]), 0), video: [{ index: 0, name: 'V1', clips: clips.map(([itemId, i, o, st, en]) => ({ name: itemId, itemId, in: i, out: o, start: st, end: en })) }], audio: [], markers });
  const A = mk([['a', 0, 5, 0, 5], ['b', 0, 4, 5, 9], ['c', 2, 6, 9, 13], ['d', 0, 3, 13, 16]]);
  const B = mk([['b', 0, 4, 0, 4], ['a', 0, 4, 4, 8], ['c', 2, 6, 8, 12], ['e', 0, 2, 12, 14]], [{ start: 3, name: 'New note' }]);
  const r = US.check.compare(A, B);
  assert.deepStrictEqual([r.stats.added, r.stats.removed, r.stats.trimmed, r.stats.moved], [1, 1, 1, 1]);
  assert.ok(r.changes.some(c => c.kind === 'trimmed' && /ends 1\.0 s earlier/.test(c.text)));
  assert.ok(r.changes.some(c => c.kind === 'marker'));
});
test('guesses the previous version from the name', () => {
  const seqs = [{ id: 1, name: 'Interview v1' }, { id: 2, name: 'Interview v2' }, { id: 3, name: 'Interview v3' }, { id: 4, name: 'Promo v1' }];
  assert.strictEqual(US.check.guessOld(seqs, seqs[2]).id, 2);
  assert.strictEqual(US.check.guessOld(seqs, seqs[3]), null);
});

test('project check: unused, offline and imported twice – Ultra Studio’s own bins left out', () => {
  const it = (id, extra) => Object.assign({ id, name: id, path: '/m/' + id, bin: 'Footage', offline: false, used: true, sequence: false }, extra);
  const a = US.check.audit([it('a'), it('b', { used: false }), it('c', { offline: true }), it('d', { path: '/m/a', bin: 'Old' }), it('e', { used: false, bin: 'JMG Ultra Studio / Selects' }),
    it('s1', { sequence: true, path: '' }), it('g', { path: '' })]);
  assert.deepStrictEqual(a.unused.map(x => x.id), ['b']);
  assert.deepStrictEqual(a.offline.map(x => x.id), ['c']);
  assert.deepStrictEqual(a.duplicates.map(d => [d.path, d.list.map(x => x.id)]), [['/m/a', ['a', 'd']]]);
  assert.strictEqual(a.sequences, 1); assert.strictEqual(a.clips, 5);
});

test('project check: clips Premiere is still linking are not offline', () => {
  const it = (id, extra) => Object.assign({ id, name: id, path: '/m/' + id, bin: 'Footage', offline: false, used: true, sequence: false }, extra);
  const a = US.check.audit([it('a', { offline: true }), it('b', { offline: true })], { exists: p => p === '/m/a' });
  assert.deepStrictEqual(a.offline.map(x => x.id), ['b']);
  assert.strictEqual(a.linking, 1);
});

test('black gaps: a title or adjustment layer above does not hide a hole in the footage', () => {
  const mk = v2 => ({ id: 'g', name: 'G', fps: 25, frame: fr, duration: 10, markers: [], audio: [],
    video: [{ index: 0, name: 'V1', muted: false, clips: [clip('A', 0, 4), clip('B', 5, 10)] }, { index: 1, name: 'V2', muted: false, clips: v2 }] });
  const o = { longShot: 0, audioGap: 0.5, repeatMin: 0.5 };
  const gaps = s => US.check.scan(s, o).filter(i => i.kind === 'gap').map(i => [i.sev, i.t, i.end]);
  assert.deepStrictEqual(gaps(mk([clip('Grade', 0, 10, { kind: 'adjustment', path: '' })])), [['error', 4, 5]], 'an adjustment layer is not picture');
  assert.deepStrictEqual(gaps(mk([clip('Title', 0, 10, { path: '/m/title.png' })])), [['warn', 4, 5]], 'a see-through PNG: worth a look');
  assert.deepStrictEqual(gaps(mk([clip('Graphic', 3, 4.5, { path: '' })])), [['error', 4.5, 5], ['warn', 4, 5]], 'a graphic over part of it');
  assert.deepStrictEqual(gaps(mk([clip('Cutaway', 3, 6)])), [], 'real footage above fills it');
});

test('hidden tracks and switched-off clips: offline and short clips are for info, not must-fix; own check markers are not open notes', () => {
  const s = { id: 'h', name: 'H', fps: 25, frame: fr, duration: 10, audio: [],
    video: [{ index: 0, name: 'V1', muted: false, clips: [clip('A', 0, 10)] }, { index: 1, name: 'V2', muted: true, clips: [clip('Ref', 0, 10, { offline: true }), clip('X', 2, 2.04)] },
      { index: 2, name: 'V3', muted: false, clips: [clip('Alt', 3, 3.04, { disabled: true }), clip('A', 0, 10, { disabled: true })] }],
    markers: [{ guid: 'g1', start: 1, end: 1, name: 'Check: Black gap of 3 frames', color: 1 }, { guid: 'g2', start: 2, end: 2, name: 'red', color: 1 }, { guid: 'g3', start: 3, end: 3, name: 'mine', color: 1 }] };
  const issues = US.check.scan(s, { longShot: 0, audioGap: 0.5, repeatMin: 0.5, ownMarkers: ['g3'] });
  assert.deepStrictEqual(issues.filter(i => i.sev === 'error').map(i => i.kind), []);
  assert.ok(issues.some(i => i.kind === 'offline' && i.sev === 'info' && /hidden track/.test(i.text)));
  assert.ok(!issues.some(i => i.kind === 'repeat'), 'a switched-off copy is not a repeat');
  assert.deepStrictEqual(issues.filter(i => i.kind === 'note').map(i => i.t), [2]);
});
