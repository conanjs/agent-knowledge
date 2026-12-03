#!/usr/bin/env bash
# Builds the committed excerpt files from the full lab outputs (not committed: heap dumps, recordings, full dumps).
set -euo pipefail
R=/d/Company/labs-windows/round-1203/r1-t116/out
D=/d/Company/ak-wt/r1-t116/research/java/troubleshooting/out
mkdir -p "$D"
cp "$R/win64-jdk21.log" "$D/diagnose-win64-jdk21.log"
cp "$R/linux-jdk21.log" "$D/diagnose-linux-jdk21.log"
cp "$R/linux-jdk25.log" "$D/diagnose-linux-jdk25.log"
cp "$R/ctr-jdk21.log" "$D/container-jdk21.log"

ex() { # run-dir, label
  local d=$1
  echo "### $2"
  echo
  echo "--- 1-histogram/histo-1.txt (first 9 rows)"; sed -n 1,11p "$d/1-histogram/histo-1.txt"
  echo "--- 1-histogram/histo-2.txt (first 9 rows)"; sed -n 1,11p "$d/1-histogram/histo-2.txt"
  echo "--- 1-histogram/jfr-dump-singular.txt"; cat "$d/1-histogram/jfr-dump-singular.txt"
  echo "--- 1-histogram/old-object-samples.txt (first event whose path reaches LeakLab.SESSIONS)"
  awk '/^jdk.OldObjectSample/ { if (buf ~ /SESSIONS : java.lang.Class/) { print buf; done = 1; exit } buf = "" } { buf = buf $0 "\n" }' "$d/1-histogram/old-object-samples.txt"
  echo "--- 1-histogram/heap-dump.txt"; cat "$d/1-histogram/heap-dump.txt"
  for c in 2-heap-oom 3-exit-on-oom 4-jfr-after-oom 5-direct-oom; do echo "--- $c/app.txt"; grep -v -E '^\[[0-9.]+s\]\[info\]\[jfr,startup\] *$' "$d/$c/app.txt"; done
  echo "--- 4-jfr-after-oom/recordings (name and size)"; for f in "$d"/4-jfr-after-oom/recordings/*.jfr; do [ -e "$f" ] && echo "$(basename "$f") $(wc -c < "$f") bytes"; done; true
  echo "--- 6-nmt/app.txt (first line) and heap-info.txt (collector line)"; sed -n 1p "$d/6-nmt/app.txt"; sed -n 2p "$d/6-nmt/heap-info.txt"
  echo "--- 6-nmt/summary-diff.txt (Total, Java Heap and Other)"; grep -E 'Total|Java Heap|Other' "$d/6-nmt/summary-diff.txt" | sed 's/^ *//'
  echo "--- 7-deadlock/thread-print.txt (from the first deadlock report)"; sed -n '/^Found one Java-level deadlock/,$p' "$d/7-deadlock/thread-print.txt"
  echo "--- 7-deadlock/thread-print-l.txt (a ReentrantLock thread)"; awk '/^"ship-invoices-then-ledger" #/ { p = 1 } p { print } p && /Locked ownable/ { getline; print; exit }' "$d/7-deadlock/thread-print-l.txt"
  echo "--- 8-starvation/app.txt"; cat "$d/8-starvation/app.txt"
  echo "--- 8-starvation/dump-1.txt (orders-pool-1)"; cat "$d/8-starvation/orders-pool-1-1.txt"
  echo "--- 9-virtual: lines naming vt-request- in thread-print.txt and threads.json"
  echo "thread-print.txt: $(grep -c -F '"vt-request-' "$d/9-virtual/thread-print.txt" || true)"
  echo "threads.json: $(grep -c -F '"vt-request-' "$d/9-virtual/threads.json")"
  echo "--- 9-virtual/threads.json (entry of vt-request-0)"; sed -n '/"name": "vt-request-0"/,/^ *}/p' "$d/9-virtual/threads.json" | head -16
  echo "--- 9-virtual/help-dump-to-file.txt"; cat "$d/9-virtual/help-dump-to-file.txt"
  echo
}
{
  echo "# Excerpts of the 2026-12-03 runs of diagnose.sh (full PASS/FAIL logs: diagnose-*.log)"
  echo
  ex "$R/win64-jdk21" "Windows 11 x64 native (Smart App Control off), Temurin 21.0.13.1+2"
  ex "$R/linux-jdk21-mnt/run" "Linux x86-64 container eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0, --memory=512m"
  ex "$R/linux-jdk25-mnt/run" "Linux x86-64 container eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec, --memory=512m"
} > "$D/diagnose-excerpts.txt"

C=$R/ctr-jdk21
{
  echo "# Excerpts of the 2026-12-03 run of container.sh on eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0 (full PASS/FAIL log: container-jdk21.log)"
  echo
  echo "--- A-limits/settings.txt"; sed -n '1,16p' "$C/A-limits/settings.txt"
  for p in default 75 100; do echo "--- A-limits/flags-$p.txt"; cat "$C/A-limits/flags-$p.txt"; done
  for c in B-heap-default C-heap-75 C-heap-100 D-heap-1g E-direct G-wrapper; do
    echo "--- $c/out.txt (last 8 lines)"; tail -8 "$C/$c/out.txt"
    echo "--- $c/state.txt"; sed -E 's/Id=[0-9a-f]+ //' "$C/$c/state.txt"
  done
  echo "--- F-kill/state.txt"; sed -E 's/Id=[0-9a-f]+ //' "$C/F-kill/state.txt"
  echo "--- G-wrapper/java.txt (last 2 lines)"; tail -2 "$C/G-wrapper/java.txt"
  echo "--- H-exec/jcmd-l.txt"; cat "$C/H-exec/jcmd-l.txt"
  echo "--- H-exec/summary-diff.txt (Total, Java Heap and Other)"; grep -E 'Total|Java Heap|Other' "$C/H-exec/summary-diff.txt" | sed 's/^ *//'
  echo "--- H-exec/heap-info.txt"; cat "$C/H-exec/heap-info.txt"
  echo "--- H-exec/memory-current.txt"; cat "$C/H-exec/memory-current.txt"
  echo "--- H-exec/stats.txt"; cat "$C/H-exec/stats.txt"
  echo "--- I-dmesg/lines.txt (kernel log lines for the D-heap-1g container)"; cat "$C/I-dmesg/lines.txt"
} > "$D/container-excerpts.txt"
ls -la "$D"
{
  echo
  echo "### First Linux container run of diagnose.sh (JDK 21 image above, 2026-12-03), case 6 before -XX:MaxDirectMemorySize=128m was added"
  echo "--- 6-nmt/app.txt"
  cat "$R/old/linux-jdk21-mnt/run/6-nmt/app.txt"
  echo "--- the same run's log right after the timeout (jcmd ran against the exited JVM)"
  grep -m1 -A1 "timeout waiting for" "$R/old/linux-jdk21.log"
} >> "$D/diagnose-excerpts.txt"
