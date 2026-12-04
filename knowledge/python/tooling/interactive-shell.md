---
schema: knowledge-doc/v1
type: reference
topic: python/tooling
status: verified
applies-to: ["CPython 3.13 to 3.15 default interactive shell (run: 3.15.2 in the official python:3.15 image, through a pty)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [python/tooling/interactive-shell-deep-dive.md]
tags: [python, repl, pyrepl, interactive-shell, keys, tab-completion, history, paste-mode, pythonstartup, python-basic-repl, no-color]
ranked-sources: true
---

# The interactive shell (PyREPL): keys, commands and switches

## Summary
**TL;DR:** Since 3.13 the default interactive shell is PyREPL: multiline editing, color, auto-indent, F1 help, F2 history browsing, F3 paste mode, and `exit`/`quit`/`help` without parentheses ✅[^wn313] ✅[^tut16] ✅[^lab]. `PYTHON_BASIC_REPL` brings back the old shell, `NO_COLOR` or `PYTHON_COLORS=0` turns color off, `PYTHON_HISTORY` moves the history file, and `PYTHONSTARTUP` runs a file before the first prompt ✅[^cmdline] ✅[^lab].
**Use this when:** you need the key for a shell feature, want to switch color or PyREPL off, look for the history file, set up a startup file, or wonder why pasted code runs differently.
**Not this doc:** the raw keystroke and byte logs behind each row → `python/tooling/interactive-shell-deep-dive.md`; `pdb` and the other tools → `python/tooling/testing-debugging-and-profiling.md`.

## Scope
The default interactive shell that `python` starts with no script, `-c` or `-m` (or with `-i`) in CPython 3.13, 3.14 and 3.15, and the basic REPL it replaces. Each row was run on 3.15.2 through a pseudo-terminal (pty) unless it says "docs only". Not covered: IPython, bpython, and `python -m asyncio`.

## Catalog

### Keys and commands

| Key or input | Effect in PyREPL | Basic REPL (`PYTHON_BASIC_REPL`) | Since |
|---|---|---|---|
| Enter after a line ending in `:` | Continuation prompt `... ` plus 4 inserted spaces ✅[^lab] | `... ` only ✅[^lab] | 3.13 |
| Enter on a line holding only the auto-indent | Ends the block and runs it ✅[^lab] | An empty line ends the block ✅[^lab] | 3.13 |
| Tab | Completes; on a non-unique prefix the first Tab prints `[ not unique ]`, the second lists candidates ✅[^lab] | Readline-style completion where available ✅[^tut14] | 3.13 |
| Tab after `import co` | Module names starting with `co` ✅[^wn314] ✅[^lab] | — | 3.14 |
| Tab after `from math import fl` | First Tab: `[ module not imported, press again to import it and propose attributes ]`; second Tab: `floor` ✅[^wn315] ✅[^lab] | — | 3.15 |
| Up arrow | Recalls the previous entry ✅[^lab] | Readline history, where available ✅[^tut14] | 3.13 |
| F1 | Interactive help (`help>`), with its own history; `q`, `quit` or `exit` leaves ✅[^wn313] ✅[^lab] | — | 3.13 |
| F2 | Lists the history without prompts or output ✅[^wn313] ✅[^lab] | — | 3.13 |
| F3 | Paste mode (`(paste) ` prompt); blank lines inside a block are kept; F3 again returns, Enter runs the block ✅[^tut16] ✅[^lab] | — | 3.13 |
| `exit`, `quit` (no parentheses) | Exit, status 0 ✅[^tut16] ✅[^lab] | Prints `Use exit() or Ctrl-D (i.e. EOF) to exit` ✅[^lab] | 3.13 |
| `help` (no parentheses) | Interactive help ✅[^wn313] | — | 3.13 |
| Ctrl-C at the prompt | Cancels the input, prints `KeyboardInterrupt`, new prompt ✅[^tut16] ✅[^lab] | Same ✅[^tut16] | — |
| Ctrl-D on an empty line (Ctrl-Z, Enter on Windows) | Exit, status 0 ✅[^cmdline] ✅[^lab] | Same ✅[^cmdline] | — |

### Environment variables

| Variable | Effect | Since |
|---|---|---|
| `PYTHON_BASIC_REPL` (any value) | Traditional parser-based REPL instead of PyREPL ✅[^cmdline] ✅[^lab] | 3.13 |
| `PYTHON_HISTORY` | History file path; default `.python_history` in the home directory ✅[^cmdline]; after a session ended by `exit` without parentheses, the file held each entry, multi-line blocks included, and no output ✅[^lab]. On 3.15.2 the same held after `exit` or Ctrl-D in PyREPL and after `exit()` in the basic REPL. After `exit()` in PyREPL, the file lost its oldest entry (from this session or an earlier one) and gained `exit()` ✅[^rerun] (`t200-rerun/out/p5-run1/p5a-pyrepl-exit-call.log` to `p5e-pyrepl-exit-call-existing-file.log`, line 23 of each). (Corrected on 2026-12-04: this row said "the file held each entry, multi-line blocks included, and no output", with no condition on how the session ends.) | 3.13 |
| `PYTHON_COLORS` `1` / `0` | Color on or off for the interpreter; takes precedence over `NO_COLOR` ✅[^cmdline] | 3.13 |
| `NO_COLOR` | No color; takes precedence over `FORCE_COLOR` ✅[^cmdline]; prompt, echo and traceback lost their color codes, PyREPL stayed ✅[^lab] | — |
| `FORCE_COLOR` | Color regardless of `TERM` ✅[^cmdline] | — |
| `TERM=dumb` | No color ✅[^cmdline] | — |
| `PYTHON_BASIC_COMPLETER` (any value) | Completion through `rlcompleter`, without colors (docs only) ✅[^cmdline] | 3.15 |
| `PYTHONSTARTUP` | File run before the first prompt in the session's namespace; may set `sys.ps1`, `sys.ps2`, `sys.__interactivehook__` ✅[^cmdline]; a file setting `sys.ps1 = 'py> '` changed the prompt ✅[^lab]. With `-i` the page disagrees with itself: the `-i` entry says the file is not read, the `PYTHONINSPECT` entry (next row) says PyREPL also runs it ✅[^cmdline]. On 3.15.2 each entry held for one shell: after `-i -c …` or `-i script.py`, PyREPL ran the file and the basic REPL did not; with `-i` alone both ran it ✅[^rerun]. (Updated on 2026-12-04, T-200: this row ended "(docs only, not run)".) | — |
| `PYTHONINSPECT` | Same as `-i`; uses PyREPL if possible, and then also runs `PYTHONSTARTUP` ✅[^cmdline]; on 3.15.2, `PYTHONINSPECT=1 python script.py` ran the startup file in PyREPL and not in the basic REPL, like `-i script.py` ✅[^rerun]. (Updated on 2026-12-04, T-200: this row said "(docs only; contradicts the `-i` entry, see the previous row)".) | 3.13 change |

### Version timeline

| Version | Change |
|---|---|
| 3.13 | PyREPL becomes the default, from PyPy code: multiline editing with history, colored prompts and tracebacks, F1/F2/F3 ✅[^wn313] |
| 3.14 | Syntax highlighting (4-bit ANSI colors), theme through the experimental `_colorize.set_theme()`; completion of module names after `import` ✅[^wn314] |
| 3.15 | Completions colored by object kind; `PYTHON_BASIC_COMPLETER`; module attributes completed in `from … import`; `pdb` uses the new shell for input ✅[^wn315] |

## Lookup notes
- Color in the lab: prompt bold magenta, keywords bold blue, strings green, comments red, numbers yellow, built-ins such as `print` cyan ✅[^lab]; `_colorize.set_theme()` may change or disappear ✅[^wn314].
- Completing `obj.attr` evaluates `obj`, which can run a `__getattr__()` ✅[^tut14].
- Tutorial chapter 14 still describes completion and history through GNU Readline ✅[^tut14]; chapter 16 describes PyREPL ✅[^tut16].
- What's New 3.15 says `from … import` + Tab imports standard-library modules automatically and asks only for other modules ✅[^wn315]; on 3.15.2, `from math import fl` + Tab still asked first (Catalog row) ✅[^lab].
- A script that drives the shell must send the Up arrow as `ESC O A`: PyREPL switches the terminal to application cursor-key mode (`ESC [ ? 1 h`) ✅[^lab].

## Takeaways
- Paste multi-line code with F3, so blank lines inside a block do not end it.
- Set `NO_COLOR=1` or `PYTHON_COLORS=0` when capturing shell output, and `PYTHON_BASIC_REPL=1` when a tool needs line-by-line echo.
- Put interactive helpers in a `PYTHONSTARTUP` file; it runs only in interactive sessions, and after `-i script.py` or `-i -c` only in PyREPL, not in the basic REPL (Catalog row).

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/interactive-shell-2026-12-04/` — `drive_repl.py`, four pty sessions (PyREPL, basic REPL, `NO_COLOR`, `PYTHONSTARTUP`) run twice on 2026-12-04 in `python:3.15` (CPython 3.15.2); keystrokes and raw bytes in `out/run1/` and `out/run2/`. Rank 1 (primary measurement). Backs: Summary, Catalog, Lookup notes. [^lab]
- Lab re-run for T-200: `research/python/interactive-shell-2026-12-04/t200-rerun/` — the original driver with new sessions: a `PYTHONSTARTUP` file with `-i`, `-i -c`, `-i script.py` and `PYTHONINSPECT`, each in PyREPL and in the basic REPL, run twice on 2026-12-04 in the same `python:3.15` image (CPython 3.15.2); logs `out/run1/p2a-pyrepl-i.log` to `p2h-basic-PYTHONINSPECT.log` (first prompt on line 3, `GREETING` on line 7 of each); follow-up P5, five sessions ending with `exit()`, `exit`, Ctrl-D, basic-REPL `exit()`, and `exit()` with an existing history file, the file dumped after each (`out/p5-run1/`). Rank 1 (primary measurement). Backs: Catalog (`PYTHON_HISTORY`, `PYTHONSTARTUP`, `PYTHONINSPECT`). [^rerun]
- [Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: environment variables, Ctrl-D. [^cmdline]
- [The Python Tutorial, 14. Interactive Input Editing and History Substitution](https://docs.python.org/3/tutorial/interactive.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: basic completion, `__getattr__` note. [^tut14]
- [The Python Tutorial, 16. Appendix](https://docs.python.org/3/tutorial/appendix.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: keys, `exit`, Ctrl-C. [^tut16]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: 3.13 features. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: 3.14 features. [^wn314]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: 3.15 features. [^wn315]
- `python/tooling/interactive-shell-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/tooling/interactive-shell-deep-dive.md` — every session's keystrokes and raw output.
- `python/tooling/testing-debugging-and-profiling.md` — `pdb` and the other standard-library tools.
- `python/learning-path.md` — Tutorial chapters 14 and 16 map here.
