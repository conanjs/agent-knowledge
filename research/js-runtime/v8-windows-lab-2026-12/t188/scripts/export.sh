#!/usr/bin/env bash
# export.sh (T-188): text exports of every perf.data file of the lab, and the nm symbol dumps; run in ~/t188 after
# the jobs. Writes perf/<label>.* (see the README's files table) and nm-c.txt, nm-n.txt.
# Run (from Windows): wsl -d Ubuntu-24.04 --cd ~/t188 --exec bash export.sh
P=/usr/lib/linux-tools/6.8.0-151-generic/perf
C=~/node-lab/node-v24.22.3-linux-x64/bin/node
N=~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node
cd ~/t188 || exit 1
mkdir -p perf
nm -C -n -S --defined-only "$C" > nm-c.txt
nm -C -n -S --defined-only "$N" > nm-n.txt
md5sum nm-c.txt nm-n.txt ~/t152/nm-c.txt ~/t152/nm-n.txt
for d in data/*.data; do
  l=$(basename "$d" .data)
  case $l in
    rec-*|smoke-rec-*)
      "$P" script -i "$d" -F ip,dso -G > "perf/$l.ip.txt" 2> "perf/$l.script.err"
      "$P" script -i "$d" -F ip > "perf/$l.chains.txt" 2>> "perf/$l.script.err"
      "$P" report -i "$d" --stdio --no-children --sort dso,sym -g none > "perf/$l.self.txt" 2> /dev/null
      "$P" report -i "$d" --stdio --children --sort sym -g none --percent-limit 0.05 > "perf/$l.children.txt" 2> /dev/null
      "$P" report -i "$d" --stdio --no-children --sort sym -g caller,0.5,callee,function,percent --percent-limit 1 > "perf/$l.callers.txt" 2> /dev/null
      ;;
    lbr-*|smoke-lbr-*)
      "$P" script -i "$d" -F brstack > "perf/$l.brstack.txt" 2> "perf/$l.script.err"
      "$P" report -i "$d" --stdio --no-branch-stack --sort dso,sym > "perf/$l.self.txt" 2> /dev/null
      ;;
  esac
  "$P" report -i "$d" --stats > "perf/$l.stats.txt" 2> /dev/null
  echo "$l: $(stat -c %s "$d") bytes, $(grep -E 'SAMPLE events' "perf/$l.stats.txt" | head -1 | tr -s ' '), $(grep -E 'THROTTLE events' "perf/$l.stats.txt" | head -1 | tr -s ' ')"
done
# the perf.data header (CPU, kernel, command line, event) of one file of each kind
"$P" report -i data/rec-literal-n-r1.data --header-only > perf/header-rec-literal-n-r1.txt 2> /dev/null
"$P" report -i data/lbr-literal-n-r1.data --header-only > perf/header-lbr-literal-n-r1.txt 2> /dev/null
# perf's own annotation of the hottest functions, round 1 of each case and build (human-readable cross-check)
for cs in literal spo slice; do for b in c n; do
  "$P" annotate -i "data/rec-$cs-$b-r1.data" --stdio --no-source --percent-limit 4 > "perf/rec-$cs-$b-r1.annotate.txt" 2> /dev/null
done; done
ls -la perf | head -5; du -sh perf data
