set -u
# D5 (RB-D5): cargo install of a published binary crate with and without --locked, on Cargo 1.100.0 and on Cargo 1.99.0.
# hexyl 0.16.0 (2024-12-27) ships a Cargo.lock; newer semver-compatible versions of its dependencies exist today.
rustup toolchain install 1.99.0 --profile minimal 2>&1 | grep -E "installed|unchanged" | head -2
crate=hexyl@0.16.0
for tc in 1.100.0 1.99.0; do
  for flag in "" "--locked"; do
    name="$tc${flag:+-locked}"
    cargo +$tc install $crate $flag --root /tmp/root-$name --target-dir /tmp/target-$name > /tmp/log-$name.txt 2>&1; rc=$?
    echo "=== cargo $(cargo +$tc -V | cut -d' ' -f2) install $crate ${flag:-(no --locked)}: exit=$rc"
    grep -E "^(warning|error)" /tmp/log-$name.txt | head -3
    grep -oE "Compiling [A-Za-z0-9_-]+ v[0-9][^ ]*" /tmp/log-$name.txt | sed 's/Compiling //' | sort > /tmp/deps-$name.txt
    echo "compiled $(wc -l < /tmp/deps-$name.txt) packages; $(grep -E '^(clap|clap_builder|anyhow|libc|owo-colors|terminal_size|thiserror) ' /tmp/deps-$name.txt | tr '\n' ',' )"
  done
done
echo "=== the Cargo.lock inside the published hexyl-0.16.0.crate"
tar -xzOf $(ls /usr/local/cargo/registry/cache/*/hexyl-0.16.0.crate | head -1) hexyl-0.16.0/Cargo.lock | grep -A1 -E '^name = "(clap|clap_builder|anyhow|libc|owo-colors|terminal_size|thiserror)"$' | grep -v '^--' | paste - - | sed 's/name = //; s/version = //'
echo "=== package lists that differ (diff of the sorted 'Compiling' lines)"
for pair in "1.100.0 1.100.0-locked" "1.99.0 1.99.0-locked" "1.100.0 1.99.0-locked" "1.99.0 1.99.0"; do set -- $pair; [ "$1" = "$2" ] && continue; n=$(diff /tmp/deps-$1.txt /tmp/deps-$2.txt | grep -c '^[<>]'); echo "$1 vs $2: $n differing lines"; done
diff /tmp/deps-1.99.0.txt /tmp/deps-1.99.0-locked.txt | grep '^[<>]' | head -40