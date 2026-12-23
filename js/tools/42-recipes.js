/* JMG Ultra Studio – Recipes: a chain of steps saved under a name and run again on another project in one go –
   "transcripts → themes → moments → interview log", "check the cut → hide guides → delivery pack", or an Ask › Edit
   request. Steps are the same actions the Assistant runs ({action, params}) or an edit request ({edit, where}).
   Kept in Settings (not per project). The Assistant shows, saves and runs them (40-assistant.js). */
(function () {
  'use strict';
  const US = window.US;

  // ready-made recipes: copied when changed, never edited in place
  const STARTERS = [
    { id: 'starter-interviews', name: 'Get interviews ready', starter: true, steps: [{ action: 'story.read', params: {} }, { action: 'story.themes', params: {} }, { action: 'story.moments', params: {} }, { action: 'story.interviewLog', params: {} }] },
    { id: 'starter-stringout', name: 'Themes into a string-out', starter: true, steps: [{ action: 'story.themes', params: {} }, { action: 'story.build', params: { source: 'themes' } }] },
    { id: 'starter-podcast', name: 'Podcast episode', starter: true, steps: [{ action: 'podcast.switch', params: {} }, { action: 'silence.cut', params: { fillers: true, pauses: false } }, { action: 'deliver.text', params: {} }] },
    { id: 'starter-deliver', name: 'Check and deliver', starter: true, steps: [{ action: 'check.run', params: {} }, { action: 'safezones.hide', params: {} }, { action: 'deliver.pack', params: {} }] }
  ];
  // whole jobs Ask does by itself, several tools in a row (dev/docs/ask-chains.md has the full list and what each needs).
  // Shown as “Try a whole job” in an empty chat: the request goes in the box with the [part to change] selected.
  const CHAINS = [
    { id: 'broll-reel', name: 'Select reel from web B-roll', ask: 'On a new sequence, make me a 30-second select reel of the best moments of [big boats], with B-roll from the web', steps: ['search B-roll', 'choose and download', 'make a bin and bring it in', 'build the sequence', 'check its length'] },
    { id: 'promo', name: 'Promo from the interviews', ask: 'Make a 60-second promo from the interviews about [why they came], then check it', steps: ['ask the interviews', 'build the sequence', 'read it back', 'Final Check'] },
    { id: 'tidy-finish', name: 'Tighten and finish', ask: 'Cut the silences, add lower thirds with each speaker’s name the first time they talk, add safe zones and run Final Check', steps: ['cut the silences (a copy)', 'lower thirds', 'safe zones', 'Final Check'] },
    { id: 'cover-cuts', name: 'Cover the jump cuts', ask: 'Cover the jump cuts in this sequence with B-roll from the bin [B-roll]', steps: ['read the sequence', 'find the clips', 'place them over the cuts on V2 (a copy)', 'read it back'] },
    { id: 'tidy-new', name: 'Tidy what’s new', ask: 'Find what’s new in the project and put it in bins by subject', steps: ['what is new', 'make the bins', 'move the clips'] },
    { id: 'bring-folder', name: 'Bring in a folder', ask: 'Bring the folder [paste the folder’s path] into a bin called [B-roll] and tell me what’s in it', steps: ['look in the folder', 'import into the bin', 'report'] },
    { id: 'check-later', name: 'Check again later', ask: 'Check in [30] minutes whether the download has finished, then bring the new files into the bin [B-roll]', steps: ['set a follow-up', 'look in the folder', 'import'] },
    { id: 'verticals', name: 'Vertical cut with captions', ask: 'Make a vertical version of this sequence with captions and check it', steps: ['vertical copy', 'captions', 'Final Check'] }
  ];
  const mine = () => { const r = US.settings.get('recipes', []); return Array.isArray(r) ? r : []; };
  /** The action a step runs, or null when its tool has gone or is paused (Advanced › In development). */
  function actionOf(s) {
    const a = s && s.action ? US.actions.get(s.action) : null;
    return a && !(US.PAUSED_TOOLS || []).includes(a.tool) ? a : null;
  }
  /** Step numbers (0-based) that can't run in this copy. */
  function missingSteps(r) {
    const out = [];
    (r && r.steps || []).forEach((s, i) => { if (s.edit == null && !actionOf(s)) out.push(i); });
    return out;
  }
  /** Every recipe: yours (newest first, marked `missing` when a step can't run here), then the starters that can run. */
  function list() {
    const own = mine().slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map(r => { const m = missingSteps(r); return m.length ? Object.assign({}, r, { missing: m }) : r; });
    return own.concat(STARTERS.filter(r => !missingSteps(r).length));
  }
  /** Only the parts a step needs, so a recipe saved from a plan doesn't carry anything else. */
  function cleanStep(s) {
    if (s && s.edit != null) return { edit: String(s.edit).trim(), where: s.where || 'sequence' };
    const a = s && US.actions.get(s.action);
    if (!a) return null;
    const params = {};
    for (const k of Object.keys(a.params || {})) if (s.params && s.params[k] != null && s.params[k] !== a.params[k].default) params[k] = s.params[k];
    return { action: a.id, params };
  }
  /** Save (or replace by name) a recipe. -> the recipe */
  function save({ name, steps }) {
    const clean = (steps || []).map(cleanStep).filter(Boolean);
    if (!clean.length) throw new US.UserError('BAD_INPUT', { title: 'There are no steps to save.' });
    const nm = String(name || '').trim() || `Recipe ${mine().length + 1}`;
    const r = { id: US.uid('r'), name: nm.slice(0, 60), steps: clean, at: Date.now() };
    US.settings.set('recipes', mine().filter(x => x.name.toLowerCase() !== r.name.toLowerCase()).concat([r]));
    return r;
  }
  function remove(id) { US.settings.set('recipes', mine().filter(r => r.id !== id)); }
  function rename(id, name) { US.settings.set('recipes', mine().map(r => (r.id === id ? Object.assign({}, r, { name: String(name).trim().slice(0, 60) || r.name }) : r))); }
  /** A recipe by its name, or by part of it. */
  function find(name) { const q = String(name || '').trim().toLowerCase(), l = list(); return l.find(x => x.name.toLowerCase() === q) || l.find(x => q && x.name.toLowerCase().includes(q)) || null; }
  /** "Read transcripts → Find themes → …" */
  function describe(r) {
    const say = US.say || (x => x);
    return r.steps.map(s => (s.edit != null ? `Edit: “${s.edit.length > 40 ? s.edit.slice(0, 40) + '…' : s.edit}”` : say((US.actions.get(s.action) || {}).title || s.action))).join(' → ');
  }
  /**
   * Run a recipe's action steps one after another; an edit step is handed to onEdit (which shows the plan for checking
   * and resolves when it has run, or false to stop). Inside a running job (job given), each step runs in that job; otherwise
   * each step is its own job with its own status. -> {done, of, stoppedAt}
   */
  async function run(r, { onStep = () => {}, onEdit = null, job = null } = {}) {
    // check every step first, so a step whose tool has gone stops the recipe before anything has changed
    const miss = missingSteps(r);
    if (miss.length) {
      const s = r.steps[miss[0]];
      throw new US.UserError('BAD_INPUT', { title: `Step ${miss[0] + 1} of “${r.name}” uses a tool that isn’t available here, so nothing ran.`, action: 'Open Ask › Recipes and save the recipe again without that step.', detail: `Missing or paused action: ${s.action}` });
    }
    for (let i = 0; i < r.steps.length; i++) {
      const s = r.steps[i];
      onStep(i, s, 'start');
      if (s.edit != null) {
        if (!onEdit) return { done: i, of: r.steps.length, stoppedAt: i };
        const ok = await onEdit(s);
        if (ok === false) return { done: i, of: r.steps.length, stoppedAt: i };
        onStep(i, s, 'done', { summary: 'Edit done' });
        continue;
      }
      let out;
      if (job) { const a = actionOf(s); job.set({ msg: `${i + 1} of ${r.steps.length}: ${a.title}` }); out = await a.run(US.actions.normalize(a, s.params || {}), job); }
      else out = await US.actions.run(s.action, s.params || {});
      if (out === undefined) return { done: i, of: r.steps.length, stoppedAt: i };
      onStep(i, s, 'done', out);
    }
    return { done: r.steps.length, of: r.steps.length, stoppedAt: -1 };
  }

  US.actions.register({
    id: 'recipes.run', tool: 'assistant', title: 'Run a saved recipe', changes: true,
    describe: 'Runs a saved chain of steps (a recipe) by name.',
    params: { name: { type: 'string', default: '', desc: 'The recipe’s name' } },
    examples: ['run my interview prep recipe'],
    match: t => (/\brecipe\b/i.test(t) ? { name: t.replace(/.*\b(run|start|do|use)\s+(the|my)?\s*/i, '').replace(/\s*recipe\b.*/i, '').trim(), _score: 2.5 } : null),
    run: async (p, job) => {
      const r = find(p.name);
      if (!r) throw new US.UserError('NOTHING_FOUND', { title: `There’s no recipe called “${p.name}”.`, action: 'Open Ask › Recipes to see them.' });
      const out = await run(r, { job });
      return { summary: out.stoppedAt < 0 ? `Recipe “${r.name}”: all ${US.plural(out.of, 'step')} done` : `Recipe “${r.name}” stopped at step ${out.stoppedAt + 1} of ${out.of}${r.steps[out.stoppedAt].edit != null ? ' – an edit step: run it from Ask › Recipes' : ''}` };
    }
  });

  US.recipes = { CHAINS, STARTERS, list, find, save, remove, rename, describe, run, cleanStep, missingSteps };
})();
