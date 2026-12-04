#!/bin/sh
# T-200 lab L5-dl, cases D6 and D8 (Git Bash on Windows 11, Docker Desktop).
# Images: denoland/deno:debian-2.9.8 and denoland/deno:distroless-2.9.8 (pulled once, see out/pull-images.txt),
# denoland/deno:alpine-2.9.8 (already local). Every container and build runs with --network none,
# builds with --pull=false. The denort zip is read from $DENORT_DIR (outside the repository).
# Usage, from this folder:
#   sh run.sh smoke|d6 > out/<stage>.txt 2>&1
#   DENORT_DIR=<dir> sh run.sh d8dl > out/d8dl.txt 2>&1   (the one download of D8)
#   DENORT_DIR=<dir> sh run.sh d8   > out/d8.txt 2>&1
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"
ALP=denoland/deno:alpine-2.9.8
DEB=denoland/deno:debian-2.9.8
DIS=denoland/deno:distroless-2.9.8
B="docker build --pull=false --network none --progress=plain"
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
inspect() { run docker image inspect "$1" --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}} size={{.Size}}{{println}}Config={{json .Config}}'; }
# fetch http://localhost:8000/ from a sidecar that shares the container's network namespace (no network otherwise)
probe() { run docker run --rm --name t200-deno-probe --network "container:$1" $ALP eval 'const r = await fetch("http://localhost:8000/"); console.log(r.status, await r.text())'; }
case "$1" in
smoke)
  echo "## docker"; docker version --format 'server {{.Server.Version}}'; docker buildx version; echo
  for i in $ALP $DEB $DIS; do inspect $i; done
  run docker run --rm --name t200-deno-smoke1 --network none $DEB --version
  run docker run --rm --name t200-deno-smoke2 --network none $DIS --version
  ;;
d6)
  echo "## D6a: Debian image, the deno user and the default user"
  run docker run --rm --name t200-deno-d6a --network none $DEB id deno
  run docker run --rm --name t200-deno-d6a --network none $DEB id
  run docker run --rm --name t200-deno-d6a --network none $DEB sh -c 'cat /etc/debian_version; grep -n deno /etc/passwd /etc/group; stat -c "%U:%G %a %n" /deno-dir'
  run docker run --rm --name t200-deno-d6a --network none $DEB eval 'console.log(Deno.uid(), Deno.gid())'
  echo "## D6a: the Debian entrypoint script and the ci subcommand"
  run docker run --rm --name t200-deno-d6a --network none $DEB ci --help
  echo "## D6b: distroless image, users and DENO_DIR (no shell: read through deno eval)"
  run docker run --rm --name t200-deno-d6b --network none $DIS eval 'console.log(Deno.uid(), Deno.gid())'
  run docker run --rm --name t200-deno-d6b --network none $DIS eval 'console.log(Deno.readTextFileSync("/etc/passwd")); console.log(Deno.readTextFileSync("/etc/group"))'
  run docker run --rm --name t200-deno-d6b --network none $DIS eval 'const s = Deno.statSync("/deno-dir"); console.log("/deno-dir uid", s.uid, "gid", s.gid, "mode", (s.mode & 0o7777).toString(8))'
  run docker run --rm --name t200-deno-d6b --network none --entrypoint sh $DIS -c 'echo shell'
  echo "## D6b: the distroless entrypoint passes arguments straight to deno"
  run docker run --rm --name t200-deno-d6b --network none $DIS ci --help
  echo "## D6c: --user deno on the distroless image, no build"
  run docker run --rm --name t200-deno-d6c --network none --user deno $DIS --version
  echo "## D6d: build FROM distroless with USER deno (d6/Dockerfile.distroless-user-deno), context ../app"
  run $B -f d6/Dockerfile.distroless-user-deno -t t200-deno-d6:user-deno ../app
  run docker image inspect t200-deno-d6:user-deno --format 'User={{json .Config.User}}'
  docker rm -f t200-deno-d6d >/dev/null 2>&1
  run docker run -d --name t200-deno-d6d --network none t200-deno-d6:user-deno
  run docker inspect --format 'status={{.State.Status}} exit={{.State.ExitCode}} error={{json .State.Error}}' t200-deno-d6d
  docker rm -f t200-deno-d6d >/dev/null 2>&1
  echo "## D6e: build FROM distroless with a numeric USER 1000:1000 (d6/Dockerfile.distroless-numeric), context ../app"
  run $B -f d6/Dockerfile.distroless-numeric -t t200-deno-d6:numeric ../app
  run docker image inspect t200-deno-d6:numeric --format 'User={{json .Config.User}}'
  docker rm -f t200-deno-d6e >/dev/null 2>&1
  run docker run -d --name t200-deno-d6e --network none t200-deno-d6:numeric
  sleep 3
  run docker inspect --format 'status={{.State.Status}} exit={{.State.ExitCode}}' t200-deno-d6e
  run docker top t200-deno-d6e -o uid,gid,args
  probe t200-deno-d6e
  run docker logs t200-deno-d6e
  docker rm -f t200-deno-d6e >/dev/null 2>&1
  ;;
