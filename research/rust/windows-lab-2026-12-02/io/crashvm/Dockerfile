# crashvm:1 = Ubuntu 24.04 + QEMU (x86-64 system emulator) + an Ubuntu guest kernel + busybox + e2fsprogs.
# Used by the T-77 crash test: a guest VM writes, the host kills the QEMU process (the whole VM), then boots it again.
FROM ubuntu:24.04
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends qemu-system-x86 linux-image-virtual busybox-static e2fsprogs \
 && rm -rf /var/lib/apt/lists/*