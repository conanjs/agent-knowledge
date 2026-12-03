"""Why aliasing list.append no longer pays: look at the specialized bytecode after warm-up.
Run: run.sh python3.15 probe_specialize.py"""
import dis, io, sys
print(sys.version)
def plain(data):
    out = []
    for x in data: out.append(x)
    return out
def aliased(data):
    out = []; append = out.append
    for x in data: append(x)
    return out
data = list(range(1000))
for _ in range(50):
    plain(data); aliased(data)
for fn in (plain, aliased):
    buf = io.StringIO()
    dis.dis(fn, adaptive=True, file=buf)
    calls = sorted({line.split()[1] if line.split()[0].isdigit() else line.split()[0]
                    for line in buf.getvalue().splitlines() if "CALL" in line and line.split()})
    calls = [c for c in calls if c.startswith("CALL")]
    print(f"{fn.__name__:8s} call instructions after warm-up: {calls}")
