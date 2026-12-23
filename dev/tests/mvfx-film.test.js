// mVFX › For the whole film: when a person is really on screen, where each name goes (never over a cut, never two at
// once), cards from markers, titles read back to restyle, and the styles.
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
test('names: the first time each person speaks and is seen, a moment after they start, gone before the cut', () => {
  const l = F.planNames(people, [say('ruth', 1, 6), say('ruth', 9, 15), say('dan', 21, 24), say('dan', 26, 39)], info(), file);
  assert.deepStrictEqual(l.map(x => [x.name, x.start, x.seconds, x.seen, x.have]), [['Ruth Adler', 9.6, 5, true, false], ['Dan Okafor', 21.6, 5, true, false]]);
  const short = F.planNames([people[1]], [say('dan', 36, 40)], info(), file)[0];
  assert.ok(short.start + short.seconds <= 40 - 0.3 && short.seconds >= 2.4, JSON.stringify(short));
  assert.strictEqual(F.planNames([people[0]], [say('ruth', 1, 6)], info(), file)[0].seen, false, 'only ever heard under other footage');
  assert.deepStrictEqual(F.planNames([{ name: 'Nobody', keys: ['x|A'] }], [say('ruth', 1, 6)], info(), file), []);
});
test('names: someone who already has a title is known; two people at once wait for each other', () => {
  const had = info([track(2, [clip('/JMG/nm-rule/1.png', 9, 14, { name: 'Ruled · Ruth Adler' })], 'mVFX 1')]);
  assert.strictEqual(F.planNames(people, [say('ruth', 9, 15)], had, file)[0].have, true);
  const two = F.planNames([{ name: 'A', keys: ['ruth|A'] }, { name: 'B', keys: ['ruth|B'] }], [say('ruth', 9, 11), Object.assign(say('ruth', 11, 19), { speakerKey: 'ruth|B' })], info(), file);
  assert.ok(two[0].start + two[0].seconds <= two[1].start + 1e-9, JSON.stringify(two));
});
test('markers: named ones only, in order, a long marker sets its card’s length; a slash splits a card’s lines', () => {
  const l = F.planMarkers([{ name: 'Two', start: 30, end: 36 }, { name: '', start: 5 }, { name: 'One / The flood', start: 2, end: 2 }], info(), 4.5);
  assert.deepStrictEqual(l.map(m => [m.text, m.start, m.seconds]), [['One / The flood', 2, 4.5], ['Two', 30, 6]]);
  assert.deepStrictEqual(F.partsOf('One / The flood'), ['One', 'The flood']); assert.deepStrictEqual(F.partsOf('24/7'), ['24/7']);
});
test('restyle: finds the titles this tab drew, keeps words, size and place, changes fonts and colours', () => {
  const made = { preset: 'nm-rule', values: { text: { name: 'Ruth' }, scale: 1.2, dx: 0.1, fonts: { serif: 'Baskerville', hand: 'Noteworthy' }, colours: { text: '#ffffff' } } };
  const i = info([track(2, [clip('/JMG/a/nm-rule_0001.png', 9, 14), clip('/JMG/b/x.png', 20, 22), clip('/JMG/c/x.png', 30, 32)], 'mVFX 1')]);
  const l = F.titlesIn(i, d => (/a$/.test(d) ? made : /b$/.test(d) ? { preset: 'nm-rule', artOnly: true, values: {} } : null));
  assert.deepStrictEqual(l.map(t => [t.preset.id, t.target]), [['nm-rule', { kind: 'video', track: 2, start: 9, end: 14 }]]);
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
