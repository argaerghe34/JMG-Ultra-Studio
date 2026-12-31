## What's new in 1.3.56.1

**Easier on your computer's memory.** Ultra Studio now checks how much memory is free. When there's plenty, nothing changes. When it's short:

- **Long builds go in smaller steps**, in Story, Selects and footage string-outs. You get the same lines and layers, only more slowly.
- **The AI model on your computer makes room** when nothing is using it, and loads again when it's next needed.
- **Automatic looking and listening to footage waits.** You can still start it yourself.
- **When memory is nearly gone**, a message suggests saving your project.

**Lighter on long string-outs.** Building lines from a sequence in Premiere now reads that sequence once, not again for every few lines.

## What's new in 1.3.56

**The whole panel moves.** Buttons press, lists glide into order, and screens come in from the side you went to. The change itself happens at once and the movement follows, so you never wait for it. Prefer it still? Switch off *Settings › Layout › Animations*. It also stays still when your computer is set to reduce motion.

- **Markers:** the buttons press, and a marker drops in once it's really placed.
- **Silence Cut** counts up what it found, and results glide in when they're ready.
- **Story and Pro View** move when you sort, open or rearrange, and stay still while you type, tick and scroll.
- **Ask:** finished steps tick themselves off.
- **The logo** moves when you click it.

**mVFX: titles for the whole film.** All three show you what they'll do before they start:

- **Name everyone…** adds a name title for each person the first time they speak on screen, using Story's transcripts.
- **Titles from markers…** makes a card at every named marker.
- **Restyle every title** gives every animated title in the sequence the same style, and keeps its words, place and length.

**mVFX: new looks.**

- **Pictures and pages:** slow photos, photos on a table, a newspaper front page, a marked page and a route on a map.
- **Numbers:** counts, percentages, bars, years and the dates of a life.
- **Freeze frames that cut the person out** of the background, on a Mac with macOS 14 or later. It's done on your computer, and nothing is sent.
- **Five styles** in one press, and three fonts that come with Ultra Studio.

**Fixed:**

- **Resolve could close just after an export from the panel.** It was rare, and earlier versions could do it too. The panel now leaves a finished export in Resolve's Render Queue for about ten seconds before clearing it.
- **Presses near the edge of a button** always count.
- **Hebrew and Arabic in animated titles** were drawn backwards. Titles you've already made need making again: *Restyle every title* does them in one go.
- **mVFX titles** stay on the sequence you started on, even if you open another while they're being added.
- **Ask:** the newest answer no longer hides behind the chat box.
- **Markers:** the list keeps its place when you delete a marker or read the markers again.
- **Story:** the start and end marks show their colour in Premiere.
- **The tour's** card no longer runs off the bottom of the panel.

Tested in Premiere Pro 27.0.1 and DaVinci Resolve Studio 21.2 on a Mac. In Premiere, the animations cost nothing we could measure while the panel is at rest or a sequence plays. **Not yet tested on Windows.** Cut-out freeze frames have only been tried on a test clip, so look closely at hair and shoulders on a real interview.

## What's new in 1.3.55

**Ask gets on with it.** Ask still shows its plan, but no longer waits for you to approve it. It works through the steps and ticks them off as it goes.

- **It stops only when it matters:** before it changes one of your own timelines, deletes, exports, downloads or sends stills off your computer, and before heavy or costly work. If your request could mean two things, it asks one question first.
- New sequences, copies, markers and bins go ahead. So do labels, names and bins of clips, which Undo can put back.
- **This is the new way for everyone who hadn't chosen another.** To approve every change, choose **Ask before changes** in *Ask settings*. Producer has the same choice.
- Captions, colour and safe zones on your open sequence now ask first. Ask used to treat them as making something new.
- **Fixed: ways round the stops.** A saved recipe that exports now asks first. If you click another timeline while Ask is working, or delete the copy it was using, Ask no longer takes your own timeline for its copy.
- Asking Ask to look at and listen to your footage in the cloud now always shows the estimate and needs your yes. It never happens while Ask or Overnight is working without you.

**Meet Clappy,** the small clapperboard on the Ask button. He shows what Ask is doing, and the word under him changes too: Thinking, Working, Your turn, Done or Stopped. Right-click him for a joke. The jokes are built in and use no AI.

- A chat that failed or was stopped no longer says it “has finished”.
- The Ask button stays in sight at the bottom of the sidebar, even in a short panel.

**One place to paste notes.** The paste box in *Markers › Add & export* is gone, and **Client notes** does everything it did. Choose **A checklist** to tick notes off, or **Just markers** for a quick list of times, on the sequence or on the selected clips.

- **Ticking a note off** has a small animation, and so does finishing a round. With Reduce motion on, nothing moves.
- If adding is stopped halfway, **Add** carries on from there and adds nothing twice.
- With markers on both the timeline and the clip, the two now change, move and go together.
- Notes timed after the end of the sequence start unticked, with a warning.

**A new logo** in the top bar, on the opening screen, in the icons and in the guide. The icon in Premiere's *Window › Extensions* menu may need a restart to change.

This version passed its automatic tests, but it hasn't been tried by hand in Premiere Pro or DaVinci Resolve yet, on Mac or Windows.

## What's new in 1.3.54

**A tidier panel.** Four screens are laid out differently. No tool, button or setting has been removed.

- **Home** is about half as long, with one suggested next step. Story's five steps fold away under **Story, step by step**, and every tool is listed by its name. Point at a tool to see what it does.
- **Markers** has three views: **Pad** for the marker buttons, **List** for searching and editing, and **Add & export** for many at once, pasted notes, lists and chapters. **Client notes** and **More** are beside them as before.
- **Settings** has four groups: **General** (Updates is still first), **AI**, **Layout**, and **Story & Markers**. Your choices about what AI may be sent haven't changed.
- **Edit** shows all its tabs, even in a narrow panel. Producer used to be cut off.

**One name for each tool.** The Assistant is now **Ask** everywhere, and the short names in the tabs and sidebar are gone.

**The main button stays in view** while you scroll through a tool's settings, for example in Selects and the B-roll finder.

**Client notes, without AI:** two requests on neighbouring lines of an email now stay separate in most cases. They can still be joined when the first is the longest line in the email and has no full stop, so look over the list before you add it.

## What's new in 1.3.53

**Client notes: turn a client's email into a checklist.** In *Markers › Client notes*, paste the whole email, WhatsApp chat or review export. You check the list before anything goes on the timeline, then each note becomes a marker you can tick off. Every note keeps who said it, when, and which round of feedback it came from, and you can copy a finished reply for the client.

- **Work out the unclear ones with AI** splits up messages that ask for several things and finds places like “when she talks about her mum” from what's said in the cut. It runs only when you press it, and sends text only.
- Without AI, two requests on neighbouring lines can still end up in one note, so look over the list before you add it.
- The client's message is saved with the project, so anyone you give the project's *JMG Ultra Studio* folder to can read it.

**Carry markers to a new cut** (*Markers › More*). Each marker follows its shot, and you check the doubtful ones first. Client notes move across with their ticks.

**More in Markers:** sort the list, step to the previous or next marker, and find and replace. The list refreshes itself when markers change. The gear switches the extras on or off. Two are off to begin with: searching the markers of every sequence, and saving a picture of each marker.

**Pro View: more room to read.** Each line now shows on two rows, and **Hide the details** gives the lines the full width. You can go back to one row in *Used lines and columns*.

**Easier-to-read grey text** across the whole panel, in dark and light. The colours now follow when you change Premiere's theme with the panel open.

**Fixed:**
- **B-roll** (*Advanced › In development*) showed “Something went wrong” when it opened.
- **Home:** the “Pick up where you left off” heading was partly covered.
- **Podcast and MC Selects** showed an “i” instead of their own icon.
- **Story wiki and Producer** mentioned a cost even without AI.
- **Markers:** the search box was too narrow to read on a small panel.
- **Memory Box** showed an empty box before you connect.
- **The tour offer** covered buttons and messages. It's now a strip at the top.

## What's new in 1.3.52

**One button for the models that see and hear your footage.** *Settings › Vision & listening models* now opens with **Download all 4 (3.6 GB)**. It gets the recommended models and starts using them, after one question about their licence. They run on your own computer and nothing leaves it. You never need to choose between them, but **Choose the models yourself** is there if you want to.

| What it does for you | Model | Size |
|---|---|---|
| Sees what's in your shots | LFM3-VL 2B | 1.3 GB |
| Checks quality, and listens for laughing, clapping and crying | d1-Omni 2B | 1.4 GB |
| Finds shots when you type | EmbeddingGemma 2 | 865 MB |
| Tells voices apart | Nemotron 3 | 107 MB |

**Finding shots in Ask is free.** “Find shots of a red bus” is now searched on your computer and uses no AI credits. A button lets you ask the AI instead. A request that also wants something done, such as “…and put them on the timeline”, still goes to the AI. Only clips that have been looked at can be found by what's in them.

**“Footage – what the AI may see” is now “Questions about a clip”**, in the same section as the models. It uses your computer when it has the model, unless you chose Claude or Gemini. Stills still never leave your computer unless you switch that on for a project.

**Gemma 4:** the smaller one is now an optional extra, for dictation in Ask and for correcting misheard words. The larger one is no longer offered, but keeps working where you have it.

**Licence:** LFM3-VL and d1-Omni are free for organisations with less than US$10 million in yearly revenue.

## What's new in 1.3.51.1

**Clips for social (Story’s clip finder) works with Claude again.** Claude turned down every request because of a mistake in how Ultra Studio asked it to remember the transcript. Gemini and the version without AI were not affected.

**Ask finds a sequence it has just made.** Asked to read back a new copy by its name, it was told there was no such sequence and had to go looking for it.

## What's new in 1.3.51

**Better looking and listening on your own computer.** The new models run here and nothing leaves. Each stays off until you download and choose it in *Settings › Vision & listening models*, where the size and licence are shown first.

- **Looking at footage: LFM3-VL** (1.3 GB). In our test it named 87 of 88 things in 40 photos, against 71 for Gemma, in about half the time. Gemma is quicker than before too. Choosing another model no longer looks at the whole project again; **Look again** does that when you want it.
- **Find shots by meaning** (EmbeddingGemma, 0.9 GB). Type “people clapping” in Ask or Selects, in English, Hebrew and other languages, and it finds matching moments even in clips nobody has described.
- **Quick checks** (d1-Omni, 1.4 GB): what is wrong with a select, and laughter, applause and crying. It usually misses a laugh under somebody talking.
- **Who is speaking** (NVIDIA Nemotron, 0.1 GB): **Tell the voices apart** is much better on long recordings with several people. It can take two very similar voices for one person.

**Moments you can hear.** A laugh or applause beside a line becomes a moment, marked as coming from the sound and not the words.

**B-roll from your own footage.** The B-roll finder suggests shots you already have above the ones from the web, and Story does the same for each line of a promo. Nothing is placed until you choose it.

**Listen to delivery: notes instead of unreliable scores.** A model on this computer gave almost every line the same score, so it no longer gives one. You get measured notes instead, such as “quieter than usual” or “long pause”, and careful guesses. Scores from Gemini stay, and listening on this computer can't overwrite them.

**On a Mac, macOS's own hearing and face finding** help spot sounds and faces, with nothing to download. This is on to begin with; the switch is in *Settings › Vision & listening models*.

**Fixed for models on this computer:** long answers cut off after 3 minutes, a model left running after you quit, false “music” and false laughter, and a helper update that could have switched local looking and listening off.

**Licence:** LFM3-VL and d1-Omni are free for organisations with less than US$10 million in yearly revenue. Ultra Studio says so before downloading.

## What's new in 1.3.50

**Several projects open in Premiere? Pick the one Ultra Studio works on.** Click the project's name in the top bar and choose from the projects that are open. Story and every other tool then work on that one, and stay on it if you click another project in Premiere, so there is no need to close and reopen the panel. **Follow Premiere** goes back to whichever project is in front. You can't change project while a job or a chat is running, and an edit that needs the project in front stops without changing anything if another one is showing.

**Change the AI from the top bar.** Click the AI button to pick another model for every tool, without opening Settings.

**Pressing Enter in a text box no longer answers the dialog it opens.** The same key press could also press the dialog's main button.

**And for the long exports:** fifty new jokes, and the hidden game has company. Click around.

## What's new in 1.3.49.1

**Claude Opus 5.6 is now the default Claude model**, at the same price as Opus 5.5. If you have picked a Claude model yourself in Settings › AI › Models, your choice stays; pick Opus 5.6 there to switch.

## What's new in 1.3.49

**Claude Opus 5.6 and Claude Sonnet 5.6.** Choose either in Settings › AI › Models, or for one chat in Ask's “Which AI” menu. They cost the same per token as Opus 5.5 and Sonnet 5.5, which stay in the list with Haiku 5.5. The model you use now is not changed for you. The Claude model setting is now a menu with the full names.

