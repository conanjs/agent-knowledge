"""T-200 L3 P2-P4: drive the interactive shell through a pty, reusing the
original lab's driver (../drive_repl.py, class Shell) unchanged.

Usage: python drive_t200.py <session-name>     (sessions defined below)
Writes /out/<session>.log: START (argv, extra env), then per step SEND / RAW /
TEXT as in the original lab, EXIT status, and the session's history file.
"""
import os, sys

sys.path.insert(0, "/lab")                     # the original lab folder, mounted read-only
from drive_repl import Shell, ENTER, F3        # noqa: E402

HOME = "/tmp/home"
STARTUP = f"{HOME}/startup.py"
SCRIPT = f"{HOME}/script.py"
BASIC = {"PYTHON_BASIC_REPL": "1"}
WITH_STARTUP = {"PYTHONSTARTUP": STARTUP}

# P2: which runs print the startup file's prompt and define GREETING?
P2 = {
    "p2a-pyrepl-i":              (["python", "-q", "-i"], {}),
    "p2b-pyrepl-i-c":            (["python", "-q", "-i", "-c", "print('ran -c')"], {}),
    "p2c-pyrepl-i-script":       (["python", "-q", "-i", SCRIPT], {}),
    "p2d-pyrepl-PYTHONINSPECT":  (["python", "-q", SCRIPT], {"PYTHONINSPECT": "1"}),
    "p2e-basic-i":               (["python", "-q", "-i"], BASIC),
    "p2f-basic-i-c":             (["python", "-q", "-i", "-c", "print('ran -c')"], BASIC),
    "p2g-basic-i-script":        (["python", "-q", "-i", SCRIPT], BASIC),
    "p2h-basic-PYTHONINSPECT":   (["python", "-q", SCRIPT], {**BASIC, "PYTHONINSPECT": "1"}),
}

# P5 (follow-up): which entries does the history file keep, per way of ending the session?
P5 = {
    "p5a-pyrepl-exit-call":   ({}, b"exit()" + ENTER),
    "p5b-pyrepl-exit-bare":   ({}, b"exit" + ENTER),
    "p5c-pyrepl-ctrl-d":      ({}, b"\x04"),
    "p5d-basic-exit-call":    (BASIC, b"exit()" + ENTER),
    "p5e-pyrepl-exit-call-existing-file": ({}, b"exit()" + ENTER),   # history file holds 2 entries at start
}

# The text the original lab pasted in F3 mode (pyrepl.log), one line per Enter.
TRI_LINES = [b"def tri(n):", b"    total = 0", b"", b"    for i in range(n):", b"        total += i", b"    return total"]
GETSRC = b"import inspect; print(repr(inspect.getsource(%s)))"


def session(name):
    os.makedirs(HOME, exist_ok=True)
    with open(STARTUP, "w") as f:
        f.write("import sys\nsys.ps1 = 'py> '\nGREETING = 'from PYTHONSTARTUP'\n")
    with open(SCRIPT, "w") as f:
        f.write("print('ran script.py')\n")
    hist = f"{HOME}/hist-{name}"
    log = open(f"/out/{name}.log", "w", encoding="utf-8", newline="\n")
    if name in P2:
        argv, env = P2[name]
        s = Shell(log, {**WITH_STARTUP, **env, "PYTHON_HISTORY": hist}, argv=tuple(argv))
        s.send(b"GREETING" + ENTER, "defined only if PYTHONSTARTUP ran")
        s.send(b"import sys; print(repr(sys.ps1))" + ENTER, "the primary prompt string")
        s.send(b"exit()" + ENTER, "exit")
    elif name in ("p3a-pyrepl-typed-with-indent", "p3c-basic-typed-with-indent"):
        s = Shell(log, {**(BASIC if "basic" in name else {}), "PYTHON_HISTORY": hist})
        for line in TRI_LINES:
            s.send(line + ENTER, "a line of the F3 block, typed in normal mode")
        s.send(ENTER, "one more Enter, to close any open block")
        s.send(b"tri(5)" + ENTER, "10 if the whole block was defined")
        s.send(GETSRC % b"tri" + ENTER, "the source the shell recorded for tri")
        s.send(b"exit()" + ENTER, "exit")
    elif name == "p3b-pyrepl-typed-autoindent":
        s = Shell(log, {"PYTHON_HISTORY": hist})
        s.send(b"def tri(n):" + ENTER, "the shell inserts the indent")
        s.send(b"total = 0" + ENTER, "body line, no indent typed")
        s.send(ENTER, "the blank line of the F3 block")
        s.send(b"tri(5)" + ENTER, "nothing printed if tri ended at total = 0")
        s.send(GETSRC % b"tri" + ENTER, "the source the shell recorded for tri")
        s.send(b"exit()" + ENTER, "exit")
    elif name == "p4-pyrepl-own-indent":
        s = Shell(log, {"PYTHON_HISTORY": hist})
        s.send(b"def double(n):" + ENTER, "the shell inserts the indent")
        s.send(b"    return n * 2" + ENTER, "4 spaces typed by hand on top of it")
        s.send(ENTER, "Enter on the indent alone ends the block")
        s.send(b"double(21)" + ENTER, "call it")
        s.send(GETSRC % b"double" + ENTER, "the source the shell recorded for double")
        s.send(b"exit()" + ENTER, "exit")
    elif name in P5:
        env, ending = P5[name]
        if name.endswith("existing-file"):
            with open(hist, "w", encoding="utf-8", newline="\n") as f:
                f.write("old1 = 1\nold2 = 2\n")
        s = Shell(log, {**env, "PYTHON_HISTORY": hist})
        for i in (1, 2, 3):
            s.send(b"x%d = %d" % (i, i) + ENTER, f"entry {i}")
        s.send(ending, "end the session")
    else:
        raise SystemExit(f"unknown session {name}")
    s.finish()
    try:
        log.write(f"HISTORY FILE {hist}:\n" + repr(open(hist, encoding="utf-8").read()) + "\n")
    except OSError as e:
        log.write(f"HISTORY FILE {hist}: {type(e).__name__}: {e}\n")
    log.close()


if __name__ == "__main__":
    session(sys.argv[1])
