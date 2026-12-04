---
schema: deep-dive/v1
topic: python/tooling
status: draft
applies-to: ["CPython 3.15.2 (official python:3.15 image, Debian 13), driven through a pty on 2026-12-04", "Python 3.13 to 3.15 documentation (Tutorial chapters 14 and 16, command line and environment, What's New) as served on 2026-12-04", "XTerm Control Sequences, updated for XTerm Patch 413 (read 2026-12-04)"]
last-updated: 2026-12-04
synthesized-into:
  - { path: python/tooling/interactive-shell.md, on: 2026-12-04 }
tags: [python, repl, pyrepl, interactive-shell, tab-completion, history, paste-mode, pythonstartup, python-basic-repl, no-color, pty]
ranked-sources: true
---

# The Python interactive shell (PyREPL), driven through a pty

## Summary
**TL;DR:** Since 3.13 `python` with no arguments starts PyREPL, a shell written in Python (from PyPy) with multiline editing, color, F1 help, F2 history browsing and F3 paste mode, and `exit`, `quit` and `help` that work without parentheses ✅[^wn313] ✅[^tut16]. 3.14 added syntax highlighting and module-name completion after `import`; 3.15 colors completions by kind and completes names after `from … import` ✅[^wn314] ✅[^wn315]. Driven through a pty on 3.15.2, every one of these showed up in the raw terminal bytes, and `PYTHON_BASIC_REPL=1` gave back the old parser-based shell with none of them ✅[^lab].
**Use this when:** you want to know what the default shell does with a keystroke, why pasted code behaves differently, how to switch color or the whole new shell off, where history goes, or how to test a terminal program with `pty`.
**Depth:** the features and switches by version (3.13 to 3.15), four scripted sessions (PyREPL, basic REPL, `NO_COLOR`, `PYTHONSTARTUP`) with every keystroke and the raw bytes, two identical runs, and how to read a PyREPL screen dump; plus a T-200 re-run of twelve sessions (`PYTHONSTARTUP` with `-i` and `PYTHONINSPECT`, a block typed line by line, an indent typed by hand).

## 1. Mental model

The basic REPL is a typewriter: each line you type goes to the parser when you press Enter, and the terminal does the echoing. PyREPL is a small text editor that happens to run your code: it takes over the screen, echoes and repaints every character itself (adding color), keeps the whole multi-line block as one editable buffer, and submits the buffer only when the block is complete ✅[^wn313] ✅[^lab].

```text
>>> def double(n):          ← typed; the shell repainted "def" in bold blue
...     return n * 2        ← the 4 spaces were inserted by the shell
...                         ← Enter on the auto-indent alone ends the block
>>> double(21)
42
```

## 2. Concept architecture

| Version | What changed in the default shell | Source |
|---|---|---|
| 3.13 | New default shell from PyPy code: multiline editing with history, `help`/`exit`/`quit` without calling them, colored prompts and tracebacks, F1 help with its own history, F2 history browsing without output or prompts, F3 paste mode; `PYTHON_BASIC_REPL` turns it off | ✅[^wn313] |
| 3.13 | New variables `PYTHON_BASIC_REPL`, `PYTHON_HISTORY`, `PYTHON_COLORS`; `PYTHONINSPECT` (equivalent to `-i`) uses PyREPL if possible, and then also runs `PYTHONSTARTUP` | ✅[^cmdline] |
| 3.14 | Syntax highlighting, on unless `PYTHON_BASIC_REPL` or a variable that disables color is set; theme changeable through the experimental `_colorize.set_theme()`; completion of module names after `import` and `from … import`, but not of module attributes | ✅[^wn314] |
| 3.15 | Tab completions colored by object kind; `PYTHON_BASIC_COMPLETER` falls back to `rlcompleter`; completion of module attributes in `from … import`; `pdb` uses the new shell for input | ✅[^wn315] ✅[^cmdline] |

The Tutorial's chapter 14 still describes completion and history in terms of GNU Readline and saves history to `.python_history` in the user's directory ✅[^tut14]; chapter 16 describes the new shell, its keys and `PYTHONSTARTUP` ✅[^tut16].

## 3. How it works

### 3.1 Start-up

