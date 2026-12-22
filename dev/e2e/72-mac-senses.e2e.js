// This Mac's own hearing and face finding (js/core/mac-senses.js) in the real editor: the check passes, music in the test
// concert is heard with its times, a clip listened to before is topped up once, a face is found through the panel's own
// video and canvas, the switch works, and no process or temp folder is left. On Windows: it says so and nothing runs.
const S = US.macSenses, U = US.understand, fs = require('fs'), path = require('path');
T.assert(S && U, 'the engines are loaded');
if (!S.supported()) { T.assert(!S.on() && !U.plan().mac, 'not a Mac with it: never used'); return 'skipped: this computer has none (as expected on Windows and before macOS 12)'; }
for (let i = 0; i < 100 && US.jobs.current; i++) await T.sleep(200);
const release = await U.pause(), log = [], K = ['understand.macSenses', 'understand.macSensesCheck', 'understand.background'], keep = Object.fromEntries(K.map(k => [k, US.settings.get(k)]));
const store = US.projectStore(US.ctx.project.path || US.ctx.project.name), index = store.get('understand.index'), route = store.get('understand.route'), saved = [];
const left = () => fs.readdirSync(US.fsx.tempDir()).filter(f => /^mac-senses-/.test(f)).length;
try {
  US.settings.set('understand.background', false); US.settings.set('understand.macSenses', true); US.settings.set('understand.macSensesCheck', null); U.setRoute('local');
  const c = await S.check(); log.push(`check on ${require('os').release()}: ${JSON.stringify(c)}`); T.assert(c.hear && c.see, 'the check passes: ' + c.detail);
  const items = await T.importOnce([T.media('concert', 'C011_concert_long.mp4'), T.media('selects', 'S06_face_interview.mp4')], 'Test – Mac senses');
  const [song, face] = (await US.host.call('itemsInfo', { ids: items.map(i => i.id) })).map(i => ({ id: i.id, path: i.path, name: i.name, duration: i.duration }));
  saved.push(U.forget(song.path));
  US.settings.set('understand.macSenses', false); await U.analyse(song, { only: ['listening'] }); T.assert(U.peek(song.path).listening.done && !U.peek(song.path).mac, 'switched off: the built-in listener alone');
  US.settings.set('understand.macSenses', true); T.assert(U.needs(U.peek(song.path)).mac, 'on again: one top-up is owed');
  const t0 = Date.now(); await U.analyse(song, { only: ['mac'] }); const rec = U.peek(song.path), music = rec.sounds.filter(s => s.mac && s.type === 'music'); log.push(`120 s heard in ${Date.now() - t0} ms: ${music.map(s => `${s.start}–${s.end}`).join(', ')}`);
  T.assert(rec.mac.done && music.length && Math.abs(music[0].start - 15) < 2, 'the first song starts at 15 s'); T.assert(!U.needs(rec).mac, 'and only once');
  const v = await US.vision.openVideo(face.path); let r;
  try { await US.vision.seek(v, 2); r = await S.see([{ crops: S.crops(v, v.videoWidth, v.videoHeight) }]); } finally { US.vision.closeVideo(v); }
  T.assert(r && r[0].faces.length === 1, 'one face in the interview still: ' + JSON.stringify(r)); log.push(`picture quality ${r[0].quality}; the panel's own face finder: ${typeof FaceDetector}`);
  T.assert(left() === 0, 'no temp folder left');
} finally {
  U.reset(); saved.forEach(s => U.unforget(s)); for (const k of K) US.settings.set(k, keep[k]); store.set('understand.index', index); store.set('understand.route', route); U.reset(); release();
}
return log.join(' | ');
