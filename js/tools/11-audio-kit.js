/* JMG Ultra Studio – shared helpers for the sound tools (Silence Cut, Beat Cut, Song Splitter, Sound Check).
   Registers no tool of its own. */
(function () {
  'use strict';
  const US = window.US;
  const fs = require('fs'), path = require('path'), cp = require('child_process');
  const kit = (US.audioKit = {});

  /* ---------- what are we working on? ---------- */
  /**
   * Turn a source picker into one target: {kind:'sequence'|'item', id, name, duration, fps, item?, extra}
   * (with several clips selected, the first is used and `extra` says how many were left out).
   */
  kit.resolveTarget = async function (picker, job) {
    const r = await picker.resolve(job);
    if (r.sequence) return { kind: 'sequence', id: r.sequence.id, name: r.sequence.name, duration: r.sequence.duration, fps: r.sequence.fps, sequence: r.sequence, extra: 0 };
    if (r.items && r.items.length) { const it = r.items[0]; return { kind: 'item', id: it.id, name: it.name, duration: it.duration, fps: it.fps || 25, item: it, extra: r.items.length - 1, items: r.items }; }
    throw new US.UserError('NO_SELECTION');
  };
  kit.activeSequenceTarget = async function () {
    await US.refreshContext();
    if (!US.ctx.project) throw new US.UserError('NO_PROJECT');
    if (!US.ctx.sequence) throw new US.UserError('NO_SEQUENCE');
    const s = US.ctx.sequence;
    return { kind: 'sequence', id: s.id, name: s.name, duration: s.duration, fps: s.fps, extra: 0 };
  };
  kit.selectedClipTarget = async function () {
    const items = await US.host.call('selectedItems', { kinds: ['audio'] });
    if (!items.length) return null;
    const it = items[0];
    return { kind: 'item', id: it.id, name: it.name, duration: it.duration, fps: it.fps || 25, item: it, extra: items.length - 1, items };
  };

  /** Premiere's exporter is sometimes briefly busy ("Unable to initialize export") – try once more before giving up. */
  kit.retry = async function (fn, job) {
    try { return await fn(); }
    catch (e) {
      if (!e || e.code !== 'RENDER_FAILED') throw e;
      US.log('info', 'Premiere’s exporter was busy – trying again', e.detail);
      job && job.set({ msg: 'Premiere was busy – trying again' });
      await US.sleep(2000);
      return fn();
    }
  };

  /**
   * Mono sound for a target at 16 kHz. For clips, the result has `offset`: where in the source file
   * the analysed sound starts (Premiere renders a clip between its In and Out points).
   */
  kit.loadAudio = async function (target, job) {
    if (target.kind === 'sequence') {
      const a = await kit.retry(() => US.audio.forSequence(target.id, { job, label: `“${target.name}”` }), job);
      return Object.assign(a, { offset: 0 });
    }
    const it = target.item;
    if (it.offline) throw new US.UserError('OFFLINE', { title: `Can’t find ${it.name}.`, detail: it.path });
    const range = await US.host.call('audioClipRange', { id: it.id });
    if (!range.subclip && it.path && US.audio.isPlainWav(it.path)) {
      job && job.set({ who: 'computer', msg: `Reading ${it.name}` });
      const a = await US.audio.readWav(it.path, { targetRate: 16000, onProgress: f => job && job.progress(f * 0.3), check: job && (() => job.check()) });
      return kit.wavRange(a, range);
    }
    const out = path.join(US.fsx.tempDir(), `snd-${US.fsx.hash(it.path + '|' + US.fsx.mediaKey(it.path || '') + '|' + range['in'] + '|' + range.out)}.wav`);
    if (!US.fsx.exists(out) || US.fsx.size(out) < 100) await US.audio.render({ id: it.id, out }, { job, name: it.name });   // in the background (Media Encoder)
    job && job.set({ who: 'computer', msg: `Reading the sound of ${it.name}` });
    const a = await US.audio.readWav(out, { targetRate: 16000, check: job && (() => job.check()) });
    // between In and Out – unless the whole clip came back
    const whole = range.duration && Math.abs(a.duration - range.duration) < 0.5 && Math.abs(range.out - range['in'] - range.duration) > 0.5;
    const offset = !whole && range['in'] > 0.001 ? range['in'] : 0;
    return Object.assign(a, { offset, partial: !whole && (offset > 0 || range.out < range.duration - 0.05) });
  };

  /**
   * A whole WAV read from disk, cut to the clip's In and Out (the same part Premiere would render): {data, sr, duration,
   * offset: where in the file it starts, partial}. Without In/Out, or one past the end of the file, the whole file.
   */
  kit.wavRange = function (a, range) {
    const lo = Math.max(0, Number(range && range['in']) || 0), out = Number(range && range.out) || 0, hi = out > lo + 0.05 ? Math.min(out, a.duration) : a.duration;
    if ((lo <= 0.001 && hi >= a.duration - 0.05) || lo >= a.duration - 0.05 || hi - lo < 0.05) return Object.assign(a, { offset: 0 });
    const data = a.data.subarray(Math.round(lo * a.sr), Math.round(hi * a.sr));
    return Object.assign(a, { data, duration: data.length / a.sr, offset: lo, partial: true });
  };

  /**
   * What a sequence looks like now, as one string: its length and where every clip on every track starts and ends.
   * Kept with an analysis, so a cut made later can tell the sequence was edited in between (kit.checkSame).
   */
  kit.fingerprint = async function (seqId) {
    const s = await US.host.call('sequenceInfo', { seqId });
    const tr = (list, k) => (list || []).map((t, i) => `${k}${i + 1}:` + (t.clips || []).map(c => `${(+c.start).toFixed(2)}-${(+c.end).toFixed(2)}`).join(',')).join('|');
    return `${(+s.duration || 0).toFixed(2)}#${tr(s.video, 'V')}#${tr(s.audio, 'A')}`;
  };
  /** Stop before cutting when the sequence changed since fp was taken (the stored times would land in the wrong places). */
  kit.checkSame = async function (fp, target, again = 'Find the pauses') {
    if (!fp) return;
    const now = await kit.fingerprint(target.id).catch(() => fp);
    if (now !== fp) throw new US.UserError('BAD_INPUT', { title: `“${target.name}” has changed since it was analysed.`, action: `Press “${again}” again, then cut – the old times would land in the wrong places.` });
  };

  /**
   * A cut copy whose cutting stopped part-way would look finished in the bin: delete it (it's Ultra Studio's own copy),
   * or – if that fails – rename it "… – INCOMPLETE". -> the error to throw, saying what happened to the copy.
   */
  kit.dropHalfCut = async function (copy, e, done, total) {
    if (e && e.code === 'CANCELLED') { await US.host.call('deleteSequence', { seqId: copy.id }).catch(() => {}); return e; }
    const x = US.errors.explain(e);
    let what;
    try { await US.host.call('deleteSequence', { seqId: copy.id }); what = `The half-cut copy “${copy.name}” was deleted.`; }
    catch (e2) {
      const info = await US.host.call('sequenceInfo', { seqId: copy.id, clips: false }).catch(() => null);
      const ok = info && info.itemId && await US.host.call('renameItem', { id: info.itemId, name: `${copy.name} – INCOMPLETE` }).then(() => true, () => false);
      what = ok ? `The copy is named “${copy.name} – INCOMPLETE” – don’t use it.` : `The copy “${copy.name}” is only part cut – delete it.`;
    }
    return new US.UserError(x.code || 'HOST_SCRIPT', { title: x.title, action: `${what} ${x.action || ''}`.trim(), detail: `${x.detail || ''}${x.detail ? ' · ' : ''}stopped after ${done} of ${total} cuts` });
  };

  /** Jump Premiere to a time: the playhead for sequences, the Source Monitor for clips. */
  kit.goTo = function (target, seconds, offset = 0) {
    const p = target.kind === 'sequence' ? US.host.call('setPlayhead', { seqId: target.id, seconds }) : US.host.cue(target.id, seconds + offset);
    return p.catch(e => US.ui.showError(e));
  };

  kit.tc = (t, fps) => US.time.toTC(t, fps || 25);

  /* ---------- markers we added (so they can be removed again) ---------- */
  const store = () => US.projectStore(US.ctx.project ? US.ctx.project.path : 'none');
  kit.rememberMarkers = function (key, target, guids) {
    const s = store(), all = s.get('soundMarkers', {});
    const prev = all[key] && all[key].guids ? all[key].guids : [];
    all[key] = { kind: target.kind, id: target.id, guids: prev.concat(guids), when: Date.now() };
    s.set('soundMarkers', all); s.flush();
  };
  kit.recallMarkers = key => (store().get('soundMarkers', {})[key]) || null;
  kit.removeMarkers = async function (key) {
    const m = kit.recallMarkers(key);
    if (!m || !m.guids.length) return 0;
    let n = 0;
    for (const part of kit.chunk(m.guids, 200)) n += await US.host.call(m.kind === 'sequence' ? 'removeSequenceMarkers' : 'removeClipMarkers', m.kind === 'sequence' ? { seqId: m.id, guids: part } : { id: m.id, guids: part });
    const s = store(), all = s.get('soundMarkers', {}); delete all[key]; s.set('soundMarkers', all); s.flush();
    return n;
  };
  /** Add markers in chunks with progress. markers: [{start,end?,name,comment?,color}] in target time. */
  kit.addMarkers = async function (target, markers, job, key) {
    const guids = [];
    const parts = kit.chunk(markers, 100);
    for (let i = 0; i < parts.length; i++) {
      job && job.check();
      job && job.progress(i / parts.length, `Adding markers ${i * 100 + 1}–${Math.min(markers.length, (i + 1) * 100)} of ${markers.length}`);
      job && job.set({ who: 'premiere' });
      const g = await US.host.call(target.kind === 'sequence' ? 'addSequenceMarkers' : 'addClipMarkers', target.kind === 'sequence' ? { seqId: target.id, markers: parts[i] } : { id: target.id, markers: parts[i] });
      guids.push(...g);
    }
    if (key) kit.rememberMarkers(key, target, guids);
    return guids.length;
  };

  /* ---------- files ---------- */
  kit.safeName = s => String(s || 'untitled').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
  kit.saveText = function (name, text) {
    // shorten the name, not the extension (a cut-off ".csv" would land on the ".txt")
    const ext = path.extname(name), p = path.join(US.fsx.exportsDir(), kit.safeName(name.slice(0, name.length - ext.length)) + ext);
    fs.writeFileSync(p, text);
    return p;
  };
  kit.open = p => cp.exec(US.fsx.isWin ? `start "" "${p}"` : `open "${p}"`);
  kit.reveal = p => cp.exec(US.fsx.isWin ? `explorer /select,"${p}"` : `open -R "${p}"`);
  kit.chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

  /* ---------- full-quality measurement for Sound Check ---------- */
  kit.stereoPreset = async function () {
    const p = await US.host.call('presets');
    // Resolve renders the timeline's own channels (usually stereo) at 48 kHz with Ultra Studio's WAV recipe
    if (US.app.is('resolve')) return { path: p.wav48 || p.wav16k, stereo: !!p.wav48 };
    const base = String(p.wav16k || '').replace(/Settings[\\/]EncoderPresets[\\/]WAV_Mono_16bit_16kHz\.epr$/i, '');
    const cand = base ? path.join(base, 'MediaIO', 'systempresets', '3F3F3F3F_57415645', 'Waveform Audio 48kHz 16-bit.epr') : '';
    if (cand && US.fsx.exists(cand)) return { path: cand, stereo: true };
    if (p.wav48) return { path: p.wav48, stereo: false };
    return { path: p.wav16k, stereo: false };
  };

  /**
   * Render the target at 48 kHz (stereo when Premiere allows) and measure it while reading, so even long
   * sequences never sit in memory. Returns {meter, mono16 (Float32Array @16 kHz), sr: 16000, channels, rate}.
   */
  kit.measure = async function (target, job, { from = 0, to = 1 } = {}) {
    const preset = await kit.stereoPreset();
    const out = path.join(US.fsx.tempDir(), `measure-${US.fsx.hash(target.id)}-${Date.now()}.wav`);
    await US.audio.render(target.kind === 'sequence' ? { seqId: target.id, out, preset: preset.path } : { id: target.id, out, preset: preset.path }, { job, name: `“${target.name}”` });
    job.set({ who: 'computer', msg: `Measuring “${target.name}”` });
    const fd = fs.openSync(out, 'r');
    try {
      const info = US.audio.wavInfo(fd);
      // Premiere's preset gives 16-bit; Resolve may write 24- or 32-bit (float) if it ignores the bit depth asked for
      const ok = info && ((info.format === 1 && [16, 24, 32].includes(info.bits)) || (info.format === 3 && info.bits === 32));
      if (!ok) throw new US.UserError('CANT_DECODE', { detail: 'Unexpected render format ' + JSON.stringify(info) });
      const { channels, rate, dataStart, dataBytes } = info, bps = info.bits / 8;
      const meter = new US.dsp.LoudnessMeter(rate, channels);
      const ratio = Math.max(1, Math.round(rate / 16000));
      const mono = new Float32Array(Math.ceil(dataBytes / (bps * channels) / ratio) + 1);
      let mi = 0, acc = 0, accN = 0;
      const frameBytes = bps * channels, CH = Math.floor((4 << 20) / frameBytes) * frameBytes, buf = Buffer.alloc(CH);
      for (let off = 0; off < dataBytes; off += CH) {
        const n = fs.readSync(fd, buf, 0, Math.min(CH, dataBytes - off), dataStart + off);
        const frames = Math.floor(n / frameBytes);
        const i16 = bps === 2 ? new Int16Array(buf.buffer, buf.byteOffset, frames * channels) : null;
        const at = i => (info.format === 3 ? buf.readFloatLE(i * 4) : bps === 3 ? buf.readIntLE(i * 3, 3) / 8388608 : buf.readInt32LE(i * 4) / 2147483648);
        const chs = Array.from({ length: channels }, () => new Float32Array(frames));
        for (let f = 0; f < frames; f++) {
          let s = 0;
          if (i16) for (let c = 0; c < channels; c++) { const v = i16[f * channels + c] / 32768; chs[c][f] = v; s += v; }
          else for (let c = 0; c < channels; c++) { const v = at(f * channels + c); chs[c][f] = v; s += v; }
          acc += s / channels; if (++accN === ratio) { mono[mi++] = acc / ratio; acc = 0; accN = 0; }
        }
        meter.push(chs);
        job.check();
        job.progress(from + (to - from) * Math.min(1, (off + n) / dataBytes), `Measuring “${target.name}”`);
        await US.sleep(0);
      }
      return { meter: meter.result(), mono16: mono.subarray(0, mi), sr: rate / ratio, channels, rate, stereoPreset: preset.stereo };
    } finally {
      fs.closeSync(fd);
      try { fs.unlinkSync(out); } catch (e) { /* in use */ }
    }
  };

  /* ---------- shared look ---------- */
  kit.COLORS = { song: 'var(--accent)', applause: 'var(--warn)', talk: 'var(--info)', silence: 'var(--text-3)', cut: 'var(--err)' };
  kit.cssColor = v => getComputedStyle(document.documentElement).getPropertyValue(v.replace(/^var\((--[\w-]+)\)$/, '$1')).trim() || v;
  kit.legend = items => US.h('div.legend', items.map(([label, color]) => US.h('span', US.h('i', { style: { background: color } }), label)));
  /** Results the person has just asked for: the empty state gives way, `draw` shows them and they come in as one small
      wave. Only from the run itself – a redraw, a slider or reopening the tab draws without it. */
  kit.arrive = function (box, draw) {
    const M = US.motion, empty = M.on() && Array.from(box.children).find(e => e.classList.contains('empty'));
    if (empty) M.leave(empty);
    draw();
    M.enter(box.children);
  };
  /** A strip uncovering from left to right, once. The strip is drawn as usual; only a plain cover on it shrinks away. */
  kit.sweep = function (el) {
    if (!US.motion.on()) return;
    el.querySelectorAll(':scope > .strip-cover').forEach(x => x.remove());
    const c = US.h('i.strip-cover', { 'aria-hidden': 'true' }), gone = () => c.remove();
    el.appendChild(c);
    US.motion.play(c, [{ transform: 'none' }, { transform: 'scaleX(0)' }], { t: 'reward', ease: 'both', fill: 'both' }).finished.then(gone);
    setTimeout(gone, 700);
  };
})();
