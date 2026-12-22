// Listen to delivery on this computer (US.deliveryNotes, US.delivery): what is measured in a line's sound against that
// speaker's own usual level – and nothing said about ordinary lines, silence, noise, unnamed or rarely heard speakers;
// the quick-checks model's guesses, from the sound alone, with their limits; no 1–5 number from a model here in the
// pill, Pro View, its sorting and filters, the note to the AI, Ask or Best lines, also from old records; Gemini's kept.
// Made voices and stand-in models: no model, no network.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const US = load(['time', 'audio', 'dsp', 'vision', 'transcript', 'ai', 'understand-models', 'understand', 'delivery-notes', 'delivery', 'ui', 'app',
  'js/tools/14-footage.js', 'js/tools/01-overnight.js', 'js/tools/22-story-board.js', 'js/tools/22-story-export.js', 'js/tools/22-story-timeline.js', 'js/tools/22-story-narrative.js', 'js/tools/22-story-moments.js', 'js/tools/22-story-ai.js',
  'js/tools/22-story-ask.js', 'js/tools/22-story-context.js', 'js/tools/22-story-glossary.js', 'js/tools/22-story-questions.js', 'js/tools/22-story-lines.js', 'js/tools/22-story.js', 'js/tools/22-story-delivery.js', 'js/tools/22-story-best.js']);
const N = US.deliveryNotes, D = US.delivery, P = D._pure, SR = 16000;
const job = { set() { return job; }, progress() { return job; }, busy() { return job; }, check() {} };

/** Lines said one after another by a made voice: [{who, hz, db, secs, text, hole (seconds of quiet in the middle), late, noise, none}] -> {data, lines} */
function talk(specs, { gap = 0.5 } = {}) {
  let t = 0.5; const lines = specs.map((s, i) => { const l = { id: 'l' + i, start: t, end: t + (s.secs || 3), speaker: s.who == null ? 'Ruth' : s.who, text: s.text || 'We opened the bakery on the corner of the old square.' }; t = l.end + (s.gap != null ? s.gap : gap); return l; });
  const data = new Float32Array(Math.ceil((t + 0.5) * SR)); let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1;
  for (let i = 0; i < data.length; i++) data[i] = rnd() * 0.0003;
  specs.forEach((s, k) => {
    const l = lines[k], hz = s.hz || 120 + (k % 3) * 3, amp = Math.pow(10, (s.db == null ? -23 + (k % 3) * 0.7 : s.db) / 20), mid = (l.start + l.end) / 2;
    if (s.none) return;
    for (let i = Math.round((l.start + (s.late || 0)) * SR); i < Math.round((l.end + (s.runs ? 0.6 : 0)) * SR); i++) {
      const at = i / SR; if (s.hole && Math.abs(at - mid) < s.hole / 2) continue;
      let v = 0; if (s.noise) v = rnd() * 1.4; else for (let h = 1; h < 10; h++) v += Math.sin(2 * Math.PI * hz * h * at) / h;
      data[i] += v * amp * (0.8 + 0.2 * Math.sin(2 * Math.PI * 4 * at));
    }
  });
  return { data, lines };
}
const notes = async (specs, o) => { const { data, lines } = talk(specs, o), m = await N.measure(data, SR, lines); return lines.map(l => (m[l.id] ? N.said(m[l.id].say) : null)); };
const usual = n => Array.from({ length: n }, () => ({}));

