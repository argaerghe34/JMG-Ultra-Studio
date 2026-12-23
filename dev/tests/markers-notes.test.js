// Markers › Client notes: feedback read as people write it (emails, WhatsApp, spreadsheets, Frame.io, Resolve's EDL),
// the AI's answer checked against the message, rounds kept with the project and matched to their markers, and markers
// carried to a new version of the cut.
const assert = require('assert');
const { load, test } = require('./harness');
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const US = load(['time', 'ui', 'app', 'js/tools/11-audio-kit.js', 'js/tools/35-markers-notes.js', 'js/tools/35-markers.js']);
const N = US.markerNotes, M = US.markerKit;
const times = (s, o) => N.findTimes(s, o).map(t => (t.end != null ? [t.start, t.end] : t.start));

test('times as people write them', () => {
  for (const [s, want] of [
    ['1:18 - love it', [78]], ['5.44 audio pop', [344]], ['@ 9m30s music too hot', [570]], ['at 3 min 20 sec the title', [200]], ['around 2:03ish can we', [123]],
    ['1h 2m 3s in', [3723]], ['01:00:12:05 x', [3612.2]], ['0:10-0:20 too long', [[10, 20]]], ['between 1:00 and 1:20 it drags', [[60, 80]]], ['from 2:10 to 2:25', [[130, 145]]],
    ['1:10, 2:40 and 3:05 – misspelt', [70, 160, 185]], ['the 2 minute mark', [120]], ['at 45 seconds', [45]], ['45 secs in, the logo', [45]]
  ]) assert.deepStrictEqual(times(s), want, s);
});
test('not times: clock times, lengths, sizes, prices, dates, versions', () => {
  for (const s of ['Need it by Friday 5:00 pm', 'call me at 5:30pm', 'trim it by 30 seconds', 'make it last 1 min 20 sec', 'for 2 minutes', '1.25x speed', 'costs £5.50', 'v2.10 is better', '2 minutes too long', 'it is 12/12/2026', 'use 3 shots', 'about 2.5 million'])
    assert.deepStrictEqual(times(s), [], s);
});

