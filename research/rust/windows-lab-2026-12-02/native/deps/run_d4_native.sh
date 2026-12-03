set -u
# Native Windows copy of deps/run_d4.sh (Git Bash 5.3 driving the Windows MSVC toolchains): only the paths changed;
# /lab -> $LAB, /tmp -> $T, /opt/tools -> the native tool root, +nightly -> +nightly-2026-12-02, plain cargo = 1.100.0.
export PATH="$HOME/.cargo/bin:/d/Company/labs-windows/rust/native/tools/bin:$PATH" RUSTUP_TOOLCHAIN=1.100.0
LAB=/d/Company/labs-windows/rust/native/deps; T=$LAB/tmp; mkdir -p $T
# D4 again (T-102): cargo deny init, then the advisories and licenses checks, then all checks, in vuln/.
:
cd $LAB/vuln
cargo deny --version
rm -f deny.toml Cargo.lock; cargo generate-lockfile -q; grep -A1 'name = "smallvec"' Cargo.lock | paste - -
echo "=== cargo deny init"; cargo deny init > $T/o.txt 2>&1; echo "exit=$?"; cat $T/o.txt | head -5
echo "--- [licenses] in the generated deny.toml (comments and blank lines dropped)"; sed -n '/^\[licenses\]/,/^\[bans\]/p' deny.toml | grep -vE '^\s*#|^\s*$' | head -20
for c in advisories licenses; do echo "=== cargo deny check $c"; cargo deny check $c > $T/o.txt 2>&1; echo "exit=$?"; grep -vE "^\s*$" $T/o.txt | head -60; done
echo "=== cargo deny check (all four)"; cargo deny check > $T/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)\[|FAILED|ok$" $T/o.txt | sort | uniq -c