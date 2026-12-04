#!/bin/sh
# P5 follow-up. Runs inside python:3.15 (containers t200-l3-p5-*); /lab is the original
# lab folder (read-only), /out is t200-rerun/out/p5-run<n>.
python -VV > /out/python-VV.txt 2>&1
for s in p5a-pyrepl-exit-call p5b-pyrepl-exit-bare p5c-pyrepl-ctrl-d p5d-basic-exit-call p5e-pyrepl-exit-call-existing-file; do
  python /lab/t200-rerun/drive_t200.py $s
  echo "session $s done, exit=$?"
done
