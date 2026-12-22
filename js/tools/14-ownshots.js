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
   * the concrete ones the model found 22 of 28, with the sentence 26 (22 Dec 2026, see dev/tests/ownshots.test.js).
   * A line mostly in another alphabet goes as it is, up to MOST words: there is no list of small words for it.
   */
  function question(text) {
    const s = String(text || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[’‘`]/g, "'").replace(/\b(um+|uh+|erm*|hmm+|you know|i mean)\b,?/gi, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').replace(/^[\s,.;:–—-]+/, '').trim();
    const words = t => t.split(' ').filter(Boolean), letters = s.match(/\p{L}/gu) || [], latin = letters.filter(c => /[A-Za-zÀ-ɏ]/.test(c)).length;
    if (!letters.length) return '';
    if (latin < letters.length / 2) return words(s).slice(0, MOST).join(' ');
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

  US.ownShots = { question, concrete, EMPTY, MOST };
})();
