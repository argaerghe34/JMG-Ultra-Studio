### Safe Zones – social guides and letterboxing

Two modes, chosen at the top:

**Social guides** show the **9:16, 4:5 and 1:1** crops and where **TikTok, Instagram Reels, YouTube Shorts and Facebook** put their buttons, captions and top bar, so titles and subtitles stay clear.
- Tick the crops and apps and check the preview (**Use current frame** shows it over your shot).
- **Look:** *Colours & labels* (red app areas, a green safe box, names) or **Plain grey** (just grey areas and thin lines, no colours or text).
- **Put guide on the sequence** adds it on a top track called **Guides** for the whole length. Nothing underneath moves; adding another replaces the old one.
- **Before exporting, press Hide for export.** Premiere can't show a clip but leave it out of an export, so the guide track gets switched off. Final Check and Deliver both catch it if you forget.

**Letterbox** adds bars to any picture shape (**2.39:1, 2:1, 1.85:1, 4:3, 1:1, 4:5, 9:16**) without any social guides:
- **Black bars** are part of your film: they go on their own top track called **Letterbox** and they export. Change the shape any time and the bars are replaced.
- **Grey guide** is a see-through framing preview that is hidden for export like the other guides.

**Save PNG pack** writes the guides as images (1080p, 4K, vertical) for any other editor. Guide images are kept in a “JMG Ultra Studio Guides” folder next to your project, so they move with it. App layouts are approximate and change from time to time.

### Final Check – before you export

Press **Check the cut** on the active sequence. It never changes anything; it lists:
- **Fix before export:** black gaps, flash frames (clips of 1–2 frames), offline media, a Safe Zones guide still showing.
- **Worth a look:** clips switched off, the same shot used twice, holes in the sound, open notes (red markers or markers starting “TODO”/“FIX”).
- **For info:** speed changes, locked tracks, and (if you set it) shots longer than a set length.

Click any line to jump the playhead there. **Add markers for these** marks them on the timeline; **Remove check markers** takes them off again.

**Check the project** lists clips that aren't used in any sequence, offline media (relink them with right-click › Link Media) and anything imported twice. **Move them into a bin “Unused”** tidies the unused clips away – nothing is deleted – and **Put them back** returns each one to where it was.

**Compare two versions** lists what changed between an older and a newer cut: shots added, removed, trimmed and moved, plus the change in length. It's handy after a round of client notes. It picks the previous version automatically when they're named like “Promo v2” / “Promo v3”.

### Deliver – every export in one go

**Export pack** – tick what you need and press **Export**:
- **Master** in the sequence's own shape (H.264, high quality).
- **Vertical 9:16, Square 1:1, Portrait 4:5**, made with Premiere's Auto Reframe as new sequences in *JMG Ultra Studio › Deliver* (so you can adjust the framing and re-export), at full platform size: 1080×1920, 1080×1080, 1080×1350 (or 2160 wide from a 4K edit).
- **Sound only** (WAV 48 kHz) and a **thumbnail** (the frame under the playhead).

Exports go through **Media Encoder**, and the status bar shows its real progress. Files land in *Documents › JMG Ultra Studio › Exports › <sequence and date>*, or a folder you choose. Earlier exports are never overwritten. Safe Zones guides are hidden automatically first.

