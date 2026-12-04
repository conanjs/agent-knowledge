#!/bin/bash
# T-200 L10 image preparation. Runs on the Windows host in Git Bash. Downloads nothing.
# 1. checks the local rancher/k3s image digest;
# 2. rebuilds the pod image from the original lab's image/ folder, tagged t200-l10-busybox:lab;
# 3. exports the pause and CoreDNS images that k3s pulled on 2026-12-03 from the old d1-k3s data
#    volume (read-only mount, copied into a tmpfs, read by a throwaway containerd), because k3s
#    would otherwise pull them from Docker Hub;
# 4. saves all three as tar files in cache/images/ (git-ignored), which run.sh mounts as the k3s
#    air-gap image folder so they are imported before any pod starts.
# Usage: bash prep-images.sh > out/01-prep-images.txt 2>&1
set -u
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1
K3S=rancher/k3s:v1.36.7-k3s1
OLDVOL=c1b55c33bc00043a401a2c608a0fd544f04fdf801928ab7c13028ba88d0b8281   # /var/lib/rancher/k3s of the old d1-k3s container
run() { echo "\$ $*"; "$@"; echo "exit=$?"; }
mkdir -p cache/images

echo "# 1. local k3s image"
run docker image inspect $K3S --format '{{.Id}} {{json .RepoDigests}} size={{.Size}} created={{.Created}}'

echo "# 2. pod image, built from the original lab's image/ folder"
run cat ../image/Dockerfile
run docker build -t t200-l10-busybox:lab ../image
run docker image inspect t200-l10-busybox:lab --format '{{.Id}} size={{.Size}}'

echo "# 3. pause and CoreDNS images from the old d1-k3s volume (mounted read-only)"
run docker volume inspect $OLDVOL --format '{{.Name}} {{.CreatedAt}} {{.Mountpoint}}'
run docker run --rm --name t200-l10-export --privileged --tmpfs /work:size=512m \
  -v $OLDVOL:/old:ro -v "$(pwd -W)/cache/images:/out" --entrypoint /bin/sh $K3S -c '
set -u
mkdir -p /work/root /work/state
cp -a /old/agent/containerd/io.containerd.content.v1.content /old/agent/containerd/io.containerd.metadata.v1.bolt /work/root/
containerd --root /work/root --state /work/state --address /work/state/c.sock > /work/containerd.log 2>&1 &
for i in $(seq 1 30); do [ -S /work/state/c.sock ] && break; sleep 1; done
C="ctr -a /work/state/c.sock -n k8s.io"
echo "images in the old store:"; $C images ls -q
for ref in $($C images ls -q | grep -E "^docker.io/rancher/mirrored-(pause|coredns-coredns):"); do
  f=/out/$(echo "$ref" | sed "s#.*/##; s#:#_#").tar
  echo "export $ref -> $f"; $C images export --platform linux/amd64 "$f" "$ref"; echo "exit=$?"
  $C images ls | grep -F "$ref "
done'
run docker save -o cache/images/t200-l10-busybox_lab.tar t200-l10-busybox:lab
run ls -l cache/images
run sha256sum cache/images/*.tar
