'use strict';
// Fork: the items the quick menu over a game (overlay.js) and Big Picture's way out (exitSheet in
// tv.js) both have. Each menu draws them its own way and adds its own (Resume and Close game; Leave
// Big Picture mode and Quit), but what an item is, what it lists and what picking does live here
// once, so the two menus can't drift apart.
//
// An item: { id, label (English, for t()), icon (a name in QuickItems.icons: an SVG's insides, 24×24, stroked),
//   here(env): whether it belongs on this machine at all ({ os }),
//   read(): its state, read each time the menu opens so its list shows at once,
//   shown(st): whether it's on the menu with that state (null: not read yet, or it failed),
//   sub(st): the line under its label, head(st): the line beside its list's title,
//   options(st): its list, [{ id, label, icon?, current?, def? }], empty: said when that's empty,
//   hint: what A does in the list,
//   pick(o): does it, and gives the item's new state (or null to keep the old one),
//   doing(o) / done(o): what's said while and after (empty: nothing),
//   together: presses don't wait for each other, and the list isn't drawn again after one }.
(() => {
  const invoke = (c, a) => window.__TAURI__.core.invoke(c, a);
  const ICONS = {
    screens: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    tv: '<rect x="2" y="7" width="20" height="13" rx="2"/><path d="m8 3 4 4 4-4"/>',
    volUp: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 12h5M18.5 9.5v5"/>',
    volDown: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 12h5"/>',
    power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
    home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
  };

  // Screen mode, through control-pantallas (fork_screens.rs): the current group's modes.
  const curMode = (st) => ((st && st.modes) || []).find((m) => m.current);
  const screens = {
    id: 'screens',
    label: 'Screen mode',
    icon: 'screens',
    here: (env) => env.os === 'linux',
    read: () => invoke('screens_state'),
    shown: () => true,
    sub: (st) => (st ? (curMode(st) || {}).name || '' : t('Not available')),
    head: (st) => (st && st.group ? tf('Group {g}', { g: st.group.name }) : ''),
    // The id goes back to control-pantallas; the name is only shown.
    options: (st) => ((st && st.modes) || []).map((m) => ({ id: m.id, label: m.name, current: m.current, def: m.default })),
    empty: 'This group has no modes.',
    hint: 'Change to this mode',
    pick: (o) => invoke('screens_set', { mode: o.id }),
    doing: (o) => tf('Changing to {m}…', { m: o.label }),
    done: (o) => tf('Now in {m}.', { m: o.label }),
    already: (o) => tf('Already in {m}.', { m: o.label }),
  };

  // The TV, through control-tv (fork_tv.rs): its named actions. The everyday controls go first, by
  // the launcher's own words and icons; any other action the player set up follows by its name.
  const TV_FIRST = [['volumen-mas', 'Volume up', 'volUp'], ['volumen-menos', 'Volume down', 'volDown'], ['apagar', 'Turn off', 'power'], ['inicio', 'Home', 'home']];
  const tvActions = (st) => (st && st.tv && Array.isArray(st.actions) ? st.actions.filter((a) => a && a.id) : []);
  function tvOptions(st) {
    const acts = tvActions(st);
    const first = [];
    for (const [id, label, icon] of TV_FIRST) {
      if (acts.some((a) => a.id === id)) first.push({ id, label: t(label), icon });
    }
    const rest = acts.filter((a) => !TV_FIRST.some((f) => f[0] === a.id)).map((a) => ({ id: a.id, label: a.name || a.id }));
    return first.concat(rest);
  }
  // One action at a time, in the order pressed: three quick presses of Volume up are three steps up,
  // and none waits for the menu (control-tv takes most of a second for each).
  let tvQueue = Promise.resolve();
  function tvRun(o) {
    const run = tvQueue.then(() => invoke('tv_run', { id: o.id }));
    tvQueue = run.catch(() => {});
    return run.then(() => null);
  }
  const tv = {
    id: 'tv',
    label: 'TV',
    icon: 'tv',
    here: (env) => env.os === 'linux',
    read: () => invoke('tv_state'),
    shown: (st) => tvActions(st).length > 0,
    sub: (st) => (st && st.tv && st.tv.name) || '',
    head: (st) => (st && st.tv && st.tv.name) || '',
    options: tvOptions,
    empty: 'control-tv has no actions.',
    hint: 'Press',
    pick: tvRun,
    doing: () => '',
    done: () => '',
    together: true,
  };

  const ALL = [screens, tv];
  window.QuickItems = {
    icons: ICONS,
    // The shared items that belong on this machine, in the order the menus show them.
    here: (env) => ALL.filter((x) => x.here(env)),
  };
})();
