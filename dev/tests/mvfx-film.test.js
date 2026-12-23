// mVFX › For the whole film: when a person is really on screen, where each name goes (never over a cut, never two at
// once), one sequence from start to end, cards from markers, titles read back to restyle, and the styles.
const assert = require('assert');
const { load, test } = require('./harness');
const US = load(['time', 'js/tools/39-mvfx-motion.js', 'js/tools/39-mvfx-my-pictures.js', 'js/tools/39-mvfx-numbers.js', 'js/tools/39-mvfx-pack.js', 'js/tools/39-mvfx-film.js']);
const F = US.mvfxFilm, P = US.mvfxPack;
const clip = (path, start, end, o) => Object.assign({ path, name: path, start, end }, o), track = (index, clips, name) => ({ index, name: name || 'Video ' + (index + 1), clips });
const info = extra => ({ fps: 25, video: [track(0, [clip('/ruth.mov', 0, 20), clip('/dan.mov', 20, 40)]), track(1, [clip('/broll.mov', 0, 8)])].concat(extra || []) });
const file = k => '/' + k + '.mov', say = (who, start, end) => ({ clipKey: who, speakerKey: who + '|A', start, end });
const people = [{ name: 'Ruth Adler', keys: ['ruth|A'] }, { name: 'Dan Okafor', keys: ['dan|A'] }];

