"""Summarize the GC runs of one mode folder (out/smoke or out/main) as Markdown on stdout and summary.csv.

Per run (a sub-folder with env.txt, gc.log, stdout.txt, cgroup-cpu-*.txt, perfcounters.txt, threads-cpu.txt):
- GC pauses as each collector logs them: G1 lines tagged [gc] "GC(n) Pause ... <x>ms";
  ZGC lines tagged [gc,phases] "GC(n) y:|Y:|O: Pause ... <x>ms".
- Safepoints from [safepoint] lines: "Total" is from the stop request to the threads resuming, which is what
  application threads wait; "Reaching" is the time to stop all threads.
- Counts of G1 "Evacuation Failure" and "Pause Full", and ZGC allocation stalls (non-zero counters).
- Workload lines (allocated MB, late slices, hiccups, process CPU), thread CPU groups, cgroup CPU deltas, and the
  hsperf counter sun.threads.total_gc_cpu_time.
Then, per collector, the median of every metric across runs. Nearest-rank percentiles. Python 3 standard library.
"""
import csv
import pathlib
import re
import statistics
import sys

WARMUP_S = 10.0
LINE = re.compile(r"^\[(?P<up>[\d.]+)s\]\[\w+\s*\]\[(?P<tags>[^\]]+?)\s*\] (?P<msg>.*)$")
GC_PAUSE = re.compile(r"^GC\((?P<id>\d+)\) (?P<what>(?:[yYO]: )?Pause .*?) (?P<ms>[\d.]+)ms$")
SAFEPOINT = re.compile(r'^Safepoint "(?P<op>[^"]+)".*Reaching safepoint: (?P<reach>\d+) ns.*At safepoint: (?P<at>\d+) ns.*Total: (?P<total>\d+) ns')
STALL = re.compile(r"Allocation Stalls:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)")


