#!/bin/sh
# T-34 root-only traces on macOS. Run as the normal user: sudo asks for the admin password once.
# System Integrity Protection stays as it is; dtrace and dtruss are tried and their result is recorded either way.
set -u
bun=$HOME/.bun/bin/bun; here=${WORK:-$(cd "$(dirname "$0")" && pwd)}; out=${OUT:-$here/root}
rm -rf "$out"; mkdir -p "$out"
sudo -v || { echo "sudo failed"; exit 1; }
cd "$here" || exit 1
csrutil status > "$out/csrutil.txt" 2>&1; sw_vers > "$out/sw_vers.txt"; "$bun" --revision > "$out/bun-revision.txt"

echo "== 1. fs_usage -f filesys during Bun.write file-to-file copies"
sudo fs_usage -w -f filesys -t 10 bun > "$out/fs_usage-copy.txt" 2>&1 &
sleep 2; "$bun" copy.js > "$out/copy-stdout.txt" 2>&1; wait
grep -i -E "clone|copyfile|new\.bin|src\.bin" "$out/fs_usage-copy.txt" | cut -c1-160 | head -25

echo "== 2. fs_usage (all classes) during a 50 ms timer"
sudo fs_usage -w -t 6 bun > "$out/fs_usage-timer.txt" 2>&1 &
sleep 2; "$bun" timer.js > "$out/timer-stdout.txt" 2>&1; wait
grep -i -E "kevent|kqueue" "$out/fs_usage-timer.txt" | cut -c1-160 | head -10
cat "$out/timer-stdout.txt"

echo "== 3. dtrace on kevent64 while bun runs the timer"
sudo dtrace -q -n 'syscall::kevent64:entry /execname == "bun"/ { self->t = timestamp; } syscall::kevent64:return /self->t/ { printf("kevent64 returned %d after %d us\n", arg0, (timestamp - self->t) / 1000); self->t = 0; }' -c "$bun $here/timer.js" > "$out/dtrace-kevent.txt" 2>&1
head -15 "$out/dtrace-kevent.txt"

echo "== 4. dtruss on Bun.write"
sudo dtruss -f "$bun" "$here/copy.js" > "$out/dtruss-copy.txt" 2>&1
grep -i -E "clone|copyfile|kevent|error|integrity|not permitted|failed" "$out/dtruss-copy.txt" | cut -c1-160 | head -12

sudo chown -R "$(id -un)" "$out" "$here/new.bin" 2>/dev/null
echo "== done; outputs in $out"