**Good to know about Opus 5.6:** Anthropic only offers it to accounts that keep requests for 30 days, which is the normal setting. If your Anthropic account is set to keep no data, Ultra Studio says so and suggests Sonnet 5.6 or Opus 5.5.

**Sonnet 5.5's cost was slightly overstated:** text Claude re-reads from its cache is counted at 10¢ per million tokens, not 20¢, matching Anthropic's price list.

## What's new in 1.3.48.2

**Punch-ins and slow zooms no longer stretch the picture in Premiere.** Since 1.3.48 they go on a Transform effect, which Premiere adds with separate Scale Height and Scale Width; only the height was being set. Both now move together, for Punch in, Punch in every other, your own punch-in buttons, Slow zoom in / out, Back to 100%, the mVFX camera moves (Push in, Pans, Tilts, Punch) and Silence Cut's punch-ins.

**To put right a clip that is already stretched:** select it and press the same effect again, or Back to 100%. The Transform already on the clip is corrected; no second one is added. Resolve was never affected.

## What's new in 1.3.48.1

**Markers › Colour the selected clips works again in Premiere.** Pressing a colour said "Premiere’s Label menu is greyed out" every time: pressing the button put Premiere's focus on the panel, and Premiere only allows Edit › Label while a Timeline has focus. The panel now brings the sequence's Timeline forward first (Window › Timelines), then presses the label, so the selected clips take the colour, and Undo still takes it away. The same on Windows (not yet tried on a PC).

**1.3.48 checked in Premiere and Resolve on the Mac (16 Dec 2026):** punch-ins and slow zooms go on one Transform effect per clip and a fitted clip keeps its size; Fit to frame / Fill the frame change only clips the wrong size for the sequence (Premiere: 720p on 1080 goes to 150%; Resolve: Scaling Fit / Fill). Clips already the right size are now reported as such instead of "skipped".

## What's new in 1.3.48

**Quick effects keep your framing.** In Premiere, Punch in 110% / 120%, Punch in every other, your own punch-in buttons and the slow zooms used to write the clip's Motion › Scale, so a clip you had fitted (Set to Frame Size, Fit, or your own size) jumped back to its original size. They now go on a **Transform** effect added on top of the clip – one per clip, reused by the next push – and your Motion settings are left alone. **Back to 100%** takes the punch-in off and leaves your framing. The same fix covers the mVFX camera moves (Push in, Pans, Tilts, Punch) and Silence Cut's punch-ins on jump cuts. In Resolve this never happened (its Zoom is separate from Fit/Fill), so nothing changes there.

**New in Quick effects › Framing: Fit to frame and Fill the frame.** Fit to frame scales every clip that is the wrong size for the sequence – 1080 on a 4K timeline, 4K on 1080, a vertical phone clip – so all of it shows; Fill the frame fills it, cropping the edges. Clips already the right size are left alone. It works on the clips you've selected in the Timeline (or every clip when none are). Ask › Edit can do it too ("fit every clip to the frame"). Tested in a simulated Premiere and Resolve; not yet opened in the editors.

## What's new in 1.3.47.3

**The tabs still being made no longer load when the panel starts.** Song Splitter, B-roll, Camera Switch, Sound Check, Colour and Memory Box stay where they were, in **Advanced › In development**, but their code loads only the first time you open one, so the panel starts with less. Nothing else changes. Checked in a simulated panel (every tab still reachable, each paused tab opens as itself); not yet opened in Premiere or Resolve.

## What's new in 1.3.47.2

**Resolve fixes found by running 1.3.47.1 in Premiere and Resolve** (15–16 Dec 2026, on the Mac).
- **mVFX light leaks no longer crash Resolve.** Resolve 21.2 crashed adding the Light leak, Warm and Cool light leak, Film burn and Slate (and again when a timeline holding one was deleted): their templates gave the gradient's kind as a number, which Resolve 21.2 no longer reads. They now name it, as Resolve's own templates do. Press **Install the whole pack** once to replace the old files. A timeline that already holds one of the old leaks can still crash Resolve – delete the leak on the Edit page, or leave that timeline alone.
- **mVFX looks in Resolve:** the look's LUT is copied into Resolve's own LUT folder (LUTs › JMG Ultra Studio) – Resolve 21.2 only takes LUTs from there.
- **mVFX titles and overlays in Resolve** go on an mVFX track of their own and no longer cut into or push along the picture on V1.
- **Beat Cut in Resolve** cuts on the beat again (no extra frame between shots).
- Tests: the end-to-end runner stops with a clear message when the editor crashes or a test stalls, instead of waiting; two Story tests updated for Premiere's own transcripts.

## What's new in 1.3.47.1

**Fixes from the full review of 1.3.47** – about 90 problems put right across every tool, in Premiere and Resolve on Mac and Windows. **Not yet tried in Premiere, Resolve or on Windows**: all 1,032 unit tests pass, but nothing has run in an editor yet.
- **Privacy:** Ollama "cloud" models no longer count as on this computer; "Nothing leaves this computer" now survives Save As, a rename and opening on the other computer; two open panels no longer undo each other's settings (including the offline switch); Overnight prep keeps to a real spending limit and keeps the screen awake while it runs.
- **Resolve 21.2:** timelines with a title, a generator or a clip whose Media Pool clip was deleted can be read again (most tools stopped on them); transitions are no longer taken for clips; Ask's In and Out land where you asked and setting one keeps the other; Sound Check can make a louder or quieter copy on Resolve 21.1 and later; Silence Cut cuts in one pass.
- **Your work:** placing picture-only B-roll no longer damages the sound below it; changing a guide no longer deletes other clips on the Guides track, and hiding guides no longer hides your titles; Replace earlier renders keeps the old file until the new one exists; Story highlights and Song Splitter leave your own adjustment layers alone; a cut that fails or is stopped no longer leaves a finished-looking half-cut copy.
- **Right results:** marker timecodes are right on 23.976 and 29.97 sequences (and drop-frame); Final Check finds black gaps under adjustment layers and titles; relinking picks the right camera file when names repeat; Beat Cut no longer leaves black gaps and honours In and Out on WAV music; an untranscribed clip is no longer given another file's transcript; cut copies stop if the sequence changed since it was analysed.
- **Smaller things:** clearer error advice, switches you can reach with the keyboard, the guide and tours cover B-roll finder, Auto Sync, Download, the Premiere MCP and 1.3.44–1.3.47, and the installers refuse to overwrite a development copy.

## What's new in 1.3.47

**Deliver › Other editors › Move the whole project** (Premiere ↔ Resolve), on Mac and Windows. Moves a whole project to the other editor, with every sequence and your bins, not just one sequence at a time.
- **Save the whole project** saves every sequence as an XML file into a folder, with a list of every bin and which bin each clip and sequence is in.
- In the other editor, **Rebuild a project saved in …** makes the same bins, imports the media into them (point it at a media folder if the files moved) and brings every sequence into its bin with its markers. **Put it all in one bin named after the project** (on to start with) keeps it apart from what's already there.
- In Resolve each timeline is linked to the clips already in the bins; if Resolve can't link one, that timeline is made again with its own copies of the clips.
- Effects, titles and transitions come across as far as the editor's XML import reads them; each sequence lists what didn't. Titles, mattes, generators, multicam and merged clips have no media file, so they're listed rather than moved. Neither project is saved, and nothing already in the project you rebuild into is changed.

All 951 unit tests pass. Not yet tried in Premiere or Resolve (end-to-end test 33f-deliver-whole-project is ready), or on Windows.

## What's new in 1.3.46.2

**Deliver › Other editors: Final Cut Pro links your clips.** Final Cut could refuse to relink a project sent from Premiere ("files are not compatible") when audio channels had been switched off in Premiere, because Premiere's own export then leaves the sound out of every file's description.
- The Final Cut Pro file now describes each clip's media as it really is, read from the file itself (MOV, MP4, WAV and BWF), so Final Cut links clips whose audio channels were switched off in Premiere.
- New **Compatibility mode (Final Cut Pro)** under **More options**, for files Final Cut still won't link.

All 944 unit tests pass. Not yet tested end to end through the panel in Final Cut, on Windows or in Resolve.

## What's new in 1.3.46.1

**Story and Ask: sequences built from your cut keep all their picture and sound.** A selects or story built from a sequence with split edits (the sound running on past a picture cut), or with one camera's picture over another file's sound, could come out with picture missing over some sound and sound missing under some picture (Premiere only). Each line now keeps every layer, cut where it was in your sequence. Where Premiere would otherwise cut into a layer, that layer goes in as a picture-only or sound-only subclip, kept in the bin **JMG Ultra Studio › Story › Layers**, and the build says how many. Unit tests pass; not yet run in Premiere (the end-to-end test waits for a time Premiere is free). Resolve wasn't affected.

## What's new in 1.3.46

**Colour the selected clips** (Edit › Markers), for Premiere and Resolve, on Mac and Windows. Tested in Premiere on the Mac, 3 Dec 2026: the end-to-end test and all unit tests pass. Not yet tested on Windows or in Resolve.
- Select clips in the Timeline and press one of **16 colours**: the selected clips take that colour.
- **A different colour** gives them the next colour along – after the colour they have, or after the one you used last.
- Resolve: the panel sets the clip colours directly. Premiere: its scripting can't colour timeline clips, so the panel presses Premiere's own **Edit › Label** – Undo works as usual. The first time, macOS asks to let Premiere use **Accessibility** (System Settings › Privacy & Security › Accessibility). If the colours are greyed out, click once on a selected clip and press again.

## What's new in 1.3.45

Two new tools in **Advanced**, for Premiere and Resolve, on Mac and Windows. Tested in Premiere on the Mac, 2 Dec 2026: both tools' end-to-end tests and all 930 unit tests pass. Not yet tested on Windows or in Resolve.

**Timeline Footage – every clip used in an edit, in one bin**
- Choose a sequence you cut and press **Make the footage bin**. A new bin, **JMG Ultra Studio › "<sequence> – Footage"**, holds every clip used in the edit, each once: video, sound and photos, from every track and from nested sequences. Titles, graphics, adjustment layers and mattes are left out and listed.
- The bin holds **full-length copies** (subclips without fixed ends, of the same files), because Premiere keeps a clip in one bin only. Your own bins and clips aren't moved or changed.
- **Also make a string out** (on to start with) makes a new sequence, **"String out – footage from <sequence>"**: every clip used, end to end, at its **full length** – without your edits or the In and Out points you set – in the order they first appear in the cut. Match Frame leads back to your original clips. Photos get 5 seconds.
- Ask: *make a bin of the footage in this edit*.

**Export from Bin – every clip in a bin to a folder**
- Choose the bin (and whether to include the bins inside it) and the folder. Then **How**:
  - **Copy the original files**: each media file copied as it is, from wherever it is now – no re-encode, same name. A file used by several clips is copied once; clashing names get " (2)"; files already there are skipped, so running it again copies only what's new.
  - **Export (render)**: each clip rendered through Media Encoder (Resolve: its Render Queue) with a preset you choose. **Keep In and Out points** on or off, and **handles** in seconds or frames, never past the ends of the media. Your clips' In and Out aren't changed.
- Before it starts you see how many clips, the size or render length, and the free space – a copy that won't fit doesn't start. Offline and multicam clips are left out and listed. **Stop** works at any time.

## What's new in 1.3.44

Tested in Premiere on the Mac, 23 Nov 2026, with the Premiere Pro MCP 1.31.0 installed (both its halves). All unit tests and the related end-to-end tests pass. Not tested on Windows; nothing changes in Resolve. One part couldn't be tried: reading an actual Premiere transcript through the MCP, because no clip in the test project has one (see below).

These four features need the **Premiere Pro MCP** (npm `premiere-pro-mcp`, set up for Claude Code or in Settings). Without it, Ultra Studio works exactly as before.

**Settings › Premiere MCP**
- A new section under AI shows whether the MCP is found, whether its UXP plugin and CEP panel answer, and how many of its tools can run here. A **Test** button checks again.
- **Use the Premiere MCP** switches it off and on.
- **What it may do** has two choices:
  - **Look only:** Ultra Studio's copy of the MCP can read but not change anything. Ask also refuses tools that can do both, like markers.
  - **Look and edit:** every change still shows on Ask's approval card first.
- One switch each for the two features below.
- Measured here: with both halves connected, **408 of the MCP's 411 tools can run**. With the UXP plugin alone it was 109.

**The MCP's CEP panel**
- **Install the CEP panel…** runs the MCP's own installer, after you say yes. It adds a panel to Premiere and needs a Premiere restart.
- On this Mac the panel was already installed but Ultra Studio couldn't use it. The panel reads commands from one shared folder, and Ultra Studio's copy of the MCP had its own folder.
  - When the CEP panel is installed, Ultra Studio now uses the shared folder, first waiting for any command Claude Code's copy has in progress.
