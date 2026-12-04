#!/bin/sh
# Runs inside python:3.15 (containers t200-l3-repl-*); /lab is the original lab
# folder (read-only, holds drive_repl.py and t200-rerun/), /out is t200-rerun/out/run<n>.
python -VV > /out/python-VV.txt 2>&1
for s in p2a-pyrepl-i p2b-pyrepl-i-c p2c-pyrepl-i-script p2d-pyrepl-PYTHONINSPECT \
         p2e-basic-i p2f-basic-i-c p2g-basic-i-script p2h-basic-PYTHONINSPECT \
         p3a-pyrepl-typed-with-indent p3b-pyrepl-typed-autoindent p3c-basic-typed-with-indent \
         p4-pyrepl-own-indent; do
  python /lab/t200-rerun/drive_t200.py $s
  echo "session $s done, exit=$?"
done
