#!/bin/sh
# Runs inside WSL Ubuntu-24.04 from this folder: both probes on the system Python.
# $1: the certificate folder made by make_certs.sh (relative to this folder).
cd "$(dirname "$0")"
echo "\$ python3 -I -VV"; python3 -I -VV
echo "\$ python3 -I probe_net.py $1"; python3 -I probe_net.py "$1"
echo "\$ python3 -I probe_pickle.py"; python3 -I probe_pickle.py