test('on screen: a clip less the footage above it; our own tracks and disabled clips hide nothing', () => {
  assert.deepStrictEqual(F.onScreen(info(), '/ruth.mov'), [[8, 20]]);
  assert.deepStrictEqual(F.onScreen(info([track(2, [clip('/t.png', 10, 14)], 'mVFX 1'), track(3, [clip('/off.mov', 9, 19, { disabled: true })])]), '/RUTH.mov'), [[8, 20]]);
  assert.deepStrictEqual(F.onScreen(info([track(2, [clip('/x.mov', 10, 12)])]), '/ruth.mov'), [[8, 10], [12, 20]]);
});
const titlesOf = (...l) => ({ read: d => { const t = l.find(x => d === '/JMG/' + x[0]); return t ? { preset: 'nm-rule', values: { text: t[1] } } : null; }, track: track(2, l.map(x => clip('/JMG/' + x[0] + '/f_0001.png', x[2], x[2] + 5, { name: 'x' })), 'mVFX 1') });
const plan = (p, e, i, o) => F.planNames(p, e, i || info(), file, Object.assign({ read: () => null }, o));
test('names: the first time each person speaks and is seen, a moment after they start, gone before the cut', () => {
  const l = plan(people, [say('ruth', 1, 6), say('ruth', 9, 15), say('dan', 21, 24), say('dan', 26, 39)]);
  assert.deepStrictEqual(l.map(x => [x.name, x.start, x.seconds, x.seen, x.fits, x.have]), [['Ruth Adler', 9.6, 5, true, true, false], ['Dan Okafor', 21.6, 5, true, true, false]]);
  const short = plan([people[1]], [say('dan', 36, 40)])[0];
  assert.ok(short.start + short.seconds <= 40 - 0.3 && short.seconds >= 2.4, JSON.stringify(short));
  assert.strictEqual(plan([people[0]], [say('ruth', 1, 6)])[0].seen, false, 'only ever heard under other footage');
  assert.deepStrictEqual(plan([{ name: 'Nobody', keys: ['x|A'] }], [say('ruth', 1, 6)]), []);
});
test('names: people introduced close together never show at once and never run over the cut; no room says so instead', () => {
  const v = k => ({ name: k, keys: ['ruth|' + k] }), at = (k, a, b) => Object.assign(say('ruth', a, b), { speakerKey: 'ruth|' + k });
  // every spacing of three voices in one 12-second shot (8–20)
  for (let x = 8; x < 19; x += 0.5) for (let y = x; y < 19; y += 0.5) {
    const l = plan([v('A'), v('B'), v('C')], [at('A', 8, 19.9), at('B', x, 19.9), at('C', y, 19.9)]).filter(t => t.fits);
    l.forEach((t, i) => { assert.ok(t.start + t.seconds <= 19.66 && t.seconds >= 2.39, `over the cut: ${JSON.stringify([x, y, l])}`); if (i) assert.ok(l[i - 1].start + l[i - 1].seconds <= t.start + 1e-6, `two at once: ${JSON.stringify([x, y, l])}`); });
  }
  const late = plan([v('A'), v('B')], [at('A', 16.5, 19.9), at('B', 16.6, 19.9)]); assert.deepStrictEqual(late.map(t => t.fits).sort(), [false, true]);
});
test('already titled: exactly those words – not a name inside another, a marker inside another, or a long name cut short', () => {
  const t = titlesOf(['a', { name: 'Joanna Adler', role: 'Baker' }, 9], ['b', { big: 'Chapter two', small: 'The flood' }, 20], ['c', { name: 'Professor Sir Bartholomew Featherstonehaugh-Cholmondeley' }, 30]), i = info([t.track]);
  const w = F.wordsIn(i, t.read), has = (...p) => F.titled(w, p);
  assert.ok(!has('Ann') && !has('Joanna') && has('joanna  adler')); assert.ok(!has('Chapter') && has('Chapter two', 'The flood') && !has('Chapter two', 'The bridge')); assert.ok(has('Professor Sir Bartholomew Featherstonehaugh-Cholmondeley'));
  const m = n => F.planMarkers([{ name: n, start: 20 }], i, 4, t.read)[0].have; assert.ok(m('Chapter two / The flood') && !m('Chapter'));
  assert.strictEqual(plan([{ name: 'Joanna Adler (not sure)', keys: ['ruth|A'] }], [say('ruth', 9, 15)], i, { read: t.read })[0].have, true);
  const layer = info([track(2, [clip('', 3, 8, { name: 'Professor Sir Bartholomew Featherstoneha' })], 'mVFX 2')]); assert.ok(F.titled(F.wordsIn(layer, () => null), ['Professor Sir Bartholomew Featherstonehaugh-Cholmondeley']), 'a text layer is named after its first 40 letters');
  const lines = info([track(2, [clip('', 20, 24, { name: 'CHAPTER TWO' }), clip('', 40, 44, { name: 'Chapter three' })], 'mVFX 1'), track(3, [clip('', 20.01, 24, { name: 'The flood' })], 'mVFX 2')]);   // Words as text layers: a clip a line
  assert.deepStrictEqual(F.planMarkers([{ name: 'Chapter two / The flood', start: 20 }, { name: 'Chapter three / The flood', start: 40 }], lines, 4, () => null).map(x => x.have), [true, false]);
  const twice = F.planMarkers([{ name: 'Break', start: 20 }, { name: 'Break', start: 60 }], info([titlesOf(['d', { big: 'Break' }, 20]).track]), 4, titlesOf(['d', { big: 'Break' }, 20]).read); assert.deepStrictEqual(twice.map(x => x.have), [true, false]);
});
test('markers: named ones only, in order, a long marker sets its card’s length; a slash splits a card’s lines', () => {
  const l = F.planMarkers([{ name: 'Two', start: 30, end: 36 }, { name: '', start: 5 }, { name: 'One / The flood', start: 2, end: 2 }], info(), 4.5, () => null);
  assert.deepStrictEqual(l.map(m => [m.text, m.start, m.seconds]), [['One / The flood', 2, 4.5], ['Two', 30, 6]]);
  assert.deepStrictEqual(F.partsOf('One / The flood'), ['One', 'The flood']); assert.deepStrictEqual(F.partsOf('24/7'), ['24/7']);
});
test('a whole-film job stays on the sequence it started on; stopped halfway it still knows every clip it put on', async () => {
  const was = [US.mvfx, US.host.call, US.refreshContext, US.ctx], calls = [];
  try {
    let open = 's1'; US.ctx = { sequence: { id: 's1' } }; US.refreshContext = async () => { US.ctx = { sequence: { id: open } }; };
    US.host.call = async (fn, a) => { calls.push([fn, a.seqId]); return { id: a.seqId, video: [], done: 1 }; };
    let n = 0; US.mvfx = { apply: async (p, v, o) => { calls.push(['apply', o.seqId]); open = 's2'; n++; return { result: { tracks: [4, 5], track: 4, start: n, end: n + 2 } }; }, layersOf: r => r.tracks.map(track => ({ track, start: r.start })), removeOurs: async (id, t) => { calls.push(['remove', id]); return { done: t.length }; } };
    const into = { added: [], failed: [] }, job = { set() {}, progress() {}, check() { if (n === 2) throw Object.assign(new Error('stop'), { code: 'CANCELLED' }); } };
    await assert.rejects(F.addAll([1, 2, 3].map(at => ({ preset: {}, values: {}, at })), job, { seqId: 's1', into }), e => e.code === 'CANCELLED');
    assert.strictEqual(into.titles, 2); assert.strictEqual(into.added.length, 4, 'both layers of both titles');
    assert.deepStrictEqual(await F.takeOff('s1', into.added), { done: 4, skipped: [] });
    assert.ok(calls.every(c => c[1] === 's1'), 'never the sequence opened meanwhile: ' + JSON.stringify(calls));
    await assert.rejects(F.addAll([], null, {}), /needs the sequence/);
  } finally { [US.mvfx, US.host.call, US.refreshContext, US.ctx] = was; }
});
test('restyle: finds the titles this tab drew, keeps words, size and place, changes fonts and colours', () => {
  const made = { preset: 'nm-rule', values: { text: { name: 'Ruth' }, scale: 1.2, dx: 0.1, fonts: { serif: 'Baskerville', hand: 'Noteworthy' }, colours: { text: '#ffffff' } } };
  const i = info([track(2, [clip('/JMG/a/nm-rule_0001.png', 9, 14), clip('/JMG/b/x.png', 20, 22), clip('/JMG/c/x.png', 30, 32)], 'mVFX 1')]);
  const l = F.titlesIn(i, d => (/a$/.test(d) ? made : /b$/.test(d) ? { preset: 'nm-rule', artOnly: true, values: {} } : null));
  assert.deepStrictEqual(l.map(t => [t.preset.id, t.target]), [['nm-rule', { kind: 'video', track: 2, start: 9, end: 14, dir: '/JMG/a', name: '/JMG/a/nm-rule_0001.png' }]]);
  const v = F.restyled(made, P.styleValues(P.STYLES[2], () => true));
  assert.deepStrictEqual([v.text.name, v.scale, v.dx, v.fonts.serif, v.fonts.hand, v.colours.text], ['Ruth', 1.2, 0.1, 'Inter', 'Noteworthy', '#ffffff']);
});
test('styles: the first font this computer has, one of ours when it has none; text layers never get a font the editor can’t see', () => {
  const ours = f => !!(P.FAMILIES[f] || {}).ours;
  for (const s of P.STYLES) { const v = P.styleValues(s, ours); for (const r of ['serif', 'sans', 'mono']) assert.ok(v.fonts[r], s.id + ' ' + r); assert.ok(/^#[0-9a-f]{6}$/.test(v.colours.pen)); }
  assert.strictEqual(P.styleValues(P.STYLES[0], ours).fonts.serif, 'EB Garamond');
  const v = P.installedFonts({ fonts: { serif: 'EB Garamond', sans: 'Inter', mono: 'Menlo' } }, f => f === 'Baskerville' || f === 'Arial' || f === 'EB Garamond');
  assert.deepStrictEqual(v.fonts, { serif: 'Baskerville', sans: 'Arial', mono: 'Menlo' });
});

test('what Ask hears after naming people: only those really added, and everyone left out with the reason', () => {
  const p = (name, o) => Object.assign({ name, have: false, sure: true, fits: true }, o), a = p('Ann'), b = p('Ben'), l = [a, b, p('Cat', { have: true }), p('Dan', { sure: false }), p('Eve', { fits: false })];
  const t = F.saidNames({ list: l, unnamed: 2 }, [a, b], { titles: 1, failed: [{ i: 1, at: 3, why: 'Track locked.' }] });
  assert.strictEqual(t, '1 name added: Ann · didn’t go on: Ben (Track locked.) · already had a title: Cat · left out because the AI wasn’t sure of the name: Dan · no room before the next cut, so add by hand: Eve · 2 voices with no name in Story');
  assert.strictEqual(F.saidNames({ list: [l[4]], unnamed: 0 }, [], null), 'No names were added · no room before the next cut, so add by hand: Eve');
});
