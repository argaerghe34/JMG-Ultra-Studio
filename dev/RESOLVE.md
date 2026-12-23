# JMG Ultra Studio for DaVinci Resolve – how it works

Started 28 Oct 2026. The user asked for "a complete version for DaVinci Resolve with feature parity, on GitHub", and
that **every change from now on lands in all versions at once** (Premiere on Mac and Windows, and Resolve).
Six tools are paused in every version (`US.PAUSED_TOOLS` in `js/core/app.js`, shown under Advanced › In development):
Colour, Camera Switch, B-roll, Sound Check, Memory Box and Song Splitter. Their code stays. Colour and Camera Switch
have no Resolve layer until they come back; B-roll, Sound Check, Memory Box and Song Splitter do have Resolve commands
(`resolve/host/broll.js`, `audio.js`, `memorybox.js`; Song Splitter uses the shared audio and edit commands). Sound
Check sets clip volume only from Resolve 21.1 (on 20 it says what to change instead) and never keyframes it.

## One panel, two editors
- **Resolve Studio (paid) only.** Its *Workflow Integration* plugins are Electron windows running HTML/JS, opened from
  **Workspace › Workflow Integrations › JMG Ultra Studio**. The free Resolve has no plugins. This Mac has Resolve
  Studio 20.3.1. The API reference is in
  `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting/README.txt` (Windows:
  `%PROGRAMDATA%\Blackmagic Design\DaVinci Resolve\Support\Developer\Scripting\README.txt`).
- **The panel is shared:** `index.html`, `js/`, `css/` and `assets/` are the same files in both editors. What differs:
  - `js/core/platform.js` → `US.app` (`id`, `name`, `full`, `is()`, `pickFiles()`, `openUrl()`, `reveal()`) and
    `US.say(text)`, which puts on-screen text in Resolve's words ("sequence" reads "timeline", "Premiere" reads
    "Resolve", "Project panel" reads "Media Pool"…). `US.h`, the status bar, errors and pickers pass text through it, so
    tools write one sentence. Write **new** text the Premiere way; when an instruction really differs (menus,
    "right-click › Proxy"), write `US.app.is('resolve') ? '…' : '…'`.
  - `js/core/host.js` → `US.host.call(name, args)` runs the ExtendScript command (`jsx/`) in Premiere, or the Resolve
    command (`resolve/host/`) in Resolve. **Same names, same arguments, same results.**