**Render ranges** – several renders from one sequence, each a part you mark yourself:
0. **Ranges are**: **Adjustment layers** (as before), **Text layers**, or **Both**. A text layer shows its name in the Timeline; its length is the render and the words it shows become the file name. With **Text layers**, **Add a render range** adds a text layer from Premiere's Basic Title template. **Keep the text out of the renders** (on by default) switches the track off while the renders go to Media Encoder and on again afterwards, so the text isn't in the files – nor are effects on that track's adjustment layers. In Resolve, Text and Text+ titles count when they're on a video track named like the ranges (e.g. *Renders*). With **Text titles**, **Add a render range** places a Text+ title showing the name on the *Renders* track (made on top the first time, or a second *Renders* track when ranges overlap), and **Rename**, **Times…**, the colour and **Delete** work on it from the list; **＋ New track on top** makes a new titles track. This needs Resolve 21.1.2 or later – where Resolve won't place the title, the range is added as a range marker instead (it renders the same) and Ultra Studio says so. Range markers stay supported as before.
1. Choose the **Track** whose adjustment layers are the ranges – the list shows every video track (*V3 · Renders · 4 layers*), and **New track on top for render ranges** adds an empty one above everything: **Renders** (made the first time you add a range), or any track that holds adjustment layers – for example **Songs**, where Song Splitter puts its songs.
2. Type a name and press **Add a render range**. An adjustment layer goes on that track, between your In and Out points (or for 10 seconds from the playhead), in the colour you pick next to the button. You can also put adjustment layers there yourself, from the Project panel.
3. Each range is listed with its colour, times and length. Click one to go there. **Rename** gives it (and its file) a name: *Teaser 30s* → *Teaser 30s.mp4*. **Times…** sets its start and end as the Timeline shows them, or to your In and Out points (type *In/Out*). **Colour** changes its colour, and **Delete** takes it off the timeline. You can still trim and rename layers in the Timeline: the list follows the Timeline by itself within a few seconds (**Refresh** does it at once).
4. **Colour**: render every range, or only the ranges of one colour – for example only the songs, not the talk and applause.
5. Pick the **Export settings**: the built-in H.264 presets, any preset you've saved in Media Encoder or in Premiere's Export screen, or **Choose a preset file…**. **Add to every file name** puts an ending on each file, such as *_1* or *_v2* (*Song 1_v2.mp4*); the export pack uses it too.
6. Press **Send the renders to Media Encoder**. Every range is queued in timeline order and rendered one after another, with progress in the status bar. Turn off **Start rendering straight away** to leave them waiting in Media Encoder's queue instead.

Switch a layer off (Enable, in its right-click menu) to skip it. An empty adjustment layer doesn't change the picture, but any effect you add to one shows in that render. Your own In and Out points are left as they were. If the project has no adjustment layer, an invisible clip is used instead, and it renders the same way.

*Colours:* Premiere doesn't tell add-ons the colour of a clip in the Timeline, so Ultra Studio knows the colours it gave – from Song Splitter, **Add a render range** and **Colour** here. Change a range's colour here rather than in the Timeline, or it won't be picked up by the colour filter.


**Chapters** – builds a YouTube chapter list from your named markers (`0:00 Intro`, `1:23 Family`…). It starts at 0:00 and warns about YouTube's rules (at least 3 chapters, each 10 seconds or longer). **Copy** it into the video description.

