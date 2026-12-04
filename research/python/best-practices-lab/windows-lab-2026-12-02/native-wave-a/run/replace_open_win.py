"""PY-T5 on Windows: os.replace onto a file that another handle holds open, and the same after it is closed.
Payloads are small files in a temporary folder. Run: python -I replace_open_win.py"""
import os, sys, tempfile
from pathlib import Path

print(sys.version.split()[0], "|", sys.platform)
work = Path(tempfile.mkdtemp(prefix="replacelab-"))
target = work / "state.json"
target.write_text("old", encoding="ascii")


def attempt(label):
    fd, tmp = tempfile.mkstemp(dir=work, prefix=".state-")
    with os.fdopen(fd, "w", encoding="ascii") as f:
        f.write("new")
    try:
        os.replace(tmp, target)
        print(f"{label:44s} os.replace: ok, target now {target.read_text(encoding='ascii')!r}")
    except OSError as e:
        print(f"{label:44s} os.replace: {type(e).__name__} [WinError {e.winerror}] {e.strerror}; temp file left: {os.path.exists(tmp)}")
        os.remove(tmp)


with open(target, encoding="ascii") as reader:
    attempt("target open for reading (open(), 'r')")
with open(target, "rb") as reader:
    attempt("target open for reading (open(), 'rb')")
fd = os.open(target, os.O_RDONLY)
attempt("target open for reading (os.open)")
os.close(fd)
attempt("no other handle open")
target.write_text("old", encoding="ascii")
with open(target, encoding="ascii") as reader:
    try:
        os.remove(target); print("os.remove while open: ok")
    except OSError as e:
        print(f"os.remove while open: {type(e).__name__} [WinError {e.winerror}] {e.strerror}")
