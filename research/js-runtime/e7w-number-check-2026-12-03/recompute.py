"""Recompute every E7w figure (and the W figures quoted next to them) from the raw
lab output files. Read-only: it only reads files under D:\\Company\\labs-windows.

Usage: python -I recompute.py > recompute-out.txt
"""
import csv, os, re, statistics, sys
sys.stdout.reconfigure(encoding="utf-8")

E = r"D:\Company\labs-windows\js\out\electron-45.6.0"
W = r"D:\Company\labs-windows\js\out"


def out_section(path):
    """Text after '# ---- output' (and before '# ---- stderr' if present)."""
    t = open(path, encoding="utf-8", errors="replace").read()
    head, _, rest = t.partition("# ---- output\n")
    body, _, err = rest.partition("# ---- stderr")
    return head, body, err


def runs(doc, script, build="electron", variant=None, base=None):
    base = base or (E if build == "electron" else W)
    res = []
    for r in (1, 2, 3):
        mid = f"__{variant}" if variant else ""
        p = os.path.join(base, doc, f"{script}__{build}{mid}__r{r}.txt")
        res.append(out_section(p))
    return res


def f(x, d=4):
    return f"{x:.{d}f}"


def rng(vals, d=4):
    return f"{f(min(vals), d)} .. {f(max(vals), d)}"


def H(t):
    print()
    print("=" * 8, t)


num = r"([0-9]+(?:\.[0-9]+)?)"

# ---------------------------------------------------------------- run log / csv
H("runs.csv timing rows")
rows = [r for r in csv.DictReader(open(os.path.join(E, "runs.csv"), encoding="utf-8")) if r["phase"] == "timing"]
print("timing rows:", len(rows))
print("first start:", rows[0]["time"], "last start:", rows[-1]["time"], "last wall ms:", rows[-1]["wall_ms"])
ends = []
from datetime import datetime, timedelta
for r in rows:
    t = datetime.fromisoformat(r["time"])
    ends.append(t + timedelta(milliseconds=int(r["wall_ms"])))
print("latest end (start+wall):", max(ends).isoformat())
cpu = [float(r["cpu_pct"]) for r in rows]
print("all 87: cpu min/max/median:", min(cpu), max(cpu), statistics.median(cpu))
for doc in ("compiler", "object", "memory", "engine"):
    c = [float(r["cpu_pct"]) for r in rows if r["doc"] == doc]
    print(f"  {doc}: n={len(c)} min={min(c)} max={max(c)}")
print("exit codes:", {(r['id'], r['exit']) for r in rows if r["exit"] != "0"})
print("ac:", {r["ac"] for r in rows}, "plan:", {r["plan"] for r in rows})
scripts = {(r["doc"], r["id"], r["variant"]) for r in rows}
print("distinct scripts:", len(scripts))
reps = {}
for r in rows:
    reps.setdefault((r["doc"], r["id"], r["variant"]), []).append(r["rep"])
print("reps per script all == [1,2,3]:", all(sorted(v) == ["1", "2", "3"] for v in reps.values()))
# waited counts in headers
waited = []
for doc in ("compiler", "object", "memory", "engine"):
    for fn in os.listdir(os.path.join(E, doc)):
        if fn.endswith(".txt") and not fn.endswith(".raw.txt"):
            h = open(os.path.join(E, doc, fn), encoding="utf-8", errors="replace").read(1200)
            m = re.search(r"machine before the run: (\S+) .*?waited ([^)]*)\)", h)
            if m and m.group(1).startswith("2026-12-03T15:"):
                waited.append(m.group(2))
print("timing-phase headers:", len(waited), "waited values:", sorted(set(waited)))

# ---------------------------------------------------------------- loops-bench
H("loops-bench")
lb_re = re.compile(r"^\s+(for \(let i \.\.\.\)|for\.\.\.of|forEach|reduce)\s+median\s+" + num + r" ms per round\s+entry tier after: (\w+)", re.M)


