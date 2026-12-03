#!/bin/sh
# Git Bash on Windows 11. Prints the full version of every local interpreter into out/.
# Usage: sh run.sh
# The Windows interpreters write CRLF line ends; tr strips the CR so the committed files are LF.
set -u
cd "$(dirname "$0")"
for v in 3.12.7 3.13.0; do
  py="/c/Users/doqua/.pyenv/pyenv-win/versions/$v/python.exe"
  { echo "\$ $py -I -VV"; "$py" -I -VV
    "$py" -I -c "import sys, platform; print(sys.version_info); print(platform.platform())"; } 2>&1 | tr -d '\r' > "out/win-$v.txt"
done
{ echo "\$ wsl -d Ubuntu-24.04 -- sh wsl_vv.sh"; MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 -- sh wsl_vv.sh; } > out/wsl-3.12.3.txt 2>&1
date +"%Y-%m-%dT%H:%M:%S%z" > out/run-date.txt
