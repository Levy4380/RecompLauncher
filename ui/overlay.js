'use strict';
// The quick menu over a running game. The core shows this window (Ctrl+F12, or the controller's
// Guide button), sends `overlay-open` with the game, and `pad` for the controller.
const T = window.__TAURI__;
const invoke = (c, a) => T.core.invoke(c, a);
const stage = document.getElementById('stage');
const artEl = document.getElementById('art');
const bgEl = document.getElementById('bg');
const headEl = document.getElementById('head');
const logoEl = document.getElementById('logo');
const mainNav = document.getElementById('main-items');
const items = [...mainNav.querySelectorAll('button')];
// Fork: which row the controller moves through: the menu, or the screen modes below it.
let list = items;
let inModes = false;
let busy = false;
let at = 0;
// Whether the menu is up: set as it opens, before its fade-in starts.
let shownNow = false;

// Fork: 1080 tall, scaled to the screen; as wide as the screen's shape, so the row and the logo keep
// to its edges on a wide screen too.
function fit() {
  const k = innerHeight / 1080;
  stage.style.width = `${Math.round(innerWidth / k)}px`;
  stage.style.transform = `scale(${k})`;
}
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
  shownNow = false;
  stage.classList.remove('in');
  artEl.classList.remove('in');
  invoke('overlay_action', { action: a });
}
function press(n) {
  if (busy) return;
  if (n === 'b' && inModes) return closeModes();
  if (n === 'up' && inModes) return closeModes();
  if (n === 'b' || n === 'menu' || n === 'view') return act('resume');
  // A list that couldn't be read is empty: only leaving it does anything.
  if (!list.length) return;
  if (n === 'left') at = (at + list.length - 1) % list.length;
  else if (n === 'right') at = (at + 1) % list.length;
  else if (n === 'a' && inModes) return pickMode(list[at]);
  else if (n === 'a') return choose(items[at].dataset.a);
  else return;
  mark();
}
function choose(a) {
  if (a === 'screens') return openModes();
  act(a);
}

// Fork: screen modes, through control-pantallas (fork_screens.rs). Read each time the menu opens, so
// the row shows at once when picked; picking a mode changes to it and reads the list again.
const modeNav = document.getElementById('mode-items');
const modesMsg = document.getElementById('modes-msg');
const scrTag = document.getElementById('scrmode');
let modes = null;
function say(text, bad) { modesMsg.textContent = text || ''; modesMsg.classList.toggle('bad', !!bad); }
function span(cls, text) { const s = document.createElement('span'); s.className = cls; if (text) s.textContent = text; return s; }
function drawModes(s) {
  modes = s;
  document.getElementById('modes-group').textContent = s.group ? tf('Group {g}', { g: s.group.name }) : '';
  modeNav.replaceChildren();
  for (const m of s.modes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    // Fork: the id goes back to control-pantallas; the name is only shown.
    b.dataset.mode = m.id;
    b.dataset.name = m.name;
    b.classList.toggle('on', m.current);
    if (m.default) b.append(span('badge', t('Default')));
    b.append(span('grow'), span('label', m.name));
    if (m.current) b.append(span('now', t('Current')));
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
  try { const s = await invoke('screens_state'); drawModes(s); return s; } catch (e) { modes = null; say(String(e), true); return null; }
}
async function openModes() {
  inModes = true;
  stage.classList.add('modes-open');
  say('');
  // Read when the menu opened: shown at once. Not there yet (or it failed): read now.
  if (modes) {
    drawModes(modes);
    if (!modes.modes.length) say(t('This group has no modes.'));
    mark();
    return;
  }
  list = [];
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
  stage.classList.remove('modes-open');
  modeNav.querySelectorAll('.f').forEach((b) => b.classList.remove('f'));
  list = items;
  at = items.findIndex((b) => b.dataset.a === 'screens');
  say('');
  mark();
}
async function pickMode(b) {
  if (!b || busy) return;
  const name = b.dataset.name;
  if (b.classList.contains('on')) return say(tf('Already in {m}.', { m: name }));
  busy = true;
  b.classList.add('busy');
  say(tf('Changing to {m}…', { m: name }));
  try {
    const s = await invoke('screens_set', { mode: b.dataset.mode });
    drawModes(s);
    say(tf('Now in {m}.', { m: name }));
  } catch (e) {
    b.classList.remove('busy');
    say(String(e), true);
  }
  busy = false;
  mark();
}

async function open(p) {
  shownNow = true;
  await lang();
  document.getElementById('name').textContent = p.name;
  document.getElementById('sub').textContent = tf('Playing for {time} · {total} total', { time: mins(p.session), total: mins(p.played + p.session) });
  document.getElementById('clock').textContent = new Date().toLocaleTimeString(curLocale(), timeOpts({ hour: 'numeric', minute: '2-digit' }));
  if (inModes) closeModes();
  at = 0;
  mark();
  fit();
  readModes();
  requestAnimationFrame(() => stage.classList.add('in'));
  showArt(p.id);
}
// Fork: the game's background and logo. The core fetches them when the game starts and keeps them,
// so they're normally here at once; the menu itself never waits on them.
let artFor = '';
async function showArt(id) {
  artFor = id;
  let a = null;
  try { a = await invoke('overlay_art', { id }); } catch (e) { /* the menu works without it */ }
  if (artFor !== id || !shownNow) return;
  bgEl.style.backgroundImage = a && a.hero ? `url("${a.hero}")` : '';
  headEl.classList.toggle('has-logo', !!(a && a.logo));
  if (a && a.logo) logoEl.src = a.logo; else logoEl.removeAttribute('src');
  requestAnimationFrame(() => artEl.classList.add('in'));
}
T.event.listen('overlay-open', ({ payload: p }) => open(p));
// The window is made the first time it's opened, so this page can start loading after the event
// was sent: ask the core what to show.
invoke('overlay_state').then((p) => { if (p) open(p); }).catch(() => {});
// Controller presses meant for this menu only, and only while it's showing: the launcher's own
// window gets presses too, and a hidden menu must never act on them (a press of A in Big Picture
// mode would otherwise pick "Close game" here).
const ownWin = T.webviewWindow && T.webviewWindow.getCurrentWebviewWindow && T.webviewWindow.getCurrentWebviewWindow();
const ownListen = ownWin && typeof ownWin.listen === 'function' ? ownWin.listen.bind(ownWin) : T.event.listen;
ownListen('pad', ({ payload }) => { if (stage.classList.contains('in')) press(typeof payload === 'string' ? payload : payload.b); });
document.addEventListener('keydown', (e) => {
  const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'a', ' ': 'a', Escape: 'b' }[e.key];
  if (m) { e.preventDefault(); press(m); }
});
items.forEach((b, i) => {
  b.addEventListener('mouseenter', () => { if (!inModes) { at = i; mark(); } });
  b.addEventListener('click', () => { if (inModes && b.dataset.a === 'screens') return closeModes(); if (inModes) closeModes(); choose(b.dataset.a); });
});
// Clicking away from the buttons goes back to the game.
stage.addEventListener('click', (e) => { if (!e.target.closest('.dock')) act('resume'); });
artEl.addEventListener('click', () => act('resume'));
