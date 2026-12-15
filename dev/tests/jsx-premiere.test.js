// Premiere commands (jsx/) run in Node against a stand-in Premiere (premiere-fake.js), in an engine without the ES5
// helpers ExtendScript lacks – so a command that throws, touches the wrong items or uses Array.indexOf fails here,
// not only in real Premiere. Covered: tidy.jsx (tidyAudit, tidyMove), audio.jsx (soundGain, soundDuck,
// lockedTracksWithClips), nle.jsx (projectTree). Their Resolve twins are in resolve-*.test.js.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { test, ROOT } = require('./harness');
const { makePremiere } = require('./premiere-fake');
const ok = r => { assert.ok(r.ok, 'the command failed: ' + JSON.stringify(r.error)); return r.data; };
const dB = v => 20 * Math.log10(v / 0.1778279410038923);   // Premiere's Level value -> dB

test('jsx fake: ES5-only helpers really are missing inside it (so the tests below would catch one)', () => {
  const P = makePremiere();
  assert.throws(() => require('vm').runInContext('[1, 2].indexOf(2)', P.ctx), /not a function/);
  assert.throws(() => require('vm').runInContext('" a ".trim()', P.ctx), /not a function/);
  assert.throws(() => require('vm').runInContext('Object.keys({})', P.ctx), /not a function/);
  assert.strictEqual(require('vm').runInContext('"abc".indexOf("c")', P.ctx), 2, 'String indexOf is ES3 and stays');
});

test('jsx tidy: tidyAudit marks used, unused, offline and sequences; tidyMove moves only the ids given, into a new bin', () => {
  const P = makePremiere(['jsx/tools/tidy.jsx']);
  const shoot = P.bin('Shoot');
  const a = P.clip('A.mp4', { dur: 10 }, shoot), b = P.clip('B.mp4', { dur: 10 }, shoot), c = P.clip('C.mp4', { dur: 10, offline: true });
  const s = P.sequence('Cut');
  P.place(s._v[0], a, 0, 0, 5);
  const audit = ok(P.call('tidyAudit'));
  const by = n => audit.items.find(i => i.name === n);
  assert.strictEqual(by('A.mp4').used, true);
  assert.strictEqual(by('B.mp4').used, false);
  assert.strictEqual(by('C.mp4').offline, true);
  assert.strictEqual(by('Cut').sequence, true);
  assert.strictEqual(by('A.mp4').bin, 'Shoot');
  assert.strictEqual(audit.sequences, 1);
  assert.strictEqual(ok(P.call('tidyMove', { ids: [b.nodeId, c.nodeId, 'n-missing'], binPath: 'JMG Ultra Studio/Unused' })), 2, 'a missing id is skipped');
  const jmg = P.root._kids.find(x => x.name === 'JMG Ultra Studio'), unused = jmg._kids.find(x => x.name === 'Unused');
  assert.deepStrictEqual(unused._kids.map(x => x.name), ['B.mp4', 'C.mp4']);
  assert.deepStrictEqual(shoot._kids.map(x => x.name), ['A.mp4'], 'the used clip stays where it was');
  assert.ok(P.root._kids.some(x => x.name === 'Cut'), 'the sequence is not moved');
});

test('jsx audio: soundGain changes every clip on the playing tracks, keyframes too, and holds at +6 dB', () => {
  const P = makePremiere(['jsx/tools/audio.jsx']);
  const a = P.clip('A.wav', { dur: 20, video: false }), m = P.clip('Muted.wav', { dur: 20, video: false });
  const s = P.sequence('Mix');
  const c1 = P.place(s._a[0], a, 0, 0, 5), c2 = P.place(s._a[0], a, 5, 5, 10, { level: 0.1778279410038923 * Math.pow(10, 4 / 20) });
  const c3 = P.place(s._a[0], a, 10, 10, 15);
  c3._level.setTimeVarying(true);
  const t0 = P.ctx.UStudio.timeObj(10), t1 = P.ctx.UStudio.timeObj(12);
  c3._level.addKey(t0); c3._level.addKey(t1); c3._level.setValueAtKey(t1, 0.1);
  const muted = P.place(s._a[1], m, 0, 0, 5); s._a[1]._muted = true;
  const r = ok(P.call('soundGain', { seqId: s.sequenceID, db: 3 }));
  assert.deepStrictEqual(r, { clips: 3, capped: 1, keyframed: 1 });
  assert.ok(Math.abs(dB(c1._level.getValue()) - 3) < 1e-6, 'plain clip +3 dB');
  assert.ok(Math.abs(dB(c2._level.getValue()) - 6) < 1e-6, 'held at +6 dB, not +7');
  assert.ok(Math.abs(dB(c3._level._keys[0].v) - 3) < 1e-6 && Math.abs(c3._level._keys[1].v - 0.1 * Math.pow(10, 3 / 20)) < 1e-9, 'every keyframe');
  assert.ok(Math.abs(dB(muted._level.getValue())) < 1e-9, 'a muted track is left alone');
});

