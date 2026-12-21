'use strict';
// The quick menu over a running game. The core shows this window (Ctrl+F12, or holding View on a
// controller), sends `overlay-open` with the game, and `pad` for the controller.
const T = window.__TAURI__;
const invoke = (c, a) => T.core.invoke(c, a);
const stage = document.getElementById('stage');
const artEl = document.getElementById('art');
const logoEl = document.getElementById('logo');
const mainNav = document.getElementById('main-items');
const items = [...mainNav.querySelectorAll('button')];
// Fork: which list the controller moves through: the menu, or the screen modes.
let list = items;
let inModes = false;
let busy = false;
let at = 0;

function fit() { stage.style.transform = `scale(${innerHeight / 1080})`; }
addEventListener('resize', fit);
fit();

function mark() { list.forEach((b, i) => b.classList.toggle('f', i === at)); if (list[at]) list[at].focus({ preventScroll: true }); }
function mins(s) { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? tf('{h} h {m} min', { h, m }) : tf('{m} min', { m: Math.max(1, m) }); }
// The player's language and clock, from the launcher's settings: read each time the menu opens, in case they changed.
async function lang() {
  try { const st = await invoke('get_state'); const ui = (st.settings || {}).ui || {}; setClock(ui.clock); const l = ui.lang; const want = l && l !== 'auto' ? l : systemLang(); if (want !== curLang() || !lang.done) { await loadLang(want); tDom(); lang.done = true; } } catch (e) { /* stays in English */ }
}
lang();
function act(a) {
  stage.classList.remove('in');
  artEl.classList.remove('in');
  invoke('overlay_action', { action: a });
}
function press(n) {
  if (busy) return;
  // A list that couldn't be read is empty: B still goes back from it.
  if (!list.length && n !== 'b') return;
  if (n === 'up') at = (at + list.length - 1) % list.length;
  else if (n === 'down') at = (at + 1) % list.length;
  else if (n === 'a' && inModes) return pickMode(list[at]);
  else if (n === 'a') return choose(items[at].dataset.a);
  else if (n === 'b' && inModes) return closeModes();
  else if (n === 'b' || n === 'menu' || n === 'view') return act('resume');
  mark();
}
function choose(a) {
  if (a === 'screens') return openModes();
  act(a);
}

// Fork: screen modes, through control-pantallas (fork_screens.rs). The list shows the current
// group's modes with the current one marked; picking one changes to it and reads the list again.
const modesEl = document.getElementById('modes');
const modeNav = document.getElementById('mode-items');
const modesMsg = document.getElementById('modes-msg');
const scrTag = document.getElementById('scrmode');
function say(text, bad) { modesMsg.textContent = text || ''; modesMsg.classList.toggle('bad', !!bad); }
function drawModes(s) {
  document.getElementById('modes-group').textContent = s.group ? tf('Group {g}', { g: s.group }) : '';
  modeNav.replaceChildren();
  for (const m of s.modes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.mode = m.name;
    b.classList.toggle('on', m.current);
    const dot = document.createElement('span');
    dot.className = 'dot';
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = m.default ? t('Default') : '';
    b.append(dot, m.name, tag);
    b.addEventListener('mouseenter', () => { if (inModes) { at = list.indexOf(b); mark(); } });
    b.addEventListener('click', () => pickMode(b));
    modeNav.append(b);
  }
  const cur = s.modes.find((m) => m.current);
  scrTag.textContent = cur ? cur.name : '';
  if (!inModes) return;
  list = [...modeNav.querySelectorAll('button')];
  at = Math.max(0, s.modes.findIndex((m) => m.current));
}
async function readModes() {
  try { const s = await invoke('screens_state'); drawModes(s); return s; } catch (e) { say(String(e), true); return null; }
}
async function openModes() {
  inModes = true;
  list = [];
  mainNav.hidden = true;
  modesEl.hidden = false;
  modeNav.replaceChildren();
  say(t('Reading the screens…'));
  busy = true;
  const s = await readModes();
  busy = false;
  if (s) say(s.modes.length ? '' : t('This group has no modes.'));
  mark();
}
function closeModes() {
  inModes = false;
  modesEl.hidden = true;
  mainNav.hidden = false;
  list = items;
  at = items.findIndex((b) => b.dataset.a === 'screens');
  say('');
  mark();
}
async function pickMode(b) {
  if (!b || busy) return;
  if (b.classList.contains('on')) return say(tf('Already in {m}.', { m: b.dataset.mode }));
  busy = true;
  b.classList.add('busy');
  say(tf('Changing to {m}…', { m: b.dataset.mode }));
  try {
    const s = await invoke('screens_set', { mode: b.dataset.mode });
    drawModes(s);
    say(tf('Now in {m}.', { m: b.dataset.mode }));
  } catch (e) {
    b.classList.remove('busy');
    say(String(e), true);
  }
  busy = false;
  mark();
}

async function open(p) {
  await lang();
  document.getElementById('name').textContent = p.name;
  document.getElementById('sub').textContent = tf('Playing for {time} · {total} total', { time: mins(p.session), total: mins(p.played + p.session) });
  document.getElementById('shots').textContent = p.shots ? String(p.shots) : '';
  document.getElementById('clock').textContent = new Date().toLocaleTimeString(curLocale(), timeOpts({ hour: 'numeric', minute: '2-digit' }));
  if (inModes) closeModes();
  at = 0;
  mark();
  fit();
  readModes();
  requestAnimationFrame(() => stage.classList.add('in'));
  showArt(p.id);
}
// Fork: the game's background and logo. Asked for each time the menu opens (the core keeps the last
// game's), and shown once they've arrived so the menu itself never waits on them.
let artFor = '';
async function showArt(id) {
  artFor = id;
  let a = null;
  try { a = await invoke('overlay_art', { id }); } catch (e) { /* the menu works without it */ }
  if (artFor !== id || !stage.classList.contains('in')) return;
  artEl.style.backgroundImage = a && a.hero ? `url("${a.hero}")` : '';
  logoEl.classList.toggle('ok', !!(a && a.logo));
  if (a && a.logo) logoEl.src = a.logo; else logoEl.removeAttribute('src');
  requestAnimationFrame(() => artEl.classList.add('in'));
}
T.event.listen('overlay-open', ({ payload: p }) => open(p));
// The window is made the first time it's opened, so this page can start loading after the event
// was sent: ask the core what to show.
invoke('overlay_state').then((p) => { if (p) open(p); }).catch(() => {});
// Controller presses meant for this menu only, and only while it's showing: the launcher's own
// window gets presses too, and a hidden menu must never act on them (a press of A in Big Picture
// mode would otherwise pick "Screenshots and library" here).
const ownWin = T.webviewWindow && T.webviewWindow.getCurrentWebviewWindow && T.webviewWindow.getCurrentWebviewWindow();
const ownListen = ownWin && typeof ownWin.listen === 'function' ? ownWin.listen.bind(ownWin) : T.event.listen;
ownListen('pad', ({ payload }) => { if (stage.classList.contains('in')) press(typeof payload === 'string' ? payload : payload.b); });
document.addEventListener('keydown', (e) => {
  const m = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'a', ' ': 'a', Escape: 'b' }[e.key];
  if (m) { e.preventDefault(); press(m); }
});
items.forEach((b, i) => {
  b.addEventListener('mouseenter', () => { if (!inModes) { at = i; mark(); } });
  b.addEventListener('click', () => choose(b.dataset.a));
});
// Clicking beside the menu goes back to the game.
stage.addEventListener('click', (e) => { if (!e.target.closest('.panel')) act('resume'); });
artEl.addEventListener('click', () => act('resume'));
