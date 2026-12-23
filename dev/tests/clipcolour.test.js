// Clip colours (Markers › Colour the selected clips): the palette, "a different colour", Premiere's Edit › Label menu
// read and pressed through a stand-in for osascript, what the editor is told when macOS hasn't allowed it yet, and
// Resolve's command against the stand-in Resolve. The real thing is checked by the e2e test 70-clipcolour.
const assert = require('assert');
const { load, test } = require('./harness');
global.addEventListener = global.addEventListener || (() => {});
global.ResizeObserver = global.ResizeObserver || function () { return { observe() {} }; };
const US = load(['time', 'ui', 'app', 'js/tools/11-audio-kit.js', 'js/tools/35-markers-notes.js', 'js/tools/35-markers.js', 'js/tools/36-clipcolour.js']);
const C = US.clipColour;
const Fake = require('./resolve-fake'), HOST = require('../../resolve/host');

/** Premiere's Label menu as osascript lists it: 16 labels, `checked` ticked, all greyed out when `enabled` is false. */
function menu({ checked = -1, enabled = true } = {}) {
  return US.ui.LABELS.map(c => `${c.name}\t${enabled}\t${c.i === checked ? '✓' : ''}`).join('\n') + '\n';
}
function premiere({ selected = 2, checked = -1, enabled = [true] } = {}) {
  const log = [];
  let reads = 0;
  return {
    log,
    deps: {
      resolve: false, seqId: 'seq1', sleep: async () => {},
      call: async (n, a) => { log.push(n); return n === 'clipColourFocus' ? { selected, sequence: 'Cut "A"', menu: true } : { menu: true }; },
      run: async (kind, i) => { log.push(kind + (i != null ? ' ' + i : '')); if (kind === 'read') return menu({ checked, enabled: enabled[Math.min(reads++, enabled.length - 1)] }); return 'ok'; }
    }
  };
}

test('palette: Premiere’s 16 labels (named as its menu names them once read), Resolve’s 16 clip colours', () => {
  assert.deepStrictEqual(C.palette(false).map(c => c.name).slice(0, 3), ['Violet', 'Iris', 'Caribbean']);
  assert.deepStrictEqual(C.palette(true).map(c => c.name), ['Orange', 'Apricot', 'Yellow', 'Lime', 'Olive', 'Green', 'Teal', 'Navy', 'Blue', 'Purple', 'Violet', 'Pink', 'Tan', 'Beige', 'Brown', 'Chocolate']);
  assert.strictEqual(C.palette(true).length, 16);
  C._names(US.ui.LABELS.map(c => (c.i === 7 ? 'B-roll' : c.name)));
  assert.strictEqual(C.palette(false)[7].name, 'B-roll', 'an editor’s own label name');
  C._names(null);
});

test('a different colour: the one after theirs; after the last used when they have none; wraps round', () => {
  assert.strictEqual(C.nextIndex(3), 4);
  assert.strictEqual(C.nextIndex(15), 0);
  assert.strictEqual(C.nextIndex(null, 16, 6), 7);
  assert.strictEqual(C.nextIndex(null), 0);
});

test('the Label menu scripts: the right process, menu and item (label 0 is the 3rd item, after “Select Label Group” and a line)', () => {
  const click = C.macScript('click', 4), read = C.macScript('read');
  assert.ok(/bundle identifier starts with "com\.adobe\.PremierePro"/.test(click));
  assert.ok(/menu 1 of menu item "Label" of menu 1 of menu bar item "Edit" of menu bar 1/.test(click));
  assert.ok(/click menu item 7 of m/.test(click), click);
  assert.ok(/AXMenuItemMarkChar/.test(read) && /repeat with k from 3/.test(read));
  assert.ok(!/\bit\b/.test(read.replace(/items?/g, '')), '“it” is reserved in AppleScript');
  assert.ok(/InvokePattern/.test(C.winScript('click', 2)) && /\$names\[2\]/.test(C.winScript('click', 2)));
  const focus = C.macScript('focus', 'Cut "A" \\ 2');
  assert.ok(focus.includes('click menu item "Cut \\"A\\" \\\\ 2" of menu 1 of menu item "Timelines" of menu 1 of menu bar item "Window" of menu bar 1'), focus);
  const wf = C.winScript('focus', "Rob's cut");
  assert.ok(/MenuItem \$win "Window"/.test(wf) && /"Timelines"/.test(wf) && wf.includes("'Rob''s cut'") && !/"Label"/.test(wf), wf);
  const items = C.parseRead(menu({ checked: 5 }));
  assert.deepStrictEqual([items.length, items[5].checked, items[4].checked, items[0].enabled], [16, true, false, true]);
});

test('Premiere: a colour presses that item of Edit › Label, after bringing the Timeline forward', async () => {
  const P = premiere({ selected: 3 });
  const r = await C.apply(9, P.deps);
  assert.deepStrictEqual(P.log, ['clipColourFocus', 'focus Cut "A"', 'read', 'click 9'], 'its Timeline picked in Window › Timelines first: a press in the panel takes Premiere’s focus and greys Edit › Label out');
  assert.strictEqual(r.summary, '3 selected clips made blue');
  assert.strictEqual(US.settings.get('clipColour.last'), 9);
});

