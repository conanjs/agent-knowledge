#!/bin/sh
# Git Bash: runs worked_example.py on every local interpreter; writes out/worked-example.txt (LF).
cd "$(dirname "$0")"
{ for v in 3.12.7 3.13.0; do
    py="/c/Users/doqua/.pyenv/pyenv-win/versions/$v/python.exe"
    echo "\$ $py -I worked_example.py"; "$py" -I worked_example.py
  done
  echo "\$ wsl -d Ubuntu-24.04 -- python3 -I worked_example.py"
  MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 --cd "$(pwd -W)" -- python3 -I worked_example.py
} 2>&1 | tr -d '\r' > out/worked-example.txt
