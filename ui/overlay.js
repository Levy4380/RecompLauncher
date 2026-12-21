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
// Fork: Resume and Close game only. The screens and the TV are the joystick module's (its own menu,
// on Guide held), so the launcher never touches them.
const ITEMS = [
  { id: 'resume', label: 'Resume', svg: '<svg width="52" height="52" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.8v14.4a.8.8 0 0 0 1.2.7l11.5-7.2a.8.8 0 0 0 0-1.4L8.2 4.1A.8.8 0 0 0 7 4.8z" fill="currentColor"/></svg>' },
  { id: 'close', label: 'Close game', danger: true, svg: '<svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' },
];
let items = [];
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

function mark() { items.forEach((b, i) => b.classList.toggle('f', i === at)); if (items[at]) items[at].focus({ preventScroll: true }); }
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
  if (n === 'b' || n === 'menu' || n === 'view') return act('resume');
  if (n === 'left') at = (at + items.length - 1) % items.length;
  else if (n === 'right') at = (at + 1) % items.length;
  else if (n === 'a') return act(items[at].dataset.a);
  else return;
  mark();
}
function span(cls, text) { const s = document.createElement('span'); s.className = cls; if (text) s.textContent = text; return s; }
function tile(def) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tile' + (def.danger ? ' danger' : '');
  b.dataset.a = def.id;
  b.innerHTML = def.svg;
  b.append(span('grow'), span('label', t(def.label)));
  b.addEventListener('mouseenter', () => { at = items.indexOf(b); mark(); });
  b.addEventListener('click', () => act(def.id));
  return b;
}
function drawRow() {
  items = ITEMS.map(tile);
  mainNav.replaceChildren(...items);
  mark();
}

async function open(p) {
  shownNow = true;
  await lang();
  document.getElementById('name').textContent = p.name;
  document.getElementById('sub').textContent = tf('Playing for {time} · {total} total', { time: mins(p.session), total: mins(p.played + p.session) });
  document.getElementById('clock').textContent = new Date().toLocaleTimeString(curLocale(), timeOpts({ hour: 'numeric', minute: '2-digit' }));
  at = 0;
  drawRow();
  fit();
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
// Clicking away from the buttons goes back to the game.
stage.addEventListener('click', (e) => { if (!e.target.closest('.dock')) act('resume'); });
artEl.addEventListener('click', () => act('resume'));
