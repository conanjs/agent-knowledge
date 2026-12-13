#!/usr/bin/env bash
# dist (cargo-dist) on a scratch copy of the lab workspace in $CTX (an empty folder outside the repository), never on
# the lab itself: dist init --yes as-is, then with [package.metadata.dist] dist = true, then with a placeholder
# repository URL; the files it wrote, dist plan, dist build for the host target, the archives and checksums.
# Needs .tools/bin/dist. Writes out/dist.txt. The generated release.yml stays in $CTX (key lines in the output).
set -u
cd "$(dirname "$0")/.."
export CRATES="tokio tokio-rustls rustls rcgen aws-lc-rs"
CTX="${CTX:?set CTX to an empty folder outside the repository}"
scripts/capture.sh dist.txt bash -c '
  LAB=$(pwd); DIST="$LAB/.tools/bin/dist.exe"; CTX='"$CTX"'; TIMEFORMAT="wall time: %Rs"
  CTXW=$(mkdir -p "$CTX" && cd "$CTX" && pwd -W | sed "s|/|\\\\\\\\|g")
  r() { sed -e "s|$CTXW|<CTX>|g" -e "s/\r$//"; }
  "$DIST" --version
  rm -rf "$CTX"/* "$CTX"/.git "$CTX"/.github "$CTX"/dist-workspace.toml
  cp -r Cargo.toml Cargo.lock deploy-lab testing-lab tls-lab containers-lab "$CTX"/; cd "$CTX"
  git init -q && git -c core.autocrlf=false add -A && git -c user.name=lab -c user.email=lab@example.invalid commit -qm copy
  echo "== 1. dist init --yes on the copy as it is (workspace.package publish = false)"; "$DIST" init --yes 2>&1 | r; echo "exit=${PIPESTATUS[0]}"
  echo "== 2. after adding [package.metadata.dist] dist = true to deploy-lab/Cargo.toml"
  printf "\n[package.metadata.dist]\ndist = true\n" >> deploy-lab/Cargo.toml
  "$DIST" init --yes 2>&1 | r; echo "exit=${PIPESTATUS[0]}"
  echo "== 3. after adding repository = \"https://github.com/example/deploy-lab\" (a placeholder) to deploy-lab/Cargo.toml"
  sed -i "s|^publish.workspace = true|publish.workspace = true\nrepository = \"https://github.com/example/deploy-lab\"|" deploy-lab/Cargo.toml
  "$DIST" init --yes 2>&1 | r; echo "exit=${PIPESTATUS[0]}"
  echo "== files changed or added (git status)"; git status --short -uall
  echo "== git diff Cargo.toml"; git diff Cargo.toml | grep "^[+-][^+-]"
  echo "== dist-workspace.toml (comments removed)"; grep -v "^#" dist-workspace.toml | sed "/^$/d"
  echo "== .github/workflows/release.yml: $(wc -l < .github/workflows/release.yml) lines; trigger, permissions, jobs, dist and gh calls"
  grep -nE "^on:|^  pull_request|^  push:|tags:|^      - .\*\*|^permissions|contents.: .write|^  [a-z-]+:$|runs-on: .ubuntu|cargo-dist/releases/download|dist (build|host)|gh release create" .github/workflows/release.yml | sed -E "s/^([0-9]+):/\1: /" | cut -c1-200
  echo "== dist plan"; "$DIST" plan 2>&1 | r; echo "exit=${PIPESTATUS[0]}"
  echo "== dist build (host target only, by default)"; time ( "$DIST" build 2>&1 | grep -vE "^ +(Compiling|Downloaded)" | r ); echo "exit=$?"
  echo "== target/distrib"; ls -l target/distrib | awk "NR>1 {print \$5, \$9}"
  echo "== checksum files"; for f in target/distrib/*.sha256 target/distrib/sha256.sum; do [ -f "$f" ] && { echo "-- $f"; cat "$f" | r; echo; }; done
  echo "== sha256sum of the archives (to compare)"; (cd target/distrib && sha256sum *.zip *.tar.* 2>/dev/null)
  echo "== archive contents"; for z in target/distrib/*.zip; do unzip -l "$z" | awk "NR>3 && \$4 {print \$1, \$4}" | grep -v "^-"; done
  echo "== the archived binary runs"; mkdir -p x && unzip -oq target/distrib/*.zip -d x && find x -name "*.exe" -exec {} \;
'
