"""Print, verbatim, the timing lines of the probes that were run three times (outputs *_run1.out to *_run3.out).
Run: python3.15 -I summarize_timed.py"""
import os
here = os.path.dirname(os.path.abspath(__file__))
plan = (("bench_passwords", ("ms per call", "times the sha256 median", "load average")),
        ("probe_classes", ("median",)),
        ("probe_testing", ("ns per disabled call", "log calls took")))
for probe, markers in plan:
    for r in (1, 2, 3):
        name = f"{probe}_run{r}.out"
        print(f"== {name}")
        for line in open(os.path.join(here, name), encoding="utf-8"):
            if any(m in line for m in markers):
                print(line.rstrip())
