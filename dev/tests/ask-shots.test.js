// Ask: “find shots of a red bus” is answered on this computer, with no AI credits; the AI is one press away, and knows
// what was shown when it is asked next. What counts as a plain search is checked here; the screen in ask-shots-ui.js.
const assert = require('assert'), path = require('path');
const { load, test } = require('./harness');
const US = load(['js/tools/40-assistant.js']);
const Q = US.assistant.shotSearch;

test('a plain request to find shots is a search of the footage; the words looked for are what it should show', () => {
  for (const [t, q] of [['find shots of a red bus', 'a red bus'], ['Find me all the clips with people hugging?', 'people hugging'], ['show me footage where there is snow', 'snow'], ['please find the drone shots', 'drone'],
    ['Can you find shots that show the sea at sunset.', 'the sea at sunset'], ['do we have any footage of children playing', 'children playing'], ['search for clips containing a dog', 'a dog'], ['find moments with applause', 'applause'], ['show me the kitchen clips', 'kitchen'], ['find shots of people laughing', 'people laughing']]) assert.strictEqual(Q(t), q, t);
});

test('anything more than a search goes to the AI: work to do, what people say, a place in the edit, something said before', () => {
  for (const t of ['find shots of a red bus and put them on the timeline', 'find shots where Ruth talks about faith', 'find clips of her saying thank you', 'find shots of that', 'find more shots like this', 'find b-roll of a lighthouse', 'find stock footage of London', 'find the best shots', 'find unused clips', 'find funny clips', 'find clips for social',
    'find the interview clips', 'show me the clips in the Drone bin', 'find shots of a bus; then a tram', 'find the theme', 'lines about volunteering', 'cut the silences', 'what is in my footage', 'find shots', 'which shots are missing', 'put the drone shots in a bin', '']) assert.strictEqual(Q(t), '', t);
});

test('in the panel (jsdom): found on this computer without the AI, each shot ready to use; nothing looked at yet goes to the AI as before; the AI is told what was shown', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'ask-shots-ui.js')], { encoding: 'utf8', timeout: 60000 });
  let o; try { o = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch (e) { throw new Error('ask-shots-ui.js gave no result:\n' + (r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); }
  assert.deepStrictEqual(o.errors, []);
  assert.deepStrictEqual([o.found.sent, o.found.rows], [0, ['Bus.mp4', 'Market.mp4', 'Old red bus.mp4']], 'nothing sent; seen, then alike, then by its name: ' + JSON.stringify(o.found));
  assert.ok(/3 moments found for “a red bus”\. /.test(o.found.text.replace('.', '. ')) && /no AI credits were used/.test(o.found.text) && /1 of 3 clips haven’t been looked at yet/.test(o.found.text), o.found.text);
  assert.deepStrictEqual(o.found.buttons, ['Ask Claude Opus 5.6 instead', 'Look at the rest']);
  assert.deepStrictEqual(o.instead, { sent: 1, text: 'find shots of a red bus', aside: true }, 'only when pressed');
  assert.ok(/Nothing in your footage looks or sounds like “a zebra”/.test(o.nothing.text) && o.nothing.sent === 0);
  assert.deepStrictEqual(o.laughing, { cards: 1, plans: 0 }, '“laughing” is Story’s funny moments only when no shots are asked for');
  assert.deepStrictEqual(o.taken, ['find shots where people are laughing'], 'of all the built-in commands’ examples, only the footage search’s own is answered this way: ' + o.taken);
  assert.deepStrictEqual(o.edit, { sent: 1 }, 'more than a search goes to the AI');
  assert.deepStrictEqual(o.unknown, { sent: 1, cards: 0 }, 'no clip looked at yet: the AI tries, as before');
  assert.ok(o.indexed.sent === 0 && /Nothing in your footage looks or sounds like “a giraffe”/.test(o.indexed.text) && /1 of 2 clips haven’t/.test(o.indexed.text), JSON.stringify(o.indexed));
  assert.ok(o.noAI.sent === 0 && /None of your clips has been looked at yet/.test(o.noAI.text) && o.noAI.buttons.join() === 'Look at the rest', JSON.stringify(o.noAI));
  assert.deepStrictEqual(o.stored, { items: ['shots'], aside: 'seen' }, 'kept with the chat');
});
