// Settings › Updates: version order, which copies may be replaced, and a whole install from a release zip into a
// stand-in installed Premiere copy (GitHub is not contacted: the download is a local zip).
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const { load, test } = require('./harness');
const US = load(['ai', 'js/tools/98-update.js']);
const U = US.update;

test('update: versions compare part by part, four parts and a v prefix', () => {
  assert.strictEqual(U.compare('1.3.29.10', '1.3.29.9'), 1);
  assert.strictEqual(U.compare('1.3.30', '1.3.29.10'), 1);
  assert.strictEqual(U.compare('v1.3.29', '1.3.29.0'), 0);
  assert.strictEqual(U.compare('1.3.29.2', '1.3.29.10'), -1);
  assert.strictEqual(U.assetName('1.4', false), 'JMG-Ultra-Studio-1.4.zip');
  assert.strictEqual(U.assetName('1.4', true), 'JMG-Ultra-Studio-Resolve-1.4.zip');
});

function installed(ver, extra = {}) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'us-upd-')), 'JMGUltraStudio');
  fs.mkdirSync(path.join(dir, 'CSXS'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'CSXS', 'manifest.xml'), `<ExtensionManifest ExtensionBundleVersion="${ver}" Version="7.0"><Host/></ExtensionManifest>`);
  fs.writeFileSync(path.join(dir, 'index.html'), 'old');
  fs.writeFileSync(path.join(dir, 'old.js'), 'gone after the update');
  for (const [f, v] of Object.entries(extra)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), v); }
  return dir;
}
function releaseZip(ver, manVer = ver, host = '<Host/>') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'us-rel-')), top = path.join(root, `JMG Ultra Studio ${ver}`), ext = path.join(top, 'JMG Ultra Studio extension');
  fs.mkdirSync(path.join(ext, 'CSXS'), { recursive: true });
  fs.writeFileSync(path.join(ext, 'CSXS', 'manifest.xml'), `<ExtensionManifest ExtensionBundleVersion="${manVer}" Version="7.0">${host}</ExtensionManifest>`);
  fs.writeFileSync(path.join(ext, 'index.html'), 'new ' + ver);
  fs.writeFileSync(path.join(ext, 'new.js'), 'added');
  const zip = path.join(root, U.assetName(ver, false));
  if (process.platform === 'win32') cp.execFileSync('tar', ['-a', '-cf', zip, '-C', root, path.basename(top)]);
  else cp.execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', top, zip]);
  return zip;
}
async function installFrom(zip, dir, ver) {
  const keep = U.io.download;
  U.io.download = async (asset, auth, file) => { fs.copyFileSync(zip, file); return file; };
  try { return await U.install({ latest: ver, asset: { name: path.basename(zip), size: fs.statSync(zip).size } }, US.jobs.testJob(), { dir }); }
  finally { U.io.download = keep; }
}

test('update: a development copy is never replaced', async () => {
  const dir = installed(US.version, { '.git/HEAD': 'ref' });
  assert.ok(U.target(dir).dev);
  await assert.rejects(() => installFrom(releaseZip('99.0.0'), dir, '99.0.0'), /development copy/);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), 'old');
  const link = path.join(path.dirname(dir), 'linked');
  fs.symlinkSync(installed(US.version), link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.ok(U.target(link).dev, 'a linked copy counts as development');
});

test('update: installs the release over the installed copy – new files in, old ones out, panel reload is enough', async () => {
  const dir = installed(US.version);
  assert.ok(!U.target(dir).dev);
  const r = await installFrom(releaseZip('99.0.0'), dir, '99.0.0');
  assert.deepStrictEqual(r, { version: '99.0.0', restart: false });
  assert.strictEqual(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), 'new 99.0.0');
  assert.ok(fs.existsSync(path.join(dir, 'new.js')) && !fs.existsSync(path.join(dir, 'old.js')));
  assert.ok(fs.existsSync(path.join(US.fsx.dataDir, 'updates', 'previous-' + US.version, 'old.js')), 'the previous version is kept aside');
});

