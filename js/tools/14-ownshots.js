/* JMG Ultra Studio – shots from the editor's own project, for the B-roll finder (“From your own footage”) and for Story's
   B-roll (a shot that shows what a line is about). Finding is US.find's (a small model on this computer): nothing is
   sent anywhere, nothing is asked unless that model is chosen, and nothing is ever placed by itself. */
(function () {
  'use strict';
  const US = window.US;

  /* =================== pure pieces (unit-tested) =================== */
  // words that show nothing: small words, how people talk, what they think and feel, time and amounts
  const EMPTY = new Set(('a an the and or but nor so if then than that this these those there here it its i me my mine we us our ours you your yours he him his she her hers they them their theirs who whom whose which what when where why how ' +
    'is am are was were be been being do does did doing done have has had having can could shall should will would may might must not no yes yeah yep nope ok okay oh ah um uh er erm hmm well right ' +
    'of in on at to for from by with without about into onto out up down off over under after before between through during again once because while until as like just only also too very really quite rather pretty actually basically literally honestly obviously probably maybe perhaps even still already yet ever never always often sometimes usually almost ' +
    'all any both each every few more most less least other others another some such same own one two three four five six seven eight nine ten hundred thousand million first second last next many much lot lots bit kind sort thing things something anything everything nothing stuff way ways part side sides someone anyone everyone somebody everybody nobody people person ' +
    'say says said saying tell tells told telling talk talks talked talking speak spoke ask asked mean means meant know knows knew known think thinks thought thinking believe believed feel feels felt feeling feelings want wants wanted need needs needed try tries tried trying hope hoped wish wished guess suppose supposed remember remembered forget forgot forgotten understand understood realise realised realize realized learn learned learnt decide decided wonder wondered seem seems seemed ' +
    'get gets got getting gotten go goes went gone going come comes came coming take takes took taken taking make makes made making put puts let lets keep keeps kept give gives gave given giving use used using become became start started starting begin began stop stopped end ended happen happened happens change changed changes work worked works bring brought find found call called show showed leave left stay stayed live lived carry carried turn turned set ' +
    'look looks looked looking see sees saw seen hear heard love loved loves like liked enjoy enjoyed hate hated care cared matter mattered matters ' +
    'good bad great better best worse worst nice lovely wonderful amazing incredible beautiful important hard easy difficult real true sure different special whole big little small huge long short old new young early late happy sad proud scared afraid lucky grateful funny strange ' +
    'time times day days week weeks month months year years hour hours minute minutes today yesterday tomorrow now then ago moment moments life lives world story stories idea ideas reason reasons point fact question questions answer problem problems experience chance choice future past memory memories dream dreams success business company project plan plans truth sense example ' +
    'let\'s i\'m i\'ve i\'d i\'ll you\'re you\'ve you\'d you\'ll we\'re we\'ve we\'d we\'ll they\'re they\'ve they\'d they\'ll he\'s he\'d he\'ll she\'s she\'d she\'ll it\'s it\'d it\'ll that\'s there\'s here\'s what\'s who\'s don\'t doesn\'t didn\'t isn\'t aren\'t wasn\'t weren\'t can\'t couldn\'t won\'t wouldn\'t shouldn\'t haven\'t hasn\'t hadn\'t ain\'t gonna wanna gotta').split(' '));
  // these too: said a lot in interviews, and never seen
  for (const w of 'education equality values integrity respect teamwork leadership responsibility identity confidence purpose community awareness health strategy impact decision support patience trust belief faith hope freedom justice culture tradition history society opportunity opportunities challenge challenges journey passion energy strength relationship relationships programme program process system situation issue issues difference result results quality value skills knowledge information yourself myself himself herself themselves ourselves itself whatever everyone\'s wrong hardest easiest strong stronger angry numb crazy extraordinary important terrible enormous honest completely support none'.split(' ')) EMPTY.add(w);
  const MOST = 18;   // words asked with; a longer line is cut to its part with the most to see in it
  /** The words in a text that could be seen in a picture, each once. */
  function concrete(text) {
    const out = [];
    for (const w of String(text || '').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'-]*/gu) || []) {
      const k = w.toLowerCase().replace(/'s$/, '');
      if (k.length < 3 || EMPTY.has(k) || EMPTY.has(w.toLowerCase()) || /^\d/.test(k) || (/ly$/.test(k) && k.length > 5) || out.includes(k)) continue;
      out.push(k);
    }
    return out;
  }
  /**
   * What to look for to cover a line – no AI: the line as it was said, without “um” and notes in brackets; a long one cut
   * to the clauses next to each other with the most to see in them. '' when nothing in it can be pictured (“And that
   * changed everything for me”): then nothing is looked for. The words are left in their sentence on purpose: with only
   * the concrete ones the model found the right photo for 31 of 38 lines, in their sentence for 33 (see NEAR).
   * A line mostly in another alphabet goes as it is, up to MOST words: there is no list of small words for it.
   */
  function question(text) {
    const s = String(text || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[’‘`]/g, "'").replace(/\b(um+|uh+|erm*|hmm+|you know|i mean)\b,?/gi, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').replace(/^[\s,.;:–—-]+/, '').trim();
    const words = t => t.split(' ').filter(Boolean), letters = s.match(/\p{L}/gu) || [], latin = letters.filter(c => /[A-Za-zÀ-ɏ]/.test(c)).length;
    if (!letters.length) return '';
    if (latin < letters.length / 2) return words(s.replace(/[^\p{L}\p{M}\p{N}' -]+/gu, ' ')).slice(0, MOST).join(' ');
    if (!concrete(s).length) return '';
    if (words(s).length <= MOST) return s;
    // clauses; one that is too long by itself is cut into MOST words
    const parts = [].concat(...s.split(/(?<=[.?!;:…,])\s+|\s+(?=(?:and|but|so|because|then)\s)/i).map(c => { const w = words(c), out = []; for (let i = 0; i < w.length; i += MOST) out.push(w.slice(i, i + MOST).join(' ')); return out; }));
    let best = null;
    for (let i = 0; i < parts.length; i++) for (let j = i, t = ''; j < parts.length; j++) {
      t = t ? t + ' ' + parts[j] : parts[j]; const n = words(t).length; if (n > MOST) break;
      const seen = concrete(t).length, score = seen - n * 0.05;   // of two that show as much, the shorter
      if (seen && (!best || score > best.score)) best = { t, score };
    }
    return best ? best.t.replace(/^(and|but|so|because|then)\s+/i, '').replace(/[,;:–—-]+$/, '') : '';
  }

  /* How far under the best match another shot may be and still be offered. Measured 22 Dec 2026 with EmbeddingGemma 2 and
     US.find's own limit (0.70) on 98 made-up interview lines and 40 photos: of 38 lines with a fitting photo 33 got one,
     5 got nothing; of 60 with none (40 about something else, 20 only thoughts) none was given a photo. Of the photos
     offered 8 of 46 didn't fit; within 0.04 of the best, 3 of 41. With the 22 test clips in as well: 33, 5, and 1 of 60
     (a line about a stage and a crowd, on clips with those words in the picture). Not hours of real footage: expect more there. */
  const NEAR = 0.04;
  const PAD = 5;        // seconds around a shot already used that count as the same shot
  /**
   * Which found moments to offer for a line: pictures only, not from the interviews themselves (exclude: paths), not what
   * is used nearby ([{path, start, end}]), nothing much less alike than the best. The rest keep their order.
   */
  function offer(hits, { exclude = [], used = [], limit = 3 } = {}) {
    const no = new Set(exclude.map(p => US.pathKey(p)));
    const left = hits.filter(h => h.kind === 'looks' && !no.has(US.pathKey(h.path)) && !used.some(u => US.pathKey(u.path) === US.pathKey(h.path) && h.start < u.end + PAD && h.end > u.start - PAD));
    const best = Math.max(0, ...left.map(h => h.alike || 0));
    return left.filter(h => (h.alike || 0) >= best - NEAR).slice(0, limit);
  }
  /** The stretch of a found moment to use, `len` seconds long: its middle, a little wider when the moment is shorter, inside the clip. -> {in, out} */
  function piece(hit, len) {
    const dur = hit.dur > 0 ? hit.dur : Math.max(hit.end, hit.start + len), n = Math.min(len, dur), mid = (hit.start + hit.end) / 2;
    const a = US.clamp(mid - n / 2, 0, Math.max(0, dur - n));
    return { in: Math.round(a * 1000) / 1000, out: Math.round((a + n) * 1000) / 1000 };
  }
  /** Where a chosen shot sits over its line on the timeline: just after the line starts, at most four seconds, never past its end. -> {at, len} */
  function over(start, end) {
    const d = end - start; if (!(d > 0)) return null;
    const lead = d >= 3 ? 0.8 : 0;
    return { at: start + lead, len: Math.min(4, d - lead) };
  }
  /** How it went, in a sentence. r: as look() gives. */
  function sentence(r) {
    const ready = r.of ? `${r.ready} of ${US.plural(r.of, 'clip')} ready` : '';
    if (r.state === 'found') return ready;
    if (r.state === 'nothing') return `Nothing close in your own footage (${ready}).`;
    if (r.state === 'empty') return r.of ? `None of your ${US.plural(r.of, 'clip')} is ready to be found yet: that is worked out in quiet moments, or in Overnight prep.` : 'There’s no footage in this project yet.';
    if (r.state === 'late') return 'The model that finds shots is still starting. Look again in a moment.';
    if (r.state === 'blank') return 'Nothing in this line can be pictured. Type what the shot should show.';
    if (r.state === 'off') return 'Finding shots isn’t switched on for this project.';
    return 'Your own footage couldn’t be searched just now.';
  }

  /* =================== the project's clips, and looking =================== */
  const NOT_VIDEO = /\.(wav|mp3|aac|m4a|aif|aiff|flac|ogg|png|jpe?g|tiff?|bmp|gif|webp|heic|psd|ai|svg|srt|prproj|aep|mogrt)$/i;
  const on = () => !!(US.find && US.find.on());
  const project = () => (US.ctx && US.ctx.project && (US.ctx.project.path || US.ctx.project.name)) || '';
  let listed = null;
  /** The project's video clips, one per file: [{id, path, name}]. Asked of the editor at most once a minute. */
  function clips() {
    const p = project(); if (!p) return Promise.resolve([]);
    if (listed && listed.p === p && Date.now() - listed.at < 60000) return listed.list;
    const mine = { p, at: Date.now() };
    mine.list = US.host.call('storyClips', {}).then(all => {
      const by = new Map();
      for (const c of all || []) { if (!c.path || NOT_VIDEO.test(c.path) || /^JMG Ultra Studio\b/.test(c.bin || '')) continue; const k = US.pathKey(c.path), had = by.get(k); if (!had || (had.sub && !c.sub)) by.set(k, c); }
      return Array.from(by.values());
    });
    mine.list.catch(() => { if (listed === mine) listed = null; });
    listed = mine; return mine.list;
  }
  /**
   * Moments in the project's own footage for some words. -> {state: US.find.search's, or 'blank' | 'failed', hits: [its
   * hits, each with the clip's id], ready, of: clips}. Never throws, except when stopped.
   */
  async function look(query, { exclude = [], limit = 20, waitMs = 60000, job = null } = {}) {
    const out = { state: 'off', hits: [], ready: 0, of: 0 };
    if (!on()) return out;
    if (!String(query || '').trim()) return Object.assign(out, { state: 'blank' });
    try {
      const no = new Set(exclude.map(p => US.pathKey(p))), list = (await clips()).filter(c => !no.has(US.pathKey(c.path))), id = new Map(list.map(c => [c.path, c.id]));
      const r = await US.find.search(query, { paths: list.map(c => c.path), limit, waitMs, job });
      return Object.assign(out, { state: r.state, ready: r.clips, of: list.length, hits: r.hits.map(h => Object.assign({}, h, { id: id.get(h.path) })) });
    } catch (e) {
      if (e && e.code === 'CANCELLED') throw e;
      US.log('info', 'Looking in the project’s own footage didn’t work', String(e && (e.detail || e.title || e.message) || e), 'footage');
      return Object.assign(out, { state: 'failed' });
    }
  }

  /* =================== on screen =================== */
  const act = fn => async e => { if (e) e.stopPropagation(); try { await fn(); } catch (x) { US.ui.showError(x); } };
  const stills = new Map();   // small pictures already fetched: a list is drawn again at every tick
  function still(hit) {
    const t = (hit.start + hit.end) / 2, k = hit.path + '|' + t;
    if (!stills.has(k)) { if (stills.size > 300) stills.clear(); stills.set(k, US.footage.grab({ id: hit.id, path: hit.path, name: hit.name, duration: hit.dur }, [t], { width: 160, quiet: true }).then(g => (g.stills[0] ? g.stills[0].data : ''), () => '')); }
    return stills.get(k);
  }
  const play = hit => US.host.cue(hit.id, hit.start, { play: true });
  async function open(hit) {
    const r = await US.host.call('storySourceRange', { id: hit.id, in: hit.start, out: hit.end });
    if (r && r.opened === false) US.ui.toast({ type: 'info', title: 'Selected in the Media Pool with In and Out marked', text: 'Resolve can’t open clips in the Source Viewer by script: double-click it to open the shot there.', timeout: 5000 });
  }
  /** Picture only, at the playhead, on an empty track above everything: nothing already in the sequence is touched. */
  async function placeAbove(hit, len = 4) {
    const s = (await US.host.call('context')).sequence;
    if (!s) throw new US.UserError('NO_SEQUENCE');
    if (s.playhead == null) throw new US.UserError('BAD_INPUT', { title: 'The playhead can’t be read just now.', action: 'Open the sequence so its playhead shows, then try again.' });
    const p = piece(hit, len), r = await US.host.call('brollPlace', { seqId: s.id, shots: [{ id: hit.id, in: p.in, out: p.out, at: s.playhead }], keepSound: false });
    if (!r.placed) throw new US.UserError('HOST_SCRIPT', { title: 'The shot couldn’t be placed.', action: 'Open it instead, and drag it in.' });
    US.ui.toast({ type: 'ok', title: `On V${r.track + 1} at ${US.fmtDur(s.playhead)}`, text: 'Picture only, above everything else: nothing under it changed.', timeout: 4000 });
  }
  /** One found moment: a small picture, name and time, and what can be done with it. pick: {on, set(bool)} gives it a tick box; say: why it was found, when that isn't its looks or sound. */
  function row(hit, { place = false, pick = null, say = '' } = {}) {
    const h = US.h, ui = US.ui, pic = h('div', { style: { width: '80px', height: '45px', flex: 'none', borderRadius: '4px', overflow: 'hidden' } });
    if (US.footage && US.footage.grab && hit.kind !== 'sounds') still(hit).then(s => { if (s) pic.appendChild(h('img', { src: 'data:image/jpeg;base64,' + s, alt: '', style: { width: '100%', height: '100%', objectFit: 'cover' } })); });
    const icon = (name, title, fn) => h('button.icon-btn', { title, onclick: act(fn) }, US.icon(name, 14)), resolve = US.app.is('resolve');
    return h('div.list-row', { dataset: { own: hit.name } },
      pick ? h('input', { type: 'checkbox', checked: !!pick.on, title: 'Use this shot', onchange: e => pick.set(e.target.checked) }) : null, pic,
      h('div.list-main', h('div.list-title', US.keep(hit.name)), h('div.list-sub', `${hit.end > hit.start ? `${US.fmtDur(hit.start, true)}–${US.fmtDur(hit.end, true)} · ` : ''}${say || `${hit.kind === 'sounds' ? 'sounds' : 'looks'} like it`}`)),
      icon('play', resolve ? 'Play its sound here, and select it in the Media Pool' : 'Play it in the Source Monitor', () => play(hit)),
      !(hit.end > hit.start) ? null : icon('source', resolve ? 'Select it in the Media Pool with this moment’s In and Out marked' : 'Open it in the Source Monitor with this moment’s In and Out set', () => open(hit)),
      place ? icon('playhead', 'Put it at the playhead, on an empty track above everything (picture only)', () => placeAbove(hit)) : null);
  }

  US.ownShots = { on, clips, look, row, question, sentence, offer, piece, over, placeAbove, reset() { listed = null; stills.clear(); }, _pure: { concrete, EMPTY, MOST, NEAR, PAD } };
})();