def parse_lb(body):
    a, _, b = body.partition("B: ")
    pa = {m.group(1): (float(m.group(2)), m.group(3)) for m in lb_re.finditer(a)}
    pb = {m.group(1): (float(m.group(2)), m.group(3)) for m in lb_re.finditer(b)}
    return pa, pb


IDX, FO, FE, RD = "for (let i ...)", "for...of", "forEach", "reduce"
for label, build, variant in (("E7w b14 (mask copies)", "electron", "b14"), ("E7w as printed", "electron", None), ("W 24.22.1", "24.22.1", None)):
    rs = [parse_lb(b) for _, b, _ in runs("compiler", "loops-bench", build, variant)]
    print("--", label)
    for part, k in (("A", 0), ("B", 1)):
        for i, r in enumerate(rs, 1):
            d = r[k]
            print(f"  {part} r{i}: " + ", ".join(f"{n}={d[n][0]} [{d[n][1]}]" for n in (IDX, FO, FE, RD))
                  + " | ratios fo=%s fe=%s rd=%s" % tuple(f(d[n][0] / d[IDX][0], 4) for n in (FO, FE, RD)))
        idx = [r[k][IDX][0] for r in rs]
        print(f"  {part} index loop range: {min(idx)} .. {max(idx)}")
        for n in (FO, FE, RD):
            per = [r[k][n][0] / r[k][IDX][0] for r in rs]
            vals = [r[k][n][0] for r in rs]
            print(f"  {part} {n}: ms {min(vals)} .. {max(vals)}; per-run ratio {rng(per)}; range-end ratio {f(min(vals)/max(idx))} .. {f(max(vals)/min(idx))}")
        fe_rd = [r[k][n][0] for r in rs for n in (FE, RD)]
        fe_rd_ratio = [r[k][n][0] / r[k][IDX][0] for r in rs for n in (FE, RD)]
        print(f"  {part} forEach+reduce: ms {min(fe_rd)} .. {max(fe_rd)}; per-run ratio {rng(fe_rd_ratio)}; range-end {f(min(fe_rd)/max(idx))} .. {f(max(fe_rd)/min(idx))}")

# ---------------------------------------------------------------- loops-var
H("loops-var")
lv_re = re.compile(r"^(sum|odd squares)\s+(\d+) items x\s+(\d+) calls: for\s+" + num + r" ms, forEach\s+" + num + r" ms \(x" + num + r"\), reduce\s+" + num + r" ms \(x" + num + r"\); tiers after: (\w+)/(\w+)/(\w+)", re.M)


def parse_lv(body):
    return [dict(body=m.group(1), n=int(m.group(2)), calls=int(m.group(3)), for_=float(m.group(4)), fe=float(m.group(5)),
                 xfe=float(m.group(6)), rd=float(m.group(7)), xrd=float(m.group(8)), tiers=(m.group(9), m.group(10), m.group(11)))
            for m in lv_re.finditer(body)]


for label, build, variant in (("E7w b14", "electron", "b14"), ("E7w as printed", "electron", None), ("W 24.22.1", "24.22.1", None)):
    rs = [parse_lv(b) for _, b, _ in runs("compiler", "loops-var", build, variant)]
    print("--", label)
    for i, r in enumerate(rs, 1):
        for row in r:
            print(f"  r{i} {row['body']:<11} {row['n']:>7}: for {row['for_']} fe {row['fe']} (x{row['xfe']}) rd {row['rd']} (x{row['xrd']}) tiers {'/'.join(row['tiers'])}")
    for body in ("sum", "odd squares"):
        allTF = [row for r in rs for row in r if row["body"] == body and row["tiers"] == ("TurboFan",) * 3]
        print(f"  {body}: all-TurboFan rows (n,run-agnostic): {sorted({row['n'] for row in allTF})}; xfe {sorted(row['xfe'] for row in allTF)}; xrd {sorted(row['xrd'] for row in allTF)}")
        m100k = [row for r in rs for row in r if row["body"] == body and row["n"] == 100000]
        print(f"  {body} 100000: tiers {sorted({row['tiers'] for row in m100k})} xrd {sorted(row['xrd'] for row in m100k)} xfe {sorted(row['xfe'] for row in m100k)}")
        m1m = [row for r in rs for row in r if row["body"] == body and row["n"] == 1000000]
        print(f"  {body} 1e6: tiers {sorted({row['tiers'] for row in m1m})}")
        # W: same rows as E7w all-TF rows (10 000 and 100)
        same = [row for r in rs for row in r if row["body"] == body and row["n"] in (10000, 100)]
        print(f"  {body} rows 10000+100: tiers {sorted({row['tiers'] for row in same})} xfe {sorted(row['xfe'] for row in same)} xrd {sorted(row['xrd'] for row in same)}")
    tiers_all = sorted({(row['body'], row['n'], row['tiers']) for r in rs for row in r})
    print("  tiers by row:", tiers_all)

