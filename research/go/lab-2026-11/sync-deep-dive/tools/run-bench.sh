#!/usr/bin/env bash
# Runs the benchmarks one at a time, then benchstat on each. Writes raw.txt, benchstat.txt
# and out.txt (with the host load before and after) in each folder.
L=$(cd "$(dirname "$0")/.." && pwd)
RUN="docker run --rm --network none -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod"
BS="docker run --rm --network none -v gobin-bp:/go/bin"

bench() { # $1 folder, $2 package dir inside the module, $3 flags, $4 benchstat -col key
  local dir=$L/$1 out=$L/$1/out.txt
  { echo "# host: $(sysctl -n machdep.cpu.brand_string), $(sysctl -n hw.ncpu) cores, macOS host, Linux arm64 container (OrbStack), image golang:1.27.4"
    echo "# date: $(date '+%Y-%m-%d %H:%M:%S %z')"
    echo "# uptime before: $(uptime)"
    echo "\$ go test -run '^\$' -bench . -benchmem -count 10 $3 $2"; } > $out
  $RUN -v $dir:/src -w /src golang:1.27.4 sh -c "go version; grep '^go ' go.mod; go test -run '^\$' -bench . -benchmem -count 10 $3 $2" > $dir/raw.txt 2>&1
  echo "# uptime after: $(uptime)" >> $out
  $BS -v $dir:/src -w /src golang:1.27.4 /go/bin/benchstat -col $4 raw.txt > $dir/benchstat.txt 2>&1
  echo "# raw results: raw.txt; benchstat -col $4 raw.txt: benchstat.txt" >> $out
}

bench a-counter . "-cpu 1,2,4,8 -benchtime 200ms" /impl
bench b-readmostly . "-cpu 1,4,8 -benchtime 100ms" /impl
bench b2-rw-crossover . "-cpu 1,8 -benchtime 100ms" /impl
bench c-config . "-cpu 1,2,4,8 -benchtime 200ms" /impl
bench g-broadcast ./queue "-benchtime 200ms" /impl
bench h-tiny-tasks . "-cpu 1,8 -benchtime 200ms" /impl
bench i-chan-buffer . "-cpu 1,8 -benchtime 200ms" /cap
bench l-defer . "-cpu 1 -benchtime 200ms" /impl

# k1: contention profiles of the counter (mutex and channel variants).
K=$L/k-profile
{ echo "# date: $(date '+%Y-%m-%d %H:%M:%S %z')"; echo "# uptime before: $(uptime)"; } > $K/out.txt
$RUN -v $K:/src -w /src golang:1.27.4 sh -c "go version; grep '^go ' go.mod;
  echo '\$ go test -run ^\$ -bench . -cpu 8 -benchtime 1s -mutexprofile mutex.out -blockprofile block.out -o counter.test .';
  go test -run '^\$' -bench . -cpu 8 -benchtime 1s -mutexprofile mutex.out -blockprofile block.out -o counter.test .;
  echo '\$ go tool pprof -top -nodecount=8 counter.test mutex.out'; go tool pprof -top -nodecount=8 counter.test mutex.out 2>&1;
  echo '\$ go tool pprof -top -nodecount=8 counter.test block.out'; go tool pprof -top -nodecount=8 counter.test block.out 2>&1;
  echo '\$ go tool pprof -top -nodecount=8 -focus=BenchmarkCounter counter.test block.out'; go tool pprof -top -nodecount=8 -focus=BenchmarkCounter counter.test block.out 2>&1" >> $K/out.txt 2>&1
echo "# uptime after: $(uptime)" >> $K/out.txt

# d: the lock-wait program, second version (adds the barging count).
D=$L/d-starvation
{ echo "# host: $(sysctl -n machdep.cpu.brand_string), $(sysctl -n hw.ncpu) cores, macOS host, Linux arm64 container (OrbStack), image golang:1.27.4"
  echo "# date: $(date '+%Y-%m-%d %H:%M:%S %z')"; echo "# uptime before: $(uptime)"; echo '$ go run .'; } > $D/out.txt
$RUN -v $D:/src -w /src golang:1.27.4 sh -c 'go version; grep "^go " go.mod; go run .' >> $D/out.txt 2>&1
echo "# uptime after: $(uptime)" >> $D/out.txt
echo bench-done
