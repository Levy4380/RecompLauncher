#!/usr/bin/env bash
# Fork dev loop, for a PC without Rust, WebKitGTK's dev files or sudo. Builds run in a container
# that stays up (rl-dev, image tools/dev/Dockerfile: Debian 13 like the host), as this user, with
# Rust in the rl-rustup / rl-cargo volumes; the launcher it builds runs right here on the desktop.
#
#   tools/dev.sh              build (debug, incremental, mold) and start the launcher from target/debug
#   tools/dev.sh check        cargo check: compile errors only, fastest
#   tools/dev.sh test [args]  cargo test
#   tools/dev.sh appimage [--install]
#                             release AppImage (slow: LTO); --install copies it to
#                             ~/Games/RecompLauncher.AppImage, the one it replaces kept as .bak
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
# Debug builds link with mold: the link is most of an incremental build's time.
dev_cargo() { run_in env RUSTFLAGS="-C linker=clang -C link-arg=-fuse-ld=mold" cargo "$@" --manifest-path src-tauri/Cargo.toml; }

cmd=${1:-run}
[[ $# -gt 0 ]] && shift
case $cmd in
    stop) docker rm -f "$name" >/dev/null 2>&1 || true; exit ;;
esac
container
case $cmd in
    run)
        dev_cargo build --locked
        if pgrep -f 'RecompLauncher.AppImage|/usr/bin/recomplauncher' >/dev/null; then
            echo "The installed RecompLauncher is open: close it, or this one only brings its window up." >&2
        fi
        exec "$root/src-tauri/target/debug/recomplauncher" "$@"
        ;;
    check) dev_cargo check --locked "$@" ;;
    test) dev_cargo test --locked "$@" ;;
    shell) docker exec -it "$name" bash ;;
    appimage)
        [[ -d $root/node_modules ]] || run_in npm ci --no-audit --no-fund
        run_in npm run build -- --bundles appimage -- --locked
        img=$(ls -t "$root"/src-tauri/target/release/bundle/appimage/*.AppImage | head -1)
        echo "Built $img"
        if [[ ${1:-} == --install ]]; then
            dest=~/Games/RecompLauncher.AppImage
            [[ -f $dest ]] && cp -f "$dest" "$dest.bak"
            install -m 755 "$img" "$dest"
            echo "Installed at $dest"
        fi
        ;;
    *) sed -n '2,17p' "$0" >&2; exit 2 ;;
esac