With no interface option, `-i` is implied, `sys.argv[0]` is `""`, the current directory goes first on `sys.path`, and tab completion and history editing are enabled where the platform allows ✅[^cmdline]. `PYTHONSTARTUP` names a file run before the first prompt, in the namespace of the session; it can set `sys.ps1`, `sys.ps2` and `sys.__interactivehook__` ✅[^cmdline] ✅[^tut16]. The page's `-i` entry says the startup file is not read, while its `PYTHONINSPECT` entry ("equivalent to specifying the `-i` option") says that since 3.13, when PyREPL is used, `PYTHONSTARTUP` is also executed ✅[^cmdline]. On 3.15.2 each entry holds for one shell. After `-i -c …`, `-i script.py` or `PYTHONINSPECT=1` with a script, PyREPL ran the startup file (first prompt `py> `, `GREETING` defined), and the basic REPL did not (first prompt `>>> `, `NameError: name 'GREETING' is not defined`). With `-i` alone, no script and no `-c`, both shells ran it ✅[^rerun] (`t200-rerun/out/run1/`, sessions `p2a` to `p2h`, lines 3 and 7 of each log). (Settled on 2026-12-04 by the T-200 re-run: this sentence said which of the two holds for `-i` with PyREPL "was not run", marked unverified.) (Corrected on 2026-12-04: this sentence gave only the `-i` entry, and §5 credited it to the lab, which never ran `-i`.)

### 3.2 Switches

| Variable | Effect | Source |
|---|---|---|
| `PYTHON_BASIC_REPL` (any value) | Use the traditional parser-based REPL instead of PyREPL | ✅[^cmdline] |
| `PYTHON_HISTORY` | Path of the history file (default `.python_history` in the home directory) | ✅[^cmdline] |
| `PYTHON_COLORS` `1` / `0` | Color on / off for the interpreter only; beats `NO_COLOR`, which beats `FORCE_COLOR` | ✅[^cmdline] |
| `NO_COLOR` | Disables all color | ✅[^cmdline] |
| `FORCE_COLOR` | Color even when `TERM` does not suggest it | ✅[^cmdline] |
| `TERM=dumb` | Disables color | ✅[^cmdline] |
| `PYTHON_BASIC_COMPLETER` (3.15) | Tab completion through `rlcompleter`, without colors | ✅[^cmdline] |

### 3.3 Interrupts and errors

Ctrl-C at a prompt cancels the input and returns to the primary prompt; during execution it raises `KeyboardInterrupt` ✅[^tut16]. An error prints a traceback and returns to the prompt ✅[^tut16].

## 4. Worked examples

Four sessions, logs in `out/run1/` ✅[^lab]. `SEND` is the keystrokes, `TEXT` the output with escape codes removed (a repainted keyword appears twice there, for example `dedef`; see the lab README).

### 4.1 Color (session `pyrepl`)

Raw bytes for `x = 'text'  # a comment`: the string arrived wrapped in `\x1b[32m` (green), the comment in `\x1b[31m` (red); the prompt is `\x1b[1;35m>>> ` (bold magenta); `def`, `import` and `return` were repainted in `\x1b[1;34m` (bold blue), `print` in `\x1b[36m` (cyan), numbers in `\x1b[33m` (yellow) ✅[^lab]. The traceback for `1/0` colored the file name, the caret line and `ZeroDivisionError` (`\x1b[1;35m`) ✅[^lab].

### 4.2 Auto-indent and blocks

```text
SEND  b'def double(n):\r'
TEXT  'dedef double(n):\n...     '         ← continuation prompt plus 4 inserted spaces
SEND  b'return n * 2\r'
TEXT  'returreturn n * 2\n...     '        ← next line indented again
SEND  b'\r'
TEXT  '\n\r>>> '                           ← Enter on the indent alone ends the block
SEND  b'double(21)\r'
TEXT  'double(21)\n\r42\r\n>>> '
```

In the basic REPL the same `def double(n):` gave `... ` with no inserted spaces, and the body had to be typed with its own indent ✅[^lab].

### 4.3 Completion

```text
SEND  b'import co\t\t'
TEXT  'imporimport co\n[ not unique ]\ncode          codeop        colorsys      compression   configparser  contextvars   copyreg ...'
SEND  b'from math import fl\t'
TEXT  'frofrom math imporimport fl\n[ module not imported, press again to import it and propose attributes ]'
SEND  b'\t'
TEXT  'oor'                                 ← the line now reads: from math import floor
SEND  b'sys.ver\t\t'
TEXT  'sys.version\nsys.version       sys.version_info'
```