# ---------------------------------------------------------------- warmup
H("warmup")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    print("--", label)
    for i, (_, b, _) in enumerate(runs("compiler", "warmup", build), 1):
        rows_ = {ln.split()[0]: [int(x) for x in ln.split()[1:]] for ln in b.strip().splitlines()}
        for k, v in rows_.items():
            print(f"  r{i} {k:<8} " + " ".join(f"{j+1}:{x}" for j, x in enumerate(v)))
        fe = rows_["forEach"]; rd = rows_["reduce"]; fo = rows_["for"]
        print(f"  r{i} reduce rounds1-8 {min(rd[:8])}..{max(rd[:8])} round9 {rd[8]} rounds10+ {min(rd[9:])}..{max(rd[9:])}; forEach r1 {fe[0]} rounds2+ {min(fe[1:])}..{max(fe[1:])} sorted2+ {sorted(fe[1:])}; for {min(fo)}..{max(fo)} sorted {sorted(fo)}")

# ---------------------------------------------------------------- object
H("dicttime")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    fa, dc = [], []
    for _, b, _ in runs("object", "dicttime", build):
        fa.append(float(re.search(r"fast object\s+" + num + " ms", b).group(1)))
        dc.append(float(re.search(r"dictionary-mode\s+" + num + " ms", b).group(1)))
    per = [d / x for d, x in zip(dc, fa)]
    print(f"  {label}: fast {fa} dict {dc}; per-run ratio {[f(p) for p in per]}; range-end {f(min(dc)/max(fa))} .. {f(max(dc)/min(fa))}")

H("concat")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    vals = []
    for i, (_, b, _) in enumerate(runs("object", "concat", build), 1):
        v = [(int(m.group(1)), float(m.group(2))) for m in re.finditer(r"n =\s+(\d+): median " + num, b)]
        print(f"  {label} r{i}: {v}")
        vals += [x for _, x in v]
    print(f"  {label}: all ns/char {min(vals)} .. {max(vals)}")

H("concat-var")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    fl, rd = {}, {}
    ratios = []
    for i, (_, b, _) in enumerate(runs("object", "concat-var", build), 1):
        f1 = {int(m.group(1)): float(m.group(2)) for m in re.finditer(r"flatten once, n =\s+(\d+): median " + num, b)}
        r1 = {int(m.group(1)): float(m.group(2)) for m in re.finditer(r"read after every append, n =\s+(\d+): median " + num, b)}
        print(f"  {label} r{i}: flatten {f1}; read {r1}")
        for k, v in f1.items(): fl.setdefault(k, []).append(v)
        for k, v in r1.items(): rd.setdefault(k, []).append(v)
        ratios.append(f1[12800000] / f1[100000])
    for k in sorted(fl): print(f"  {label} flatten n={k}: {min(fl[k])} .. {max(fl[k])}")
    print(f"  {label} flatten 100k..1.6M combined: {min(fl[100000]+fl[1600000])} .. {max(fl[100000]+fl[1600000])}")
    print(f"  {label} 12.8M/100k per run: {[f(x) for x in ratios]}; range-end {f(min(fl[12800000])/max(fl[100000]))} .. {f(max(fl[12800000])/min(fl[100000]))}")
    for k in sorted(rd): print(f"  {label} read n={k}: {min(rd[k])} .. {max(rd[k])}")
    for i in range(3):
        ks = sorted(rd)
        print(f"  {label} r{i+1} read doubling ratios: {[f(rd[ks[j+1]][i]/rd[ks[j]][i],3) for j in range(len(ks)-1)]}")

