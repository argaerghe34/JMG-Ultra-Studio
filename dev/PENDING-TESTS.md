# Tests still to run

Released without being tested (the user asked for this). **At the next chance to test – on any computer, in any chat –
run each test below, record the result here, and remove the entry once it passes** (and tick it on the release's
GitHub page). The user asked for this on 23 Nov 2026. Follow the usual rules: only the test project, and only when
Premiere/Resolve isn't in use (ask first).

## 1.3.56.1 – working to the memory there is (released 31 Dec 2026, editors untested at the user's request)
Premiere closed itself (macOS: GUARD_EXC_RECLAIM_ACCOUNTING_FAILURE, in Adobe's usage reporting) three seconds into laying Ask's lines, on a
24 GB Mac that was short of memory. Long builds now go in smaller steps then, and Story reads a string-out once a build (`js/core/memory.js`,
`layersOf` in `jsx/tools/story.jsx`). Unit tests pass; not yet run in an editor:
- **Premiere, Mac:** `node dev/e2e/run.js` 66, 66b, 35, 40-assistant, 45-footagetl. Then the same lines built from a long string-out with
  `US.memory._probe = async () => ({ level: 'critical', free: 0.03 })` and without: the two sequences must be the same.
- **Resolve, Mac:** the same tests with `--resolve`.
- **Windows, both editors:** `await US.memory.read(0)` gives a sensible level; a build with it forced to 'tight'.

## 1.3.56 – animations across the panel, the logo's click and extras (pull request 64)
Tested on 23 Dec 2026 on the Mac, joined with mVFX, on the test projects; this covers 1.3.55's list too:
- ✅ **Premiere 27.0.1:** 58-shell, 53-fit, 35, 40-assistant, 40b, 40e, 75, 22w, 20-silence, 33b, 51-quickfx, 30-safezones, 54–54d. With real
  mouse input: sidebar, tabs, search, a dialog closed and what's under it pressed, button edges, Clappy's six states and a joke, the logo,
  five clicks for the clapperboard, Animations off. All 34 tours, each step's light and card. Pad markers while a sequence plays.
- ✅ **The cost** (`dev/perf/motion.js`, M4 Pro, one core = 100%): at rest and while playing nothing beyond the runs' own spread; 33 clicks in
  12 s: panel +8 to 10, Premiere +6. No late frames. A pad button left waiting for its end used to fade, and cost Premiere and the screen about
  10 each through a whole playback: it blinks now.
- ✅ **Resolve Studio 21.2:** the same tests (without 54c), 45-footagetl, 69-binexport, 33, 33d; the same clicks; all tours.
- **Resolve closed itself twice** in 33b, on the first export after it was opened. Its crash record: SmRecordManager::GetRecord, a render job
  looked up after the panel had taken it off the queue. Jobs now leave the queue ten seconds after they end. Never reproduced on demand (over
  130 exports on 1.3.55 and this version), so watch for it: crash records are in Resolve's Application Support folder, crash_archive.txt.
Still to run:
- **Windows, both editors:** all of the above; the animations on a slower computer, with a heavy sequence playing.
- **By hand:** the light theme with the logo's extras; the tick after a real export of 20 s or more; Ask with a real AI in the editors.

## 1.3.56 – mVFX: pictures, numbers, cut-out freeze frames, whole-film tools (pull request 63)
- ✅ **Premiere 27.0.1, Mac – passed 23 Dec 2026, screen unlocked:** `node dev/e2e/run.js 54`, 4 of 4 (54, 54b, 54c, 54d).
  The first run failed two, and found two faults no unit test could: photos could not be read at all in Premiere's panel
  (Chromium 99 has no `imageOrientation: 'from-image'`), and a freeze jumped lighter than its shot (drawn frames read as
  sRGB: 9.6 off, now 0.5). Both fixed. 54-mvfx itself looked for the Transform effect as "Geometry2"; 27.0.1 says "Geometry".
  Looked at: the cut-out, the marked page, a count-up and a Hebrew name, as exported. The slow push survives a Restyle
  (keys 100, 104). Making a new mVFX track on a sequence that's behind brings it to the front. In the panel, a chosen
  photo is still in the preview after another tab.
- ✅ **Resolve Studio 21.2, Mac – passed 23 Dec 2026:** 54, 54b, 54d. The first run of 54d failed: titles weren't taken off a timeline that isn't the
  open one (DeleteClips refuses it). Fixed.
- Name everyone… with real names from Story, in Resolve: not run (nobody in the test project has a name).
- By hand, on a real interview cut with speakers named in Story: Name everyone… – each name lands while that person is on
  screen; a freeze on a real person (Cut out, Name behind) – look at the hair and shoulders; Page, marked with a real scan
- Windows: the tab opens, the cut-out freeze frames say they need a Mac, a page is marked by dragging a box, a slow photo adds

## 1.3.43.1 – Story: lines built from a sequence keep both picture and sound
- ✅ **Premiere, Mac – passed 23 Nov 2026:** `66-story-layers-frames` passed (6 lines between frames, each with picture
  and sound, no gaps); the same test FAILS on the old code (checked). All 16 Story tests (`run.js 22`) pass.
- Premiere, Windows: `node dev/e2e/run.js 66-story-layers-frames` and `node dev/e2e/run.js 22`
  Expect: every line has a picture and a sound clip that start and end together, no gaps, nothing listed as missing.
- ✅ **Resolve, Mac – passed 15 Dec 2026** (Resolve Studio 21.2.0.6): `66-story-layers-frames` and the Story tests in
  "JMG Ultra Studio Test" (16 pass; two needed their Resolve wording brought up to date first).
- Resolve, Windows: `node dev/e2e/run.js --resolve 22` and `--resolve 66`.
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.43.1

## 1.3.44 – the Premiere Pro MCP: Settings, CEP panel, edit checks, Story transcripts
Tested in Premiere on the Mac on 23 Nov 2026 (`68-mcp-features`, `67-mcp-ask`, Ask 40/40b/40e/40g all pass).
- ✅ **Premiere, Mac – reading a real Premiere transcript through the MCP: passed 15 Dec 2026.** `J001_spoken_interview.mp4`
  was imported into the bin "Test – MCP" and transcribed by Premiere itself (started through the MCP's
  `transcribe_clip_uxp`, so no clicks are needed); `68` part D then listed it with 13 lines, the project not saved.
  An old test change with an unknown outcome had to be acknowledged in the MCP first (the review's AI13).
- **Premiere, Windows** (needs the MCP installed there: `npm install -g premiere-pro-mcp`, set up for Claude Code, its
  UXP plugin and `premiere-pro-mcp --install-cep`): `node dev/e2e/run.js 68` and `node dev/e2e/run.js 67`. Expect Settings
  › Premiere MCP to show both halves connected, and the checks as on the Mac. Without the MCP both tests skip.
- Resolve: nothing changes there (the Premiere MCP is Premiere only).
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.44

## 1.3.45 – Advanced: Timeline Footage and Export from Bin
- ✅ **Premiere, Mac – passed 2 Dec 2026:** `45-footagetl` (3 clips, 0:50 in all, in "Timeline Footage e2e – Footage",
  and the full-length string out) and `69-binexport` (2 clips copied as they are; 2 rendered through Media Encoder –
  one between In 1 s and Out 4 s with 0.5 s handles = 4.03 s, the other whole = 10.03 s – with the clip's own In/Out
  put back afterwards).
- **Premiere, Windows:** `node dev/e2e/run.js footagetl` and `node dev/e2e/run.js 69-binexport`.
- ✅ **Resolve, Mac – passed 15 Dec 2026:** `--resolve footagetl` and `--resolve 69-binexport` in "JMG Ultra Studio Test"
  (2 clips copied, 2 rendered: 4.07 s and 10.07 s).
- **Resolve, Windows:** the same two.
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.45

## 1.3.46 – Markers: Colour the selected clips
Passed in Premiere on the Mac on 3 Dec 2026 (`node dev/e2e/run.js 70-clipcolour`, with Premiere in front and allowed
Accessibility). Still to run:
- **Premiere, Windows:** `node dev/e2e/run.js 70-clipcolour`. The Windows route presses Edit › Label through UI
  Automation (`winScript` in `js/tools/36-clipcolour.js`) and has never run – expect to fix it. Premiere must be the
  front window.
- **Resolve (Mac, then Windows) – still to do by hand** (not run on 15 Dec: no test, and it needs clips selected by
  hand): select clips on the Edit page, press a colour
  and A different colour (needs Resolve 21.0.4+ for `GetSelectedClips`). No Resolve e2e yet.
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.46

## 1.3.46.1 – Story/Ask: building from a cut with split edits
- ✅ **Premiere, Mac – passed 14 Dec 2026:** `66b-story-split-edit` (every line has picture and sound end to end, no gaps;
  `oneHalf` 0 – Premiere 2027 leaves locked tracks alone while it lays a half, so the lock does the job) and
  `66-story-layers-frames` again. The test's own set-up had to be fixed first: laying the picture-only clip cut a hole in
  the sound under it (the review's ST1), so the sound tracks are now locked while it is laid.
- **Premiere, Windows:** `node dev/e2e/run.js 66b-story-split-edit` and `66-story-layers-frames`. Watch for tracks left locked.
- Resolve: not affected (it lays picture and sound separately) – nothing to run.
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.46.1

## 1.3.46.2 – Deliver › Other editors: Final Cut Pro compatibility
- ✅ **Premiere, Mac – passed 14 Dec 2026:** `33e-deliver-other-editors` (out to Final Cut Pro, Premiere and Resolve, with
  EDL and OTIO, and back in from each: 2 clips and 2 markers every time, nothing lost).
- Still to do by hand: send a Premiere sequence whose clips have audio channels switched off to Final Cut Pro through the
  panel, and check Final Cut relinks every clip; then the same with Compatibility mode on.
- ✅ **Resolve, Mac – passed 15 Dec 2026:** `--resolve 33e-deliver-other-editors` (Final Cut Pro, FCP 7 XML, OTIO and EDL
  back in: 2 clips and 2 markers each, nothing lost) and `33e-deliver-titles-resolve`.
- `node dev/e2e/run.js 33e-deliver-other-editors` on Windows (both editors).
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.46.2

## 1.3.47 – Deliver › Other editors: Move the whole project
- **Premiere, Mac – part passed 14 Dec 2026:** with the project tree cut down to the bin "Test – E2E", 23 sequences were
  saved and rebuilt with their bins and markers (the test's sequence was empty – fixed). The full
  `node dev/e2e/run.js 33f-deliver-whole-project` did NOT finish: the test project has 380 sequences, and with the Mac's
  screen locked Premiere stalled after 116 (it leaves a progress window up for every export). Run it again with the screen
  unlocked – or better, make the test cut the tree down itself (the review's TE14).
- 15 Dec 2026, screen unlocked: the full Premiere run was not repeated (the user needed Premiere back).
- ❌ **Resolve, Mac – FAILS, 15 Dec 2026:** `--resolve 33f-deliver-whole-project` stops after about 4 minutes with
  "sequenceInfo … GetSourceStartFrame: Item is not a media". In Resolve 21.2 a timeline with a title, or a clip whose
  Media Pool clip is gone, can't be read at all (`resolve/host/base.js` `itemTimes`; the review's PA7). Fix that, then run
  it again and rebuild the saved folder in Resolve and back; check bins, sequences, markers and the "didn't come
  across" lists.
- Windows (both editors).
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.47

## 15 Dec 2026 – both editors, screen unlocked
Premiere Pro 2027 and Resolve Studio 21.2.0.6 on the Mac, test projects only.
- **Premiere: 58 of 60.** Everything a locked screen had stopped on 14 Dec ran (saves, Media Encoder, the Source Monitor,
  Premiere in front). Fails: `58-shell` (the word "null" in Settings › Premiere MCP – the review's AI12, a real fault) and
  `53-fit` (a false alarm: left-over test chats).
- **Resolve: 55 of 60** – the first full run in real Resolve since 1.3.39. Fails: `33f` and `54-mvfx` (PA7, above),
  `62-english` (the first subtitle runs 0.2 s past the cut – PA8), `54b-mvfx-motion` (the entrance doesn't line up – PA9)
  and `53-fit` (the same false alarm).
- Review findings tried in Resolve: PA1, PA2, PA3 and CU4 all happen (PA3 worse: Selects from a sequence fails outright
  on a timeline with a dissolve). In Premiere: FI6 and ST10 happen.
- Tests brought up to date that day (they had gone stale, not the product): `14-footage`, `58-understand`, `22w`, `22e2`,
  and `67-mcp-ask` is now Premiere only. `50-voices` needed its clips relinked (its interviews live in the temporary
  folder, which macOS empties).
- Resolve on the Mac still has **1.3.39** installed (the tests ran from the development link) – install the current
  Resolve package when the user says so.
- Still owed: Windows (everything above), Final Cut Pro by hand, Colour the selected clips in Resolve by hand, the full
  `33f` in Premiere, and Overnight prep with the screen locked (the review's AI11).

## 1.3.47.3 – paused tabs load only when opened (released untested in the editors, 16 Dec 2026)
Unit tests 1036 of 1036, including dev/tests/paused-lazy.test.js (the panel in jsdom, started as index.html does).
To run in Premiere and Resolve (Mac, then Windows): the panel starts; Advanced › In development lists the six; each
opens as its real tab (not "Opening …"); the full e2e suite still passes (33c/33d load Song Splitter themselves);
Settings › the code that shows hidden tools still puts all six back on the rail after a restart.

## 1.3.47.2 – Resolve fixes from the 15–16 Dec test run (Mac)
Results of running 1.3.47.1 (test project only, dev links):
- **Premiere 2027: the whole suite passes.** 10c, 14-footage and 21-beats fail only after the tests before them
  (they pass alone); one Premiere crash in ExtendScript after 10-selects (10b passed after a restart). 22-story and
  22w-story-proview were out of date (Premiere's own transcripts now come through) and were updated.
- **Resolve 21.2: 44 tests up to 53-fit pass** (incl. 33f, 54b, 62-english, 57-mcselects, 40b–40g). Fixed on the
  way: Beat Cut's extra frame (21-beats), LUTs copied into Resolve's LUT folder (54-mvfx), titles no longer
  ripple-inserted into V1 (54-mvfx), and the light-leak templates that crashed Resolve 21.2 (a Background's Type given as a
  number, 3, instead of FuID "Corner"; found by probe – Text+, JMG Hairline and JMG Film grain inserted, moved and
  deleted fine, JMG Light leak crashed on insert, also without its expression and with its mask first).
- **Then 54-mvfx to 69 pass too (16 of 16, 16 Dec)** – the whole Resolve suite passes. The fixed light leak was
  inserted, moved and deleted by probe without a crash. The test project keeps the old timelines renamed
  "zz old leak – …" (they hold the old leak; deleting them crashes Resolve 21.2 – leave them).
- Opening the test project needs no clicks: with any project open and the panel up, `R.api.GetProjectManager()
  .LoadProject('JMG Ultra Studio Test')` through devEval loads it.
- Runner: a test now fails after `E2E_TIMEOUT` minutes (default 20), or as soon as the editor is gone, and the run
  stops and says where to carry on (`E2E_FROM=…`).

## 1.3.47.1 – review fixes (released untested, 15 Dec 2026)
Full suites run 15–16 Dec – see 1.3.47.2 above; the by-hand items below are still owed.
Pushed and released without any editor run, at the user's request; unit tests 1032 of 1032. Run first: the full
suite in both editors (`node dev/e2e/run.js`, then `--resolve`), then these by hand or by probe:
- **Resolve 21.2** (PA7, PA3, PA1, PA2, CU4, CU8, PA8, PA9): a timeline with a Text+ title, a clip whose Media Pool clip was deleted and a Cross Dissolve – Final Check, Ask › Edit, Selects from a sequence, MC Selects, Other editors, Move the whole project (`33f`, `54-mvfx` should now pass); Ask In 2 s / Out 6 s on a timeline starting at 01:00:00:00, then Out 8 s alone (In stays); Sound Check › Make a copy at −14 LUFS (clip Volume changes); Silence Cut in one pass; subclip of a 50 % clip; `62-english`, `54b-mvfx-motion` (does SetClipProperty('FPS') work?); render with In/Out set.
- **Premiere** (ST1, FI1, FI3, ST6, CU2, CU3, ST3–ST5, ST7, ST10, FI4, FI6, AI12, AI13, UX6): B-roll picture-only on V1/V2 over dialogue on A1 and music on A2 (A1/A2 whole, locks put back); title on the Guides track, then Safe Zones again and Export pack (title stays and exports; does `ti.disabled` work in 2027?); a grade adjustment layer next to Story highlights and Song Splitter layers survives re-run and Remove; a track with sync lock off is named after Silence Cut; Beat Cut with short clips (no black); Ask answer with "line before it"; Ask › Edit with a gap-delete plus a ripple delete, and "slow the first V1 clip to 50 % and delete the last"; Cancel a long Story build; drag a line to the Project panel; Final Check under a PNG title and an adjustment layer; render with Replace on (file renamed in place); Settings › Premiere MCP (no "null"; Check the earlier change… after an interrupted MCP change); Tab to switches in Settings, Space/Enter flip them; `33f` full run now limited to the Test – E2E bin.
- **Both** (AI1–AI4, AI11, TE7): Ollama with a -cloud model pulled – Find models doesn't list it; Save As / rename a nothing-leaves project – the switch stays on; Premiere and Resolve panels open together – the offline switch survives; Overnight with Describe the footage on Claude asks for the limit; Overnight keeps the screen awake; e2e refuses with another project open; Move the whole project stops at the first timeout.
- **Windows** (TE1, TE4, TE5, TE6, TE11, FI8): installer refuses with the dev link in place; in-place update; clip colours read the ticked label; Resolve update with an accented user name; installer from a folder with an apostrophe; OneDrive Documents with long names.
- **Release step** (PA6): the next `dev/monday.sh` run installs the Resolve package too (only with Resolve closed).
- Decided by the user, 16 Dec 2026: **HK4** keep all six paused tabs as they are, but don't load them at start-up
  (done in 1.3.47.3); **HK10** remove merged worktrees and branches (done: 25 worktrees and every local branch but main;
  the user also chose to delete timeline-footage, ui-review-dcbd5e (its UI study is gone) and the three
  test/integration branches); **HK13** split 22-story.js into build/find files later, once the tests have settled (not started);
  **HK14** trim the big test project (not started – needs Premiere and Resolve time; keep "zz old leak – …"
  timelines out of any deletion in Resolve); **HK5** start-up speed left as it is.
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.47.1

## 1.3.48 / 1.3.48.1 – framing; Colour the selected clips
Passed on the Mac, 16 Dec 2026: Premiere `node dev/e2e/run.js 51` (51-quickfx, 51b-framing), 54b-mvfx-motion and
70-clipcolour (now pressed with Premiere's focus away from the Timeline, as from the panel – that was the bug: every
press said the Label menu was greyed out); Resolve `--resolve 51`. Also clicked for real in the panel: Baby Blue on
two selected clips coloured them. Still owed: Windows (the Window › Timelines focus step in winScript is untried).

## 1.3.48.2 – the Transform's Scale Width goes with its Scale Height
Released with unit tests only (22 Dec 2026). To run in Premiere (Mac, then Windows): `node dev/e2e/run.js 51b-framing`
(now fails if height and width differ after a punch-in, Back to 100% or a slow zoom), `54-mvfx` (Push in: both keyed) and
`54c-mvfx-film` (Pan left: now reads the Transform's Position, was Motion's). Then Silence Cut's punch-ins once by hand.
Resolve: nothing changed.

## 1.3.49 / 1.3.49.1 – Claude Opus 5.6 (now the default) and Sonnet 5.6
Unit tests and the browser preview only (22 Dec 2026): no request has been sent to either model yet. To do with a real
key, in Premiere or Resolve: Settings › AI › Models › Opus 5.6, one Ask request and one Find themes; the same with
Sonnet 5.6. Check the answer arrives, and that Settings › What was sent to AI names the model and its cost.

## 1.3.50 – picking the project; the AI menu; the hidden games
Unit tests and the browser preview only (22 Dec 2026), apart from the user playing the games in Premiere on the Mac.
- **Premiere, two throwaway projects open** (never the user's own): pick the other one in the top bar. Does its timeline
  come to the front (`openSequence` on a project that isn't active – undocumented)? Does Story change with it? Click the
  first project in Premiere: the pick must hold. Punch in 110% and Silence Cut on a copy must land in the picked project
  only; so must clips selected in its Project panel. Close the picked project: the panel says so and follows Premiere.
- **Follow Premiere** with two open: does `app.project` change when you click the other project's timeline or Project
  panel? (The user found the panel stayed on the first one until it was reopened.)
- **Games:** no key may reach Premiere while a game is on (C, V, Delete, Space, arrows, Return), and all of them must
  work again in Premiere after Back to work (`registerKeyEventsInterest`, Mac key codes; Windows has its own list, untried).
- **Windows and Resolve:** the top bar's two menus open and read well; the games draw.

## Local model helper fixes and the one model catalogue (branches claude/local-helper-fixes and claude/local-model-catalogue) – released in 1.3.51
Passed on the Mac in Premiere 27.0.1, 22 Dec 2026 (catalogue branch, which holds both): `58-understand`, `61-delivery`,
`10c-selects-fast-look`. In the panel by script: LFM3-VL 2B and the helper downloaded into an empty folder (19 s), four
clips looked at (a real V-Log one described rightly), three asks to two models at once (one helper at a time, “Waiting
for … to finish”), an answer that took 200 s (not cut off; the helper stopped by itself about 3 minutes later), and
Premiere quit and killed in the middle of an answer: the panel's process goes about 7 s after Premiere and the helper
with it. Unit tests also pass on Node 17.7.1 (three quickstart ones fail there on main too). The same three
tests pass in Resolve Studio 21.2 (22 Dec 2026). Quitting Resolve in the middle of an answer first left the helper
running; a small watcher now stops it (gone 2 s after, checked in Resolve again). Still to run:
- **By hand, either editor:** Settings › Vision & listening models: Download LFM3-VL (the licence question first), the
  row for a retired model, and Look again after choosing another vision model.
- **Windows:** the same by hand with Task Manager (the watcher is a hidden PowerShell there: no window may show, and
  `llama-server.exe` must go when the editor is quit in the middle of an answer); Download a model from nothing (the helper is now unpacked in
  `helper-<version>.new\out` and tried with `--version` before it is used).

## 1.3.52 – one button for the models, and free footage search in Ask (23 Dec 2026)
Checked with unit and jsdom tests, in the browser preview, and on 23 Dec 2026 in Resolve Studio 21.2 on the Mac with the real
models: the button pressed in Settings, stopped during the second model, pressed again (it carried on from the part already
here; 3.6 GB in about 45 s), all four ticked and in use. There 71, 74, 75, 14, 58-understand, 58-shell and 10c pass, and Ask found
the right shot in half a second with nothing sent. The same tests pass in Premiere 27.0.1 (14 and 58-understand in a fresh
bin: the test project's own bin held the clips twice, from two checkouts), and changing “Seeing” by hand and back works. Still to run:
- **By hand, Ask with a Claude key** (it costs a little): after a search on this computer, “put the second one on the timeline”
  knows which is meant.
- **Windows:** the same button from an empty models folder (two helper programs are unpacked).
- **Joined with 1.3.51.1:** 75-ask-shots and 58-shell pass in Premiere and Resolve on the Mac (23 Dec 2026). 40-assistant is
  still to run.

## Not in a version yet – finding shots by meaning (js/core/find.js)
Tested on the Mac on 22 Dec 2026 with the real model and helper b12359 outside the editors, and with unit and jsdom tests.
Still to do, in the test project, with EmbeddingGemma 2 downloaded and chosen (Settings › Vision & listening models › Finding shots):
- Premiere and Resolve, Mac: leave the panel quiet until the status line stops saying “works for … of … clips”; then in Ask
  “find moments that look like a face” and the Selects search box: word matches at once, “Looks like it” rows under them;
  something that isn’t there: “Nothing close”. Playback stays smooth while it works.
- Windows: the same; note the seconds per still (`US.settings.get('understand.findSpeed')`) and that it isn’t refused with “doesn’t work properly on this computer”.
- Hours of real footage: how often it shows something that isn’t like the words (the limits in find.js come from 40 photos).

## Quick checks and finding shots by meaning (branch claude/local-new-models, 22 Dec 2026) – released in 1.3.51
Passed on the Mac outside the editors with the real models (LFM3-VL, d1-Omni, EmbeddingGemma 2 on helper b12359): six
test clips in 54 s with each model started once; “Hebrew plaque”, “a man being interviewed” and a Hebrew search found
the right moment; a horse and an aeroplane found nothing.
Passed in Premiere 27.0.1 and Resolve Studio 21.2, 22 Dec 2026: `71-local-models` (new: everything at once), `58-understand`,
`10c-selects-fast-look`, `61-delivery`, and quitting in the middle of an answer. Still to run:
- **By hand:** Settings › Vision & listening models: the five pickers; type “a red bus” in Selects' search and in Ask.
- **Real footage:** a real interview and a real wedding or event, for laughter, applause and false finds.
- **Windows:** all of it.

## Who is speaking: Nemotron 3 Diarization (branch claude/local-speakers, 22 Dec 2026) – released in 1.3.51
Tested on the Mac outside the editors with the real program (NeMo-Speech.cpp 0.3.1, unpacked and tried by the panel's own
code) and model, through Story's own “Tell the voices apart”, on made conversations with known turns (`say` voices,
actors' clips, Hebrew with Carmit). Not yet run in an editor, on Windows or on an Intel Mac, and not on a real interview
(the clips in `dev/test-media` have speech-like noise, no people: it rightly heard nobody). Then `74-speakers` passed in Premiere (15 of 16 lines) and failed in Resolve Studio 21.2 (8 of 16): made voices with
digital silence between them, which the model hears differently when the sound starts a moment later. A soft hiss is now
laid under what it hears; both ways of reading the sound give 16 of 16 outside the editors. To run again in both.
Still to run:
- **Premiere and Resolve, Mac:** `node dev/e2e/run.js 74-speakers` (and `--resolve 74-speakers`), with the model
  downloaded or copies in `dev.modelsFrom`. Then `50-voices-names-proof` with Built-in chosen, to see that today's way is as it was.
- **By hand:** Settings › Vision & listening models: Download Nemotron 3 Diarization (107 MB and its program), the “Who is
  speaking” picker, Story › 1 Interviews › Tell the voices apart; name two, join two, Listen again (both kept), Put the
  speakers back; Stop in the middle; Delete the model (its program goes too).
- **Real recordings:** an interview with two similar voices (the model's weak spot: it can take them for one person), one
  longer than an hour (heard in parts), and real Hebrew or Yiddish with two people. Check that the times still fit: 0.24 s
  off each start and 0.09 s off each end were measured on made conversations.
- **Windows:** the same by hand. The zip's inside (`nemo-speech-0.3.1-windows-x86_64-cpu/bin/nemo-speech.exe`) was read
  from its makers' packaging script, not from the file. No window may show; try a user name with Hebrew letters in it.

## This Mac's own hearing and face finding (js/core/mac-senses.js, branch claude/local-mac-senses) – released in 1.3.51
Tested on 22 Dec 2026 on macOS 27.3 (Apple silicon) outside the editors, with the real sounds and photos
(`dev/bench/mac-senses/README.md`), the panel's canvas in a headless Chromium, and unit tests with stand-ins. Still to run:
- **Premiere and Resolve, Mac:** `node dev/e2e/run.js 73-mac-senses` and `--resolve 73-mac-senses`; then `10b-selects-stills`,
  `10-selects` and `58-understand`. Note whether each editor's panel has its own FaceDetector (the test prints it): this
  Mac's faces are only used where it doesn't.
- **By hand:** Settings › Vision & listening models › What it's doing: the switch, on as it comes; off stops it. Playback
  stays smooth while old clips are topped up in the background. No Dock icon or permission question appears.
- **Other versions of macOS – none tried but 27.3:** 12 (the oldest it is offered on), 13, 14 (no picture quality before 15),
  15, 26, and an Intel Mac. Expect the check to pass, or everything to work as before with one line in the log saying why.
- **Real footage:** an interview and a wedding or event: false laughter, singing and cheering (no real recording tried).
- **Windows:** `73-mac-senses` skips; no switch in Settings; Selects and listening as before.

## Heard moments and shots from the project's own footage (branch claude/local-heard-moments, 22 Dec 2026) – released in 1.3.51
Unit and jsdom tests pass. Matching was tried outside the editors with the real EmbeddingGemma 2, through the panel's own
code, on 22 test clips and 40 photos together: of 38 made-up interview lines with a fitting photo 33 were offered one and
5 nothing (3 of the 41 pictures offered didn't fit); of 60 lines with none, 1 wrongly got something (“standing on stage and
the crowd was cheering”: test clips with the words STAGE and CROWD on them). Nothing has run in an editor yet:
- **Premiere and Resolve, Mac, then Windows:** `node dev/e2e/run.js 72-heard-own-shots` (and `--resolve`), then
  `22f-story-moments`, `22h-story-promo` and `59-brollfinder` again.
- **By hand:** B-roll finder: “From your own footage” above the web results, its three buttons on a row; Story › Build ›
  Make it a promo › Look for shots: tick one, Make the promo: the shot is over its line.
- **Real footage:** how often a line is wrongly offered a shot; laughter, applause and crying in a real interview (the
  quick listener hears five seconds at a time, so a laugh can land on the line beside the right one).

## Listen to delivery on this computer: measured notes and guesses instead of a score (branch claude/local-delivery-notes) – released in 1.3.51
Unit tests pass on Node 26 and 17.7.1. Tried outside the editors with the real d1-Omni 2B on 22 Dec 2026, on computer voices,
acted sentences and the made-up test interview: no wrong guess on 300 lines without a hesitation or a laugh. Still to run:
- **Premiere and Resolve, Mac:** `node dev/e2e/run.js 61-delivery` and `65-best-lines` (and with `--resolve`). Expect: no
  “/5” from a model on this computer; “quieter than usual”, “long pause” and the like in Pro View's Delivery column.
- **By hand:** Story › 1 Interviews › Listen to delivery with no model at all, then with d1-Omni chosen under Quick checks;
  Settings › Listening models for Story reads well at a narrow width; Pro View's filter hides the score choices without Gemini.
- **By hand, with a Gemini key:** listen in the cloud, go back to This computer, reword a line: every other score stays, and
  the card says whose they are. Tell the voices apart: the measured notes are made again by themselves.
- **By hand:** a clip with In and Out whose sound has to be rendered: the notes sit on the right lines.
- **Real footage:** a real interview with two named speakers – do the measured notes agree with the ear? – and real
  hesitation and laughter within speech, for missed and wrong guesses.
- **Windows:** all of it.

## The capability branch as a whole (claude/local-capability, 22 Dec 2026) – what the notes above still asked of the Mac
Run on the Mac with the real models, everything joined, and passed: **Premiere 27.0.1** 71-local-models,
72-heard-own-shots, 73-mac-senses, 74-speakers, 61-delivery, 65-best-lines, 10c-selects-fast-look; **Resolve Studio
21.2** the same without 65-best-lines. Before the last speaker fix, 58-understand passed in both. So where a note above
asks for one of these in Premiere or Resolve on the Mac, it is done. Still to run: 65-best-lines and 50-voices-names-proof
in Resolve, everything by hand, real interviews and events, Windows, Intel Macs, older macOS versions.

## 1.3.51.1 – Clip Finder with Claude, and Ask finding a copy it has just made
Unit tests pass, and Clip Finder's real request was accepted by Opus 5.6 (23 Dec 2026, made-up test interviews, outside
the editors). Not tried in an editor:
- **Premiere and Resolve, Mac and Windows:** *Story › Clips for social* with a Claude model chosen, on the test
  project's interviews. Expect clips with titles and reasons, not “Claude didn’t accept the request”.
- **Premiere and Resolve, Mac and Windows:** in Ask, “put a cross dissolve on every cut”, then “read that copy back by
  its name”. Expect the copy to be read, not “There is no sequence…”.

## 1.3.53 – client notes, Pro View's two rows, readable grey text, the B-roll tab (pull requests 53, 54 and 55)
Tested on 23 Dec 2026 on the Mac, the three joined with 1.3.52, on the test projects:
- ✅ **Premiere 27.0.1:** 35-markers-clips, 35b-client-notes, 22w, 24-broll, 58-shell, 75-ask-shots. By clicking the panel:
  Client notes (paste, read, add), Carry markers, Search every sequence and Pictures of markers; B-roll opens and lists its
  tracks; Home, Podcast; Hide the details; the colours follow Premiere's theme from Darkest to Light and back.
- ✅ **Resolve Studio 21.2:** the same tests and clicks, without the theme.
- ✅ **AI for unclear notes:** one press in Premiere (Claude Opus 5.6, made-up email): 8 notes, all placed sensibly, $0.029.
Still to run:
- **Premiere, by hand:** drag a line from Pro View's two-row table to the timeline. The clip it hands over was checked; the
  drop wasn't, because Premiere's floating window took no simulated clicks.
- **Resolve, by hand:** the AI button for unclear notes.
- **Windows, both editors:** `node dev/e2e/run.js 35` (and `--resolve 35`), 22w, 24-broll; then paste an email in Client notes.
- **A real client email.** Without AI, separate requests on neighbouring lines can still be joined when the first is long.
A note for running 22w: the interview's path must be the one the test project already knows, so run it from the main
checkout, not from a second one.

## 1.3.54 – all of Edit's tabs, a shorter Home, Markers in three views, Settings in four groups (pull requests 56 to 60)
Tested on 23 Dec 2026 on the Mac, all joined, on the test projects:
- ✅ **Premiere 27.0.1 and Resolve Studio 21.2:** 58-shell, 35, 40-assistant, 40b, 22w, 75-ask-shots, 53-fit; in Premiere also
  01-overnight. By clicking the panel (Premiere 1492 px wide, Resolve 440 px): the four Settings groups and links that open a
  section; Story's steps on Home; the main button in view while scrolling (Selects, B-roll finder, Safe Zones); a marker from
  the Pad and from its number key, renamed in the List, At every cut, and Copy as a list after a search.
- ✅ **Nothing lost:** in Premiere, every button and heading in Settings and Markers of 1.3.53 is still there, and all 33 tools
  open. The Classic sidebar works.
- ✅ **Client notes:** the made-up email's six requests stay separate (seen in Resolve).
Still to run:
- **Windows, both editors:** the same tests, and a look at each of the four screens.
- **By hand:** the tour through Home, Markers and Settings.
58-shell leaves the hidden games menu open; close it before looking at the panel.

## 1.3.55 – Ask works by itself, Clappy, the new logo, one place to paste notes (pull requests 61 and 62)
Released on 23 Dec 2026 without running in an editor; tested the same evening with 1.3.56 (above), in Premiere and Resolve on the Mac.
Still to run:
- **Ask with a real AI in the editors** (it was tried with Claude Opus 5.6 on a stand-in Premiere): “put a cross dissolve on every cut” runs
  on a copy without a question; “add the TikTok safe zone guide to my sequence” stops first.
- **Client notes by hand:** New markers on Clips and Both – tick, move, delete; Stop half-way through a long list, then Add again; switch
  sequence and press Move straight away.
- **Windows, both editors.**

