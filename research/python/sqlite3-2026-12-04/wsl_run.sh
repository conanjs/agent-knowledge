#!/bin/sh
# Runs inside WSL Ubuntu-24.04 from this folder: the probe on the system Python.
cd "$(dirname "$0")"
echo "\$ python3 -I -VV"; python3 -I -VV
echo "\$ python3 -I probe_sqlite3.py"; python3 -I probe_sqlite3.py
