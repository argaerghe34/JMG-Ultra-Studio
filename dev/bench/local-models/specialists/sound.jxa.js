// Apple's built-in sound classifier, no download:  osascript -l JavaScript sound.jxa.js <overlap 0-0.95>[@window seconds, else Apple's 3] a.wav b.wav …   ("classes" = list its names)
// Prints JSON: per file the ms taken, the media seconds, and one row per window: [timeRange as text, {name: confidence, … top 12}].
ObjC.import('SoundAnalysis'); ObjC.import('Foundation'); ObjC.import('AVFoundation');
function run(argv) {
  const mk = () => $.SNClassifySoundRequest.alloc.initWithClassifierIdentifierError('com.apple.SoundAnalysis.classifier.v1', null);
  if (argv[0] === 'classes') return JSON.stringify(ObjC.deepUnwrap(mk().knownClassifications));
  let rows = [], err = '';
  ObjC.registerSubclass({ name: 'JMGSoundObserver', superclass: 'NSObject', protocols: ['SNResultsObserving'], methods: {
    'request:didProduceResult:': { types: ['void', ['id', 'id']], implementation: function (q, r) {
      let t = ''; try { t = ObjC.unwrap(r.valueForKey('timeRange').description); } catch (e) { t = 'ERR ' + e; }   // r.timeRange itself is not bridged
      try { const o = {}, c = r.classifications; for (let i = 0; i < 12; i++) { const k = c.objectAtIndex(i); o[ObjC.unwrap(k.identifier)] = Math.round(k.confidence * 1000) / 1000; } rows.push([t, o]); } catch (e) { err = String(e); } } },
    'request:didFailWithError:': { types: ['void', ['id', 'id']], implementation: function (q, e) { err = ObjC.unwrap(e.localizedDescription); } },
    'requestDidComplete:': { types: ['void', ['id']], implementation: function (q) {} } } });
  // windowDuration is a CMTime, which JavaScript can't make: its 24 raw bytes (value in ms, timescale 1000, flags 1 = valid, epoch 0) go in through an NSValue
  const cmtime = sec => {
    const ms = Math.round(sec * 1000), by = [ms & 255, (ms >> 8) & 255, 0, 0, 0, 0, 0, 0, 232, 3, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let s = '';
    for (let i = 0; i < 24; i += 3) { const n = by[i] << 16 | by[i + 1] << 8 | by[i + 2]; s += A[n >> 18] + A[n >> 12 & 63] + A[n >> 6 & 63] + A[n & 63]; }
    return $.NSValue.valueWithBytesObjCType($.NSData.alloc.initWithBase64EncodedStringOptions(s, 0).bytes, '{?=qiIq}'); };
  const [overlap, win] = argv[0].split('@').map(Number);
  const out = {};
  for (const f of argv.slice(1)) {
    rows = []; err = '';
    const t0 = $.NSDate.date.timeIntervalSince1970, an = $.SNAudioFileAnalyzer.alloc.initWithURLError($.NSURL.fileURLWithPath(f), null), q = mk(), ob = $.JMGSoundObserver.alloc.init;
    if (win) q.setValueForKey(cmtime(win), 'windowDuration'); q.overlapFactor = overlap; an.addRequestWithObserverError(q, ob, null); an.analyze;
    out[f.split('/').pop()] = { ms: Math.round(($.NSDate.date.timeIntervalSince1970 - t0) * 1000), err, rows };
  }
  return JSON.stringify(out);
}
