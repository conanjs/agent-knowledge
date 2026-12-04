#!/bin/sh
# T-200 L2 smoke: versions, the tools each case needs, and a 10-second ctypes check.
# Fails fast: exits non-zero at the first missing prerequisite of X1, X3, X4 or X5.
echo "### date";    date -u +%Y-%m-%dT%H:%M:%SZ
echo "### uname -a"; uname -a
echo "### versions"
python3 --version
getconf GNU_LIBC_VERSION
getconf GNU_LIBPTHREAD_VERSION
ldd --version | head -1
grep PRETTY_NAME /etc/os-release
echo "### tools (command -v; 'missing' when absent)"
for t in python3 ps top zcat openssl strace gcc; do
  printf '%s: ' "$t"; command -v "$t" || echo missing
done
echo "### ctypes: robust-mutex symbols resolve"
timeout 10 python3 -c 'import ctypes; l = ctypes.CDLL(None); print([bool(getattr(l, n)) for n in ("pthread_mutexattr_setrobust", "pthread_mutexattr_setpshared", "pthread_mutex_consistent")])' || { echo "smoke FAIL: ctypes"; exit 1; }
echo "### prerequisites"
for t in python3 ps top zcat openssl; do command -v "$t" >/dev/null || { echo "smoke FAIL: $t missing"; exit 1; }; done
test -r /usr/share/doc/python3.12/changelog.Debian.gz || { echo "smoke FAIL: python3.12 changelog missing"; exit 1; }
echo "smoke OK"
