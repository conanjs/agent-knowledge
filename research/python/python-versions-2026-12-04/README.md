# Python versions lab, 2026-12-04 (tracker item T-87)

The interpreter versions behind `knowledge/python/python-versions-and-support.md` and `knowledge/python/python-versions-and-support-deep-dive.md`. The docs are built from the Python Developer's Guide, PEP 602 and the "What's New" pages; this lab only records which interpreters this machine has, so the docs can place them on the support calendar. No feature was run.

## Versions

| Interpreter | Path | `-VV` output (from `out/`) |
|---|---|---|
| pyenv-win 3.12.7 | `C:\Users\doqua\.pyenv\pyenv-win\versions\3.12.7\python.exe` | `Python 3.12.7 (tags/v3.12.7:0b05ead, Oct  1 2024, 03:06:41) [MSC v.1941 64 bit (AMD64)]` |
| pyenv-win 3.13.0 | `C:\Users\doqua\.pyenv\pyenv-win\versions\3.13.0\python.exe` | `Python 3.13.0 (tags/v3.13.0:60403a5, Oct  7 2024, 09:38:07) [MSC v.1941 64 bit (AMD64)]` |
| WSL Ubuntu-24.04 system Python | `python3` | `Python 3.12.3 (main, Jul 15 2026, 23:46:41) [GCC 13.3.0]` |

Host: Windows 11 Pro 10.0.26300 x64; WSL 2 kernel `6.18.58.1-microsoft-standard-WSL2`, glibc 2.39. CPython 3.14 and 3.15 are not installed on this machine, and none was downloaded.

## Files

| File | What it is |
|---|---|
| `run.sh` | Git Bash runner: `-I -VV`, `sys.version_info` and `platform.platform()` for each interpreter; strips the CR from the Windows interpreters' output so the files are LF |
| `wsl_vv.sh` | The same checks inside WSL (Git Bash calls it with `MSYS_NO_PATHCONV=1`) |
| `out/win-3.12.7.txt`, `out/win-3.13.0.txt`, `out/wsl-3.12.3.txt` | Raw outputs |
| `out/run-date.txt` | Local time of the run |

## Run

```console
$ sh research/python/python-versions-2026-12-04/run.sh
```