H("proxytime")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    P = {"plain": [], "getter": [], "proxy, no traps": [], "proxy, get trap": []}
    for _, b, _ in runs("object", "proxytime", build):
        for k in P:
            P[k].append(float(re.search(re.escape(k) + r"\s+" + num + " ms", b).group(1)))
    print(f"  {label}: {P}")
    for k in ("getter", "proxy, no traps", "proxy, get trap"):
        per = [x / y for x, y in zip(P[k], P["plain"])]
        print(f"  {label} {k}/plain per run {[f(p) for p in per]}; range-end {f(min(P[k])/max(P['plain']))} .. {f(max(P[k])/min(P['plain']))}")

H("holey")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    pk, ho, rr = [], [], []
    for i, (_, b, _) in enumerate(runs("object", "holey", build), 1):
        kinds = re.search(r"^kinds:.*$", b, re.M).group(0)
        for m in re.finditer(r"round (\d+): packed " + num + " ms, holey " + num + " ms", b):
            p, h = float(m.group(2)), float(m.group(3))
            pk.append(p); ho.append(h); rr.append(h / p)
        print(f"  {label} r{i}: {kinds}")
    print(f"  {label}: packed {min(pk)} .. {max(pk)}; holey {min(ho)} .. {max(ho)}; holey/packed per round {[f(x,4) for x in rr]}")
    print(f"  {label}: % slower per round {[f((x-1)*100,2) for x in rr]}; min {f((min(rr)-1)*100,2)} max {f((max(rr)-1)*100,2)}; >25%: {sum(1 for x in rr if x > 1.25)} of {len(rr)}")

H("prealloc")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    pu, na = [], []
    for _, b, _ in runs("object", "prealloc", build):
        m = re.search(r"n =\s+1000000: push " + num + r" ms, new Array\(n\) " + num + " ms", b)
        pu.append(float(m.group(1))); na.append(float(m.group(2)))
    per = [x / y for x, y in zip(pu, na)]
    print(f"  {label}: push {pu} newArray {na}; per-run {[f(p) for p in per]}; range-end {f(min(pu)/max(na))} .. {f(max(pu)/min(na))}")

# ---------------------------------------------------------------- memory
H("gc-trace")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    for i, (_, b, _) in enumerate(runs("memory", "gc-trace_tgc_gc", build), 1):
        lines = [ln for ln in b.splitlines() if ": Scavenge" in ln or "Mark-Compact" in ln]
        mc = [ln for ln in lines if "Mark-Compact" in ln]
        idx = lines.index(mc[0]) if mc else None
        nscav_before = sum(1 for ln in lines[:idx] if ": Scavenge" in ln) if mc else None
        pause = re.search(r"MB, " + num + r" / ", mc[0]).group(1) if mc else None
        pooled = "pooled: 0.0 MB," in mc[0] if mc else None
        mu1 = " (average mu" in mc[0] and "  (average mu" not in mc[0]
        print(f"  {label} r{i}: MC lines {len(mc)}, scavenges before {nscav_before}, pause {pause}, pooled-spelling {pooled}, one-space-before-(average mu {mu1}; kind {re.search(r'ms: (.*?Mark-Compact)', mc[0]).group(1)}")

H("gc-major")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    for i, (_, b, _) in enumerate(runs("memory", "gc-major_tgc", build), 1):
        mc = [ln for ln in b.splitlines() if "Mark-Compact" in ln]
        for ln in mc:
            kind = re.search(r"ms: (.*?Mark-Compact)", ln).group(1)
            pause = re.search(r"MB, " + num + r" / ", ln).group(1)
            steps = re.search(r"in (\d+) steps", ln)
            print(f"  {label} r{i}: {kind} pause {pause} steps {steps.group(1) if steps else None}")

