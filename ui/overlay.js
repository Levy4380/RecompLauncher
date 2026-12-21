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
// Fork: the row is drawn from the shared items (quick-items.js), with this menu's own around them.
const OWN_FIRST = [{ id: 'resume', label: 'Resume', svg: '<svg width="52" height="52" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.8v14.4a.8.8 0 0 0 1.2.7l11.5-7.2a.8.8 0 0 0 0-1.4L8.2 4.1A.8.8 0 0 0 7 4.8z" fill="currentColor"/></svg>' }];
const OWN_LAST = [{ id: 'close', label: 'Close game', danger: true, svg: '<svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' }];
const CARET = '<svg class="caret" width="28" height="14" viewBox="0 0 28 14" aria-hidden="true"><path d="M2 2l12 10L26 2" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const icon = (name, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${QuickItems.icons[name] || ''}</svg>`;
// The shared items on this machine (known once the launcher said which system it's on), each one's
// last state (undefined: never read; null: it failed, with why in errs), and the one whose list is open.
let shared = [];
const states = {};
const errs = {};
let opened = null;
let items = [];
// Fork: which row the controller moves through: the menu, or the open item's list below it.
let list = items;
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

function mark() { list.forEach((b, i) => b.classList.toggle('f', i === at)); if (list[at]) list[at].focus({ preventScroll: true }); follow(list[at]); if (opened) edges(subNav); }
// Fork: a list wider than the screen (the TV's actions) slides sideways to keep the focused one in
// sight. At once: WebKitGTK drops a smooth scroll when the focused tile starts growing.
function follow(b) {
  const row = b && b.parentElement;
  if (!row || row.scrollWidth <= row.clientWidth) return;
  const left = b.offsetLeft - row.offsetLeft;
  if (left < row.scrollLeft + 24) row.scrollLeft = Math.max(0, left - 24);
  else if (left + b.offsetWidth > row.scrollLeft + row.clientWidth - 24) row.scrollLeft = left + b.offsetWidth - row.clientWidth + 24;
  edges(row);
}
// The ends fade while there are more buttons that way.
function edges(row) {
  row.classList.toggle('more-l', row.scrollLeft > 2);
  row.classList.toggle('more-r', row.scrollLeft + row.clientWidth < row.scrollWidth - 2);
}
function mins(s) { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? tf('{h} h {m} min', { h, m }) : tf('{m} min', { m: Math.max(1, m) }); }
// The player's language and clock, from the launcher's settings: read each time the menu opens, in case they changed.
async function lang() {
  try { const st = await invoke('get_state'); if (!shared.length && st.os) shared = QuickItems.here({ os: st.os }); const ui = (st.settings || {}).ui || {}; setClock(ui.clock); const l = ui.lang; const want = l && l !== 'auto' ? l : systemLang(); if (want !== curLang() || !lang.done) { await loadLang(want); tDom(); lang.done = true; } } catch (e) { /* stays in English */ }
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
  if ((n === 'b' || n === 'up') && opened) return closeSub();
  if (n === 'b' || n === 'menu' || n === 'view') return act('resume');
  // A list that couldn't be read is empty: only leaving it does anything.
  if (!list.length) return;
  if (n === 'left') at = (at + list.length - 1) % list.length;
  else if (n === 'right') at = (at + 1) % list.length;
  else if (n === 'a' && opened) return pickOpt(list[at]);
  else if (n === 'a') return choose(items[at].dataset.a);
  else return;
  mark();
}
const sharedOf = (id) => shared.find((x) => x.id === id);
function choose(id) {
  const x = sharedOf(id);
  if (x) return openSub(x);
  act(id);
}

