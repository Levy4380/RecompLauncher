#!/usr/bin/env bash
# Fork dev loop, for a PC without Rust, WebKitGTK's dev files or sudo. Builds run in a container
# that stays up (rl-dev, image tools/dev/Dockerfile: Debian 13 like the host), as this user, with
# Rust in the rl-rustup / rl-cargo volumes; the launcher it builds runs right here on the desktop.
#
#   tools/dev.sh              build (debug, incremental, mold) and start the launcher from target/debug;
#                             its window loads ui/ from tools/dev/ui-server.py, so saving a file under
#                             ui/ reloads it (a .css swaps in place) with no build; saving a Rust file
#                             builds again and restarts the launcher. Close its window to stop.
#   tools/dev.sh check        cargo check: compile errors only, fastest
#   tools/dev.sh test [args]  cargo test
#   tools/dev.sh appimage [--install] [--full]
#                             release AppImage; --install copies it to ~/Games/RecompLauncher.AppImage,
#                             the one it replaces kept as .bak. Built light by default (no LTO, 16
#                             codegen units, incremental, mold): a bit bigger and slower, but about a
#                             minute after a change instead of several. --full builds it as upstream
#                             does (Cargo.toml's release profile). The two share target/release, so
#                             switching between them builds every crate again.
#   tools/dev.sh shell        a shell in the container
#   tools/dev.sh stop         stop and remove the container
#
# The debug launcher uses the same data folder as the installed one: close that one first, or the
# second start only brings the first one's window up.
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
name=rl-dev
image=recomplauncher-dev

container() {
    if ! docker image inspect "$image" >/dev/null 2>&1; then
        docker build -t "$image" "$root/tools/dev"
    fi
    if [[ $(docker inspect -f '{{.State.Running}}' "$name" 2>/dev/null) != true ]]; then
        docker rm -f "$name" >/dev/null 2>&1 || true
        docker run -d --name "$name" --user "$(id -u):$(id -g)" \
            -v "$root":/src -w /src \
            -v rl-rustup:/rustup -v rl-cargo:/cargo \
            -e RUSTUP_HOME=/rustup -e CARGO_HOME=/cargo -e HOME=/tmp -e PATH=/cargo/bin:/usr/local/bin:/usr/bin:/bin \
            -e APPIMAGE_EXTRACT_AND_RUN=1 \
            "$image" sleep infinity >/dev/null
        run_in sh -c 'command -v cargo >/dev/null || curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal --no-modify-path; rustup default stable >/dev/null'
    fi
}
run_in() { docker exec -i "$name" "$@"; }
# Debug builds link with mold: the link is most of an incremental build's time. They load the window
# from the UI server (devUrl), not from files built into the program. check and test get the same
# settings, so switching between them doesn't build the launcher again.
ui_port=1430
dev_cargo() {
    run_in env RUSTFLAGS="-C linker=clang -C link-arg=-fuse-ld=mold" \
        TAURI_CONFIG="{\"build\":{\"devUrl\":\"http://127.0.0.1:$ui_port\"}}" \
        cargo "$@" --manifest-path src-tauri/Cargo.toml
}

cmd=${1:-run}
[[ $# -gt 0 ]] && shift
case $cmd in
    stop) docker rm -f "$name" >/dev/null 2>&1 || true; exit ;;
esac
container
case $cmd in
    run)
        # Live: ui/ reloads in the window by itself (ui-server.py); a saved change to the Rust side
        # builds again in the background and restarts the launcher once it compiles. A build that
        # fails keeps the running launcher and waits for the next save. Closing the window ends it.
        watched=("$root/src-tauri/src" "$root/src-tauri/Cargo.toml" "$root/src-tauri/build.rs" "$root/src-tauri/tauri.conf.json" "$root/src-tauri/capabilities")
        mark="$root/src-tauri/target/.dev-watch"
        mkdir -p "$(dirname "$mark")"
        touch "$mark"
        dev_cargo build --locked
        if pgrep -f 'RecompLauncher.AppImage|/usr/bin/recomplauncher' >/dev/null; then
            echo "The installed RecompLauncher is open: close it, or this one only brings its window up." >&2
        fi
        python3 "$root/tools/dev/ui-server.py" "$root/ui" "$ui_port" &
        server=$!
        app=
        trap 'kill $server $app 2>/dev/null' EXIT
        for _ in $(seq 50); do
            (exec 3<>/dev/tcp/127.0.0.1/$ui_port) 2>/dev/null && break
            kill -0 $server 2>/dev/null || { echo "The UI server didn't start (port $ui_port in use?)." >&2; exit 1; }
            sleep 0.1
        done
        # Test control (docs/TEST-CONTROL.md) on, so an agent can look at the window and read its
        # errors: MCP at http://127.0.0.1:47811/mcp, token in src-tauri/target/.dev-test-token.
        token_file="$root/src-tauri/target/.dev-test-token"
        [[ -s $token_file ]] || (umask 077; head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$token_file")
        export RECOMPLAUNCHER_TEST_CONTROL=$(<"$token_file")
        changed() { [[ -n $(find "${watched[@]}" -newer "$mark" -type f -print -quit 2>/dev/null) ]]; }
        while :; do
            "$root/src-tauri/target/debug/recomplauncher" "$@" &
            app=$!
            echo "== Launcher running (pid $app). ui/: live. Rust: rebuilds on save. Close the window to stop."
            while :; do
                kill -0 $app 2>/dev/null || exit 0
                sleep 0.5
                changed || continue
                touch "$mark"
                echo "== Rust changed: building..."
                if dev_cargo build --locked; then
                    break
                fi
                echo "== Build failed: the launcher keeps running. Save again to retry." >&2
            done
            kill $app 2>/dev/null
            wait $app 2>/dev/null || true
        done
        ;;
    check) dev_cargo check --locked "$@" ;;
    test) dev_cargo test --locked "$@" ;;
    shell) docker exec -it "$name" bash ;;
    appimage)
        [[ -d $root/node_modules ]] || run_in npm ci --no-audit --no-fund
        full=false install=false
        for a in "$@"; do
            case $a in
                --full) full=true ;;
                --install) install=true ;;
                *) echo "appimage: unknown option $a" >&2; exit 2 ;;
            esac
        done
        # The light build overrides the release profile through Cargo's variables, so Cargo.toml
        # stays as upstream has it.
        if $full; then
            run_in npm run build -- --bundles appimage -- --locked
        else
            run_in env RUSTFLAGS="-C linker=clang -C link-arg=-fuse-ld=mold" \
                CARGO_PROFILE_RELEASE_LTO=false CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16 \
                CARGO_PROFILE_RELEASE_INCREMENTAL=true \
                npm run build -- --bundles appimage -- --locked
        fi
        img=$(ls -t "$root"/src-tauri/target/release/bundle/appimage/*.AppImage | head -1)
        echo "Built $img"
        if $install; then
            dest=~/Games/RecompLauncher.AppImage
            [[ -f $dest ]] && cp -f "$dest" "$dest.bak"
            install -m 755 "$img" "$dest"
            echo "Installed at $dest"
        fi
        ;;
    *) sed -n '2,17p' "$0" >&2; exit 2 ;;
esac
