/* JMG Ultra Studio – Clip colours: colour the clips selected in the Timeline with one press, or give them a different
   colour. Shown in Markers ("Colour the selected clips").
   - Resolve: its scripting colours the selected timeline clips directly (resolve/host/clipcolour.js).
   - Premiere: its scripting can't (Premiere 2027: no setColorLabel on timeline clips; UXP only labels the source item –
     checked 2 Dec 2026), so this presses Premiere's own Edit › Label menu, which colours the selected clips. On the Mac
     through System Events (macOS asks once to let Premiere use Accessibility); on Windows through UI Automation.
   US.clipColour: the palette, the menu scripts and apply(). */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;

  /** Resolve's clip colours, in its Clip Color menu's order. */
  const RESOLVE = [
    ['Orange', '#e8862a'], ['Apricot', '#f0a35a'], ['Yellow', '#e2c13a'], ['Lime', '#a6c83a'], ['Olive', '#6f8a2a'], ['Green', '#3e9e39'],
    ['Teal', '#1e9c9c'], ['Navy', '#2b4a8a'], ['Blue', '#3a6fd6'], ['Purple', '#8f53c9'], ['Violet', '#a593e0'], ['Pink', '#e46baa'],
    ['Tan', '#c9a87f'], ['Beige', '#d9c8a8'], ['Brown', '#8a5a32'], ['Chocolate', '#5a3a22']
  ].map(([name, hex], i) => ({ i, name, hex }));

  const isRes = () => US.app.is('resolve');
  /** The colours to show: Premiere's 16 labels (named as in its Label menu once read) or Resolve's 16 clip colours. */
  let premiereNames = null;
  function palette(resolve = isRes()) {
    if (resolve) return RESOLVE;
    return ui.LABELS.map(c => Object.assign({}, c, premiereNames && premiereNames[c.i] ? { name: premiereNames[c.i] } : {}));
  }
  /** The colour after `current` (an index, or null when there's none or the clips differ): after `last` used, else the first. */
  function nextIndex(current, n = 16, last = null) {
    if (current != null && current >= 0) return (current + 1) % n;
    if (last != null && last >= 0) return (last + 1) % n;
    return 0;
  }

  /* ---------- Premiere's Edit › Label menu ---------- */
  // Its items: "Select Label Group", a separator, then the 16 labels in label order (0 = Violet) – read in Premiere 2027.
  const FIRST = 3;
  const AS_MENU = 'menu 1 of menu item "Label" of menu 1 of menu bar item "Edit" of menu bar 1';
  // Edit › Label is greyed out unless a Timeline has Premiere's focus – and pressing a colour in this panel takes it,
  // so the panel first picks the sequence in Window › Timelines (found 16 Dec 2026: every press failed with "greyed out").
  const AS_TIMELINES = 'menu 1 of menu item "Timelines" of menu 1 of menu bar item "Window" of menu bar 1';
  const asText = x => '"' + String(x).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  /**
   * AppleScript (run by osascript) that lists the Label menu ('read'), presses label `index` ('click') or brings the
   * Timeline of the sequence named `index` forward ('focus').
   */
  function macScript(kind, index) {
    const tail = ['  end tell', 'end tell'];
    if (kind === 'focus') return ['tell application "System Events"', '  set p to first application process whose bundle identifier starts with "com.adobe.PremierePro"', '  tell p', `    click menu item ${asText(index)} of ${AS_TIMELINES}`, '    return "ok"'].concat(tail).join('\n');
    const head = ['tell application "System Events"', '  set p to first application process whose bundle identifier starts with "com.adobe.PremierePro"', '  tell p', `    set m to ${AS_MENU}`];
    if (kind === 'click') return head.concat([`    click menu item ${FIRST + Number(index)} of m`, '    return "ok"'], tail).join('\n');
    return head.concat([
      '    set out to ""',
      `    repeat with k from ${FIRST} to count of menu items of m`,
      '      set mi to menu item k of m',
      '      set mk to ""',
      '      try',
      '        set mk to value of attribute "AXMenuItemMarkChar" of mi',
      '      end try',
      '      if mk is missing value then set mk to ""',
      '      set out to out & (name of mi) & tab & (enabled of mi) & tab & mk & linefeed',
      '    end repeat',
      '    return out'], tail).join('\n');
  }
  /** "Violet\ttrue\t✓\n…" -> [{i, name, enabled, checked}] */
  function parseRead(text) {
    return String(text || '').split(/\r?\n/).filter(l => l.trim()).map((l, i) => {
      const [name, enabled, mark] = l.split('\t');
      return { i, name: String(name || '').trim(), enabled: /^true$/i.test(String(enabled || '').trim()), checked: !!String(mark || '').trim() };
    });
  }
  /** PowerShell (UI Automation) that reads or presses Premiere's Edit › Label menu on Windows. Not yet tried on a PC. */
  function winScript(kind, index) {
    return [
      '$ErrorActionPreference = "Stop"',
      'Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes',
      '$A = [System.Windows.Automation.AutomationElement]; $S = [System.Windows.Automation.TreeScope]; $T = [System.Windows.Automation.ControlType]',
      '$p = Get-Process | Where-Object { $_.ProcessName -like "Adobe Premiere Pro*" -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1',
      'if (-not $p) { throw "NOPREMIERE" }',
      'function MenuItem($root, $name) { $c = New-Object System.Windows.Automation.AndCondition((New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, $T::MenuItem)), (New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, $name))); return $root.FindFirst($S::Descendants, $c) }',
      '$win = $A::FromHandle($p.MainWindowHandle)',
      ...(kind === 'focus' ? [
        // Window › Timelines › the sequence: its Timeline takes focus, so Edit › Label acts on its clips
        '$w = MenuItem $win "Window"; if (-not $w) { throw "NOMENU" }',
        '$w.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand(); Start-Sleep -Milliseconds 200',
        '$tl = MenuItem $A::RootElement "Timelines"; if (-not $tl) { throw "NOMENU" }',
        '$tl.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand(); Start-Sleep -Milliseconds 200',
        `$it = MenuItem $A::RootElement '${String(index).replace(/'/g, "''")}'; if (-not $it) { throw "NOMENU" }`,
        '$it.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); "ok"'] : [
      '$edit = MenuItem $win "Edit"; if (-not $edit) { throw "NOMENU" }',
      '$edit.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand(); Start-Sleep -Milliseconds 200',
      '$label = MenuItem $A::RootElement "Label"; if (-not $label) { throw "NOMENU" }',
      '$label.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand(); Start-Sleep -Milliseconds 200',
      '$items = $label.FindAll($S::Descendants, (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, $T::MenuItem)))',
      '$names = @(); foreach ($it in $items) { if ($it.Current.Name -and $it.Current.Name -ne "Select Label Group") { $names += $it } }',
      kind === 'click'
        ? `$names[${Number(index)}].GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); "ok"`
        // the tick on the clips' current label: a menu item's toggle state, else its MSAA state (0x10 = checked)
        : 'function Mark($it) { try { $t = $it.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern); if ($t.Current.ToggleState -eq [System.Windows.Automation.ToggleState]::On) { return "x" } } catch { }; try { $l = $it.GetCurrentPattern([System.Windows.Automation.LegacyIAccessiblePattern]::Pattern); if (($l.Current.State -band 16) -ne 0) { return "x" } } catch { }; return "" }\n' +
          '$out = ""; foreach ($it in $names) { $out += $it.Current.Name + "`t" + $it.Current.IsEnabled.ToString().ToLower() + "`t" + (Mark $it) + "`n" }; $edit.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Collapse(); $out'
      ])
    ].join('\n');
  }
  /** A failed menu script as something the editor can act on. */
  function menuError(e, win = process.platform === 'win32') {
    const s = String((e && (e.stderr || e.message)) || e || '');
    if (win && e && e.killed) return new US.UserError('HOST_SCRIPT', { title: 'Premiere’s Label menu didn’t answer in time.', action: 'Close any open menu or dialog in Premiere, click once on a selected clip in the Timeline, then press the colour again.', detail: s });
    if (win && /NOMENU/.test(s)) return new US.UserError('HOST_SCRIPT', { title: 'Couldn’t reach Edit › Label in Premiere’s menus.', action: 'Use Edit › Label (or right-click › Label) in the Timeline for now – Windows may not let the panel open Premiere’s menus.', detail: s });
    if (e && e.killed) return new US.UserError('HOST_SCRIPT', { title: 'macOS is asking whether Premiere may control System Events.', action: 'Answer that prompt with Allow (it may be behind Premiere), then press the colour again. It asks only once.', detail: s });
    if (/-1743|not authori[sz]ed to send Apple events/i.test(s)) return new US.UserError('HOST_SCRIPT', { title: 'macOS didn’t let Premiere use System Events.', action: 'System Settings › Privacy & Security › Automation: under Adobe Premiere Pro, switch on System Events. Then press the colour again.', detail: s });
    if (/-1719|-25211|assistive access|accessibility/i.test(s)) return new US.UserError('HOST_SCRIPT', { title: 'Premiere needs Accessibility to press its own Label menu.', action: 'System Settings › Privacy & Security › Accessibility: switch on Adobe Premiere Pro (add it with + if it isn’t listed). Then press the colour again.', detail: s });
    if (/NOPREMIERE|-1728|Can.t get application process/i.test(s)) return new US.UserError('HOST_SCRIPT', { title: 'Couldn’t find Premiere’s window.', action: 'Use Edit › Label in Premiere for now.', detail: s });
    if (/NOMENU|Can.t get menu/i.test(s)) return new US.UserError('HOST_SCRIPT', { title: 'Couldn’t find Edit › Label in Premiere’s menus.', action: 'Use Edit › Label (or right-click › Label) in the Timeline for now – Premiere in another language names its menus differently.', detail: s });
    return new US.UserError('HOST_SCRIPT', { title: 'Premiere’s Label menu didn’t answer.', action: 'Use Edit › Label in the Timeline for now.', detail: s });
  }
  /** Run a menu script on this computer -> its output. */
  function runScript(kind, index) {
    const cp = require('child_process');
    return new Promise((resolve, reject) => {
      const done = (err, out, errOut) => (err ? reject(Object.assign(err, { stderr: String(errOut || '') })) : resolve(String(out || '')));
      if (process.platform === 'win32') cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', winScript(kind, index)], { windowsHide: true, timeout: 20000 }, done);
      else cp.execFile('/usr/bin/osascript', ['-e', macScript(kind, index)], { timeout: 20000 }, done);
    });
  }
  async function readMenu(run = runScript) {
    try { const items = parseRead(await run('read')); if (items.length >= 16) premiereNames = items.slice(0, 16).map(x => x.name); return items; } catch (e) { throw menuError(e); }
  }

  /**
   * Colour the clips selected in the open sequence's Timeline. colour: an index into palette() or 'next' (a different
   * colour: the one after theirs). deps (tests): {run, call, seqId, sleep}. -> {summary, done, colour:{i, name, hex}}
   */
  async function apply(colour, deps = {}) {
    const call = deps.call || ((n, a) => US.host.call(n, a));
    const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms)));
    let seqId = deps.seqId;
    if (!seqId) { await US.refreshContext(); seqId = US.ctx.sequence && US.ctx.sequence.id; }
    if (!seqId) throw new US.UserError('NO_SEQUENCE', { title: 'No sequence is open.', action: 'Open the sequence and select the clips to colour.' });
    const resolve = deps.resolve != null ? deps.resolve : isRes(), pal = palette(resolve), last = US.settings.get('clipColour.last', null);
    const focus = await call('clipColourFocus', { seqId });
    if (!focus.selected) throw new US.UserError('NOTHING_FOUND', { title: 'No clips are selected in the Timeline.', action: 'Select the clips to colour, then press the colour again.' });
    let i;
    if (resolve) {
      const now = focus.colours && focus.colours.length ? RESOLVE.findIndex(c => c.name === focus.colours[0]) : -1;
      i = colour === 'next' ? nextIndex(now >= 0 ? now : null, 16, last) : Number(colour);
      const r = await call('clipColourApply', { seqId, colour: i < 0 ? '' : RESOLVE[i].name });
      US.settings.set('clipColour.last', i);
      return { done: r.done, colour: pal[i], summary: `${US.plural(r.done, 'clip')} made ${pal[i].name.toLowerCase()}` };
    }
    const run = deps.run || runScript;
    // the sequence's Timeline forward first (the press in this panel took Premiere's focus); if that fails, try anyway
    if (focus.sequence) { try { await run('focus', focus.sequence); await sleep(300); } catch (e) { /* the menu read says what's wrong */ } }
    let items = await readMenu(run);
    if (!items.some(x => x.enabled)) { await sleep(400); items = await readMenu(run); }
    if (!items.some(x => x.enabled)) throw new US.UserError('HOST_SCRIPT', { title: 'Premiere’s Label menu is greyed out.', action: 'Click once on one of the selected clips in the Timeline, then press the colour again.' });
    const now = items.findIndex(x => x.checked);
    i = colour === 'next' ? nextIndex(now >= 0 ? now : null, 16, last) : Number(colour);
    // Windows may not say which label is ticked: then "a different colour" can only go on from the last one used here
    const win = deps.win != null ? deps.win : process.platform === 'win32';
    const guessed = colour === 'next' && now < 0 && win;
    if (!(i >= 0 && i < 16)) throw new US.UserError('BAD_INPUT', { title: 'Choose one of the colours shown.' });
    try { await run('click', i); } catch (e) { throw menuError(e); }
    US.settings.set('clipColour.last', i);
    const c = palette(false)[i];
    return { done: focus.selected, colour: c, guessed, summary: `${US.plural(focus.selected, 'selected clip')} made ${c.name.toLowerCase()}${guessed ? ' (Premiere didn’t say which colour they had, so this is the one after the last colour used here)' : ''}` };
  }

  /** The card in Markers: a swatch per colour and "A different colour". */
  function card() {
    const status = h('div.pad-status'), grid = h('div.pad-colours.clipcolour-swatches');
    const say = (t, kind = '') => { status.textContent = t; status.className = 'pad-status' + (kind ? ' ' + kind : ''); US.motion.play(status, [{ opacity: 0 }, { opacity: 1 }], { t: 'quick' }); };
    let busy = false, shown = null;
    const go = async c => {
      if (busy) return; busy = true; say('Colouring…');
      try { const r = await apply(c); say(r.summary, 'ok'); draw(); } catch (e) { say(e.title || e.message, 'warn'); ui.showError(e); } finally { busy = false; }
    };
    function draw() {
      // the same colours: only the mark moves on, so a swatch still being pressed can come back up
      const last = US.settings.get('clipColour.last', null), names = palette().map(c => c.name).join();
      if (names === shown) { palette().forEach((c, i) => grid.children[i].classList.toggle('on', c.i === last)); return; }
      shown = names; US.clear(grid);
      grid.append(...palette().map(c => h('button.pad-colour' + (c.i === last ? '.on' : ''), { style: { background: c.hex }, title: `Make the selected clips ${c.name}`, onclick: () => go(c.i) }, c.name)));
    }
    draw();
    const el = ui.card(h('div.card-title', 'Colour the selected clips', h('span.right.field-hint', 'In the open sequence')),
      h('div.field-hint', 'Select clips in the Timeline, then press a colour. ' + (isRes() ? 'They take Resolve’s clip colour.' : 'Premiere’s own Edit › Label does it, so it can be undone with Undo. ' + (process.platform === 'darwin' ? 'The first time, macOS asks to let Premiere use Accessibility.' : 'If it says the Label menu is greyed out, click once on a selected clip in the Timeline first.'))),
      grid,
      h('div.row', ui.button('A different colour', { small: true, kind: 'primary', icon: 'refresh', title: 'Give the selected clips the next colour along', onClick: () => go('next') }), h('div.grow')),
      status);
    return { el, draw };
  }

  US.clipColour = { RESOLVE, palette, nextIndex, macScript, winScript, parseRead, menuError, readMenu, apply, card, _names: n => { premiereNames = n; } };
})();
