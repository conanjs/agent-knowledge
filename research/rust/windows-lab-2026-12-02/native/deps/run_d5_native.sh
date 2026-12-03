set -u
# Native Windows copy of deps/run_d5.sh (Git Bash 5.3 driving the Windows MSVC toolchains): only the paths changed;
# /lab -> $LAB, /tmp -> $T, /opt/tools -> the native tool root, +nightly -> +nightly-2026-12-02, plain cargo = 1.100.0.
export PATH="$HOME/.cargo/bin:/d/Company/labs-windows/rust/native/tools/bin:$PATH" RUSTUP_TOOLCHAIN=1.100.0
LAB=/d/Company/labs-windows/rust/native/deps; T=$LAB/tmp; mkdir -p $T
# D5 (RB-D5): cargo install of a published binary crate with and without --locked, on Cargo 1.100.0 and on Cargo 1.99.0.
# hexyl 0.16.0 (2024-12-27) ships a Cargo.lock; newer semver-compatible versions of its dependencies exist today.
rustup toolchain install 1.99.0 --profile minimal 2>&1 | grep -E "installed|unchanged" | head -2
crate=hexyl@0.16.0
for tc in 1.100.0 1.99.0; do
  for flag in "" "--locked"; do
    name="$tc${flag:+-locked}"
    cargo +$tc install $crate $flag --root $T/root-$name --target-dir $T/target-$name > $T/log-$name.txt 2>&1; rc=$?
    echo "=== cargo $(cargo +$tc -V | cut -d' ' -f2) install $crate ${flag:-(no --locked)}: exit=$rc"
    grep -E "^(warning|error)" $T/log-$name.txt | head -3
    grep -oE "Compiling [A-Za-z0-9_-]+ v[0-9][^ ]*" $T/log-$name.txt | sed 's/Compiling //' | sort > $T/deps-$name.txt
    echo "compiled $(wc -l < $T/deps-$name.txt) packages; $(grep -E '^(clap|clap_builder|anyhow|libc|owo-colors|terminal_size|thiserror) ' $T/deps-$name.txt | tr '\n' ',' )"
  done
done
echo "=== the Cargo.lock inside the published hexyl-0.16.0.crate"
tar -xzOf $(ls $HOME/.cargo/registry/cache/*/hexyl-0.16.0.crate | head -1) hexyl-0.16.0/Cargo.lock | grep -A1 -E '^name = "(clap|clap_builder|anyhow|libc|owo-colors|terminal_size|thiserror)"$' | grep -v '^--' | paste - - | sed 's/name = //; s/version = //'
echo "=== package lists that differ (diff of the sorted 'Compiling' lines)"
for pair in "1.100.0 1.100.0-locked" "1.99.0 1.99.0-locked" "1.100.0 1.99.0-locked" "1.99.0 1.99.0"; do set -- $pair; [ "$1" = "$2" ] && continue; n=$(diff $T/deps-$1.txt $T/deps-$2.txt | grep -c '^[<>]'); echo "$1 vs $2: $n differing lines"; done
diff $T/deps-1.99.0.txt $T/deps-1.99.0-locked.txt | grep '^[<>]' | head -40