// premiere-only
// Story › build from a sequence with split edits (3 Dec 2026 fix). The user's Ask selects, built from their cut, had
// picture missing over some sound and sound missing under some picture: their cut had another camera's picture over
// the interview's sound, cut at other moments. Each layer is laid on its own and Premiere lays its other half with it,
// which cut into a layer already laid. Now the other kind's tracks are locked while laying, and a layer still cut into
// is laid again from a picture-only or sound-only subclip. Here: a cut with the interview on V1/A1 and a concert
// clip's picture over the interview's sound from 20 to 40 s; lines across both cuts – every line has picture and sound
// end to end, with no gaps, and the interview's sound runs on under the concert picture.
const BIN = 'Test – Story', SRC = 'Test – Split edit cut', OUT = 'Test – Split edit selects', made = [];
const [ruth, cam] = await T.importOnce([T.media('interview', 'I001_interview.mp4'), T.media('concert', 'C011_concert_long.mp4')], BIN);
try {
  for (const n of [SRC, OUT]) { const old = await T.seqByName(n); if (old) await US.host.call('deleteSequence', { seqId: old.id }); }
  const src = await US.host.call('newSequence', { name: SRC, binPath: BIN, likeId: ruth.id }); made.push(src.id);
  await US.host.call('placeClips', { seqId: src.id, cursor: 0, clips: [{ id: ruth.id, in: 0, out: 60 }] });
  // the concert picture only, over the interview from 20 to 40 s (its sound left out). The sound tracks are locked
  // while it is laid: placeClips lays both halves and takes the unwanted one away, which leaves a hole in the sound
  // that was there (seen in Premiere 2027 on 14 Dec 2026 – the review's ST1)
  const lockSound = on => US.host.rawEval('(function(){ var ss=app.project.sequences; for (var i=0;i<ss.numSequences;i++) if (ss[i].sequenceID==' + JSON.stringify(src.id) + ') { var t=ss[i].audioTracks; for (var k=0;k<t.numTracks;k++) t[k].setLocked(' + (on ? 1 : 0) + '); return "ok"; } })()');
  await lockSound(true);
  try { await US.host.call('placeClips', { seqId: src.id, clips: [{ id: cam.id, in: 5, out: 25, at: 20, v: 0, a: 0, video: true, audio: false }] }); } finally { await lockSound(false); }
  const s0 = await US.host.call('sequenceInfo', { seqId: src.id });
  T.assert(s0.video[0].clips.length === 3 && s0.audio[0].clips.length === 1, `the cut: 3 picture clips over 1 sound clip (${s0.video[0].clips.length}, ${s0.audio[0].clips.length})`);

  const seq = await US.host.call('newSequence', { name: OUT, binPath: BIN, likeId: ruth.id }); made.push(seq.id);
  const ranges = [{ start: 15, end: 25 }, { start: 35, end: 45 }, { start: 50, end: 55 }];
  const r = await US.host.call('storyPlaceFromSequence', { seqId: seq.id, srcSeqId: src.id, cursor: 0, ranges, layersBin: `${BIN}/Layers` });
  T.assert(r.how === 'tracks' && r.missing.length === 0, 'nothing missing: ' + JSON.stringify(r.missing));
  const si = await US.host.call('sequenceInfo', { seqId: seq.id });
  const v = si.video[0].clips.slice().sort((a, b) => a.start - b.start), a = si.audio[0].clips.slice().sort((x, y) => x.start - y.start);
  const cover = cl => { let end = 0, gaps = 0; for (const c of cl) { if (c.start > end + 0.05) gaps++; end = Math.max(end, c.end); } return { end, gaps }; };
  const cv = cover(v), ca = cover(a);
  T.assert(cv.gaps === 0 && Math.abs(cv.end - 25) < 0.1, `picture end to end, no gaps (${cv.gaps} gaps, ends at ${cv.end.toFixed(2)})`);
  T.assert(ca.gaps === 0 && Math.abs(ca.end - 25) < 0.1, `sound end to end, no gaps (${ca.gaps} gaps, ends at ${ca.end.toFixed(2)})`);
  T.assert(a.every(c => /I001_interview/.test(c.name)), 'all the sound is the interview’s: ' + a.map(c => c.name).join(', '));
  T.assert(v.some(c => /C011/.test(c.name)) && v.some(c => /I001/.test(c.name)), 'the picture has both the interview and the concert');
  return { oneHalf: r.oneHalf, video: v.map(c => `${c.name} ${c.start.toFixed(2)}–${c.end.toFixed(2)}`), audio: a.map(c => `${c.name} ${c.start.toFixed(2)}–${c.end.toFixed(2)}`) };
} finally {
  for (const id of made) await US.host.call('deleteSequence', { seqId: id }).catch(() => {});
}
