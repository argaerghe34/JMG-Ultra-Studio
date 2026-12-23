/* JMG Ultra Studio – Export from Bin (Advanced): every clip in a bin, in one go, to a folder you choose – either a copy
   of each clip's original file (no re-encode, same name) or a render of each clip through Media Encoder (Resolve: its
   Render Queue) with a preset, between its In and Out (with handles) or whole.
   Host commands: bexRead, bexQueueRange (jsx/tools/binexport.jsx, resolve/host/binexport.js); exports go through
   US.encoder (js/core/encoder.js). Copies are made on this computer with Node, in both editors. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;
  const fs = require('fs'), path = require('path');

  const inResolve = () => US.app.is('resolve');
  const MEDIA_EXT = /\.(mp4|mov|mxf|m4v|avi|mts|m2ts|mkv|r3d|braw|crm|ari|mpg|mpeg|wmv|webm|wav|mp3|aiff?|m4a|aac|flac|png|jpe?g|tiff?|psd|dng|heic|exr|dpx)$/i;
  const safeName = s => String(s).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Clip';
  const keyOf = p => String(p || '').replace(/\\/g, '/').toLowerCase();   // Mac and Windows ignore case in names
  /** "Name.ext" → "Name (2).ext", "Name (3).ext"… until the test says it's free. */
  function freeName(base, ext, taken) {
    let name = base + ext;
    for (let n = 2; taken(name); n++) name = `${base} (${n})${ext}`;
    return name;
  }

  /* ---------- plans (pure, so the unit tests can check them) ---------- */
  /** Why a clip can't be copied or rendered, or '' when it can. */
  function whyNot(c, mode) {
    if (c.kind === 'multicam' || c.kind === 'merged') return `a ${c.kind} clip has no single file – export it from a sequence`;
    if (c.kind === 'adjustment' || c.kind === 'synthetic' || c.kind === 'subtitle') return 'made in the editor, not a media file';
    if (!c.path) return 'no media file';
    if (c.offline) return 'offline – the file isn’t there (is its drive connected?)';
    if (mode === 'export' && c.kind === 'still') return 'a still image – use Copy for stills';
    return '';
  }

  /**
   * Copy plan. clips from bexRead; dir: the destination; io: {stat(p) → {size} | null}.
   * Each file once (a clip whose file is used twice is copied once); names that clash get " (2)"; a file already in the
   * folder with the same name and size is skipped (so a second run only copies what's new).
   * → {items:[{id, name, src, dst, size}], skipped:[{name, why}], bytes}
   */
  function copyPlan(clips, dir, io) {
    const items = [], skipped = [], bySrc = new Map(), names = new Set();
    for (const c of clips) {
      const why = whyNot(c, 'copy');
      if (why) { skipped.push({ name: c.name, why }); continue; }
      const k = keyOf(c.path);
      if (bySrc.has(k)) { skipped.push({ name: c.name, why: `uses the same file as “${bySrc.get(k)}” – copied once` }); continue; }
      const st = io.stat(c.path);
      if (!st) { skipped.push({ name: c.name, why: 'offline – the file isn’t there (is its drive connected?)' }); continue; }
      bySrc.set(k, c.name);
      const file = path.basename(c.path), ext = path.extname(file), base = file.slice(0, file.length - ext.length);
      const same = io.stat(path.join(dir, file));
      if (same && same.size === st.size && !names.has(keyOf(file))) { names.add(keyOf(file)); skipped.push({ name: c.name, why: 'already in the folder (same name and size)' }); continue; }
      const name = freeName(base, ext, n => names.has(keyOf(n)) || !!io.stat(path.join(dir, n)));
      names.add(keyOf(name));
      items.push({ id: c.id, name: c.name, src: c.path, dst: path.join(dir, name), size: st.size, renamed: name !== file });
    }
    return { items, skipped, bytes: items.reduce((s, x) => s + x.size, 0) };
  }

  /** Seconds of handle on each side: o.handleAmount in seconds or frames (at the clip's own rate). */
  const handleSecs = (o, fps) => (!o.handles ? 0 : Math.max(0, Number(o.handleAmount) || 0) / (o.handleUnit === 'frames' ? (fps > 0 ? fps : 25) : 1));

  /**
   * Export plan. o: {keepInOut, handles, handleAmount, handleUnit: 'sec'|'frames'}; ext: the preset's file ending.
   * keepInOut on: the clip's In to Out, widened by the handles but never past the media (min–max); a clip without
   * In/Out renders whole. Off: whole. → {items:[{id, name, out, range?, secs, handled}], skipped, secs}
   */
  function exportPlan(clips, o, dir, ext) {
    const items = [], skipped = [], names = new Set();
    for (const c of clips) {
      const why = whyNot(c, 'export');
      if (why) { skipped.push({ name: c.name, why }); continue; }
      let range = null, handled = false;
      if (o.keepInOut && !c.whole) {
        const hs = handleSecs(o, c.fps), lo = c.min || 0, hi = c.max > 0 ? c.max : Infinity;
        const start = Math.max(lo, c.in - hs), end = Math.min(hi, c.out + hs);
        if (!(c.out > c.in) || !(end > start)) { skipped.push({ name: c.name, why: 'its In and Out are the same frame' }); continue; }
        range = { start, end }; handled = hs > 0;
      }
      const base = safeName(String(c.name).replace(MEDIA_EXT, ''));
      const name = freeName(base, '.' + ext, n => names.has(keyOf(n)));
      names.add(keyOf(name));
      const secs = range ? range.end - range.start : Math.max(0, (c.max || c.dur || 0) - (c.min || 0));
      items.push(Object.assign({ id: c.id, name: c.name, out: path.join(dir, name), secs, handled }, range ? { range } : {}));
    }
    return { items, skipped, secs: items.reduce((s, x) => s + x.secs, 0) };
  }

  /* ---------- this computer ---------- */
  const stat = p => { try { const s = fs.statSync(p); return s.isFile() ? { size: s.size } : null; } catch (e) { return null; } };
  /** Free bytes on the disk that holds dir (or its nearest existing parent); null when it can't be told. */
  function freeSpace(dir) {
    let d = path.resolve(String(dir || '.'));
    while (!fs.existsSync(d)) { const up = path.dirname(d); if (up === d) break; d = up; }
    try { if (fs.statfsSync) { const s = fs.statfsSync(d); return s.bavail * s.bsize; } } catch (e) { /* older Node */ }
    try {
      const cp = require('child_process');
      if (process.platform === 'win32') {
        const drive = path.parse(d).root.slice(0, 1);
        if (!/^[A-Za-z]$/.test(drive)) return null;
        const n = parseInt(String(cp.execFileSync('powershell', ['-NoProfile', '-Command', `(Get-PSDrive ${drive}).Free`], { timeout: 8000, windowsHide: true })), 10);
        return isFinite(n) ? n : null;
      }
      const cols = String(cp.execFileSync('df', ['-Pk', d], { timeout: 8000 })).trim().split('\n').pop().split(/\s+/);
      const n = Number(cols[3]) * 1024;
      return isFinite(n) ? n : null;
    } catch (e) { return null; }
  }
  /** Copy one file (to "<dst>.part", renamed when complete; modified date kept). onBytes(n); stop() → true stops it. */
  function copyOne(src, dst, onBytes, stop) {
    const part = dst + '.part';
    return new Promise((resolve, reject) => {
      const rd = fs.createReadStream(src), wr = fs.createWriteStream(part);
      let failed = false;
      const fail = e => { if (failed) return; failed = true; rd.destroy(); wr.destroy(); try { fs.unlinkSync(part); } catch (x) { /* not there */ } reject(e); };
      rd.on('data', b => { onBytes(b.length); if (stop()) fail(new US.UserError('CANCELLED')); });
      rd.on('error', fail); wr.on('error', fail);
      wr.on('finish', () => {
        if (failed) return;
        try { fs.renameSync(part, dst); const s = fs.statSync(src); fs.utimesSync(dst, s.atime, s.mtime); resolve(); } catch (e) { fail(e); }
      });
      rd.pipe(wr);
    });
  }

  /** The file ending a preset makes (Premiere asks a sequence; with none, a guess – Media Encoder's own name is used when it finishes). */
  async function extFor(preset) {
    try {
      const seqs = await US.host.call('listSequences');
      if (seqs && seqs.length) { const x = await US.host.call('presetExtension', { seqId: seqs[0].id, preset }); if (x) return String(x).replace(/^\./, ''); }
    } catch (e) { /* guess below */ }
    if (/^resolve:/.test(preset)) return /prores/.test(preset) ? 'mov' : /wav/.test(preset) ? 'wav' : 'mp4';
    return /prores|quicktime|dnx|\.mov\b/i.test(preset) ? 'mov' : /wav|waveform/i.test(preset) ? 'wav' : 'mp4';
  }

  /* ---------- running it ---------- */
  const defaults = { binId: '', recursive: false, folder: '', mode: 'copy', preset: '', keepInOut: true, handles: false, handleAmount: 1, handleUnit: 'sec' };
  const opts = () => Object.assign({}, defaults, US.settings.get('binExport', {}));
  const saveOpts = o => US.settings.set('binExport', o);

  /** Read the bin and make the plan. o: options (binId, folder…) → {read, mode, plan, ext, preset} */
  async function prepare(o) {
    if (!o.binId) throw new US.UserError('BAD_INPUT', { title: 'Choose a bin first.' });
    if (!o.folder) throw new US.UserError('BAD_INPUT', { title: 'Choose the folder the clips go to.', action: 'Press Choose folder…' });
    const read = await US.host.call('bexRead', { binId: o.binId, recursive: !!o.recursive });
    if (!read.clips.length) throw new US.UserError('NOTHING_FOUND', { title: 'There are no clips in that bin.', action: o.recursive ? 'Choose the bin that holds your clips.' : 'Choose the bin that holds them, or switch on “Include the bins inside it”.' });
    if (o.mode === 'export') {
      const preset = o.preset || (await US.host.call('encoderPresets')).h264;
      const isFile = !inResolve() || /\.(xml|epr)$/i.test(String(preset || ''));
      if (!preset || (isFile && !fs.existsSync(preset))) throw new US.UserError('PRESET_MISSING', { title: 'The export preset isn’t there any more.', action: 'Choose the preset again.', detail: String(preset) });
      const ext = await extFor(preset);
      return { read, mode: 'export', preset, ext, plan: exportPlan(read.clips, o, o.folder, ext) };
    }
    return { read, mode: 'copy', plan: copyPlan(read.clips, o.folder, { stat }) };
  }

  /** The summary asked before anything starts → true to go on. */
  async function confirm(p, o) {
    const n = p.plan.items.length, free = freeSpace(o.folder);
    const short = p.mode === 'copy' && free != null && free < p.plan.bytes * 1.01 + 50e6;
    const rows = [ui.stats(ui.stat(String(n), n === 1 ? 'clip' : 'clips'),
      p.mode === 'copy' ? ui.stat(US.fmtBytes(p.plan.bytes), 'to copy') : ui.stat(US.fmtDur(p.plan.secs), 'to render'),
      ui.stat(free == null ? '?' : US.fmtBytes(free), 'free there'))];
    rows.push(h('div.field-hint', 'To: ', US.keep(o.folder)));
    if (p.mode === 'export') rows.push(ui.note(US.say(inResolve() ? `Each clip renders on its own through Resolve’s Render Queue${o.keepInOut ? ', between its In and Out' + (o.handles ? ' with handles' : '') : ', whole'}. You can stop at any time.` : `Media Encoder opens in its own window and renders each clip one after another${o.keepInOut ? ', between its In and Out' + (o.handles ? ' with handles' : '') : ', whole'}. Your clips’ In and Out aren’t changed.`)));
    if (short) rows.push(ui.note(`There isn’t room: ${US.fmtBytes(p.plan.bytes)} to copy and ${US.fmtBytes(free)} free. Free some space or choose another folder.`, 'warn'));
    if (p.plan.skipped.length) rows.push(h('div.field-hint', `${US.plural(p.plan.skipped.length, 'clip')} left out:`), ui.list(p.plan.skipped.slice(0, 50).map(s => ({ title: US.keep(s.name), sub: s.why }))));
    const go = p.mode === 'copy' ? `Copy ${US.plural(n, 'file')}` : `Export ${US.plural(n, 'clip')}`;
    const v = await ui.modal({ title: p.mode === 'copy' ? 'Copy the original files?' : 'Export the clips?', body: h('div', rows),
      buttons: [{ label: 'Cancel', value: false, kind: 'ghost' }].concat(short ? [] : [{ label: go, value: true, kind: 'primary' }]) });
    return v === true;
  }

  /** Do it. p from prepare(). → {summary, dir, done:[{name, file}], skipped:[{name, why}], failed:[{name, why}], stopped} */
  async function run(p, o, job) {
    US.fsx.ensureDir(o.folder);
    const done = [], failed = [], skipped = p.plan.skipped.slice();
    let stopped = false;
    if (p.mode === 'copy') {
      const total = p.plan.bytes || 1; let bytes = 0;
      job.set({ who: 'computer' });
      for (let i = 0; i < p.plan.items.length; i++) {
        const it = p.plan.items[i];
        if (job.cancelled) { stopped = true; p.plan.items.slice(i).forEach(x => skipped.push({ name: x.name, why: 'not copied – stopped' })); break; }
        job.progress(bytes / total, `Copying ${i + 1} of ${p.plan.items.length} · ${path.basename(it.src)}`);
        let last = 0;
        try {
          await copyOne(it.src, it.dst, b => { bytes += b; if (Date.now() - last > 250) { last = Date.now(); job.progress(bytes / total, `Copying ${i + 1} of ${p.plan.items.length} · ${path.basename(it.src)}`); } }, () => job.cancelled);
          done.push({ name: it.name, file: it.dst });
        } catch (e) {
          if (e && e.code === 'CANCELLED') { stopped = true; p.plan.items.slice(i).forEach(x => skipped.push({ name: x.name, why: 'not copied – stopped' })); break; }
          failed.push({ name: it.name, why: /ENOSPC/.test(String(e && e.code || e)) ? 'the disk is full' : `couldn’t copy it (${(e && (e.code || e.message)) || e})` });
          if (/ENOSPC/.test(String(e && e.code || e))) { p.plan.items.slice(i + 1).forEach(x => skipped.push({ name: x.name, why: 'not copied – the disk is full' })); break; }
        }
      }
    } else {
      const tasks = p.plan.items.map(x => Object.assign({ itemId: x.id, out: x.out, preset: p.preset, name: x.name }, x.range ? { range: x.range } : {}));
      try { await US.encoder.run(tasks, job, { label: 'Exporting', from: 0, to: 1 }); }
      catch (e) { if (e && e.code === 'CANCELLED') stopped = true; else throw e; }
      for (const t of tasks) {
        if (t.ok) done.push({ name: t.name, file: t.out });
        else if (stopped && !t.done) skipped.push({ name: t.name, why: inResolve() ? 'not rendered – stopped' : (t.id ? 'stopped following it – Media Encoder carries on with it' : 'not exported – stopped') });
        else failed.push({ name: t.name, why: t.error || 'it didn’t render' });
        if (t.inOutNotRestored) US.log('warn', `In/Out of “${t.name}” may not have been put back`, JSON.stringify(t.inOutNotRestored), 'binexport');
      }
    }
    const verb = p.mode === 'copy' ? 'copied' : 'exported';
    const list = [...done.map(d => `✓ ${path.basename(d.file)}`), ...failed.map(f => `✗ ${f.name} – ${f.why}`), ...skipped.map(s => `– ${s.name} – ${s.why}`)].join('\n');
    US.log(failed.length ? 'warn' : 'ok', `Export from Bin: ${done.length} ${verb} to ${o.folder}`, list, 'binexport');
    const summary = `${US.plural(done.length, 'clip')} ${verb}${stopped ? ' (stopped)' : ''}${failed.length ? ` · ${failed.length} failed` : ''}${skipped.length ? ` · ${skipped.length} left out` : ''}`;
    return { summary, dir: o.folder, done, failed, skipped, stopped };
  }

  US.tools.register({
    id: 'binexport', name: 'Export from Bin', icon: 'folder', group: 'finish', order: 46,
    blurb: 'Every clip in a bin to a folder at once – copies of the original files, or rendered (In to Out, with handles).',
    hostFns: ['listBins', 'bexRead', 'bexQueueRange', 'encoderPresets', 'deliverPresets', 'encoderListen', 'queueItemExport', 'startEncoderBatch', 'listSequences', 'presetExtension'],
    tour: [
      { target: 'text:Include the bins inside it', title: 'The bin and the folder', text: 'Choose the bin (and whether the bins inside it count) and the folder the clips go to.' },
      { target: 'text:Copy the original files', title: 'Copy or export', text: 'Copy puts each clip’s original file in the folder as it is – no re-encode, same name, each file once. Export renders each clip with a preset, between its In and Out (with handles if you like) or whole.', tip: 'In and Out points only apply to Export: a copy is always the whole file.' },
      { target: 'text:Start', title: 'Check, then go', text: 'Before anything starts you see how many clips, how much to copy or render, and the free space there. Stop works at any time; the result lists what was done and what was left out, with why.' }
    ],
    create() {
      const v = ui.toolView({ icon: 'folder', title: 'Export from Bin', blurb: US.say('Every clip in a bin, in one go, to a folder you choose. Copy the original files as they are (no re-encode, same names), or export each clip through Media Encoder with a preset – between its In and Out, with handles if you like, or whole. Your project isn’t changed.') });
      const o = opts(); let bins = [];
      if (o.preset && (inResolve() ? /\.epr$/i.test(o.preset) : /^(preset|resolve):/.test(o.preset))) o.preset = '';
      const save = () => saveOpts(o);
      const set = patch => { Object.assign(o, patch); save(); draw(); };

      const binSel = ui.select({ options: [], placeholder: 'Choose a bin…', onChange: x => { o.binId = x; save(); look(); } });
      const folderLine = h('div.grow.field-hint');
      const showFolder = () => { US.clear(folderLine); folderLine.append(o.folder ? US.keep(o.folder) : 'No folder chosen yet'); };
      const chooseFolder = ui.button('Choose folder…', { small: true, kind: 'ghost', icon: 'folder', onClick: () => {
        try { const r = US.app.pickFiles({ folder: true, title: 'Where should the clips go?', start: o.folder || US.fsx.exportsDir() }); if (r[0]) { o.folder = US.normPath(r[0]); save(); showFolder(); look(); } } catch (e) { ui.showError(e); }
      } });
      const mode = ui.segmented({ options: [{ value: 'copy', label: 'Copy the original files' }, { value: 'export', label: 'Export (render)' }], value: o.mode, onChange: x => set({ mode: x }) });
      const presetSel = ui.select({ options: [], onChange: x => {
        if (x === '__pick') {
          try { const r = US.app.pickFiles({ title: inResolve() ? 'Choose a render preset (.xml)' : 'Choose an export preset (.epr)', start: o.preset && !/^(preset|resolve):/.test(o.preset) ? path.dirname(o.preset) : path.dirname(US.fsx.exportsDir()), ext: [inResolve() ? 'xml' : 'epr'] }); if (r[0]) o.preset = US.normPath(r[0]); } catch (e) { ui.showError(e); }
          save(); fillPresets(); return;
        }
        o.preset = x; save(); look();
      } });
      const amountIn = ui.input({ value: String(o.handleAmount), placeholder: '1' });
      amountIn.addEventListener('input', US.debounce(() => { o.handleAmount = Math.max(0, Math.min(o.handleUnit === 'frames' ? 1000 : 60, parseFloat(amountIn.value) || 0)); save(); look(); }, 400));
      const modeBox = h('div'), preview = h('div'), results = h('div');

      function draw() {
        US.clear(modeBox);
        if (o.mode === 'copy') {
          modeBox.appendChild(ui.note('Each clip’s media file is copied as it is – same name, no re-encode. A file used by more than one clip is copied once, and names that clash get “(2)”. In and Out points don’t apply to a copy: to keep only the part between them, choose Export.'));
        } else {
          modeBox.append(ui.field('Export settings', presetSel, inResolve() ? 'Your own render presets from Resolve’s Deliver page are listed here too.' : 'Presets you save in Media Encoder or Premiere’s Export screen are listed here too.'),
            ui.toggle({ label: 'Keep In and Out points', hint: 'On: only the part between each clip’s In and Out (clips without them export whole). Off: every clip whole.', value: !!o.keepInOut, onChange: x => set({ keepInOut: x }) }));
          if (o.keepInOut) {
            modeBox.appendChild(ui.toggle({ label: 'Add handles', hint: 'A little extra before the In and after the Out, never past the start or end of the media.', value: !!o.handles, onChange: x => set({ handles: x }) }));
            if (o.handles) modeBox.appendChild(h('div.row', h('div.grow', ui.field('On each side', amountIn)),
              ui.segmented({ options: [{ value: 'sec', label: 'Seconds' }, { value: 'frames', label: 'Frames' }], value: o.handleUnit, onChange: x => set({ handleUnit: x }) })));
          }
        }
        look();
      }
      async function fillBins() {
        try {
          bins = (await US.host.call('listBins')).filter(b => b.path !== '(Project root)');
          binSel.setOptions(bins.map(b => ({ value: b.id, label: b.path })), bins.some(b => b.id === o.binId) ? o.binId : '');
          if (!bins.some(b => b.id === o.binId)) o.binId = '';
          look();
        } catch (e) { ui.showError(e); }
      }
      async function fillPresets() {
        let builtIn = [], mine = [];
        try {
          const p = await US.host.call('deliverPresets');
          builtIn = [{ path: p.h264, name: inResolve() ? 'H.264 – clip size, high quality' : 'H.264 – Match Source, high bitrate' }, { path: p.youtube1080, name: 'H.264 – YouTube 1080p' }, { path: p.youtube2160, name: 'H.264 – YouTube 4K' }, { path: p.prores, name: 'ProRes 422 HQ – clip size' }].filter(x => x.path);
          if (inResolve()) mine = (p.renderPresets || []).filter(x => x && x.path).map(x => ({ path: x.path, name: `${x.name} (Resolve render preset)` }));
        } catch (e) { US.log('warn', 'Built-in export presets not found', String(e && e.message || e), 'binexport'); }
        if (!inResolve() && US.deliver && US.deliver.userPresets) mine = US.deliver.userPresets(path.dirname(US.fsx.exportsDir())).map(x => ({ path: x.path, name: `${x.name} (your ${x.from} preset)` }));
        const list = builtIn.concat(mine).map(x => ({ value: x.path, label: x.name }));
        if (o.preset && !list.some(x => x.value === o.preset)) list.push({ value: o.preset, label: `${String(o.preset).replace(/^preset:/, '').split(/[\\/]/).pop().replace(/\.(epr|xml)$/i, '')} (chosen file)` });
        list.push({ value: '__pick', label: 'Choose a preset file…' });
        if (!o.preset || !list.some(x => x.value === o.preset)) o.preset = list[0].value === '__pick' ? '' : list[0].value;
        presetSel.setOptions(list, o.preset);
      }
      let lookN = 0;
      async function look() {
        const n = ++lookN; US.clear(preview);
        if (!o.binId) return;
        try {
          const read = await US.host.call('bexRead', { binId: o.binId, recursive: !!o.recursive }); if (n !== lookN) return;
          if (!read.clips.length) { preview.appendChild(ui.note(o.recursive ? 'No clips in this bin or the bins inside it.' : 'No clips in this bin. If they’re in bins inside it, switch on “Include the bins inside it”.', 'warn')); return; }
          const dir = o.folder || US.fsx.exportsDir();
          const p = o.mode === 'copy' ? copyPlan(read.clips, dir, { stat }) : exportPlan(read.clips, o, dir, 'mp4');
          preview.appendChild(h('div.field-hint', o.mode === 'copy'
            ? `${US.plural(p.items.length, 'file')} to copy · ${US.fmtBytes(p.bytes)}${p.skipped.length ? ` · ${p.skipped.length} left out` : ''}`
            : `${US.plural(p.items.length, 'clip')} to export · ${US.fmtDur(p.secs)} in all${p.skipped.length ? ` · ${p.skipped.length} left out` : ''}`));
          const rows = p.items.slice(0, 200).map(x => o.mode === 'copy'
            ? { title: US.keep(x.name), sub: x.renamed ? `as ${path.basename(x.dst)}` : '', right: US.fmtBytes(x.size) }
            : { title: US.keep(x.name), sub: x.range ? `${US.fmtDur(x.range.start)} – ${US.fmtDur(x.range.end)}${x.handled ? ' (with handles)' : ''}` : 'Whole clip', right: US.fmtDur(x.secs) });
          preview.appendChild(ui.list(rows.concat(p.skipped.slice(0, 100).map(s => ({ title: US.keep(s.name), sub: 'Left out: ' + s.why })))));
        } catch (e) { if (n === lookN) ui.showError(e); }
      }
      function drawResult(r) {
        US.clear(results); if (!r) return;
        const rows = r.done.map(d => ({ title: US.keep(path.basename(d.file)), sub: d.name !== path.basename(d.file) ? US.keep(d.name) : '', right: '✓' }))
          .concat(r.failed.map(f => ({ title: US.keep(f.name), sub: 'Failed: ' + f.why, right: '✗' })))
          .concat(r.skipped.map(s => ({ title: US.keep(s.name), sub: 'Left out: ' + s.why, right: '–' })));
        results.append(ui.card(h('div.card-title', r.summary), ui.list(rows),
          h('div.row', ui.button('Open the folder', { small: true, icon: 'folder', onClick: () => US.app.reveal ? US.app.reveal(r.dir) : null }))));
      }
      const go = ui.actionButton('Start', async () => {
        let p;
        try { p = await prepare(o); } catch (e) { return ui.showError(e); }
        if (!p.plan.items.length) return ui.showError(new US.UserError('NOTHING_FOUND', { title: 'None of the clips can be ' + (p.mode === 'copy' ? 'copied.' : 'exported.'), action: 'See why under each clip.', detail: p.plan.skipped.map(s => `${s.name}: ${s.why}`).join('\n') }));
        if (!(await confirm(p, o))) return;
        const r = await US.jobs.run({ title: p.mode === 'copy' ? 'Copying the clips' : 'Exporting the clips', tool: 'binexport' }, job => run(p, o, job));
        drawResult(r); US.motion.enter(results.children);
        look();
      });

      v.body.append(
        ui.card(h('div.row', h('div.grow', ui.field('Bin', binSel)), ui.button('Refresh', { small: true, kind: 'ghost', icon: 'refresh', onClick: fillBins })),
          ui.toggle({ label: 'Include the bins inside it', value: !!o.recursive, onChange: x => { o.recursive = x; save(); look(); } }),
          ui.field('Put them in', h('div.row', folderLine, chooseFolder))),
        ui.card(ui.field('How', mode), modeBox),
        preview, go, results);
      showFolder(); draw();
      return { el: v.el, onShow() { fillBins(); fillPresets(); } };
    }
  });

  // Advanced lists it (js/core/app.js keeps the list; added here so this tool stays in its own file)
  if (Array.isArray(US.ADVANCED_TOOLS) && !US.ADVANCED_TOOLS.includes('binexport')) US.ADVANCED_TOOLS.push('binexport');

  /* ---------- Ask: the same, with what is said or what is chosen in the tab ---------- */
  US.actions && US.actions.register && US.actions.register({
    id: 'binexport.run', tool: 'binexport', title: 'Export from Bin', changes: true,
    describe: 'Copies the original media files of every clip in a bin to a folder (no re-encode), or exports each clip with the export preset chosen in the Export from Bin tab, between its In and Out (with handles) or whole. The project isn’t changed.',
    params: { bin: { type: 'string', default: '', desc: 'The bin’s name or path – leave out for the one chosen in the tab' },
      mode: { type: 'enum', options: ['copy', 'export'], default: 'copy', desc: 'copy: the original files as they are; export: render each clip' },
      folder: { type: 'string', default: '', desc: 'The folder they go to – leave out for the one chosen in the tab' },
      keepInOut: { type: 'boolean', default: true, desc: 'Export only between each clip’s In and Out' },
      handles: { type: 'number', default: 0, desc: 'Seconds of handle each side when keeping In/Out (0 = none)' } },
    examples: ['copy the clips in the bin Interviews to a folder', 'export every clip in the Selects bin with 2 seconds of handles'],
    match: t => (/\bbin\b/i.test(t) && /\b(copy|export|render)\b/i.test(t) && /\b(clips?|files?|footage)\b/i.test(t) && !/\bsequences?\b/i.test(t) ? { mode: /\b(export|render)\b/i.test(t) ? 'export' : 'copy', _score: 2.2 } : null),
    run: async (p, job) => {
      const o = Object.assign(opts(), { mode: p.mode === 'export' ? 'export' : 'copy' });
      if (p.folder) o.folder = US.normPath(String(p.folder));
      if (p.keepInOut === false) o.keepInOut = false;
      if (+p.handles > 0) Object.assign(o, { keepInOut: true, handles: true, handleAmount: +p.handles, handleUnit: 'sec' });
      if (p.bin) {
        const w = String(p.bin).toLowerCase(), bins = (await US.host.call('listBins')).filter(b => b.path !== '(Project root)');
        const hit = bins.filter(b => b.path.toLowerCase() === w || b.path.split(' / ').pop().toLowerCase() === w), one = hit.length ? hit : bins.filter(b => b.path.toLowerCase().includes(w));
        if (one.length !== 1) throw new US.UserError('BAD_INPUT', { title: one.length ? `More than one bin matches “${p.bin}”.` : `There is no bin “${p.bin}”.`, action: 'Give the bin’s full path.' });
        o.binId = one[0].id;
      }
      const prep = await prepare(o);
      if (!prep.plan.items.length) throw new US.UserError('NOTHING_FOUND', { title: 'None of the clips can be ' + (prep.mode === 'copy' ? 'copied.' : 'exported.'), action: 'Press Details to see why each clip was left out.', detail: prep.plan.skipped.map(s => `${s.name}: ${s.why}`).join('\n') });
      if (prep.mode === 'copy') { const free = freeSpace(o.folder); if (free != null && free < prep.plan.bytes * 1.01) throw new US.UserError('DISK', { title: `There isn’t room: ${US.fmtBytes(prep.plan.bytes)} to copy and ${US.fmtBytes(free)} free.`, action: 'Free some space or choose another folder.' }); }
      const r = await run(prep, o, job);
      return { summary: r.summary, dir: r.dir };
    }
  });

  US.binExport = { copyPlan, exportPlan, handleSecs, whyNot, freeSpace, copyOne, run, prepare };
})();
