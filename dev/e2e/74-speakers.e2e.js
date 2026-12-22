// Mac only (the interviews are made with the Mac's voices)
// Who is speaking, with the real model in the real editor: two made-up interviews (the same interviewer, another person
// answering in each; two men in one, which the built-in way takes for one person), heard by Nemotron 3 Diarization
// through the panel's own way of getting sound; then the built-in way on the same lines, to compare. Uses copies from
// the folder in the setting dev.modelsFrom (nemotron-3-diarization-v1 and nemo-speech-0.3.1 in it); without it, what is
// downloaded in Settings; without the model it is skipped and says so. Nothing is downloaded or sent. Story is put back.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const S = US.story, V = US.storyVoices, M = US.models, K = US.speakers, ID = 'nemotron-3-diarization';
T.assert(S && V && M && K, 'the engines are loaded');
if (process.platform !== 'darwin') return 'skipped: the interviews are made with the Mac’s voices';
const keys = ['understand.modelsDir', 'understand.speakersModel'], keep = keys.map(k => US.settings.get(k, '')), from = US.settings.get('dev.modelsFrom', '');
const DIR = path.join(fs.realpathSync(US.host.extensionDir()), 'dev', 'test-project', 'exports', 'speakers'); fs.mkdirSync(DIR, { recursive: true });
const Q = ['So tell me where you grew up.', 'And what happened after that?', 'How did you get involved?', 'What would you say to a new volunteer?'];
const ANS = ['I grew up in a small town in the north, near the river.', 'After that we moved to the city, and it took years to settle.', 'A friend took me along, and I have been there every week since.', 'Listen more than you talk, and bring a sense of humour.'];
function make(who) {
  const wav = path.join(DIR, `Speakers ${who}.wav`), m4a = wav.replace(/wav$/, 'm4a'), json = wav.replace(/wav$/, 'json');
  if (fs.existsSync(m4a) && fs.existsSync(json)) return { who, m4a, truth: JSON.parse(fs.readFileSync(json, 'utf8')) };
  const parts = [], truth = []; let t = 0;
  const quiet = s => { parts.push(new Float32Array(Math.round(s * 16000))); t += s; };
  quiet(0.5);
  Q.forEach((q, i) => { for (const [voice, text] of [['Daniel', q], [who, ANS[i]]]) { const f = path.join(DIR, 'say.wav'); cp.execFileSync('say', ['-v', voice, '-o', f, '--file-format=WAVE', '--data-format=LEI16@16000', text], { timeout: 30000 }); const b = fs.readFileSync(f), at = b.indexOf('data') + 8, n = Math.floor((b.length - at) / 2), d = new Float32Array(n); for (let k = 0; k < n; k++) d[k] = b.readInt16LE(at + k * 2) / 32768; fs.unlinkSync(f); truth.push({ start: t, end: t + n / 16000, who: voice, text }); parts.push(d); t += n / 16000; quiet(0.7); } });
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  fs.writeFileSync(wav, US.audio.wavBytes(all)); cp.execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', wav, m4a], { timeout: 30000 }); fs.unlinkSync(wav); fs.writeFileSync(json, JSON.stringify(truth));
  return { who, m4a, truth };
}
const st = S.loadState(), saved = JSON.parse(JSON.stringify({ transcripts: st.transcripts, speakers: st.speakers, voiceID: st.voiceID, scope: st.scope })), log = [];
try {
  if (from) US.settings.set('understand.modelsDir', from);
  M.setJob('speakers', ID); if (!K.on()) return 'skipped: ' + M.BUILTIN.models.find(m => m.id === ID).name + ' and its program aren’t on this computer';
  const ivs = ['Samantha', 'Rishi'].map(make), items = await T.importOnce(ivs.map(x => x.m4a), 'Test – Speakers'); T.assert(items.every(Boolean), 'the interviews imported');
  const fresh = () => { const st = S.state(); st.speakers = {}; delete st.voiceID; st.scope = { kind: 'all' }; st.transcripts = ivs.map((iv, i) => ({ key: 'e2e-' + iv.who, name: 'Speakers ' + iv.who, path: iv.m4a, itemId: items[i].id, lines: iv.truth.map((x, j) => ({ id: `e2e-${iv.who}-${j}`, start: x.start, end: x.end, speaker: '', text: x.text })) })); S.reindex(); S.save(); };
  // each person's voice is the one most of their lines have (the interviewer's over both interviews); the lines that aren't it: who, when, what they got, how sure
  const most = l => { const n = {}; for (const x of l) if (x.speaker) n[x.speaker] = (n[x.speaker] || 0) + 1; return Object.keys(n).sort((p, q) => n[q] - n[p])[0] || ''; };
  const wrong = () => { const ts = S.state().transcripts, by = (i, asks) => ts[i].lines.filter((l, j) => (ivs[i].truth[j].who === 'Daniel') === asks), ask = most(by(0, true).concat(by(1, true))); return ts.flatMap((t, i) => { const him = most(by(i, false)); return t.lines.filter((l, j) => (ivs[i].truth[j].who === 'Daniel' ? l.speaker !== ask : !him || l.speaker !== him || him === ask)).map(l => `${ivs[i].truth[t.lines.indexOf(l)].who} at ${l.start.toFixed(1)}–${l.end.toFixed(1)} s in ${ivs[i].who}’s interview: ${l.speaker ? `${l.speaker} (sure ${l.voiceSure})` : 'nobody clearly'}`); }); };
  const right = () => 16 - wrong().length, list = () => (wrong().length ? ` – wrong: ${wrong().join('; ')}` : '');
  for (const f of fs.existsSync(path.join(US.fsx.cacheDir(), 'speakers')) ? fs.readdirSync(path.join(US.fsx.cacheDir(), 'speakers')) : []) if (ivs.some(iv => f.startsWith(US.fsx.mediaKey(iv.m4a)))) fs.unlinkSync(path.join(US.fsx.cacheDir(), 'speakers', f));
  fresh(); let t0 = Date.now(); const r = await V.listen(US.jobs.testJob('speakers')); log.push(`model: ${right()} of 16 lines right, ${Math.round((Date.now() - t0) / 100) / 10} s – ${r.summary}${list()}`);
  // what the model heard, and how the sound was read: to tell a sound that was read differently from lines given wrongly
  if (right() < 15) { for (let i = 0; i < ivs.length; i++) { const h = await K.forItem({ id: items[i].id, path: ivs[i].m4a, name: ivs[i].who }, {}); log[0] += ` | heard in ${ivs[i].who}’s (${h.seconds.toFixed(2)} s of sound): ${h.turns.map(x => `${x.who}: ${x.start}–${x.end}`).join(', ') || 'nobody'}`; } }
  T.assert(right() >= 15, log[0]); T.assert(S.state().voiceID.by, 'the model did it');
  const ask = S.state().voiceID.interviewer, rishi = S.state().transcripts[1].lines[1].speaker; T.assert(ask && S.state().speakers[ask].name === 'Interviewer', 'the interviewer is found');
  S.state().speakers[rishi].name = 'Rishi'; t0 = Date.now(); await V.listen(US.jobs.testJob('speakers again')); T.assert(S.state().speakers[S.state().transcripts[1].lines[1].speaker].name === 'Rishi' && Date.now() - t0 < 5000, 'a second time: kept, and the name with it');
  T.assert(!fs.readdirSync(US.fsx.tempDir()).some(f => /^speakers-/.test(f)), 'no temporary sound left behind');
  const sent = US.ai.sent.list()[0]; if (US.ai.sent.on()) T.assert(sent && sent.feature === 'Who is speaking' && sent.provider === 'local', 'a line in What was sent to AI');
  V.undo(); T.assert(S.state().transcripts.every(t => t.lines.every(l => !l.speaker)), 'Undo puts every line back');
  M.setJob('speakers', ''); fresh(); await V.listen(US.jobs.testJob('built-in')); T.assert(!S.state().voiceID.by, 'Built-in chosen: today’s way'); log.push(`built-in: ${right()} of 16${list()}`);
} finally {
  const now = S.state(); Object.assign(now, saved); if (!saved.voiceID) delete now.voiceID; if (!saved.scope) delete now.scope; S.reindex(); S.save();
  keys.forEach((k, i) => US.settings.set(k, keep[i]));
}
return log.join(' | ');
