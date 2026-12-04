# Python build-and-publish lab (tracker item T-111)

Programs and outputs behind `knowledge/python/modules-and-packaging/building-and-publishing-packages.md`. The lab builds a demo distribution, checks it, uploads it to a package index that runs in a local container, installs it back, and runs single-file scripts with inline metadata. Nothing here is timed: durations that the tools print are replaced by `<t>`.

Nothing was uploaded to TestPyPI or PyPI, no account or token was created, and no GitHub Actions workflow ran. The two indexes are `pypiserver` containers on this machine, started with authentication off (`-P . -a .`).

## Versions

| Item | Value |
|---|---|
| Native | Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel Core i7-10750H; python.org CPython 3.15.2, `3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]` |
| Container | `python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5` (the `python:3.15.2-slim` image, linux/amd64, `3.15.2 (main, Nov 24 2026, 04:57:38) [GCC 14.2.0]`), Docker Desktop with Docker Engine 29.9.2 |
| Index | `pypiserver/pypiserver@sha256:038126afe344248e83f938c1fd889a064c683322074373636821099a721f1fcf` (tag `v2.4.3`, linux/amd64; pypiserver 2.4.3 on Python 3.14.10) |
| Tools (from PyPI) | pip 26.3 in the tools venv; every other venv keeps the pip 26.2.2 that the interpreter bundles. build 1.6.1, twine 7.0.0, uv 0.13.12, pytest 9.2.0; build backend hatchling 1.33.0, which `build` installs into its isolated environment |
| Date | 2026-12-03, two full runs on each platform (`-run1`, `-run2`), and one comparison per run |

## Files

| File | What it is |
|---|---|
| `demo/` | The demo project `lab-greet` 0.1.0: `src/lab_greet/` (a `greet()` function and a `lab-greet` console script), `tests/`, `README.md`, `LICENSE`, and `pyproject.toml` with `[build-system]` (hatchling), `[project]` (SPDX `license`, `license-files`, `[project.scripts]`) and `[dependency-groups]` (`test`, `release`, and `dev` that includes both) |
| `groups-bad/` | Two broken `[dependency-groups]` tables: `cycle/` (an include cycle, an item that is neither a string nor an include, and one valid group) and `dupes/` (two names that normalize to the same name) |
| `scripts/` | PEP 723 scripts: `greet_report.py` (needs `lab-greet` from the local index), `needs_future.py` (`requires-python = ">=3.16"`), `two_blocks.py` (two `script` blocks). The driver adds `greet_report_crlf.py`, a CRLF copy of the first |
| `tools/inspect_dist.py` | Lists the wheel and sdist: members, sizes, modes, times, METADATA, WHEEL, entry points, RECORD, PKG-INFO, line endings, SHA-256 |
| `tools/inspect_install.py` | Run by a venv's interpreter: the installed RECORD and INSTALLER, and the console-script wrapper (`.exe` launcher with its appended `__main__.py`, or a shebang script) |
| `tools/read_script_metadata.py` | The `read()` reference implementation from the inline script metadata specification, applied in text mode and to bytes decoded without newline translation |
| `tools/compare_archives.py` | Compares builds of the same file: every zip entry's header fields, CRC-32 and decompressed bytes, the gzip header and decompressed tar of an sdist, and which zlib level of the running interpreter reproduces each stored deflate stream |
| `tools/launcher_check.py` | Windows only: installs the wheel four times into one new venv, twice without and twice with `SOURCE_DATE_EPOCH`, and prints the launcher's hash, its `#!` line and the date of the appended `__main__.py` |
| `lab_steps.py` | The driver: steps S01 to S15, one transcript per run |
| `run_native.ps1` | Starts the two index containers on `127.0.0.1:18111` (A) and `:18112` (B), runs the driver with the Windows build, writes `out/win-run<N>.txt`, removes the containers |
| `run_container.sh` | Creates a Docker network with the two index containers, runs the driver in the `python:3.15.2-slim` container, writes `out/linux-run<N>.txt`, removes the containers and the network |
| `run_compare.ps1` | After `run_native.ps1 -Run <N>`: prints the Docker Engine and pypiserver versions (C0), rebuilds the demo in the container from mode-0644 copies (C1), compares that build with the Windows build of run N using each platform's zlib (C1, C2), runs the doc's one-line metadata check on both wheels (C3), lists the zip appended to the `lab-greet.exe` of run N (C4), and runs `tools/launcher_check.py` (C5); writes `out/compare-run<N>.txt` |

