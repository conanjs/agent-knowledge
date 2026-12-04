# T-200 lab L3 P2 to P4: `-i` with `PYTHONSTARTUP`, a blank line typed in normal mode, a typed indent (2026-12-04)

**What.** Cases P2, P3 and P4 of lab row L3 in `research/_audit/t200-plan-2026-12-04/README.md` §3, each a scripted session in the interactive shell of CPython 3.15.2, driven through a pseudo-terminal (pty):
- **P2:** with `PYTHONSTARTUP` naming a file that sets `sys.ps1 = 'py> '` and `GREETING = 'from PYTHONSTARTUP'`, which runs read the file? Four ways into interactive mode: `-i` alone, `-i -c`, `-i script.py`, `PYTHONINSPECT=1` with a script. Each in PyREPL and in the basic REPL (`PYTHON_BASIC_REPL=1`).
- **P3:** the block the original lab pasted in F3 mode, typed line by line in normal mode instead: does the blank line inside it end the block? Three sessions: PyREPL with each line's own indent typed, PyREPL relying on its auto-indent, and the basic REPL.
- **P4:** after a line ending in `:`, type 4 spaces yourself on top of PyREPL's auto-indent: how many spaces does the body line get?

**Why.** T-200 item 5 and the other interactive-shell lines of row L3:
- `knowledge/python/tooling/interactive-shell-deep-dive.md` §3.1: which of the cmdline page's two entries holds for `-i` with PyREPL "was not run ⚠️ unverified"; also the typed `knowledge/python/tooling/interactive-shell.md` `PYTHONSTARTUP` and `PYTHONINSPECT` rows ("docs only, not run").
- The deep dive's §4.5: "the same text typed line by line would have stopped at `total = 0` ⚠️ unverified (analysis, ours; not run)".
- The deep dive's §6: "PyREPL already inserted 4 spaces, so you get 8 ⚠️ unverified (analysis, ours; not run)".

**How.** The original lab's driver, unchanged: `drive_t200.py` imports class `Shell` from `../drive_repl.py` (mounted read-only) and only defines new sessions. Same pty size (24 × 100), `TERM=xterm-256color`, `LANG=C.UTF-8`, `HOME=/tmp/home`, and `python -q`. Each session gets its own history file (`PYTHON_HISTORY=/tmp/home/hist-<session>`) and ends with `exit()`, which works in both shells. To see what a block really holds, the sessions print `repr(inspect.getsource(<function>))`. Nothing is timed. Run-time estimate written before the run: smoke under 1 min, the two main runs about 3 to 5 min, since the driver waits for 0.6 s of silence after each step.

## Versions

| What | Value |
|---|---|
| Image | `python:3.15`, digest `sha256:9a432b7f5e2d651c668113227e93fac71728470ccc792061e903c2f074741028` (`docker images --digests`, 2026-12-04), the same as the original lab |
| `python -VV` | `Python 3.15.2 (main, Nov 24 2026, 07:44:16) [GCC 14.2.0]` (`out/smoke/python-VV.txt`, `out/run1/python-VV.txt`, `out/run2/python-VV.txt`) |
| Host | Windows 11 Pro 10.0.26300, Docker Desktop (WSL 2), Docker Engine 29.9.2 |
| Network | `--network none`; no download, nothing installed |

## Commands

From Git Bash on the host, in the original lab folder (`D:\Company\ak-wt\t200-l3\research\python\interactive-shell-2026-12-04`):

```sh
# smoke: one session
mkdir -p t200-rerun/out/smoke
MSYS_NO_PATHCONV=1 timeout 120 docker run --rm --network none --name t200-l3-repl-smoke \
  -v "$(pwd -W):/lab:ro" -v "$(pwd -W)/t200-rerun/out/smoke:/out" python:3.15 \
  sh -c 'python -VV > /out/python-VV.txt 2>&1; python /lab/t200-rerun/drive_t200.py p2a-pyrepl-i; echo exit=$?' \
  > t200-rerun/out/smoke/console.txt 2>&1
# main: all twelve sessions, twice
for n in 1 2; do
  mkdir -p t200-rerun/out/run$n
  MSYS_NO_PATHCONV=1 timeout 400 docker run --rm --network none --name t200-l3-repl-run$n \
    -v "$(pwd -W):/lab:ro" -v "$(pwd -W)/t200-rerun/out/run$n:/out" python:3.15 \
    sh /lab/t200-rerun/run.sh > t200-rerun/out/run$n/console.txt 2>&1
done
for f in t200-rerun/out/run1/*.log; do cmp -s $f t200-rerun/out/run2/$(basename $f) && echo "same $f"; done
```

All twelve logs are byte-identical between run 1 and run 2, and every session exited with status 0 (`out/run1/console.txt`).

## Files

