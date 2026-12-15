// js/core/encoder.js: 'Replace earlier renders' never deletes the old file before the new one exists – the render
// goes to "Name (rendering).ext" and is renamed over the old file only when it finished; queue only numbers it instead.
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { load, test } = require('./harness');
const { fakeJob } = require('./resolve-render-kit');
const US = load(['encoder']);

function stubResolve(outcome) {
  const keep = { is: US.app.is, call: US.host.call, poll: US.encoder.pollMs }, queued = [];
  US.app.is = w => w === 'resolve'; US.encoder.pollMs = 1;
  US.host.call = async (fn, a) => {
    if (fn === 'queueExport') { queued.push(a.out); return 'r' + queued.length; }
    if (fn === 'startEncoderBatch' || fn === 'renderStop') return true;
    if (fn === 'renderJobStatus') return a.ids.map((id, i) => {
      const out = queued[Number(id.slice(1)) - 1];
      if (outcome === 'ok') { fs.writeFileSync(out, 'new'); return { id, status: 'complete', progress: 1 }; }
      return { id, status: 'failed', error: 'no' };
    });
    throw new Error('unexpected ' + fn);
  };
  return { queued, restore() { US.app.is = keep.is; US.host.call = keep.call; US.encoder.pollMs = keep.poll; } };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'enc-'));

test('replace: the old file stays until the new render exists, then the new one takes its name', async () => {
  const dir = tmp(), out = path.join(dir, 'Master.mp4'); fs.writeFileSync(out, 'old');
  const x = stubResolve('ok');
  try {
    const [t] = await US.encoder.run([{ seqId: 's', out, preset: 'p', overwrite: true }], fakeJob());
    assert.strictEqual(x.queued[0], path.join(dir, 'Master (rendering).mp4'), 'rendered under another name');
    assert.ok(t.ok); assert.strictEqual(t.out, out); assert.strictEqual(fs.readFileSync(out, 'utf8'), 'new');
    assert.deepStrictEqual(fs.readdirSync(dir), ['Master.mp4']);
  } finally { x.restore(); }
});

test('replace: a failed render leaves the old file as it was', async () => {
  const dir = tmp(), out = path.join(dir, 'Master.mp4'); fs.writeFileSync(out, 'old');
  const x = stubResolve('fail');
  try {
    const [t] = await US.encoder.run([{ seqId: 's', out, preset: 'p', overwrite: true }], fakeJob());
    assert.ok(!t.ok); assert.strictEqual(fs.readFileSync(out, 'utf8'), 'old');
  } finally { x.restore(); }
});

test('replace with queue only: nothing is deleted, the new file is numbered', async () => {
  const dir = tmp(), out = path.join(dir, 'Master.mp4'); fs.writeFileSync(out, 'old');
  const x = stubResolve('ok');
  try {
    const [t] = await US.encoder.run([{ seqId: 's', out, preset: 'p', overwrite: true }], fakeJob(), { queueOnly: true });
    assert.ok(t.queued && t.notReplaced); assert.strictEqual(t.out, path.join(dir, 'Master (2).mp4'));
    assert.strictEqual(fs.readFileSync(out, 'utf8'), 'old');
  } finally { x.restore(); }
});

test('Windows path limit: our long folder and file names are shortened (with a hash) to fit; short ones and the Mac are left alone', () => {
  const docs = 'C:/Users/Name/OneDrive - Company Ltd/Documents/JMG Ultra Studio/Exports';
  const long = 'Client Name – Brand Campaign Autumn 2026 Master Project v3 with a very long descriptive name';
  const d = US.encoder.fitDir(`${docs}/${long} – whole project 2026-12-15`, 100, true);
  assert.ok(d.length + 100 <= US.encoder.MAX_PATH && d.startsWith(docs + '/Client Name') && / ~[0-9a-z]+$/.test(d), d);
  const f = US.encoder.fitPath(`${d}/Sequences/${long} – the long sequence name for the client.xml`, true);
  assert.ok(f.length <= US.encoder.MAX_PATH && f.endsWith('.xml') && f.startsWith(`${d}/Sequences/Client`), f);
  assert.notStrictEqual(US.encoder.fitPath(`${d}/Sequences/${long} A.xml`, true), US.encoder.fitPath(`${d}/Sequences/${long} B.xml`, true), 'two long names stay apart');
  assert.strictEqual(US.encoder.fitPath(`${docs}/a.mp4`, true), `${docs}/a.mp4`);
  const mac = `/Users/x/${long}/${long}/${long}.mp4`;
  assert.strictEqual(US.encoder.fitPath(mac, false), mac);
});
