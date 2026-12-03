#!/bin/sh
# Reproduces the macOS traces of 2026-12-03 (Bun 1.4.5, macOS arm64, System Integrity Protection on, no root).
# Bun's signature allows DYLD_INSERT_LIBRARIES (allow-dyld-environment-variables, disable-library-validation),
# so a small interposing library can log the calls Bun makes. Nothing is uploaded: crash reports go to a fake curl.
set -u
here=$(cd "$(dirname "$0")" && pwd); bun=${BUN:-bun}; work=$(mktemp -d)
clang -dynamiclib -O2 -o "$work/libtrace.dylib" "$here/trace.c" && codesign -s - -f "$work/libtrace.dylib" 2>/dev/null
cd "$work" && dd if=/dev/urandom of=src.bin bs=1m count=64 2>/dev/null
echo "== Bun.write file to file"; DYLD_INSERT_LIBRARIES="$work/libtrace.dylib" "$bun" "$here/copy.js" 2>&1
echo "== kevent64 with a 50 ms timer"; TRACE_KEVENT=1 DYLD_INSERT_LIBRARIES="$work/libtrace.dylib" "$bun" "$here/timer.js" 2>&1 | grep -v "timeout=0.000000000s) = 0 after 0.0"
mkdir -p fakebin case && cp "$here/fake-curl.sh" fakebin/curl && chmod +x fakebin/curl
crash() { rm -f curl.log case/bunfig.toml; label=""; [ "$1" = telemetry ] && { printf 'telemetry = false\n' > case/bunfig.toml; label="telemetry = false in bunfig.toml"; }; shift
  (cd case && env -i HOME="$HOME" PATH="$work/fakebin:/usr/bin:/bin" CURL_LOG="$work/curl.log" "$@" "$bun" "$here/crash.ts" >/dev/null 2>&1) 2>/dev/null; sleep 3
  printf '%-52s upload tried: %s\n' "${label:-${*:-default (nothing set)}}" "$([ -s curl.log ] && echo yes || echo no)"; }
echo "== crash-report upload (fake curl)"
crash - ; crash - DO_NOT_TRACK=1; crash - DO_NOT_TRACK=true; crash - DO_NOT_TRACK=0; crash telemetry
crash - BUN_ENABLE_CRASH_REPORTING=0; crash - BUN_ENABLE_CRASH_REPORTING=1 DO_NOT_TRACK=1; crash - BUN_CRASH_REPORT_URL=
crash - DO_NOT_TRACK=1 BUN_CRASH_REPORT_URL=http://127.0.0.1:9; crash - BUN_ENABLE_CRASH_REPORTING=0 BUN_CRASH_REPORT_URL=http://127.0.0.1:9
