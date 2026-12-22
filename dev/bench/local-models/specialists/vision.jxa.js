// Apple's built-in Vision, no download:  osascript -l JavaScript vision.jxa.js <passes> <which,…> photo.jpg …
// which: faces landmarks quality aesthetics text. Prints one JSON object; times are ms per request, per pass.
ObjC.import('Vision'); ObjC.import('Foundation');
function run(argv) {
  const passes = +argv[0], which = argv[1].split(','), files = argv.slice(2), now = () => $.NSDate.date.timeIntervalSince1970 * 1000;
  const mk = { faces: () => $.VNDetectFaceRectanglesRequest.alloc.init, landmarks: () => $.VNDetectFaceLandmarksRequest.alloc.init,
    quality: () => $.VNDetectFaceCaptureQualityRequest.alloc.init, aesthetics: () => $.VNCalculateImageAestheticsScoresRequest.alloc.init,
    text: () => { const r = $.VNRecognizeTextRequest.alloc.init; r.recognitionLevel = 0; r.usesLanguageCorrection = false; return r; } };
  // Vision counts y from the bottom; here y is from the top, all as fractions of the photo.
  const box = o => { const b = o.boundingBox, f = x => Math.round(x * 1e4) / 1e4; return [f(b.origin.x), f(1 - b.origin.y - b.size.height), f(b.size.width), f(b.size.height)]; };
  const out = {};
  for (let p = 0; p < passes; p++) for (const f of files) {
    const name = f.split('/').pop(), rec = out[name] = out[name] || { ms: {} };
    for (const w of which) {
      const t = now(), h = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(f), $({})), r = mk[w]();
      const ok = h.performRequestsError($([r]), null), ms = now() - t; (rec.ms[w] = rec.ms[w] || []).push(Math.round(ms * 10) / 10);
      if (p) continue;
      const a = []; if (ok && !r.results.isNil()) for (let i = 0; i < Number(r.results.count); i++) a.push(r.results.objectAtIndex(i));
      if (w === 'aesthetics') rec[w] = a.length ? { score: a[0].overallScore, utility: a[0].isUtility } : null;
      else if (w === 'text') rec[w] = a.map(o => ObjC.unwrap(o.topCandidates(1).objectAtIndex(0).string));
      else if (w === 'quality') rec[w] = a.map(o => ({ box: box(o), q: ObjC.unwrap(o.faceCaptureQuality) }));
      else rec[w] = a.map(o => ({ box: box(o), conf: Math.round(o.confidence * 100) / 100 }));
    }
  }
  return JSON.stringify(out);
}