def pct(values, p):
    if not values:
        return None
    s = sorted(values)
    i = max(0, min(len(s) - 1, -(-p * len(s) // 100) - 1))
    return s[int(i)]


def kv(text):
    out = {}
    for m in re.finditer(r"([A-Za-z][A-Za-z0-9.]*)=(-?\d+)", text):
        out[m.group(1)] = int(m.group(2))
    return out


def cgroup(path):
    d = {}
    for line in path.read_text().splitlines():
        k, v = line.split()
        d[k] = int(v)
    return d


def run_summary(run):
    env = (run / "env.txt").read_text()
    collector = re.search(r"collector=(\w+)", env).group(1)
    pauses, safepoints = [], []
    evac_fail = full = stall_lines = 0
    for raw in (run / "gc.log").read_text(errors="replace").splitlines():
        m = LINE.match(raw)
        if not m:
            continue
        up, tags, msg = float(m.group("up")), m.group("tags"), m.group("msg")
        if tags == "safepoint":
            s = SAFEPOINT.match(msg)
            if s:
                safepoints.append((up, s.group("op"), int(s.group("reach")) / 1e6, int(s.group("total")) / 1e6))
            continue
        p = GC_PAUSE.match(msg)
        if p and ((collector == "G1" and tags == "gc") or (collector == "ZGC" and tags == "gc,phases")):
            pauses.append((up, p.group("what"), float(p.group("ms"))))
            if "Evacuation Failure" in msg:
                evac_fail += 1
            if "Pause Full" in msg:
                full += 1
        st = STALL.search(msg)
        if st and any(int(x) for x in st.groups()):
            stall_lines += 1
    out = kv((run / "stdout.txt").read_text())
    before, after = cgroup(run / "cgroup-cpu-before.txt"), cgroup(run / "cgroup-cpu-after.txt")
    perf = (run / "perfcounters.txt").read_text() if (run / "perfcounters.txt").exists() else ""
    gc_cpu_ns = re.search(r"sun\.threads\.total_gc_cpu_time=(\d+)", perf)
    ticks = dict(re.findall(r"threadCpuTicks (\w[\w-]*)=(\d+)", (run / "stdout.txt").read_text()))
    clk = re.search(r"clk_tck=(\d+)", env)
    clk = int(clk.group(1)) if clk else 100
    all_ms = [p[2] for p in pauses]
    steady_ms = [p[2] for p in pauses if p[0] >= WARMUP_S]
    sp_total = [s[3] for s in safepoints]
    sp_reach = [s[2] for s in safepoints]
    sp_gc_total = [s[3] for s in safepoints if s[1].startswith(("G1", "Z"))]
    return {
        "run": run.name,
        "collector": collector,
        "pauses": len(all_ms),
        "pause_sum_ms": round(sum(all_ms), 3),
        "pause_p50_ms": pct(all_ms, 50),
        "pause_p99_ms": pct(all_ms, 99),
        "pause_max_ms": max(all_ms) if all_ms else None,
        "pauses_after_10s": len(steady_ms),
        "pause_max_after_10s_ms": max(steady_ms) if steady_ms else None,
        "safepoints": len(sp_total),
        "gc_safepoints": len(sp_gc_total),
        "gc_safepoint_total_p50_ms": round(pct(sp_gc_total, 50), 3) if sp_gc_total else None,
        "gc_safepoint_total_p99_ms": round(pct(sp_gc_total, 99), 3) if sp_gc_total else None,
        "gc_safepoint_total_max_ms": round(max(sp_gc_total), 3) if sp_gc_total else None,
        "safepoint_reach_max_ms": round(max(sp_reach), 3) if sp_reach else None,
        "evacuation_failures": evac_fail,
        "full_gcs": full,
        "alloc_stall_lines": stall_lines,
        "allocated_mb": out.get("allocatedMB"),
        "late_slices": out.get("lateSlices"),
        "hiccup_p50_us": out.get("hiccupP50us"),
        "hiccup_p99_us": out.get("hiccupP99us"),
        "hiccup_p999_us": out.get("hiccupP999us"),
        "hiccup_max_us": out.get("hiccupMaxUs"),
        "process_cpu_ms": out.get("processCpuMs"),
        "gc_threads_cpu_ms": int(ticks["gc"]) * 1000 // clk if "gc" in ticks else None,
        "workload_threads_cpu_ms": out.get("workloadThreadsCpuMs"),
        "hsperf_gc_cpu_ms": int(gc_cpu_ns.group(1)) // 1_000_000 if gc_cpu_ns else None,
        "cgroup_cpu_ms": (after["usage_usec"] - before["usage_usec"]) // 1000,
        "cgroup_throttled_periods": after.get("nr_throttled", 0) - before.get("nr_throttled", 0),
        "exit": out.get("exit"),
        "pause_types": "; ".join(f"{n}x {w}" for w, n in sorted(count_types(pauses).items())),
    }


def count_types(pauses):
    c = {}
    for _, what, _ in pauses:
        what = re.sub(r" \d+M->\d+M\(\d+M\)$", "", what)  # G1 heap sizes
        what = re.sub(r" \(Evacuation Failure.*\)$", " (Evacuation Failure)", what)
        c[what] = c.get(what, 0) + 1
    return c


def main(folder):
    folder = pathlib.Path(folder)
    rows = [run_summary(d) for d in sorted(folder.iterdir()) if (d / "gc.log").exists()]
    keys = [k for k in rows[0] if k != "pause_types"]
    print(f"# GC summary: {folder.as_posix()}\n")
    print("Generated by parse_gc.py from the raw files in each run folder. Times in ms unless the name says us (microseconds).\n")
    print("## Per run\n")
    print("| metric | " + " | ".join(r["run"] for r in rows) + " |")
    print("|---|" + "---|" * len(rows))
    for k in keys[1:]:
        print(f"| {k} | " + " | ".join("" if r[k] is None else str(r[k]) for r in rows) + " |")
    print("\n## Pause types per run\n")
    for r in rows:
        print(f"- {r['run']}: {r['pause_types']}")
    print("\n## Median across runs, per collector\n")
    collectors = sorted({r["collector"] for r in rows})
    print("| metric | " + " | ".join(f"{c} (n={sum(r['collector'] == c for r in rows)})" for c in collectors) + " |")
    print("|---|" + "---|" * len(collectors))
    for k in keys[2:]:
        cells = []
        for c in collectors:
            vals = [r[k] for r in rows if r["collector"] == c and isinstance(r[k], (int, float))]
            cells.append("" if not vals else str(statistics.median(vals)))
        print(f"| {k} | " + " | ".join(cells) + " |")
    with open(folder / "summary.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main(sys.argv[1])