- A half of the MCP now counts as connected when Premiere answers it, even with no sequence open. Before, both halves showed as off until a sequence was open.

**Ask › Edit gets a second opinion from the MCP**
- After Ask runs its edits on the copy, the MCP compares the timeline before and after. It reports exactly what changed: clips added, removed, moved or trimmed.
- It looks for **new** problems the edit made: flash frames, gaps, overlaps, black at the start, picture without sound.
- **Effects, transitions, volume and names** shouldn't move any clip. With the CEP panel, the MCP checks that tick for tick.
- **Deletes and cuts:** with the CEP panel, the MCP is asked to predict their result first. Its prediction doesn't cover linked picture and sound yet, which is every interview clip, so for those it says so and the comparison is used instead.
- Ask's own check reads all of this, so it can fix what the MCP finds. The result line says "checked by the Premiere MCP", or how many things it flagged.
- Everything here only reads. It adds about half a second per edit.
- Measured here:
  - A cross dissolve: "no clip moved", verified exactly.
  - A ripple delete: "2 removed, 2 moved", no new problem.
  - A delete that left black at the start: flagged, with the timecode.

**Story reads Premiere's own transcripts through the MCP**
- **Read Premiere's transcripts** now asks Premiere for them live through the MCP, with Premiere's speaker names, **without saving your project first**.
- Without the MCP, or if it finds none, Story saves the project and reads the transcripts from the file, as before.
- **Clips imported more than once:** Story asks by name, so one copy answers for each name, and the result says how many were checked that way. If a transcript is missing, switch off **Story reads Premiere's transcripts through it** in Settings › Premiere MCP and read again.
- Measured here: the test project's audio and video clips were all asked about in 5 seconds, and the project wasn't saved.
- **Not tested here:** no clip in the test project has a Premiere transcript. The MCP's own import gives up on projects of more than 512 items, and the test project has more. With the screen locked, a small new project couldn't be made either.
  - Reading the MCP's answer is unit-tested.
  - The real read is listed in `dev/PENDING-TESTS.md`: transcribe one clip in Premiere's Text panel, then run test 68.

**Also fixed**
- Ultra Studio misread the MCP's structured answers, which wrap the data one level deeper than its text answers. Snapshots for the checks failed quietly because of this.

## What's new in 1.3.43.1

**Not tested in Premiere or Resolve yet** (released untested at your request, 23 Nov 2026, while Premiere was in use). The test is listed in `dev/PENDING-TESTS.md` and will run at the next chance, on whichever computer.

**Story: lines built from a sequence keep both picture and sound**
- When Story works on a sequence (1 Interviews › What to work on), each line is built with everything in that sequence. Some lines could come out with picture but no sound, or sound but no picture, with a one-frame gap after some of them. It happened when a line started or ended between frames: Premiere puts picture on whole frames but sound to the sample, and the check that tidies up after each layer took away a half that was wanted.
- Lines are now laid on whole frames, and the check allows for picture and sound being up to half a frame apart. The same rounding to frames is in the Resolve version, so lines follow on with no frame over or missing.
- Unit tests pass. The new end-to-end test (`dev/e2e/66-story-layers-frames.e2e.js`) has not run yet.

## What's new in 1.3.43

Tested in Premiere on the Mac: the new and changed parts only (unit tests for everything, and e2e tests of Selects' sequence and usability check, listening to part of an interview, and Best lines). The usability check ran for real with Gemma 4 E2B on this computer, on the test clips. Listening was tested with a stand-in listener (no model, nothing sent). Not tested in Resolve or on Windows. No AI request was sent for Best lines.

**Translate by listening respects your In and Out points**
- Until now, **Translate by listening** sent the whole interview even when Story was working on one sequence. Now, while Story works on a sequence (1 Interviews › What to work on), only the stretches of each interview that the sequence uses are listened to – between its In and Out points if you chose that. The sequence is read again first, and the sound in between is never sent. A phrase that crosses the In or Out point is listened to whole.
- The cost estimate and the yes for the cloud say it is only that part, and the result says how many stretches were listened to ("5 of 15"). What was heard is kept, so choosing a wider part later only listens to what's new. An interview not used in the sequence is left out, and the result says so.
- **Only the part in "…"** under English translation is on by default; untick it to listen to whole interviews. Measured here: an interview of 15 stretches, with a cut using two parts of it between In and Out, sent 5 stretches (27 seconds of sound instead of a minute).

**Selects: the selects sequence no longer makes subclips**
- **Make it › A selects sequence** used to make a subclip of every select first and then place the subclips. That was slow and made Premiere slow to respond. Now each select is laid straight from its clip, in its grade's colour (the clip's own colour label is put back afterwards). Measured here: 3 selects in 1.2 seconds, about 0.4 s each.
- Subclips are made only when you tick **A bin of subclips by grade**, or for **Sort into bins by type** (the bins hold subclips). The sequences per category no longer use them.

**Selects › Check usability with a vision model (on this computer)**
- A new card under the selects. A vision model on this computer – the one chosen in Settings › Vision & listening models – looks at two or three frames of each select and judges it **as B-roll**: sharp or soft, exposure, shake, framing, something in the way, the camera still adjusting, anything happening. It doesn't label what's in the shot.
- Each select it looked at shows **Usable**, **Maybe** or **Unusable** with a score out of 5 and the flaws it saw. **Leave out what it calls unusable** moves those to *Left out* with why; **Let its view move the grade** moves a *Maybe* down a grade. Both are on and can be switched off. Press Keep on a left-out select to bring it back.
- **Best 30**, **Best 100** or **All**, with the time it will take shown first. What it said is remembered per clip, so changing a slider doesn't lose it.
- **Only on this computer:** never the cloud, whatever the project's footage setting. Nothing is downloaded from here: with no vision model installed, the card says where to get one.
- **Measured here with Gemma 4 E2B, on the synthetic test clips:** about 2 seconds a select. It ranked a sharp shot (4/5, "sharp, well-exposed") above a blurry one (2/5) and a dark one (1/5, "too dark"). It also called two clips the measurements grade as good "a little soft" (3/5). Treat it as a second opinion; it has not been tried on real footage.

**Story › 3 Find › Best lines**
- For a simple highlight video of an event, when you don't need themes. **Find the best lines** picks the most impactful, quotable lines. Choose **How many** (10, 20 or 40), **Longest line** (15 s, 30 s or 1 min) and **Mix the speakers** (at most 3 from one interview). Interviewer lines and questions are left out.
- Without AI it scores each line on its own: a clear, complete soundbite, how much feeling it carries, and a good length. With AI it reads the strongest candidates as text and picks what would stand on its own; the cost shows first.
- **It always says what it judges.** A box above says *the words* (the transcripts) and, separately, *how each line is said*. That second part counts only when Listen to delivery is on for the project and has listened to the lines; the box names the model, where it runs and how many of the lines it has heard. When delivery is off, or nothing has been listened to yet, it says only the words are judged and how to switch listening on. **Use how lines are said** switches delivery off for Best lines; then nothing about delivery is used or sent. The result repeats it: "judged on the words and how 2 of them are said (listened to)" or "judged on the words only – no listening".
- Tick the lines and build them like any other lines. In Ask: "find the best lines".

## What's new in 1.3.42

