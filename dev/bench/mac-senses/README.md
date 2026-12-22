# This Mac's own hearing and face finding: scores

`bench.js` runs `js/core/mac-senses.js` itself (the 3 s windows decide, the 1 s windows place the edges) next to the
built-in listener. The sounds and photos are public but not in this repository: 60 ESC-50 sounds (12 kinds, 5 of each),
60 CREMA-D clips of acted speech, 40 COCO photos with the faces marked by eye before the test.

Measured on 22 Dec 2026, M4 Pro, macOS 27.3 (Darwin 27.3.0), outside the editors:

| | This Mac | Built-in listener | d1-Omni (a 2B model, asked which of 12) |
|---|---|---|---|
| Laughing found | 5 of 5 | 0 of 5 | 5 of 5 |
| Clapping found | 5 of 5 | 1 of 5 | 5 of 5 |
| Crying baby found | 5 of 5 | 0 of 5 | 5 of 5 |
| Wrongly heard in the other clips | laughter 1 (a fussing baby), music 1 (a siren), cheering 1 (in a clapping clip) | music 29, applause 4 | – |
| 60 clips of acted speech | nothing made up | nothing made up | – |
| 15 real laughs, claps and cries between spoken turns | 15 found, 0 made up | 0 found | – |
| …start off by (median) | 0.19–0.27 s | – | – |
| …end off by (median) | 0.15–0.71 s | – | – |
| 3 bursts of real clapping between songs | 3 found, 0 made up | 0 found | – |
| 31 minutes of sound | 13 s, 92 MB | 3 s | – |

The d1-Omni figures come from a separate test in which it chose from a list of twelve, so they aren't a like-for-like comparison.

- Faces: 64 of 67 clear faces, 1 of 35 tiny or turned-away ones, none made up; 1.4 s for 40 photos, each with four crops.
- Picture quality: a photo marked “keep” scored above one marked “drop” in 100 of 104 pairs.
- `concert_set.wav`'s applause is made from noise and isn't heard as applause (the built-in listener finds it, and its
  result stays); its speech-like “talk” and `I001_interview.mp4`'s made-up voice are heard as music. Real speech wasn't.
- A 440 Hz tone and a 50 Hz hum are “music” to Apple's classifier; `steady()` leaves them out.

Five clips a kind is a small sample. Not tried: real interviews, real singing or cheering, other versions of macOS, Intel.