H("pretenure-count")
for i, (_, b, _) in enumerate(runs("memory", "pretenure-count"), 1):
    print(f"  E7w r{i}: " + " | ".join(ln.strip() for ln in b.splitlines()[1:]))

H("lazy-timing")
lt_re = re.compile(r"^(1% called|all called), (declarations|parenthesized)\s+(\(default\)|--no-lazy|--max-lazy)\s+median\s+" + num + " ms", re.M)
LT = {}
for label, build, variant in (("E7w", "electron", None), ("W 24.22.1", "24.22.1", "norm")):
    d = {}
    for _, b, _ in runs("memory", "lazy-timing", build, variant):
        for m in lt_re.finditer(b):
            d.setdefault((m.group(1), m.group(2), m.group(3)), []).append(float(m.group(4)))
    LT[label] = d
    for k, v in d.items():
        print(f"  {label} {k}: {v} -> {min(v)} .. {max(v)}")
    a = d[("1% called", "parenthesized", "(default)")]; c = d[("1% called", "declarations", "(default)")]
    print(f"  {label} 1%: paren/decl per run {[f(x/y) for x, y in zip(a, c)]}; range-end {f(min(a)/max(c))} .. {f(max(a)/min(c))}")
    a = d[("all called", "parenthesized", "(default)")]; c = d[("all called", "declarations", "(default)")]
    per = [x / y for x, y in zip(a, c)]
    print(f"  {label} all: paren/decl per run {[f(x) for x in per]}; faster % {[f((1-x)*100,2) for x in per]}; range-end {f(min(a)/max(c))} .. {f(max(a)/min(c))}")

H("code-cache")
cc_re = re.compile(r"^(no cache|cache made before running|cache made after running)\s+compile \+ run median\s+" + num + " ms", re.M)
CC = {}
for label, build, variant in (("E7w", "electron", None), ("W 24.22.1", "24.22.1", "norm")):
    d = {}
    for i, (_, b, _) in enumerate(runs("memory", "code-cache", build, variant), 1):
        for m in cc_re.finditer(b):
            d.setdefault(m.group(1), []).append(float(m.group(2)))
        acc = [ln for ln in b.splitlines() if "cachedDataRejected" in ln]
        print(f"  {label} r{i} lines: {acc}")
    CC[label] = d
    for k, v in d.items():
        print(f"  {label} {k}: {v} -> {min(v)} .. {max(v)}")
    n, bf, af = d["no cache"], d["cache made before running"], d["cache made after running"]
    print(f"  {label} before/none per run {[f(x/y) for x, y in zip(bf, n)]}; none/after per run {[f(y/x) for x, y in zip(af, n)]}")

H("compile-cache")
cpc_re = re.compile(r"^(no compile cache|empty cache each time|cache already filled)\s+status \S+\s+median\s+" + num + " ms", re.M)
CPC = {}
for label, build, variant in (("E7w", "electron", None), ("W 24.22.1", "24.22.1", "norm")):
    d = {}
    for _, b, _ in runs("memory", "compile-cache", build, variant):
        for m in cpc_re.finditer(b):
            d.setdefault(m.group(1), []).append(float(m.group(2)))
    CPC[label] = d
    for k, v in d.items():
        print(f"  {label} {k}: {v} -> {min(v)} .. {max(v)}")
    n, fi, em = d["no compile cache"], d["cache already filled"], d["empty cache each time"]
    print(f"  {label} filled faster than none per run %: {[f((1-x/y)*100,3) for x, y in zip(fi, n)]}; range-end {f((1-max(fi)/min(n))*100,3)} .. {f((1-min(fi)/max(n))*100,3)}")
    print(f"  {label} empty slower than none per run: {[x > y for x, y in zip(em, n)]}")

