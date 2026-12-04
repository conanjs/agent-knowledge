#!/bin/sh
uname -a
python3 --version
ls -l /usr/bin/perf
perf --version
cat /proc/sys/kernel/perf_event_paranoid
id -u
getconf GNU_LIBPTHREAD_VERSION
ldd --version | head -1
