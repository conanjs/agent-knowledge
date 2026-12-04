"""T-200 L3 P1: does a multi-phase module without Py_mod_multiple_interpreters
import in an interpreter from concurrent.interpreters.create() (own GIL)?
Each output line starts with its case id. Nothing is timed."""
import sys
import _interpreters                      # private module, used only for the shared-GIL contrast
from concurrent import interpreters

MODS = ["mp_noslot", "mp_supported", "mp_pergil"]


def out(*a):
    print(*a, flush=True)


out("P1-00", sys.version.split()[0], "gil_enabled", sys._is_gil_enabled(),
    "supports_isolated_interpreters", sys.implementation.supports_isolated_interpreters)

# 1. main interpreter
for m in MODS:
    mod = __import__(m)
    out("P1-main", m, "| imported |", mod.hello(), "| slot =", mod.slot)

# 2. the config of an interpreter from concurrent.interpreters.create()
probe = interpreters.create()
out("P1-cfg concurrent.interpreters.create() config:", _interpreters.get_config(probe.id))
probe.close()

# 3. each module in a fresh concurrent.interpreters interpreter (own GIL)
for m in MODS:
    sub = interpreters.create()
    try:
        sub.exec(f"import {m}; print('P1-own', {m!r}, '| imported |', {m}.hello(), flush=True)")
    except interpreters.ExecutionFailed as e:
        t = e.excinfo.type
        out("P1-own", m, "| ->", getattr(t, "__name__", t), "|", e.excinfo.msg)
    sub.close()

# 4. contrast: subinterpreters that share the main GIL (private _interpreters API)
CONFIGS = [
    ("isolated+gil=shared", lambda: _interpreters.new_config("isolated", gil="shared")),
    ("isolated+gil=shared+use_main_obmalloc", lambda: _interpreters.new_config("isolated", gil="shared", use_main_obmalloc=True)),
    ("legacy", lambda: _interpreters.new_config("legacy")),
]
for label, make in CONFIGS:
    for m in MODS:
        try:
            iid = _interpreters.create(make())
        except Exception as e:
            out("P1-shared", label, "| create ->", type(e).__name__, "|", e)
            break
        if m == MODS[0]:
            out("P1-shared", label, "| config:", _interpreters.get_config(iid))
        r = _interpreters.exec(iid, f"import {m}; print('P1-shared', {label!r}, '|', {m!r}, '| imported |', {m}.hello(), flush=True)")
        if r is not None:
            t = r.type
            out("P1-shared", label, "|", m, "| ->", getattr(t, "__name__", t), "|", r.msg)
        _interpreters.destroy(iid)
out("P1-99 done")
