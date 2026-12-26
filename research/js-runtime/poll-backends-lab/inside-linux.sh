#!/bin/sh
# Runs inside the container. Usage: inside-linux.sh <output folder under /lab/linux>
# /lab is this folder; /cpl is ../callback-path-lab and /tl is ../ticks-lab (both read-only).
set -u
OUT=/lab/linux/$1
mkdir -p "$OUT"
cd /lab
# System calls to print. A leading ? means "skip this name if this CPU type does not have it".
TR='epoll_create1,epoll_ctl,epoll_pwait,?epoll_pwait2,?epoll_wait,io_uring_setup,io_uring_enter,io_uring_register,eventfd2,socket,bind,listen,accept4,?accept,connect,read,write,writev,shutdown,close,openat,pread64,statx,?newfstatat,?fstat'
ST="strace -f -tt -T -s 120 -e trace=$TR"

{
  echo "node: $(node -v)"; echo "libuv: $(node -p process.versions.uv)"; echo "kernel: $(uname -srm)"
  echo "distribution: $(. /etc/os-release; echo "$PRETTY_NAME")"; echo "strace: $(strace -V | head -1)"
  grep -E '^Seccomp:' /proc/self/status
} > "$OUT/versions.txt"

wait_listening() { until grep -q listening "$1" 2>/dev/null; do sleep 0.1; done; }

# (a) one TCP server, one chunk
$ST -o "$OUT/strace-tcp-one-chunk.txt" node tcp-one-chunk.cjs 47001 > "$OUT/tcp-one-chunk-stdout.txt" 2> "$OUT/tcp-one-chunk-stderr.txt" &
wait_listening "$OUT/tcp-one-chunk-stdout.txt"; sleep 0.5
node tcp-client.cjs 47001 > "$OUT/tcp-client-stdout.txt" 2>&1
wait

# (c) the poll timeout in three states
$ST -o "$OUT/strace-poll-timeout.txt" node poll-timeout.cjs 47002 > "$OUT/poll-timeout-stdout.txt" 2> "$OUT/poll-timeout-stderr.txt" &
wait_listening "$OUT/poll-timeout-stdout.txt"; sleep 0.5
node -e "require('net').connect(47002,'127.0.0.1').on('error',()=>{}).resume()"
wait

# (d) one fs.readFile and one fs.stat: default, then with UV_USE_IO_URING=1
$ST -o "$OUT/strace-read-file.txt" node read-file.cjs > /dev/null 2> "$OUT/read-file-stderr.txt"
UV_USE_IO_URING=1 $ST -o "$OUT/strace-read-file-uv-use-io-uring-1.txt" node read-file.cjs > /dev/null 2> "$OUT/read-file-uv-use-io-uring-1-stderr.txt"

# (b) the macOS native-stack script, unchanged; then the same callbacks with the stack printed by gdb,
#     and the connect() results of that script
node /cpl/native-stacks.cjs > "$OUT/native-stacks-output.txt" 2>&1
gdb -q -batch -x stacks.gdb --args node stacks-for-gdb.cjs > "$OUT/stacks-by-gdb-output.txt" 2>&1
strace -f -tt -T -e trace=connect,shutdown -o "$OUT/strace-stacks-connect.txt" node stacks-for-gdb.cjs > /dev/null 2>&1

# loop iterations while a 50 ms timer is pending (the script of the ticks lab, unchanged)
node /tl/loop-count.cjs > "$OUT/loop-count-output.txt" 2>&1

# Item 3 (the uv_write path), only in the run without the system-call filter
if [ "$1" = seccomp-unconfined ]; then
  W=/lab/uv-write/linux
  mkdir -p "$W"
  cd /lab/uv-write
  export NO_NATIVE_REPORT=1
  WT='write,writev,sendmsg,read,epoll_ctl,epoll_pwait,io_uring_enter,accept4,shutdown,close'
  # 3a. the 64 MiB write: plain, under gdb (stacks), and the server alone under strace
  node big-write.cjs both 47003 > "$W/big-write-output.txt" 2>&1
  gdb -q -batch -x /lab/stacks.gdb --args node big-write.cjs both 47004 > "$W/big-write-stacks-by-gdb.txt" 2>&1
  strace -f -tt -T -s 60 -e trace=$WT -o "$W/strace-big-write-server.txt" node big-write.cjs server 47005 > "$W/big-write-server-stdout.txt" 2> "$W/big-write-server-stderr.txt" &
  wait_listening "$W/big-write-server-stdout.txt"
  node big-write.cjs client 47005 > "$W/big-write-client-output.txt" 2>&1
  wait
  # 3b. a write that carries a handle over the IPC channel: plain, under gdb, under strace
  node ipc-send-handle.cjs > "$W/ipc-send-handle-output.txt" 2>&1
  gdb -q -batch -x /lab/stacks.gdb --args node ipc-send-handle.cjs > "$W/ipc-send-handle-stacks-by-gdb.txt" 2>&1
  strace -tt -T -s 60 -e trace=$WT -o "$W/strace-ipc-send-handle.txt" node ipc-send-handle.cjs > /dev/null 2>&1
  # 3c. the race on TCP: plain (counts only), then under gdb (a stack for every MARK line, if a case C happens)
  node race-write.cjs 30 > "$W/race-write-output.txt" 2>&1
  node race-write.cjs 100 8192,16384,32768 > "$W/race-write-large-sizes-output.txt" 2>&1
  node race-write.cjs 100 4096,6144,8192 > "$W/race-write-mid-sizes-output.txt" 2>&1
  gdb -q -batch -x /lab/stacks.gdb --args node race-write.cjs 30 4096,8192,16384 > "$W/race-write-stacks-by-gdb.txt" 2>&1
  strace -tt -T -s 30 -e trace=write,epoll_pwait,io_uring_enter -o "$W/strace-race-write.txt" node race-write.cjs 30 6144,8192 > "$W/race-write-under-strace-output.txt" 2>&1
  unset NO_NATIVE_REPORT
  cd /lab
fi
echo "done: $OUT"
