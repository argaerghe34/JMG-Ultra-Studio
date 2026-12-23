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
  stranger: 'an add that fails leaves the user’s own identical markers alone', strangerSequence: 'an older identical marker is never counted as the new one', editOn: 'a note already on can’t be changed in the box; one changed in the text is a new note, and it says so',
  repeated: 'the same line twice, stopped half-way: each note its own marker',
  moveStale: 'Move goes by where the marker really is, on both', moveStaleSequence: 'Move goes by where the marker really is, on the timeline', moveStaleClips: 'Move goes by where the marker really is, on a clip', lateRids: 'the text typed in while Add waits: still the same round',
  halfMove: 'a move refused half-way leaves nothing behind', moveOff: 'an old marker that couldn’t be taken off goes with the next Move or Delete', otherText: 'another message says nothing about the one before', offer: 'half a checklist finished as markers: the round goes only when asked, and the markers stay', refusedThenDelete: 'a move that was refused, then Delete: no marker left behind', offerAsks: 'and only after saying what goes with it',
  adoptFails: 'a plain marker that couldn’t be told its round is told by the next Add', ordinary: 'add, tick, move, delete and remove on the timeline, the clips and both',
  undo: 'the timeline’s marker back after Undo: the note has both again', frame: 'clip markers without an id of ours (“frame:750”)', unread: 'the sequence can’t be read: the reason is shown'
};
for (const [name, what] of Object.entries(WHAT)) test(`Client notes: ${what} (${name})`, () => {
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'markers-turns-ui.js'), name], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
});