- **The Resolve layer:** `resolve/host/index.js` connects (via Resolve's `WorkflowIntegration.node`, copied next to
  the plugin by the installer) and gathers every `resolve/host/*.js`. Each module is
  `module.exports = (R) => ({ commandName(args) { … } })`, may be `async`, and runs one at a time.
  `resolve/host/base.js` (`R`) has the shared helpers: Media Pool index and ids, `itemInfo` (Premiere-shaped), bins,
  timelines, seconds ↔ frames, `clipInfo` (end frame exclusive for timelines – see "Measured" below), `itemTimes`, markers (Ultra Studio's ids live in a
  marker's `customData`; Resolve allows one marker per frame), colour maps, and `R.err(CODE, detail, title, action)`.
- **Plugin shell:** `resolve/plugin/` (manifest.xml, package.json, main.js, preload.js). `main.js` opens the window
  with Node in the page (Blackmagic's "compatibility mode") and answers file dialogs over IPC. A file called `debug`
  next to it opens the DevTools port **8892**, so `dev/cep.js 8892 js …` and the e2e runner work as with Premiere.

## Conventions for Resolve commands
- Times are **seconds**: media time for clips (from the media's first frame), and from the timeline's start for
  timelines (`R.tlSec` / `R.tlFrame`; Resolve timelines usually start at 01:00:00:00 = frame 86400 at 24/25 fps).
- Ids: `GetUniqueId()` of Media Pool items, folders, timelines and timeline items.
- `addSequenceMarkers({seqId, markers, where})` honours **Settings › Markers** (`'sequence' | 'clips' | 'both'`) as
  in Premiere: a clip marker's id is `clip:<item id>:<guid>`, and `removeSequenceMarkers` removes both kinds.
- AppendToTimeline works on the **current** timeline: `R.open(tl)` first. Tools that change a timeline work on a
  copy (`DuplicateTimeline`) or build a new one, exactly as in Premiere.
- Never leave Resolve on a different page or Media Pool folder than you found it, unless the tool's job is to show
  something.
- Plain errors only (`R.err('NO_SEQUENCE')`, etc.). Raw Resolve failures go in `detail`.
- Unit tests: `dev/tests/resolve-*.test.js` against `dev/tests/resolve-fake.js`, a small in-memory stand-in for
  Resolve's API. The fake follows the README; what it can't prove is checked by the e2e tests in real Resolve.

## Where Resolve's API differs, and what we do (keep this list honest)
| Premiere feature | Resolve |
|---|---|
| Source Monitor cue/play (Story "play this line") | No API to drive the Source Viewer. The panel plays the line itself (in-panel player); the clip is selected in the Media Pool. |
| Media Encoder queue | Resolve's Render Queue (`AddRenderJob`, `StartRendering`, `GetRenderJobStatus`); Deliver presets are Resolve render presets. |
| Render a clip's sound for analysis | Read from the media files in the panel (`US.audio.fromFiles`, js/core/audio.js; Settings › Listening to sound, `audio.fromFiles`, on by default): the layout from `sequenceInfo` (switched-on tracks or the soloed one, enabled clips, source In, speed, timeline place) or `itemInfo` + `audioClipRange`, each file read as a plain WAV, else with ffmpeg (`-copyts`, `aresample=async=1:first_pts=0`: samples where Resolve plays them), else Electron's `decodeAudioData`; written as a 16 kHz mono float WAV of the same length. Nested timelines, compound/generated clips, offline or unreadable files, and the loudness preset (Sound Check) fall back to `renderAudio`: a temporary audio-only render ("Audio Only" preset, 48 kHz, turned into a WAV) of a scratch timeline, deleted afterwards. Clip volume/fades aren't heard either way (not readable by script). |
| Stills of a clip the panel can't decode (Footage) | `exportFrame({id, times, outBase})`: the clip on a scratch timeline (video only), one `ExportCurrentFrameAsStill` per time, timeline/page/playhead put back, scratch deleted. |
| Subclips | `MediaStorage.AddItemListToMediaPool([{media, startFrame, endFrame}])`. |
| Ripple-extract ranges (Silence Cut, fillers, Take Sets, Song Splitter copies) | Rebuild on the copy (`resolve/host/rebuild.js`, 1.3.39), never razor edits. Resolve 21.1.2+: an item that only moves is moved (`SetPosition`) and keeps everything; a clip that's cut is parked on a spare track, its kept parts laid again from the same source frames, and each part gets its grade, Fusion effects, plugins and Inspector settings (`CopyAttributes`, on the Edit page; else `CopyGrades`), clip colour, flags, markers, enabled state and links; then the original and the spare track go. Only the current grade version comes across. Titles, generators and Fusion clips are trimmed (`SetLeftOffset`/`SetRightOffset`) and moved; one Resolve won't move is taken off the copy and named in the result's notes, as are subtitles (left where they are – moving them isn't measured) and grades Resolve wouldn't copy. A clip with a speed change that would be cut is refused plainly. Older Resolve: everything after the first cut is laid again (no grades carried), titles and generators refused. Not yet run in real Resolve. |
| Clip volume / ducking (Sound) | From 21.1 a clip's volume is settable by script (the `AudioVolume` property, dB, up to +30): `soundGain` makes Sound's louder copy as in Premiere. Resolve 20 has none: Sound measures and says the manual step (Normalize Audio Levels). Volume keyframes can't be set in any version, so ducking makes a copy with the speech marked in blue. |
| Adjustment layers (Story highlights, theme names, Render ranges, Song Splitter layers) | Adjustment clips can't be created by script: highlights and theme names are range markers, timeline clips get the theme colours, render ranges are range markers. Premiere's layer tracks become groups of range markers (customData `us-range-…` = Renders, `us-lyr-<group>~…` = e.g. Songs); a range's colour is its marker colour (Premiere label → `LABEL_MARKER`, and back), read directly – Premiere 26 can't read a timeline clip's colour, so the panel remembers the colours it gave there. |
| Auto Reframe | `TimelineItem.SmartReframe()` (Studio). |
| Deliver: “New track on top for render ranges” (1.3.5) | Range markers: not offered – a new group needs nothing made (`addRangeTrack` only finds a free name). Text titles: a real video track on top with a free name (`addRangeTrack` with `kinds`). |
| Story highlights: markers on the clips (1.3.5) | Not offered: Resolve's highlights are range markers already. |
| Ask › My interviews: group names in the timeline (1.3.5) | Markers or range markers (no name layer). |
| Premiere transcripts | Resolve's own transcripts can't be read by script, so Story has Resolve make subtitles of each clip on a scratch timeline and reads those (per phrase: no word timings or speaker names). Transcript files work as in Premiere. |
| Captions (Story) | The SRT is written and imported into the Captions bin; the person drags it to the timeline (placing a subtitle by script crashes Resolve 21.1). |
| Selects: faces / close-ups | The panel's browser in Resolve has no face detector, so shot sizes don't use faces. |
| MC Selects (1.3.6): which camera each multicam cut shows | No API says it, but the timeline's **FCPXML export** does (`resolve/host/mcselects.js`): `Timeline.Export(tmp, 5, 0)` (FCPXML 1.9 – the `EXPORT_*` constants aren't on the JS object; 21.2 numbers them in the README's order: 0 AAF, 1 DRT, 2 EDL (needs subtype 2+), 3 FCP 7 XML, 4 FCPXML 1.8, 5 1.9, 6 1.10 as a `.fcpxmld` bundle, …, 15 OTIO, 16/17 ALE). Each spine `<mc-clip>` has `<mc-source angleID srcEnable="all|video">`; the multicam `<media>` lists its `<mc-angle>`s and their `<asset-clip>`s (offset/start/duration), whose files are matched to Media Pool clips by path. The file is deleted at once; the project isn't changed. `mcRead` gives each cut its `angle`, so no project file is read. The EDL and FCP 7 XML don't say the angle. |
| Subclip Maker (1.3.6) | Each clip's `GetMarkInOut()` (out inclusive), made with `createSubclips`; Replace moves earlier ones with `MoveClips`. 1.3.7.1: from the timeline, each item's `GetSourceStartFrame()` (else `GetLeftOffset()`) and length. |
| Podcast (1.3.12) | `renderAudio` with `soloAudio` switches the other audio tracks off (`SetTrackEnable`) for the render and back. `podSwitch` (resolve/host/podcast.js) can't razor, so each camera track of the copy is laid again in pieces at the switches (`AppendToTimeline` with `recordFrame`/`trackIndex`/`mediaType` 1), from the same source times, with `SetClipEnabled` on the active camera only. 1.3.39: each camera clip is parked on a spare track meanwhile, so its pieces get its grade, effects, colour, flags and markers (as Silence Cut's rebuild). Resolve Studio's SmartSwitch isn't started by script (the 21.1 API that reportedly allows it isn't verified). |
| Ask › Edit (1.3.8) and Quick effects | `editRead` / `editApply` / `editSelection` (resolve/host/edit.js): Inspector values (`SetProperty` ZoomX/ZoomY/Pan/Tilt/RotationAngle/Opacity, FlipX/FlipY for Premiere's Horizontal/Vertical Flip; Premiere's 0–1 position becomes Pan/Tilt pixels from the centre), `SetClipColor`, `SetClipEnabled`, `DeleteClips` (ripple), `AddMarker`, `SetName` (20.2). From 21.1: `AddTransition({type, category, position, alignment, duration})` (measured in 21.2: all four strings are required, category `simple` for video and `audio` for Cross Fades; `center` fails when the clip after the cut has no earlier media, so it falls back to starting/ending on the cut; the transition then appears among the track's items with `GetType() === 'transition'`, which `R.trackItems` and Ask leave out) (Premiere's names translated: Dip to Black → Dip To Color Dissolve, Morph Cut → Smooth Cut, Constant Power → Cross Fade +3 dB), `SetSpeed({Percentage, RippleTimeline})`, the `AudioVolume` property (dB); from 21.1.2 `AddEffect(category, id)` from `resolve.GetEffectsList()`. Each is looked for on the clip, so an older Resolve says which version can. Keyframes, text and razor still can't be done by script – `unsupported`. Selection: `Timeline.GetSelectedClips()` (21.0.4), else `GetCurrentVideoItem()` (under the playhead). The panel's one list of what each version allows: `US.resolveEdits` (js/tools/36-quickfx.js). The 21.1+ calls were found in Resolve's scripting changelog and present in 21.2.0.6 (18 Nov 2026); their effect is checked by the e2e test 51-quickfx. |
| Ask – the editor itself (next version) | `seqSet` (rename; In/Out only where `SetMarkInOut` exists), `trackSet` (add, name, switch off; lock only where `SetTrackLock` exists), `askBins`, `askFind`, `askStamp`, `askRemoveBins`, `dictateTranscribe` all work. **Resolve's scripting can't**, and the panel says so instead of trying: trim a timeline clip, move one along the timeline, set or keyframe an effect's setting by name (`editApply` ops `trim`, `shift`, `set` come back `unsupported`), select timeline clips (`selectClips` → 0). The full table: `dev/docs/ask-premiere-coverage.md`. |
| Render ranges as text layers (1.3.7.1) | Premiere: text layers (`isMGT()` / a Text component) on the range track; **Add a render range** imports Premiere's own *Basic Title.mogrt* (`importMGT`) and sets its text. Resolve: Text / Text+ titles (no media pool item) on a video track named like the group; the name is Text+'s `StyledText` when the clip has its default name. With `as: 'text'`, `addRenderRange` inserts a Text+ (`InsertFusionTitleIntoTimeline('Text+')`, as mVFX does) at the playhead put **after the last frame** (so the insert can't push the edit along – checked, and refused plainly if anything moved), sets its length with `SetRightOffset`, moves it onto the group's track with `SetPosition` (else `Timeline.MoveItems`; a second track of the same name when ranges overlap), names it (`SetName` + `StyledText`) and colours it (`SetClipColor`, `R.LABEL_COLORS`). Rename/move in `editRenderRange` use the same calls (Resolve 21.1.2+). Where any step is refused, the title is removed and a range marker is added instead (`kind: 'marker'`, with the reason in `log`); markers stay fully supported. Measured in 21.2 (19 Nov 2026): placing, naming and colouring work (e2e `33e-deliver-titles-resolve`). **A Fusion tool from the JavaScript API has no `GetInput`/`SetInput`** (its only method is `UpdateWordAnimation`), so a Text+'s words are set and read with Lua run in its comp (`Composition.Execute`, reading through a temporary file) – which runs a moment **after** `Execute` returns (it throws "Unknown object type … key:result" at once, ignored), so the read writes a `.part` file, renames it when complete, and the host waits for it (~25 ms). **Track states (`GetIsTrackEnabled`) and comps work only in the open timeline** ("No sequence scene" otherwise), so title edits open the timeline and put the previous one back; `rangeTrackOutput` (titles kept out of the renders) also goes to the Edit page, switches the track, checks it took (retrying for ~2 s – right after rendering Resolve answered "No sequence scene") and puts the timeline and page back. (mVFX's `tool.SetInput` has the same problem; mVFX is paused and wasn't changed.) Hiding the text while rendering: `setMute` on the track in Premiere, `SetTrackEnable` in Resolve (left off with queue-only, as Resolve renders later). |
| mVFX (1.3.29) | Premiere: Basic Title text layers + PNG art + keyframes on “mVFX n” tracks. Resolve: our Fusion templates (`.setting`, written by the panel from the presets) in the user's `Fusion/Templates/Edit/Titles|Generators/JMG Ultra Studio` (`mvfxTemplates`), inserted at the playhead with `InsertFusionTitleIntoTimeline` / `InsertFusionGeneratorIntoTimeline` (`mvfxApply`; the words set again through `GetFusionCompByIndex(1).FindTool(op).SetInput`). New template files show in the Effects Library after a restart. Freeze frames: `exportFrame` + `AppendToTimeline` (5 s). Looks: `SetLUT(1, cube)`. Moves: no keyframes by script – Punch is a still `ZoomX/Y`; the rest refused plainly. |
| mVFX animated titles | The same in both editors: the panel draws the frames (PNG with alpha, sequence size and rate), `mvfxClip` imports them as one image-sequence clip (`ImportMedia([{FilePath: …_%04d.png, StartIndex, EndIndex}])`; Premiere: numbered stills + `setOverrideFrameRate`) and lays it on the lowest free “mVFX n” track. No slow push in (no keyframes by script). |
| mVFX pictures, numbers, whole film | The same as Premiere: drawn clips through `mvfxClip` (JPEG frames when they fill the frame, so no fade in/out – Resolve doesn't let add-ons keyframe). Change the title works on the one under the playhead. |
| Memory Box (1.3.36): clip details and the Memory Box id | Premiere: project metadata (Description, Comment, Log Note, Scene, Shot, Client and a custom field `MemoryBoxId`, never the files' XMP). Resolve: `SetMetadata` (Description, Comments, Keywords, People, Scene, Shot – field by field if Resolve refuses the set) and `SetThirdPartyMetadata({MemoryBoxId})`; a moved file is relinked with `ReplaceClip`, which replaces the clip's metadata, so it's written again after. Not yet checked in real Resolve. |
| Story › At the playhead: insert (1.3.39) | No insert by script: Insert makes a copy “<name> – lines inserted” (opened), moves everything after the playhead along by the lines' length with the same rebuild (the clip under the playhead in two, with its look; a title across it stretched), and lays the lines on the first free track pair in the gap. Later inserts go into an open “– lines inserted” copy. Overwrite (the default in Resolve) is unchanged. |
| Project file path (Story travels with the project) | Resolve projects live in a database, not a file: see `storyProjectFile` in `resolve/host/story.js`. |

## Measured in real Resolve Studio 21.1.2 (28 Oct 2026) – the API reference doesn't say these
- **Crashes:** laying a subtitle item (an imported .srt) on a timeline by script aborts the whole app (assertion in
  `GetMediaFrameExtentsWithFrameRate`); one named "….srt" also did when asked for its clip properties. Resolve often
  shows an imported .srt **without** its extension, so `R.isSubtitle` also goes by `GetClipProperty()['Type'] ===
  'Subtitle'` (that all-properties call was safe on one), and `itemInfo` gives such an item `kind: 'subtitle'` – it
  is never footage, never laid, never rendered. Story's captions are imported for the person to drag. Treat any odd
  value sent to the API (undefined/NaN in a dict) as a crash risk.
- **Transcription runs in the background:** `Timeline.CreateSubtitlesFromAudio` returns at once (and throws
  "GetArgument – Unknown object type" for a settings dict such as `{}`, though it starts anyway); the subtitles arrive
  all together later (~25 s for a 90 s clip). Deleting the timeline before then **crashes Resolve**. `storyTranscribe`
  calls it with no settings, waits for the subtitles to arrive and settle, and leaves a timeline that may still be in
  use in the .scratch bin (cleared an hour later). Resolve writes "[MUSIC]" when it hears no words; the panel drops
  such sound tags.
- **No face detection in the panel:** Resolve's Electron 36 (Chromium 136) has no `FaceDetector`, even with
  experimental features on, so Selects finds no faces (no close-up bins from faces) in Resolve.
- **Clip colours:** Resolve has fewer than Premiere's 16 labels, so some share a colour (magenta 11 and rose 6 are both
  Pink) and read back as the first.
- **Errors are thrown**, not returned as false ("Execute: …: Error response (errorStr:…)").
- **Ranges:** `AppendToTimeline`'s `endFrame` is exclusive (50–99 is 49 frames); subclips
  (`AddItemListToMediaPool`) count it inclusive (125–175 is 51 frames). Render `MarkIn`/`MarkOut` are absolute and
  inclusive (90000–90024 is 1 s at 25 fps).
- **Stills** are always laid for 5 s, whatever is asked; landing on an item, a new one keeps its end and starts where
  the space begins (guides are laid in pieces, the last one ending with the edit).
- **Markers:** `GetMarkers()` reports each marker one frame early (added at 25, shown at 01:00:01:00, read back as
  24); `DeleteMarkerAtFrame` takes the real frame. Read through `R.markers()`, delete by `customData`.
- **Names:** a timeline or bin name with `: / \ ? * < > |` is refused – `R.safeName` uses look-alikes (9∶16).
- **Busy:** `SetCurrentTimeline` is refused for a moment after Smart Reframe – `R.restoreTimeline` retries.
- **Render marks:** a render job's Mark In/Out also moves the timeline's own In/Out – put back after.
- **Sound:** the Wave format can't be chosen by script and 16 kHz is refused: WAV = the "Audio Only" preset (PCM in a
  .mov, sometimes a real WAV) turned into a WAV on this computer (`movPcmToWav`, same samples).
- **After `DeleteClips`** the deleted items' objects are dead ("Unable to find proxy object").
- **Constants** such as `EXPORT_EDL` or `SUBTITLE_*` aren't on the JavaScript `resolve` object.
- **Connecting twice** from one window hangs (with or without `CleanUp` first): the connection lives in the plugin's
  main process (`resolve/plugin/main.js`), which outlives page reloads; the page asks over IPC. Resolve only accepts the
  plugin when it's opened from its own menu (Workspace › Workflow Integrations), not when started by hand.
- **Scripting from outside** (Python/`fusionscript`) is off unless Preferences › System › General › External scripting
  is set – the tests don't change it; a person opens the test project and the panel, and the rest is driven over
  the panel's DevTools port.

## Measured in real Resolve Studio 21.2 (9 Nov 2026) – Story's interview sources
- **Transcripts already in Resolve:** `MediaPoolItem.GetTranscription()` works on clips, sound files, multicam clips and
  timelines. A timeline's comes from its clips' transcripts (nothing transcribed) and is in the timeline's own
  timecode; Story reads it in seconds from the timeline's first frame. `storyReadTranscript` never transcribes unless
  asked (`transcribe: true` → `TranscribeAudio`; a timeline as a nested clip).
- **A multicam clip** has no transcript of its own until it's transcribed, even when its angles have one, and the API
  doesn't say which clips it's made of – Story offers to transcribe it (one pass). `CreateMulticamClip` with
  `MULTICAM_ANGLE_SYNC_AUDIO` makes one from a camera clip and a sound file (`storyMakeMulticam`).
- **A synced timeline's line** (`placeTimelineRange`): every item on its switched-on tracks inside In–Out, laid on the
  same tracks, with `AppendToTimeline` per track (`mediaType` 1/2). `GetSourceStartFrame` is in the clip's own frames
  (a 25 fps clip in a 24 fps timeline): timeline frames × clip fps / timeline fps. `SetClipsLinked(items, true)` links
  a line's picture, its sound and the other devices' sound. No API says which track is **soloed**: switched-off tracks
  (`GetIsTrackEnabled`) are left out.
- **Duplicates:** recordings of the same moment are recognised by their words (`sameRecordings`, word triples), and
  read once – a timeline or multicam first, else the one with the most words heard.
- The e2e test `22s-story-sources` makes its own spoken interview (macOS `say`) and a second device (ffmpeg), as
  Resolve hears `I001_interview.mp4` as music.

## Measured in real Resolve Studio 21.2 (18 Nov 2026) – sound from the media files
- Electron 36's `decodeAudioData` (in the panel) reads MP4/AAC and M4A (90 s of I001 in ~0.1 s).
- Compared with Resolve's own renders of the test media: `I001_interview.mp4` and the three Apple `.m4a` interviews
  of 50-voices read with ffmpeg give the same length to the sample, no time shift, correlation 0.98–0.9999 and the same
  level (a mono mix is the channels' average, as reading a rendered WAV is; ffmpeg's own `-ac 1` would be 3 dB louder).
- An `afconvert` .m4a starts its sound 0.132 s in (`start_time`); Resolve plays it there, ffmpeg does with `-copyts`
  and `aresample=async=1:first_pts=0`, and `decodeAudioData` doesn't (it starts at 0) – so the panel's decoder puts back
  the difference between Resolve's clip length and the decoded length (0.06–0.5 s, audio-only AAC files only).
- `sequenceInfo`'s source Out is sometimes the clip's last frame and sometimes the one after: speeds within 1.5 frames
  of 1 are normal speed.

## Building and installing
- `node dev/resolve/build.js` → `dist/JMG Ultra Studio for Resolve <version>/` and
  `dist/JMG-Ultra-Studio-Resolve-<version>.zip` (installers for Mac and Windows inside).
- Installed at `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/com.jmgphotography.ultrastudio/`
  (Windows: `%PROGRAMDATA%\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\…`).
- Development: `dev/resolve/link-dev.sh` (Mac) points Resolve at this folder, with the debug port on.
- The same version number as the Premiere release; releases attach both zips.
- **Ask before driving Resolve**, and only use the test project **"JMG Ultra Studio Test"** (never the user's own
  projects, which live in Resolve's database).