The first Tab on a non-unique prefix printed `[ not unique ]`; the second listed the candidates ✅[^lab]. For `from math import`, the first Tab asked before importing `math`, the second imported it and completed `floor` ✅[^lab]. This differs from What's New 3.15, which says standard-library modules are imported automatically and only other modules get the second-Tab offer ✅[^wn315]: `math` is a standard-library module, and 3.15.2 still asked (see §6).

### 4.4 History, Up arrow and F2

The Up arrow (`\x1bOA`) recalled `1/0` ✅[^lab]. F2 cleared the screen and printed every entry so far, inputs only, without `>>>`/`...` prompts and without outputs, then returned to the prompt ✅[^lab]. At exit, in this session, which ended with `exit` without parentheses, the file named by `PYTHON_HISTORY` held each entry, multi-line blocks with their original lines and the whitespace-only line that ended `double` ✅[^lab]. How a session ends changes this. The T-200 re-run typed three entries (`x1 = 1` to `x3 = 3`) into fresh history files ✅[^rerun] (`t200-rerun/out/p5-run1/`, line 23 of each log, run 2 identical):

| Session ends with | File at exit |
|---|---|
| PyREPL, `exit()` | `x2 = 2`, `x3 = 3`, `exit()`: the first entry is lost |
| PyREPL, `exit` | `x1 = 1`, `x2 = 2`, `x3 = 3` |
| PyREPL, Ctrl-D | `x1 = 1`, `x2 = 2`, `x3 = 3` |
| Basic REPL, `exit()` | `x1 = 1`, `x2 = 2`, `x3 = 3`, `exit()` |
| PyREPL, `exit()`, file already holding `old1 = 1`, `old2 = 2` | `old2 = 2`, `x1 = 1` to `x3 = 3`, `exit()`: the file's oldest entry is lost |

The 3.15.2 source in the image shows why ✅[^rerun] (`t200-rerun/out/p5-source-excerpts.txt`; the files sit under `/usr/local/lib/python3.15/` in the image, `Lib/` in the CPython tree):
1. After each entry runs, PyREPL appends the entries not yet saved and counts them in `saved_history_length` (`Lib/_pyrepl/simple_interact.py:155–158`, `Lib/_pyrepl/readline.py:486–497`).
2. `exit()` is an ordinary statement. Its `SystemExit` leaves `console.push()` (`Lib/code.py:92–93`) before that append, so `exit()` sits in the in-memory history without being counted.
3. At exit, `site.py` rewrites the file (`Lib/site.py:940–953`) with only the last `saved_history_length` entries (`Lib/_pyrepl/readline.py:476–484`, trimmed by `get_trimmed_history`, `:185–192`). The list holds one more entry than the count, so the oldest falls off and `exit()` takes its place.
4. Bare `exit` is a REPL command, which is popped from the history before it runs (`Lib/_pyrepl/simple_interact.py:119–128`), and Ctrl-D ends the loop with nothing added (`:148–149`). In both cases the count matches.

(Corrected on 2026-12-04: this sentence read "At exit, the file named by `PYTHON_HISTORY` held each entry, multi-line blocks with their original lines and the whitespace-only line that ended `double`", without saying that it holds only when the session does not end with `exit()` in PyREPL.)

### 4.5 F3 paste mode

```text
SEND  b'\x1bOR'                                   ← F3
TEXT  '(paste) '
SEND  b'def tri(n):\n    total = 0\n\n    for i in range(n):\n        total += i\n    return total\n'
SEND  b'\x1bOR'                                   ← F3 again: the block sits in the buffer
TEXT  '>>> def tri(n):...     total = 0... ...     for i in range(n):...'
SEND  b'\r'                                       ← Enter runs it
SEND  b'tri(5)\r'
TEXT  'tri(5)\n\r10\r\n>>> '
```

The blank line inside the function did not end the block in paste mode ✅[^lab]. In normal mode a blank line ends a block (§4.2), so the same text typed line by line stops at `total = 0`. In the T-200 re-run, `def tri(n):`, then `total = 0` on PyREPL's auto-indent, then Enter on the indent alone returned to `>>> `; `tri(5)` printed nothing, and `inspect.getsource(tri)` gave `'def tri(n):\n    total = 0\n'` ✅[^rerun] (`t200-rerun/out/run1/p3b-pyrepl-typed-autoindent.log:15, 19, 23`). Typed with each line's own indent, the block also ended at the blank line, and each later line raised `IndentationError: unexpected indent`; the basic REPL did the same ✅[^rerun] (`p3a-pyrepl-typed-with-indent.log:15–27`, `p3c-basic-typed-with-indent.log:15–27`, same folder). (Settled on 2026-12-04 by the T-200 re-run: this sentence said the text "would have stopped at `total = 0`", marked unverified as our analysis, not run.)

