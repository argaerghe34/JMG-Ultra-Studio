# Specialist tests: speakers, sounds, faces

Small tests of the small models, apart from the general vision and audio benches next door. Nothing here is part of the app.
Needs a Mac, Node 17+, ffmpeg and Python 3. Test material is not in the repository: 40 COCO photos, 60 ESC-50 sounds and
60 CREMA-D clips (see `../audio/samples.json`), NVIDIA's `nemo-speech` 0.3.1 and `Nemotron-3-Diarization.q8_0.gguf`.

| File | What it does |
|---|---|
| `turn.sh` | waits for the shared one-model-at-a-time lock, runs a command, gives the lock back |
| `dialogue.js` | makes conversations with known turns from macOS `say` voices and CREMA-D actors, plus silence, hiss, music and half an hour |
| `diarize.js` | runs `nemo-speech diarize` over them and scores speakers, turns, edges, speed and memory; `--rescore` and `--trim` need no model |
| `events.js` | puts real laughs, claps and cries between spoken turns, or real clapping between songs |
| `sound.jxa.js` | Apple SoundAnalysis through `osascript`; `0.5@1` = half overlap, 1 s windows |
| `score-sound.py` | scores those; last argument is the window length |
| `vision.jxa.js` | Apple Vision through `osascript`: faces, eye points, face quality, picture quality, text |
| `make-truth.py`, `faces-truth.json` | the faces and quality seen by eye, written before the test ran |
| `tiles.sh`, `score-faces.py`, `score-tiles.py` | four overlapping crops for small faces, and the scoring |
| `results/` | the scores; `diarization-trimmed.json` has 0.24 s off each start and 0.09 s off each end |

    node dialogue.js /tmp/talk <cremad> ../../../test-media/audio
    ./turn.sh node diarize.js <nemo-speech> <model.gguf> /tmp/talk out.json --keep --modes wide,widecpu
    ./turn.sh osascript -l JavaScript vision.jxa.js 2 faces,aesthetics <photos>/*.jpg > vision.json
