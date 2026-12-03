#!/usr/bin/env bash
# rec.sh (T-188): one `perf record` job, user space only (perf_event_paranoid stays 2), in ~/t188.
#   cyc  cycles:u, one sample every 500,009 cycles (about 7,500 a second at 3.8 GHz; under the kernel's
#        perf_event_max_sample_rate, which probe2.log saw lowered to 11,750 after a run at 200,003), frame-pointer
#        call chains (-g needs --user-callchains at paranoid 2: probe.log, probe2.log)
#   lbr  cycles:u, one sample every 2,000,003 cycles, the last 32 taken branches of user space with their cycle
#        counts (-j any,u: the LBR stack; precise events :p/:pp/:ppp are refused in this VM: probe.log)
# Prints the kernel's maximum sample rate before and after, and perf's sample, throttle and lost counts.
# Run (in ~/t188): bash rec.sh <cyc|lbr> <label> <node> <node arguments...>   -> data/<label>.data
P=/usr/lib/linux-tools/6.8.0-151-generic/perf
kind=$1; label=$2; shift 2
mkdir -p data
case $kind in
  cyc) opts=(-e cycles:u -c 500009 -g --user-callchains) ;;
  lbr) opts=(-e cycles:u -c 2000003 -j any,u) ;;
  *) echo "rec.sh: unknown kind $kind" >&2; exit 2 ;;
esac
echo "# perf_event_max_sample_rate before: $(cat /proc/sys/kernel/perf_event_max_sample_rate)"
echo "# $P record ${opts[*]} -o data/$label.data -- $*"
"$P" record "${opts[@]}" -o "data/$label.data" -- "$@"
rc=$?
echo "# perf_event_max_sample_rate after: $(cat /proc/sys/kernel/perf_event_max_sample_rate)"
echo "# data/$label.data: $(stat -c %s "data/$label.data") bytes"
"$P" report -i "data/$label.data" --stats 2>/dev/null | grep -E 'SAMPLE events|THROTTLE events|LOST' | sed 's/^/# stats: /'
exit $rc
