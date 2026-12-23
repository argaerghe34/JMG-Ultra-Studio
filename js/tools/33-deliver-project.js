/* JMG Ultra Studio – Deliver › Other editors › Move the whole project: a Premiere project to Resolve (or a Resolve
   project to Premiere) with every sequence and the bins they and their clips sit in.
   Out: the editor lists its bins, clips and sequences (host projectTree); each sequence is saved as FCP 7 XML
   (Premiere's own export; Resolve's timeline through 33-deliver-nlexml.js) into a folder with project.json, which
   says which bin every clip and sequence was in.
   In: the bins are made, the media imported into them (found by name in a folder if it moved), then each sequence
   imported into its bin, linked to the clips already there (Resolve), with its markers.
   Nothing here changes or saves the project it reads; the one it builds into only gains bins, clips and sequences.
   Unit-tested in dev/tests/deliver-project.test.js. */
(function () {
  'use strict';
  const US = window.US, h = US.h, ui = US.ui;
  const fs = require('fs'), path = require('path');
  const N = () => US.nleXml, M = () => US.deliverMove;
  const inResolve = () => US.app.is('resolve');
  const FORMAT = 'jmg-ultra-studio-project';
  const APP = { premiere: 'Premiere Pro', resolve: 'DaVinci Resolve' };
  const safeName = s => M().safeName(s), lit = t => M().lit(t);
  /** a bin name as a path part (both editors' ensureBin split on "/") */
  const binPart = s => String(s || '').replace(/[\\/]+/g, '-').trim() || 'Bin';
  const baseName = p => String(p || '').split(/[\\/]/).pop();
  // Windows path limit (js/core/encoder.js), when the encoder module is loaded
  const fitPath = p => (US.encoder && US.encoder.fitPath ? US.encoder.fitPath(p) : p), fitDir = (d, keep) => (US.encoder && US.encoder.fitDir ? US.encoder.fitDir(d, keep) : d);
  const freeDir = d => { if (!US.fsx.exists(d)) return d; for (let i = 2; i < 1000; i++) if (!US.fsx.exists(`${d} (${i})`)) return `${d} (${i})`; return d; };
  // the top level of the project: both editors' ensureBin read a blank path part as nothing, so ' ' is the root
  // (an empty binPath would mean their default bin)
  const ROOT_BIN = ' ';

  /** A file name not used yet in this folder's list (two sequences can share a name). */
  function uniqueFile(name, used) {
    let base = safeName(name), f = base + '.xml', n = 2;
    while (used.has(f.toLowerCase())) f = `${base} (${n++}).xml`;
    used.add(f.toLowerCase());
    return f;
  }

  /** project.json from the editor's tree and the sequences saved. */
  function manifest(tree, from, sequences) {
    return {
      format: FORMAT, version: 1, from, name: tree.name || 'Project', made: new Date().toISOString(),
      bins: tree.bins || [],
      clips: (tree.items || []).filter(i => i.kind === 'clip').map(({ name, bin, path: p }) => ({ name, bin, path: p })),
      sequences,
      other: (tree.items || []).filter(i => i.kind === 'other').map(({ name, bin, why }) => ({ name, bin, why }))
    };
  }
  function readManifest(where) {
    let file = where;
    try { if (fs.statSync(where).isDirectory()) file = path.join(where, 'project.json'); }
    catch (e) { throw new US.UserError('NOTHING_FOUND', { title: 'That folder isn’t there any more.', action: 'Choose it again.', detail: String(where) }); }
    let m = null;
    try { m = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { m = null; }
    if (!m || m.format !== FORMAT) throw new US.UserError('BAD_INPUT', { title: 'That isn’t a project saved by Move the whole project.', action: 'Choose the folder that has project.json in it.', detail: file });
    return { m, dir: path.dirname(file) };
  }

  /**
   * Which media files go into which bin. Files that aren't where the project said are looked for by name in listing
   * (the media folder picked). A file in two bins goes into both. -> {groups: Map(binPath -> [paths]), missing, found}
   */
  function planMedia(clips, exists, listing, binPathOf) {
    const byName = new Map();
    for (const f of listing || []) { const k = baseName(f).toLowerCase(); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(f); }
    const groups = new Map(), missing = [], seen = new Set();
    let found = 0;
    for (const c of clips) {
      let p = c.path;
      if (!p || !exists(p)) {
        // several files of that name (cameras reuse C0001.MP4 on every card): the one in the matching folders, never a guess
        const pick = N().pickFile(p, byName.get(baseName(p).toLowerCase()));
        if (!pick.file) { const n = c.name || baseName(p); missing.push(pick.ambiguous ? N().sameName(n) : n); continue; }
        p = pick.file; found++;
      }
      const bp = binPathOf(c.bin), key = bp + '\n' + p;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!groups.has(bp)) groups.set(bp, []);
      groups.get(bp).push(p);
    }
    return { groups, missing, found };
  }

  /** Save every sequence and the bin list. o: {folder} -> {dir, bins, clips, sequences, failed, other, summary} */
  async function projectOut(o, job) {
    const from = inResolve() ? 'resolve' : 'premiere';
    job.set({ who: 'premiere', msg: 'Reading the project' }).progress(0.02, 'Reading the project');
    const tree = await US.host.call('projectTree', {});
    const seqItems = (tree.items || []).filter(i => i.kind === 'sequence' && i.seqId);
    if (!seqItems.length && !(tree.items || []).some(i => i.kind === 'clip')) throw new US.UserError('NOTHING_FOUND', { title: 'This project has no clips or sequences to move.', action: 'Import footage or make a sequence first.' });
    // a second save the same day goes in a folder of its own, so the first one's files are never replaced
    const dir = US.fsx.ensureDir(o.folder || fitDir(freeDir(path.join(US.fsx.exportsDir(), 'Exports', `${safeName(tree.name)} – whole project ${new Date().toISOString().slice(0, 10)}`)), 100));
    const sdir = US.fsx.ensureDir(path.join(dir, 'Sequences'));
    const used = new Set(), sequences = [];
    let timedOut = null;
    for (let i = 0; i < seqItems.length; i++) {
      const it = seqItems[i];
      job.check();
      job.set({ who: 'premiere' }).progress(0.05 + 0.9 * i / seqItems.length, `Sequence ${i + 1} of ${seqItems.length}: ${it.name}`);
      const p = fitPath(path.join(sdir, uniqueFile(it.name, used))), file = path.basename(p);   // Windows: Premiere's XML export fails past ~260 characters
      try {
        const r = await US.host.call('nleExport', { seqId: it.seqId, path: p });
        let tl;
        if (r.path && US.fsx.exists(r.path)) {
          const text = fs.readFileSync(r.path, 'utf8');
          if (path.resolve(r.path) !== path.resolve(p)) fs.writeFileSync(p, text);
          tl = N().readXmeml(text);
          if (r.model) tl.lost = Object.assign({}, r.model.lost, tl.lost);
        } else {
          tl = N().finish(Object.assign(N().blank(), r.model));
          fs.writeFileSync(p, N().write(tl, 'xmeml').text);
        }
        const st = N().stats(tl);
        sequences.push({ name: it.name, bin: it.bin, file: 'Sequences/' + file, clips: st.clips, markers: st.markers,
          lost: N().lostLines(tl).concat(M().translationLines(r.report).map(l => 'Premiere: ' + l)) });
      } catch (e) {
        if (e && e.code === 'CANCELLED') throw e;
        if (e && e.code === 'HOST_TIMEOUT') {
          // the editor stopped answering (a locked screen does this): stop here rather than wait 10 minutes for each of the rest (AI11)
          timedOut = it.name;
          sequences.push({ name: it.name, bin: it.bin, error: 'took too long – the editor stopped answering' });
          for (const rest of seqItems.slice(i + 1)) sequences.push({ name: rest.name, bin: rest.bin, error: 'not tried – an earlier sequence took too long' });
          break;
        }
        sequences.push({ name: it.name, bin: it.bin, error: String(e && (e.title || e.message) || e) });
      }
    }
    const man = manifest(tree, from, sequences);
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(man, null, 2));
    fs.writeFileSync(path.join(dir, 'Read me.txt'), [
      `${man.name} – saved by JMG Ultra Studio (Move the whole project) from ${APP[from]}.`, '',
      `To rebuild it with its bins: open JMG Ultra Studio in ${APP[from === 'premiere' ? 'resolve' : 'premiere']}, Deliver › Other editors › Move the whole project › Rebuild a project here, and choose this folder.`,
      'Without JMG Ultra Studio: import the .xml files in Sequences one by one (Resolve: File › Import › Timeline; Premiere: File › Import). The bins aren’t rebuilt that way.', ''
    ].join('\n'));
    const failed = sequences.filter(s => s.error), ok = sequences.length - failed.length;
    const stopped = timedOut ? ` Saving “${timedOut}” took too long, so the rest weren’t tried – a locked screen can cause this (Premiere pauses): unlock it, close any dialog in Premiere, then save again.` : '';
    return { dir, name: man.name, bins: man.bins.length, clips: man.clips.length, sequences: ok, failed, other: man.other, timedOut,
      lost: [...new Set(sequences.flatMap(s => (s.lost || []).map(l => `${s.name}: ${l}`)))],
      summary: `Saved ${US.plural(ok, 'sequence')}, ${US.plural(man.bins.length, 'bin')} and ${US.plural(man.clips.length, 'clip')}${failed.length ? `; ${US.plural(failed.length, 'sequence')} couldn’t be saved` : ''}.${stopped}` };
  }

  /**
   * Rebuild a saved project here. o: {folder, mediaFolder, intoBin (default true: everything inside one bin named
   * after the project)} -> {top, bins, imported, missing, found, sequences: [{name, seqId, clips, expected, how, markersAdded, error}], summary}
   */
  async function projectIn(o, job) {
    if (!o.folder) throw new US.UserError('BAD_INPUT', { title: 'Choose the saved project folder first.' });
    const { m, dir } = readManifest(o.folder);
    const top = o.intoBin === false ? [] : [binPart(`${m.name} (from ${m.from === 'resolve' ? 'Resolve' : 'Premiere'})`)];
    const binPathOf = parts => top.concat((parts || []).map(binPart)).join('/');
    // 1. the bins, empty ones too
    job.set({ who: 'premiere', msg: 'Making the bins' }).progress(0.02, 'Making the bins');
    const binList = [...new Set([top.length ? binPathOf([]) : ''].concat((m.bins || []).map(binPathOf)).filter(Boolean))];
    for (const b of binList) { job.check(); await US.host.call('ensureBin', { path: b }); }
    // 2. the media, into their bins
    const exists = p => !!p && US.fsx.exists(p);
    const need = (m.clips || []).some(c => !exists(c.path));
    const listing = need && o.mediaFolder ? M().listFiles(o.mediaFolder) : [];
    const media = planMedia(m.clips || [], exists, listing, binPathOf);
    let imported = 0, done = 0;
    const total = [...media.groups.values()].reduce((a, g) => a + g.length, 0) || 1;
    for (const [bp, paths] of media.groups) {
      for (let i = 0; i < paths.length; i += 40) {
        job.check();
        const part = paths.slice(i, i + 40);
        job.progress(0.05 + 0.45 * done / total, `Importing media (${done + 1}–${done + part.length} of ${total})`);
        try { imported += ((await US.host.call('importFiles', { paths: part, binPath: bp || ROOT_BIN })) || []).length; }
        catch (e) { US.log && US.log('warn', 'Media not imported into ' + bp, String(e && e.message || e), 'deliver'); }
        done += part.length;
      }
    }
    // 3. each sequence into its bin, linked to the clips just imported
    const seqs = (m.sequences || []).filter(s => s.file && !s.error), out = [];
    for (let i = 0; i < seqs.length; i++) {
      const s = seqs[i];
      job.check();
      job.set({ who: 'premiere' }).progress(0.5 + 0.48 * i / seqs.length, `Sequence ${i + 1} of ${seqs.length}: ${s.name}`);
      const one = { name: s.name, bin: binPathOf(s.bin), expected: s.clips || 0, lost: s.lost || [] };
      try {
        const src = M().readTimelineFile(path.join(dir, s.file));
        const tl = N().read(src.text, src.kind, { fps: (US.ctx.sequence && US.ctx.sequence.fps) || 25 });
        const rl = N().relink(tl, exists, listing);
        const conv = () => { const p = path.join(US.fsx.ensureDir(path.join(US.fsx.tempDir(), `proj-in-${Date.now()}-${i}`)), safeName(s.name) + '.xml'); fs.writeFileSync(p, N().write(N().renamed(tl, s.name), 'xmeml').text); return p; };
        const call = (file, linkOnly) => US.host.call('nleImport', Object.assign({ path: file, name: s.name, mediaFolder: o.mediaFolder || '', binPath: one.bin || ROOT_BIN }, linkOnly ? { linkOnly: true } : {}));
        let file = rl.found ? conv() : src.path, r;
        try { r = await call(file, inResolve()); }
        catch (e) { if (file !== src.path) throw e; file = conv(); r = await call(file, inResolve()); }
        one.how = 'linked to the clips in the bins';
        // Resolve couldn't link the timeline to the clips already there: again, with its own copies of the clips
        if (inResolve() && one.expected && r.clips < one.expected / 2) {
          try { await US.host.call('deleteSequence', { seqId: r.seqId }); } catch (e) { /* left as it is */ }
          r = await call(file, false);
          one.how = 'with its own copies of the clips';
        }
        if (!inResolve()) one.how = 'Premiere’s XML import';
        Object.assign(one, { seqId: r.seqId, name: r.name, clips: r.clips, missing: rl.missing.length });
        one.markersAdded = await M().addMissingMarkers(tl, r.seqId);
      } catch (e) {
        if (e && e.code === 'CANCELLED') throw e;
        one.error = String(e && (e.title || e.message) || e);
      }
      out.push(one);
    }
    const failed = out.filter(x => x.error).concat((m.sequences || []).filter(s => s.error).map(s => ({ name: s.name, error: 'wasn’t saved: ' + s.error })));
    const made = out.filter(x => !x.error);
    return { top: top[0] || '', bins: binList.length, imported, missing: media.missing, found: media.found, sequences: made, failed, other: m.other || [], from: m.from, name: m.name,
      summary: `${US.plural(made.length, 'sequence')}, ${US.plural(binList.length, 'bin')} and ${US.plural(imported, 'clip')} brought in${media.missing.length ? `; ${US.plural(media.missing.length, 'file')} not found` : ''}${failed.length ? `; ${US.plural(failed.length, 'sequence')} didn’t come across` : ''}` };
  }

  /* ---------- actions ---------- */
  US.actions.register({
    id: 'deliver.projectOut', tool: 'deliver', title: 'Save the whole project for another editor',
    describe: 'Saves every sequence in the project (FCP 7 XML) with a list of the bins every clip and sequence is in, so the other editor (Premiere Pro or DaVinci Resolve) can rebuild the project with its bins. The project isn’t changed.',
    params: { folder: { type: 'string', default: '', desc: 'Where to save (default: the exports folder)' } },
    examples: ['move this whole project to Resolve', 'export the whole project with its bins', 'send every sequence to Premiere'],
    match: t => (/(whole|entire|full|all).*(project|sequences|timelines)|project.*(with|and).*bins/i.test(t) && /(move|send|export|save|take)/i.test(t) && !/render|subtitle/i.test(t) ? { _score: 3 } : null),
    run: (p, job) => projectOut({ folder: p.folder }, job)
  });
  US.actions.register({
    id: 'deliver.projectIn', tool: 'deliver', title: 'Rebuild a project saved by another editor', changes: true,
    describe: 'Rebuilds a project saved with “Move the whole project” in the other editor: makes its bins, imports the media into them, and brings in every sequence into its bin, with markers.',
    params: { folder: { type: 'string', default: '', desc: 'The saved project folder (asked for if empty)' }, mediaFolder: { type: 'string', default: '', desc: 'Where to look for media that moved' }, intoBin: { type: 'boolean', default: true, desc: 'Put it all inside one bin named after the project' } },
    examples: ['rebuild the Premiere project here', 'import the whole project from Premiere'],
    match: t => (/(rebuild|import|bring in|open).*(whole|entire|saved).*project|project.*from (premiere|resolve)/i.test(t) ? { _score: 3 } : null),
    async run(p, job) {
      let folder = p.folder;
      if (!folder) { folder = US.app.pickFiles({ folder: true, title: 'Choose the saved project folder' })[0]; if (!folder) throw new US.UserError('BAD_INPUT', { title: 'No folder chosen.', action: 'Press the button again and choose one.' }); }
      return projectIn({ folder, mediaFolder: p.mediaFolder, intoBin: p.intoBin !== false }, job);
    }
  });

  /* ---------- the card (in Deliver › Other editors) ---------- */
  function card() {
    const other = inResolve() ? 'Premiere Pro' : 'DaVinci Resolve', wrap = h('div');
    const o = Object.assign({ intoBin: true }, US.settings.get('deliver.project', {}));
    const out = h('div');
    const openFolder = d => d && require('child_process').execFile(US.fsx.isWin ? 'explorer' : 'open', [d], () => {});   // no shell: names with $ or ` stay names
    const problems = (title, lines, hint) => (lines.length ? ui.section(title, [ui.list(lines.slice(0, 40).map(l => ({ title: lit(l) })).concat(lines.length > 40 ? [{ title: `…and ${lines.length - 40} more` }] : []))], { open: false, hint }) : null);
    const otherLines = list => { const by = {}; for (const x of list) by[x.why] = (by[x.why] || 0) + 1; return Object.entries(by).map(([w, n]) => `${US.plural(n, 'item')}: ${w}`); };
    const saveBtn = ui.actionButton('Save the whole project', async () => {
      const r = await US.actions.run('deliver.projectOut', {});
      if (!r) return;
      US.clear(out);
      out.append(ui.card(h('div.card-title', 'Saved'),
        h('div.stats', ui.stat(String(r.sequences), 'sequences'), ui.stat(String(r.bins), 'bins'), ui.stat(String(r.clips), 'clips')),
        h('div.field-hint', US.keep(r.dir)),
        h('div.muted', lit(`Next: in ${other}, open JMG Ultra Studio › Deliver › Other editors › Move the whole project. Under Rebuild a project saved in ${inResolve() ? 'DaVinci Resolve' : 'Premiere Pro'} press Choose folder… and pick this folder, then press Rebuild it here.`)),
        h('div.row', ui.button('Open the folder', { small: true, icon: 'folder', onClick: () => openFolder(r.dir) })),
        r.timedOut ? ui.note(`Saving “${r.timedOut}” took too long, so the rest weren’t tried. A locked screen can cause this (Premiere pauses): unlock it, close any dialog in Premiere, then save again.`, 'warn') : null,
        r.failed.length ? ui.note(`Not saved: ${r.failed.map(f => `${f.name} (${f.error})`).join('; ')}`, 'warn') : null,
        problems('Didn’t come across', r.lost, 'Effects, titles and the like inside the sequences – rebuild them in the other editor.'),
        problems('Not moved (no media file)', otherLines(r.other), 'These stay in this project; make them again in the other editor.')));
      US.motion.enter(out.children);
    });
    // rebuild
    let folder = '', media = '';
    const folderLine = h('div.field-hint', 'No folder chosen.'), mediaLine = h('div.field-hint', 'Only needed when the media has moved – the folder it’s in now (searched a few folders deep).');
    const pickFolder = () => { try { const r = US.app.pickFiles({ folder: true, title: 'Choose the saved project folder' }); if (r[0]) { folder = r[0]; US.clear(folderLine); folderLine.append(US.keep(path.basename(folder))); } } catch (e) { ui.showError(e); } };
    const pickMedia = () => { try { const r = US.app.pickFiles({ folder: true, title: 'Where is the media now?' }); if (r[0]) { media = r[0]; US.clear(mediaLine); mediaLine.append(US.keep(media)); } } catch (e) { ui.showError(e); } };
    const inOut = h('div');
    const inBtn = ui.actionButton('Rebuild it here', async () => {
      if (!folder) pickFolder();
      if (!folder) return;
      const r = await US.actions.run('deliver.projectIn', { folder, mediaFolder: media, intoBin: o.intoBin });
      if (!r) return;
      US.clear(inOut);
      inOut.append(ui.card(h('div.card-title', 'Rebuilt'), r.top ? h('div', US.keep(r.top)) : null,
        h('div.stats', ui.stat(String(r.sequences.length), 'sequences'), ui.stat(String(r.bins), 'bins'), ui.stat(String(r.imported), 'clips')),
        r.found ? h('div.field-hint', `${US.plural(r.found, 'file')} found in the media folder`) : null,
        r.missing.length ? ui.note(`Not found: ${r.missing.slice(0, 8).join(', ')}${r.missing.length > 8 ? ` and ${r.missing.length - 8} more` : ''}. Choose the folder the media is in now and rebuild again, or relink in the ${inResolve() ? 'Media Pool' : 'Project panel'}.`, 'warn') : null,
        r.failed.length ? ui.note(`Didn’t come across: ${r.failed.map(f => `${f.name} (${f.error})`).join('; ')}`, 'warn') : null,
        problems('Sequences', r.sequences.map(s => `${s.name} – ${US.plural(s.clips, 'clip')} of ${s.expected}, ${s.how}${s.markersAdded ? `, ${US.plural(s.markersAdded, 'marker')} added` : ''}`), ''),
        problems('Didn’t come across inside the sequences', [...new Set(r.sequences.flatMap(s => (s.lost || []).map(l => `${s.name}: ${l}`)))], 'Effects, titles and the like – rebuild them here.'),
        problems('Not moved (no media file)', otherLines(r.other), 'Make these again here.')));
      US.motion.enter(inOut.children);
    });
    wrap.append(
      ui.card(h('div.card-title', 'Move the whole project'),
        h('div.muted', lit(`Every sequence, with the bins your clips and sequences are in. Save it here, then rebuild it in ${other} with JMG Ultra Studio. Each sequence travels as FCP 7 XML, so effects, titles and transitions come across as well as the other editor reads them. This project isn’t changed.`)),
        saveBtn),
      out,
      ui.card(h('div.card-title', lit(`Rebuild a project saved in ${other}`)),
        h('div.muted', 'Makes its bins, imports the media into them and brings in every sequence into its bin, with markers. Nothing already in this project is changed.'),
        h('div.row', h('div.grow', folderLine), ui.button('Choose folder…', { small: true, kind: 'ghost', icon: 'folder', onClick: pickFolder })),
        h('div.row', h('div.grow', mediaLine), ui.button('Media folder…', { small: true, kind: 'ghost', icon: 'folder', onClick: pickMedia })),
        ui.toggle({ label: 'Put it all in one bin named after the project', hint: 'Keeps it apart from what’s already here. Off: the bins go at the top level.', value: o.intoBin, onChange: x => { o.intoBin = x; US.settings.set('deliver.project', o); } }),
        inBtn),
      inOut);
    return wrap;
  }

  US.deliverProject = { card, projectOut, projectIn, planMedia, manifest, readManifest, uniqueFile, FORMAT };
})();