H("forced-gc")
FG = {}
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    d = {}
    for _, b, _ in runs("memory", "forced-gc_gc", build):
        for m in re.finditer(r"heapUsed\s+(\d+) MiB: gc\(\) blocks for median\s+" + num + " ms", b):
            d.setdefault(int(m.group(1)), []).append(float(m.group(2)))
    FG[label] = d
    print(f"  {label}: " + "; ".join(f"{k} MiB: {v} -> {min(v)} .. {max(v)}" for k, v in d.items()))

H("snapshot")
for i, (h, b, err) in enumerate(runs("memory", "snapshot"), 1):
    ex = re.search(r"# exit (\d+)", h).group(1)
    print(f"  r{i}: exit {ex}; has ERR_NOT_BUILDING_SNAPSHOT {('ERR_NOT_BUILDING_SNAPSHOT' in err)}; "
          f"msg {'Error [ERR_NOT_BUILDING_SNAPSHOT]: Operation cannot be invoked when not building startup snapshot' in err}; "
          f"frame {'at Object.setDeserializeMainFunction (node:internal/v8/startup_snapshot:110:3)' in err}; "
          f"cmdfail {'Error: Command failed:' in err}; snapshot-blob+build-snapshot {'--snapshot-blob' in err and '--build-snapshot' in err}")

H("E7w vs W ms (range ends), lazy/code-cache/compile-cache")
allr = []
for k in LT["E7w"]:
    e, w = LT["E7w"][k], LT["W 24.22.1"][k]
    lo, hi = min(e) / max(w), max(e) / min(w)
    allr += [lo, hi]
    print(f"  lazy {k}: E7w {min(e)}..{max(e)} W {min(w)}..{max(w)} -> {f(lo)} .. {f(hi)}")
for k in CC["E7w"]:
    e, w = CC["E7w"][k], CC["W 24.22.1"][k]
    lo, hi = min(e) / max(w), max(e) / min(w)
    allr += [lo, hi]
    print(f"  code-cache {k}: E7w {min(e)}..{max(e)} W {min(w)}..{max(w)} -> {f(lo)} .. {f(hi)}")
for k in CPC["E7w"]:
    e, w = CPC["E7w"][k], CPC["W 24.22.1"][k]
    lo, hi = min(e) / max(w), max(e) / min(w)
    allr += [lo, hi]
    print(f"  compile-cache {k}: E7w {min(e)}..{max(e)} W {min(w)}..{max(w)} -> {f(lo)} .. {f(hi)}")
print(f"  overall range-end ratio min {f(min(allr))} max {f(max(allr))}")
lr = []
for k in LT["E7w"]:
    e, w = LT["E7w"][k], LT["W 24.22.1"][k]
    lr += [min(e) / max(w), max(e) / min(w)]
print(f"  lazy-timing only: min {f(min(lr))} max {f(max(lr))}")
lr2 = []
for k in (("1% called", "declarations", "(default)"), ("1% called", "parenthesized", "(default)"), ("1% called", "parenthesized", "--max-lazy"), ("all called", "declarations", "(default)"), ("all called", "parenthesized", "(default)")):
    e, w = LT["E7w"][k], LT["W 24.22.1"][k]
    lr2 += [min(e) / max(w), max(e) / min(w)]
print(f"  lazy-timing, only the 5 rows quoted: min {f(min(lr2))} max {f(max(lr2))}")

# ---------------------------------------------------------------- engine
H("mega-timing")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    d = {}
    for _, b, _ in runs("engine", "mega-timing", build):
        for m in re.finditer(r"id(\d+): \d+ shape\(s\), median of 7 runs " + num + " ms", b):
            d.setdefault(int(m.group(1)), []).append(float(m.group(2)))
    print(f"  {label}: " + "; ".join(f"{k}: {v} -> {min(v)} .. {max(v)}" for k, v in d.items()))
    print(f"  {label} 8/1 per run {[f(x/y) for x, y in zip(d[8], d[1])]}; range-end {f(min(d[8])/max(d[1]))} .. {f(max(d[8])/min(d[1]))}")
    if label == "E7w": MEGA_E = d
    else: MEGA_W = d

