// Client notes in the real editor: an email read, its notes put on as markers, one ticked (its marker turns green), then
// carried to a new cut where the shot moved – and a picture saved for a marker. The project's own rounds of feedback and
// the settings are put back as they were.
const N = US.markerNotes, M = US.markerKit; T.assert(N && US.markerNotesUI, 'Client notes is loaded');
const BIN = 'Test – Markers', [X, Y] = await T.importOnce(['C001_sharp_static.mp4', 'C002_blurry.mp4'].map(f => T.media('concert', f)), BIN), notes = [];
const A = await T.freshSequence('Test – Notes A', X.id, BIN), B = await T.freshSequence('Test – Notes B', X.id, BIN);
await US.host.call('placeClips', { seqId: A.id, cursor: 0, clips: [{ id: X.id, in: 0, out: 4 }, { id: Y.id, in: 0, out: 3 }] });
await US.host.call('placeClips', { seqId: B.id, cursor: 0, clips: [{ id: Y.id, in: 0, out: 3 }, { id: X.id, in: 0, out: 4 }] });
const was = N.rounds().slice();
try {
  const s = await US.markerNotesUI.light(A.id); T.near(s.duration, 7, 0.1, 'the sequence, without its clips');
  const r = N.read('From: Sarah <s@example.com>\nDate: 15 Dec 2026\n\n0:01 too dark\n0:05 swap this', { fps: s.fps, zero: s.zero, drop: s.drop, duration: s.duration });
  T.assert(r.notes.length === 2 && r.from === 'Sarah', 'read: ' + JSON.stringify(r.notes));
  const round = { id: 'e2e', name: 'Round 1', from: r.from, date: r.date, source: r.source, seqId: A.id, seqName: A.name, notes: r.notes.map(n => Object.assign(n, { seqId: A.id, status: 'todo', color: 1, who: '' })) };
  const g = await US.host.call('addSequenceMarkers', { seqId: A.id, markers: round.notes.map(n => N.markerOf(round, n)), where: 'sequence' }); round.notes.forEach((n, i) => { n.guid = g[i]; });
  const xs = N.notesOn(A.id, [round]);
  const u = await US.host.call('updateMarkers', { seqId: A.id, markers: [{ guid: g[0], color: 0 }] }); round.notes[0].guid = u.guids[g[0]] || g[0];
  const now = await US.markerNotesUI.light(A.id); N.relink(xs, now.markers);
  T.assert(xs.every(x => !x.note.gone), 'each note has its marker: ' + JSON.stringify(now.markers)); T.assert(now.markers.find(m => m.guid === round.notes[0].guid).color === 0, 'green when done');
  T.assert(/Sarah · Round 1 · 15 Dec 2026/.test(now.markers[0].comment), 'the marker says whose note it is');
  const plan = N.carry(await US.host.call('sequenceInfo', { seqId: A.id }), await US.host.call('sequenceInfo', { seqId: B.id }), now.markers);
  T.assert(plan.every(p => p.state === 'sure'), 'both found: ' + JSON.stringify(plan.map(p => [p.state, p.why]))); T.near(plan[0].to, 4, 0.05, 'X now starts at 3 s'); T.near(plan[1].to, 1, 0.05, 'Y now starts at 0 s');
  await US.host.call('addSequenceMarkers', { seqId: B.id, where: 'sequence', markers: plan.map(p => ({ start: p.to, end: p.end, name: p.marker.name, comment: p.marker.comment, color: p.marker.color })) });
  T.assert((await US.markerNotesUI.light(B.id)).markers.length === 2, 'on the new cut');
  const p = await US.host.call('exportFrame', { seqId: B.id, seconds: plan[0].to, outBase: require('path').join(US.fsx.tempDir(), 'e2e-marker-' + Date.now()) }); T.assert(require('fs').statSync(p).size > 1000, 'a picture'); require('fs').unlinkSync(p);
  notes.push('read, ticked, carried, picture: ok');
} finally { N.save(was); }
return notes;
