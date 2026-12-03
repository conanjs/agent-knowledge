# Paired comparison: in how many of the nine rounds (3 passes x 3 rounds) was variant A faster than variant B?
import re

txt = open("out_sync_time.txt", encoding="utf-8").read() + "\n" + open("out_sync_repeat.txt", encoding="utf-8").read()
rounds = {}


def add(k, v):
    rounds.setdefault(k, []).append(v)


for line in txt.splitlines():
    m = re.match(r"round \d: Mutex<u64> ([\d.]+) ms \| AtomicU64 shared ([\d.]+) ms \| local \+ 1 merge ([\d.]+) ms \| per-thread atomics adjacent ([\d.]+) ms \| per-thread atomics CachePadded ([\d.]+) ms", line)
    if m:
        for k, v in zip(["mutex", "atomic", "local", "adjacent", "padded"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (short|long) .*?: (.*)", line)
    if m:
        for part in m.group(2).split(" | "):
            name, val = part.rsplit(" ", 2)[0], part.rsplit(" ", 2)[1]
            add(f"{m.group(1)} {name}", float(val))
    m = re.match(r"round \d: one Mutex<HashMap> ([\d.]+) ms \| 64 x Mutex<HashMap> ([\d.]+) ms \| DashMap \(default shards\) ([\d.]+) ms", line)
    if m:
        for k, v in zip(["one lock", "64 shards", "dashmap"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (Arc<Mutex<Receiver>>|crossbeam unbounded)\s*: ([\d.]+) ms", line)
    if m:
        add(m.group(1), float(m.group(2)))
    m = re.match(r"round \d: sequential ([\d.]+) ms \| rayon par_iter ([\d.]+) ms \| thread::scope \d+ chunks ([\d.]+) ms", line)
    if m:
        for k, v in zip(["sequential", "rayon", "scope"], m.groups()):
            add(k, float(v))
    m = re.match(r"(RwLock<Config>, read guard held|RwLock<Arc<Config>>, Arc cloned|ArcSwap<Config>, load\(\))\s+reads/s =\s+(\d+)\s+updates =\s+(\d+)\s+slowest writer wait =\s+([\d.]+) ms", line)
    if m:
        short = {"RwLock<Config>, read guard held": "guard", "RwLock<Arc<Config>>, Arc cloned": "arc", "ArcSwap<Config>, load()": "arcswap"}[m.group(1)]
        add("reads " + short, -float(m.group(2)))  # negated, so "smaller" means "more reads per second"
        add("wait " + short, float(m.group(4)))
    m = re.match(r"round \d: actor ([\d.]+)(ns|µs|ms|s) .*?std Mutex ([\d.]+)(ns|µs|ms|s) .*?tokio Mutex ([\d.]+)(ns|µs|ms|s) ", line)  # Duration Debug: µs below 1 ms
    if m:
        g = m.groups()
        for k, v, u in zip(["actor", "std mutex", "tokio mutex"], g[0::2], g[1::2]):
            add(k, float(v) * {"ns": 1e-6, "µs": 1e-3, "ms": 1.0, "s": 1e3}[u])

PAIRS = [
    ("local", "atomic"), ("padded", "adjacent"), ("atomic", "mutex"),
    ("short std Mutex", "short std RwLock"), ("short parking_lot Mutex", "short std Mutex"),
    ("short parking_lot Mutex", "short parking_lot RwLock"), ("long std RwLock", "long std Mutex"),
    ("long parking_lot RwLock", "long parking_lot Mutex"), ("64 shards", "one lock"), ("dashmap", "one lock"),
    ("dashmap", "64 shards"), ("crossbeam unbounded", "Arc<Mutex<Receiver>>"), ("rayon", "sequential"),
    ("scope", "sequential"), ("rayon", "scope"), ("wait arc", "wait guard"), ("wait arcswap", "wait guard"),
    ("reads arcswap", "reads guard"), ("reads arcswap", "reads arc"), ("std mutex", "tokio mutex"),
    ("tokio mutex", "actor"), ("std mutex", "actor"),
]
for a, b in PAIRS:
    n = sum(x < y for x, y in zip(rounds[a], rounds[b]))
    print(f"{a} better than {b}: {n} of {len(rounds[a])} rounds")
