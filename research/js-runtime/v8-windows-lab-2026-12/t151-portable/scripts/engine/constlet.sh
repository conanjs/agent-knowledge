for f in withLet withConst; do
  node --print-bytecode --print-bytecode-filter=$f constlet.js | grep -E '@ +[0-9]+ :' | sed -E 's/.*@ +[0-9]+ : [0-9a-f ]+//; s/\((0x[0-9a-f]+|[0-9A-F]{16}) @ [0-9]+\)//' > /tmp/$f.txt
  echo "$f: $(wc -l < /tmp/$f.txt) bytecodes"
done
cmp -s /tmp/withLet.txt /tmp/withConst.txt && echo "bytecode identical" || echo "bytecode differs"