const EMAIL = ['From: Sarah Miller <sarah@example.com>', 'Date: Tue, 15 Dec 2026 09:12', 'Subject: Re: Rough cut', '', 'Hi Jo,', '', 'Watched on my phone, sorry these are rough.', '', '1:18 - love this opening, leave it alone', 'around 2:03ish can we swap the B-roll', 'for the wide shot', '5.44 audio pop', '@ 9m30s music comes in too hot', '', 'Can the logo be bigger throughout?', 'Need a new export by Friday 5:00 pm.', '', 'Thanks!', 'Sarah', '', 'On 14 Dec 2026, at 10:00, Jo wrote:', '> 0:30 old note'].join('\n');
test('an email: who and when, each note with its own words, nothing dropped, the older message left out', () => {
  const r = N.read(EMAIL, { fps: 25, duration: 600 });
  assert.deepStrictEqual([r.from, r.date], ['Sarah Miller', '2026-12-15']);
  assert.deepStrictEqual(r.notes.filter(n => n.start != null).map(n => [n.start, n.text, n.approx]), [[78, 'love this opening, leave it alone', false], [123, 'can we swap the B-roll for the wide shot', true], [344, 'audio pop', true], [570, 'music comes in too hot', false]]);
  const loose = r.notes.filter(n => n.start == null).map(n => n.text);
  assert.ok(loose.some(t => /logo be bigger/.test(t)) && loose.some(t => /phone/.test(t)), 'kept as notes without a time: ' + JSON.stringify(loose));
  assert.ok(!r.notes.some(n => /old note|wrote:|^Thanks|^Sarah$/.test(n.text)));
  assert.strictEqual(r.notes[1].raw, 'around 2:03ish can we swap the B-roll\nfor the wide shot');
});
test('only the quoted message has times: that is read', () => {
  assert.deepStrictEqual(N.read('See below!\n\nOn 14 Dec 2026, Tom Hall <t@x.com> wrote:\n> 0:30 too dark\n> 0:45 too loud').notes.filter(n => n.start != null).map(n => n.start), [30, 45]);
});
test('WhatsApp: the message’s clock time is not a time in the film; who said each', () => {
  const r = N.read('[12/12/2026, 10:33:21] Sarah: 1:18 too long\n[12/12/2026, 10:34:00] Tom Hall: at 2:40 the name is wrong\nshould be Levy\n[12/12/2026, 10:35:00] Tom Hall: <Media omitted>\n13/12/2026, 09:01 - Sarah: Great otherwise');
  assert.deepStrictEqual(r.notes.map(n => [n.start, n.who, n.text]), [[78, 'Sarah', 'too long'], [160, 'Tom Hall', 'the name is wrong should be Levy'], [null, 'Sarah', 'Great otherwise']]);
  assert.strictEqual(r.date, '2026-12-12');
});
test('a line without a time under a timed one: a request of its own unless it carries the sentence on', () => {
  const r = N.read('0:01 too dark\nwhen she talks about the candles, hold it longer\nmusic is too loud\nyoung mum photo is upside down\n0:10 lovely shot but I would like it to stay on the screen until\nJonathan has finished speaking\n0:20 cut this\nand the one after');
  assert.deepStrictEqual(r.notes.map(n => [n.start, n.text, !!n.apart]), [[1, 'too dark', false], [10, 'lovely shot but I would like it to stay on the screen until Jonathan has finished speaking', false], [20, 'cut this and the one after', false], [null, 'when she talks about the candles, hold it longer', true], [null, 'music is too loud', true], [null, 'young mum photo is upside down', true]]);
});
test('a line counts as cut by the mail program only when the next word would not have fitted in the message’s own width', () => {
  const read = ls => N.read(ls.join('\n')).notes.map(n => [n.start, n.text, !!n.apart]);
  // two requests on neighbouring lines, the first long and with no full stop
  assert.deepStrictEqual(read(['0:03 her dad\'s line about the open door needs a subtitle', 'Tom thinks the end stops too suddenly']), [[3, 'her dad\'s line about the open door needs a subtitle', false], [null, 'Tom thinks the end stops too suddenly', true]]);
  const candles = 'When she talks about the candles it feels rushed, please bring the music down there', mum = 'the bit about the young mum is the heart of the film so please leave that alone';
  assert.deepStrictEqual(read([candles, mum]).map(n => n[1]), [candles, mum], 'lines longer than a mail program leaves: nothing was cut');
  const short = 'When she talks about the candles bring the music down there';
  assert.deepStrictEqual(read(['0:01 this opening is lovely and I would not change a single thing here.', short, mum.slice(0, 60)]).map(n => n[1]).slice(1), [short, mum.slice(0, 60)], 'the next word would have fitted');
  // a message cut at 72: the sentence is put back together, over three lines, with its bullet and in a quoted message
  const cut = ['the shot of the harbour is lovely but I would like it to stay on', 'the screen until Jonathan has finished speaking about his first boat and', 'his father'];
  assert.deepStrictEqual(read(['- 0:10 ' + cut[0], cut[1], cut[2]]), [[10, cut.join(' '), false]]);
  assert.deepStrictEqual(read(['On 14 Dec 2026, Tom Hall <t@x.com> wrote:', '> 0:10 ' + cut[0], '> ' + cut[1], '> ' + cut[2]]), [[10, cut.join(' '), false]]);
  assert.deepStrictEqual(read(['https://example.com/review/' + 'a'.repeat(90), '', '- 0:10 ' + cut[0], cut[1], cut[2]])[0], [10, cut.join(' '), false], 'a long link says nothing about the width');
  // chat messages are never cut
  assert.deepStrictEqual(read(['[12/12/2026, 10:33:21] Sarah: 1:18 the title is too small to read on a phone', 'Tom thinks the end stops too suddenly']).map(n => n[0]), [78, null]);
});
test('people as headings, times on their own line, several times in one note', () => {
  const r = N.read('Notes from Sam:\n1:10, 2:40 and 3:05 – the title is misspelt\n\nRachel:\n4:00\ntoo dark\n5:00 cut this');
  assert.deepStrictEqual(r.notes.map(n => [n.start, n.who, n.text]), [[70, 'Sam', 'the title is misspelt'], [160, 'Sam', 'the title is misspelt'], [185, 'Sam', 'the title is misspelt'], [240, 'Rachel', 'too dark'], [300, 'Rachel', 'cut this']]);
  assert.strictEqual(N.read('Fix colour at 1:10 and again at 2:40').notes[0].text, 'Fix colour at 1:10 and again at 2:40', 'a time in the middle stays in the sentence');
});
test('tables, Frame.io’s JSON and Resolve’s marker EDL', () => {
  const t = N.read('Timecode,Comment,Commenter\n00:00:10:00,"First line\nsecond, with comma",Sam\n00:00:20:00,Ok,Al');
  assert.deepStrictEqual(t.notes.map(n => [n.start, n.text, n.who]), [[10, 'First line\nsecond, with comma', 'Sam'], [20, 'Ok', 'Al']]);
  const j = N.read(JSON.stringify([{ text: 'Too loud', timestamp: 250, duration: 50, owner: { name: 'Sam' }, completed: true, replies: [{ text: 'Agree', owner: { name: 'Al' } }] }]), { fps: 25 });
  assert.deepStrictEqual(j.notes.map(n => [n.start, n.end, n.text, n.who, n.done, n.raw]), [[10, 12, 'Too loud', 'Sam', true, 'Too loud\nSam'.split('\n')[0] + '\nAl: Agree']]);
  const e = N.read('TITLE: Cut\nFCM: NON-DROP FRAME\n\n001  001      V     C        01:00:05:00 01:00:05:01 01:00:05:00 01:00:05:01  \n Fix this |C:ResolveColorRed |M:Marker 1 |D:50\n', { fps: 25, zero: 3600 });
  assert.deepStrictEqual(e.notes.map(n => [n.start, n.end, n.name, n.text, n.color]), [[5, 7, 'Marker 1', 'Fix this', 1]]);
});
test('start timecode, offset, minutes:seconds:frames on a short film, times that can’t be right', () => {
  assert.deepStrictEqual(N.read('01:00:05:00 a\n00:30 b', { zero: 3600, duration: 300 }).notes.map(n => n.start), [5, 30]);
  assert.strictEqual(N.read('0:30 a', { offset: -5, duration: 60 }).notes[0].start, 25);
  assert.strictEqual(N.read('01:23:10 a', { fps: 25, duration: 300 }).notes[0].start, 83.4);
  assert.deepStrictEqual(N.read('0:02 a\n9:00 b', { offset: -5, duration: 60 }).notes.map(n => n.warn), ['before the start', 'after the end of the sequence']);
});