// Fork: the main row. A shared item shows only while its state says it belongs (the TV with no
// actions doesn't), so the row is drawn again when a state comes in, keeping the focused item.
function span(cls, text) { const s = document.createElement('span'); s.className = cls; if (text) s.textContent = text; return s; }
function tile(def, sub, hasList) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tile' + (def.danger ? ' danger' : '');
  b.dataset.a = def.id;
  b.innerHTML = def.svg || icon(def.icon, 52);
  b.append(span('grow'), span('label', t(def.label)));
  if (hasList) b.append(span('sub', sub));
  if (hasList) b.insertAdjacentHTML('beforeend', CARET);
  b.addEventListener('mouseenter', () => { if (!opened) { at = items.indexOf(b); mark(); } });
  b.addEventListener('click', () => { if (opened && opened.id === def.id) return closeSub(); if (opened) closeSub(); choose(def.id); });
  return b;
}
function drawRow() {
  const keep = (items[at] || {}).dataset?.a;
  const here = shared.filter((x) => x.shown(states[x.id] ?? null));
  items = [...OWN_FIRST.map((d) => tile(d)), ...here.map((x) => tile(x, x.sub(states[x.id] ?? null), true)), ...OWN_LAST.map((d) => tile(d))];
  mainNav.replaceChildren(...items);
  if (opened) mainNav.querySelector(`[data-a="${opened.id}"]`)?.classList.add('opened');
  if (opened) return;
  list = items;
  at = Math.max(0, items.findIndex((b) => b.dataset.a === keep));
  mark();
}
// Every shared item is read each time the menu opens, so its list shows at once when picked.
function readAll() {
  for (const x of shared) {
    x.read().then((st) => { states[x.id] = st; delete errs[x.id]; }, (e) => { states[x.id] = null; errs[x.id] = String(e); }).then(() => {
      if (!shownNow) return;
      drawRow();
      if (opened === x && !busy) drawSub(x, { keep: true });
    });
  }
}

// Fork: the open item's list, below the row: Screen mode's modes, the TV's controls.
const subNav = document.getElementById('subl-items');
const subMsg = document.getElementById('subl-msg');
function say(text, bad) { subMsg.textContent = text || ''; subMsg.classList.toggle('bad', !!bad); }
function drawSub(x, { keep } = {}) {
  const st = states[x.id] ?? null;
  const was = keep ? (list[at] || {}).dataset?.o : '';
  document.getElementById('subl-title').textContent = t(x.label);
  document.getElementById('subl-group').textContent = x.head(st);
  document.getElementById('subl-hint').textContent = t(x.hint);
  const opts = x.options(st);
  subNav.replaceChildren();
  for (const o of opts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    // The id goes back to the tool; the label is only shown.
    b.dataset.o = o.id;
    b.opt = o;
    b.classList.toggle('on', !!o.current);
    if (o.icon) b.innerHTML = icon(o.icon, 40);
    if (o.def) b.append(span('badge', t('Default')));
    b.append(span('grow'), span('label', o.label));
    if (o.current) b.append(span('now', t('Current')));
    b.addEventListener('mouseenter', () => { if (opened) { at = list.indexOf(b); mark(); } });
    b.addEventListener('click', () => pickOpt(b));
    subNav.append(b);
  }
  list = [...subNav.querySelectorAll('button')];
  const kept = list.findIndex((b) => b.dataset.o === was);
  at = kept >= 0 ? kept : Math.max(0, opts.findIndex((o) => o.current));
  if (states[x.id] === null) say(errs[x.id], true);
  else if (!opts.length) say(t(x.empty));
  mark();
}
async function openSub(x) {
  opened = x;
  stage.classList.add('subl-open');
  mainNav.querySelector(`[data-a="${x.id}"]`)?.classList.add('opened');
  say('');
  // Read when the menu opened: shown at once. Not there yet (or it failed): read now.
  if (states[x.id]) return drawSub(x);
  list = [];
  subNav.replaceChildren();
  say(t('Reading…'));
  busy = true;
  try { states[x.id] = await x.read(); delete errs[x.id]; } catch (e) { states[x.id] = null; errs[x.id] = String(e); }
  busy = false;
  if (opened !== x) return;
  say('');
  drawSub(x);
}
function closeSub() {
  const was = opened;
  opened = null;
  stage.classList.remove('subl-open');
  mainNav.querySelectorAll('.opened').forEach((b) => b.classList.remove('opened'));
  subNav.querySelectorAll('.f').forEach((b) => b.classList.remove('f'));
  list = items;
  at = Math.max(0, items.findIndex((b) => b.dataset.a === (was && was.id)));
  say('');
  mark();
}
async function pickOpt(b) {
  const x = opened;
  if (!b || !x || busy) return;
  const o = b.opt;
  if (o.current && x.already) return say(x.already(o));
  // The TV's controls don't wait: each press goes in line and the menu stays free for the next one.
  if (x.together) {
    b.classList.remove('hit');
    void b.offsetWidth;
    b.classList.add('hit');
    say(x.doing(o));
    x.pick(o).then(() => { if (opened === x) say(x.done(o)); }, (e) => { if (opened === x) say(String(e), true); });
    return;
  }
  busy = true;
  b.classList.add('busy');
  say(x.doing(o));
  try {
    const st = await x.pick(o);
    if (st) states[x.id] = st;
    drawSub(x, { keep: true });
    drawRow();
    say(x.done(o));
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
  if (opened) closeSub();
  at = 0;
  drawRow();
  fit();
  readAll();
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