test('measured against the speaker’s own usual: only what stands out, in plain words; ordinary lines get nothing', async () => {
  const plain = await notes(usual(12));
  assert.deepStrictEqual(plain, Array(12).fill([]), 'nothing stands out, so nothing is said');
  const short = 'We came home.', got = await notes(usual(8).concat({ db: -34 }, { db: -12 }, { hz: 175 }, { hz: 85 }, { secs: 5, hole: 1.6 }, { late: 1.4, secs: 4 }, { secs: 1.6 }, { secs: 7 }));
  assert.deepStrictEqual(got.slice(0, 8), Array(8).fill([]));
  assert.deepStrictEqual(got.slice(8, 12), [['quieter than usual'], ['louder than usual'], ['higher voice than usual'], ['lower voice than usual']]);
  assert.deepStrictEqual([got[12], got[13]].map(x => x.filter(w => /pause|late/.test(w))), [['long pause'], ['starts late']]);
  assert.deepStrictEqual([got[14], got[15]], [['faster than usual'], ['slower than usual']]);
  assert.ok(!(await notes(usual(8).concat({ secs: 1.6, text: short })))[8].includes('faster than usual'), 'too few letters to tell a pace');
  assert.ok(!(await notes(usual(8).concat({ secs: 1.6, text: 'We opened the bakery on the corner in 1960.' })))[8].length, 'a number is said longer than it is written: no pace');
  const { data, lines } = talk(usual(8).concat({ db: -34 })), m = await N.measure(data, SR, lines);
  assert.ok(/^quieter than usual \(1\d(\.\d)? dB\)$/.test(N.saidMuch(m.l8.say)[0]), N.saidMuch(m.l8.say)[0]);
});

test('one speaker is never held against another, and a speaker with few lines, or with no name, has no “usual”', async () => {
  const two = await notes(Array.from({ length: 16 }, (_, i) => (i % 2 ? { who: 'Sam', hz: 210 + i % 3, db: -36 } : {})));
  assert.deepStrictEqual(two, Array(16).fill([]), 'Sam is quieter and higher than Ruth – which is Sam’s usual');
  assert.deepStrictEqual((await notes(usual(8).concat({ who: 'Interviewer', db: -38, hz: 220 })))[8], [], 'one line by someone else: nothing to compare it with');
  for (const who of ['', 'Unknown', '-']) assert.deepStrictEqual((await notes(usual(8).map(() => ({ who })).concat({ who, db: -36, secs: 5, hole: 1.6 })))[8], ['long pause'], 'nobody named: only what needs no comparison');
  assert.deepStrictEqual((await notes(usual(3).concat({ db: -36 })))[3], [], 'four lines are not enough');
});

test('nothing is made up on silence or noise, or for a line outside the sound', async () => {
  const { data, lines } = talk(usual(8).concat({ none: true }, { noise: true, db: -12 }));
  const m = await N.measure(data, SR, lines.concat({ id: 'gone', start: 9999, end: 10003, speaker: 'Ruth', text: 'x' }, { id: 'bad', start: 5, end: 5 }));
  assert.deepStrictEqual([m.l8, m.l9, m.gone, m.bad], [{ say: [], silent: true }, { say: [], voice: false }, undefined, undefined]);
  const dead = await N.measure(new Float32Array(SR * 10), SR, [{ id: 'a', start: 1, end: 4, speaker: 'R', text: 'words' }]);
  assert.deepStrictEqual(dead, { a: { say: [], silent: true } });
  assert.deepStrictEqual(await N.measure(new Float32Array(0), SR, []), {});
  // Stop
  await assert.rejects(() => { const x = talk(Array(200).fill({})); return N.measure(x.data, SR, x.lines, { check() { throw new US.UserError('CANCELLED'); } }); }, e => e.code === 'CANCELLED');
});

test('where speech runs on, there is no gap to cut in – shown with the line, but not a note on how it is said', async () => {
  const { data, lines } = talk([{}, { runs: true }, {}, {}], { gap: 0.6 }), m = await N.measure(data, SR, lines);
  assert.deepStrictEqual(lines.map(l => N.said(m[l.id].say, { cuts: true })), [[], ['no gap after it'], ['no gap before it'], []]);
  assert.deepStrictEqual(lines.map(l => N.said(m[l.id].say)), [[], [], [], []]);
});

