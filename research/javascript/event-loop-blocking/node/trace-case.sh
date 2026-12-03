#!/bin/sh
# trace-case.sh: runs culprit-target.mjs (a 300 ms block, monitorEventLoopDelay on) with trace events for the categories
# v8, node and node.perf.event_loop, then prints the longest spans and the counter maxima (trace-top.mjs).
cd "$(dirname "$0")" || exit 1
dir="tmp/trace-$$"; mkdir -p "$dir"
node --trace-event-categories v8,node,node.perf.event_loop --trace-event-file-pattern "$dir/trace-\${pid}.log" \
  culprit-target.mjs --block=300 --delay=100 --tail=50 --eld || exit $?
node trace-top.mjs "$dir" --min-ms=50; rc=$?
rm -rf "$dir"; exit $rc
