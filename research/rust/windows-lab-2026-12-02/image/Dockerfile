# rustlab-bp:1 = rustlab:1 (Rust 1.100.0 lab) + strace and procps (syscall traces, process states)
# + git and ca-certificates (cargo-deny clones the RustSec advisory database with the git CLI)
FROM rustlab:1
RUN apt-get update \
 && apt-get install -y --no-install-recommends strace procps git ca-certificates \
 && rm -rf /var/lib/apt/lists/*