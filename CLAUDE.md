@AGENTS.md

# This checkout is a personal fork

- Fork: `origin` = Levy4380/RecompLauncher, work on branch `custom`. `upstream` = elripalda/RecompLauncher;
  bring its changes in by hand (`git fetch upstream && git rebase upstream/main`), never by the
  launcher's own update.
- The fork build never updates itself (`FORK_BUILD` in `src-tauri/src/lib.rs`). Keep that patch.
- The installed launcher is `~/Games/RecompLauncher.AppImage` (the one before it: `.AppImage.bak`).

# Developing: don't rebuild, use the live session

The host has no Rust, no WebKitGTK dev files and no sudo. Everything builds in Docker through
`tools/dev.sh` (container `rl-dev`, image `recomplauncher-dev` from `tools/dev/Dockerfile`: Debian 13
like the host; Rust in the `rl-rustup` / `rl-cargo` volumes). Never install Rust on the host, never
`cargo` or `npm run build` outside the container, and never build an AppImage just to try a change.

1. First see whether a dev session is already up:
   `pgrep -f target/debug/recomplauncher` (the launcher) and `pgrep -f ui-server.py` (the UI server).
2. If it's up, do NOT restart or rebuild anything:
   - a saved file under `ui/` shows in the window by itself (a `.css` swaps in place; any other file
     reloads the page);
   - a saved Rust file (`src-tauri/src`, `Cargo.toml`, `build.rs`, `tauri.conf.json`, `capabilities/`)
     is built again in the background (~11-15 s) and the launcher restarts; a failed build keeps the
     running one and prints the error in the session's terminal.
3. If it isn't up: the user starts it in their terminal with `tools/dev.sh` (it builds the debug
   launcher, starts the UI server on 127.0.0.1:1430 and opens the window). The installed launcher
   has to be closed first: both share one data folder, so a second copy only brings the first up.
   Starting it yourself (in the background) is fine when the user asks you to drive it.

Other commands, all in the container:

| Command | For |
| --- | --- |
| `tools/dev.sh check` | compile errors only, fastest |
| `tools/dev.sh test [filter]` | `cargo test` (the same build settings as the session, so no rebuild) |
| `tools/dev.sh shell` | a shell in the container |
| `tools/dev.sh appimage --install` | release AppImage, light (no LTO, incremental: about a minute after a change), installed at `~/Games/RecompLauncher.AppImage`; `--full` builds it as upstream does (LTO, minutes). Only once a change is done and the user wants it installed |
| `tools/dev.sh stop` | removes the container (the next run starts it again; the volumes keep Rust and the crates) |

# Looking at the window yourself: test control

The dev session starts the launcher with test control on (docs/TEST-CONTROL.md): an MCP server at
`http://127.0.0.1:47811/mcp`, token in `src-tauri/target/.dev-test-token`. Call it with curl, JSON-RPC:

```sh
tok=$(<src-tauri/target/.dev-test-token)
curl -s http://127.0.0.1:47811/mcp -H "Authorization: Bearer $tok" -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"ui_eval","arguments":{"code":"return document.title"}}}'
```

- `ui_eval` (`code` with a `return`), `ui_snapshot`, `ui_key` (`key`: ArrowDown…), `controller_press`
  (`button`: a, b, x, y, up, down, left, right, lb, rb…), `read_logs` (`log`: launcher, game or
  console), `launcher_status`. `tools/list` gives every tool and its arguments.
- `screenshot` works on Windows only: on Linux measure the page with `ui_eval` instead
  (`getBoundingClientRect`, `getComputedStyle`).
- In Big Picture `ui_navigate` is refused: change sections with `controller_press` `lb` / `rb`.
- The user may be using the window at the same time: say before you press anything, and don't take
  them to another page without a reason.
- `ui_eval` can't see the page's script variables (`TV`, `S`): read the DOM.

# Big Picture code

`ui/tv.js` and `ui/tv.css`. Fork changes there are marked with a `Fork:` comment. Home is the
fork's own page (`pageHome()` with `homeHead()`): the focused installed game on top, every installed
game below as a wide card in one sliding row. With nothing installed, upstream's Home shows
(`pageHomeRows()`). The design is worked out first on the canvas
https://claude.ai/artifact/NVTC6EzEoQNzKTx9wC9REP, then built here.

# Editing tools/dev.sh

Bash reads a running script from disk as it goes, and the dev session (and a build) run `dev.sh`
for a long time. Never edit it in place while one runs: write the new one beside it and `mv` it over,
so the running ones keep the old file.
