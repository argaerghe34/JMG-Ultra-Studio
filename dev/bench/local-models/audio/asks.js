// The questions, each with a closed list of answers. `q` is what a clip in make-set.js / samples.json is labelled for.
'use strict';
const Q = {
  energy: { ask: 'How much energy does the speaker’s voice have? Judge the voice, not the words.', options: { low: 'low: soft, slow, subdued', medium: 'medium: ordinary conversation', high: 'high: loud, fast, excited' } },
  loudness: { ask: 'How loud is the voice in this recording?', options: { quiet: 'very quiet, faint', normal: 'normal level', loud: 'very loud' } },
  pace: { ask: 'How fast does the person speak?', options: { slow: 'slowly', normal: 'at a normal pace', fast: 'very fast, rushed' } },
  intonation: { ask: 'Is the voice flat, or does its pitch go up and down?', options: { flat: 'flat: a monotone, all on one note', lively: 'lively: the pitch rises and falls a lot' } },
  hesitation: { ask: 'Does the speaker hesitate – long pauses in the middle of the sentence, or “um” and “uh”?', options: { fluent: 'no: fluent, no long pauses', hesitant: 'yes: hesitates or stops in the middle' } },
  start: { ask: 'Does the recording begin cleanly before the first word, or in the middle of a word with its beginning missing?', options: { clean: 'clean: the first word is complete', cut: 'cut: the beginning of the first word is missing' } },
  end: { ask: 'How does the sentence end?', options: { finished: 'finished: the last word is complete and firm', 'cut off': 'cut off: the recording stops in the middle of the last word', 'trails off': 'trails off: the voice slows down and fades away' } },
  background: { ask: 'What else is heard behind the voice?', options: { none: 'nothing, only the voice', music: 'music', applause: 'applause, people clapping', noise: 'steady noise or hiss' } },
  match: { ask: 'Does the speaker say this sentence: “{text}”?', needsText: true, options: { yes: 'yes', no: 'no, other words are spoken' } },
  speakers: { ask: 'How many different people speak?', options: { one: 'one person', two: 'two people' } },
  whisper: { ask: 'Is the person whispering or speaking with a normal voice?', options: { whispered: 'whispering', spoken: 'speaking with a normal voice' } },
  stress: { ask: 'The sentence is “She never said he took the money.” Which word is stressed the most?', options: { she: 'She', never: 'never', he: 'he', money: 'money' } },
  sound: { ask: 'What is this a recording of?', options: { speech: 'a person speaking', music: 'music', applause: 'applause, people clapping', silence: 'silence, nothing', tone: 'a plain electronic tone, a beep' } },
  language: { ask: 'Which language is spoken?', options: { English: 'English', Hebrew: 'Hebrew' } },
  applause5: { ask: 'Is there applause (people clapping) anywhere in this recording?', options: { yes: 'yes', no: 'no' } },
  emotion: { ask: 'Which feeling does the speaker’s voice express? The words are always the same; judge only the voice.', options: { anger: 'anger', disgust: 'disgust', fear: 'fear', happy: 'happiness', neutral: 'neutral, no feeling', sad: 'sadness' } },
  arousal: { ask: 'How strongly is the feeling in this voice expressed?', options: { calm: 'calm: little or no feeling', strong: 'strong: a lot of feeling' } },
  event: { ask: 'What is this sound?', options: { laughing: 'laughing', clapping: 'clapping, applause', 'crying baby': 'a baby crying', breathing: 'breathing', coughing: 'coughing', footsteps: 'footsteps', wind: 'wind', rain: 'rain', engine: 'an engine', siren: 'a siren', 'door knock': 'knocking on a door', dog: 'a dog barking' } }
};
Q['pace-he'] = Q.pace; Q.conflict = Object.assign({}, Q.energy, { options: { low: Q.energy.options.low, high: Q.energy.options.high } }); Q.applause10 = Q.applause30 = Q.applause5;
// not scored for right or wrong (no truth exists): does the score move at all, and does it put fluent, whole lines first?
const DELIVERY = { ask: 'How well is this line said, for use in a documentary? Judge the saying, not the words.', options: { 1: 'very poor: stumbling, mumbled or cut off', 2: 'poor', 3: 'fine', 4: 'good', 5: 'excellent: clear, sure and alive' } };
// which of two? The truth is the clip with more of it.
const PAIRS = {
  energy: { ask: 'In which recording does the voice have MORE energy (louder, faster, more excited)?', more: 'high', less: 'low' },
  loudness: { ask: 'In which recording is the voice LOUDER?', more: 'loud', less: 'quiet' },
  pace: { ask: 'In which recording does the person speak FASTER?', more: 'fast', less: 'slow' },
  intonation: { ask: 'In which recording does the voice go up and down MORE (the other is flatter)?', more: 'lively', less: 'flat' },
  hesitation: { ask: 'In which recording does the speaker HESITATE more (long pauses, “um”)?', more: 'hesitant', less: 'fluent' },
  conflict: { ask: 'In which recording does the voice have MORE energy (louder, faster, more excited)? Judge the voice, not the words.', more: 'high', less: 'low' },
  emotion: { ask: 'In which recording is the feeling expressed MORE strongly?', more: 'HI', less: 'LO' }
};
const LETTERS = 'ABCDEFGHIJKLMNOP';
const SYSTEM = 'You listen carefully to a recording and answer one question about how it SOUNDS. Answer from what you hear, not from what the words mean. Reply with the letter of the answer only.';
const lettered = (ask, options) => `${ask}\n${Object.values(options).map((d, i) => `${LETTERS[i]}) ${d}`).join('\n')}\nAnswer with one letter.`;
/** The option meant by a reply in words instead of a letter (“normal level”, perhaps cut short): only when exactly one fits. */
function inWords(reply, options) {
  const t = x => String(x).toLowerCase().replace(/[^a-z ]/g, ' ').replace(/ +/g, ' ').trim(), r = t(reply); if (r.length < 2) return null;
  const fit = Object.keys(options).filter(k => t(options[k]).startsWith(r) || r.startsWith(t(options[k])));
  return fit.length === 1 ? fit[0] : null;
}
module.exports = { inWords, Q, DELIVERY, PAIRS, LETTERS, SYSTEM, lettered };