**Episode text** – titles, a description, show notes with times, YouTube chapters, pull quotes, social posts and keywords, written from what is said in the open sequence (Story's transcripts of the clips in it; only that text goes to the AI). Add **Notes for the writer** – the show's name, tone, links – then **Write the episode text**. Each part has **Copy**; **Save as a text file** keeps them all; **Add the chapters as markers** puts them on the sequence. Quotes the AI returns are checked against the transcript, and chapters follow YouTube's rules (first at 0:00, each at least 10 seconds). Without AI it gives chapters from your named markers and the strongest lines as quotes.

**Other editors** – timelines to and from Final Cut Pro, DaVinci Resolve and Premiere Pro (research and sources: `dev/docs/research-nle-exchange.md`).
- **Send this sequence to another editor**: tick the editors – **Final Cut Pro** (FCPXML 1.10, for Final Cut Pro 10.6 and later), **DaVinci Resolve** and **Premiere Pro** (FCP 7 XML) – and, under *Other formats*, an **EDL** (one picture track, for colourists and older systems) or **OpenTimelineIO** (.otio). Press **Make the files**. They're saved in *Documents › JMG Ultra Studio › Exports › <sequence> – other editors <date>*, each with how to open it in that editor. From Premiere, the files for Premiere and Resolve are Premiere's own FCP 7 XML (it carries the most); the rest are made from it. In Resolve, Ultra Studio reads the timeline and writes every file itself.
- What comes across: clips, cuts, in and out points, tracks, switched-off clips, a clip's sound linked to its picture, one volume level per clip, markers (with notes and lengths; chapter markers stay chapter markers in Final Cut Pro), clip colours (in Final Cut Pro as keywords *Label: Iris*, as it has no clip colours), timecode, frame rate (23.976 and 29.97 drop frame exactly) and the media files' paths.
- What doesn't, and is listed after each export under **Didn't come across**: effects and colour grades, transitions (they become cuts), titles and generated clips, speed changes (clips keep their length, at normal speed), volume changes over time, nested sequences and compound clips. Multicam clips from Final Cut Pro are flattened to the angle shown; Resolve's multicam clips are left out. **Your sequence is never changed.**
- **Bring in a timeline from another editor**: **Choose file…** – an FCPXML from Final Cut Pro (.fcpxml or the .fcpxmld bundle, versions 1.8 to 1.14), an FCP 7 XML from Premiere or Resolve, an EDL or an OpenTimelineIO file (in Resolve also an AAF). If the media has moved, **Media folder…** picks where it is now: files are found by name a few folders deep (the timeline file's own folder is always searched). Press **Make a new sequence from it**: a new sequence named *<timeline> (from Final Cut Pro)* opens, its clips in *JMG Ultra Studio › From other editors*. Premiere gets it as FCP 7 XML (converted here); Resolve reads the file itself, and the converted FCP 7 XML if it can't. Markers the editor's own import leaves out (Resolve drops FCPXML markers) are added to the new sequence from the file. The card shows how many clips were placed, files not found, and what didn't come across. An EDL has no frame rate, so the open sequence's is used, and its in points are source timecode – check the first clip lines up.

### Markers – make and manage them

Every marker on the **open sequence** – or on the **clips selected** in the Project panel (Media Pool in Resolve) – in one list. Press **Read again** after changing markers in the editor.

- **Markers on the clips** – to see a marker in every sequence that uses a clip, even after the clip is moved or trimmed: under **Add markers**, set **New markers go on** to **Clips** (or **Both**). Each marker then goes on the source clip under it, at that moment of the clip, so it moves with the clip and shows in every sequence that uses that part – and in the Source Monitor (the Source Viewer in Resolve). Where there's no clip, it goes on the timeline. This is the same choice as Settings › Markers, so every tool that marks a sequence follows it. **Include the markers on the clips** (above the list, on to start with) lists them with the sequence's own, tagged *On the clip “…”* and where they first show; rename, recolour, move or delete them there like any other (deleting one takes it off the clip, so it goes from every sequence). To change markers you already have, tick them and press **Move onto the clips**, or **Move onto the timeline** to bring clip markers back to this sequence only.

- **Colour the selected clips**: select clips in the Timeline, then press one of the 16 colours, or **A different colour** to give them the next colour along (after the colour they have, or after the one you used last when they're of different colours). In Resolve the panel sets the clip colours itself. In Premiere no script can colour timeline clips, so the panel presses Premiere's own **Edit › Label** for you – Undo works as usual. The first time, macOS asks to let Premiere use **Accessibility** (System Settings › Privacy & Security › Accessibility – switch on Adobe Premiere Pro); if the colours are greyed out, click once on a selected clip in the Timeline and press again.
- **Marker pad**: big buttons that each make one kind of marker at the playhead of the open sequence, in its colour and length. The standard buttons go wherever **New markers go on** says; a button can also always go on the **Timeline**, the **Clip** under the playhead or **Both**. The standard set: **Good**, **Fix**, **Note…** (asks for the note), **B-roll here** and **Highlight** (press to start, press again to end – for logging while it plays), **Music cue** (4 s), **Chapter**, **Whole clip** (the length of the clip under the playhead) and **Select on the clip** (5 s, on the clip). Keys **1–9** press them while the panel has focus. **Edit buttons** to rename them, change colour, length (a point, seconds, the clip under the playhead, In to Out, or start/stop), where they go, the key, and whether they ask for a note or make a chapter marker; add more, or go back to the **Standard set**.
- **Colour buttons**: eight big colours – press one to recolour the marker at the playhead (on the timeline or the clip under it), or every ticked marker in the list.
- **The last marker**: **End it here** stretches it to the playhead, **Rename…**, or **Delete it**.
- **Find them**: search names and comments, and click the colour chips to show only some colours. Click a marker's time to move the playhead there (a clip's: to show it in the Source Monitor).
- **Change them**: type a new name or comment, or pick a colour, right in the list. Tick several (or **Tick all shown**) to **recolour**, **Rename…** with a pattern (*Shot {n}*, *{name} – fixed*, *{tc}*), **Move…** earlier or later by some seconds, **Copy as text**, **Move onto the clips** / **Move onto the timeline**, or **Delete**.
- **Add markers** in the colour chosen: **At the playhead**, **Every … seconds**, **At every cut** or **At every clip** on a track (named after the clip), or **Copy the clips' markers onto the timeline** – a snapshot of the clips' markers as timeline markers that stay put if the clips move.
- **From notes or a review export**: paste a client's notes – one per line with a time, like *01:23 Fix the colour*, *02:10–02:25 Too long*, *[red] 03:05 Wrong name* – or load a CSV export from a review tool (a *Timecode* column, plus comment, name, colour and who wrote it). Times written from 01:00:00:00 are counted from the sequence's start.
- **Export**: the markers shown **Copy as a list**, **Copy as YouTube chapters** (first at 0:00, at least 10 s apart) or **Save as spreadsheet**. **Remove duplicates** (same time, same name, in the same place) or **Remove the ones shown**.
- In Resolve, changing a marker takes it off and adds it again with the change – the same marker, shown the same way.
- Ask: *add a red marker here called fix the sound*, *add a marker every 30 seconds*, *put a marker at every cut*, *copy the markers as YouTube chapters*, *remove duplicate markers*.


### Quick effects – one click
A pad of buttons: click one and it goes on the clips selected in the Timeline – or on **Every clip** in the sequence. Undo with ⌘Z / Ctrl+Z as usual.

- **Transitions**: Cross Dissolve, Dip to Black or White, Film and Additive Dissolve, Push, Morph Cut (hides a jump cut), and **Fade in** / **Fade out**. Choose the length once (¼, ½, 1 or 2 seconds) and where they go: **at the cuts between** the clips (the default – a dissolve on every cut of a whole sequence in one click), or at the start, end or both ends of each.
- **Moves and speed**: Punch in 110% or 120%, **Punch in every other** (110% on every second clip of each track – an interview's jump cuts become two “angles”), Back to 100%, Slow zoom in or out across the clip, Slow motion (50%) and Speed up (200%).
- **Effects**: Black & White, Blur, Stabilise (Warp Stabilizer), Flip, Sharpen, Lumetri Color, Pixelate, and half or fully see-through.
- **Sound**: fades (Constant Power or Exponential Fade), Louder, Quieter and Duck under. A sound button on a selected video clip changes its linked sound.
- **Favourites**: star a button to keep it at the top.
- **Make your own button**: a punch-in, speed, opacity or volume of your own (say 115%, 75% or −6 dB) – or any effect or transition by its name in Premiere's Effects panel – kept as a button under **Your own buttons**, with its own name if you like. Star it like any other; × deletes it. In Resolve 21.1 and later every kind works (effects from 21.1.2, by Resolve's own names); in older Resolve, your own punch-ins and opacity.
- **Any by name**: anything in Premiere's Effects panel (Resolve's Effects Library), typed as it's named there.
- **In Resolve**: the buttons go on the clips selected in the Timeline (Resolve 21.0.4 and later; in older Resolve, the clip under the playhead). The moves, Flip (the Inspector's flip) and opacity work in every Resolve; transitions, speed and volume need Resolve 21.1, effects 21.1.2 (Premiere's names are translated: Dip to Black is Dip To Color Dissolve, Morph Cut is Smooth Cut, sound fades are Cross Fades). Greyed out, with the reason when you click: slow zooms (Resolve doesn't let add-ons keyframe), and what Resolve has nothing like – Black & White and Lumetri (use the Color page), Stabilise (the Inspector's Stabilization), Film Dissolve and Dip to White. **Punch in every other** with only the clip under the playhead (or one clip selected) works on that clip's whole track – or only between In and Out when they're set.

### mVFX – a documentary titles pack
Twelve groups of presets, each with a painted thumbnail and a live preview (press **Play** to watch the whole thing at its real speed). Click one, type the words, press the big button.

**Adding one, four ways:** the button in the **bar that stays at the bottom** of the tab (it names the chosen preset), the **+** on a tile, a **double-click** on a tile, or **dragging a tile out to the editor**. A dragged picture (vignette, letterbox, film gate, paper, scan lines, flicker, the light leaks, the backgrounds) lands where you drop it, and then gets its blend mode, fade and length; everything else goes at the playhead – or, for movements, looks and transitions, on the selected clips (the clip under the playhead when nothing is selected) – because an editor doesn't tell a panel where a drop lands. The tab says which it did.

**Every tile plays** what it does (only while it's on screen and the tab is open).

**Film grain and Dust & scratches move** (Premiere): every frame is different – grain new on each frame; specks and hairs for a frame or two, scratches for a moment, the whole layer weaving a little like film in the gate. The frames are drawn once per sequence size and frame rate (a second or two), kept in the project's JMG Ultra Studio › mVFX folder, and added as one clip with its blend mode set and its opacity as the **Strength**. In Resolve they are Fusion generators, which move by themselves.

**Text you can change in Premiere's Properties panel:** every **Plain text** preset (tiles marked *Editable text*), and any animated title with **Words as text layers** switched on (tiles marked *Editable text: optional*): each piece of text becomes Premiere's own text layer in the same place, face, size and colour, its lines and pen strokes stay animated underneath, and the letters fade in together instead of one by one. Titles made of more than eight separate pieces of text (calendar, long credits) stay one drawn clip.

The first five groups are **animated**: small serif capitals with wide spacing that arrive letter by letter, soft at first, hold, and leave the same way; hairlines and ticks that draw on; digits that roll into place; pen strokes.
- **Names** (Inline, Stacked, Ruled, Centred, Signed, Place & date): who is speaking, where and when. The name fields offer the people Story knows from the transcripts.
- **Titles** (Film title, Chapter, Time passes, Scrawled heading, Closing line, Series card, Three facts).
- **Dates & time**: Year (the digits roll), Calendar (a week of days with the date circled by hand – type the date as “23 March 1994”), Time & day, Marked day, Timeline, Time jump (the line slides from one date to another), From – to.
- **Quotes & credits**: Quote, Handwritten note, Statement (paragraphs on a dimmed picture), Credits and Cast row (one “role: name” per line), File note, Source line.
- **Marks**: Arrow, Circle, Underline, Corners, Pointer note (a handwritten name with a line to its owner), Marker, Rule – drawn on the picture; move them with **Across / Up–down**, and **Turn** or **Width** where it makes sense.

An animated preset is added as **one clip with a see-through background**, drawn by the panel at the sequence's own size and frame rate (a numbered PNG sequence, kept in the project's **JMG Ultra Studio › mVFX** folder so it travels with the project; in Resolve under Documents › JMG Ultra Studio › mVFX). It lands on the lowest free track named **mVFX 1, 2, 3…** at the playhead and plays the same in Premiere and Resolve. Neither editor lets an add-on animate its own text letter by letter, so the words are part of the picture: to change them, change them in the tab and add it again, then delete the old clip (the same words are never drawn twice). **Shadow behind** helps over bright pictures; in Premiere, **Slow push in** adds two Scale keyframes (100 → 104%) to the clip.

The other groups:
- **Overlays**: Film grain, Dust & scratches, Vignette, Warm and Cool light leaks, Letterbox 2.39, Film gate, Paper wash, Scan lines, Flicker – with a **Strength** slider.
- **Backgrounds**: Dusty dark, Paper, Slate, Ink, Linen, Spotlight – plates to put a title on.
- **Freeze frames**: the frame at the playhead held for a few seconds, with a spotlight, black & white, a name tag or an outline box (the spot's place is set with two sliders).
- **Movements**: Push in, Pull out, Pan left/right, Tilt up/down, Handheld drift, Punch – on the selected clips (or every clip).
- **Transitions**: Light leak, Flash, Film burn, Grain dip, Cross dissolve, Dip to black – at the cuts between the selected clips.
- **Looks**: Faded memory, Warm archive, Cold night, Bleach, Sepia – a colour grade on the selected clips. The .cube files are also saved in Documents › JMG Ultra Studio › Looks.
- **Plain text**: the simple lower thirds, cards and date stamps as the editor's own text layers (Hairline, Tag, Block, Bracket, Stacked, Underline, Side bar, Typewriter; Chapter, Section number, Opening title, Location & date, Time jump, Quote, Credits, Three names, End card, Caption; Date ruler, Era bar, Typewriter stamp, Day counter) – plainer, but the words stay editable in the editor.

**Colours and fonts** (one set for the whole pack): text, accent, second-line and bar colours; a serif, a sans, a typewriter and a handwriting family from the fonts on this computer. **Size**, **Across / Up–down** and **Length on the timeline** are per preset.

The Plain text group, overlays, movements, looks and transitions are native and editable afterwards:
- **Premiere:** plain titles go on tracks named **mVFX 1, 2, 3…** above the edit. Each line is its own text layer (Premiere's Basic Title) – change the words, font or colour in Essential Graphics; the rules and bars are PNG pictures underneath (kept in the project's JMG Ultra Studio › mVFX folder); the in/out animations are keyframes on Opacity and Position. Movements are Motion keyframes; looks are a Lumetri Color effect with the look's settings; transitions are the real transition plus the wash over the cut.
- **Resolve:** every preset is a Fusion title or generator in the Effects Library (Titles / Generators › **JMG Ultra Studio** – press **Install the whole pack** once; Resolve lists new templates after a restart). The button writes the preset with your words in it and inserts it at the playhead, 5 s long – trim it in the Timeline; words, colours, sizes and positions are Inspector controls. Resolve doesn't let add-ons keyframe or add transitions, so movements other than Punch (a still punch-in) are greyed out and a transition lays only its wash over the playhead. Looks go on the clip's first node as a LUT.

### Export from Bin – every clip in a bin to a folder
In **Advanced**. Choose the **Bin** (switch on **Include the bins inside it** for its sub-bins too) and the folder the clips go to (**Choose folder…**). Then **How**:
- **Copy the original files**: each clip's media file is copied to the folder as it is – no re-encode, the same file name, the date it was made kept. A file used by more than one clip (a subclip, say) is copied once; names that clash get " (2)"; a file already in the folder with the same name and size is skipped, so running it again copies only what's new. In and Out points don't apply to a copy – to keep only the part between them, choose Export.
- **Export (render)**: each clip is rendered on its own through Media Encoder (in Resolve: its Render Queue) with the preset you choose – the same list as Deliver, your own presets included. **Keep In and Out points** on: only the part between each clip's In and Out (clips without them export whole); off: every clip whole. **Add handles**: seconds or frames before the In and after the Out, never past the start or end of the media. Your clips' In and Out aren't changed.

Before anything starts you see how many clips, how much there is to copy (or how long to render) and how much space is free in that folder – a copy that won't fit doesn't start. Offline clips, multicam clips and things made in the editor (adjustment layers, titles) are left out and listed with the reason. **Stop** works at any time (a half-copied file is removed); the result lists what was done and what was left out, with **Open the folder**. Media Encoder only starts when you press the button.
