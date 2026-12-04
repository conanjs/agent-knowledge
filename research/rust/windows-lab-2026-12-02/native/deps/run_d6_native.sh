set -u
# Native Windows copy of deps/run_d6.sh (Git Bash 5.3 driving the Windows MSVC toolchains): only the paths changed;
# /lab -> $LAB, /tmp -> $T, /opt/tools -> the native tool root, +nightly -> +nightly-2026-12-02, plain cargo = 1.100.0.
export PATH="$HOME/.cargo/bin:/d/Company/labs-windows/rust/native/tools/bin:$PATH" RUSTUP_TOOLCHAIN=1.100.0
LAB=/d/Company/labs-windows/rust/native/deps; T=$LAB/tmp; mkdir -p $T
# D6 (RB-D6): -Z direct-minimal-versions against -Z minimal-versions on a crate that asks for serde_json = "1", itoa = "1".
cd $LAB/minver
echo "cargo +nightly-2026-12-02: $(cargo +nightly-2026-12-02 -V)"
show() { cargo tree -q --prefix depth -e normal | sed -n '1,40p' | grep -E '^[12](serde_json|itoa|serde|ryu|memchr|serde_core|dtoa) ' | sort -u | tr '\n' ' '; echo; }
rm -f Cargo.lock; cargo generate-lockfile -q
echo "=== default resolution (newest compatible)"; show
cargo build -q > $T/o.txt 2>&1; echo "build exit=$?"
echo "=== cargo +nightly-2026-12-02 update -Z direct-minimal-versions"; cargo +nightly-2026-12-02 update -Z direct-minimal-versions > $T/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)" $T/o.txt | head -3; show
cargo +nightly-2026-12-02 build > $T/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" -A4 $T/o.txt | head -12
echo "=== cargo +nightly-2026-12-02 update -Z minimal-versions"; cargo +nightly-2026-12-02 update -Z minimal-versions > $T/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)" $T/o.txt | head -3; show
cargo +nightly-2026-12-02 build > $T/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" -A4 $T/o.txt | head -12
echo "######## minver_lie: serde_json = \"1\", but the code calls Value::sort_all_objects"
cd $LAB/minver_lie
cp Cargo.toml $T/Cargo.toml.orig
rm -f Cargo.lock; cargo generate-lockfile -q
echo "=== default resolution"; cargo tree -q --depth 1 | tail -1; cargo build -q > $T/o.txt 2>&1; echo "build exit=$?"
echo "=== cargo +nightly-2026-12-02 update -Z direct-minimal-versions"; cargo +nightly-2026-12-02 update -Z direct-minimal-versions -q; cargo tree -q --depth 1 | tail -1
cargo +nightly-2026-12-02 build > $T/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" $T/o.txt | head -3
echo "=== the lowest serde_json that compiles"
for v in 1.0.127 1.0.128 1.0.129 1.0.130; do cargo update -q -p serde_json --precise $v 2>/dev/null; cargo build -q > $T/o.txt 2>&1; echo "serde_json $v: build exit=$?"; done
echo "=== requirement raised to serde_json = \"1.0.129\", then -Z direct-minimal-versions again"
sed -i 's/^serde_json = "1"$/serde_json = "1.0.129"/' Cargo.toml
cargo +nightly-2026-12-02 update -Z direct-minimal-versions -q; cargo tree -q --depth 1 | tail -1; cargo +nightly-2026-12-02 build -q > $T/o.txt 2>&1; echo "build exit=$?"
cp $T/Cargo.toml.orig Cargo.toml