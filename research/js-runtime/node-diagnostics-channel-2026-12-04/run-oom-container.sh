#!/usr/bin/env bash
# T-128 lab, part 2: diagnostic report when a Node.js process outgrows a memory-limited container.
# Run from this folder in Git Bash (Windows) or bash: ./run-oom-container.sh
set -u
IMG=node:24.22.1-bookworm-slim
OUT=out/linux-24.22.1-mem128m
rm -rf "$OUT"; mkdir -p "$OUT/reports"
LAB=$(pwd -W 2>/dev/null || pwd)
{
  echo "# diagnostics lab: container limited to 128 MiB (docker run --memory=128m --memory-swap=128m)"
  echo "image: $IMG | run at $(date -u +%Y-%m-%dT%H:%M:%SZ) (UTC)"
  echo
  echo "## m01-getReport-in-128m-container"
  echo '$ node --report-exclude-env --report-exclude-network write-report.js'
  MSYS_NO_PATHCONV=1 docker run --rm --network none --memory=128m --memory-swap=128m -v "$LAB:/lab" -w /lab/cases "$IMG" \
    node --report-exclude-env --report-exclude-network write-report.js 2>&1
  echo "exit: $?"
  echo
  echo "## m02-oom-default-heap-limit-in-128m-container"
  echo '$ node --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory=/lab/'"$OUT"'/reports oom.js'
  MSYS_NO_PATHCONV=1 docker run --rm --network none --memory=128m --memory-swap=128m -v "$LAB:/lab" -w /lab/cases "$IMG" \
    node --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory="/lab/$OUT/reports" oom.js 2>&1 | grep -v '^ *[0-9]*: 0x'
  echo "exit: ${PIPESTATUS[0]}"
  echo
  echo "## m03-oom-heap-limit-above-container-limit"
  echo '$ node --max-old-space-size=512 --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory=/lab/'"$OUT"'/reports-m03 oom.js'
  mkdir -p "$OUT/reports-m03"
  MSYS_NO_PATHCONV=1 docker run --rm --network none --memory=128m --memory-swap=128m -v "$LAB:/lab" -w /lab/cases "$IMG" \
    node --max-old-space-size=512 --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory="/lab/$OUT/reports-m03" oom.js 2>&1 | grep -v '^ *[0-9]*: 0x'
  echo "exit: ${PIPESTATUS[0]} (137 = SIGKILL from the kernel OOM killer)"
  echo "reports written in m03: $(ls "$OUT/reports-m03" | wc -l)"
  echo
  echo "## m04-oom-heap-limit-below-container-limit"
  echo '$ node --max-old-space-size=64 --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory=/lab/'"$OUT"'/reports oom.js'
  MSYS_NO_PATHCONV=1 docker run --rm --network none --memory=128m --memory-swap=128m -v "$LAB:/lab" -w /lab/cases "$IMG"     node --max-old-space-size=64 --report-on-fatalerror --report-exclude-env --report-exclude-network --report-directory="/lab/$OUT/reports" oom.js 2>&1 | grep -v '^ *[0-9]*: 0x'
  echo "exit: ${PIPESTATUS[0]} (exit status from docker run; the report was written first)"
} > "$OUT/results.txt" 2>&1
for f in "$OUT"/reports/*.json; do
  [ -e "$f" ] || continue
  echo "--- report summary $(basename "$f")" >> "$OUT/results.txt"
  node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(JSON.stringify({event:j.header.event,trigger:j.header.trigger,memoryLimit:j.javascriptHeap.memoryLimit,usedMemory:j.javascriptHeap.usedMemory,rss:j.resourceUsage.rss,constrained_memory:j.resourceUsage.constrained_memory},null,1))' "$f" >> "$OUT/results.txt"
done
echo "wrote $OUT/results.txt"
