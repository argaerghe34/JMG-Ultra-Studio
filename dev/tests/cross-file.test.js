// Follow-ups that crossed files (Dec 2026 review): one timecode rule for the panel (US.time, used by Markers too),
// what each clip is in Premiere's sequenceInfo (clipKind, as Resolve's), and the ES5 scan in dev/check-jsx.js.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { load, test, ROOT } = require('./harness');
const { ES5_ONLY } = require('./premiere-fake');
const US = load(['time', 'ui', 'app', 'js/tools/11-audio-kit.js', 'js/tools/35-markers-notes.js', 'js/tools/35-markers.js']);
const T = US.time;

test('US.time: timecode counts frames – 23.976 and 29.97 an hour in, drop-frame both ways, and Markers uses the same rule', () => {
  assert.strictEqual(T.toTC(3725.5, 25), '01:02:05:13');
  assert.strictEqual(T.toTC(3603.6, 23.976), '01:00:00:00', 'an hour of 23.976 timecode is 3603.6 s');
  assert.ok(Math.abs(T.parseTC('01:00:00:00', 23.976) - 3603.6) < 1e-6);
  assert.ok(Math.abs(T.parseTC('01:00:00', 23.976) - 3603.6) < 1e-6, 'hh:mm:ss is a timecode too');
  // 29.97 drop-frame: 00:01:00;02 is frame 1800 (two frame numbers skipped at the minute)
  assert.strictEqual(T.toTC(1800 / (30000 / 1001), 29.97, true), '00;01;00;02');
  assert.ok(Math.abs(T.parseTC('00;01;00;02', 29.97) - 1800 / (30000 / 1001)) < 1e-9, '";" means drop-frame');
  assert.ok(Math.abs(T.parseTC('00:01:00:02', 29.97, true) - 1800 / (30000 / 1001)) < 1e-9);
  for (const fps of [23.976, 25, 29.97, 59.94]) for (const drop of [false, true]) for (const s of [0, 1.5, 59.9, 600.3, 3601.2]) {
    const tc = T.toTC(s, fps, drop), back = T.parseTC(tc, fps, drop);
    assert.ok(Math.abs(back - s) <= 0.5 / fps + 1e-9, `${s} s at ${fps}${drop ? ' DF' : ''} → ${tc} → ${back}`);
    assert.strictEqual(US.markerKit.secToTC(s, fps, drop), tc, 'Markers writes it the same');
    assert.ok(Math.abs(US.markerKit.parseTime(tc, fps, drop) - back) < 1e-9, 'and reads it the same');
  }
  // what parseTC always read
  assert.strictEqual(T.parseTC('2:03'), 123); assert.strictEqual(T.parseTC('1h2m3s'), 3723); assert.strictEqual(T.parseTC('75.5'), 75.5);
  assert.strictEqual(T.parseTC('1:02:03.5'), 3723.5); assert.ok(isNaN(T.parseTC('abc'))); assert.ok(isNaN(T.parseTC('')));
});

test('Premiere sequenceInfo: each clip’s kind (adjustment, graphic, sequence, still, footage) – ES3, as Resolve’s', () => {
  const src = fs.readFileSync(path.join(ROOT, 'jsx', 'host.jsx'), 'utf8');
  const m = /function clipKind\(ti, pi, path\) \{[\s\S]*?\n    \}/.exec(src);
  assert.ok(m, 'clipKind is in host.jsx');
  assert.ok(/ci\.kind = clipKind\(ti, pi, ci\.path\)/.test(src), 'sequenceInfo sets it on every clip');
  const ctx = vm.createContext({});
  vm.runInContext(ES5_ONLY.map(p => `delete ${p};`).join('\n') + '\n' + m[0], ctx);
  const kind = (ti, pi, p) => ctx.clipKind(ti, pi, p);
  const item = o => Object.assign({ isAdjustmentLayer: () => false, isSequence: () => false }, o);
  assert.strictEqual(kind({ isMGT: () => true }, item(), '/a.mogrt'), 'graphic');
  assert.strictEqual(kind({}, null, ''), 'graphic', 'no project item');
  assert.strictEqual(kind({}, item({ isAdjustmentLayer: () => true }), ''), 'adjustment');
  assert.strictEqual(kind({}, item({ isSequence: () => true }), ''), 'sequence');
  assert.strictEqual(kind({}, item(), ''), 'graphic', 'a title or matte: no media file');
  assert.strictEqual(kind({}, item(), '/m/Logo.PNG'), 'still');
  assert.strictEqual(kind({}, item(), '/m/A001.mov'), 'footage');
  assert.strictEqual(kind({}, item({ isAdjustmentLayer: () => { throw new Error('old Premiere'); } }), '/m/A.mp4'), 'footage', 'an older Premiere without the call');
});

test('dev/check-jsx.js fails on an ES5-only call in jsx/, as the unit test does – so build.sh stops early', () => {
  const src = fs.readFileSync(path.join(ROOT, 'dev', 'check-jsx.js'), 'utf8');
  const re = new RegExp(/const ES5 = (\/.*\/);/.exec(src)[1].slice(1, -1));
  assert.ok(re.test('a.forEach(function (x) {})') && re.test('Object.keys(o)') && re.test('[1, 2].indexOf(2)'));
  assert.ok(!re.test('s.indexOf("x")'), 'a string’s indexOf is ES3');
  const r = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'dev', 'check-jsx.js')], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
});
