#!/bin/sh
# Runs inside denoland/deno:alpine-2.9.8, --network none, this folder mounted at /w.
# d4/ is a copy of ../t4: deno.json imports jsr:@std/assert@1.0.13, "lock": {"frozen": true},
# and deno.lock holds only {"version": "5"} (no jsr entry).
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
deno --version; echo
echo "DENO_DIR=$DENO_DIR"; echo "\$ ls -A \$DENO_DIR"; ls -A "$DENO_DIR"; echo
fresh() { rm -rf /tmp/d4 "$DENO_DIR"/*; cp -r /w/d4 /tmp/d4; cd /tmp/d4; }
dbg() { # $1 = label, rest = command; full debug log to /w/out/<label>-debug.txt
  label=$1; shift
  echo "\$ $* > out/$label-debug.txt 2>&1"; "$@" > /w/out/$label-debug.txt 2>&1; e=$?; echo "[exit $e]"
  echo "lines in log: $(wc -l < /w/out/$label-debug.txt)"; echo
}
after() {
  echo "\$ diff -u /w/d4/deno.lock deno.lock"; diff -u /w/d4/deno.lock deno.lock; echo "[diff exit $?]"; echo
  echo "\$ ls -A"; ls -A; echo
  echo "\$ find \$DENO_DIR -type f | sort"; find "$DENO_DIR" -type f | sort; echo
}

echo "## D4a: deno ci, plain (as the original t4)"
fresh; run cat deno.json; run cat deno.lock; run deno ci; after

echo "## D4b: deno ci -L debug"
fresh; dbg d4b-deno-ci deno ci -L debug; after

echo "## D4c: deno install --frozen -L debug"
fresh; dbg d4c-install-frozen deno install --frozen -L debug; after

echo "## D4d: after deno ci, does the program run? (deno run main.ts)"
fresh; run deno ci; run deno run main.ts

echo "## D4e: contrast, deno install without --frozen (lockfile may be updated)"
fresh; run deno install --frozen=false; after
