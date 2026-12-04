#!/bin/sh
# Runs inside golang:1.27.4, --network none. The original lab folder is mounted
# read-only at /lab (so /lab/t200-rerun is this folder). $1 = smoke | main.
cp -r /lab /tmp/work && cd /tmp/work && cp t200-rerun/main.go main.go && rm -rf t200-rerun
echo "== go version"; go version
echo "== go env GOVERSION GOOS GOARCH GOFLAGS GOTOOLCHAIN"; go env GOVERSION GOOS GOARCH GOFLAGS GOTOOLCHAIN
echo "== main.go differs from the original lab's only by the notify modes:"; diff /lab/main.go main.go | head -60
[ "$1" = smoke ] && { go vet ./... && echo "vet ok"; exit 0; }

echo "== build: go build -cover -coverpkg=covlab/... -o /tmp/app ."
go build -cover -coverpkg=covlab/... -o /tmp/app . && echo "build ok"

echo "== G1: GOCOVERDIR names a directory that does not exist"
echo "-- before: ls -ld /tmp/missing"; ls -ld /tmp/missing 2>&1; echo "ls exit=$?"
GOCOVERDIR=/tmp/missing /tmp/app -mode a > /tmp/g1.out 2> /tmp/g1.err; echo "-- GOCOVERDIR=/tmp/missing /tmp/app -mode a: exit=$?"
echo "-- stdout:"; cat /tmp/g1.out
echo "-- stderr:"; cat /tmp/g1.err
echo "-- after: ls -ld /tmp/missing"; ls -ld /tmp/missing 2>&1; echo "ls exit=$?"
echo "-- covmeta/covcounters files anywhere under /tmp and /tmp/work:"; find /tmp -name 'cov*.*' -newer /tmp/app 2>/dev/null | grep -E 'covmeta|covcounters' || echo "(none)"
echo "-- relative: GOCOVERDIR=missing-rel (cwd /tmp/work)"
GOCOVERDIR=missing-rel /tmp/app -mode a > /tmp/g1r.out 2> /tmp/g1r.err; echo "exit=$?"
echo "-- stdout:"; cat /tmp/g1r.out
echo "-- stderr:"; cat /tmp/g1r.err
echo "-- after: ls -ld missing-rel"; ls -ld missing-rel 2>&1; echo "ls exit=$?"
echo "-- control: mkdir /tmp/missing, then the same run"
mkdir /tmp/missing && GOCOVERDIR=/tmp/missing /tmp/app -mode a; echo "exit=$? files: $(ls /tmp/missing | tr '\n' ' ')"

D=/tmp/cov; mkdir -p $D
# start <mode> <dir>: run the binary in the background and wait (up to 5 s) until it printed "ready"
# or 1 s for the sleep mode, then send SIGTERM and report exit status and files.
term() {
  mkdir $D/$1
  GOCOVERDIR=$D/$1 /tmp/app -mode $1 > $D/$1.log 2>&1 & P=$!
  if [ "$1" = sleep ]; then sleep 1; else
    i=0; while [ $i -lt 50 ] && ! grep -q '^ready$' $D/$1.log; do sleep 0.1; i=$((i+1)); done
    echo "-- ready seen after $i polls of 0.1 s (50 = not seen)"
  fi
  kill -TERM $P; wait $P; rc=$?
  echo "-- mode=$1 SIGTERM exit=$rc files: $(ls $D/$1 | tr '\n' ' ')"
  echo "-- covmeta files: $(ls $D/$1 | grep -c '^covmeta')  covcounters files: $(ls $D/$1 | grep -c '^covcounters')"
  echo "-- program output:"; cat $D/$1.log
  if ls $D/$1 | grep -q '^covcounters'; then echo "-- covdata percent:"; go tool covdata percent -i=$D/$1
    echo "-- textfmt lines of main.go for the notify case (count > 0 = ran):"; go tool covdata textfmt -i=$D/$1 -o /dev/stdout | grep -E '^mode:|main.go:(5[6-9]|6[0-9]|7[0-5])\.'
  fi
}
echo "== G2 control: default SIGTERM handling (mode sleep, as the original lab's STEP 5)"; term sleep
echo "== G2a: SIGTERM caught with signal.NotifyContext, then main returns"; term notify-return
echo "== G2b: SIGTERM caught with signal.NotifyContext, then os.Exit(3)"; term notify-exit
echo "== done"