d8dl)
  [ -n "$DENORT_DIR" ] || { echo "set DENORT_DIR"; exit 2; }
  U=https://github.com/denoland/deno/releases/download/v2.9.8
  echo "## D8 download into DENORT_DIR=$DENORT_DIR (outside the repository)"
  run ls -A "$DENORT_DIR"
  run curl -sSfL -o "$DENORT_DIR/denort-x86_64-unknown-linux-gnu.zip" -w 'http=%{http_code} bytes=%{size_download} url=%{url_effective}\n' "$U/denort-x86_64-unknown-linux-gnu.zip"
  run curl -sSfL -o "$DENORT_DIR/denort-x86_64-unknown-linux-gnu.zip.sha256sum" -w 'http=%{http_code} bytes=%{size_download}\n' "$U/denort-x86_64-unknown-linux-gnu.zip.sha256sum"
  run stat -c '%s bytes %n' "$DENORT_DIR/denort-x86_64-unknown-linux-gnu.zip"
  run cat "$DENORT_DIR/denort-x86_64-unknown-linux-gnu.zip.sha256sum"
  run sha256sum "$DENORT_DIR/denort-x86_64-unknown-linux-gnu.zip"
  echo "\$ (cd \$DENORT_DIR && sha256sum -c denort-x86_64-unknown-linux-gnu.zip.sha256sum)"
  (cd "$DENORT_DIR" && sha256sum -c denort-x86_64-unknown-linux-gnu.zip.sha256sum) 2>&1; echo "[exit $?]"; echo
  run unzip -l "$DENORT_DIR/denort-x86_64-unknown-linux-gnu.zip"
  ;;
d8)
  [ -n "$DENORT_DIR" ] || { echo "set DENORT_DIR"; exit 2; }
  echo "## D8: the original Dockerfile.compile and the copy used here"
  run diff -u ../app/Dockerfile.compile d8/Dockerfile.compile
  run sha256sum "$DENORT_DIR/denort-x86_64-unknown-linux-gnu.zip"
  echo "## D8: build offline, denort zip given as the named build context 'denort', app context ../app"
  run $B --build-context "denort=$(cd "$DENORT_DIR" && (pwd -W 2>/dev/null || pwd))" -f d8/Dockerfile.compile -t t200-deno-d8:compile ../app
  run docker image inspect t200-deno-d8:compile --format 'size={{.Size}} User={{json .Config.User}} Entrypoint={{json .Config.Entrypoint}}'
  docker rm -f t200-deno-d8 >/dev/null 2>&1
  run docker run -d --name t200-deno-d8 --network none t200-deno-d8:compile
  sleep 3
  run docker inspect --format 'status={{.State.Status}} exit={{.State.ExitCode}}' t200-deno-d8
  run docker logs t200-deno-d8
  probe t200-deno-d8
  run docker exec t200-deno-d8 sh -c 'echo shell'
  docker rm -f t200-deno-d8 >/dev/null 2>&1
  ;;
d6uid)
  echo "## D6e supplement: the process uid of the numeric-USER distroless container (docker top in d6 lacked the pid column)"
  docker rm -f t200-deno-d6e >/dev/null 2>&1
  run docker run -d --name t200-deno-d6e --network none t200-deno-d6:numeric
  sleep 3
  run docker top t200-deno-d6e -o pid,uid,gid,args
  docker rm -f t200-deno-d6e >/dev/null 2>&1
  ;;
d8b)
  echo "## D8b: why /server exits 127, and the same image with the glibc folder on the library path"
  run docker run --rm --name t200-deno-d8b1 --network none --entrypoint sh $ALP -c "ls /usr/local/lib/glibc | grep -E '^lib(dl|c|m|pthread|rt|gcc_s)\.'; ls -l /lib64; ls /lib /usr/lib | grep -c libdl"
  run docker run --rm --name t200-deno-d8b1 --network none --entrypoint /lib64/ld-linux-x86-64.so.2 $ALP --list /bin/deno
  docker rm -f t200-deno-d8b >/dev/null 2>&1
  run docker run -d --name t200-deno-d8b --network none -e LD_LIBRARY_PATH=/usr/local/lib/glibc t200-deno-d8:compile
  sleep 3
  run docker inspect --format 'status={{.State.Status}} exit={{.State.ExitCode}}' t200-deno-d8b
  run docker logs t200-deno-d8b
  probe t200-deno-d8b
  run docker top t200-deno-d8b -o pid,uid,gid,args
  docker rm -f t200-deno-d8b >/dev/null 2>&1
  ;;
*) echo "usage: sh run.sh smoke|d6|d6uid|d8dl|d8|d8b"; exit 2;;
esac
