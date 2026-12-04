"""T-159 (no timing): summarizes the 18 outputs of run_t159_quiet.ps1. For each case and variant it prints the median of
the 3 runs in ns per item with the lowest and highest run, and the ratio of the second form to the first, taken within
each run (median of the 3 runs' ratios, lowest-highest). Then ratios of the medians between variants.
Run: python -I summarize_t159.py out-t159"""
import pathlib, statistics, sys

VARIANTS = ["win_default", "win_default_mimalloc", "win_default_malloc", "win_ft", "linux_default", "linux_default_mimalloc"]
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "out-t159")
ns, forms = {}, {}  # ns: (variant, case, form) -> ns per item, one per run; forms: case -> its two forms in printed order
for v in VARIANTS:
    for run in (1, 2, 3):
        for line in (out / f"{v}_run{run}.out").read_text().splitlines():
            if line.startswith("RESULT "):
                case, form, per_item, _ = (x.strip() for x in line[len("RESULT "):].split("|"))
                ns.setdefault((v, case, form), []).append(float(per_item.split()[0]))
                if form not in forms.setdefault(case, []):
                    forms[case].append(form)


def cell(xs):
    return f"{statistics.median(xs):.2f} ({min(xs):.2f}-{max(xs):.2f})"


print("T-159 quiet pass: ns per item, median of 3 runs (lowest-highest run); last column: second form / first form, per run")
for case, (first, second) in forms.items():
    print(f"\n{case:32s}{first:24s}{second:24s}{second} / {first}")
    for v in VARIANTS:
        a, b = ns[(v, case, first)], ns[(v, case, second)]
        print(f"{v:32s}{cell(a):24s}{cell(b):24s}{cell([y / x for x, y in zip(a, b)])}")

PAIRS = {"A": ("win_default_mimalloc", "win_default"), "B": ("win_default_malloc", "win_default"),
         "C": ("win_ft", "win_default"), "D": ("linux_default_mimalloc", "linux_default"),
         "E": ("win_default", "linux_default"), "F": ("win_default_mimalloc", "linux_default_mimalloc")}
print("\nRatios of the medians:")
for k, (a, b) in PAIRS.items():
    print(f"  {k} = {a} / {b}")
print(f"{'':42s}" + "".join(f"{k:>8s}" for k in PAIRS))
for case, case_forms in forms.items():
    for form in case_forms:
        med = {v: statistics.median(ns[(v, case, form)]) for v in VARIANTS}
        print(f"{case + ' | ' + form:42s}" + "".join(f"{med[a] / med[b]:8.2f}" for a, b in PAIRS.values()))