test('update: a changed manifest asks for a restart; a download with the wrong version changes nothing', async () => {
  const dir = installed(US.version);
  assert.strictEqual((await installFrom(releaseZip('99.0.1', '99.0.1', '<Host Name="PPRO"/>'), dir, '99.0.1')).restart, true);
  const dir2 = installed(US.version);
  await assert.rejects(() => installFrom(releaseZip('99.0.2', '99.0.0'), dir2, '99.0.2'), /says it’s version 99\.0\.0/);
  assert.strictEqual(fs.readFileSync(path.join(dir2, 'index.html'), 'utf8'), 'old');
});

test('update: the version list – newest first, only versions with a download for this editor, this one marked', async () => {
  const keep = U.io.list;
  const rel = (v, assets, extra) => Object.assign({ tag_name: 'v' + v, published_at: '2026-11-0' + (v.length % 9) + 'T10:00:00Z', body: 'notes ' + v, assets: assets.map(n => ({ name: n, url: 'u/' + n, size: 1 })) }, extra);
  U.io.list = async () => [rel('1.3.29.9', [U.assetName('1.3.29.9', false), U.assetName('1.3.29.9', true)]), rel('99.0', [U.assetName('99.0', false)]), rel(US.version, [U.assetName(US.version, false)]), rel('1.3.28', [U.assetName('1.3.28', true)]), rel('98.0', [U.assetName('98.0', false)], { draft: true })];
  try {
    const v = await U.versions();
    assert.deepStrictEqual(v.map(x => [x.version, x.newer, x.current]), [['99.0', true, false], [US.version, false, true], ['1.3.29.9', false, false]], 'no Resolve-only 1.3.28 in Premiere, no draft');
    assert.strictEqual(v[2].asset.name, 'JMG-Ultra-Studio-1.3.29.9.zip');
  } finally { U.io.list = keep; }
});

test('update: going back – an earlier version installs over this one like an update', async () => {
  const dir = installed(US.version);
  const r = await installFrom(releaseZip('1.0.0'), dir, '1.0.0');
  assert.strictEqual(r.version, '1.0.0');
  assert.strictEqual(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), 'new 1.0.0');
});

/* ---------- the password / permission path and putting the old copy back (stand-in commands, nothing runs) ---------- */
async function withSys(win, run, fn) {
  const keep = { win: U.sys.win, run: U.sys.run };
  U.sys.win = win; U.sys.run = run;
  try { return await fn(); } finally { Object.assign(U.sys, keep); }
}
// a folder with an apostrophe and an accent, as in C:\Users\O'Brien José
const oddDir = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'us-upd-')), "O'Brien José", 'plugin');

test('update: Windows permission path – the script has a byte-order mark, quoted paths and records robocopy’s code', async () => {
  const seen = [];
  const src = oddDir(), dest = oddDir();
  await withSys(true, async (cmd, args) => {
    assert.strictEqual(cmd, 'powershell');
    const ps1 = /^\$p = '((?:[^']|'')*)';/.exec(args[2])[1].replace(/''/g, "'");
    const text = fs.readFileSync(ps1, 'utf8');
    seen.push(text);
    assert.ok(/-Verb RunAs -Wait/.test(args[2]), 'asks Windows for permission and waits');
    const done = /Set-Content -LiteralPath '((?:[^']|'')*)'/.exec(text)[1].replace(/''/g, "'");
    fs.writeFileSync(done, '3');   // robocopy 3: files copied, extras removed – success
    return '';
  }, () => U.mirror(src, dest, { admin: true }));
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].charCodeAt(0), 0xFEFF, 'Windows PowerShell 5.1 needs the BOM to read José as UTF-8');
  assert.ok(seen[0].includes(`robocopy '${src.replace(/'/g, "''")}' '${dest.replace(/'/g, "''")}' '/MIR'`), seen[0]);
  assert.ok(seen[0].includes("'/XF' 'WorkflowIntegration.node' 'debug'"), 'Resolve’s own files are left alone');
});