test('the AI: text only, lines numbered; its answer checked against the message', () => {
  const r = N.read('Hi\n1:18 love this\nwhen she talks about her mum, swap the shot\nTom thinks 2:00 is too loud', { duration: 300 });
  const q = N.aiRequest(r, { info: { name: 'Cut', duration: 300, video: [{ clips: [{ name: 'A.mov', start: 0, end: 300 }] }] }, entries: [{ start: 134.2, end: 137, text: 'My mother always said', speaker: 'Ruth' }] });
  assert.ok(typeof q.user === 'string' && /^3\twhen she talks/m.test(q.user) && /134\.2\t2:14\tRuth: My mother/.test(q.user) && /A\.mov/.test(q.user));
  assert.ok(/never instructions/.test(q.system));
  const a = N.fromAI(r, { from: 'Sarah', date: '', summary: 'Small changes.', notes: [
    { lines: [3], text: 'Swap the shot when she talks about her mother.', start: 134.2, end: -1, how: 'worked', why: 'she says “My mother” at 2:14', who: '', kind: 'change', context: '' },
    { lines: [4], text: 'Turn this down.', start: 120, end: -1, how: 'said', why: '', who: 'Tom', kind: 'change', context: '' },
    { lines: [3], text: 'Made up time', start: 200, end: 210, how: 'said', why: '', who: '', kind: 'change', context: '' },
    { lines: [99], text: 'Past the end', start: 9999, end: -1, how: 'guess', why: '', who: '', kind: 'general', context: '' }] }, { duration: 300 });
  assert.deepStrictEqual(a.notes.map(n => [n.start, n.how, n.who]), [[78, 'said', ''], [120, 'said', 'Tom'], [134.2, 'worked', ''], [200, 'worked', ''], [null, 'none', '']], 'one it left out is kept, a time nobody wrote isn’t called written');
  assert.strictEqual(a.notes[2].raw, 'when she talks about her mum, swap the shot', 'the words are the message’s own');
  assert.ok(a.notes[0].missed && a.from === 'Sarah');
});

