// Errors end with the one thing to do next (CONVENTIONS.md rule 3). BAD_INPUT and NOTHING_FOUND are often thrown with
// only a title; the stock line they fall back to must fit any of them, and a title that already says what to do isn't
// followed by a second, stock instruction.
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { load, test, ROOT } = require('./harness');
const US = load();

test('the stock lines for BAD_INPUT and NOTHING_FOUND are neutral (no “highlighted”, no “looser settings”)', () => {
  for (const code of ['BAD_INPUT', 'NOTHING_FOUND']) {
    const a = US.errors.CATALOG[code][1];
    assert.ok(a && !/highlighted|looser/i.test(a), code + ': ' + a);
  }
});
test('a title that already says what to do gets no stock line after it', () => {
  const e = new US.UserError('BAD_INPUT', { title: 'Choose a bin first.' });
  assert.strictEqual(e.title, 'Choose a bin first.');
  assert.strictEqual(e.action, '');
  assert.strictEqual(new US.UserError('NOTHING_FOUND', { title: 'Type a question first.' }).action, '');
});
test('a title that only says what went wrong still gets a next step, and an action given is kept', () => {
  assert.ok(new US.UserError('NOTHING_FOUND', { title: 'This sequence is empty.' }).action.length > 10);
  assert.strictEqual(new US.UserError('BAD_INPUT', { title: 'Choose a bin first.', action: 'Pick one in Works on.' }).action, 'Pick one in Works on.');
  assert.ok(new US.UserError('NOTHING_FOUND').action.length > 10);
  // other codes keep their catalog line even with an instruction-like title
  assert.strictEqual(new US.UserError('OFFLINE', { title: 'Choose another clip.' }).action, US.errors.CATALOG.OFFLINE[1]);
});
test('every title-only BAD_INPUT / NOTHING_FOUND throw ends up with a fitting next step or none', () => {
  // scan the panel's code: each such throw must either say what to do in its title, or fall back to the neutral line
  const files = [];
  for (const d of ['js/core', 'js/tools']) for (const f of fs.readdirSync(path.join(ROOT, d))) if (f.endsWith('.js')) files.push(path.join(ROOT, d, f));
  let seen = 0;
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const re = /UserError\('(BAD_INPUT|NOTHING_FOUND)', \{ title: '([^']+)' \}\)/g;
    let m;
    while ((m = re.exec(src))) {
      seen++;
      const e = new US.UserError(m[1], { title: m[2] });
      assert.ok(e.action === '' || e.action === US.say(US.errors.CATALOG[m[1]][1]), path.basename(f) + ': ' + m[2]);
    }
  }
  assert.ok(seen > 10, 'expected to find title-only throws, found ' + seen);
});
