# mVFX – what MotionVFX's mDocumentary covers, and what our pack does instead

Research for the **mVFX** tab (1.3.29), done 5 Nov 2026 from the product page
https://www.motionvfx.com/store,mdocumentary-dvr,p3969.html (read in the browser; the page's own text, its
"Technical Specifications" and the hover-preview thumbnails). Nothing from the page is in the repository: no
pictures, names, fonts or files – only this description, so the pack we build covers the same ground with our own
type, layout and motion.

## What mDocumentary is

- Sold as "Ultimate Narrative Tools and Effects for Final Cut Pro & DaVinci Resolve". No Premiere version.
- The DaVinci Resolve version (DVR): **37 effects, 28 titles and 6 transitions + 5 LUTs**, installed through
  MotionVFX's own "mInstaller" app into Resolve's Effects Library (Fusion templates: titles, generators and effects
  you drag onto the timeline and edit in the Inspector). Needs Resolve 18.1.2+, macOS or Windows, 16 GB RAM, 4 GB
  VRAM; 49 MB. Works in horizontal and vertical timelines. Price shown: $109.
- The Final Cut version has 66 titles and 6 transitions (more because each FCP title is a fixed layout).
- The product page says nothing about how they animate, their fonts, colours or timings – only the hover previews
  do (summarised below). There is no manual on the page; a YouTube tutorial is linked.

## The categories on the page, and what each element looks like

| Category (count on the page) | What they are | Look, as far as the previews show |
|---|---|---|
| **Freeze Frames** (8) | The picture freezes and the subject is picked out: masked cut-outs with a dark or black-and-white surround, a frame or a circle, sometimes a name beside it. "Highlight objects with cinematic freeze frames … easy-to-use masks." | Dark/desaturated surround, a crisp edge round the subject, small captions. |
| **Overlay Effects** (42) | Looks laid over the footage: film grain and dust, light leaks, old-film gates and borders, projector flicker, vignettes, split screens, "evidence" frames, double exposure (a preset is named on the page), paper and scratch textures, colour washes. | Warm faded film, black-and-white, 8 mm/16 mm gate edges with rounded corners, dust specks, scratches. |
| **Typography** (30) | Names and roles (interviewee lower thirds), "original idea by" credits, three-name cards, time jumps ("13 years later"), chapter and location titles, case-file / typewriter stamps with a handwritten scrawl, credits lists, quotes. | Mostly white on black or over footage: a serif with wide letterspacing for the big words, a small sans in capitals for the roles, a monospace "typewriter" for stamps, a handwritten line for signatures. Thin rules and brackets; nothing boxed or colourful. |
| **Timelines** (6) | A dated ruler: a line with ticks and a date ("October 1991") that moves along as years pass; a decade bar. | Thin white line, serif caps for the date, small tick marks. |
| **Transitions** (8) | Light-leak burns, film burns, flash frames, a grainy dip. | Warm light washes over the cut. |
| **Backgrounds** (8) | Dark dusty gradients, dim blurred scenes, paper and texture plates to put titles on. | Near-black with dust and a soft light, or warm paper. |
| **Movements** (14) | Camera moves on a clip: push in, pull out, pans, tilts, handheld drift, a zoom with the subject marked, focus-pull style arrows (the thumbnails are line icons of the move). | Slow, smooth, small. |
| **LUTs** (5) | Five colour looks named after memories: faded, cold night, warm coffee, expired film and reunion. | Faded blacks, warm or cool casts, lifted shadows. |

How it is used in Resolve: drag the title/effect/generator from the Effects Library, type the words in the
Inspector, pick colours and position there, trim its length on the timeline; the in/out animations follow the
clip's length. Freeze frames and masks are drawn on the clip. The LUTs are .cube files for the Colour page.

## Our pack (original – designed from the use cases, not from their files)

The **mVFX** tab holds a "Documentary pack" built from the same categories, with our own type, layout and motion:

