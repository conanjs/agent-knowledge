#!/usr/bin/env bash
# Runs inside a throwaway rust:1.100.1 container that has the host's Docker socket mounted (see cross_linux.sh).
# Installs the Debian Docker CLI and cross 0.2.5, then tries cross build for aarch64 two ways:
# A) CROSS_CONTAINER_IN_CONTAINER=true with the project in the container's own filesystem (cross 0.2.5 README,
#    "Docker in Docker"); B) the project, CARGO_HOME and RUSTUP_HOME under /var/lib/rlab-cross (a folder on the Docker VM disk; its /tmp is a noexec tmpfs), which the outer
#    container mounts from the Docker VM at the same path, so the paths cross passes to `docker run -v` exist there.
set -u
TIMEFORMAT="wall time: %Rs"
B=/var/lib/rlab-cross
echo "== outer container"; grep PRETTY /etc/os-release; rustc -V
echo "== apt-get install docker-cli"
apt-get update -qq >/dev/null 2>&1
apt-get install -y -qq docker-cli >/dev/null 2>&1 || apt-get install -y -qq docker.io >/dev/null 2>&1
dpkg-query -W -f '${Package} ${Version}\n' 'docker*' 2>/dev/null | grep -v '^docker.* $'
docker version --format 'docker client {{.Client.Version}}, server {{.Server.Version}}'
echo "== cargo install --locked cross (last 2 lines)"
time cargo install --locked cross 2>&1 | tail -2
cross --version 2>&1 | head -1
copy_lab() { mkdir -p "$1"; cp -r /lab-ro/Cargo.toml /lab-ro/Cargo.lock /lab-ro/deploy-lab /lab-ro/testing-lab /lab-ro/tls-lab /lab-ro/containers-lab "$1"/; }
filter() { grep -vE '^ +(Compiling|Downloaded|Downloading)' | sed -E 's/BuildID\[sha1\]=[0-9a-f]+/BuildID[sha1]=.../'; }

echo; echo "== A: CROSS_CONTAINER_IN_CONTAINER=true, project at /work in the outer container's filesystem"
copy_lab /work; cd /work
docker inspect --format 'outer container GraphDriver: {{json .GraphDriver}}' "$HOSTNAME"
time CROSS_CONTAINER_IN_CONTAINER=true cross build --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | filter | tail -12
echo "exit=${PIPESTATUS[0]}"

echo; echo "== B: same paths on both sides: project, CARGO_HOME and RUSTUP_HOME under $B (mounted from the Docker VM at $B)"
rm -rf "$B"/*; cp -a /usr/local/rustup "$B/rustup"; cp -a /usr/local/cargo "$B/cargo"
export RUSTUP_HOME="$B/rustup" CARGO_HOME="$B/cargo" PATH="$B/cargo/bin:$PATH"
copy_lab "$B/lab"; cd "$B/lab"
echo "-- cross build -v (the + lines: commands cross runs)"
time cross build -v --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | filter | grep -E '^\+ |Finished|^error|^warning: ' | cut -c1-2500
echo "exit=${PIPESTATUS[0]}"
f=target/aarch64-unknown-linux-gnu/release/deploy-lab
echo "-- file"; file -b "$f" | filter; echo "bytes: $(stat -c %s "$f")"
echo "-- rustup target list --installed (cross added the target to the mounted toolchain)"; rustup target list --installed
echo "-- cross run"; time cross run --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | filter; echo "exit=${PIPESTATUS[0]}"
echo "-- cross test"; time cross test --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | filter; echo "exit=${PIPESTATUS[0]}"
echo "-- containers left running: $(docker ps -q --filter ancestor=ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5 | wc -l)"
cd /; rm -rf "$B"/*  # the empty folder itself is removed by cross_linux.sh
