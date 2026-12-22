// The project's own footage on the real screens (jsdom, a stand-in editor and a stand-in for US.find). Prints JSON on the
// last line; ownshots.test.js reads it.
const { w, US, $$, tick, boot, errors } = require('./panel-dom');
const problems = [], need = (ok, m) => { if (!ok) problems.push(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async f => { for (let i = 0; i < 100 && !f(); i++) await sleep(20); return f(); };
(async () => {
  try {
    await boot();
    const host = [], real = US.host.call; let on = false, release = null, web = 0;
    const CLIPS = [{ id: 'b', path: '/f/bus.mp4', name: 'bus.mp4' }, { id: 'c', path: '/f/cake.mp4', name: 'cake.mp4' }, { id: 'r', path: '/f/ruth.mp4', name: 'ruth.mp4' }];
    US.host.call = async (fn, a) => { host.push([fn, a]); if (fn === 'storyClips') return CLIPS; if (fn === 'context') return Object.assign(await real(fn, a), { sequence: { id: 's1', name: 'Main Cut', playhead: 12 } }); if (fn === 'brollPlace') return { track: 2, placed: a.shots.length }; if (fn === 'storyCue') return { position: a.seconds, loaded: a.id }; return real(fn, a); };
    US.footage.grab = async () => ({ stills: [{ t: 0, data: 'AAAA' }] });
    const hit = (n, start) => ({ path: `/f/${n}.mp4`, name: `${n}.mp4`, start, end: start + 2, kind: 'looks', alike: 0.8, dur: 60 }), asked = [];
    US.find.on = () => on;
    US.find.search = async (q, o) => { asked.push([q, o.paths]); if (release === 'hold') await new Promise(r => { release = r; }); const hits = /bus/.test(q) ? [hit('bus', 10), hit('ruth', 0)] : /cake/.test(q) ? [hit('bus', 11), hit('cake', 5)] : []; return { state: hits.length ? 'found' : 'nothing', hits: hits.filter(h => o.paths.includes(h.path)), clips: 2 }; };
    const B = US.brollFinder; for (const s of B.SOURCES) s.search = async () => { web++; return []; }; B.net.key = () => 'K';
    const view = () => w.document.querySelector('.view > :not(.hidden)'), one = s => view().querySelector(s);

    /* the B-roll finder */
    US.tools.open('brollfinder'); await tick();
    one('[data-bf="query"]').value = 'a red bus'; one('[data-bf="find"]').click(); await until(() => web); await sleep(50);
    need(one('[data-bf="own"]').textContent === '' && !asked.length, 'without the model nothing is shown or asked');
    on = true; release = 'hold'; web = 0; one('[data-bf="query"]').value = 'the red bus'; one('[data-bf="find"]').click();
    need(await until(() => web && /Nothing found/.test(one('[data-bf="results"]').textContent)), 'the web results come while the own footage is still being looked through');
    need(/Looking in your own footage/.test(one('[data-bf="own"]').textContent), 'it says it is still looking');
    need(one('[data-bf="own"]').compareDocumentPosition(one('[data-bf="results"]')) & 4, 'own footage is above the web results');
    release(); await until(() => one('[data-own]'));
    need(/2 of 3 clips ready/.test(one('[data-bf="own"]').textContent) && /bus\.mp4/.test(one('[data-own]').textContent) && /0:10/.test(one('[data-own]').textContent), 'name, time and how many are ready: ' + one('[data-bf="own"]').textContent);
    const btn = t => $$('button', one('[data-own]')).find(b => t.test(b.title));
    btn(/In and Out set/).click(); await tick(); need(host.some(([f, a]) => f === 'storySourceRange' && a.id === 'b' && a.in === 10), 'opened with In and Out');
    need(!host.some(([f]) => f === 'brollPlace'), 'nothing is placed by itself');
    btn(/playhead/).click(); await until(() => host.some(([f]) => f === 'brollPlace')); const p = host.find(([f]) => f === 'brollPlace')[1];
    need(p.seqId === 's1' && p.shots[0].at === 12 && p.keepSound === false, 'at the playhead, picture only: ' + JSON.stringify(p));
    release = null; one('[data-bf="query"]').value = 'a lion\na cake'; one('[data-bf="find"]').click(); await until(() => $$('[data-own]', view()).length === 2);
    need(/Nothing close in your own footage/.test(one('[data-bf="own"]').textContent) && /“a cake”/.test(one('[data-bf="own"]').textContent), 'nothing close is said, each request by name');

    /* Story: shots for each line of a narrative */
    const S = US.story, L = (id, start, text) => ({ id, start, end: start + 8, speaker: 'Ruth', text });
    US.tools.open('story'); await tick(); await tick();
    const ST = S.loadState(); Object.assign(ST, { transcripts: [{ key: 'k', name: 'Ruth', path: '/f/ruth.mp4', lines: [L('l1', 0, 'We took the red bus into town.'), L('l2', 10, 'We cut the cake with everyone there.'), L('l3', 20, 'And that changed everything for me.')] }],
      wall: { columns: [{ id: 'n', name: 'Narrative · Town', cards: [{ lineId: 'l1' }, { lineId: 'l2' }, { lineId: 'l3' }], narrative: { title: 'Town', seconds: 24, by: 'basic', at: 1 } }] } }); S.reindex();
    US.tools.open('story', { tab: 'build', section: 'narrative' }); await tick();
    const shots = () => w.document.querySelector('[data-story="shots"]');
    need(await until(shots), 'the promo offers shots from the project'); asked.length = 0;
    const row = id => shots().querySelector(`[data-line="${id}"]`), names = id => $$('[data-own]', row(id)).map(x => x.dataset.own).join();
    $$('button', shots()).find(b => /Look for shots/.test(b.textContent)).click(); await until(() => row('l3'));
    need(asked.length === 2 && asked.every(a => !a[1].includes('/f/ruth.mp4')), 'the interview itself isn’t searched, and a line with nothing to see isn’t asked: ' + JSON.stringify(asked));
    need(names('l1') === 'bus.mp4' && names('l2') === 'bus.mp4,cake.mp4' && /can be pictured/.test(row('l3').textContent), `offers: ${names('l1')} | ${names('l2')} | ${row('l3').textContent}`);
    need(!$$('input[type=checkbox]', shots()).some(x => x.checked) && /0 shots chosen/.test(shots().textContent), 'nothing is ticked by itself');
    const box = $$('input[type=checkbox]', row('l1'))[0]; box.checked = true; box.dispatchEvent(new w.Event('change')); await tick();
    need(/1 shot chosen/.test(shots().textContent) && names('l1') === 'bus.mp4' && names('l2') === 'cake.mp4', 'a shot chosen for one line isn’t offered for the next: ' + names('l2'));

    /* Moments: what listening first would add */
    US.tools.open('story', { tab: 'search', section: 'moments' }); await tick();
    const m = () => { const x = w.document.querySelector('.story-moments-heard'); return x ? x.textContent : ''; };
    need(await until(m), 'Moments has its line about listening'); need(/hasn’t been listened to/.test(m()) && /would add laughter, applause and crying/.test(m()), m());
    US.understand.peek = () => ({ at: 1, quick: { done: true }, sounds: [] }); US.tools.open('home'); US.tools.open('story', { tab: 'search', section: 'moments' }); await tick();
    need(/has been listened to: what was heard is used/.test(m()), 'listened to: ' + m());
  } catch (e) { errors.push(String(e && e.stack || e)); }
  console.log(JSON.stringify({ problems, errors }));
  process.exit(0);
})();
