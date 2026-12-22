/* JMG Ultra Studio – US.ai.helper: the one way to ask Ultra Studio's own helper something other than a written answer
   (numbers for finding shots, quick checks). Written answers go through US.ai.localAt.

   Stills and sound of the footage pass through here, so it keeps the rules every US.ai call keeps: only the helper's
   own address on this computer, only the two kinds of request listed, always with a line in Settings › What was sent
   to AI (record: what US.ai.sent.begin gave – null when the editor has switched that list off, as for every US.ai
   call; left out, nothing is asked), and Stop ends it. */
(function () {
  'use strict';
  const US = window.US;
  if (!US.ai) return;
  const http = require('http');
  const PATHS = ['/v1/embeddings', '/v1/systemone'];
  const live = new Set();
  US.bus.on('hard-stop', () => { for (const r of live) { try { r.destroy(new US.UserError('CANCELLED')); } catch (e) { /* gone */ } } live.clear(); });
  /** -> {status, json (null when it isn't JSON), text}. Throws CANCELLED on Stop, and a plain message when nothing answers. */
  US.ai.helper = function helper({ url, path, body, record, job = null, timeoutMs = 120000 }) {
    const no = detail => new US.UserError('AI_FAILED', { title: 'That can’t be asked of the model on this computer.', action: 'Nothing was sent. Check for a newer version of Ultra Studio.', detail });
    return new Promise((resolve, reject) => {
      const at = /^http:\/\/127\.0\.0\.1:(\d+)$/.exec(String(url));
      if (!at) return reject(no('refused: not the helper’s own address on this computer – ' + url));
      if (!PATHS.includes(path)) return reject(no('refused: ' + path));
      if (record === undefined) return reject(no('refused: no line in What was sent to AI'));
      const data = Buffer.from(JSON.stringify(body));
      let t = null;
      const fail = e => { clearInterval(t); reject(e && e.code === 'CANCELLED' ? e : new US.UserError('AI_FAILED', { title: 'The model on this computer didn’t answer.', action: 'Try again. If it keeps happening, choose another model in Settings › Vision & listening models.', detail: String(e && e.message || e) })); };
      const req = http.request({ hostname: '127.0.0.1', port: +at[1], path, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': data.length }, timeout: timeoutMs }, res => {
        const c = []; res.on('data', x => c.push(x)); res.on('error', fail);
        res.on('end', () => { clearInterval(t); const text = Buffer.concat(c).toString('utf8'); let json = null; try { json = JSON.parse(text); } catch (e) { /* the caller says */ } resolve({ status: res.statusCode, json, text }); });
      });
      live.add(req); req.on('close', () => { clearInterval(t); live.delete(req); });
      req.on('error', fail); req.on('timeout', () => req.destroy(new Error(`no answer in ${Math.round(timeoutMs / 1000)} seconds`)));
      if (job && job.check) t = setInterval(() => { try { job.check(); } catch (e) { fail(e); req.destroy(); } }, 200);
      req.end(data);
    });
  };
})();
