// The panel at its real size in Premiere: nothing runs off the edge – the top bar, Home, Story, Ask, Quick
// effects, Settings – and nothing is clipped sideways inside the view.
const notes = [`panel ${window.innerWidth}×${window.innerHeight}`];
// chats left open by earlier test runs (Ask keeps them per project) are noted, so a failure can be told apart from them
const oldChats = document.querySelectorAll('.chat-tab:not(.chat-new)').length;
if (oldChats > 1) notes.push(`${oldChats} chats open from earlier runs`);
const overflow = () => {
  const vw = document.documentElement.clientWidth, bad = [];
  if (document.documentElement.scrollWidth > vw + 1) bad.push('page ' + document.documentElement.scrollWidth + '>' + vw);
  for (const el of document.querySelectorAll('.header *')) { const r = el.getBoundingClientRect(); if (r.width && r.right > vw + 1) { bad.push('top bar: ' + el.className); break; } }
  const view = document.querySelector('.view'), vr = view.getBoundingClientRect().right;
  // content inside a sideways scroller (the chats bar once a test run has left many chats) scrolls, it isn't cut off
  const inScroller = el => { for (let p = el.parentElement; p && p !== view; p = p.parentElement) { if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.getBoundingClientRect().right <= vr + 1) return true; } return false; };
  for (const el of view.querySelectorAll('*')) { if (el.closest('.hidden') || inScroller(el)) continue; const r = el.getBoundingClientRect(); if (r.width && r.right > vr + 1 && el.parentElement.getBoundingClientRect().right <= vr + 1) { bad.push(String(el.className || el.tagName)); if (bad.length > 4) break; } }
  return bad;
};
for (const tool of ['home', 'story', 'assistant', 'quickfx', 'wiki', 'settings']) {
  US.tools.open(tool); await T.sleep(400);
  const b = overflow(); if (b.length) notes.push(`${tool}: ${b.join(', ')}`);
  T.assert(!b.length, `${tool}: nothing runs off the edge – ${b.join(', ')}`);
}
US.tools.open('home');
return notes;
