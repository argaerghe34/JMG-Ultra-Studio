# Local vision and audio models for Ultra Studio (22 December 2026)

## The short version
- **Looking at footage: change to LFM3-VL 2B** (1.3 GB). On 40 real photos it named 87 of 88 plain things, against 71 for Gemma 4 E2B, which the app uses now. It takes about half the time and never called a spoilt frame usable.
- **Hearing: add d1-Omni 2B** (1.4 GB). It answers short questions instead of writing. It got 92% of everyday sounds right (Gemma 13%, guessing 8%) and 53% of acted emotions (Gemma 17%, guessing 17%).
- **Finding shots: add EmbeddingGemma 2** (0.9 GB). Type what you want to see. It put the right photo first for 40 of 40 English searches.
- **Who is speaking: add NVIDIA Nemotron 3 Diarization** (0.1 GB plus a 7 to 9 MB helper program). Half an hour of sound took 3.5 seconds.
- **Stop showing the 1–5 delivery scores.** Gemma gives almost every line the same answer, whatever the delivery. Show measured loudness, pitch and pauses, with d1-Omni's notes.
- **The models in the app were out of date; the helper program can wait.** The new models all run on the helper people already have.
- **Licence to know about:** LFM3-VL and d1-Omni are free, paid work included, only for people or organisations with under US$10 million of revenue a year. EmbeddingGemma 2 and Nemotron have no such limit.

**How sure is this?** These are small tests on one Apple M4 Pro Mac (24 GB), with public photos, acted voices and computer voices. Real interviews, Windows and Intel Macs have not been tested.

---

## 1. What to use

| Job | Light | Balanced (recommended) | Most capable |
|---|---|---|---|
| Looking | MiniCPM-V 4.7 1B: quick in plain text, weaker on details | **LFM3-VL 2B** | LFM3-VL 2B (see section 2) |
| Hearing | measuring only, no model | **d1-Omni 2B + measuring** | the same; no local model tested judges delivery well |
| Finding shots | words only | **EmbeddingGemma 2** | the same |
| Speakers | – | **Nemotron 3 Diarization** | the same |
| Dictation in English | – | Cohere Transcribe 2.0 nano (0.5 GB) | the same |

| In the app now | Do | Why |
|---|---|---|
| Gemma 4 E2B | keep for listening and dictation, stop recommending it for looking | beaten on accuracy and speed; it does recognise the language and check a transcript |
| Gemma 4 E4B | keep for now, not tested | larger and slower |
| SmolVLM2 500M and 2.2B | stop offering; copies already installed keep working | from February 2025, no newer version |
| `minicpm-v4.6:1b` in Ollama | outdated | 4.7 came out in October 2026; not in Ollama's library on 22 December |
| Helper b12359 | keep for now | runs every new model here; b13368 and later have no Intel Mac build |

## 2. Looking at footage: measured
40 public photos (COCO), one at a time, with the app's own request. Seconds are per photo.

| Model | Things named, of 88 | Seconds | Good frames kept, of 8 | Spoilt frames caught, of 32 |
|---|---|---|---|---|
| **LFM3-VL 2B** (helper b12359) | **87** | **0.8** | 7 | **32** |
| LFM3-Omni 2B | 86 | 1.1 | 8 | 32 |
| Qwen 3.5 2B | 85 | 1.4 | 6 | 29 |
| Qwen 3.5 4B | 87 | 2.8 | 8 | 32 |
| Qwen 3.5 0.8B | 77 | 0.9 | 8 | 32 |
| MiniCPM-V 4.7 1B | 75 | 0.8 | 8 | 32 |
| Gemma 4 E2B (now) | 71 | 1.6 | 7 | 17 |

- Judged by eye, at least 15 of Gemma's 40 descriptions said something wrong, and 1 of LFM3-VL's. Qwen 3.5 0.8B is the quickest but invents things: at least 14 of 40 wrong.
- MiniCPM says "maybe" to spoilt and good frames alike, so its last two columns look better than they are.
- "Things named" is a word count; differences of two or three mean nothing.
- LFM3-VL sometimes fills in "reaction: none". The app now drops those.
- Its maker's best published scores need a slow "thinking" mode (average 71.4, or 62.1 without). It was tested here without.

