#!/bin/sh
# Full lab run. Each step has its own hard timeout; total well under 10 minutes.
echo "### date";    date -u +%Y-%m-%dT%H:%M:%SZ
echo "### uname -a"; uname -a
echo "### versions"
python3 --version
getconf GNU_LIBC_VERSION
getconf GNU_LIBPTHREAD_VERSION
ldd --version | head -1
grep PRETTY_NAME /etc/os-release
echo "### perf_event_paranoid"; cat /proc/sys/kernel/perf_event_paranoid
echo "### yama ptrace_scope"; cat /proc/sys/kernel/yama/ptrace_scope 2>&1
echo "### futex_lab.py (sections a b c d e)"
timeout 120 python3 ./futex_lab.py a b c d e; echo "exit=$?"
echo "### perf attempt 1: /usr/bin/perf (Ubuntu wrapper)"
timeout 30 /usr/bin/perf stat -e 'syscalls:sys_enter_futex' -- python3 ./contend.py 1 2>&1 | head -8; echo "exit=$?"
echo "### perf attempt 2: installed 6.8 perf binary, tracepoint event, 1 thread"
timeout 30 /usr/lib/linux-tools/6.8.0-151-generic/perf stat -e 'syscalls:sys_enter_futex' -- python3 ./contend.py 1 2>&1 | head -12; echo "exit=$?"
echo "### perf attempt 3: installed 6.8 perf binary, perf trace -s, 4 threads"
timeout 30 /usr/lib/linux-tools/6.8.0-151-generic/perf trace -s -- python3 ./contend.py 4 2>&1 | head -12; echo "exit=$?"
echo "### tracefs listing (as user)"
ls /sys/kernel/tracing 2>&1 | head -3; echo "exit=$?"
