#!/bin/sh
# Run inside golang:1.27.4 with this folder mounted read-only at /lab, --network none.
cp -r /lab /tmp/work && cd /tmp/work
D=/tmp/cov; rm -rf $D; mkdir -p $D
echo "== go version"; go version
echo "== go vet"; go vet ./... && echo "vet ok"
echo "== STEP 1: go build -cover -coverpkg=covlab/... -o /tmp/app ."
go build -cover -coverpkg=covlab/... -o /tmp/app . && echo "build ok"
echo "== STEP 2: three runs into one GOCOVERDIR"
mkdir $D/d1
GOCOVERDIR=$D/d1 /tmp/app -mode a; echo "exit=$?"
GOCOVERDIR=$D/d1 /tmp/app -mode b -name gopher; echo "exit=$?"
GOCOVERDIR=$D/d1 /tmp/app -mode b; echo "exit=$?"
echo "-- ls d1 (names only, hashes and pids vary)"; ls $D/d1
echo "-- covmeta files: $(ls $D/d1 | grep -c '^covmeta')  covcounters files: $(ls $D/d1 | grep -c '^covcounters')"
echo "== STEP 3: go tool covdata percent / func / textfmt -> go tool cover -func"
go tool covdata percent -i=$D/d1
go tool covdata func -i=$D/d1
go tool covdata textfmt -i=$D/d1 -o $D/d1.txt && echo "-- textfmt profile:" && cat $D/d1.txt
echo "-- go tool cover -func"; go tool cover -func=$D/d1.txt
echo "-- covdata percent -pkg=covlab/greet"; go tool covdata percent -i=$D/d1 -pkg=covlab/greet
echo "== STEP 4: a second directory, then merge"
mkdir $D/d2; GOCOVERDIR=$D/d2 /tmp/app -mode c -name x; echo "exit=$?"
go tool covdata percent -i=$D/d2
mkdir $D/merged; go tool covdata merge -i=$D/d1,$D/d2 -o $D/merged && echo "merge ok"
echo "-- ls merged"; ls $D/merged
echo "-- percent merged"; go tool covdata percent -i=$D/merged
echo "-- percent -i=d1,d2 (no merge step)"; go tool covdata percent -i=$D/d1,$D/d2
echo "-- subtract d1 minus d2, intersect d1 d2 (func view)"
mkdir $D/sub $D/int
go tool covdata subtract -i=$D/d1,$D/d2 -o $D/sub && go tool covdata func -i=$D/sub
go tool covdata intersect -i=$D/d1,$D/d2 -o $D/int && go tool covdata func -i=$D/int
echo "== STEP 5: how the process ends"
for m in panic exit1 fatal; do
  mkdir $D/$m; GOCOVERDIR=$D/$m /tmp/app -mode $m > $D/$m.log 2>&1; echo "-- mode=$m exit=$? files: $(ls $D/$m | tr '\n' ' ')"; head -2 $D/$m.log
done
mkdir $D/sigterm; GOCOVERDIR=$D/sigterm /tmp/app -mode sleep & P=$!; sleep 1; kill -TERM $P; wait $P; echo "-- mode=sleep killed by SIGTERM exit=$? files: $(ls $D/sigterm | tr '\n' ' ')"
echo "-- (SIGINT is not tried: a POSIX non-interactive shell starts background jobs with SIGINT ignored)"
echo "-- snapshot: WriteMetaDir+WriteCountersDir, then panic (default set-mode build)"
mkdir $D/snap $D/snapgocov; SNAPDIR=$D/snap GOCOVERDIR=$D/snapgocov /tmp/app -mode snapshot > $D/snap.log 2>&1; echo "exit=$? SNAPDIR files: $(ls $D/snap | tr '\n' ' ') GOCOVERDIR files: $(ls $D/snapgocov | tr '\n' ' ')"
head -3 $D/snap.log
echo "-- snapshot with a -covermode=atomic build"
go build -cover -covermode=atomic -coverpkg=covlab/... -o /tmp/app-atomic-snap .
mkdir $D/snap2 $D/snap2gocov; SNAPDIR=$D/snap2 GOCOVERDIR=$D/snap2gocov /tmp/app-atomic-snap -mode snapshot > $D/snap2.log 2>&1; echo "exit=$? SNAPDIR files: $(ls $D/snap2 | tr '\n' ' ') GOCOVERDIR files: $(ls $D/snap2gocov | tr '\n' ' ')"
head -3 $D/snap2.log
go tool covdata percent -i=$D/snap2
echo "== STEP 6: GOCOVERDIR unset"
env -u GOCOVERDIR /tmp/app -mode a; echo "exit=$?"
echo "== STEP 7: package selection"
go build -cover -o /tmp/app-default . && mkdir $D/def && GOCOVERDIR=$D/def /tmp/app-default -mode a >/dev/null && echo "-- no -coverpkg:" && go tool covdata percent -i=$D/def
go build -cover -coverpkg=covlab/greet -o /tmp/app-greet . && mkdir $D/gr && GOCOVERDIR=$D/gr /tmp/app-greet -mode a; echo "-- -coverpkg=covlab/greet: exit=$? files: $(ls $D/gr | tr '\n' ' ')"
go tool covdata percent -i=$D/gr; go tool covdata pkglist -i=$D/gr
echo "-- same binary, GOCOVERDIR unset (is the coverage runtime active?)"; env -u GOCOVERDIR /tmp/app-greet -mode a; echo "exit=$?"
echo "-- -coverpkg=covlab (main package only)"; go build -cover -coverpkg=covlab -o /tmp/app-mainonly . && mkdir $D/mo && GOCOVERDIR=$D/mo /tmp/app-mainonly -mode a >/dev/null; echo "files: $(ls $D/mo | tr '\n' ' ')"; go tool covdata percent -i=$D/mo
echo "-- -coverpkg=main"; go build -cover -coverpkg=main -o /tmp/app-main . 2>&1 | head -2
echo "-- -coverpkg=covlab/...,strings (a standard library package)"; go build -cover -coverpkg=covlab/...,strings -o /tmp/app-std . && mkdir $D/std && GOCOVERDIR=$D/std /tmp/app-std -mode b >/dev/null && go tool covdata percent -i=$D/std
echo "== STEP 8: cover modes"
go tool covdata textfmt -i=$D/d1 -o /dev/stdout | head -1
go build -cover -covermode=atomic -coverpkg=covlab/... -o /tmp/app-atomic . && mkdir $D/at && GOCOVERDIR=$D/at /tmp/app-atomic -mode a >/dev/null && go tool covdata textfmt -i=$D/at -o /dev/stdout | head -1
go build -cover -covermode=count -coverpkg=covlab/... -o /tmp/app-count . && mkdir $D/ct && GOCOVERDIR=$D/ct /tmp/app-count -mode a >/dev/null && GOCOVERDIR=$D/ct /tmp/app-count -mode a >/dev/null && go tool covdata textfmt -i=$D/ct -o /dev/stdout | sed -n '1p;/greet.go:8\./p'
echo "-- merge of a set-mode and a count-mode directory"; mkdir $D/mix; go tool covdata merge -i=$D/d1,$D/ct -o $D/mix > $D/mix.log 2>&1; echo "exit=$?"; head -3 $D/mix.log; echo "-- mode line of the merged data"; go tool covdata textfmt -i=$D/mix -o /dev/stdout 2>&1 | head -1
echo "== STEP 9: go tool covdata (list of modes)"; go tool covdata 2>&1 | head -20
echo "== go env (full)"; go env
