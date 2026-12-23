# JMG Ultra Studio – how the code fits together

One panel for two editors: a CEP panel for Premiere Pro (tested on 26.5.2, CEP 12: Chromium 99 + Node 17.7, `--mixed-context`, so `require()` works in the page).
No build step, no third-party libraries, no server. Folder = extension.

## Layout
- `index.html` – loads `js/core/{util,platform,store,host,jobs,motion,ui,app}.js`, then the engines `js/core/{time,audio,encoder,dsp,mac-senses,vision,transcript,ai,ai-helper,understand-models,understand,delivery-notes,delivery,find,speakers,mcp}.js` (each if present, in that order), then every `js/tools/*.js` in name order, then `US.boot()`.
- `jsx/host.jsx` – Premiere side (ExtendScript, **ES3**). `jsx/tools/*.jsx` are loaded after it (same engine) and add `UStudio.fn.<name> = function (a) {...}`.
- Everything in the panel hangs off `window.US`.

## Two editors: the platform layer and the Resolve layer
The same panel also runs in DaVinci Resolve Studio as a Workflow Integration plugin (an Electron window, opened from
Workspace › Workflow Integrations). Details and the list of differences: `dev/RESOLVE.md`.
- `js/core/platform.js` – `US.app` (`id`, `name`, `full`, `is('resolve')`, `pickFiles()`, `openUrl()`, `reveal()`) and
  `US.say(text)`. Every text that goes through `US.h`, the status bar and errors is put in Resolve's words there
  ("sequence" → "timeline", "Project panel" → "Media Pool", "Media Encoder" → "Resolve's render queue", menu paths…).
  So: **write text the Premiere way, once.** When a sentence really differs, write
  `US.app.is('resolve') ? '…' : '…'`. Names people gave things (projects, timelines, clips, bins) must never be
  translated: pass them as `US.keep(name)` (a text node `US.h` shows as it is), e.g. `h('div', 'Open: ', US.keep(seq.name))`.
  Text set with `.textContent` doesn't go through `US.say` – use `h()` or call `US.say()` yourself.