## Run

```console
PS> pwsh -NoProfile -File run_native.ps1 -Run 1
$ sh run_container.sh 1
PS> pwsh -NoProfile -File run_compare.ps1 -Run 1
```

All three need network access to PyPI for the tools and for hatchling. The Windows work folder defaults to `%TEMP%\r1203-b2-t111\work-run<N>`, and the comparison's to `%TEMP%\r1203-b2-t111\compare-run<N>`, outside any Git checkout: Hatchling applies the first `.gitignore` it finds in the project folder or above it, so a work folder inside this repository would build from a filtered file list. Container names start with `r1203-b2-t111-`.

In the transcripts, `<W>` is the work folder, `<LAB>` this folder, `<A>` and `<B>` the base URLs of the two indexes (`http://127.0.0.1:18111` and `http://127.0.0.1:18112` natively, `http://r1203-b2-t111-lnx-pypi-a:8080` and `…-b:8080` in the container).

## Run 1 against run 2

- **Linux:** `linux-run1.txt` and `linux-run2.txt` are identical.
- **Windows:** `win-run2.txt` differs from `win-run1.txt` in two places only: the hash of `lab-greet.exe` in the installed `RECORD` (same size, 108,376 bytes), and the names of uv's cached script environments, which each run created in its own work folder. Step C4 shows why the launcher differs: the zip appended to it dates `__main__.py` with the install time (`10:10:24` in run 1, `10:17:46` in run 2). Step C5 shows that `SOURCE_DATE_EPOCH` makes two installs into the same venv identical.
- **Comparisons:** `compare-run1.txt` and `compare-run2.txt` differ only in C4 and C5, the parts that depend on the install time and the venv's folder.
- **Builds:** every Windows build of the demo gave the wheel `01866bb2…` and the sdist `2ec7a88e…`; every container build from mode-0644 copies (step S14 of both Linux runs, step C1 of both comparisons) gave `b73a5a52…` and `17058bdc…`.

## Windows against Linux

- **Same:** every step's result apart from paths (`\`, `Scripts`, `Lib` against `/`, `bin`, `lib/python3.15`) and the lines below, every `RECORD` hash of the wheel's files, the metadata, and the decompressed sdist tar.
- **Resolved package lists:** the platform-specific dependencies of the tools differ: `colorama` and `pywin32-ctypes` on Windows; `SecretStorage`, `jeepney`, `cryptography`, `cffi` and `pycparser` on Linux (S02, S03, S11).
- **File modes:** natively the demo files report `0o666` (and still `0o666` after `os.chmod(path, 0o644)`, step S14), so the wheel stores `0o100644`; through the Docker bind mount they report `0o777`, so the container's `dist/` wheel stores `0o100755` (S01, S05). S14 sets mode 0644 in the container so that C1 can compare like with like.
- **Archive bytes, even from identical files:** each zip entry's creator system is `0` on Windows and `3` on Linux, and the deflate streams differ because the Windows build's `zlib` is zlib-ng (`1.3.1.zlib-ng`) and the container's is zlib `1.3.1`; each zlib reproduces only its own platform's streams, apart from the one member that both compress alike (C1, C2).
- **Installed wrapper:** `Scripts\lab-greet.exe` (a launcher, a `#!` line naming the venv's `python.exe`, and a zip with `__main__.py`), RECORD line `../../Scripts/lab-greet.exe,…`, against `bin/lab-greet` (a 165-byte shebang script), RECORD line `../../../bin/lab-greet,…` (S09).
- **Plain-HTTP indexes:** pip accepts `http://127.0.0.1` without `--trusted-host`; in the container the indexes are reached by host name, which pip ignores without `--trusted-host` (S09 shows both cases there; later pip calls pass `--trusted-host`).
- **uv without a matching Python:** the error lists `virtual environments, managed installations, or search path`, and on Windows `…, search path, or registry` (S12).
- **CRLF build:** both platforms keep CRLF in the modules and the license; the wheels differ for the reasons above, and the container's CRLF modules are `0o100755` because of the bind mount (S13).