### 4.6 F1 help, `exit`, Ctrl-C, Ctrl-D

F1 opened the `help>` utility, whose welcome text lists "F1: enter interactive help, F2: enter history browsing mode, F3: enter paste mode"; `quit` returned to `>>>` ✅[^lab]. `exit` without parentheses ended PyREPL with status 0; in the basic REPL `exit` printed `Use exit() or Ctrl-D (i.e. EOF) to exit` and `exit()` was needed ✅[^lab]. Ctrl-C printed `KeyboardInterrupt` and a new prompt; Ctrl-D on an empty line exited with status 0 ✅[^lab].

### 4.7 `NO_COLOR` and `PYTHONSTARTUP`

With `NO_COLOR=1` the prompt, the echoed code and the traceback carried no color codes (only `\x1b[0m` resets and cursor codes remained), while auto-indent and the rest of PyREPL stayed ✅[^lab]. With `PYTHONSTARTUP` pointing to a file that sets `sys.ps1 = 'py> '` and `GREETING = 'from PYTHONSTARTUP'`, the first prompt was `py> ` and `GREETING` printed `'from PYTHONSTARTUP'` ✅[^lab]. The T-200 re-run used the same file with `-i` and `PYTHONINSPECT`; the result for each way of starting is in §3.1 ✅[^rerun].

### 4.8 Driving a shell through a pty

`pty.fork()` gives the child a terminal, so `sys.stdin.isatty()` is true and PyREPL starts; `fcntl.ioctl(fd, termios.TIOCSWINSZ, …)` sets the window size ✅[^lab]. PyREPL switched the terminal to application cursor-key mode (`\x1b[?1h`), in which the Up arrow is `ESC O A` ✅[^lab]; it also sent `\x1b[?2004h` ✅[^lab], which is `CSI ? 2004 h` (`ESC [` is the control sequence introducer, CSI), a DEC Private Mode Set (DECSET) with mode 2004, which turns on xterm's bracketed paste mode; in that mode the terminal sends pasted text between `ESC [ 200 ~` and `ESC [ 201 ~`, so the program can tell it from typed text ✅[^xterm]. (Updated on 2026-12-04, T-201: the meaning of the code was marked unverified, "from general terminal knowledge, not from a cited page".)

## 5. Reference & invariants

| Invariant | Source |
|---|---|
| PyREPL is the default since 3.13; `PYTHON_BASIC_REPL` (any value) turns it off | ✅[^wn313] ✅[^cmdline] ✅[^lab] |
| `exit`, `quit`, `help` work without parentheses in PyREPL only | ✅[^tut16] ✅[^lab] |
| History file: `PYTHON_HISTORY`, else `.python_history` in the home directory | ✅[^cmdline] ✅[^lab] |
| `PYTHON_COLORS` > `NO_COLOR` > `FORCE_COLOR` | ✅[^cmdline] |
| `PYTHONSTARTUP` runs before the first prompt ✅[^cmdline] ✅[^lab]; with `-i` the docs disagree (§3.1); on 3.15.2, after a script or `-c`, PyREPL ran it and the basic REPL did not (§3.1) ✅[^rerun]. (Updated on 2026-12-04, T-200: this row said "(§3.1, not run)".) | ✅[^cmdline] ✅[^rerun] |
| F1 help, F2 history, F3 paste mode | ✅[^tut16] ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall | What happens | Source |
|---|---|---|
| Pasting code with blank lines inside a block without F3 | A blank line ends a block in normal mode; F3 keeps them; typed line by line, the `tri` block stopped at `total = 0` and its later lines raised `IndentationError` (§4.5) | ✅[^lab] ✅[^rerun] |
| Typing the body's indent yourself after a colon | PyREPL already inserted 4 spaces, so you get 8: after `def double(n):` and 4 typed spaces, `inspect.getsource(double)` gave `'def double(n):\n        return n * 2\n'`, and the next line's auto-indent was 8 spaces. `double(21)` still returned 42, since 8 spaces are a valid indent ✅[^rerun] (`t200-rerun/out/run1/p4-pyrepl-own-indent.log:10, 19, 23`). (Settled on 2026-12-04 by the T-200 re-run: the cell said "so you get 8", marked unverified as our analysis, not run.) | ✅[^rerun] |
| Expecting `-i` to skip `PYTHONSTARTUP` | The cmdline page's `-i` entry says the startup file is not read ✅[^cmdline]; on 3.15.2 that held only for the basic REPL: PyREPL ran it after `-i -c` and `-i script.py` (§3.1) ✅[^rerun] | ✅[^cmdline] ✅[^rerun] |
| Expecting `exit` without parentheses everywhere | Only PyREPL accepts it; the basic REPL prints a hint | ✅[^lab] |
| Ending PyREPL with `exit()` and expecting the full history | On 3.15.2 the history file lost its oldest entry and gained `exit()`; `exit`, Ctrl-D, and `exit()` in the basic REPL kept every entry (§4.4) | ✅[^rerun] |
| Tab completion runs code | Completing a dotted expression evaluates it, which may call a `__getattr__()` | ✅[^tut14] |
| Relying on `_colorize.set_theme()` | Experimental, no stability guarantee | ✅[^wn314] |
| Escape codes in captured output | A script that captures PyREPL output gets repaint sequences; use `NO_COLOR`/`PYTHON_COLORS=0` or `PYTHON_BASIC_REPL` | ✅[^cmdline] ✅[^lab] |
| Expecting `from <stdlib module> import <Tab>` to complete at once on 3.15 | What's New 3.15 says standard-library modules are imported automatically; on 3.15.2 `from math import fl` + Tab first printed `[ module not imported, press again to import it and propose attributes ]` | ✅[^wn315] ✅[^lab] |
| Up arrow sent as `ESC [ A` by a test driver | PyREPL expects `ESC O A` after switching to application cursor keys | ✅[^lab] |

