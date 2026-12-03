#!/bin/sh
# Runs inside WSL Ubuntu-24.04: print the system Python's full version and OS release.
python3 -I -VV
python3 -I -c "import sys, platform; print(sys.version_info); print(platform.platform())"
