# Listening tests for local audio models

Do they hear *how* something is said, or do they read the words? Plain Node, no packages. Nothing here is shipped.

```sh
cd dev/bench/local-models/audio
node make-set.js /tmp/jmg-setA          # test set A: 377 clips made with macOS `say` (4 minutes, Mac only)
M=~/Library/Caches/jmg-model-tests      # models and public clips, fetched separately (samples.json lists the clips)

# a chat model (Gemma 4, LFM3-Omni, LFM3-Audio …)
node bench.js --name lfm3-omni --helper $M/helper/b13368/llama-b13368/llama-server \
  --model $M/lfm3-omni/LFM3-Omni-2B-Q4_0.gguf --mmproj $M/lfm3-omni/mmproj-LFM3-Omni-2B-Q8_0.gguf \
  --set /tmp/jmg-setA --cremad $M/cremad --esc50 $M/esc50

# a decision model (POST /v1/systemone): the same, with --api systemone
```

Useful: `--limit 1` (a minute's try), `--arms short,pair`, `--only emotion,hesitation`, `--flags "--ctx-size 8192"` (replaces
the app's own flags), `--url http://127.0.0.1:8080` (a server that is already running), `--help` (what each arm does).
`transcribe.js` measures word errors, `laughter.js` the ONNX laughter detector. Results land in `results/`; raw answers in `--work`.

The bench takes turns through `/tmp/jmg-model-bench.lock` and lets go at least every 8 minutes. Set `JMG_LOCK_HELD=1`
when another script already holds the turn.

## Reading the tables
- **chance** what guessing gives. **balanced** the average hit rate of the classes: always giving one answer scores chance.
- **favourite** the commonest answer and its share: near 100% means the model isn't listening to that question.
- **auc** does the right answer's probability rank the right clips first, whatever the favourite is? 0.5 = hears nothing.
- **levelled** balanced, after taking each answer's average over the set away (no labels used, but it assumes a mixed set).
- **learned on other voices** a small classifier on the measured numbers (`measure.js`), on the model's probabilities, or both,
  tested on voices left out of the learning.

## What the sets can and can't show
Set A (computer voices) tests energy, loudness, pace, pauses, flat/lively pitch, clean starts and ends, stress, whispering,
number of voices, background sound and language, with the same words in every answer. It can **not** test feelings.
CREMA-D does: 60 acted clips of one sentence; people get 40.9% from the voice alone (chance 16.7%). ESC-50: 60 everyday sounds.
Both are acted or staged: neither is a real interview. ESC-50 is licensed for non-commercial use; never add clips to the repository.
