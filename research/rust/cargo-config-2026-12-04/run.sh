#!/usr/bin/env bash
# Cargo configuration, build cache, vendoring and cross-compilation checks.
# Usage (Git Bash on Windows, from this folder): bash run.sh
# Works on copies in build/ (git-ignored), uses a private CARGO_HOME in build/cargo-home,
# and keeps Cargo offline throughout: nothing is downloaded.
set -u
cd "$(dirname "$0")"
LAB=$PWD
rm -rf build out && mkdir -p build out
export CARGO_HOME=$LAB/build/cargo-home
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS CARGO_BUILD_RUSTFLAGS CARGO_TARGET_DIR CARGO_BUILD_TARGET_DIR CARGO_BUILD_TARGET LAB_GREETING
mkdir -p "$CARGO_HOME" && cp fixtures/cargo-home/config.toml "$CARGO_HOME/config.toml"

# run LOG CMD...: append "$ CMD", its output and its exit code to out/LOG.
run() {
  local log="$LAB/out/$1"; shift
  echo "\$ $*   [cwd: ${PWD#$LAB/}]" >> "$log"
  "$@" >> "$log" 2>&1
  echo "[exit code: $?]" >> "$log"
}
tdir() { cargo metadata --format-version 1 --no-deps --offline "$@" | grep -o '"target_directory":"[^"]*"'; }

{ rustc -vV; cargo -V; echo "CARGO_HOME=$CARGO_HOME"; echo "CARGO_NET_OFFLINE=$CARGO_NET_OFFLINE"; } > out/versions.txt 2>&1

# 1. Precedence of one key (build.target-dir) across levels, read back with cargo metadata.
mkdir -p build/prec/src build/prec/sub
cp ws/Cargo.toml ws/build.rs build/prec/ && cp ws/src/main.rs build/prec/src/
cd build/prec
run 01_precedence.txt tdir                                    # only $CARGO_HOME/config.toml
mkdir -p .cargo && printf '[build]\ntarget-dir = "td-ws"\n' > .cargo/config.toml
run 01_precedence.txt tdir                                    # + project .cargo/config.toml
cd sub && mkdir -p .cargo && printf '[build]\ntarget-dir = "td-sub"\n' > .cargo/config.toml
run 01_precedence.txt tdir                                    # + deeper directory's config
cd ..
( export CARGO_BUILD_TARGET_DIR=td-env; echo "# exported CARGO_BUILD_TARGET_DIR=td-env" >> "$LAB/out/01_precedence.txt"
  run 01_precedence.txt tdir                                  # + environment variable
  run 01_precedence.txt tdir --config 'build.target-dir="td-cli"'   # + --config
  run 01_precedence.txt cargo build --offline --config 'build.target-dir="td-cli"' --target-dir td-flag
  echo "# exported CARGO_TARGET_DIR=td-env2 as well" >> "$LAB/out/01_precedence.txt"
  export CARGO_TARGET_DIR=td-env2
  run 01_precedence.txt tdir )
run 01_precedence.txt bash -c "ls -d td-*"
cd "$LAB"

# 2. rustflags sources, [env], build-script variables (real builds in a copy of ws/).
cp -r ws build/ws
cd build/ws
run 02_rustflags_env.txt cargo run --offline
run 02_rustflags_env.txt env RUSTFLAGS="--cfg from_env" cargo run --offline
run 02_rustflags_env.txt env LAB_GREETING=from-process cargo run --offline
printf '\n[env]\nLAB_GREETING = { value = "forced-by-config", force = true }\n' > ../force.toml
run 02_rustflags_env.txt env LAB_GREETING=from-process cargo run --offline --config ../force.toml
sed -i 's/^LAB_GREETING = "from-ws-config"$/LAB_GREETING = { value = "from-ws-config" }/' .cargo/config.toml
run 02_rustflags_env.txt grep LAB_GREETING .cargo/config.toml
run 02_rustflags_env.txt env LAB_GREETING=from-process cargo run --offline --config ../force.toml

