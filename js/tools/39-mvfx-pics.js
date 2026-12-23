/* JMG Ultra Studio – mVFX › the user's own pictures: reads a photo, scan or held frame into an asset the drawing uses
   (39-mvfx-my-pictures.js) – {img, w, h} – and, when a preset needs it, cuts the person out ({subject, behind, centre})
   or finds where every word is ({words}). Both are done by macOS itself (Apple's Vision framework, macOS 14 or later,
   asked through osascript like js/core/mac-senses.js): nothing is downloaded, and no picture leaves the computer.
   On Windows and older Macs a photo with depth simply moves, a page is marked by dragging a box, and the cut-out
   freeze frames say they need a Mac. */
(function () {
  'use strict';
  const US = window.US, fs = require('fs'), path = require('path'), os = require('os');
  const ROOM = 110e6;               // pixels kept loaded at once (about 440 MB): the least recently used go first
  const LONG = 4200, MASK = 2600, MANY = 2200;   // the longest side kept for drawing, and for a cut-out's edge
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  /* ---------- what macOS is asked ---------- */
  const JXA = `ObjC.import('Vision'); ObjC.import('Foundation'); ObjC.import('CoreImage'); ObjC.import('AppKit');
function run(argv) {
  const pic = argv[0], out = argv[1], want = argv[2], r4 = x => Math.round(x * 1e4) / 1e4, res = { n: 0, words: null, err: '' };
  const h = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(pic), $({})), ask = [];
  const cut = want.indexOf('c') >= 0 && !$.NSClassFromString('VNGenerateForegroundInstanceMaskRequest').isNil() ? $.VNGenerateForegroundInstanceMaskRequest.alloc.init : null;
  const read = want.indexOf('r') >= 0 ? $.VNRecognizeTextRequest.alloc.init : null;
  if (cut) ask.push(cut);
  if (read) { read.recognitionLevel = 0; read.usesLanguageCorrection = true; try { read.automaticallyDetectsLanguage = true; } catch (e) {} ask.push(read); }
  if (!ask.length) return JSON.stringify(res);
  if (!h.performRequestsError($(ask), null)) { res.err = 'the picture could not be looked at'; return JSON.stringify(res); }
  if (cut && !cut.results.isNil() && Number(cut.results.count)) {
    const o = cut.results.objectAtIndex(0); res.n = Number(o.allInstances.count);
    if (res.n) {
      const buf = o.generateScaledMaskForImageForInstancesFromRequestHandlerError(o.allInstances, h, null);
      const ok = $.CIContext.context.writePNGRepresentationOfImageToURLFormatColorSpaceOptionsError($.CIImage.imageWithCVPixelBuffer(buf), $.NSURL.fileURLWithPath(out), $.kCIFormatL8, $.CGColorSpaceCreateDeviceGray(), $({}), null);
      if (!ok) { res.n = 0; res.err = 'the cut-out could not be saved'; }
    }
  }
  if (read && !read.results.isNil()) {
    res.words = [];
    for (let i = 0; i < Number(read.results.count); i++) {
      const c = read.results.objectAtIndex(i).topCandidates(1).objectAtIndex(0), s = ObjC.unwrap(c.string), re = /\\S+/g; let m;
      while ((m = re.exec(s))) { const b0 = c.boundingBoxForRangeError($.NSMakeRange(m.index, m[0].length), null); if (b0.isNil()) continue; const b = b0.boundingBox; res.words.push([m[0], r4(b.origin.x), r4(1 - b.origin.y - b.size.height), r4(b.size.width), r4(b.size.height), i]); }
    }
  }
  return JSON.stringify(res);
}`;
  const isMac = () => process.platform === 'darwin' && fs.existsSync('/usr/bin/osascript');
  const macAt = n => isMac() && parseInt(os.release(), 10) >= n;   // Darwin 23 = macOS 14, 20 = macOS 11
  /** Can this computer cut a person out? And read a page? */
  const canCut = () => macAt(23), canRead = () => macAt(20);

  const spawn = (cmd, args, ms) => new Promise((ok, no) => require('child_process').execFile(cmd, args, { timeout: ms, maxBuffer: 64 * 1024 * 1024 }, (e, out, err) => (e ? no(new Error(String(err || e.message || e).trim().slice(-300))) : ok(String(out)))));
  /** One picture, one question at a time. what: 'c' (cut out) and / or 'r' (read). -> {n, words, mask: Buffer | null} */
  let line = Promise.resolve();
  function look(jpeg, what) {
    const mine = line.then(async () => {
      const dir = fs.mkdtempSync(path.join(US.fsx.tempDir(), 'mvfx-look-'));
      try {
        fs.writeFileSync(path.join(dir, 'ask.js'), JXA); fs.writeFileSync(path.join(dir, 'p.jpg'), jpeg);
        const r = JSON.parse(await spawn('/usr/bin/osascript', ['-l', 'JavaScript', path.join(dir, 'ask.js'), path.join(dir, 'p.jpg'), path.join(dir, 'm.png'), what], 60000));
        if (r.err) throw new Error(r.err);
        return { n: r.n, words: r.words, mask: r.n ? fs.readFileSync(path.join(dir, 'm.png')) : null };
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* cleaned at the next start */ } }
    });
    line = mine.catch(() => {});
    return mine;
  }

  /* ---------- reading a picture ---------- */
  /**
   * A file's bytes as a picture, the right way up. As an <img>: it turns a phone photo as its EXIF says, in every
   * version – Premiere's panels run Chromium 99, where createImageBitmap has no { imageOrientation: 'from-image' }.
   */
  function bitmap(buf) {
    const url = URL.createObjectURL(new Blob([buf])), i = new Image();
    return new Promise((ok, no) => { i.onload = () => ok(i); i.onerror = () => no(new Error('not a picture this browser reads')); i.src = url; })
      .then(() => ({ width: i.naturalWidth, height: i.naturalHeight, img: i, close() { URL.revokeObjectURL(url); } }), e => { URL.revokeObjectURL(url); throw e; });
  }
  async function decode(file) {
    const buf = fs.readFileSync(file);
    try { return await bitmap(buf); } catch (e) {
      // HEIC, TIFF, PSD, camera raw: macOS turns it into a JPEG for us
      if (isMac()) { const dir = fs.mkdtempSync(path.join(US.fsx.tempDir(), 'mvfx-pic-')), to = path.join(dir, 'p.jpg'); try { await spawn('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', file, '--out', to], 60000); return await bitmap(fs.readFileSync(to)); } catch (x) { /* said below */ } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (x) { /* later */ } } }
      throw new US.UserError('BAD_INPUT', { title: `“${path.basename(file)}” can’t be read as a picture.`, action: 'Save it as a JPEG or PNG, then choose that.', detail: String((e && e.message) || e) });
    }
  }
  const jpegOf = async c => (document.hidden ? Buffer.from(c.toDataURL('image/jpeg', 0.95).split(',')[1], 'base64') : new Promise(r => c.toBlob(async b => r(Buffer.from(await b.arrayBuffer())), 'image/jpeg', 0.95)));

  /** The background without the person: what's round them grown inwards, soft (it's only ever seen at their edge, out of focus). */
  function fillBehind(img, w, h, mask) {
    const k = Math.min(1, 720 / Math.max(w, h)), sw = Math.round(w * k), sh = Math.round(h * k), grown = canvas(sw, sh), g = grown.getContext('2d'), d = Math.max(2, Math.round(sw * 0.012));
    for (let i = 0; i < 16; i++) g.drawImage(mask, Math.cos(i / 8 * Math.PI) * d, Math.sin(i / 8 * Math.PI) * d, sw, sh);
    const base = canvas(sw, sh), b = base.getContext('2d'); b.drawImage(img, 0, 0, sw, sh); b.globalCompositeOperation = 'destination-out'; b.drawImage(grown, 0, 0); b.drawImage(grown, 0, 0);
    b.globalCompositeOperation = 'destination-over'; b.imageSmoothingQuality = 'high';
    for (let n = 2; Math.min(sw, sh) / n >= 2; n *= 2) { const s = canvas(sw / n, sh / n), x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(base, 0, 0, s.width, s.height); for (let i = 0; i < 3; i++) b.drawImage(s, 0, 0, sw, sh); }
    b.fillStyle = '#55524d'; b.fillRect(0, 0, sw, sh);
    const patch = canvas(sw, sh), p = patch.getContext('2d'); if ('filter' in p) p.filter = `blur(${Math.max(1, Math.round(sw * 0.006))}px)`; p.drawImage(base, 0, 0); if ('filter' in p) p.filter = 'none';
    p.globalCompositeOperation = 'destination-in'; if ('filter' in p) p.filter = `blur(${Math.max(1, Math.round(d * 0.5))}px)`; p.drawImage(grown, 0, 0); if ('filter' in p) p.filter = 'none';
    const out = canvas(w, h), o = out.getContext('2d'); o.drawImage(img, 0, 0, w, h); o.imageSmoothingQuality = 'high'; o.drawImage(patch, 0, 0, w, h);
    return out;
  }
  /** A grey mask picture -> the same as see-through (white stays), and where its middle is across (0–1). */
  function alphaOf(bmp) {
    const k = Math.min(1, MASK / Math.max(bmp.width, bmp.height)), c = canvas(bmp.width * k, bmp.height * k), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp.img, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    const d = x.getImageData(0, 0, c.width, c.height), a = d.data; let sum = 0, at = 0;
    for (let i = 0, px = 0; i < a.length; i += 4, px++) { const v = a[i]; a[i] = a[i + 1] = a[i + 2] = 255; a[i + 3] = v; if (v > 127) { sum++; at += px % c.width; } }
    x.putImageData(d, 0, 0);
    return { mask: c, centre: sum ? at / sum / c.width : 0.5, share: sum / (c.width * c.height) };
  }

  const kept = new Map();   // file | when it was changed -> asset
  const keyOf = file => { try { const s = fs.statSync(file); return `${file}|${s.size}|${Math.round(s.mtimeMs)}`; } catch (e) { return null; } };
  /** What's already loaded for a file, or null. */
  const get = file => { const k = file && keyOf(file), e = k && kept.get(k); if (!e || !e.asset) return null; kept.delete(k); kept.set(k, e); return e.asset; };   // moved to the end: the last one used
  const pixels = a => (a ? a.w * a.h * (1 + (a.subject ? 1 : 0) + (a.behind ? 1 : 0)) : 0);
  /** Let go of the pictures used longest ago until what's kept fits. Whoever is drawing holds its own (see held). */
  function trim(room = ROOM) {
    let n = 0; for (const e of kept.values()) n += pixels(e.asset);
    for (const [k, e] of Array.from(kept)) { if (n <= room) break; if (!e.asset || e.now) continue; n -= pixels(e.asset); kept.delete(k); }
    return n;
  }
  /** The longest side a preset wants of a picture, and whether one in memory is smaller than that (and than it could be). */
  const sizeFor = d => (d && d.multi ? MANY : LONG), short = (a, cap) => a.cap < cap && a.long > a.cap;
  /**
   * Load a picture. o: {cut, read} – what the preset needs of it (skipped where this computer can't).
   * -> the asset: {img, w, h, file, subject?, behind?, centre?, words?, nobody? (looked, and there was nobody to cut out)}
   */
  function load(file, o = {}) {
    const k = keyOf(file);
    if (!k) return Promise.reject(new US.UserError('NOTHING_FOUND', { title: `“${path.basename(String(file))}” isn’t there any more.`, action: 'Choose the picture again.' }));
    let e = kept.get(k); if (!e) { e = { asset: null, busy: Promise.resolve(), now: 0 }; kept.set(k, e); }
    e.now++;
    const run = e.busy.then(async () => {
      const cap = sizeFor(o);
      if (!e.asset || short(e.asset, cap)) {   // not loaded yet – or only small, for a table of photos, and now it fills the frame
        const had = e.asset, b = await decode(file), s = Math.min(1, cap / Math.max(b.width, b.height)), c = canvas(b.width * s, b.height * s), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b.img, 0, 0, c.width, c.height); const long = Math.max(b.width, b.height); if (b.close) b.close();
        e.asset = { img: c, w: c.width, h: c.height, file, cap, long }; if (had && had.words) e.asset.words = had.words;   // where the words are is in fractions: still right
      }
      const a = e.asset, cut = o.cut && !a.subject && !a.nobody && canCut(), read = o.read && !a.words && canRead();
      if (cut || read) {
        const r = await look(await jpegOf(a.img), (cut ? 'c' : '') + (read ? 'r' : ''));
        if (read) a.words = r.words || [];
        if (cut) {
          const m = r.mask ? alphaOf(await bitmap(r.mask)) : null;
          if (!m || m.share < 0.004 || m.share > 0.97) a.nobody = true;
          else { const s = canvas(a.w, a.h), x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(a.img, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(m.mask, 0, 0, a.w, a.h); a.subject = s; a.centre = m.centre; a.behind = fillBehind(a.img, a.w, a.h, m.mask); }
        }
      }
      return a;
    });
    e.busy = run.catch(() => {});
    run.catch(() => { if (!e.asset) kept.delete(k); }).then(() => { e.now--; trim(); });
    return run;
  }

  /* ---------- a preset's pictures ---------- */
  const files = (preset, v) => (preset.pics || []).reduce((out, d) => { const f = (v.pics || {})[d.id]; return out.concat((Array.isArray(f) ? f : f ? [f] : []).map(file => ({ d, file }))); }, []);
  /** Load everything a preset uses with these values. -> [assets] */
  const ready = (preset, v) => Promise.all(files(preset, v).map(x => load(x.file, x.d)));
  /** The same, held by whoever is drawing them: file -> asset, so a picture let go meanwhile is still there. */
  const held = async (preset, v) => { const list = files(preset, v), got = await Promise.all(list.map(x => load(x.file, x.d))); return new Map(list.map((x, i) => [x.file, got[i]])); };
  /** Is everything it uses loaded already (so it can be drawn now)? */
  const loaded = (preset, v) => files(preset, v).every(x => { const a = get(x.file); return a && !short(a, sizeFor(x.d)) && (!x.d.cut || a.subject || a.nobody || !canCut()) && (!x.d.read || a.words || !canRead()); });
  /** The picture that has to be chosen before this preset can be added, or null. */
  const missing = (preset, v) => (preset.pics || []).find(d => { if (d.optional || d.frame) return false; const f = (v.pics || {})[d.id]; return Array.isArray(f) ? !f.length : !f; }) || null;
  /** id -> the asset to draw: the chosen picture once it's loaded, else the drawn stand-in – but with `hold` (held above, for a clip that goes in the film) a chosen picture or nothing, never a stand-in for it. */
  function resolver(preset, v, hold) {
    const S = US.mvfxMine && US.mvfxMine.standIn;
    return id => {
      const [base, n] = String(id).split(':'), d = (preset.pics || []).find(x => x.id === base), f = (v.pics || {})[base], file = Array.isArray(f) ? f[+n || 0] : f, a = file ? (hold ? hold.get(file) : get(file)) : null;
      if (hold && file && !a) throw new US.UserError('HOST_SCRIPT', { title: `“${path.basename(file)}” wasn’t ready to draw.`, action: 'Try again.' });
      return a || (d && S && !(Array.isArray(f) && f.length && !file) ? S(d.stand || 'place', n != null ? +n : base === 'b' ? 1 : 0) : null);
    };
  }
  /** What identifies the pictures of a title (for its folder's name): the files and when they were changed. */
  const sign = (preset, v) => files(preset, v).map(x => keyOf(x.file) || x.file);

  US.mvfxPics = { load, get, trim, held, ready, loaded, missing, resolver, sign, files, canCut, canRead, EXT: isMac() ? ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'tif', 'tiff', 'psd'] : ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'], _look: look, _alphaOf: alphaOf, _short: short, _sizeFor: sizeFor };
})();
