set -u
# D7 (RB-D7): cargo-semver-checks on the pairs in semver/ (each new version is 1.1.0, a minor release of 1.0.0).
export PATH=/opt/tools/bin:$PATH CARGO_TARGET_DIR=/tmp/target
cargo semver-checks --version
cd /lab/semver
run() { echo "=== $2 (1.0.0) -> $1 (1.1.0)"; (cd "$1" && cargo semver-checks --baseline-root "../$2" > /tmp/o.txt 2>&1; echo "exit=$?"); grep -vE "^\s*$|^\s+(Compiling|Documenting|Finished|Building|Parsing|Parsed|Built|Checking)\b" /tmp/o.txt | head -30; }
run struct_v2 struct_v1   # all-pub struct gains a pub field
run enum_v2 enum_v1       # exhaustive enum gains a variant
run ne_v2 ne_v1           # the same two additions, with #[non_exhaustive] from the first release
run late_v2 struct_v1     # #[non_exhaustive] added to the struct later