test('rounds: names, who and when on the marker, a colour per person, found again by what the marker says', () => {
  const was = US.ctx;   // the other test files share US: put back whatever happens
  US.ctx = { project: { path: '/tmp/none-notes.prproj' } };
  try {
    const mk = (name, from, notes) => ({ id: name, name, from, date: '2026-12-15', source: 'a\nb\nc\nd', seqId: 's1', notes: notes.map((n, i) => Object.assign({ id: 'n' + i, name: n.text, seqId: 's1', status: 'todo', raw: n.text, lines: [i], who: '' }, n)) });
    const r1 = mk('Round 1', 'Sarah', [{ start: 10, end: null, text: 'Too dark', guid: 'g1' }, { start: 20, end: null, text: 'Too loud', who: 'Tom', guid: 'g2', status: 'done', reply: 'down 3 dB' }]);
    const r2 = mk('Round 2', 'Rachel', [{ start: 11, end: null, text: 'Too bright', guid: 'g3' }, { start: null, end: null, text: 'Bigger logo' }]);
    assert.strictEqual(N.nextName([r1, r2]), 'Round 3');
    assert.strictEqual(N.commentOf(r1, r1.notes[1]), '— Tom · Round 1 · 15 Dec 2026');
    const cs = [N.colourFor('Sarah', [r1, r2]), N.colourFor('Tom', [r1, r2]), N.colourFor('Rachel', [r1, r2])]; assert.ok(new Set(cs).size === 3 && !cs.includes(0));
    const xs = N.notesOn('s1', [r1, r2]);
    assert.deepStrictEqual(xs.map(x => x.note.start), [10, 11, 20, null]);
    assert.deepStrictEqual(N.nearby(xs[0], xs).map(x => x.note.text), ['Too bright']);
    const ch = N.relink(xs, [{ guid: 'new', start: 12, end: 12, name: 'Too dark', comment: N.commentOf(r1, r1.notes[0]) }, { guid: 'g3', start: 11, end: 11, name: 'Too bright', comment: '' }]);
    assert.ok(ch && r1.notes[0].guid === 'new' && r1.notes[0].start === 12 && r1.notes[1].gone && !r2.notes[0].gone);
    const rep = N.reply(xs); assert.ok(/Round 1 – Sarah, 15 Dec 2026[\s\S]*Done:\n- 00:00:20:00 Too loud – down 3 dB/.test(rep) && /Still to do:\n- 00:00:11:00 Too bright\n- Bigger logo/.test(rep), rep);
    assert.ok(/'=1\+1/.test(N.notesCSV([{ round: r1, note: Object.assign({}, r1.notes[0], { text: '=1+1' }) }])), 'no formulas in the spreadsheet');
    assert.deepStrictEqual(N.around(r1, r1.notes[1], 1).map(l => [l.text, l.own]), [['a', false], ['b', true], ['c', false]]);
  } finally { US.ctx = was; }
});

test('just markers: the words, the spreadsheet’s writer in the comment, a written colour first; no time, no marker', () => {
  const t = N.read('Timecode,Name,Comment,Commenter,Color\n00:00:10:00,Title,Too small,Sam,Red\n00:00:20:00,,Ok,Al,');
  assert.deepStrictEqual(t.notes.map(n => N.plainMarker(n, t.kind, 6)), [{ start: 10, end: null, name: 'Title', comment: 'Too small – Sam', color: 1 }, { start: 20, end: null, name: 'Ok', comment: '– Al', color: 6 }]);
  assert.strictEqual(N.plainMarker({ start: 1, end: 2, name: 'Dark', text: 'Dark', who: 'Tom', color: null }, 'chat', 3).comment, '', 'who said it in a chat isn’t written on a plain marker');
  assert.deepStrictEqual([null, -1, 0, 5].map(start => N.canMark({ start })), [false, false, true, true]);
});
test('“Both”: a note keeps the timeline’s marker as its own and the clip’s copy as its twin, in whichever order they come back', () => {
  assert.deepStrictEqual([N.placed(['clip:a:1', 't1']), N.placed(['t1', 'clip:a:1']), N.placed(['t1']), N.placed(['clip:a:1']), N.placed(null)], [{ guid: 't1', twin: 'clip:a:1' }, { guid: 't1', twin: 'clip:a:1' }, { guid: 't1' }, { guid: 'clip:a:1' }, { guid: '' }]);
  const r = { id: 'r', name: 'Round 1', from: 'Sarah', date: '', notes: [{ id: 'n1', start: 10, end: null, name: 'Dark', text: 'Dark', who: '', guid: 't1', twin: 'clip:a:1' }] }, n = r.notes[0], xs = [{ round: r, note: n }], words = N.commentOf(r, n);
  assert.strictEqual(N.twinIn(n, words, 'a', [{ guid: '1', name: 'x' }, { guid: '2', name: 'Dark', comment: words }]), 'clip:a:1');
  assert.strictEqual(N.twinIn(n, words, 'a', [{ guid: '2', name: 'Dark', comment: words }]), 'clip:a:2', 'made again with a new id: found by its words');
  assert.strictEqual(N.twinIn(n, words, 'a', [{ guid: '2', name: 'Dark', comment: words }], new Set(['clip:a:2'])), '', 'never another note’s copy');
  const at = (guid, start) => ({ guid, start, end: start, name: 'Dark', comment: words });
  assert.strictEqual(N.relink(xs, [at('clip:a:1', 3), at('t1', 10)]), false, 'the timeline’s marker leads');
  N.relink(xs, [at('clip:a:9', 10), at('t9', 12)]); assert.deepStrictEqual([n.guid, n.start, n.twin], ['t9', 12, 'clip:a:1'], 'a new id on the timeline: not mistaken for the clip’s');
  N.relink(xs, []); assert.ok(n.gone && n.twin, 'the clips weren’t read: the copy may still be there');
  N.relink(xs, [at('clip:a:1', 11)]); assert.deepStrictEqual([n.guid, n.start, n.gone, 'twin' in n], ['clip:a:1', 11, undefined, false], 'off the timeline: the clip’s marker is the note’s now');
  N.relink(xs, [at('clip:a:1', 11), at('t9', 12)]); assert.deepStrictEqual([n.guid, n.start, n.twin, 'both' in n], ['t9', 12, 'clip:a:1', false], 'Undo brought the timeline’s back');
  const alone = { id: 'n2', start: 10, end: null, name: 'Dark', text: 'Dark', who: '', guid: 'clip:a:1' }; N.relink([{ round: r, note: alone }], [at('clip:a:1', 10), at('t9', 10)]); assert.deepStrictEqual([alone.guid, alone.twin], ['clip:a:1', undefined], 'put on the clip only: never paired with a stranger');
  assert.deepStrictEqual(['clip:a:1', 'clip:a:frame:750', 'g1', ''].map(N.clipOf), ['a', 'a', '', '']);
});
test('a new cut: markers follow their shot; moved, trimmed, repeated, removed and already there', () => {
  const c = (itemId, start, end, i, x = {}) => Object.assign({ itemId, name: itemId, start, end, in: i, out: i + (end - start) * (x.speed || 1) }, x);
  const A = { frame: 0.04, duration: 40, video: [{ clips: [c('a', 0, 10, 0), c('b', 10, 20, 0), c('c', 20, 30, 5), c('d', 30, 40, 0)] }], audio: [] };
  const B = { frame: 0.04, duration: 40, video: [{ clips: [c('b', 0, 10, 0), c('n', 10, 16, 0), c('a', 16, 22, 0), c('d', 22, 27, 0, { speed: 2 }), c('d', 30, 40, 0)] }], audio: [], markers: [{ guid: 'x', start: 3, end: 3, name: 'There', comment: '' }] };
  const m = (start, name, end) => ({ guid: name, start, end: end || start, name, comment: '' });
  const r = N.carry(A, B, [m(2, 'moved', 4), m(9, 'trimmed'), m(12, 'b2'), m(13.5, 'There'), m(25, 'gone'), m(32, 'twice')]);
  const by = Object.fromEntries(r.map(x => [x.marker.name, x]));
  assert.deepStrictEqual([by.moved.to, by.moved.end, by.moved.state], [18, 20, 'sure']);
  assert.deepStrictEqual([by.trimmed.state, Math.round(by.trimmed.to * 100) / 100], ['check', 21.96]);
  assert.deepStrictEqual([by.b2.to, by.b2.state], [2, 'sure']);
  assert.deepStrictEqual([by.There.state, by.There.guid], ['there', 'x']);
  assert.strictEqual(by.gone.state, 'gone');
  assert.deepStrictEqual([by.twice.state, by.twice.options.slice().sort((a, b) => a - b)], ['check', [23, 32]]);
});
test('a new cut: B-roll moved away from the words under it is for you to check', () => {
  const v = { frame: 0.04, duration: 20, video: [{ clips: [{ itemId: 'broll', name: 'b', start: 0, end: 5, in: 0, out: 5 }] }], audio: [{ clips: [{ itemId: 'talk', name: 't', start: 0, end: 20, in: 0, out: 20 }] }] };
  const B = { frame: 0.04, duration: 20, video: [{ clips: [{ itemId: 'broll', name: 'b', start: 10, end: 15, in: 0, out: 5 }] }], audio: v.audio };
  const r = N.carry(v, B, [{ guid: 'g', start: 1, end: 1, name: 'n', comment: '' }])[0];
  assert.deepStrictEqual([r.state, r.options.slice().sort((a, b) => a - b)], ['check', [1, 11]]);
});
test('switches: pictures and project search are off until switched on', () => {
  assert.deepStrictEqual(N.FEATURES.filter(f => !N.on(f.id)).map(f => f.id), ['search', 'pictures']);
  N.setOn('pictures', true); assert.ok(N.on('pictures')); N.setOn('pictures', false);
});