test('jsx audio: soundDuck keys music under speech in the clip’s own time; a keyed clip or one without Volume is skipped', () => {
  const P = makePremiere(['jsx/tools/audio.jsx']);
  const mus = P.clip('Music.wav', { dur: 120, video: false });
  const s = P.sequence('Mix');
  const m1 = P.place(s._a[1], mus, 10, 30, 70);                 // starts at 10 s in the sequence, 30 s into the music
  const m2 = P.place(s._a[1], mus, 80, 0, 20); m2._level.setTimeVarying(true); m2._level.addKey(P.ctx.UStudio.timeObj(1));
  const m3 = P.place(s._a[0], mus, 0, 0, 5, { noVolume: true });
  const base = m1._level.getValue();
  const r = ok(P.call('soundDuck', { seqId: s.sequenceID, db: 12, clips: [
    { track: 1, index: 0, keys: [{ t: 12, duck: false }, { t: 12.5, duck: true }, { t: 20, duck: true }, { t: 20.5, duck: false }] },
    { track: 1, index: 1, keys: [{ t: 81, duck: true }] },
    { track: 0, index: 0, keys: [{ t: 1, duck: true }] }] }));
  assert.deepStrictEqual(r, { clips: 1, skipped: 2 });
  assert.deepStrictEqual(m1._level._keys.map(k => k.t), [32, 32.5, 40, 40.5], 'sequence 12 s = music 32 s');
  assert.ok(Math.abs(m1._level._keys[1].v - base * Math.pow(10, -12 / 20)) < 1e-12 && m1._level._keys[0].v === base && m1._level._keys[3].v === base);
  assert.strictEqual(m2._level._keys.length, 1, 'an already keyed clip is not touched');
  assert.ok(m3);
});

test('jsx audio: lockedTracksWithClips names only locked tracks that hold clips', () => {
  const P = makePremiere(['jsx/tools/audio.jsx']);
  const a = P.clip('A.mp4', { dur: 20 });
  const s = P.sequence('Cut');
  P.place(s._v[0], a, 0, 0, 5); P.place(s._a[1], a, 0, 0, 5);
  s._v[0]._locked = true; s._v[1]._locked = true; s._a[1]._locked = true;
  assert.deepStrictEqual(ok(P.call('lockedTracksWithClips', { seqId: s.sequenceID })), ['V1', 'A2']);
});

test('jsx nle: projectTree lists every bin (empty ones too), clips with their files, sequences with ids, the rest as other', () => {
  const P = makePremiere(['jsx/tools/nle.jsx']);
  const shoot = P.bin('Shoot'), day1 = P.bin('Day 1', shoot); P.bin('Empty');
  P.clip('A.mp4', { dur: 10 }, day1);
  P.clip('Title', { path: '' }, shoot);
  P.clip('Multi', { multicam: true }, shoot);
  const s = P.sequence('Edit', shoot);
  const t = ok(P.call('projectTree'));
  assert.strictEqual(t.name, 'P');
  assert.deepStrictEqual(t.bins, [['Shoot'], ['Shoot', 'Day 1'], ['Empty']]);
  const by = n => t.items.find(i => i.name === n);
  assert.deepStrictEqual(by('A.mp4'), { kind: 'clip', name: 'A.mp4', bin: ['Shoot', 'Day 1'], path: '/media/A.mp4' });
  assert.deepStrictEqual(by('Edit'), { kind: 'sequence', name: 'Edit', bin: ['Shoot'], seqId: s.sequenceID });
  assert.strictEqual(by('Title').kind, 'other');
  assert.strictEqual(by('Multi').why, 'multicam clip');
});

test('jsx: no ES5-only helpers anywhere in jsx/ (ExtendScript is ES3 – WINDOWS-REPORT: Array.indexOf broke Colour)', () => {
  const dir = path.join(ROOT, 'jsx'), files = ['host.jsx'].concat(fs.readdirSync(path.join(dir, 'tools')).filter(f => f.endsWith('.jsx')).map(f => 'tools/' + f));
  const bad = [];
  // array helpers by name (strings have indexOf in ES3, so .indexOf is only flagged on an array literal or a known array)
  const re = /\.(forEach|map|filter|reduce|reduceRight|some|every|find|findIndex|includes|trim|trimStart|trimEnd|startsWith|endsWith|padStart|repeat)\s*\(|\b(Object\.(keys|values|entries|assign|create)|Array\.(isArray|from))\s*\(|\]\s*\.\s*indexOf\s*\(/;
  for (const f of files) fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, '""');
    if (re.test(code)) bad.push(`jsx/${f}:${i + 1}: ${line.trim().slice(0, 120)}`);
  });
  assert.deepStrictEqual(bad, [], 'ES5-only calls (ExtendScript has none of them):\n' + bad.join('\n'));
});
