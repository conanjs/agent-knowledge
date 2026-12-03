#!/bin/bash
# Host side of the T-77 crash test, run inside crashvm:1 with the io/ folder at /lab and a tmpfs at /work.
# For each trial: a fresh ext4 disk holding version 0, boot the guest writer, wait DMIN to DMAX s (random; default 1 to 4),
# kill -9 the QEMU process (the whole VM), boot the same disk again in check mode.
set -u
MODE=$1; TRIALS=$2; DMIN=${3:-1}; DMAX=${4:-4}
KERNEL=$(ls /boot/vmlinuz-* | head -1)
QEMU=(qemu-system-x86_64 -accel tcg -machine pc -m 256 -smp 1 -nographic -no-reboot -kernel "$KERNEL" -drive file=/work/disk.img,format=raw,if=virtio)
ARGS="root=/dev/vda rw rootfstype=ext4 console=ttyS0 init=/init panic=-1 quiet"
for t in $(seq 1 "$TRIALS"); do
  rm -rf /work/rootfs /work/disk.img
  mkdir -p /work/rootfs/bin /work/rootfs/proc /work/rootfs/dev /work/rootfs/sys /work/rootfs/tmp
  cp /usr/bin/busybox /work/rootfs/bin/busybox; ln -s busybox /work/rootfs/bin/sh
  cp /lab/i12_crash_replace /work/rootfs/crash; cp /lab/crashvm/init /work/rootfs/init; chmod 755 /work/rootfs/crash /work/rootfs/init
  /lab/i12_crash_replace init /work/rootfs/data > /dev/null
  mkfs.ext4 -q -d /work/rootfs /work/disk.img 128M > /dev/null 2>&1
  start=$(date +%s.%N); : > /work/run.log; : > /work/check.log
  "${QEMU[@]}" -append "$ARGS crashmode=$MODE" < /dev/null > /work/run.log 2>&1 &
  QPID=$!
  started=no; for i in $(seq 1 1500); do grep -aq "writer $MODE started" /work/run.log && { started=yes; break; }; sleep 0.2; done
  D=$(shuf -i $DMIN-$DMAX -n 1); sleep "$D"
  kill -9 "$QPID"; wait "$QPID" 2>/dev/null
  boot=$(awk -v s="$start" -v e="$(date +%s.%N)" 'BEGIN{printf "%.0f", e-s}')
  LAST=$(grep -aE "^(durable|written) [0-9]+" /work/run.log | tail -1 | tr -d '\r')
  timeout 600 "${QEMU[@]}" -append "$ARGS crashmode=check" < /dev/null > /work/check.log 2>&1
  echo "trial $t mode=$MODE: writer started: $started; killed ${D} s after that (${boot} s after QEMU started); last writer line before the kill: '${LAST:-none}'"
  grep -a -E "^(check:|guest dmesg:)" /work/check.log | tr -d '\r' | sed 's/^/  /'
  grep -aq "^check:" /work/check.log || { echo "  no check line; last lines of the check boot:"; tail -5 /work/check.log | tr -d '\r' | sed 's/^/    /'; }
done