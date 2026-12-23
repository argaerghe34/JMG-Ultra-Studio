// Runs markers-turns-ui.js, one process for each scenario (jsdom, on the real Resolve commands).
const assert = require('assert'), cp = require('child_process'), path = require('path');
const { test } = require('./harness');
const WHAT = {
  move: 'Move clicked while the sequence switches moves the marker on its own sequence', delete: 'Delete clicked while the sequence switches takes the markers off', rename: 'a round renamed while the sequence switches: its markers say so too',
  close: 'the sequence closed while a note is moved: moved, and no raw error', moveFails: 'a marker is taken off only once its replacement is on',
  keys: 'D, N, P and the pad’s keys work with the focus on a box just ticked; Space and typing are left alone',
  plainClips: 'just markers on clips, stopped: Add again adds the rest', plainSequence: 'just markers on a sequence, failed past 50: Add again adds the rest, and what was changed', plainLanded: 'a command that failed after adding: nothing twice', plainUndone: 'undone before Add again: put on again',
  target: 'another target in between', listThenPlain: 'a half-added checklist, then just markers', plainThenList: 'half-added markers, then a checklist: they become the round’s',
  removeOther: 'a round removed while another is added stays removed', removeOwn: 'the round being added is removed: adding stops, nothing is left', resume: 'a checklist left half-way goes on with the same round', stopOnce: 'one Stop stops adding a checklist',
  undo: 'the timeline’s marker back after Undo: the note has both again', frame: 'clip markers without an id of ours (“frame:750”)', unread: 'the sequence can’t be read: the reason is shown'
};
for (const [name, what] of Object.entries(WHAT)) test(`Client notes: ${what} (${name})`, () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'markers-turns-ui.js'), name], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});
