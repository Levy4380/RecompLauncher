# Fork dev image: Debian 13 like the host, so a build made here runs on the host's own WebKitGTK.
# Rust is not in the image: it lives in the rl-rustup / rl-cargo volumes (tools/dev.sh).
FROM debian:trixie
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
        curl ca-certificates file xz-utils build-essential pkg-config git \
        libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev \
        libudev-dev libssl-dev patchelf gstreamer1.0-plugins-base gstreamer1.0-plugins-good \
        nodejs npm mold clang cmake \
    && rm -rf /var/lib/apt/lists/*
ENV PATH=/root/.cargo/bin:$PATH