- `js/core/host.js` – `US.host.call(name, args)` runs the Premiere command (`jsx/`) or the Resolve command
  (`resolve/host/*.js`, plain Node on Resolve's scripting API). **Same names, arguments and results.** Each tool's
  `hostFns` must exist in both; Home › Check my setup lists any that are missing.
- `resolve/plugin/` – the Electron shell (`main.js`, `preload.js`, `manifest.xml`/`package.json` with `__VERSION__`
  filled in by the build). A `debug` file next to `main.js` opens DevTools port 8892.
- Packaging: `node dev/resolve/build.js` → `dist/JMG-Ultra-Studio-Resolve-<version>.zip` with installers from
  `dev/resolve/installer/`. Same version as Premiere (`CSXS/manifest.xml`), released together.

## Rules (the user asked for these explicitly)
1. **Same look everywhere.** Build screens only from `US.ui` (`toolView`, `card`, `field`, `slider`, `toggle`, `segmented`, `select`, `sourcePicker`, `timeline`, `list`, `stats`, `note`, `empty`, `actionButton`, `button`). No new colours: use the CSS variables in `css/app.css`. Add CSS only if a component truly doesn't exist, in a clearly labelled block at the end of app.css.
2. **Always show what's happening.** Anything over ~1 s runs in `US.jobs.run({title, tool}, async job => …)`. Call `job.set({who:'premiere'|'computer'|'ai', msg})`, `job.progress(fraction, 'Analysing clip 3 of 12 · C003.mp4')` and `job.check()` (honours Stop) inside loops. Return `{summary: 'short plain result'}`.
3. **Plain errors only.** Throw `new US.UserError(CODE, {title, action, detail})`. `title` = what went wrong in plain words, `action` = the one thing to do next, `detail` = techy stuff (hidden behind "Details"). Codes are in `js/core/host.js` (`CATALOG`). Never show raw exception text.
4. **Never wreck the user's work.** Tools that change a sequence make a copy first (`cloneSequence`) or build a new one (`newSequence` + `placeClips`). New bins go under `JMG Ultra Studio/…`. Source clips' in/out points are restored by `placeClips`.
5. **Simple names.** Tool names are plain ("Selects", "Silence Cut"); only the product is "JMG Ultra Studio". UI text is short, friendly British English ("colour", "analyse").
6. **Not overly complex.** Each tool: a "Works on" picker, a few settings (presets first, advanced settings in a closed `ui.section`), one big primary button, then results with follow-up buttons.

## Motion (the user asked for it on 23 Dec 2026: “smooth, dynamic, satisfying”, never “at the cost of performance”)
`js/core/motion.js` (`US.motion`) and the `--t-…` / `--e-…` variables in `css/app.css`. The controls in `US.ui` move by themselves.
- **The change happens at once; the movement follows.** Never wait for an animation, or keep state in one. Anything can be interrupted.
- Only `transform` and `opacity` move (small colour changes on a control are fine). Change the layout once, then `US.motion.glide(() => rows, change, { key })` lets rows glide from where they were – `key` when the rows are made anew. `fold` opens something in place, `slide` moves a “chosen” mark, `leave` lets something go, `enter` brings in, `count` counts a number.
- `US.arrive(root, from)` brings in a screen or page the person went to (its first few blocks in sight); `US.openFrom(tile, id)` opens a tool from a tile and takes the icon along; `US.audioKit.arrive(box, draw)` shows results that have just been made, `sweep(strip)` uncovers a strip. None of them on a redraw.
- Times: `tap` 90 ms, `quick` 140, `move` 200, `settle` 280, `reward` 420 (only for something finished). `spring` is for small things.
- Entrances only when something is new or the person asked for it – never on a redraw, a poll, a job’s progress, scrolling or during a drag.
- Nothing loops unless a job is running. Settings › Layout › Animations (`ui.motion`) and the computer’s “reduce motion” switch it all off: `US.motion.on()`, and `:root.still` for the styles.
- `dev/tests/css-motion.test.js` checks the rules.

## Registering a tool
```js
US.tools.register({
  id: 'silence', name: 'Silence Cut', short: 'Silence', icon: 'silence', group: 'cut', order: 20,
  blurb: 'Removes pauses from interviews. Works on a copy.',
  hostFns: ['myHostFn'],            // checked by Home › Check my setup
  create() { const v = US.ui.toolView({...}); …; return { el: v.el, onShow() {}, onHide() {} }; }
});
```
Groups: `find` (Find the good bits), `cut` (Cut faster), `finish` (Finish & deliver). Icons: see `US.icon` in util.js (add a path there if needed).

The rail (js/core/app.js): `US.PLACES` – Home, Story, Edit (`cut`), Deliver, Advanced, and Ask at the bottom. A tool joins a place with `place: 'cut'` or by its group (`find` → Story, `cut` and `finish` → Edit); `US.ADVANCED_TOOLS` and `US.PAUSED_TOOLS` (Advanced › In development) are opened from Advanced. Every tab gets a ☆ that puts it on the rail (`US.favs`), and the rail's order is the person's own (`US.railOrder`) – both in this computer's settings.

A Settings section from your own file (no edit to 99-settings.js): `US.settingsSections.register({ id, title, order, create() { return element; } })` – Settings shows it as a closed dropdown under AI, in `order`; `US.tools.open('settings', { section: id })` opens it.

Adding children that may be `null`: use `h(...)` or `US.append(el, [a, cond ? b : null])`. The DOM's own `el.append(null)` writes the word “null” on screen.

## Actions (for the Assistant)
Register what the tool can do with `US.actions.register({ id:'silence.cut', tool:'silence', title, describe, params:{…}, examples:[…], match(text){…}, changes:true, run: async (params, job) => ({summary}) })`. The tool's own button should call the same code. `match(text)` is the offline parser: return params if the sentence is clearly for this action, else null.

## Premiere side (ExtendScript)
- ES3 only: `var`, no arrow functions, no `let/const`, no `Array.prototype.forEach/map/indexOf`, **never** a reserved word as an object key or after a dot (`{in: 1}` breaks everything – write `{'in': 1}`). Native `JSON` exists. Run `node dev/check-jsx.js` after every change.
- Use helpers exported by `UStudio` (`needItem`, `needSeq`, `ensureBin`, `walk`, `itemInfo`, `secToTicks`, `ticksToSec`, `framesToTC`, `secToFrames`, `openAndQE`, `err`).
- Verified in Premiere 26.5: `createNewSequenceFromClips`, `track.overwriteClip(item, seconds)` (brings linked audio), `projectItem.setInPoint/setOutPoint(sec, 4)`, `markers.createMarker(sec)` + `.end/.name/.comments/.setColorByIndex`, `qeSeq.extract(tcIn, tcOut)` (ripple-removes across all tracks; timecode strings), `seq.exportAsMediaDirect(path, epr, 0)` (may throw even on success – check the file), `qeSeq.exportFramePNG(tc, pathWithoutExt)` (~120 ms), `getProjectColumnsMetadata()` (duration in ticks, `VideoInfo` "W x H (par)", `AudioInfo`). `qe.project.getSequenceAt()` throws – open the sequence and use `getActiveSequence()`.
- Marker colours 0–7: green, red, purple, orange, yellow, white, blue, cyan. Label colours 0–15: see `US.ui.LABELS`.

## Panel side facts
- `<video>` decodes H.264/AAC MP4 (and H.264 MOV usually); **not** HEVC or ProRes. Seeking a 1080p H.264 file: 4–110 ms. `FaceDetector` exists only with `--enable-experimental-web-platform-features` (in our manifest) – feature-detect it.
- `OfflineAudioContext.decodeAudioData` can't decode MP4/AAC here – use `US.audio.forItem()` (Premiere renders a 16 kHz mono WAV, ~0.4 s per minute of sound) or `US.audio.readWav()` for WAV files.
- Cache per-media analysis with `US.cache.cached(kind, mediaPath, version, compute)`.
- Footage and AI: text through `US.ai.json`/`text`; stills only with the project's stills switch; sound only through `US.ai.media`, which checks the project's choice itself – “Cloud” in Vision & listening models (`US.ai.mediaOn()`), or, for Story › Listen to delivery, its own separate consent (`US.ai.deliveryOn()`, sent with `purpose: 'delivery'`). A project set to “nothing leaves this computer” always refuses. Cloud listening never runs in the background.
- Quick checks: `US.models.decide({stills, sounds, state, questions, job, feature})` asks the model chosen for Quick checks set questions (yes/no, one of a list, a score) and gives probabilities, never words; on this computer only. Limits are set per question and kept in one place: `QUICK` in `js/tools/10-selects-look.js`, `HEAR` in `js/core/understand.js`, `GUESS` in `js/core/delivery-notes.js`.
- `js/core/delivery.js` – `US.delivery`: how each interview line is said and the words the transcript got wrong, per media file (cache kind `delivery`, travelling copy “<project> – Delivery.json”). On this computer there is no score: `js/core/delivery-notes.js` (`US.deliveryNotes`) measures what stands out (`FACTS`, no model) and asks the quick-checks model set questions about a line's sound (`GUESS`); both sets of limits are there, with what they were set on. Only Gemini's answers have a 1–5 score. `US.delivery.note(line)` is the bracketed note `US.transcript.aiRow` and `US.storyContext.row` append – '' when off. Screens: `js/tools/22-story-delivery.js`. A model on this computer is asked what it hears before it sees the lines (`listenPiece`), and has a hearing check per model and version (`delivery.hearing` in settings): never score a line the model didn't hear.
- `js/core/mac-senses.js` – `US.macSenses`: what macOS itself can hear (laughter, applause, cheering, crying, music, singing) and see (faces, picture quality), asked through `/usr/bin/osascript`: no download, nothing sent, one hidden low-priority process at a time, checked once per macOS version. Always optional: every caller gets `null` on Windows, when switched off or when anything fails, and must then do what it did before. Scores: `dev/bench/mac-senses/`.
- `js/core/find.js` – `US.find`: finding shots by meaning with a small model in our own helper (use `find` in the catalogue). Rows of numbers per media file in the cache kind `find` (never in the project's folder), built by `US.understand`'s quiet queue and Overnight prep, searched in plain JavaScript. It asks through `US.ai.helper` (`js/core/ai-helper.js`: this computer only, with its line in What was sent to AI – one for a whole run of building, one for each question). Search through `US.understand.search` (words first, then what looks or sounds alike) or `US.find.search`.
- `js/tools/14-ownshots.js` – `US.ownShots`: shots from the project's own footage through `US.find` – `look(words)` (never throws; `sentence()` says how it went), `question(line)` (what to look for to cover a line, no AI; '' when nothing in it can be seen), `offer()` (interviews, shots used nearby and weak matches left out) and `row()`. Used by the B-roll finder and Story's promo; a chosen shot goes in through `US.broll.cover`'s `chosen`. Nothing is ticked or placed by itself.
- What was heard in Story › Moments: `US.storyMoments.detect(…, { heardOf })` reads the kept sounds; a moment only the sound makes says so and is never sent to an AI (`heardOnly`).
- `js/core/speakers.js` – `US.speakers`: who is speaking when (use `speakers` in the catalogue), for Story's “Tell the voices apart”; its built-in way (`js/tools/22-story-voices.js`) is used when the model isn't here or chosen. The model names its own program (`runtime`, one of the catalogue's `runtimes`): `US.models.runtimeOf(model.runtime)` installs, updates and removes it like the helper, and `US.models.track` keeps it from outliving the panel. Turns are kept per media file (cache kind `speakers`).
- `js/tools/22-story-english.js` – `US.storyEnglish`: the language of an interview from its letters, English per line id through `US.ai.json` (text only; kept in `projects/<hash>-english.json` and “<project> – English.json”), the English transcript, subtitles for an interview and – through Story's `timelineTranscript` and the `storyCaptions` command – for a sequence. `US.transcript.deliveryNote(line)` appends its `[English: …]` too.

## Testing
- `dev/link-dev.sh` points Premiere at this folder and installs the dev helper (undo with `dev/unlink-dev.sh`). Restart Premiere after linking.
- `dev/build.sh` checks syntax, runs the unit tests and builds `dist/` (installer zip). `node dev/e2e/run.js` runs the end-to-end tests in real Premiere (needs the dev link).
- `dev/cep.js <port> jsx|js|shot|reload <file>`: port 8890 = the panel, 8891 = dev helper. `js` runs page JavaScript (awaited; `return` a JSON-able value). `jsx` runs ExtendScript in the panel's engine.
- `dev/restart-premiere.sh $PWD/dev/cep.js` restarts Premiere on the test project and opens the panel (only needed after manifest changes).
- Test media with ground truth: `dev/test-media/` (see its README.md). Test project: `dev/test-project/UltraStudioTest.prproj`.
- Resolve: `dev/resolve/link-dev.sh` (Windows: `dev/win/link-dev-resolve.ps1`) links Resolve to this folder with port 8892;
  `node dev/cep.js resolve js|call|shot|reload …` and `node dev/e2e/run.js --resolve` (only in the test project
  "JMG Ultra Studio Test"; a test with a `// premiere-only` line is skipped there). Ask before driving Resolve.
- Pure logic (DSP, parsers, scoring) gets Node unit tests in `dev/tests/*.test.js` (run with `node dev/tests/run.js`); load panel modules with `dev/tests/harness.js`, which fakes `window`/`US`.
