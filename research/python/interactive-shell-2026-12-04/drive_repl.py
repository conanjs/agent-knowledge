"""Drive the interactive shell through a pseudo-terminal (pty) and log
every keystroke and the raw bytes the shell wrote back.

Usage: python drive_repl.py <session-name>   (sessions defined below)
Writes out/<session>.log with, for each step:
  SEND  repr of the bytes typed
  RAW   repr of the bytes received (ANSI escape codes kept)
  TEXT  the same with ANSI escape sequences removed
"""
import fcntl, os, pty, re, select, struct, sys, termios, time

ANSI = re.compile(rb"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[()][0-9A-B]|\x1b[=>]|\x1b\][^\x07]*\x07|\x1bO.")
F1, F2, F3 = b"\x1bOP", b"\x1bOQ", b"\x1bOR"
# The shell switches the terminal to application cursor keys (ESC [ ? 1 h),
# so a real terminal sends ESC O A for the Up arrow.
UP_APP, CTRL_C, CTRL_D, TAB, ENTER = b"\x1bOA", b"\x03", b"\x04", b"\t", b"\r"


class Shell:
    def __init__(self, log, env_extra=None, argv=("python", "-q")):
        env = {"PATH": os.environ["PATH"], "HOME": "/tmp/home", "TERM": "xterm-256color",
               "LANG": "C.UTF-8", "PYTHON_HISTORY": "/tmp/home/hist"}
        env.update(env_extra or {})
        self.log = log
        log.write(f"START argv={list(argv)} env_extra={env_extra or {}}\n")
        pid, fd = pty.fork()
        if pid == 0:
            os.execvpe(argv[0], list(argv), env)
        fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 100, 0, 0))
        self.pid, self.fd = pid, fd
        self.read("startup")

    def read(self, label, quiet=0.6, limit=6.0):
        buf, end, last = b"", time.monotonic() + limit, time.monotonic()
        while time.monotonic() < end:
            r, _, _ = select.select([self.fd], [], [], 0.05)
            if r:
                try:
                    chunk = os.read(self.fd, 65536)
                except OSError:
                    break
                if not chunk:
                    break
                buf += chunk; last = time.monotonic()
            elif buf and time.monotonic() - last > quiet:
                break
            elif not buf and time.monotonic() - last > 2 * quiet:
                break
        self.log.write(f"RAW   {buf!r}\n")
        self.log.write("TEXT  " + repr(ANSI.sub(b"", buf).decode("utf-8", "replace")) + "\n")
        return buf

    def send(self, keys, label="", **kw):
        self.log.write(f"\nSEND  {keys!r}  # {label}\n")
        for b in [keys[i:i + 1] for i in range(len(keys))] if kw.pop("slow", False) else [keys]:
            os.write(self.fd, b)
            if len(b) == 1:
                time.sleep(0.02)
        return self.read(label, **kw)

    def finish(self):
        _, status = os.waitpid(self.pid, 0)
        self.log.write(f"EXIT  status={os.waitstatus_to_exitcode(status)}\n\n")


def session(name):
    os.makedirs("/tmp/home", exist_ok=True)
    log = open(f"/out/{name}.log", "w", encoding="utf-8", newline="\n")
    if name == "pyrepl":
        s = Shell(log)
        s.send(b"import sys; print(sys.version.split()[0], sys.flags.ignore_environment)" + ENTER, "version")
        s.send(b"x = 'text'  # a comment" + ENTER, "syntax highlighting of the echoed line")
        s.send(b"def double(n):" + ENTER, "after a colon: is the next line indented?")
        s.send(b"return n * 2" + ENTER, "body line")
        s.send(ENTER, "blank line ends the block")
        s.send(b"double(21)" + ENTER, "call it")
        s.send(b"1/0" + ENTER, "a traceback")
        s.send(b"import co" + TAB + TAB, "import completion")
        s.send(CTRL_C, "Ctrl-C cancels the line")
        s.send(b"from math import fl" + TAB, "from-import attribute completion (3.15), first Tab")
        s.send(TAB, "second Tab")
        s.send(CTRL_C, "Ctrl-C")
        s.send(b"sys.ver" + TAB + TAB, "attribute completion")
        s.send(CTRL_C, "Ctrl-C")
        s.send(UP_APP, "Up arrow (application mode) recalls the last entry")
        s.send(CTRL_C, "Ctrl-C")
        s.send(F3, "F3: paste mode on")
        s.send(b"def tri(n):\n    total = 0\n\n    for i in range(n):\n        total += i\n    return total\n", "paste a block with a blank line inside")
        s.send(F3, "F3: paste mode off, the block is in the buffer")
        s.send(ENTER, "Enter runs the block")
        s.send(b"tri(5)" + ENTER, "call the pasted function")
        s.send(F2, "F2: history browsing")
        s.send(CTRL_C, "Ctrl-C")
        s.send(F1, "F1: help browser")
        s.send(b"quit" + ENTER, "leave help")
        s.send(b"exit" + ENTER, "exit without parentheses")
        s.finish()
        log.write("HISTORY FILE /tmp/home/hist:\n" + open("/tmp/home/hist", encoding="utf-8").read() + "\n")
    elif name == "basic":
        s = Shell(log, {"PYTHON_BASIC_REPL": "1"})
        s.send(b"x = 'text'" + ENTER, "echo without colors?")
        s.send(b"def double(n):" + ENTER, "after a colon: indented?")
        s.send(b"    return n * 2" + ENTER, "body typed with its own indent")
        s.send(ENTER, "blank line ends the block")
        s.send(b"double(21)" + ENTER, "call it")
        s.send(b"exit" + ENTER, "exit without parentheses in the basic REPL")
        s.send(b"exit()" + ENTER, "exit() call")
        s.finish()
    elif name == "nocolor":
        s = Shell(log, {"NO_COLOR": "1"})
        s.send(b"x = 'text'" + ENTER, "echo with NO_COLOR")
        s.send(b"1/0" + ENTER, "traceback with NO_COLOR")
        s.send(CTRL_D, "Ctrl-D (EOF) on an empty line")
        s.finish()
    elif name == "startup":
        with open("/tmp/home/startup.py", "w") as f:
            f.write("import sys\nsys.ps1 = 'py> '\nGREETING = 'from PYTHONSTARTUP'\n")
        s = Shell(log, {"PYTHONSTARTUP": "/tmp/home/startup.py"})
        s.send(b"GREETING" + ENTER, "name defined by the startup file")
        s.send(b"exit" + ENTER, "exit")
        s.finish()
    log.close()


if __name__ == "__main__":
    session(sys.argv[1])
