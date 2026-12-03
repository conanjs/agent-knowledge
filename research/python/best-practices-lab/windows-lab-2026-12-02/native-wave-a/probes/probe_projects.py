"""Project-layout and import probes for python/best-practices/modules-packaging-and-projects.md (PY-D).
Run: run.sh python3.15 probe_projects.py"""
import importlib.resources, os, subprocess, sys, tempfile, textwrap, zipfile
from pathlib import Path

def head(tag): print(f"\n== {tag}", flush=True)
def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True); path.write_text(textwrap.dedent(text))
def run(args, cwd, env=None):
    r = subprocess.run([sys.executable, *args], cwd=cwd, capture_output=True, text=True, env=env if env is not None else {})
    out = (r.stdout + r.stderr).strip().splitlines()
    return r.returncode, out[-1] if out else ""
print(sys.version)
work = Path(tempfile.mkdtemp(prefix="projlab-", dir="/tmp/pylab"))

head("PY-D3 a flat layout imports the working tree; a src layout does not")
write(work / "flat/shop/__init__.py", "WHERE = 'working tree'\n")
write(work / "srcl/src/shop/__init__.py", "WHERE = 'working tree'\n")
for proj in ("flat", "srcl"):
    print(f"{proj:5s}:", run(["-E", "-s", "-c", "import shop; print('imported shop from the', shop.WHERE)"], work / proj))

head("PY-D5 code at module top level runs on import")
write(work / "tool/report.py", """\
    print("connecting to the database...")          # runs on every import
    def main():
        print("report done")
    """)
write(work / "tool/report_guarded.py", """\
    def main():
        print("connecting to the database...")
        print("report done")
    if __name__ == "__main__":
        main()
    """)
print("import report        :", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import report"], work / "tool"))
print("import report_guarded:", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import report_guarded; print('nothing ran')"], work / "tool"))
print("run as a script      :", run(["-I", "report_guarded.py"], work / "tool"))

head("PY-D6 relative imports need the package: run modules with -m")
write(work / "app/billing/__init__.py", "")
write(work / "app/billing/rates.py", "VAT = 0.2\n")
write(work / "app/billing/invoice.py", "from .rates import VAT\nprint('total with VAT:', 100 * (1 + VAT))\n")
print("python billing/invoice.py :", run(["-I", "billing/invoice.py"], work / "app"))
print("python -m billing.invoice :", run(["-m", "billing.invoice"], work / "app"))

head("PY-D7 a circular from-import fails; a module import does not")
write(work / "cyc/orders.py", "from customers import DEFAULT_TIER\nDEFAULT_STATUS = 'new'\n")
write(work / "cyc/customers.py", "from orders import DEFAULT_STATUS\nDEFAULT_TIER = 'basic'\n")
print("from-import cycle:", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import orders"], work / "cyc"))
write(work / "cyc2/orders.py", "import customers\nDEFAULT_STATUS = 'new'\ndef tier(): return customers.DEFAULT_TIER\n")
write(work / "cyc2/customers.py", "import orders\nDEFAULT_TIER = 'basic'\ndef status(): return orders.DEFAULT_STATUS\n")
print("module-import cycle:", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import orders; print(orders.tier(), orders.customers.status())"], work / "cyc2"))

head("PY-D8 package data from a zip: importlib.resources works, __file__ paths do not")
zpath = work / "datapkg.zip"
with zipfile.ZipFile(zpath, "w") as zf:
    zf.writestr("datapkg/__init__.py", "")
    zf.writestr("datapkg/defaults.json", '{"currency": "EUR"}')
sys.path.insert(0, str(zpath))
import datapkg
print("importlib.resources:", importlib.resources.files("datapkg").joinpath("defaults.json").read_text())
try:
    open(os.path.join(os.path.dirname(datapkg.__file__), "defaults.json")).read()
except OSError as e:
    print("__file__ path:", type(e).__name__)

head("PY-D10 import cost and lazy imports")
r = subprocess.run([sys.executable, "-I", "-X", "importtime", "-c", "import asyncio"], capture_output=True, text=True)
rows = [l for l in r.stderr.splitlines() if l.startswith("import time:")]
last = rows[-1].split("|")
print(f"modules imported for 'import asyncio': {len(rows) - 1}; asyncio cumulative: {last[1].strip()} us")
write(work / "lazy/cli.py", """\
    import sys
    lazy import asyncio
    print("asyncio loaded before use:", "asyncio" in sys.modules)
    if "--serve" in sys.argv:
        asyncio.run(asyncio.sleep(0))
        print("asyncio loaded after use:", "asyncio" in sys.modules)
    """)
print(subprocess.run([sys.executable, "-I", "cli.py"], cwd=work / "lazy", capture_output=True, text=True).stdout.strip().replace("\n", " | "))
print(subprocess.run([sys.executable, "-I", "cli.py", "--serve"], cwd=work / "lazy", capture_output=True, text=True).stdout.strip().replace("\n", " | "))

head("PY-D11 python -c puts the current directory first")
write(work / "shadow/json.py", "print('local json.py imported')\n")
print("python -c 'import json':", run(["-c", "import json; print(hasattr(json, 'dumps'))"], work / "shadow"))
print("python -I -c 'import json':", run(["-I", "-c", "import json; print(hasattr(json, 'dumps'))"], work / "shadow"))

head("PY-D13 a package with __main__.py runs with -m")
write(work / "runner/exporter/__init__.py", "")
write(work / "runner/exporter/__main__.py", "import sys\nprint('exporter main, argv:', sys.argv[1:])\n")
print(run(["-m", "exporter", "--dry-run"], work / "runner"))