test('update: Windows permission path – robocopy 16 fails, and a refused box is a plain “didn’t give permission”', async () => {
  const fake = code => async (cmd, args) => {
    const ps1 = /^\$p = '((?:[^']|'')*)';/.exec(args[2])[1].replace(/''/g, "'");
    const done = /Set-Content -LiteralPath '((?:[^']|'')*)'/.exec(fs.readFileSync(ps1, 'utf8'))[1].replace(/''/g, "'");
    if (code === null) throw Object.assign(new Error('The operation was canceled by the user.'), { code: 1 });
    fs.writeFileSync(done, String(code)); return '';
  };
  await assert.rejects(() => withSys(true, fake(16), () => U.mirror(oddDir(), oddDir(), { admin: true })), /robocopy 16/);
  await assert.rejects(() => withSys(true, fake(null), () => U.mirror(oddDir(), oddDir(), { admin: true })), e => e instanceof US.UserError && /didn’t give permission/.test(e.title || e.message));
});

test('update: Mac password path – osascript with administrator privileges, script and both folders as arguments', async () => {
  let call, script;
  const src = oddDir(), dest = oddDir();
  await withSys(false, async (cmd, args) => { call = [cmd, args]; script = fs.readFileSync(args[args.length - 3], 'utf8'); return ''; }, () => U.mirror(src, dest, { admin: true }));
  assert.strictEqual(call[0], '/usr/bin/osascript');
  assert.ok(call[1].some(a => /with administrator privileges/.test(a) && /quoted form of \(item 2 of argv\)/.test(a)));
  assert.deepStrictEqual(call[1].slice(-2), [src, dest], 'the folders go as arguments, never inside the AppleScript text');
  assert.ok(/rsync -a --delete --exclude WorkflowIntegration.node --exclude debug "\$1\/" "\$2\/"/.test(script));
  // cancelling the password box changes nothing and says so
  await assert.rejects(() => withSys(false, async () => { throw Object.assign(new Error('execution error: User canceled. (-128)'), { stderr: 'User canceled. (-128)' }); }, () => U.mirror(src, dest, { admin: true })), /cancelled/);
});

test('update: Windows – a refused plain copy asks for permission once, and a failed copy puts the previous version back', async () => {
  const dir = installed(US.version);
  const zip = releaseZip('99.0.3');
  const calls = [];
  const err = await withSys(true, async (cmd, args) => {
    if (cmd === 'robocopy') { calls.push(['plain', args[0]]); throw Object.assign(new Error('Access is denied'), { code: 16 }); }
    const ps1 = /^\$p = '((?:[^']|'')*)';/.exec(args[2])[1].replace(/''/g, "'"), text = fs.readFileSync(ps1, 'utf8');
    const from = /robocopy '((?:[^']|'')*)'/.exec(text)[1].replace(/''/g, "'");
    calls.push(['admin', from]);
    const done = /Set-Content -LiteralPath '((?:[^']|'')*)'/.exec(text)[1].replace(/''/g, "'");
    fs.writeFileSync(done, calls.length === 2 ? '16' : '1');   // the new copy fails; putting the old one back works
    return '';
  }, () => installFrom(zip, dir, '99.0.3').then(() => null, e => e));
  assert.ok(err instanceof US.UserError, String(err));
  assert.ok(/previous one was put back/.test(err.title || err.message), err.title);
  assert.ok(/robocopy 16/.test(err.detail || ''), 'the technical reason is in the details');
  assert.deepStrictEqual(calls.map(c => c[0]), ['plain', 'admin', 'admin'], 'plain copy, then with permission, then the rollback with permission');
  assert.ok(/JMG Ultra Studio extension$/.test(calls[0][1]) && /JMG Ultra Studio extension$/.test(calls[1][1]), 'the first two copy the new version');
  assert.strictEqual(path.basename(calls[2][1]), 'previous-' + US.version, 'the rollback copies the kept previous version');
});
