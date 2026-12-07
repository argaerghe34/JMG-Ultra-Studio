// Deliver › Other editors: media files read as they really are (js/tools/33-deliver-probe.js), and FCPXML that
// describes them that way – Final Cut Pro refuses to link a clip whose file doesn't match ("not compatible").
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const { load, test } = require('./harness');
const US = load(['js/tools/33-deliver-nlexml.js', 'js/tools/33-deliver-probe.js']);
const N = US.nleXml, P = US.mediaProbe;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-probe-'));

/* ---------- small QuickTime files, built box by box ---------- */
const u32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const u16 = (...v) => { const b = Buffer.alloc(2 * v.length); v.forEach((x, i) => b.writeUInt16BE(x, i * 2)); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(8 + body.length), Buffer.from(type, 'latin1'), body]); };
const full = (type, ver, flags, ...parts) => box(type, u32(((ver & 255) << 24) | flags), ...parts);
const hdlr = t => full('hdlr', 0, 0, u32(0), Buffer.from(t, 'latin1'), Buffer.alloc(12));
const mdhd = (scale, dur) => full('mdhd', 0, 0, u32(0, 0, scale, dur), u16(0, 0));
const tkhd = (on = true) => full('tkhd', 0, on ? 1 : 0, Buffer.alloc(80));
const entry = (fmt, body) => Buffer.concat([u32(16 + body.length), Buffer.from(fmt, 'latin1'), Buffer.alloc(6), u16(1), body]);
const stsd = e => full('stsd', 0, 0, u32(1), e);
const trak = (handler, scale, dur, stblKids, on) => box('trak', tkhd(on), box('mdia', mdhd(scale, dur), hdlr(handler), box('minf', box('stbl', ...stblKids))));
function video(w, h, scale, delta, frames) {
  const e = entry('avc1', Buffer.concat([u16(0, 0), u32(0, 0, 0), u16(w, h), Buffer.alloc(50)]));
  return trak('vide', scale, delta * frames, [stsd(e), full('stts', 0, 0, u32(1, frames, delta))]);
}
function sound(ch, rate, scale, dur, v2) {
  const body = v2 ? Buffer.concat([u16(2, 0), u32(0), u16(3, 16, 0xfffe, 0), u32(65536, 72), (() => { const b = Buffer.alloc(8); b.writeDoubleBE(rate); return b; })(), u32(ch, 0x7f000000, 16, 12, ch * 2, 1)])
    : Buffer.concat([u16(0, 0), u32(0), u16(ch, 16, 0, 0), u32(rate * 65536)]);
  return trak('soun', scale, dur, [stsd(entry(v2 ? 'lpcm' : 'sowt', body))]);
}
function timecode(scale, fdur, nFrames, frameNo, at, drop) {
  const e = entry('tmcd', Buffer.concat([u32(0, drop ? 1 : 0, scale, fdur), Buffer.from([nFrames, 0])]));
  return { at, sample: u32(frameNo), trak: off => trak('tmcd', scale, fdur, [stsd(e), full('stco', 0, 0, u32(1, off))]) };
}
/** a .mov: ftyp, mdat (with the timecode sample), moov – at the end, as cameras write it */
function mov(file, { tracks, tc, mvhdScale = 1000, mvhdDur = 0, pad = 4096 }) {
  const ftyp = box('ftyp', Buffer.from('qt  '), u32(0), Buffer.from('qt  '));
  const mdat = box('mdat', Buffer.alloc(pad), tc ? tc.sample : Buffer.alloc(0));
  const tcOff = ftyp.length + 8 + pad;
  const moov = box('moov', full('mvhd', 0, 0, u32(0, 0, mvhdScale, mvhdDur), Buffer.alloc(80)), ...tracks, ...(tc ? [tc.trak(tcOff)] : []));
  fs.writeFileSync(file, Buffer.concat([ftyp, mdat, moov]));
  return file;
}
function wav(file, { ch = 2, rate = 48000, seconds = 1, timeRef = null }) {
  const bytes = rate * ch * 2 * seconds, parts = [];
  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(ch, 2); fmt.writeUInt32LE(rate, 4); fmt.writeUInt32LE(rate * ch * 2, 8); fmt.writeUInt16LE(ch * 2, 12); fmt.writeUInt16LE(16, 14);
  const chunk = (id, b) => { const h = Buffer.alloc(8); h.write(id, 0, 'latin1'); h.writeUInt32LE(b.length, 4); return Buffer.concat([h, b]); };
  parts.push(chunk('fmt ', fmt));
  if (timeRef != null) { const b = Buffer.alloc(602); b.writeBigUInt64LE(BigInt(timeRef), 338); parts.push(chunk('bext', b)); }
  parts.push(chunk('data', Buffer.alloc(bytes)));
  const body = Buffer.concat([Buffer.from('WAVE'), ...parts]);
  const h = Buffer.alloc(8); h.write('RIFF', 0); h.writeUInt32LE(body.length, 4);
  fs.writeFileSync(file, Buffer.concat([h, body]));
  return file;
}
// a 50p Panasonic-style file: 4K, four mono sound streams, timecode 01:45:25:10 counted in 25 a second
const PANA = () => mov(path.join(dir, 'P1000157.MOV'), { tracks: [video(3840, 2160, 50000, 1000, 2304), ...[1, 2, 3, 4].map(() => sound(1, 48000, 48000, 48000 * 46.08))], tc: timecode(50000, 1000, 25, (1 * 3600 + 45 * 60 + 25) * 25 + 5, 0) });

