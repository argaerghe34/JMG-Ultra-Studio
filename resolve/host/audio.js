// JMG Ultra Studio – Resolve side for the sound tools (the Resolve versions of jsx/tools/audio.jsx).
// From Resolve 21.1 a timeline clip's volume is its 'AudioVolume' property in dB (measured in 21.2: read 0, set 3,
// read 3), so soundGain changes every clip's level on the copy, as Premiere does. Resolve 20 has no clip volume at
// all, and no Resolve lets add-ons keyframe it, so soundDuck (and soundGain on Resolve 20) say so plainly with the
// nearest thing to do by hand; Sound Check then marks the speech on the copy instead (js/tools/31-sound.js).
'use strict';

const NO_VOLUME = 'Resolve doesn’t let add-ons change clip volume yet.';
const NO_KEYS = 'Resolve doesn’t let add-ons keyframe clip volume yet.';

module.exports = function (R) {
  return {
    /** Locked tracks that hold clips (cutting time out of the timeline would leave them out of sync). a: {seqId} → ['V2', 'A1'] */
    lockedTracksWithClips(a) {
      const tl = R.needSeq(a.seqId), out = [];
      for (const [type, letter] of [['video', 'V'], ['audio', 'A']]) {
        for (let t = 1, n = tl.GetTrackCount(type); t <= n; t++) {
          let locked = false; try { locked = !!tl.GetIsTrackLocked(type, t); } catch (e) { /* older Resolve: no locks to read */ }
          if (locked && R.items(tl, type, t).length) out.push(letter + t);
        }
      }
      return out;
    },

    /**
     * Every clip's volume on the tracks that play changed by db (as Premiere's soundGain), through the AudioVolume
     * property (Resolve 21.1+). Resolve's clip volume goes up to +30 dB: a clip that would go over is held there and
     * counted. Keyframed volume can't be read by script, so keyframed is always 0. Refused plainly on Resolve 20.
     * a: {seqId, db} -> {clips, capped, keyframed}
     */
    soundGain(a) {
      const tl = R.needSeq(a.seqId), db = Number(a.db) || 0, MAX = 30, MIN = -100;
      const out = { clips: 0, capped: 0, keyframed: 0 }, items = [];
      for (let t = 1, n = tl.GetTrackCount('audio'); t <= n; t++) {
        let on = true; try { on = tl.GetIsTrackEnabled('audio', t) !== false; } catch (e) { /* on */ }
        if (on) items.push(...R.items(tl, 'audio', t));
      }
      const level = ti => { try { const v = ti.GetProperty('AudioVolume'); return typeof v === 'number' && isFinite(v) ? v : null; } catch (e) { return null; } };
      if (items.length && !items.some(ti => level(ti) != null)) {
        throw R.err('HOST_SCRIPT', 'soundGain: TimelineItem has no AudioVolume property (Resolve before 21.1)', NO_VOLUME,
          `Update to Resolve 21.1 or later, or do it in Resolve: select all the clips in the timeline, right-click › Normalize Audio Levels, choose ITU-R BS.1770-4 and the target loudness (or raise the Bus 1 fader on the Fairlight page by ${Math.abs(db).toFixed(1)} dB${db < 0 ? ' down' : ''}).`);
      }
      const failed = [];
      for (const ti of items) {
        const now = level(ti);
        if (now == null) continue;
        let want = Math.round((now + db) * 10) / 10;
        if (want > MAX) { want = MAX; out.capped++; }
        want = Math.max(MIN, want);
        try { if (ti.GetProperty('AudioVolumeEnabled') === false) ti.SetProperty('AudioVolumeEnabled', true); } catch (e) { /* not there */ }
        let ok = false; try { ok = !!ti.SetProperty('AudioVolume', want); } catch (e) { /* refused */ }
        if (ok) out.clips++; else { let nm = ''; try { nm = String(ti.GetName() || ''); } catch (e) { /* none */ } failed.push(nm); }
      }
      if (failed.length && !out.clips) throw R.err('HOST_SCRIPT', 'soundGain: SetProperty(AudioVolume) refused for ' + failed.slice(0, 5).join(', '), 'Resolve wouldn’t change the clips’ volume.', 'Check the audio tracks aren’t locked, then try again.');
      if (failed.length) out.failed = failed.length;
      return out;
    },
    /** Premiere: Volume keyframes ducking the music under speech. No Resolve lets add-ons keyframe volume (21.2). a: {seqId, clips, db} */
    soundDuck(a) {
      R.needSeq(a.seqId);
      throw R.err('HOST_SCRIPT', 'soundDuck: no volume keyframe call in Resolve’s scripting API (21.2)', NO_KEYS,
        `Duck the music by hand: on the Fairlight page, add Dynamics to the music track and turn on its compressor’s sidechain from the dialogue track (about ${Math.abs(Number(a.db) || 12)} dB of reduction), or keyframe the music clips’ Volume in the Inspector.`);
    }
  };
};
module.exports.NO_VOLUME = NO_VOLUME;
module.exports.NO_KEYS = NO_KEYS;
