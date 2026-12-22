// Quick effects keep your framing (1.3.48): a 1080 sequence with a 1080 clip and a 720p clip. Fit to frame changes
// only the 720p one (Premiere: Motion › Scale 150%; Resolve: the clip's Scaling set to Fit), Fill the frame likewise.
// Premiere: a punch-in then goes on a Transform effect – Motion keeps the fit, the Transform is at 110%; a second
// punch reuses it, Back to 100% takes it off and the fit stays; a slow zoom keyframes the Transform, not Motion.
const Q = US.quickfx; T.assert(Q, 'Quick effects is loaded');
const BIN = 'Test – Framing', NAME = 'Test – Framing';
const items = await T.importOnce([T.media('concert', 'C001_sharp_static.mp4'), T.media('interview', 'J001_spoken_interview.mp4')], BIN);
const seq = await T.freshSequence(NAME, items[0].id, BIN);
await US.host.call('placeClips', { seqId: seq.id, cursor: 0, clips: items.map(it => ({ id: it.id, in: 0, out: 4 })) });
await T.open(seq.id);
const p = id => Q.PRESETS.find(x => x.id === id) || (() => { throw new Error('no preset ' + id); })();
const read = async () => (await US.host.call('editRead', { seqId: seq.id })).video[0].clips;
const notes = [];
const fit = await Q.apply(p('fit'), { scope: 'all' }); notes.push('fit: ' + fit.summary);
if (US.app.is('resolve')) {
  const scaling = async () => US.host.call('devEval', { code: `const tl = R.needSeq(${JSON.stringify(seq.id)}); return tl.GetItemListInTrack('video', 1).map(ti => ti.GetProperty('Scaling'));` });
  let s = await scaling(); notes.push('Scaling after Fit: ' + JSON.stringify(s));
  T.assert(s[1] === 2 && s[0] !== 2, 'only the 720p clip set to Fit (2): ' + JSON.stringify(s) + ' – ' + fit.summary);
  const fill = await Q.apply(p('fill'), { scope: 'all' }); s = await scaling(); notes.push('Scaling after Fill: ' + JSON.stringify(s));
  T.assert(s[1] === 3, 'Fill the frame sets Fill (3): ' + JSON.stringify(s) + ' – ' + fill.summary);
  await Q.apply(p('punch110'), { scope: 'all' }); s = await scaling();
  const sc = (await read()).map(c => c.scale);
  T.assert(s[1] === 3 && sc.every(x => Math.abs(x - 110) < 0.6), 'a punch-in on top keeps Fill: ' + JSON.stringify([s, sc]));
  await Q.apply(p('reset'), { scope: 'all' });
} else {
  const fx = async i => (await US.host.call('clipEffects', { seqId: seq.id, kind: 'video', track: 0, start: (await read())[i].start }).catch(e => ({ error: e.message })));
  const motion = async () => (await read()).map(c => c.scale);
  let m = await motion(); notes.push('Motion scale after Fit: ' + JSON.stringify(m));
  T.assert(Math.abs(m[0] - 100) < 0.6 && Math.abs(m[1] - 150) < 0.6, 'only the 720p clip fitted, to 150%: ' + JSON.stringify(m) + ' – ' + fit.summary);
  // never stretched: the Transform's Scale Height and Scale Width hold the same value, or the same keyframes, on every clip
  const square = async (what, want) => {
    const got = JSON.parse(await US.host.rawEval(`(function(){ var ss=app.project.sequences, out=[]; for (var i=0;i<ss.numSequences;i++) if (ss[i].sequenceID==${JSON.stringify(seq.id)}) { var cl=ss[i].videoTracks[0].clips; for (var c=0;c<cl.numItems;c++) { var o={}; for (var k=0;k<cl[c].components.numItems;k++) { var co=cl[c].components[k]; if (!/Geometry2/i.test(String(co.matchName))) continue; for (var q=0;q<co.properties.numItems;q++) { var pr=co.properties[q], n=String(pr.displayName); if (!/^Scale/.test(n)) continue; var v=[]; if (pr.isTimeVarying()) { var ks=pr.getKeys()||[]; for (var j=0;j<ks.length;j++) v.push(Math.round(pr.getValueAtKey(ks[j])*10)/10); } else v.push(Math.round(pr.getValue()*10)/10); o[n]=v; } } out.push(o); } } return JSON.stringify(out); })()`) || '[]');
    notes.push(what + ' scale: ' + JSON.stringify(got));
    T.assert(got.length === 2 && got.every(o => { const h = o['Scale Height'] || o.Scale, w = o['Scale Width'] || h; return JSON.stringify(h) === JSON.stringify(want) && JSON.stringify(w) === JSON.stringify(want); }), what + ' – height and width both ' + JSON.stringify(want) + ': ' + JSON.stringify(got));
  };
  const pr = await Q.apply(p('punch110'), { scope: 'all' }); notes.push('punch110: ' + pr.summary); await square('punch-in', [110]);
  m = await motion();
  T.assert(Math.abs(m[1] - 150) < 0.6, 'the punch-in kept the fit on Motion: ' + JSON.stringify(m));
  const eff = (await US.host.call('editRead', { seqId: seq.id })).video[0].clips.map(c => c.effects);
  notes.push('effects: ' + JSON.stringify(eff));
  T.assert(eff.every(e => (e || []).some(n => /transform/i.test(typeof n === 'string' ? n : n.name))), 'a Transform effect on each clip: ' + JSON.stringify(eff));
  await Q.apply(p('punch120'), { scope: 'all' });
  const eff2 = (await US.host.call('editRead', { seqId: seq.id })).video[0].clips.map(c => (c.effects || []).filter(n => /transform/i.test(typeof n === 'string' ? n : n.name)).length);
  T.assert(eff2.every(n => n === 1), 'a second punch reuses the Transform: ' + JSON.stringify(eff2));
  const back = await Q.apply(p('reset'), { scope: 'all' }); notes.push('reset: ' + back.summary); await square('Back to 100%', [100]);
  m = await motion(); T.assert(Math.abs(m[1] - 150) < 0.6, 'Back to 100% left the fit: ' + JSON.stringify(m));
  const z = await Q.apply(p('zoomIn'), { scope: 'all' }); notes.push('zoomIn: ' + z.summary); await square('slow zoom', [100, 110]);
  m = await motion(); T.assert(Math.abs(m[1] - 150) < 0.6 && m.every(x => x != null), 'a slow zoom leaves Motion alone (not keyframed): ' + JSON.stringify(m));
  notes.push('Transform settings: ' + JSON.stringify(await fx(1)));
}
return notes.join(' · ');
