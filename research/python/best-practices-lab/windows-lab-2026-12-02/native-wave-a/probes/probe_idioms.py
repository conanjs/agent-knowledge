"""Probes for python/best-practices/idioms-and-style.md (PY-I). Run: python3.15 -I probe_idioms.py"""
import collections, dis, io, itertools, operator, os, sys, tempfile, traceback

def head(tag): print(f"\n== {tag}")

print(sys.version)

head("PY-I1 zip truncates silently; strict=True raises")
names, scores = ["ana", "bo", "cy"], [90, 85]
print(list(zip(names, scores)))
try:
    list(zip(names, scores, strict=True))
except ValueError as e:
    print("ValueError:", e)
for i, name in enumerate(names, start=1):
    print(i, name, end="; ")
print()

head("PY-I2 unpacking")
first, *rest = [10, 20, 30, 40]
print(first, rest)
a, b = 1, 2; a, b = b, a; print(a, b)
try:
    x, y = (1, 2, 3)
except ValueError as e:
    print("ValueError:", e)

head("PY-I3 a comprehension used for side effects builds a list of None")
out = [print(n, end=" ") for n in range(3)]
print("->", out)
print(sum(n * n for n in range(10)), max((len(w), w) for w in names))

head("PY-I4 None by identity, emptiness by truthiness")
class AlwaysEqual:
    def __eq__(self, other): return True
obj = AlwaysEqual()
print("obj == None:", obj == None, "| obj is None:", obj is None)
def set_timeout(t=None):
    return "default" if not t else t
print("truthiness treats 0 as missing:", set_timeout(0), "| is None keeps 0:", (lambda t=None: "default" if t is None else t)(0))
print("1 == True:", 1 == True, "| 1 is True:", 1 is True)

head("PY-I5 isinstance and startswith with a tuple")
class UserId(str): pass
u = UserId("u-42")
print("type(u) == str:", type(u) == str, "| isinstance(u, str):", isinstance(u, str))
print("isinstance(True, int):", isinstance(True, int))
print("'report.csv'.endswith(('.csv', '.tsv')):", "report.csv".endswith((".csv", ".tsv")))
print("'abcdef'[:2] == 'abc' (wrong slice length):", "abcdef"[:2] == "abc", "| 'abcdef'.startswith('abc'):", "abcdef".startswith("abc"))

head("PY-I6 dict idioms")
words = "red blue red green blue red".split()
counts = collections.Counter(words)
print(counts.most_common(2))
groups = collections.defaultdict(list)
for w in words: groups[len(w)].append(w)
print(dict(groups))
print({"a": 1, "b": 2} | {"b": 3}, {"host": "x"}.get("port", 8080))

head("PY-I7 a check does not protect the later action (check-then-act)")
d = tempfile.mkdtemp()
p = os.path.join(d, "data.txt")
open(p, "w").close()
if os.path.exists(p):
    os.remove(p)                      # stands in for another process deleting the file
    try:
        open(p).close()
    except FileNotFoundError as e:
        print("LBYL still failed:", type(e).__name__)
try:
    with open(p) as f: pass
except FileNotFoundError:
    print("EAFP handles the same case in one place")
os.rmdir(d)

head("PY-I8 f-string conversions and the = specifier")
port = "80"
print(f"bad port {port!r}", "|", f"bad port {port}")
total, n = 17, 4
print(f"{total=}, {total / n=:.2f}")

head("PY-I9 key functions and stable multi-key sorts")
rows = [("bo", "ops", 31), ("ana", "dev", 31), ("cy", "dev", 25)]
print(sorted(rows, key=operator.itemgetter(2, 0)))
by_name = sorted(rows, key=operator.itemgetter(0))
print(sorted(by_name, key=operator.itemgetter(2), reverse=True))

head("PY-I10 any() and all() stop at the first decisive item")
calls = 0
def is_negative(x):
    global calls; calls += 1; return x < 0
data = [5, -1] + list(range(1_000_000))
print(any(is_negative(x) for x in data), "calls:", calls)
calls = 0
print(any([is_negative(x) for x in data]), "calls with a list:", calls)

head("PY-I11 itertools helpers")
print(list(itertools.pairwise([1, 4, 9, 16])))
print(list(itertools.batched("abcdefg", 3)))
try:
    list(itertools.batched("abcdefg", 3, strict=True))
except ValueError as e:
    print("ValueError:", e)
print(list(reversed(names)))

head("PY-I12 walrus in a loop-and-a-half")
buf = io.BytesIO(b"x" * 10)
chunks = []
while chunk := buf.read(4):
    chunks.append(len(chunk))
print(chunks)

head("PY-I13 shadowing a built-in breaks later calls")
ns = {}
try:
    exec("list = [3, 1, 2]\nprint(sorted(list))\nlist((1, 2))", ns)
except TypeError as e:
    print("TypeError:", e)

head("PY-I15 mixing tabs and spaces")
try:
    compile("if True:\n\tx = 1\n        y = 2\n", "<mixed>", "exec")
except TabError as e:
    print("TabError:", e)

head("PY-I16 a wildcard import replaces names silently")
ns = {}
exec("from os import *", ns)
print("open after 'from os import *' is os.open:", ns["open"] is os.open)

head("PY-I17 a lambda bound to a name keeps the name <lambda>")
ratio = lambda a, b: a / b
def ratio2(a, b): return a / b
print(ratio.__name__, ratio2.__name__)
try:
    ratio(1, 0)
except ZeroDivisionError:
    print([l.strip() for l in traceback.format_exc().splitlines() if "in <lambda>" in l][0].split(", ")[-1])

head("PY-I18 docstrings: what help() reads, and -OO removes them")
def area(r):
    """Return the area of a circle of radius r."""
    return 3.14159 * r * r
print(repr(area.__doc__), "| sys.flags.optimize:", sys.flags.optimize)

head("PY-I19 leading underscore and __all__")
ns_mod = {}
exec("import types, sys\n"
     "m = types.ModuleType('shapes')\n"
     "exec('def area(): pass\\ndef _helper(): pass\\nclass _Cache: pass', m.__dict__)\n"
     "sys.modules['shapes'] = m\n", ns_mod)
ns2 = {}
exec("from shapes import *", ns2)
print(sorted(k for k in ns2 if not k.startswith("__")))
class Base:
    def __init__(self): self.__token = "base"
print([k for k in vars(Base())])
