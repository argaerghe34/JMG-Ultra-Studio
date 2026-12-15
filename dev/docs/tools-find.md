### Selects – the usable moments in any footage

It plays every clip on your computer (nothing is uploaded) and grades its moments **BEST** (green), **GOOD** (yellow) and **OK** (blue). By default it works on **any footage**: everything you could cut to or put over something else is kept, and only what's technically unusable is left out – blurry or out of focus, far too dark or blown out, too shaky, a camera bump or a whip pan. It names the shot size and every select's **camera move** – *Pan left/right*, *Tilt up/down*, *Push-in*, *Pull-out*, *Static*, *Handheld* or a named *reveal* – with how smooth it is (*very smooth*, *smooth*, *a bit uneven*, *uneven*). It flags **reveals** (pull-backs, crane moves, lights coming up – in purple), shots that crop well to **9:16**, and **slow-mo candidates** (clips shot at 50 fps or more).

1. In **Works on**, choose **Selected clips**, **A bin** or **A sequence**. On a sequence it grades the camera clips on V1 (or **All video tracks**), skipping graphics, adjustment layers, nested sequences and stills. Each select still points at its source clip.
2. **What counts as usable** starts on **Any footage – usable B-roll**, which suits every kind of shot. Only if you want a style to count too, open **Kind of footage (optional)** and choose *Concert & live music*, *Interviews & talking heads*, *Weddings & events*, *Travel & B-roll*, *Sports & action*, *Documentary*, *Drone & aerial*, *Phone footage*, *Crowd & audience* or *Close-ups* – for example Interviews want a steady face, and Sports wants movement.
3. **Camera movement** decides how much smooth movement counts: **Doesn't matter** (technical quality only), **Smooth moves count** (the default: a smooth pan, tilt, push-in or pull-out ranks higher) or **Moves first** (smooth moves first, static shots a little lower). Wobbly or jerky moves never get a bonus, and this changes the order, never what's kept. **Show › Smooth camera moves** lists just those; **Sort › Smoothest moves first** puts them on top; markers name the move too.
4. Choose **How picky** – the same three choices as Story: **Everything useful**, **Balanced** or **Only the best**, each showing how many selects it gives. **Fine-tune** has a slider for each check and grade, plus **Drop duplicate takes**.
5. Press **Find selects**. It runs at about 16× real time on 1080p and remembers each clip, so changing the footage type, How picky or a slider re-grades instantly.
6. Look through the list. **Sort** it (best first, shooting order, shot size, **best looking first**, **same setup together**…) and **Show** one kind (a grade, reveals, 9:16, close-ups…, or what was **Left out**). Each select says why it scored as it did, including how it's framed (*face well placed*, *flat, low contrast*). Takes of the same shot are grouped as a **setup**: each says whether it's the setup's **best take** or an **alternate**, and **Make › Only the best take of each setup** leaves the alternates out. Click one to see it in the Source Monitor (or in the sequence), **Keep** a moment it left out, or × to leave one out.
7. **Make it** – tick any mix:
   - **A selects sequence**, colour-coded by grade with a marker on every clip, in the **Order** you choose. Or **One sequence per grade**. Each select is laid straight from its clip – no subclip is made for it – so Premiere stays responsive (until 1.3.43 every select became a subclip first, which was slow).
   - **Sort into bins by type**: a bin per category, best first, each in its own colour – by grade, by shot size, by camera move, and **Special** (hero shots, reveals, 9:16, slow-mo, faces, action). Optionally **Also a sequence per category**.
   - **A bin of subclips by grade**, named like `001_BEST_closeup_87` – only when you tick it.
   - **Markers on the source clips** with the score and reasons, markers on the sequence you graded, and **Colour labels on the source clips**.
   - **Stills of the best frames**: a full-size PNG of the sharpest frame in each select (sharp, steady, faces if there are any; up to 50, best first) in *Documents › JMG Ultra Studio › Stills* – for thumbnails, posts and your photo edit.
   - **Mark the best**: your top selects (**The best (★)** in Fine-tune: top 3, 5, 10 or 10%) get their own colour (magenta), a ★, and go first.
   - **Include**: **All**, **BEST + GOOD** or **BEST only**.