H("deopt-cost (overflow.sh timing)")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    c, m_ = [], []
    for _, b, _ in runs("engine", "deopt-cost", build):
        c.append(float(re.search(r"clean: median of 9 runs " + num, b).group(1)))
        m_.append(float(re.search(r"mixed: median of 9 runs " + num, b).group(1)))
    print(f"  {label}: clean {c} mixed {m_}; per run {[f(x/y) for x, y in zip(m_, c)]}; range-end {f(min(m_)/max(c))} .. {f(max(m_)/min(c))}")
    if label == "E7w": DC_E = (c, m_)
    else: DC_W = (c, m_)

H("evalcost-timing")
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    pl, we, sc = [], [], []
    for i, (_, b, _) in enumerate(runs("engine", "evalcost-timing", build), 1):
        pl.append(float(re.search(r"plain: 1e6 calls, median of 7 runs " + num, b).group(1)))
        we.append(float(re.search(r"withEval: 1e6 calls, median of 7 runs " + num, b).group(1)))
        sc.append(int(re.search(r"withEval.*scavenges so far: (\d+)", b).group(1)))
        raw = open(os.path.join(E if build == "electron" else W, "engine", f"evalcost-timing__{build}__r{i}.raw.txt"), encoding="utf-8", errors="replace").read()
        nscav_raw = len(re.findall(r": Scavenge ", raw))
        nscav_out = len(re.findall(r": Scavenge ", b))
        tf = re.findall(r"TurboFan=(\w+)", b)
        print(f"  {label} r{i}: plain {pl[-1]} withEval {we[-1]} printed scavenges {sc[-1]}; Scavenge lines raw {nscav_raw}, in .txt {nscav_out}; TurboFan= {tf}")
    print(f"  {label}: per run {[f(x/y) for x, y in zip(we, pl)]}; range-end {f(min(we)/max(pl))} .. {f(max(we)/min(pl))}")

H("access")
ACC = {}
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    d = {}
    tfs = []
    for _, b, _ in runs("engine", "access", build):
        for k, pat in (("plain", r"plain data property"), ("class", r"getter on a class"), ("lit", r"getter in an object literal"), ("proxy", r"Proxy with a get trap")):
            d.setdefault(k, []).append(float(re.search(pat + r": median of 7 runs " + num, b).group(1)))
        tfs += re.findall(r"TurboFan=(\w+)", b)
    ACC[label] = d
    print(f"  {label}: {d}; TurboFan= {sorted(set(tfs))}")
    print(f"  {label} lit/class per run {[f(x/y) for x, y in zip(d['lit'], d['class'])]}; range-end {f(min(d['lit'])/max(d['class']))} .. {f(max(d['lit'])/min(d['class']))}")
    print(f"  {label} proxy/plain per run {[f(x/y) for x, y in zip(d['proxy'], d['plain'])]}; range-end {f(min(d['proxy'])/max(d['plain']))} .. {f(max(d['proxy'])/min(d['plain']))}")

H("loops (engine)")
LP = {}
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    d = {}
    tfs = []
    for _, b, _ in runs("engine", "loops", build):
        for k, pat in (("for", r"for \(let i = 0; \.\.\.\)"), ("forof", r"for\.\.\.of"), ("forEach", r"forEach"), ("forin", r"for\.\.\.in")):
            d.setdefault(k, []).append(float(re.search(pat + r": median of 7 runs " + num, b).group(1)))
        tfs += re.findall(r"TurboFan=(\w+)", b)
    LP[label] = d
    print(f"  {label}: {d}; TurboFan= {sorted(set(tfs))}")
    for k in ("forin", "forEach"):
        print(f"  {label} {k}/for per run {[f(x/y) for x, y in zip(d[k], d['for'])]}; range-end {f(min(d[k])/max(d['for']))} .. {f(max(d[k])/min(d['for']))}")

