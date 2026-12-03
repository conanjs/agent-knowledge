node --allow-natives-syntax --trace-gc evalcost.mjs | awk '/Scavenge/ {n++} /calls/ {print $0 ", scavenges so far: " n+0}'
for f in plain withEval; do
  bc=$(node --allow-natives-syntax --print-bytecode --print-bytecode-filter=$f evalcost.mjs)
  echo "$f bytecode: allocations [$(echo "$bc" | grep -oE ' Create[A-Za-z]*(Context|Arguments)' | tr -d ' ' | tr '\n' ' ')], context-slot loads and stores: $(echo "$bc" | grep -cE ' (Lda|Sta)CurrentContextSlot')"
done
