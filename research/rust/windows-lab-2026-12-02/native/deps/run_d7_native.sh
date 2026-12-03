set -u
# Native Windows copy of deps/run_d7.sh (Git Bash 5.3 driving the Windows MSVC toolchains): only the paths changed;
# /lab -> $LAB, /tmp -> $T, /opt/tools -> the native tool root, +nightly -> +nightly-2026-12-02, plain cargo = 1.100.0.
export PATH="$HOME/.cargo/bin:/d/Company/labs-windows/rust/native/tools/bin:$PATH" RUSTUP_TOOLCHAIN=1.100.0
LAB=/d/Company/labs-windows/rust/native/deps; T=$LAB/tmp; mkdir -p $T
# D7 (RB-D7): cargo-semver-checks on the pairs in semver/ (each new version is 1.1.0, a minor release of 1.0.0).
export CARGO_TARGET_DIR=$T/target
cargo semver-checks --version
cd $LAB/semver
run() { echo "=== $2 (1.0.0) -> $1 (1.1.0)"; (cd "$1" && cargo semver-checks --baseline-root "../$2" > $T/o.txt 2>&1; echo "exit=$?"); grep -vE "^\s*$|^\s+(Compiling|Documenting|Finished|Building|Parsing|Parsed|Built|Checking)\b" $T/o.txt | head -30; }
run struct_v2 struct_v1   # all-pub struct gains a pub field
run enum_v2 enum_v1       # exhaustive enum gains a variant
run ne_v2 ne_v1           # the same two additions, with #[non_exhaustive] from the first release
run late_v2 struct_v1     # #[non_exhaustive] added to the struct later