**Check usability with a vision model** (under the selects, on this computer only): a vision model running on this computer – the one chosen in Settings › Vision & listening models, such as Gemma 4 E2B – looks at two or three small frames of each select and judges it as B-roll: sharp or soft, too dark or too bright, shaky, badly framed, something in the way, the camera still adjusting, anything happening. It gives *Usable*, *Maybe* or *Unusable* with a score out of 5 and the flaws it saw; it doesn't label what's in the shot. Choose **Best 30**, **Best 100** or **All**; the time it will take shows first. **Leave out what it calls unusable** moves those to *Left out* with why (press Keep to bring one back); **Let its view move the grade** moves a *Maybe* down a grade. Nothing leaves the computer and nothing is downloaded from here – with no vision model installed, the card says where to get one. What it said is remembered per clip, so changing a slider keeps it. **Show** has *Usable to the vision model* and *Maybe to the vision model*. A small model is a second opinion, not a judge: in the test here Gemma 4 E2B ranked a sharp shot above a dark and a blurry one, but it also called some sharp frames a little soft.

Nothing changes in your project until you press **Make it**; new items go in *JMG Ultra Studio › Selects*. **Remove Selects markers** takes the markers off again.

**Formats the panel can't read.** The panel reads H.264 MP4 files directly, and uses a clip's proxy if it has one. For 10-bit 4:2:2 (Lumix and others), iPhone HEVC, ProRes or RAW, leave **Make small analysis copies of clips the panel can't read** on: Media Encoder makes a 1280×720 copy with Premiere's own *High Quality 720 HD* preset. The copies stay in Ultra Studio's own folder, and times always match the original. They aren't added to your project unless you tick **Also attach them as proxies** (16:9 clips only).

### Subclip Maker – browse only the parts you chose
**Make subclips of**:
- **Clips in a bin**: every clip in it becomes a subclip of only the part between the In and Out you set on it (in Resolve: Mark In and Mark Out). Clips without In/Out are kept whole.
- **Clips on the timeline**: every clip in the open sequence becomes a subclip of the part used in the edit, in timeline order. Nested sequences, titles and adjustment layers are left out, and a clip's sound isn't made twice.

The subclips have restricted In/Out, so long clips show just that part in thumbnails and when you scrub. Your originals aren't changed.

- **Put them in** **a new bin**: next to the original bin, **"<bin> – Subclips"** (or **"<sequence> – Subclips"** for the timeline), or type another name. Or choose **a bin you choose** from the list.
- **Add handles** (off by default) adds a few seconds before and after each subclip (you set how many), never past the ends of the clip.
- They're numbered in filming order (timeline order for the timeline) with the original file name: *01 – C0012.MP4*.
- Only clips directly in the bin are used, not clips in bins inside it.
- If subclips with the same names are already there, you're asked first: **Replace** moves the earlier ones into **"<bin> – Subclips – earlier"** (add-ons can't delete clips – delete that bin yourself), **Add alongside** names the new ones *(2)*, *(3)*…

### Timeline Footage – every clip used in an edit, in one bin
Choose the **Sequence** you cut (the open one to start with) and press **Make the footage bin**:
- A new bin **JMG Ultra Studio › "<sequence> – Footage"** holds every clip used in the edit, each once – video, sound and photos, from every track and from nested sequences. Titles, graphics, adjustment layers, mattes and bars are left out and listed.
- Premiere keeps a clip in one bin only, so the bin holds **full-length copies** (subclips without fixed ends, of the same media files). Your own bins and clips aren't moved or changed. In Resolve they're new Media Pool clips of the same files; compound and multicam clips can't be looked inside from a script there, so they're listed as left out.
- **Also make a string out** (on to start with) makes a new sequence **"String out – footage from <sequence>"**, with the same settings as your edit, in the same bin: every clip used, end to end, at its **full length** – not the parts you used, and ignoring any In/Out set on the clips – in the order they first appear in the cut. It uses your original clips, so Match Frame leads back to them. Photos get 5 seconds.
- The result says how many clips, their total length, and anything left out and why. Running it again makes "… – Footage 2".

### Take Sets – the best take of each retake
For pieces to camera, interviews with do-overs and podcast reads. Pick the sequence and press **Find the takes**: every set of attempts at the same line is grouped – word for word, reworded, cut short or picked up again minutes later (with AI; without it, retakes that share most of their words). Paste the **Script** if there is one: sets are named after its lines and judged against it.

