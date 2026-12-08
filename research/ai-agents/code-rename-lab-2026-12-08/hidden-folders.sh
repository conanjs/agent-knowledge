#!/bin/sh
# Does each search command see a file inside a hidden (dot) folder? Usage: sh hidden-folders.sh
set -u
d=$(mktemp -d); cd "$d" && git init -q
mkdir -p .archkit/spec spec
echo "FR-001 reset link" > .archkit/spec/a.md
echo "FR-001 reset link" > spec/a.md
rg --version | head -1; git --version
echo "--- rg -l FR-001";               rg -l FR-001
echo "--- rg -l --hidden FR-001";      rg -l --hidden FR-001
echo "--- grep -rl FR-001 .";          grep -rl FR-001 . | sort
echo "--- git grep -l --untracked";    git grep -l --untracked FR-001
rm -rf "$d"