test('Premiere: a different colour reads which label is ticked and presses the next', async () => {
  const P = premiere({ checked: 15 });
  const r = await C.apply('next', P.deps);
  assert.deepStrictEqual([P.log[3], r.colour.name], ['click 0', 'Violet']);
  US.settings.set('clipColour.last', 4);
  const mixed = premiere({ checked: -1 });
  await C.apply('next', mixed.deps);
  assert.strictEqual(mixed.log[3], 'click 5', 'clips of different colours: the one after the last used');
});

test('Premiere: nothing selected, a greyed-out menu (tried twice), and macOS not allowing it yet – each said plainly', async () => {
  await assert.rejects(C.apply(1, premiere({ selected: 0 }).deps), e => /No clips are selected/.test(e.title));
  const grey = premiere({ enabled: [false, false] });
  await assert.rejects(C.apply(1, grey.deps), e => /greyed out/.test(e.title) && /Click once/.test(e.action));
  assert.deepStrictEqual(grey.log, ['clipColourFocus', 'focus Cut "A"', 'read', 'read']);
  const late = premiere({ enabled: [false, true] });
  await C.apply(2, late.deps);
  assert.deepStrictEqual(late.log, ['clipColourFocus', 'focus Cut "A"', 'read', 'read', 'click 2'], 'the menu wakes up once the Timeline is forward');
  const deny = premiere(); deny.deps.run = async () => { throw Object.assign(new Error('Command failed'), { stderr: 'System Events got an error: osascript is not allowed assistive access. (-25211)' }); };
  await assert.rejects(C.apply(1, deny.deps), e => /Accessibility/.test(e.title) && /Privacy & Security › Accessibility/.test(e.action));
  assert.ok(/Automation/.test(C.menuError({ stderr: 'Not authorized to send Apple events to System Events. (-1743)' }).action));
  assert.ok(/asking whether Premiere may control System Events/.test(C.menuError({ killed: true, signal: 'SIGTERM' }).title), 'a script held up by macOS’s question');
});

test('Resolve: the selected timeline clips take the colour, “none” clears it, a different colour is the next along', async () => {
  const F = Fake.make(), host = HOST.connect({ api: F.resolve });
  const run = async (n, a) => { const r = await host.run(n, a); if (!r.ok) throw Object.assign(new Error(r.error.detail), r.error); return r.data; };
  const a = F.addMedia('/m/A.mp4', { frames: 2500 }), b = F.addMedia('/m/B.mp4', { frames: 2500 });
  const tl = F.addTimeline('Cut', [{ item: a, in: 0, out: 100 }, { item: b, in: 0, out: 50 }]);
  const items = tl.GetItemListInTrack('video', 1);
  for (const ti of items) ti.GetType = () => 'video';
  const seqId = tl.GetUniqueId();
  tl.GetSelectedClips = () => [];
  await assert.rejects(run('clipColourApply', { seqId, colour: 'Teal' }), e => e.code === 'NOTHING_FOUND');
  tl.GetSelectedClips = () => items;
  assert.deepStrictEqual(await run('clipColourApply', { seqId, colour: 'Teal' }), { done: 2, colour: 'Teal', selected: 2 });
  assert.deepStrictEqual(items.map(t => t.GetClipColor()), ['Teal', 'Teal']);
  assert.strictEqual((await run('clipColourApply', { seqId, colour: 'next' })).colour, 'Navy');
  assert.deepStrictEqual((await run('clipColourFocus', { seqId })).colours, ['Navy', 'Navy']);
  await run('clipColourApply', { seqId, colour: '' });
  assert.deepStrictEqual(items.map(t => t.GetClipColor()), ['', '']);
  await assert.rejects(run('clipColourApply', { seqId, colour: 'Mauve' }), e => e.code === 'BAD_INPUT');
  // through the panel: a swatch and a different colour
  const deps = { resolve: true, seqId, call: run };
  assert.strictEqual((await C.apply(2, deps)).summary, '2 clips made yellow');
  assert.strictEqual((await C.apply('next', deps)).colour.name, 'Lime');
});
// the card itself is rendered by ui-smoke (jsdom): 16 colours and “A different colour” in Markers

test('Windows: the read script reports each label’s tick; when none is ticked “a different colour” says it went on from the last one; Windows wording for errors', async () => {
  const w = C.winScript('read');
  assert.ok(/TogglePattern/.test(w) && /\(Mark \$it\)/.test(w), 'the third column is the tick');
  US.settings.set('clipColour.last', 4);
  const P = premiere({ checked: -1 }); P.deps.win = true;
  const r = await C.apply('next', P.deps);
  assert.ok(r.guessed && /didn’t say which colour/.test(r.summary));
  const Q = premiere({ checked: 7 }); Q.deps.win = true;
  const q = await C.apply('next', Q.deps);
  assert.ok(!q.guessed && Q.log[3] === 'click 8');
  const t = C.menuError(Object.assign(new Error('timeout'), { killed: true }), true);
  assert.ok(!/macOS/.test(t.title + t.action), t.title);
  assert.ok(/macOS/.test(C.menuError(Object.assign(new Error('timeout'), { killed: true }), false).title));
});
