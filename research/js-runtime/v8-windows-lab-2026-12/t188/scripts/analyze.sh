#!/usr/bin/env bash
# analyze.sh (T-188): runs annotate-perf.mjs and compare-perf.mjs on the text exports in perf/ (export.sh), for every
# case and build, the three rounds together and each round alone; writes ann/. Run in ~/t188 after export.sh.
# Run (from Windows): wsl -d Ubuntu-24.04 --cd ~/t188 --exec bash analyze.sh
cd ~/t188 || exit 1
export PATH=~/.local/node/bin:$PATH
C=~/node-lab/node-v24.22.3-linux-x64/bin/node
N=~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node
CAGE=0xffffffffffffff28,0xffffffffffffff20   # MainCage::base_ and ExternalCodeCompressionScheme::base_ (annotate.mjs header)
mkdir -p ann
node --version
for cs in literal spo slice; do
  for b in c n; do
    if [ $b = c ]; then bin=$C; cage=none; else bin=$N; cage=$CAGE; fi
    DUMP=1 node annotate-perf.mjs cyc "E9$b-$cs" "$bin" "nm-$b.txt" "$cage" "ann/$cs-$b" perf/rec-$cs-$b-r{1,2,3}.ip.txt > "ann/$cs-$b.txt"
    DUMP=1 node annotate-perf.mjs lbr "E9$b-$cs" "$bin" "nm-$b.txt" "$cage" "ann/lbr-$cs-$b" perf/lbr-$cs-$b-r{1,2,3}.brstack.txt > "ann/lbr-$cs-$b.txt"
    for r in 1 2 3; do
      node annotate-perf.mjs cyc "E9$b-$cs-r$r" "$bin" "nm-$b.txt" "$cage" "ann/$cs-$b-r$r" "perf/rec-$cs-$b-r$r.ip.txt" > "ann/$cs-$b-r$r.txt"
      node annotate-perf.mjs lbr "E9$b-$cs-r$r" "$bin" "nm-$b.txt" "$cage" "ann/lbr-$cs-$b-r$r" "perf/lbr-$cs-$b-r$r.brstack.txt" > "ann/lbr-$cs-$b-r$r.txt"
    done
  done
  node compare-perf.mjs "$cs" "ann/$cs-c.json" "ann/$cs-n.json" nm-c.txt nm-n.txt > "ann/compare-$cs.txt"
  for r in 1 2 3; do node compare-perf.mjs "$cs round $r" "ann/$cs-c-r$r.json" "ann/$cs-n-r$r.json" nm-c.txt nm-n.txt > "ann/compare-$cs-r$r.txt"; done
done
cat ann/compare-literal.txt | head -12
