#!/bin/sh
# run inside the container: print, per function, the instructions of the loop that copy memory
go build -gcflags=-S -o /dev/null . > asm.txt 2>&1
for f in sumByValue sumByIndex sumByPointer sumCallByValue sumCallByIndexValue sumCallByPointer; do
  n=$(awk -v f="main.$f STEXT" 'index($0, f)==1 {p=1; next} /^[^ \t]/ {p=0} p' asm.txt | grep -c -E 'FLDPQ|FSTPQ')
  size=$(grep "^main.$f STEXT" asm.txt | sed 's/.*size=\([0-9]*\).*/\1/')
  echo "$f: code size $size bytes, 32-byte copy instructions (FLDPQ/FSTPQ) $n"
done
rm -f asm.txt
