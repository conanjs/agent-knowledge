#!/bin/sh
# Runs inside python:3.15 (container c4-repl); /lab is this folder (read-only),
# /out is out/ (writable).
python -VV > /out/python-VV.txt
for s in pyrepl basic nocolor startup; do
  python /lab/drive_repl.py $s
  echo "session $s done"
done
