/* JMG Ultra Studio – Story: transcripts → search → themes → the wall → a sequence. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui, T = US.transcript;
  const path = require('path');

  US.addIcon('pin', 'M7 3h6l-1 5 3 3H5l3-3zM10 11v6');
  US.addIcon('eye', 'M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5zm8 2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z');
  US.addIcon('eyeoff', 'M3 3l14 14M8 5.3A8 8 0 0 1 10 5c5 0 8 5 8 5a14 14 0 0 1-2.5 3M5 6.5C3 8 2 10 2 10s3 5 8 5a7 7 0 0 0 3-.7');
  US.addIcon('note', 'M4 3h9l3 3v11H4zM7 8h6M7 11h6M7 14h3');
  US.addIcon('grip', 'M7 5h.01M13 5h.01M7 10h.01M13 10h.01M7 15h.01M13 15h.01');
  US.addIcon('left', 'M12 5l-5 5 5 5');
  US.addIcon('right', 'M8 5l5 5-5 5');
  US.addIcon('up', 'M5 12l5-5 5 5');
  US.addIcon('down', 'M5 8l5 5 5-5');
  US.addIcon('more', 'M5 10h.01M10 10h.01M15 10h.01');
  US.addIcon('star', 'M10 3l2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.8 5.8 16l.8-4.7L3.2 8l4.7-.7z');

  const SPEAKER_COLORS = ['#6b8bd6', '#1ebc9c', '#f1a33b', '#e46b8a', '#d38fd8', '#56a845', '#29a0d8', '#c9a87f', '#a593e0', '#e2d33a'];
  const binBase = () => US.settings.get('story.binBase') || 'JMG Ultra Studio/Story';
  // Resolve: transcripts come from Resolve's own transcription (its subtitles), lines play in the panel, theme names
  // and highlights are range markers (see resolve/host/story.js)
  const RES = US.app.is('resolve');
  const READ_FIRST = RES ? 'transcribe them with Resolve first (Story › 1 Interviews)' : 'read Premiere’s transcripts first';

  /* ================= colours & strength ================= */
  // Premiere label colours for themes, in a pleasant order; Yellow (15) is kept for the strongest lines by default.
  const THEME_PALETTE = [1, 2, 7, 6, 3, 5, 4, 12, 0, 10, 8, 11, 9, 14, 13, 15];
  // nearest of Premiere's 8 marker colours for each label colour
  const LABEL_TO_MARKER = { 0: 2, 1: 6, 2: 7, 3: 2, 4: 6, 5: 0, 6: 1, 7: 3, 8: 2, 9: 6, 10: 7, 11: 2, 12: 3, 13: 0, 14: 3, 15: 4 };
  const STRONG = 0.7; // same bar as the "strong" pill
  // the post-it board is switched off for now (its data and code stay, so it can come back): themes, narratives and
  // the paper edit stand in for it
  const BOARD = false;
  const strongLabel = () => US.settings.get('story.strongLabel', 15);
  const isStrong = l => !!l && T.quality(l).score >= STRONG;
  const labelHex = i => (US.ui.LABELS[i] || US.ui.LABELS[0]).hex;
  const labelName = i => (US.ui.LABELS[i] || US.ui.LABELS[0]).name;
  /** First palette colour not in use (and not the highlight colour). */
  function nextColour(used, avoid) {
    const u = new Set(used);
    for (const i of THEME_PALETTE) if (!u.has(i) && i !== avoid) return i;
    const pool = THEME_PALETTE.filter(i => i !== avoid);
    return pool[used.length % pool.length];
  }

  /* ================= state (one file per project) ================= */
  let state = null, statePath = '', lineById = new Map(), clipOfLine = new Map();
  const emptyState = () => ({ transcripts: [], speakers: {}, themes: [], wall: { columns: [] }, picked: [], whoIsWho: {}, glossary: [] });
  function storyFile(projectPath) { return path.join(US.fsx.dataDir, 'projects', US.fsx.hash(projectPath || 'none') + '-story.json'); }
  // the copy next to the project (22-story-sync.js), so the project opened on another computer has its Story
  let session = null;
  /* Resolve keeps a project in a database, not a file: Story asks the Resolve side once per project where its copy
     travels (storyProjectFile: a folder next to the project's media) and keeps this computer's copy under Resolve's
     project id. Until that answer is in, Story is empty and saves nothing (ready() waits for it). */
  let resRef = null, resAsk = null;
  const projectIdent = () => (US.ctx.project ? String(US.ctx.project.path || US.ctx.project.name || '') : '');
  function askResolveRef() {
    const ident = projectIdent();
    if (!ident) return Promise.resolve(null);
    if (resAsk && resAsk.ident === ident) return resAsk.p;
    const store = US.projectStore(ident);
    // the same question the project's store asks as the project opens (js/core/store.js: US.projectFolder)
    const p = (US.projectFolder ? US.projectFolder.ask(ident) : US.host.call('storyProjectFile', { prefer: store.get('storyFolder', '') || undefined })).then(r => {
      if (projectIdent() !== ident) return null;
      if (r.folder && r.folder !== store.get('storyFolder', '')) store.set('storyFolder', r.folder);   // so it doesn't move
      resRef = { ident, local: 'resolve:' + (r.id || ident), shared: r.path || '', reason: r.reason || '', folder: r.folder || '' };
      // the project's other Ultra Studio data travels in the same folder as its Story
      if (r.path) store.attach(US.projectStore.sharedFile(r.path));
      if (statePath !== resRef.local) { loadState(); US.bus.emit('story-replaced'); }
      return resRef;
    }, e => { if (resAsk && resAsk.ident === ident) resAsk = null; US.log('warn', 'Story couldn’t ask Resolve where this project’s Story goes', US.errors.explain(e).detail, 'story'); return null; });
    resAsk = { ident, p };
    return p;
  }
  // the project's folder chosen on Home: Story's copy moves there too (this computer's copy is kept and written there)
  US.bus.on('project-folder', f => {
    if (!RES || !resRef || !f || f.ident !== resRef.ident || (f.path || '') === resRef.shared) return;
    flushShared(); resAsk = null; resRef = null; statePath = '';   // nothing saved until it's loaded from the new place
    askResolveRef();
  });
  /** Await before changing Story (Resolve: the project's Story must be loaded first). */
  async function ready() { if (RES && US.ctx.project) await askResolveRef(); }
  /** -> {local, shared}: this computer's copy is keyed on local, the copy that travels sits beside shared. */
  function projectRef() {
    if (!RES) { const p = (US.ctx.project && US.ctx.project.path) || ''; return { local: p, shared: p }; }
    const ident = projectIdent();
    if (resRef && resRef.ident === ident) return resRef;
    askResolveRef();
    return { local: '', shared: '' };
  }
  function loadState() {
    const ref = projectRef(), p = ref.local;
    if (p === statePath && state) return state;
    flushShared();
    statePath = p;
    session = p && ref.shared && US.storySync ? US.storySync.open(ref.shared, storyFile(p)) : null;
    state = Object.assign(emptyState(), p ? (session ? session.state || {} : US.fsx.readJSON(storyFile(p), {})) : {});
    reindex(); ensureColours();
    if (session && session.other) { const other = session.other; setTimeout(() => offerOther(other), 300); }
    if (session && session.needsWrite) saveNow();   // stamped, so the next open knows the two copies match
    return state;
  }
  const saveNow = () => {
    if (!statePath || !state) return;
    if (session) session.stamp(state);
    try { US.fsx.writeJSON(storyFile(statePath), state); } catch (e) { US.ui.showError(e, { context: 'Saving Story' }); }
    if (session) saveShared();
  };
  const save = US.debounce(saveNow, 400);
  // a few seconds after the last change, so a synced drive isn't kept busy
  let sharedTimer = null;
  function saveShared() { clearTimeout(sharedTimer); sharedTimer = setTimeout(flushShared, 3000); }
  function flushShared() {
    if (sharedTimer == null || !session || !state) return;
    clearTimeout(sharedTimer); sharedTimer = null;
    const theirs = session.writeShared(state);
    if (theirs) setTimeout(() => offerOther(theirs), 0);
  }
  window.addEventListener('beforeunload', flushShared);
  if (document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) flushShared(); });
  /** Story was changed on two computers without the copies meeting: the newer one is open, the other was kept as a
      backup next to the project – offer it. */
  async function offerOther(other) {
    const S = US.storySync, mine = state, forPath = statePath;
    const pick = await US.ui.modal({
      title: 'Story was changed on two computers',
      body: US.h('div',
        US.h('p', `This project’s Story was changed on ${S.describe(mine)} and on ${S.describe(other)}, and the two copies didn’t meet in between.`),
        US.h('p', `Story has opened the newer one, from ${S.describe(mine)}. The other is kept as a backup in the “JMG Ultra Studio” folder next to the project, so nothing is lost.`)),
      buttons: [{ label: `Use the one from ${S.describe(other).split(',')[0]}`, value: 'other', kind: 'ghost' }, { label: 'Keep this one', value: 'keep', kind: 'primary' }]
    });
    if (pick !== 'other' || statePath !== forPath || state !== mine) return;
    try { US.fsx.writeJSON(S.backupName(session ? session.projectPath : forPath, mine), mine); } catch (e) { /* the copy on this computer is overwritten next */ }
    state = Object.assign(emptyState(), other);
    reindex(); ensureColours(); saveNow(); flushShared();
    US.log('info', `Story switched to the copy from ${S.describe(other)}; the other is kept as a backup`, '', 'story');
    US.bus.emit('story-replaced');
  }
  function reindex() {
    lineById = new Map(); clipOfLine = new Map(); linesIndex = new Map(); linesStamp++;
    // songs, other languages and noise left out (Story › 1 Interviews › Leave out songs and other languages)
    if (US.storyIgnore && (state.ignore || state.transcripts.some(t => t.ignored))) US.storyIgnore.partition(state.transcripts, state.ignore);
    for (const t of state.transcripts) t.lines.forEach((l, i) => { lineById.set(l.id, l); clipOfLine.set(l.id, t); linesIndex.set(l.id, i); });
    // names and terms spelt as the project's glossary says (from each line's original text, so it never doubles)
    if ((state.glossary && state.glossary.length) || allLinesRaw().some(l => l.orig != null)) GL().apply(allLinesRaw(), state.glossary || []);
  }
  const allLinesRaw = () => state.transcripts.flatMap(t => t.lines);
  const GL = () => US.storyGlossary;
  let linesIndex = new Map();
  // the names marked "keep out of AI" become placeholders in everything sent, for the open project
  if (US.ai && US.ai.setRedactions) US.ai.setRedactions(() => (state && state.glossary && state.glossary.some(e => e.hide) && US.storyGlossary ? US.storyGlossary.redactor(state.glossary) : null));
  /** Every theme and wall column gets a colour; a column that came from a theme shares the theme's colour. */
  function ensureColours() {
    const avoid = strongLabel();
    const used = state.themes.filter(t => t.label != null).map(t => t.label);
    for (const t of state.themes) if (t.label == null) { t.label = nextColour(used, avoid); used.push(t.label); }
    for (const c of state.wall.columns) {
      const th = c.themeId && state.themes.find(t => t.id === c.themeId);
      if (th) c.label = th.label;
      else if (c.label == null) { c.label = nextColour(used.concat(state.wall.columns.map(x => x.label).filter(x => x != null)), avoid); used.push(c.label); }
    }
  }
  function columnLabel(c) { const th = c.themeId && state.themes.find(t => t.id === c.themeId); return th ? th.label : c.label; }
  /** Change a colour on a theme or a column; theme and its column stay the same colour. */
  function setColour(target, idx) {
    target.label = idx;
    if (target.lineIds) { for (const c of state.wall.columns) if (c.themeId === target.id) c.label = idx; }
    else if (target.themeId) { const th = state.themes.find(t => t.id === target.themeId); if (th) th.label = idx; }
  }
  function allLines() { return state.transcripts.flatMap(t => t.lines); }
  /** Find's search: the lines' own words – and, for interviews translated into English, their English (22-story-english.js). */
  function searchLines(q, lines, o) { const r = T.search(q, lines, o); return US.storyEnglish && US.storyEnglish.searchMore ? US.storyEnglish.searchMore(q, lines, r, o) : r; }
  function speakerName(s) { return (state.speakers[s] && state.speakers[s].name) || s || 'Unknown speaker'; }
  /** Who said a line, for a caption under it: the speaker's name, or the clip when the transcript has no speaker names. */
  function whoSaid(l) { const n = speakerName(l.speaker); if (n !== speakerName('')) return n; const t = clipOfLine.get(l.id); return t ? t.name : ''; }
  function speakerColor(s) {
    if (!state.speakers[s]) state.speakers[s] = { name: s, color: Object.keys(state.speakers).length % SPEAKER_COLORS.length };
    return SPEAKER_COLORS[state.speakers[s].color % SPEAKER_COLORS.length];
  }

  // lines that came back different when transcripts were read again (for the summary)
  const readCount = { again: 0, changed: 0 };
  const readNote = () => readCount.changed ? ` · ${US.plural(readCount.changed, 'line')} read differently this time` : '';
  /** Add or replace a transcript. lines get ids unique across the project. */
  function addTranscript({ name, path: p, itemId, source, file, format, language, segments }) {
    const prefixOf = k => US.fsx.hash(k).slice(0, 5);
    let key = p || name;
    let lines = T.toLines(segments, prefixOf(key));
    // read before – maybe on another computer, where the clip's path is different: keep its key and line ids, so
    // themes, narratives and moments still find their lines
    const old = US.storySync ? US.storySync.matchTranscript(state.transcripts, { key, path: p, name, itemId, lines }) : state.transcripts.find(x => x.key === key);
    if (old && old.key !== key) { key = old.key; lines = T.toLines(segments, prefixOf(key)); }
    if (old && US.storySync) { const r = US.storySync.carryIds(old.lines.concat(old.ignored || []), lines); readCount.again++; readCount.changed += r.changed; }
    const t = { key, name, path: p || '', itemId: itemId || (old && old.itemId) || '', source, file: file || '', format: format || '', language: language || '', lines, added: Date.now() };
    const i = old ? state.transcripts.indexOf(old) : -1;
    if (i >= 0 && state.transcripts[i].summary) t.summary = state.transcripts[i].summary;   // kept while it still fits (summarySig)
    if (i >= 0) state.transcripts[i] = t; else state.transcripts.push(t);
    lines.forEach(l => speakerColor(l.speaker));
    return t;
  }

  /* ================= reordering (pure, used by buttons and dragging) ================= */
  function moveIn(arr, from, to) {
    if (from < 0 || to < 0 || from >= arr.length || to >= arr.length || from === to) return false;
    const [x] = arr.splice(from, 1); arr.splice(to, 0, x); return true;
  }
  /** where: 'left' | 'right' | index */
  function moveColumn(i, where) { const cols = state.wall.columns; return moveIn(cols, i, where === 'left' ? i - 1 : where === 'right' ? i + 1 : where); }
  /** where: 'up' | 'down' | 'top' | 'bottom'. Top stops below pinned cards (unless this card is pinned). */
  function moveCard(col, card, where) {
    const i = col.cards.indexOf(card);
    const firstFree = col.cards.filter(k => k.pinned && k !== card).length;
    const j = where === 'up' ? i - 1 : where === 'down' ? i + 1 : where === 'top' ? (card.pinned ? 0 : firstFree) : col.cards.length - 1;
    return moveIn(col.cards, i, j);
  }
  function moveCardToColumn(card, toCol) {
    const from = state.wall.columns.find(c => c.cards.includes(card));
    if (!from || from === toCol) return false;
    from.cards.splice(from.cards.indexOf(card), 1); toCol.cards.push(card); return true;
  }
  /** Pinned first, then the strongest lines, then the rest – each group keeps its order. */
  function strongestFirst(lineIds, pinned = new Set()) {
    const p = [], s = [], r = [];
    for (const id of lineIds) (pinned.has(id) ? p : isStrong(lineById.get(id)) ? s : r).push(id);
    return p.concat(s, r);
  }

  /* ================= how picky (S6) =================
     One setting decides which lines a theme (or Find more, Moments, the narrative pool, bins, the board) uses.
     Every line gets a "pass level": the pickiest setting at which it still qualifies. A setting keeps a prefix of the
     lines sorted by pass level, so Everything useful ⊇ Balanced ⊇ Only the best always holds. */
  const PICKY_LEVELS = { all: 0.1, balanced: 0.45, best: 0.85 };
  const PICKY_TEXT = {
    all: ['Everything useful', 'every line that touches the theme, including short and partial ones'],
    balanced: ['Balanced', 'good soundbites that match the theme'],
    best: ['Only the best', 'strong, complete sentences that match the theme closely']
  };
  /** The interviewer: named so in the transcript or in Story, or a question put to the speaker (transcripts without speaker names). */
  const isInterviewer = (line, qy = T.quality(line)) => T.isInterviewerLabel(line.speaker) || (!!line.speaker && T.isInterviewerLabel(speakerName(line.speaker))) || qy.reasons.includes('interviewer');
  // lines a story can't use as they stand: the interviewer, or a question (the speaker's own, or the interviewer's next one)
  const ASKS = ['question', 'starts with a question', 'ends with a question'];
  const notForStory = (line, qy = T.quality(line)) => isInterviewer(line, qy) || ASKS.some(r => qy.reasons.includes(r));
  function pickyDefaults() { return { s: PICKY_LEVELS.balanced, perInterview: 0, maxPerTheme: 0, interviewer: false, short: 'auto', minLen: 0, maxLen: 60 }; }
  /** Project setting, with a theme's own level on top. */
  function pickyFor(th) { return Object.assign(pickyDefaults(), (state && state.picky) || {}, th && th.picky && th.picky.s != null ? { s: th.picky.s } : {}); }
  function pickyLevel(s) { let best = 'balanced', d = 9; for (const [k, v] of Object.entries(PICKY_LEVELS)) if (Math.abs(v - s) < d) { d = Math.abs(v - s); best = k; } return d < 0.02 ? best : null; }
  /** The pickiest setting (0..1+) at which this line still qualifies; -Infinity when the options rule it out entirely. */
  function passLevel(line, rel, o) {
    const dur = line.end - line.start, qy = T.quality(line);
    if (!o.interviewer && isInterviewer(line, qy)) return -Infinity;
    if (dur < (o.minLen || 0) || dur > (o.maxLen || 1e9)) return -Infinity;
    const veryShort = qy.reasons.includes('very short'), partial = qy.reasons.includes('partial sentence');
    const short = dur < 3 || veryShort || partial;
    const shortCap = !short || o.short === 'yes' ? 9 : o.short === 'no' ? -Infinity : 0.3;
    // when short/partial lines are allowed, being short isn't held against their strength (the cap above decides where they show)
    const strength = qy.score + (short ? (veryShort ? 0.25 : 0) + (partial ? 0.12 : 0) : 0);
    return Math.min(rel / 0.6, (strength - 0.25) / 0.5, shortCap);
  }
  const pickyCap = o => (o.maxPerTheme > 0 ? o.maxPerTheme : Math.round(100 - 85 * o.s));
  /**
   * Which of these lines to use. relOf(id) -> 0..1 relevance; groupOf(id) -> interview key (for "at least N per interview").
   * manual: lines added by hand (always kept). passOf: how a line's pass level is worked out (Moments use their score).
   * Returns ids in their original order.
   */
  function pickLines(ids, { relOf = () => 1, groupOf = () => '', manual = new Set(), opts = pickyFor(null), passOf = passLevel } = {}) {
    const cand = [];
    ids.forEach((id, i) => { const l = lineById.get(id); if (!l) return; const p = passOf(l, relOf(id), opts); if (p > -Infinity || manual.has(id)) cand.push({ id, i, p, g: groupOf(id) }); });
    const ranked = cand.filter(c => c.p > -Infinity).sort((a, b) => b.p - a.p || a.i - b.i);
    const keep = new Set(ranked.filter(c => c.p >= opts.s).slice(0, pickyCap(opts)).map(c => c.id));
    if (opts.perInterview > 0) {
      const per = new Map();
      for (const c of ranked) { const n = per.get(c.g) || 0; if (n < opts.perInterview) { keep.add(c.id); per.set(c.g, n + 1); } }
    }
    for (const id of manual) keep.add(id);
    return cand.filter(c => keep.has(c.id)).sort((a, b) => a.i - b.i).map(c => c.id);
  }
  /** relevance of each line in a theme: stored scores, else from its order (best first). */
  function relevanceOf(th) {
    if (th.scores) return id => (th.scores[id] != null ? th.scores[id] : 0.5);
    const n = th.lineIds.length, idx = new Map(th.lineIds.map((id, i) => [id, i]));
    return id => 1 - 0.8 * (idx.get(id) || 0) / Math.max(1, n - 1);
  }
  const interviewOf = id => { const t = clipOfLine.get(id); return t ? t.key : ''; };
  /** The lines a theme uses at its pickiness (lines you added by hand always stay). */
  function effectiveLines(th, s) {
    const opts = pickyFor(th); if (s != null) opts.s = s;
    return pickLines(th.lineIds, { relOf: relevanceOf(th), groupOf: interviewOf, manual: new Set(th.manual || []), opts });
  }
  /** "Only the best: 24 lines – strong, complete sentences … · at least 2 per interview" */
  function describePicky(o, count, texts = PICKY_TEXT) {
    const lv = pickyLevel(o.s);
    const head = lv ? `${texts[lv][0]}: ${US.plural(count, 'line')} – ${texts[lv][1]}` : `Custom (${o.s < PICKY_LEVELS.balanced ? `between ${texts.all[0]} and ${texts.balanced[0]}` : `between ${texts.balanced[0]} and ${texts.best[0]}`}): ${US.plural(count, 'line')}`;
    const extra = [o.perInterview > 0 ? `at least ${o.perInterview} per interview` : '', o.maxPerTheme > 0 ? `at most ${o.maxPerTheme} per theme` : '', o.interviewer ? 'interviewer questions included' : '', o.short === 'yes' ? 'short and partial lines included' : o.short === 'no' ? 'short and partial lines left out' : '', o.minLen > 0 || o.maxLen < 60 ? `${o.minLen}–${o.maxLen} s long` : ''].filter(Boolean);
    return head + (extra.length ? ' · ' + extra.join(' · ') : '');
  }

  /* ================= themes you add yourself ================= */
  /** Offline: Story's search (words, roots, related words, near-misses); clear matches only. -> [{line, score}] */
  function themeMatches(theme, lines, { limit = 120 } = {}) {
    const r = T.search(theme, lines, { limit: 400 });
    if (!r.length) return [];
    const top = r[0].score, floor = Math.max(0.12, top * 0.2); // generous: “How picky” narrows it later
    return r.filter(x => x.score >= floor).slice(0, limit).map(x => ({ line: x.line, score: x.score, rel: x.score / top, hits: x.hits }));
  }
  const THEME_EXPAND_SCHEMA = { type: 'object', additionalProperties: false, required: ['phrases'], properties: { phrases: { type: 'array', items: { type: 'string' } } } };
  const SAI = () => US.storyAI;
  /** The short request for “ways people say it”: words and phrases interviewees might use about a theme or topic. */
  function expandRequest(what, kind, feature) {
    return {
      system: `You help a documentary editor find interview lines ${kind === 'theme' ? 'for a theme' : 'on a topic'}. List words and short phrases interviewees might actually say when talking about it – synonyms, concrete details, related places, people and feelings. Plain lowercase, no explanations.`,
      user: `${kind === 'theme' ? 'Theme' : 'Topic'}: ${what}\nGive 10–25 words or short phrases.`, schema: THEME_EXPAND_SCHEMA, maxTokens: 2000, effort: 'low', feature
    };
  }
  /**
   * What the AI reads, most promising first: lines that match the words (and related phrases), then – when the editor
   * lets the AI read more than that – the strongest other lines. n: how many (Infinity = all). -> [{line, score, hits}]
   */
  function rankCandidates(queries, lines, n) {
    const best = new Map();
    for (const q of queries) for (const r of T.search(q, lines, { limit: n === Infinity ? 2000 : Math.max(80, Math.min(2000, n)) })) { const had = best.get(r.line.id); if (!had || r.score > had.score) best.set(r.line.id, { line: r.line, score: r.score, hits: r.hits, q }); }
    const hits = Array.from(best.values()).sort((a, b) => b.score - a.score);
    if (hits.length >= n) return hits.slice(0, n);
    const rest = lines.filter(l => !best.has(l.id)).sort((a, b) => T.indexLine(b).q - T.indexLine(a).q);
    return hits.concat((n === Infinity ? rest : rest.slice(0, n - hits.length)).map(l => ({ line: l, score: 0, hits: [] })));
  }
  const OWN_PICK_SYSTEM = 'You help a documentary editor. From the interview lines, choose the ones that genuinely belong to the theme – clear, quotable lines first. Leave out lines that only share a word. Give each a score from 0 to 1 for how well it fits and a few words why. Only use ids from the list.';
  const FIND_PICK_SYSTEM = 'You help a documentary editor. From these interview lines, pick the ones that genuinely touch on the topic – directly or indirectly – and say in a few words why, with a score from 0 to 1 for how well it fits. Best first. Leave out lines that only share a word. Only use ids from the list.';
  const partOf = (k, n) => (n > 1 ? `\nThese are part ${k + 1} of ${n} of the interviews.` : '');
  const nameOfLine = l => (clipOfLine.get(l.id) || {}).name || '';
  /**
   * With AI: (1) words and phrases people use about the theme, (2) the lines to read (as many as How much the AI reads
   * allows), (3) the AI picks the lines that really fit, best first – in batches if there are many. Only the theme and
   * line text are sent. Falls back to offline if it picks none.
   */
  async function themeMatchesAI(theme, lines, { limit = 60, job, reads = readsFor('ownTheme') } = {}) {
    if (!US.ai || !US.ai.available()) throw new US.UserError('AI_KEY');
    if (ctxOn()) {
      // the shared transcript: the AI reads everything in scope (cached an hour) and picks – no word search first
      const batches = SAI().contextPicks(scopeTranscripts(lines), { system: OWN_PICK_SYSTEM, feature: 'Your own theme', maxTokens: 4000, task: () => `Theme: ${theme}\nChoose up to ${limit} lines, best first.` });
      job && job.set({ who: 'ai', msg: `${US.ai.label()} is choosing lines for “${theme}”` });
      const r = await SAI().runPicks(batches, { limit, job, nameOf: nameOfLine, label: `choosing lines for “${theme}”` });
      const out = r.picks.map(p => ({ line: p.line, score: p.rel, rel: p.rel, hits: [], reasons: p.reasons }));
      if (!out.length) return themeMatches(theme, lines, { limit });
      out.missing = r.missing;
      return out;
    }
    job && job.set({ who: 'ai', msg: `${US.ai.label()} is thinking of ways people talk about “${theme}”` });
    const ex = await US.ai.json(expandRequest(theme, 'theme', 'Your own theme'));
    const queries = [theme].concat((ex.phrases || []).map(String).filter(Boolean).slice(0, 25));
    const cands = rankCandidates(queries, lines, reads);
    if (!cands.length) return [];
    const batches = SAI().pickRequests(cands.map(c => c.line), { all: lines, system: OWN_PICK_SYSTEM, feature: 'Your own theme', maxTokens: 4000,
      task: (k, n) => `Theme: ${theme}\nChoose up to ${limit} of the lines above, best first.${partOf(k, n)}` });
    if (batches.length > 1 && US.ai.approveTotal) await US.ai.approveTotal(SAI().cost(batches.map(b => b.req)).usd, `Your own theme “${theme}” (${batches.length} requests)`);
    job && job.set({ who: 'ai', msg: `${US.ai.label()} is choosing from ${US.plural(cands.length, 'line')}` });
    const r = await SAI().runPicks(batches, { limit, job, nameOf: nameOfLine, label: `choosing lines for “${theme}”` });
    const byId = new Map(cands.map(c => [c.line.id, c]));
    const out = r.picks.map(p => Object.assign({}, byId.get(p.line.id), { rel: p.rel, reasons: p.reasons }));
    if (!out.length) return themeMatches(theme, lines, { limit });
    out.missing = r.missing;
    return out;
  }
  /* ---------- your themes, found in the same pass as the others ---------- */
  /** “Gratitude, first day in Israel; faith” -> ['Gratitude', 'first day in Israel', 'faith'] (no repeats) */
  function splitThemes(text) {
    const seen = new Set(), key = x => SAI().normName(x);
    return String(text || '').split(/[,;\n]+/).map(x => x.trim().replace(/\s+/g, ' ')).filter(x => x && !seen.has(key(x)) && seen.add(key(x)));
  }
  /** The editor's themes for Find themes: what they typed (kept with the project), else the ones they added before. */
  function ownThemeNames() {
    if (!state) return [];
    if (Array.isArray(state.ownThemes)) return state.ownThemes.slice();
    // a theme made from picked lines (before 1.2 it wasn't marked: every line in it was added by hand) isn't looked for
    const picked = t => t.picked || (t.manual && t.manual.length && t.lineIds.every(id => t.manual.includes(id)));
    return splitThemes(state.themes.filter(t => t.custom && !picked(t)).map(t => t.query || t.name).join('\n'));
  }
  /**
   * Your themes from a Find themes pass ([{name, lineIds, scores?, summary?}]) into Story's themes: a theme you had
   * already keeps its colour, name and the lines you added by hand. -> the themes
   */
  function applyOwnThemes(found, by) {
    const norm = SAI().normName, used = state.themes.map(t => t.label).filter(x => x != null), claimed = new Set();
    return found.map(r => {
      const old = state.themes.find(t => t.custom && !claimed.has(t) && norm(t.query || t.name) === norm(r.name));
      if (old) claimed.add(old);
      const manual = old && old.manual ? old.manual.filter(id => lineById.has(id)) : [];
      const ids = Array.from(new Set(r.lineIds.filter(id => lineById.has(id)).concat(manual)));
      const scores = r.scores || Object.fromEntries(r.lineIds.map((id, i) => [id, +(1 - 0.8 * i / Math.max(1, r.lineIds.length - 1)).toFixed(3)]));
      const th = Object.assign(old || { id: US.uid('U'), custom: true, keywords: [], label: nextColour(used, strongLabel()) },
        { name: old ? old.name : US.cap(r.name), query: r.name, lineIds: ids, scores, summary: r.summary || '', by: r.searched ? 'you' : by });
      if (manual.length) th.manual = manual;
      used.push(th.label);
      return th;
    });
  }
  /**
   * Find themes: your own themes and the others in ONE pass over the lines you chose to work on (with AI, one read –
   * a theme of yours it finds nothing for gets Story's own search). Found themes are replaced; your other themes stay.
   */
  async function findAllThemes(job, { useAI = false, own = ownThemeNames() } = {}) {
    const lines = await linesInScope(job), ai = !!(useAI && US.ai && US.ai.available());
    let mine, found;
    if (ai) {
      const all = await SAI().findThemes(lines, { limit: readsFor('themes'), max: 10, job, nameOf: nameOfLine, own, context: ctxOn() ? scopeTranscripts(lines) : null });
      mine = all.filter(t => t.own); found = all.filter(t => !t.own);
      Object.assign(found, { missing: all.missing, requests: all.requests });
      for (const t of mine) if (!t.lineIds.length) { const m = themeMatches(t.name, lines); Object.assign(t, { lineIds: m.map(x => x.line.id), scores: Object.fromEntries(m.map(x => [x.line.id, +x.rel.toFixed(3)])), searched: true }); }
    } else {
      job && job.set({ who: 'computer', msg: `Grouping ${US.plural(lines.length, 'line')}` }); await US.sleep(10);
      mine = own.map(name => { const m = themeMatches(name, lines); return { name, lineIds: m.map(x => x.line.id), scores: Object.fromEntries(m.map(x => [x.line.id, +x.rel.toFixed(3)])) }; });
      const taken = new Set(mine.flatMap(t => t.lineIds));
      found = T.themesOffline(lines.filter(l => !taken.has(l.id)), { max: 10 });
    }
    // a found theme with the same name as one of yours joins it
    const norm = SAI().normName;
    found = Object.assign(found.filter(t => { const m = mine.find(x => norm(x.name) === norm(t.name)); if (!m) return true; m.lineIds = Array.from(new Set(m.lineIds.concat(t.lineIds))); return false; }), { missing: found.missing, requests: found.requests });
    const yours = applyOwnThemes(mine, ai ? 'ai' : 'you');
    // another theme of yours with the same name (e.g. added twice) joins it, with the lines you added by hand
    const yourKey = new Map(yours.map(t => [norm(t.query || t.name), t]));
    const kept = state.themes.filter(t => {
      if (!t.custom || yours.includes(t)) return false;
      const same = !t.picked && yourKey.get(norm(t.query || t.name));
      if (!same) return true;
      const manual = (t.manual || []).filter(id => lineById.has(id));
      if (manual.length) { same.manual = Array.from(new Set((same.manual || []).concat(manual))); same.lineIds = Array.from(new Set(same.lineIds.concat(manual))); }
      return false;
    });
    // a found theme found again (same id) keeps its colour, a name you gave it and the lines you added by hand
    const olds = state.themes.filter(t => !t.custom), taken = new Set();
    for (const t of found) {
      const old = olds.find(o => !taken.has(o) && (o.id === t.id || norm(o.origName || o.name) === norm(t.name)));
      if (old) taken.add(old);
      t.origName = t.name;
      if (!old) continue;
      t.id = old.id;
      if (old.label != null) t.label = old.label;
      if (old.origName && old.name !== old.origName) t.name = old.name;
      const manual = (old.manual || []).filter(id => lineById.has(id));
      if (manual.length) { t.manual = manual; t.lineIds = Array.from(new Set(t.lineIds.concat(manual))); }
    }
    state.ownThemes = own.slice();
    state.themes = yours.concat(kept, found.map(t => Object.assign(t, { by: ai ? 'ai' : 'offline' })));
    ensureColours(); saveNow();
    return { yours, found, lines };
  }
  /** Add one more theme of yours without reading everything again (only lines that could be about it). */
  async function addCustomTheme(job, text, { useAI = false, limit } = {}) {
    const name = String(text || '').trim().replace(/\s+/g, ' ');
    if (!name) throw new US.UserError('BAD_INPUT', { title: 'Type a theme first.', action: 'For example “Gratitude” or “first day in Israel”.' });
    job && job.set({ who: useAI ? 'ai' : 'computer', msg: `Looking for lines about “${name}”` });
    const lines = await linesInScope(job);
    const matches = useAI && US.ai && US.ai.available() ? await themeMatchesAI(name, lines, { limit: limit || 60, job }) : themeMatches(name, lines, { limit: limit || 120 });
    if (matches.missing && matches.missing.length) US.ui.toast({ type: 'warn', title: 'Part of the interviews wasn’t read', text: SAI().missingNote(matches.missing), timeout: 15000 });
    const used = state.themes.map(t => t.label).concat(state.wall.columns.map(c => c.label)).filter(x => x != null);
    const th = { id: US.uid('U'), name: US.cap(name), custom: true, query: name, keywords: [], lineIds: matches.map(m => m.line.id), scores: Object.fromEntries(matches.map(m => [m.line.id, +m.rel.toFixed(3)])), by: useAI ? 'ai' : 'you', label: nextColour(used, strongLabel()) };
    state.themes.push(th);
    if (!ownThemeNames().some(x => x.toLowerCase() === name.toLowerCase())) state.ownThemes = ownThemeNames().concat(name);
    if (BOARD) state.wall.columns.push({ id: US.uid('c'), name: th.name, themeId: th.id, label: th.label, cards: effectiveLines(th).slice(0, 30).map(id => ({ lineId: id })) });
    saveNow();
    return th;
  }
  /** Look again for a theme you added (e.g. after more transcripts arrived); new matches are added at the end. */
  async function refreshCustomTheme(job, th, { useAI = false } = {}) {
    const q = th.query || th.name;
    const lines = await linesInScope(job);
    const matches = useAI && US.ai && US.ai.available() ? await themeMatchesAI(q, lines, { job }) : themeMatches(q, lines);
    th.scores = th.scores || {};
    for (const m of matches) th.scores[m.line.id] = Math.max(th.scores[m.line.id] || 0, +m.rel.toFixed(3));
    return addLinesToTheme(th, matches.map(m => m.line.id));
  }
  /** A theme (and wall column) from lines you picked. */
  function newThemeFrom(name, ids) {
    const used = state.themes.map(t => t.label).concat(state.wall.columns.map(c => c.label)).filter(x => x != null);
    const th = { id: US.uid('U'), name: US.cap(name || 'New theme'), custom: true, picked: true, query: name, keywords: [], lineIds: ids.filter(id => lineById.has(id)), manual: ids.filter(id => lineById.has(id)), by: 'you', label: nextColour(used, strongLabel()) };
    state.themes.push(th);
    if (BOARD) state.wall.columns.push({ id: US.uid('c'), name: th.name, themeId: th.id, label: th.label, cards: th.lineIds.map(id => ({ lineId: id })) });
    saveNow();
    return th;
  }
  /** Lines in/out of a theme; its wall column follows. Returns how many were added. */
  function addLinesToTheme(th, ids, { manual = false } = {}) {
    const have = new Set(th.lineIds);
    const add = ids.filter(id => lineById.has(id) && !have.has(id) && have.add(id));
    th.lineIds.push(...add);
    if (manual) { th.manual = Array.from(new Set((th.manual || []).concat(ids.filter(id => lineById.has(id))))); }
    const col = state.wall.columns.find(c => c.themeId === th.id);
    if (col) { const onWall = new Set(state.wall.columns.flatMap(c => c.cards.map(k => k.lineId))); add.filter(id => !onWall.has(id)).forEach(id => col.cards.push({ lineId: id })); }
    saveNow();
    return add.length;
  }
  function removeLineFromTheme(th, id) {
    th.lineIds = th.lineIds.filter(x => x !== id);
    if (th.manual) th.manual = th.manual.filter(x => x !== id);
    const col = state.wall.columns.find(c => c.themeId === th.id);
    if (col) col.cards = col.cards.filter(k => k.lineId !== id);
    saveNow();
  }

  /* ================= what to work on ================= */
  /* Themes, Find, Find more and Moments read the lines chosen here: every interview, some of them, or the lines heard
     in a sequence (e.g. the editor's selects) – optionally only between its In and Out points.
     state.scope = {kind: 'all'|'interviews'|'sequence', keys, seqId, seqName, inOut, ids, range, at} */
  function scopeOf() { return Object.assign({ kind: 'all', keys: [], ids: [] }, state && state.scope); }
  function scopeLines() {
    const s = scopeOf();
    if (s.kind === 'interviews') { const keys = new Set(s.keys); return state.transcripts.filter(t => keys.has(t.key)).flatMap(t => t.lines); }
    if (s.kind === 'sequence') { const ids = new Set(s.ids); return allLines().filter(l => ids.has(l.id)); }
    return allLines();
  }
  /** “All 12 interviews” · “3 of 12 interviews” · “Lines in “Selects v2” between In and Out” */
  function scopeLabel() {
    const s = scopeOf(), n = state.transcripts.length;
    if (s.kind === 'interviews' && s.via) { const ts = state.transcripts.filter(t => s.keys.includes(t.key)); return `The multicam ${ts.map(t => `“${t.name}”`).join(', ') || 'clip'} (used in “${s.via.name}”)`; }
    if (s.kind === 'interviews') return `${s.keys.filter(k => state.transcripts.some(t => t.key === k)).length} of ${US.plural(n, 'interview')}`;
    if (s.kind === 'sequence') return `Lines in ${s.via ? `the multicam “${s.seqName || 'a sequence'}” (used in “${s.via.name}”)` : `“${s.seqName || 'a sequence'}”`}${s.inOut ? ' between In and Out' : ''}`;
    return n === 1 ? 'The interview' : `All ${US.plural(n, 'interview')}`;
  }
  /** A sequence's In and Out points, or null when none are set (Premiere then reports the whole sequence). */
  function inOutOf(info) {
    const a = +info.inPoint, b = +info.outPoint, f = info.frame || 0.04;
    if (!isFinite(a) || !isFinite(b) || b <= a + f) return null;
    if (a < f && b >= (info.duration || 0) - f) return null;
    return [a, b];
  }
  /** The lines heard in the chosen sequence (read again each time: the cut changes). */
  async function refreshScope(job) {
    const s = scopeOf();
    if (s.kind !== 'sequence') return scopeLines();
    if (!s.seqId) throw new US.UserError('NO_SEQUENCE', { title: 'No sequence chosen to work on.', action: 'Choose one in Story › 1 Interviews › What to work on.' });
    const tl = await timelineTranscript(job, { seqId: s.seqId, tracks: 'auto' });
    const range = s.inOut ? inOutOf(tl.info) : null;
    if (s.inOut && !range) throw new US.UserError('NOTHING_FOUND', { title: `“${tl.info.name}” has no In and Out points.`, action: 'Mark In and Out in the Timeline (I and O), or untick “Only between In and Out”.' });
    const heard = tl.result.entries.filter(e => !range || (e.end > range[0] && e.start < range[1]));
    const ids = Array.from(new Set(heard.map(e => e.lineId)));
    if (!ids.length) throw new US.UserError('NOTHING_FOUND', { title: `No transcribed interview lines in “${tl.info.name}”${range ? ' between its In and Out points' : ''}.`, action: 'Check the sequence uses your transcribed interview clips, or choose another one.' });
    // the stretches of each interview's recording the cut uses (within In and Out): listening sends only those
    const parts = TL().sourceRanges(tl.collected.clips, transcriptLookup(), range);
    state.scope = Object.assign(s, { seqName: tl.info.name, ids, range, parts, at: Date.now() });
    linesStamp++; saveNow();
    return scopeLines();
  }
  /**
   * Work on the multicam's own sequence of a multicam clip used in an edit (Premiere): Build then gives each line as the
   * multicam clip with all its sound. The one used most in the edit when there are several. -> setScope's {lines, summary}
   */
  async function setMulticamScope(job, { seqId, seqName = '', inOut = false }) {
    job && job.set({ who: 'premiere', msg: 'Finding the multicam clip in the sequence' });
    const r = await US.host.call('storyMulticamsIn', { seqId });
    if (r.self) return setScope(job, { kind: 'sequence', seqId, seqName, inOut, multicam: true });
    if (RES) {
      // Resolve: the multicam clip itself is the interview (read in Story › 1 Interviews like any clip)
      const mcs = r.multicams || [];
      if (!mcs.length) throw new US.UserError('NOTHING_FOUND', { title: `There’s no multicam clip in “${seqName || 'that timeline'}”.`, action: 'Choose the timeline that uses your multicam clip – or choose “This timeline”.' });
      const ts = state.transcripts.filter(t => mcs.some(m => m.itemId === t.itemId));
      if (!ts.length) throw new US.UserError('NOT_FOUND', { title: `“${mcs[0].name}” hasn’t been read in Story yet.`, action: 'Press “Read transcripts from Resolve” in Story › 1 Interviews and tick the multicam clip, then choose this again.' });
      const out = await setScope(job, { kind: 'interviews', keys: ts.map(t => t.key), multicam: true, via: { id: seqId, name: seqName } });
      return Object.assign(out, { multicam: mcs[0] });
    }
    const mc = (r.multicams || []).find(m => m.id);
    if (!mc) throw new US.UserError('NOTHING_FOUND', { title: `There’s no multicam clip in “${seqName || 'that sequence'}”.`, action: 'Choose the edit that uses your multicam clip – or choose “This sequence”.' });
    const out = await setScope(job, { kind: 'sequence', seqId: mc.id, seqName: mc.name, inOut, multicam: true, via: { id: seqId, name: seqName } });
    const others = r.multicams.filter(m => m !== mc && m.id);
    return Object.assign(out, { multicam: mc, summary: out.summary + (others.length ? ` · the multicam used most; also in it: ${others.map(m => `“${m.name}”`).join(', ')}` : '') });
  }
  /** Choose what to work on. -> {lines, summary} */
  async function setScope(job, scope) {
    const prev = state.scope;
    state.scope = Object.assign({ kind: 'all', keys: [], ids: [] }, scope);
    linesStamp++;
    let lines;
    try { lines = await refreshScope(job); } catch (e) { state.scope = prev; linesStamp++; throw e; }   // a failed choice keeps the one before
    saveNow();
    const n = new Set(lines.map(l => (clipOfLine.get(l.id) || {}).key)).size;
    return { lines, summary: `${scopeLabel()}: ${US.plural(lines.length, 'line')} from ${US.plural(n, 'interview')}` };
  }
  /** The lines to read for Themes, Find more and Moments (the sequence is read again first). */
  async function linesInScope(job) {
    const lines = await refreshScope(job);
    if (!lines.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no lines to work on.', action: 'Choose what to work on in Story › 1 Interviews.' });
    return lines;
  }

  /* ================= find more (S4) ================= */
  /** Every line already chosen: in a theme or a narrative (or on the board, when it's on). */
  function selectedIds() {
    const set = new Set();
    for (const t of state.themes) if (t.name !== 'Other') t.lineIds.forEach(id => set.add(id));
    for (const c of state.wall.columns) if (BOARD || c.narrative) c.cards.forEach(k => k.lineId && set.add(k.lineId));
    if (BOARD) for (const l of state.wall.loose || []) if (l.card.lineId) set.add(l.card.lineId);
    return set;
  }
  /** Lines heard in a sequence (via the Timeline transcript mapping). */
  async function usedInSequence(job, seqId) {
    const tl = await timelineTranscript(job, { seqId, tracks: 'auto' });
    return new Set(tl.result.entries.map(e => e.lineId));
  }
  function hitReasons(hits) {
    const out = [];
    for (const x of hits || []) {
      if (x.how === 'phrase') out.push(`says “${x.term}”`);
      else if (x.how === 'word' || x.how === 'root') out.push(`mentions “${x.term}”`);
      else if (x.how === 'related') out.push(`related to “${x.term}”`);
      else if (x.how === 'sounds like') out.push(`sounds like “${x.term}”`);
    }
    return Array.from(new Set(out)).slice(0, 3);
  }
  /**
   * New lines on a topic that aren't selected yet. -> [{line, rel (0..1), reasons:[…]}], best first (with .missing when
   * part of a batched AI read failed). exclude: Set of line ids to leave out. With AI: related phrases, then the AI reads
   * as many lines as How much the AI reads allows (in batches if needed), picks and says why (text only).
   */
  async function findMore(job, topic, { useAI = false, exclude = new Set(), limit = 120, feature = 'Find more', reads = readsFor('findMore') } = {}) {
    if (!String(topic || '').trim()) throw new US.UserError('BAD_INPUT', { title: 'Type a topic first.', action: 'For example “community” or “the day we arrived”.' });
    const inScope = await linesInScope(job), lines = inScope.filter(l => !exclude.has(l.id));
    const ai = useAI && US.ai && US.ai.available();
    if (ai && ctxOn()) {
      const batches = SAI().contextPicks(scopeTranscripts(inScope), { system: FIND_PICK_SYSTEM, feature, exclude, allow: l => !exclude.has(l.id), task: () => `Topic: ${topic}\nPick up to ${limit} lines on it.` });
      job && job.set({ who: 'ai', msg: `${US.ai.label()} is looking for more about “${topic}”` });
      const r = await SAI().runPicks(batches, { limit, exclude, job, nameOf: nameOfLine, label: `finding more about “${topic}”` });
      if (r.picks.length) { const out = r.picks; out.missing = r.missing; return out; }
    }
    let queries = [topic];
    if (ai) {
      job && job.set({ who: 'ai', msg: `${US.ai.label()} is thinking of ways people talk about “${topic}”` });
      const ex = await US.ai.json(expandRequest(topic, 'topic', feature));
      queries = queries.concat((ex.phrases || []).map(String).filter(Boolean).slice(0, 25));
    }
    if (ai) {
      const cands = rankCandidates(queries, lines, reads);
      if (cands.length) {
        const batches = SAI().pickRequests(cands.map(c => c.line), { all: allLines(), system: FIND_PICK_SYSTEM, feature,
          task: (k, n) => `Topic: ${topic}\nPick up to ${limit} of the lines above.${partOf(k, n)}` });
        if (batches.length > 1 && US.ai.approveTotal) await US.ai.approveTotal(SAI().cost(batches.map(b => b.req)).usd, `${feature} “${topic}” (${batches.length} requests)`);
        job && job.set({ who: 'ai', msg: `${US.ai.label()} is checking ${US.plural(cands.length, 'line')}` });
        const r = await SAI().runPicks(batches, { limit, exclude, job, nameOf: nameOfLine, label: `finding more about “${topic}”` });
        if (r.picks.length) { const out = r.picks; out.missing = r.missing; return out; }
      }
    }
    const best = new Map();
    for (const q of queries) for (const r of T.search(q, lines, { limit: 150 })) {
      const had = best.get(r.line.id);
      if (!had || r.score > had.score) best.set(r.line.id, { line: r.line, score: r.score, reasons: hitReasons(r.hits).map(x => (q === topic ? x : `${x} (from “${q}”)`)) });
    }
    let cands = Array.from(best.values()).sort((a, b) => b.score - a.score).slice(0, 200);
    if (!cands.length) return [];
    const top = cands[0].score;
    cands = cands.map(c => Object.assign(c, { rel: c.score / top }));
    return cands.filter(c => c.rel >= 0.15).slice(0, limit).map(c => ({ line: c.line, rel: c.rel, reasons: c.reasons }));
  }

  /* ================= how much the AI reads ================= */
  /** The project's choice for a feature (themes | ownTheme | findMore | narrative): a number of lines, or Infinity. */
  function readsFor(f) { return SAI().fromStored(((state && state.aiReads) || {})[f], f); }
  function setReads(f, n) { state.aiReads = Object.assign({}, state.aiReads, { [f]: SAI().toStored(n) }); saveNow(); }
  let byQuality = null, planCache = new Map();
  /** Stand-in lines for estimates: the n strongest (the real ones depend on the topic, but cost about the same). */
  function strongest(n) {
    if (!byQuality || byQuality.stamp !== linesStamp) byQuality = { stamp: linesStamp, list: scopeLines().slice().sort((a, b) => T.indexLine(b).q - T.indexLine(a).q) };
    return n === Infinity ? byQuality.list : byQuality.list.slice(0, n);
  }
  /**
   * Every request a feature would make with the AI reading n lines, and what that costs and takes.
   * -> {requests, usd, free, name, secs, lines, all, total}
   */
  function readsPlan(feature, n) {
    const key = [feature, n, linesStamp, US.ai && US.ai.label ? US.ai.label() : '', feature === 'themes' ? ownThemeNames().join(';') : '', feature === 'narrative' ? String((state && state.narrativeContext) || '').length : '', ctxOn()].join('|');
    if (planCache.has(key)) return planCache.get(key);
    const all = scopeLines();
    let reqs = [], lines = 0;
    if (feature === 'themes') {
      const p = SAI().themesRequests(all, { limit: n, max: 10, own: ownThemeNames() });
      reqs = p.batches.map(b => b.req).concat(p.merge ? [p.merge] : []); lines = p.pool.length;
    } else if (feature === 'ownTheme' || feature === 'findMore') {
      const c = strongest(n), own = feature === 'ownTheme';
      reqs = [expandRequest('example', own ? 'theme' : 'topic', '')].concat(SAI().pickRequests(c, { all, system: own ? OWN_PICK_SYSTEM : FIND_PICK_SYSTEM, task: () => 'Topic: an example topic\nPick up to 120 of the lines above.', feature: '' }).map(b => b.req));
      lines = c.length;
    } else {
      const brief = { topic: 'an example topic', seconds: 60, tone: '', context: String((state && state.narrativeContext) || '') }, L = lookOptions();
      const asPool = ls => ls.map(l => ({ id: l.id, strength: T.indexLine(l).q }));
      const narr = ls => N().aiRequest(asPool(ls), brief, { handles: L.handles, lineOf: id => lineById.get(id), speakerName, interviewName: interviewLabel });
      const c = n <= 150 ? strongest(200) : strongest(n);
      reqs = [expandRequest('example', 'topic', '')].concat(SAI().pickRequests(c, { all, system: n <= 150 ? FIND_PICK_SYSTEM : SHORTLIST_SYSTEM, task: () => 'Brief: an example topic\nPick up to 60 of the lines above.' + N().contextNote(brief.context), feature: '' }).map(b => b.req), [narr(strongest(Math.min(n, 120)))]);
      lines = n <= 150 ? Math.min(n, all.length) : c.length;
    }
    const p = Object.assign(SAI().cost(reqs), { lines, all: n === Infinity || n >= all.length, total: all.length });
    if (planCache.size > 50) planCache.clear();
    planCache.set(key, p);
    return p;
  }

  /** Project clips (once per action). */
  async function projectClips(paths) { return US.host.call('storyClips', paths ? { paths } : {}); }
  /** path -> itemId for these transcripts; prefers master clips over subclips. */
  async function resolveItems(transcripts) {
    const paths = Array.from(new Set(transcripts.map(t => t.path).filter(Boolean)));
    const clips = paths.length ? await projectClips(paths) : [];
    const byPath = new Map(), copies = new Map();
    for (const c of clips) {
      const k = US.pathKey(c.path), had = byPath.get(k);
      if (!had || (had.sub && !c.sub)) byPath.set(k, c);
      if (!c.sub) copies.set(k, (copies.get(k) || []).concat(c));
    }
    const out = new Map();
    let all = null; // fallback: same file name anywhere in the project (media moved, or reached through another folder/link)
    for (const t of transcripts) {
      // the same file imported into several bins: stay with the clip this transcript already belongs to
      const k = t.path ? US.pathKey(t.path) : null;
      let c = k ? ((copies.get(k) || []).find(x => x.id === t.itemId) || byPath.get(k)) : null;
      if (!c && (t.path || t.name)) {
        if (!all) all = (await projectClips()).filter(x => !x.sub);
        const base = US.basename(t.path || t.name).toLowerCase();
        c = all.find(x => x.id === t.itemId) || all.find(x => US.basename(x.path).toLowerCase() === base) || null;
      }
      if (c) { out.set(t.key, c.id); t.itemId = c.id; }
      else if (t.itemId) out.set(t.key, t.itemId);
    }
    return out;
  }

  /* ================= building in Premiere ================= */
  /** How the build looks in the timeline (from Settings, shared by the Wall, Themes and the Assistant). */
  function lookOptions() {
    let names = US.settings.get('story.themeNames');
    if (!names) names = US.settings.get('story.markers', true) === false ? 'none' : 'marker';
    return {
      handles: US.settings.get('story.handles', 0.3),
      colour: US.settings.get('story.colourThemes', true),
      strong: { highlight: US.settings.get('story.strongHighlight', false), label: strongLabel(), first: US.settings.get('story.strongFirst', false) },
      themeNames: names, // 'marker' | 'layer' | 'both' | 'none'
      inOrder: !!US.settings.get('story.keepOrder', false), // clips in the order they were filmed (within each group)
      bites: biteRules(),
      method: US.settings.get('story.colourMethod', 'relabel') // 'relabel' (verified) | 'subclips'
    };
  }
  /* ---------- soundbite rules: whole thoughts, no interviewer, long enough, tight edges ---------- */
  const BITES = { sentences: true, noInterviewer: true, minSeconds: 1.5, tight: false, why: true };
  const biteRules = () => Object.assign({}, BITES, US.settings.get('story.bites', {}));
  const endsSentence = text => /[.!?…]["”’')\]]*$/.test(String(text || '').trim());
  /**
   * Groups with the soundbite rules applied: interviewer lines left out; a line that stops mid-sentence runs on into the
   * same speaker's next lines (up to 3) until the sentence ends, and one that starts mid-sentence takes in the line
   * before; a bite shorter than minSeconds takes in the next lines; with tight, the edges sit on the first and last
   * word. Only neighbouring lines of the same interview and speaker are joined – never across takes or people – and a
   * line taken into another bite isn't used twice. Joined bites become trims (start/end). -> {groups, joined, dropped}
   */
  function applyBites(groups, r = biteRules()) {
    let joined = 0, dropped = 0;
    const out = groups.map(g => {
      const ids = [], trims = Object.assign({}, g.trims || {}), seen = new Set();
      for (const id of g.lineIds) {
        const l = lineById.get(id);
        if (!l || seen.has(id)) continue;
        // a group of lines picked for who says them (Moments: the crew, a second voice) keeps them all
        if (r.noInterviewer && !g.anyVoice && isInterviewer(l)) { dropped++; continue; }
        const t = clipOfLine.get(id), ls = t.lines, i = linesIndex.has(id) ? linesIndex.get(id) : ls.indexOf(l);
        // a neighbour that can join: same speaker, and close to the line it joins (j: the line already in the bite)
        const joins = (k, j) => k >= 0 && k < ls.length && ls[k].speaker === l.speaker && Math.abs(k < j ? ls[j].start - ls[k].end : ls[k].start - ls[j].end) < 4;
        let a = i, b = i;
        const tr = trims[id];
        // a line trimmed on purpose (a narrative tightened by a few words) keeps its trim
        if (r.sentences && !tr) {
          while (a > 0 && i - a < 1 && joins(a - 1, a) && !endsSentence(ls[a - 1].text) && /^[\p{Ll}…,;]/u.test(String(ls[a].text).trim()) && !seen.has(ls[a - 1].id)) a--;
          while (b < ls.length - 1 && b - i < 3 && joins(b + 1, b) && !endsSentence(ls[b].text)) b++;
        }
        if (r.minSeconds > 0 && !tr) while (b < ls.length - 1 && b - i < 4 && joins(b + 1, b) && ls[b].end - ls[a].start < r.minSeconds) b++;
        let start = a === i && tr ? tr.start : ls[a].start, end = b === i && tr ? tr.end : ls[b].end;
        if (r.tight) {
          const w0 = T.wordTimes(ls[a]), w1 = b === a ? w0 : T.wordTimes(ls[b]);
          if (w0.exact && w0.words.length && !(a === i && tr)) start = Math.max(ls[a].start, w0.words[0].s - 0.06);
          if (w1.exact && w1.words.length && !(b === i && tr)) end = Math.min(ls[b].end, w1.words[w1.words.length - 1].e + 0.1);
        }
        if (a !== i || b !== i) joined++;
        if (a !== i || b !== i || r.tight) trims[id] = Object.assign({}, tr || {}, { start, end });
        for (let k = a; k <= b; k++) seen.add(ls[k].id);
        ids.push(id);
      }
      return Object.assign({}, g, { lineIds: ids, trims });
    });
    return { groups: out, joined, dropped };
  }

  /* ---------- a target length: build to 3:00 ±10% ---------- */
  /** Seconds a group's lines run on the timeline (their trims, plus handles each side). */
  function groupsLength(groups, handles = 0) {
    let n = 0;
    for (const g of groups) for (const id of g.lineIds) { const l = lineById.get(id); if (!l) continue; const tr = g.trims && g.trims[id]; n += (tr ? tr.end - tr.start : l.end - l.start) + 2 * handles; }
    return n;
  }
  /**
   * Fit groups to a length: while they run longer than target + tolerance, the weakest line (quality score; pinned and
   * each group's last line are kept) goes from the group with the most time. Never adds lines – shorter is reported.
   * -> {groups, removed:[lineIds], seconds, short}
   */
  function fitToLength(groups, target, { handles = 0, tolerance = 0.1 } = {}) {
    const out = groups.map(g => Object.assign({}, g, { lineIds: g.lineIds.slice() })), removed = [];
    const len = (g, id) => { const l = lineById.get(id), tr = g.trims && g.trims[id]; return l ? (tr ? tr.end - tr.start : l.end - l.start) + 2 * handles : 0; };
    let total = groupsLength(out, handles);
    while (total > target * (1 + tolerance)) {
      const cands = [];
      for (const g of out) {
        if (g.lineIds.length <= 1) continue;
        const gl = g.lineIds.reduce((n, id) => n + len(g, id), 0);
        for (const id of g.lineIds) if (!(g.pinned && g.pinned.has && g.pinned.has(id))) cands.push({ g, id, q: T.quality(lineById.get(id) || { text: '' }).score, gl, over: total - len(g, id) });
      }
      if (!cands.length) break;
      // the weakest line, from the longest group; prefer a line whose removal doesn't undershoot the target
      cands.sort((a, b) => ((a.over >= target * (1 - tolerance)) === (b.over >= target * (1 - tolerance)) ? 0 : a.over >= target * (1 - tolerance) ? -1 : 1) || a.q - b.q || b.gl - a.gl);
      const c = cands[0];
      c.g.lineIds.splice(c.g.lineIds.indexOf(c.id), 1); removed.push(c.id);
      total = groupsLength(out, handles);
    }
    return { groups: out, removed, seconds: total, short: total < target * (1 - tolerance) };
  }
  /** "3:00", "3m", "90", "1:30" -> seconds (0 = no target) */
  function parseLength(x) {
    const t = String(x || '').trim().toLowerCase(); if (!t) return 0;
    const m = /^(\d+):(\d{1,2})$/.exec(t); if (m) return +m[1] * 60 + +m[2];
    const n = /^(\d+(?:\.\d+)?)\s*(m|min|mins|minutes?)?\s*$/.exec(t); if (n) return Math.round(+n[1] * (n[2] ? 60 : 1));
    const ms = /^(\d+)\s*m(?:in)?\s*(\d+)\s*s/.exec(t); if (ms) return +ms[1] * 60 + +ms[2];
    return 0;
  }

  /**
   * Pure plan: groups [{name, label, lineIds, pinned:Set, labels?:{lineId: label}, trims?:{lineId: {start, end}}}]
   * -> {clips:[{lineId, group, id, in, out, label, strong, name}], skipped}.
   * A strongest line takes the highlight colour (when on); otherwise its own colour (labels) or its theme's colour (when on).
   * A trimmed line (a narrative tightened by a few words) uses its trimmed times.
   */
  function planBuild(groups, { handles = 0.3, colour = true, strong = {}, itemFor, durOf = () => Infinity, inOrder = false, orderOf = null } = {}) {
    const clips = []; let skipped = 0;
    groups.forEach((g, gi) => {
      let ids = g.lineIds.filter(id => lineById.has(id));
      if (inOrder && orderOf) ids = ids.slice().sort((a, b) => orderOf(a) - orderOf(b));
      else if (strong.first) ids = strongestFirst(ids, g.pinned || new Set());
      ids.forEach((id, k) => {
        const l = lineById.get(id), itemId = itemFor(id);
        if (!itemId) { skipped++; return; }
        const st = isStrong(l), own = g.labels && g.labels[id] != null ? g.labels[id] : g.label, tr = g.trims && g.trims[id];
        const label = strong.highlight && st ? strong.label : colour && own != null ? own : null;
        const words = l.text.split(/\s+/).slice(0, 6).join(' ').replace(/[\\/:*?"<>|]/g, '');
        clips.push({ lineId: id, group: gi, id: itemId, in: Math.max(0, (tr ? tr.start : l.start) - handles), out: Math.min(durOf(itemId) || Infinity, (tr ? tr.end : l.end) + handles), label, strong: st, name: `${st && strong.highlight ? '★ ' : ''}${g.name ? g.name + ' ' : ''}${String(k + 1).padStart(2, '0')} – ${words}…` });
      });
    });
    return { clips, skipped };
  }
  /**
   * Where a planned clip (times in its interview clip, handles and trims included) is on the sequence the line is heard
   * in: entry is the line's place there (timelineTranscript: start/end on the sequence, srcIn/srcOut in the clip). -> {start, end}
   */
  function sequenceRange(c, e) {
    const k = (e.end - e.start) / ((e.srcOut - e.srcIn) || 1) || 1;
    return { start: Math.max(0, e.start + (c.in - e.srcIn) * k), end: e.start + (c.out - e.srcIn) * k };
  }
  /** Story works on a sequence (Premiere): each line comes with everything in that sequence – the multicam clip, every audio layer. */
  const fromSequenceOn = () => scopeOf().kind === 'sequence' && !!scopeOf().seqId && US.settings.get('story.fromSequence', true) !== false;
  /** Theme sections from what was placed: [{name, label, start, end}] in timeline order. */
  function sectionsFrom(groups, clips) {
    const out = [];
    groups.forEach((g, gi) => {
      const placed = clips.filter(c => c.group === gi && c.placed);
      if (!placed.length || !g.name) return;
      out.push({ name: g.name, label: g.label, start: placed[0].placed.start, end: placed[placed.length - 1].placed.end });
    });
    return out;
  }

  /**
   * Lay lines into a new sequence. groups: [{name, label, lineIds, pinned}]. look: lookOptions().
   * Returns {summary, seq, notes}.
   */
  async function buildSequence(job, { name, groups, look = lookOptions(), target = 0 }) {
    const bitten = applyBites(groups, look.bites || biteRules());
    groups = bitten.groups;
    let fitted = null;
    if (target > 0) {
      fitted = fitToLength(groups, target, { handles: look.handles });
      groups = fitted.groups;
      job.log(`Target length ${US.fmtDur(target)}: ${fitted.removed.length ? `${US.plural(fitted.removed.length, 'weaker line')} left out` : 'already fits'} – about ${US.fmtDur(fitted.seconds)}${fitted.short ? ' (shorter than asked: add lines with Find more)' : ''}`);
    }
    if (bitten.dropped || bitten.joined) job.log(`Soundbites: ${bitten.joined ? `${US.plural(bitten.joined, 'line')} run on to finish the thought` : ''}${bitten.joined && bitten.dropped ? ' · ' : ''}${bitten.dropped ? `${US.plural(bitten.dropped, 'interviewer line')} left out` : ''}`);
    const ids = groups.flatMap(g => g.lineIds).filter(id => lineById.has(id));
    if (!ids.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no lines to build from.', action: 'Add some cards to the board (or pick lines in Search) first.' });
    job.set({ who: 'premiere', msg: 'Finding the interview clips in your project' });
    const ts = Array.from(new Set(ids.map(id => clipOfLine.get(id))));
    const items = await resolveItems(ts);
    if (!ts.some(t => items.has(t.key))) throw new US.UserError('NOT_FOUND', { title: 'None of these interviews are in the project.', action: 'Link each transcript to its clip in Story › 1 Interviews › Interviews and speakers, then try again.', detail: ts.map(t => t.name).join(', ') });
    const infos = await US.host.call('itemsInfo', { ids: Array.from(new Set(Array.from(items.values()))) });
    const durById = new Map(infos.filter(Boolean).map(i => [i.id, i.duration]));
    const plan = planBuild(groups, { handles: look.handles, colour: look.colour, strong: look.strong, itemFor: id => items.get(clipOfLine.get(id).key), durOf: id => durById.get(id), inOrder: !!look.inOrder, orderOf: projectOrder() });
    if (!plan.clips.length) throw new US.UserError('NOT_FOUND', { title: 'None of these lines’ interviews are in the project.', action: 'Link each transcript to its clip in Story › 1 Interviews › Interviews and speakers, then try again.' });
    // working on a sequence: each line is taken from it, with the multicam clip and every audio layer
    let src = null;
    if (fromSequenceOn()) {
      job.set({ who: 'premiere', msg: 'Finding each line in the sequence' });
      const tl = await timelineTranscript(job, { seqId: scopeOf().seqId, tracks: 'auto' });
      // by the line, or by its recording and start time (two transcripts of the same recording – read again after the
      // media moved – give the same line different ids)
      const at = new Map(), same = id => { const l = lineById.get(id), t = clipOfLine.get(id); return l && t ? `${t.path ? US.pathKey(t.path) : t.name}|${Math.round(l.start * 10)}` : ''; };
      for (const e of tl.result.entries) { if (!at.has(e.lineId)) at.set(e.lineId, e); const k = same(e.lineId); if (k && !at.has(k)) at.set(k, e); }
      for (const c of plan.clips) { const e = at.get(c.lineId) || at.get(same(c.lineId)); if (e) c.range = sequenceRange(c, e); }
      if (plan.clips.some(c => c.range)) src = tl.info;
    }
    const notes = [];
    const seq = await US.host.call('newSequence', { name, binPath: binBase(), likeId: src && src.itemId ? src.itemId : plan.clips[0].id });
    job.log(`Made sequence “${seq.name}”`);
    let cursor = 0, how = '', layers = 0, oneHalf = 0;
    const missing = new Set();
    const total = plan.clips.length;
    const pace = US.memory.pacer(job), all = plan.clips.filter(c => c.range).map(c => c.range), keep = US.uid('build-');
    try {
      for (let i = 0; i < total;) {
        job.check();
        // up to 6 lines at a time (fewer while the computer is short of memory), all from the sequence or all from their clips
        const most = await pace(6);
        const fromSeq = !!plan.clips[i].range;
        let j = i; while (j < total && j - i < most && !!plan.clips[j].range === fromSeq) j++;
        const chunk = plan.clips.slice(i, j);
        const g = groups[chunk[0].group];
        job.progress(i / total * 0.85, `Placing line ${i + 1} of ${total}${g && g.name ? ' · ' + g.name : ''}${fromSeq ? ' with everything in the sequence' : ''}`);
        const r = fromSeq
          ? await US.host.call('storyPlaceFromSequence', { seqId: seq.id, srcSeqId: src.id, cursor, ranges: chunk.map(c => c.range), all, keep, last: !plan.clips.slice(j).some(c => c.range), layersBin: `${binBase()}/Layers` })
          : await US.host.call('storyPlace', { seqId: seq.id, cursor, method: look.method, binPath: `${binBase()}/Story clips – ${seq.name}`, clips: chunk.map(c => ({ id: c.id, in: c.in, out: c.out, label: c.label, name: c.name })) });
        if (fromSeq) { how = r.how; layers += r.layers || 0; oneHalf += r.oneHalf || 0; (r.missing || []).forEach(n => missing.add(n)); }
        chunk.forEach((c, k) => { c.placed = r.placed[k]; });
        cursor = r.cursor;
        i = j;
      }
    } catch (e) {
      if (all.length) US.host.call('storyPlaceFromSequence', { forget: true }).catch(() => {});   // what it kept of the sequence
      // stopped or failed while placing: an empty new sequence goes again; a part-filled one stays, known to Story
      const got = plan.clips.filter(c => c.placed);
      if (!got.length) { try { await US.host.call('deleteSequence', { seqId: seq.id }); } catch (er) { /* leave it */ } }
      else {
        state.builds = (state.builds || []).filter(b => b.seqId !== seq.id).concat([{ seqId: seq.id, name: seq.name, lineIds: got.map(c => c.lineId), at: Date.now(), incomplete: true }]).slice(-30);
        saveNow();
        job.log(`“${seq.name}” stopped after ${US.plural(got.length, 'line')} of ${total}; the part-built sequence is kept in the bin`);
        US.ui.toast({ type: 'warn', title: `“${seq.name}” is only part built`, text: `${US.plural(got.length, 'line')} of ${total} went in before it stopped. It’s kept in the bin – delete it or build again.`, timeout: 12000 });
      }
      throw e;
    }
    if (src) {
      const n = plan.clips.filter(c => c.range).length;
      job.log(how === 'multicam' ? `${US.plural(n, 'line')} cut from the multicam clip “${src.name}” (its sound comes with it; switch angles as usual)` : `${US.plural(n, 'line')} with everything in “${src.name}” – ${US.plural(layers, 'layer')} (picture and every audio track)`);
      if (oneHalf) notes.push(`${US.plural(oneHalf, 'layer')} of “${src.name}” cut at a different moment from the picture or sound with it (a split edit, or a camera over another file’s sound) went in as picture-only or sound-only subclips, kept in the bin “${binBase().split('/').join(' › ')} › Layers”.`);
      if (missing.size) notes.push(`Some layers couldn’t be copied from “${src.name}”: ${Array.from(missing).slice(0, 5).join(', ')}${missing.size > 5 ? ` and ${missing.size - 5} more` : ''}.`);
      if (n < plan.clips.length) notes.push(`${US.plural(plan.clips.length - n, 'line')} aren’t heard in “${src.name}”, so they came from their interview clip alone.`);
    }
    const placedN = plan.clips.filter(c => c.placed).length;
    state.builds = (state.builds || []).filter(b => b.seqId !== seq.id).concat([{ seqId: seq.id, name: seq.name, lineIds: plan.clips.filter(c => c.placed).map(c => c.lineId), at: Date.now() }]).slice(-30);
    saveNow();
    const sections = sectionsFrom(groups, plan.clips);
    const markers = [];
    // (Resolve: with 'both', the theme's range marker carries its name – a second marker on its first frame isn't added)
    if (look.themeNames === 'marker' || (look.themeNames === 'both' && !RES)) for (const s of sections) markers.push({ start: s.start, name: s.name, color: s.label != null && look.colour ? LABEL_TO_MARKER[s.label] : 2 });
    // idea notes on the board become markers where they sit
    let lastEnd = 0;
    groups.forEach((g, gi) => {
      const inG = plan.clips.filter(c => c.group === gi && c.placed);
      for (const idea of g.ideas || []) {
        const next = idea.before ? inG.find(c => c.lineId === idea.before) : null;
        markers.push({ start: next ? next.placed.start : inG.length ? inG[inG.length - 1].placed.end : lastEnd, name: 'Idea: ' + idea.text.slice(0, 60), comment: idea.text, color: 5 });
      }
      if (inG.length) lastEnd = inG[inG.length - 1].placed.end;
    });
    // a marker on each clip that says what it is (moments: “Funny – laughter”), in its group's colour
    if ((look.bites || biteRules()).why !== false) for (const c of plan.clips) { const mk = c.placed && groups[c.group] && groups[c.group].lineMarks && groups[c.group].lineMarks[c.lineId]; if (mk) markers.push({ start: c.placed.start, end: c.placed.end, name: mk.name, comment: mk.comment || '', color: look.colour && groups[c.group].label != null ? LABEL_TO_MARKER[groups[c.group].label] : 5 }); }
    if (look.strong.highlight) for (const c of plan.clips) if (c.strong && c.placed) { const l = lineById.get(c.lineId); markers.push({ start: c.placed.start, end: c.placed.end, name: '★ Strongest', comment: l.text.slice(0, 200), color: LABEL_TO_MARKER[look.strong.label] }); }
    if (markers.length) { job.set({ msg: 'Adding markers' }); await US.host.call('addSequenceMarkers', { seqId: seq.id, markers }); }
    if ((look.themeNames === 'layer' || look.themeNames === 'both') && sections.length) {
      job.progress(0.92, 'Labelling the themes above the clips');
      try {
        const lr = await US.host.call('storyThemeLayers', { seqId: seq.id, binPath: binBase(), create: US.settings.get('story.makeLabelClips', true), sections: sections.map(s => ({ name: s.name, start: s.start, end: s.end, label: look.colour ? s.label : null })) });
        if (lr.kind === 'transparent') notes.push('No adjustment layer in this project – used invisible label clips instead. Add one with File › New › Adjustment Layer and Ultra Studio will use it.');
        if (lr.renamed < lr.placed) notes.push(`Premiere didn’t take the theme name on ${US.plural(lr.placed - lr.renamed, 'label clip')}.`);
        if (lr.log && lr.log.length) job.log('Theme layer notes', lr.log.join('\n'));
      } catch (e) { const x = US.errors.explain(e); notes.push(`${x.title} ${x.action}`); job.log('Theme layer failed', x.detail); }
    }
    await US.host.call('openSequence', { seqId: seq.id });
    job.progress(1);
    if (notes.length) US.ui.toast({ type: 'info', title: 'Built – one thing to know', text: notes.join(' '), timeout: 15000 });
    // two different reasons, counted apart: no clip in the project for the line, or the editor placed nothing for it
    const unplaced = plan.clips.filter(c => !c.placed);
    if (unplaced.length) job.log(`${US.plural(unplaced.length, 'line')} couldn’t be placed`, unplaced.map(c => c.name).join('\n'));
    const why = [plan.skipped ? `${plan.skipped} skipped: clip not in project` : '', unplaced.length ? `${unplaced.length} couldn’t be placed – the activity log lists them` : ''].filter(Boolean).join('; ');
    return { seq, notes, fitted, seconds: cursor, placed: placedN, unplaced: unplaced.map(c => c.name), summary: `Built “${seq.name}” · ${US.plural(placedN, 'line')} · ${US.fmtDur(cursor)}${target > 0 ? ` (target ${US.fmtDur(target)}${fitted && fitted.short ? ' – shorter: there aren’t enough lines' : ''})` : ''}${why ? ` (${why})` : ''}` };
  }

  /** A bin of subclips per theme, best first, in the theme's colour (strongest lines in the highlight colour, starred). */
  async function sortIntoBins(job, { themes, perTheme = 0, sequences = false, look = lookOptions() }) {
    const use = themes.filter(t => t.lineIds.length);
    if (!use.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no themes yet.', action: 'Press “Find themes” first.' });
    const pick = th => { const ids = effectiveLines(th); return (look.strong.first ? strongestFirst(ids) : ids).slice(0, perTheme > 0 ? perTheme : ids.length); };
    const ts = Array.from(new Set(use.flatMap(pick).map(id => clipOfLine.get(id)).filter(Boolean)));
    job.set({ who: 'premiere', msg: 'Finding the interview clips in your project' });
    const items = await resolveItems(ts);
    const infos = await US.host.call('itemsInfo', { ids: Array.from(new Set(Array.from(items.values()))) });
    const durById = new Map(infos.filter(Boolean).map(i => [i.id, i.duration]));
    const total = use.reduce((n, t) => n + pick(t).length, 0);
    let done = 0, made = 0;
    for (let ti = 0; ti < use.length; ti++) {
      const th = use[ti];
      const lines = pick(th).map(id => lineById.get(id)).filter(Boolean);
      for (let i = 0; i < lines.length; i += 10) {
        job.check();
        const chunk = lines.slice(i, i + 10);
        const subs = [];
        chunk.forEach((l, k) => {
          const itemId = items.get(clipOfLine.get(l.id).key); if (!itemId) return;
          const st = look.strong.highlight && isStrong(l);
          const rank = String(i + k + 1).padStart(2, '0');
          const words = l.text.split(/\s+/).slice(0, 7).join(' ').replace(/[\\/:*?"<>|]/g, '');
          const label = st ? look.strong.label : look.colour ? th.label : null;
          subs.push(Object.assign({ id: itemId, start: Math.max(0, l.start - look.handles), end: Math.min(durById.get(itemId) || Infinity, l.end + look.handles), name: `${st ? '★ ' : ''}${rank} ${speakerName(l.speaker)} – ${words}…` }, label != null ? { label } : {}));
        });
        job.progress(done / total * (sequences ? 0.7 : 1), `Theme ${ti + 1} of ${use.length} · ${th.name}`);
        if (subs.length) { await US.host.call('createSubclips', { items: subs, binPath: `${binBase()}/Selects – ${th.name}` }); made += subs.length; }
        done += chunk.length;
      }
    }
    if (sequences) {
      for (let ti = 0; ti < use.length; ti++) {
        job.range(0.7 + 0.3 * ti / use.length, 0.7 + 0.3 * (ti + 1) / use.length);
        await buildSequence(job, { name: `Selects – ${use[ti].name}`, groups: [{ name: use[ti].name, label: use[ti].label, lineIds: pick(use[ti]) }], look });
      }
    }
    return { summary: `${US.plural(made, 'subclip')} in ${US.plural(use.length, 'theme bin')}${sequences ? ' + a sequence per theme' : ''}` };
  }

  /* ================= timeline transcript ================= */
  const TL = () => US.storyTimeline, EX = () => US.storyExport;
  /**
   * Transcript for a timeline clip: the same project item, else the same media file, else the same file name – but a
   * name alone only counts when it's the one transcript with that name and that transcript's own file isn't on this
   * computer (moved or relinked media). Cameras restart names on every card (C0001.MP4), so a transcript whose own
   * file is still there belongs to that file, not to another recording with the same name.
   */
  function transcriptLookup(list = state.transcripts) {
    const byItem = new Map(), byPath = new Map(), byBase = new Map(), there = new Map();
    for (const t of list) {
      if (t.itemId) byItem.set(String(t.itemId), t);
      if (t.path) byPath.set(US.pathKey(t.path), t);
      const b = US.basename(t.path || t.name || '').toLowerCase();
      if (b) byBase.set(b, (byBase.get(b) || []).concat([t]));
    }
    const exists = p => {
      if (!p) return false;
      if (!there.has(p)) { let ok = false; try { ok = require('fs').existsSync(p); } catch (e) { ok = false; } there.set(p, ok); }
      return there.get(p);
    };
    return c => {
      const hit = (c.itemId && byItem.get(String(c.itemId))) || (c.path && byPath.get(US.pathKey(c.path)));
      if (hit) return hit;
      const same = byBase.get(US.basename(c.path || c.name || '').toLowerCase()) || [];
      if (same.length !== 1) return null;
      const t = same[0];
      return t.path && c.path && exists(t.path) ? null : t;
    };
  }
  /** Read a sequence and work out who says what. tracks: 'auto' or audio track indexes. */
  async function timelineTranscript(job, { seqId, tracks = 'auto', info = null }) {
    await ready(); loadState();
    if (!info) {
      job && job.set({ who: 'premiere', msg: 'Reading the sequence' });
      info = await US.host.call('sequenceInfo', { seqId });
      info.timing = await US.host.call('storySequenceTiming', { seqId });
    }
    const find = transcriptLookup();
    const collected = TL().collectClips(info, { tracks, hasTranscript: c => !!find(c) });
    const result = TL().build(collected.clips, find);
    return { info, tracks, collected, result };
  }
  /**
   * Who each voice is: the name typed in "Who is who", else – while "Use the AI's names" is on – the AI's, with
   * "(not sure)" when it wasn't confident, else Premiere's/Resolve's own name, else Speaker A, B, C…
   */
  function namesFor(tl) {
    if (!state.whoIsWho) state.whoIsWho = {};
    const ai = state.speakerAI || {}, useAI = US.settings.get('story.tlAINames', true) !== false, names = {};
    for (const sp of tl.result.speakers) {
      const typed = (state.whoIsWho[sp.key] || '').trim(), a = useAI && ai[sp.key];
      names[sp.key] = typed || (a && a.name ? a.name + (a.sure ? '' : ' (not sure)') : '');
    }
    return TL().displayNames(tl.result.speakers, names);
  }
  /** The transcript-of-a-timeline options: interviews numbered with their starts and ends, clip names on the labels. */
  const tlLabelOpts = () => ({ interviews: !!US.settings.get('story.tlInterviews', false), clips: !!US.settings.get('story.tlClips', false) });

  /* ---------- the AI names the voices (text only) ---------- */
  const SPEAKER_SYSTEM = 'You help a documentary editor label who is speaking in interview transcripts. Each voice has a key, the clip it is in and its lines; each interview is also shown from its start, voices labelled, so you can see introductions and people addressing each other by name. Work out each voice’s real name from what is said – someone introducing themselves (“I’m Ruth”, “my name is…”), being addressed by name (“So Ruth, tell me…”), or the notes on the people in the story. The person asking the questions is “Interviewer” unless their name is clear. Never invent a name: when nothing in the text points to one, leave name empty. sure is true only when the text clearly says who it is; when it is a reasonable guess (only one person in the story fits, a name mentioned nearby), give the name with sure false. why: a few words saying what told you. Use British English.';
  const SPEAKER_SCHEMA = { type: 'object', additionalProperties: false, required: ['voices'], properties: { voices: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['key', 'name', 'sure', 'why'], properties: { key: { type: 'string' }, name: { type: 'string' }, sure: { type: 'boolean' }, why: { type: 'string' } } } } } };
  /**
   * The text the AI reads to name the voices of a timeline transcript, in parts of at most ~40,000 characters: each
   * interview from its start (voices labelled V1, V2… by key) and up to 15 longer lines per voice; the wiki's people
   * and interview summaries, when there's a wiki. -> [{req, keys}]
   */
  function speakerRequests(tl, { only = null } = {}) {
    const voices = tl.result.speakers.filter(sp => !only || only.has(sp.key));
    const byClip = new Map();
    for (const sp of voices) { if (!byClip.has(sp.clipKey)) byClip.set(sp.clipKey, []); byClip.get(sp.clipKey).push(sp); }
    const vid = new Map(tl.result.speakers.map((sp, i) => [sp.key, 'V' + (i + 1)]));
    const cut = (t, n) => (String(t).length > n ? String(t).slice(0, n) + '…' : String(t));
    const blocks = [];
    for (const [clipKey, sps] of byClip) {
      const tr = state.transcripts.find(t => t.key === clipKey);
      if (!tr) continue;
      const keyOf = sp => clipKey + '|' + (sp || '');
      const label = l => vid.get(keyOf(l.speaker)) || (l.speaker ? `(${l.speaker})` : '(?)');
      const opening = tr.lines.slice(0, 45).map(l => `${label(l)}: ${cut(l.text, 260)}`);
      const per = sps.map(sp => {
        const ls = tr.lines.filter(l => keyOf(l.speaker) === sp.key);
        const pick = ls.slice().sort((a, b) => b.text.length - a.text.length).slice(0, 15).sort((a, b) => a.start - b.start);
        return `Voice ${vid.get(sp.key)} (key ${sp.key}; ${ls.length} lines${sp.label && !TL().GENERIC.test(sp.label) ? `; labelled “${sp.label}”` : ''}):\n` + pick.map(l => '- ' + cut(l.text, 300)).join('\n');
      });
      blocks.push({ keys: sps.map(sp => sp.key), text: `## Interview: ${tr.name}\nFrom the start:\n${opening.join('\n')}\n\n${per.join('\n\n')}` });
    }
    const w = state.wiki && state.wiki.data, notes = [];
    if (w) {
      for (const p of (w.person || []).slice(0, 40)) notes.push(`- ${p.name}: ${cut(p.summary || '', 220)}`);
      const ivs = (w.interviews || []).slice(0, 40).map(i => `- ${i.title}: ${cut(i.summary || '', 260)}`);
      if (ivs.length) notes.push('', 'Interviews in brief:', ...ivs);
    }
    const typed = Object.values(state.whoIsWho || {}).concat(Object.values(state.speakers || {}).map(x => x && x.name)).filter(n => n && !TL().GENERIC.test(n));
    const known = (notes.length ? 'People in the story (from the story wiki):\n' + notes.join('\n') + '\n\n' : '') + (typed.length ? `Names the editor has already used: ${Array.from(new Set(typed)).join(', ')}\n\n` : '');
    const parts = [];
    let cur = null;
    for (const b of blocks) {
      if (!cur || cur.text.length + b.text.length > 40000) { cur = { text: '', keys: [] }; parts.push(cur); }
      cur.text += (cur.text ? '\n\n' : '') + b.text; cur.keys.push(...b.keys);
    }
    return parts.map(pt => ({ keys: pt.keys, req: { feature: 'Story – speaker names', system: SPEAKER_SYSTEM, schema: SPEAKER_SCHEMA, maxTokens: 4000, effort: 'low',
      user: `${known}Give a name for each of these voice keys: ${pt.keys.join(', ')}\n\n${pt.text}` } }));
  }
  /** Name a timeline transcript's voices with the AI (only the ones without a name yet, unless again). -> {named, unsure, summary} */
  async function nameSpeakersAI(job, tl, { again = false } = {}) {
    if (!US.ai || !US.ai.available()) throw new US.UserError('AI_KEY');
    if (!state.speakerAI) state.speakerAI = {};
    const only = new Set(tl.result.speakers.filter(sp => again || !state.speakerAI[sp.key]).map(sp => sp.key));
    if (!only.size) return { named: 0, unsure: 0, summary: 'every voice has a name from the AI already – press “Ask again” to redo them' };
    const reqs = speakerRequests(tl, { only });
    if (!reqs.length) throw new US.UserError('NOTHING_FOUND', { title: 'There’s nothing for the AI to read.', action: 'Make the transcript of a timeline with transcribed speech first.' });
    if (US.ai.approveTotal) await US.ai.approveTotal(SAI().cost(reqs.map(r => r.req)).usd, 'Speaker names');
    let named = 0, unsure = 0;
    for (let i = 0; i < reqs.length; i++) {
      job.check(); job.set({ who: 'ai', msg: `Working out who is speaking${reqs.length > 1 ? ` (${i + 1} of ${reqs.length})` : ''}` }).progress(i / reqs.length);
      const ans = await SAI().ask(reqs[i].req);
      for (const v of (ans && ans.voices) || []) {
        if (!reqs[i].keys.includes(v.key)) continue;
        const name = String(v.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        state.speakerAI[v.key] = { name, sure: !!v.sure && !!name, why: String(v.why || '').slice(0, 200), at: Date.now(), by: US.ai.label() };
        if (name) { named++; if (!v.sure) unsure++; }
      }
    }
    save();
    return { named, unsure, summary: `${US.plural(named, 'voice')} named by ${US.ai.label()}${unsure ? ` · ${unsure} marked “not sure”` : ''}` };
  }

  const fileSafe = n => String(n).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Transcript';
  function uniquePath(f) {
    if (US.encoder && US.encoder.unique) return US.encoder.unique(f);
    if (!US.fsx.exists(f)) return f;
    const ext = path.extname(f), base = f.slice(0, -ext.length);
    for (let i = 2; ; i++) if (!US.fsx.exists(`${base} ${i}${ext}`)) return `${base} ${i}${ext}`;
  }
  function openFile(f, reveal) {
    const cp = require('child_process');
    if (US.fsx.isWin) cp.exec(reveal ? `explorer /select,"${f}"` : `start "" "${f}"`);
    else cp.execFile('open', reveal ? ['-R', f] : [f]);
  }
  /** The transcript's paragraphs as shown and exported: labelled, with each interview's start and end when asked for. */
  function tlParagraphs(tl, display) {
    const entries = tl.result.entries, lo = tlLabelOpts();
    const paras = TL().paragraphs(entries, display, { labelOf: TL().labeller(entries, display, lo) });
    return lo.interviews ? TL().withInterviewMarks(paras, entries) : paras;
  }
  /** Write the transcript as docx | txt | srt | csv. Returns {file, summary}. */
  async function exportTimeline(job, tl, format = 'docx') {
    const display = namesFor(tl), E = EX(), timing = tl.info.timing || { zero: 0, fps: tl.info.fps || 25, drop: false };
    const entries = tl.result.entries, lo = tlLabelOpts(), labelOf = TL().labeller(entries, display, lo);
    if (!entries.length) throw new US.UserError('NOTHING_FOUND', { title: 'There’s nothing to export yet.', action: 'None of the clips in this sequence have transcripts – see the list on the Timeline tab.' });
    const ids = Array.from(new Set(entries.map(e => e.itemId).filter(Boolean)));
    job && job.set({ who: 'premiere', msg: 'Reading source timecodes' });
    const itemTiming = ids.length ? await US.host.call('storyTiming', { ids }) : {};
    const seqTC = sec => E.tc(timing.zero + sec, { fps: timing.fps, drop: timing.drop });
    const srcTC = (e, sec) => { const it = itemTiming[e.itemId]; return it ? E.tc(it.start + sec, { fps: it.fps, drop: it.drop }) : E.tc(sec, { fps: timing.fps }); };
    const t = {
      title: `Transcript – ${tl.info.name}`, sequence: tl.info.name, project: US.ctx.project ? US.ctx.project.name : '',
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      speakers: TL().people(tl.result.speakers, display),
      paragraphs: tlParagraphs(tl, display),
      entries: entries.map(e => Object.assign({}, e, { name: labelOf(e) })),
      seqTC, srcTC, markText: TL().markText,
      interviewOf: lo.interviews ? (nums => e => nums.get(e.clipKey))(TL().interviewNumbers(entries)) : null
    };
    const body = format === 'docx' ? E.toDocx(t) : format === 'srt' ? E.toSRT(t) : format === 'csv' ? E.toCSV(t) : E.toText(t);
    const dir = US.fsx.ensureDir(US.settings.get('story.exportDir') || path.join(US.fsx.exportsDir(), 'Transcripts'));
    const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const file = uniquePath(path.join(dir, `${fileSafe(tl.info.name)} ${stamp}.${E.EXT[format] || 'txt'}`));
    require('fs').writeFileSync(file, body);
    return { file, summary: `Saved “${US.basename(file)}” · ${US.plural(t.paragraphs.length, 'paragraph')} · ${US.plural(t.speakers.length, 'speaker')}` };
  }

  /** The board as a paper edit (docx | txt | csv): every group in its order with its lines (speaker, clip, source
      timecodes, trims, notes) and idea cards; hidden cards are left out. Returns {file, summary}. */
  /**
   * The paper edit: a document of lines in order, group by group, with speakers and source timecodes. source: 'themes'
   * (every theme in order, as How picky chooses), 'narrative' (a narrative made from a brief: narrative = its id, empty
   * = the newest) or 'board'.
   */
  async function exportBoard(job, format = 'docx', { source = BOARD ? 'board' : 'themes', narrative = '', asked = false } = {}) {
    await ready(); loadState(); B().ensure(state.wall); ensureColours();
    const E = EX(), keep = k => !k.hidden && (k.idea != null || lineById.has(k.lineId));
    let groups;
    if (source === 'narrative') {
      const col = latestNarrative(narrative);
      if (!col) throw new US.UserError('NOTHING_FOUND', { title: 'There’s no narrative yet.', action: 'Make one in Story › 4 Build › Narrative from a brief.' });
      groups = [{ name: col.name, label: columnLabel(col), cards: col.cards.filter(keep) }];
    } else if (source === 'board') {
      groups = state.wall.columns.map(c => ({ name: c.name, label: columnLabel(c), cards: c.cards.filter(keep) }));
      if (state.wall.loose.length) groups.push({ name: 'Not in a group', label: null, cards: state.wall.loose.map(l => l.card).filter(keep) });
    } else if (source === 'ask') {
      const a = askById(narrative);
      groups = a.result.groups.map(g => ({ name: g.name, label: g.label, cards: askSpans(g, { lead: asked }).map(s => ({ lineId: s.lineId, span: s, note: s.item.note })) }));
    } else if (source === 'questions') {
      if (!state.questions) throw new US.UserError('NOTHING_FOUND', { title: 'There are no answers yet.', action: 'Find the answers in Story › 3 Find › Questions first.' });
      groups = state.questions.results.map(r => ({ name: `Q${r.q + 1}. ${r.question}`, label: questionLabel(r.q), cards: answerSpans(r, { asked }).map(s => ({ lineId: s.lineId, span: s, note: s.a.summary })) }));
    } else groups = themeGroups().map(g => ({ name: g.name, label: g.label, cards: g.lineIds.map(id => ({ lineId: id })) }));
    const used = groups.filter(g => g.cards.length);
    if (!used.some(g => g.cards.some(k => k.idea == null))) throw new US.UserError('NOTHING_FOUND', source === 'board' ? { title: 'The board has no lines on it yet.', action: 'Put your themes on the board, or tick lines in Find and press “Add to board”.' } : { title: 'Your themes have no lines yet.', action: 'Find themes first (Story › 2 Themes), or choose a less picky setting.' });
    job && job.set({ who: 'premiere', msg: 'Reading source timecodes' });
    const ts = Array.from(new Set(used.flatMap(g => g.cards.filter(k => k.lineId).map(k => clipOfLine.get(k.lineId))).filter(Boolean)));
    const items = await resolveItems(ts), ids = Array.from(new Set(items.values()));   // by file path: clip ids go stale
    const timing = ids.length ? await US.host.call('storyTiming', { ids }) : {};
    const card = k => {
      if (k.idea != null) return { idea: k.idea };
      const l = lineById.get(k.lineId), t = clipOfLine.get(k.lineId), tr = k.span || trimOf(k), a = tr ? tr.start : l.start, b = tr ? tr.end : l.end;
      const it = t && timing[items.get(t.key)], src = sec => (it ? E.tc(it.start + sec, { fps: it.fps, drop: it.drop }) : E.tc(sec));
      const who = speakerName(k.span ? k.span.speaker : l.speaker);
      return { speaker: who === speakerName('') ? '' : who, interview: interviewLabel(k.lineId), clip: t ? t.name : '', srcIn: src(a), srcOut: src(b), dur: b - a, text: tr ? tr.text : l.text, strong: !k.span && isStrong(l), note: k.note || '' };
    };
    const project = US.ctx.project ? US.ctx.project.name.replace(/\.prproj$/i, '') : '';
    const doc = { title: source === 'questions' ? 'Interview answers' : source === 'ask' ? A().title(askById(narrative).request) : 'Paper edit', project, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      groups: used.map(g => ({ name: g.name, colour: g.label != null ? labelName(g.label) : '', hex: g.label != null ? labelHex(g.label) : '', cards: g.cards.map(card) })) };
    const body = format === 'csv' ? E.paperCSV(doc) : format === 'txt' ? E.paperText(doc) : E.paperDocx(doc);
    const dir = US.fsx.ensureDir(US.settings.get('story.exportDir') || path.join(US.fsx.exportsDir(), 'Transcripts'));
    const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const file = uniquePath(path.join(dir, `${fileSafe(project || 'Story')} - ${source === 'questions' ? 'interview answers' : source === 'ask' ? 'ask – ' + fileSafe(A().title(askById(narrative).request)).slice(0, 40) : 'paper edit'} ${stamp}.${E.EXT[format] || 'docx'}`));
    require('fs').writeFileSync(file, body);
    return { file, summary: `Saved “${US.basename(file)}” · ${E.paperSummary(doc)}` };
  }

  /* ---------- interview log ---------- */
  const SUMMARY_SCHEMA = { type: 'object', additionalProperties: false, required: ['summary'], properties: { summary: { type: 'string' } } };
  // a summary is kept while the lines and the speakers' names are the same
  const summarySig = t => `${t.lines.length}:${t.lines.length ? t.lines[t.lines.length - 1].end.toFixed(1) : 0}:${Array.from(new Set(t.lines.map(l => speakerName(l.speaker)))).join('|')}`;
  const SUMMARY_CHARS = 200000;
  function summaryRequest(t) {
    const all = t.lines.map(l => `${speakerName(l.speaker)}: ${l.text}`).join('\n'), text = all.slice(0, SUMMARY_CHARS);
    return {
      system: 'You write logging notes for a documentary editor, in plain British English.',
      user: `Interview “${t.name}” (speaker: text):\n${text}${text.length < all.length ? '\n[The transcript is cut short here.]' : ''}\n\nIn two or three plain sentences, say who is speaking (if it is clear) and what they talk about: the main topics and any stand-out story. No preamble, no lists.`,
      schema: SUMMARY_SCHEMA, maxTokens: 600, effort: 'low', fast: true, feature: 'Interview summaries'
    };
  }
  /** What summarising would cost: {todo, usd, free, name} (interviews already summarised and unchanged are kept). */
  function summaryPlan(list = state.transcripts) {
    const todo = list.filter(t => t.lines.length && !(t.summary && t.summary.sig === summarySig(t)));
    const est = todo.map(t => US.ai.estimateFor(summaryRequest(t)));
    return { todo, usd: est.reduce((n, e) => n + (e.usd || 0), 0), free: !est.length || est.every(e => e.free), name: est[0] ? est[0].name : '' };
  }
  /** A short AI summary of each interview, kept with its transcript and made again only when its lines change. */
  async function summarise(job, list) {
    const plan = summaryPlan(list);
    if (!plan.todo.length) return { made: 0, failed: 0 };
    if (!plan.free && US.ai.approveTotal) await US.ai.approveTotal(plan.usd, `Summarising ${US.plural(plan.todo.length, 'interview')}`);
    let done = 0, failed = 0, stop = null;
    try {
      await US.pool(plan.todo, 3, async t => {
        if (stop) return;
        try {
          job && job.check();
          const r = await SAI().ask(summaryRequest(t));
          if (r && r.summary) t.summary = { text: String(r.summary).trim(), sig: summarySig(t), by: US.ai.label(), at: Date.now() }; else failed++;
        } catch (e) { if (e && e.code === 'AI_REFUSED') failed++; else { stop = stop || e; return; } }
        done++; if (!stop && job) job.set({ who: 'ai' }).progress(done / plan.todo.length * 0.8, `Summarising the interviews · ${done} of ${plan.todo.length}`);
      });
    } finally { saveNow(); }
    if (stop) throw stop;
    return { made: done - failed, failed };
  }
  /** The interview log (docx | csv | txt): per interview its speakers, length, summary (AI, optional), the themes it
      feeds with counts and first timecode, its strongest lines, its moments and (optionally) the whole transcript. */
  async function interviewLog(job, { summaries = false, full = false, format = 'docx' } = {}) {
    await ready(); loadState();
    const list = state.transcripts.filter(t => t.lines.length);
    if (!list.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no transcripts in Story yet.', action: RES ? 'Transcribe your interviews with Resolve first (Story › 1 Interviews).' : 'Read Premiere’s transcripts first (Story › 1 Interviews).' });
    const E = EX();
    let note = '';
    if (summaries && US.ai && US.ai.available()) {
      // the log is worth having without summaries: a declined cost, a spending limit or an AI failure only leaves them out
      try { const x = await summarise(job, list); if (x.failed) note = ` (${US.plural(x.failed, 'summary', 'summaries')} couldn’t be made – try again later)`; }
      catch (e) { if (job && job.cancelled) throw e; const x = US.errors.explain(e); note = `: ${x.title.replace(/\.$/, '')}`; US.log('warn', 'Interview log: summaries stopped – ' + x.title, x.detail, 'story'); }
    }
    job && job.set({ who: 'premiere' }).progress(0.85, 'Reading source timecodes');
    const items = await resolveItems(list), ids = Array.from(new Set(items.values()));
    const timing = ids.length ? await US.host.call('storyTiming', { ids }) : {};
    const themes = state.themes.filter(th => th.name !== 'Other'), moments = (state.moments && state.moments.list) || [];
    const shown = new Set(pickMoments(moments).map(m => m.lineId));   // as picky as the Moments list; then the best 5 per interview
    const interviews = list.map(t => {
      const it = timing[items.get(t.key)], at = sec => (it ? E.tc(it.start + sec, { fps: it.fps, drop: it.drop }) : E.tc(sec));
      const mine = new Set(t.lines.map(l => l.id)), talk = new Map();
      for (const l of t.lines) talk.set(speakerName(l.speaker), (talk.get(speakerName(l.speaker)) || 0) + (l.end - l.start));
      const names = Array.from(talk.keys()).sort((a, b) => talk.get(b) - talk.get(a));
      const topics = themes.map(th => {
        const ls = effectiveLines(th).filter(id => mine.has(id)).map(id => lineById.get(id)).filter(Boolean);   // as How picky chooses
        return ls.length ? { name: th.name, hex: labelHex(th.label), count: ls.length, at: at(Math.min(...ls.map(l => l.start))) } : null;
      }).filter(Boolean).sort((a, b) => b.count - a.count);
      const best = t.lines.filter(isStrong).map(l => ({ l, q: T.quality(l).score })).sort((a, b) => b.q - a.q).slice(0, 5)
        .map(({ l }) => ({ at: at(l.start), dur: l.end - l.start, speaker: speakerName(l.speaker), text: l.text }));
      const ms = moments.filter(m => mine.has(m.lineId) && shown.has(m.lineId)).sort((a, b) => b.score - a.score).slice(0, 5).map(m => { const l = lineById.get(m.lineId); const ty = MO().TYPES[m.type]; return l && { type: ty ? ty.name : m.type, at: at(l.start), start: l.start, text: l.text, why: (m.reasons || [])[0] || '' }; })
        .filter(Boolean).sort((a, b) => a.start - b.start);
      const unnamed = names.length === 1 && names[0] === speakerName('');   // no speakers in this transcript: no labels
      let transcript = null;
      if (full) {
        transcript = [];
        for (const l of t.lines) {
          const who = unnamed ? '' : speakerName(l.speaker), last = transcript[transcript.length - 1];
          if (last && last.speaker === who && l.start - last.start < 60) last.text += ' ' + l.text;
          else transcript.push({ at: at(l.start), start: l.start, speaker: who, text: l.text });
        }
      }
      return { number: state.transcripts.indexOf(t) + 1, name: t.name, speakers: unnamed ? '' : names.join(', '), length: Math.max(...t.lines.map(l => l.end)),
        summary: t.summary && t.summary.sig === summarySig(t) ? t.summary.text : '', summaryBy: t.summary ? t.summary.by : '', topics, best, moments: ms, transcript };
    });
    const project = US.ctx.project ? US.ctx.project.name.replace(/\.prproj$/i, '') : '';
    const doc = { title: 'Interview log', project, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), interviews };
    const body = format === 'csv' ? E.logCSV(doc) : format === 'txt' ? E.logText(doc) : E.logDocx(doc);
    const dir = US.fsx.ensureDir(US.settings.get('story.exportDir') || path.join(US.fsx.exportsDir(), 'Transcripts'));
    const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const file = uniquePath(path.join(dir, `${fileSafe(project || 'Story')} - interview log ${stamp}.${E.EXT[format] || 'docx'}`));
    require('fs').writeFileSync(file, body);
    const summed = interviews.filter(i => i.summary).length;
    if (note) note = ` (${summed ? 'not every interview has a summary' : 'no summaries'}${note})`;
    return { file, summary: `Saved “${US.basename(file)}” · ${E.logSummary(doc)}${summed ? ` · ${US.plural(summed, 'summary', 'summaries')}` : ''}${note}` };
  }

  const CAP = () => US.storyCaptions;
  /** Premiere captions for a sequence from its timeline transcript. opts: {style, names, upper, add} -> {file, count, summary} */
  async function makeCaptions(job, tl, { style = 'subtitles', names = false, upper = false, add = true, target = null } = {}) {
    const display = namesFor(tl), entries = tl.result.entries.map(e => Object.assign({}, e, { name: display.get(e.speakerKey) }));
    if (!entries.length) throw new US.UserError('NOTHING_FOUND', { title: 'There’s no transcribed speech in this sequence.', action: RES ? 'Read the transcripts of the clips you used (Story › 1 Interviews › Read transcripts from Resolve), then try again.' : 'Transcribe the clips you used, read Premiere’s transcripts, then try again.' });
    const cues = CAP().cues(entries, { style, names, upper });
    const dir = US.fsx.ensureDir(path.join(US.settings.get('story.exportDir') || path.join(US.fsx.exportsDir(), 'Transcripts'), 'Captions'));
    const file = uniquePath(path.join(dir, `${fileSafe(tl.info.name)} - ${CAP().STYLES[style].label.toLowerCase()} captions.srt`));
    require('fs').writeFileSync(file, CAP().toSRT(cues));
    if (add) {
      job && job.set({ who: 'premiere' }).progress(0.7, `Adding ${US.plural(cues.length, 'caption')} to “${tl.info.name}”`);
      const r = await US.host.call('storyCaptions', { seqId: target || tl.info.id, srt: file, binPath: binBase() + '/Captions' });
      // Resolve may not put a subtitle file on the timeline by script: it's in the Media Pool, one drag away
      if (r && r.added === false) {
        US.ui.toast({ type: 'info', title: 'Captions saved – one step to do', text: `Drag “${US.basename(file)}” from the Media Pool (${binBase()}/Captions) to the start of the timeline.`, timeout: 20000 });
        return { file, count: cues.length, added: false, summary: `Saved “${US.basename(file)}” · ${US.plural(cues.length, 'caption')} (in the Media Pool, to drag onto the timeline)` };
      }
    }
    return { file, count: cues.length, summary: add ? `${US.plural(cues.length, 'caption')} added to “${tl.info.name}” (${CAP().STYLES[style].label.toLowerCase()})` : `Saved “${US.basename(file)}” · ${US.plural(cues.length, 'caption')}` };
  }

  /* ================= promo: a narrative with B-roll, captions and a vertical version ================= */
  /**
   * Build a narrative group, cover its jump cuts with B-roll from a bin, add captions, and make a 9:16 version.
   * o: {broll: binId or '', shots: [{lineId, hit}] the editor chose from the project's own footage, captions: 'social' | 'subtitles' | '', vertical: bool} -> {seq, vertical, summary}
   */
  async function makePromo(job, col, o = {}) {
    const picks = o.shots || [], total = 1 + (o.broll || picks.length ? 1 : 0) + (o.vertical ? 1 : 0) + (o.captions ? (o.vertical ? 2 : 1) : 0);
    let n = 0; const stage = () => { job.range(n / total, (n + 1) / total); n++; };
    const done = [];
    stage();
    let seq = (await buildNarrative(job, col, { alternates: false })).seq;   // a promo is the story only
    done.push(`“${seq.name}”`);
    if (o.broll || picks.length) {
      stage();
      // the B-roll engine is Story's own (22-story-broll.js); say so plainly if this copy hasn't got it
      if (!US.broll || typeof US.broll.cover !== 'function') throw new US.UserError('BAD_INPUT', { title: `“${seq.name}” is built, but the B-roll step isn’t in this copy of Ultra Studio.`, action: 'Make the promo again with B-roll set to none, or reinstall Ultra Studio.', detail: 'US.broll.cover (js/tools/22-story-broll.js) is missing' });
      // jump cuts (and cuts back to someone) first; a short promo of different people has few, so then every 6 s
      let r = null;
      const chosen = picks.length ? await placesFor(job, seq.id, picks) : [];
      if (!o.broll && chosen.length) r = await US.broll.cover(job, { seqId: seq.id, chosen, onlyChosen: true });
      else if (o.broll) for (const mode of ['cuts', 'every']) {
        try { r = await US.broll.cover(job, { seqId: seq.id, binId: o.broll, mode, every: 6, chosen }); break; } catch (e) { if (US.errors.explain(e).code !== 'NOTHING_FOUND' || mode === 'every') { if (US.errors.explain(e).code !== 'NOTHING_FOUND') throw e; } }
      }
      if (r) { seq = r.copy; done.push(`${US.plural(r.shots.length, 'B-roll cutaway')}${chosen.length ? ` (${chosen.length} chosen by you)` : ''}`); } else done.push('no spots for B-roll (too short)');
      if (chosen.length < picks.length) done.push(`${US.plural(picks.length - chosen.length, 'chosen shot')} left out (the line isn’t in the sequence)`);
    }
    const fin = await finishSocial(job, seq, { vertical: o.vertical, captions: o.captions, stage });
    done.push(...fin.done);
    job.range(0, 1);
    await US.host.call('openSequence', { seqId: (fin.vertical || seq).id }); await US.refreshContext();
    return { seq, vertical: fin.vertical, summary: `Promo: ${done.join(', ')}` };
  }
  /** Where the shots chosen for lines go in a built sequence: over their own line. -> US.broll.cover's `chosen` */
  async function placesFor(job, seqId, picks) {
    const at = new Map(); for (const e of (await timelineTranscript(job, { seqId })).result.entries) if (!at.has(e.lineId)) at.set(e.lineId, e);
    const O = US.ownShots;
    return picks.map(p => { const e = at.get(p.lineId), o = e && O.over(e.start, e.end); if (!o) return null; const c = O.piece(p.hit, o.len); return { clipId: p.hit.id, path: p.hit.path, name: p.hit.name, in: c.in, out: c.out, at: +o.at.toFixed(3) }; }).filter(Boolean);
  }
  /**
   * The social steps after a build: a vertical version (aspect 9:16, 4:5 or 1:1 – the host's own reframe, then fitted to
   * a full-size frame) and captions timed to the words (on the vertical one too). -> {vertical, done:[what was made]}
   */
  async function finishSocial(job, seq, { vertical = false, captions = '', aspect = '9:16', reframe = (US.settings.get('story.clips', {}) || {}).reframe || 'auto', stage = () => {} } = {}) {
    const done = [];
    let inner = null, vert = null;
    if (vertical) {
      stage();
      const [num, den] = String(aspect || '9:16').split(':').map(Number);
      job.set({ who: 'premiere', msg: `Reframing: making the ${num}:${den} version` });
      const info = await US.host.call('sequenceInfo', { seqId: seq.id, clips: false });
      const fixed = reframe === 'fixed';
      inner = await US.host.call('autoReframe', { seqId: seq.id, num, den, motion: fixed ? 'none' : 'default', name: `${seq.name} – ${num}:${den}`, binPath: binBase() });
      if (fixed) await placeCrops(job, inner.id, info.width);
      const W = Math.max(info.width, info.height) >= 3000 ? 2160 : 1080, H = Math.round(W * den / num);
      vert = await US.host.call('fitToSize', { seqId: inner.id, width: W, height: H, name: `${seq.name} – ${num}:${den} ${W}×${H}`, binPath: binBase() });
      done.push(`a ${W}×${H} ${num}:${den} version`);
    }
    if (captions) {
      stage();
      await makeCaptions(job, await timelineTranscript(job, { seqId: seq.id }), { style: captions });
      if (vert) {
        // the vertical sequence holds the reframed one nested, so its captions come from the reframed sequence's words
        stage();
        await makeCaptions(job, await timelineTranscript(job, { seqId: inner.id }), { style: captions, target: vert.id });
      }
      done.push(`${CAP().STYLES[captions].label.toLowerCase()} captions`);
    }
    return { vertical: vert, done };
  }

  /** Same crop per person: each clip of the copy moved to the crop set for its file and speaker (Clips for social). */
  async function placeCrops(job, seqId, srcW) {
    const crops = US.projectSettings.get('story.crops', {}) || {};
    const info = await US.host.call('editRead', { seqId });
    const linesOf = p => { const t = state.transcripts.find(x => x.path === p); return t ? t.lines : []; };
    const moves = US.storyCrops.plan(info, crops, { srcW, linesOf });
    let n = 0;
    for (const m of moves) { job.check && job.check(); const r = await US.host.call('editApply', { seqId, op: 'motion', params: m.params, targets: m.targets }); n += (r && r.done) || 0; }
    job.log && job.log(`Same crop per person: ${US.plural(n, 'clip')} placed`);
    return n;
  }

  /* ================= Beat map and story board ================= */
  const HT = () => US.storyHeat;
  /** Score every passage in scope on the chosen criteria (AI on text, or word cues). Kept with the project. */
  async function scoreBeats(job, { crit = ['emotion', 'humour', 'information'], useAI = true, brief = '' } = {}) {
    await ready(); loadState();
    crit = crit.filter(c => HT().CRITERIA[c]); if (!crit.length) throw new US.UserError('BAD_INPUT', { title: 'Choose at least one thing to look for.' });
    const scoped = new Set((await linesInScope(job)).map(l => l.id));
    const ps = HT().passages(state.transcripts, { keep: l => scoped.has(l.id) && !isInterviewer(l) }).map(p => Object.assign(p, { speakerName: speakerName(p.speaker) }));
    if (!ps.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no interview passages to score.' });
    let scores, by = 'basic';
    if (useAI && US.ai && US.ai.available()) {
      const reqs = HT().requests(ps, crit, { brief });
      if (reqs.length > 1 && US.ai.approveTotal) await US.ai.approveTotal(SAI().cost(reqs).usd, `Beat map (${reqs.length} requests)`);
      const results = [];
      for (let i = 0; i < reqs.length; i++) { job.check(); job.set({ who: 'ai', msg: `${US.ai.label()} is scoring the passages` }).progress(i / reqs.length, `Part ${i + 1} of ${reqs.length}`); results.push(await US.ai.json(reqs[i])); }
      scores = HT().collect(results, crit); by = 'ai';
    } else scores = HT().basic(ps, crit);
    state.beatMap = { at: Date.now(), crit, by, passages: ps.map(({ speakerName: x, ...p }) => p), scores: Object.fromEntries(scores) };
    state.beatBoard = (state.beatBoard || []).filter(id => ps.some(p => p.id === id));
    saveNow();
    const hot = ps.filter(p => HT().heat(scores.get(p.id), 'any', crit) >= 0.7).length;
    return { summary: `${US.plural(ps.length, 'passage')} scored${by === 'basic' ? ' (basic – word cues, no AI)' : ''} · ${US.plural(hot, 'standout')}` };
  }
  /** The board's passages as one build group, in the board's order. */
  function boardGroups() {
    const ps = new Map(((state.beatMap && state.beatMap.passages) || []).map(p => [p.id, p]));
    const ids = (state.beatBoard || []).map(id => ps.get(id)).filter(Boolean).flatMap(p => p.lineIds).filter(id => lineById.has(id));
    return ids.length ? [{ name: 'Beat board', label: null, lineIds: ids, pinned: new Set(ids), trims: {}, ideas: [] }] : [];
  }

  /* ================= Clip Finder: short clips for social ================= */
  const CL = () => US.storyClips;
  /**
   * Clips for social from the interviews in scope or the lines heard in a timeline. The AI reads the lines as text
   * (without AI: strong stretches by one speaker). Kept with the project. -> {clips, summary}
   */
  async function findClips(job, { source = 'interviews', seqId = '', count = 8, min = 20, max = 60, brief = '', useAI = true } = {}) {
    await ready(); loadState();
    const tl = source === 'timeline' ? await timelineLines(job, seqId) : null;
    const lines = (tl ? tl.lines : await linesInScope(job)).filter(l => !isInterviewer(l));
    if (!lines.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no lines to find clips in.' });
    const at = new Map(); for (const t of state.transcripts) t.lines.forEach((l, i) => at.set(l.id, { list: t.lines, i }));
    let clips, by = 'basic';
    if (useAI && US.ai && US.ai.available()) {
      job.set({ who: 'ai', msg: `${US.ai.label()} is looking for clips` });
      const r = await US.ai.json(CL().request(lines.map(l => ({ id: l.id, start: l.start, end: l.end, text: l.text, speaker: speakerName(l.speaker) })), { count, min, max, brief }));
      clips = CL().organise(r, at, { min, max }).slice(0, count); by = 'ai';
    } else {
      const byT = new Map(); for (const l of lines) { const t = clipOfLine.get(l.id); if (!byT.has(t)) byT.set(t, []); byT.get(t).push(l); }
      clips = CL().basic(Array.from(byT.values()), l => T.quality(l).score, { count, min, max });
    }
    state.clips = { at: Date.now(), source, seqName: tl ? tl.name : '', by, items: clips.map(c => Object.assign({ id: US.uid('k'), on: true }, c)) };
    saveNow();
    return { clips: state.clips.items, summary: `${US.plural(clips.length, 'clip')} found${tl ? ` in “${tl.name}”` : ''}${by === 'basic' ? ' (basic – no AI)' : ''}` };
  }
  /** Build clips: each its own sequence (parts in order, a marker with the hook), then the vertical version and captions. */
  async function buildClips(job, clips, { vertical = true, aspect = '9:16', captions = 'social' } = {}) {
    if (!clips.length) throw new US.UserError('NOTHING_FOUND', { title: 'No clips are ticked.' });
    const look = Object.assign(lookOptions(), { themeNames: 'none' }); look.strong = Object.assign({}, look.strong, { highlight: false, first: false });
    const made = [];
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      job.range(i / clips.length, (i + 1) / clips.length);
      const groups = c.parts.map((p, k) => ({ name: '', label: null, lineIds: p.lineIds.filter(id => lineById.has(id)), pinned: new Set(), trims: {}, ideas: [] }));
      const b = await buildSequence(job, { name: `Clip ${i + 1} – ${c.title}`.slice(0, 80), groups, look });
      await US.host.call('addSequenceMarkers', { seqId: b.seq.id, markers: [{ start: 0, name: (c.hook || c.title).slice(0, 64), comment: [c.caption, c.reason].filter(Boolean).join('\n'), color: 3 }] });
      const fin = await finishSocial(job, b.seq, { vertical, captions, aspect });
      made.push({ seq: b.seq, vertical: fin.vertical });
    }
    job.range(0, 1);
    const last = made[made.length - 1];
    await US.host.call('openSequence', { seqId: (last.vertical || last.seq).id }); await US.refreshContext();
    return { made, summary: `${US.plural(made.length, 'clip')} built${vertical ? ` with ${aspect} versions` : ''}${captions ? ' and captions' : ''}` };
  }

  /* ================= highlight selects on a string-out (S1) ================= */
  const BUILT_LABEL = 4; // Cerulean: lines that are only in a sequence Story built
  /** Every chosen line with its colour and theme names: themes (as chosen by How picky), board cards, lines in sequences Story built. */
  function selectionMap({ themes = true, board = true, builds = true } = {}) {
    const sel = new Map();
    const add = (id, label, name) => { if (!lineById.has(id)) return; const x = sel.get(id); if (!x) sel.set(id, { label, names: [name] }); else if (!x.names.includes(name)) x.names.push(name); };
    if (themes) for (const th of state.themes) if (th.name !== 'Other') for (const id of effectiveLines(th)) add(id, th.label, th.name);
    if (board) {
      for (const c of state.wall.columns) if (BOARD || c.narrative) for (const k of c.cards) if (k.lineId && !k.hidden) add(k.lineId, columnLabel(c), c.name);
      if (BOARD) for (const l of state.wall.loose || []) if (l.card.lineId && !l.card.hidden) add(l.card.lineId, 1, 'On the board');
    }
    if (builds) for (const b of state.builds || []) for (const id of b.lineIds) add(id, BUILT_LABEL, `In “${b.name}”`);
    return sel;
  }
  /** Guess the string-out of all interviews by its name. */
  function guessStringOut(seqs) { return seqs.find(q => /str(i)?ng|string.?out|all.?int/i.test(q.name)) || null; }
  /**
   * Put every selected line on top of a string-out, in its theme's colour, on a track called “Selects”; optionally markers.
   * Running again replaces the previous highlights. -> {tl, sel, sections, result, summary}
   */
  async function highlightStringOut(job, { seqId, use = {}, markers = false, where }) {
    await ready(); loadState();
    const tl = await timelineTranscript(job, { seqId, tracks: 'auto' });
    const sel = selectionMap(use);
    const sections = TL().highlightSections(tl.result.entries, sel);
    if (!sections.length) throw new US.UserError('NOTHING_FOUND', { title: `None of your selected lines are in “${tl.info.name}”.`, action: tl.result.entries.length ? 'Make some selections first (themes or the board), or pick the string-out with your interviews.' : `The clips in this sequence have no transcripts yet – ${READ_FIRST}.` });
    state.highlights = state.highlights || {};
    const prev = state.highlights[seqId] || {};
    job.set({ who: 'premiere', msg: `Highlighting ${US.plural(sections.length, 'selected line')}` });
    job.progress(0.4);
    // prev.placed: where our highlight clips went last time – only those are replaced, never the editor's own layers
    const r = await US.host.call('storyHighlights', { seqId, trackName: 'Selects', trackIndex: prev.track, prev: prev.placed || [], binPath: binBase(), create: US.settings.get('story.makeLabelClips', true), sections: sections.map(x => ({ name: x.name, start: x.start, end: x.end, label: x.label })) });
    if (prev.markerGuids && prev.markerGuids.length) { try { await US.host.call('removeSequenceMarkers', { seqId, guids: prev.markerGuids }); } catch (e) { /* already gone */ } }
    let guids = [];
    if (markers && !RES) guids = await US.host.call('addSequenceMarkers', Object.assign({ seqId, markers: sections.map(x => ({ start: x.start, end: x.end, name: x.name, color: x.label != null ? LABEL_TO_MARKER[x.label] : 2 })) }, where ? { where } : {}));
    state.highlights[seqId] = { track: r.track, markerGuids: guids || [], at: Date.now(), count: r.placed, placed: sections.map(x => ({ start: Math.round(x.start * 1000) / 1000, end: Math.round(x.end * 1000) / 1000 })) };
    saveNow();
    if (r.kind === 'transparent') US.ui.toast({ type: 'info', title: 'Highlighted – one thing to know', text: 'No adjustment layer in this project – used invisible label clips instead. Add one with File › New › Adjustment Layer and Ultra Studio will use it.', timeout: 15000 });
    if (r.log && r.log.length) job.log('Highlight notes', r.log.join('\n'));
    job.progress(1);
    return { tl, sel, sections, result: r, summary: `${US.plural(r.placed, 'selected line')} highlighted on “${tl.info.name}”${r.removed ? ` (replaced ${r.removed} old ones)` : ''}` };
  }
  async function removeHighlights(job, seqId) {
    await ready(); loadState();
    const prev = (state.highlights || {})[seqId] || {};
    job && job.set({ who: 'premiere', msg: 'Removing the highlights' });
    const r = await US.host.call('storyRemoveHighlights', { seqId, trackName: 'Selects', trackIndex: prev.track, prev: prev.placed || [] });
    if (prev.markerGuids && prev.markerGuids.length) { try { await US.host.call('removeSequenceMarkers', { seqId, guids: prev.markerGuids }); } catch (e) { /* already gone */ } }
    if (state.highlights) delete state.highlights[seqId];
    saveNow();
    return { summary: r.removed ? `${US.plural(r.removed, 'highlight')} removed` : 'There were no highlights to remove' };
  }

  /* ================= narrative from a brief (S2) ================= */
  const N = () => US.storyNarrative, MO = () => US.storyMoments, B = () => US.storyBoard;
  const fmtSecs = s => { s = Math.round(s); return s < 120 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`; };   // rounded first: never “2 min 60 s”
  /**
   * The lines a narrative is made from: your selects (themes as chosen by How picky, board cards) plus lines on the topic
   * that aren't selected yet (Find more, also as chosen by How picky). Interviewer lines and lines too long for the
   * length are left out. only: the lines heard in a timeline – then the story is made from those alone (no themes, no
   * Find more). -> [{id, rel, strength, heart, from:[…]}] best first
   */
  async function narrativePool(job, brief, { useAI = false, max = 120, maxLen = Math.max(8, brief.seconds * 0.5), reads = 120, only = null } = {}) {
    const from = new Map(), scoped = only || await linesInScope(job), inScope = new Set(scoped.map(l => l.id));
    const add = (id, src) => { if (!lineById.has(id) || !inScope.has(id)) return; if (!from.has(id)) from.set(id, []); if (!from.get(id).includes(src)) from.get(id).push(src); };
    if (only) for (const l of only) add(l.id, 'timeline');
    else for (const th of state.themes) if (th.name !== 'Other') for (const id of effectiveLines(th)) add(id, th.name);
    if (BOARD && !only) {
      for (const c of state.wall.columns) if (!c.narrative && !c.moments) for (const k of c.cards) if (k.lineId && !k.hidden) add(k.lineId, 'board');
      for (const l of state.wall.loose || []) if (l.card.lineId && !l.card.hidden) add(l.card.lineId, 'board');
    }
    if (useAI && reads > 150) return narrativeShortlist(job, brief, from, { reads, maxLen, max, lines: scoped });
    const rel = new Map();
    let relOf = id => 0.5 + (from.get(id).includes('board') ? 0.1 : 0);
    if (brief.topic) {
      const r = T.search(brief.topic, scoped, { limit: 400 }), top = r.length ? r[0].score : 1;
      r.forEach(x => rel.set(x.line.id, x.score / top));
      // lines in a theme whose name is the topic count as on topic
      const stems = new Set(brief.topic.toLowerCase().split(/[^a-z0-9']+/).filter(w => w.length > 2).map(w => T.stem(w)));
      const onTopic = new Set(state.themes.filter(th => `${th.name} ${th.query || ''} ${(th.keywords || []).join(' ')}`.toLowerCase().split(/[^a-z0-9']+/).some(w => w.length > 2 && stems.has(T.stem(w)))).map(th => th.name));
      relOf = id => Math.max(rel.get(id) || 0, from.get(id).some(n => onTopic.has(n)) ? 0.6 : 0.1);
      const more = only ? [] : await findMore(job, brief.topic, { useAI, exclude: new Set(from.keys()), limit: 80, feature: 'Narrative cut' });
      const mrel = new Map(more.map(x => [x.line.id, x.rel]));
      for (const id of pickLines(more.map(x => x.line.id), { relOf: id => mrel.get(id), groupOf: interviewOf, opts: pickyFor(null) })) { add(id, 'find more'); rel.set(id, Math.max(rel.get(id) || 0, mrel.get(id) * 0.9)); }
    }
    let pool = Array.from(from.keys()).map(id => {
      const l = lineById.get(id), q = T.quality(l);
      return { id, rel: US.clamp(relOf(id), 0, 1), strength: q.score, heart: MO().heart(l.text), from: from.get(id), skip: l.end - l.start > maxLen || notForStory(l, q) };
    }).filter(c => !c.skip);
    if (brief.topic && pool.filter(c => c.rel >= 0.15).length >= 6) pool = pool.filter(c => c.rel >= 0.15);
    const score = c => c.rel * 0.6 + c.strength * 0.4;
    pool.forEach(c => delete c.skip);
    return pool.sort((a, b) => score(b) - score(a)).slice(0, max);
  }
  const SHORTLIST_SYSTEM = 'You help a documentary editor choose interview lines for a short film. From these lines, pick the ones that could work in it: on the brief, clear and quotable, complete thoughts. Give each a score from 0 to 1 for how well it would work and a few words why. Only use ids from the list.';
  /**
   * When the AI reads more than one request holds: rank every usable line by the topic (search plus the AI's related
   * phrases) and by your selects, take as many as How much the AI reads allows, let the AI shortlist the best in
   * batches, and make the story from the shortlist. -> pool [{id, rel, strength, heart, from}] (.missing as for Find more)
   */
  async function narrativeShortlist(job, brief, from, { reads, maxLen, max = 120, lines = scopeLines() }) {
    const usable = lines.filter(l => { return l.end - l.start <= maxLen && !notForStory(l); });
    if (ctxOn()) {
      const ok = new Set(usable.map(l => l.id));
      const batches = SAI().contextPicks(scopeTranscripts(lines), { system: SHORTLIST_SYSTEM, feature: 'Narrative cut', allow: l => ok.has(l.id),
        task: () => `Brief: ${brief.topic || 'the interviews'}${brief.tone ? ` (tone: ${brief.tone})` : ''}\nPick up to 60 lines that could work in it, best first – each no longer than ${Math.round(maxLen)} seconds, and not the interviewer.${N().contextNote(brief.context)}` });
      job && job.set({ who: 'ai', msg: `${US.ai.label()} is reading the interviews for the story` });
      const r = await SAI().runPicks(batches, { limit: max, job, nameOf: nameOfLine, label: 'shortlisting lines' });
      const pool = r.picks.map(p => { const q = T.quality(p.line); return { id: p.line.id, rel: p.rel, strength: q.score, heart: MO().heart(p.line.text), from: from.get(p.line.id) || [] }; });
      pool.missing = r.missing; pool.read = lines.length;
      return pool;
    }
    const hit = new Map();
    if (brief.topic) {
      job && job.set({ who: 'ai', msg: `${US.ai.label()} is thinking of ways people talk about “${brief.topic}”` });
      const ex = await US.ai.json(expandRequest(brief.topic, 'topic', 'Narrative cut'));
      for (const q of [brief.topic].concat((ex.phrases || []).map(String).filter(Boolean).slice(0, 25))) for (const r of T.search(q, usable, { limit: 2000 })) hit.set(r.line.id, Math.max(hit.get(r.line.id) || 0, r.score));
    }
    const top = Array.from(hit.values()).reduce((a, b) => Math.max(a, b), 1e-9);
    const key = l => (hit.has(l.id) ? hit.get(l.id) / top : 0) * 0.6 + (from.has(l.id) ? 0.3 : 0) + T.indexLine(l).q * 0.1;
    const ranked = usable.map(l => ({ l, k: key(l) })).sort((a, b) => b.k - a.k).map(x => x.l);
    const cands = reads === Infinity ? ranked : ranked.slice(0, reads);
    const batches = SAI().pickRequests(cands, { all: allLines(), system: SHORTLIST_SYSTEM, feature: 'Narrative cut',
      task: (k, n) => `Brief: ${brief.topic || 'the interviews'}${brief.tone ? ` (tone: ${brief.tone})` : ''}\nPick up to 60 of the lines above that could work in it, best first.${partOf(k, n)}${N().contextNote(brief.context)}` });
    job && job.set({ who: 'ai', msg: `${US.ai.label()} is reading ${US.plural(cands.length, 'line')} for the story` });
    const r = await SAI().runPicks(batches, { limit: max, job, nameOf: nameOfLine, label: 'shortlisting lines' });
    const pool = r.picks.map(p => { const q = T.quality(p.line); return { id: p.line.id, rel: p.rel, strength: q.score, heart: MO().heart(p.line.text), from: from.get(p.line.id) || [] }; });
    pool.missing = r.missing; pool.read = cands.length;
    return pool;
  }
  /** “Interview 3”: which interview a line is from, without sending clip or file names. */
  function interviewLabel(id) { const t = clipOfLine.get(id); return t ? `Interview ${state.transcripts.indexOf(t) + 1}` : ''; }
  /** id -> position in the project (transcripts in order, lines in time order): the order AI listings use. */
  function projectOrder() { const at = new Map(allLines().map((l, i) => [l.id, i])); return id => (at.has(id) ? at.get(id) : 1e9); }
  /** The newest narrative on the board (or the one with this column id). */
  function latestNarrative(id) {
    const cols = state.wall.columns.filter(c => c.narrative);
    return (id && cols.find(c => c.id === id)) || cols.reduce((best, c) => (!best || (c.narrative.at || 0) >= (best.narrative.at || 0) ? c : best), null); // ties: the later group
  }
  /** A narrative as a new board group “Narrative · 60 s · topic” – each card notes what the line does. */
  function narrativeColumn(nar, brief, poolN = 0, pool = {}) {
    const base = `Narrative · ${fmtSecs(brief.seconds)} · ${brief.topic || nar.title}`;
    let name = base; for (let n = 2; state.wall.columns.some(c => c.name === name); n++) name = `${base} (${n})`;
    const col = { id: US.uid('c'), name, cards: nar.beats.map(b => Object.assign({ lineId: b.lineId, note: b.purpose }, b.dropStart || b.dropEnd ? { trim: { dropStart: b.dropStart, dropEnd: b.dropEnd } } : {})),
      narrative: { title: nar.title, logline: nar.logline, by: nar.by, seconds: brief.seconds, topic: brief.topic, tone: brief.tone, pool: poolN, at: Date.now(), alternates: (nar.alternates || []).filter(a => lineById.has(a.lineId)), shortlist: (pool.ranked || []).slice(0, 300), context: !!brief.context } };
    B().ensure(state.wall);
    state.wall.columns.push(col);
    ensureColours(); saveNow();
    return col;
  }
  /** The transcript lines heard in a sequence, each once, in timeline order. -> {name, lines} */
  async function timelineLines(job, seqId) {
    const tl = await timelineTranscript(job, { seqId, tracks: 'auto' }), seen = new Set(), lines = [];
    for (const e of tl.result.entries.slice().sort((a, b) => a.start - b.start)) if (!seen.has(e.lineId) && lineById.has(e.lineId)) { seen.add(e.lineId); lines.push(lineById.get(e.lineId)); }
    if (!lines.length) throw new US.UserError('NOTHING_FOUND', { title: `There are no interview lines in “${tl.info.name}”.`, action: tl.result.entries.length ? 'Choose a sequence with your interview clips in it.' : `The clips in this sequence have no transcripts yet – ${READ_FIRST}.` });
    return { name: tl.info.name, lines };
  }
  /**
   * Brief -> narrative on the board. seqId: make it only from the lines heard in that timeline (a selects sequence or a
   * rough cut) instead of your themes and other lines on the topic. -> {narrative, column, brief, summary}
   */
  async function makeNarrative(job, { brief: text, useAI = false, seqId = '' }) {
    await ready(); loadState();
    const brief = Object.assign(N().parseBrief(text), { context: String(state.narrativeContext || '') }), L = lookOptions(), ai = !!(useAI && US.ai && US.ai.available());
    // like a reference cut: its length when none is asked for, and its beats (scaled) for the AI to follow
    const ref = state.reference && state.reference.on && state.reference.beats && state.reference.beats.length ? state.reference : null;
    if (ref) { if (!brief.said) brief.seconds = Math.max(15, Math.min(600, Math.round(ref.seconds))); brief.context = (brief.context.trim() ? brief.context.trim() + '\n\n' : '') + RF().note(ref, brief.seconds); }
    const tl = seqId ? await timelineLines(job, seqId) : null;
    const reads = ai ? (tl ? Math.min(readsFor('narrative'), tl.lines.length) : readsFor('narrative')) : 120;
    if (ai && US.ai.approveTotal) { const p = readsPlan('narrative', reads); await US.ai.approveTotal(p.usd, `Narrative cut (${US.plural(p.requests, 'request')})`); }
    job.set({ who: 'computer', msg: tl ? `Gathering the lines in “${tl.name}”` : brief.topic ? `Gathering lines about “${brief.topic}”` : 'Gathering your selects' });
    // with AI the pool doesn't depend on the length (lines up to 45 s), so another length on the same topic sends the same listing
    const pool = await narrativePool(job, brief, Object.assign({ useAI: ai && (reads > 150 || US.settings.get('story.moreAI', true)), reads, only: tl ? tl.lines : null }, ai ? { maxLen: 45 } : {}));
    if (!pool.length && tl) throw new US.UserError('NOTHING_FOUND', { title: brief.topic ? `None of the lines in “${tl.name}” are about “${brief.topic}”.` : `None of the lines in “${tl.name}” can be used.`, action: 'Try other words, or choose another timeline – interviewer lines and very long lines are left out.' });
    if (!pool.length) throw new US.UserError('NOTHING_FOUND', brief.topic ? { title: `There are no lines about “${brief.topic}” yet.`, action: 'Try other words, or find themes first.' } : { title: 'There are no selects to make a story from yet.', action: 'Find themes first – or say what the video is about.' });
    const lineOf = id => lineById.get(id);
    const nar = ai
      ? await N().withAI(pool, brief, { handles: L.handles, lineOf, speakerName, interviewName: interviewLabel, orderOf: projectOrder(), job, alternates: Math.min(altCount(), N().ALTERNATES_AI) })
      : N().basic(pool, brief.seconds, { handles: L.handles, lineOf, title: brief.topic ? US.cap(brief.topic) : 'Narrative', alternates: altCount() });
    // the whole shortlist, best first: more alternatives than the AI named can follow from it
    pool.ranked = pool.slice().sort((a, b) => (b.rel * 0.6 + b.strength * 0.4) - (a.rel * 0.6 + a.strength * 0.4)).map(c => c.id);
    const col = narrativeColumn(nar, brief, pool.length, pool);
    if (tl) { col.narrative.timeline = tl.name; saveNow(); }
    const secs = N().total(nar.beats, L.handles);
    const short = (secs < brief.seconds * 0.9 ? ' – it came out shorter: add more selects or try a broader topic' : '') + (pool.missing && pool.missing.length ? ` · ${SAI().missingNote(pool.missing)}` : '');
    return { narrative: nar, column: col, brief, summary: `“${nar.title}” – ${US.plural(nar.beats.length, 'line')}, ${US.fmtDur(secs)} (asked for ${fmtSecs(brief.seconds)}${short})${nar.by === 'basic' ? ' · basic version (no AI)' : ''} – ${BOARD ? 'on the board' : 'saved'} as “${col.name}”${tl ? ` · from the lines in “${tl.name}”` : ''}` };
  }
  /**
   * A narrative group as build groups: Hook, Build, Payoff (by position, so rearranging on the board counts), each line in
   * the colour of the theme it came from, trimmed lines at their trimmed times.
   */
  const ALT_LABEL = 12; // Tan: alternatives stand apart from the story's colours
  const ALT_COUNTS = [5, 12, 25, 50, 100, Infinity];
  /** How many alternatives the editor wants (Infinity = every shortlisted line that didn't make the story). */
  const altCount = () => { const v = US.settings.get('story.narrativeAltCount', 12); return v === 'all' ? Infinity : Math.max(1, +v || 12); };
  /** The narrative's alternatives still worth offering (not in the story now), at most n. */
  function narrativeAlternates(col, n = altCount()) {
    const inStory = new Set(col.cards.filter(k => k.lineId).map(k => k.lineId)), seen = new Set(), out = [];
    // the AI's picks first (each with a reason), then the rest of the shortlist, best first
    const named = (col.narrative && col.narrative.alternates) || [], rest = ((col.narrative && col.narrative.shortlist) || []).map(id => ({ lineId: id, why: '' }));
    for (const a of named.concat(rest)) {
      if (out.length >= n) break;
      if (!lineById.has(a.lineId) || inStory.has(a.lineId) || seen.has(a.lineId)) continue;
      seen.add(a.lineId); out.push(a);
    }
    return out;
  }
  function narrativeGroups(col, { alternates = US.settings.get('story.narrativeAlts', true) } = {}) {
    const g = wallGroups([col])[0]; if (!g || !g.lineIds.length) return [];
    const sel = selectionMap({ themes: true, board: false, builds: false }), labels = {};
    for (const id of g.lineIds) { const x = sel.get(id); labels[id] = x ? x.label : g.label; }
    const ids = g.lineIds;
    const parts = ids.length >= 3 ? [['Hook', ids.slice(0, 1)], ['Build', ids.slice(1, -1)], ['Payoff', ids.slice(-1)]] : [[col.name, ids]];
    // why each beat is there (what the AI said it does), as a marker on its clip
    const notes = Object.fromEntries(col.cards.filter(k => k.lineId && k.note).map(k => [k.lineId, k.note]));
    const groups = parts.map(([name, lineIds], i) => ({ name, label: g.label, lineIds, labels, trims: g.trims, pinned: new Set(),
      lineMarks: Object.fromEntries(lineIds.filter(id => notes[id]).map(id => [id, { name: `${name}: ${notes[id]}`.slice(0, 64), comment: notes[id] }])),
      ideas: g.ideas.filter(x => (x.before ? lineIds.includes(x.before) : i === parts.length - 1)) }));
    // after the payoff: other selects the editor could swap in, each with a marker saying why
    const alts = alternates ? narrativeAlternates(col) : [];
    if (alts.length) groups.push({ name: 'Alternative selects', label: ALT_LABEL, lineIds: alts.map(a => a.lineId), labels: {}, trims: {}, pinned: new Set(), ideas: [],
      lineMarks: Object.fromEntries(alts.map(a => [a.lineId, { name: `Alternative${a.why ? ': ' + a.why : ''}`.slice(0, 64), comment: a.why || '' }])) });
    return groups;
  }
  async function buildNarrative(job, col, { name, alternates } = {}) {
    if (!col) throw new US.UserError('NOTHING_FOUND', { title: 'There’s no narrative yet.', action: 'Make one on Story › Build › Narrative first.' });
    const look = lookOptions();
    look.strong = Object.assign({}, look.strong, { first: false }); // keep the story's order
    return buildSequence(job, { name: name || `Story – ${col.narrative.title}`, groups: narrativeGroups(col, alternates == null ? {} : { alternates }), look });
  }

  /* ================= moments (S5) ================= */
  const MOMENT_PICKY = {
    all: ['Every possible moment', 'faint cues too – a stumble, a short pause'],
    balanced: ['Balanced', 'clear moments'],
    best: ['Only the best', 'the stand-out moments']
  };
  /** Moments use their score as the pass level; interviewer and short lines are allowed (that's often where they are). */
  const momentPass = (l, score) => (score - 0.15) / 0.6;
  /** The moments kept at the How picky setting, optionally of one type. */
  function pickMoments(list, { type = 'all', opts = pickyFor(null) } = {}) {
    const by = new Map(list.map(m => [m.lineId, m]));
    const ids = list.filter(m => (type === 'all' || m.type === type) && lineById.has(m.lineId)).map(m => m.lineId);
    const keep = new Set(pickLines(ids, { relOf: id => by.get(id).score, groupOf: interviewOf, opts: Object.assign({}, opts, { maxPerTheme: 1e6 }), passOf: momentPass }));
    return list.filter(m => keep.has(m.lineId));
  }
  function lineContext() {
    const m = new Map();
    for (const t of state.transcripts) t.lines.forEach((l, i) => m.set(l.id, { prev: t.lines[i - 1] || null, next: t.lines[i + 1] || null }));
    return id => m.get(id) || {};
  }
  /** What is kept about an interview's sound (US.understand), or null: not listened to, or seeing and hearing is off. */
  function heardRecord(t) {
    const U = US.understand;
    if (!U || !U.peek || !t || !t.path) return null;
    try { return U.route() === 'off' ? null : U.peek(t.path); } catch (e) { return null; }
  }
  /** Have the interviews in scope been listened to by something that hears laughter? -> {of, done, off, canHear} */
  function heardState() {
    const U = US.understand, P = U ? U.plan() : { route: 'off' }, keys = new Set(scopeTranscripts().map(t => t.key));
    return Object.assign(MO().listened(state.transcripts.filter(t => keys.has(t.key)), heardRecord), { off: P.route === 'off', canHear: !!(P.mac || P.quick || P.listenModel) });
  }
  /** The candidates found from the words and timing (worked out again only when the transcripts or names change), and from what was heard. */
  const lineShots = new Map();   // shots offered and chosen for a narrative's lines (shotsBox)
  let linesStamp = 0, candMemo = null, planMemo = null;
  /** Moments in the lines chosen to work on (found with each whole interview around them, for the timing cues). */
  function momentCandidates() {
    const sc = scopeOf(), key = linesStamp + '|' + state.transcripts.length + '|' + JSON.stringify(state.speakers) + '|' + sc.kind + (sc.keys || []).join(',') + '|' + state.transcripts.map(t => (heardRecord(t) || {}).at || 0).join();
    if (!candMemo || candMemo.key !== key) {
      const ids = sc.kind === 'all' ? null : new Set(scopeLines().map(l => l.id));
      candMemo = { key, list: MO().detect(state.transcripts, { speakerName, heardOf: t => (heardRecord(t) || {}).sounds || null }).filter(m => !ids || ids.has(m.lineId)) };
    }
    return candMemo.list;
  }
  /**
   * What checking moments with AI involves at the How picky setting: Everything useful checks every candidate, Balanced
   * the best 240, Only the best the best 120. -> {found, checked, cap, every, calls, usd, free, name}
   */
  function momentsPlan({ opts = pickyFor(null) } = {}) {
    const found = MO().sendable(momentCandidates()), cap = MO().capFor(opts.s), ai = US.ai && US.ai.available();
    const key = [candMemo.key, cap, ai ? US.ai.label() : 'none', ctxOn(), Math.floor(Date.now() / 60000)].join('|');
    if (planMemo && planMemo.key === key) return planMemo.plan;
    const plan = { found: found.length, checked: Math.min(found.length, cap), cap, every: cap === Infinity, calls: 0, usd: 0, free: false, name: ai ? US.ai.label() : '' };
    if (ai && plan.checked) {
      const reqs = MO().requests(found, { lineOf: id => lineById.get(id), ctxOf: lineContext(), speakerName, max: cap, transcripts: ctxOn() ? scopeTranscripts() : null });
      const c = SAI().cost(reqs.map(b => b.req));
      Object.assign(plan, { calls: reqs.length, usd: c.usd, free: c.free }, c.name ? { name: c.name } : {});
    }
    planMemo = { key, plan };
    return plan;
  }
  /** Find moments in every transcript (with AI: the ones How picky allows are checked and described). Kept with the project. */
  async function findMoments(job, { useAI = false } = {}) {
    await ready(); loadState();
    const ai = !!(useAI && US.ai && US.ai.available());
    await linesInScope(job);
    job && job.set({ who: 'computer', msg: `Looking for moments in ${scopeLabel().replace(/^All /, 'all ')}` });
    let list = momentCandidates().slice(), plan = null;
    if (ai && list.length) {
      plan = momentsPlan();
      // many small requests never reach the per-request question, so approve the whole run once (and check the monthly cap)
      if (!plan.free && US.ai.approveTotal) await US.ai.approveTotal(plan.usd, `Checking ${plan.checked} moments (${plan.calls} requests)`);
      list = await MO().classifyAI(list, { lineOf: id => lineById.get(id), ctxOf: lineContext(), speakerName, job, max: plan.cap, transcripts: ctxOn() ? scopeTranscripts() : null });
    }
    // a run on part of the material keeps the moments found before in the rest (the interview log uses them all)
    const sc = scopeOf(), mineIds = sc.kind === 'all' ? null : new Set(scopeLines().map(l => l.id));
    const others = mineIds && state.moments ? state.moments.list.filter(m => !mineIds.has(m.lineId)) : [];
    state.moments = { at: Date.now(), by: ai ? 'ai' : 'basic', checked: plan ? plan.checked : 0, list: list.concat(others) };
    saveNow();
    const c = MO().counts(list);
    return { moments: list, summary: list.length ? `${US.plural(list.length, 'moment')}: ${MO().ORDER.filter(t => c[t]).map(t => `${c[t]} ${MO().TYPES[t].plural.toLowerCase()}`).join(', ')}${ai ? ` (${plan.checked === plan.found ? 'all' : `the best ${plan.checked} of ${plan.found}`} checked by ${plan.name})` : ' (basic, no AI)'}` : 'No moments found' };
  }
  /** A board group per type (“Moments · Bloopers”), each card noting why. -> number of cards added */
  function addMomentsToBoard(list) {
    B().ensure(state.wall);
    const have = new Set(state.wall.columns.flatMap(c => c.cards.map(k => k.lineId)).concat(state.wall.loose.map(l => l.card.lineId)));
    let n = 0;
    for (const t of MO().ORDER) {
      const ms = list.filter(m => m.type === t && !have.has(m.lineId) && lineById.has(m.lineId));
      if (!ms.length) continue;
      const name = `Moments · ${MO().TYPES[t].plural}`;
      let col = state.wall.columns.find(c => c.name === name);
      if (!col) { col = { id: US.uid('c'), name, label: MO().TYPES[t].label, moments: t, cards: [] }; state.wall.columns.push(col); }
      for (const m of ms) { col.cards.push({ lineId: m.lineId, note: m.reasons[0] || '' }); have.add(m.lineId); n++; }
    }
    ensureColours(); saveNow();
    return n;
  }
  /**
   * Themes from moments, one per type in that type's colour (“Moments · Funny” in Mango, “Moments · Bloopers” in Rose…),
   * so they stay told apart when built, highlighted or shared. -> {theme (the first), themes, added}
   */
  function momentsTheme(list, type = 'all') {
    const types = type === 'all' ? MO().ORDER : [type], themes = []; let added = 0;
    for (const ty of types) {
      const ids = list.filter(m => m.type === ty && lineById.has(m.lineId)).map(m => m.lineId);
      if (!ids.length && type === 'all') continue;
      const name = `Moments · ${MO().TYPES[ty].plural}`, want = MO().TYPES[ty].label;
      let th = state.themes.find(t => t.custom && t.name === name);
      if (!th) { th = newThemeFrom(name, ids); added += th.lineIds.length; }
      else added += addLinesToTheme(th, ids, { manual: true });
      th.label = want;    // the type's own colour, as on the markers and the Moments list
      themes.push(th);
    }
    saveNow();
    return { theme: themes[0] || null, themes, added };
  }
  /**
   * A sequence of moments grouped by type: each type in its own colour (colour) and every clip with a marker saying
   * what it is and why (labels: “Funny – laughter”). Story's other timeline options (handles, theme names) apply.
   */
  async function buildMoments(job, list, { colour = true, labels = true, name = 'Story – moments' } = {}) {
    await ready(); loadState();
    const T5 = MO().TYPES, groups = [];
    for (const ty of MO().ORDER) {
      const ms = list.filter(m => m.type === ty && lineById.has(m.lineId));
      if (!ms.length) continue;
      groups.push({ name: T5[ty].plural, label: T5[ty].label, lineIds: ms.map(m => m.lineId), pinned: new Set(), ideas: [], trims: {}, anyVoice: true,
        lineMarks: labels ? Object.fromEntries(ms.map(m => [m.lineId, { name: `${T5[ty].name}${m.reasons && m.reasons[0] ? ' – ' + m.reasons[0].replace(/\s*\(.*$/, '') : ''}`.slice(0, 60), comment: (m.reasons || []).join(' · ') }])) : null });
    }
    if (!groups.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no moments to build.', action: 'Find moments first, or choose another type.' });
    const look = Object.assign(lookOptions(), { colour, strong: Object.assign({}, lookOptions().strong, { highlight: false, first: false }) });
    return buildSequence(job, { name, groups, look });
  }
  /** Range markers on a string-out for the moments heard in it, coloured by type. Running again replaces them. */
  async function markMoments(job, { seqId, list }) {
    await ready(); loadState();
    if (!seqId) throw new US.UserError('NO_SEQUENCE', { action: 'Choose your string-out first.' });
    const tl = await timelineTranscript(job, { seqId, tracks: 'auto' });
    const marks = MO().markers(tl.result.entries, list);
    if (!marks.length) throw new US.UserError('NOTHING_FOUND', { title: `None of these moments are in “${tl.info.name}”.`, action: tl.result.entries.length ? 'Pick the string-out with your interviews, or show more moments.' : `The clips in this sequence have no transcripts yet – ${READ_FIRST}.` });
    state.momentMarkers = state.momentMarkers || {};
    const prev = state.momentMarkers[seqId];
    if (prev && prev.guids && prev.guids.length) { try { await US.host.call('removeSequenceMarkers', { seqId, guids: prev.guids }); } catch (e) { /* already gone */ } }
    job.set({ who: 'premiere', msg: `Marking ${US.plural(marks.length, 'moment')}` });
    const guids = await US.host.call('addSequenceMarkers', { seqId, markers: marks.map(m => ({ start: m.start, end: m.end, name: m.name, comment: m.comment, color: m.color })) });
    state.momentMarkers[seqId] = { guids: guids || [], at: Date.now(), count: marks.length };
    saveNow();
    const missing = list.length - new Set(marks.map(m => m.lineId)).size;
    return { marks, tl, summary: `${US.plural(marks.length, 'moment')} marked on “${tl.info.name}”${prev ? ' (the earlier ones replaced)' : ''}${missing > 0 ? ` · ${missing} not in this sequence` : ''}` };
  }
  async function removeMomentMarkers(job, seqId) {
    await ready(); loadState();
    const prev = (state.momentMarkers || {})[seqId];
    if (prev && prev.guids && prev.guids.length) { try { await US.host.call('removeSequenceMarkers', { seqId, guids: prev.guids }); } catch (e) { /* already gone */ } }
    if (state.momentMarkers) delete state.momentMarkers[seqId];
    saveNow();
    return { summary: prev ? `${US.plural(prev.count || prev.guids.length, 'moment marker')} removed` : 'There were no moment markers to remove' };
  }

  /* ================= reading transcripts ================= */
  /* ================= interview questions ================= */
  const Q = () => US.storyQuestions, CTX = () => US.storyContext, ctxOn = () => !!(US.storyContext && US.storyContext.on());
  /** Each question's colour: the theme colours in turn. */
  const questionLabel = q => THEME_PALETTE[q % THEME_PALETTE.length];
  /** The transcripts with only the lines being worked on (What to work on), in project order. */
  function scopeTranscripts(lines = scopeLines()) {
    const keep = new Set(lines.map(l => l.id));
    return state.transcripts.map((t, i) => ({ key: t.key, name: t.name, n: i + 1, lines: t.lines.filter(l => keep.has(l.id)) })).filter(t => t.lines.length);
  }
  /** The shared transcript of what you're working on: how big, what it costs, and until when Claude holds it. */
  let ctxMemo = null;
  function contextInfo() {
    const model = US.ai.claudeModel(), key = [linesStamp, scopeLabel(), model].join('|');
    if (!ctxMemo || ctxMemo.key !== key) {
      const reqs = CTX().requests(scopeTranscripts(), { task: () => '', feature: '' });
      ctxMemo = { key, blocks: reqs.map(b => b.req.user[0]), lines: scopeLines().length, chars: reqs.reduce((n, b) => n + b.req.user[0].text.length, 0) };
    }
    const now = Date.now(), untils = ctxMemo.blocks.map(b => US.ai.warmUntil(b, model)), until = untils.length && untils.every(u => u > now) ? Math.min(...untils) : 0;
    const p = US.ai.MODELS[model], tok = ctxMemo.chars / 3.6;
    return { lines: ctxMemo.lines, parts: ctxMemo.blocks.length, until, first: tok * p.in * 2 / 1e6, again: tok * p.cacheRead / 1e6 };
  }
  /** “Claude Opus 5.5 has your 2,340 lines until 15:42 – each request reads them for about 1¢, plus its answer.” */
  function contextLine() {
    if (!US.ai || US.ai.provider() === 'none') return '';   // no AI: nothing is read and nothing costs anything
    const c = contextInfo(), fmt = usd => { const t = US.ai.fmtUSD(usd); return /^under/.test(t) ? t : 'about ' + t; }, n = c.lines.toLocaleString('en-GB');
    if (c.until) return `${US.ai.label()} has your ${n} lines until ${new Date(c.until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} – each request reads them for ${fmt(c.again)}, plus its answer.`;
    return `${US.ai.label()} reads all ${n} lines once (${fmt(c.first)}${c.parts > 1 ? ` in ${c.parts} parts` : ''}) and keeps them for an hour: every request after that – Themes, Find more, Moments, Questions, Ask – reads them for ${fmt(c.again)}, plus its answer.`;
  }
  /** Find every answer to the editor's questions (with AI: full answers; without: the lines that share the words). */
  async function findAnswers(job, { questions, useAI = false }) {
    await ready(); loadState();
    const ts = scopeTranscripts(await linesInScope(job));
    if (!ts.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no lines to read.', action: 'Choose what to work on in Story › 1 Interviews.' });
    const ai = useAI && US.ai && US.ai.available();
    const results = ai ? await Q().findAI(questions, ts, { job, nameOf: p => (ts.find(t => t.key === p.key) || {}).name }) : Q().basic(questions, ts);
    state.questions = { at: Date.now(), by: ai ? 'ai' : 'basic', list: questions, results: Array.from(results), missing: SAI().missingNote(results.missing) };
    saveNow();
    const n = results.reduce((k, r) => k + r.answers.length, 0), none = results.filter(r => !r.answers.length).length;
    return { summary: `${US.plural(n, 'answer')} to ${US.plural(questions.length, 'question')}${none ? ` · ${none} with no answer found` : ''}${state.questions.missing ? ' · ' + state.questions.missing : ''}` };
  }
  /** Each answer as one clip from its first line to its last (with the question being asked first, if wanted). */
  function answerSpans(r, { asked = false } = {}) {
    const idx = Q().indexOf(state.transcripts);
    return r.answers.map(a => {
      const ls = Q().linesOf(a, idx, { asked });
      if (!ls.length) return null;
      const multi = new Set(ls.map(l => l.speaker)).size > 1;
      return { a, lineId: ls[0].id, speaker: (ls.find(l => l.id === a.from) || ls[0]).speaker, start: ls[0].start, end: ls[ls.length - 1].end, text: ls.map(l => (multi ? `${speakerName(l.speaker)}: ` : '') + l.text).join(' ') };
    }).filter(Boolean);
  }
  /** A new sequence: each question's answers together (best first), in the question's colour, a marker on each answer. */
  async function buildAnswers(job, { asked = false, name = 'Story – interview answers' } = {}) {
    await ready(); loadState();
    const sq = state.questions;
    if (!sq) throw new US.UserError('NOTHING_FOUND', { title: 'There are no answers yet.', action: 'Type your questions in Story › 3 Find › Questions and press “Find the answers”.' });
    const groups = sq.results.map(r => {
      const g = { name: `Q${r.q + 1} ${Q().short(r.question)}`, label: questionLabel(r.q), lineIds: [], trims: {}, lineMarks: {}, pinned: new Set(), ideas: [] };
      for (const s of answerSpans(r, { asked })) {
        if (g.trims[s.lineId]) continue;
        g.lineIds.push(s.lineId); g.trims[s.lineId] = { start: s.start, end: s.end };
        g.lineMarks[s.lineId] = { name: `Q${r.q + 1}: ${s.a.summary || Q().short(r.question, 6)}`, comment: r.question };
      }
      return g;
    }).filter(g => g.lineIds.length);
    if (!groups.length) throw new US.UserError('NOTHING_FOUND', { title: 'No answers were found to build.', action: 'Try the questions in other words, or with AI.' });
    const L = lookOptions();
    return buildSequence(job, { name, groups, look: Object.assign({}, L, { strong: Object.assign({}, L.strong, { first: false, highlight: false }) }) });
  }

  /* ================= Like a reference cut ================= */
  const RF = () => US.storyReference;
  /**
   * Read a reference: a timeline in the project (what's heard in it, from Story's transcripts) or a transcript file of
   * any video. With AI its beats (the transcript's text only); without, its rhythm. Kept as state.reference.
   */
  async function readReference(job, { seqId = '', file = '', useAI = true } = {}) {
    await ready(); loadState();
    let lines, name;
    if (file) {
      const f = US.normPath(file); name = US.stem(f);
      lines = RF().normalise(T.parseFile(f).segments || []);
    } else {
      const tl = await timelineTranscript(job, { seqId, tracks: 'auto' }); name = tl.info.name;
      lines = RF().normalise(tl.result.entries.map(e => ({ start: e.start, end: e.end, speaker: e.speaker || e.speakerKey || '', text: e.text })));
    }
    if (lines.length < 2) throw new US.UserError('NOTHING_FOUND', { title: `There’s too little speech in “${name}” to read its shape.`, action: file ? 'Choose a transcript (.srt, .vtt or .txt with times) of the whole video.' : `Choose a timeline with transcribed interview clips – ${READ_FIRST}.` });
    let r;
    if (useAI && US.ai && US.ai.available()) {
      job && job.set({ who: 'ai', msg: `${US.ai.label()} is reading the shape of “${name}”` });
      r = RF().organise(await US.ai.json(RF().request(lines, { name })), lines);
      if (!r.beats.length) r = RF().basic(lines);
    } else r = RF().basic(lines);
    state.reference = Object.assign({ name, source: file ? 'file' : 'timeline', on: true, at: Date.now() }, r);
    saveNow();
    return { reference: state.reference, summary: `“${name}”: ${US.plural(r.beats.length, 'beat')} over ${US.fmtDur(r.seconds)}${r.by === 'basic' ? ' (its rhythm only – no AI)' : ` – ${r.beats.map(b => b.role).join(' → ')}`}` };
  }

  /* ================= From a script: find each line of a script or paper edit ================= */
  const SC = () => US.storyScript;
  /**
   * Find every line of a script in the interviews in scope: word for word where it's said, else the closest; with AI,
   * lines that aren't said word for word are matched by meaning from the closest candidates (text only).
   * Kept with the project as state.script = {text, at, by, parsed, matches: {unitId: [match]}, chosen: {unitId: index|-1}}.
   */
  async function matchScript(job, { text, useAI = false } = {}) {
    await ready(); loadState();
    const parsed = SC().parse(text);
    const units = parsed.units.filter(u => !u.note);
    if (!units.length) throw new US.UserError('BAD_INPUT', { title: 'There are no script lines to find.', action: 'Paste the script or paper edit – one soundbite or sentence per line. Lines in [brackets] are kept as notes.' });
    const lines = await linesInScope(job), keepIds = new Set(lines.map(l => l.id));
    job && job.set({ who: 'computer', msg: `Finding ${US.plural(units.length, 'script line')} in the interviews` });
    const found = SC().match(parsed.units, state.transcripts, { keep: l => keepIds.has(l.id), speakerOf: l => speakerName(l.speaker) });
    let by = 'words';
    const weak = units.filter(u => !(found.get(u.id) || []).some(m => m.score >= 0.6));
    if (useAI && weak.length && US.ai && US.ai.available()) {
      job && job.set({ who: 'ai', msg: `${US.ai.label()} is matching ${US.plural(weak.length, 'line')} by meaning` });
      const asks = weak.map(u => {
        const have = (found.get(u.id) || []).map(m => ({ m, text: m.text, lineId: m.lineIds[0] }));
        for (const r of T.search(u.text, lines, { limit: 8 })) if (!have.some(x => x.m.lineIds.includes(r.line.id))) {
          const t = clipOfLine.get(r.line.id), i = linesIndex.get(r.line.id), n = T.lineWords(r.line.text).length;
          have.push({ m: { key: t.key, lineIds: [r.line.id], from: [i, 0], to: [i, n - 1], score: 0, grade: 'weak', text: r.line.text }, text: r.line.text, lineId: r.line.id });
        }
        return { unit: u, cands: have.slice(0, 8).map((x, k) => Object.assign(x, { id: 'L' + (k + 1), speaker: speakerName((lineById.get(x.lineId) || {}).speaker) })) };
      }).filter(a => a.cands.length);
      if (asks.length) {
        const r = await US.ai.json(SC().request(asks));
        for (const pk of (r && r.picks) || []) {
          const a = asks.find(x => x.unit.id === String(pk.unit)), c = a && a.cands.find(x => x.id === String(pk.line));
          if (!c) continue;
          const list = found.get(a.unit.id) || [];
          found.set(a.unit.id, [Object.assign({}, c.m, { grade: 'ai', why: String(pk.why || '').slice(0, 120) })].concat(list.filter(m => m !== c.m)));
        }
        by = 'ai';
      }
    }
    const matches = {}, chosen = {};
    for (const u of units) { const ms = found.get(u.id) || []; matches[u.id] = ms; chosen[u.id] = ms.length && (ms[0].grade !== 'none') ? 0 : -1; }
    state.script = { text: String(text), at: Date.now(), by, parsed, matches, chosen };
    saveNow();
    const g = k => units.filter(u => chosen[u.id] >= 0 && matches[u.id][0].grade === k).length;
    const none = units.filter(u => chosen[u.id] < 0).length;
    return { summary: `${US.plural(units.length, 'script line')}: ${g('exact')} said word for word, ${g('close')} close${g('ai') ? `, ${g('ai')} matched by meaning` : ''}${g('weak') ? `, ${g('weak')} loose` : ''}${none ? `, ${none} not found` : ''}` };
  }
  /** Build the script in its order: a group per section, each match cut to its words. */
  async function buildScript(job, { name = 'Story – from the script' } = {}) {
    await ready(); loadState();
    const sc = state.script;
    if (!sc) throw new US.UserError('NOTHING_FOUND', { title: 'No script has been matched yet.', action: 'Paste it in Story › 4 Build › From a script and press “Find the script lines”.' });
    const chosen = new Map();
    for (const [id, k] of Object.entries(sc.chosen)) if (k >= 0 && sc.matches[id] && sc.matches[id][k]) chosen.set(id, sc.matches[id][k]);
    const named = sc.parsed.sections.some(Boolean);
    const groups = SC().groups(sc.parsed, chosen, id => lineById.get(id), { labels: named ? THEME_PALETTE : [] });
    if (!groups.length) throw new US.UserError('NOTHING_FOUND', { title: 'None of the script lines have a match to build.', action: 'Choose a match for some lines, or try them in other words.' });
    const L = lookOptions();
    const look = Object.assign({}, L, { handles: 0, inOrder: false, themeNames: named ? L.themeNames : 'none', strong: Object.assign({}, L.strong, { first: false, highlight: false }), bites: Object.assign({}, L.bites, { sentences: false, noInterviewer: false, minSeconds: 0, tight: false, why: true }) });
    return buildSequence(job, { name, groups, look });
  }

  /* ================= Ask your interviews ================= */
  const A = () => US.storyAsk;
  const askIdx = () => A().indexOf(state.transcripts);
  /**
   * Ask anything about the interviews (or follow up an earlier ask: askId). The AI reads the shared transcript of what
   * you're working on (cached an hour) and answers in words and groups of clips. Nothing changes in Premiere.
   * -> {ask, summary}; the ask is kept with the project (the last 20).
   */
  async function askInterviews(job, { request, askId = null }) {
    await ready(); loadState();
    if (!state.transcripts.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no transcripts yet.', action: `Story needs them first: ${READ_FIRST} (Story › 1 Interviews).` });
    if (!US.ai || !US.ai.available()) throw new US.UserError('AI_KEY');
    if (!String(request || '').trim()) throw new US.UserError('BAD_INPUT', { title: 'Type what you’re looking for first.' });
    state.asks = state.asks || [];
    const prev = askId ? state.asks.find(x => x.id === askId) : null;
    const ts = scopeTranscripts(await linesInScope(job));
    if (!ts.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no lines to read.', action: 'Choose what to work on in Story › 1 Interviews.' });
    // a follow-up replays the earlier answers part by part, so it must read the same interviews as the ask did
    const scopeSig = ts.map(t => t.key).join('|');
    if (prev && prev.scopeSig && prev.scopeSig !== scopeSig) throw new US.UserError('BAD_INPUT', { title: `Story is working on other interviews than when you asked this${prev.scope ? ` (then: ${prev.scope})` : ''}.`, action: 'Choose the same interviews in Story › 1 Interviews to follow it up, or ask it afresh.' });
    // the first message is always the transcripts + the original request, so a follow-up reads it from the cache
    // “what haven’t I used yet?”: the open sequence is the cut – its lines are named to the AI and left out of the answer
    const round = { text: request }, wantCut = A().asksUnused(request);
    let cut = null;
    if (wantCut) {
      const seq = US.ctx && US.ctx.sequence;
      if (!seq) throw new US.UserError('NO_SEQUENCE', { title: US.say('Open the sequence that is your cut first.'), action: 'Then ask again – the answer leaves out what’s already in it.' });
      cut = await cutLines(job, seq.id);
      if (!cut.heard.size) throw new US.UserError('NOTHING_FOUND', { title: `None of your interviews are heard in “${cut.name}”.`, action: US.say('Open the sequence that is your cut, then ask again.') });
      round.notes = CTX().parts(ts).map(p => A().cutNote(p, cut.heard));
    } else if (prev && prev.cut) { try { cut = await cutLines(job, prev.cut.seqId); } catch (e) { cut = null; } }
    const rounds = prev ? prev.rounds.concat([round]) : [round], r = rounds.length - 1, noteOf = (j, k) => (rounds[j].notes || [])[k] || '';
    const reqs = CTX().requests(ts, { feature: 'Ask', maxTokens: 16000, effort: 'medium', task: (k, n) => A().task(prev ? prev.request : request, k, n) + noteOf(0, k) });
    if (reqs.length > 1 && US.ai.approveTotal) await US.ai.approveTotal(SAI().cost(reqs.map(b => b.req)).usd, `Ask (${reqs.length} parts)`);
    const out = [], missing = [];
    for (let k = 0; k < reqs.length; k++) {
      job && job.check && job.check();
      job && job.set && job.set({ who: 'ai', msg: reqs.length > 1 ? `${US.ai.label()} is reading part ${k + 1} of ${reqs.length}` : `${US.ai.label()} is reading ${US.plural(reqs[k].lines.length, 'line')}` });
      job && job.progress && job.progress(0.05 + 0.9 * k / reqs.length);
      const turns = [];
      for (let j = 1; j <= r; j++) turns.push({ assistant: JSON.stringify((rounds[j - 1].parts || [])[k] || { answer: '', groups: [] }), user: A().followUp(rounds[j].text) + noteOf(j, k) });
      const info = {}, ans = await SAI().ask(Object.assign({}, reqs[k].req, { turns }), info);
      if (!ans) missing.push({ part: k + 1, of: reqs.length, lines: reqs[k].lines.length, name: `Interviews ${reqs[k].part.map(p => p.n).join(', ')}`, error: info.error });
      out.push(ans || { answer: '', groups: [] });
    }
    if (missing.length === reqs.length) throw missing[0].error || new US.UserError('AI_FAILED');
    rounds[r].parts = out;
    const result = A().organise(out, askIdx());
    // asked for what isn't in the cut (now or earlier in this conversation): clips wholly in it never come back
    if (cut && rounds.some(x => x.notes)) result.groups = A().withoutCut(result.groups, askIdx(), cut.heard);
    result.groups.forEach((g, i) => { g.label = THEME_PALETTE[i % THEME_PALETTE.length]; });
    const ask = prev || { id: US.uid('ask'), request, at: Date.now() };
    Object.assign(ask, { rounds, result, scope: scopeLabel(), scopeSig, by: US.ai.label(), updated: Date.now(), missing: SAI().missingNote(missing) });
    if (cut) ask.cut = cutOf(ask, cut); else delete ask.cut;
    state.asks = [ask].concat(state.asks.filter(x => x !== ask)).slice(0, 20);
    saveNow();
    const t = A().totals(result.groups, askIdx());
    return { ask, summary: result.groups.length ? `${US.plural(result.groups.length, 'group')} · ${US.plural(t.clips, 'clip')} · ${US.fmtDur(t.seconds)}` : 'Answered in words – no clips' };
  }
  /** The lines of the interviews heard in a sequence (your cut) -> {seqId, name, heard: Set of line ids}. */
  async function cutLines(job, seqId) {
    const tl = await timelineTranscript(job, { seqId, tracks: 'auto' });
    return { seqId, name: tl.info.name, heard: new Set(tl.result.entries.map(e => e.lineId)) };
  }
  /** What's kept with an answer about a cut: which sequence, when, and which of the answer's lines are in it. */
  function cutOf(a, cut) {
    const ids = new Set(a.result.groups.flatMap(g => askSpans(g).flatMap(s => s.lineIds)));
    return { seqId: cut.seqId, name: cut.name, at: Date.now(), used: [...ids].filter(id => cut.heard.has(id)) };
  }
  /** Check an answer against a sequence (the open one unless given): each clip already in it gets marked on the card. */
  async function askCut(job, { askId, seqId = null }) {
    const a = askById(askId);
    seqId = seqId || (US.ctx && US.ctx.sequence && US.ctx.sequence.id);
    if (!seqId) throw new US.UserError('NO_SEQUENCE', { title: US.say('Open the sequence that is your cut first.') });
    const cut = await cutLines(job, seqId);
    a.cut = cutOf(a, cut); saveNow();
    const t = A().cutTotals(a.result.groups, askIdx(), cut.heard);
    return { cut: a.cut, totals: t, summary: t.all || t.part ? `${t.all} of ${US.plural(t.clips, 'clip')} already in “${cut.name}”${t.part ? ` · ${t.part} partly` : ''}` : `None of these clips are in “${cut.name}” yet` };
  }
  /** Take the clips that are wholly in the cut out of an answer. -> how many went */
  function askLeaveOut(askId) {
    const a = askById(askId);
    if (!a.cut) return 0;
    const idx = askIdx(), before = A().totals(a.result.groups, idx).clips;
    a.result.groups = A().withoutCut(a.result.groups, idx, new Set(a.cut.used));
    a.updated = Date.now(); saveNow();
    return before - A().totals(a.result.groups, idx).clips;
  }
  function askById(id) { loadState(); const a = (state.asks || []).find(x => x.id === id); if (!a) throw new US.UserError('NOT_FOUND', { title: 'That answer isn’t here any more.', action: 'Ask again.' }); return a; }
  /** Each clip as one span from its first line to its last (its lead first, when wanted). */
  function askSpans(g, { lead = false } = {}) {
    const idx = askIdx();
    return g.items.map(it => {
      const ls = A().linesOf(it, idx, { lead });
      if (!ls.length) return null;
      const multi = new Set(ls.map(l => l.speaker)).size > 1;
      return { item: it, lineId: ls[0].id, lineIds: ls.map(l => l.id), speaker: (ls.find(l => l.id === it.from) || ls[0]).speaker, start: ls[0].start, end: ls[ls.length - 1].end, text: ls.map(l => (multi ? `${speakerName(l.speaker)}: ` : '') + l.text).join(' ') };
    }).filter(Boolean);
  }
  /** A new sequence from an answer: its groups in order, each clip whole, each group in its colour, a marker on each clip. */
  async function buildAsk(job, { askId, name, lead = false }) {
    const a = askById(askId);
    const groups = askGroups(a, { lead });
    if (!groups.length) throw new US.UserError('NOTHING_FOUND', { title: 'This answer has no clips to build.', action: 'Ask for clips, or follow up with “show me the clips”.' });
    const L = lookOptions();
    return buildSequence(job, { name: name || `Ask – ${A().title(a.request)}`, groups, look: Object.assign({}, L, { strong: Object.assign({}, L.strong, { first: false, highlight: false }) }) });
  }
  /**
   * An answer's groups for buildSequence: each clip keyed by its first line (the lead, when it's on) with the clip's
   * range as the trim. anyVoice: the AI chose whole thoughts, and a clip keyed by the interviewer's question (the lead)
   * must not be dropped as “an interviewer line” by the soundbite rules – that would lose the whole clip.
   */
  function askGroups(a, { lead = false } = {}) {
    return a.result.groups.map(g => {
      const G = { name: g.name, label: g.label, lineIds: [], trims: {}, lineMarks: {}, pinned: new Set(), ideas: [], anyVoice: true };
      for (const s of askSpans(g, { lead })) {
        if (G.trims[s.lineId]) continue;
        G.lineIds.push(s.lineId); G.trims[s.lineId] = { start: s.start, end: s.end };
        if (s.item.note) G.lineMarks[s.lineId] = { name: s.item.note.slice(0, 60), comment: `${g.name}: ${s.item.note}` };
      }
      return G;
    }).filter(g => g.lineIds.length);
  }
  /** Range markers on a sequence where the answer's clips are heard (your string-out), in each group's colour. */
  async function markAsk(job, { askId, seqId }) {
    const a = askById(askId);
    if (!seqId) throw new US.UserError('NO_SEQUENCE', { action: 'Choose the sequence to mark first.' });
    const tl = await timelineTranscript(job, { seqId, tracks: 'auto' }), marks = [];
    for (const g of a.result.groups) for (const s of askSpans(g)) {
      const ids = new Set(s.lineIds), es = tl.result.entries.filter(e => ids.has(e.lineId)).sort((x, y) => x.start - y.start);
      let run = null;
      const flush = () => { if (run) marks.push({ start: run.start, end: run.end, name: `${g.name}${s.item.note ? ': ' + s.item.note : ''}`.slice(0, 64), comment: s.text.slice(0, 500), color: LABEL_TO_MARKER[g.label] != null ? LABEL_TO_MARKER[g.label] : 2 }); };
      for (const e of es) { if (run && e.start - run.end < 1.5) run.end = Math.max(run.end, e.end); else { flush(); run = { start: e.start, end: e.end }; } }
      flush();
    }
    if (!marks.length) throw new US.UserError('NOTHING_FOUND', { title: `None of these clips are in “${tl.info.name}”.`, action: tl.result.entries.length ? 'Choose the sequence with these interviews in it (a string-out).' : `The clips in this sequence have no transcripts yet – ${READ_FIRST}.` });
    state.askMarkers = state.askMarkers || {};
    const old = state.askMarkers[seqId];
    if (old && old.guids && old.guids.length) { try { await US.host.call('removeSequenceMarkers', { seqId, guids: old.guids }); } catch (e) { /* already gone */ } }
    job.set({ who: 'premiere', msg: `Marking ${US.plural(marks.length, 'clip')}` });
    const guids = await US.host.call('addSequenceMarkers', { seqId, markers: marks });
    state.askMarkers[seqId] = { guids: guids || [], at: Date.now(), askId };
    saveNow();
    return { summary: `${US.plural(marks.length, 'range marker')} on “${tl.info.name}”${old ? ' (the earlier Ask markers replaced)' : ''}` };
  }
  async function removeAskMarkers(job, seqId) {
    loadState();
    const old = state.askMarkers && state.askMarkers[seqId];
    if (!old) return { summary: 'No Ask markers on that sequence.' };
    await US.host.call('removeSequenceMarkers', { seqId, guids: old.guids || [] });
    delete state.askMarkers[seqId]; saveNow();
    return { summary: `${US.plural((old.guids || []).length, 'marker')} removed` };
  }
  /** A theme per group (every line of its clips), in the group's colour – then Story's bins, builds and documents work on them. */
  function askThemes(askId) {
    const a = askById(askId), made = [];
    for (const g of a.result.groups) {
      const ids = Array.from(new Set(askSpans(g).flatMap(s => s.lineIds)));
      if (!ids.length) continue;
      const th = newThemeFrom(g.name, ids); th.label = g.label; made.push(th);
    }
    saveNow();
    return made;
  }
  /** The answer as plain text: the reply, then each group with its clips. */
  function askText(askId) {
    const a = askById(askId), out = [a.request, '', a.result.answer || ''];
    for (const g of a.result.groups) {
      out.push('', `${g.name}${g.summary ? ' – ' + g.summary : ''}`);
      askSpans(g).forEach((s, i) => { const t = clipOfLine.get(s.lineId); out.push(`${i + 1}. ${[speakerName(s.speaker) !== speakerName('') ? speakerName(s.speaker) : '', t ? t.name : ''].filter(Boolean).join(' · ')} ${US.fmtDur(s.start)}–${US.fmtDur(s.end)}${s.item.note ? ` (${s.item.note})` : ''}`, `   “${s.text}”`); });
    }
    return out.join('\n');
  }

  /** Shown on a feature that works best with AI when there's none: it runs its basic version – and what that means. */
  function noAINote(what) {
    return h('div.no-ai-note', ui.pill('No AI – basic version', 'var(--warn)'), h('span', what + ' '),
      h('a', { href: '#', onclick: e => { e.preventDefault(); US.tools.open('settings', { section: 'without-ai' }); } }, 'What’s different without AI'));
  }
  /** The switch for every Story build: clips in the order they were filmed, within each group. */
  function orderToggle(onChange) {
    return ui.toggle({ label: 'Keep clips in the order they were filmed', hint: 'Within each group: interview by interview, in time order – instead of best first or story order.', value: !!US.settings.get('story.keepOrder', false), onChange: x => { US.settings.set('story.keepOrder', x); if (onChange) onChange(x); } });
  }
  /** Play a line in the Source Monitor (Resolve: here), from a moment before it. */
  async function cueLine(l, at = l.start) {
    const t = clipOfLine.get(l.id);
    try {
      const items = await resolveItems([t]), id = items.get(t.key);
      if (!id) throw new US.UserError('NOT_FOUND', { title: `“${t.name}” isn’t linked to a clip.`, action: 'Link it in Story › 1 Interviews › Interviews and speakers, then try again.' });
      await US.host.cue(id, Math.max(0, at - 0.2), { play: true });
    } catch (err) { ui.showError(err); }
  }
  /* ---------- placing lines straight into the timeline: drag, at the playhead, the Source Monitor ---------- */
  /** How lines are placed: extra either side (s), colour by theme, insert or overwrite at the playhead. */
  function placeOpts() {
    // Resolve has its own choice (overwrite unless asked): its insert works on a copy of the timeline
    const mode = RES ? (US.settings.get('story.placeModeResolve', 'overwrite') === 'insert' ? 'insert' : 'overwrite') : US.settings.get('story.placeMode', 'insert') === 'overwrite' ? 'overwrite' : 'insert';
    return { handles: Number(US.settings.get('story.placeHandles', 0)) || 0, colour: US.settings.get('story.placeColour', true) !== false, mode };
  }
  /** A line's colour: the first theme it's in that has one. */
  function labelOfLine(l) {
    const th = (state.themes || []).find(t => t.label != null && t.lineIds.includes(l.id));
    return th ? th.label : null;
  }
  /** lines -> what gets placed (with the handles and colours chosen) */
  function placePieces(lines, labelOf = labelOfLine) {
    const o = placeOpts();
    return US.storyDrag.spans(lines, { handles: o.handles, labelOf: o.colour ? labelOf : () => null });
  }
  /** pieces -> the clips to place [{id, in, out, label?}] (finds each interview's clip and its length) */
  async function placeClipsFor(ps) {
    const ts = Array.from(new Set(ps.map(p => clipOfLine.get(p.lineId)).filter(Boolean)));
    const items = await resolveItems(ts);
    const ids = Array.from(new Set(Array.from(items.values())));
    const infos = ids.length ? await US.host.call('itemsInfo', { ids }) : [];
    const dur = new Map((infos || []).filter(Boolean).map(i => [i.id, i.duration]));
    const clips = US.storyDrag.ranges(ps, p => { const t = clipOfLine.get(p.lineId); return t ? items.get(t.key) : null; }, id => dur.get(id));
    if (!clips.length) throw new US.UserError('NOT_FOUND', { title: 'This interview isn’t linked to a clip in the project.', action: 'Link it in Story › 1 Interviews › Interviews and speakers, then try again.' });
    return clips;
  }
  /** Start dragging lines onto the timeline (see 22-story-drag.js). */
  function dragLines(e, lines, { labelOf = labelOfLine } = {}) {
    const l = lines[0], t = l && clipOfLine.get(l.id);
    US.storyDrag.begin(e, { pieces: lines.length ? placePieces(lines, labelOf) : [], itemsFor: placeClipsFor,
      name: l ? `${speakerName(l.speaker) !== speakerName('') ? speakerName(l.speaker) : (t ? t.name : 'Line')} ${US.fmtDur(l.start)}`.replace(/:/g, '.') : 'Line' });
  }
  /** Lines at the playhead of the open sequence (insert or overwrite, as chosen); the playhead moves past them. */
  async function placeAtPlayhead(lines, { labelOf = labelOfLine } = {}) {
    try {
      if (!lines.length) return;
      const o = placeOpts(), clips = await placeClipsFor(placePieces(lines, labelOf));
      const r = await US.host.call('storyPlaceAtPlayhead', { clips, mode: o.mode });
      const notes = (r.notes || []).join(' ');
      if (r.copied) await US.refreshContext();
      if (r.copied) ui.toast({ type: notes ? 'warn' : 'ok', title: `${US.plural(clips.length, 'line')} inserted at ${US.fmtDur(r.start)} – on a copy`, text: `“${r.seqName}” is open, with the rest of the timeline moved along (Resolve can’t insert by script, so your original is left as it was). The next lines you insert go into it.${notes ? ' ' + notes : ''}`, timeout: notes ? 12000 : 8000 });
      else ui.toast({ type: notes ? 'warn' : 'ok', title: `${US.plural(clips.length, 'line')} ${r.mode === 'insert' ? 'inserted' : 'placed'} at ${US.fmtDur(r.start)}`, text: `The playhead is now after them.${notes ? ' ' + notes : ''}`, timeout: notes ? 10000 : 3000 });
    } catch (err) { ui.showError(err); }
  }
  /** Pro View: lines after the last clip of the open sequence (same pieces, handles and colours as at the playhead;
      nothing is there, so nothing is overwritten or moved). */
  async function placeAtEnd(lines, { labelOf = labelOfLine } = {}) {
    try {
      if (!lines.length) return;
      if (!US.ctx.sequence) throw new US.UserError('NO_SEQUENCE');
      const clips = await placeClipsFor(placePieces(lines, labelOf));
      const info = await US.host.call('sequenceInfo', { seqId: US.ctx.sequence.id, clips: false });
      const at = Number(info.duration) || 0;
      await US.host.call('storyPlace', { seqId: info.id, cursor: at, method: 'relabel', clips: clips.map(c => ({ id: c.id, in: c.in, out: c.out, label: c.label })) });
      ui.toast({ type: 'ok', title: `${US.plural(clips.length, 'line')} added at the end of “${info.name}”`, text: `From ${US.fmtDur(at)}.`, timeout: 3000 });
    } catch (err) { ui.showError(err); }
  }
  /** A line in the Source Monitor with its In and Out set (Resolve: selected in the Media Pool with them marked). */
  async function openInSource(l) {
    try {
      const [c] = await placeClipsFor(placePieces([l], () => null));
      const r = await US.host.call('storySourceRange', c);
      if (!r.opened) ui.toast({ type: 'info', title: 'Selected in the Media Pool with In and Out marked', text: 'Resolve can’t open clips in the Source Viewer by script: double-click it to open the line there.', timeout: 5000 });
    } catch (err) { ui.showError(err); }
  }
  /** The obvious next step from Themes and Find: the same lines in Pro View's table (22-story-lines.js). */
  function proViewButton(source, { small = true, kind = 'secondary' } = {}) {
    return ui.button('Open in Pro View', { small, kind, icon: 'log', title: 'See these lines in one table – sort, tick several, add them to a sequence', onClick: () => US.tools.open('storylines', typeof source === 'function' ? source() : source) });
  }
  /** The two buttons on a line: Source Monitor with In/Out, and at the playhead. lines() -> the lines to place. */
  function placeButtons(l, lines = () => [l], labelOf = labelOfLine) {
    return [iconBtn('source', RES ? 'Select it in the Media Pool with the line’s In and Out marked' : 'Open in the Source Monitor with the line’s In and Out set', () => openInSource(l)),
      iconBtn('playhead', `Put it at the playhead (${placeOpts().mode === 'insert' ? (RES ? 'insert, on a copy' : 'insert') : 'overwrite'})`, () => placeAtPlayhead(lines(), { labelOf }))];
  }
  /** Options for dragging and placing lines (Find, Questions, the board). */
  function placeOptionsSection() {
    const o = placeOpts();
    return ui.section('Dragging and placing lines', [
      h('div.field-hint', 'Drag a line onto the timeline, or press its playhead button to put it at the playhead – video and audio, cut to the line. The other button opens it in the Source Monitor with its In and Out set.'),
      ui.field('Extra either side', ui.select({ options: [['0', 'None – exactly the line'], ['0.25', '¼ second'], ['0.5', '½ second'], ['1', '1 second']].map(([value, label]) => ({ value, label })), value: String(o.handles), onChange: v => US.settings.set('story.placeHandles', Number(v)) })),
      ui.toggle({ label: 'Colour by theme', hint: 'A line in a theme is placed in its theme’s colour (answers in their question’s, moments in their type’s, board cards in their group’s).', value: o.colour, onChange: x => US.settings.set('story.placeColour', x) }),
      RES ? ui.field('At the playhead', ui.select({ options: [{ value: 'overwrite', label: 'Overwrite – on the first free tracks' }, { value: 'insert', label: 'Insert – on a copy, later clips move along' }], value: o.mode, onChange: v => US.settings.set('story.placeModeResolve', v) }),
        'Overwrite puts lines on the first video and audio tracks that are free at the playhead. Resolve has no insert by script, so Insert makes a copy of the timeline (“– lines inserted”) with everything after the playhead moved along, and later inserts go into that copy.')
        : ui.field('At the playhead', ui.select({ options: [{ value: 'insert', label: 'Insert – later clips move along' }, { value: 'overwrite', label: 'Overwrite' }], value: o.mode, onChange: v => US.settings.set('story.placeMode', v) }))
    ], { open: false });
  }
  /**
   * The answer to an ask, to check before anything happens: the reply, then each group's clips (play, move, take out),
   * group names and colours to change, and how it lands – a new sequence, markers on a sequence, themes, Word or text.
   * onRefine(text): a follow-up typed under it.
   */
  function askCard(a, { onRefine } = {}) {
    const box = h('div.ask-card');
    let landing = US.settings.get('ask.landing', 'sequence'), seqPick = (US.ctx.sequence && US.ctx.sequence.id) || '', seqs = null;
    const lead = () => US.settings.get('ask.lead', false);
    const changed = () => { a.updated = Date.now(); saveNow(); draw(); };
    const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; const [x] = arr.splice(i, 1); arr.splice(j, 0, x); };
    function clipRow(g, it, i) {
      const idx = askIdx(), ls = A().linesOf(it, idx, { lead: lead() });
      if (!ls.length) return null;
      const first = ls[0], last = ls[ls.length - 1], t = clipOfLine.get(first.id), multi = new Set(ls.map(l => l.speaker)).size > 1;
      const main = (ls.find(l => l.id === it.from) || first).speaker;
      const used = a.cut ? A().inCut(it, idx, new Set(a.cut.used)) : '';
      const text = h('div.story-text.story-q-text.clamp', { title: 'Click to show it all', onclick: () => text.classList.toggle('clamp') },
        ls.map(l => h('span' + (l.id === it.lead ? '.story-q-asked' : ''), (multi ? `${speakerName(l.speaker)}: ` : '') + l.text + ' ')));
      const btn = (icon, title, fn) => h('button.icon-btn', { title, onclick: e => { e.stopPropagation(); fn(); } }, US.icon(icon, 13));
      return h('div.story-row.story-q-row',
        h('span.story-bar', { style: { background: labelHex(g.label) } }),
        h('div.story-main', text, it.note ? h('div.story-why', it.note) : null,
          h('div.story-meta', `${[speakerName(main) !== speakerName('') ? speakerName(main) : '', t ? t.name : ''].filter(Boolean).join(' · ')} · ${US.fmtDur(first.start)}–${US.fmtDur(last.end)} · ${US.fmtDur(last.end - first.start)}`,
            used ? h('span.ask-incut' + (used === 'part' ? '.part' : ''), { title: `${used === 'part' ? 'Some of this clip is' : 'This clip is'} already heard in “${a.cut.name}”` }, used === 'part' ? 'partly in your cut' : 'in your cut') : null)),
        h('button.icon-btn', { title: RES ? 'Play this clip here' : 'Play in the Source Monitor', onclick: e => { e.stopPropagation(); cueLine(first); } }, US.icon('play', 15)),
        h('div.ask-moves', btn('up', 'Earlier', () => { move(g.items, i, -1); changed(); }), btn('down', 'Later', () => { move(g.items, i, 1); changed(); })),
        btn('close', 'Take this clip out', () => { g.items.splice(i, 1); if (!g.items.length) a.result.groups = a.result.groups.filter(x => x !== g); changed(); }));
    }
    function landingBox() {
      const L = lookOptions(), wrap = h('div.ask-landing');
      const seg = ui.segmented({ options: [{ value: 'sequence', label: 'New sequence' }, { value: 'mark', label: 'Mark a sequence' }, { value: 'themes', label: 'Themes' }, { value: 'doc', label: 'Word or text' }], value: landing, onChange: x => { landing = x; US.settings.set('ask.landing', x); draw(); } });
      wrap.appendChild(seg);
      const run = (title, fn) => US.jobs.run({ title, tool: 'story' }, fn);
      if (landing === 'sequence') {
        const name = ui.input({ value: `Ask – ${A().title(a.request)}` });
        wrap.append(h('div.field-hint', 'Each group in turn, in the order shown, every clip whole – in the group’s colour, with a marker saying what each clip is. Your clips are never changed.'),
          ui.field('Sequence name', name),
          ui.toggle({ label: 'Colour each group', value: L.colour, onChange: x => US.settings.set('story.colourThemes', x) }),
          orderToggle(),
          ui.field('Group names in the timeline', ui.segmented({ options: RES ? [{ value: 'marker', label: 'Markers' }, { value: 'layer', label: 'Range markers' }, { value: 'none', label: 'Off' }] : [{ value: 'marker', label: 'Markers' }, { value: 'layer', label: 'Name layer' }, { value: 'both', label: 'Both' }, { value: 'none', label: 'Off' }], value: L.themeNames === 'both' && RES ? 'layer' : L.themeNames, onChange: x => US.settings.set('story.themeNames', x) }),
            RES ? 'Markers sit at the start of each group; range markers span it.' : 'Name layer: an adjustment layer above each group, named after it, in its colour.'),
          ui.actionButton('Build the sequence', () => run('Building your answer', job => buildAsk(job, { askId: a.id, name: name.value.trim(), lead: lead() })), { icon: 'film', block: false }));
      } else if (landing === 'mark') {
        const sel = ui.select({ options: [], placeholder: 'Choose a sequence…', onChange: x => { seqPick = x; } });
        const fill = list => { seqs = list; if (!seqPick) { const g = guessStringOut(list); seqPick = (g && g.id) || seqPick; } sel.setOptions(list.map(q => ({ value: q.id, label: q.name + (US.ctx.sequence && q.id === US.ctx.sequence.id ? '  (open)' : '') })), seqPick); };
        if (seqs) fill(seqs); else US.host.call('listSequences').then(fill).catch(() => {});
        wrap.append(h('div.field-hint', 'Range markers over each clip where it’s heard in a sequence you already have – a string-out or your cut – named after its group, in the group’s colour. Marking again replaces them.'),
          ui.field('Sequence', sel),
          h('div.row', ui.actionButton('Mark it', () => run('Marking the sequence', job => markAsk(job, { askId: a.id, seqId: sel.get() || seqPick })), { icon: 'target', block: false }),
            ui.button('Remove Ask markers', { small: true, kind: 'ghost', onClick: () => run('Removing Ask markers', job => removeAskMarkers(job, sel.get() || seqPick)) })));
      } else if (landing === 'themes') {
        wrap.append(h('div.field-hint', 'A theme for each group, in its colour – then Story’s bins, sequences, How picky and documents all work on them.'),
          ui.actionButton('Make a theme of each group', () => { const made = askThemes(a.id); ui.toast({ type: 'ok', title: `${US.plural(made.length, 'theme')} made`, text: made.map(t => t.name).join(', '), action: { label: 'Open Themes', fn: () => US.tools.open('story', { tab: 'themes' }) } }); }, { icon: 'story', block: false }));
      } else {
        wrap.append(h('div.field-hint', 'A document with a heading per group and every clip under it, with source timecodes – or the same as text to paste anywhere.'),
          h('div.row', ui.actionButton('Save as Word', () => run('Saving your answer', async job => { const r = await exportBoard(job, 'docx', { source: 'ask', narrative: a.id, asked: lead() }); openFile(r.file); return r; }), { icon: 'note', block: false }),
            ui.button('Copy as text', { small: true, onClick: () => { ui.copy(askText(a.id)); ui.toast({ type: 'ok', title: 'Copied', timeout: 2000 }); } })));
      }
      wrap.appendChild(ui.toggle({ label: 'Start each clip with the line before it when it’s needed', hint: 'Such as the question being asked.', value: lead(), onChange: x => { US.settings.set('ask.lead', x); draw(); } }));
      return wrap;
    }
    /** Already in your cut: check the answer against the open sequence, then mark – or take out – what's in it. */
    function cutRow(idx) {
      const check = () => US.jobs.run({ title: 'Checking your cut', tool: 'story' }, job => askCut(job, { askId: a.id })).then(() => draw());
      if (!a.cut) return h('div.row.ask-cut', ui.button('What’s already in my cut?', { small: true, kind: 'ghost', icon: 'target', title: US.say('Marks each clip that’s already heard in the open sequence – so you can see what you haven’t used yet'), onClick: check }));
      const t = A().cutTotals(a.result.groups, idx, new Set(a.cut.used));
      return h('div.row.ask-cut',
        h('span.field-hint.grow', t.all || t.part ? `${t.all ? `${t.all} of ${US.plural(t.clips, 'clip')} already in “${a.cut.name}”` : `None wholly in “${a.cut.name}”`}${t.part ? ` · ${t.part} partly` : ''}` : `None of these clips are in “${a.cut.name}” yet`),
        t.all ? ui.button('Take those out', { small: true, kind: 'ghost', title: 'Leaves only the clips you haven’t used', onClick: () => { const n = askLeaveOut(a.id); ui.toast({ type: 'ok', title: `${US.plural(n, 'clip')} taken out`, text: 'What’s left isn’t in your cut yet.', timeout: 4000 }); draw(); } }) : null,
        ui.button('Check again', { small: true, kind: 'ghost', title: US.say('Against the sequence that’s open now'), onClick: check }));
    }
    function draw() {
      US.clear(box);
      const idx = askIdx(), t = A().totals(a.result.groups, idx, { lead: lead() }), want = A().wantedLength(a.request);
      if (a.result.answer) box.appendChild(h('div.ask-answer', a.result.answer));
      if (a.missing) box.appendChild(ui.note(a.missing, 'warn'));
      if (!a.result.groups.length) { box.appendChild(h('div.field-hint', 'No clips in this answer. Follow up with “show me the clips” if you want some.')); }
      else {
        box.appendChild(h('div.field-hint.ask-totals', `${US.plural(a.result.groups.length, 'group')} · ${US.plural(t.clips, 'clip')} · ${US.fmtDur(t.seconds)}${want ? ` (you asked for ${US.fmtDur(want)})` : ''} · from ${a.scope || 'all interviews'}`));
        box.appendChild(cutRow(idx));
        a.result.groups.forEach((g, gi) => {
          const len = g.items.reduce((n, it) => n + A().lengthOf(it, idx, { lead: lead() }), 0);
          const btn = (icon, title, fn) => h('button.icon-btn', { title, onclick: e => { e.stopPropagation(); fn(); } }, US.icon(icon, 13));
          box.appendChild(h('div.story-q.ask-group',
            h('div.story-q-head', swatchButton(g.label, i => { g.label = i; changed(); }, 'Group colour'), h('b.grow', g.name), h('span.field-hint', `${US.plural(g.items.length, 'clip')} · ${US.fmtDur(len)}`),
              btn('note', 'Rename this group', async () => { const nm = await ui.promptText({ title: 'Group name', value: g.name, ok: 'Rename' }); if (nm && nm.trim()) { g.name = nm.trim().slice(0, 60); changed(); } }),
              btn('up', 'Move the group up', () => { move(a.result.groups, gi, -1); changed(); }), btn('down', 'Move the group down', () => { move(a.result.groups, gi, 1); changed(); }),
              btn('close', 'Take this group out', () => { a.result.groups.splice(gi, 1); changed(); })),
            g.summary ? h('div.field-hint', g.summary) : null,
            g.items.map((it, i) => clipRow(g, it, i))));
        });
        box.appendChild(landingBox());
      }
      if (onRefine) {
        const inp = ui.input({ placeholder: 'Change it – e.g. shorter, leave out Sam, split before and after the move', onEnter: x => { if (x.trim()) onRefine(x.trim()); } });
        box.appendChild(h('div.row.ask-refine', h('div.grow', inp), ui.button('Change it', { small: true, onClick: () => { if (inp.value.trim()) onRefine(inp.value.trim()); } })));
      }
    }
    draw();
    return box;
  }

  /**
   * Premiere's own transcripts, read live through the Premiere Pro MCP (when the editor has it, with its UXP plugin
   * connected): no saving of the project, and the speaker names Premiere has come too. The MCP is asked by clip name
   * (audio and video only); a name imported more than once that comes back without a transcript is "unsure" (another
   * copy may have one). -> {found: [{name, path, itemId, language, segments}], unsure: [names]}, or null when the MCP can't
   * be used here – then the project file is read as before.
   */
  async function premiereTranscriptsViaMcp(job) {
    const M = US.mcp;
    if (!M || !M.configured || !M.configured() || US.settings.get('mcp.storyTranscripts', true) === false) return null;
    let r; try { r = await M.reachable(); } catch (e) { US.log('warn', 'Story: the Premiere MCP didn’t start, so the project file is read instead', String(e.message || e), 'story'); return null; }
    if (!r.live.uxp) return null;
    const MEDIA = /\.(mp4|mov|mxf|m4v|avi|mts|m2ts|mkv|webm|r3d|braw|crm|wav|aiff?|mp3|m4a|aac|flac|bwf)$/i;
    const clips = (await projectClips()).filter(c => !c.sub && MEDIA.test(c.path || c.name)), count = new Map();
    for (const c of clips) count.set(c.name, (count.get(c.name) || 0) + 1);
    const seen = new Set(), list = clips.filter(c => !seen.has(c.name) && seen.add(c.name));
    const out = [], failed = [], unsure = [];
    for (let i = 0; i < list.length; i++) {
      job.check();
      const c = list[i];
      job.set({ who: 'premiere', msg: 'Asking Premiere for its transcripts' }).progress(i / list.length, `${i + 1} of ${list.length}: ${c.name}`);
      try {
        const has = await M.callJSON('has_transcript_uxp', { project_item_name: c.name });
        if (!has.ok || !mcpHasTranscript(has.data)) { if (count.get(c.name) > 1) unsure.push(c.name); continue; }
        const got = await M.callJSON('get_clip_transcript_uxp', { project_item_name: c.name });
        const doc = got.ok && mcpTranscriptDoc(got.data);
        const segments = doc ? T.premiereJSON(doc) : null;
        if (segments && segments.length) out.push({ name: c.name, path: c.path, itemId: c.id, language: doc.language || '', segments });
        else failed.push(c.name);
      } catch (e) { failed.push(c.name); }
    }
    if (failed.length) US.log('warn', `Story: Premiere’s transcript of ${US.plural(failed.length, 'clip')} couldn’t be read through the MCP`, failed.slice(0, 20).join('\n'), 'story');
    return { found: out, unsure };
  }
  /** has_transcript_uxp's answer -> true / false (its own field, wherever it is in the answer). */
  function mcpHasTranscript(d) {
    let found = null;
    (function walk(o, depth) { if (!o || typeof o !== 'object' || depth > 5 || found != null) return; for (const [k, v] of Object.entries(o)) { if (typeof v === 'boolean' && /^has_?transcript$/i.test(k)) { found = v; return; } } for (const v of Object.values(o)) walk(v, depth + 1); })(d, 0);
    return !!found;
  }
  /** get_clip_transcript_uxp's answer -> Premiere's transcript JSON {language, segments, speakers} (an object, or text inside it). */
  function mcpTranscriptDoc(d) {
    let doc = null;
    (function walk(o, depth) {
      if (doc || o == null || depth > 6) return;
      if (typeof o === 'string') { if (/"segments"/.test(o)) { try { walk(JSON.parse(o), depth + 1); } catch (e) { /* not JSON */ } } return; }
      if (typeof o !== 'object') return;
      if (Array.isArray(o.segments) && o.segments.length && o.segments.every(g => g && Array.isArray(g.words))) { doc = o; return; }
      for (const v of Object.values(o)) walk(v, depth + 1);
    })(d, 0);
    return doc;
  }

  async function readPremiereTranscripts(job, opts = {}) {
    if (RES) return readResolveTranscripts(job, opts);
    await ready(); loadState();
    // first through the Premiere MCP, live – the project isn't saved for it
    const live = await premiereTranscriptsViaMcp(job), viaMcp = live ? live.found : [];
    if (viaMcp.length) {
      job.set({ msg: 'Linking transcripts to clips' });
      readCount.again = readCount.changed = 0;
      for (const f of viaMcp) addTranscript({ name: f.name, path: f.path, source: 'premiere', language: f.language, segments: f.segments });
      await resolveItems(state.transcripts);
      reindex(); saveNow();
      const n = viaMcp.reduce((k, f) => k + f.segments.length, 0);
      // a clip imported more than once was asked for by name, so one copy answered: say so, with the way round it
      const twice = live.unsure.length ? ` · ${US.plural(live.unsure.length, 'clip')} imported more than once ${live.unsure.length === 1 ? 'was' : 'were'} checked on one copy – if a transcript is missing, switch off Settings › Premiere MCP › “Story reads Premiere’s transcripts through it” and read again` : '';
      if (live.unsure.length) US.log('info', 'Story: clips imported more than once, checked on one copy through the Premiere MCP', live.unsure.slice(0, 40).join('\n'), 'story');
      return { summary: `${US.plural(viaMcp.length, 'transcript')} read from Premiere through the MCP, without saving the project (${US.plural(n, 'sentence')})${readNote()}${twice}`, via: 'mcp', count: viaMcp.length };
    }
    // the project file: when the MCP isn't there or found nothing
    job.set({ who: 'premiere', msg: 'Saving your project so Premiere writes its transcripts to disk' });
    const pf = await US.host.call('storyProjectFile', { save: true });
    job.set({ who: 'computer', msg: 'Reading transcripts from the project file' });
    const found = await T.readProjectTranscripts(pf.path, { onProgress: p => job.progress(p * 0.85, 'Reading transcripts from the project file'), check: () => job.check() });
    if (!found.length) throw new US.UserError('NOTHING_FOUND', { title: 'Premiere hasn’t made any transcripts in this project yet.', action: 'Select your interview clips in the Project panel, right-click › Transcribe (free, runs on this computer). When it finishes, press this button again.' });
    job.set({ msg: 'Linking transcripts to clips' });
    readCount.again = readCount.changed = 0;
    for (const f of found) addTranscript({ name: f.name, path: f.path, source: 'premiere', language: f.language, segments: f.segments });
    await resolveItems(state.transcripts);
    reindex(); saveNow();
    const lines = found.reduce((n, f) => n + f.segments.length, 0);
    return { summary: `${US.plural(found.length, 'transcript')} read (${US.plural(lines, 'sentence')})${readNote()}` };
  }

  /**
   * Resolve: transcribe interview clips with Resolve's own speech-to-text (free in Resolve Studio, on this computer) and
   * read them in. Which clips: opts.ids, else the clips selected in the Media Pool, else the ones Story already has
   * Resolve transcripts of (read again). One clip at a time: Resolve doesn't answer while it transcribes.
   */
  /**
   * Resolve: choose what to read interviews from – clips, multicam clips and timelines (a synced timeline or a
   * multicam is read as one interview; its lines are built from every switched-on track). Timelines fold open to the
   * clips on them, with one tick for all of those. What Resolve has transcribed already is marked and read as it is;
   * the rest is transcribed only when "Transcribe the ones without" is on. -> {ids, transcribe} or null
   */
  async function chooseResolveClips() {
    const ui = US.ui;
    const all = await US.host.call('storySources', { check: true }).catch(() => null) || (await projectClips()).map(c => Object.assign({ kind: 'video' }, c));
    if (!all.length) { ui.toast({ type: 'warn', title: 'There are no clips or timelines in this project.', text: 'Import your interviews into the Media Pool first.' }); return null; }
    const byId = new Map(all.map(s => [s.id, s]));
    const done = new Set(state.transcripts.map(t => t.itemId).filter(Boolean));
    const sel = new Set(((await US.host.call('selectionList', {}).catch(() => [])) || []).map(x => x.id));
    const picked = new Set(all.filter(s => done.has(s.id) || sel.has(s.id)).map(s => s.id));
    const timelines = all.filter(s => s.kind === 'timeline'), multicams = all.filter(s => s.kind === 'multicam'), clips = all.filter(s => s.kind !== 'timeline' && s.kind !== 'multicam');
    const listEl = h('div', { style: { maxHeight: '380px', overflow: 'auto', marginTop: '8px' } }), count = h('div.field-hint');
    const open = new Set();
    let q = '';
    const match = s => !q || (s.name + ' ' + s.bin).toLowerCase().includes(q);
    const badge = s => (s.transcribed ? h('span.pill', { title: 'Resolve has transcribed it: read as it is, nothing is transcribed again' }, 'transcript in Resolve') : null);
    const KIND = { timeline: 'timeline', multicam: 'multicam', audio: 'sound', video: '' };
    function tally() {
      const n = picked.size, need = Array.from(picked).filter(id => !(byId.get(id) || {}).transcribed).length;
      count.textContent = n ? `${US.plural(n, 'item')} ticked${need ? ` · ${need} without a transcript in Resolve yet` : ' · all have transcripts in Resolve'}` : 'Nothing ticked yet';
    }
    const tick = (ids, on) => { for (const id of ids) if (on) picked.add(id); else picked.delete(id); };
    function row(s, indent) {
      const box = h('input', { type: 'checkbox', checked: picked.has(s.id), onchange: e => { tick([s.id], e.target.checked); draw(); } });
      return h('label.row', { style: { cursor: 'pointer', marginLeft: indent ? '22px' : '0', gap: '6px' } }, box, h('span', s.name), KIND[s.kind] ? h('span.field-hint', KIND[s.kind]) : null, badge(s), indent ? null : h('span.field-hint', s.bin));
    }
    const secOpen = { timelines: timelines.length <= 12, multicams: multicams.length <= 12, clips: clips.length <= 40 };
    /** A group's heading: fold/unfold, its name and count, and a tick for everything in it (as filtered). */
    function section(key, label, list, hint) {
      if (!list.length) return;
      const ids = list.flatMap(x => (x.kind === 'timeline' ? [x.id] : [x.id])), on = ids.every(id => picked.has(id)), isOpen = secOpen[key] || !!q;
      listEl.appendChild(h('div.row', { style: { gap: '6px', marginTop: '12px', alignItems: 'center' } },
        h('button.icon-btn', { title: isOpen ? 'Fold' : 'Show', onclick: () => { secOpen[key] = !isOpen; draw(); } }, isOpen ? '▾' : '▸'),
        h('input', { type: 'checkbox', checked: on, title: `Tick all ${label.toLowerCase()}`, onchange: e => { tick(ids, e.target.checked); draw(); } }),
        h('b', `${label} (${list.length})`)));
      if (hint && isOpen) listEl.appendChild(h('div.field-hint', { style: { marginLeft: '22px' } }, hint));
      return isOpen;
    }
    function draw() {
      US.clear(listEl);
      const shown = all.filter(match);
      const allBox = h('input', { type: 'checkbox', checked: shown.length > 0 && shown.every(s => picked.has(s.id)), onchange: e => { tick(shown.map(s => s.id), e.target.checked); draw(); } });
      listEl.appendChild(h('label.row', { style: { cursor: 'pointer', fontWeight: 600 } }, allBox, ' Select all' + (q ? ' shown' : '')));
      const tls = timelines.filter(t => match(t) || (t.members || []).some(id => byId.has(id) && match(byId.get(id))));
      if (section('timelines', 'Timelines', tls, 'A synced timeline is one interview: its lines bring every switched-on track with them. Or tick the clips on it.')) {
        for (const t of tls) {
          const mem = (t.members || []).map(id => byId.get(id)).filter(Boolean), memIds = mem.map(m => m.id);
          listEl.appendChild(h('div.row', { style: { gap: '6px', marginTop: '6px', marginLeft: '22px', alignItems: 'center' } },
            h('input', { type: 'checkbox', checked: picked.has(t.id), title: 'The timeline itself, as one interview', onchange: e => { tick([t.id], e.target.checked); draw(); } }),
            h('b', t.name), badge(t), h('span.field-hint', t.bin)));
          if (memIds.length) listEl.appendChild(h('div.row', { style: { gap: '6px', marginLeft: '44px', alignItems: 'center' } },
            h('button.icon-btn', { title: open.has(t.id) ? 'Fold' : 'Show its clips', onclick: () => { if (open.has(t.id)) open.delete(t.id); else open.add(t.id); draw(); } }, open.has(t.id) ? '▾' : '▸'),
            h('input', { type: 'checkbox', checked: memIds.every(id => picked.has(id)), title: 'Tick every clip on this timeline', onchange: e => { tick(memIds, e.target.checked); draw(); } }),
            h('span.field-hint', `its ${US.plural(mem.length, 'clip')}`)));
          if (open.has(t.id)) for (const m of mem) { const r = row(m, true); r.style.marginLeft = '66px'; listEl.appendChild(r); }
        }
      }
      const mcs = multicams.filter(match);
      if (section('multicams', 'Multicam clips', mcs, 'One interview each; lines are cut from the multicam clip, so you can still switch angles.')) for (const m of mcs) listEl.appendChild(row(m, true));
      const cl = clips.filter(match);
      if (section('clips', 'Clips', cl)) {
        let bin = null;
        for (const c of cl) {
          if (c.bin !== bin) { bin = c.bin; listEl.appendChild(h('div.field-hint', { style: { marginTop: '6px', marginLeft: '22px', fontStyle: 'italic' } }, bin)); }
          listEl.appendChild(row(Object.assign({}, c, { bin: '' }), true));
        }
      }
      if (!shown.length && !tls.length) listEl.appendChild(h('div.muted', 'Nothing matches.'));
      tally();
    }
    const filter = ui.input({ placeholder: 'Filter by name or bin…', onInput: v => { q = String(v || '').trim().toLowerCase(); draw(); } });
    let transcribe = US.settings.get('story.transcribeMissing', true) !== false;
    const tr = ui.toggle({ label: 'Have Resolve transcribe the ticked ones that have no transcript yet', value: transcribe, onChange: x => { transcribe = !!x; US.settings.set('story.transcribeMissing', transcribe); }, hint: 'Off: only transcripts Resolve already has are read – nothing new is transcribed.' });
    draw();
    const ok = await ui.modal({ title: 'Choose the interviews', wide: true,
      body: h('div', h('p.muted', 'Transcripts Resolve already has – of clips, multicam clips or timelines – are read as they are. Recordings of the same moment (the same words) are read once.'), filter, listEl, count, tr),
      buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Read transcripts', value: true, kind: 'primary' }] });
    return ok && picked.size ? { ids: Array.from(picked), transcribe } : null;
  }
  /** The button in Resolve: the chooser, starting with the Media Pool selection and what Story has read before. */
  async function transcribeResolve() {
    const pick = await chooseResolveClips();
    if (!pick) return false;
    const r = await US.jobs.run({ title: 'Reading transcripts from Resolve', tool: 'story' }, job => readResolveTranscripts(job, pick));
    US.tools.open('story', { tab: 'transcripts' });
    return r;
  }

  /**
   * Recordings of the same moment from different devices give (nearly) the same words: groups of transcripts whose
   * word triples mostly match. items: [{key, words:[string]}] -> [[key, ...]] (only groups of two or more)
   */
  function sameRecordings(items, min = 0.6) {
    const grams = items.map(it => { const w = it.words.map(x => String(x).toLowerCase().replace(/[^\p{L}\p{N}']/gu, '')).filter(Boolean), g = new Set(); for (let i = 0; i + 2 < w.length; i++) g.add(w[i] + ' ' + w[i + 1] + ' ' + w[i + 2]); return g; });
    const parent = items.map((_, i) => i), find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = grams[i], b = grams[j];
      if (a.size < 10 || b.size < 10) continue;
      let n = 0; for (const g of a.size < b.size ? a : b) if ((a.size < b.size ? b : a).has(g)) n++;
      if (n / Math.min(a.size, b.size) >= min) parent[find(j)] = find(i);
    }
    const groups = new Map();
    items.forEach((it, i) => { const r = find(i); groups.set(r, (groups.get(r) || []).concat(it.key)); });
    return Array.from(groups.values()).filter(g => g.length > 1);
  }

  async function readResolveTranscripts(job, { ids = null, transcribe = true } = {}) {
    await ready(); loadState();
    job.set({ who: 'premiere', msg: 'Finding what to read' });
    if (!ids || !ids.length) {
      ids = ((await US.host.call('selectionList', {}).catch(() => [])) || []).map(x => x.id);
      if (!ids.length) ids = state.transcripts.filter(t => t.source === 'resolve' && t.itemId).map(t => t.itemId);
    }
    if (!ids.length) throw new US.UserError('NO_SELECTION', { title: 'Nothing is chosen to read.', action: 'Press “Read transcripts from Resolve” in Story › 1 Interviews and tick your interviews, multicam clips or timelines.' });
    readCount.again = readCount.changed = 0;
    const got = [], bad = [], none = [];
    for (let i = 0; i < ids.length; i++) {
      job.check();
      job.set({ who: 'premiere' }).progress(i / ids.length, `Reading ${i + 1} of ${ids.length} from Resolve${transcribe ? ' – one without a transcript is transcribed now, and Resolve may not respond until it’s done' : ''}`);
      await new Promise(res => setTimeout(res, 60));   // let the message show: the call holds the panel while Resolve works
      try {
        let r = await US.host.call('storyReadTranscript', { id: ids[i], transcribe }, { timeout: 0, slowAfter: 4 * 3600e3 });
        if (r.none && transcribe && r.kind !== 'timeline' && r.kind !== 'multicam') {
          // Resolve before 21.1 has no transcription of its own: its subtitles, per phrase
          r = await US.host.call('storyTranscribe', { id: ids[i], own: false, language: US.settings.get('story.language', '') || undefined }, { timeout: 0, slowAfter: 4 * 3600e3 });
        }
        if (r.none) { none.push(r.name); continue; }
        const segments = r.words && r.words.length ? T.wordsToSentences(r.words) : T.fromSubtitles(r.items || []);
        if (!segments.length) { bad.push(`${r.name}: no speech found`); continue; }
        got.push({ r, segments, id: ids[i] });
      } catch (e) { if (US.errors.cancelled(e)) throw e; bad.push(`${ids[i]}: ${US.errors.explain(e).title}`); }
    }
    // the same moment recorded on several devices: one transcript – a synced timeline or multicam first, else the
    // recording with the most words heard (usually the cleanest sound)
    const rank = g => (g.r.kind === 'timeline' || g.r.kind === 'multicam' ? 1e9 : 0) + (g.r.words ? g.r.words.length : g.segments.length * 10);
    const dups = sameRecordings(got.map((g, k) => ({ key: k, words: g.r.words ? g.r.words.map(w => w.w) : g.segments.flatMap(s => String(s.text).split(/\s+/)) })));
    const skip = new Set(), same = [];
    for (const grp of dups) {
      const keep = grp.slice().sort((a, b) => rank(got[b]) - rank(got[a]))[0];
      grp.filter(k => k !== keep).forEach(k => skip.add(k));
      same.push({ keep: got[keep], others: grp.filter(k => k !== keep).map(k => got[k]) });
    }
    let ok = 0, lines = 0;
    got.forEach((g, k) => {
      if (skip.has(k)) return;
      addTranscript({ name: g.r.name, path: g.r.path || '', itemId: g.id, source: 'resolve', language: g.r.language, segments: g.segments });
      ok++; lines += g.segments.length;
    });
    reindex(); saveNow();
    if (!ok) throw new US.UserError('NOTHING_FOUND', none.length && !bad.length
      ? { title: `Resolve has no transcript of ${none.length === 1 ? `“${none[0]}”` : `those ${none.length} items`} yet.`, action: 'Transcribe them in Resolve (Media Pool › right-click › Audio Transcription › Transcribe), or turn on “Have Resolve transcribe the ticked ones…” in the chooser.' }
      : { title: 'Resolve gave no speech to read.', action: 'Check the clips have speech and play with sound in Resolve, then try again.', detail: bad.concat(none.map(n => `${n}: no transcript in Resolve`)).join('\n') });
    if (bad.length || none.length) US.ui.toast({ type: 'warn', title: `${US.plural(bad.length + none.length, 'item')} not read`, text: bad.concat(none.map(n => `${n}: no transcript in Resolve`)).slice(0, 3).join(' · '), detail: bad.concat(none.map(n => `${n}: no transcript in Resolve`)).join('\n') });
    if (same.length) setTimeout(() => offerMulticam(same), 300);
    const transcribed = got.filter(g => g.r.how === 'transcribed' || g.r.items).length;
    return { summary: `${US.plural(ok, 'interview')} read from Resolve (${US.plural(lines, 'line')})${transcribed ? ` – ${transcribed} transcribed now` : ' – nothing transcribed again'}${same.length ? ` · ${US.plural(skip.size, 'recording')} of the same moment read once` : ''}${readNote()}` };
  }
  /** After reading: recordings of the same moment were read once – offer to sync them into a multicam clip. */
  async function offerMulticam(same) {
    const ui = US.ui;
    const groups = same.filter(s => s.keep.r.kind !== 'timeline' && s.keep.r.kind !== 'multicam' && s.others.every(o => o.r.kind !== 'timeline' && o.r.kind !== 'multicam'));
    const list = h('ul', same.map(s => h('li', `“${s.keep.r.name}” used; the same words in ${s.others.map(o => `“${o.r.name}”`).join(', ')}`)));
    const make = groups.length ? await ui.modal({ title: 'Recordings of the same moment', wide: true,
      body: h('div', h('p', 'These were recorded at the same time on different devices, so Story reads them once:'), list,
        h('p.muted', 'Resolve can sync them by their sound into a multicam clip – then build selects from it, switching angles in Resolve as usual. Read the multicam clip in Story afterwards to use it.')),
      buttons: [{ label: 'Not now', value: false, kind: 'ghost' }, { label: groups.length === 1 ? 'Make a multicam clip' : `Make ${groups.length} multicam clips`, value: true, kind: 'primary' }] })
      : (ui.toast({ type: 'info', title: 'Recordings of the same moment were read once', detail: same.map(s => `${s.keep.r.name} = ${s.others.map(o => o.r.name).join(', ')}`).join('\n') }), false);
    if (!make) return;
    await US.jobs.run({ title: 'Making multicam clips', tool: 'story' }, async job => {
      const made = [];
      for (const g of groups) { job.check(); made.push((await US.host.call('storyMakeMulticam', { ids: [g.keep.id].concat(g.others.map(o => o.id)), name: g.keep.r.name.replace(/\.[^.]+$/, '') + ' – multicam' })).name); }
      return { summary: `made ${made.join(', ')} (Media Pool)` };
    });
  }

  async function importFiles(job, files) {
    await ready(); loadState();
    const clips = await projectClips();
    const masters = clips.filter(c => !c.sub);
    let ok = 0; const bad = [];
    readCount.again = readCount.changed = 0;
    for (let i = 0; i < files.length; i++) {
      job.check();
      job.progress(i / files.length, `Reading ${US.basename(files[i])}`);
      try {
        const r = T.parseFile(files[i], US.ctx.sequence ? US.ctx.sequence.fps : 25);
        const clip = T.matchClip(files[i], masters);
        addTranscript({ name: clip ? clip.name : US.basename(files[i]), path: clip ? clip.path : '', itemId: clip ? clip.id : '', source: 'file', file: files[i], format: r.format, segments: r.segments });
        ok++;
      } catch (e) { bad.push(`${US.basename(files[i])}: ${US.errors.explain(e).title}`); }
    }
    reindex(); saveNow();
    if (bad.length) US.ui.toast({ type: 'warn', title: `${US.plural(bad.length, 'file')} couldn’t be read`, text: 'Those files have no timecodes we recognise.', detail: bad.join('\n') });
    const unlinked = state.transcripts.filter(t => !t.path && !t.itemId).length;
    return { summary: `${US.plural(ok, 'transcript')} imported${unlinked ? ` · ${unlinked} not linked to a clip yet` : ''}${readNote()}` };
  }

  /* ================= small UI pieces ================= */
  /** Colour picker: Premiere's 16 label colours. Resolves with the index, or undefined. */
  function pickColour(current, title = 'Colour in the timeline') {
    return new Promise(resolve => {
      let done = false;
      const grid = h('div.story-colours', US.ui.LABELS.map(L => h('button.story-colour' + (L.i === current ? '.on' : ''), { title: L.name, onclick: () => { done = true; close(); resolve(L.i); } }, h('span', { style: { background: L.hex } }), L.name)));
      let close = () => {};
      ui.modal({ title, body: h('div', h('div.field-hint', 'Premiere label colour – clips of this theme get it in the timeline and in bins.'), grid), buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }] }).then(() => { if (!done) resolve(undefined); });
      close = () => { const back = document.querySelector('.modal-back'); if (back) back.click(); };
    });
  }
  function swatchButton(label, onPick, title) {
    return h('button.story-swatch', { title: `${title || 'Colour'}: ${labelName(label)} – click to change`, style: { background: labelHex(label) }, onclick: async e => { e.stopPropagation(); const i = await pickColour(label); if (i != null) onPick(i); } });
  }
  /** Small menu next to a button: items [{label, onClick, danger}] (null = separator). */
  function popMenu(anchor, items) {
    document.querySelectorAll('.story-menu').forEach(m => m.remove());
    const r = anchor.getBoundingClientRect();
    const m = h('div.story-menu', items.map(it => it ? h('button.story-menu-item' + (it.danger ? '.danger' : ''), { onclick: e => { e.stopPropagation(); m.remove(); it.onClick(); } }, it.label) : h('div.story-menu-sep')));
    document.body.appendChild(m);
    const w = m.offsetWidth, hgt = m.offsetHeight;
    m.style.left = Math.max(4, Math.min(window.innerWidth - w - 4, r.right - w)) + 'px';
    m.style.top = (r.bottom + hgt + 4 < window.innerHeight ? r.bottom + 2 : Math.max(4, r.top - hgt - 2)) + 'px';
    US.motion.enter(m, { from: 'above', by: 4, t: 'quick' });
    const off = e => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', esc, true); } };
    const esc = e => { if (e.key === 'Escape') { m.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', esc, true); } };
    setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', esc, true); }, 0);
  }
  const iconBtn = (icon, title, onClick, extra = '') => h('button.icon-btn' + extra, { title, onclick: e => { e.stopPropagation(); onClick(e); } }, US.icon(icon, 14));

  /**
   * The “How picky” control: three choices with live counts, a fine-tune slider, an explanation of what's kept,
   * and (optionally) More options. get() -> opts; set(partial) saves and redraws; countAt(opts) -> number of lines.
   */
  function pickyControl({ get, set, countAt, withOptions = true, extra = null, texts = PICKY_TEXT }) {
    const choices = h('div.picky-choices'), explain = h('div.picky-explain');
    const fineFmt = v => { const lv = pickyLevel(v / 100); return lv ? texts[lv][0] : v < 45 ? `between ${texts.all[0]} and ${texts.balanced[0]}` : `between ${texts.balanced[0]} and ${texts.best[0]}`; };
    function draw(o) {
      US.clear(choices);
      for (const k of ['all', 'balanced', 'best']) {
        const n = countAt(Object.assign({}, o, { s: PICKY_LEVELS[k] }));
        choices.appendChild(h('button.picky-choice' + (pickyLevel(o.s) === k ? '.on' : ''), { title: US.cap(texts[k][1]), onclick: () => set({ s: PICKY_LEVELS[k] }) },
          h('div.picky-name', texts[k][0]), h('div.picky-count', US.plural(n, 'line')), h('div.picky-desc', US.cap(texts[k][1]))));
      }
      explain.textContent = describePicky(o, countAt(o), texts);
    }
    const fine = ui.slider({ label: 'Fine-tune', min: 0, max: 100, step: 1, value: Math.round(get().s * 100), fmt: fineFmt, onInput: v => draw(Object.assign({}, get(), { s: v / 100 })), onChange: v => set({ s: v / 100 }) });
    const o = get();
    const opts = withOptions ? ui.section('More options', [
      ui.slider({ label: 'At least this many lines from every interview', min: 0, max: 5, value: o.perInterview, fmt: v => (v ? `${v} per interview` : 'off'), hint: 'So quieter interviewees aren’t dropped when you only keep the best.', onChange: v => set({ perInterview: v }) }),
      ui.slider({ label: 'Most lines per theme', min: 0, max: 100, value: o.maxPerTheme, fmt: v => (v ? `${v}` : 'automatic'), onChange: v => set({ maxPerTheme: v }) }),
      ui.toggle({ label: 'Include interviewer questions', value: o.interviewer, onChange: v => set({ interviewer: v }) }),
      ui.field('Short or partial lines', ui.segmented({ options: [{ value: 'auto', label: 'Automatic', title: 'Kept in Everything useful, left out otherwise' }, { value: 'yes', label: 'Include' }, { value: 'no', label: 'Leave out' }], value: o.short, onChange: v => set({ short: v }) })),
      h('div.grid2',
        ui.slider({ label: 'Shortest line', min: 0, max: 20, value: o.minLen, fmt: v => (v ? `${v} s` : 'any'), onChange: v => set({ minLen: v }) }),
        ui.slider({ label: 'Longest line', min: 5, max: 60, value: Math.min(60, o.maxLen), fmt: v => (v >= 60 ? 'any' : `${v} s`), onChange: v => set({ maxLen: v >= 60 ? 60 : v }) }))], { open: false }) : null;
    draw(o);
    return h('div.picky', choices, fine, explain, extra, opts);
  }

  /**
   * “How much Claude reads”: a slider over the feature's stops (Best 600 … Everything), with what the current stop
   * involves – lines, cost with the current model, requests and time. Remembered per project.
   */
  function readsControl(feature) {
    if (ctxOn()) return h('div.field-hint.story-reads-cost', contextLine());
    const stops = SAI().stopsFor(feature), total = scopeLines().length;
    const line = h('div.field-hint.story-reads-cost');
    const show = i => { const n = stops[i], p = readsPlan(feature, n); line.textContent = SAI().describe(p, { lines: p.lines, all: p.all }); };
    const at = Math.max(0, stops.indexOf(readsFor(feature)));
    const sl = ui.slider({ label: `How much ${US.ai.label()} reads`, min: 0, max: stops.length - 1, step: 1, value: at, fmt: i => SAI().stopLabel(stops[i], total), onInput: show, onChange: i => { setReads(feature, stops[i]); show(i); } });
    show(at);
    return h('div.story-reads', sl, line);
  }

  /* ================= the tool ================= */
  US.tools.register({
    id: 'story', name: 'Story', icon: 'story', group: 'cut', order: 22,
    blurb: 'Step by step from your interviews to a cut: themes, specific lines and moments, a sequence or a narrative, and documents to share.',
    // every command Story's files call (dev/tests/story-hostfns.test.js keeps this list whole), and the promo's B-roll
    // step (US.broll.cover in 22-story-broll.js: brollPlace, binList, cloneSequence), so Check my setup sees them all
    hostFns: ['storyClips', 'storyCue', 'storyProjectFile', 'storyTiming', 'storyPlace', 'storyPlaceFromSequence', 'storyPlaceAtPlayhead', 'storySourceRange', 'storyHighlights', 'storyRemoveHighlights', 'storySequenceTiming', 'storyMulticamsIn', 'storyDropSwap', 'storyThemeLayers', 'storyCaptions',
      'sequenceInfo', 'newSequence', 'openSequence', 'deleteSequence', 'listSequences', 'listBins', 'selectionList', 'itemsInfo', 'createSubclips', 'addSequenceMarkers', 'removeSequenceMarkers', 'setPlayhead', 'fitToSize', 'autoReframe', 'editRead', 'editApply',
      'brollPlace', 'binList', 'cloneSequence'].concat(RES ? ['storyTranscribe', 'storySources', 'storyReadTranscript', 'storyMakeMulticam'] : []),
    create() {
      const v = ui.toolView({
        icon: 'story', title: 'Story', blurb: 'From your interviews to a cut, step by step: themes, the lines you need, a sequence or narrative, and documents to share.',
        help: h('div', h('p', 'Story works from transcripts, in five steps. You can go back to any step at any time.'), h('ol',
          h('li', h('b', 'Interviews. '), (RES ? 'Press “Read transcripts from Resolve” and tick your interviews – clips, multicam clips or a synced timeline; transcripts Resolve already has are read as they are, the rest transcribed (free in Resolve Studio, on this computer)' : 'Let Premiere transcribe your interviews (select clips › right-click › Transcribe – free, on this computer), then press “Read Premiere’s transcripts”') + ' – or import transcript files. Then choose what to work on: every interview, some of them, or the lines in a sequence such as your selects (only between its In and Out points if you like).'),
          h('li', h('b', 'Themes. '), 'Type the themes you want (optional) and press Find themes: Story finds yours and its own in one pass. How picky sets how many lines each theme keeps. Each theme has a colour its clips get in the timeline.'),
          h('li', h('b', 'Find. '), 'Search for specific lines (by word, related words and mis-heard words), Find more on a topic you haven’t covered, Moments – bloopers, funny bits, off-camera voices and poignant moments – and Best lines, the most impactful lines for a simple highlight video.'),
          h('li', h('b', 'Build. '), 'A sequence from your themes, a narrative from a one-sentence brief (and a promo from it), bins by theme, and highlights on a string-out – your clips are never changed.'),
          h('li', h('b', 'Share. '), 'An interview log, a paper edit and the transcript of any sequence – as Word, a spreadsheet, text or subtitles.')))
      });
      // the steps, in order: [tab, label, what it's for]
      const STEPS = [
        ['transcripts', 'Interviews', 'Get the transcripts and choose what to work on.'],
        ['themes', 'Themes', 'Group the best lines by what they’re about – your themes and the ones Story finds, in one pass.'],
        ['search', 'Find', 'Look for specific lines, anything you’ve missed on a topic, and moments.'],
        ...(BOARD ? [['wall', 'Board', 'Put the lines in order on the post-it board.']] : []),
        ['build', 'Build', 'Make it in Premiere: a sequence from your themes, a narrative from a brief, bins, highlights.'],
        ['timeline', 'Share', 'Documents to share: the interview log, a paper edit, the transcript of a sequence.']];
      const stepNo = t => STEPS.findIndex(x => x[0] === t);
      let tab = US.settings.get('story.tab', 'transcripts');
      if (stepNo(tab) < 0) tab = 'transcripts';
      const tabs = ui.segmented({ options: STEPS.map(([value, label, title], i) => ({ value, label: `${i + 1} ${label}`, title })), value: tab, onChange: t => goTo(t) });
      tabs.classList.add('story-tabs');
      const panes = Object.fromEntries(STEPS.map(x => [x[0], h('div.story-pane')]));
      v.body.append(tabs, ...Object.values(panes));
      /** Another step, because the person asked for it: what it shows comes in briefly. render() alone never moves anything. */
      function goTo(t) { const was = shownStep; show(t); if (tab !== was) US.motion.enter(Array.from(panes[tab].children).slice(0, 8), { max: 3 }); }
      let shownStep = null;
      function show(t) { if (stepNo(t) < 0) t = t === 'wall' ? 'build' : 'transcripts'; tab = t; tabs.set(t); US.settings.set('story.tab', t); for (const [k, el] of Object.entries(panes)) el.classList.toggle('hidden', k !== t); shownStep = t; render(); }
      /** ✓ on the steps that are done (transcripts read, themes found). */
      function markSteps() {
        const done = { transcripts: state.transcripts.length > 0, themes: state.themes.some(t => t.name !== 'Other') };
        tabs.querySelectorAll('.seg').forEach((b, i) => { b.textContent = `${i + 1} ${STEPS[i][1]}${done[STEPS[i][0]] ? ' ✓' : ''}`; });
      }
      /** “Step 2 of 5 · Group the best lines…” */
      function stepHead(t) { const i = stepNo(t); return h('div.story-step-head', h('b', `Step ${i + 1} of ${STEPS.length}`), ' · ', STEPS[i][2]); }
      /** The way on: “Next: 2 Themes →” (and a skip where a step is optional). */
      function nextBar(t, { skip = false } = {}) {
        const i = stepNo(t), nx = STEPS[i + 1], sk = skip && STEPS[i + 2];
        if (!nx) return null;
        return h('div.story-next', sk ? ui.button(`Skip to ${i + 3} ${sk[1]}`, { kind: 'ghost', onClick: () => { goTo(sk[0]); v.body.scrollTop = 0; } }) : null,
          ui.button(`Next: ${i + 2} ${nx[1]} →`, { kind: 'primary', onClick: () => { goTo(nx[0]); v.body.scrollTop = 0; } }));
      }
      /** What Themes, Find and Moments read, with a way to change it. */
      function scopeChip() {
        const sc = scopeOf(), seq = sc.kind === 'sequence';
        return h('div.story-scope-chip', h('span.grow', h('b', 'Working on: '), `${scopeLabel()} · ${US.plural(scopeLines().length, 'line')}${seq && sc.at ? ` (read ${new Date(sc.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})` : ''}`),
          seq ? ui.button('Read again', { small: true, kind: 'ghost', title: 'Read the sequence again (Search uses it as last read; Themes, Find more and Moments read it again themselves)', onClick: () => US.jobs.run({ title: 'Reading the sequence', tool: 'story' }, async job => { const ls = await refreshScope(job); return { summary: `${scopeLabel()}: ${US.plural(ls.length, 'line')}` }; }).then(() => render()) }) : null,
          ui.button('Change', { small: true, kind: 'ghost', title: 'Choose what to work on: every interview, some of them, or the lines in a sequence', onClick: () => { pendingSection = 'scope'; goTo('transcripts'); } }));
      }

      function render() {
        if (!US.ctx.project) { for (const el of Object.values(panes)) { US.clear(el).appendChild(ui.empty({ icon: 'folder', title: 'Open a project first', text: 'Story keeps its transcripts, themes and narratives with each Premiere project.' })); } return; }
        loadState();
        markSteps();
        if (tab === 'transcripts') renderTranscripts();
        if (tab === 'search') renderSearch();
        if (tab === 'themes') renderThemes();
        if (tab === 'wall' && BOARD) renderWall();
        if (tab === 'timeline') renderTimeline();
        if (tab === 'build') renderBuild();
        if (pendingSection) { const want = pendingSection; pendingSection = null; setTimeout(() => { const t = v.el.querySelector(`[data-section="${want}"]`); if (t) t.scrollIntoView({ block: 'start' }); }, 30); }
      }
      let pendingSection = null;
      const needTranscripts = () => ui.empty({ icon: 'story', title: 'No transcripts yet', text: 'Start with step 1 – Premiere can make them for free.', action: ui.button('Go to 1 Interviews', { kind: 'primary', onClick: () => goTo('transcripts') }) });

      /* ---------- Transcripts ---------- */
      function renderTranscripts() {
        const el = US.clear(panes.transcripts);
        const lines = allLines();
        const secs = state.transcripts.reduce((n, t) => n + (t.lines.length ? t.lines[t.lines.length - 1].end : 0), 0);
        const speakers = new Set(lines.map(l => l.speaker));
        el.appendChild(stepHead('transcripts'));
        el.appendChild(ui.card(
          h('div.card-title', 'Get transcripts'),
          RES ? h('div.muted', 'Story reads the transcripts Resolve already has – of clips, multicam clips and synced timelines – without transcribing again. Press the button and tick your interviews (what’s selected in the Media Pool starts ticked). A synced timeline or multicam clip is one interview: its lines bring every switched-on track with them. Ones without a transcript can be transcribed by Resolve (free in Resolve Studio, on this computer).')
            : h('div.muted', 'Premiere’s own transcription is free, accurate and stays on this computer. Select your interviews in the Project panel › right-click › Transcribe. When it’s done, read them in here.'),
          RES ? ui.actionButton(state.transcripts.length ? 'Read transcripts from Resolve again…' : 'Read transcripts from Resolve…', () => transcribeResolve(), { icon: 'refresh' })
            : ui.actionButton(state.transcripts.length ? 'Read Premiere’s transcripts again' : 'Read Premiere’s transcripts', () => US.actions.run('story.read', {}), { icon: 'refresh' }),
          h('div.row', ui.button('Import transcript files…', { icon: 'folder', onClick: async () => {
            const files = US.app.pickFiles({ multi: true, title: 'Choose transcript files', ext: ['srt', 'vtt', 'txt', 'csv', 'tsv', 'json', 'prtranscript'] });
            if (files.length) await US.jobs.run({ title: 'Importing transcripts', tool: 'story' }, job => importFiles(job, files.map(US.normPath))).then(render);
          } }), h('span.field-hint', 'SRT, VTT, CSV, JSON or text with timecodes'))));
        if (!state.transcripts.length) { el.appendChild(ui.note(RES ? 'Resolve 21.1 and later give Story their own transcription word by word, with speakers – a clip already transcribed in the Media Pool is read at once. Older Resolve gives times per phrase, so Story spreads the words evenly over each phrase.' : 'Reading saves your project first, because that’s where Premiere keeps its transcripts.')); return; }
        const named = Array.from(speakers).filter(Boolean).length, one = (n, w) => (n === 1 ? w : w + 's');
        el.appendChild(ui.stats(ui.stat(state.transcripts.length, one(state.transcripts.length, 'interview')), ui.stat(US.fmtDur(secs), 'of speech'), ui.stat(lines.length, one(lines.length, 'line')),
          named ? ui.stat(named, one(named, 'speaker')) : ui.stat('No', 'speaker names')));
        el.appendChild(scopeCard());
        if (US.storyIgnore) el.appendChild(US.storyIgnore.card({ render }));
        if (US.storyProof) el.appendChild(US.storyProof.card({ render }));
        if (US.storyEnglish) el.appendChild(US.storyEnglish.card({ render }));
        if (US.storyDelivery && US.delivery) el.appendChild(US.storyDelivery.card({ render }));
        el.appendChild(glossaryCard());
        // the technical part: which clip each transcript belongs to, and speaker names
        const unlinked = state.transcripts.filter(t => !(t.path || t.itemId));
        const details = ui.section('Interviews and speakers', [interviewList(), US.storyVoices ? US.storyVoices.card({ render, speakerColor, speakerName, list: speakerNames(speakers, lines) }) : speakerNames(speakers, lines)], { open: unlinked.length > 0, hint: unlinked.length ? `${unlinked.length} not linked to a clip` : 'link clips, name speakers' });
        if (unlinked.length) el.appendChild(ui.note(`${US.plural(unlinked.length, 'transcript')} ${unlinked.length === 1 ? 'isn’t' : 'aren’t'} linked to a clip yet, so ${unlinked.length === 1 ? 'its lines' : 'their lines'} can’t be played or built. Link ${unlinked.length === 1 ? 'it' : 'them'} below.`, 'warn'));
        el.appendChild(details);
        el.appendChild(nextBar('transcripts'));
      }
      /** Names and terms: how they're spelt, how the transcription heard them, and which to keep out of AI. */
      function glossaryCard() {
        const rows = h('div.glossary-rows'), result = h('div.field-hint');
        let list = (state.glossary || []).map(e => Object.assign({}, e, { heard: Array.isArray(e.heard) ? e.heard.join(', ') : e.heard || '' }));
        const store = () => { state.glossary = GL().clean(list); save(); };
        function draw() {
          US.clear(rows);
          list.forEach((e, i) => rows.appendChild(h('div.glossary-row',
            ui.input({ value: e.right, placeholder: 'Spelt like this', onInput: x => { e.right = x; store(); } }),
            ui.input({ value: e.heard, placeholder: 'Heard as (commas between)', onInput: x => { e.heard = x; store(); } }),
            h('label.glossary-hide', { title: 'Replaced by “[Name 1]” in everything sent to AI, and put back in its answers' }, h('input', { type: 'checkbox', checked: !!e.hide, onchange: ev => { e.hide = ev.target.checked; store(); } }), ' Keep out of AI'),
            e.lines ? h('span.field-hint', { title: 'Corrected only where you ticked it in Check the words' }, `only ${US.plural(e.lines.length, 'line')}`) : null,
            h('button.btn.small.ghost', { title: 'Remove', onclick: () => { list.splice(i, 1); store(); draw(); } }, '×'))));
          if (!list.length) rows.appendChild(h('div.field-hint', 'No names yet. Add the ones the transcription gets wrong – people, places, brands, jargon.'));
        }
        const applyNow = () => {
          store();
          const n = GL().apply(allLinesRaw(), state.glossary);
          reindex(); saveNow();
          result.textContent = n ? `${US.plural(n, 'line')} corrected. Search, themes, captions, documents and AI requests use the corrected spelling.` : 'Nothing to change – the transcripts already match.';
        };
        draw();
        const hidden = (state.glossary || []).filter(e => e.hide).length;
        return ui.section('Names and terms', [
          h('div.field-hint', 'Spell names, places and jargon as they should be, with how the transcription heard them. Lines are corrected from their original text (kept, so removing a name puts it back), word timings stay exact, and everything – search, themes, captions, text layers, documents and AI requests – uses the right spelling. Tick “Keep out of AI” to send a placeholder instead of the name.'),
          rows,
          h('div.row', ui.button('Add a name', { small: true, icon: 'plus', onClick: () => { list.push({ right: '', heard: '', hide: false }); draw(); } }),
            ui.button('Suggest from the transcripts', { small: true, kind: 'ghost', title: 'Capitalised words spelt more than one way, e.g. Gersch and Gersh', onClick: () => {
              const got = GL().suggest(allLines(), state.glossary);
              if (!got.length) { result.textContent = 'No names spelt more than one way were found.'; return; }
              for (const g of got) list.push({ right: g.right, heard: g.heard.join(', '), hide: false });
              store(); draw(); result.textContent = `${US.plural(got.length, 'suggestion')} added – check the spelling on the left, then Apply.`;
            } }),
            ui.button('Apply to the transcripts', { small: true, kind: 'primary', onClick: applyNow })),
          result
        ], { open: false, hint: list.length ? `${US.plural(list.length, 'name')}${hidden ? ` · ${hidden} kept out of AI` : ''}` : 'correct spellings, keep names out of AI' });
      }
      function interviewList() {
        const rows = state.transcripts.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => {
          const linked = !!(t.path || t.itemId);
          return h('div.list-row',
            h('span.swatch', { style: { background: linked ? 'var(--ok)' : 'var(--warn)' }, title: linked ? 'Linked to a clip' : 'Not linked to a clip' }),
            h('div.list-main', h('div.list-title', t.name), h('div.list-sub', `${t.source === 'listened' ? 'Made by listening – AI' : t.source === 'premiere' ? 'Premiere transcript' : t.source === 'resolve' ? 'Transcribed by Resolve' : 'File: ' + US.basename(t.file)} · ${US.plural(t.lines.length, 'line')} · ${US.fmtDur(t.lines.length ? t.lines[t.lines.length - 1].end : 0)}${linked ? '' : ' · not linked to a clip'}`)),
            ui.button(linked ? 'Relink' : 'Link to clip', { small: true, kind: linked ? 'ghost' : 'secondary', onClick: () => linkDialog(t) }),
            h('button.icon-btn', { title: 'Remove this transcript from Story', onclick: async () => { if (await ui.confirm({ title: `Remove “${t.name}”?`, text: 'Its lines leave Find and Themes. Nothing in Premiere changes.', ok: 'Remove' })) { state.transcripts = state.transcripts.filter(x => x !== t); reindex(); pruneWall(); saveNow(); render(); } } }, US.icon('close', 14)));
        });
        return h('div.list.story-list', rows);
      }
      function speakerNames(speakers, lines) {
        const spk = Array.from(speakers);
        return h('div.story-speakers', h('div.field-hint', spk.length > 1 || spk[0] ? 'Speaker names – they show in Find, Themes, documents and subclip names.' : (RES ? 'Resolve’s transcripts have no speaker names, so Story shows the clip name instead.' : 'Premiere’s transcripts have no speaker names, so Story shows the clip name instead.')),
          ...spk.filter((x, i) => x || spk.length > 1).map(s => h('div.row', h('span.swatch', { style: { background: speakerColor(s) } }), h('div.grow', ui.input({ value: speakerName(s), placeholder: s || 'Unknown speaker', onInput: val => { state.speakers[s].name = val.trim() || s; save(); } })), h('span.field-hint', US.plural(lines.filter(l => l.speaker === s).length, 'line')))));
      }
      /** Step 1b: every interview, some of them, or the lines in a sequence (e.g. your selects), optionally In to Out. */
      let scopeSeqs = null;
      function scopeCard() {
        const sc = scopeOf();
        let kind = sc.kind;
        const body = h('div.story-scope-body'), status = h('div.field-hint.story-scope-status');
        const showStatus = () => { const n = scopeLines().length; status.textContent = `Now: ${scopeLabel()} · ${US.plural(n, 'line')}${scopeOf().kind === 'sequence' && scopeOf().at ? ` · read ${new Date(scopeOf().at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`; };
        const apply = scope => {
          if (scope.kind !== 'sequence') { state.scope = Object.assign({ kind: 'all', keys: [], ids: [] }, scope); linesStamp++; saveNow(); showStatus(); markSteps(); return; }
          US.jobs.run({ title: 'Reading the sequence', tool: 'story' }, job => setScope(job, scope)).then(() => render());
        };
        const seg = ui.segmented({ options: [{ value: 'all', label: 'All interviews' }, { value: 'interviews', label: 'Some interviews' }, { value: 'sequence', label: 'A sequence' }], value: kind, onChange: k => { kind = k; draw(); if (k === 'all') apply({ kind: 'all' }); else if (k === 'interviews') apply({ kind: 'interviews', keys: scopeOf().kind === 'interviews' ? scopeOf().keys : state.transcripts.map(t => t.key) }); } });
        function draw() {
          US.clear(body);
          if (kind === 'interviews') {
            const keys = new Set(scopeOf().kind === 'interviews' ? scopeOf().keys : state.transcripts.map(t => t.key));
            const tick = (t, on) => { on ? keys.add(t.key) : keys.delete(t.key); apply({ kind: 'interviews', keys: Array.from(keys) }); };
            body.append(h('div.row', ui.button('All', { small: true, kind: 'ghost', onClick: () => { apply({ kind: 'interviews', keys: state.transcripts.map(t => t.key) }); draw(); } }), ui.button('None', { small: true, kind: 'ghost', onClick: () => { apply({ kind: 'interviews', keys: [] }); draw(); } })),
              h('div.story-scope-list', state.transcripts.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => h('label.story-scope-item', h('input', { type: 'checkbox', checked: keys.has(t.key), onchange: e => tick(t, e.target.checked) }), h('span.grow', t.name), h('span.field-hint', US.plural(t.lines.length, 'line'))))));
          } else if (kind === 'sequence') {
            let seqId = (scopeOf().via && scopeOf().via.id) || scopeOf().seqId || (US.ctx.sequence && US.ctx.sequence.id) || '', inOut = !!scopeOf().inOut, from = scopeOf().multicam ? 'multicam' : 'sequence';
            const sel = ui.select({ options: [], placeholder: 'Choose a sequence…', onChange: x => { seqId = x; } });
            const fill = seqs => { scopeSeqs = seqs; sel.setOptions(seqs.map(q => ({ value: q.id, label: q.name + (US.ctx.sequence && q.id === US.ctx.sequence.id ? '  (open)' : '') })), seqId); };
            if (scopeSeqs) fill(scopeSeqs);
            US.host.call('listSequences').then(fill).catch(() => {});
            body.append(...[h('div.field-hint', 'Story reads which lines are heard in the sequence – your selects or a rough cut – and works only on those. Themes, Find more and Moments read it again each time, so changes to the cut count; Search uses it as last read (Read again updates it).'),
              ui.field('Sequence', sel),
              ui.field('Lines from', ui.segmented({ options: [{ value: 'sequence', label: RES ? 'This timeline' : 'This sequence' }, { value: 'multicam', label: RES ? 'Its multicam clip' : 'Its multicam’s own sequence' }], value: from, onChange: x => { from = x; } }),
                RES ? 'For a concert or event cut from a multicam clip: Story works on the multicam clip itself (read it in Story first), so Build gives each line as the multicam clip – still switchable – with all its sound.'
                  : 'For a concert or event cut from a multicam clip: Story works on the multicam’s own sequence, so Build gives each line as the multicam clip – still switchable – with all its sound. Choose the edit that uses it (or the multicam’s sequence itself); In and Out are read from the multicam’s sequence.'),
              ui.toggle({ label: 'Only between its In and Out points', hint: 'Mark In and Out in the Timeline (I and O) around the part you want.', value: inOut, onChange: x => { inOut = x; } }),
              ui.actionButton('Use this sequence', () => {
                const id = sel.get() || seqId; if (!id) { ui.toast({ type: 'info', title: 'Choose a sequence first.' }); return; }
                const name = ((scopeSeqs || []).find(q => q.id === id) || {}).name || '';
                if (from === 'multicam') US.jobs.run({ title: 'Finding the multicam', tool: 'story' }, job => setMulticamScope(job, { seqId: id, seqName: name, inOut })).then(r => { if (r && r.summary) ui.toast({ type: 'ok', title: 'Working on the multicam', text: r.summary }); render(); });
                else apply({ kind: 'sequence', seqId: id, seqName: name, inOut });
              }, { icon: 'target', block: false })].filter(Boolean));
          }
          showStatus();
        }
        draw();
        return h('div.card', { dataset: { section: 'scope' } }, h('div.card-title', 'What to work on'),
          h('div.muted', 'Themes, Find and Moments read only these lines – handy when you only need part of the material.'),
          seg, body, status);
      }
      async function linkDialog(t) {
        const clips = (await projectClips()).filter(c => !c.sub);
        const best = T.matchClip(t.name, clips);
        const sel = ui.select({ options: clips.map(c => ({ value: c.id, label: `${c.name}  (${c.bin})` })), value: (best && best.id) || t.itemId || '', placeholder: 'Choose the interview clip…' });
        const ok = await ui.modal({ title: `Link “${t.name}”`, body: h('div', h('p', 'Which clip in your project is this interview?'), sel), buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Link', value: true, kind: 'primary' }] });
        if (!ok || !sel.get()) return;
        const c = clips.find(x => x.id === sel.get());
        const oldKey = t.key;
        t.itemId = c.id; t.path = c.path; t.key = c.path || t.key;
        if (oldKey !== t.key) { const prev = state.transcripts.find(x => x !== t && x.key === t.key); if (prev) state.transcripts = state.transcripts.filter(x => x !== prev); }
        reindex(); saveNow(); render();
        ui.toast({ type: 'ok', title: `Linked to ${c.name}`, timeout: 2500 });
      }

      /* ---------- Search and Find more ---------- */
      let lastQuery = '', strongOnly = US.settings.get('story.strong', false), results = [], targetTheme = null, targetColumn = null;
      let moreMode = false, moreResults = [], moreTopic = '', moreInfo = '';
      let questionsMode = false, qAsked = US.settings.get('story.qAsked', false);
      let bestMode = false;   // 3 Find › Best lines (22-story-best.js)
      let momentsMode = false, momentType = 'all', momentsAI = US.settings.get('story.momentsAI', true), momSeq = '';
      let momColours = US.settings.get('story.momentColours', true), momLabels = US.settings.get('story.momentLabels', true);
      let moreAI = US.settings.get('story.moreAI', true), notInCut = false, cutSeq = '';
      const picked = () => new Set(state.picked || []);
      /** Open Find more (from Search, a theme or a board column) and run it. */
      function startFindMore({ topic = '', theme = null, column = null } = {}) {
        targetTheme = theme ? theme.id : null; targetColumn = column ? column.id : null;
        lastQuery = topic; moreMode = true; momentsMode = questionsMode = bestMode = false; moreResults = []; moreInfo = '';
        show('search');
        if (topic) runFindMore(topic);
      }
      async function runFindMore(topic) {
        moreTopic = topic;
        const aiOn = US.ai && US.ai.available() && moreAI;
        await US.jobs.run({ title: `Finding more about “${topic}”`, tool: 'story' }, async job => {
          const exclude = selectedIds();
          let inCut = 0;
          if (notInCut && cutSeq) { const used = await usedInSequence(job, cutSeq); used.forEach(id => { if (!exclude.has(id)) inCut++; exclude.add(id); }); }
          moreResults = await findMore(job, topic, { useAI: aiOn, exclude });
          moreInfo = `Leaving out ${US.plural(selectedIds().size, 'line')} already in themes${BOARD ? ' or on the board' : ''}${notInCut && cutSeq ? ` and ${US.plural(inCut, 'more line')} already in your cut` : ''}.`;
          return { summary: `${US.plural(moreResults.length, 'new line')} found` };
        });
        rememberFind();
        render();
      }
      /* Searches and Find more are kept in Story (so they travel with the project): the last one opens again, and
         earlier ones are a click away – Find more's AI picks are kept, so reopening one costs nothing. */
      const normQ = q => String(q || '').trim().toLowerCase();
      function rememberFind() {
        const q = moreMode ? (moreTopic || lastQuery) : lastQuery;
        if (!normQ(q)) return;
        const e = moreMode
          ? { q, mode: 'more', at: Date.now(), info: moreInfo, more: moreResults.filter(r => r && r.line).map(r => ({ id: r.line.id, rel: r.rel, reasons: r.reasons || [] })) }
          : { q, mode: 'search', at: Date.now() };
        const f = Object.assign({ recent: [] }, state.finds);
        f.last = e;
        f.recent = [e].concat((f.recent || []).filter(x => !(x.mode === e.mode && normQ(x.q) === normQ(q)))).slice(0, 12);
        // Pro View (22-story-lines.js) keeps every search, with what it found – not only the last 12
        if (US.proView) US.proView.remember(state, e, moreMode ? null : results.map(r => r.line.id));
        state.finds = f; save();
      }
      function openFind(e) {
        momentsMode = questionsMode = bestMode = false;
        if (e && e.mode === 'more') {
          moreMode = true; moreTopic = lastQuery = e.q; moreInfo = e.info || '';
          moreResults = (e.more || []).map(r => ({ line: lineById.get(r.id), rel: r.rel, reasons: r.reasons || [] })).filter(r => r.line);
        } else {
          moreMode = false; lastQuery = (e && e.q) || ''; moreResults = [];
          results = lastQuery.trim() ? searchLines(lastQuery, scopeLines(), { limit: 200, minQuality: strongOnly ? 0.6 : 0 }) : [];
        }
      }
      let findsOf = null;   // the Story the Find tab last opened from (another project, or a copy from another computer)
      function restoreFind() {
        if (findsOf === state) return;
        findsOf = state;
        const f = state.finds;
        if (f && f.last) openFind(f.last); else { moreMode = false; lastQuery = moreTopic = moreInfo = ''; results = []; moreResults = []; }
      }
      function recentFinds(input) {
        const f = state.finds, cur = moreMode ? 'more' : 'search', curQ = normQ(moreMode ? moreTopic : lastQuery);
        const list = ((f && f.recent) || []).filter(e => !(e.mode === cur && normQ(e.q) === curQ));
        if (!list.length) return null;
        return h('div.row.story-chips.story-recent', h('span.muted.small', 'Earlier:'),
          list.map(e => h('button.chip', { title: e.mode === 'more' ? `Find more – ${US.plural((e.more || []).length, 'line')} found (kept, nothing is sent again)` : 'Search', onclick: () => { openFind(e); if (input) input.value = e.q; rememberFind(); render(); } },
            (e.mode === 'more' ? '✦ ' : '') + e.q)));
      }
      function renderSearch() {
        restoreFind();
        const el = US.clear(panes.search);
        if (!state.transcripts.length) { el.appendChild(needTranscripts()); return; }
        el.appendChild(stepHead('search'));
        el.appendChild(scopeChip());
        const tgt = targetTheme && state.themes.find(t => t.id === targetTheme), tcol = targetColumn && state.wall.columns.find(c => c.id === targetColumn);
        if (tgt || tcol) el.appendChild(h('div.note.story-target', h('span.story-swatch.static', { style: { background: labelHex(tgt ? tgt.label : columnLabel(tcol)) } }), h('span.grow', `Adding lines to “${(tgt || tcol).name}” – tick lines, then press “Add to ${(tgt || tcol).name}”.`), ui.button('Done', { small: true, kind: 'ghost', onClick: () => { targetTheme = null; targetColumn = null; render(); } })));
        const input = ui.input({ value: lastQuery, placeholder: 'e.g. volunteering, "open door", lonely…', onEnter: q => { moreMode = momentsMode = questionsMode = bestMode = false; run(q); } });
        el.appendChild(h('div.row.story-find-row', h('div.grow', input),
          ui.button('Search', { kind: moreMode || momentsMode || questionsMode || bestMode ? 'secondary' : 'primary', icon: 'target', onClick: () => { moreMode = momentsMode = questionsMode = bestMode = false; run(input.value); } }),
          ui.button('Find more', { kind: moreMode && !momentsMode && !questionsMode && !bestMode ? 'primary' : 'secondary', icon: 'spark', title: 'Anything that touches on this topic and isn’t selected yet', onClick: () => { moreMode = true; momentsMode = questionsMode = bestMode = false; lastQuery = input.value; runFindMore(input.value); } }),
          ui.button('Moments', { kind: momentsMode && !bestMode ? 'primary' : 'secondary', icon: 'star', title: 'Bloopers, funny bits, off-camera voices and poignant moments', onClick: () => { momentsMode = true; questionsMode = bestMode = false; render(); } }),
          ui.button('Questions', { kind: questionsMode ? 'primary' : 'secondary', icon: 'note', title: 'Type your interview questions – find every full answer to each, labelled by question', onClick: () => { questionsMode = true; momentsMode = bestMode = false; render(); } }),
          ui.button('Best lines', { kind: bestMode ? 'primary' : 'secondary', icon: 'star', title: 'The most impactful lines – for a simple highlight video, no themes needed', onClick: () => { bestMode = true; momentsMode = questionsMode = moreMode = false; render(); } })));
        if (bestMode) { el.appendChild(bestView()); el.appendChild(pickedBar()); el.appendChild(placeOptionsSection()); el.appendChild(nextBar('search')); return; }
        if (questionsMode) { el.appendChild(questionsView()); el.appendChild(placeOptionsSection()); el.appendChild(nextBar('search')); return; }
        if (momentsMode) { el.appendChild(momentsView()); el.appendChild(pickedBar()); el.appendChild(placeOptionsSection()); el.appendChild(nextBar('search')); return; }
        const earlier = recentFinds(input);
        if (earlier) el.appendChild(earlier);
        if (moreMode) {
          const aiOn = US.ai && US.ai.available();
          const seqSel = ui.select({ options: [], placeholder: 'Choose your cut…', onChange: v => { cutSeq = v; } });
          US.host.call('listSequences').then(seqs => { if (!cutSeq) cutSeq = (US.ctx.sequence && US.ctx.sequence.id) || ''; seqSel.setOptions(seqs.map(q => ({ value: q.id, label: q.name })), cutSeq); }).catch(() => {});
          el.appendChild(h('div.story-more-opts',
            aiOn ? null : noAINote('Find more searches for the topic’s words (and related words). With AI it also finds lines that say it in other words.'),
            aiOn ? ui.toggle({ label: `Let ${US.ai.label()} find lines that say it in other words`, hint: 'Only the text of your lines is sent.', value: moreAI, onChange: x => { moreAI = x; US.settings.set('story.moreAI', x); render(); } }) : null,
            aiOn && moreAI ? readsControl('findMore') : null,
            ui.toggle({ label: 'Not already in my cut', hint: 'Also leave out lines already used in a sequence.', value: notInCut, onChange: x => { notInCut = x; render(); } }),
            notInCut ? seqSel : null));
        } else {
          el.appendChild(h('div.row.story-chips', ['family', 'faith', 'volunteering', 'growing up', 'hard times', 'hope'].map(c => h('button.chip', { onclick: () => { input.value = c; moreMode = false; run(c); } }, c)),
            ui.toggle({ label: 'Strong soundbites only', value: strongOnly, onChange: x => { strongOnly = x; US.settings.set('story.strong', x); run(input.value); } })));
        }
        const list = h('div.story-results');
        el.appendChild(list);
        el.appendChild(pickedBar());
        el.appendChild(placeOptionsSection());
        if (moreMode) drawMore(list); else drawResults(list);
        el.appendChild(nextBar('search'));
        setTimeout(() => input.focus(), 30);
        function run(q) { lastQuery = q; results = q.trim() ? searchLines(q, scopeLines(), { limit: 200, minQuality: strongOnly ? 0.6 : 0 }) : []; rememberFind(); render(); }
      }
      /* ---------- Interview questions ---------- */
      /** “Claude Opus 5.5 reads 2,340 lines · about 40¢ · 2 requests · ~1 min” */
      function questionsCost(questions) {
        if (!(US.ai && US.ai.available())) return '';
        if (ctxOn()) return contextLine();
        const ts = scopeTranscripts(), n = ts.reduce((k, t) => k + t.lines.length, 0);
        if (!n) return '';
        const reqs = Q().requests(questions.length ? questions : ['An example question about something?'], ts).map(b => b.req);
        return `${US.ai.label()} reads ${SAI().describe(SAI().cost(reqs), { lines: n })}`;
      }
      function questionsView() {
        const aiOn = US.ai && US.ai.available(), saved = state.questions;
        const cost = h('div.field-hint.story-moments-cost'), count = h('span.field-hint.grow');
        let timer = null;
        const update = () => { const qs = Q().parse(ta.value); count.textContent = qs.length ? US.plural(qs.length, 'question') : 'No questions yet'; if (aiOn) cost.textContent = questionsCost(qs); };
        const ta = h('textarea.input.story-questions-input', { rows: 7, placeholder: 'One question per line – paste them from your question sheet (numbers are fine), e.g.\nWhat brought you to Israel?\nTell me about your first day.\nWhat does community mean to you?',
          oninput: () => { state.questionsText = ta.value; save(); clearTimeout(timer); timer = setTimeout(update, 400); } }, state.questionsText != null ? state.questionsText : saved ? saved.list.join('\n') : '');
        const go = useAI => {
          const questions = Q().parse(ta.value);
          if (!questions.length) { ui.toast({ type: 'info', title: 'Type your questions first.', text: 'One question per line.' }); return; }
          state.questionsText = ta.value; saveNow();
          US.jobs.run({ title: `Finding the answers to ${US.plural(questions.length, 'question')}`, tool: 'story' }, job => findAnswers(job, { questions, useAI })).then(() => render());
        };
        const box = h('div', h('div.card', { dataset: { section: 'questions' } },
          h('div.card-title', 'Interview questions', saved ? h('span.right', saved.by === 'ai' ? `answers found by ${aiOn ? US.ai.label() : 'AI'}` : 'basic – no AI') : null),
          h('div.muted', aiOn ? `Type the questions you asked. ${US.ai.label()} reads the transcripts in order and finds every full answer to each – from where they start answering to where they move on – labelled by question. Only the text of your lines is sent.`
            : 'Type the questions you asked.'), aiOn ? null : noAINote('It finds the lines that share each question’s words, and the speech around them. With AI it finds every full answer, in any words.'),
          ta, h('div.row', count), aiOn ? cost : null,
          h('div.row', ui.actionButton(saved ? 'Find the answers again' : 'Find the answers', () => go(!!aiOn), { icon: 'spark', block: false }),
            aiOn ? ui.button('Without AI', { onClick: () => go(false) }) : null)));
        update();
        if (!saved) return box;
        const idx = Q().indexOf(state.transcripts), total = saved.results.reduce((k, r) => k + r.answers.length, 0);
        box.appendChild(h('div.story-moments-bar',
          h('div.row', h('span.field-hint.grow', `${US.plural(total, 'answer')} to ${US.plural(saved.results.length, 'question')}${saved.missing ? ' · ' + saved.missing : ''}`),
            proViewButton({ source: 'q:all' }),   // Pro View: the answers, a group per question
            ui.button('Save as Word', { small: true, icon: 'note', title: 'A document with a heading per question and every answer under it, with source timecodes', onClick: () => US.jobs.run({ title: 'Saving the answers', tool: 'story' }, async job => { const r = await exportBoard(job, 'docx', { source: 'questions', asked: qAsked }); openFile(r.file); return r; }) }),
            ui.button('Build the answers', { small: true, kind: 'primary', icon: 'film', title: 'A new sequence: each question’s answers together, best first, in the question’s colour, with a marker on each answer', onClick: () => US.jobs.run({ title: 'Building the answers', tool: 'story' }, job => buildAnswers(job, { asked: qAsked })) })),
          ui.toggle({ label: 'Start each answer with the question being asked', hint: 'When the interviewer is heard asking it.', value: qAsked, onChange: x => { qAsked = x; US.settings.set('story.qAsked', x); render(); } }),
          orderToggle()));
        for (const r of saved.results) {
          const sec = h('div.story-q');
          const len = r.answers.reduce((k, a) => { const ls = Q().linesOf(a, idx, { asked: qAsked }); return k + (ls.length ? ls[ls.length - 1].end - ls[0].start : 0); }, 0);
          sec.appendChild(h('div.story-q-head', h('span.story-dot', { style: { background: labelHex(questionLabel(r.q)) } }), h('b', `Q${r.q + 1}`), h('span.grow', r.question),
            h('span.field-hint', r.answers.length ? `${US.plural(r.answers.length, 'answer')} · ${US.fmtDur(len)}` : 'no answer found')));
          for (const a of r.answers) { const row = answerRow(r, a, idx); if (row) sec.appendChild(row); }
          box.appendChild(sec);
        }
        return box;
      }
      /** One answer: its whole text (the first few lines until clicked), who and where, the AI's summary, play, remove. */
      function answerRow(r, a, idx) {
        const ls = Q().linesOf(a, idx, { asked: qAsked });
        if (!ls.length) return null;
        const first = ls[0], last = ls[ls.length - 1], t = clipOfLine.get(first.id), multi = new Set(ls.map(l => l.speaker)).size > 1;
        const text = h('div.story-text.story-q-text.clamp', { title: 'Click to show it all', onclick: () => text.classList.toggle('clamp') },
          ls.map(l => h('span' + (l.id === a.asked ? '.story-q-asked' : ''), (multi ? `${speakerName(l.speaker)}: ` : '') + l.text + ' ')));
        const who = speakerName(first.speaker) !== speakerName('') ? speakerName(a.asked && qAsked && ls[1] ? ls[1].speaker : first.speaker) : '';
        // the whole answer as one clip, from where they start answering to where they move on
        const whole = () => [Object.assign({}, first, { end: last.end })], qLabel = () => questionLabel(r.q);
        return h('div.story-row.story-q-row.story-drag', { draggable: t && t.path ? 'true' : 'false', title: t && t.path ? 'Drag the whole answer onto the timeline' : '', ondragstart: e => dragLines(e, whole(), { labelOf: qLabel }) },
          h('span.story-bar', { style: { background: labelHex(questionLabel(r.q)) } }),
          h('div.story-main', text, a.summary ? h('div.story-why', a.summary) : null,
            h('div.story-meta', `${[who, t ? t.name : ''].filter(Boolean).join(' · ')} · ${US.fmtDur(first.start)}–${US.fmtDur(last.end)} · ${US.fmtDur(last.end - first.start)}`, a.by === 'basic' ? ui.pill('basic', 'var(--text-2)') : null)),
          playButton(first), t && t.path ? placeButtons(Object.assign({}, first, { end: last.end }), whole, qLabel) : null,
          iconBtn('close', 'Not an answer – take it out', () => { r.answers = r.answers.filter(x => x !== a); saveNow(); render(); }));
      }

      /* ---------- Moments ---------- */
      /** “Claude Opus 5.5 checks the best 240 of 1,455 candidates (How picky: Balanced) – about 27¢.” */
      function momentsCostLine() {
        const o = pickyFor(null), p = momentsPlan({ opts: o }), lv = pickyLevel(o.s);
        if (!p.found) return h('div.field-hint.story-moments-cost', 'No candidates in the words or timing yet.');
        const cost = p.free ? 'no charge within Gemini’s free allowance' : `about ${US.ai.fmtUSD(p.usd)}${p.calls > 1 ? ` in ${p.calls} requests` : ''}`;
        const which = p.every ? `all ${p.found.toLocaleString('en-GB')} candidates` : `the best ${p.checked.toLocaleString('en-GB')} of ${p.found.toLocaleString('en-GB')} candidates`;
        return h('div.field-hint.story-moments-cost', `${p.name} checks ${which} (How picky: ${lv ? MOMENT_PICKY[lv][0] : 'custom'}) – ${cost}. ${p.every ? 'Balanced checks the best 240, Only the best 120.' : 'Every possible moment checks them all.'}`);
      }
      /* ---------- Best lines: the most impactful lines, for a simple highlight video (22-story-best.js) ---------- */
      function bestView() {
        const B = US.storyBest, aiOn = US.ai && US.ai.available(), saved = state.best;
        const o = Object.assign({ count: 20, maxLen: 30, per: 0, useAI: true }, US.settings.get('story.best', {}));
        const setO = (k, x) => { o[k] = x; US.settings.set('story.best', o); };
        const lines = scopeLines(), costEl = h('div.field-hint.story-moments-cost');
        const upd = () => { if (aiOn && o.useAI) costEl.textContent = B.costLine(lines, o); };
        const box = h('div', h('div.card', { dataset: { section: 'best' } },
          h('div.card-title', 'Best lines', saved ? h('span.right', saved.label) : null),
          h('div.muted', 'The most impactful, quotable lines – for a simple highlight video of an event, when you don’t need themes. Tick the ones you want, then build them.'),
          B.usesBox(lines, { render }),
          h('div.grid2',
            ui.field('How many', ui.segmented({ options: [10, 20, 40].map(n => ({ value: n, label: String(n) })), value: o.count, onChange: x => { setO('count', x); upd(); } })),
            ui.field('Longest line', ui.segmented({ options: [[15, '15 s'], [30, '30 s'], [60, '1 min']].map(([x, l]) => ({ value: x, label: l })), value: o.maxLen, onChange: x => { setO('maxLen', x); upd(); } }))),
          ui.toggle({ label: 'Mix the speakers', hint: 'At most 3 lines from any one interview.', value: o.per === 3, onChange: x => setO('per', x ? 3 : 0) }),
          aiOn ? ui.toggle({ label: `Let ${US.ai.label()} choose`, hint: 'It reads the strongest candidates as text and picks what would stand on its own in a highlight video.', value: o.useAI, onChange: x => { setO('useAI', x); render(); } })
            : noAINote('Best lines scores each line on its own: a clear, complete soundbite, how much feeling it carries, and – when Gemini has listened to it – how it is said. With AI, it also judges which lines would work best in a highlight video.'),
          aiOn && o.useAI ? costEl : null,
          ui.actionButton(saved ? 'Find the best lines again' : 'Find the best lines', () => US.jobs.run({ title: 'Finding the best lines', tool: 'story' }, async job => {
            const r = await B.find(job, { useAI: !!(aiOn && o.useAI), count: o.count, maxLen: o.maxLen, per: o.per });
            state.best = r; saveNow();
            return r;
          }).then(() => render()), { icon: 'star' })));
        upd();
        if (!saved) return box;
        const rows = saved.list.filter(x => lineById.has(x.lineId)), p = picked();
        box.appendChild(h('div.story-moments-bar', h('div.row', h('span.field-hint.grow', saved.summary), selectAllToggle(rows.map(x => x.lineId)))));
        if (B.oldScores(saved)) box.appendChild(ui.note('These were found when delivery scores made on this computer still counted. They don’t any more – find the best lines again.', 'info'));
        const lst = h('div.story-results.story-best');
        if (!rows.length) lst.appendChild(ui.empty({ icon: 'star', title: 'None of those lines is here any more', text: 'The transcripts have changed – find the best lines again.' }));
        rows.forEach((x, i) => {
          const l = lineById.get(x.lineId);
          lst.appendChild(lineRow(l, { reasons: B.reasonsOf(saved, x), checked: p.has(l.id), onCheck: on => togglePick(l.id, on), tag: ui.pill(`#${i + 1}`, i < 3 ? '#3ecf8e' : 'var(--text-2)') }));
        });
        box.appendChild(lst);
        return box;
      }
      /** What was heard in the interviews: used, or what listening to them first would add. */
      function heardLine() {
        const H = heardState(), box = t => h('div.field-hint.story-moments-heard', t);
        if (!H.of) return null;
        if (H.done === H.of) return box(`${H.of === 1 ? 'This interview has' : `All ${H.of} interviews have`} been listened to: what was heard is used.`);
        const some = H.done ? `${H.done} of ${H.of} interviews ${H.done === 1 ? 'has' : 'have'} been listened to. Listening to the rest` : `${H.of === 1 ? 'This interview hasn’t' : 'These interviews haven’t'} been listened to, so moments come from the words and timing alone. Listening first`;
        const why = H.off ? 'Seeing and hearing is off for this project.' : !H.canHear ? 'It needs a model that hears more than words.' : 'It’s done in quiet moments, or in Overnight prep; then press Find moments again.';
        return h('div.row.story-moments-heard', h('span.field-hint.grow', `${some} would add laughter, applause and crying heard beside a line. ${why}`),
          H.off || !H.canHear ? ui.button('Open its settings', { small: true, kind: 'ghost', onClick: () => US.tools.open('settings', { section: 'understand' }) })
            : US.understandUI && US.understandUI.addToOvernight ? ui.button('Do it in Overnight prep', { small: true, kind: 'ghost', onClick: () => US.understandUI.addToOvernight() }) : null);
      }
      function momentsView() {
        const aiOn = US.ai && US.ai.available(), M = MO(), saved = state.moments;
        const box = h('div', h('div.card', { dataset: { section: 'moments' } },
          h('div.card-title', 'Moments', saved ? h('span.right', saved.by === 'ai' ? `checked by ${aiOn ? US.ai.label() : 'AI'}` : 'basic – no AI') : null),
          h('div.muted', 'Bloopers, funny bits, off-camera voices and poignant moments – found from what’s said and how it’s timed: restarts and retakes, “are we rolling?”, laughter, swearing, a second voice, the interviewer reacting, long pauses mid-thought and emotional words. Laughter, applause, cheering and crying heard beside a line count too, once the interviews have been listened to.'),
          heardLine(),
          aiOn ? ui.toggle({ label: `Let ${US.ai.label()} check each moment`, hint: 'Sends the text of each moment with a line either side – nothing else.', value: momentsAI, onChange: x => { momentsAI = x; US.settings.set('story.momentsAI', x); render(); } })
            : noAINote('Moments are found from the words and timing alone. With AI each one is checked and described.'),
          aiOn && momentsAI ? momentsCostLine() : null,
          ui.actionButton(saved ? 'Find moments again' : 'Find moments', () => US.actions.run('story.moments', { useAI: !!(aiOn && momentsAI), type: momentType }).then(() => render()), { icon: 'spark' })));
        if (!saved) return box;
        const scopeIds = scopeOf().kind === 'all' ? null : new Set(scopeLines().map(l => l.id));
        const list = saved.list.filter(m => lineById.has(m.lineId) && (!scopeIds || scopeIds.has(m.lineId)));
        const kept = pickMoments(list), c = M.counts(kept);
        const shown = momentType === 'all' ? kept : kept.filter(m => m.type === momentType);
        box.appendChild(ui.section('How picky', [pickyControl({ withOptions: false, texts: MOMENT_PICKY, get: () => pickyFor(null), countAt: o => pickMoments(list, { type: momentType, opts: o }).length, set: partial => { state.picky = Object.assign(pickyFor(null), partial); saveNow(); render(); } })], { open: false }));
        box.appendChild(h('div.row.story-chips.story-moment-types', [['all', 'All']].concat(M.ORDER.map(t => [t, M.TYPES[t].plural])).map(([t, name]) =>
          h('button.chip' + (momentType === t ? '.on' : ''), { onclick: () => { momentType = t; render(); } }, t === 'all' ? null : h('span.story-dot', { style: { background: labelHex(M.TYPES[t].label) } }), `${name} ${c[t]}`))));
        const seqSel = ui.select({ options: [], placeholder: 'Choose your string-out…', onChange: x => { momSeq = x; render(); } });
        US.host.call('listSequences').then(seqs => { if (!momSeq) { const g = guessStringOut(seqs); momSeq = (g && g.id) || (US.ctx.sequence && US.ctx.sequence.id) || ''; } seqSel.setOptions(seqs.map(q => ({ value: q.id, label: q.name })), momSeq); }).catch(() => {});
        const marked = momSeq && state.momentMarkers && state.momentMarkers[momSeq];
        box.appendChild(h('div.story-moments-bar',
          h('div.row', h('span.field-hint.grow', `${US.plural(shown.length, 'moment')} shown${list.length > kept.length ? ` · ${list.length - kept.length} more at a less picky setting` : ''}`), selectAllToggle(shown.slice(0, 300).map(m => m.lineId)),
            proViewButton(() => ({ source: 'm:' + momentType })),   // Pro View: the moments, by type
            BOARD ? ui.button('Add to board', { small: true, icon: 'story', title: 'A board group per type: Moments · Bloopers, Moments · Funny…', onClick: () => { const n = addMomentsToBoard(shown); ui.toast({ type: 'ok', title: n ? `${US.plural(n, 'moment')} added to the board` : 'They’re all on the board already', action: n ? { label: 'Open board', fn: () => show('wall') } : null }); } })
              : ui.button('Make themes of these', { small: true, icon: 'story', title: 'A theme per type – “Moments · Funny”, “Moments · Bloopers”… – each in its type’s colour, to build, put in bins or share', onClick: () => { const r = momentsTheme(shown, momentType); ui.toast({ type: 'ok', title: r.added ? `${US.plural(r.added, 'moment')} in ${r.themes.length === 1 ? `the theme “${r.theme.name}”` : `${r.themes.length} themes (one per type)`}` : 'They’re all in their themes already', action: { label: 'Open Themes', fn: () => show('themes') } }); } }),
            ui.button('Build these moments', { small: true, kind: 'primary', icon: 'film', title: 'A new sequence, grouped by type, each type in its own colour and every clip labelled', onClick: () => US.jobs.run({ title: 'Building the moments', tool: 'story' }, job => buildMoments(job, shown, { colour: momColours, labels: momLabels, name: `Story – moments${momentType === 'all' ? '' : ' – ' + M.TYPES[momentType].plural.toLowerCase()}` })) })),
          h('div.row', ui.toggle({ label: 'Colour by type', hint: 'Bloopers Rose, Funny Mango, Off camera Teal, Poignant Purple', value: momColours, onChange: x => { momColours = x; US.settings.set('story.momentColours', x); } }),
            ui.toggle({ label: 'Label each moment', hint: 'A marker on every clip: “Funny – laughter”', value: momLabels, onChange: x => { momLabels = x; US.settings.set('story.momentLabels', x); } })),
          orderToggle(),
          h('div.row', h('div.grow', seqSel),
            ui.button('Mark on string-out', { small: true, icon: 'target', title: 'Range markers coloured by type – Bloopers red, Funny orange, Off camera cyan, Poignant purple', onClick: () => US.jobs.run({ title: 'Marking moments on the string-out', tool: 'story' }, async job => { const r = await markMoments(job, { seqId: momSeq, list: shown }); render(); return r; }) }),
            marked ? ui.button('Remove markers', { small: true, kind: 'ghost', onClick: () => US.jobs.run({ title: 'Removing moment markers', tool: 'story' }, async job => { const r = await removeMomentMarkers(job, momSeq); render(); return r; }) }) : null)));
        const lst = h('div.story-results'), p = picked();
        if (!shown.length) lst.appendChild(ui.empty({ icon: 'star', title: list.length ? 'Nothing at this setting' : 'No moments found', text: list.length ? 'Choose a less picky setting or another type.' : 'Nothing stood out in the words or timing. With an AI key, each line can be checked more closely.' }));
        for (const m of shown.slice(0, 300)) {
          const l = lineById.get(m.lineId), ty = M.TYPES[m.type];
          lst.appendChild(lineRow(l, { reasons: m.reasons, checked: p.has(l.id), onCheck: on => togglePick(l.id, on), tag: ui.pill(ty.name, labelHex(ty.label)), labelOf: () => ty.label,
            extra: BOARD ? iconBtn('plus', 'Add to board', () => { const n = addMomentsToBoard([m]); ui.toast({ type: 'ok', title: n ? `Added to “Moments · ${ty.plural}”` : 'It’s on the board already', timeout: 2500 }); }) : null }));
        }
        if (shown.length > 300) lst.appendChild(h('div.field-hint', `…and ${shown.length - 300} more – choose a pickier setting.`));
        box.appendChild(lst);
        return box;
      }
      function drawResults(list) {
        US.clear(list);
        if (!lastQuery.trim()) { list.appendChild(h('div.field-hint', `Search ${US.plural(scopeLines().length, 'line')} (${scopeLabel().replace(/^All /, 'all ')}). Tick lines to add them to a theme or build them. “Find more” looks for anything on a topic that isn’t in a theme yet.`)); return; }
        if (!results.length) { list.appendChild(ui.empty({ icon: 'target', title: 'Nothing found', text: 'Try a shorter or different word, or “Find more”.' })); return; }
        list.appendChild(h('div.row.story-select-row', h('span.field-hint.grow', `${US.plural(results.length, 'line')} · best first`), selectAllToggle(results.map(r => r.line.id)),
          proViewButton(() => ({ find: { q: lastQuery, mode: 'search' } }), { kind: 'primary' })));   // Pro View on this search
        const p = picked();
        for (const r of results) list.appendChild(lineRow(r.line, { hits: r.hits, checked: p.has(r.line.id), onCheck: on => { togglePick(r.line.id, on); } }));
      }
      function drawMore(list) {
        US.clear(list);
        if (!moreTopic) { list.appendChild(h('div.field-hint', `Type a topic and press “Find more”. It leaves out everything already in your themes${BOARD ? ' and on the board' : ''}, so you only see what you might have missed.`)); return; }
        const relOf = new Map(moreResults.map(r => [r.line.id, r.rel]));
        const keep = () => new Set(pickLines(moreResults.map(r => r.line.id), { relOf: id => relOf.get(id), groupOf: interviewOf, opts: pickyFor(null) }));
        const box = h('div');
        const drawRows = () => {
          US.clear(box);
          const k = keep(), p = picked();
          const rows = moreResults.filter(r => k.has(r.line.id));
          if (!rows.length) { box.appendChild(ui.empty({ icon: 'target', title: moreResults.length ? 'Nothing at this setting' : 'Nothing new found', text: moreResults.length ? 'Choose a less picky setting above.' : 'Everything on this topic is already selected – or try other words.' })); return; }
          box.appendChild(h('div.row.story-select-row', h('span.grow'), selectAllToggle(rows.map(r => r.line.id)),
            proViewButton(() => ({ find: { q: moreTopic, mode: 'more' } }), { kind: 'primary' })));   // Pro View on this Find more
          for (const r of rows) box.appendChild(lineRow(r.line, { reasons: r.reasons, checked: p.has(r.line.id), onCheck: on => togglePick(r.line.id, on) }));
        };
        list.append(h('div.field-hint', `Find more: “${moreTopic}” – ${US.plural(moreResults.length, 'new line')}. ${moreInfo}`),
          moreResults.length ? ui.section('How picky', [pickyControl({ withOptions: true, get: () => pickyFor(null), countAt: o => pickLines(moreResults.map(r => r.line.id), { relOf: id => relOf.get(id), groupOf: interviewOf, opts: o }).length, set: partial => { state.picky = Object.assign(pickyFor(null), partial); saveNow(); drawMore(list); } })], { open: false }) : null,
          box);
        drawRows();
      }
      /** “Select all 24” / “Unselect all” for the lines on screen. */
      function selectAllToggle(ids) {
        ids = ids.filter(id => lineById.has(id));
        if (!ids.length) return null;
        const p = picked(), all = ids.every(id => p.has(id));
        return ui.button(all ? 'Unselect all' : `Select all ${ids.length}`, { small: true, kind: 'ghost', title: all ? 'Untick every line shown' : 'Tick every line shown', onClick: () => {
          const q = picked();
          ids.forEach(id => (all ? q.delete(id) : q.add(id)));
          state.picked = Array.from(q); save(); render();
        } });
      }
      function togglePick(id, on) {
        const p = picked(); if (on) p.add(id); else p.delete(id);
        state.picked = Array.from(p); save();
        const bar = panes.search.querySelector('.story-picked'); if (!bar) return;
        const first = bar.classList.contains('hidden'), now = pickedBar();
        bar.replaceWith(now); if (first) US.motion.enter(now, { t: 'quick' });   // the first tick brings the bar; the next ones only change its number
      }
      function pickedBar() {
        const ids = (state.picked || []).filter(id => lineById.has(id)), n = ids.length;
        const tgt = targetTheme && state.themes.find(t => t.id === targetTheme), tcol = targetColumn && state.wall.columns.find(c => c.id === targetColumn);
        const done = (k, name) => { state.picked = []; save(); ui.toast({ type: 'ok', title: `${US.plural(k, 'line')} added to “${name}”`, timeout: 3000 }); if (moreMode) moreResults = moreResults.filter(r => !ids.includes(r.line.id)); render(); };
        return h('div.story-picked' + (n ? '' : '.hidden'),
          h('span', h('b', n), ' picked'),
          tgt ? ui.button(`Add to ${tgt.name}`, { small: true, kind: 'primary', onClick: () => done(addLinesToTheme(tgt, ids, { manual: true }), tgt.name) })
            : tcol ? ui.button(`Add to ${tcol.name}`, { small: true, kind: 'primary', onClick: () => { const th = tcol.themeId && state.themes.find(t => t.id === tcol.themeId); let k; if (th) k = addLinesToTheme(th, ids, { manual: true }); else { const have = new Set(state.wall.columns.flatMap(c => c.cards.map(x => x.lineId))); const add = ids.filter(id => !have.has(id)); add.forEach(id => tcol.cards.push({ lineId: id })); k = add.length; saveNow(); } done(k, tcol.name); } })
              : ui.button('Add to theme…', { small: true, onClick: () => addPickedToTheme(ids) }),
          !tgt && !tcol ? ui.button('New theme from these', { small: true, onClick: async () => { const nm = await ui.promptText({ title: 'New theme', label: 'Name', value: US.cap((moreMode && moreTopic) || lastQuery || 'New theme') }); if (!nm) return; const th = newThemeFrom(nm.trim(), ids); done(ids.length, th.name); } }) : null,
          BOARD ? ui.button('Add to board', { small: true, onClick: () => { addToWall(ids, 'Picked lines'); ui.toast({ type: 'ok', title: `${US.plural(n, 'line')} added to the board`, action: { label: 'Open board', fn: () => show('wall') } }); } }) : null,
          ui.button('Add to a new sequence…', { small: true, kind: tgt || tcol ? 'secondary' : 'primary', icon: 'film', title: 'A new sequence of the ticked lines – you name it', onClick: async () => {
            const nameIn = ui.input({ value: `Story – ${US.cap((questionsMode ? '' : bestMode ? 'best lines' : moreMode ? moreTopic : momentsMode ? 'moments' : lastQuery) || 'picked lines')}` });
            const ok = await ui.modal({ title: `New sequence of ${US.plural(n, 'line')}`, body: h('div', ui.field('Name', nameIn), orderToggle(), h('div.field-hint', 'Off: in the order you ticked them.')), buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Build it', value: true, kind: 'primary' }] });
            if (ok && nameIn.value.trim()) US.actions.run('story.build', { source: 'picked', name: nameIn.value.trim() });
          } }),
          ui.button('At the playhead', { small: true, icon: 'playhead', title: 'Put the ticked lines at the playhead of the open sequence, in the order you ticked them', onClick: () => placeAtPlayhead(ids.map(id => lineById.get(id))) }),
          ui.button('Clear', { small: true, kind: 'ghost', onClick: () => { state.picked = []; save(); render(); } }));
      }
      async function addPickedToTheme(ids) {
        if (!state.themes.length) { ui.toast({ type: 'info', title: 'There are no themes yet.', text: 'Find themes in step 2, or press “New theme from these”.' }); return; }
        const sel = ui.select({ options: state.themes.map(t => ({ value: t.id, label: `${t.name} (${t.lineIds.length})` })), value: state.themes[0].id });
        const ok = await ui.modal({ title: `Add ${US.plural(ids.length, 'line')} to a theme`, body: h('div', sel), buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Add', value: true, kind: 'primary' }] });
        if (!ok) return;
        const th = state.themes.find(t => t.id === sel.get());
        const k = addLinesToTheme(th, ids, { manual: true });
        ui.toast({ type: 'ok', title: `${US.plural(k, 'line')} added to “${th.name}”`, timeout: 3000 });
        if (moreMode) moreResults = moreResults.filter(r => !ids.includes(r.line.id));
        state.picked = []; save();
        render();
      }
      /** One line: text with highlighted hits, speaker/clip/time, play, optional checkbox / remove button. */
      function lineRow(l, { hits = [], checked, onCheck, onRemove, reasons = null, tag = null, extra = null, labelOf = labelOfLine } = {}) {
        const t = clipOfLine.get(l.id);
        const q = T.quality(l);
        const textEl = h('div.story-text');
        const terms = hits.filter(x => x.how === 'word' || x.how === 'root' || x.how === 'phrase').map(x => x.term);
        textEl.innerHTML = highlight(l.text, terms);
        const box = onCheck ? h('input', { type: 'checkbox', checked: !!checked, onchange: e => { onCheck(e.target.checked); e.target.parentNode.classList.toggle('on', e.target.checked); } }) : null;
        return h('div.story-row.story-drag' + (checked ? '.on' : ''), { dataset: { line: l.id }, draggable: t && t.path ? 'true' : 'false', title: t && t.path ? `Drag onto the timeline – video and audio, cut to the line${(state.picked || []).length > 1 && (state.picked || []).includes(l.id) ? ' (with the other ticked lines)' : ''}` : '',
          ondragstart: e => dragLines(e, US.storyDrag.linesFor(l, state.picked || [], id => lineById.get(id)), { labelOf }), onclick: e => { if (box && e.target === textEl) { box.checked = !box.checked; onCheck(box.checked); e.currentTarget.classList.toggle('on', box.checked); } } },
          box, h('span.story-bar', { style: { background: speakerColor(l.speaker) } }),
          h('div.story-main', textEl, US.storyEnglish ? US.storyEnglish.lineEl(l) : null, US.storyDelivery ? US.storyDelivery.heardEl(l) : null, reasons && reasons.length ? h('div.story-why', 'Why: ' + reasons.join(' · ')) : null, h('div.story-meta', tag, `${[speakerName(l.speaker) !== speakerName('') ? speakerName(l.speaker) : '', t ? t.name : ''].filter(Boolean).join(' · ')} · ${US.fmtDur(l.start)} · ${(l.end - l.start).toFixed(1)} s`, q.score >= STRONG ? ui.pill('★ strong', 'var(--ok)') : null, hits.some(x => x.how === 'sounds like') ? ui.pill('sounds like', 'var(--info)') : null, hits.some(x => x.how === 'related') && !terms.length ? ui.pill('related', 'var(--text-2)') : null, US.storyDelivery ? US.storyDelivery.pill(l) : null)),
          playButton(l), t && t.path ? placeButtons(l, () => US.storyDrag.linesFor(l, state.picked || [], id => lineById.get(id)), labelOf) : null, extra,
          onRemove ? iconBtn('close', 'Take this line out of the theme', onRemove) : null);
      }
      function highlight(text, terms) {
        let s = US.esc(text);
        const stems = terms.map(x => T.stem(x));
        s = s.replace(/[A-Za-zÀ-ɏ']+/g, w => (stems.includes(T.stem(w)) || terms.includes(w.toLowerCase()) ? `<mark>${w}</mark>` : w));
        for (const ph of terms.filter(x => /\s/.test(x))) s = s.replace(new RegExp(ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), m => `<mark>${m}</mark>`);
        return s;
      }
      function playButton(l, at = l.start) {
        return h('button.icon-btn', { title: RES ? 'Play this line here (press again to stop)' : 'Play in the Source Monitor', onclick: async e => {
          e.stopPropagation();
          const t = clipOfLine.get(l.id);
          try {
            const items = await resolveItems([t]);
            const id = items.get(t.key);
            if (!id) throw new US.UserError('NOT_FOUND', { title: `“${t.name}” isn’t linked to a clip.`, action: 'Link it in Story › 1 Interviews › Interviews and speakers, then try again.' });
            await US.host.cue(id, Math.max(0, at - 0.2), { play: true });
          } catch (err) { ui.showError(err); }
        } }, US.icon('play', 15));
      }

      /* ---------- shared "how it looks in the timeline" options ---------- */
      /** The soundbite rules every build follows. */
      function biteControls() {
        const r = biteRules(), set = (k, v) => US.settings.set('story.bites', Object.assign(biteRules(), { [k]: v }));
        return [
          ui.toggle({ label: 'Whole sentences', hint: 'A line that stops mid-sentence runs on into the same speaker’s next lines until the thought ends (and one that starts mid-sentence takes in the line before). Never across a cut to someone else.', value: r.sentences, onChange: x => set('sentences', x) }),
          ui.toggle({ label: 'Leave out the interviewer', hint: 'Questions and interviewer lines aren’t built, whichever feature picked them.', value: r.noInterviewer, onChange: x => set('noInterviewer', x) }),
          ui.slider({ label: 'Shortest soundbite', min: 0, max: 6, step: 0.5, value: r.minSeconds, fmt: x => (x ? `${x.toFixed(1)} s` : 'any length'), hint: 'A shorter bite takes in the same speaker’s next lines until it’s this long.', onChange: x => set('minSeconds', x) }),
          ui.toggle({ label: 'Tight edges', hint: 'Start on the first word and end on the last (with word timings from Premiere) instead of the line’s own start and end; handles still apply.', value: r.tight, onChange: x => set('tight', x) }),
          ui.toggle({ label: 'Say why each clip is there', hint: 'A marker on each clip with the reason it was chosen – what a narrative beat does, an answer’s note, a moment’s type.', value: r.why, onChange: x => set('why', x) })
        ];
      }
      function lookControls({ withNames = true } = {}) {
        const L = lookOptions();
        const strongSw = swatchButton(L.strong.label, i => { US.settings.set('story.strongLabel', i); render(); }, 'Highlight colour');
        return [
          ui.toggle({ label: 'Colour each theme', hint: RES ? 'Every theme’s clips get its clip colour, so you can tell them apart in the timeline.' : 'Every theme’s clips get its colour label, so you can tell them apart in the timeline.', value: L.colour, onChange: x => US.settings.set('story.colourThemes', x) }),
          h('div.row.story-strong-row', ui.toggle({ label: 'Highlight the strongest lines', hint: `In ${labelName(L.strong.label)} with a ★ – overrides the theme colour.`, value: L.strong.highlight, onChange: x => US.settings.set('story.strongHighlight', x) }), strongSw),
          ui.toggle({ label: 'Strongest lines first in each theme', hint: 'Pinned cards still come first.', value: L.strong.first, onChange: x => US.settings.set('story.strongFirst', x) }),
          orderToggle(),
          withNames && RES ? ui.field('Theme names in the timeline', ui.segmented({ options: [{ value: 'marker', label: 'Markers' }, { value: 'layer', label: 'Range markers', title: 'A marker the length of each theme, named after it, in its colour' }, { value: 'none', label: 'Off' }], value: L.themeNames === 'both' ? 'layer' : L.themeNames, onChange: x => US.settings.set('story.themeNames', x) }), 'Markers sit at the start of each theme; range markers span it.')
            : withNames ? ui.field('Theme names in the timeline', ui.segmented({ options: [{ value: 'marker', label: 'Markers' }, { value: 'layer', label: 'Name layer', title: 'A clip named after the theme on the track above, spanning the theme' }, { value: 'both', label: 'Both' }, { value: 'none', label: 'Off' }], value: L.themeNames, onChange: x => US.settings.set('story.themeNames', x) }), 'Name layer uses an adjustment layer from your project if there is one (File › New › Adjustment Layer).') : null
        ];
      }

      /* ---------- Themes ---------- */
      let mergeSel = new Set(), openThemes = new Set();
      function renderThemes() {
        const el = US.clear(panes.themes);
        if (!state.transcripts.length) { el.appendChild(needTranscripts()); return; }
        const aiOn = US.ai && US.ai.available();
        el.appendChild(stepHead('themes'));
        el.appendChild(scopeChip());
        // one pass: your themes and the ones Story finds
        const ownIn = ui.input({ value: ownThemeNames().join(', '), placeholder: 'Optional – e.g. Gratitude, first day in Israel, faith', onInput: x => { state.ownThemes = splitThemes(x); save(); } });
        const findThemes = async useAI => {
          state.ownThemes = splitThemes(ownIn.value); saveNow();
          if (state.themes.length && !(await ui.confirm({ title: 'Find themes again?', text: 'Found themes are replaced and your themes are looked for again. Lines you added to a theme by hand stay.', ok: 'Find themes' }))) return;
          await US.actions.run('story.themes', { useAI }); themesMoved();
        };
        el.appendChild(ui.card(h('div.card-title', 'Find themes'),
          aiOn ? h('div.muted', `${US.ai.label()} reads the text of your lines once and finds your themes and its own in the same pass – nothing is read twice.`) : noAINote('Story finds your themes by their words and groups the rest by built-in topics (family, faith, community…). With AI they’re smarter and better named.'),
          ui.field('Your themes', ownIn, 'Separate them with commas. Leave it empty to let Story find them all.'),
          h('div.row', ui.actionButton(aiOn ? `Find themes with ${US.ai.label()}` : 'Find themes', () => findThemes(!!aiOn), { icon: 'spark', block: false }),
            aiOn ? ui.button('Without AI', { onClick: () => findThemes(false) }) : null),
          aiOn ? readsControl('themes') : null));
        if (!state.themes.length) return;
        const themes = state.themes;
        el.appendChild(h('div.row',
          h('span.field-hint.grow', `${US.plural(themes.length, 'theme')} · tick two or more to merge`),
          ui.button('Merge ticked', { small: true, onClick: mergeThemes }),
          proViewButton({ source: 'all' }, { kind: 'primary' }),   // Pro View: every theme's lines in one table
          BOARD ? ui.button('Arrange on the board', { small: true, kind: 'primary', icon: 'story', title: 'Put every theme on the post-it board, ready to sort and arrange', onClick: async () => { if (state.wall.columns.length && !(await ui.confirm({ title: 'Replace the board?', text: 'The board is rebuilt from these themes (as chosen by How picky). Notes, order and idea cards on it are lost.', ok: 'Replace' }))) return; fillWallFromThemes(); show('wall'); } }) : null));
        // how picky (project setting; a theme can have its own in its ⋯ menu)
        const named = themes.filter(t => t.name !== 'Other');
        const totalAt = o => named.reduce((n, t) => n + pickLines(t.lineIds, { relOf: relevanceOf(t), groupOf: interviewOf, manual: new Set(t.manual || []), opts: t.picky && t.picky.s != null ? Object.assign({}, o, { s: t.picky.s }) : o }).length, 0);
        el.appendChild(ui.card(h('div.card-title', 'How picky', h('span.right', 'used for building, bins, Find more and the narrative')),
          pickyControl({ get: () => pickyFor(null), countAt: totalAt, set: partial => { state.picky = Object.assign(pickyFor(null), partial); saveNow(); render(); } })));
        for (const th of themes) {
          const all = th.lineIds.filter(id => lineById.has(id));
          const ids = effectiveLines(th), lines = ids.map(id => lineById.get(id));
          const isOpen = openThemes.has(th.id);
          const strongN = lines.filter(isStrong).length;
          const lv = th.picky && th.picky.s != null ? (pickyLevel(th.picky.s) ? PICKY_TEXT[pickyLevel(th.picky.s)][0] : 'custom') : null;
          const more = isOpen ? h('div.story-theme-lines', lines.slice(0, 80).map(l => lineRow(l, { labelOf: () => th.label, onRemove: e => themesMoved(() => { US.motion.leave(e.target.closest('.story-row')); removeLineFromTheme(th, l.id); render(); }, th.id) })),
            lines.length > 80 ? h('div.field-hint', `…and ${lines.length - 80} more`) : null,
            all.length > ids.length ? h('div.field-hint', `${US.plural(all.length - ids.length, 'more line')} at a less picky setting.`) : null) : null;
          el.appendChild(h('div.card.story-theme', { dataset: { theme: th.id }, style: { borderLeftColor: labelHex(th.label) } },
            h('div.row',
              h('input', { type: 'checkbox', title: 'Tick to merge', checked: mergeSel.has(th.id), onchange: e => { e.target.checked ? mergeSel.add(th.id) : mergeSel.delete(th.id); } }),
              swatchButton(th.label, i => { setColour(th, i); saveNow(); render(); }, 'Theme colour'),
              h('div.grow', h('div.card-title', th.name, th.custom ? ui.pill(th.by === 'ai' ? 'yours · AI' : 'yours', 'var(--accent-hi)') : null, lv ? ui.pill(`this theme: ${lv}`, 'var(--info)') : null,
                h('span.right', { title: all.length !== ids.length ? `${all.length} lines in the theme, ${ids.length} kept at this setting` : '' }, `${all.length !== ids.length ? `${all.length} → ` : ''}${US.plural(ids.length, 'line')}${strongN ? ` · ★ ${strongN}` : ''}`)),
                h('div.field-hint', th.summary || (th.keywords && th.keywords.length ? th.keywords.join(' · ') : th.custom ? `Lines about “${th.query}”` : ''))),
              iconBtn('more', 'More', e => popMenu(e.currentTarget, [
                { label: 'Rename…', onClick: async () => { const n = await ui.promptText({ title: 'Rename theme', value: th.name }); if (n && n.trim()) { th.name = n.trim(); syncWallNames(); saveNow(); render(); } } },
                { label: 'Colour…', onClick: async () => { const i = await pickColour(th.label); if (i != null) { setColour(th, i); saveNow(); render(); } } },
                { label: 'How picky for this theme…', onClick: () => themePickyDialog(th) },
                { label: 'Move up', onClick: () => { const i = state.themes.indexOf(th); if (i > 0) { moveIn(state.themes, i, i - 1); saveNow(); themesMoved(); } } },
                { label: 'Move down', onClick: () => { const i = state.themes.indexOf(th); if (i < state.themes.length - 1) { moveIn(state.themes, i, i + 1); saveNow(); themesMoved(); } } },
                { label: 'Find more for this theme…', onClick: () => startFindMore({ topic: th.query || th.name, theme: th }) },
                th.custom ? { label: 'Look again (new transcripts)', onClick: () => US.jobs.run({ title: `Looking again for “${th.name}”`, tool: 'story' }, async job => { const k = await refreshCustomTheme(job, th, { useAI: th.by === 'ai' }); render(); return { summary: k ? `${US.plural(k, 'new line')} added` : 'no new lines' }; }) } : null,
                null,
                { label: 'Delete theme', danger: true, onClick: async () => { if (await ui.confirm({ title: `Delete “${th.name}”?`, text: th.custom && !th.picked ? 'The lines stay in Find. It’s also taken off “Your themes”, so Find themes won’t look for it again.' : 'The lines stay in Find.', ok: 'Delete' })) { state.themes = state.themes.filter(x => x !== th); if (th.custom) state.ownThemes = ownThemeNames().filter(x => SAI().normName(x) !== SAI().normName(th.query || th.name)); saveNow(); themesMoved(); } } }].filter((x, i, arr) => x !== null || (i > 0 && arr[i - 1] !== null))))),
            isOpen ? null : lines.slice(0, 2).map(l => h('div.story-quote.with-play', h('div.grow', `“${l.text}”`, h('span.story-meta', ' – ' + whoSaid(l))), playButton(l))),
            lines.length ? null : h('div.field-hint', all.length ? 'No lines at this setting – try a less picky one.' : 'No lines yet – press “Find more” to look for some.'),
            h('div.row',
              lines.length > 2 || isOpen ? ui.button(isOpen ? 'Show less' : `Show all ${lines.length}`, { small: true, kind: 'ghost', onClick: () => themesMoved(() => { isOpen ? openThemes.delete(th.id) : openThemes.add(th.id); render(); }, th.id) }) : null,
              ui.button('Find more', { small: true, kind: 'ghost', icon: 'target', title: 'Look for more lines on this theme that aren’t selected yet', onClick: () => startFindMore({ topic: th.query || th.name, theme: th }) }),
              proViewButton({ source: 'theme:' + th.id })),   // Pro View on this theme
            more));
        }
        // one more theme later, without reading everything again
        const oneIn = ui.input({ placeholder: 'e.g. The market', onEnter: () => addOne() });
        let useAI = US.settings.get('story.ownAI', true);
        async function addOne() {
          const text = oneIn.value.trim();
          if (!text) { oneIn.focus(); return; }
          const r = await US.actions.run('story.addTheme', { theme: text, useAI: !!(aiOn && useAI) });
          if (r) { oneIn.value = ''; openThemes.add(r.theme.id); themesMoved(); }
        }
        el.appendChild(ui.section('Add one more theme', [
          h('div.field-hint', 'Story looks only at lines that could be about it – cheaper than finding all the themes again. It’s added to “Your themes” too.'),
          h('div.row', h('div.grow', oneIn), ui.actionButton('Find lines', addOne, { icon: 'target', block: false })),
          aiOn ? ui.toggle({ label: `Let ${US.ai.label()} choose the lines`, hint: 'Finds lines that say it in other words. Only the text of your lines is sent.', value: useAI, onChange: x => { useAI = x; US.settings.set('story.ownAI', x); render(); } }) : null,
          aiOn && useAI ? readsControl('ownTheme') : null], { open: false, hint: 'without reading everything again' }));
        el.appendChild(nextBar('themes', { skip: true }));
      }
      /** The person opened, moved, added or removed a theme (or took a line out of one: id): the step is drawn again and
          what moved glides from where it was. Any other redraw stays still. */
      function themesMoved(change = render, id = null) {
        const els = () => {
          const all = Array.from(panes.themes.children); let n = 0;
          all.forEach(x => { if (!x.dataset.theme) x.dataset.part = 'part' + n++; });
          const card = id && all.find(x => x.dataset.theme === id);
          return card ? all.concat(US.$$('.story-row', card)) : all;
        };
        US.motion.glide(els, change, { t: 'settle', key: x => x.dataset.theme || x.dataset.line || x.dataset.part, enter: x => US.motion.enter(x, { from: 'above', by: 6 }) });
      }
      function themePickyDialog(th) {
        const body = h('div');
        const draw = () => {
          US.clear(body).appendChild(pickyControl({
            withOptions: false,
            get: () => pickyFor(th),
            countAt: o => effectiveLines(th, o.s).length,
            set: partial => { th.picky = { s: partial.s != null ? partial.s : pickyFor(th).s }; saveNow(); draw(); },
            extra: h('div.row', ui.button('Use the project setting', { small: true, kind: 'ghost', onClick: () => { delete th.picky; saveNow(); draw(); } }), h('span.field-hint', th.picky ? 'This theme has its own setting.' : 'Following the project setting.'))
          }));
        };
        draw();
        ui.modal({ title: `How picky for “${th.name}”`, wide: true, body, buttons: [{ label: 'Done', value: true, kind: 'primary' }] }).then(() => render());
      }
      function mergeThemes() {
        const sel = state.themes.filter(t => mergeSel.has(t.id));
        if (sel.length < 2) { ui.toast({ type: 'info', title: 'Tick two or more themes to merge them.' }); return; }
        const keep = sel[0];
        for (const t of sel.slice(1)) {
          addLinesToTheme(keep, t.lineIds);
          if (t.manual) keep.manual = Array.from(new Set((keep.manual || []).concat(t.manual)));
          if (t.scores || keep.scores) { const relK = relevanceOf(keep), relT = relevanceOf(t); const sc = {}; keep.lineIds.forEach(id => { sc[id] = Math.max(t.lineIds.includes(id) ? relT(id) : 0, relK(id)); }); keep.scores = sc; }
        }
            // themes merged away aren't looked for again; the lines merged in stay when Find themes runs again
        // (into one of your themes: as lines added by hand; into a found theme: it becomes a theme you made)
        const gone = sel.slice(1).filter(t => t.custom).map(t => SAI().normName(t.query || t.name));
        if (gone.length) state.ownThemes = ownThemeNames().filter(x => !gone.includes(SAI().normName(x)));
        if (keep.custom) keep.manual = Array.from(new Set((keep.manual || []).concat(sel.slice(1).flatMap(t => t.lineIds)))).filter(id => lineById.has(id));
        else Object.assign(keep, { custom: true, picked: true, query: keep.name });
        state.themes = state.themes.filter(t => t === keep || !mergeSel.has(t.id));
        mergeSel = new Set(); saveNow(); themesMoved();
        ui.toast({ type: 'ok', title: `Merged into “${keep.name}”`, timeout: 2500 });
      }

      /* ---------- Board (the post-it board) ---------- */
      let showHidden = false, fullScreen = false;
      const selected = new Set();
      const boardHelpers = () => ({
        lineOf: id => lineById.get(id),
        themeOf: id => state.themes.find(t => t.name !== 'Other' && t.lineIds.includes(id)) || null,
        speakerName, interviewOf: id => { const t = clipOfLine.get(id); return { key: t ? t.key : '', name: t ? t.name : '' }; },
        strength: l => T.quality(l).score, colourFor: (key, used) => nextColour(used, strongLabel())
      });
      const pastel = hex => { const n = parseInt(String(hex).slice(1), 16), mix = c => Math.round(c + (255 - c) * 0.62); return `rgb(${mix(n >> 16 & 255)},${mix(n >> 8 & 255)},${mix(n & 255)})`; };
      const tilt = key => { let x = 0; for (const ch of String(key)) x = (x * 31 + ch.charCodeAt(0)) | 0; return ((Math.abs(x) % 21) - 10) / 10; }; // -1..1 degree, stable per card
      function setFull(on) {
        fullScreen = on;
        document.body.classList.toggle('focus', on);
        v.el.classList.toggle('story-full', on);
        render();
      }
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && fullScreen) setFull(false); });
      window.addEventListener('resize', US.debounce(() => { if (tab === 'wall') fitBoard(); }, 120));
      function fitBoard() {
        const area = panes.wall.querySelector('.board-area'); if (!area) return;
        const top = area.getBoundingClientRect().top;
        area.style.height = Math.max(320, window.innerHeight - top - (fullScreen ? 8 : 16)) + 'px';
      }
      /** The person moved something on the board (never during a drag): it's drawn again and the post-its glide from where they
          were. cols: whole groups moved. drop: {key, from} – the card let go comes from under the pointer. */
      function boardMoved({ cols = false, drop = null } = {}) {
        const go = () => { saveNow(); render(); }, all = () => US.$$(cols ? '.wall-col' : '.wall-card, .bf-group', panes.wall);
        if (!US.motion.on() || all().length > 300) return go();
        US.motion.glide(() => all().filter(x => !drop || x.dataset.key !== drop.key), go, { t: 'settle', key: x => x.dataset.key, enter: x => US.motion.play(x, [{ opacity: 0 }, { opacity: 1 }], { key: 'enter' }) });
        const el = drop && all().find(x => x.dataset.key === drop.key); if (!el) return;
        const r = el.getBoundingClientRect(), own = window.getComputedStyle(el).transform;
        US.motion.play(el, [{ transform: `translate(${drop.from.left - r.left}px,${drop.from.top - r.top}px) rotate(2deg)` }, { transform: own }], { t: 'settle', key: 'glide' });
      }
      function arrangeMenu(anchor) {
        const H = boardHelpers(), go = f => { f(); boardMoved(); };
        popMenu(anchor, [
          { label: 'Group by theme', onClick: () => go(() => B().groupBy(state.wall, 'theme', H)) },
          { label: 'Group by speaker', onClick: () => go(() => B().groupBy(state.wall, 'speaker', H)) },
          { label: 'Group by interview', onClick: () => go(() => B().groupBy(state.wall, 'interview', H)) },
          null,
          { label: 'Sort: strongest first', onClick: () => go(() => B().sortGroups(state.wall, 'strength', H)) },
          { label: 'Sort: shortest first', onClick: () => go(() => B().sortGroups(state.wall, 'length', H)) },
          { label: 'Sort: by speaker', onClick: () => go(() => B().sortGroups(state.wall, 'speaker', H)) },
          { label: 'Sort: by interview', onClick: () => go(() => B().sortGroups(state.wall, 'interview', H)) },
          { label: 'Sort: in interview order', onClick: () => go(() => B().sortGroups(state.wall, 'time', H)) }
        ]);
      }
      function paperMenu(anchor) {
        const go = format => US.jobs.run({ title: 'Saving the paper edit', tool: 'story' }, async job => {
          const x = await exportBoard(job, format);
          ui.toast({ type: 'ok', title: 'Paper edit saved', text: US.basename(x.file), action: { label: 'Open', fn: () => openFile(x.file) } });
          return x;
        });
        popMenu(anchor, [
          { label: 'Word document', onClick: () => go('docx') },
          { label: 'Spreadsheet (.csv)', onClick: () => go('csv') },
          { label: 'Plain text', onClick: () => go('txt') }
        ]);
      }
      async function addIdeaCard(at) {
        const text = await ui.promptText({ title: 'Idea note', label: 'A concept, or a placeholder like “B-roll of the market”', multiline: true, placeholder: 'B-roll of the market' });
        if (text == null || !text.trim()) return;
        if (state.wall.mode === 'free') B().addIdea(state.wall, text, at || { x: 40, y: 40 });
        else { let g = state.wall.columns.find(c => c.name === 'Ideas'); if (!g) { g = { id: US.uid('c'), name: 'Ideas', cards: [] }; state.wall.columns.push(g); ensureColours(); } B().addIdea(state.wall, text, { group: g }); }
        saveNow(); render();
      }
      async function addGroup() {
        const n = await ui.promptText({ title: 'New group', label: 'Name (e.g. Act 1, Opening, Faith)', value: `Group ${state.wall.columns.length + 1}` });
        if (!n) return;
        state.wall.columns.push({ id: US.uid('c'), name: n.trim() || 'Group', cards: [] }); ensureColours(); saveNow(); render();
      }
      function renderWall() {
        const el = US.clear(panes.wall);
        if (!state.transcripts.length) { el.appendChild(needTranscripts()); return; }
        B().ensure(state.wall); ensureColours();
        const cols = state.wall.columns, mode = state.wall.mode;
        for (const k of Array.from(selected)) if (!B().allCards(state.wall).some(x => x.card === k)) selected.delete(k);
        const fullBtn = ui.button(fullScreen ? 'Exit full screen' : 'Full screen', { small: true, kind: fullScreen ? 'primary' : 'secondary', title: fullScreen ? 'Back to the normal view (Esc)' : 'Just the board, as big as the panel. Tip: press ` (the key above Tab) in Premiere to maximise this panel.', onClick: () => setFull(!fullScreen) });
        const bar = fullScreen
          ? h('div.board-bar.slim', fullBtn, ui.button('Arrange', { small: true, icon: 'more', onClick: e => arrangeMenu(e.currentTarget) }), ui.button('Idea', { small: true, icon: 'plus', onClick: () => addIdeaCard() }),
              h('span.grow'), ui.actionButton('Build sequence', () => US.actions.run('story.build', { source: 'wall' }), { icon: 'film', block: false, small: true }))
          : h('div.board-bar',
              ui.segmented({ options: [{ value: 'columns', label: 'Columns' }, { value: 'free', label: 'Free board', title: 'Place cards and groups anywhere' }], value: mode, onChange: m => { state.wall.mode = m; saveNow(); render(); } }),
              ui.button('Arrange', { small: true, icon: 'more', title: 'Group by theme, speaker or interview; sort by strength, length…', onClick: e => arrangeMenu(e.currentTarget) }),
              ui.button('Idea', { small: true, icon: 'plus', title: 'A blank post-it for an idea or a placeholder', onClick: () => addIdeaCard() }),
              ui.button('Group', { small: true, icon: 'plus', onClick: addGroup }),
              ui.button('Paper edit', { small: true, icon: 'deliver', title: 'Save the board as a document to share: each group in order, with speakers, source timecodes and notes', onClick: e => paperMenu(e.currentTarget) }),
              state.themes.length ? ui.button(cols.length ? 'Refill from themes' : 'Arrange on the board', { small: true, icon: 'spark', onClick: async () => { if (cols.length && !(await ui.confirm({ title: 'Refill the board from your themes?', text: 'The board is rebuilt from the themes (as chosen by How picky). Notes, order and idea cards on it are lost.', ok: 'Refill' }))) return; fillWallFromThemes(); render(); } }) : null,
              ui.toggle({ label: 'Show hidden', value: showHidden, onChange: x => { showHidden = x; render(); } }),
              h('span.grow'), fullBtn);
        el.appendChild(bar);
        if (selected.size) el.appendChild(selectionBar());
        if (!cols.length && !state.wall.loose.length) {
          el.appendChild(ui.empty({ icon: 'story', title: 'The board is empty', text: state.themes.length ? 'Put your themes on it, or tick lines in Find and press “Add to board”.' : 'Find themes first, or tick lines in Find and press “Add to board”.', action: state.themes.length ? ui.button('Arrange on the board', { kind: 'primary', icon: 'spark', onClick: () => { fillWallFromThemes(); render(); } }) : null }));
          return;
        }
        const area = h('div.board-area');
        el.appendChild(area);
        if (mode === 'free') renderFree(area); else renderColumns(area);
        if (!fullScreen) el.appendChild(h('div.field-hint.board-hint', mode === 'free'
          ? 'Drag cards into a group to snap them in, or anywhere to park them. Drag empty space to move around; double-click it for an idea note. Shift-click to select several.'
          : 'Move groups with ◀ ▶ and cards with ▲ ▼ (or drag). Shift-click cards to select several. Build the sequence on the Build tab.'));
        requestAnimationFrame(fitBoard);
      }
      function selectionBar() {
        const cards = Array.from(selected);
        return h('div.story-picked.board-sel',
          h('span', h('b', cards.length), ' selected'),
          ui.button('Move to…', { small: true, onClick: async () => {
            const sel = ui.select({ options: state.wall.columns.map(c => ({ value: c.id, label: c.name })), value: state.wall.columns[0] && state.wall.columns[0].id });
            if (!state.wall.columns.length) return;
            const ok = await ui.modal({ title: `Move ${US.plural(cards.length, 'card')} to…`, body: h('div', sel), buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Move', value: true, kind: 'primary' }] });
            if (ok) { B().moveCards(state.wall, cards, state.wall.columns.find(c => c.id === sel.get())); selected.clear(); boardMoved(); }
          } }),
          ui.button('Hide', { small: true, onClick: () => { cards.forEach(k => { k.hidden = true; }); selected.clear(); saveNow(); render(); } }),
          ui.button('Show', { small: true, kind: 'ghost', onClick: () => { cards.forEach(k => { k.hidden = false; }); saveNow(); render(); } }),
          ui.button('Remove', { small: true, kind: 'ghost', onClick: () => { cards.forEach(k => B().detach(state.wall, k)); selected.clear(); boardMoved(); } }),
          ui.button('Clear', { small: true, kind: 'ghost', onClick: () => { selected.clear(); render(); } }));
      }
      /* columns mode */
      function renderColumns(area) {
        const board = h('div.wall');
        state.wall.columns.forEach((c, ci) => board.appendChild(columnEl(c, ci)));
        if (state.wall.loose.length) board.appendChild(columnEl({ id: '__loose', name: 'On the free board', label: null, cards: state.wall.loose.map(l => l.card), loose: true }, -1));
        area.appendChild(board);
      }
      function columnEl(c, ci) {
        const cols = state.wall.columns, label = c.loose ? null : columnLabel(c);
        const cards = c.cards.filter(k => (B().isIdea(k) || lineById.has(k.lineId)) && (showHidden || !k.hidden));
        const head = h('div.wall-head', { dataset: { col: ci } },
          c.loose ? null : h('span.wall-grip', { title: 'Drag to move this group' }, US.icon('grip', 14)),
          c.loose ? null : swatchButton(label, i => { setColour(c, i); saveNow(); render(); }, 'Group colour'),
          h('span.wall-name', { title: c.loose ? 'Cards parked on the free board – they aren’t built until they’re in a group' : 'Click to rename', onclick: () => { if (!c.loose) renameColumn(c); } }, c.name),
          h('span.wall-count', String(c.cards.filter(k => !k.hidden && !B().isIdea(k)).length)),
          c.loose ? null : iconBtn('left', 'Move group left', () => { if (moveColumn(ci, 'left')) boardMoved({ cols: true }); }, ci === 0 ? '.dim' : ''),
          c.loose ? null : iconBtn('right', 'Move group right', () => { if (moveColumn(ci, 'right')) boardMoved({ cols: true }); }, ci === cols.length - 1 ? '.dim' : ''),
          c.loose ? null : iconBtn('more', 'More', e => groupMenu(e.currentTarget, c, ci)));
        const body = h('div.wall-cards', { dataset: { col: ci } }, cards.map(k => cardEl(k, c)));
        if (!cards.length) body.appendChild(h('div.wall-empty', 'Drop cards here'));
        const col = h('div.wall-col', { dataset: { col: ci, key: c.id }, style: { borderTopColor: label != null ? labelHex(label) : 'var(--border)' } }, head, body);
        if (!c.loose) head.querySelector('.wall-grip').addEventListener('pointerdown', e => startColumnDrag(e, ci, col));
        return col;
      }
      function groupMenu(anchor, c, ci) {
        const cols = state.wall.columns, label = columnLabel(c), H = boardHelpers();
        popMenu(anchor, [
          { label: 'Rename…', onClick: () => renameColumn(c) },
          { label: 'Colour…', onClick: async () => { const i = await pickColour(label); if (i != null) { setColour(c, i); saveNow(); render(); } } },
          { label: 'Find more for this group…', onClick: () => startFindMore({ topic: (c.themeId && (state.themes.find(t => t.id === c.themeId) || {}).query) || c.name, column: c }) },
          { label: 'Strongest lines first', onClick: () => { const one = { columns: [c], loose: [] }; B().sortGroups(one, 'strength', H); boardMoved(); } },
          { label: 'Idea note in this group…', onClick: async () => { const text = await ui.promptText({ title: 'Idea note', multiline: true, placeholder: 'B-roll of the market' }); if (text && text.trim()) { B().addIdea(state.wall, text, { group: c }); saveNow(); render(); } } },
          { label: 'Move to the start', onClick: () => { if (moveColumn(ci, 0)) boardMoved({ cols: true }); } },
          { label: 'Move to the end', onClick: () => { if (moveColumn(ci, cols.length - 1)) boardMoved({ cols: true }); } },
          null,
          { label: 'Delete group', danger: true, onClick: async () => { if (!c.cards.length || await ui.confirm({ title: `Delete “${c.name}”?`, text: `Its ${US.plural(c.cards.length, 'card')} leave the board. The lines stay in Find and Themes.`, ok: 'Delete' })) { cols.splice(cols.indexOf(c), 1); boardMoved({ cols: true }); } } }]);
      }
      async function renameColumn(c) { const n = await ui.promptText({ title: 'Rename group', value: c.name }); if (n && n.trim()) { c.name = n.trim(); const th = c.themeId && state.themes.find(t => t.id === c.themeId); if (th) th.name = c.name; saveNow(); render(); } }
      /** A post-it: a line (with play, ▲ ▼ and ⋯) or an idea note. */
      function cardEl(k, c, { free = false } = {}) {
        const label = c && !c.loose ? columnLabel(c) : null;
        const isIdea = B().isIdea(k);
        const l = isIdea ? null : lineById.get(k.lineId), t = isIdea ? null : clipOfLine.get(k.lineId);
        const strong = !isIdea && isStrong(l), tr = isIdea ? null : trimOf(k);
        const i = c ? c.cards.indexOf(k) : -1;
        // a trimmed card places its trimmed words
        const cardLine = () => Object.assign({}, l, tr ? { start: tr.start, end: tr.end } : {});
        const style = { '--tilt': tilt(B().keyOf(k)) + 'deg' };
        if (!isIdea && label != null) style.background = pastel(labelHex(label));
        const el = h('div.wall-card.postit' + (isIdea ? '.idea' : '') + (k.pinned ? '.pinned' : '') + (k.hidden ? '.is-hidden' : '') + (strong ? '.strong' : '') + (selected.has(k) ? '.selected' : ''), { dataset: { key: B().keyOf(k) }, style },
          isIdea ? h('div.wall-idea-tag', 'Idea') : h('span.story-bar', { style: { background: speakerColor(l.speaker) } }),
          h('div.wall-text', isIdea ? k.idea : tr ? tr.text : l.text),
          !isIdea && k.note ? h('div.wall-note', k.note) : null,
          h('div.wall-meta',
            h('span', strong ? h('b.wall-star', { title: 'One of the strongest lines' }, '★ ') : null, isIdea ? 'not built – becomes a marker' : `${l.speaker ? speakerName(l.speaker) + ' · ' : ''}${((tr || l).end - (tr || l).start).toFixed(0)} s${tr ? ' · trimmed' : ''}`),
            h('span.wall-btns',
              isIdea ? null : playButton(l, (tr || l).start),
              isIdea || !(t && t.path) ? null : h('button.icon-btn.wall-drag', { draggable: 'true', title: 'Drag onto the timeline', onclick: e => e.stopPropagation(), ondragstart: e => dragLines(e, [cardLine()], { labelOf: () => label }) }, US.icon('grip', 14)),
              isIdea || !(t && t.path) ? null : iconBtn('playhead', 'Put it at the playhead', () => placeAtPlayhead([cardLine()], { labelOf: () => label })),
              free || !c || c.loose ? null : iconBtn('up', 'Move up', () => { if (moveCard(c, k, 'up')) boardMoved(); }, i === 0 ? '.dim' : ''),
              free || !c || c.loose ? null : iconBtn('down', 'Move down', () => { if (moveCard(c, k, 'down')) boardMoved(); }, i === c.cards.length - 1 ? '.dim' : ''),
              iconBtn('more', 'More', e => cardMenu(e.currentTarget, k, c)))));
        el.title = isIdea ? 'Idea note – drag to move' : `${t ? t.name : ''} · ${US.fmtDur(l.start)}–${US.fmtDur(l.end)}\nDrag to move · Shift-click to select several`;
        el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; (free ? startFreeDrag : startCardDrag)(e, k, el); });
        return el;
      }
      function cardMenu(anchor, k, c) {
        const isIdea = B().isIdea(k), inGroup = c && !c.loose;
        popMenu(anchor, [
          inGroup ? { label: 'Move to the top', onClick: () => { moveCard(c, k, 'top'); boardMoved(); } } : null,
          inGroup ? { label: 'Move to the bottom', onClick: () => { moveCard(c, k, 'bottom'); boardMoved(); } } : null,
          { label: 'Move to a group…', onClick: () => moveToColumnDialog(k, c) },
          null,
          isIdea ? { label: 'Edit idea…', onClick: async () => { const n = await ui.promptText({ title: 'Idea note', value: k.idea, multiline: true }); if (n != null && n.trim()) { k.idea = n.trim(); saveNow(); render(); } } } : null,
          !isIdea && inGroup ? { label: k.pinned ? 'Unpin' : 'Pin to the top', onClick: () => { k.pinned = !k.pinned; if (k.pinned) moveIn(c.cards, c.cards.indexOf(k), 0); boardMoved(); } } : null,
          !isIdea ? { label: k.hidden ? 'Show (include in the sequence)' : 'Hide (leave out of the sequence)', onClick: () => { k.hidden = !k.hidden; saveNow(); render(); } } : null,
          !isIdea && k.trim ? { label: 'Use the whole line (untrim)', onClick: () => { delete k.trim; saveNow(); render(); } } : null,
          !isIdea ? { label: k.note ? 'Edit note…' : 'Add a note…', onClick: async () => { const n = await ui.promptText({ title: 'Note on this card', value: k.note || '', multiline: true, placeholder: 'e.g. use with the candle B-roll' }); if (n != null) { k.note = n.trim(); saveNow(); render(); } } } : null,
          null,
          { label: 'Remove from the board', danger: true, onClick: () => { B().detach(state.wall, k); selected.delete(k); boardMoved(); } }].filter((x, i, arr) => x !== null || (i > 0 && arr[i - 1] !== null)));
      }
      async function moveToColumnDialog(k, from) {
        const others = state.wall.columns.filter(c => c !== from);
        if (!others.length) { ui.toast({ type: 'info', title: 'There’s no other group.', text: 'Add a group first.' }); return; }
        const sel = ui.select({ options: others.map(c => ({ value: c.id, label: c.name })), value: others[0].id });
        const ok = await ui.modal({ title: 'Move card to…', body: h('div', sel), buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }, { label: 'Move', value: true, kind: 'primary' }] });
        if (ok) { B().moveCards(state.wall, selected.has(k) ? Array.from(selected) : [k], state.wall.columns.find(c => c.id === sel.get())); selected.clear(); boardMoved(); }
      }
      /** click (no drag) on a card: select it; Shift/Cmd/Ctrl adds to the selection */
      function clickCard(e, k) {
        if (e.shiftKey || e.metaKey || e.ctrlKey) { selected.has(k) ? selected.delete(k) : selected.add(k); }
        else if (selected.size === 1 && selected.has(k)) selected.clear();
        else { selected.clear(); selected.add(k); }
        render();
      }
      /* dragging in columns mode (pointer events); a selected card drags all selected cards */
      function startCardDrag(e, k, el) {
        if (e.button !== 0) return;
        const sx = e.clientX, sy = e.clientY;
        let ghost = null, mark = null, target = null;
        const move = ev => {
          if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
          if (!ghost) {
            const r = el.getBoundingClientRect();
            ghost = el.cloneNode(true); ghost.classList.add('wall-ghost'); ghost.style.width = r.width + 'px';
            if (selected.has(k) && selected.size > 1) ghost.appendChild(h('div.wall-ghost-count', `+${selected.size - 1}`));
            document.body.appendChild(ghost);
            el.classList.add('dragging'); mark = h('div.wall-drop');
          }
          ghost.style.left = (ev.clientX + 6) + 'px'; ghost.style.top = (ev.clientY + 6) + 'px';
          target = dropTarget(ev.clientX, ev.clientY, el);
          if (target && mark) { if (target.before) target.list.insertBefore(mark, target.before); else target.list.appendChild(mark); }
          autoScroll(ev);
        };
        const up = ev => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
          if (!ghost) { clickCard(ev, k); return; }
          const from = ghost.getBoundingClientRect();
          ghost.remove(); mark && mark.remove(); el.classList.remove('dragging');
          if (!target || target.col < 0) return;
          const to = state.wall.columns[target.col];
          const moving = selected.has(k) && selected.size > 1 ? B().allCards(state.wall).map(x => x.card).filter(x => selected.has(x)) : [k];
          let idx = target.beforeKey ? to.cards.findIndex(x => B().keyOf(x) === target.beforeKey) : to.cards.length;
          if (idx < 0) idx = to.cards.length;
          B().moveCards(state.wall, moving, to, idx);
          boardMoved({ drop: { key: B().keyOf(k), from } });
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
      }
      function dropTarget(x, y, dragging) {
        const colEl = document.elementsFromPoint(x, y).map(n => n.closest && n.closest('.wall-col')).find(Boolean);
        if (!colEl) return null;
        const list = colEl.querySelector('.wall-cards');
        const cards = US.$$('.wall-card', list).filter(c => c !== dragging);
        const before = cards.find(c => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null;
        return { col: +colEl.dataset.col, list, before, beforeKey: before ? before.dataset.key : null };
      }
      function autoScroll(ev) {
        const board = panes.wall.querySelector('.wall, .board-free'); if (!board) return;
        const r = board.getBoundingClientRect();
        if (ev.clientX > r.right - 30) board.scrollLeft += 12; else if (ev.clientX < r.left + 30) board.scrollLeft -= 12;
        if (ev.clientY > r.bottom - 30) board.scrollTop += 12; else if (ev.clientY < r.top + 30) board.scrollTop -= 12;
      }
      function startColumnDrag(e, ci, colEl) {
        e.preventDefault();
        const board = colEl.parentElement;
        colEl.classList.add('dragging');
        let to = ci;
        const move = ev => {
          const cols = US.$$('.wall-col', board).filter(c => +c.dataset.col >= 0);
          to = cols.findIndex(c => { const r = c.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; });
          if (to < 0) to = cols.length; // past the last group: move to the end
          cols.forEach((c, i) => { c.classList.toggle('drop-left', i === to && i !== ci && i !== ci + 1); c.classList.toggle('drop-right', to === cols.length && i === cols.length - 1 && i !== ci); });
          autoScroll(ev);
        };
        const up = () => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
          moveColumn(ci, to > ci ? to - 1 : to);
          boardMoved({ cols: true });
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
      }
      /* free board mode */
      function renderFree(area) {
        const M = B().M, wall = state.wall;
        const scroller = h('div.board-free');
        area.appendChild(scroller);
        B().layout(wall, Math.max(500, area.clientWidth || 1000));
        const ext = B().extent(wall);
        const canvas = h('div.board-canvas', { style: { width: ext.w + 'px', height: ext.h + 'px' } });
        scroller.appendChild(canvas);
        for (const g of wall.columns) {
          const s = B().groupSize(g), label = columnLabel(g);
          const frame = h('div.bf-group', { dataset: { key: g.id }, style: { left: g.pos.x + 'px', top: g.pos.y + 'px', width: s.w + 'px', height: s.h + 'px', borderColor: labelHex(label), background: pastel(labelHex(label)).replace('rgb', 'rgba').replace(')', ',0.10)') } },
            h('div.bf-head', { title: 'Drag to move this group' }, swatchButton(label, i => { setColour(g, i); saveNow(); render(); }, 'Group colour'), h('span.wall-name', g.name), h('span.wall-count', String(g.cards.filter(k => !k.hidden && !B().isIdea(k)).length)), iconBtn('more', 'More', e => groupMenu(e.currentTarget, g, wall.columns.indexOf(g)))));
          frame.querySelector('.bf-head').addEventListener('pointerdown', e => { if (e.target.closest('button')) return; startGroupMove(e, g, frame, scroller); });
          canvas.appendChild(frame);
          g.cards.forEach((k, i) => {
            if (k.hidden && !showHidden) return;
            if (!B().isIdea(k) && !lineById.has(k.lineId)) return;
            const p = B().cardSlot(g, i);
            const c = cardEl(k, g, { free: true }); c.classList.add('bf-card'); Object.assign(c.style, { left: p.x + 'px', top: p.y + 'px', width: M.cardW + 'px', height: M.cardH + 'px' });
            canvas.appendChild(c);
          });
        }
        for (const lo of wall.loose) {
          const k = lo.card; if (!B().isIdea(k) && !lineById.has(k.lineId)) continue;
          const c = cardEl(k, null, { free: true }); c.classList.add('bf-card', 'loose'); Object.assign(c.style, { left: lo.x + 'px', top: lo.y + 'px', width: M.cardW + 'px', height: M.cardH + 'px' });
          canvas.appendChild(c);
        }
        // pan by dragging empty space; double-click for an idea note
        scroller.addEventListener('pointerdown', e => {
          if (e.target !== canvas && e.target !== scroller) return;
          const sx = e.clientX, sy = e.clientY, l0 = scroller.scrollLeft, t0 = scroller.scrollTop;
          scroller.classList.add('panning');
          const move = ev => { scroller.scrollLeft = l0 - (ev.clientX - sx); scroller.scrollTop = t0 - (ev.clientY - sy); };
          const up = () => { scroller.classList.remove('panning'); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); };
          document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
        });
        canvas.addEventListener('dblclick', e => { if (e.target !== canvas) return; const r = canvas.getBoundingClientRect(); addIdeaCard({ x: e.clientX - r.left - M.cardW / 2, y: e.clientY - r.top - 20 }); });
        const st = US.settings.get('story.boardScroll', null); if (st) { scroller.scrollLeft = st[0]; scroller.scrollTop = st[1]; }
        scroller.addEventListener('scroll', US.debounce(() => US.settings.set('story.boardScroll', [scroller.scrollLeft, scroller.scrollTop]), 300));
      }
      function startGroupMove(e, g, frame, scroller) {
        if (e.button !== 0) return;
        e.preventDefault();
        const sx = e.clientX, sy = e.clientY, x0 = g.pos.x, y0 = g.pos.y;
        let moved = false;
        const move = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; frame.style.left = Math.max(0, x0 + dx) + 'px'; frame.style.top = Math.max(0, y0 + dy) + 'px'; frame.classList.add('moving'); };
        const up = ev => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
          if (!moved) return;
          const snap = v => Math.max(0, Math.round(v / 12) * 12);
          g.pos = { x: snap(x0 + ev.clientX - sx), y: snap(y0 + ev.clientY - sy) };
          boardMoved();
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
      }
      function startFreeDrag(e, k, el) {
        if (e.button !== 0) return;
        const sx = e.clientX, sy = e.clientY;
        const canvas = el.parentElement, r0 = el.getBoundingClientRect();
        const offX = sx - r0.left, offY = sy - r0.top;
        let moved = false;
        const moving = () => (selected.has(k) && selected.size > 1 ? B().allCards(state.wall).map(x => x.card).filter(x => selected.has(x)) : [k]);
        const move = ev => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
          moved = true; el.classList.add('dragging-free');
          const cr = canvas.getBoundingClientRect();
          el.style.left = (ev.clientX - cr.left - offX) + 'px'; el.style.top = (ev.clientY - cr.top - offY) + 'px';
          autoScroll(ev);
        };
        const up = ev => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
          if (!moved) { clickCard(ev, k); return; }
          const cr = canvas.getBoundingClientRect();
          const x = ev.clientX - cr.left - offX, y = ev.clientY - cr.top - offY;
          const hit = B().hitGroup(state.wall, ev.clientX - cr.left, ev.clientY - cr.top);
          const cards = moving();
          if (hit) B().moveCards(state.wall, cards, hit.group, hit.index);
          else cards.forEach((c, i) => B().makeLoose(state.wall, c, x + i * 14, y + i * 14));
          boardMoved();
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
      }

      /* ---------- Build ---------- */
      let hl = null, hlSeq = '', hlUse = Object.assign({ themes: true, board: true, builds: true }, US.settings.get('story.hlUse', {})), hlMarkers = US.settings.get('story.hlMarkersWhere', US.settings.get('story.hlMarkers', false) ? 'sequence' : 'off');
      function renderBuild() {
        const el = US.clear(panes.build);
        if (!state.transcripts.length) { el.appendChild(needTranscripts()); return; }
        B().ensure(state.wall);
        const L = lookOptions();
        el.appendChild(stepHead('build'));
        // build from the themes (or the board, when it's on)
        const groups = BOARD ? wallGroups() : themeGroups();
        const count = groups.reduce((n, g) => n + g.lineIds.length, 0);
        const secs = groups.reduce((n, g) => n + g.lineIds.reduce((m, id) => { const l = (g.trims && g.trims[id]) || lineById.get(id); return m + (l ? l.end - l.start + 2 * L.handles : 0); }, 0), 0);
        const nameIn = ui.input({ value: US.settings.get('story.seqName', 'Story – rough cut'), onInput: x => US.settings.set('story.seqName', x) });
        const targetIn = ui.input({ value: US.settings.get('story.buildTarget', ''), placeholder: 'Any length (or e.g. 3:00)', onInput: x => US.settings.set('story.buildTarget', x) });
        targetIn.addEventListener('change', () => renderBuild());
        const named = state.themes.filter(t => t.name !== 'Other'), off = new Set(state.buildOff || []);
        const setAll = on => { state.buildOff = on ? [] : named.map(t => t.id); saveNow(); renderBuild(); };
        const which = BOARD || !named.length ? null : ui.section('Themes to include', [h('div.row', h('span.field-hint.grow', 'In the order of the Themes list (⋯ › Move up / down there). The lines are the ones How picky keeps.'),
            ui.button('All on', { small: true, kind: 'ghost', title: 'Include every theme', onClick: () => setAll(true) }), ui.button('All off', { small: true, kind: 'ghost', title: 'Leave every theme out – then switch on the ones you want', onClick: () => setAll(false) })),
          ...named.map(t => ui.toggle({ label: `${t.name} · ${US.plural(effectiveLines(t).length, 'line')}`, value: !off.has(t.id), onChange: x => { off[x ? 'delete' : 'add'](t.id); state.buildOff = Array.from(off); saveNow(); renderBuild(); } }))], { open: named.length <= 12, hint: off.size ? `${off.size} left out` : 'all of them' });
        el.appendChild(h('div.card', { dataset: { section: 'build' } }, h('div.card-title', BOARD ? 'Build a sequence from the board' : 'Build a sequence from your themes', h('span.right', `${US.plural(groups.length, BOARD ? 'group' : 'theme')} · ${US.plural(count, 'line')} · about ${US.fmtDur(secs)}`)),
          !BOARD && !named.length ? ui.note('Find themes first (step 2) – or tick lines in Find and press “Build sequence”.', 'info') : null,
          BOARD && state.wall.loose.length ? ui.note(`${US.plural(state.wall.loose.length, 'card')} parked on the free board ${state.wall.loose.length === 1 ? 'isn’t' : 'aren’t'} in a group, so ${state.wall.loose.length === 1 ? 'it isn’t' : 'they aren’t'} built.`, 'warn') : null,
          which,
          ui.field('Sequence name', nameIn),
          ui.field('Length', targetIn, (() => { const t = parseLength(US.settings.get('story.buildTarget', '')); return t ? `About ${US.fmtDur(t)} (±10%): the weakest lines are left out until it fits – pinned lines and each theme’s best line stay.` : 'Any length – every line. Type a length like 3:00 to fit the cut to it.'; })()),
          ui.section('In the timeline', lookControls({ withNames: true }), { open: false, hint: 'colours, ★ strongest lines, theme names' }),
          ui.section('Soundbites', biteControls(), { open: false, hint: 'whole sentences, no interviewer, shortest bite, why' }),
          ui.section('Options', [ui.slider({ label: 'Handles', min: 0, max: 2, step: 0.1, value: L.handles, fmt: x => `${x.toFixed(1)} s each side`, onChange: x => US.settings.set('story.handles', x) }),
            ui.toggle({ label: RES ? 'With everything in the timeline' : 'With everything in the sequence', hint: 'When Story works on a sequence: each line brings what’s in it at that moment – the multicam clip (from a multicam’s own sequence) or every video and audio track – not just the transcribed sound.', value: US.settings.get('story.fromSequence', true) !== false, onChange: x => US.settings.set('story.fromSequence', x) })].filter(Boolean), { open: false }),
          ui.actionButton(BOARD ? 'Build sequence from the board' : 'Build sequence', () => US.actions.run('story.build', { source: BOARD ? 'wall' : 'themes' }), { icon: 'film' })));
        el.appendChild(beatCard());
        el.appendChild(narrativeCard());
        el.appendChild(clipsCard());
        el.appendChild(scriptCard());
        // bins by theme
        let seqs = US.settings.get('story.seqPerTheme', false);
        el.appendChild(h('div.card', { dataset: { section: 'bins' } }, h('div.card-title', 'Sort selects into bins'),
          h('div.muted', 'Makes a bin per theme with its lines as subclips, best first – the lines chosen by How picky. Your original clips are untouched.'),
          ui.toggle({ label: 'Also make a sequence per theme', value: seqs, onChange: x => { seqs = x; US.settings.set('story.seqPerTheme', x); } }),
          ui.section('Colours and highlights', lookControls({ withNames: true }), { open: false }),
          ui.actionButton('Sort into bins by theme', () => US.actions.run('story.bins', { sequences: seqs }), { icon: 'folder' })));
        // highlight selects on a string-out
        const seqSel = ui.select({ options: [], placeholder: 'Choose your string-out…', onChange: x => { hlSeq = x; hl = null; renderBuild(); } });
        US.host.call('listSequences').then(seqs => { if (!hlSeq) { const g = guessStringOut(seqs); hlSeq = (g && g.id) || (US.ctx.sequence && US.ctx.sequence.id) || ''; } seqSel.setOptions(seqs.map(q => ({ value: q.id, label: q.name })), hlSeq); }).catch(() => {});
        const had = hlSeq && state.highlights && state.highlights[hlSeq];
        const run = async markersToo => {
          const r = await US.jobs.run({ title: 'Highlighting selects on the string-out', tool: 'story' }, job => highlightStringOut(job, { seqId: hlSeq, use: hlUse, markers: markersToo !== 'off' && !!markersToo, where: markersToo === true ? undefined : markersToo }));
          if (r) { hl = r; renderBuild(); }
        };
        el.appendChild(h('div.card', { dataset: { section: 'highlights' } }, h('div.card-title', 'Highlight selects in a string-out'),
          h('div.muted', RES ? 'Marks every selected line on your string-out of all the interviews with a range marker in its theme’s colour, named after its themes – so you can scrub through and see what’s been chosen, and what’s been missed. Your own markers are left alone.'
            : 'Puts every selected line on a “Selects” track above your string-out of all the interviews, in its theme’s colour – so you can scrub through and see what’s been chosen, and what’s been missed.'),
          ui.field('String-out', seqSel),
          h('div.grid2',
            ui.toggle({ label: 'Lines in themes', hint: 'As chosen by How picky', value: hlUse.themes, onChange: x => { hlUse.themes = x; US.settings.set('story.hlUse', hlUse); } }),
            ui.toggle({ label: BOARD ? 'Cards on the board' : 'Lines in your narratives', value: hlUse.board, onChange: x => { hlUse.board = x; US.settings.set('story.hlUse', hlUse); } }),
            ui.toggle({ label: 'Lines in sequences Story built', value: hlUse.builds, onChange: x => { hlUse.builds = x; US.settings.set('story.hlUse', hlUse); } }),
            RES ? null : ui.field('Markers too', ui.segmented({ options: [{ value: 'off', label: 'Off' }, { value: 'sequence', label: 'Timeline' }, { value: 'clips', label: 'Clips' }, { value: 'both', label: 'Both' }], value: hlMarkers, onChange: x => { hlMarkers = x; US.settings.set('story.hlMarkersWhere', x); } }),
              'A range marker per selected line, named after its themes, in its colour. Clips: on the clips themselves, so they show in the Source Monitor and wherever the clip is used.')),
          h('div.row', ui.actionButton(had ? 'Highlight again' : 'Highlight selects', () => run(hlMarkers), { icon: 'spark', block: false }),
            ui.button('Show what’s missed', { icon: 'target', title: 'Coverage per interview, without changing the sequence', onClick: () => US.jobs.run({ title: 'Checking coverage', tool: 'story' }, async job => { const tl = await timelineTranscript(job, { seqId: hlSeq, tracks: 'auto' }); hl = { tl, sel: selectionMap(hlUse) }; renderBuild(); return { summary: 'coverage ready' }; }) }),
            had ? ui.button('Remove highlights', { kind: 'ghost', onClick: () => US.jobs.run({ title: 'Removing highlights', tool: 'story' }, async job => { const r = await removeHighlights(job, hlSeq); hl = null; renderBuild(); return r; }) }) : null),
          hl ? coverageView(hl) : null));
        el.appendChild(nextBar('build'));
      }
      /* Beat map and story board */
      let beatView = 'any', beatPick = null;
      function beatCard() {
        const C = HT().CRITERIA, crit = US.settings.get('story.heatCrit', ['emotion', 'humour', 'information']);
        const bm = state.beatMap, board = state.beatBoard || (state.beatBoard = []);
        const chips = h('div.chat-chips', Object.entries(C).map(([k, c]) => h('button.chip' + (crit.includes(k) ? '.on' : ''), { title: c.hint, onclick: () => { US.settings.set('story.heatCrit', crit.includes(k) ? crit.filter(x => x !== k) : crit.concat(k)); renderBuild(); } }, c.label)));
        const scoreBtn = ui.actionButton(bm ? 'Score again' : 'Score the interviews', () => US.actions.run('story.beats', {}).then(r => { if (r) renderBuild(); }), { icon: 'spark' });
        const card = h('div.card', { dataset: { section: 'beats' } }, h('div.card-title', 'Beat map'),
          h('div.muted', 'Every passage of the interviews scored on what you’re looking for, shown as a heat strip per interview – the strongest parts stand out at a glance. Click one to read and hear it, add it to the board, put the board in order and build it. Only the text is sent to the AI; without AI, word cues score it.'),
          ui.field('Look for', chips), scoreBtn);
        if (!bm) return card;
        const ps = bm.passages, scores = new Map(Object.entries(bm.scores || {})), pById = new Map(ps.map(p => [p.id, p]));
        const view = ui.select({ options: [{ value: 'any', label: 'The strongest of them' }].concat(bm.crit.map(k => ({ value: k, label: C[k].label }))), value: beatView, onChange: x => { beatView = x; renderBuild(); } });
        const colour = beatView === 'any' ? '#e2483f' : C[beatView].colour;
        const detail = h('div.beat-detail');
        const add = id => { if (!board.includes(id)) { board.push(id); saveNow(); renderBuild(); } };
        function showDetail(p) {
          beatPick = p.id; US.clear(detail);
          const sc = scores.get(p.id), first = lineById.get(p.lineIds[0]);
          detail.append(h('div.row', h('b.grow', `${whoSaid(first || { speaker: p.speaker, id: p.lineIds[0] })} · ${US.fmtDur(p.end - p.start, true)}`), first ? playButton(first, first.start) : null, ui.button(board.includes(p.id) ? 'On the board' : 'Add to the board', { small: true, kind: board.includes(p.id) ? 'ghost' : 'primary', onClick: () => add(p.id) })),
            sc ? h('div.field-hint', bm.crit.map(k => `${C[k].label} ${Math.round((sc.scores[k] || 0) * 10)}`).join(' · ') + (sc.note ? ` – ${sc.note}` : '')) : null,
            h('div.story-text', `“${p.text}”`));
        }
        const strips = state.transcripts.filter(t => ps.some(p => p.key === t.key)).map(t => {
          const mine = ps.filter(p => p.key === t.key), len = Math.max(1, mine[mine.length - 1].end - mine[0].start);
          return h('div.heat-row', h('div.heat-name', t.name), h('div.heat-strip', mine.map(p => {
            const v = HT().heat(scores.get(p.id), beatView, bm.crit);
            return h('div.heat-cell' + (beatPick === p.id ? '.picked' : '') + (board.includes(p.id) ? '.onboard' : ''), { title: p.text.slice(0, 200), style: { flexGrow: String(Math.max(0.5, p.end - p.start)), background: colour, opacity: String(0.08 + 0.92 * v) }, onclick: e => { showDetail(p); card.querySelectorAll('.heat-cell.picked').forEach(x => x.classList.remove('picked')); e.currentTarget.classList.add('picked'); } });
          })), h('div.field-hint.heat-len', US.fmtDur(len)));
        });
        const best = HT().top(ps, scores, beatView, bm.crit, 8);
        const total = board.reduce((n, id) => { const p = pById.get(id); return n + (p ? p.end - p.start : 0); }, 0);
        const move = (i, d) => { const j = i + d; if (j < 0 || j >= board.length) return; [board[i], board[j]] = [board[j], board[i]]; saveNow(); renderBuild(); };
        const boardList = h('ol.beat-board', board.map((id, i) => { const p = pById.get(id); if (!p) return null;
          const row = h('li.beat-board-row', { draggable: 'true', ondragstart: e => e.dataTransfer.setData('text/plain', String(i)), ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); if (isNaN(from) || from === i) return; const [x] = board.splice(from, 1); board.splice(i, 0, x); saveNow(); renderBuild(); } },
            h('div.grow', h('div', p.text.length > 120 ? p.text.slice(0, 120) + '…' : p.text), h('div.field-hint', `${speakerName(p.speaker)} · ${US.fmtDur(p.end - p.start, true)}`)),
            h('button.btn.small.ghost', { title: 'Earlier', onclick: () => move(i, -1) }, '↑'), h('button.btn.small.ghost', { title: 'Later', onclick: () => move(i, 1) }, '↓'),
            h('button.btn.small.ghost', { title: 'Take off the board', onclick: () => { board.splice(i, 1); saveNow(); renderBuild(); } }, '×'));
          return row; }));
        card.append(h('div.row', h('span.field-hint.grow', `${US.plural(ps.length, 'passage')}${bm.by === 'basic' ? ' · basic (word cues, no AI)' : ''}`), h('span.field-hint', 'Show'), view),
          h('div.heat-map', strips), detail,
          best.length ? h('div', h('div.field-label', 'The strongest'), h('div.chat-chips', best.map(p => h('button.chip', { title: p.text.slice(0, 200), onclick: () => showDetail(p) }, p.text.split(/\s+/).slice(0, 7).join(' ') + '…')))) : null,
          h('div.field-label', `Board – ${US.plural(board.length, 'beat')} · ${US.fmtDur(total)}`),
          board.length ? boardList : h('div.field-hint', 'Click a passage in the map and press Add to the board. Drag the board’s beats (or use ↑ ↓) into the order you want.'),
          board.length ? h('div.row', ui.actionButton('Build the board', () => US.jobs.run({ title: 'Building the beat board', tool: 'story' }, job => buildSequence(job, { name: 'Story – beat board', groups: boardGroups(), look: Object.assign(lookOptions(), { inOrder: false }) })), { icon: 'film', block: false }),
            ui.button('Clear the board', { small: true, kind: 'ghost', onClick: () => { state.beatBoard = []; saveNow(); renderBuild(); } })) : null);
        if (beatPick && pById.has(beatPick)) showDetail(pById.get(beatPick));
        return card;
      }

      /* Clip Finder: short clips for social */
      const CLIP_LENGTHS = { short: { label: 'Short (15–30 s)', min: 15, max: 30 }, standard: { label: 'Standard (30–60 s)', min: 30, max: 60 }, long: { label: 'Long (60–90 s)', min: 60, max: 90 } };
      function clipsCard() {
        const o = Object.assign({ source: 'interviews', length: 'standard', count: 8, brief: '', vertical: true, aspect: '9:16', captions: 'social' }, US.settings.get('story.clips', {}));
        const save = () => US.settings.set('story.clips', o);
        const seqSel = ui.select({ options: [], placeholder: 'Choose a timeline…', onChange: x => { o.seqId = x; save(); } });
        if (o.source === 'timeline') US.host.call('listSequences').then(seqs => seqSel.setOptions(seqs.map(q => ({ value: q.id, label: q.name })), o.seqId || (US.ctx.sequence && US.ctx.sequence.id) || '')).catch(() => {});
        const briefIn = ui.input({ value: o.brief, placeholder: 'Optional: what the clips are for – e.g. funny moments for TikTok, advice for LinkedIn', onInput: x => { o.brief = x; save(); } });
        const found = state.clips && state.clips.items ? state.clips.items : [];
        const list = h('div.clip-list', found.map(c => {
          const sc = c.scores || {}, text = c.parts.flatMap(p => p.lineIds).map(id => (lineById.get(id) || {}).text || '').join(' ');
          const first = lineById.get(c.parts[0].lineIds[0]);
          return h('div.clip-card' + (c.on ? '' : '.off'),
            h('label.row', h('input', { type: 'checkbox', checked: !!c.on, onchange: e => { c.on = e.target.checked; save(); saveNow(); } }), h('b.grow', c.title), ui.pill(`${c.score}/10`, c.score >= 7 ? 'var(--ok)' : 'var(--text-2)'), h('span.field-hint', US.fmtDur(c.seconds, true))),
            c.hook ? h('div.clip-hook', `“${c.hook}”`) : null,
            h('div.field-hint', `Hook ${sc.hook} · stands alone ${sc.standalone} · payoff ${sc.payoff} · length ${sc.length}${c.parts.length > 1 ? ` · ${c.parts.length} parts joined` : ''}`),
            c.reason ? h('div.story-why', c.reason) : null,
            h('div.clip-text', text.length > 280 ? text.slice(0, 280) + '…' : text),
            first ? h('div.row', playButton(first, first.start), first ? h('span.field-hint', whoSaid(first)) : null) : null);
        }));
        const go = () => US.actions.run('story.clips', { source: o.source, seqId: o.seqId || '', length: o.length, count: o.count, brief: o.brief }).then(r => { if (r) renderBuild(); });
        return h('div.card', { dataset: { section: 'clips' } }, h('div.card-title', 'Clips for social'),
          h('div.muted', 'Short clips that stand on their own – each with a hook, a title, a score for the hook, standing alone, the payoff and the length, and why it works. A clip can join two moments (a question and its answer). Only the text of the lines is sent to the AI; without AI, strong stretches by one speaker.'),
          ui.field('From', ui.segmented({ options: [{ value: 'interviews', label: 'Your interviews' }, { value: 'timeline', label: 'A timeline' }], value: o.source, onChange: x => { o.source = x; save(); renderBuild(); } })),
          o.source === 'timeline' ? ui.field('Timeline', seqSel, 'A podcast episode, a rough cut or a string-out – clips come only from what is heard in it.') : null,
          h('div.grid2', ui.field('Length', ui.segmented({ options: Object.entries(CLIP_LENGTHS).map(([k, v]) => ({ value: k, label: v.label })), value: o.length, onChange: x => { o.length = x; save(); } })),
            ui.field('How many', ui.select({ options: [3, 5, 8, 12, 20].map(n => ({ value: String(n), label: String(n) })), value: String(o.count), onChange: x => { o.count = +x; save(); } }))),
          ui.field('For', briefIn),
          ui.actionButton(found.length ? 'Find clips again' : 'Find clips', go, { icon: 'spark' }),
          found.length ? h('div', h('div.field-hint', `${US.plural(found.length, 'clip')}${state.clips.seqName ? ` from “${state.clips.seqName}”` : ''}${state.clips.by === 'basic' ? ' (basic – no AI)' : ''} – tick the ones to build.`), list,
            h('div.grid2', ui.toggle({ label: 'A vertical version too', hint: RES ? 'Resolve’s Smart Reframe, then fitted to a full-size frame.' : 'Premiere’s Auto Reframe, then fitted to a full-size frame.', value: o.vertical, onChange: x => { o.vertical = x; save(); } }),
              ui.field('Shape', ui.segmented({ options: [{ value: '9:16', label: '9:16' }, { value: '4:5', label: '4:5' }, { value: '1:1', label: '1:1' }], value: o.aspect, onChange: x => { o.aspect = x; save(); } }))),
            o.vertical ? cropSection(o, save, (state.clips.items || []).filter(c => c.on)) : null,
            ui.field('Captions', ui.segmented({ options: [{ value: 'social', label: 'Social' }, { value: 'subtitles', label: 'Subtitles' }, { value: '', label: 'None' }], value: o.captions, onChange: x => { o.captions = x; save(); } })),
            ui.actionButton('Build the ticked clips', () => US.jobs.run({ title: 'Building the clips', tool: 'story' }, job => buildClips(job, (state.clips.items || []).filter(c => c.on), { vertical: o.vertical, aspect: o.aspect, captions: o.captions })), { icon: 'film' })) : null);
      }

      /** How the vertical versions are framed: the host's automatic reframe, or one crop per person set here. */
      function cropSection(o, save, clips) {
        const reframe = o.reframe || 'auto', box = h('div.crop-people');
        const seg = ui.field('Framing', ui.segmented({ options: [{ value: 'auto', label: 'Automatic' }, { value: 'fixed', label: 'Same crop per person' }], value: reframe, onChange: x => { o.reframe = x; save(); renderBuild(); } }),
          reframe === 'fixed' ? 'Set once for each person; every clip of them uses the same crop, so it never drifts between clips. Nothing is looked at – the positions are yours. Clips from a person without one stay centred.' : (RES ? 'Resolve’s Smart Reframe follows the action in each clip.' : 'Premiere’s Auto Reframe follows the action in each clip.'));
        if (reframe !== 'fixed') return seg;
        const crops = US.projectSettings.get('story.crops', {}) || {};
        const ppl = US.storyCrops.people(clips.flatMap(c => c.parts.flatMap(p => p.lineIds)), { lineOf: id => lineById.get(id), transcriptOf: id => clipOfLine.get(id), speakerName });
        const saveCrops = () => US.projectSettings.set('story.crops', crops);
        const sameFile = p => ppl.filter(x => x.path === p.path).length > 1;
        if (!ppl.length) box.appendChild(h('div.field-hint', clips.length ? 'These clips’ lines aren’t from your interviews’ files, so there is nobody to set – the vertical versions stay centred.' : 'Tick some clips to set their people.'));
        for (const p of ppl) {
          const key = sameFile(p) ? p.key : US.storyCrops.keyOf(p.path, ''), cur = Object.assign({ x: 0.5, zoom: 1 }, crops[key] || crops[p.key] || {});
          const set = () => { crops[key] = { x: cur.x, zoom: cur.zoom }; saveCrops(); };
          const posTxt = v => v < 0.42 ? `${Math.round((0.5 - v) * 200)} % left` : v > 0.58 ? `${Math.round((v - 0.5) * 200)} % right` : 'centre';
          const pos = ui.slider({ label: 'Left – right', min: 0, max: 1, step: 0.01, value: cur.x, fmt: posTxt, onChange: v => { cur.x = v; set(); } });
          const zoom = ui.slider({ label: 'Zoom in', min: 1, max: 2, step: 0.05, value: cur.zoom, fmt: v => `${Math.round(v * 100)} %`, onChange: v => { cur.zoom = v; set(); } });
          const quick = h('div.row', ['Left', 'Centre', 'Right'].map((lab, i) => ui.button(lab, { small: true, kind: 'ghost', onClick: () => { cur.x = [0.25, 0.5, 0.75][i]; set(); renderBuild(); } })));
          box.appendChild(h('div.crop-person', h('div.row', h('b.grow', p.who), h('span.field-hint', sameFile(p) ? `${p.file} – shares the shot` : p.file)), quick, pos, zoom));
        }
        return h('div', seg, box);
      }

      /* from a script or paper edit */
      function scriptCard() {
        const sc = state.script, aiOn = US.ai && US.ai.available();
        let text = sc ? sc.text : US.projectSettings.get('story.scriptDraft', '');
        const box = h('textarea.input', { rows: 7, placeholder: '# Opening\nRuth: I never told anyone this, but my grandmother was a spy.\n[B-roll of the bakery]\nDavid: We open the doors every Friday night.\n\n# The letters\nWe found the letters after she died.' }, text);
        box.addEventListener('input', US.debounce(() => US.projectSettings.set('story.scriptDraft', box.value), 400));
        let useAI = US.settings.get('story.scriptAI', true);
        const GR = { exact: ['word for word', 'var(--ok)'], close: ['close', 'var(--info)'], ai: ['by meaning', 'var(--accent)'], weak: ['loose', 'var(--warn)'], none: ['not found', 'var(--err)'] };
        const rows = [];
        if (sc) for (const u of sc.parsed.units) {
          if (u.note) { rows.push(h('div.script-note', u.text)); continue; }
          const ms = sc.matches[u.id] || [], k = sc.chosen[u.id], m = k >= 0 ? ms[k] : null, l = m && lineById.get(m.lineIds[0]);
          const sel = ui.select({ options: ms.map((x, i) => ({ value: String(i), label: `${i === 0 ? 'Best' : 'Take ' + (i + 1)} · ${GR[x.grade][0]} · ${x.text.slice(0, 70)}${x.text.length > 70 ? '…' : ''}` })).concat([{ value: '-1', label: 'Leave this line out' }]), value: String(k), onChange: x => { sc.chosen[u.id] = +x; saveNow(); renderBuild(); } });
          rows.push(h('div.script-row' + (m ? '' : '.missing'),
            h('div.row', h('div.grow.script-want', u.speaker ? h('b', u.speaker + ': ') : null, u.text), ui.pill(m ? GR[m.grade][0] : 'not found', m ? GR[m.grade][1] : 'var(--err)')),
            m ? h('div.script-got', h('span.field-hint', `${whoSaid(l)}: `), `“${m.text}”`, m.why ? h('div.story-why', m.why) : null) : h('div.field-hint', ms.length ? 'Left out.' : 'Not said in the interviews you’re working on – try other words, or with AI.'),
            h('div.row', ms.length ? sel : null, l ? playButton(l, lineById.get(m.lineIds[0]).start) : null)));
        }
        const n = sc ? Object.values(sc.chosen).filter(x => x >= 0).length : 0;
        return h('div.card', { dataset: { section: 'script' } }, h('div.card-title', 'From a script', sc ? h('span.right', `${n} of ${US.plural(Object.keys(sc.chosen).length, 'line')} found`) : null),
          h('div.muted', 'Paste a script or paper edit – one soundbite per line, “Name:” in front if you know who says it, # headings for sections, [notes] in brackets. Each line is found in the interviews you’re working on, cut to just those words, with the next-best takes to choose from. Then build it in the script’s order.'),
          box,
          aiOn ? ui.toggle({ label: 'Match lines in other words with AI', hint: `${US.ai.label()} chooses among the closest lines for anything not said word for word – only text is sent.`, value: useAI, onChange: x => { useAI = x; US.settings.set('story.scriptAI', x); } }) : null,
          ui.actionButton(sc ? 'Find the script lines again' : 'Find the script lines', () => US.jobs.run({ title: 'Finding the script lines', tool: 'story' }, async job => { const r = await matchScript(job, { text: box.value, useAI: aiOn && useAI }); renderBuild(); return r; }), { icon: 'target' }),
          rows.length ? h('div.script-list', rows) : null,
          n ? ui.actionButton(`Build the script (${US.plural(n, 'clip')})`, () => US.jobs.run({ title: 'Building the script', tool: 'story' }, job => buildScript(job)), { icon: 'film' }) : null);
      }

      /* like a reference cut: inside the narrative card */
      let refSeqs = null;
      function referenceSection() {
        const ref = state.reference, aiOn = US.ai && US.ai.available();
        const read = args => US.jobs.run({ title: 'Reading the reference', tool: 'story' }, async job => { const r = await readReference(job, Object.assign({ useAI: !!aiOn }, args)); renderBuild(); return r; });
        const sel = ui.select({ options: [], placeholder: 'A timeline…', onChange: x => { if (x) read({ seqId: x }); } });
        const fill = seqs => { refSeqs = seqs; sel.setOptions(seqs.map(q => ({ value: q.id, label: q.name })), ''); };
        if (refSeqs) fill(refSeqs); else US.host.call('listSequences').then(fill).catch(() => {});
        const fileBtn = ui.button('A transcript file…', { small: true, kind: 'ghost', icon: 'folder', title: 'An .srt, .vtt or timed .txt of any video – e.g. one whose pace you want to match', onClick: () => { const f = US.app.pickFiles({ title: 'Choose the reference’s transcript', ext: ['srt', 'vtt', 'txt', 'csv', 'json'] }); if (f && f.length) read({ file: f[0] }); } });
        const body = [h('div.field-hint', `The narrative follows the shape of a video you like – what each part does and how long it runs, scaled to your length. ${aiOn ? `${US.ai.label()} reads its transcript (text only).` : 'Without AI only its length and rhythm are used.'}`),
          h('div.row', h('div.grow', sel), fileBtn)];
        if (ref) body.push(
          ui.toggle({ label: `Follow “${ref.name}”`, hint: `${US.plural(ref.beats.length, 'beat')} over ${US.fmtDur(ref.seconds)}${ref.summary ? ' · ' + ref.summary : ''}`, value: ref.on !== false, onChange: x => { ref.on = x; saveNow(); } }),
          h('ol.story-ref-beats', ref.beats.map(b => h('li', h('b', b.role), ` · ${US.fmtDur(b.to - b.from)}`, b.purpose ? h('span.field-hint', ` – ${b.purpose}`) : null))),
          h('div.row', ui.button('Forget the reference', { small: true, kind: 'ghost', onClick: () => { state.reference = null; saveNow(); renderBuild(); } })));
        return ui.section('Like a reference cut', body, { open: !!ref, hint: ref ? (ref.on !== false ? `following “${ref.name}”` : 'off') : 'optional' });
      }

      /* narrative from a brief */
      let narBrief = US.settings.get('story.brief', ''), narAI = US.settings.get('story.narrativeAI', true), narFrom = US.settings.get('story.narrativeFrom', 'selects'), narSeqs = null;
      function narrativeCard() {
        const aiOn = US.ai && US.ai.available(), useAI = !!(aiOn && narAI), fromTL = narFrom === 'timeline';
        const parsed = h('div.field-hint.story-brief-parsed');
        const showParsed = x => { const b = N().parseBrief(x); parsed.textContent = x.trim() ? `${fmtSecs(b.seconds)}${b.said ? '' : ' (no length given)'} · ${b.topic ? `about “${b.topic}”` : fromTL ? 'from every line in the timeline' : 'from all your selects'}${b.tone ? ` · ${b.tone}` : ''}` : 'Say how long and what it’s about.'; };
        const input = ui.input({ value: narBrief, placeholder: 'e.g. a 60-second video about how the community looks after each other', onInput: x => { narBrief = x; US.settings.set('story.brief', x); showParsed(x); }, onEnter: () => go() });
        showParsed(narBrief);
        // the client's wishes: emails, briefs, documents pasted in – kept with this project, read with the brief
        const ctxInfo = h('span.field-hint');
        const ctxSay = () => { const t = String(state.narrativeContext || '').trim(), words = t ? t.split(/\s+/).length : 0; ctxInfo.textContent = !words ? (useAI ? 'Optional.' : 'Used when the AI shapes the story.') : `${words.toLocaleString('en-GB')} words${t.length > N().CONTEXT_MAX ? ` – only the first ${N().CONTEXT_MAX.toLocaleString('en-GB')} characters are read` : ''}${useAI ? ` · sent as text to ${US.ai.label()} with the brief` : ' · used when the AI shapes the story'}`; };
        const ctxBox = h('textarea.input.story-context-input', { rows: 6, placeholder: 'Optional: paste the client’s emails, brief or documents – who it’s for, what they want said, what to include or avoid, the tone. Story reads it with the brief.',
          oninput: () => { state.narrativeContext = ctxBox.value; save(); ctxSay(); } }, state.narrativeContext || '');
        const ctxLoad = ui.button('Load a text file…', { small: true, kind: 'ghost', icon: 'folder', title: 'A .txt, .md or .eml file – for Word or PDF, copy the text and paste it in', onClick: () => {
          const f = US.app.pickFiles({ multi: true, title: 'Choose the client’s notes', ext: ['txt', 'md', 'eml', 'text'] });
          if (!f.length) return;
          const add = f.map(x => { try { return require('fs').readFileSync(US.normPath(x), 'utf8'); } catch (e) { return ''; } }).filter(Boolean).join('\n\n');
          ctxBox.value = (ctxBox.value.trim() ? ctxBox.value.trim() + '\n\n' : '') + add; state.narrativeContext = ctxBox.value; saveNow(); ctxSay();
        } });
        const ctxClear = ui.button('Clear', { small: true, kind: 'ghost', onClick: () => { ctxBox.value = ''; state.narrativeContext = ''; saveNow(); ctxSay(); } });
        ctxSay();
        // where the lines come from: your themes (and other lines on the topic), or a timeline – a selects sequence or a rough cut
        const from = ui.segmented({ options: [{ value: 'selects', label: BOARD ? 'Your selects' : 'Your themes', title: 'Your themes as chosen by How picky, plus other lines on the topic' }, { value: 'timeline', label: 'A timeline', title: 'Only the interview lines heard in a sequence you choose' }], value: narFrom, onChange: x => { narFrom = x; US.settings.set('story.narrativeFrom', x); renderBuild(); } });
        let seqBox = null;
        if (fromTL) {
          if (!state.narrativeSeq && US.ctx.sequence) state.narrativeSeq = US.ctx.sequence.id;
          const sel = ui.select({ options: [], placeholder: 'Choose a timeline…', onChange: x => { state.narrativeSeq = x; saveNow(); } });
          const fill = seqs => { narSeqs = seqs; if (!seqs.some(q => q.id === state.narrativeSeq)) state.narrativeSeq = (US.ctx.sequence && US.ctx.sequence.id) || ''; sel.setOptions(seqs.map(q => ({ value: q.id, label: q.name + (US.ctx.sequence && q.id === US.ctx.sequence.id ? '  (open)' : '') })), state.narrativeSeq || ''); };
          if (narSeqs) fill(narSeqs);
          US.host.call('listSequences').then(fill).catch(() => {});
          seqBox = h('div', ui.field('Timeline', sel), h('div.field-hint', 'Story reads which interview lines are heard in it – a selects sequence, a string-out of your picks or a rough cut – and makes the story only from those, whatever your themes are. It reads the timeline again each time, so changes to it count.'));
        }
        const go = () => {
          if (!narBrief.trim()) { input.focus(); return; }
          if (fromTL && !state.narrativeSeq) { ui.toast({ type: 'warn', title: 'Choose the timeline first.' }); return; }
          US.actions.run('story.narrative', { brief: narBrief, useAI, seqId: fromTL ? state.narrativeSeq : '' }).then(r => { if (r) renderBuild(); });
        };
        const latest = latestNarrative();
        return h('div.card', { dataset: { section: 'narrative' } }, h('div.card-title', 'Narrative from a brief'),
          h('div.muted', fromTL ? `Describe the video and Story puts a story together from the lines in your timeline – a hook, the build and a payoff – fitted to the length.${BOARD ? ' It lands on the board as a new group, so you can rearrange it before building.' : ''}`
            : BOARD ? 'Describe the video and Story puts a story together from your interviews – a hook, the build and a payoff – fitted to the length. It uses your selects (themes and the board, as chosen by How picky) and other lines on the topic. It lands on the board as a new group, so you can rearrange it before building.'
            : 'Describe the video and Story puts a story together from your interviews – a hook, the build and a payoff – fitted to the length. It uses your themes (as chosen by How picky) and other lines on the topic, from what you chose to work on.'),
          ui.field('Lines from', from), seqBox,
          input, parsed,
          ui.field('Client notes and context', ctxBox, h('span', ctxInfo)), h('div.row', ctxLoad, ctxClear),
          referenceSection(),
          aiOn ? ui.toggle({ label: `Let ${US.ai.label()} shape the story`, hint: 'It chooses the order, tightens lines by a few words and says what each one does. Only the text of your lines is sent.', value: narAI, onChange: x => { narAI = x; US.settings.set('story.narrativeAI', x); renderBuild(); } }) : null,
          useAI ? readsControl('narrative') : !aiOn ? noAINote('A short strong line first, then the most relevant lines and the most heartfelt line last, fitted to the length. Client notes need AI.') : h('div.field-hint', h('b', 'Basic version (no AI): '), 'a short strong line first, then the most relevant lines (mixing voices) and the most heartfelt line last, fitted to the length.'),
          ui.actionButton(latest ? 'Make another narrative' : 'Make the narrative', go, { icon: 'spark' }),
          latest ? narrativeView(latest) : null);
      }
      function narrativeView(col) {
        const nar = col.narrative, L = lookOptions();
        const cards = col.cards.filter(k => k.lineId && !k.hidden && lineById.has(k.lineId));
        const total = cards.reduce((n, k) => { const x = trimOf(k) || lineById.get(k.lineId); return n + x.end - x.start + 2 * L.handles; }, 0);
        const off = total / nar.seconds - 1, acts = cards.length >= 3;
        return h('div.story-narrative', { style: { borderLeftColor: labelHex(columnLabel(col)) } },
          h('div.row', h('b.grow', nar.title), ui.pill(nar.by === 'ai' ? 'AI' : 'basic – no AI', nar.by === 'ai' ? 'var(--accent-hi)' : 'var(--text-2)')),
          nar.logline ? h('div.field-hint', nar.logline) : null,
          h('div.field-hint', `${BOARD ? 'On the board as' : 'Saved as'} “${col.name}”${nar.timeline ? ` · from the lines in “${nar.timeline}”` : ''} · ${US.plural(cards.length, 'line')} · ${US.fmtDur(total)} (asked for ${fmtSecs(nar.seconds)}${Math.abs(off) > 0.1 ? ` – ${Math.round(Math.abs(off) * 100)}% ${off > 0 ? 'over' : 'under'}` : ''})`),
          h('ol.story-beats', cards.map((k, i) => {
            const l = lineById.get(k.lineId), tr = trimOf(k), act = acts ? (i === 0 ? 'Hook' : i === cards.length - 1 ? 'Payoff' : 'Build') : '';
            return h('li.story-beat', h('div.story-beat-main', h('div.story-beat-purpose', act ? h('b', act) : null, act && k.note ? ' – ' : '', k.note || ''), h('div.story-text', `“${tr ? tr.text : l.text}”`),
              h('div.story-meta', `${whoSaid(l)} · ${((tr || l).end - (tr || l).start).toFixed(1)} s${tr ? ' · trimmed' : ''}`)), playButton(l, (tr || l).start));
          })),
          h('div.field-hint', BOARD ? 'Colours, theme names and the strongest-line highlight follow “In the timeline” above. Hook, Build and Payoff go by position, so rearranging the group on the board changes them.' : 'Colours, theme names and the strongest-line highlight follow “In the timeline” above.'),
          altsBox(col),
          orderToggle(),
          h('div.row', BOARD ? ui.button('Rearrange on the board', { icon: 'story', onClick: () => show('wall') }) : null, ui.actionButton('Build this narrative', () => US.actions.run('story.build', { source: 'narrative', narrative: col.id }), { icon: 'film', block: false }),
            ui.button('Paper edit', { title: 'This narrative as a Word document with source timecodes (format as chosen in 5 Share)', onClick: () => US.jobs.run({ title: 'Saving the paper edit', tool: 'story' }, async job => { const x = await exportBoard(job, logFormat, { source: 'narrative', narrative: col.id }); ui.toast({ type: 'ok', title: 'Paper edit saved', text: US.basename(x.file), action: { label: 'Open', fn: () => openFile(x.file) } }); return x; }) })),
          promoBox(col));
      }
      /** Lines that didn't make the story, offered after the payoff – shown here, and built at the end of the sequence if wanted. */
      function altsBox(col) {
        if (!narrativeAlternates(col, 1).length) return null;
        const on = US.settings.get('story.narrativeAlts', true), n = altCount(), shown = narrativeAlternates(col, Infinity);
        const count = ui.select({ options: ALT_COUNTS.map(x => ({ value: x === Infinity ? 'all' : String(x), label: x === Infinity ? `All (${shown.length})` : `${x}` })), value: n === Infinity ? 'all' : String(ALT_COUNTS.includes(n) ? n : 12), onChange: x => { US.settings.set('story.narrativeAltCount', x === 'all' ? 'all' : +x); renderBuild(); } });
        return ui.section(`Alternative selects (${shown.length})`, [
          h('div.field-hint', 'Strong lines that didn’t make the story – to swap in, or to take it another way. They can go at the end of the sequence, after the payoff, each with a marker saying why.'),
          h('div.row', ui.toggle({ label: 'Add them at the end of the sequence', value: on, onChange: x => { US.settings.set('story.narrativeAlts', x); renderBuild(); } }), on ? h('div.row', h('span.field-hint', 'How many'), count) : null),
          h('ol.story-alts', shown.map((a, i) => { const l = lineById.get(a.lineId); return h('li.story-alt' + (on && i < n ? '' : '.dim'), h('div.story-beat-main', a.why ? h('div.story-beat-purpose', a.why) : null, h('div.story-text', `“${l.text}”`), h('div.story-meta', `${whoSaid(l)} · ${(l.end - l.start).toFixed(1)} s`)), playButton(l)); }))
        ], { open: false });
      }
      /* Shots from the project for what each line says (US.ownShots). Kept while the panel is open: narrative id ->
         Map line id -> {q: what is looked for, r: what was found, pick: the moment the editor ticked}. Nothing is ticked by itself. */
      const linesOfStory = col => col.cards.filter(k => k.lineId && !k.hidden && lineById.has(k.lineId)).map(k => trimOf(k) ? Object.assign({}, lineById.get(k.lineId), trimOf(k)) : lineById.get(k.lineId));
      const shotsOf = col => lineShots.get(col.id) || lineShots.set(col.id, new Map()).get(col.id);
      const chosenShots = col => { const S = shotsOf(col); return linesOfStory(col).filter(l => (S.get(l.id) || {}).pick).map(l => ({ lineId: l.id, hit: S.get(l.id).pick })); };
      function shotsBox(col) {
        const O = US.ownShots; if (!O || !O.on()) return null;
        const S = shotsOf(col), lines = linesOfStory(col), box = h('div', { dataset: { story: 'shots' } });
        const interviews = state.transcripts.map(t => t.path).filter(Boolean), start = []; lines.reduce((t, l) => (start.push(t), t + l.end - l.start), 0);
        const lookFor = async (l, job) => { const x = S.get(l.id) || {}; x.q = x.q == null ? O.question(l.text) : x.q; S.set(l.id, x); x.r = await O.look(x.q, { exclude: interviews, limit: 60, job }); };
        // shots chosen for lines less than a minute away aren't offered again
        const usedNear = i => lines.map((l, k) => (k !== i && Math.abs(start[k] - start[i]) < 60 && (S.get(l.id) || {}).pick) || null).filter(Boolean);
        const draw = () => {
          US.clear(box);
          const n = chosenShots(col).length, any = lines.some(l => (S.get(l.id) || {}).r);
          US.append(box, [h('div.row', h('span.field-hint.grow', `${any ? `${US.plural(n, 'shot')} chosen. ` : ''}Or choose shots from your own footage that show what a line says. They go over that line; the bin above covers the rest.`),
            ui.button(any ? 'Look again' : 'Look for shots', { small: true, icon: 'search', onClick: () => US.jobs.run({ title: 'Looking for shots that match the lines', tool: 'story' }, async job => {
              job.set({ who: 'computer', msg: 'Looking in your own footage' });
              let found = 0, bad = 0;
              for (let i = 0; i < lines.length && bad < 2; i++) {
                job.check(); job.progress(i / lines.length, `Line ${i + 1} of ${lines.length}`); await lookFor(lines[i], job);
                const r = S.get(lines[i].id).r; if (O.offer(r.hits).length) found++;
                if (r.state === 'empty') break;   // no clip is ready: the other lines would say the same
                if (r.state === 'late' || r.state === 'failed') bad++;   // the model doesn't answer: not a minute more for every line
              }
              draw(); return { summary: `Shots to choose from for ${found} of ${US.plural(lines.length, 'line')}` };
            }) }))]);
          if (any) lines.forEach((l, i) => {
            const x = S.get(l.id); if (!x || !x.r) return;
            const hits = O.offer(x.r.hits, { exclude: interviews, used: usedNear(i) }), shown = x.pick && !hits.some(y => y.path === x.pick.path && y.start === x.pick.start) ? [x.pick].concat(hits) : hits;
            const state2 = x.r.state === 'found' && !hits.length ? Object.assign({}, x.r, { state: 'nothing' }) : x.r;
            const again = async v => { x.q = String(v || '').trim(); await lookFor(l, null); draw(); };
            box.appendChild(h('div.sel-like', { dataset: { line: l.id } }, h('div.story-text', '“', US.keep(l.text), '”'),
              h('div.row', h('div.grow', ui.input({ value: x.q, placeholder: 'What the shot should show', onEnter: again }))),
              shown.length ? h('div.list', shown.map(hit => O.row(hit, { pick: { on: !!x.pick && x.pick.path === hit.path && x.pick.start === hit.start, set: v => { x.pick = v ? hit : null; draw(); } } }))) : h('div.field-hint', O.sentence(state2))));
          });
        };
        draw(); return box;
      }
      /** "Make it a promo": the same build, then B-roll, captions and a vertical version. */
      function promoBox(col) {
        const P = Object.assign({ broll: '', captions: 'social', vertical: true }, US.settings.get('story.promo', {}));
        const save = () => US.settings.set('story.promo', P);
        const bin = ui.select({ options: [{ value: '', label: 'No B-roll' }], value: P.broll, onChange: x => { P.broll = x; save(); } });
        US.host.call('listBins').then(bins => bin.setOptions([{ value: '', label: 'No B-roll' }].concat(bins.filter(b => !/^JMG Ultra Studio/.test(b.path) && b.path !== '(Project root)').map(b => ({ value: b.id, label: b.path }))), P.broll)).catch(() => {});
        const caps = ui.segmented({ options: [{ value: '', label: 'No captions' }, { value: 'social', label: 'Social' }, { value: 'subtitles', label: 'Subtitles' }], value: P.captions, onChange: x => { P.captions = x; save(); } });
        const vert = ui.toggle({ label: 'A vertical 9:16 version too', hint: 'Auto Reframe, at full size (1080×1920)', value: P.vertical, onChange: x => { P.vertical = x; save(); } });
        return ui.section('Make it a promo', [
          h('div.field-hint', 'Builds this narrative, then covers its jump cuts with your best B-roll, adds captions timed to the words, and makes a vertical version for Reels, TikTok and Shorts. Each step makes a new sequence; nothing is changed in place.'),
          ui.field('B-roll from', bin), shotsBox(col), ui.field('Captions', caps), vert,
          ui.actionButton('Make the promo', () => US.jobs.run({ title: 'Making a promo', tool: 'story' }, job => makePromo(job, col, Object.assign({}, P, { shots: chosenShots(col), broll: bin.get(), captions: caps.get(), vertical: vert.get() }))), { icon: 'film' })
        ], { open: false });
      }
      function coverageView(r) {
        const cov = TL().coverage(r.tl.result.entries, r.sel);
        const timing = r.tl.info.timing || { zero: 0, fps: r.tl.info.fps || 25 };
        const jump = sec => US.host.call('setPlayhead', { seqId: r.tl.info.id, seconds: sec }).catch(e => ui.showError(e));
        if (!cov.length) return ui.note('No transcribed interviews in this sequence yet.', 'warn');
        const tot = cov.reduce((n, c) => n + c.total, 0), sel = cov.reduce((n, c) => n + c.selected, 0);
        return h('div.cov', h('div.card-title', 'Coverage', h('span.right', `${US.fmtDur(sel)} of ${US.fmtDur(tot)} selected (${Math.round(100 * sel / Math.max(1, tot))}%)`)),
          cov.map(c => {
            const span = Math.max(0.01, c.end - c.start);
            const bar = h('div.cov-bar', { title: 'Click to move the playhead there', onclick: e => { const rr = e.currentTarget.getBoundingClientRect(); jump(c.start + span * (e.clientX - rr.left) / rr.width); } },
              c.ranges.map(x => h('span' + (x.selected ? '.on' : ''), { style: { left: (100 * (x.start - c.start) / span) + '%', width: Math.max(0.3, 100 * (x.end - x.start) / span) + '%', background: x.selected && x.label != null ? labelHex(x.label) : null } })));
            const gap = c.gaps[0];
            return h('div.cov-row',
              h('div.row', h('b.grow', c.name), h('span.field-hint', `${US.fmtDur(c.selected)} of ${US.fmtDur(c.total)} · ${Math.round(c.pct * 100)}%`),
                gap ? ui.button(`Biggest gap ${US.fmtDur(gap.end - gap.start)}`, { small: true, kind: 'ghost', title: `Jump to ${EX().tc(timing.zero + gap.start, { fps: timing.fps, drop: timing.drop })}`, onClick: () => jump(gap.start) }) : null),
              bar);
          }));
      }

      /* ---------- Timeline transcript ---------- */
      let tl = null, tlSeq = '', tlTracks = 'auto', tlFormat = US.settings.get('story.exportFormat', 'docx'), lastExport = null;
      let logFormat = US.settings.get('story.logFormat', 'docx'), lastDoc = null;
      /** Interview log and paper edit: documents about the whole project, to share. */
      function documentsCard() {
        const aiOn = US.ai && US.ai.available(), o = Object.assign({ summaries: false, full: false }, US.settings.get('story.log', {}));
        const keep = () => US.settings.set('story.log', o);
        let costText = '';
        if (aiOn) { const p = summaryPlan(); costText = !p.todo.length ? 'Every interview has a summary already.' : `${US.plural(p.todo.length, 'interview')} to summarise · ${p.free ? `no charge with ${p.name}` : `about ${US.ai.fmtUSD(p.usd)} with ${p.name}`}. Only the transcript text is sent; summaries are kept.`; }
        const fmt = ui.segmented({ options: [{ value: 'docx', label: 'Word' }, { value: 'csv', label: 'Spreadsheet' }, { value: 'txt', label: 'Text' }], value: logFormat, onChange: v => { logFormat = v; US.settings.set('story.logFormat', v); } });
        const lastRow = h('div');
        const showLast = () => { US.clear(lastRow); if (lastDoc) lastRow.appendChild(h('div.row', h('span.field-hint.grow', US.basename(lastDoc)), ui.button('Open', { small: true, onClick: () => openFile(lastDoc) }), ui.button(US.fsx.isWin ? 'Show in Explorer' : 'Show in Finder', { small: true, kind: 'ghost', onClick: () => openFile(lastDoc, true) }))); };
        showLast();
        const saved = (x, what) => { lastDoc = x.file; showLast(); ui.toast({ type: 'ok', title: `${what} saved`, text: US.basename(x.file), action: { label: 'Open', fn: () => openFile(x.file) } }); return x; };
        const latest = latestNarrative();
        return ui.card(h('div.card-title', 'Interview log & paper edit'),
          h('div.muted', `Documents to share with a director, producer or client. The interview log has a section for each interview: who speaks and for how long, the themes it feeds, its strongest lines and its moments, with source timecodes. The paper edit is ${BOARD ? 'your board, group by group' : 'your themes in order – or your narrative – line by line'}.`),
          fmt,
          aiOn ? ui.toggle({ label: `A short summary of each interview (${US.ai.label()})`, value: o.summaries, hint: costText, onChange: v => { o.summaries = v; keep(); } }) : null,
          ui.toggle({ label: 'Include the full transcripts', value: o.full, hint: 'Each interview’s transcript, timecoded, on its own pages', onChange: v => { o.full = v; keep(); } }),
          h('div.row', ui.actionButton('Save the interview log', () => US.jobs.run({ title: 'Writing the interview log', tool: 'story' }, async job => saved(await interviewLog(job, { summaries: !!(aiOn && o.summaries), full: o.full, format: logFormat }), 'Interview log')), { icon: 'deliver', block: false }),
            ui.button(BOARD ? 'Paper edit of the board' : 'Paper edit of your themes', { title: 'Each theme in order with its lines (as How picky keeps them), speakers and source timecodes', onClick: () => US.jobs.run({ title: 'Saving the paper edit', tool: 'story' }, async job => saved(await exportBoard(job, logFormat), 'Paper edit')) }),
            latest ? ui.button('Paper edit of the narrative', { title: `“${latest.narrative.title}”, line by line with what each line does`, onClick: () => US.jobs.run({ title: 'Saving the paper edit', tool: 'story' }, async job => saved(await exportBoard(job, logFormat, { source: 'narrative', narrative: latest.id }), 'Paper edit')) }) : null),
          h('div.field-hint', 'Saved in Documents › JMG Ultra Studio › Transcripts.'),
          lastRow);
      }
      function renderTimeline() {
        const el = US.clear(panes.timeline);
        el.appendChild(stepHead('timeline'));
        el.appendChild(documentsCard());
        const seqSel = ui.select({ options: [], placeholder: 'Choose a sequence…', onChange: v => { tlSeq = v; tl = null; renderTimeline(); } });
        US.host.call('listSequences').then(seqs => { const act = US.ctx.sequence && US.ctx.sequence.id; if (!tlSeq) tlSeq = act || (seqs[0] && seqs[0].id) || ''; seqSel.setOptions(seqs.map(q => ({ value: q.id, label: q.name + (q.id === act ? '  (open)' : '') })), tlSeq); }).catch(() => {});
        el.appendChild(ui.card(h('div.card-title', 'Transcript of a timeline'),
          h('div.muted', `Who says what in a sequence, in timeline order – from ${RES ? 'the transcripts' : 'Premiere’s transcripts'} of the clips you used, trimmed at every cut. Name the speakers once and export it.`),
          ui.field('Sequence', seqSel),
          ui.actionButton(tl ? 'Make it again' : 'Make transcript', () => US.jobs.run({ title: 'Making the timeline transcript', tool: 'story' }, async job => { tl = await timelineTranscript(job, { seqId: tlSeq || (US.ctx.sequence && US.ctx.sequence.id), tracks: tlTracks }); renderTimeline(); return { summary: `${US.plural(tl.result.entries.length, 'line')} · ${US.plural(tl.result.speakers.length, 'voice')}` }; }), { icon: 'story' })));
        if (!tl) return;
        const r = tl.result, c = tl.collected;
        if (r.missing.length) {
          const names = r.missing.map(m => m.name);
          el.appendChild(h('div.note.warn', US.icon('warn', 15), h('div',
            h('div', h('b', `${US.plural(names.length, 'clip')} in this sequence ${names.length === 1 ? 'has' : 'have'} no transcript yet: `), names.slice(0, 8).join(', ') + (names.length > 8 ? ` …and ${names.length - 8} more` : '') + '.'),
            h('div', RES ? 'Press the button to have Resolve transcribe them. If they’re music or sound effects, ignore this.' : 'Select them in the Project panel › right-click › Transcribe (or Window › Text › Transcript › Transcribe). To do it automatically, turn on “Auto-transcribe” in Premiere’s Import settings. If they’re music or sound effects, ignore this.'),
            h('div.row', { style: { marginTop: '6px' } }, ui.button(RES ? 'Read them from Resolve' : 'Read Premiere’s transcripts', { small: true, icon: 'refresh', onClick: async () => { const ids = r.missing.map(m => m.itemId).filter(Boolean), ok = RES && ids.length ? await US.jobs.run({ title: 'Transcribing with Resolve', tool: 'story' }, job => readPremiereTranscripts(job, { ids })) : await US.actions.run('story.read', {}); if (ok) { tl = await timelineTranscript(null, { seqId: tl.info.id, tracks: tlTracks, info: tl.info }); show('timeline'); } } })))));
        }
        const staleKeys = new Set(r.entries.filter(e => e.exact === false).map(e => e.clipKey));
        const stale = state.transcripts.filter(t => staleKeys.has(t.key) && t.source === 'premiere');
        if (stale.length) el.appendChild(ui.note(`${US.plural(stale.length, 'transcript')} ${stale.length === 1 ? 'was' : 'were'} read before Story kept Premiere’s word timings, so cuts there are trimmed by estimate. Press “Read Premiere’s transcripts” on the Transcripts tab once to trim at the exact word.`));
        const skipped = [c.nested.length ? `${US.plural(c.nested.length, 'nested sequence')} (${c.nested.join(', ')}) – open them and make their own transcript` : '', c.disabled ? `${US.plural(c.disabled, 'disabled clip')}` : '', c.muted.length ? `muted tracks ${c.muted.join(', ')}` : ''].filter(Boolean);
        if (skipped.length) el.appendChild(h('div.field-hint', 'Left out: ' + skipped.join(' · ') + '.'));
        const chosen = new Set(tlTracks === 'auto' ? c.audioTracks.filter(t => !t.muted && t.transcribed).map(t => t.index) : tlTracks);
        el.appendChild(ui.section('Audio tracks', [h('div.field-hint', 'Normally only tracks with transcribed clips are used, so music beds and effects stay out.'),
          ...c.audioTracks.map(t => ui.toggle({ label: `${t.name}${t.muted ? ' (muted)' : ''}`, hint: `${US.plural(t.clips, 'clip')} · ${t.transcribed} with transcripts`, value: chosen.has(t.index), onChange: async on => { const set = new Set(chosen); on ? set.add(t.index) : set.delete(t.index); tlTracks = Array.from(set).sort(); tl = await timelineTranscript(null, { seqId: tl.info.id, tracks: tlTracks, info: tl.info }); renderTimeline(); } }))], { open: false }));
        if (!r.entries.length) { el.appendChild(ui.empty({ icon: 'story', title: 'No transcribed speech in this sequence', text: 'Transcribe the clips you used (see above), then make the transcript again.' })); return; }
        // who is who
        const display = namesFor(tl), folks = TL().people(r.speakers, display);
        const colourOf = name => SPEAKER_COLORS[Math.max(0, folks.findIndex(p => p.name.toLowerCase() === String(name).toLowerCase())) % SPEAKER_COLORS.length];
        const listEl = h('div.story-tl-list'), peopleEl = h('div.field-hint');
        const redraw = () => { const d = namesFor(tl); const f = TL().people(r.speakers, d); peopleEl.textContent = `${US.plural(f.length, 'person', 'people')}: ` + f.map(p => `${p.name} (${US.fmtDur(p.talk)})`).join(', '); drawLines(d); };
        const aiOn = !!(US.ai && US.ai.available()), aiNames = state.speakerAI || {}, aiCount = r.speakers.filter(sp => aiNames[sp.key]).length;
        const nameAI = again => US.jobs.run({ title: 'Naming the speakers', tool: 'story', who: 'AI' }, async job => { const x = await nameSpeakersAI(job, tl, { again }); renderTimeline(); return x; });
        const aiRow = aiOn ? h('div', { style: { margin: '6px 0 10px' } },
          h('div.row', ui.button(aiCount ? 'Name the rest with AI' : 'Name the speakers with AI', { small: true, icon: 'spark', onClick: () => nameAI(false) }),
            aiCount ? ui.button('Ask again', { small: true, kind: 'ghost', title: 'Name every voice again', onClick: () => nameAI(true) }) : null),
          aiCount ? ui.toggle({ label: 'Use the AI’s names', value: US.settings.get('story.tlAINames', true) !== false, hint: 'A name you type always wins. “(not sure)” marks a guess.', onChange: v => { US.settings.set('story.tlAINames', !!v); renderTimeline(); } }) : null,
          h('div.field-hint', `${US.ai.label()} reads only text – each interview’s opening, a sample of each voice’s lines${state.wiki ? ' and the story wiki’s people' : ''} – and names each voice from what’s said (introductions, people addressed by name). A guess is marked “(not sure)”.${state.wiki ? '' : ' Make the Story wiki first for better names.'}`)) : null;
        el.appendChild(ui.card(h('div.card-title', 'Who is who', h('span.right', US.plural(r.speakers.length, 'voice'))),
          h('div.muted', `${RES ? 'Resolve' : 'Premiere'} tells voices apart within each clip. Type a name for each – the same name in two rows means the same person.`),
          aiRow,
          ...r.speakers.map(sp => {
            const input = ui.input({ value: (state.whoIsWho || {})[sp.key] || '', placeholder: display.get(sp.key), onInput: US.debounce(v => { state.whoIsWho[sp.key] = v.trim(); save(); redraw(); }, 350) });
            const a = aiNames[sp.key];
            return h('div.story-who', h('span.swatch', { style: { background: colourOf(display.get(sp.key)) } }),
              h('div.story-who-main', h('div.row', h('div.grow', input), h('span.field-hint', US.fmtDur(sp.talk))),
                h('div.story-meta', `${sp.clipName}${TL().GENERIC.test(sp.label || '') ? (sp.label ? ' · ' + sp.label : '') : ' · named “' + sp.label + '” in ' + (RES ? 'Resolve' : 'Premiere')}`),
                a ? h('div.story-meta', a.name ? `AI: ${a.name}${a.sure ? '' : ' (not sure)'}${a.why ? ' – ' + a.why : ''}` : `AI: couldn’t tell${a.why ? ' – ' + a.why : ''}`) : null,
                sp.sample ? h('div.story-who-sample', `“${sp.sample.text}”`) : null),
              sp.sample ? h('button.icon-btn', { title: 'Hear this voice', onclick: async () => { try { await US.host.cue(sp.sample.itemId, Math.max(0, sp.sample.srcIn - 0.2), { play: true }); } catch (e) { ui.showError(e); } } }, US.icon('play', 15)) : null);
          }), peopleEl));
        // export
        const fmt = ui.segmented({ options: [{ value: 'docx', label: 'Word' }, { value: 'txt', label: 'Text' }, { value: 'srt', label: 'Subtitles' }, { value: 'csv', label: 'Spreadsheet' }], value: tlFormat, onChange: v => { tlFormat = v; US.settings.set('story.exportFormat', v); } });
        const lastRow = h('div');
        const showLast = () => { US.clear(lastRow); if (lastExport) lastRow.appendChild(h('div.row', h('span.field-hint.grow', US.basename(lastExport)), ui.button('Open', { small: true, onClick: () => openFile(lastExport) }), ui.button(US.fsx.isWin ? 'Show in Explorer' : 'Show in Finder', { small: true, kind: 'ghost', onClick: () => openFile(lastExport, true) }))); };
        showLast();
        const lo = tlLabelOpts();
        el.appendChild(ui.card(h('div.card-title', 'Export'), fmt,
          ui.toggle({ label: 'Number the interviews and mark where each starts and ends', value: lo.interviews, hint: 'Each label says which interview it is (“Ruth Cohen · Interview 2”), with a line where each interview begins and ends', onChange: v => { US.settings.set('story.tlInterviews', !!v); redraw(); } }),
          ui.toggle({ label: 'Clip names on the labels', value: lo.clips, hint: 'The clip each line comes from, after the name', onChange: v => { US.settings.set('story.tlClips', !!v); redraw(); } }),
          h('div.field-hint', 'Word: title, speaker key and timecoded paragraphs · Text · Subtitles (.srt) with names · Spreadsheet (.csv) with source clips and timecodes. Saved in Documents › JMG Ultra Studio › Transcripts.'),
          ui.actionButton('Export transcript', () => US.jobs.run({ title: 'Exporting the transcript', tool: 'story' }, async job => { const x = await exportTimeline(job, tl, tlFormat); lastExport = x.file; showLast(); ui.toast({ type: 'ok', title: 'Transcript saved', text: US.basename(x.file), action: { label: 'Open', fn: () => openFile(x.file) } }); return x; }), { icon: 'deliver' }),
          lastRow));
        // captions
        const capStyle = ui.segmented({ options: Object.entries(CAP().STYLES).map(([k, x]) => ({ value: k, label: x.label, title: x.desc })), value: US.settings.get('story.capStyle', 'subtitles'), onChange: v => { US.settings.set('story.capStyle', v); capHint.textContent = CAP().STYLES[v].desc; } });
        const capHint = h('div.field-hint', CAP().STYLES[capStyle.get()].desc);
        const capNames = ui.toggle({ label: 'Speaker names', value: US.settings.get('story.capNames', false), hint: 'When the person speaking changes', onChange: v => US.settings.set('story.capNames', v) });
        const capUpper = ui.toggle({ label: 'Capitals', value: US.settings.get('story.capUpper', false), onChange: v => US.settings.set('story.capUpper', v) });
        const capOpts = add => ({ style: capStyle.get(), names: capNames.get(), upper: capUpper.get(), add });
        el.appendChild(ui.card(h('div.card-title', 'Captions'),
          h('div.muted', `Premiere captions from this transcript, timed to each word. They go on a caption track of “${tl.info.name}”, where you can style them (Window › Essential Graphics) and fix any word.`),
          capStyle, capHint, h('div.grid2', capNames, capUpper),
          h('div.row', h('div.grow', ui.actionButton('Add captions to the sequence', () => US.jobs.run({ title: 'Adding captions', tool: 'story' }, job => makeCaptions(job, tl, capOpts(true))), { icon: 'story' })),
            ui.button('Save .srt only', { onClick: () => US.jobs.run({ title: 'Saving captions', tool: 'story' }, async job => { const x = await makeCaptions(job, tl, capOpts(false)); lastExport = x.file; showLast(); return x; }) }))));
        // the transcript
        el.appendChild(h('div.card-title', 'Transcript', h('span.right', `${tl.info.name}`)));
        el.appendChild(listEl);
        function drawLines(d) {
          US.clear(listEl);
          const timing = tl.info.timing || { zero: 0, fps: tl.info.fps || 25 };
          const paras = tlParagraphs(tl, d);
          for (const p of paras.slice(0, 600)) listEl.appendChild(p.mark ? h('div.story-tl-mark.' + p.mark, h('span.story-tl-tc', EX().tc(timing.zero + p.at, { fps: timing.fps, drop: timing.drop })), h('b', TL().markText(p))) : h('div.story-tl-row', { title: 'Click to move the playhead here', onclick: () => US.host.call('setPlayhead', { seqId: tl.info.id, seconds: p.start }).catch(e => ui.showError(e)) },
            h('span.story-tl-tc', EX().tc(timing.zero + p.start, { fps: timing.fps, drop: timing.drop })),
            h('div.story-tl-body', h('span.story-tl-name', { style: { color: colourOf(p.name) } }, p.name), ' ', p.text)));
          if (paras.length > 600) listEl.appendChild(h('div.field-hint', `…${paras.length - 600} more paragraphs in the export.`));
        }
        redraw();
      }

      US.bus.on('context', () => { const was = statePath; loadState(); if (was !== statePath) render(); });
      US.bus.on('story-replaced', () => render());
      return { el: v.el, onShow(opts) {
        if (opts && opts.tab) tab = opts.tab;
        if (opts && opts.section) pendingSection = opts.section;
        if (opts && (opts.section === 'best' || opts.best)) { bestMode = true; momentsMode = moreMode = questionsMode = false; }
        else if (opts && (opts.section === 'moments' || opts.moments)) { momentsMode = true; moreMode = questionsMode = bestMode = false; if (opts.type) momentType = opts.type; }
        else if (opts && opts.questions) { questionsMode = true; momentsMode = moreMode = bestMode = false; }
        else if (opts && opts.tab === 'search') momentsMode = questionsMode = bestMode = false;
        if (opts && (opts.more || (opts.query != null && opts.tab === 'search'))) findsOf = state;   // what was asked for wins over the last search
        if (opts && opts.more) { moreMode = true; moreTopic = lastQuery = opts.more.topic; moreResults = opts.more.results; moreInfo = opts.more.info || ''; targetTheme = targetColumn = null; }
        else if (opts && opts.query != null && opts.tab === 'search') { moreMode = false; lastQuery = opts.query; results = searchLines(lastQuery, scopeLines(), { limit: 200, minQuality: strongOnly ? 0.6 : 0 }); }
        if (opts && (opts.more || (opts.query != null && opts.tab === 'search'))) rememberFind();
        show(tab);
      } };
    }
  });

  /* ================= wall helpers (shared with actions) ================= */
  function fillWallFromThemes(perTheme = US.settings.get('story.wallPerTheme', 30)) {
    ensureColours();
    state.wall.loose = [];
    state.wall.columns = state.themes.filter(t => t.name !== 'Other').map(t => ({ id: US.uid('c'), name: t.name, themeId: t.id, label: t.label, cards: effectiveLines(t).slice(0, perTheme).map(id => ({ lineId: id })) }));
    saveNow();
  }
  function addToWall(ids, name) {
    let col = state.wall.columns.find(c => c.name === name);
    if (!col) { col = { id: US.uid('c'), name, cards: [] }; state.wall.columns.push(col); ensureColours(); }
    const have = new Set(state.wall.columns.flatMap(c => c.cards.map(k => k.lineId)));
    ids.filter(id => !have.has(id)).forEach(id => col.cards.push({ lineId: id }));
    saveNow();
  }
  function pruneWall() {
    const keep = k => k.idea != null || lineById.has(k.lineId);
    for (const c of state.wall.columns) c.cards = c.cards.filter(keep);
    if (state.wall.loose) state.wall.loose = state.wall.loose.filter(l => keep(l.card));
    state.themes.forEach(t => { t.lineIds = t.lineIds.filter(id => lineById.has(id)); });
  }
  function syncWallNames() { for (const c of state.wall.columns) { const t = state.themes.find(x => x.id === c.themeId); if (t) c.name = t.name; } }
  /** A trimmed card's words and times (narratives tighten lines by whole words), or null. */
  function trimOf(k) { const l = k.trim && lineById.get(k.lineId); return l ? US.storyNarrative.trimmed(l, k.trim.dropStart, k.trim.dropEnd) : null; }
  /** Themes as build groups, in the order of the Themes list (the lines How picky keeps; themes switched off left out). */
  function themeGroups() {
    const off = new Set(state.buildOff || []);
    return state.themes.filter(t => t.name !== 'Other' && !off.has(t.id)).map(t => ({ name: t.name, label: t.label, lineIds: effectiveLines(t), pinned: new Set(), ideas: [], trims: {} })).filter(g => g.lineIds.length);
  }
  function wallGroups(cols = state.wall.columns) {
    return cols.map(c => {
      const ideas = [];
      c.cards.forEach((k, i) => { if (k.idea == null) return; const next = c.cards.slice(i + 1).find(x => x.lineId && !x.hidden); ideas.push({ text: k.idea, before: next ? next.lineId : null }); });
      const trims = {}; for (const k of c.cards) { const tr = k.lineId && !k.hidden ? trimOf(k) : null; if (tr) trims[k.lineId] = tr; }
      return { name: c.name, label: columnLabel(c), lineIds: c.cards.filter(k => k.lineId && !k.hidden).map(k => k.lineId), pinned: new Set(c.cards.filter(k => k.pinned && k.lineId).map(k => k.lineId)), ideas, trims };
    }).filter(g => g.lineIds.length || g.ideas.length);
  }

  /* ================= actions (also used by the Assistant) ================= */
  const openStory = (tab, extra) => { US.tools.open('story', Object.assign({ tab }, extra)); };
  function needLines() {
    loadState();
    if (!US.ctx.project) throw new US.UserError('NO_PROJECT');
    if (!allLines().length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no transcripts in Story yet.', action: RES ? 'Open Story › 1 Interviews and transcribe your interviews with Resolve (or import files) first.' : 'Open Story › 1 Interviews and read Premiere’s transcripts (or import files) first.' });
  }

  US.actions.register({
    id: 'story.read', tool: 'story', title: RES ? 'Read transcripts from Resolve' : 'Read Premiere’s transcripts', changes: false,
    describe: RES ? 'Reads the transcripts Resolve has of the clips, multicam clips or timelines selected in the Media Pool into Story (transcribing only the ones without).' : 'Saves the project and reads every transcript Premiere has made for its clips into Story.',
    examples: ['read the transcripts', 'load Premiere’s transcripts'],
    match: t => (/\b(read|load|import|get|pull)\b.*\btranscripts?\b/i.test(t) ? {} : null),
    run: async (p, job) => { const r = await readPremiereTranscripts(job); openStory('transcripts'); return r; }
  });
  US.actions.register({
    id: 'story.search', tool: 'story', title: 'Search the interviews', changes: false,
    describe: 'Finds the best interview lines about a topic (by word, related words and near-misses).',
    params: { query: { type: 'string', default: '', desc: 'What the lines should be about, e.g. "volunteering" or a quoted phrase' } },
    examples: ['lines about volunteering', 'find where they talk about faith', 'soundbites about family'],
    match(t) {
      const m = /\b(lines?|soundbites?|sound bites?|bites?|quotes?|moments?)\s+(about|on|where|when|mentioning)\b(.+)$/i.exec(t) || /\b(?:find|search|show)\b.*\b(?:where|when)\b.*\b(?:talks?|talking|says?|said|speaks?|mentions?)\s+(?:about\s+)?(.+)$/i.exec(t) || /\bsearch (?:the )?(?:interviews?|transcripts?) for (.+)$/i.exec(t);
      if (!m) return null;
      const q = (m[3] || m[1] || '').replace(/^\s*(about|on)\s+/i, '').trim();
      return q ? { query: q, _score: 2 } : null;
    },
    run: async (p, job) => {
      await ready(); needLines();
      const r = searchLines(p.query, await linesInScope(job), { limit: 200 });
      openStory('search', { query: p.query });
      return { summary: r.length ? `${US.plural(r.length, 'line')} about “${p.query}” – best: “${r[0].line.text.slice(0, 60)}…”` : `Nothing found for “${p.query}”` };
    }
  });
  US.actions.register({
    id: 'story.themes', tool: 'story', title: 'Find themes in the interviews', changes: false,
    describe: 'Groups the interview lines (the ones chosen in What to work on) into themes, best lines first – the editor’s own themes and the others in one pass. Themes you added yourself are kept.',
    params: { useAI: { type: 'boolean', default: false, desc: 'Use the AI (only line text is sent) instead of the built-in grouping' }, own: { type: 'string', default: '', desc: 'The editor’s own themes, comma separated (empty = the ones already typed in Story)' } },
    examples: ['find the themes', 'group the interviews by topic'],
    match: t => (/\b(themes?|topics?)\b/i.test(t) && /\b(find|group|sort|show|what|make|get|work out)\b/i.test(t) && !/\bbins?\b/i.test(t) && !/\b(add|new|own|called)\b/i.test(t) ? { useAI: !!(US.ai && US.ai.available()) } : null),
    run: async (p, job) => {
      await ready(); needLines();
      const own = p.own ? splitThemes(ownThemeNames().concat(splitThemes(p.own)).join('\n')) : ownThemeNames();
      const { yours, found, lines } = await findAllThemes(job, { useAI: p.useAI, own });
      openStory('themes');
      const parts = found.requests > 1 ? ` (read in ${found.requests - 1} parts and merged)` : '';
      const missing = found.missing && found.missing.length ? ` · ${SAI().missingNote(found.missing)}` : '';
      const named = found.filter(t => t.name !== 'Other');
      const mine = yours.length ? `Yours: ${yours.map(t => `${t.name} (${t.lineIds.length})`).join(', ')} · ` : '';
      return { summary: `${mine}${US.plural(named.length, 'theme')} found: ${named.slice(0, 4).map(t => t.name).join(', ')}${named.length > 4 ? '…' : ''} · from ${US.plural(lines.length, 'line')}${parts}${missing}` };
    }
  });
  US.actions.register({
    id: 'story.addTheme', tool: 'story', title: 'Add your own theme', changes: false,
    describe: 'Makes a theme from a word or phrase you give (e.g. "gratitude", "first day in Israel"), finds the lines about it best first, and adds it as a wall column.',
    params: { theme: { type: 'string', default: '', desc: 'The theme, in a word or a short phrase' }, useAI: { type: 'boolean', default: false, desc: 'Let the AI choose the lines (only line text is sent)' } },
    examples: ['add a theme called gratitude', 'make a theme about first day in Israel'],
    match(t) {
      const m = /\b(?:add|make|create|new)\b.*?\btheme\b\s*(?:called|named|about|for|on|:)?\s*["“]?(.+?)["”]?\s*$/i.exec(t);
      if (!m || !m[1].trim() || /^(s|from|by)\b/i.test(m[1])) return null;
      return { theme: m[1].trim(), useAI: !!(US.ai && US.ai.available()), _score: 2.5 };
    },
    run: async (p, job) => {
      await ready(); needLines();
      const th = await addCustomTheme(job, p.theme, { useAI: p.useAI });
      openStory('themes');
      return { theme: th, summary: th.lineIds.length ? `“${th.name}”: ${US.plural(th.lineIds.length, 'line')}, best first` : `“${th.name}” added – no lines found yet; tick lines in Find and press “Add to theme…”, or try other words` };
    }
  });
  US.actions.register({
    id: 'story.findMore', tool: 'story', title: 'Find more on a topic', changes: false,
    describe: 'Finds interview lines on a topic that aren’t selected yet (not in a theme), and optionally not already used in the open sequence.',
    params: { topic: { type: 'string', default: '', desc: 'What the lines should touch on' }, notInCut: { type: 'boolean', default: false, desc: 'Also leave out lines already used in the open sequence' } },
    examples: ['find anything else about community', 'find more about faith that’s not already in my cut'],
    match(t) {
      const m = /\b(?:find|look for|search for|get|show)\b.*?\b(?:more|anything(?:\s+else)?|everything|other|additional|extra)\b.*?\b(?:about|on|touch(?:es|ing)? on|related to|to do with|regarding)\s+(.+)$/i.exec(t);
      if (!m) return null;
      const notInCut = /\bnot\b.*\b(?:already\s+)?(?:in|used in)\s+(?:my|the)\s+(?:cut|edit|sequence|timeline)\b/i.test(t);
      const topic = m[1].replace(/\s*,?\s*(?:that|which|that's|that’s)?\s*(?:is|are|isn't|isn’t|aren't)?\s*(?:not\s+)?(?:already\s+)?(?:in|used in)\s+(?:my|the)\s+(?:cut|edit|sequence|timeline).*$/i, '').replace(/^(?:the|a)\s+/i, '').trim();
      return topic ? { topic, notInCut, _score: 2.6 } : null;
    },
    run: async (p, job) => {
      await ready(); needLines();
      const exclude = selectedIds(); let inCut = 0;
      if (p.notInCut) { const seq = US.ctx.sequence; if (!seq) throw new US.UserError('NO_SEQUENCE', { action: 'Open your cut in the Timeline, then try again.' }); (await usedInSequence(job, seq.id)).forEach(id => { if (!exclude.has(id)) inCut++; exclude.add(id); }); }
      const r = await findMore(job, p.topic, { useAI: !!(US.ai && US.ai.available() && US.settings.get('story.moreAI', true)), exclude });
      const info = `Leaving out ${US.plural(selectedIds().size, 'line')} already in themes${BOARD ? ' or on the board' : ''}${p.notInCut ? ` and ${US.plural(inCut, 'more line')} already in your cut` : ''}.`;
      openStory('search', { more: { topic: p.topic, results: r, info } });
      return { results: r, summary: r.length ? `${US.plural(r.length, 'new line')} about “${p.topic}” that you haven’t selected yet` : `Nothing new about “${p.topic}” – it’s all selected already` };
    }
  });
  US.actions.register({
    id: 'story.bins', tool: 'story', title: 'Sort selects into bins by theme', changes: true,
    describe: 'Makes a bin per theme with the best lines as subclips (best first, in the theme’s colour), optionally a sequence per theme.',
    params: { perTheme: { type: 'number', default: 0, desc: 'Most lines per theme (0 = as chosen by How picky)' }, sequences: { type: 'boolean', default: false, desc: 'Also make a sequence per theme' } },
    examples: ['sort the selects into bins by theme', 'make a bin for each theme'],
    match: t => (/\bbins?\b/i.test(t) && /\b(themes?|topics?)\b/i.test(t) ? { perTheme: 0, sequences: /\bsequences?\b/i.test(t) } : null),
    run: async (p, job) => {
      await ready(); needLines();
      if (!state.themes.length) { job.set({ msg: 'Finding themes first' }); state.themes = T.themesOffline(allLines(), { max: 10 }); ensureColours(); saveNow(); }
      return sortIntoBins(job, { themes: state.themes.filter(t => t.name !== 'Other'), perTheme: p.perTheme, sequences: p.sequences });
    }
  });
  US.actions.register({
    id: 'story.build', tool: 'story', title: 'Build a sequence from your themes', changes: true,
    describe: 'Lays the interview lines into a new sequence in order: every theme in turn (as chosen by How picky), picked search lines, one theme, or a narrative. Uses the colour, highlight and theme-name options set in Story.',
    params: { source: { type: 'enum', options: ['themes', 'picked', 'theme', 'narrative', 'wall'], default: 'themes', desc: 'Where the lines come from: every theme in order (themes), the picked lines, one theme, or the newest narrative made from a brief' }, theme: { type: 'string', default: '', desc: 'Theme name when source is "theme"' }, narrative: { type: 'string', default: '', desc: 'Board group id of the narrative when source is "narrative" (empty = the newest)' }, name: { type: 'string', default: '', desc: 'Name for the new sequence' }, seconds: { type: 'number', default: -1, desc: 'Target length in seconds (±10%): weaker lines are left out to fit; 0 = every line; -1 = the Length set in Story › Build' } },
    examples: ['build a sequence from the themes', 'make a stringout of the family theme', 'build the narrative', 'build a 3 minute cut from the themes'],
    match(t) {
      if (/\b(build|make|lay out|assemble)\b.*\b(the|this|that|my)\s+narrative\b/i.test(t)) return { source: 'narrative', _score: 2.9 };
      if (!/\b(build|make|create|assemble|lay out|string ?out)\b/i.test(t) || !/\b(sequence|stringout|string-out|rough ?cut|cut|timeline|edit)\b/i.test(t) || !/\b(wall|story|interviews?|themes?|picked|selected lines|stringout|string-out)\b/i.test(t)) return null;
      const th = /([\w&'-]+(?:\s+[\w&'-]+)?)\s+theme\b/i.exec(t) || /\btheme\s+(?:called\s+)?["“]?([\w &'-]+)/i.exec(t);
      const thName = th ? th[1].trim().replace(/^(the|a|an|of|from)\s+/i, '') : '';
      if (thName && !/^(a|the|each|every|per|by)$/i.test(thName)) return { source: 'theme', theme: thName, _score: 2 };
      const len = /(\d+(?:\.\d+)?)[\s-]*(minutes?|mins?|seconds?|secs?)\b/i.exec(t), fit = len ? { seconds: Math.round(+len[1] * (/^m/i.test(len[2]) ? 60 : 1)) } : {};
      if (/\bpicked|selected lines|ticked\b/i.test(t)) return Object.assign({ source: 'picked', _score: 2 }, fit);
      return Object.assign({ source: 'themes', _score: 1.5 }, fit);
    },
    run: async (p, job) => {
      await ready(); needLines();
      let groups, name = p.name;
      if (p.source === 'narrative') return buildNarrative(job, latestNarrative(p.narrative), { name });
      if (p.source === 'picked') { groups = [{ name: '', label: null, lineIds: (state.picked || []).filter(id => lineById.has(id)) }]; name = name || 'Story – picked lines'; }
      else if (p.source === 'theme') {
        const q = String(p.theme || '').toLowerCase();
        const th = state.themes.find(t => t.name.toLowerCase() === q) || state.themes.find(t => t.name.toLowerCase().includes(q) || q.includes(t.name.toLowerCase().split(/\W/)[0]));
        if (!th) throw new US.UserError('NOTHING_FOUND', { title: `There’s no theme called “${p.theme}”.`, action: 'Find themes first, or check the name in Story › 2 Themes.' });
        groups = [{ name: th.name, label: th.label, lineIds: effectiveLines(th) }]; name = name || `Story – ${th.name}`;
      } else if (p.source === 'wall' && BOARD) {
        if (!state.wall.columns.length) throw new US.UserError('NOTHING_FOUND', { title: 'The board is empty.', action: 'Open Story › Board and arrange your themes on it first.' });
        ensureColours();
        groups = wallGroups();
        name = name || US.settings.get('story.seqName', 'Story – rough cut');
      } else {
        ensureColours();
        groups = themeGroups();
        if (!groups.length) throw new US.UserError('NOTHING_FOUND', { title: state.themes.length ? 'None of your themes has lines at this How picky setting.' : 'There are no themes yet.', action: state.themes.length ? 'Choose a less picky setting, or switch more themes on.' : 'Find themes first (Story › 2 Themes).' });
        name = name || US.settings.get('story.seqName', 'Story – rough cut');
      }
      const target = +p.seconds > 0 ? +p.seconds : +p.seconds === 0 ? 0 : parseLength(US.settings.get('story.buildTarget', ''));
      return buildSequence(job, { name, groups, look: lookOptions(), target });
    }
  });

  US.actions.register({
    id: 'story.reference', tool: 'story', title: 'Use a timeline as a reference cut', changes: false,
    describe: 'Reads the shape of a finished edit – its beats and how long each runs – so the next narrative follows the same structure with your interviews. Only its transcript text goes to the AI.',
    params: { seqId: { type: 'string', default: '', desc: 'The reference timeline (empty = the open one)' } },
    examples: ['use this timeline as a reference', 'cut it like my last video', 'same structure as this edit'],
    match: t => (/\b(as (?:a|the) reference|reference (?:cut|edit|video|timeline))\b|\bsame (?:structure|shape|pacing) as\b|\b(?:cut|edit|make) it like (?:my|the|this|our) (?:last|previous|other)\b/i.test(t) ? { _score: 2.5 } : null),
    run: async (p, job) => {
      const seqId = p.seqId || (US.ctx.sequence && US.ctx.sequence.id) || '';
      if (!seqId) throw new US.UserError('NO_SEQUENCE');
      const r = await readReference(job, { seqId, useAI: !!(US.ai && US.ai.available()) });
      openStory('build', { section: 'narrative' });
      return { summary: `${r.summary} · the next narrative follows it` };
    }
  });

  US.actions.register({
    id: 'story.narrative', tool: 'story', title: 'Make a narrative from a brief', changes: false,
    describe: 'Turns a brief like “a 60-second video about how the community looks after each other” into a story told by the interviews – hook, build, payoff – fitted to the length (15 s to 10 min), from your selects and other lines on the topic. It is saved in Story › Build; build it with story.build source "narrative".',
    params: { brief: { type: 'string', default: '', desc: 'The brief in the user’s words, including the length and topic' }, useAI: { type: 'boolean', default: false, desc: 'Let the AI shape the story (only line text is sent); otherwise the basic version' },
      seqId: { type: 'string', default: '', desc: 'Make it only from the lines heard in this sequence (a selects timeline or rough cut) instead of the themes; empty = your themes and other lines on the topic' } },
    examples: ['make a 60 second video about community', 'cut a 2 minute story about faith and family', 'create a 30s promo about the youth club'],
    match(t) {
      if (/\b(beats?|music|songs?|tracks?|bins?|silences?|captions?|subtitles?|transcripts?|safe ?zones?|vertical|social versions?|wall|board|picked|themes?|paper[- ]?edit)\b/i.test(t)) return null; // other tools' jobs
      const verb = /\b(make|create|cut|build|edit|put together|assemble|give me|do)\b/i.test(t);
      const dur = /(\b\d{1,2}:\d{2}\b|\b(\d+(\.\d+)?|a|one|two|three|four|five|ten|fifteen|twenty|thirty|forty|fifty|sixty|ninety)[\s-]*(seconds?|secs?|s|minutes?|mins?)\b|\bhalf a minute\b)/i.test(t);
      const about = /\b(about|on|showing|around)\s+\w/i.test(t);
      const noun = /\b(video|film|piece|edit|story|promo|montage|narrative|reel|teaser|trailer|short)\b/i.test(t) || (dur && /\bcut\b/i.test(t) && about);
      if (!verb || !(noun && (dur || about)) && !/\bnarrative\b/i.test(t)) return null;
      return { brief: t, useAI: !!(US.ai && US.ai.available() && US.settings.get('story.narrativeAI', true)), _score: 2.8 };
    },
    run: async (p, job) => {
      await ready(); needLines();
      const r = await makeNarrative(job, { brief: p.brief, useAI: p.useAI, seqId: p.seqId || '' });
      openStory('build', { section: 'narrative' });
      return r;
    }
  });
  US.actions.register({
    id: 'story.ask', tool: 'story', title: 'Ask your interviews', changes: false,
    describe: 'Ask anything about what the interviews say – find, list, compare or summarise, or pull a selection of clips (every story about a person or place, where people disagree, a 45-second opening on a topic, who mentions something and what they say). The AI reads the transcripts and answers in words and groups of clips that the editor checks before anything is built. Use this for any request about the content of the interviews that the other actions don’t cover.',
    params: { request: { type: 'string', default: '', desc: 'What to look for or ask, in the editor’s own words' } },
    examples: ['every story about Grandma, in the order it happened', 'where do the interviewees disagree?', 'a 45-second opening about why they came', 'which stories about family haven’t I used yet?'],
    run: async (p, job) => { await ready(); needLines(); return askInterviews(job, { request: p.request }); }
  });
  US.actions.register({
    id: 'story.moments', tool: 'story', title: 'Find moments: bloopers, funny, off camera, poignant', changes: false,
    describe: 'Finds bloopers (restarts, stumbles, crew chatter, swearing), funny moments (laughter, in the words or heard in the sound), off-camera voices (a second voice, the interviewer reacting) and poignant moments (emotional words, long pauses) in the interviews.',
    params: { type: { type: 'enum', options: ['all', 'funny', 'blooper', 'off-camera', 'poignant'], default: 'all', desc: 'Which kind to show' }, useAI: { type: 'boolean', default: false, desc: 'Let the AI check each moment (only the text around it is sent)' } },
    examples: ['find the bloopers', 'show me the funny moments', 'any off-camera voices?', 'find poignant moments'],
    match(t) {
      const type = /\b(bloopers?|out-?takes?|mistakes|flubs?|gaffes?|restarts?|false starts?|stumbles?)\b/i.test(t) ? 'blooper' : /\b(funny|funniest|laugh(s|ter|ing)?|jokes?|humou?r)\b/i.test(t) ? 'funny' : /\boff[- ]?camera\b|\binterviewer (reacts?|interjects?)\b|\bsecond voice\b/i.test(t) ? 'off-camera' : /\b(poignant|moving|emotional|touching|tearful|heartfelt)\b/i.test(t) ? 'poignant' : null;
      const moments = /\bmoments?\b/i.test(t);
      if (!type && !moments) return null;
      if (/\b(lines?|soundbites?|sound bites?|quotes?|bites?)\s+(about|on|where|when|mentioning)\b/i.test(t)) return null; // a search
      if (!type && /\bmoments?\s+(about|on|where|when|mentioning)\b/i.test(t)) return null; // that's a search
      if (type === 'poignant' && !moments && !/\b(find|show|any|where)\b/i.test(t)) return null;
      return { type: type || 'all', useAI: !!(US.ai && US.ai.available() && US.settings.get('story.momentsAI', true)), _score: 2.7 };
    },
    run: async (p, job) => {
      await ready(); needLines();
      const r = await findMoments(job, { useAI: p.useAI });
      openStory('search', { section: 'moments', moments: true, type: p.type || 'all' });
      const kept = pickMoments(r.moments, { type: p.type || 'all' });
      if (p.type && p.type !== 'all') r.summary = `${US.plural(kept.length, MO().TYPES[p.type].name.toLowerCase() + ' moment')} at your How picky setting · ${r.summary}`;
      return r;
    }
  });
  US.actions.register({
    id: 'story.best', tool: 'story', title: 'Find the best lines for a highlight video', changes: false,
    describe: 'Finds the most impactful, quotable lines in the interviews – for a simple highlight video of an event, no themes needed. Judged on the words, and on how each line is said only when Gemini has listened to it (Listen to delivery, Cloud); the result says which.',
    params: { count: { type: 'number', default: 20, desc: 'How many lines' }, useAI: { type: 'boolean', default: false, desc: 'Let the AI choose from the strongest candidates (only the text is sent)' } },
    examples: ['find the best lines', 'the most impactful soundbites', 'best quotes for a highlight video', 'strongest lines from the event'],
    match(t) {
      if (!/\b(best|strongest|most impactful|top|punchiest|most powerful)\b/i.test(t) || !/\b(lines?|soundbites?|sound bites?|quotes?|bites?)\b/i.test(t)) return null;
      if (/\b(about|on|where|when|mentioning)\b/i.test(t)) return null;   // a search on a topic
      const n = t.match(/\b(\d{1,2})\b/);
      return { count: n ? Math.max(5, Math.min(60, +n[1])) : 20, useAI: !!(US.ai && US.ai.available() && (US.settings.get('story.best', {}).useAI !== false)), _score: 2.6 };
    },
    run: async (p, job) => {
      await ready(); needLines();
      const o = Object.assign({ maxLen: 30, per: 0 }, US.settings.get('story.best', {}));
      const r = await US.storyBest.find(job, { useAI: !!p.useAI, count: +p.count || 20, maxLen: o.maxLen, per: o.per });
      state.best = r; saveNow();
      openStory('search', { section: 'best', best: true });
      return r;
    }
  });
  US.actions.register({
    id: 'story.interviewLog', tool: 'story', title: 'Write the interview log', changes: false,
    describe: 'Saves a document with a section per interview: who speaks and for how long, the themes it feeds, its strongest lines and moments with source timecodes – optionally a short AI summary of each interview and the full transcripts.',
    params: { summaries: { type: 'boolean', default: false, desc: 'Add a short AI summary of each interview' }, full: { type: 'boolean', default: false, desc: 'Include every interview’s full transcript' }, format: { type: 'enum', options: ['docx', 'csv', 'txt'], default: 'docx', desc: 'File type: docx (Word), csv (spreadsheet) or txt' } },
    examples: ['write an interview log', 'summarise each interview', 'all the interview transcripts as one Word document'],
    match(t) {
      const media = /\b(video|film|reel|promo|cut|edit|sequence|timeline|seconds?|minutes?|secs?|mins?)\b/i;   // that's a narrative or a timeline transcript
      const sum = /\bsummar(y|ies|i[sz]e)\b/i.test(t) && /\b(each|every|all( of)?( the| my)?|the|my) interviews?\b/i.test(t) && !media.test(t);
      const log = /\binterviews? ?log\b|\blog (the|all|my|each|every) interviews?\b|\blogging (doc|document|sheet)\b/i.test(t);
      const book = (/\b(all|every) (of )?(the |my )?(interviews?|interview transcripts|transcripts)\b.*\b(word|document|docx|print|one file)\b/i.test(t) && !media.test(t)) || /\btranscript book\b/i.test(t);
      if (!sum && !log && !book) return null;
      const format = /\b(csv|spreadsheet|excel|sheet)\b/i.test(t) ? 'csv' : /\b(txt|plain text|text file)\b/i.test(t) ? 'txt' : 'docx';
      return { summaries: sum, full: book || /\bfull transcripts?\b/i.test(t), format, _score: 3 };
    },
    run: async (p, job) => {
      if (!US.ctx.project) throw new US.UserError('NO_PROJECT');
      openStory('timeline');
      const ai = US.ai && US.ai.available();
      const x = await interviewLog(job, { summaries: !!(p.summaries && ai), full: p.full, format: p.format });
      if (p.summaries && !ai) x.summary += ' (no summaries: no AI is set up – Settings › AI)';
      US.ui.toast({ type: 'ok', title: 'Interview log saved', text: US.basename(x.file), action: { label: 'Open', fn: () => openFile(x.file) } });
      return x;
    }
  });
  US.actions.register({
    id: 'story.paperEdit', tool: 'story', title: 'Save a paper edit', changes: false,
    describe: 'Saves a paper edit – every theme in order (or the newest narrative), with its lines, speakers and source timecodes – as a Word document, spreadsheet or text file to share.',
    params: { format: { type: 'enum', options: ['docx', 'csv', 'txt'], default: 'docx', desc: 'File type: docx (Word), csv (spreadsheet) or txt' }, source: { type: 'enum', options: ['themes', 'narrative'], default: 'themes', desc: 'The themes in order, or the newest narrative' } },
    examples: ['save a paper edit of the themes', 'export the narrative to Word', 'make a paper edit I can send to the director'],
    match(t) {
      const paper = /\bpaper[- ]?edit\b/i.test(t), other = /\b(sequence|promo|video|timeline|build)\b/i.test(t);
      const asDoc = /\b(board|wall|themes|narrative)\b/i.test(t) && /\b(word|docx|document|print(out)?|csv|spreadsheet|excel)\b/i.test(t);
      const saveBoard = /\b(export|save|share|send|print)( out)? (the |my |this |our )?(story )?(board|wall|themes|narrative)\b/i.test(t);
      if (!paper && ((!asDoc && !saveBoard) || other)) return null;
      if (paper && /\b(match|find)\b/i.test(t)) return null;   // matching a paper edit to the interviews: From a script
      const format = /\b(csv|spreadsheet|excel|sheet)\b/i.test(t) ? 'csv' : /\b(txt|plain text|text file)\b/i.test(t) ? 'txt' : 'docx';
      return { format, source: /\bnarrative\b/i.test(t) ? 'narrative' : 'themes', _score: 2.5 };
    },
    run: async (p, job) => {
      if (!US.ctx.project) throw new US.UserError('NO_PROJECT');
      openStory('timeline');
      const x = await exportBoard(job, p.format, { source: p.source === 'narrative' ? 'narrative' : BOARD ? 'board' : 'themes' });
      US.ui.toast({ type: 'ok', title: 'Paper edit saved', text: US.basename(x.file), action: { label: 'Open', fn: () => openFile(x.file) } });
      return x;
    }
  });
  US.actions.register({
    id: 'story.timelineTranscript', tool: 'story', title: 'Transcript of a timeline', changes: false,
    describe: 'Writes who says what in a sequence (the open one unless named), from Premiere’s transcripts of the clips used, and saves it as Word, text, subtitles or a spreadsheet.',
    params: { format: { type: 'enum', options: ['docx', 'txt', 'srt', 'csv'], default: 'docx', desc: 'File type: docx (Word), txt, srt (subtitles) or csv (spreadsheet)' }, sequence: { type: 'string', default: '', desc: 'Sequence name (leave empty for the open one)' } },
    examples: ['transcript of this timeline', 'export the transcript as a Word document', 'who says what in this cut'],
    match(t) {
      const tlWords = /\b(timeline|sequence|cut|edit)\b/i.test(t);
      if (!(/\btranscripts?\b/i.test(t) && (tlWords || /\b(export|save|word|docx|document|srt|subtitles?|csv|spreadsheet)\b/i.test(t))) && !/\bwho says what\b/i.test(t)) return null;
      if (/\b(read|load|import|pull)\b/i.test(t) && !tlWords) return null;
      const format = /\b(srt|subtitles?|captions?)\b/i.test(t) ? 'srt' : /\b(csv|spreadsheet|excel|sheet)\b/i.test(t) ? 'csv' : /\b(txt|plain text|text file)\b/i.test(t) ? 'txt' : 'docx';
      return { format, _score: 2.5 };
    },
    run: async (p, job) => {
      await ready(); loadState();
      if (!US.ctx.project) throw new US.UserError('NO_PROJECT');
      let seqId = US.ctx.sequence && US.ctx.sequence.id;
      if (p.sequence) { const q = (await US.host.call('listSequences')).find(x => x.name.toLowerCase() === p.sequence.toLowerCase()) || (await US.host.call('listSequences')).find(x => x.name.toLowerCase().includes(p.sequence.toLowerCase())); if (!q) throw new US.UserError('NOT_FOUND', { title: `There’s no sequence called “${p.sequence}”.`, action: 'Check the name, or open the sequence and try again.' }); seqId = q.id; }
      if (!seqId) throw new US.UserError('NO_SEQUENCE');
      const tl = await timelineTranscript(job, { seqId });
      openStory('timeline');
      const x = await exportTimeline(job, tl, p.format);
      US.ui.toast({ type: 'ok', title: 'Transcript saved', text: US.basename(x.file), action: { label: 'Open', fn: () => openFile(x.file) } });
      if (tl.result.missing.length) x.summary += ` (${US.plural(tl.result.missing.length, 'clip')} had no transcript)`;
      return x;
    }
  });

  US.actions.register({
    id: 'story.captions', tool: 'story', title: 'Add captions to a sequence', changes: true,
    describe: 'Adds Premiere captions to the open sequence from its interview transcripts, timed to each word: subtitles (two lines), social (a few words at a time) or one word at a time.',
    params: { style: { type: 'enum', options: ['subtitles', 'social', 'words'], default: 'subtitles', desc: 'subtitles, social or words' }, names: { type: 'boolean', default: false, desc: 'Speaker names when the speaker changes' }, upper: { type: 'boolean', default: false, desc: 'Capitals' } },
    examples: ['add captions', 'social captions for reels', 'one word at a time captions in capitals'],
    match(t) {
      if (!/\b(captions?|subtitles?|subs)\b/i.test(t) || /\btranscripts?\b/i.test(t)) return null;
      return { style: /one word|word by word|single word/i.test(t) ? 'words' : /social|reels?|tiktok|shorts|instagram|few words/i.test(t) ? 'social' : 'subtitles', names: /\b(names?|speakers?)\b/i.test(t), upper: /\b(capitals?|caps|upper ?case)\b/i.test(t), _score: 2.5 };
    },
    run: async (p, job) => {
      await ready(); loadState();
      const seqId = US.ctx.sequence && US.ctx.sequence.id;
      if (!seqId) throw new US.UserError('NO_SEQUENCE');
      const tl = await timelineTranscript(job, { seqId });
      const x = await makeCaptions(job, tl, { style: p.style, names: p.names, upper: p.upper, add: true });
      if (tl.result.missing.length) x.summary += ` (${US.plural(tl.result.missing.length, 'clip')} had no transcript)`;
      return x;
    }
  });

  US.actions.register({
    id: 'story.beats', tool: 'story', title: 'Make a beat map of the interviews', changes: false,
    describe: 'Scores every passage of the interviews on emotion, humour, information, conflict and surprise (the ones chosen in Story › Build › Beat map) and shows them as a heat map, to pick beats onto a board and build. Only text is sent to the AI.',
    params: { brief: { type: 'string', default: '', desc: 'What the film is about (optional)' } },
    examples: ['make a beat map', 'show me the most emotional moments in the interviews', 'where are the funniest parts'],
    match: t => (/\b(beat ?map|heat ?map|most (emotional|moving|funny|surprising)|funniest parts|strongest moments)\b/i.test(t) ? { _score: 2.4 } : null),
    run: async (p, job) => { const r = await scoreBeats(job, { crit: US.settings.get('story.heatCrit', ['emotion', 'humour', 'information']), brief: p.brief }); openStory('build', { section: 'beats' }); return r; }
  });

  US.actions.register({
    id: 'story.script', tool: 'story', title: 'Build from a script', changes: true,
    describe: 'Finds each line of a script or paper edit in the interviews (word for word, or the closest; with AI, by meaning from the closest lines – text only) and builds it in the script’s order, each clip cut to its words.',
    params: { text: { type: 'string', default: '', desc: 'The script (empty = the one already in Story › Build › From a script)' }, build: { type: 'boolean', default: true, desc: 'Build the sequence too' } },
    examples: ['build from my script', 'match this paper edit to the interviews', 'find these soundbites from the script'],
    match: t => (/\b(script|paper edit)\b/i.test(t) && /\b(build|match|find|cut|assemble|from)\b/i.test(t) && !/\b(read|export|save|write)\b.*\bpaper edit\b/i.test(t) && !/\btake/i.test(t) ? { _score: 2.4 } : null),
    run: async (p, job) => {
      loadState();
      const text = p.text || (state.script && state.script.text) || US.projectSettings.get('story.scriptDraft', '');
      if (!String(text).trim()) { openStory('build', { section: 'script' }); throw new US.UserError('BAD_INPUT', { title: 'Paste the script first.', action: 'In Story › 4 Build › From a script – one soundbite per line.' }); }
      const r = await matchScript(job, { text, useAI: !!(US.ai && US.ai.available() && US.settings.get('story.scriptAI', true)) });
      if (!p.build) { openStory('build', { section: 'script' }); return r; }
      const b = await buildScript(job);
      return Object.assign({}, b, { summary: `${r.summary} · ${b.summary || 'built'}` });
    }
  });

  US.actions.register({
    id: 'story.clips', tool: 'story', title: 'Find clips for social', changes: false,
    describe: 'Finds short clips that stand on their own in the interviews (or the lines heard in a timeline, e.g. a podcast episode) – each with a hook, title, scores and why it works. Only line text is sent to the AI. Build them in Story › Build › Clips for social (each its own sequence, with a vertical version and captions).',
    params: { source: { type: 'enum', options: ['interviews', 'timeline'], default: 'interviews', desc: 'From the interviews in scope, or a timeline' }, seqId: { type: 'string', default: '', desc: 'The timeline when source is timeline (empty = the open one)' }, length: { type: 'enum', options: ['short', 'standard', 'long'], default: 'standard', desc: '15–30, 30–60 or 60–90 seconds' }, count: { type: 'number', default: 8, desc: 'How many clips' }, brief: { type: 'string', default: '', desc: 'What the clips are for' } },
    examples: ['find clips for TikTok', 'find 5 short clips from this podcast episode', 'find social clips about family'],
    match: t => (/\b(clips?|shorts|reels?|tiktoks?)\b/i.test(t) && /\b(find|social|tiktok|reels?|shorts|instagram|linkedin|viral)\b/i.test(t) && !/\bsub-?clips?\b/i.test(t) && !/\b(safe[- ]?zones?|guides?|letterbox|overlays?)\b/i.test(t) ? Object.assign({ _score: 2.3 }, /podcast|episode|this (sequence|timeline|cut)/i.test(t) ? { source: 'timeline' } : {}, /\bshort\b/i.test(t) ? { length: 'short' } : {}) : null),
    run: async (p, job) => {
      const L = { short: [15, 30], standard: [30, 60], long: [60, 90] }[p.length] || [30, 60];
      const seqId = p.source === 'timeline' ? (p.seqId || (US.ctx.sequence && US.ctx.sequence.id) || '') : '';
      if (p.source === 'timeline' && !seqId) throw new US.UserError('NO_SEQUENCE');
      const r = await findClips(job, { source: p.source, seqId, count: Math.max(1, Math.min(30, +p.count || 8)), min: L[0], max: L[1], brief: p.brief });
      openStory('build', { section: 'clips' });
      return r;
    }
  });

  US.actions.register({
    id: 'story.promo', tool: 'story', title: 'Make a promo from the latest narrative', changes: true,
    describe: 'Builds the latest narrative cut, then (optionally) covers its jump cuts with B-roll from a bin, adds captions and makes a vertical 9:16 version.',
    params: { bin: { type: 'string', default: '', desc: 'B-roll bin name (empty = no B-roll)' }, captions: { type: 'enum', options: ['', 'social', 'subtitles'], default: 'social', desc: 'Caption style' }, vertical: { type: 'boolean', default: true, desc: 'Also a 9:16 version' } },
    examples: ['make a promo from the narrative with captions and a vertical version', 'turn the narrative into a promo with b-roll from the B-roll bin'],
    match(t) {
      if (!/\bpromo\b/i.test(t)) return null;
      const m = /b-?roll (?:from|in) (?:the )?[“"']?([^“"',.]+?)[”"']?(?: bin)?(?:[,.]|$| and | with )/i.exec(t);
      return { bin: m ? m[1].trim() : '', captions: /no captions|without captions/i.test(t) ? '' : /subtitles/i.test(t) ? 'subtitles' : 'social', vertical: !/no vertical|without (a )?vertical|horizontal only/i.test(t), _score: 2.5 };
    },
    run: async (p, job) => {
      await ready(); loadState();
      const col = latestNarrative();
      if (!col) throw new US.UserError('NOTHING_FOUND', { title: 'There’s no narrative yet.', action: 'Make one first, e.g. “a 30-second video about volunteering”, then ask for the promo.' });
      let broll = '';
      if (p.bin) { const b = (await US.host.call('listBins')).find(x => x.path.toLowerCase().includes(p.bin.toLowerCase())); if (!b) throw new US.UserError('NOT_FOUND', { title: `There’s no bin called “${p.bin}”.`, action: 'Check the name of your B-roll bin.' }); broll = b.id; }
      return makePromo(job, col, { broll, captions: p.captions, vertical: p.vertical });
    }
  });

  // for Home, tests and the Assistant
  const SECTIONS = { transcripts: { tab: 'transcripts' }, scope: { tab: 'transcripts', section: 'scope' }, find: { tab: 'search' }, search: { tab: 'search' }, themes: { tab: 'themes' }, board: BOARD ? { tab: 'wall' } : { tab: 'build', section: 'build' }, wall: BOARD ? { tab: 'wall' } : { tab: 'build', section: 'build' }, share: { tab: 'timeline' }, build: { tab: 'build', section: 'build' }, narrative: { tab: 'build', section: 'narrative' }, highlights: { tab: 'build', section: 'highlights' }, timeline: { tab: 'timeline' }, export: { tab: 'timeline' }, moments: { tab: 'search', section: 'moments' }, best: { tab: 'search', section: 'best' }, script: { tab: 'build', section: 'script' } };
  US.story = {
    sequenceRange, setMulticamScope,
    /** for other tabs (Word cloud): play a line, who said it, which interview, and the lines to work on */
    readReference, matchScript, buildScript, cueLine: (l, at) => cueLine(l, at), dragLines: (e, lines, o) => dragLines(e, lines, o), placeAtPlayhead: (lines, o) => placeAtPlayhead(lines, o), openInSource: l => openInSource(l), lineOf: id => lineById.get(id), interviewOf: id => clipOfLine.get(id), speakerName: s => speakerName(s), isInterviewer: l => isInterviewer(l), linesInScope: job => linesInScope(job), newThemeFrom: (name, ids) => newThemeFrom(name, ids),
    scoreBeats, boardGroups, findClips, buildClips, finishSocial, applyBites, biteRules, fitToLength, parseLength, groupsLength, glossary: () => (loadState(), state.glossary || []),
    /** Open Story at a section: transcripts, find, themes, board, narrative, timeline, moments, highlights */
    open(section) { US.tools.open('story', Object.assign({}, SECTIONS[section] || { tab: 'transcripts' })); },
    SECTIONS,
    loadState: () => loadState(), state: () => state, addTranscript: (...a) => { const t = addTranscript(...a); reindex(); saveNow(); return t; },
    /** what the copy that travels is named after: the .prproj in Premiere; in Resolve, a name in the media's folder */
    sharedProjectPath: () => (RES ? (resRef && resRef.shared) || '' : (US.ctx.project && US.ctx.project.path) || ''),
    buildSequence, sortIntoBins, readPremiereTranscripts, premiereTranscriptsViaMcp, mcpHasTranscript, mcpTranscriptDoc, transcribeResolve, chooseResolveClips, readResolveTranscripts, sameRecordings, importFiles, syncStatus: () => (session ? session.status() : RES && resRef && statePath === resRef.local && state && resRef.reason ? { where: 'local', reason: resRef.reason } : null), flushShared: () => flushShared(), fillWallFromThemes: n => fillWallFromThemes(n), resolveItems, reindex: () => reindex(), save: saveNow,
    // pure pieces (unit-tested)
    nextColour, ensureColours: () => ensureColours(), setColour, columnLabel, moveColumn, moveCard, moveCardToColumn, strongestFirst, isStrong, planBuild, sectionsFrom, lookOptions,
    themeMatches, themeMatchesAI, findAllThemes, ownThemeNames: () => ownThemeNames(), splitThemes, scopeOf: () => scopeOf(), scopeLines: () => scopeLines(), refreshScope: job => refreshScope(job),
    /** The stretches of an interview's recording the chosen sequence uses ([[from, to]…] in source seconds; [] = not in it), or null when Story isn't working on a sequence. */
    scopeParts: key => { const s = scopeOf(); return s.kind === 'sequence' ? ((s.parts || {})[key] || []) : null; }, scopeLabel: () => scopeLabel(), setScope, inOutOf, addCustomTheme, addLinesToTheme, removeLineFromTheme, wallGroups, LABEL_TO_MARKER, THEME_PALETTE,
    timelineTranscript, transcriptLookup, exportTimeline, exportBoard, interviewLog, summarise, openFile, summaryPlan, summarySig, namesFor, nameSpeakersAI, speakerRequests, tlParagraphs, refreshCustomTheme: (...a) => refreshCustomTheme(...a),
    PICKY_LEVELS, pickyFor, passLevel, pickLines, effectiveLines, describePicky, relevanceOf, findMore, selectedIds, newThemeFrom, usedInSequence,
    selectionMap, highlightStringOut, removeHighlights, guessStringOut, narrativeAlternates: (...a) => narrativeAlternates(...a),
    narrativePool, makeNarrative, narrativeColumn, narrativeGroups, buildNarrative, makePromo, latestNarrative: id => latestNarrative(id), trimOf,
    readsFor, setReads, readsPlan, rankCandidates,
    findMoments, momentsPlan, heardState: () => heardState(), pickMoments, addMomentsToBoard, momentsTheme, buildMoments, themeGroups, BOARD, markMoments, removeMomentMarkers,
    askInterviews, askCut, askLeaveOut, askSpans, askGroups, buildAsk, markAsk, removeAskMarkers, askThemes, askText, askCard: (...a) => askCard(...a), asks: () => (loadState(), state.asks || []),
    findAnswers, buildAnswers, answerSpans, scopeTranscripts: (...a) => scopeTranscripts(...a), contextInfo: () => contextInfo(), contextLine: () => contextLine(),
    /** for Pro View (22-story-lines.js): Find’s own search, placing and its options */
    search: (q, o) => searchLines(q, scopeLines(), Object.assign({ limit: 200 }, o)), placeAtEnd: (lines, o) => placeAtEnd(lines, o),
    placeOpts: () => placeOpts(), placeOptionsSection: () => placeOptionsSection(), questionLabel, orderToggle: (...a) => orderToggle(...a),
    /** tests only: use a state object without a project */
    _useState(s) { session = null; clearTimeout(sharedTimer); sharedTimer = null; state = Object.assign(emptyState(), s); statePath = ''; reindex(); ensureColours(); return state; }
  };
})();