Tested in Premiere on the Mac with stand-in translators and listeners, plus real listening by Gemma 4 E2B on this computer (a computer voice, not real interviews). Not tested in Resolve or on Windows. No real translation has been made by Claude or Gemini, and no cloud listening request was sent for this version. The cloud cost estimate for Listen to delivery was raised to match one real request made on 21 Nov (1.3¢ at Google's paid rate for a 90-second interview).

**Story › English translation – for interviews that aren't in English**
- **Per interview, in Story › 1 Interviews › English translation.** Story works out each interview's language from its transcript (Hebrew, Yiddish, Arabic, Russian and others) and you can set it by hand. An interview in English is never offered a translation; one with phrases in another language is offered it for those lines only. **Translate all interviews not in English** does the rest in one go.
- **Translating** uses the AI you already use for Story (Claude, Gemini or the model on this computer). Only transcript text is sent; names you keep out of AI stay out; a project set to "nothing leaves this computer" is only translated by a model on this computer. It goes line by line, reading the lines either side so sentences run on properly. Names stay names (with your Names and terms spellings), and a blessing or an idiom stays in the original with a short gloss – "b'ezrat Hashem [with God's help]". Every line keeps its own times. If Listen to delivery corrected words in a line, the translator is told what was really said.
- It carries on where it stopped, is kept with the project, and only lines whose words changed are translated again.
- **Full English transcript:** Word, text or CSV, with speakers and timecodes – optionally with the original beside the English (two columns in Word; Hebrew, Yiddish and Arabic set right-to-left).
- **English subtitles for an interview:** an .srt or .vtt at the transcript's times, two lines of up to 42 characters, long lines split in step with their time.
- **Add English subtitles to the open sequence:** every interview line heard in your cut – whole, trimmed by a clip's in and out, or used more than once – in English at the sequence's own times. The .srt is brought into the project and, in Premiere, put on the sequence as a caption track. In Resolve it is put in the Media Pool and you're told what to drag where. Nothing is burnt in.
- **Show English under each line** (per project) for Story's lists and Pro View. The original stays the line you cut with; Find and Pro View's filter search the English too, and Story's AI reads the English beside lines that aren't in English, so themes and summaries come out in English.
- **Ask and Producer** can translate an interview, save the English transcript and add English subtitles to the open sequence.
- Everything it shows or writes is marked **AI translation – check before publishing**. It is a machine translation: have someone who speaks the language read it before it goes on screen.

**English translation › By listening – when there is no usable transcript**
- The editor's own speech-to-text often can't write Hebrew or Yiddish down at all: it comes back as English nonsense, or as nothing. For those interviews, **Translate by listening** makes the original words and their English from the **sound**. It is offered first on an interview whose transcript isn't written in its language, and **Listen to a clip with no transcript…** does the same for media Story has no transcript for.
- **The times are this computer's, never a model's.** Ultra Studio finds where someone speaks, cuts that into spans of about 2–8 seconds at the pauses, and only then asks the listening model what is said in each. A span nobody is heard in stays empty – never an invented line.
- **Same listening models, same choice, same yes as Listen to delivery** (Settings › Listening models for Story – the renamed "Listen to delivery" section). On this computer nothing leaves. In the cloud the interview's sound goes to the Gemini model you chose, only after you are shown the cost and say yes – every time – and never for a project set to "nothing leaves this computer". It works with Listen to delivery switched off.
- **What you get:** an interview with no usable transcript gets one made by listening (marked "made by listening – AI"), with its English. An interview with a good transcript keeps it, and what was heard is kept beside each line. The English transcript, the subtitles, Find and the rest then work as for any translation.
- It carries on where it stopped, is kept with the project, and can be left to Overnight prep (within its limit).
- **Honestly:** this is AI transcription and translation. Small models on this computer are weak at Hebrew and Yiddish. Check before publishing. Measured here with Gemma 4 E2B on this Mac, on a computer voice speaking three Hebrew sentences: the times were right and it got the gist, but it misheard words and so mistranslated them ("שמי רות" came back as "I served"); when it wasn't told the language it took the Hebrew for Arabic – so set the interview's language. On a clip of speech-like noise with no words it still "heard" a sentence in 3 of 15 stretches; the two ways that showed up (its own prompt read back, and the same sentence in several places) are now taken out, but a small model can still make up a short phrase. It has not been run on a real interview, and no cloud request was made.

**Listen to delivery: a hearing check (a real bug, fixed)**
- In 1.3.41 a model on this computer could **invent delivery scores**. On a test clip with no speech at all, Gemma 4 E2B answered "5/5 clear, warm" – it was judging the transcript's words, not the sound. (The sound was reaching it: asked only "what is said?", the same model wrote down a spoken sentence word for word and answered "nothing" for silence. Shown the transcript lines, it scored them whatever it heard – measured here on silence, a tone and speech.)
- **A model on this computer now listens first, without the transcript.** It writes down what it hears; only then is it asked about the lines. A piece where nobody speaks is never judged, and a line whose words it didn't hear gets no score.
- **"Couldn't hear" is not a low score.** On every route, a line the model says it couldn't hear – or where the recording is silent, measured here – has no delivery score, and nothing about it is sent to Story's AI. Pro View has a filter for these lines.
- **A hearing check, once per model:** a few seconds of near-silence and of a plain tone with made-up lines. A model that scores them is refused – the card and Settings say "This model doesn't seem to listen – it judged a silent clip from the transcript", with what to do (another model, or Cloud) – and nothing it scored is kept, shown or sent.
- Listening on this computer now makes two requests a piece, so it is slower than before. Records from 1.3.41 are made again.
- **Still unproven:** whether a small local model's delivery scores mean anything on real speech. In the one measurement made here (a computer voice), Gemma 4 E2B gave "5/5 clear, warm" to every line it heard. The cloud model (Gemini) answered honestly on the clip with no speech in 1.3.41's test; it has no hearing check, because a check would cost money.

## What's new in 1.3.41

Tested in Premiere on the Mac, including one real piece of listening with Gemma 4 E2B on this computer (on a test clip, not real interviews). Not tested in Resolve or on Windows, and no cloud request has been sent.

**Story › Listen to delivery**
- Story can now **listen to your interviews**, not only read the transcript. Each line gets a delivery score from 1 to 5, a few words on how it sounds (confident, warm, hesitant, flat, laughing, stumbles, trails off), its energy, and whether it starts and ends cleanly enough to cut.
- **Hebrew, Yiddish and other nuances.** Words the transcript got wrong, wrote as nonsense or left out are corrected: what was said in its own script, how to read it, the language and what it means – also names, places, religious terms, sarcasm, a joke, a quoted voice and singing. You choose the languages to listen for (Hebrew and Yiddish to start with; Arabic, Russian, French, Spanish and any other). The listener is told never to invent, and says when it isn't sure.
- **Off until you switch it on**, per project: a card in **Story › 1 Interviews**, with **Listen now** and **Do it in Overnight prep**.
- **This computer or Cloud – your choice, and which model.** On this computer: any listening model you have (Gemma 4), nothing leaves, and it works in quiet moments. Cloud: a Gemini model you pick (Claude can't hear). Each is shown with honest pros and cons, and the time and cost for this project's interviews. All of it is in **Settings › Listen to delivery**.
- **The cloud is its own yes**, separate from "Cloud" in Vision & listening models, and it never runs behind your back: only when you press Listen now (after the estimate) or in Overnight prep, which stops before its limit. A project set to "nothing leaves this computer" sends nothing. Every request is listed in What was sent to AI.
- **Story uses it.** Themes, Find, narratives from a brief, Ask your interviews and Producer are told, briefly, how each line is said, so they prefer the well-delivered take of the same thought and read the corrected words. Switch it off and nothing about delivery is sent.
- **Pro View** has a Delivery column (sort by it, hide or resize it), a delivery filter, and corrected words marked with ◆. Story's lists show a small ♪ pill.
- Words it heard are **offered** to Names and terms – you add them or not.
- Honest note: small models on this computer are weaker at Hebrew and Yiddish than the cloud models, and none of this has been tried on real interviews yet.

## What's new in 1.3.40.1

Not tested in Premiere or Resolve (unit tests only).

- **Settings › Vision & listening models › Models on this computer** is now the one place for local models. It explains why there is more than one (three jobs: reading and writing, looking at footage, listening), the two ways to get one (downloaded by Ultra Studio, or your own from Ollama or LM Studio), and that only the model chosen for a job is used.
- **Each model is listed once**, with where it comes from. In 1.3.40 a model from Ollama, such as Qwen 3.5, could show up to four times in three places.
- **AI › Footage – what the AI may see** now holds only the permission, with a button to the model choice. **On this computer (offline)** uses the same "reading and writing" choice.
- Models you already have in Ollama keep working. New downloads of the older three through Ollama are no longer offered in Settings.

## What's new in 1.3.40

Tested in real Premiere Pro 2027 on the Mac. **Not yet tested in DaVinci Resolve or on Windows.**

**Seeing and hearing the footage**
- Ultra Studio can now look at and listen to your footage, not only read transcripts. It keeps a record per clip: what's in each shot, shot size, setting, people, moments the transcript misses, and sounds such as applause, music, wind and noise.
- **Settings › Vision & listening models:** choose the models, download them inside the app (size shown first), delete them, and switch on automatic model updates (off to start with).
- **On this computer or Cloud, per project.** Each choice shows its pros and cons and an estimate of time and cost for the open project. Cloud is off until you pick it and asks first. A project set to "nothing leaves this computer" sends nothing.
- It works in the background while the computer is calm, and never starts Media Encoder. Heavy work is held, with **Do it in Overnight prep** or **Run now anyway**.
- Ask, Producer and Story's narrative cut are told what was seen and heard. **Selects** shows what's in each select, adds sound filters and a search box.

**Ask works on its own**
- **Always proceed**, **Undo all** and **Undo this reply**, a working row that shows what it's doing, and **Behind the scenes** on every reply (plan, steps, model, tokens, cost).
- A **warning** before anything risky, even with Always proceed on: edits in place, deletes, many clips, heavy work, things that can't be undone, costly steps, footage leaving the computer.
- Questions are answered in the one chat box, with suggested answers as buttons. The top bar stays in view. A **microphone** button records a request (speech-to-text needs a listening model).
- Ask runs tools **in the background** instead of opening their tabs: B-roll from the web start to finish (it shows its picks to untick before downloading), Subclip Maker, mVFX, Download and the rest.
- It finds its way round a big project (bins, clips, what's new), makes bins, moves clips and imports folders.
- It can **wait** for a job, a download or a bin, and **come back by itself** ("check again in 30 minutes") – a chip with a countdown and Cancel.
- Long requests run as **one plan with one approval**. Eight whole jobs are offered in an empty chat.
- More of Premiere itself: new sequences, place, trim, move, razor, effect settings with keyframes, transitions, tracks, markers, In/Out, playhead, save a frame.
- **Ask settings › Working on its own** sets the limits (follow-ups, time, spend, steps) and when the download warning shows.
- **Producer** now runs on the same engine, with "Talk to the producer".

**A simpler sidebar**
- Home, Story, **Edit** (Quick effects, Markers, Safe Zones, Silence Cut, Beat Cut, Producer), Deliver (Final Check first), Advanced, and **Ask** at the bottom. The Finish tab is gone; nothing was removed.
- **Star any tab** to pin it to the sidebar, and **drag to reorder**. Kept per computer through updates.
- **Download** (was Bring in) is in Advanced. **mVFX** is out of In development. **Song Splitter** has moved into In development.

**Story › Pro View** (was Lines)
- Find searches, questions and moments beside themes, with a search history you can archive.
- Sort by any column, tick lines and add them to a sequence in one go, mark or hide lines already used.
- Resize, move and hide columns. **Open in Pro View** from Themes and Find.

**mVFX**
- Titles land where the preview shows them (they were going off-screen).
- Film grain and dust and scratches move like real film. Every preset has a moving preview.
- A bar with the chosen preset and its button stays in view; double-click or + adds a preset; picture presets drag onto the timeline.
- In Premiere 2027, titles go on as drawn clips with your words: scripts can't set editable title text in this version.
- The "null" texts are gone.

**New tools in Advanced**
- **B-roll finder:** type what you need, see options from Pexels, Pixabay, Wikimedia Commons and YouTube with previews and licences, choose shape and size, and download only the ticked ones into a folder named after the search. Pexels and Pixabay need a free key each.
- **Auto Sync:** lines up cameras and recorders by sound or timecode into a new sequence, and reports what couldn't be placed.

**Settings and help**
- Updates are at the top. The long AI sections fold away. The "null" above Refresh is fixed.
- **Quick start**: a short guide in Settings, at the top of the GitHub page and first in "Read me first".
- **Take the tour › Full guide** walks through everything.

## What's new in 1.3.39

**New: Deliver › Other editors**
- Send the open sequence to **Final Cut Pro** (FCPXML), **DaVinci Resolve** or **Premiere Pro** (FCP 7 XML), or as an **EDL** or **OpenTimelineIO** file. It also lists what didn't come across (effects, titles, speed…).
- Bring in a timeline from Final Cut Pro, Premiere, Resolve, an EDL or OTIO as a **new sequence**, with its clips and markers. Media that has moved is found by name in a folder you pick. Your own sequence is never changed.

**DaVinci Resolve catches up with Premiere**
- **Listening no longer blocks Resolve.** Silence Cut, Beat Cut, Song Splitter, Podcast, Tell the voices apart and Check my setup now read the sound straight from your media files. Resolve doesn't render any more, so its timeline and page don't switch. (Clip volume and fades set in Resolve aren't heard this way. Settings › Listening to sound switches back to Resolve's render.)
- **Quick effects and Ask in Resolve 21.1+:** transitions, speed, volume and effects from the Effects Library, plus **Flip** and renaming. **Punch in every other** works on the whole track, or between In and Out. The buttons and Ask use the clips **selected in the Timeline**. What Resolve still can't do (keyframed zooms, text layers, razor cuts) is said plainly.
- **Cut copies keep their look:** Silence Cut, fillers, Take Sets, Song Splitter and Podcast no longer refuse timelines with titles or generators. Cut clips keep their grade, Fusion effects, colour, flags and markers.
- **Story › At the playhead › Insert** in Resolve, on a copy of the timeline.
- **Deliver › Render ranges as Text titles** in Resolve: add, rename, move and colour them, as in Premiere.
- **MC Selects now works in Resolve.**
- **The project's folder** is found as soon as a Resolve project opens. **Home › Choose the project's folder…** puts it where you want.
- Footage stills work for any clip in Resolve.

**Windows**
- The local AI model (Ollama) is reached on Windows. Before, it could look as if it wasn't running.
- ffmpeg is found where winget, Chocolatey and Scoop install it.
- "Ctrl-click" is shown on Windows instead of "⌘-click".

**Ask (in 1.3.38.1)**
- Markers Ask adds in Premiere go on once, and its cuts keep every line it chose.

## What's new in 1.3.38.1

- **Ask (Premiere): markers it adds work.** In 1.3.38, a marker Ask added could fail with "Illegal Parameter type" yet stay in the sequence, so trying again added it twice. Markers now go on once, and a marker that can't be finished is removed before Ask reports the problem.
- **Ask: a cut it builds from interview lines keeps every line it chose** and says whether it runs long or short against the length you asked for, instead of quietly dropping a line.
- Checked in real Premiere Pro with five hard requests in four Ask chats, using a real AI (52 of 52 checks).

## What's new in 1.3.38

**A new, clearer layout – nothing taken away**
- **The rail has eight places, in the order of the work:** Home, Bring in, Story, Cut, Finish, Deliver, Ask, Advanced. A place with several tools shows them as tabs along the top (Story › Story, Lines, Story wiki, Word cloud, Producer; Cut › Silence Cut, Beat Cut; Finish › Quick effects, Markers, Safe Zones, Final Check), and each place opens the tool you used last there. **Advanced is as before**, with every tool in it, In development included. Prefer the old rail? **Settings › Layout › Classic rail** brings back one button per tool.
- **Search everything (⌘K, Ctrl+K on Windows, or the magnifier in the header):** every action by its plain name (Return runs it, on a copy, asking first when it changes the project), every tool and where it lives, lines from your interviews, and settings. Tab sends your words to Ask.
- **Take the tour:** pop-ups that point at the real screen and say what each part does, with tips. Start it from Settings › Take the tour, from Search, or from the **?** beside any tab's title. The first time the new layout opens, it offers the tour once.
- **Story › Lines, the wide view:** every theme and line in one table. With a wide panel, the themes are on the left, the lines in the middle and the line you pick on the right. Sort, filter by word, speaker or theme, play a line, open it in the Source Monitor, put one or several **at the playhead**, or drag them onto the timeline. J/K, space and Return work.
- **Home starts with this project:** the five stages, ticked as you go, **one suggested next step**, then *Pick up where you left off*. Everything that was on Home is still below.
- **Story › 4 Build asks "What do you want to make?"** and shows just that card. **Show all** shows every card, and Settings › Layout › *Story › Build: one at a time* turns it off.
- Wiki and Producer without an AI key show one note with **Add a key**, and save folders read *Documents › JMG Ultra Studio › …* instead of long paths.

**Ask is one chat for everything**
- Say what you want in your own words: run a tool, change a sequence or the project, ask about your interviews, or several things in a row. It says what it understood and its plan, asks when it isn't sure (with answers to click), asks before it changes anything (**Proceed / Always proceed / Skip**; you choose how often), and reports what it did, what it couldn't do and what to check. Sequence edits go on a copy.
- **Several chats at once** (press **+**), and each chat can use its own AI.
- **You control the spending:** choose an amount where a request stops to ask (50c to $10, or none). A card lets you carry on, lift the limit for that chat, or stop. The cost is always shown.
- **The Agent tab is gone.** Ask does its job: search, lines, themes, build and versions all live in the chat.
- **Ask knows your cut:** *Which stories about Grandma haven't I used yet?* leaves out what's in the open sequence, and **What's already in my cut?** marks the clips you've used.
- In Premiere, Ask doesn't offer to colour clips on a timeline (Premiere can't do it from a script). It offers the bin colour or markers instead.

**Footage in words (off until you switch it on)**
- Ask and Search can find shots by what's in them. Each clip gets a few small stills (taken in the panel, never with Media Encoder), described once and kept with the project. Who looks is up to you: Claude, Gemini, or a model on this computer (downloaded only when you press Download). **Settings › AI › Footage** switches it on **per project**. A project set to *nothing leaves this computer* sends nothing, and video and sound are never sent.

**Markers**
- **New markers go on › Timeline / Clips / Both.** With *Clips*, a marker goes on the clip under it, so it shows in every sequence that uses that part of the clip and moves with it. The list shows the clips' markers too. Ticked markers can be moved onto the clips or back onto the timeline.
- The colour buttons show their whole names. Fixed: switching the list to *Clips selected in the Project panel* no longer changes where every tool puts its markers, and the stray "null" under the list is gone.

**Quick effects**
- **Punch in every other:** 110% on every second clip, so an interview's jump cuts look like two camera angles.
- **Make your own button:** save your own punch-in, speed, opacity or volume (115%, 75%, −6 dB…), or any effect or transition by name, as a button. Star it, or × to delete it.

**mVFX (In development): animated documentary titles.** Names, titles, dates, quotes, credits and hand-drawn marks, drawn frame by frame and placed as one clip. Change a title already on the timeline, and presets play in their tile when you hover.

**Fixes**
- Premiere 2027: importing a file it refuses because the project already has a copy from another place (another drive, a copied folder) now uses that clip. A clip that went offline is linked to its file again when the file is back.

## What's new in 1.3.37

- **Everything Ultra Studio does for a project now lives with the project.** Each project has a **JMG Ultra Studio** folder next to it (next to the `.prproj`; for Resolve, next to the project's media), made as soon as the project is open, with a *Read me* saying what's in it. Open the project on another computer – the Mac or the PC, from the same drive or a copy of the folder – and it all opens where you left it: nothing is made again and no AI is paid for twice.
- What travels: Story, as before (transcripts, themes, the board, the **Story wiki**, narratives, moments, **Ask** answers), plus, new, **Find's searches** – the last one opens again, and earlier ones are under **Earlier**, with Find more's results kept – and the other tools' work for the project in *<project> – Project.json*: markers they added (so *Remove* still finds them), Memory Box, layer colours, and your choices for this project (a script typed into Story or Take Sets, crops per person for vertical clips, podcast setups).
- When two computers changed different things, both are kept; when they changed the same thing, the newer wins. The switch is **Settings › Story › Keep Ultra Studio’s work with the project** (it was *Keep Story next to the project*).
- **Memory Box moved to Advanced › In development** while it's being finished – open it from there to try it.

## What's new in 1.3.36 (not released on its own – it's in 1.3.37)

- **New: the Memory Box tab** (Premiere and Resolve). Connect once to Memory Box with its address and an access key, choose the family, and see what's there: photos, videos, the people named, and what's **new or changed since you last brought it in**. Find anything by person, decade, chapter, tag or the family's own words. **Bring it into Premiere** (or Resolve): the originals are saved in full resolution in a folder you choose – never downloaded twice – and go in one bin in story order, each clip carrying its story, people, date, place, occasion, chapters, questions and answers, and voice note. Bring it in again later and the same clips are updated, never duplicated. **Open in Memory Box** takes you to the family on the Memory Box site for everything else. A team download (folder or ZIP parts) works too, without the internet. Photos, videos, voice notes and faces never go to any AI.
- Needs Memory Box 1.3.4 or later and an access key, made by an admin in Memory Box (*Team members › Access keys for editing programs*). A team download from Memory Box 1.3.3 or later works without one (**Open a download instead…**).

## What's new in 1.3.35.3

- **Resolve – quitting with Ultra Studio open works.** Quitting DaVinci Resolve while the Ultra Studio window was open left Resolve stuck: its window went away but it never finished quitting, and the Ultra Studio window stayed. Ultra Studio now closes itself when Resolve quits, so Resolve closes normally.

## What's new in 1.3.35.2

- **Resolve – Story › Build with everything in the timeline:** a clip that runs past the end of its media on the timeline (for example a camera clip a little shorter than the synced timeline) was mistaken for a speed change and left out – with every other layer of the line – since 1.3.35.1. It's copied again; real speed changes are still left out and named. Sound files are measured correctly too.
- **Resolve – Selects › Stills of the best frames:** straight after heavy work Resolve could save a still before it had loaded the frame, giving a black picture. A still that comes out black is now saved again after a moment.

## What's new in 1.3.35.1

- **Updating while Premiere is open works again.** 1.3.35's files were saved on Windows with an invisible mark at the start (a "byte-order mark"), so the Mac installer and Settings › Updates thought the panel's setup had changed and asked for Premiere to be quit. The mark is gone, the installers and Settings › Updates now ignore it (and Windows line endings), and a check stops it coming back. Updating *from* 1.3.35 may still ask once, because that's 1.3.35's own updater doing the checking; from 1.3.35.1 on it won't. On Windows, the installer's "update while Premiere is open" check was also fixed (it never matched before).
- **Importing a file that's already in the project** (Premiere 2027 doesn't import it twice): Ultra Studio now uses the clip that's already there – a whole clip of the file named like it (never a subclip, multicam or merged clip), the one in the chosen bin when there's a choice – instead of finding nothing. Download, Story and the other tools that import carry on as normal. The same in Resolve.
- **Story › Build with everything in the sequence:** a layer with a speed change (slow motion, a ramp) isn't copied at the wrong length any more – it's named in Build's notice as *not copied (speed changed)*, in Premiere and Resolve. In Resolve, titles and generators that can't be copied are now named in that notice too, as in Premiere.
- **Download:** the *A folder and a bin / A folder only* and quality buttons show your saved choice when you come back to the tab.

## What's new in 1.3.35

- **Story builds selects with everything in your sequence** (Premiere and Resolve). When Story › 1 Interviews › What to work on is *A sequence*, Build takes each line from that sequence at the moment it's heard: the multicam clip, every audio layer (other mics, the room, the desk) and anything above, each on its own track, lined up. Lines from interviews that aren't in the sequence come from their own clip, and Build says how many. Build › Options › *With everything in the sequence* switches it off.
- **Lines from › Its multicam's own sequence** (Premiere) / **Its multicam clip** (Resolve): choose an edit cut from a multicam and Story works on the multicam instead, so each line comes as the multicam clip itself – still switchable – with all its sound.
- Good to know: Premiere's scripting can't read which angle each cut of a multicam uses, so a multicam clip copied from an *edit* shows the multicam's current angle (the multicam option avoids this). Copied layers aren't linked to each other.

## What's new in 1.3.34.1

- **Download: a folder and a bin, or a folder only.** Keep **A folder and a bin** to save each video and import it into the bin you pick, or choose **A folder only** to just save the videos – nothing is added to the project. Your choice is remembered.

## What's new in 1.3.34

- **The YouTube tab is now Download, and takes links from almost any video site:** YouTube, Vimeo, Instagram (reels and posts), TikTok, Facebook, X (Twitter), Threads, Reddit, LinkedIn, Dailymotion, Twitch, SoundCloud, Bandcamp and most others. Paste links from different sites together: it says how many it found from each (*3 links found – 2 Instagram, 1 Vimeo*). The same video shared twice, for example with and without the share code after the link, downloads once.
- **H.264 first.** When a site offers the same size in H.264 and HEVC (TikTok and Instagram often do), *Best for editing* (it was *Best for Premiere*) takes H.264, so it plays and scrubs smoothly in Premiere and Resolve.
- **Sign-ins for any site.** Vimeo, Instagram, Facebook, TikTok and X often only give a video to someone signed in. Those videos are now handled like YouTube's age-restricted ones: you're asked once to use a browser you're signed in to (or a cookies file), and the sign-in is only used for the videos that need it.
- **Clearer messages, with the site's name:** a link that isn't to a video, a post with no video, *TikTok is blocking downloads from this internet connection*, *too many downloads at once*, and *Instagram changed something – press “Update the downloader”*.
- New downloads go into a bin called **Web downloads**, and a *Web downloads* folder next to the project (or the *YouTube downloads* folder, if an earlier version made one there). Ask: *download this instagram reel*, *get this tiktok*.

## What's new in 1.3.33

- **Speaker names from the AI in the transcript of a timeline** (Story › 5 Share › Transcript of a timeline › Who is who). **Name the speakers with AI** works out who each voice is from what's said – someone introducing themselves, being addressed by name, the person asking the questions – and from the Story wiki's people when you've made the wiki. Only text is read. When it's a reasonable guess rather than clear, the label says **(not sure)**, e.g. *David Levy (not sure)*. Under each voice you see what the AI decided and why. A name you type always wins; **Use the AI's names** turns them off; **Ask again** redoes them.
- **Where each interview starts and stops.** Switch on **Number the interviews and mark where each starts and ends** under Export: every label carries its interview's number with the name (*Ruth Cohen · Interview 2*), and a line marks where each interview begins and ends – also when the cut goes back to an earlier interview. In the Word, text and subtitle exports, and as an *Interview* column in the spreadsheet.
- **Clip names on the labels:** a second switch adds the clip each line comes from (*Ruth Cohen · Interview 2 · A001_C003.mov*).

## What's new in 1.3.32

- **A new Advanced tab** keeps the rail short. **Selects**, **Subclip Maker**, **MC Selects** (Premiere), **Take Sets**, **Song Splitter** and **Podcast** live there now – open one from Advanced, and its screen has a **‹ Advanced** link back (the rail shows Advanced while you're in it). They work exactly as before, and the Assistant can still use them.
- **Advanced › In development** holds the tools still being made – **Colour**, **Camera Switch**, **B-roll**, **Sound Check** and **mVFX** – so you can try them. Each says it's still being made; the Assistant and the Agent don't use them.
- **A joke with every click** on the version in *Settings › About* – a different one each time, all of them before any comes round again.

## What's new in 1.3.31

- **Story reads the transcripts Resolve already has – nothing is transcribed again.** *Story › 1 Interviews › Read transcripts from Resolve* opens a list of everything in the project – clips, sound files, **multicam clips** and **timelines** – with **transcript in Resolve** marked on those Resolve has transcribed. Those are read as they are; the ones without are transcribed by Resolve only if you leave *Have Resolve transcribe the ticked ones…* on.
- **The list:** a **Select all** tick at the top; timelines, multicam clips and clips in folding groups, each with its own tick; every timeline lists the clips on it (folded), with one tick for all of them. What's selected in the Media Pool, and what Story has read before, start ticked. A filter finds anything by name or bin.
- **A synced timeline or a multicam clip can be the interview.** Its transcript is read in timeline time, and the selects you build from it bring **every switched-on track** between the line's In and Out – the camera's picture and sound and the other devices' sound – on the same tracks, linked together. Lines from a multicam clip are cut from the multicam clip, so you can still switch angles. Tracks switched off in the timeline are left out (Resolve doesn't tell add-ons which track is soloed).
- **Recordings of the same moment are read once.** When two recordings have the same words (a camera and a separate sound recorder), Story keeps one transcript – a synced timeline or multicam first, else the recording with the most words heard, usually the cleanest sound – and offers to **make a multicam clip** of them, synced by their sound.
- **Selects have picture and sound linked** – tested in DaVinci Resolve Studio 21.2.
- **Go back to an earlier version:** *Settings › Updates › Another version* – press **Show versions**, pick one (newer ones are marked) and **Install this version**. Nothing is checked or downloaded until you ask; an earlier version is downloaded from GitHub only when you choose it.

## What's new in 1.3.30

- **Updates with one button: Settings › Updates › Check for updates and install.** It asks GitHub for the newest version; if there's one, it shows what's new, and **Install** downloads it, checks it's complete and the right version, and puts it in place. In Premiere the panel then reloads by itself. In Resolve your Mac may ask for your password (Windows: click Yes), because Resolve's plugin folder is shared by everyone on the computer; the panel reloads, or asks you to restart Resolve when the update changes the part Resolve starts itself.
- **Nothing is lost:** your settings and Story work stay, and the version you had is copied aside first and put back if anything goes wrong.
- No sign-in is needed while the releases are public. If the repository is made private, paste a GitHub token under *GitHub sign-in*, or sign in with the GitHub CLI on that computer.
- A development copy (linked to the code) can check for a new version but is never replaced.

## What's new in 1.3.29.10

- **Transcribing in Resolve works when Resolve doesn't pass on the Media Pool selection.** *Transcribe with Resolve* could stop with “No interview clips are selected” although a clip was selected. Now, when Resolve reports nothing selected, the button opens a list of the project's clips by bin: tick your interviews (a filter box helps) and press **Transcribe**. Clips already transcribed start ticked, so pressing again reads them again.
- **Choose clips…** next to the button opens the same list any time, in Story › 1 Interviews. Home's *Transcribe with Resolve* works the same way.
- The selected clips are now read straight from Resolve's selection, so a selected clip counts even when it sits somewhere the bin search doesn't reach.
- If what's selected can't be transcribed (a timeline, a multicam clip, a title), the message now says so instead of “nothing selected”.

## What's new in 1.3.29.2

- **Installing in DaVinci Resolve is clearer.** The Resolve download now has a **START HERE - How to install.html** page with every step for a Mac or a PC, what to click, and what to do if JMG Ultra Studio doesn't show up in Resolve.
- **The Resolve installers show their progress** – *Step 1 of 5 – Checking the download … ✓* – say plainly what to do if something's missing (with the help page one key away), tell you when to type your password or click Yes, and wait by themselves while you quit Resolve.
- **When it's installed, they tell you how to find it:** open a project, then **Workspace › Workflow Integrations › JMG Ultra Studio**, and press **Check my setup** on Home. Press **O** to open Resolve straight away.
- **macOS Sequoia (15) and later:** the instructions now say how to open an installer the Mac blocks (*System Settings › Privacy & Security › Open Anyway*, or run it from Terminal) – the old right-click › Open no longer works there.

## What's new in 1.3.29.1

- **mVFX is hidden for now**, like Colour, Cameras, B-roll and Sound, while it's being finished. Settings › the code still shows it.

## What's new in 1.3.29

- **mVFX – a documentary titles pack** (Finish & deliver): 61 presets in nine groups – lower thirds, titles and cards (chapters, quotes, credits, time jumps, end cards), timelines and dates, overlays (grain, dust, light leaks, letterbox, film gate), backgrounds, freeze frames, camera movements, transitions and five colour looks. Painted thumbnails and a live preview; type the words (Story's speaker names are offered), set colours, fonts, size and position, and add it at the playhead – or apply a movement or look to the selected clips. In Premiere everything is native text layers, pictures and keyframes you can edit in Essential Graphics; in Resolve the pack is installed into the Effects Library as Fusion titles and generators (Titles / Generators › JMG Ultra Studio) and inserted at the playhead, editable in the Inspector. Where Resolve doesn't let add-ons do something (keyframed moves, transitions) the button says so.

## What's new in 1.3.28.9

Tested end to end in real Premiere – in the test project and in a brand-new empty project (a fresh run of every test, plus new ones for the Agent, voice ID, Check the words, Quick effects and the panel's fit), and fixed what that found:

- **Premiere's own transcript files import properly.** A transcript exported from Premiere's Text panel (.json) came in as only its last few lines; now every word comes in, in sentences, with the speakers' names.
- **Questions stay their own lines.** With Premiere's transcripts (where everyone is “Unknown”), a short question – or a prompt like *“So tell me where you grew up.”* – was joined to the answer after it. Now it's always its own line, so Find, soundbites and Tell the voices apart keep the interviewer out of the answers; a short prompt counts as the interviewer, like a question.
- **Interviews that are sound only** (.m4a, .wav) build properly: the report said “0 lines … skipped: clip not in project” although they were placed, and one-frame gaps appeared between clips.
- **Moments:** a moment with a second voice (the crew, someone off camera) could be left out when built.
- **Tell the voices apart** no longer joins two different interviewees with similar voices into one person; it offers *Same as…?* instead, and you choose. The interviewer is still joined across interviews by the questions.
- **The Assistant:** *“safe zones for Reels”* went to Clips for social.
- **Tell the voices apart:** a question the sound can't place for sure now goes to the interviewer (the voice asking the questions).
- **Spending limits** (the Agent, Overnight prep) count what each AI request really cost, not its cautious estimate – the Agent was stopping after about 10 steps of a $1 limit having spent 12¢. When it does reach the limit, it now says so and keeps what it made.
- The line on what a request is about now finds an interview by a name in its title (*Rishi* in “Interview Rishi”).
- **Importing clips** gives back their full details straight away (duration and so on) in both editors – placing a clip you'd only just imported could fail in a new project.
- The steps for bringing named or corrected transcripts into Premiere now use its exact menu: Text panel › … › Import › Import transcript… – tried in Premiere 26: the speakers' names, every word and the times all arrive.
- Also tested end to end in DaVinci Resolve Studio 21: every test passes, Quick effects' moves work and the buttons Resolve can't do say so.
- The **\` key** to maximise the panel (1.3.28.7) is taken out: macOS couldn't do it reliably (it could hang for half a minute). Instead: click the panel's tab, then press \` with the mouse over the panel – or Window › Maximize Frame.

## What's new in 1.3.28.6

- **Fits any panel size.** Narrow panels: the top bar gives way bit by bit (version, then the name, then the project) instead of running off the edge, the rail and spacing tighten, and rows of fields stack. Short panels: the rail drops its labels. Wide panels: tools use the extra width (more columns) instead of a narrow column.
- **Updating without quitting Premiere.** The installer now updates the panel in place while Premiere is open – then press ↻ in the panel's top bar. (It only asks you to quit Premiere when the panel's set-up file itself changed.)

## What's new in 1.3.28.5

- **What was sent to AI is tidier** (Settings): one row per thing you did – an Agent run, a wiki, Find themes in batches – with how many requests, the cost and when; click it to open the requests underneath, and a request to read exactly what was sent.
- **Says what it's about:** the Agent, the Wiki and the Assistant show a line on what you asked about – *Asking about Ruth's interview · “where did she grow up?”* – while they work (and in the status bar's tooltip), and it's kept with the requests in Settings.

## What's new in 1.3.28.4

- **Check the words – names suggested by the AI:** press *Suggest names from the interviews* (or just Find with the names box empty) and the AI lists the people, organisations and places the interviews mention, spelt correctly, with each person's title or role (*Rabbi*, *founder of FJL*). They go into the names box by default and are listed below it: untick any that are wrong, correct a spelling or a title. Only the capitalised words and a few around each are sent.
- **Tick all / Untick all** for each group of words to correct, and for every group at once.

## What's new in 1.3.28.3

- **Listening happens in the background.** When a tool needs to hear a clip or sequence that isn't a plain WAV – Tell the voices apart, Silence Cut, Beat Cut, Song Splitter, Podcast, Home's check – its sound is now rendered by Media Encoder while you carry on editing, instead of Premiere showing an “Exporting” box and making a temporary sequence. Only if Media Encoder can't does Premiere render it itself. Switch: Settings › Listening to sound.

## What's new in 1.3.28.2

- **Check the words** (Story › 1 Interviews): finds words the transcription probably got wrong – mis-heard names, places and short forms (*FTL* or *FJell* for *FJL*), letters said one by one, odd capitals, names spelt two ways – with the AI's look too if you like (only the unusual words are sent). Play each line, untick the ones that are right, type the correction: it keeps every word's timing. Then **Update Premiere's transcripts** puts the corrections back into Premiere, still in sync with the footage.
- Ask: *find words the transcript got wrong*.

## What's new in 1.3.28.1

- **Speakers' names into Premiere's transcripts** (Story › 1 Interviews › Interviews and speakers): after telling the voices apart and naming them, one button saves every interview's transcript with the names, in Premiere's own format – bring each in from the Text panel › … › Import, and captions and Text-Based Editing show who's speaking. In Resolve: subtitles that start with the speaker's name.
- Ask: *add the speaker names to the transcripts in Premiere*.

## What's new in 1.3.28

- **Agent** (new tab, in Cut faster): give it a goal – *“a 2-minute film for the donors about the bakery, ending on hope”* – and it shows its plan, then works on its own: searching your interviews, reading the best lines, building a new sequence, reading it back, tidying it with Ultra Studio's own tools (dissolves, punch-ins, pauses, captions, Final Check) and fixing what's off. You see every step; at the end it lists what it made and what to check, and you can ask for changes (*“30 seconds shorter”*) and it carries on. It never changes your own sequences, stops at the step and spending limits you set, and only ever sends text to the AI – never footage. Six starting goals for interview films, string-outs, topics, tightening, social clips and review polish.
- **Going back:** Settings › Agent › *Show the Agent* off removes the tab and its command (everything else as in 1.3.27). Or install 1.3.27 from GitHub › Releases.
- Ask: *agent: …*, *make me a rough cut about …*.

## What's new in 1.3.27

- **Tell the voices apart** (Story › 1 Interviews › Interviews and speakers): Premiere's transcripts don't say who speaks, so Ultra Studio now listens to each interview on this computer – nothing is sent anywhere – and gives every line its voice, from its pitch and the sound of the voice. The interviewer is found by their questions in every interview. Name each voice once and every line of it follows; play a line to check, join two voices that are the same person, listen again for new interviews (names stay), or put the speakers back.
- **Quick effects** (new tab, in Finish): one click adds a transition, effect, move or sound change to the selected clips – or every clip. Dissolve every cut in the sequence at once, punch in, slow zooms, slow motion, black & white, stabilise, sound fades and more; set the transition length once, star your favourites, or add anything from the Effects panel by name. In Resolve, the moves and opacity (add-ons can't add transitions or effects there).
- Ask: *tell the voices apart*, *who is speaking*.

## What's new in 1.3.26.1

- **Story wiki** works on big projects: the wiki is now made in pieces (the overview and interviews a few at a time, then people, places and dates, things), so 20+ interviews no longer run past the length limit. A piece that's still too long is split again instead of failing, and an answer cut off for length is no longer sent a second time.

## What's new in 1.3.26

- **Story wiki** (new tab): a quick reference to your story from every interview – the overview, each interview in brief, and pages for the people, places, dates and things in it, every fact with the line that says it (play, drag or place it). Type to look something up at once; press Return and the AI answers from the interviews (“where did Ruth grow up?”) with the lines that say so. **Save as Word** for the whole wiki.
- **Producer** (new tab): **Notes on the cut** – a devil's-advocate producer reads the lines in your sequence next to every interview and argues with it: what's buried, said twice, missing, slow or unclear, and better lines you left out; jump to each place, mark them on the sequence, and answer back. **Pick-up interview** – what the story still needs and the questions to ask each person to get it, as a question sheet (copy or Word).
- **Home**: What's new is folded into one line – open it to read, **Got it** hides it until the next version.
- Text only, as always: the AI reads the transcripts, never the footage. Premiere and Resolve.

## What's new in 1.3.25

- **Lines straight into the timeline, from everywhere** (Story): besides dragging from Find, each line now has two buttons – **At the playhead** (insert or overwrite; the playhead moves past it, so the next one follows on) and **Source Monitor** (the clip opens with In and Out set to the line, to drag with Premiere's own preview). Ticked lines go **At the playhead** together.
- **Drag and place from more places**: Questions (a whole answer as one clip), a theme's lines, board cards (by their ⋮⋮ handle) and the Word cloud's mentions.
- **Dragging and placing lines** options: a little extra either side, **Colour by theme**, and insert or overwrite. Premiere and Resolve (in Resolve, lines at the playhead go on the first free tracks, and the clip is selected in the Media Pool with In and Out marked).

## What's new in 1.3.24

- **Drag lines from Find onto the timeline** (Story › 3 Find): any line in Search, Find more or Moments can be dragged straight onto the sequence – it lands where you drop it with its video and audio, cut to the line's own In and Out. Drag a ticked line to bring all the ticked lines, one after another. Premiere and Resolve.

## What's new in 1.3.23

The last pieces from the competitor research, in one update:
- **Same crop per person** (Story › Clips for social, and Make it a promo): instead of the automatic reframe, which can drift from clip to clip, set a crop once for each person – **Left**, **Centre**, **Right** or a slider, and a zoom – and every vertical clip of them uses it. Two people sharing one wide shot each get their own crop. Nothing is looked at; the positions are yours. Premiere and Resolve.
- **Resolve's own transcripts, word by word** (Story › 1 Interviews, Resolve 21.1 and later): **Transcribe with Resolve** now reads the transcription Resolve keeps with each clip – with exact word times and the speakers – and asks Resolve to make one when a clip has none. Clips you've already transcribed in the Media Pool are read at once. Older Resolve works as before (subtitles, timed per phrase).
- **Selects: takes of the same setup and how well it's framed**: clips of the same shot (same place, framing and light) are grouped as a **setup**, each select says whether it's the setup's **best take** or an **alternate**, and **Only the best take of each setup** leaves the alternates out of what's made. Each select also gets a framing score from what was already measured – contrast, nothing blown, a face on a third and not cut by the edge – with **Sort › Best looking first** and **Same setup together**. Nothing new is analysed. Ask: *selects, best of each setup*.

## What's new in 1.3.22

- **Marker pad** (Markers): big buttons at the top of the Markers tab, each making one kind of marker at the playhead – its name, colour and length, on the timeline, the clip under the playhead, or both. Lengths: a point, a number of seconds, the whole clip under the playhead, In to Out, or press to start and press again to end (for logging while it plays). Keys 1–9 press them. **Edit buttons** to make your own set.
- **Colour buttons**: eight big colours that recolour the marker at the playhead (or the ticked ones) with one press.
- **The last marker**: stretch it to the playhead, rename it or delete it.

## What's new in 1.3.21

- **Markers** (Finish & deliver): a new tab for making and managing markers on the open sequence or on clips. Every marker in one list – search, filter by colour, rename, recolour, comment, move and delete them, one at a time or ticked together (rename with a pattern like *Shot {n}*). Add them at the playhead, every so often, at every cut or clip, from the clips' own markers, or from a client's notes or a review tool's CSV export. Copy them as a list or YouTube chapters, save them as a spreadsheet, and remove duplicates. Premiere and Resolve. Ask: *add a marker every 30 seconds*.

## What's new in 1.3.20

- **Punch in on the jump cuts** (Silence Cut): a switch on the cut copy – every other piece of a shot that was cut is pushed in a little (110 %, or what you choose), so the cuts read as changes of framing, like FireCut's and AutoCut's zoom cuts. B-roll above is left alone; a new shot starts at 100 %. Works in Premiere and Resolve. Ask: *punch in on the jump cuts*.

## What's new in 1.3.19

- **Like a reference cut** (Story › 4 Build › Narrative from a brief): point it at a past edit or the transcript file of any video whose shape you like, and the next narrative follows it – the same beats (Hook, Set-up, Turning point, Ending…) in the same proportions, scaled to your length, with your own interviews. Only the reference's transcript text is read by the AI; without AI its length and rhythm are used. Ask: *use this timeline as a reference*.

## What's new in 1.3.18

- **From a script** (Story › 4 Build): paste a script or paper edit and each line is found in the interviews – word for word, cut to just those words, even across two lines – with the next-best takes to choose from. Lines said in other words can be matched by meaning with AI (only text is sent). Then **Build the script**, in its order, a group per section. Like Jumper's Script Editor and Premiere's Paper Edit, but across every interview at once and in Resolve too. Ask: *build from my script*.

## What's new in 1.3.17.1

A small update to the Word cloud:
- **List** view: the words ranked, with a bar for how often each is said. **How many words** sets the size of the cloud (20–200).
- **Order** when building: **As said** (interview by interview), or **Mix the voices** – taking turns between the people saying it, the classic supercut.
- **Tick all / Untick all** for the mentions; **Copy the counts** or **Save as spreadsheet** (word, times said, lines, interviews).

## What's new in 1.3.17

- **Word cloud** (Find the good bits): the words and phrases said most in your interviews, as a cloud – bigger means said more. Choose who: everyone, everyone but the interviewer, or one person. Click a word to see every time it's said, with the words around it, who said it and when, and play any of them. Then **build a sequence** of them – just the words (a supercut), the whole line or the full sentence – or add them to Story as a theme. Shift-click to build several words at once, one group and colour each. Counted on this computer from Story's transcripts; nothing is sent anywhere. Ask: *build every time they say "community"*.
- Decided: **Podcast** stays its own tool in Cut faster, and audio levelling stays with Premiere's and Resolve's own tools.

## What's new in 1.3.16.1

A small update to 1.3.16 – fixes found in a review of the weekend's work, before anyone used them:

- Story builds no longer stop with an error on single-speaker interviews, and **Whole sentences** only joins lines that are close together.
- **What was sent to AI** keeps its record across sessions (a start-up tidy-up used to empty it).
- **Ask › Edit**: deleting a line you've cut around deletes that line, not what came before it; several deletes and speed changes run from the end so they can't move each other; the self-check reads the new times.
- **Podcast**: a camera keeps following its person when a mic is added or taken away; the on/off switches mean the same from the Assistant; no overlapping shots at the start.
- **Fillers**: *cut the ums* cuts only fillers (false starts only when you ask); a sentence with a comma isn't taken for a false start; long restarts are listed but left unticked.
- **Take Sets**: cuts never reach into the next take, overlapping ones are joined, and the kept-take markers sit exactly where the takes end up.
- In Resolve: the title tracks are switched back exactly as they were after rendering; a speed-changed camera clip is flagged; a camera track is put back if Resolve won't lay its pieces.

## What's new in 1.3.16

- **Overnight prep does more** (Home): besides transcripts, themes, moments, the interview log and Selects, it can now **make the beat map**, **find clips for social**, and **then run a recipe** – for example *Podcast episode* on the open sequence – all within the AI limit agreed when you press Start. Edit steps in a recipe are left for the morning, because they need checking; the report says so.

## What's new in 1.3.15

- **AI on this computer** (Settings › AI): choose **On this computer** and Ultra Studio uses a model running locally – Ollama or LM Studio – so not even text leaves. **Find models** lists what's installed; **Test** checks it answers. It only ever talks to this computer (an address elsewhere is refused). Small local models are fast but clearly weaker at story work, so themes, narratives and edits come out simpler – try an 8B model or larger.
- **This project: nothing leaves this computer**: a switch per project, for NDA or broadcast work. That project then uses only the local model – or no AI at all – never Claude or Gemini, whatever else is chosen. The top bar says so.

## What's new in 1.3.14

- **Beat map** (Story › 4 Build): every passage of the interviews scored on what you're looking for – **Emotion**, **Humour**, **Information**, **Conflict**, **Surprise** – and shown as a heat strip per interview, so the strongest parts stand out at a glance. Click a passage to read and hear it, with its scores and what makes it stand out; **The strongest** lists the top ones. **Add to the board**, drag the board's beats into order (or ↑ ↓), and **Build the board** as a sequence. Only text goes to the AI; without AI, word cues score it. Ask: *show me the most emotional moments*.

## What's new in 1.3.13

- **Clips for social** (Story › 4 Build): short clips that stand on their own, from your interviews or from what is heard in a timeline (a podcast episode, a rough cut). Each comes with a hook, a title, a score for the hook, standing alone, the payoff and the length, and why it works – not a bare "virality" number. A clip can join two moments (a question and its answer); every part ends on a whole sentence. Tick the ones you want and **Build the ticked clips**: each gets its own sequence with the hook as a marker, a vertical version (9:16, 4:5 or 1:1, using Premiere's Auto Reframe or Resolve's Smart Reframe) and captions. Only line text goes to the AI; without AI, strong stretches by one speaker. Ask: *find 5 short clips from this podcast episode*.

## What's new in 1.3.12

- **Podcast** (Cut faster): cuts between the cameras of a video podcast by who is speaking. Say whose mic is whose and what each camera shows (save it as a preset per show); each mic is heard on its own, on this computer, against its own levels, so bleed doesn't steal the shot. Editor's rules: shortest and longest shot (Long-form, Standard, Promo), a cut a few frames after the voice starts, *mm-hm*s ignored, the wide on crosstalk, long silences and at the ends, reaction shots in long answers, cutaways on sentence ends. Every switch is listed – untick one to keep the shot before. The copy keeps every camera, cut and switched on or off, so it stays re-switchable. Works in Resolve too (each camera laid again in pieces). Ask: *switch the podcast cameras*.
- **Podcast episode** recipe: switch the cameras → cut the fillers and false starts → write the episode text, in one go.

## What's new in 1.3.11

- **Take Sets** (Selects & clips): the retakes in a sequence – pieces to camera, interview do-overs, podcast reads – grouped by what they try to say, even reworded or minutes apart, with the last complete take chosen. Pick another or keep them all, check what will be cut, and get a copy of the sequence with only the chosen takes: every track cut together, a marker on each kept take, and never words from two takes stitched together. Paste the script to judge takes against it. Without AI it groups retakes that share most of their words. Ask: *keep the best takes*.

## What's new in 1.3.10

- **Fillers and false starts** (Silence Cut): found from the words in Story's transcripts of the clips in the sequence – *um*, *uh*, *er*, doubled small words (*I I went*), restarted sentences (*we went to the – we went to the shop*), and, if you ask, soft fillers between commas (*, you know,*). Each one is listed with the words around it: untick any you want to keep, press ▶ to hear it in the Timeline, then **Make a cut copy** – with the pauses too if you found them, in one copy. With Premiere's word timings the cuts are exact; otherwise they're estimated and left unticked for you to check. Ask: *cut the ums and the false starts*.
- **The review list**: one list for every automatic change – tick, untick, filter by kind, tick or untick all, and go to each – so nothing is cut that you haven't seen. Take Sets and the podcast switcher use it too.

## What's new in 1.3.9

- **Length** (Story › 4 Build): type a length like *3:00* and the cut is fitted to it (±10%): the weakest lines are left out, from the longest themes first, until it fits – pinned lines and each theme's best line stay. It never makes lines up: if there aren't enough, it says so. The Assistant understands *build a 3 minute cut from the themes*.
- **Recipes** (Ask): a chain of steps saved under a name and run again on another project in one go. After any plan runs, **Save as a recipe**; after an Ask › Edit, save the request itself. Three to start with: *Get interviews ready* (transcripts → themes → moments → interview log), *Themes into a string-out* and *Check and deliver*. An edit step stops for you to check its plan, then the recipe carries on. Run one from its chip, from **All recipes…**, or by asking *run my … recipe*.
- **Episode text** (Deliver): title ideas, a description, show notes with times, YouTube chapters, pull quotes (checked word for word against the transcript), social posts and keywords – from what is said in the open sequence. Add notes for the writer (show name, tone, links). Copy each part, save them all as one text file, or add the chapters as markers. Without AI: chapters from your markers and the strongest lines as quotes.

## What's new in 1.3.8.2

A small update to 1.3.8.

- **Names and terms** (Story › 1 Interviews): spell names, places and jargon as they should be, with how the transcription heard them (*Jacob Gersch* – heard as *Jakob Gersh*). Apply, and every line is corrected – search, themes, captions, text layers, documents and AI requests all use the right spelling. The original text is kept, so applying again never doubles a name and removing one puts it back; word timings stay exact. **Suggest from the transcripts** finds names spelt more than one way. Tick **Keep out of AI** and the name is replaced by *[Name 1]* in everything sent to Claude or Gemini and put back in the answer – *What was sent to AI* shows it.
- **Soundbites** (Story › 4 Build): rules every built sequence follows – **whole sentences** (a line that stops mid-sentence runs on into the same speaker's next lines; never across to someone else), **leave out the interviewer**, a **shortest soundbite** (1.5 s to start with), **tight edges** on the first and last word, and **say why each clip is there** – a marker with the reason (a narrative beat's purpose, an answer's note, a moment's type). Lines a narrative trimmed on purpose keep their trim.

## What's new in 1.3.8.1

- **What was sent to AI** (Settings): every AI request's exact text is kept on this computer, per project, for 90 days – click one to read it, copy it or save it as a text file for a client. Large parts sent again and again (the shared transcript) are stored once. Switch the log off if you'd rather not keep it.
- **Show me before sending**: set it to **Always** and each AI request opens first with the text and its cost – **Send**, **Send the rest of this job** (for features that send several requests) or **Cancel**, which sends nothing. Otherwise Ultra Studio asks only when a request costs more than your limit, as before.

## What's new in 1.3.8

- **Ask › Edit**: say what to change in your sequence or project and the AI plans it – dissolves on every cut, a punch-in on each answer, dip to black where the speaker changes, lower thirds with each speaker's name, audio fades, effects, speed, labels, markers, cuts, deleting, renaming, moving clips to bins. Choose **where** it acts: the sequence, its selected clips, the transcript lines heard in it, a bin or the whole project. You check the plan first; sequence edits run on a copy; then it reads the result back, checks it against what you asked and offers what's still missing.

Also in this version (first tried as 1.3.7.1):

- **Song Splitter finds the right number of songs**: it listens once and remembers every place a song might end, with how sure it is. Applause and longer talk between songs are the surest signs; a key change alone (a solo, a bridge) no longer starts a new song unless you ask for more. New **Fewer songs – more songs** slider, and a box for **the number of songs played** if you know the setlist – both re-sort the list instantly, without listening again.
- **MC Selects** shows a still of each camera (the file's own preview from Finder or Explorer – nothing is rendered), the **camera model** when the file says (Sony, Canon, Panasonic Lumix, Fujifilm, Nikon, GoPro, DJI, iPhone…), and the **total running time** of the cameras you keep.
- **Subclip Maker** can make subclips of **every clip on the timeline** (the part used), and put them in **a new bin you name or a bin you choose**. **Add handles** (off by default) adds a few seconds each side.
- **Deliver › Render ranges** can use **text layers** as well as adjustment layers – they show their name in the Timeline. The text is kept out of the renders. In Resolve: Text and Text+ titles.
- **Reload** (↻ in the top bar) loads Ultra Studio again – a new version or test copy takes effect without closing and reopening the panel. Your settings and Story work are saved first.
- Text layers used as render ranges are named by the words they show, not “Graphic” (a name you give the clip yourself wins).
- **Selects, Subclip Maker and MC Selects** have their own section in the tool bar, **Selects & clips**, under Story.

## What's new in 1.3.7

This version brings together what was added on the Mac and on Windows: everything from 1.3.6 (**MC Selects** and **Subclip Maker**, below) plus:

- **Narrative from a timeline** (Story › Build › Narrative from a brief): a new **Lines from** switch. **Your themes** works as before (your themes, as chosen by How picky, plus other lines on the topic). **A timeline** makes the story only from the interview lines heard in a sequence you choose – a selects sequence, a string-out of your picks or a rough cut. The open sequence is chosen to start with. Story reads the timeline again each time, so changes to it count. A topic in the brief still narrows it to lines about that topic; the alternative selects come from the same timeline; with AI only the text of those lines is sent. Works the same in DaVinci Resolve.

## What's new in 1.3.6

- **MC Selects** (Cut): from a cut multicam edit (the multicam clips on V1), see every camera by its file name with how many cuts and how long it's on screen. Keep the ones you want and get a new sequence of just their shots, back to back in the order you edited them, each cut its own clip with no handles. Give each camera a label colour if you like, and add its scratch audio. Your choices are remembered. Works with multicam source sequences and with nested sequences switched to multicam.
- **Subclip Maker** (Find): choose a bin and every clip in it becomes a subclip of only the part between the In and Out you set on it, with restricted In/Out – so long clips show just that part in thumbnails and when you scrub. Clips without In/Out are kept whole. They go in a new bin next to the original, "<bin> – Subclips", numbered in filming order with the original file name ("01 – C0012.MP4"). If subclips with the same names are already there you're asked first: **Replace** (the earlier ones move to "<bin> – Subclips – earlier", as add-ons can't delete clips) or **Add alongside** (the new ones get "(2)", "(3)"…).
- **In DaVinci Resolve** Subclip Maker works the same, from each clip's Mark In and Mark Out. MC Selects isn't offered in Resolve: Resolve doesn't let add-ons see which camera a multicam cut shows.

## What's new in 1.3.5

- **Ask about your interviews.** **Ask › My interviews**: ask anything about what your interviews say – *every story about Grandma, in the order it happened*, *where do Ruth and Sam disagree?*, *a 45-second opening about why they came*. You get a short answer and the clips, grouped and whole. Play, reorder, take out, rename and recolour them, then choose how they land: a **new sequence** (grouped and coloured, with markers or name layers), **range markers** on a sequence you have, **themes**, **Word** or text. Type a change under the answer (*shorter*, *leave out Sam*) and it reworks it. Needs AI.
- **Interview questions.** **Story › 3 Find › Questions**: paste the questions you asked and the AI finds every full answer to each, labelled by question – from where they start answering to where they move on. **Build the answers** or **Save as Word**.
- **Your interviews are read once.** With Claude, every Story AI feature – themes, Find more, moments, questions, the narrative, Ask – now starts from the same copy of your transcripts, which Claude keeps for an hour. After the first request each one reads them at a twentieth of the price. The line where the *How much the AI reads* slider was shows when Claude has them, and what a request costs.
- **Narrative from a brief**: a box for the **client's notes** – paste emails, briefs or documents with what they want, and the story follows them. **Alternative selects**: the lines that didn't make the story (the AI says why), from 5 up to all of them, shown under the narrative and, if you like, added at the end of the sequence after the payoff.
- **Find**: **Select all / Unselect all** on every list, and **Add to a new sequence…** with a name you type.
- **Keep clips in the order they were filmed** – a switch on every Story build (themes, bins, the narrative, questions, moments, Ask).
- **Build**: **All on / All off** for the themes to include. **Highlight selects in a string-out** can put markers on the **timeline, the clips, or both**.
- **Deliver › Render ranges**: choose **any video track** – or **New track on top for render ranges** – and change a range's colour from a drop-down. **Client notes** is gone from Deliver.
- **▶ plays from the right place on camera footage.** On clips with their own timecode (for example starting 19:39:28:20), ▶ in Story and the preview in Selects played from the start of the clip; now they play from the line.
- **Stop**: one click stops after the current step; **three quick clicks stop at once**, AI requests included – no need to close the panel.
- **AI**: the top bar shows which AI is in use, or **No AI**; features that work best with AI say when they're running their basic version, and **Settings › Without AI** explains what still works. Settings names the **Gemini model** (Google's newest Flash, now 3.8 Flash) and lets you pick one, with what the free tier means. **Usage by API key** in Settings › Cost.
- The version shows in the top bar. **B-roll** and **Sound Check** are paused for now (their code is kept).
- **In DaVinci Resolve** all of this comes too, with Resolve's differences: Ask's group names are markers or range markers (no name layers), render ranges stay groups of range markers (no new track needed), and ▶ already played lines in the panel itself.

## What's new in 1.3.4

- **Song Splitter lays adjustment layers above your edit.** On a sequence, **Adjustment layers above the edit** puts each song on a new **Songs** track as an adjustment layer numbered 1, 2, 3…, with the talk and applause too, colour-coded (songs green, talk blue, applause orange).
- **Render ranges from any layer track.** Deliver › Render ranges can take its ranges from the **Songs** track (or any track with adjustment layers), not only **Renders** – name the songs, then render them all in one go.
- **Render only one colour** – for example just the songs.
- **See and change your ranges in Ultra Studio:** each range is listed with its colour and times; go to it, rename it, change its start and end (or set it to your In and Out points), change its colour, or delete it.
- **The list keeps itself up to date** while you add, trim or rename layers in the Timeline.
- **A file-name ending** (such as *_1* or *_v2*) on every render and on the export pack.
- **In DaVinci Resolve** the same arrives with coloured **range markers** instead of adjustment layers (Resolve can't make adjustment clips from a plugin): Song Splitter's songs are markers in a **Songs** group, and Deliver › Render ranges › **Ranges** chooses Renders or Songs. Their colours come straight from Resolve.

## What's new in 1.3.3

- **JMG Ultra Studio for DaVinci Resolve Studio.** The same panel now runs in DaVinci Resolve Studio (19.1 or later, Mac and Windows) from **Workspace › Workflow Integrations › JMG Ultra Studio**, with Story, Selects, B-roll, Silence Cut, Beats, Songs, Sound Check, Final Check, Safe Zones, Deliver and the Assistant. A few things work differently because of what Resolve lets add-ons do: see *Premiere and Resolve: what's different* in the guide.
- **Markers on the clips themselves.** **Settings › Markers** chooses where every tool puts its markers: on the sequence (as before), on the clips, or both.
- **Selects counts a slow pan as a pan**, not a push-in, when the camera also drifts slightly in or out.
- **Colour and Camera Switch are paused** for now (their screens are hidden; nothing is lost).

## What's new in 1.3.2

- **Render ranges (Deliver).** Mark each part of a sequence you want as its own file with an adjustment layer on a **Renders** track above your edit. **Add a render range** puts one there, between your In and Out points or for 10 seconds from the playhead. Then trim it and rename it in the Timeline. **Send the renders to Media Encoder** queues every range in timeline order, each file named after its layer, with the export preset you choose: Ultra Studio's built-in H.264 ones, or any preset you've saved in Media Encoder or Premiere. Switch a layer off to skip it. Effects you put on a layer show in that render only. Your In and Out points are left as they were.
- **Windows fixes from the first full test on a PC.** The big cache and temporary files now live in the local (not roaming) AppData folder. Saving settings tries again when Windows briefly locks a file. Story matches clips whatever the letter case of their path. The setlist spreadsheet opens cleanly in Excel. Safe Zones keeps a separate guide for each shade. Importing a file that's no longer on disk no longer stops Premiere answering. Selects reads your clips reliably even after Premiere has been busy for a while, instead of saying they couldn't be read, and it no longer misses a short whip pan or bump on computers whose fast playback skips frames. When one file is in several bins, Story stays with the clip its transcript belongs to.

## What's new in 1.3.1

- **Story travels with the project.** Story's transcripts, themes, narratives and speaker names are now also saved in a **JMG Ultra Studio** folder next to the project, so the same project opened on your Mac or your PC – from the same drive, or a copy of the folder – opens Story where you left it. Reading the transcripts again on the other computer keeps every theme and narrative. If Story was changed on both computers in between, it opens the newer one and offers the other, which is kept as a backup. **Settings › Story** switches it off.

## What's new in 1.3

- **Selects counts camera movement.** Every select names its move – *Pan left/right*, *Tilt up/down*, *Push-in*, *Pull-out*, *Static*, *Handheld* or a *reveal* – and how smooth it is. **Camera movement** sets how much smooth moves count (**Smooth moves count** by default, or **Moves first**), and **Smooth camera moves** finds them all.
- **Colour previews appear by themselves.** Rest the playhead on a shot and every look or LUT is shown on it – no “Preview on this frame”, no extra sequence. A big before/after viewer, ← → to step through, and a strip of the shots in your sequence. Premiere's looks are made ready once, then preview instantly.
- **Moments in colour.** **Build these moments** groups them by type, each in its own colour with a label on every clip (*Funny – laughter*); themes made from moments get the same colours. Both can be switched off.
- **▶ plays from the exact line** in Story (and Selects shows the exact moment), even when the clip takes a moment to load.

## What's new in 1.2

**Story is now the heart of Ultra Studio – step by step.** It opens first, and Home shows where your project is up to. Story runs in five steps, each with a **Next** button: **1 Interviews · 2 Themes · 3 Find · 4 Build · 5 Share**.
- **Choose what to work on:** all your interviews, some of them, or just the lines heard in a sequence such as your selects – only between its In and Out points if you like. Themes, Find and Moments then read only those lines.
- **Your themes and Story's in one pass:** type the themes you want and press **Find themes**. With AI, your lines are read once, not once per theme.
- **How picky** per theme (every useful line, balanced, or only the best), and **How much the AI reads**, from the best 600 lines up to everything. You see the cost before it runs.
- **Find** specific lines, **Find more** on a topic you haven't covered, and **Moments**: bloopers, funny and poignant moments, off-camera voices.
- **Build** a sequence from your themes in their **colours on the timeline**, the best lines marked or placed first, with an **adjustment layer named after each theme** above its clips – or bins by theme.
- **A narrative cut from a sentence:** *“Create a 60-second video about why people volunteer”* builds a Hook / Build / Payoff cut from your interviews – and **Make it a promo** adds B-roll, captions and a vertical version in one go.
- **Highlights in your string-outs:** your selects are marked in theme colours on a **Selects** track above each interview, with how much of each interview you've used.
- **Share:** an **interview log** (each interview's themes, strongest lines and moments with timecodes, a short AI summary of each, and the full transcripts if you want them) and a **paper edit** of your themes or your narrative, as Word or a spreadsheet.
- A **speaker-labelled transcript of any timeline**, from Premiere's own transcripts – and **captions** from it, timed to each word: subtitles, social (a few words at a time) or one word at a time.
- The post-it board is switched off for now: building, bins and the paper edit work straight from your themes.

**Selects works on any footage.** By default it keeps everything you could use as B-roll and leaves out only what's technically unusable – blurry or out of focus, far too dark or blown out, too shaky, a camera bump or a whip pan. Choosing a kind of footage (concert, interview, wedding…) is optional. It runs on a sequence as well as clips or a bin, sorts the selects into bins by type, and marks the best ones with a magenta ★. It can also save **full-size stills of the best frame** in each select. Footage the panel can't read directly (like your Lumix 10-bit .MOV files) is read through a quick copy made by Media Encoder.

**New: Colour.** Premiere's looks and your own LUTs previewed on your shot, quick grading, **automatic camera matching**, and **Log**: shows how Premiere reads each clip (your Lumix files are already recognised as V-Log and shown in normal colour) and sets the camera profile when it isn't.

**New: B-roll.** Covers the jump cuts in your interviews (or long talking heads) with the best moments from a bin of B-roll, on a copy of the sequence – picture only, so the interview carries on underneath.

**New: Camera Switch.** For interviews filmed on two or more cameras: cuts between the angles at the ends of sentences – alternating, or following whoever is speaking – on a copy, with the sound untouched. With only one camera it punches in on every other shot instead.

**New: Overnight prep** on Home: reads the transcripts, finds themes and moments, writes the interview log, and analyses all your footage for Selects while you're away, with a report in the morning.

**Final Check can check the whole project:** unused clips (tidied into a bin and back, never deleted), offline media and anything imported twice.

**Safe Zones:** a plain grey style with no text, and **letterboxing** to any shape (2.39:1, 1.85:1, 4:3…) without social guides.

**Sound Check can fix the loudness:** one press makes a copy at −14 LUFS (or podcast/broadcast) and measures it again. It can also **duck the music under speech** on a copy.

**AI costs up front:** choose Claude Opus, Sonnet or Haiku, see this month's spending, set a monthly limit, and get asked before anything costs more than 25¢. Typical costs for your projects are in the guide.

**Fixed:** your Lumix .MOV files (now read through a quick Media Encoder copy, and the setup check says so), the Gemini key test, Story's AI stopping when Gemini was busy (Google's quicker model now answers instead), the sound check timing, and a Selects run that couldn't be stopped.
