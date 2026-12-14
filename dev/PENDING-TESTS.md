# Tests still to run

Released without being tested (the user asked for this). **At the next chance to test – on any computer, in any chat –
run each test below, record the result here, and remove the entry once it passes** (and tick it on the release's
GitHub page). The user asked for this on 23 Nov 2026. Follow the usual rules: only the test project, and only when
Premiere/Resolve isn't in use (ask first).

## 1.3.43.1 – Story: lines built from a sequence keep both picture and sound
- ✅ **Premiere, Mac – passed 23 Nov 2026:** `66-story-layers-frames` passed (6 lines between frames, each with picture
  and sound, no gaps); the same test FAILS on the old code (checked). All 16 Story tests (`run.js 22`) pass.
- Premiere, Windows: `node dev/e2e/run.js 66-story-layers-frames` and `node dev/e2e/run.js 22`
  Expect: every line has a picture and a sound clip that start and end together, no gaps, nothing listed as missing.
- Resolve (Mac, then Windows) – not yet: the user asked to get Premiere right first (23 Nov 2026): build from a timeline with Story working on it, in "JMG Ultra Studio Test", and check
  each line has picture and sound with no gap or overlap (`node dev/e2e/run.js --resolve 22`).
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.43.1

## 1.3.44 – the Premiere Pro MCP: Settings, CEP panel, edit checks, Story transcripts
Tested in Premiere on the Mac on 23 Nov 2026 (`68-mcp-features`, `67-mcp-ask`, Ask 40/40b/40e/40g all pass), with two gaps:
- **Premiere, Mac – reading a real Premiere transcript through the MCP.** No clip in the test project has a Premiere
  transcript, and the MCP can't import one into a project of more than 512 items. With the screen unlocked: in the test
  project, select `J001_spoken_interview.mp4` (bin "Test – MCP"), right-click › Transcribe (Premiere's own, on this
  computer), wait for it, then `node dev/e2e/run.js 68`. Expect part D to list that clip with its lines and speaker
  (`info.story.found`), and the project not saved.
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
- **Resolve (Mac, then Windows), when the user wants Resolve tested:** `node dev/e2e/run.js --resolve footagetl` and
  `--resolve 69-binexport` in "JMG Ultra Studio Test".
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.45

## 1.3.46 – Markers: Colour the selected clips
Passed in Premiere on the Mac on 3 Dec 2026 (`node dev/e2e/run.js 70-clipcolour`, with Premiere in front and allowed
Accessibility). Still to run:
- **Premiere, Windows:** `node dev/e2e/run.js 70-clipcolour`. The Windows route presses Edit › Label through UI
  Automation (`winScript` in `js/tools/36-clipcolour.js`) and has never run – expect to fix it. Premiere must be the
  front window.
- **Resolve (Mac, then Windows), when the user wants Resolve tested:** select clips on the Edit page, press a colour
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
- `node dev/e2e/run.js 33e-deliver-other-editors` on Windows, and `--resolve` in Resolve.
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.46.2

## 1.3.47 – Deliver › Other editors: Move the whole project
- **Premiere, Mac – part passed 14 Dec 2026:** with the project tree cut down to the bin "Test – E2E", 23 sequences were
  saved and rebuilt with their bins and markers (the test's sequence was empty – fixed). The full
  `node dev/e2e/run.js 33f-deliver-whole-project` did NOT finish: the test project has 380 sequences, and with the Mac's
  screen locked Premiere stalled after 116 (it leaves a progress window up for every export). Run it again with the screen
  unlocked – or better, make the test cut the tree down itself (the review's TE14).
- Then rebuild the saved folder in Resolve ("JMG Ultra Studio Test" only) and back; check bins, sequences, markers and
  the "didn't come across" lists.
- Windows (both editors).
- Release: https://github.com/argaerghe34/JMG-Ultra-Studio/releases/tag/v1.3.47

## 14 Dec 2026 – what a locked screen stopped
The evening run found the Mac's screen locked. Premiere's scripted tests ran (on the test project); Resolve could not be
driven at all (it opens on its Project Manager with a Software Update box in front, and its menus are greyed until both
are clicked). Still owed in Resolve, with the screen unlocked: everything marked Resolve above, plus the review's PA1,
PA2, PA3 and CU4 (`dev/reviews/`, kept on the Mac only). Resolve on the Mac also still has 1.3.39 installed – install
the current Resolve package before testing there.
