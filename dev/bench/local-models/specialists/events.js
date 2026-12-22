#!/usr/bin/env node
// A conversation with real laughs, claps and cries put between the turns at known times:  node events.js <esc50 folder> <samples.json> <out.wav> <out.json> [dev/test-media/audio]
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { SR, readWav, wavBytes, rms, gain, silence, join, trim } = require('../audio/wav.js');
const [ESC, SAMPLES, WAV, OUT] = process.argv.slice(2), files = JSON.parse(fs.readFileSync(SAMPLES)).files.filter(f => f.set === 'esc50');
const T = ['I remember standing by the window with a cup of tea, waiting for somebody to come in.', 'And then the baker from across the road walked in and bought three lamps.', 'It rained. We carried the last boxes out to the van and I locked the door.', 'My brother kept the books, and I did everything else for eleven years.'];
const say = (v, t) => { const f = OUT + '.tmp.wav'; execFileSync('say', ['-v', v, '--data-format=LEI16@16000', '-o', f, t]); const x = readWav(f); fs.unlinkSync(f); return trim(x); };
const level = (x, dB) => gain(x, dB - 20 * Math.log10(rms(x)));
const parts = [], truth = []; let at = 0; const add = x => { parts.push(x); at += x.length / SR; };
let i = 0; for (let n = 0; n < 5; n++) for (const label of ['laughing', 'clapping', 'crying baby']) {
  add(level(say(i % 2 ? 'Samantha' : 'Daniel', T[i % 4]), -24)); add(silence(0.3)); i++;
  const f = files.filter(f => f.label === label)[n], x = trim(readWav(path.join(ESC, f.file)), 0.01); const start = at; add(level(x, -24)); truth.push({ label, file: f.file, start: +start.toFixed(2), end: +at.toFixed(2) }); add(silence(0.3));
}
if (process.argv[6]) {   // instead: made music with real clapping between the songs (concert_set.wav's applause is made of noise)
  parts.length = truth.length = 0; at = 0; const M = f => level(readWav(path.join(process.argv[6], f)), -16), claps = files.filter(f => f.label === 'clapping').map(f => level(trim(readWav(path.join(ESC, f.file)), 0.01), -20));
  for (const [song, c] of [['music_120bpm.wav', [0, 1]], ['music_92bpm.wav', [2, 3]], ['music_120bpm.wav', [4, 0]]]) { add(M(song)); const start = at; for (const k of c) add(claps[k]); truth.push({ label: 'clapping', start: +start.toFixed(2), end: +at.toFixed(2) }); }
}
const y = join(...parts); for (let k = 0; k < y.length; k++) y[k] += (Math.random() - 0.5) * 0.002;
fs.writeFileSync(WAV, wavBytes(y)); fs.writeFileSync(OUT, JSON.stringify(truth)); console.log((y.length / SR).toFixed(1) + ' s', truth.map(t => t.label + ' ' + (t.end - t.start).toFixed(1)).join(', '));