test('the guesses: from the line’s sound alone, 5 seconds at a time, each with its own limit – unsure is nothing', async () => {
  assert.deepStrictEqual(Object.entries(N.GUESS.asks).map(([k, a]) => [k, a.word, a.least]), [['hesitant', 'hesitant', 0.7], ['laughing', 'laughing', 0.4]]);
  const { data, lines } = talk([{ secs: 12, text: 'SECRET WORDS' }]), l = lines[0], asked = [];
  const answers = (h, laugh) => q => (q.type === 'noul' ? { noul: h } : { probabilities: { talk: 1 - laugh, laughter: laugh } });
  const run = f => N.guess(data, SR, l, async (q, wav) => { asked.push([q, wav]); return f(q); });
  assert.deepStrictEqual(N.guessed(await run(answers(0.69, 0.39))), []);
  assert.strictEqual(asked.length, 6, 'twelve seconds: three pieces, two questions each');
  const pcm = wav => { const b = Buffer.from(wav, 'base64').subarray(44); return Array.from({ length: b.length / 2 }, (_, i) => b.readInt16LE(i * 2)); };
  assert.deepStrictEqual(pcm(asked[1][1]), pcm(asked[0][1]).reverse(), 'laughter is asked about on the sound played backwards: no words left to judge by');
  assert.ok(asked.every(([q, wav]) => !/SECRET/.test(JSON.stringify(q)) && Buffer.from(wav, 'base64').length <= 44 + SR * 2 * 5.1), 'never the words, never more than about 5 seconds');
  assert.deepStrictEqual(await run(answers(0.81, 0.6)), [['hesitant', 0.81], ['laughing', 0.6]]);
  assert.deepStrictEqual(await run(q => (q.criteria && q.criteria.laughter ? { probabilities: { laughter: 0.46, cough: 0.5 } } : {})), [], 'something else is likelier: not laughing');
  assert.deepStrictEqual(N._pure.piecesOf({ start: 0, end: 300 }, 400).length, N.GUESS.most, 'a very long line: a few pieces spread over it');
  assert.deepStrictEqual(await N.guess(new Float32Array(SR * 5), SR, { start: 0, end: 5 }, () => { throw new Error('asked about silence'); }), []);
  // the check: a model that hears something in a tone isn't believed
  assert.strictEqual(await N.check(SR, async () => ({ noul: 0.1, probabilities: { silence: 1 } })), '');
  assert.ok(/a tone: hesitant/.test(await N.check(SR, async () => ({ noul: 0.9, probabilities: {} }))));
});

/* ---------- through Story: records, and everything that shows or sends them ---------- */
const CTX0 = US.ctx, S = US.story;
function film(specs) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-dn-')), prproj = path.join(dir, 'Film.prproj'), media = path.join(dir, 'Ruth.mp4');
  fs.writeFileSync(prproj, 'x'); fs.writeFileSync(media, 'x' + Math.random());
  US.ctx = { project: { name: 'Film', path: prproj } }; D.reset(); S.loadState();
  const { data, lines } = talk(specs), st = S.state();
  st.transcripts = [{ key: 'ruth', name: 'Ruth.mp4', path: media, itemId: 'i', source: 'file', lines }]; st.glossary = []; S.reindex(); S.save();
  const keep = Object.assign({}, D.routes), calls = { quick: [], listen: 0 };
  D.routes.sound = async () => ({ data, sr: SR, duration: data.length / SR });
  D.routes.listen = async () => { calls.listen++; throw new Error('no listening model here'); };
  D.setOn(true);
  return { iv: D.interviews()[0], lines, calls, data, undo() { Object.assign(D.routes, keep); US.settings.set('delivery.quickHearing', {}); US.settings.set('delivery.hearing', {}); US.settings.set('delivery.bench', {}); US.ctx = CTX0; D.reset(); } };
}
const QUICK = { id: 'd1@1', label: 'd1', model: { id: 'd1', name: 'd1', version: '1' } };
const withQuick = () => Object.assign(D.plan(), { quick: QUICK });

