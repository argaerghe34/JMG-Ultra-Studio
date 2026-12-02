// JMG Ultra Studio – Clip colours (Premiere side, ES3). Premiere 2027's scripting can't set a timeline clip's label
// (TrackItem has no setColorLabel, and UXP only labels the source item – checked 2 Dec 2026), so the panel colours the
// selected clips through Premiere's own Edit › Label menu (js/tools/36-clipcolour.js). These commands help it: how many
// clips are selected, and bringing the sequence's Timeline forward so the menu acts on its clips.
// Same commands and results as resolve/host/clipcolour.js.
(function (U) {
    var fn = U.fn;

    function selectedCount(seq) {
        var sel = [];
        try { sel = seq.getSelection() || []; } catch (e) { return 0; }
        var n = 0;
        for (var i = 0; i < sel.length; i++) { try { if (sel[i] && sel[i].mediaType !== undefined) n++; } catch (e2) { } }
        return n;
    }

    /** a: {seqId} -> {selected, sequence, menu: true}. Opens the sequence in the Timeline (so the Label menu means its clips). */
    fn.clipColourFocus = function (a) {
        var seq = U.needSeq(a.seqId);
        try { U.project().openSequence(seq.sequenceID); } catch (e) { }
        return { selected: selectedCount(seq), sequence: seq.name, menu: true };
    };

    /** Premiere can't colour timeline clips from a script: the panel uses the Edit › Label menu. -> {menu: true, selected} */
    fn.clipColourApply = function (a) {
        var seq = U.needSeq(a.seqId);
        return { menu: true, selected: selectedCount(seq), done: 0 };
    };
})(UStudio);
