#!/usr/bin/env bash
# recheck.sh (T-188, 2026-12-04): re-runs T-152's annotator on T-152's raw --prof logs (perf/prof/a2-prof-*.log in
# ../../t152/out.tar.gz), first unchanged (orig/: must reproduce T-152's perf/ann byte for byte), then with T-188's
# stub fix (fixed/), and T-152's compare.mjs on both. nm dumps: ~/t188/nm-*.txt (md5 identical to ~/t152's: export.log).
# The annotator runs in <T-152 folder>/perf with the logs as prof/..., as T-152 ran it, so the JSON log lists match.
# Run (in WSL): bash recheck.sh <folder of the unpacked T-152 archive> <this folder>
T=$1; H=$2; cd "$H" || exit 1
export PATH=~/.local/node/bin:$PATH
C=~/node-lab/node-v24.22.3-linux-x64/bin/node
N=~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node
CAGE=0xffffffffffffff28,0xffffffffffffff20
node --version
for v in orig fixed; do
  s=annotate.mjs; [ $v = fixed ] && s=annotate-fixed.mjs
  mkdir -p $v
  for cs in literal spo slice; do
    (cd $T/perf && DUMP=1 node $H/$s "E9c-$cs" $C ~/t188/nm-c.txt none "$H/$v/$cs-c" prof/a2-prof-$cs-c-r{1,2,3}.log) > "$v/$cs-c.txt"
    (cd $T/perf && DUMP=1 node $H/$s "E9n-$cs" $N ~/t188/nm-n.txt $CAGE "$H/$v/$cs-n" prof/a2-prof-$cs-n-r{1,2,3}.log) > "$v/$cs-n.txt"
    node compare.mjs $cs $v ~/t188/nm-c.txt ~/t188/nm-n.txt > "$v/compare-$cs.txt"
  done
done
echo "== orig against T-152's perf/ann (cmp; no output = identical)"
for f in $T/perf/ann/*; do cmp "$f" "orig/$(basename $f)"; done
echo "== done"
