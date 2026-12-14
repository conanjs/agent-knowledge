#!/usr/bin/env bash
# What callers see for #[deprecated] items: rustc on the stable toolchain (1.100.1), Clippy 0.1.100.
set -u
cd "$(dirname "$0")/.."
(cd deprecation && cargo +stable clean -q)
scripts/capture.sh deprecation_1_build.txt bash -c 'cd deprecation && cargo +stable build -p caller && echo "== run" && cargo +stable run -q -p caller'
scripts/capture.sh deprecation_2_warnings_deny.txt bash -c 'cd deprecation && cargo +stable build -p caller --config "build.warnings=\"deny\""'
scripts/capture.sh deprecation_2b_caller_denies_warnings.txt bash -c 'set -o pipefail; cd deprecation && touch caller/src/main.rs && cargo +stable rustc -q -p caller -- -D warnings 2>&1 | grep -E "^(warning|error)"'
scripts/capture.sh deprecation_3_useless_on_impl.txt bash -c 'cd deprecation && cargo +stable build -p oldlib --features useless-on-impl'
scripts/capture.sh deprecation_4_reexport.txt bash -c 'cd deprecation && touch caller/src/main.rs && cargo +stable build -p caller --features reexport 2>&1 | grep -E "^(warning|error)|-->" ; echo "== lines naming old_name (the deprecated pub use):"; cargo +stable build -p caller --features reexport 2>&1 | grep -c old_name; echo "== run"; cargo +stable run -q -p caller --features reexport'
scripts/capture.sh deprecation_5_clippy.txt bash -c 'cd deprecation && cargo +1.100.0 clippy -p oldlib'
scripts/capture.sh deprecation_6_rustdoc.txt bash -c 'cd deprecation && cargo +stable doc -q -p oldlib --no-deps && for f in fn.port type.Settings fn.future_deprecated fn.bad_since; do echo "== target/doc/oldlib/$f.html"; grep -o "Deprecated since [^:]*: <p>.\{0,80\}</p>" target/doc/oldlib/$f.html | head -1 | sed "s/<[^>]*>//g"; done; echo "== items with a Deprecated badge in target/doc/oldlib/index.html"; grep -o "class=\"stab deprecated\"" target/doc/oldlib/index.html | wc -l'
