set -u
# D6 (RB-D6): -Z direct-minimal-versions against -Z minimal-versions on a crate that asks for serde_json = "1", itoa = "1".
cd /lab/minver
echo "cargo +nightly: $(cargo +nightly -V)"
show() { cargo tree -q --prefix depth -e normal | sed -n '1,40p' | grep -E '^[12](serde_json|itoa|serde|ryu|memchr|serde_core|dtoa) ' | sort -u | tr '\n' ' '; echo; }
rm -f Cargo.lock; cargo generate-lockfile -q
echo "=== default resolution (newest compatible)"; show
cargo build -q > /tmp/o.txt 2>&1; echo "build exit=$?"
echo "=== cargo +nightly update -Z direct-minimal-versions"; cargo +nightly update -Z direct-minimal-versions > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)" /tmp/o.txt | head -3; show
cargo +nightly build > /tmp/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" -A4 /tmp/o.txt | head -12
echo "=== cargo +nightly update -Z minimal-versions"; cargo +nightly update -Z minimal-versions > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)" /tmp/o.txt | head -3; show
cargo +nightly build > /tmp/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" -A4 /tmp/o.txt | head -12
echo "######## minver_lie: serde_json = \"1\", but the code calls Value::sort_all_objects"
cd /lab/minver_lie
cp Cargo.toml /tmp/Cargo.toml.orig
rm -f Cargo.lock; cargo generate-lockfile -q
echo "=== default resolution"; cargo tree -q --depth 1 | tail -1; cargo build -q > /tmp/o.txt 2>&1; echo "build exit=$?"
echo "=== cargo +nightly update -Z direct-minimal-versions"; cargo +nightly update -Z direct-minimal-versions -q; cargo tree -q --depth 1 | tail -1
cargo +nightly build > /tmp/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" /tmp/o.txt | head -3
echo "=== the lowest serde_json that compiles"
for v in 1.0.127 1.0.128 1.0.129 1.0.130; do cargo update -q -p serde_json --precise $v 2>/dev/null; cargo build -q > /tmp/o.txt 2>&1; echo "serde_json $v: build exit=$?"; done
echo "=== requirement raised to serde_json = \"1.0.129\", then -Z direct-minimal-versions again"
sed -i 's/^serde_json = "1"$/serde_json = "1.0.129"/' Cargo.toml
cargo +nightly update -Z direct-minimal-versions -q; cargo tree -q --depth 1 | tail -1; cargo +nightly build -q > /tmp/o.txt 2>&1; echo "build exit=$?"
cp /tmp/Cargo.toml.orig Cargo.toml