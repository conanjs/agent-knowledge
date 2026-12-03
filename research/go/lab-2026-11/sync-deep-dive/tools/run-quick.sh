#!/usr/bin/env bash
# Runs the non-benchmark examples one after another. Each writes out.txt in its folder.
L=$(cd "$(dirname "$0")/.." && pwd)
RUN="docker run --rm --network none -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod"

hdr() { # $1 = out file
  { echo "# host: $(sysctl -n machdep.cpu.brand_string), $(sysctl -n hw.ncpu) cores, macOS host, Linux arm64 container (OrbStack), image golang:1.27.4"
    echo "# date: $(date '+%Y-%m-%d %H:%M:%S %z')"
    echo "# uptime before: $(uptime)"; } > "$1"
}
ftr() { echo "# uptime after: $(uptime)" >> "$1"; }

ex() { # $1 = folder, $2 = command inside the container
  local out=$L/$1/out.txt
  hdr $out
  echo "\$ $2" >> $out
  $RUN -v $L/$1:/src -w /src golang:1.27.4 sh -c "$2" >> $out 2>&1
  ftr $out
}

ex d-starvation 'go version; grep "^go " go.mod; go run .'
ex e-hold-io 'go version; grep "^go " go.mod; go run .'
ex e2-rlock-writer 'go version; grep "^go " go.mod; go run .'
ex f-deadlock 'go version; grep "^go " go.mod;
  echo "--- detected: go run ./detected"; go run ./detected; echo "exit status: $?";
  echo "--- ticker: go build, then timeout -s QUIT 3"; go build -o /root/ticker ./ticker && timeout -s QUIT 3 /root/ticker; echo "exit status: $?";
  echo "--- http: go build, then timeout -s QUIT 3"; go build -o /root/httpd ./http && timeout -s QUIT 3 /root/httpd; echo "exit status: $?";
  echo "--- fixed: go run ./fixed"; go run ./fixed; echo "exit status: $?"'
ex g-broadcast 'go version; grep "^go " go.mod; echo "--- oneshot"; go run ./oneshot; echo "--- ifloop"; go run ./ifloop'
ex states 'go version; grep "^go " go.mod; go run .'
ex m-chan-race 'go version; grep "^go " go.mod; echo "--- go run -race . (sender keeps writing)"; go run -race .; echo "exit status: $?"; echo "--- go run -race . fixed"; go run -race . fixed; echo "exit status: $?"'
ex atomics-asm 'go version; grep "^go " go.mod; go env GOARCH GOARM64;
  echo "--- default GOARM64"; go build -o /root/prog . && /root/prog && go tool objdump -s "main\.(add|load|store|cas|lock)$" /root/prog;
  echo "--- GOARM64=v8.1"; GOARM64=v8.1 go build -o /root/prog81 . && go tool objdump -s "main\.(add|load|store|cas)$" /root/prog81'
ex syncmap-experiment 'go version; grep "^go " go.mod; echo "--- default"; go build -o /root/p . && /root/p; echo "exit status: $?";
  echo "--- GOEXPERIMENT=nosynchashtriemap"; GOEXPERIMENT=nosynchashtriemap go build -o /root/p2 .; echo "exit status: $?";
  echo "--- GOEXPERIMENT=synchashtriemap"; GOEXPERIMENT=synchashtriemap go build -o /root/p3 .; echo "exit status: $?"'
ex j-rate 'go version; grep "^go " go.mod; grep x/time go.mod; go run .'
ex k-profile/matrix 'go version; test -f go.mod || go mod init lab >/dev/null 2>&1; grep "^go " go.mod; go run .'
echo quick-done
