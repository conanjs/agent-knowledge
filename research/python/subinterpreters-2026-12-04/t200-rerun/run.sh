#!/bin/sh
# Runs inside python:3.15 (containers t200-l3-p1-*); /lab is this folder (read-only).
# Builds the three variants of multiphase.c into /tmp/build (not committed) and runs probe_p1.py.
set -e
mkdir -p /tmp/build
SUFFIX=$(python3-config --extension-suffix)
INC=$(python3-config --includes)
gcc -shared -fPIC $INC -DMODNAME=mp_noslot -DMULTI_LABEL=none /lab/multiphase.c -o /tmp/build/mp_noslot$SUFFIX
gcc -shared -fPIC $INC -DMODNAME=mp_supported -DMULTI=Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED -DMULTI_LABEL=Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED /lab/multiphase.c -o /tmp/build/mp_supported$SUFFIX
gcc -shared -fPIC $INC -DMODNAME=mp_pergil -DMULTI=Py_MOD_PER_INTERPRETER_GIL_SUPPORTED -DMULTI_LABEL=Py_MOD_PER_INTERPRETER_GIL_SUPPORTED /lab/multiphase.c -o /tmp/build/mp_pergil$SUFFIX
echo "built: $(ls /tmp/build)"
python -VV
set +e
PYTHONPATH=/tmp/build python /lab/probe_p1.py 2>&1
echo "exit=$?"
