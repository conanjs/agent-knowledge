#!/bin/sh
# T-134 lab. Runs inside golang:1.27.4 with this folder mounted at /lab and the
# Go module cache in the docker volume d1-gomod. Binary and logs go to cache/ (git-ignored);
# each case writes out/NN-*.txt with the client line plus the server lines it caused.
set -u
cd /lab
mkdir -p out cache
go version > out/00-versions.txt 2>&1
go list -m google.golang.org/grpc google.golang.org/protobuf >> out/00-versions.txt 2>&1
go build -o cache/lab . > out/01-build.txt 2>&1 || { cat out/01-build.txt; exit 1; }
# The log lives in the container (/tmp): appends from two processes to one file on the Windows bind mount overwrote each other in a first run.
L=/tmp/server.log; : > $L
./cache/lab server -name back  -addr 127.0.0.1:50051 >> $L 2>&1 &
./cache/lab server -name front -addr 127.0.0.1:50052 -next 127.0.0.1:50051 >> $L 2>&1 &
sleep 1
C="./cache/lab client"
case_() { # case_ <file> <description> <client args...>
  f=out/$1; shift; d=$1; shift
  n=$(wc -l < $L)
  { echo "# $d"; echo "\$ lab client $*"; } > "$f"
  $C "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
  sleep 0.5; echo "--- server log lines caused by this case:" >> "$f"
  tail -n +$((n+1)) $L >> "$f"
}
case_ 02-smoke.txt "smoke: one OK call through the front server" -target 127.0.0.1:50052 -mode ok -timeout 2s
case_ 03-no-deadline-slow.txt "no client deadline, back server works 5 s: the call just waits" -target 127.0.0.1:50051 -mode slow
case_ 04-deadline-chain.txt "client deadline 2 s; front spends 500 ms then calls back (5 s of work) with the same ctx" -target 127.0.0.1:50052 -mode chain -timeout 2s
case_ 05-cancel-chain.txt "no deadline; client calls cancel() after 1 s; front -> back chain" -target 127.0.0.1:50052 -mode chain -cancel-after 1s
case_ 06-unavailable-no-policy.txt "UNAVAILABLE, no service config (no retry policy)" -target 127.0.0.1:50051 -mode fail-unavailable -timeout 5s
case_ 07-unavailable-retry.txt "UNAVAILABLE with retryPolicy maxAttempts 4 on UNAVAILABLE" -target 127.0.0.1:50051 -mode fail-unavailable -timeout 5s -sc sc-retry.json
case_ 08-fail-twice-retry.txt "UNAVAILABLE twice then OK, same retryPolicy" -target 127.0.0.1:50051 -mode fail-twice -timeout 5s -sc sc-retry.json -id case08
case_ 09-invalid-argument-retry.txt "INVALID_ARGUMENT with the same retryPolicy (code not in retryableStatusCodes)" -target 127.0.0.1:50051 -mode fail-invalid -timeout 5s -sc sc-retry.json
case_ 10-internal-retry.txt "INTERNAL with the same retryPolicy" -target 127.0.0.1:50051 -mode fail-internal -timeout 5s -sc sc-retry.json
case_ 11-committed-no-retry.txt "server sends headers, then UNAVAILABLE: the RPC is committed" -target 127.0.0.1:50051 -mode header-then-unavailable -timeout 5s -sc sc-retry.json
case_ 12-maxattempts-10.txt "retryPolicy maxAttempts 10 (A6: values above 5 are treated as 5)" -target 127.0.0.1:50051 -mode fail-unavailable -timeout 5s -sc sc-retry-max10.json
case_ 13-deadline-caps-retries.txt "retryPolicy maxAttempts 5 with 1 s backoff, client deadline 2.5 s" -target 127.0.0.1:50051 -mode fail-unavailable -timeout 2500ms -sc sc-retry-slow-backoff.json
case_ 14-no-server.txt "no server on 127.0.0.1:50099, deadline 2 s, without wait-for-ready" -target 127.0.0.1:50099 -mode ok -timeout 2s
case_ 15-no-server-wfr.txt "no server on 127.0.0.1:50099, deadline 2 s, with wait-for-ready" -target 127.0.0.1:50099 -mode ok -timeout 2s -wfr
case_ 16-no-server-retry.txt "no server, retryPolicy on UNAVAILABLE, deadline 2 s" -target 127.0.0.1:50099 -mode ok -timeout 2s -sc sc-retry.json
cp $L out/99-server-full.log
echo done
