#!/bin/sh
# t108-pass.sh (tracker T-169): Chrome download cases over a delayed, lossy loopback port on macOS.
# Needs tools/t108-shape.sh running as root in another terminal (`sudo sh tools/t108-shape.sh 18090`), which applies the
# condition written to /tmp/t108/cond. Conditions: lo (control, same runner), RTT 20 ms ("10 0"), RTT 50 ms with 1 % loss
# ("25 0.01", per direction, the same values as the server netem pass). 3 cases x 3 runs per condition, through quiet.sh.
LAB=$(cd "$(dirname "$0")/.." && pwd); Q="$LAB/tools/quiet.sh"; O="$LAB/download-browser/out"; C="sh $LAB/download-browser/case.sh"
PORT=18090; CTL=/tmp/t108/cond
export LAB_PORT=$PORT NEEDS_SCREEN=1 LOAD_LIMIT=${LOAD_LIMIT:-3.0} LOAD_WAIT=${LOAD_WAIT:-45} SCREEN_WAIT=${SCREEN_WAIT:-1800}
cd "$LAB" || exit 1
[ -f "$CTL.applied" ] || [ -d /tmp/t108 ] || { echo "start tools/t108-shape.sh first"; exit 1; }
rtt() {  # measures TCP connect + one-byte reply on $PORT, 5 times (the shaping applies to this port only)
  node -e "
    const net=require('net'); const s=net.createServer(c=>c.on('data',()=>c.end('y'))).listen($PORT,'127.0.0.1',async()=>{
      const r=[]; for(let i=0;i<5;i++){ r.push(await new Promise(ok=>{const t=performance.now(); const k=net.connect($PORT,'127.0.0.1',()=>k.write('x')); k.on('data',()=>{ok(+(performance.now()-t).toFixed(1)); k.destroy();});})); }
      console.log(JSON.stringify({kind:'rtt-check',port:$PORT,cond:process.argv[1],connectPlusReplyMs:r})); s.close(); });" "$1"
}
for cond in lo "10 0" "25 0.01"; do
  echo "$cond" > "$CTL"; i=0
  while [ "$(cat "$CTL.applied" 2>/dev/null)" != "$cond" ]; do i=$((i + 1)); [ $i -gt 60 ] && { echo "shaper did not apply $cond"; exit 1; }; sleep 0.5; done
  tag=$(echo "$cond" | sed 's/^lo$/lo/; s/^10 0$/d10/; s/^25 0.01$/d25l1/')
  rtt "$cond" | tee -a "$O/shp-rtt-checks.txt"
  for n in 1 2 3; do
    for v in arrayBuffer reader-discard blob; do
      "$Q" "$O/shp-$tag-chrome-$v-256M-$n" $C chrome $v 256M
    done
  done
done
echo done > "$CTL"