test('nle-probe: a 50p camera file with four mono sound streams and its own timecode', () => {
  const p = P.probe(PANA());
  assert.deepStrictEqual([p.hasVideo, p.hasAudio, p.audioSources, p.channels, p.streamChannels, p.sampleRate], [true, true, 4, 4, [1, 1, 1, 1], 48000]);
  assert.deepStrictEqual([p.width, p.height], [3840, 2160]);
  assert.deepStrictEqual(p.rate, { n: 50, d: 1 });
  assert.deepStrictEqual(p.durationSec, { n: 1152, d: 25 }, '46.08 s');
  assert.deepStrictEqual(p.tcStartSec, { n: 31626, d: 5 }, '01:45:25:10 at 50p = 6325.2 s (the timecode track counts 25 a second)');
});

test('nle-probe: 29.97 drop-frame timecode, a stereo QuickTime v2 sound, a switched-off track left out, moov after a large mdat', () => {
  const f = mov(path.join(dir, 'ntsc.mov'), { pad: 3 * 1024 * 1024, tracks: [video(1920, 1080, 30000, 1001, 300), sound(2, 48000, 48000, 480480, true), sound(2, 48000, 48000, 480480, false).fill(0, 0, 0)], tc: timecode(30000, 1001, 30, 107892, 0, true) });
  const p = P.probe(f);
  assert.deepStrictEqual(p.rate, { n: 30000, d: 1001 });
  assert.deepStrictEqual([p.audioSources, p.channels], [2, 4]);
  assert.deepStrictEqual(p.tcStartSec, N.Q(107892 * 1001, 30000), '01:00:00;00 at 29.97');
  assert.strictEqual(p.tcDrop, true);
  const off = mov(path.join(dir, 'off.mov'), { tracks: [video(1920, 1080, 25, 1, 250), trak('soun', 48000, 480000, [stsd(entry('sowt', Buffer.concat([u16(0, 0), u32(0), u16(2, 16, 0, 0), u32(48000 * 65536)])))], false)] });
  assert.strictEqual(P.probe(off).hasAudio, false, 'a disabled sound track isn’t sound');
});

test('nle-probe: WAV and BWF (start from the time reference); unknown or missing files are null', () => {
  const w = P.probe(wav(path.join(dir, 'vo.wav'), { ch: 1, rate: 48000, seconds: 2 }));
  assert.deepStrictEqual([w.hasVideo, w.hasAudio, w.audioSources, w.channels, w.sampleRate], [false, true, 1, 1, 48000]);
  assert.deepStrictEqual(w.durationSec, { n: 2, d: 1 });
  assert.strictEqual(w.tcStartSec, null);
  const b = P.probe(wav(path.join(dir, 'bwf.wav'), { ch: 2, timeRef: 48000 * 3600 }));
  assert.deepStrictEqual(b.tcStartSec, { n: 3600, d: 1 });
  fs.writeFileSync(path.join(dir, 'x.mxf'), Buffer.alloc(64, 6));
  assert.strictEqual(P.probe(path.join(dir, 'x.mxf')), null);
  assert.strictEqual(P.probe(path.join(dir, 'gone.mov')), null);
  const all = P.probeAll([path.join(dir, 'vo.wav'), path.join(dir, 'vo.wav'), path.join(dir, 'gone.mov')]);
  assert.deepStrictEqual(Object.keys(all).length, 2);
});

