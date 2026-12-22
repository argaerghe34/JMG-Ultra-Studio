// In the real editor: Story › Moments with a laugh in an interview's kept record (without it, nothing is different), and
// shots from the project's own footage – put above everything at the playhead, and laid by the promo's B-roll step on a
// copy, over the lines they were chosen for. With EmbeddingGemma 2 there (downloaded, or in the folder of the setting
// dev.modelsFrom, as 71-local-models) the clips are also really searched; without it that part is skipped and said so.
const S = US.story, U = US.understand, O = US.ownShots, M = US.models, D = US.find;
T.assert(S && U && O && D && US.broll, 'the engines are loaded');
const BIN = 'Test – Story', st = S.loadState(), log = [];
const saved = JSON.parse(JSON.stringify({ moments: st.moments || null, scope: st.scope || { kind: 'all' } }));
const K = ['modelsDir', 'findModel', 'findSpeed', 'findProved', 'background', 'catalogue', 'cataloguePending'].map(k => 'understand.' + k), keep = Object.fromEntries(K.map(k => [k, US.settings.get(k)])), from = US.settings.get('dev.modelsFrom', '');
const job = US.jobs.testJob('own shots'), release = await U.pause(), route = U.route();
let was = null;
const made = [];
try {
  US.settings.set('understand.background', false); if (route === 'off') U.setRoute('local');
  const [ruth] = await T.importOnce([T.media('interview', 'I001_interview.mp4')], BIN), [stage, pan] = await T.importOnce([T.media('concert', 'C001_sharp_static.mp4'), T.media('concert', 'C009_slow_pan_good.mp4')], 'Test – B-roll');
  /* heard */
  await S.importFiles(job, [T.media('transcripts', 'I001_interview.srt')]);
  const tr = st.transcripts.find(t => US.basename(t.path || '') === 'I001_interview.mp4'); T.assert(tr, 'the interview has its transcript');
  st.scope = { kind: 'all' }; was = U.forget(tr.path);
  const plain = (await S.findMoments(job)).moments.filter(m => tr.lines.some(l => l.id === m.lineId));
  T.assert(!plain.some(m => m.heard), 'no record: nothing heard');
  const l = tr.lines.find(x => !plain.some(m => m.lineId === x.id) && x.end - x.start > 1.5); T.assert(l, 'a line with no moment');
  const heard = { v: U.VERSION, path: tr.path, name: 'I001', at: Date.now(), duration: 90, shots: [], events: [], sounds: [{ type: 'laughter', start: l.end - 0.6, end: l.end + 0.8, conf: 0.7, by: 'test' }], quick: { done: true } };
  US.cache.set('understand', U._pure.keyOf(tr.path), heard);
  const m = (await S.findMoments(job)).moments.find(x => x.lineId === l.id);
  T.assert(m && m.type === 'funny' && m.heardOnly && /Laughter heard just after – from the sound/.test(m.reasons[0]), 'the laugh is a moment, and says so: ' + JSON.stringify(m)); log.push(m.reasons[0]);
  /* at the playhead, above everything */
  const seq = await T.freshSequence('Test – Own shots', ruth.id, BIN); made.push(seq.id);
  await US.host.call('placeClips', { seqId: seq.id, cursor: 0, clips: [{ id: ruth.id, in: 0, out: 30 }] }); await T.open(seq.id);
  const read = id => US.host.call('sequenceInfo', { seqId: id }), base = await read(seq.id), hit = c => ({ id: c.id, path: c.path, name: c.name, start: 2, end: 6, dur: c.duration || 10, kind: 'looks', alike: 0.8 });
  await US.host.call('setPlayhead', { seqId: seq.id, seconds: 5 }); await O.placeAbove(hit(stage));
  const after = await read(seq.id), over = (i, name) => [].concat(...i.video.filter(t => t.index > 0).map(t => t.clips)).filter(c => c.name.startsWith(name));
  T.assert(over(after, 'C001').length === 1, 'one shot above'); T.near(over(after, 'C001')[0].start, 5, 0.1, 'at the playhead');
  T.assert(JSON.stringify(after.video[0].clips.map(c => [c.start, c.end])) === JSON.stringify(base.video[0].clips.map(c => [c.start, c.end])), 'the interview under it is as it was');
  T.assert([].concat(...after.audio.map(t => t.clips)).every(c => !/^C001/.test(c.name)), 'picture only');
  /* chosen shots, through the promo's step: on a copy */
  const p = O.piece(hit(pan), 3), r = await US.broll.cover(job, { seqId: seq.id, chosen: [{ clipId: pan.id, path: pan.path, name: pan.name, in: p.in, out: p.out, at: 12 }], onlyChosen: true }); made.push(r.copy.id);
  T.assert(r.copy.id !== seq.id && over(await read(seq.id), 'C009').length === 0, 'the sequence itself isn’t touched');
  const c9 = over(await read(r.copy.id), 'C009'); T.assert(c9.length === 1, 'the chosen shot is on the copy'); T.near(c9[0].start, 12, 0.1, 'where it was chosen for'); log.push(r.summary);
  /* really looking */
  if (from) US.settings.set('understand.modelsDir', from);
  if (M.installed('embeddinggemma-2') && M.runtime.installed()) {
    M.setJob('find', 'embeddinggemma-2'); O.reset();
    for (const c of [ruth, stage, pan]) await D.build(Object.assign({}, c), { job });
    const a = await O.look('a stage with lights', { waitMs: 60000 }), b = await O.look('a horse on a beach', { waitMs: 60000 }), c = await O.look('a man being interviewed', { exclude: [ruth.path], waitMs: 60000 });
    T.assert(a.state === 'found' && a.hits.every(h => h.id), 'the stage is found, with its clip: ' + a.state); T.assert(b.state === 'nothing', 'no horse'); T.assert(!c.hits.some(h => h.path === ruth.path), 'the interview is left out');
    log.push(O.sentence(a), O.sentence(b));
  } else log.push('no model for finding shots here: looking was skipped');
} finally {
  M.stop(); for (const id of made) { try { await US.host.call('deleteSequence', { seqId: id }); } catch (e) { /* gone */ } }
  if (was) U.unforget(was); if (route === 'off') U.setRoute('off');
  Object.assign(st, saved); S.save(); for (const k of K) US.settings.set(k, keep[k]); O.reset(); D.reset(); release();
}
return log.join(' | ');
