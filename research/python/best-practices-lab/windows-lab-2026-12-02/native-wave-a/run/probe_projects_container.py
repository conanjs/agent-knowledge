"""PY-D1 and PY-D9, run in the python:3.15.2-slim container: on the lab host, venv cannot bootstrap pip (python/python-lab-setup.md).
Run: docker run --rm --network none -v /private/tmp/pylab:/work -w /work python:3.15.2-slim python probe_projects_container.py"""
import subprocess, sys, tempfile
from importlib.metadata import PackageNotFoundError, version

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version.split()[0])

head("PY-D1 one environment per project: python -m venv, then python -m pip inside it")
env = tempfile.mkdtemp(prefix="venv-")
subprocess.run([sys.executable, "-m", "venv", env], check=True)
py = f"{env}/Scripts/python.exe"
print(subprocess.run([py, "-c", "import sys; print('inside the venv:', sys.prefix != sys.base_prefix)"],
                     capture_output=True, text=True).stdout.strip())
r = subprocess.run([py, "-m", "pip", "--version"], capture_output=True, text=True)
print("python -m pip in the venv:", r.stdout.split()[1], "| installs into the venv:", env in r.stdout)

head("PY-D9 the version comes from installed metadata")
print('version("pip") =', version("pip"))
try:
    version("not-installed-dist")
except PackageNotFoundError as e:
    print("missing:", type(e).__name__, e)
