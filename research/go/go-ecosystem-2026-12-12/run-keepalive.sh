#!/bin/sh
# gRPC keepalive follow-up (2026-12-13): run inside golang:1.27.4 with --network none
# (see README.md). Builds cmd/kalab and runs its six scenarios in parallel, each in its
# own process with its own server on real TCP over 127.0.0.1, with grpc-go logging on.
# Writes out/keepalive.txt (program output, then the grpc-go log lines that mention
# keepalive, GOAWAY or a connectivity change) and out/keepalive-grpclog.txt (the full
# grpc-go log of the strikes scenario). Takes about 2 minutes with the build.
set -u
export GOMODCACHE=/lab/.cache/gomod GOCACHE=/lab/.cache/gobuild GOPROXY=off
export GRPC_GO_LOG_VERBOSITY_LEVEL=99 GRPC_GO_LOG_SEVERITY_LEVEL=info
cd /lab
T=$(mktemp -d)
go build -o "$T/kalab" ./cmd/kalab || exit 1
for s in strikes mintime compliant nostream idle age; do
  "$T/kalab" $s > "$T/$s.out" 2> "$T/$s.log" &
done
wait
{
  echo "# go-ecosystem-2026-12-12: gRPC keepalive over real TCP on 127.0.0.1 (follow-up)"
  echo "# date: $(date -u +%Y-%m-%d); $(go version); image golang:1.27.4; docker run --network none"
  echo "# command: sh /lab/run-keepalive.sh  (go build ./cmd/kalab, then kalab <scenario> for six scenarios in parallel, one process each)"
  echo "# env: GRPC_GO_LOG_VERBOSITY_LEVEL=99 GRPC_GO_LOG_SEVERITY_LEVEL=info"
  echo "# modules: $(go list -m -f '{{.Path}}@{{.Version}}' google.golang.org/grpc golang.org/x/net | tr '\n' ' ')"
  echo "# times: seconds since the process started; frames are read from a wrapper around the server's net.Conn"
  for s in strikes mintime compliant nostream idle age; do
    echo
    echo "## $s"
    cat "$T/$s.out"
    echo "--- grpc-go log lines (grep -iE 'keepalive|goaway|too_many_pings|enhance_your_calm|connectivity change|max_idle|max_age')"
    grep -iE 'keepalive|goaway|too_many_pings|enhance_your_calm|connectivity change|max_idle|max_age' "$T/$s.log" \
      | sed -E 's/127\.0\.0\.1:[0-9]+/127.0.0.1:<port>/g; s/^[0-9\/]+ [0-9:.]+ //'
  done
} > out/keepalive.txt 2>&1
{
  echo "# go-ecosystem-2026-12-12: full grpc-go log (stderr) of 'kalab strikes', from sh /lab/run-keepalive.sh on $(date -u +%Y-%m-%d)"
  echo "# env: GRPC_GO_LOG_VERBOSITY_LEVEL=99 GRPC_GO_LOG_SEVERITY_LEVEL=info; ports replaced by <port>"
  sed -E 's/127\.0\.0\.1:[0-9]+/127.0.0.1:<port>/g' "$T/strikes.log"
} > out/keepalive-grpclog.txt
rm -rf "$T"
echo done
