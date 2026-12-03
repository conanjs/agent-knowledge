#!/bin/sh
# Git Bash on Windows 11: makes test certificates, then runs probe_net.py and probe_pickle.py on every
# local interpreter. Usage: sh run.sh <run-number>. Writes out/<platform>-<version>-run<n>.txt (LF).
set -u
n=${1:-1}
cd "$(dirname "$0")"
rm -rf work/certs
sh make_certs.sh work/certs 2>&1 | tr -d '\r' > "out/certs-extensions-run$n.txt"
for v in 3.12.7 3.13.0; do
  py="/c/Users/doqua/.pyenv/pyenv-win/versions/$v/python.exe"
  { echo "\$ $py -I -VV"; "$py" -I -VV
    echo "\$ $py -I probe_net.py work/certs"; "$py" -I probe_net.py work/certs
    echo "\$ $py -I probe_pickle.py"; "$py" -I probe_pickle.py; } 2>&1 | tr -d '\r' > "out/win-$v-run$n.txt"
done
MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 --cd "$(pwd -W)" -- sh wsl_run.sh work/certs > "out/wsl-3.12.3-run$n.txt" 2>&1
date +"%Y-%m-%dT%H:%M:%S%z" > "out/run$n-date.txt"
