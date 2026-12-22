# Easy Setup for your own builds

> Fork feature (Levy4380/RecompLauncher, branch `custom`). Upstream RecompLauncher doesn't have it.

Play a Catalog game from your own checkout of its project (a fork, a branch, uncommitted changes)
and keep using Easy Setup for it. You don't have to publish a release. The game keeps its place in
your Library: name, art, play time, saves, and the copy of the game you picked for Easy Setup.

This guide covers:

1. [Using it in the launcher](#using-it-in-the-launcher)
2. [Making a repository work with it](#making-a-repository-work-with-it)
3. [A worked example: Uncharted](#a-worked-example-uncharted)
4. [How it works inside the launcher](#how-it-works-inside-the-launcher)
5. [Limits](#limits)

## Using it in the launcher

### Once: a Builds Folder (optional, recommended)

Set **Settings → Library → Builds Folder** to a folder such as `~/Games/Recomp Library/Builds`.

Each game's `{data}` folder then goes to `<Builds Folder>/<game id>`, instead of `recompdata` inside
the game's own folder. What Easy Setup builds stays out of your checkout, and out of the release's
files.

- A game that already has a real `recompdata` folder inside its own folder keeps it there. Its
  build isn't moved and isn't built again.
- A `recompdata` that is only a link (to the Builds Folder, say) doesn't count, so the game uses
  `<Builds Folder>/<id>`.
- **Use Each Game's Folder** turns it off again.

### Switching a game to your version

1. Install the game from the Catalog as usual, and set it up once if you like.
2. Open its page, go to the **Manage** tab, and press **Use Your Own Version…** under Updates.
3. Pick your checkout: the folder with the project's `recomplauncher.json`.

When you switch:

- The game reads `recomplauncher.json` from your folder from then on, so Easy Setup runs your
  `prepare` step and Play runs your `start`.
- It counts as not set up, so the next Play (or the Easy Setup window) builds it. The copy you
  picked before is offered again ("Used last time"), and add-ons such as an update folder are too.
- The catalog never updates it, and the launcher never updates, moves or deletes your folder.
- The release install is set aside exactly as it was: its folder, version, program, launch options
  and Proton setting.

The Manage tab then shows a **Your Own Version** row with three buttons:

| Button | What it does |
| --- | --- |
| **Change Folder…** | Point the game at another checkout. The set-aside release stays the same. |
| **Build Again** | Deletes the files your `prepare.done` lists, only the ones inside the game's folder or its `{data}`, and opens Easy Setup. Use it after changing code: your setup step builds from scratch even when the version it sees didn't change. |
| **Back to vX.Y.Z** | Brings the release install back as it was, with the play time you've had since. Your folder and the build in the Builds Folder stay. |

**Uninstall** on a game playing your version removes the release install, and its build in the
Builds Folder. Your checkout is never touched.

### A project that isn't in the Catalog

In the Library, **Add a local build** (no Developer tools needed any more) adds any folder with a
`recomplauncher.json` as a game of its own (`local-<name>`). Its Manage tab has **Build Again** too.

### Launch options to check

Launch options are yours, so switching keeps them. If you'd added options only to make the release
work, the `start` arguments from your own `recomplauncher.json` probably already pass them. Clear
them in **Launch Options**, or they're passed twice. The release keeps its own options for when you
go back.

## Making a repository work with it

Your repo's `recomplauncher.json` is the same file a release carries (see
[DEVELOPERS.md](DEVELOPERS.md)). For a build from sources, three things matter: a `prepare` step
that builds, a `start` that plays from what it built, and a `done` list.

```json
{
  "format": 1,
  "name": "My Recomp",
  "repo": "you/my-recomp",
  "start": {
    "program": ["play-linux.sh"],
    "args": ["--game", "{game}"]
  },
  "prepare": {
    "program": ["setup-linux.sh"],
    "args": ["--out", "{data}"],
    "label": "Build the game for Linux (several minutes the first time)",
    "done": ["{data}/bin/my-game", "{data}/build.id"]
  }
}
```

### The setup step (`prepare`)

- **Build into `{data}`, never into the checkout.** Take the output folder as an argument (`--out
  {data}`). The launcher also passes it as `RECOMPLAUNCHER_DATA`. With a Builds Folder set, this is
  `<Builds Folder>/<id>`. Keep everything there: the build tree, built dependencies, and the final
  programs (for example `{data}/build`, `{data}/deps`, `{data}/bin`).
- **List the finished files in `done`.** The launcher uses them to tell whether a build is
  complete, and **Build Again** deletes exactly these. Include a stamp file your script writes last,
  so a build cut short never looks finished.
- **Write the stamp last and delete it first.** Remove `{data}/build.id` before building and write
  it only after every program is in place.
- **Skip work that's already done.** Compare a key (the version or commit, plus a hash of the build
  script) with the stamp. If it matches and the programs are there, print `progress 1 Already built`
  and exit 0. Re-running setup then takes seconds. Build Again deletes the stamp, so it still forces
  a full build.
- **Report progress.** Lines like `progress 0.05 Building the game` move the setup screen's bar.
- **Check what the system is missing, all at once.** Print one `Missing: cmake, ninja, …` line and
  exit 1. The setup screen shows it, and the player installs everything in one go.
- **Paths may contain spaces.** The launcher's temporary folder (`TMPDIR`) sits on the game's
  drive, often under `Recomp Library`. Quote every path. Tools that break on spaces (for example
  GCC's LTO wrapper) need to be turned off or pointed elsewhere.
- **Bring dependencies the distribution may lack.** Use sources inside the repo or package (for
  example `third_party/...`). In a plain checkout, fall back to sources the project already fetched,
  and build them into `{data}/deps`. Put them first on the search path (`CMAKE_PREFIX_PATH`).

### The start step (`start`)

- **Play from `{data}`.** Your start script reads `RECOMPLAUNCHER_DATA` and runs the programs in
  `$RECOMPLAUNCHER_DATA/bin`. Fall back to the project's usual output folder when it isn't set, so
  the script still works outside the launcher.
- **Pass the player's copy with `{game}`** (or `{input:<id>}` for other inputs), not a fixed path.
- **Don't repeat arguments a setting adds.** If a setting with `"in": "args"` passes a choice (which
  game of a collection to start, say), leave that choice out of `start.args`.

### Packaging a release that works the same way (optional)

To publish the same flow as a release, ship a source package rather than a prebuilt game:
`git ls-files -co --exclude-standard` plus each submodule's files, plus a `VERSION` file and the
vendored dependency sources. The setup step then builds it on the player's PC, exactly as it does
from your checkout. A release asset named like a build (`…-linux-x86_64.tar.gz`) is picked
for Linux. Names with `source`, `sources` or `src` in them are skipped as not a build.

## A worked example: Uncharted

`~/Code/Games/Uncharted_Collection_PC` (fork Levy4380/Uncharted_Collection_PC) is set up this way:

| File | Role |
| --- | --- |
| `recomplauncher.json` | `prepare`: `setup-linux.sh --out {data}`, done = `{data}/bin/gow3-probe`, `{data}/build.id`. `start`: `ucndc-linux.sh --play --game {game} uc1`. |
| `setup-linux.sh` | Checks dependencies, compares the stamp (`VERSION` or git commit + `build.sh` hash), and builds fmt 11 and the Vulkan headers into `{data}/deps`. Then it runs `GOW3_BUILD_DIR={data}/build build.sh` with LTO off, and installs the programs into `{data}/bin`. |
| `build.sh` | Takes `GOW3_BUILD_DIR` instead of always writing to `out/`. |
| `ucndc-linux.sh` / `run.py` | Use `$RECOMPLAUNCHER_DATA/bin` (`GOW3_BIN_DIR`) when it has `gow3-probe`, else `out/`. |
| `packaging/linux/package_setup.sh` | Makes the source package for a release, with fmt and Vulkan headers vendored into `third_party/linux-deps`. |

Result on this PC:

- The game id is `uncharted-collection-pc`, and its path is the checkout.
- The build is in `~/Games/Recomp Library/Builds/uncharted-collection-pc/{bin,build,deps,build.id}`.
- The set-aside release is `Recomp Library/Runtimes/uncharted-collection-pc` (v0.3.9).
- First build: several minutes. Setup again with nothing changed: seconds ("Already built").

Two things the first try showed, both fixed in the repo rather than the launcher:

- In a checkout there's no `third_party/linux-deps`, so the build picked the system's fmt 10 and
  failed. `setup-linux.sh` now falls back to `out/deps/fmt-src` and `out/deps/vkh-src`.
- The manifest passes `uc1` both in `start.args` and through the "Game" setting. The game still started,
  but the one in `start.args` should go.

## How it works inside the launcher

Read this if you're changing the code.

- **The game record** (`library.rs`, `Installed`): your version is the same id with `local: true`,
  `tag: "own"`, `path` set to your folder, and the release install kept whole in `release`.
  - `adopt::own_version` builds that record.
  - `adopt::release_version` undoes it, carrying the play time over.
  - The commands are `use_own_version`, `use_release_version` and `build_again`.
- **Save copies and backups:** they follow the game when it switches (`saves::move_copies`), the
  same way Project association moves them.
- **Profile:** a local game reads its folder's `recomplauncher.json` first (`profile::find`), so
  nothing special is needed.
- **`{data}`:**
  - `profile::data_dir(install)` asks `library::noted_data_place`, a list of `(game folder, data
    folder)` pairs.
  - `Library::note_data_places` rebuilds that list each time the library is read or saved, from
    `settings.builds_dir` and each game's id (`library::data_place`).
  - Every user of `{data}` goes through that one function: setup, Play's `RECOMPLAUNCHER_DATA`,
    saves and backups.
- **The program and Proton:** on switching, the program is found the way a local build's is
  (`devtools::own_program`), and Proton is off.
- **Build Again:** deletes only the `prepare.done` files that are under the game's folder or its
  `{data}`, then clears `set_up` (and each sub-game's) so the setup runs again.
- **Tests:** `library::data_place_tests` and `adopt::own_version_tests`.

## Limits

- Only on the desktop Manage tab. Big Picture's Manage page doesn't show these buttons yet.
- Your version is never updated. Pull or rebuild your checkout yourself, then press **Build Again**.
- An older launcher (the upstream AppImage, say) doesn't know the Builds Folder or the set-aside
  release. Opened there, a game on your version builds into `<checkout>/recompdata` instead.
- Switching to your version keeps your launch options. Check them as described in
  [Launch options to check](#launch-options-to-check).
