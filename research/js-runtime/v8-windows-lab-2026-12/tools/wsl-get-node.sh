#!/usr/bin/env bash
# wsl-get-node.sh: downloads the Linux x64 Node.js builds for the T-55 runs into the WSL home, checks each tarball
# against the SHASUMS256.txt published next to it, and unpacks it in its own new folder.
#   ~/node-pc/node-v24.22.3-linux-x64-pointer-compression  (unofficial-builds.nodejs.org, the E9 build)
#   ~/node-lab/node-v24.22.1-linux-x64                       (nodejs.org/dist, the E2 build, native here)
#   ~/node-lab/node-v24.22.3-linux-x64                       (nodejs.org/dist, same version as E9, compression off)
set -euo pipefail
get() { # dir base-url file
  local dir="$1" url="$2" file="$3"
  mkdir -p "$dir"; cd "$dir"
  [ -f "$file" ] || curl -fsSLO "$url/$file"
  curl -fsSL "$url/SHASUMS256.txt" -o "SHASUMS256-${file%.tar.xz}.txt"
  echo "== $file"
  grep " $file\$" "SHASUMS256-${file%.tar.xz}.txt" | sha256sum -c -
  sha256sum "$file"
  rm -rf "${file%.tar.xz}"; tar -xJf "$file"
  "./${file%.tar.xz}/bin/node" -p '`${process.version} V8 ${process.versions.v8} ${process.arch} pc=${process.config.variables.v8_enable_pointer_compression} sandbox=${process.config.variables.v8_enable_sandbox}`'
}
get ~/node-pc https://unofficial-builds.nodejs.org/download/release/v24.22.3 node-v24.22.3-linux-x64-pointer-compression.tar.xz
get ~/node-lab https://nodejs.org/dist/v24.22.1 node-v24.22.1-linux-x64.tar.xz
get ~/node-lab https://nodejs.org/dist/v24.22.3 node-v24.22.3-linux-x64.tar.xz
