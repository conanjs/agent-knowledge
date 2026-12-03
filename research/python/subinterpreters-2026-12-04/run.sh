#!/bin/sh
# Runs inside python:3.15 (container c4-interp). Builds legacyext into /tmp/build
# (not committed) and runs the probe with the build folder on sys.path.
set -e
mkdir -p /tmp/build
gcc -shared -fPIC $(python3-config --includes) /lab/legacyext.c -o /tmp/build/legacyext$(python3-config --extension-suffix)
python -VV
PYTHONPATH=/tmp/build python /lab/probe_interp.py 2>&1
echo "I13a exit with an unreferenced interpreter left open:"
python -c "from concurrent import interpreters; interpreters.create(); print('I13a created, handle dropped')" 2>&1
echo "I13b exit with a referenced interpreter left open:"
python -c "from concurrent import interpreters; i = interpreters.create(); print('I13b created, handle kept in i')" 2>&1
echo "I13 end"
