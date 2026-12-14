#!/usr/bin/env bash
# cargo-semver-checks 0.52.0 (installed in .tools/) on nine 1.1.0 versions of evolib against 1.0.0:
# 1. --baseline-root, release type derived from the version numbers (1.0.0 -> 1.1.0 is a minor release);
# 2. the same with --release-type patch, so that lints which require only a minor bump also report;
# 3. --baseline-rev in a scratch git repository under semver/target/ (gitignored).
set -u
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH"
cases="remove-fn add-variant add-field deprecate-fn must-use-added param-added param-type-changed behavior-change msrv-bump"
for c in $cases; do
  scripts/capture.sh "semver_$c.txt" cargo +stable semver-checks --manifest-path "semver/cases/$c/Cargo.toml" --baseline-root semver/base
  scripts/capture.sh "semver_${c}_patch.txt" cargo +stable semver-checks --manifest-path "semver/cases/$c/Cargo.toml" --baseline-root semver/base --release-type patch
done
{
  echo "# summary of out/semver_<case>.txt and out/semver_<case>_patch.txt (cargo-semver-checks 0.52.0, --baseline-root semver/base)"
  for c in $cases; do
    echo "== $c: $(sed -n 's/^\/\/! `evolib` 1.1.0: //p' semver/cases/$c/src/lib.rs)"
    for f in "out/semver_$c.txt" "out/semver_${c}_patch.txt"; do
      case "$f" in *_patch.txt) echo "  -- with --release-type patch";; *) echo "  -- release type from the version numbers (minor)";; esac
      grep -E "^ +Checked |^--- (failure|warning) |^ +Summary |^# exit code" "$f" | sed -e 's/\[ *[0-9.]*s\] //' -e 's/^/  /'
    done
  done
} > out/semver_summary.txt
# --baseline-rev: commit 1.0.0 in a scratch repository, tag it, then put the remove-fn version in the working tree.
repo=semver/target/git-demo
rm -rf "$repo" && mkdir -p "$repo"
cp -r semver/base/Cargo.toml semver/base/src "$repo"/
printf 'target/\n' > "$repo/.gitignore"
(cd "$repo" && git init -q -b main && git -c core.autocrlf=false add -A \
  && git -c user.name=lab -c user.email=lab@example.invalid commit -q -m "evolib 1.0.0" && git tag v1.0.0 \
  && cp ../../cases/remove-fn/Cargo.toml . && cp ../../cases/remove-fn/src/lib.rs src/lib.rs)
# GIT_CEILING_DIRECTORIES naming a folder that does not contain the repository: plain git ignores it, cargo-semver-checks stops.
scripts/capture.sh semver_baseline_rev_ceiling.txt bash -c "cd $repo && export GIT_CEILING_DIRECTORIES='D:\\unrelated' && echo \"git rev-parse: \$(git rev-parse --is-inside-work-tree)\" && cargo +stable semver-checks --baseline-rev v1.0.0"
scripts/capture.sh semver_baseline_rev.txt bash -c "cd $repo && unset GIT_CEILING_DIRECTORIES && git log --oneline --decorate && git status --short && cargo +stable semver-checks --baseline-rev v1.0.0"
