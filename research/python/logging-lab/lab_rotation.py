"""T-112 lab 4: two handlers rotate the same file.

  A. One process, two RotatingFileHandler objects on one file (the same
     handler configured twice). Every record should appear twice.
  B. Two processes, each with its own RotatingFileHandler on one file. The
     child opens the file and keeps it open; the parent then writes enough
     to rotate several times; then the child writes again.
  C. B with backupCount=2: a single writer always keeps its newest records.
Order is forced with pipes, not sleeps, so each run takes the same path.
Each part prints where every record ended up and the logging errors.
"""
import contextlib
import glob
import io
import logging
import logging.handlers
import os
import re
import subprocess
import sys

from labutil import banner

FMT = logging.Formatter("%(message)s")


def handler(path, max_bytes=120, backups=10):
    # 10 backups of 120 bytes hold every record of a part: a single writer
    # would lose nothing, so every missing record is lost to the conflict.
    h = logging.handlers.RotatingFileHandler(path, maxBytes=max_bytes,
                                             backupCount=backups, encoding="utf-8")
    h.setFormatter(FMT)
    return h


def survey(base, expected):
    """Print each file's records and which expected records are missing."""
    found = {}
    names = sorted(glob.glob(base + "*"), key=lambda f: (len(f), f))
    for f in names:
        with open(f, encoding="utf-8") as fh:
            lines = fh.read().split("\n")[:-1]
        print(f"  {os.path.basename(f):<10} {os.path.getsize(f):>4} bytes  "
              f"{' '.join(l.split()[0] for l in lines)}")
        for l in lines:
            found[l.split()[0]] = found.get(l.split()[0], 0) + 1
    missing = [r for r in expected if r not in found]
    print(f"  lines in the files: {sum(found.values())}; records missing: "
          f"{len(missing)} {compact(missing)}")
    return found


def compact(ids):
    """['P00','P01','P02','C1'] -> 'P00-P02 C1' to keep the lines short."""
    out, run = [], []
    def flush():
        if run:
            out.append(run[0] if len(run) == 1 else f"{run[0]}-{run[-1]}")
    for i in ids:
        if run and i[0] == run[-1][0] and i[1:].isdigit() and run[-1][1:].isdigit() \
                and int(i[1:]) == int(run[-1][1:]) + 1:
            run.append(i)
        else:
            flush(); run = [i]
    flush()
    return " ".join(out) or "-"


def errors(text):
    first = next(iter(re.findall(r"^(?:\w+Error|OSError).*$", text, re.M)), "")
    first = re.sub(r"'[^']*?([^\\/']+)'", r"'\1'", first)   # keep file names only
    return f"{text.count('--- Logging error ---')} logging errors" + \
        (f", e.g. {first.strip()}" if first else "")


def part_a():
    print("\n-- A. one process, the same file configured in two handlers")
    os.makedirs("rot-a", exist_ok=True)
    base = os.path.join("rot-a", "app.log")
    for f in glob.glob(base + "*"):
        os.remove(f)
    log = logging.getLogger("a")
    log.propagate = False
    log.setLevel(logging.INFO)
    h1, h2 = handler(base), handler(base)
    log.addHandler(h1); log.addHandler(h2)
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        for i in range(12):
            log.info("A%02d %s", i, "x" * 20)     # 25 bytes per line
    h1.close(); h2.close()
    print(f"  12 records, each through 2 handlers (24 lines expected); {errors(err.getvalue())}")
    found = survey(base, [f"A{i:02d}" for i in range(12)])
    print(f"  records present twice: {sum(1 for c in found.values() if c == 2)} of 12")


def child(base, backups):
    log = logging.getLogger("c")
    log.propagate = False
    log.setLevel(logging.INFO)
    h = handler(base, backups=backups)
    log.addHandler(h)
    log.info("C1 %s", "x" * 20)
    print("ready", flush=True)
    sys.stdin.readline()                         # wait until the parent is done
    log.info("C2 %s", "x" * 20)
    log.info("C3 %s", "x" * 20)
    h.close()


def part_b(backups=10):
    label = "B" if backups == 10 else "C"
    print(f"\n-- {label}. two processes; the child holds the file open while the "
          f"parent rotates (backupCount={backups})")
    os.makedirs(f"rot-{label}", exist_ok=True)
    base = os.path.join(f"rot-{label}", "app.log")
    for f in glob.glob(base + "*"):
        os.remove(f)
    proc = subprocess.Popen([sys.executable, "-E", "-s", __file__, "child", base, str(backups)],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True)
    assert proc.stdout.readline().strip() == "ready"
    log = logging.getLogger("p")
    log.propagate = False
    log.setLevel(logging.INFO)
    h = handler(base, backups=backups)
    log.addHandler(h)
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        for i in range(20):
            log.info("P%02d %s", i, "x" * 20)
    h.close()
    _, child_err = proc.communicate("go\n")
    print(f"  parent wrote P00-P19: {errors(err.getvalue())}")
    print(f"  child wrote C1, then C2-C3 after the parent: {errors(child_err)}; "
          f"exit code {proc.returncode}")
    found = survey(base, ["C1"] + [f"P{i:02d}" for i in range(20)] + ["C2", "C3"])
    print(f"  the two newest records: C2 {'kept' if 'C2' in found else 'LOST'}, "
          f"C3 {'kept' if 'C3' in found else 'LOST'}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["child"]:
        child(sys.argv[2], int(sys.argv[3]))
    else:
        banner("lab_rotation.py")
        part_a(); part_b(); part_b(backups=2)
