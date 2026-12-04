#!/bin/sh
# T-200 L2 full run: X1-X5. Each step has its own hard timeout. Run from this folder.
echo "### date";    date -u +%Y-%m-%dT%H:%M:%SZ
echo "### uname -a"; uname -a
echo "### versions"
python3 -VV
getconf GNU_LIBC_VERSION
getconf GNU_LIBPTHREAD_VERSION
ldd --version | head -1
grep PRETTY_NAME /etc/os-release
dpkg-query -W -f='${Package} ${Version}\n' libc6 python3.12 libssl3t64 openssl procps
openssl version

echo "### X1 baseline: ../futex_lab.py e (owner dies, no waiter; same as the original section E)"
timeout 60 python3 ../futex_lab.py e; echo "exit=$?"
echo "### X1: x1_robust_waiter.py x1a x1b (owner dies while a waiter is blocked)"
timeout 60 python3 ./x1_robust_waiter.py x1a x1b; echo "exit=$?"

echo "### X2: strace and gcc"
for t in strace gcc; do printf '%s: ' "$t"; command -v "$t"; echo "command -v exit=$?"; done
dpkg-query -W strace gcc; echo "dpkg-query exit=$?"

echo "### X3: ps -L and top -H on a 2-thread Python process"
python3 ./x3_two_threads.py > /tmp/t200-x3.$$ &
PYPID=$!
i=0; while [ ! -s /tmp/t200-x3.$$ ] && [ $i -lt 100 ]; do sleep 0.1; i=$((i+1)); done
echo "shell \$! = $PYPID"
cat /tmp/t200-x3.$$
echo "--- ps -L -o pid,lwp,comm -p $PYPID"
ps -L -o pid,lwp,comm -p "$PYPID"
echo "--- ps -L -p $PYPID (default columns)"
ps -L -p "$PYPID"
echo "--- top -H -b -n1 -w 200 -p $PYPID"
top -H -b -n1 -w 200 -p "$PYPID"
echo "top exit=$?"
kill "$PYPID"; wait "$PYPID" 2>/dev/null; rm -f /tmp/t200-x3.$$

echo "### X4: zcat /usr/share/doc/python3.12/changelog.Debian.gz | head -60"
zcat /usr/share/doc/python3.12/changelog.Debian.gz | head -60
echo "### X4: every entry header in the file (grep -n '^python3.12 (')"
zcat /usr/share/doc/python3.12/changelog.Debian.gz | grep -n '^python3.12 ('

echo "### X5: /etc/ssl/openssl.cnf protocol, cipher and system_default lines"
echo "OPENSSL_CONF=${OPENSSL_CONF-unset}"
grep -n -i -E 'MinProtocol|MaxProtocol|CipherString|SECLEVEL|system_default|ssl_conf' /etc/ssl/openssl.cnf; echo "grep exit=$?"
echo "### X5: libssl3t64 changelog lines on security level"
zcat /usr/share/doc/libssl3t64/changelog.Debian.gz | grep -n -i -E 'seclevel|security level|security_level'; echo "grep exit=$?"
echo "### X5: libssl3t64 changelog, installed entry header, then lines 568-583 and 643-661 (sed -n)"
zcat /usr/share/doc/libssl3t64/changelog.Debian.gz | sed -n '1p'
echo "---"
zcat /usr/share/doc/libssl3t64/changelog.Debian.gz | sed -n '568,583p'
echo "---"
zcat /usr/share/doc/libssl3t64/changelog.Debian.gz | sed -n '643,661p'
echo "### X5: x5_tls_floor.py"
timeout 60 python3 ./x5_tls_floor.py; echo "exit=$?"
