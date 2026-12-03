#!/bin/sh
# Runs inside python:3.15 (container c4-ext). Compiles into /tmp/build
# (not committed), then runs the probes.
set -e
B=/tmp/build; mkdir -p $B/full $B/abi3
python -VV
gcc --version | head -1
INC=$(python3-config --includes)
SUF=$(python3-config --extension-suffix)
echo "== compile spam$SUF (version-specific)"
gcc -shared -fPIC -Wall -Werror $INC /lab/spam.c -o $B/full/spam$SUF
echo "== compile spam.abi3.so (Py_LIMITED_API=0x030F0000)"
gcc -shared -fPIC -Wall -Werror -DPy_LIMITED_API=0x030F0000 $INC /lab/spam.c -o $B/abi3/spam.abi3.so
echo "== compile spam315$SUF (PyModExport hook, 3.15)"
gcc -shared -fPIC -Wall -Werror $INC /lab/spam315.c -o $B/full/spam315$SUF
echo "== exported symbols of the two version-specific modules"
nm -D --defined-only $B/full/spam$SUF | awk '{print $3}' | grep '^Py'
nm -D --defined-only $B/full/spam315$SUF | awk '{print $3}' | grep '^Py'
echo "== compile libdemo.so"
gcc -shared -fPIC -Wall -Werror /lab/demo.c -o $B/libdemo.so
echo "== undefined Python symbols the abi3 module uses"
nm -D --undefined-only $B/abi3/spam.abi3.so | awk '{print $2}' | grep '^Py\|^_Py' | sort | tr '\n' ' '; echo
echo "== probes"
python /lab/probe_ext.py $B 2>&1
