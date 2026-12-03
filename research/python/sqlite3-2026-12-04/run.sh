#!/bin/sh
# Git Bash on Windows 11: runs probe_sqlite3.py on every local interpreter, writes out/.
# Usage: sh run.sh <run-number>
# The Windows interpreters write CRLF line ends; tr strips the CR so the committed files are LF.
set -u
n=${1:-1}
cd "$(dirname "$0")"
for v in 3.12.7 3.13.0; do
  py="/c/Users/doqua/.pyenv/pyenv-win/versions/$v/python.exe"
  { echo "\$ $py -I -VV"; "$py" -I -VV
    echo "\$ $py -I probe_sqlite3.py"; "$py" -I probe_sqlite3.py; } 2>&1 | tr -d '\r' > "out/win-$v-run$n.txt"
done
MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 --cd "$(pwd -W)" -- sh wsl_run.sh > "out/wsl-3.12.3-run$n.txt" 2>&1
date +"%Y-%m-%dT%H:%M:%S%z" > "out/run$n-date.txt"
