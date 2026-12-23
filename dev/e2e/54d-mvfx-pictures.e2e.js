// mVFX's newer presets in the real editor: a count-up, a page read and marked by macOS (a drawn page, saved as a JPEG),
// a slow photo that fills the frame (JPEG frames), a freeze frame that cuts the person out of the shot at the playhead –
// its first frame is the shot itself – cards from markers, and Restyle every title keeping their words and places.
const M = US.mvfx, P = US.mvfxPack, F = US.mvfxFilm, PX = US.mvfxPics, X = US.mvfxMine; T.assert(M && P && F && PX && X, 'mVFX and its newer parts are loaded');
const fs = require('fs'), path = require('path'), BIN = 'Test – mVFX pictures', NAME = 'Test – mVFX pictures', notes = [], job = US.jobs.testJob('mvfx-pictures');
const items = await T.importOnce([T.media('selects', 'S06_face_interview.mp4')], BIN), seq = await T.freshSequence(NAME, items[0].id, BIN);
await US.host.call('placeClips', { seqId: seq.id, cursor: 0, clips: [{ id: items[0].id, in: 0, out: 4 }] });
await T.open(seq.id);
const info = await US.host.call('sequenceInfo', { seqId: seq.id, clips: false }), W = info.width, H = info.height;
const vals = (id, more) => Object.assign(M.valuesFor(P.byId(id)), { scale: 1, dx: 0, dy: 0, push: false }, more);
const kind = r => path.extname(fs.readdirSync(r.result.dir).find(f => /_0001\./.test(f)));
const shown = async (sec, tag) => { const f = await US.host.call('exportFrame', { seqId: seq.id, seconds: sec, outBase: path.join(M.artDir(), 'e2e-' + tag) }), b = await createImageBitmap(new Blob([fs.readFileSync(f)])), c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, 320, 180); return x.getImageData(0, 0, 320, 180).data; };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };

const n = await M.apply(P.byId('nb-count'), vals('nb-count', { duration: 3 }), { at: 8 }, job); notes.push(n.summary); T.assert(kind(n) === '.png', 'a figure is see-through');
// a page, read here
const pageFile = path.join(M.artDir(), 'e2e-page.jpg'); fs.writeFileSync(pageFile, Buffer.from(X.standIn('page').img.toDataURL('image/jpeg', 0.95).split(',')[1], 'base64'));
if (PX.canRead()) { const a = await PX.load(pageFile, { read: true }), b = X.findPhrase(a.words, 'the village would build the bridge itself'); notes.push(`page: ${a.words.length} words read, the phrase on ${b.length} lines`); T.assert(b.length === 2, 'the phrase is found on its two lines: ' + JSON.stringify(b)); }
const pg = await M.apply(P.byId('pc-page'), vals('pc-page', { duration: 3, pics: { a: pageFile } }), { at: 12 }, job); notes.push(pg.summary); T.assert(kind(pg) === '.jpg', 'a picture that fills the frame is JPEG frames');
const before = await shown(13.5, 'page'); T.assert(before.some((v, i) => i % 4 === 0 && v > 120), 'the page is seen');
// the person cut out of the shot
if (PX.canCut()) {
  const shot = await shown(2, 'shot'), fz = await M.apply(P.byId('fz-behind'), vals('fz-behind', { duration: 3, text: { name: 'Ruth', role: 'Baker' } }), { at: 2 }, job); notes.push(fz.summary);
  const first = await shown(2, 'freeze-first'), later = await shown(4.5, 'freeze-later'), same = diff(shot, first), changed = diff(shot, later);
  notes.push(`freeze: first frame ${same.toFixed(2)} from the shot, later ${changed.toFixed(2)}`);
  T.assert(same < 4, 'the freeze starts as the shot itself: ' + same.toFixed(2)); T.assert(changed > same + 3, 'then the background falls back: ' + changed.toFixed(2));
}
// cards from markers, then one style for every title
await US.host.call('addSequenceMarkers', { seqId: seq.id, markers: [{ name: 'Chapter two / The flood', start: 20, end: 20 }], where: 'sequence' });
const cards = F.planMarkers((await F.openSeq()).markers, await F.openSeq(), 4); T.assert(cards.some(c => c.text === 'Chapter two / The flood'), 'the marker is read: ' + JSON.stringify(cards));
const added = await F.addAll([{ preset: P.byId('ti-series'), values: vals('ti-series', { duration: 3, text: { top: '', big: 'Chapter two', bottom: 'The flood' } }), at: 20 }], job); T.assert(added.added.length === 1 && !added.failed.length, 'the card went on: ' + JSON.stringify(added.failed));
const style = P.styleValues(P.STYLES.find(s => s.id === 'modern'), f => document.fonts.check(`12px "${f}"`)), was = F.titlesIn(await F.openSeq(), F.readTitle), r = await F.restyleAll(style, job), now = F.titlesIn(await F.openSeq(), F.readTitle);
notes.push(`restyled ${r.done} of ${r.total}`); T.assert(r.done === was.length && !r.failed.length && now.length === was.length, 'every title restyled, none doubled: ' + JSON.stringify([was.length, now.length, r]));
T.assert(now.every((t, i) => t.preset.id === was[i].preset.id && Math.abs(t.target.start - was[i].target.start) < 0.05 && t.made.values.colours.accent === style.colours.accent && JSON.stringify(t.made.values.text) === JSON.stringify(was[i].made.values.text)), 'same titles, places and words in the new colours');
return notes;
