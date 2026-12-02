// JMG Ultra Studio – Clip colours (Resolve side): colour the clips selected in the Timeline (Timeline.GetSelectedClips,
// Resolve 21.0.4 and later), or give them the next colour. Same commands and results as jsx/tools/clipcolour.jsx.
'use strict';

/** Resolve's 16 clip colours, in the order its Clip Color menu lists them. */
const ORDER = ['Orange', 'Apricot', 'Yellow', 'Lime', 'Olive', 'Green', 'Teal', 'Navy', 'Blue', 'Purple', 'Violet', 'Pink', 'Tan', 'Beige', 'Brown', 'Chocolate'];

module.exports = (R) => {
  const tryCall = (f, d) => { try { return f(); } catch (e) { return d; } };
  const selected = tl => R.list(tryCall(() => (typeof tl.GetSelectedClips === 'function' ? tl.GetSelectedClips() : []), [])).filter(Boolean)
    .filter(ti => /^(video|audio|generator|title|fusion)$/i.test(String(tryCall(() => ti.GetType(), 'video'))));

  return {
    /** a: {seqId} -> {selected, sequence, colours:[current colour of each], menu: false} */
    clipColourFocus(a) {
      const tl = R.needSeq(a.seqId), sel = selected(tl);
      return { selected: sel.length, sequence: String(tryCall(() => tl.GetName(), '')), colours: sel.map(ti => String(tryCall(() => ti.GetClipColor(), '') || '')), menu: false };
    },
    /**
     * a: {seqId, colour: a name from ORDER | '' (no colour) | 'next'}. 'next' gives every selected clip the colour after
     * the first one's (no colour → the first colour). -> {done, colour, selected}
     */
    clipColourApply(a) {
      const tl = R.needSeq(a.seqId), sel = selected(tl);
      if (!sel.length) throw R.err('NOTHING_FOUND', 'No timeline clips selected', 'No clips are selected in the Timeline.', 'Select the clips on the Edit page, then press the colour again.');
      let colour = a.colour == null ? '' : String(a.colour);
      if (colour === 'next') { const now = String(tryCall(() => sel[0].GetClipColor(), '') || ''); colour = ORDER[(ORDER.indexOf(now) + 1) % ORDER.length]; }
      if (colour && ORDER.indexOf(colour) < 0) throw R.err('BAD_INPUT', 'Colour ' + colour, 'Resolve has no clip colour “' + colour + '”.', 'Choose one of the colours shown.');
      let done = 0;
      for (const ti of sel) if (colour ? tryCall(() => ti.SetClipColor(colour), false) : tryCall(() => ti.ClearClipColor(), false)) done++;
      return { done, colour, selected: sel.length };
    }
  };
};
module.exports.ORDER = ORDER;
