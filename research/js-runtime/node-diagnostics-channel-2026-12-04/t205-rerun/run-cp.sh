#!/usr/bin/env bash
# T-205: cases/cp-channels.js in the original image (Linux) and with the host's Node.js (Windows).
# Run from this folder in Git Bash: ./run-cp.sh [linux] [win]   (default both; writes out/cp-linux.txt and out/cp-win.txt)
# The Windows run copies cases/ to a temporary folder first: inside this repo, package.json "type": "module"
# makes Node.js load the .js files as ES modules (the first Windows run failed that way: out/superseded/cp-win-esm/).
set -u
IMG=node:24.22.1-bookworm-slim
HERE=$(pwd -W 2>/dev/null || pwd)
targets=${*:-linux win}
for t in $targets; do
  case $t in
  linux)
    { echo "# cp-channels, linux, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC), image $IMG"
      echo "\$ docker run --name t205-cp --network none -v <t205-rerun>:/w -w /w/cases $IMG node cp-channels.js"
      MSYS_NO_PATHCONV=1 docker run --name t205-cp --network none -v "$HERE:/w" -w /w/cases "$IMG" node cp-channels.js
      echo "exit: $?"; docker rm t205-cp; } > out/cp-linux.txt 2>&1 ;;
  win)
    WORK=$(mktemp -d); cp cases/cp-channels.js cases/fork-child.js "$WORK/"
    { echo "# cp-channels, win, run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC), host node $(command -v node), work folder <WORK> (a copy of cases/ outside the repo)"
      echo '$ node cp-channels.js'
      (cd "$WORK" && node cp-channels.js); echo "exit: $?"; } > out/cp-win.txt 2>&1
    rm -rf "$WORK" ;;
  esac
done
