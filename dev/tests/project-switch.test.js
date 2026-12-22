// Several projects open in Premiere: the top bar's project button points every command at the one picked (Premiere has no
// command to make a project active). jsx/host.jsx + edit.jsx against a stand-in with two projects, one a copy of the
// other (the same id, clip ids and sequence names). Whether real Premiere brings the project forward is checked there.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm'), { spawnSync } = require('child_process');
const { test, ROOT } = require('./harness');
const TICKS = 254016000000;

function two({ follows = true, sameName = false } = {}) {
  const coll = (arr, key) => new Proxy({}, { get: (o, p) => (p === key ? arr.length : /^\d+$/.test(String(p)) ? arr[+p] : undefined) });
  const saved = [], razors = [];
  const make = (name, doc, seqName) => {
    const clip = { nodeId: 'n1', name: name + ' clip', type: 1, isSequence: () => false, getMediaPath: () => `/m/${name}.mp4` };
    const seq = { sequenceID: 'seq-' + name, name: seqName, timebase: String(TICKS / 25), end: String(TICKS * 10), frameSizeHorizontal: 1920, frameSizeVertical: 1080, videoTracks: coll([], 'numTracks'), audioTracks: coll([], 'numTracks'), markers: {}, getPlayerPosition: () => ({ seconds: 1 }) };
    const p = { name: name + '.prproj', path: `/work/${name}/${name}.prproj`, documentID: doc, activeSequence: seq, sequences: coll([seq], 'numSequences'), rootItem: { nodeId: 'root', name, children: coll([clip], 'numItems') }, save() { saved.push(name); }, openSequence(id) { if (id === seq.sequenceID && follows) app.project = p; return true; }, _sel: [clip] };
    return p;
  };
  const A = make('Film v1', 'doc', 'Cut'), B = make('Film v2', 'doc', sameName ? 'Cut' : 'Cut 2'), open = [A, B];
  const app = { version: '27.0', path: '/x', project: A, enableQE() {}, get projects() { return coll(open, 'numProjects'); }, getProjectViewIDs: () => open.map((p, i) => 'v' + i), getProjectFromViewID: id => open[+id.slice(1)], getProjectViewSelection: id => open[+id.slice(1)]._sel, getCurrentProjectViewSelection: () => open[0]._sel };
  const ctx = { app, qe: { project: { getActiveSequence: () => ({ name: app.project.activeSequence.name, razor: () => razors.push(app.project.name) }) } }, File: function () {}, Folder: function () {}, Time: function () {}, JSON, $: { writeln() {}, os: 'Macintosh' } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'jsx', 'host.jsx'), 'utf8'), ctx);
  return { U: ctx.UStudio, fn: ctx.UStudio.fn, app, A, B, open, saved };
}
const plain = x => JSON.parse(JSON.stringify(x));

test('project switch: every open project is listed; the picked one is what the commands read and change, its timeline brought forward', () => {
  const P = two();
  assert.deepStrictEqual(plain(P.fn.listProjects({})).map(p => [p.name, p.target, p.chosen]), [['Film v1', true, false], ['Film v2', false, false]]);
  assert.deepStrictEqual(plain(P.fn.chooseProject({ id: P.B.path })), { name: 'Film v2', front: true });
  assert.strictEqual(P.app.project, P.B);
  const c = plain(P.fn.context({}));
  assert.ok(c.project.name === 'Film v2' && c.project.chosen && c.sequence.name === 'Cut 2', JSON.stringify(c));
  P.app.project = P.A;                                     // you click the other project in Premiere: the pick holds
  assert.strictEqual(P.fn.context({}).project.name, 'Film v2');
  assert.strictEqual(P.U.itemById('n1').name, 'Film v2 clip', 'the same clip id in both: the picked project’s');
  assert.deepStrictEqual(plain(P.fn.selectionList({})).map(x => x.name), ['Film v2 clip'], 'and its own selection');
  P.fn.saveProject({}); assert.deepStrictEqual(P.saved, ['Film v2']);
  P.app.project = P.A; P.fn.chooseProject({ id: '' });      // follow Premiere again
  assert.ok(P.fn.context({}).project.name === 'Film v1' && !P.fn.context({}).project.chosen);
});
test('project switch: works when Premiere won’t bring it forward (said plainly), but an edit that needs it in front changes nothing', () => {
  const P = two({ follows: false });
  assert.deepStrictEqual(plain(P.fn.chooseProject({ id: P.B.path })), { name: 'Film v2', front: false });
  assert.strictEqual(P.fn.context({}).sequence.name, 'Cut 2');
  assert.throws(() => P.U.openAndQE(P.B.activeSequence), e => /another project in front/.test(e.usTitle));
  const S = two({ follows: false, sameName: true }); S.fn.chooseProject({ id: S.B.path });
  assert.throws(() => S.U.openAndQE(S.B.activeSequence), e => /another project in front/.test(e.usTitle), 'a copy with the same sequence name is not mistaken for it');
  const F = two({ sameName: true }); F.fn.chooseProject({ id: F.B.path }); assert.ok(F.U.openAndQE(F.B.activeSequence));
});
test('project switch: closing the picked project goes back to following Premiere; a new file name (Save As) keeps it; one that isn’t open is refused', () => {
  const P = two(); P.fn.chooseProject({ id: P.B.path });
  P.open.pop(); P.app.project = P.A;
  P.A.documentID = 'other';
  assert.ok(P.fn.context({}).project.name === 'Film v1' && !P.fn.context({}).project.chosen);
  assert.throws(() => P.fn.chooseProject({ id: P.B.path }), e => /isn’t open any more/.test(e.usTitle));
  const Q = two(); Q.A.documentID = 'a'; Q.fn.chooseProject({ id: Q.B.path }); Q.B.path = '/work/Film v3.prproj'; Q.B.name = 'Film v3.prproj'; Q.app.project = Q.A;
  assert.ok(Q.fn.context({}).project.name === 'Film v3' && Q.fn.context({}).project.chosen);
});
test('top bar: the project and AI buttons open menus; picking changes the project or the model; not while something is running', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'topbar-ui.js')], { encoding: 'utf8', timeout: 120000 });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
});
