// premiere-only
// Markers › Colour the selected clips, in real Premiere: three clips on a new sequence, the 1st and 3rd selected, a
// colour pressed (through Premiere's own Edit › Label menu), then "A different colour". Checked through the same menu's
// tick, which shows the label of the selected clips: the two selected clips change, the middle one doesn't.
// Needs the screen unlocked and macOS to let Premiere use Accessibility (System Settings › Privacy & Security).
const BIN = 'Test – Clip colours', SEQ = 'Test – Clip colours', C = US.clipColour, info = {};
const [clip] = await T.importOnce([T.media('interview', 'I001_interview.mp4')], BIN);
const old = await T.seqByName(SEQ); if (old) await US.host.call('deleteSequence', { seqId: old.id });
const seq = await US.host.call('newSequence', { name: SEQ, binPath: BIN, likeId: clip.id }), seqId = seq.id;
const keepLast = US.settings.get('clipColour.last', null);
/** Select exactly these video clips (by their order on V1), with their linked sound. */
const select = idx => US.host.rawEval(`(function(){ var s = UStudio.needSeq(${JSON.stringify(seqId)}), k, t, c;
  for (k = 0; k < 2; k++) { var tr = k ? s.audioTracks : s.videoTracks; for (t = 0; t < tr.numTracks; t++) for (c = 0; c < tr[t].clips.numItems; c++) tr[t].clips[c].setSelected(false, true); }
  var want = ${JSON.stringify(idx)}; for (c = 0; c < want.length; c++) s.videoTracks[0].clips[want[c]].setSelected(true, true);
  return s.getSelection().length; })()`);
/** The label Premiere ticks in Edit › Label – it ticks one only when a single clip is selected (read again if the menu is late). */
const ticked = async () => { for (let k = 0; k < 4; k++) { const i = (await C.readMenu()).findIndex(x => x.checked); if (i >= 0) return i; await T.sleep(400); } return null; };
const labelOf = async i => { await select([i]); await T.sleep(400); return ticked(); };
try {
  await US.host.call('placeClips', { seqId, cursor: 0, clips: [{ id: clip.id, in: 2, out: 5 }, { id: clip.id, in: 10, out: 13 }, { id: clip.id, in: 20, out: 23 }] });
  await T.open(seqId); await T.sleep(800);
  const middleBefore = await labelOf(1);
  info.middleBefore = middleBefore;
  T.assert(middleBefore != null, 'Premiere’s Label menu ticks the label of a selected clip');
  const pick = (middleBefore + 4) % 16;

  // a colour, pressed for the 1st and 3rd clips – with Premiere's focus elsewhere first, as when the colour is pressed
  // in this panel (Edit › Label was greyed out then, and every press failed: fixed 16 Dec 2026)
  await select([0, 2]); await T.sleep(300);
  await new Promise(r => require('child_process').execFile('/usr/bin/osascript', ['-e', 'tell application "System Events" to tell (first application process whose bundle identifier starts with "com.adobe.PremierePro") to click menu item "Effects" of menu 1 of menu bar item "Window" of menu bar 1'], { timeout: 20000 }, () => r()));
  await T.sleep(400);
  info.greyedBefore = !(await C.readMenu()).some(x => x.enabled);
  const r1 = await C.apply(pick, { seqId });
  info.press = r1.summary;
  await T.sleep(500);
  T.assert(/2 selected clips made/.test(r1.summary), r1.summary);
  for (const i of [0, 2]) { const got = await labelOf(i); T.assert(got === pick, `clip ${i + 1} is now ${C.palette()[pick].name} (#${pick}), the menu ticks #${got}`); }
  T.assert(await labelOf(1) === middleBefore, 'the middle clip, not selected, kept its colour');
  await select([0, 2]); await T.sleep(300);

  // a different colour: the next one along
  const r2 = await C.apply('next', { seqId });
  info.next = r2.summary;
  await T.sleep(500);
  T.assert(r2.colour.i === (pick + 1) % 16, 'a different colour is the next along: ' + r2.summary);

  // each selected clip on its own has it; the middle one kept its own
  for (const i of [0, 2]) { const got = await labelOf(i); T.assert(got === (pick + 1) % 16, `clip ${i + 1} has the new colour (#${(pick + 1) % 16}), the menu ticks #${got}`); }
  T.assert(await labelOf(1) === middleBefore, 'the clip that wasn’t selected kept its colour');
  info.colours = { pressed: C.palette()[pick].name, then: C.palette()[(pick + 1) % 16].name, middle: C.palette()[middleBefore].name };
  return info;
} finally {
  if (keepLast == null) US.settings.set('clipColour.last', null); else US.settings.set('clipColour.last', keepLast);
  await US.host.call('deleteSequence', { seqId }).catch(() => {});
}
