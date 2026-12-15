#!/usr/bin/env bash
# E1: what `cargo new` and `cargo new --lib` write on Cargo 1.100.1, outside and
# inside a git repository. The outside case uses a fresh folder under the system
# temp folder (not a git repository); it is deleted at the end.
set -u
cd "$(dirname "$0")/.."
show() {  # list files (with .git as one entry) and print the text files
  ( cd "$1" && find . -path ./.git -prune -o -type f -print | sort; [ -d .git ] && echo "./.git/ (a git repository was created)" || echo "(no .git folder)" )
  for f in Cargo.toml .gitignore src/main.rs src/lib.rs; do
    [ -f "$1/$f" ] && { echo "---- $f"; cat "$1/$f"; }
  done
}
outside=$(mktemp -d)
echo "== outside any repository: git rev-parse in the temp folder"
git -C "$outside" rev-parse --show-toplevel 2>&1 | sed 's|^fatal|(fatal)|'
echo "== cargo +stable new demo-app (binary, the default)"
( cd "$outside" && cargo +stable new demo-app 2>&1 )
show "$outside/demo-app"
echo "== cargo +stable new --lib demo-lib"
( cd "$outside" && cargo +stable new --lib demo-lib 2>&1 )
show "$outside/demo-lib"
echo "== cargo +stable build && cargo +stable test in demo-lib (the generated unit test)"
( cd "$outside/demo-lib" && cargo +stable test -q 2>&1 | tail -n 8 )
echo "== demo-lib: does git consider Cargo.lock ignored? (git check-ignore exit 1 = not ignored)"
( cd "$outside/demo-lib" && git check-ignore -v Cargo.lock; echo "check-ignore exit: $?" )
rm -rf "$outside"
mkdir -p tmp && rm -rf tmp/inside-ignored probe-not-ignored
echo "== inside this git worktree, in a folder git does not ignore: cargo +stable new probe-not-ignored"
cargo +stable new probe-not-ignored 2>&1
show probe-not-ignored
rm -rf probe-not-ignored
echo "== inside this git worktree, in a folder its .gitignore ignores (tmp/): cargo +stable new tmp/inside-ignored"
git check-ignore -v tmp/inside-ignored
cargo +stable new tmp/inside-ignored 2>&1
show tmp/inside-ignored
rm -rf tmp/inside-ignored
