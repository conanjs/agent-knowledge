"""Start-CPU ranges and medians per subset of the 87 timing runs (runs.csv)."""
import csv, statistics, sys
sys.stdout.reconfigure(encoding="utf-8")
rows = [r for r in csv.DictReader(open(r"D:\Company\labs-windows\js\out\electron-45.6.0\runs.csv", encoding="utf-8")) if r["phase"] == "timing"]
def show(name, sel):
    c = [float(r["cpu_pct"]) for r in rows if sel(r)]
    print(f"{name}: n={len(c)} min={min(c)} max={max(c)} median={statistics.median(c)}")
show("all", lambda r: True)
show("compiler", lambda r: r["doc"] == "compiler")
show("engine", lambda r: r["doc"] == "engine")
show("compiler+engine", lambda r: r["doc"] in ("compiler", "engine"))
show("object", lambda r: r["doc"] == "object")
show("memory", lambda r: r["doc"] == "memory")
show("object+engine", lambda r: r["doc"] in ("object", "engine"))
show("object+compiler(loops)", lambda r: r["doc"] == "object" or (r["doc"] == "engine" and r["id"] == "loops"))
