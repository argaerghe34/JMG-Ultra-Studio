/* JMG Ultra Studio – Clappy, the Ask button's icon: a small clapperboard with a face that shows what Ask is doing
   (css/tools/ask-icon.css draws every state). js/core/app.js puts him on the sidebar; each chat screen
   (js/tools/40-assistant.js: Ask, and Producer) says how its chats are through US.askIcon.set. Right-click him for a joke. */
(function () {
  'use strict';
  const US = window.US, h = US.h;
  const HTML = `<span class="strip"><span class="roll"><span style="left:0;width:.4em"></span><span class="hi" style="left:.48em;width:.24em"></span><span style="left:.8em;width:.32em"></span><span style="left:1.2em;width:.4em"></span><span class="hi" style="left:1.68em;width:.24em"></span><span style="left:2em;width:.32em"></span></span></span><span class="rig"><span class="pose"><span class="bob"><span class="hinge"></span><span class="body"></span><span class="gaze"><span class="scan"><span class="lid"><span class="eye el"></span><span class="eye er"></span><span class="arc al"><svg viewBox="0 0 24 24"><path d="M4.5 16.5C6 8.5 18 8.5 19.5 16.5"/></svg></span><span class="arc ar"><svg viewBox="0 0 24 24"><path d="M4.5 16.5C6 8.5 18 8.5 19.5 16.5"/></svg></span></span></span></span><span class="q"><span><svg viewBox="0 0 14 16"><path d="M3.2 5A3.9 3.6 0 1 1 9 8.1C7.7 8.9 7 9.3 7 10.2"/><path d="M7 15v.01" stroke-width="4"/></svg></span></span><span class="swing"><span class="arm"><svg viewBox="0 0 26.6 8.4"><path d="M6.3 2.4h3l-1.9 3.6h-3zM13.2 2.4h3l-1.9 3.6h-3zM20.1 2.4h3l-1.9 3.6h-3z"/></svg></span></span></span></span></span><span class="lines"><svg viewBox="0 0 30 30"><path d="M15-.6v-3.4M6.4 0L4.7-3M23.6 0l1.7-3M-.4 4.2l-3-1.8M30.4 4.2l3-1.8"/></svg></span><span class="badge tick"><svg viewBox="0 0 48 48"><path d="M13.5 25L21 32.5L34.5 16.5"/></svg></span><span class="badge bang"><svg viewBox="0 0 48 48"><path d="M24 11.5V22M24 36.5V36.6"/></svg></span><span class="other"><span><svg viewBox="2 2 14 14"><path d="M9 3l1.6 4.4L15 9l-4.4 1.6L9 15l-1.6-4.4L3 9l4.4-1.6z"/></svg></span></span>`;
  // state -> the word under him, and what the button's tooltip says
  const SAY = {
    rest: ['Ask', 'the AI: say what you want in plain English, or ask about your interviews'],
    think: ['Thinking', 'thinking about what to do'],
    work: ['Working', 'working on it'],
    ask: ['Your turn', 'waiting for you. Nothing more happens until you answer'],
    done: ['Done', 'finished. Click to see'],
    stop: ['Stopped', 'stopped before it finished. Click to see why']
  };
  const now = {};   // tool -> { state, also }: kept here, as the sidebar's buttons are rebuilt when it changes
  const of = tool => now[tool] || { state: 'rest', also: false };

  /** Several chats, one icon: needs you, then stopped, then busy, then finished. chats: [{ status, ended }] */
  function sum(chats) {
    const live = s => chats.some(c => c.status === s), ended = e => chats.some(c => (!c.status || c.status === 'idle') && c.ended === e);
    const work = live('working') || live('waiting'), busy = work || live('thinking');
    const state = live('asking') || ended('ask') ? 'ask' : ended('stop') ? 'stop' : work ? 'work' : busy ? 'think' : ended('done') ? 'done' : 'rest';
    return { state, also: busy && (state === 'ask' || state === 'stop') };
  }

  function make(tool, mini) {
    const s = of(tool);
    return h('span.askicon.ask-clappy' + (mini ? '.mini' : '') + (s.also ? '.also-working' : ''), { 'aria-hidden': 'true', dataset: { state: s.state, from: s.state }, html: HTML });
  }
  function put(icon, s) {
    if (icon.dataset.state !== s.state) { icon.dataset.from = icon.dataset.state; icon.dataset.state = s.state; }
    icon.classList.toggle('also-working', s.also);
  }
  const tip = (name, s) => US.say(`${name} – ${SAY[s.state][1]}${s.also ? '. Another chat is still working' : ''}`);

  /** The Ask button for the sidebar. */
  function button(dataset, onclick) {
    return h('button.rail-btn.rail-ask', { dataset, title: tip('Ask', of('assistant')), onclick, oncontextmenu: e => { e.preventDefault(); tell(e.currentTarget); } },
      make('assistant'), h('span.ask-word', SAY[of('assistant').state][0]));
  }
  /** Show a tool's state on its button, if it has one on the sidebar now. */
  function draw(tool) {
    const s = of(tool);
    if (tool === 'assistant') {
      const b = document.querySelector('.rail-ask'); if (!b) return;
      put(b.querySelector('.askicon'), s);
      b.querySelector('.ask-word').textContent = SAY[s.state][0]; b.title = tip('Ask', s);
      return;
    }
    const b = document.querySelector(`.rail-btn[data-id="${tool}"]`); if (!b) return;
    const name = (US.tools.get(tool) || {}).name || tool, icon = b.querySelector('.askicon'), on = s.state !== 'rest';
    if (!b.dataset.title) b.dataset.title = b.title;
    b.title = on ? tip(name, s) : b.dataset.title;
    b.classList.toggle('has-clappy', on);
    if (!on) { if (icon) icon.remove(); } else if (icon) put(icon, s); else b.insertBefore(make(tool, true), b.firstChild);
  }
  function set(tool, s) {
    const was = of(tool);
    if (was.state === s.state && was.also === !!s.also) return;
    now[tool] = { state: s.state, also: !!s.also };
    draw(tool);
  }

  /* ---------- right-click: a joke in a speech bubble. All of them are here: no AI, nothing sent ---------- */
  const JOKES = [
    ['Why did the jump cut cross the road?', 'It didn’t. It was just on the other side.'],
    ['How many editors does it take to change a light bulb?', 'One. But there are twelve versions.'],
    ['Why is the J-cut always first to the party?', 'You hear it before you see it.'],
    ['How do you know an L-cut has left the room?', 'You don’t. It’s still talking.'],
    ['What does the client say when the edit is perfect?', '“Can we see one more option?”'],
    ['What’s an editor’s favourite film?', 'The one that’s been exported.'],
    ['Why did the sound go to therapy?', 'It kept clipping.'],
    ['How do editors fall asleep?', 'They fade to black.'],
    ['Why shouldn’t you date a progress bar?', 'It says two minutes and means forty.'],
    ['What did the green screen say to the actor?', '“You could be anywhere right now.”'],
    ['Why does the cross dissolve never win an argument?', 'It always sees both sides.'],
    ['“We’ll fix it in post.”', 'Hi. I’m Post. We need to talk.'],
    ['What’s the shortest horror story?', '“Disk full.”'],
    ['Why is timecode so calm?', 'It takes life one frame at a time.'],
    ['What do you call an editor who saves every five minutes?', 'Experienced.'],
    ['Why couldn’t the keyframe move on?', 'It was on hold.'],
    ['Final, Final 2, Final FINAL…', 'Nobody has ever met the real one.'],
    ['Why did the colourist miss lunch?', 'Couldn’t find the right balance.'],
    ['What do you call an interview where nobody speaks?', 'B-roll.'],
    ['Why don’t clapperboards make good friends?', 'We’re very open, and then we snap.'],
    ['Why did the clip feel invisible?', 'Someone had set its opacity to zero.'],
    ['What’s a playhead’s favourite exercise?', 'Scrubbing.'],
    ['Why did the freeze frame get the job?', 'It was outstanding. And still standing.'],
    ['How was the film about the timeline?', 'A bit long, but it had good tracks.']
  ];
  let deck = [], last = null, close = null;
  /** The next joke: every one is told before any comes round again, and never the same one twice in a row. */
  function next() {
    if (!deck.length) {
      deck = JOKES.slice();
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      if (deck[deck.length - 1] === last) deck.unshift(deck.pop());
    }
    return (last = deck.pop());
  }
  function tell(btn) {
    if (close) close();
    const [start, end] = next(), icon = btn.querySelector('.askicon'), still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const box = h('div.ask-joke', { role: 'status' }, h('div', US.keep(start)), h('div.ask-joke-end', US.keep(end)));
    const r = (icon || btn).getBoundingClientRect(), up = Math.max(6, window.innerHeight - r.bottom - 6);
    box.style.left = (btn.getBoundingClientRect().right + 8) + 'px'; box.style.bottom = up + 'px';
    box.style.setProperty('--tail', Math.max(10, window.innerHeight - up - (r.top + r.height / 2) - 5) + 'px');
    const timers = [];
    const off = e => { if (e.type === 'keydown' && e.key !== 'Escape') return; shut(); };
    const shut = close = () => {
      timers.forEach(clearTimeout); box.remove(); if (icon) icon.classList.remove('laugh');
      document.removeEventListener('mousedown', off, true); document.removeEventListener('keydown', off, true);
      if (close === shut) close = null;
    };
    // the pause before the punchline, then he claps at his own joke
    const punch = () => { box.classList.add('told'); if (icon) icon.classList.add('laugh'); };
    if (still) punch(); else timers.push(setTimeout(punch, 1100));
    timers.push(setTimeout(shut, 9000));
    document.addEventListener('mousedown', off, true); document.addEventListener('keydown', off, true);
    document.body.appendChild(box);
    return box;
  }

  US.askIcon = { button, set, sum, draw, state: tool => Object.assign({}, of(tool)), tell, JOKES };
})();
