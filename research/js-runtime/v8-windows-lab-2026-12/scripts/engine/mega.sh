cd /tmp
node /work/mega.mjs
node --log-ic --logfile=/tmp/ic.log --no-logfile-per-isolate /work/mega.mjs > /dev/null
echo "IC state changes at the o.id reads of id4 (line 4) and id8 (line 5):"
grep '^LoadIC' /tmp/ic.log | awk -F, '$4==4 || $4==5 {print "line " $4 ": " $6 " -> " $7}' | sort -u
node --v8-options | grep -A1 -- '--max-valid-polymorphic-map-count'
node --log-ic --logfile=/tmp/ic5.log --no-logfile-per-isolate /work/five.mjs
echo "five.mjs, o.id read (line 2):"; grep '^LoadIC' /tmp/ic5.log | awk -F, '$4==2 {print $6 " -> " $7}' | sort -u