- Each set lists its takes, marked **complete** or **incomplete**, with a note on how they differ and ▶ to hear them. The **last complete take** is chosen; pick another, or **Keep every take** when they aren't really retakes.
- **What will be cut** lists every unchosen take (with the pause after it) – untick any to keep it.
- **Make a copy with the chosen takes** cuts the others out of a copy of the sequence, on every track together so nothing goes out of sync, and puts a marker on each kept take. Words from two takes are never stitched together. The original isn't changed.
- Takes are found from Story's transcripts of the clips in the sequence (only their text goes to the AI). Ask: *keep the best takes*.

### Story wiki – look anything up in the story

A quick reference to your story, made from every interview's transcript – for the moment you're cutting and think *where did Ruth grow up?* or *who is Uncle Max?*

- **Make the wiki** once: the AI reads every interview (as text – never the footage) and writes it. It's kept with the project, and **Update** brings in interviews added since (it tells you when they have been).
- **Overview**: what the story is, who's in it and how it unfolds, with a timeline of the dates that can be placed.
- **Interviews**: a summary of each interview, with its key moments.
- **People**, **Places**, **Dates** and **Things** (organisations, events, objects, words that need explaining): each with who or what it is, and its facts – every fact with the line that says it. Click an entry to open it.
- **Look something up**: typing searches the wiki at once, on this computer. Press **Return** (or **Ask**) and the AI answers from the interviews themselves in a sentence or two, with the lines that say so. Your recent questions stay as chips.
- Every fact and source can be played (▶), dragged onto the timeline or put at the playhead – as in Story › 3 Find.
- **Save as Word** makes a document of the whole wiki – handy for a producer or a client.
- It reads Story's shared transcript, so questions are cheap once it's been read in the last hour.
- Ask: *where did Ruth grow up?*, *who is Max?*, *make a story wiki*.

### Producer – notes on your cut, and a pick-up interview

A producer who has read every interview, as a second opinion. Two pages:

**Notes on the cut** – choose the sequence. The producer reads the interview lines heard in it, in order and with their times, next to everything in the interviews, and argues with it: your strongest line buried at 6:40, the same point made three times, a turn nobody explains, a slow middle, a better line you left out, and – at most twice – what really works.
- **What it's for** (optional) and the client's notes from Story › 4 Build are read with it.
- **Tone**: **Blunt** (argues against the cut, no softening) or **Supportive**. **Look hardest at**: everything, pace, clarity, structure, emotion or what's missing.
- Each note says why it matters and what to do, with the lines it's about: a line **in the cut** – ▶ jumps there in the sequence; a line **not in the cut** – play it, drag it onto the timeline or put it at the playhead.
- **Mark them on the sequence** puts a range marker where each note points, in the note's colour (only markers – nothing else changes; doing it again replaces them).
- **Answer back**: tell it the repetition is on purpose, or ask what it would open with – it reads the cut again and gives its notes again.
- **Copy** or **Save as text**.

**Pick-up interview** – what the story still needs that nobody has said (or not well enough to use), and the questions to get it, for a reshoot or a phone call.
- Give it **what the film needs to say**; it can also **check against your cut**, and **only ask some people**.
- **By person**: a question sheet for each person. **By gap**: what's missing, why it matters, the questions for it, and the closest anyone has come so far (to play or drag).
- The questions are open and one thing at a time, never leading. **Change it** (for example *Ruth can't be reached – give her questions to David*). **Copy** or **Save as Word**.
- Ask: *give me notes on my cut*, *play devil's advocate on this sequence*, *what should I ask in the pick-up interview*.

### Word cloud – the words said most

The words and phrases said most in your interviews, drawn as a cloud: the bigger the word, the more it's said. It reads Story's transcripts – the interviews (or the sequence) chosen in **Story › 1 Interviews › What to work on** – and counts on this computer; nothing is sent anywhere.

- **Who**: everyone but the interviewer (the default), everyone, or one person – to hear what each of them keeps coming back to.
- **Word forms together** counts *community* and *communities* as one word; **Phrases** adds two- and three-word phrases said in at least two lines (*local community*, *peace of mind*). Small words and fillers (*the*, *um*, *you know*) are left out. **Hide this word** takes one out of the cloud; **Show hidden words again** brings them back.
- **Click a word** to list every time it's said: the words around it, who said it, the interview and the time. **▶** plays it (in Premiere's Source Monitor; in Resolve, in the panel). Shift-click to pick several words. **Find** looks up any word or phrase, even one not in the cloud.
- **Build a sequence of the mentions**: **Just the words** (a supercut – each mention with a little air either side), the **Whole line**, or the **Full sentence**. Untick any you don't want. With several words picked, each gets its own group and colour. Each clip has a marker with the word and its line.
- **Drag a mention** onto the timeline to place its whole line (video and audio, cut to the line), or press its playhead button to put the line at the playhead – as in Story › 3 Find.
- **List** shows the words ranked with their counts; **How many words** sets the size. **Copy the counts** or **Save as spreadsheet** for a document or a report.
- **Order**: **As said**, or **Mix the voices** – taking turns between the people saying it, so one voice doesn't run on.
- **Add to Story as a theme** puts every line it's said in into a theme of yours.
- Ask: *word cloud*, or *build every time they say "community"*.