test('with no model at all: measured, shown, sorted and sent as notes – and no number anywhere', async () => {
  const F = film(usual(8).concat({ db: -34 }, { secs: 5, hole: 1.6 }));
  try {
    assert.deepStrictEqual([D.plan().kind, D.plan().noWords], ['measured', 'model']);
    const r = await D.runAll(job, {});
    assert.ok(/1 interview measured on this computer \(no model\)/.test(r.summary), r.summary);
    assert.deepStrictEqual([F.calls.listen, D.needs(F.iv), D.status().state], [0, false, 'up-to-date']);
    assert.ok(/^Measured all 1 interview on this computer – no model$/.test(D.status().text), D.status().text);
    assert.strictEqual(D.note('l8'), ' [measured: quieter than usual]');
    assert.ok(/^ \[measured: long pause/.test(D.note('l9')) && D.note('l0') === '');
    const UI = US.storyDelivery, e = D.forLine('l8');
    assert.deepStrictEqual([UI.short(e), UI.short(D.forLine('l0')), e.score, UI.pill(S.lineOf('l0'))], ['quieter than usual', '', null, null]);
    assert.ok(/^Measured: quieter than usual \(\d+(\.\d)? dB\)\nNot a judgement of how good the line is\.$/.test(UI.titleOf(e)), UI.titleOf(e));
    // what the AI is told: the notes aren't quality, and there is no score
    const hint = D.promptHint(D.note('l8'));
    assert.strictEqual(hint, D.HINT_HERE);
    assert.ok(/None of it says how good a line is/.test(hint) && !/\d ?\/ ?5|better-delivered/.test(hint));
    assert.strictEqual(D.promptHint('[delivery 4/5 – warm; measured: long pause]'), D.HINT + ' ' + D.HINT_HERE);
    assert.strictEqual(D.promptHint('A line, measured: twice. No note.'), '');
    assert.ok(/2 lines have a note/.test(D.digestLine()) && /NO score/.test(D.digestLine()) && !/from 1 to 5|best-delivered/.test(D.digestLine()), D.digestLine());
    // Pro View
    const PV = US.proView, rows = F.lines.map((l, i) => ({ id: l.id, l, ids: [l.id], themes: [], who: 'Ruth', pos: i, delivery: D.forLines([l.id]) }));
    assert.deepStrictEqual(PV.sortRows(rows, 'delivery', 1, PV.SORT_KEYS).slice(0, 3).map(x => x.id), ['l8', 'l9', 'l0'], 'lines with something noted come together, in their own order – no best and worst');
    assert.deepStrictEqual(['noted', 'guess', '4', '3', 'low'].map(f => PV.byDelivery(rows, f).length), [2, 0, 0, 0, 0]);
    assert.ok(PV.hay(rows[8]).includes('quieter than usual') && !D.hasScores());
    // Best lines: never moved by it
    const u = US.storyBest.uses(F.lines);
    assert.deepStrictEqual([u.delivery.heard, u.delivery.noted, u.delivery.why], [0, 2, '']);
    const bp = US.storyBest._pure, q = () => ({ score: 0.6, reasons: [] });
    assert.strictEqual(bp.lineScore(F.lines[8], { q: q(), dlv: e }).score, bp.lineScore(F.lines[8], { q: q() }).score);
    const req = bp.requests(F.lines, { all: F.lines, withDelivery: true })[0].req;
    assert.ok(req.user[0].text.includes('[measured: quieter than usual]') && req.user[1].endsWith(bp.NOTES_HINT) && !/prefer lines that are said well/.test(req.user[1]));
    // best lines found earlier with a score made here: the number isn't shown any more; Gemini's is
    const old = { withDelivery: true, list: [{ reasons: ['heartfelt', 'said well (5/5, warm)'] }] };
    assert.deepStrictEqual([US.storyBest.reasonsOf(old, old.list[0]), US.storyBest.reasonsOf(Object.assign({ scores: 'cloud' }, old), old.list[0]).length], [['heartfelt'], 2]);
    // several lines as one
    assert.deepStrictEqual(D.measuredOf(D.forLines(['l8', 'l9'])).slice(0, 2), ['quieter than usual', 'long pause']);
  } finally { F.undo(); }
});

test('guesses: asked about every line with a voice, kept as they go, shown as “perhaps”; a model that hears things in silence isn’t used', async () => {
  const F = film(usual(6).concat({ none: true }, { noise: true }));
  try {
    let hear = 0.1; D.routes.quick = async (P1, q, wav) => { F.calls.quick.push(wav); return q.type === 'noul' ? { noul: hear } : { probabilities: { talk: 1, plain: 1 } }; };
    const Pl = withQuick(), check = await D.analyse(F.iv, { job, plan: Pl, keepGoing: () => false });
    assert.deepStrictEqual([check.more, !!check.rec.facts, check.rec.quick, D.quickHearing()['d1@1'].ok], [true, true, { v: N.GUESS.v, by: 'd1@1', label: 'd1', sig: check.rec.facts.sig, next: 0, total: 8, lines: {}, done: false }, true]);
    F.calls.quick.length = 0; hear = 0.8; let n = 0;
    const part = await D.analyse(F.iv, { job, plan: Pl, keepGoing: () => n++ < 3 });
    assert.deepStrictEqual([part.more, part.rec.quick.next, F.calls.quick.length], [true, 3, 6]);
    const all = await D.analyse(F.iv, { job, plan: Pl });
    assert.deepStrictEqual([all.rec.quick.done, F.calls.quick.length, D.needs(F.iv, Pl)], [true, 12, false], 'six lines, two questions each; the silent one and the noise are never asked about');
    assert.deepStrictEqual(Object.keys(all.rec.quick.lines), ['l0', 'l1', 'l2', 'l3', 'l4', 'l5']);
    assert.strictEqual(D.note('l0'), ' [a guess: hesitant]');
    assert.ok(US.storyDelivery.short(D.forLine('l0')) === 'perhaps hesitant' && /A model’s guess from the sound: hesitant – it can be wrong/.test(US.storyDelivery.titleOf(D.forLine('l0'))));
    assert.deepStrictEqual([D.forLine('l6').unheard, D.note('l6'), D.note('l7')], ['silent', '', '']);
    // another model for quick checks: only the guesses are made again
    const other = Object.assign({}, Pl, { quick: Object.assign({}, QUICK, { id: 'd2@1' }) });
    assert.deepStrictEqual(P.left(D.peek(F.iv.path), F.iv, other), { words: false, facts: false, quick: true });
    // it says it hears hesitation in near-silence: no guesses from it, and what it said before isn't shown
    US.settings.set('delivery.quickHearing', {}); await D.analyse(F.iv, { job, plan: Pl, force: true });
    assert.strictEqual(D.quickHearing()['d1@1'].ok, false);
    assert.ok(!D.peek(F.iv.path).quick && D.note('l0') === '' && D.peek(F.iv.path).facts);
  } finally { F.undo(); }
});

test('old records still read: a score made on this computer is left out, its words stay; Gemini’s score stays, and isn’t thrown away by going back to this computer', async () => {
  const F = film(usual(8).concat({ db: -34 }));
  const heard = [{ said: 'nu', tr: '', lang: 'Yiddish', meaning: 'well', had: 'new', kind: 'word', conf: 'sure' }];
  const old = (by, where) => ({ v: 2, by, label: where === 'cloud' ? 'Gemini 3.8 Flash' : 'Gemma', where, langs: 'hebrew,yiddish', sig: P.sigOf(F.iv.lines), next: 1, total: 1, done: true, missed: [],
    lines: Object.fromEntries(F.iv.lines.map((l, i) => [l.id, i === 8 ? { t: P.lineSig(l), start: l.start, end: l.end, score: 4, notes: ['clear', 'warm'], energy: 'medium', in: false, out: true, conf: 'sure', heard } : { t: P.lineSig(l), start: l.start, end: l.end, score: 3, notes: [], energy: '', in: true, out: true, conf: 'sure', heard: [] }])) });
  const put = r => { US.cache.set('delivery', P.keyOf(F.iv.path), r); D.reset(); };
  try {
    put(old('gemma@1', 'local'));
    const e = D.forLine('l8');
    assert.deepStrictEqual([e.score, e.notes, e.energy, e.in, e.heard.length, D.hasScores()], [null, [], '', true, 1, false]);
    assert.strictEqual(D.note('l8'), ' [says “nu” (Yiddish: well)]');
    assert.strictEqual(D.needs(F.iv), true, 'and it is measured now');
    await D.runAll(job, {});
    assert.strictEqual(D.note('l8'), ' [measured: quieter than usual; says “nu” (Yiddish: well)]', 'the words it heard are kept');
    put(old('cloud:gemini-3.8-flash', 'cloud'));
    assert.strictEqual(D.note('l8'), ' [delivery 4/5 – clear, warm, starts mid-word; says “nu” (Yiddish: well)]');
    await D.runAll(job, {});
    assert.strictEqual(D.note('l8'), ' [delivery 4/5 – clear, warm, starts mid-word; measured: quieter than usual; says “nu” (Yiddish: well)]');
    assert.strictEqual(D.hasScores(), true);
    const small = { on: true, where: 'local', kind: 'helper', id: 'gemma@1', label: 'Gemma', langs: P.langsOf(null), chunkSec: 30, model: { id: 'gemma' } };
    assert.strictEqual(D.needs(F.iv, small), false, 'a small model here doesn’t replace what Gemini heard');
    assert.strictEqual(P.entryOf({ where: 'local', lines: {} }, F.iv.lines[0]), null);
  } finally { F.undo(); }
});

/* ---------- several listeners in one record; the speakers; sound that starts part-way in ---------- */
const CLOUD = { on: true, where: 'cloud', kind: 'cloud', id: 'cloud:gemini-3.8-flash', label: 'Gemini 3.8 Flash', cloudModel: 'gemini-3.8-flash', langs: P.langsOf(null), chunkSec: 30 };
const HERE = { on: true, where: 'local', kind: 'helper', id: 'gemma@1', label: 'Gemma', langs: P.langsOf(null), chunkSec: 30, model: { id: 'gemma' } };
const idsIn = req => Array.from(req.user[0].matchAll(/^(\S+)\t[\d.]+–[\d.]+\t/gm)).map(m => m[1]);
/** Stand-in listeners: Gemini scores 4, the small model 5; what each was asked about is kept. */
function listeners(F) {
  const asked = { cloud: [], here: [], times: [] };
  D.routes.hearing = async () => ({ ok: true, at: 1, label: 'Gemma', detail: '' });
  D.routes.listen = async (Pl, req) => {
    if (req.schema === P.HEAR_SCHEMA) return { speech: true, text: S.state().transcripts[0].lines.map(l => l.text).join(' ') };
    const ids = idsIn(req), cloud = Pl.kind === 'cloud'; asked[cloud ? 'cloud' : 'here'].push(...ids); asked.times.push(...Array.from(req.user[0].matchAll(/^\S+\t([\d.]+–[\d.]+)\t/gm)).map(m => m[1]));
    return { lines: ids.map(id => ({ id, audible: 'yes', score: cloud ? 4 : 5, notes: ['warm'], energy: 'medium', cleanStart: true, cleanEnd: true, confidence: 'sure', heard: [] })), missed: [{ afterLine: ids[0], said: 'the bakery on the corner', transliteration: '', language: 'English', meaning: '', confidence: 'sure' }] };
  };
  return asked;
}
const scores = () => S.state().transcripts[0].lines.map(l => (D.forLine(l) || {}).score || 0).join('');

test('Gemini’s scores are never lost to a listener on this computer: a line changed, one added, other languages, a run stopped at its limit – only what is new or changed is listened to here', async () => {
  const F = film(usual(20)), st = S.state(), iv = () => D.interviews()[0];
  try {
    const asked = listeners(F);
    // stopped at its limit after the first piece
    let left = 1, part = await D.analyse(iv(), { job, plan: CLOUD, limit: { left: () => left, spend: () => { left = 0; } } });
    assert.deepStrictEqual([part.stopped, part.rec.done, asked.cloud.length > 3 && asked.cloud.length < 20], ['limit', false, true]);
    const paid = asked.cloud.slice();
    await D.analyse(iv(), { job, plan: HERE });
    assert.deepStrictEqual(asked.here, F.lines.map(l => l.id).filter(id => !paid.includes(id)), 'here only the lines Gemini hadn’t reached');
    assert.strictEqual(scores(), F.lines.map(l => (paid.includes(l.id) ? 4 : 0)).join(''), 'its scores are all there; the small model’s are nowhere');
    assert.deepStrictEqual([D.needs(iv(), HERE), D.scoredBy(), D.heardBy()], [false, ['Gemini 3.8 Flash'], ['Gemini 3.8 Flash', 'Gemma']]);
    // back to the cloud: it carries on with the rest – nothing is paid for twice
    asked.cloud.length = 0;
    assert.strictEqual(D.totals([iv()], 120, CLOUD).lines, 20 - paid.length, 'and the estimate counts only those');
    await D.analyse(iv(), { job, plan: CLOUD });
    assert.deepStrictEqual(asked.cloud, F.lines.map(l => l.id).filter(id => !paid.includes(id)));
    assert.strictEqual(scores(), '4'.repeat(20));
    // one line reworded and one added, back on this computer
    asked.here.length = 0; const ls = st.transcripts[0].lines;
    ls[3].text = 'We opened the shop instead of the old bakery.'; ls.push(Object.assign({}, ls[19], { id: 'new', start: ls[19].end + 0.1, end: ls[19].end + 0.45, text: 'So there you are.' })); S.reindex();
    await D.analyse(iv(), { job, plan: HERE });
    assert.deepStrictEqual([asked.here, scores()], [['l3', 'new'], '444' + '0' + '4'.repeat(16) + '0']);
    // other languages, and even “listen again”: what was paid for stays
    asked.here.length = 0;
    const other = Object.assign({}, HERE, { langs: P.langsOf({ arabic: true }) });
    await D.analyse(iv(), { job, plan: other }); await D.analyse(iv(), { job, plan: HERE, force: true });
    assert.deepStrictEqual([asked.here, scores()], [['l3', 'new', 'l3', 'new'], '444' + '0' + '4'.repeat(16) + '0']);
    // a piece never runs over a line that is known already, and what was missed isn't noted twice
    assert.deepStrictEqual(P.pieces([{ id: 'a', start: 1, end: 3 }, { id: 'b', start: 4, end: 6 }, { id: 'c', start: 7, end: 9 }], 20, { skip: new Set(['b']) }).map(p => [p.start, p.end, p.lines.map(l => l.id).join('')]), [[0.5, 4, 'a'], [6.5, 9.5, 'c']]);
    const after = D.peek(iv().path).missed.map(m => m.after); assert.strictEqual(new Set(after).size, after.length);
  } finally { F.undo(); }
});

test('an answer that can’t be read isn’t asked for again and again; two small models: the newer one’s words replace the older’s', async () => {
  const F = film(usual(20)), iv = () => D.interviews()[0];
  try {
    const asked = listeners(F), ok = D.routes.listen; let n = 0;
    D.routes.listen = async (Pl, req) => { if (req.schema !== P.HEAR_SCHEMA && n++ === 1) throw new US.UserError('AI_FAILED', { title: 'The AI’s answer didn’t make sense.' }); return ok(Pl, req); };
    const r = await D.analyse(iv(), { job, plan: HERE });
    assert.deepStrictEqual([r.rec.done, r.rec.failed, D.needs(iv(), HERE)], [true, 1, false]);
    asked.here.length = 0; await D.analyse(iv(), { job, plan: Object.assign({}, HERE, { id: 'big@1', label: 'Big' }) });
    assert.deepStrictEqual([asked.here.length, D.heardBy()], [20, ['Big']]);
  } finally { F.undo(); }
});

test('telling the voices apart, joining or changing speakers: measured again against the right person – and nothing else is done again', async () => {
  const F = film(usual(8).concat(Array.from({ length: 8 }, () => ({ db: -36, hz: 210 }))).map(s => Object.assign({ who: 'Speaker 1' }, s))), iv = () => D.interviews()[0], ls = S.state().transcripts[0].lines;
  try {
    const asked = listeners(F), quick = []; D.routes.quick = async (p, q, wav) => { quick.push(wav); return { noul: 0.1, probabilities: { talk: 1 } }; };
    const Pl = Object.assign({}, HERE, { quick: QUICK });
    // two people under one name: lines stand out that shouldn't
    ls.slice(8).forEach((l, i) => { if (i < 5) l.speaker = 'Someone'; }); S.reindex();
    await D.analyse(iv(), { job, plan: Pl });
    assert.ok(D.note('l15').includes('quieter than usual'), D.note('l15'));
    const n = [asked.here.length, quick.length];
    ls.slice(8).forEach(l => { l.speaker = 'Voice 2'; }); S.reindex();
    assert.deepStrictEqual(P.left(D.peek(iv().path), iv(), Pl), { words: false, facts: true, quick: false });
    D.reset(); assert.ok(!/usual/.test(D.note('l15')), 'until then nothing is said about “usual”: ' + D.note('l15'));
    await D.analyse(iv(), { job, plan: Pl });
    assert.deepStrictEqual([asked.here.length, quick.length], n, 'no model was asked again');
    assert.ok(!/usual/.test(D.note('l15')) && !D.needs(iv(), Pl), D.note('l15'));
  } finally { F.undo(); }
});

test('sound rendered between a clip’s In and Out: lines are heard at the right moment, keep the recording’s times, and those outside it aren’t judged', async () => {
  const F = film(usual(9).concat({ db: -36 }, {}, {})), iv = () => D.interviews()[0], off = F.lines[1].start - 0.4, end = F.lines[10].start + 1;
  try {
    const asked = listeners(F), part = F.data.subarray(Math.round(off * SR), Math.round(end * SR)), quick = [];
    D.routes.sound = async () => ({ data: part, sr: SR, duration: part.length / SR, how: 'render', offset: off });
    D.routes.quick = async (p, q, wav) => { quick.push(wav); return { noul: 0.1, probabilities: { talk: 1 } }; };
    const r = (await D.analyse(iv(), { job, plan: Object.assign({}, HERE, { quick: QUICK }) })).rec;
    const inside = F.lines.slice(1, 10).map(l => l.id);
    assert.deepStrictEqual([Object.keys(r.facts.lines), asked.here, Object.keys(r.quick.lines)], [inside, inside, inside], 'the line before In, the one cut by Out and the one after it are left alone');
    assert.strictEqual(D.note('l9'), ' [measured: quieter than usual]');
    assert.ok(inside.every(id => r.facts.lines[id].say.length === (id === 'l9' ? 1 : 0)), JSON.stringify(r.facts.lines));
    assert.strictEqual(asked.times[0], '0.4–3.4', 'its place in the piece that was heard');
    assert.deepStrictEqual([r.lines.l1.start, r.lines.l1.end, r.missed[0].after, r.missed[0].at], [F.lines[1].start, F.lines[1].end, 'l1', F.lines[1].end], 'and the recording’s own times in what is kept');
    assert.strictEqual(D.needs(iv(), HERE), false);
  } finally { F.undo(); }
});

test('who scored is said from what was kept, not from what is chosen now: Best lines and the card', async () => {
  const F = film(usual(20)), iv = () => D.interviews()[0];
  try {
    listeners(F); await D.analyse(iv(), { job, plan: CLOUD });
    assert.strictEqual(D.settings().where, 'local', 'the project is on this computer now');
    const u = US.storyBest.uses(iv().lines).delivery;
    assert.deepStrictEqual([u.heard, u.where, u.label, D.forLine('l0').who], [20, 'cloud', 'Gemini 3.8 Flash', { where: 'cloud', label: 'Gemini 3.8 Flash' }]);
    const t = US.storyDelivery.scoresText(); assert.ok(/are Gemini 3\.8 Flash’s \(in the cloud\): a model’s opinion/.test(t), t);
    await D.runAll(job, {});
    assert.ok(/^Listened to all 1 interview with Gemini 3\.8 Flash$/.test(D.status().text), D.status().text);
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'tools', '22-story-delivery.js'), 'utf8');
    assert.ok(/D\(\)\.hasScores\(\) \? scoresText\(\)[^:]*: 'There is no score\.'/.test(src), '“There is no score” only when there is none');
  } finally { F.undo(); }
});