H("protect")
PR = {}
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    d = {}
    for patch in ("none", "species", "iterator", "elements"):
        for _, b, _ in runs("engine", f"protect-{patch}", build):
            m = re.search(r"protectors species=(\w+) iterator=(\w+) noElements=(\w+) \| medians of 7 runs: spread \[\.\.\.a\] " + num + r" ms, a\.map\(f\) " + num + r" ms, a\.slice\(\) " + num + " ms", b)
            d.setdefault(patch, []).append(dict(prot=(m.group(1), m.group(2), m.group(3)), spread=float(m.group(4)), map=float(m.group(5)), slice=float(m.group(6))))
    PR[label] = d
    for patch, lst in d.items():
        print(f"  {label} {patch}: prot {[x['prot'] for x in lst]}; spread {[x['spread'] for x in lst]} map {[x['map'] for x in lst]} slice {[x['slice'] for x in lst]}")
    sp = [x["slice"] for x in d["species"]]; no = [x["slice"] for x in d["none"]]; el = [x["slice"] for x in d["elements"]]
    print(f"  {label} species slice / none slice per run (same r) {[f(x/y) for x, y in zip(sp, no)]}; range-end {f(min(sp)/max(no))} .. {f(max(sp)/min(no))}")
    print(f"  {label} elements slice / none slice per run {[f(x/y) for x, y in zip(el, no)]}; range-end {f(min(el)/max(no))} .. {f(max(el)/min(no))}")

H("setproto")
SP = {}
for label, build in (("E7w", "electron"), ("W 24.22.1", "24.22.1")):
    d = {}
    share = []
    for _, b, _ in runs("engine", "setproto", build):
        for k in ("viaClass", "viaLiteral", "viaCreate", "viaSetPrototypeOf"):
            m = re.search(k + r": 1e6 objects, median of 7 runs " + num + r" ms, two objects share a map: (\w+)", b)
            d.setdefault(k, []).append(float(m.group(1))); share.append(m.group(2))
    SP[label] = d
    print(f"  {label}: {d}; share {sorted(set(share))}")
    print(f"  {label} literal/create per run {[f(x/y) for x, y in zip(d['viaLiteral'], d['viaCreate'])]}; range-end {f(min(d['viaLiteral'])/max(d['viaCreate']))} .. {f(max(d['viaLiteral'])/min(d['viaCreate']))}")

H("E7w vs W, run by run (same run number) and range ends")
def cmp(name, e, w):
    per = [x / y for x, y in zip(e, w)]
    print(f"  {name}: E7w {e} W {w}; per run {[f(p) for p in per]}; range-end {f(min(e)/max(w))} .. {f(max(e)/min(w))}")
cmp("access proxy", ACC["E7w"]["proxy"], ACC["W 24.22.1"]["proxy"])
cmp("access class getter", ACC["E7w"]["class"], ACC["W 24.22.1"]["class"])
cmp("access plain", ACC["E7w"]["plain"], ACC["W 24.22.1"]["plain"])
cmp("access literal getter", ACC["E7w"]["lit"], ACC["W 24.22.1"]["lit"])
cmp("loops forin", LP["E7w"]["forin"], LP["W 24.22.1"]["forin"])
cmp("loops forEach", LP["E7w"]["forEach"], LP["W 24.22.1"]["forEach"])
cmp("loops for", LP["E7w"]["for"], LP["W 24.22.1"]["for"])
cmp("loops forof", LP["E7w"]["forof"], LP["W 24.22.1"]["forof"])
cmp("mega 1", MEGA_E[1], MEGA_W[1]); cmp("mega 4", MEGA_E[4], MEGA_W[4]); cmp("mega 8", MEGA_E[8], MEGA_W[8])
cmp("overflow clean", DC_E[0], DC_W[0]); cmp("overflow mixed", DC_E[1], DC_W[1])
for patch in ("none", "species", "iterator", "elements"):
    for k in ("spread", "map", "slice"):
        cmp(f"protect {patch} {k}", [x[k] for x in PR["E7w"][patch]], [x[k] for x in PR["W 24.22.1"][patch]])
for k in SP["E7w"]:
    cmp(f"setproto {k}", SP["E7w"][k], SP["W 24.22.1"][k])
