# Interactive shell (PyREPL) lab, 2026-12-04 (tracker item T-83)

Probes behind `knowledge/python/tooling/interactive-shell.md` and `knowledge/python/tooling/interactive-shell-deep-dive.md`. The default interactive shell of CPython 3.15.2 (PyREPL) and the basic REPL, driven through a pseudo-terminal (pty) with Python's own `pty` module inside the container, so the shell believes it talks to a real terminal. Every keystroke sent and every byte received is logged. Nothing is timed (the driver only waits for the shell to go quiet before the next keystroke).

## Versions

| What | Value |
|---|---|
| Image | `python:3.15` (Debian 13, amd64), digest `sha256:9a432b7f5e2d651c668113227e93fac71728470ccc792061e903c2f074741028`, already pulled for T-113 (see `../subinterpreters-2026-12-04/README.md`) |
| `python -VV` | `Python 3.15.2 (main, Nov 24 2026, 07:44:16) [GCC 14.2.0]` (`out/run1/python-VV.txt`) |
| Terminal | pty of 24 rows × 100 columns, `TERM=xterm-256color`, `LANG=C.UTF-8`, `HOME=/tmp/home`, `PYTHON_HISTORY=/tmp/home/hist` |

No download beyond the image; nothing installed.

## Files

| File | What it is |
|---|---|
| `drive_repl.py` | The driver: `pty.fork()`, then `python -q` in the child; `send()` writes keystrokes, `read()` collects output until 0.6 s of silence. Sessions `pyrepl`, `basic` (`PYTHON_BASIC_REPL=1`), `nocolor` (`NO_COLOR=1`), `startup` (`PYTHONSTARTUP` file that sets `sys.ps1 = 'py> '`) |
| `run.sh` | Runs inside the container: `python -VV`, then the four sessions |
| `out/run1/*.log`, `out/run2/*.log` | Raw logs of two runs. Each step has `SEND` (the keystrokes as a Python bytes literal), `RAW` (the bytes the shell wrote, ANSI escape sequences kept) and `TEXT` (the same with escape sequences removed). `pyrepl.log` ends with the history file's contents |

Key bytes used: F1 `\x1bOP`, F2 `\x1bOQ`, F3 `\x1bOR`, Up arrow `\x1bOA` (the shell turns on application cursor-key mode, `\x1b[?1h`, so a terminal sends `ESC O A`, not `ESC [ A`; a first attempt with `\x1b[A` got no reaction), Tab `\t`, Enter `\r`, Ctrl-C `\x03`, Ctrl-D `\x04`.

## Commands

From Git Bash on the host, in this folder:

```sh
for n in 1 2; do
  mkdir -p out/run$n
  MSYS_NO_PATHCONV=1 timeout 300 docker run --rm --name c4-repl \
    -v "D:/Company/ak-wt/docs-c4/research/python/interactive-shell-2026-12-04:/lab:ro" \
    -v "D:/Company/ak-wt/docs-c4/research/python/interactive-shell-2026-12-04/out/run$n:/out" \
    python:3.15 sh /lab/run.sh
done
for f in pyrepl basic nocolor startup; do diff -q out/run1/$f.log out/run2/$f.log; done
```

## Run 1 against run 2

All four logs are byte-identical between the runs.

## Reading the TEXT lines

PyREPL redraws as you type: it inserts each character (`ESC [ 1 @`) and, when a word becomes a keyword, moves back and repaints it in color. With the escape codes removed, a repainted word shows twice, for example `imporimport` or `dedef`; the screen showed it once.