| Our category | Presets | Premiere | Resolve |
|---|---|---|---|
| **Lower thirds** | Hairline, Tag, Block, Bracket, Stacked, Underline, Side bar, Typewriter | Native text layers (Premiere's Basic Title template with our font, size, colour, position), the rules/bars as alpha PNGs drawn by the panel, keyframed in/out moves – all editable in Effect Controls / Essential Graphics. Speaker names from Story offered as a source. | Our own Fusion title templates (`.setting`), installed into Resolve's Edit › Titles library and inserted at the playhead; words, colours and sizes are Inspector controls; the animation stretches with the clip. |
| **Titles & cards** | Chapter, Section number, Opening title, Location & date, Time jump, Quote, Credits, Three names, End card, Caption | as above | as above |
| **Timelines & dates** | Date ruler, Era bar, Typewriter stamp, Day counter | text + PNG ruler | Fusion title |
| **Overlays** | Film grain, Dust & scratches, Vignette, Warm light leak, Cool light leak, Letterbox 2.39, Film gate, Paper wash, Scan lines, Flicker | alpha PNG (drawn by the panel at the sequence size), opacity/motion keyframes where the look moves | Fusion generators (FastNoise, Background, masks) with controls |
| **Backgrounds** | Dusty dark, Paper, Slate, Ink, Linen, Spotlight | PNG plate | Fusion generator |
| **Freeze frames** | Spotlight, Black & white, Name tag, Outline box | The frame at the playhead exported as PNG (`exportFrame`), placed above the clip for N seconds, with the look on top | The same (`exportFrame`) – Resolve lays stills for 5 s; the look is a generator above |
| **Movements** | Push in, Pull out, Pan left, Pan right, Tilt up, Tilt down, Drift, Punch | Motion keyframes with ease | Resolve doesn't let add-ons keyframe: said plainly, a static punch-in offered instead |
| **Transitions** | Light leak, Flash, Film burn, Grain dip, Cross dissolve, Dip to black | the overlay over the cut + the dissolve (`editApply`) | the overlay generator at the playhead (centred on the cut); Resolve doesn't let add-ons add transitions |
| **Looks** (5) | Faded memory, Warm archive, Cold night, Bleach, Sepia | Lumetri Color with matching settings, and the .cube saved for Lumetri's Input LUT | `SetLUT` of the .cube on the clip's first node |

Everything stays editable in the editor. Where an editor can't do it, the button says so (like Quick effects).


## Second study (18 Nov 2026): every element's preview clip, and how to build the same range in Premiere

The collection page lists 81 elements (Final Cut Pro only – not sold for Premiere or Resolve): Typography 24, Placeholders 2,
Overlay Effects 29 (six of them freeze frames), Add-ons 3, Transitions 8, Camera Movements 9, Backgrounds 6. Each has a
6-second preview clip (transitions 1–3 s); all were viewed frame by frame (entrance, hold, exit).

What the titles have in common – this is the look worth having:
- Small type. Serif capitals and small capitals with wide letter-spacing, off-white on dark; a second line smaller and greyer.
  Nothing boxed, no bars, no accent colour.
- Letters arrive one at a time in a mixed order, each fading in from a soft blur over about half a second; the whole line is
  there after about a second; the exit is the same, shorter.
- Dates are objects: a year whose digits roll like a counter; a strip of weekdays with the day ringed by a pen stroke; a
  ruled axis of ticks with a marker; a “time jump” where the axis slides and one date replaces another; a rolling clock time.
- Lists are quiet: credits in two columns (role small and grey on the left, name on the right), a cast row, three facts side
  by side each with a tiny label.
- Handwriting for a human touch: a scrawled heading, a handwritten paragraph, a name with a curved pointer line, an arrow.
- Longer text (a statement, a quote) sits on a dimmed picture and types on.
- Freeze frames cut the person out of a blurred, drained background (needs a subject mask – not something an add-on can
  make in Premiere or Resolve; ours hold the frame with a spotlight or black & white instead).

How this can and can't be done in Premiere (checked against Adobe's scripting documentation and community answers):
- Premiere's own text can't be animated per letter, and its letter-spacing can't be keyframed; add-ons can only set a
  graphic's words and keyframe whole-clip Motion and Opacity. Per-letter animation normally comes from After Effects as a
  Motion Graphics template – which we can't author here.
- A pre-rendered clip with transparency is the recognised other route, and it gives exact control of the motion. So the
  animated presets are drawn by the panel (canvas) and handed over as a numbered PNG sequence: straight alpha, square pixels,
  the sequence's size and frame rate. Numbered stills take Premiere's “indeterminate media timebase” on import, so the clip's
  frame rate is then set to the sequence's (`setOverrideFrameRate`); the e2e test compares exported frames with the drawing
  to prove the rate, size and transparency.
- Motion that feels smooth: entrances ease out (fast, then settling), exits ease in and are shorter, nothing overshoots;
  letters are staggered by about a frame; a line takes 12–24 frames to draw; a hold long enough to read the words twice.

Ours are original designs in that range (names, layout, timing and drawing are our own; no MotionVFX file, name or artwork
is used): see `js/tools/39-mvfx-motion.js` and `dev/mvfx-preview.html` (every preset animating, outside the editor).
(The photo card, map, marked page and cut-out freeze frames that were missing here came in the third study, below.)

## Third study (23 Dec 2026): the wider range, and doing better than a template pack

Apple bought MotionVFX in March 2026 and says new templates are for Final Cut subscribers, so nothing like it is coming to
Premiere or Resolve. Looked at next to mDocumentary: mSeries Classified (evidence folders, locations map, film slides),
mStyle Newspaper, mStorytelling (timelines, camera, magnifier) and mInfographics 2 (charts, counters, country maps).

What a template pack can't do, and this can, because it knows the film and runs on the computer:
| A template pack | Here |
|---|---|
| Type each lower third and find its place by hand | **Name everyone**: Story knows who speaks when; the timeline says who's on screen |
| One card at a time | **Titles from markers**; **Restyle every title** in one press |
| “Freeze Frame” elements need a mask drawn by hand | the person is cut out by macOS (Vision's foreground mask, ~0.5 s) |
| Document highlight placed and timed by hand | type the phrase; macOS reads the page and finds it |
| Drop zones | the same photo with depth: cut out, the gap behind them filled, two layers moving |

How it's built: `39-mvfx-motion.js` gained kinds of item (`TYPES`); `39-mvfx-numbers.js` and `39-mvfx-my-pictures.js` add
theirs; `39-mvfx-pics.js` loads files and asks macOS; `39-mvfx-film.js` plans the whole-film tools.

Not built: a world map with zoom to a country. It needs outline data (Natural Earth, public domain, under 1 MB) and a list
of places; nothing on the Mac had it, and downloading it needs the user's OK. Route on a map works with the user's own map.
