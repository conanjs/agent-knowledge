"""T-159 (no timing): which instructions the interpreter runs for the loops of bench_builtins.py and bench_perf.py
whose Windows ratios differed, after warm-up. Prints the specialized instruction names of each loop body.
Run: python -I t159_dis.py   (and python3.15t -I t159_dis.py)"""
import dis, random, sys

random.seed(1)
big = [random.randrange(1_000_000) for _ in range(100_000)]
text = "".join(random.choice("abcdefg\n") for _ in range(100_000))
parts = [f"{i:09d};" for i in range(1000)]


def loop_max():
    best = big[0]
    for x in big:
        if x > best: best = x
    return best


def loop_count():
    n = 0
    for ch in text:
        if ch == "\n": n += 1
    return n


def plus_equal(parts):
    s = ""
    for p in parts: s += p
    return s


for _ in range(5):
    loop_max(); loop_count(); plus_equal(parts)

print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled())
for f in (loop_max, loop_count, plus_equal):
    names = [i.opname for i in dis.get_instructions(f, adaptive=True)]
    loop = names[names.index("FOR_ITER") if "FOR_ITER" in names else next(k for k, n in enumerate(names) if n.startswith("FOR_ITER")):]
    print(f"{f.__name__:11s}", " ".join(n for n in loop if n not in ("CACHE", "NOT_TAKEN")))
print("max(big) is", type(max).__name__, "| text.count is", type(text.count).__name__)
