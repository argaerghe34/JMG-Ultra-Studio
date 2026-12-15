// Keyboard use in the real panel (jsdom): switches can be focused and flipped with Enter, and during a tour Enter on a
// focused button presses that button instead of moving the tour on. Prints JSON on the last line (keys.test.js reads it).
const { w, US, tick, boot } = require('./panel-dom');
(async () => {
  const out = {};
  try {
    await boot();
    const seen = [];
    const t = US.ui.toggle({ label: 'Test switch', value: false, onChange: v => seen.push(v) });
    w.document.body.appendChild(t);
    const input = t.querySelector('input');
    out.focusable = input.tabIndex >= 0 && w.getComputedStyle(input).display !== 'none';
    input.focus();
    out.focused = w.document.activeElement === input;
    input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    out.flipped = input.checked === true && seen[0] === true;
    t.remove();
    // the tour: Enter on Skip stops it (doesn't go to step 2); Enter with nothing focused still goes on
    US.tour.start('overview');
    await tick(); await new Promise(r => setTimeout(r, 40));
    w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    out.enterNext = !!US.tour.running && US.tour.running.i === 1;
    const skip = Array.from(w.document.querySelectorAll('.tour-card button')).find(b => /Skip/.test(b.textContent));
    skip.focus();
    const ev = new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    skip.dispatchEvent(ev);
    out.skipKept = !ev.defaultPrevented && US.tour.running && US.tour.running.i === 1;
    US.tour.stop();
  } catch (e) { out.crash = String(e && e.stack || e); }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