### B-roll finder – free stock footage, found for you
In **Advanced › B-roll finder**, type what you need, one request per line – *aerial of London at dusk*, *hands typing on a laptop*. Each request gets its own set of options and, later, its own folder.

1. **Where to look**: Pexels and Pixabay (each needs a free key, pasted here once), Wikimedia Commons (no key) and YouTube (through the **Download** tab's downloader). The Internet Archive and NASA can be ticked too.
2. **Only free-to-use footage** is on to start with: everything shown may be used in your film, some with a credit. Off, it also shows YouTube videos you'd need permission for – clearly marked, and never ticked for you. You can also choose a shape (16:9, 9:16, square…), the longest clip, and how many options to show per request. With AI on, **Let the AI word the searches** turns each request into two or three search phrases; only the text of your requests is sent.
3. Press **Find B-roll**: the options show with a preview that plays from the site, the length, the size and the licence in plain words. **Nothing is downloaded yet** – untick the ones you don't want.
4. Press **Download**: only the ticked clips go into a folder named after each request (choose where with **Choose folder…**), with a *Sources and licences.csv* beside them – every clip's page, author and licence, for your credits. Switch on **Also add to a bin in the project** to import them into *JMG Ultra Studio › B-roll › the request* as well.

In Ask, *“find B-roll of a busy market at night”* opens it with the request filled in.

### Auto Sync – cameras and sound recorders, lined up
In **Advanced › Auto Sync**, give it the clips of every camera and recorder – select them, pick a bin, or a sequence with one camera per video track and one recorder per audio track (they needn't be in the right place).

1. **Match by**: **Sound** (the cameras' own microphones are enough, however poor), **Timecode** (only for cameras and recorders set to the same clock) or **Both** (timecode first, sound for the rest).
2. **The new sequence**: keep the cameras' own sound, keep it muted, or leave it out (recorders always keep theirs); and **A colour for each camera**.
3. Press **Sync into a new sequence**. Your clips and sequences aren't changed: the new sequence (in *JMG Ultra Studio › Auto Sync*) has each camera and recorder on its own tracks, lined up. Takes that share no sound become separate groups, one after the other, each with a marker.

The report says how every clip was placed and how sure it is. Clips it couldn't place – silent, or nothing in common – go at the end after a *Not synced* marker, each with the reason; drag them into place yourself. Everything runs on this computer.

### Download – videos from online links
In **Advanced › Download**, paste links, one per line – YouTube, Vimeo, Instagram, TikTok, Facebook, X, Reddit, LinkedIn, Dailymotion and most other video sites.

- **Where they go**: a folder and a bin in your project (a new bin called *Web downloads*, or one you pick), or a folder only.
- **Quality**: **Best for editing** (H.264 MP4 up to 1080p – plays and scrubs smoothly, no converting), **Highest quality** (up to 4K, converted to H.264 – takes longer) or **Sound only** (M4A, for music and voice-overs). **Whole playlist when a link is one** is off unless you switch it on.
- The first time, press **Set up the downloader**: it fetches the two free tools it uses – yt-dlp, and ffmpeg to join picture and sound – once, into Ultra Studio's own folder. Sites change often: **Update the downloader** when downloads start failing.
- Press **Download and import** (or **Download** for a folder only).
- A video that needs a signed-in account asks how to sign in – a browser you're signed in to, or a cookies file – or you can skip it.

Only download videos you own or have permission to use.
