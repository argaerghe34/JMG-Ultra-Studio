// Runs every arm of bench.js against a stand-in server that answers without listening: does the harness itself work, and
// does it score a deaf model at chance?   node selftest.js <folder of make-set.js>
'use strict';
const http = require('http'), cp = require('child_process'), path = require('path'), os = require('os'), fs = require('fs');
const fill = (s, text) => { if (s.enum) return s.enum[0]; if (s.type === 'object') return Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, k === 'lines' ? Array.from(text.matchAll(/^(\S+)\t[\d.]+–/gm)).map(m => Object.assign(fill(v.items, text), { id: m[1], score: 5, notes: ['clear', 'warm'], cleanStart: true, cleanEnd: true })) : fill(v, text)])); return { array: [], string: 'we opened the bakery my mother never stopped working', integer: 5, number: 1, boolean: true }[s.type]; };
const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => { b += c; }); q.on('end', () => {
  const j = JSON.parse(b || '{}'), send = x => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(x)); };
  if (q.url === '/v1/systemone') return send({ answers: Object.fromEntries(Object.entries(j.questions).map(([k, v]) => { const o = Object.keys(v.criteria); return [k, { type: 'choice', choice: o[0], probabilities: Object.fromEntries(o.map((x, i) => [x, i ? 0.4 / (o.length - 1) : 0.6])) }]; })), usage: { input_tokens: 100 } });
  const text = j.messages[1].content.map(c => c.text || '').join('\n'), sch = j.response_format && j.response_format.json_schema.schema;
  send({ usage: { prompt_tokens: 100 }, choices: [{ message: { content: sch ? JSON.stringify(fill(sch, text)) : 'A' }, logprobs: sch ? null : { content: [{ token: 'A', logprob: -0.1, top_logprobs: [{ token: 'A', logprob: -0.1 }, { token: 'B', logprob: -2.5 }] }] } }] });
}); });
srv.listen(0, '127.0.0.1', async () => {
  const url = 'http://127.0.0.1:' + srv.address().port, work = fs.mkdtempSync(path.join(os.tmpdir(), 'jmg-bench-test-')); let bad = 0;
  for (const api of ['chat', 'systemone']) {
    const out = path.join(work, api + '.json'), code = await new Promise(ok => cp.spawn(process.execPath, [path.join(__dirname, 'bench.js'), '--url', url, '--api', api, '--name', 'selftest-' + api, '--set', process.argv[2], '--limit', '2', '--work', work, '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', ok));
    const j = code === 0 ? JSON.parse(fs.readFileSync(out, 'utf8')) : { stopped: { all: code }, table: {} };
    const wrong = Object.values(j.table.short || {}).filter(q => q.auc !== 0.5 || q.failed || Math.abs(q.bal - q.chance) > 0.2).length, fails = Object.values(j.table).flatMap(a => Object.values(a)).reduce((n, q) => n + (q.failed || 0), 0);
    const ok = code === 0 && !Object.keys(j.stopped).length && !wrong && !fails && j.table['lengths-short'] && (api === 'systemone' || j.table.lengths); if (!ok) bad++;
    console.log(`${api}: ${ok ? 'passed' : 'FAILED'} – arms ${Object.keys(j.table).join(', ')}${ok ? '' : ' ' + JSON.stringify({ code, stopped: j.stopped, wrong, fails })}`);
  }
  fs.rmSync(work, { recursive: true, force: true }); srv.close(); process.exit(bad ? 1 : 0);
});