**Getting the most from it**
- **The answer takes the time, not the picture.** For Gemma, writing was 4.5 of 5.3 seconds. Asked for its answer on one line, it went from 1.33 to 0.70 seconds a still on video clips. LFM3-VL gained nothing from this.
- Smaller stills save nothing: 256, 384 and 512 pixels cost Gemma the same. Keep 512.
- **Show LFM3-VL one still at a time.** Four at once is hardly quicker (0.65 against 0.69 seconds a still) and the words get poor: "same as previous shot". For Gemma, four at once is right.
- **No example answers in the instructions.** Small models copy them: one saw "two women in aprons" in a photo of a bear.
- **Without a graphics chip** (this Mac's processor alone): LFM3-VL 1.3 seconds a still, Gemma 2.1. An ordinary Windows laptop will be slower; not measured.
- **For later:** a newer helper and a 59 MB extra file make Gemma quicker still (0.48 seconds) with the same answers.
- Native video input isn't worth it for everything: it needs ffmpeg and costs about three times one still per 10 seconds. It described a camera move well, so it may suit chosen moments.

## 3. Quick decisions: measured
d1 models choose from answers instead of writing. On 512-pixel stills:

| | d1-Omni 2B |
|---|---|
| "Is a person visible?" | 36 of 36 |
| "Indoors?" | 31 of 32 |
| Names the true fault in a spoilt frame | 32 of 32 |
| Wrongly finds fault with a good frame | 2 answers of 32 |
| Time for one question | about 0.2 s |
| Five questions together | 0.9 s on b12359, 0.3 s on b13604 |

It also calls nearly all dark and blown-out frames blurred. In the app it is asked for the one main fault instead. Number and box questions need helper b13377 or newer.

## 4. Hearing: measured
One short question per clip. Figures are balanced percentages, so guessing scores the "chance" column.

| Question | Clips | Chance | Gemma E2B (now) | LFM3-Omni | d1-Omni |
|---|---|---|---|---|---|
| Everyday sounds, 12 kinds | 60 | 8 | 13 | 68 | **92** |
| Emotion, acted | 60 | 17 | 17 | 28 | **53** |
| Strong or calm feeling | 40 | 50 | 50 | 50 | **70** (measuring alone: 78) |
| Hesitation | 24 | 50 | 63 | 50 | **79** |
| Loudness | 24 | 33 | 33 | 33 | 33 (measuring alone: 100) |

- With 60 clips, 53% could be anywhere from about 40 to 65%. The models may have been trained on these public clips.
- **The way of asking matters as much as the model.** In the app's present flow, Gemma and LFM3-Omni give nearly every line the same answer. LFM3-Omni copied "warm and amused" from an example in our own prompt for 191 of 218 clips.
- **What works:** short closed questions, pieces of about 5 seconds, no transcript. Adding the transcript cut d1-Omni's emotion score from 53 to 35%.
- **Measure what can be measured.** Loudness, pitch and pauses need no model and take almost no time.
- **English dictation:** Cohere nano made 0 to 3% word errors on computer voices, about 70 times faster than real time, and writes down every "um". Expect worse on real speech.
- **Hebrew:** none of the models tested could transcribe it. **Yiddish:** the one candidate found is ivrit-ai's Whisper, not tested.

## 5. Finding shots, speakers and the Mac's own tools: measured

| Tool | Result | Speed |
|---|---|---|
| EmbeddingGemma 2 | right photo first: 40 of 40 in English, 5 of 6 in other languages | 0.08 s a photo, 0.007 s a search |
| Nemotron 3 Diarization | clean computer voices: 4.3% of speech time wrong; hissy one-sentence actor clips: 23 to 36%. Can merge two similar voices | 31 minutes in 3.5 s (15.8 s without graphics) |
| Apple SoundAnalysis (Mac) | laughing 5 of 5, clapping 5 of 5, crying 4 of 5 | 31 minutes in 5.4 s |
| Apple Vision (Mac) | 65 of 67 clear faces when the picture is also looked at in four parts (30 of 67 without); no false faces | about 0.04 s a photo |

Apple's text reading does not list Hebrew.

## 6. What it adds to each tool

| Tool | What changes | Needs |
|---|---|---|
| Selects | spoilt shots are caught; faults are named | LFM3-VL or d1-Omni |
| Describe footage | more accurate and quicker | LFM3-VL |
| Ask, Selects search, B-roll | "find shots of people hugging", without typed descriptions | EmbeddingGemma 2 |
| Moments | real laughter, applause and crying, from the sound | d1-Omni |
| Listen to delivery | hesitation, laughter, and what stands out in loudness, pitch, pace and pauses, instead of made-up scores | measuring, with d1-Omni for the guesses |
| Story, Ask | who is speaking, up to 8 people | Nemotron 3 |
| MC Selects | usability of each camera's cut; little gain for now | d1-Omni |
| Auto Sync | nothing: it matches sound waves, and these models don't help | – |

## 7. Files, licences and where they run

| Model | Files (bytes) | Licence |
|---|---|---|
| [LFM3-VL 2B](https://huggingface.co/LiquidAI/LFM3-VL-2B-GGUF) | LFM3-VL-2B-QAD-Q4_0.gguf (1,049,615,648); mmproj-LFM3-VL-2B-Q8_0.gguf (203,031,872) | LFM Open License v1.0 |
| [d1-Omni 2B](https://huggingface.co/LiquidAI/d1-Omni-2B-GGUF) | d1-Omni-2B-Q4_0.gguf (1,049,625,376); mmproj-d1-Omni-2B-Q8_0.gguf (326,104,416) | LFM Open License v1.0 |
| [EmbeddingGemma 2](https://huggingface.co/ggml-org/embeddinggemma-2-GGUF) | embeddinggemma-2-Q8_0.gguf (309,855,456); mmproj-embeddinggemma-2-Q8_0.gguf (554,821,056) | Apache-2.0 |
| [Nemotron 3 Diarization](https://huggingface.co/nvidia/Nemotron-3-Diarization) | Nemotron-3-Diarization.q8_0.gguf (107,012,128), run by [NeMo-Speech.cpp 0.3.1](https://github.com/NVIDIA/NeMo-Speech.cpp/releases/tag/v0.3.1) | OpenMDW-1.1; helper Apache-2.0 |
| [Cohere Transcribe 2.0 nano](https://huggingface.co/ggml-org/cohere-transcribe-2.0-nano-GGUF) | cohere-transcribe-2.0-nano-Q8_0.gguf (89,564,544); mmproj (383,457,888). Needs a helper newer than b12359 | Apache-2.0 |
| [Qwen 3.5 2B](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) | Qwen3.5-2B-Q4_K_M.gguf (1,280,835,840); mmproj-F16.gguf (668,227,264) | Apache-2.0 |

Checksums of the models being added are in `models-2.json` (it comes with the model list, step 2 below).

- **LFM Open License v1.0** (read in full): commercial use is not licensed at US$10 million of yearly revenue or more. It binds each person using the model, so the app says so before Download. **Qwen 3.5 2B is the alternative without that limit.**
- **Apple silicon:** everything above ran. **Windows without a graphics card:** ready-made programs exist; not tested. **Intel Mac:** llama.cpp stopped publishing builds on [11 December 2026](https://github.com/ggml-org/llama.cpp/pull/34402), so those Macs stay on b12359.

**Left out, and why**

| Model | Reason |
|---|---|
| audeering emotion, Qwen-Audio-3.1-Jev, MobileCLIP 2, CrisperWhisper | not licensed for commercial use |
| emotion2vec+ | licence unclear |
| Ultralytics YOLO | AGPL licence |
| Zencastr laughter | takes coughs for laughs, and needs a runtime that has no Intel Mac files |
| onnxruntime-node | runs inside the panel; both editors' signing rules probably block it (inferred, not tried) |
| LFM3-Audio 2B | mostly weaker than d1-Omni |
| Mistral Multimodal Embed 1B | better published scores, but no confirmed way to run it here |

## 8. What is built, and what to do next

| Step | State on 22 December |
|---|---|
| Helper faults: long answers cut off, stray programs, unsafe updates | built; tested in Premiere and Resolve |
| One model list instead of two, with LFM3-VL | built; tested in both |
| d1-Omni for Selects and sounds; search by meaning | built; tested in both |
| Moments you can hear; B-roll from your own footage | built; tested in both |
| Speaker labels with Nemotron 3 | built; tested in both |
| Delivery notes instead of small models' scores | built; tested in both |
| The Mac's own hearing and sight | built; tested in both |

All of it is in one pull request: [local models](https://github.com/argaerghe34/JMG-Ultra-Studio/pulls?q=head%3Aclaude%2Flocal-capability).

**Recommended next, in this order**
1. **Try it on real interviews and events.** Everything so far was tested on one real clip, public samples and made-up material. The limits for laughter, hesitation and "nothing close" were set on those and will need adjusting.
2. **Test on the Windows PC,** then try the graphics build of the helper there: it should make every model much quicker on most PCs.
3. **Hebrew and Yiddish transcription.** Try NVIDIA Nemotron 3.5 ASR for Hebrew and ivrit-ai's Whisper for both. The speaker program already here can run the first.
4. **A newer helper and Gemma's 59 MB speed-up file:** about a third quicker with the same answers. Intel Macs stay on today's helper.
5. **Short camera moves as video, not stills,** for chosen moments only. LFM3-VL described a move correctly in 2 seconds.
6. **English dictation with Cohere nano:** it needs the newer helper (step 4).

## 9. How it was tested
The test programs are in `dev/bench/local-models/` (vision, audio, specialists), each with instructions for trying another model. Photos and sound clips are public sets and are not in the repository: COCO val2017, CREMA-D (ODbL) and ESC-50 (CC BY-NC, for testing only). Published figures are marked as such above; all others were measured on this Mac on 22 December 2026, while it was also being used, so small speed differences mean nothing.

**Not confirmed:** accuracy on real interviews, real Hebrew speakers, speed on a Windows PC, anything on an Intel Mac, and whether the public clips were in the models' training data.