## Verification status
- Verified: 85 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/interactive-shell-2026-12-04/` — `drive_repl.py` and `run.sh`, four pty sessions run twice on 2026-12-04 in the official `python:3.15` image (CPython 3.15.2); raw keystroke and byte logs in `out/run1/` and `out/run2/`. Rank 1 (primary measurement). Backs: §1, §4, §5, §6. [^lab]
- Lab re-run for T-200: `research/python/interactive-shell-2026-12-04/t200-rerun/` — `drive_t200.py` (the original driver's `Shell` class, new sessions): `PYTHONSTARTUP` with `-i`, `-i -c`, `-i script.py` and `PYTHONINSPECT` in PyREPL and in the basic REPL, the F3 block typed line by line, and 4 spaces typed after a colon; twelve sessions run twice on 2026-12-04 in the same `python:3.15` image (CPython 3.15.2, digest `sha256:9a432b7f…4741028`), `--network none`, byte-identical logs in `out/run1/` and `out/run2/`. Follow-up P5: five sessions ending in different ways, with the history file dumped after each (`out/p5-run1/`, `out/p5-run2/`, byte-identical), and the history code of `site.py`, `_pyrepl/readline.py`, `_pyrepl/simple_interact.py` and `code.py` copied with line numbers from the image (`out/p5-source-excerpts.txt`). Rank 1 (primary measurement). Backs: §3.1, §4.4, §4.5, §4.7, §5, §6. [^rerun]
- [The Python Tutorial, 14. Interactive Input Editing and History Substitution](https://docs.python.org/3/tutorial/interactive.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §2, §6. [^tut14]
- [The Python Tutorial, 16. Appendix](https://docs.python.org/3/tutorial/appendix.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §2, §3.1, §3.3, §5. [^tut16]
- [Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §2, §3.1, §3.2, §5, §6. [^cmdline]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: §1, §2, §5. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: §2, §6. [^wn314]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: §2. [^wn315]
- [XTerm Control Sequences (page title "ctlseqs(ms)")](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html) — Edward Moy, Stephen Gildea and Thomas Dickey (xterm maintainer), living ("updated for XTerm Patch #413 (2026/12/01)"), read 2026-12-04. Rank 1. Backs (the xterm project's own documentation): §4.8: `ESC [` is CSI (HTML lines 207–208), `CSI ? Pm h` is DECSET (939–940), mode 2004 sets bracketed paste mode (1065), and what that mode sends (2851–2858). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/python-3-xterm-bracketed-paste.txt`. [^xterm]

## Related
- `python/tooling/interactive-shell.md` — the reference synthesized from this deep dive.
- `python/tooling/testing-debugging-and-profiling.md` — `pdb` and the other standard-library tools.
- `python/python-lab-setup.md` — the interpreters the other docs use.