/* ---------- FCPXML from Premiere's XML when its channels were switched off ---------- */
const DTD = '/Applications/Final Cut Pro.app/Contents/Frameworks/Interchange.framework/Versions/A/Resources/FCPXMLv1_10.dtd';
function dtdOk(text) {
  if (!fs.existsSync(DTD)) return;
  try { cp.execFileSync('xmllint', ['--version'], { stdio: 'ignore' }); } catch (e) { return; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'us-dtd-')); fs.copyFileSync(DTD, path.join(d, 'f.dtd')); fs.writeFileSync(path.join(d, 'x.fcpxml'), text);
  cp.execFileSync('xmllint', ['--noout', '--dtdvalid', path.join(d, 'f.dtd'), path.join(d, 'x.fcpxml')], { stdio: 'pipe' });
}
/** Premiere 2027's XML of a selects sequence whose clips' sound channels were switched off: the file has no <audio> */
function premiereNoSound(file) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4"><sequence id="s1"><name>Selects</name><duration>145</duration><rate><timebase>50</timebase><ntsc>FALSE</ntsc></rate>
<timecode><rate><timebase>50</timebase><ntsc>FALSE</ntsc></rate><string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>
<media><video><format><samplecharacteristics><width>3840</width><height>2160</height></samplecharacteristics></format><track>
<clipitem id="c1"><name>01 – P1000157.MOV</name><enabled>TRUE</enabled><duration>2304</duration><rate><timebase>50</timebase><ntsc>FALSE</ntsc></rate><start>0</start><end>145</end><in>0</in><out>145</out>
<file id="f1"><name>P1000157.MOV</name><pathurl>${N.pathToUrl(file, true)}</pathurl><rate><timebase>50</timebase><ntsc>FALSE</ntsc></rate><duration>2304</duration>
<timecode><rate><timebase>50</timebase><ntsc>FALSE</ntsc></rate><string>01:45:25:10</string><frame>316260</frame><displayformat>NDF</displayformat></timecode>
<media><video><samplecharacteristics><width>3840</width><height>2160</height></samplecharacteristics></video></media></file></clipitem>
</track></video><audio><track/></audio></media></sequence></xmeml>`;
}
const asset = text => N.parseXml(text).kids.find(k => k.name === 'resources').kids.find(k => k.name === 'asset').attrs;

test('nle-probe: FCPXML describes each file as it is – sound Premiere left out is there, four mono streams, the file’s length', () => {
  const file = PANA(), tl = N.readXmeml(premiereNoSound(file));
  assert.strictEqual(tl.media.m1.hasAudio, false, 'Premiere’s XML says no sound');
  const before = N.write(tl, 'fcpxml');
  assert.strictEqual(asset(before.text).hasAudio, '0', 'without reading the file: what the edit says (what Final Cut Pro refused)');
  const probes = P.probeAll([file]);
  const w = N.write(tl, 'fcpxml', { probes });
  dtdOk(w.text);
  const a = asset(w.text);
  assert.deepStrictEqual([a.hasVideo, a.hasAudio, a.audioSources, a.audioChannels, a.audioRate, a.duration, a.start], ['1', '1', '4', '1', '48000', '1152/25s', '31626/5s']);
  const clip = N.parseXml(w.text); const ac = []; (function walk(n) { for (const k of n.kids) { if (k.name === 'asset-clip') ac.push(k.attrs); walk(k); } })(clip);
  assert.strictEqual(ac[0].srcEnable, 'video', 'the edit had no sound for it: picture only, as in Premiere');
  assert.strictEqual(ac[0].start, '31626/5s', 'clip starts inside the file');
  assert.ok(w.notes.includes('1 file is described as it really is (the edit said it had no sound or no picture), so Final Cut Pro can link it.'), w.notes.join(' | '));
  // compatibility mode: what can't be counted for sure is left for Final Cut Pro to read
  const c = asset(N.write(tl, 'fcpxml', { probes, compat: true }).text);
  assert.deepStrictEqual([c.hasAudio, c.audioSources, c.audioChannels], ['1', '4', undefined]);
});

test('nle-probe: a file that can’t be read – the edit’s values, or in compatibility mode never “no sound” and no channel guesses', () => {
  const tl = N.readXmeml(premiereNoSound('/Volumes/Gone/P1000157.MOV'));
  const w = N.write(tl, 'fcpxml', { probes: P.probeAll(['/Volumes/Gone/P1000157.MOV']) });
  assert.strictEqual(asset(w.text).hasAudio, '0');
  assert.ok(w.notes.some(n => /Compatibility mode/.test(n)), 'says to try compatibility mode');
  const c = N.write(tl, 'fcpxml', { probes: {}, compat: true });
  dtdOk(c.text);
  const a = asset(c.text);
  assert.deepStrictEqual([a.hasVideo, a.hasAudio, a.audioSources, a.audioChannels, a.audioRate], ['1', undefined, undefined, undefined, undefined]);
  const tl2 = N.readFcpxml(c.text);
  assert.strictEqual(tl2.video[0].clips.length, 1, 'still one clip');
});
