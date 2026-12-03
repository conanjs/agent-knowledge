"""Which of the helpers named in the catalogs are compiled built-ins and which are Python functions (CPython 3.15).
Supports python-best-practices-lab-deep-dive.md §3.1 (C loops) and idioms-and-style.md PY-I9 (itemgetter).
Run: run.sh python3.15 probe_builtins.py"""
import _operator, heapq, inspect, operator, sys
print(sys.version.split()[0])
for name, obj in (("sum", sum), ("min", min), ("str.join", str.join), ("heapq.heappush", heapq.heappush),
                  ("heapq.nsmallest", heapq.nsmallest), ("operator.itemgetter", operator.itemgetter)):
    code = getattr(obj, "__code__", None)
    kind = f"Python function from {code.co_filename.rsplit('/', 1)[-1]}" if code else f"built-in ({type(obj).__name__})"
    print(f"{name:20s} {kind}")
print("operator.itemgetter is _operator.itemgetter (the C accelerator module):", operator.itemgetter is _operator.itemgetter)
print("_operator is compiled into the interpreter or an extension:", not hasattr(_operator, "__file__") or _operator.__file__.endswith((".so", ".pyd")))
