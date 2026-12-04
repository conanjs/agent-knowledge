# Minimum, median and maximum of every timing over all rounds of the three passes.
import re
import statistics as st

txt = open("out_sync_time.txt", encoding="utf-8").read() + "\n" + open("out_sync_repeat.txt", encoding="utf-8").read()


def stats(vals):
    v = sorted(vals)
    return f"n={len(v)} min={v[0]:.1f} median={st.median(v):.1f} max={v[-1]:.1f}"


agg = {}


def add(k, x):
    agg.setdefault(k, []).append(x)


for line in txt.splitlines():
    m = re.match(r"round \d: Mutex<u64> ([\d.]+) ms \| AtomicU64 shared ([\d.]+) ms \| local \+ 1 merge ([\d.]+) ms \| per-thread atomics adjacent ([\d.]+) ms \| per-thread atomics CachePadded ([\d.]+) ms", line)
    if m:
        for k, v in zip(["y06 Mutex<u64>", "y06 AtomicU64 shared", "y06 local+merge", "y06 adjacent", "y06 CachePadded"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (short|long) .*?: (.*)", line)
    if m:
        for part in m.group(2).split(" | "):
            n, v = part.rsplit(" ", 2)[0], part.rsplit(" ", 2)[1]
            add(f"y07 {m.group(1)} {n}", float(v))
    m = re.match(r"round \d: one Mutex<HashMap> ([\d.]+) ms \| 64 x Mutex<HashMap> ([\d.]+) ms \| DashMap \(default shards\) ([\d.]+) ms", line)
    if m:
        for k, v in zip(["y08 one Mutex", "y08 64 shards", "y08 DashMap"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (Arc<Mutex<Receiver>>|crossbeam unbounded)\s*: ([\d.]+) ms", line)
    if m:
        add("y02 " + m.group(1), float(m.group(2)))
    m = re.match(r"round \d: sequential ([\d.]+) ms \| rayon par_iter ([\d.]+) ms \| thread::scope \d+ chunks ([\d.]+) ms", line)
    if m:
        for k, v in zip(["y10 sequential", "y10 rayon", "y10 scope"], m.groups()):
            add(k, float(v))
    m = re.match(r"(RwLock<Config>, read guard held|RwLock<Arc<Config>>, Arc cloned|ArcSwap<Config>, load\(\))\s+reads/s =\s+(\d+)\s+updates =\s+(\d+)\s+slowest writer wait =\s+([\d.]+) ms\s+inconsistent reads = (\d+)", line)
    if m:
        add("y05 reads/s " + m.group(1), float(m.group(2)))
        add("y05 updates " + m.group(1), float(m.group(3)))
        add("y05 maxwait " + m.group(1), float(m.group(4)))
        add("y05 bad " + m.group(1), float(m.group(5)))
    m = re.match(r"round \d: actor ([\d.]+)(ns|µs|ms|s) .*?std Mutex ([\d.]+)(ns|µs|ms|s) .*?tokio Mutex ([\d.]+)(ns|µs|ms|s) ", line)  # Duration Debug: µs below 1 ms
    if m:
        g = m.groups()
        for k, v, u in zip(["y18 actor", "y18 std Mutex", "y18 tokio Mutex"], g[0::2], g[1::2]):
            add(k, float(v) * {"ns": 1e-6, "µs": 1e-3, "ms": 1.0, "s": 1e3}[u])
    m = re.match(r"(spin_loop|yield_now|blocking recv)\s*: CPU time used while waiting 1 s =\s+([\d.]+) ms, wake-up delay = (.*)", line)
    if m:
        add("y11 cpu " + m.group(1), float(m.group(2)))
        add("y11 delay " + m.group(1) + " " + m.group(3), 0)
for k in agg:
    if k.startswith("y11 delay"):
        continue
    print(f"{k:<48} {stats(agg[k])}")
print("y11 delays:", [k[10:] for k in agg if k.startswith("y11 delay")])
