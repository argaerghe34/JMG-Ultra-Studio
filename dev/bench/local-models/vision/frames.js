#!/usr/bin/env node
// Stills for bench.js: N evenly spread frames of each video, into <out>/<clip name>/<seconds>.jpg, with <out>/clips.json.
//   node frames.js --out DIR [--count 8] [--width 1280] [--ffmpeg PATH] video1.mp4 video2.mov …
// Point --out at a temp folder: the frames are never kept in the repository.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const A = { count: 8, width: 1280, ffmpeg: process.platform === 'darwin' && fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg' }, files = [];
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) A[a.slice(2)] = process.argv[++i]; else files.push(a); }
if (!A.out || !files.length) { console.error('usage: node frames.js --out DIR [--count 8] [--width 1280] video…'); process.exit(2); }
const probe = A.ffmpeg.replace(/ffmpeg(\.exe)?$/, 'ffprobe$1'), index = {};
for (const f of files) {
  const d = +execFileSync(probe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim();
  const name = path.basename(f), dir = path.join(A.out, name.replace(/\.[^.]+$/, ''));
  fs.mkdirSync(dir, { recursive: true });
  const n = +A.count;
  for (let i = 0; i < n; i++) {
    const t = Math.round(d * (i + 0.5) / n * 100) / 100;
    execFileSync(A.ffmpeg, ['-v', 'error', '-y', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', `scale='min(${A.width},iw)':-2`, '-q:v', '2', path.join(dir, t.toFixed(2).padStart(7, '0') + '.jpg')]);
  }
  index[path.basename(dir)] = { name, duration: d };
  console.log(`${name}: ${n} frames of ${d.toFixed(1)} s`);
}
fs.writeFileSync(path.join(A.out, 'clips.json'), JSON.stringify(index, null, 1));