| File | What it is |
|---|---|
| `drive_t200.py` | The sessions; imports `Shell`, `ENTER`, `F3` from `../drive_repl.py`. Log format as in the original lab: `START` (argv and extra environment), then per step `SEND` (keystrokes), `RAW` (bytes received, escape codes kept), `TEXT` (escape codes removed), then `EXIT` and the session's history file as a Python string literal |
| `run.sh` | Runs inside the container: `python -VV`, then the twelve sessions |
| `out/smoke/` | Smoke step: `python-VV.txt`, `p2a-pyrepl-i.log`, `console.txt` |
| `out/run1/`, `out/run2/` | Raw logs of the two main runs: `p2a` to `p2h`, `p3a` to `p3c`, `p4`, plus `python-VV.txt` and `console.txt` |

As in the original lab, a keyword PyREPL repaints in color shows twice in a `TEXT` line (`dedef`, `imporimport`); the screen showed it once.

## Results (`out/run1/`)

### P2: `PYTHONSTARTUP` with `-i` and `PYTHONINSPECT`

| Session | Shell | How started | First prompt (`TEXT`, line 3) | `GREETING` (`TEXT`, line 7) | `sys.ps1` (line 11) |
|---|---|---|---|---|---|
| `p2a-pyrepl-i.log` | PyREPL | `python -q -i` | `py> ` | `'from PYTHONSTARTUP'` | `'py> '` |
| `p2b-pyrepl-i-c.log` | PyREPL | `python -q -i -c "print('ran -c')"` | `ran -c`, then `py> ` | `'from PYTHONSTARTUP'` | `'py> '` |
| `p2c-pyrepl-i-script.log` | PyREPL | `python -q -i script.py` | `ran script.py`, then `py> ` | `'from PYTHONSTARTUP'` | `'py> '` |
| `p2d-pyrepl-PYTHONINSPECT.log` | PyREPL | `PYTHONINSPECT=1 python -q script.py` | `ran script.py`, then `py> ` | `'from PYTHONSTARTUP'` | `'py> '` |
| `p2e-basic-i.log` | basic | `python -q -i` | `py> ` | `'from PYTHONSTARTUP'` | `'py> '` |
| `p2f-basic-i-c.log` | basic | `python -q -i -c "print('ran -c')"` | `ran -c`, then `>>> ` | `NameError: name 'GREETING' is not defined` | `'>>> '` |
| `p2g-basic-i-script.log` | basic | `python -q -i script.py` | `ran script.py`, then `>>> ` | `NameError` | `'>>> '` |
| `p2h-basic-PYTHONINSPECT.log` | basic | `PYTHONINSPECT=1 python -q script.py` | `ran script.py`, then `>>> ` | `NameError` | `'>>> '` |

So on 3.15.2, after a script or `-c` (with `-i` or with `PYTHONINSPECT`), PyREPL ran the startup file and the basic REPL did not. With no script and no `-c`, both ran it.

### P3: the F3 block typed line by line in normal mode

| Session | What happened | Lines |
|---|---|---|
| `p3b-pyrepl-typed-autoindent.log` (PyREPL, no indent typed) | `def tri(n):`, `total = 0`, then Enter on the auto-indent alone returned to `>>> `; `tri(5)` printed nothing; the recorded source is `'def tri(n):\n    total = 0\n'` | 15, 19, 23 |
| `p3a-pyrepl-typed-with-indent.log` (PyREPL, each line's own indent typed) | The blank line ended the block (`>>> `, line 15); each later line raised `IndentationError: unexpected indent` (lines 19, 23, 27); `tri(5)` printed nothing; the recorded source is `'def tri(n):\n        total = 0\n'` (8 spaces: P4 again) | 15–39 |
| `p3c-basic-typed-with-indent.log` (basic REPL) | The same: the blank line ended the block, the later lines raised `IndentationError: unexpected indent`, the source is `'def tri(n):\n    total = 0\n'` | 15–39 |

### P4: 4 spaces typed on top of the auto-indent (`p4-pyrepl-own-indent.log`)

| Line | What |
|---|---|
| 6 | After `def double(n):` + Enter, PyREPL wrote the prompt `... ` and 4 spaces |
| 10 | The 4 typed spaces were inserted after them (`\x1b[1@ ` four times before `return`); after Enter the next line's auto-indent was 8 spaces |
| 19 | `double(21)` printed `42`: the 8-space body is valid Python |
| 23 | Recorded source: `'def double(n):\n        return n * 2\n'`, 8 spaces |

## Seen but outside the cases

In every PyREPL session of this run, the history file at exit lacked the session's first entry (for example `p2a-pyrepl-i.log` line 19 has no `GREETING`, `p4-pyrepl-own-indent.log` line 31 has no `def double` block), while the basic REPL session `p3c` kept all its entries (line 47). The original lab's `pyrepl` session, which ended with `exit` rather than `exit()`, kept its first entry (`../out/run1/pyrepl.log:111`). Not investigated: it is not one of this row's cases.

**Limits.** One pty size and `TERM`; the driver writes each step's keystrokes in one `os.write()` (the original's `slow` option was not used, as in all of the original lab's sessions). Default (GIL) build only.
