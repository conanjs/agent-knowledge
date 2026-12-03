"""PR2 for python/concurrency/synchronization-deep-dive.md: one Manager dict update against one locked Value increment.
Same method as bench_perf.py: the two variants run interleaved in 5 rounds; a round keeps the best of 3 timeit repeats.
Run 3 times: python3.15 -I bench_manager.py"""
import multiprocessing as mp, os, statistics, sys, timeit

def main():
    print(sys.version.split()[0], "| start method:", mp.get_start_method(),
          "| load average at start:", " ".join(f"{x:.2f}" for x in (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3)))
    with mp.Manager() as m:
        d, v = m.dict(n=0), mp.Value("i", 0)
        def manager_update():                  # a read and a write: two messages to the manager's process
            d["n"] = d["n"] + 1
        def locked_increment():
            with v.get_lock(): v.value += 1
        variants = (("Manager dict update", manager_update, 200), ("Value under get_lock()", locked_increment, 20_000))
        samples = {label: [] for label, _, _ in variants}
        for _ in range(5):
            for label, fn, number in variants:
                samples[label].append(min(timeit.repeat(fn, number=number, repeat=3)) / number)
    for label, _, number in variants:
        xs = samples[label]
        print(f"{label:24s} min {min(xs) * 1e6:8.2f} us | median {statistics.median(xs) * 1e6:8.2f} us per operation ({number:,} calls x 3 repeats x 5 rounds)")
    ratio = statistics.median(samples[variants[0][0]]) / statistics.median(samples[variants[1][0]])
    print(f"median Manager update / median locked increment: {ratio:.0f}")
    print("load average at end:", " ".join(f"{x:.2f}" for x in (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3)))

if __name__ == "__main__":
    main()