# 3. Fingerprints: what makes Cargo rebuild.
# 3a. The configured target dir td-ws lies inside the package, and build.rs has no rerun-if-changed.
run 03_fingerprint.txt cargo build --offline -v
run 03_fingerprint.txt cargo build --offline -v
# 3b. Same package, target dir outside the package.
run 03_fingerprint.txt cargo build --offline -v --target-dir ../td-outside
run 03_fingerprint.txt cargo build --offline -v --target-dir ../td-outside
run 03_fingerprint.txt env RUSTFLAGS="--cfg from_env" cargo build --offline -v --target-dir ../td-outside
run 03_fingerprint.txt cargo build --offline -v --target-dir ../td-outside
touch src/main.rs
run 03_fingerprint.txt cargo build --offline -v --target-dir ../td-outside
# 3c. A copy whose build.rs declares rerun-if-changed, target dir td-ws inside the package again.
cd "$LAB" && cp -r ws build/ws-rerun && cd build/ws-rerun
sed -i '2a\    println!("cargo::rerun-if-changed=build.rs");' build.rs
run 03_fingerprint.txt head -3 build.rs
run 03_fingerprint.txt cargo build --offline -v
run 03_fingerprint.txt cargo build --offline -v
cd "$LAB/build/ws"

# 4. Build cache layout: dev, release, --target with the host tuple, --timings.
run 04_layout.txt cargo build --offline --release
run 04_layout.txt cargo build --offline --target x86_64-pc-windows-msvc
run 04_layout.txt cargo build --offline --timings
run 04_layout.txt find td-ws -maxdepth 3 -not -path '*/incremental/*' -not -name '*.d' -not -name '*.pdb'
run 04_layout.txt cat td-ws/debug/cfglab.d
run 04_layout.txt find td-ws/debug/build -maxdepth 4

# 5. Cross-compilation: config and env select the linker; the build stops at the missing target std.
run 05_cross.txt bash -c "rustc --print target-list | wc -l"
run 05_cross.txt bash -c "rustc --print target-list | grep -E '^(x86_64|aarch64)-unknown-linux-musl$'"
run 05_cross.txt rustup target list --installed
run 05_cross.txt bash -c "rustc --print cfg --target aarch64-unknown-linux-musl | grep -E 'target_(arch|os|env|pointer_width)='"
run 05_cross.txt cargo build --offline -v --target x86_64-unknown-linux-musl
run 05_cross.txt env CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER=lab-linker cargo build --offline -v --target x86_64-unknown-linux-musl
run 05_cross.txt cargo build --offline -v --target aarch64-unknown-linux-musl
run 05_cross.txt cargo build --offline --config 'build.target="aarch64-unknown-linux-musl"'
cd "$LAB"

# 6. Offline builds, source replacement and cargo vendor.
cp -r vend build/vend && rm -rf build/vend/local-src && cp -r vend/local-src build/local-src
cd build/vend
run 06_vendor.txt cargo build --offline
mkdir -p .cargo && printf '[source.crates-io]\nreplace-with = "lab-local"\n\n[source.lab-local]\ndirectory = "../local-src"\n' > .cargo/config.toml
run 06_vendor.txt cat .cargo/config.toml
run 06_vendor.txt cargo run --offline
run 06_vendor.txt cat Cargo.lock
run 06_vendor.txt cargo vendor --offline vendor
run 06_vendor.txt cargo vendor --offline --respect-source-config vendor
run 06_vendor.txt find vendor -type f
run 06_vendor.txt cat vendor/minidep/.cargo-checksum.json
printf '[source.crates-io]\nreplace-with = "vendored-sources"\n\n[source.vendored-sources]\ndirectory = "vendor"\n' > .cargo/config.toml
rm -rf ../local-src target
run 06_vendor.txt cat .cargo/config.toml
run 06_vendor.txt cargo run --frozen
echo '// edited after vendoring' >> vendor/minidep/src/lib.rs
rm -rf ../td-home
run 06_vendor.txt cargo build --frozen
cd "$LAB"
