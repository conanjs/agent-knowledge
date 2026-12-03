#!/bin/sh
# prelim.sh <name> <runtime> <script and args…>: one PRELIMINARY run for area bun-deno (Phase 1 only; Phase 2 uses pass.sh).
# runtime: bun | deno | node (containers, --network none) | deno-gc (Deno with --v8-flags=--expose-gc).
# Holds the lab lock through tools/timed.sh; writes prelim/<name>.out (stdout + stderr) with `uptime` before and after.
# Extra environment for the container: E1=KEY=VAL E2=KEY=VAL (optional). Extra runtime flags: RF="…" (optional).
LAB=$(cd "$(dirname "$0")/.." && pwd)
name=$1; rt=$2; shift 2
mkdir -p "$LAB/bun-deno/prelim"
out="$LAB/bun-deno/prelim/$name.out"
envs=""; [ -n "$E1" ] && envs="$envs -e $E1"; [ -n "$E2" ] && envs="$envs -e $E2"
case "$rt" in
  bun)     cmd="docker run --rm --network none $envs -v $LAB:/lab -w /lab oven/bun:1.4.5 bun $RF" ;;
  deno)    cmd="docker run --rm --network none -e DENO_NO_UPDATE_CHECK=1 $envs -v $LAB:/lab -w /lab denoland/deno:alpine-2.9.8 deno run -A $RF" ;;
  deno-gc) cmd="docker run --rm --network none -e DENO_NO_UPDATE_CHECK=1 $envs -v $LAB:/lab -w /lab denoland/deno:alpine-2.9.8 deno run -A --v8-flags=--expose-gc $RF" ;;
  node)    cmd="docker run --rm --network none $envs -v $LAB:/lab -w /lab node:24.22.1-bookworm-slim node $RF" ;;
  *) echo "unknown runtime $rt" >&2; exit 2 ;;
esac
{
  echo "# $(date '+%Y-%m-%d %H:%M:%S') $rt $*"
  echo "# cmd: $cmd $*"
  echo "# uptime before: $(uptime)"
  "$LAB/tools/timed.sh" sh -c "$cmd $*" 2>&1
  echo "# exit: $?"
  echo "# uptime after: $(uptime)"
} > "$out"
cat "$out"
