---
schema: knowledge-doc/v1
type: how-to
topic: python/modules-and-packaging
status: verified
applies-to: ["pip ≥ 25.1 for `--group`, ≥ 26.0 for `--requirements-from-script`", "Lab: CPython 3.15.2 with pip 26.3, build 1.6.1, twine 7.0.0, hatchling 1.33.0, uv 0.13.12 and pypiserver 2.4.3", "Lab: Windows 11 x64 native (Smart App Control off), python.org CPython 3.15.2, 2026-12-03", "Lab: python:3.15.2-slim container, linux/amd64, 2026-12-03", "TestPyPI, PyPI, Trusted Publishing and the GitHub Actions release workflow: read from their documentation as served on 2026-12-03, not run"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, packaging, pypi, testpypi, twine, build, hatchling, sdist, wheel, trusted-publishing, oidc, github-actions, dependency-groups, pep-735, inline-script-metadata, pep-723, uv, pypiserver, dependency-confusion, windows]
ranked-sources: true
---

# Building and publishing a Python package

## Summary
**TL;DR:** Build an sdist (source distribution) and a wheel with `python -m build`, which builds the wheel from the sdist so that a file missing from the sdist fails the build; check both with `twine check --strict`; rehearse the upload on an index you control or on TestPyPI; then publish from continuous integration (CI) with Trusted Publishing, where PyPI (the Python Package Index) swaps the CI job's OpenID Connect (OIDC) identity for an upload token that expires within 15 minutes, so no long-lived token is stored. Development tools go in `[dependency-groups]` (installed with `pip install --group`, pip 25.1 or later), which never reach the package metadata; a single-file script declares its dependencies in a `# /// script` comment block that `uv run` or `pip install --requirements-from-script` reads. In the lab, on Windows and in a Linux container, an index refused a second upload of the same file, and `--extra-index-url` installed version 9.0.0 of the same name from the second index instead of 0.1.0 from the first, with pip and with uv given pip's flags ✅[^lab-win][^lab-linux]. The same sources built on Windows and on Linux gave wheels with identical `RECORD` lines but different bytes, from the zip creator field and the zlib implementation ✅[^lab-compare].
**Use this when:** you publish a library or tool to PyPI or a private index for the first time, move a release from a stored API token to Trusted Publishing, keep test and lint tools out of `requirements-dev.txt`, ship a one-file script with its dependencies, or install from more than one index.
**Not this doc:** what a wheel, an sdist, `pyproject.toml`, entry points and version specifiers are → `python/modules-and-packaging/virtual-environments-and-packaging.md`; project layout and day-to-day habits (`src/` layout, `python -m pip`) → `python/best-practices/modules-packaging-and-projects.md`.

## Goal & prerequisites
**End state:**
- `dist/` holds `<name>-<version>.tar.gz` and `<name>-<version>-py3-none-any.whl`, both passing `twine check --strict`.
- The development tools (tests, release tools) live in `[dependency-groups]` of `pyproject.toml`, and none of them shows up in the built metadata.
- The files were uploaded to a rehearsal index and installed back into a clean virtual environment (venv), and the console command runs.
- Releases to PyPI come from a CI job that holds no PyPI secret.

**Picture it as printing a book.** The build is the print run: the sdist is the manuscript with its typesetting instructions, the wheel the bound copy. `twine check` is the proofreader who checks that the back-cover text will display. The package index is a bookshop that never lets you swap a sold edition for a different one with the same number, so you rehearse in a test shop first. Trusted Publishing replaces the shop key you would otherwise hide in the delivery van: at each delivery the shop checks which depot and which route sent the van, then hands the driver a pass that expires within 15 minutes.

**What ran and what was only read.** Everything marked with a lab note ran on Windows 11 natively and in the `python:3.15.2-slim` container on 2026-12-03, against two `pypiserver` indexes running in local containers with authentication off ✅[^lab-win][^lab-linux]. Nothing was uploaded to TestPyPI or PyPI, no account or token was created, and no GitHub Actions workflow ran: Steps 6 (the TestPyPI part) and 9 come from the PyPI, Python Packaging User Guide and action documentation only.

**Needs:**

| Tool | Role | Version in the lab | Source |
|---|---|---|---|
| A build backend, here Hatchling | Turns the source tree into the two files; `build` installs it into a throwaway environment | 1.33.0 | ✅[^build-how][^lab-win] |
| `build` | Build frontend: calls the backend, sdist first | 1.6.1 | ✅[^toolrec][^build-how] |
| `twine` | Checks the long description and uploads | 7.0.0 | ✅[^toolrec][^twine] |
| `pip` | Installs groups (`--group`, since 25.1) and script dependencies (`--requirements-from-script`, since 26.0) | 26.3 in the tools venv; the venvs the lab installs into keep the 26.2.2 that CPython 3.15.2 bundles | ✅[^pip-news][^lab-win] |
| `uv` | Runs scripts with inline metadata | 0.13.12 | ✅[^uv-scripts][^lab-win] |
| `pypiserver` | The rehearsal index, as the container image `pypiserver/pypiserver` | 2.4.3 | ✅[^pypiserver][^lab-compare] |

The demo project, the driver that runs every step, both runners and the transcripts are in [`research/python/packaging-lab/`](../../../research/python/packaging-lab/README.md) ✅[^lab-win].

## Steps
1. **Describe the project, and its development tools, in `pyproject.toml`.** The lab's file ✅[^lab-win]:
   ```toml
   [build-system]
   requires = ["hatchling >= 1.27"]
   build-backend = "hatchling.build"

   [project]
   name = "lab-greet"
   version = "0.1.0"
   description = "Demo distribution for the packaging lab: one function and one command."
   readme = "README.md"
   requires-python = ">=3.10"
   license = "MIT"
   license-files = ["LICENSE"]
   dependencies = []

   [project.scripts]
   lab-greet = "lab_greet.cli:main"

   [dependency-groups]
   test = ["pytest >= 9"]
   release = ["build >= 1.3", "twine >= 6.1"]
   dev = [{ include-group = "test" }, { include-group = "release" }]
   ```
   - `license` is an SPDX (Software Package Data Exchange) license expression such as `"MIT"` or `"MIT AND (Apache-2.0 OR BSD-2-Clause)"`, and `license-files` lists glob patterns, relative to `pyproject.toml`, for the license files to ship; the older table form `{file = …}` is deprecated ✅[^writing]. The Guide's table gives the first backend versions that support these fields: Hatchling 1.27.0, setuptools 77.0.3, flit-core 3.12 ✅[^writing].
   - `requires` must name the backend, because frontends build in isolated environments ✅[^tutorial].
   - A dependency group is a named list of requirements kept in `pyproject.toml` that a build never writes into the package metadata: think of a shopping list pinned inside the workshop, not printed on the product label. Groups suit linting and testing, and projects that are never built ✅[^depgroups]. Each entry is a dependency specifier string or `{include-group = "<name>"}`, which stands for the named group's items at that place; a cycle of includes is an error, and names are compared after normalization (`Release`, `RELEASE` and `release` are one name) ✅[^depgroups].

2. **Install the tools from a group.** The specification leaves the command line to each tool ✅[^depgroups]; pip's option, added in 25.1, takes `[path:]group`, where the path names a `pyproject.toml` or, since pip 26.3, a local `pylock.toml` file, and defaults to `pyproject.toml` in the current folder, because pip does not search for it ✅[^pip-install][^pip-guide][^pip-news]:
   ```console
   $ python -m pip install --group pyproject.toml:release
   ```
   In the lab this installed `build-1.6.1` and `twine-7.0.0` with their dependencies, and `pip show lab-greet` then printed `WARNING: Package(s) not found: lab-greet`: a group installs its list, not the project ✅[^lab-win][^lab-linux]. `--dry-run --group demo/pyproject.toml:dev` listed `pytest-9.2.0` next to `build-1.6.1` and `twine-7.0.0`, the two included groups ✅[^lab-win][^lab-linux]. What pip 26.3 did with broken groups, identical on both platforms ✅[^lab-win][^lab-linux]:

   | `--group` argument | pip output |
   |---|---|
   | `demo/pyproject.toml:docs` (no such group) | `ERROR: [dependency-groups] resolution failed for 'docs' from 'demo/pyproject.toml': Dependency group 'docs' not found` |
   | `demo/pyproject.toml:RELEASE` | Resolved the `release` group |
   | `lint`, where `lint` and `check` include each other | `Cyclic dependency group include while resolving lint: lint -> check, check -> lint` |
   | `odd = [{ set-phasers-to = "stun" }]` | `Invalid dependency group item: {'set-phasers-to': 'stun'}` |
   | `fine = ["pytest >= 9"]`, in the file that holds `lint` and `odd` | Resolved: other groups are not validated until used, as the specification advises ✅[^depgroups] |
   | `test-tools`, in a file that also has `Test_Tools` | `Duplicate dependency group names: test-tools (Test_Tools, test-tools)`: the whole table is rejected |
   | An absolute Windows path, `C:\…\demo\pyproject.toml:test` | Resolved; the drive letter's colon did not break the `path:group` split |

3. **Build the sdist and the wheel.** From the project folder:
   ```console
   $ python -m build
   ```
   By default `build` makes an isolated environment, installs `[build-system] requires` into it, builds the sdist, unpacks it in a temporary folder and builds the wheel from that copy, so a file left out of the sdist breaks the wheel build instead of shipping a broken sdist ✅[^build-how]. The lab's run printed `* Creating isolated environment: venv+pip...`, `- hatchling==1.33.0`, `* Building sdist...`, `* Building wheel from sdist`, a second isolated environment, and `Successfully built lab_greet-0.1.0.tar.gz and lab_greet-0.1.0-py3-none-any.whl` ✅[^lab-win][^lab-linux]. Hatchling found the code in `src/lab_greet/` by itself: with no file selection set, it looks for `<NAME>/__init__.py`, then `src/<NAME>/__init__.py`, then `<NAME>.py` ✅[^hatch-wheel]. An sdist holds every file your version control does not ignore, plus `pyproject.toml`, the readme and the license files ✅[^hatch-sdist]; Hatchling reads the first `.gitignore` it finds in the project folder or above it ✅[^hatch-build].

4. **Inspect what you built.** Both files are archives you can list with `zipfile` and `tarfile` (the lab's `tools/inspect_dist.py`). What the lab found ✅[^lab-win][^lab-linux]:

   | Item | Content |
   |---|---|
   | Wheel members | `lab_greet/__init__.py`, `lab_greet/cli.py`, and in `lab_greet-0.1.0.dist-info/`: `METADATA`, `WHEEL`, `entry_points.txt`, `licenses/LICENSE`, `RECORD` |
   | `METADATA` (the sdist's `PKG-INFO` is identical) | `Metadata-Version: 2.5`, `License-Expression: MIT`, `License-File: LICENSE`, `Requires-Python: >=3.10`, `Description-Content-Type: text/markdown`, then the README; no `Requires-Dist`, and neither `pytest` nor `twine` anywhere |
   | The sdist's `pyproject.toml` | Still holds `[dependency-groups]` |
   | `RECORD` | One line per file, `path,sha256=<digest>,size`, and `lab_greet-0.1.0.dist-info/RECORD,,` for itself |
   | Times | Every member dated 2020-02-02 00:00:00 |

   This matches the rules: groups must not appear in `PKG-INFO` or `METADATA`, but a `pyproject.toml` copied into an sdist keeps them ✅[^depgroups]; every wheel file except `RECORD` must have a hash there, and installers must fail on a missing or wrong one ✅[^wheel]; Hatchling builds reproducibly by default, taking timestamps from `SOURCE_DATE_EPOCH` or a fixed default ✅[^hatch-build], and has written core metadata 2.5 by default since 1.32.0 ✅[^hatchling-history].

   *The same sources gave the same file contents on both platforms, but not the same archive bytes.* Each platform rebuilt its own files bit for bit: both runs on Windows gave the wheel `01866bb2…` (2,763 bytes) and the sdist `2ec7a88e…` (1,779 bytes) ✅[^lab-win], and all four container builds from mode-0644 copies gave `b73a5a52…` and `17058bdc…` ✅[^lab-linux][^lab-compare]. Across platforms, three things changed the bytes, while every `RECORD` line stayed the same ✅[^lab-win][^lab-linux][^lab-compare]:
   - *Permission bits.* Hatchling normalizes each file's mode to 644, or 755 when the owner may execute it ✅[^src-hatchling]. Native Windows reported the files as `0o666`, so the wheel's modules were `0o100644`; `os.chmod(path, 0o644)` left them at `0o666` there ✅[^lab-win]. The container read the same files through a Docker bind mount of the Windows folder, where `os.stat` reported `0o777`, so its wheel had `0o100755` modules (`e0c2db55…`, 2,755 bytes) ✅[^lab-linux].
   - *The zip "made by" field and the compressor.* After `chmod 0644` in the container the modes matched Windows, yet the wheel was `b73a5a52…` (2,755 bytes) and the sdist `17058bdc…` (1,779 bytes) ✅[^lab-linux]. The lab's `tools/compare_archives.py` found identical names, dates, modes, CRC-32 values and decompressed bytes in both wheels, an identical decompressed sdist tar, and two differences ✅[^lab-compare]: each zip entry's creator system is `0` on Windows and `3` on Linux, because CPython's `zipfile` sets it from `sys.platform` ✅[^src-zipfile][^zipfile]; and the deflate streams differ, because the python.org Windows build uses zlib-ng since Python 3.14 ✅[^whatsnew314]. The lab's interpreters reported `zlib.ZLIB_VERSION` `1.3.1.zlib-ng` on Windows and `1.3.1` in the container; each zlib reproduced its own platform's streams, and the container's reproduced none of the Windows ones except `RECORD`'s ✅[^lab-compare].
   - *Line endings.* A copy of the project with CRLF (carriage return + line feed) line endings built a wheel whose modules and license kept CRLF, with other `RECORD` hashes ✅[^lab-win][^lab-linux]. On the lab machine the Git for Windows system configuration sets `core.autocrlf=true` ✅[^lab-win], which is the same as the `text=auto` attribute on all files plus `core.eol=crlf`: CRLF in the working tree for a repository stored with LF ✅[^git-config].

   So compare builds across machines by their `RECORD` lines, or build every release in one place (the CI job of Step 9).

5. **Check the files.**
   ```console
   $ python -m twine check --strict dist/*
   Checking dist/lab_greet-0.1.0-py3-none-any.whl: PASSED
   Checking dist/lab_greet-0.1.0.tar.gz: PASSED
   ```
   `twine check` tests whether the long description will render on PyPI, and `--strict` turns warnings into failures ✅[^twine]. Both files passed, with `Metadata-Version: 2.5` ✅[^lab-win][^lab-linux]. A build without `readme` printed `PASSED with warnings` and the warnings `` `long_description_content_type` missing. defaulting to `text/x-rst`. `` and `` `long_description` missing. ``, and with `--strict` it failed with exit code 1 ✅[^lab-win][^lab-linux].

6. **Rehearse the upload.** Uploading the same version twice is not possible on PyPI: a file name, made of project name, version and distribution type, cannot be reused, even after the project is deleted and recreated ✅[^pypi-troubleshooting]. So rehearse first.
   - *On an index you control (what the lab ran).* pypiserver runs as a container and serves `/simple/` for installers ✅[^pypiserver]:
     ```console
     $ docker run -d --name pypi -p 127.0.0.1:18111:8080 pypiserver/pypiserver:v2.4.3 run -P . -a . --disable-fallback /data/packages
     $ python -m twine upload --repository-url http://127.0.0.1:18111/ -u lab -p lab dist/*
     Uploading distributions to http://127.0.0.1:18111/
     Uploading lab_greet-0.1.0-py3-none-any.whl
     Uploading lab_greet-0.1.0.tar.gz
     ```
     `-P . -a .` turns authentication off ✅[^pypiserver]; the project strongly advises password-protecting uploads, so keep this to a rehearsal on your own machine ✅[^pypiserver]. twine still wanted a user name: without `-u` and `-p`, `--non-interactive` stopped with `NonInteractive: Credential not found for username.`, and placeholder values were accepted ✅[^lab-win][^lab-linux], as pypiserver's help says bogus values are needed when uploads are not protected ✅[^pypiserver]. The index page `/simple/lab-greet/` linked both files with a `#sha256=` fragment equal to the local file's hash ✅[^lab-win][^lab-linux]. A second upload of the same files failed with `HTTPError: 400 Bad Request`; `--verbose` showed `Package 'lab_greet-0.1.0-py3-none-any.whl' already exists!`, and `--skip-existing` stopped with `UnsupportedConfiguration: … does not have support for the following features: --skip-existing` ✅[^lab-win][^lab-linux]: twine documents that option for PyPI only ✅[^twine].
   - *Turn the fallback off.* Without `--disable-fallback`, pypiserver redirects requests for packages it does not have to PyPI ✅[^pypiserver]: index B answered `/simple/no-such-project-r1203/` with `303` and a `Location` header naming the same path on `pypi.org`, index A with `404` ✅[^lab-win][^lab-linux].
   - *On TestPyPI (read from the docs, not run).* TestPyPI is a separate PyPI instance with its own account database, which may be pruned, so it needs its own account ✅[^testpypi]. Create an API token there; twine asks for it, including its `pypi-` prefix, and in `.pypirc` the user name is `__token__` ✅[^tutorial][^testpypi]. Upload with `twine upload --repository testpypi dist/*` ✅[^testpypi]. PyPI rejects local version identifiers such as `0.1.0+local`, so test the version string you will publish ✅[^tutorial].

7. **Install from the index and run the command.** The TestPyPI guide's flags, aimed at the lab's index ✅[^testpypi][^lab-win]:
   ```console
   $ python -m pip install --index-url http://127.0.0.1:18111/simple/ --no-deps --only-binary=:all: lab-greet
   Successfully installed lab-greet-0.1.0
   ```
   `--no-deps` keeps pip from taking dependencies from the test index, and `--only-binary=:all:` insists on a wheel so that no build dependencies are installed either ✅[^testpypi]. Over plain HTTP, pip 26.2.2 accepted `127.0.0.1` without `--trusted-host` ✅[^lab-win], but not the container's host name: `WARNING: The repository located at r1203-b2-t111-lnx-pypi-a is not a trusted or secure host and is being ignored`, then `No matching distribution found`; `--trusted-host r1203-b2-t111-lnx-pypi-a` let it through ✅[^lab-linux]. pip 26.3 treats HTTPS, `localhost`, `127.0.0.0/8` and `::1` as secure origins ✅[^src-pip-session], and `--trusted-host` marks a host as trusted without valid HTTPS ✅[^pip-general]. What the installer wrote differs by platform ✅[^lab-win][^lab-linux][^lab-compare]:

   | Item | Windows 11, native | Linux container |
   |---|---|---|
   | Command wrapper | `Scripts\lab-greet.exe`, 108,376 bytes: a Windows executable (it starts with `MZ`), then a `#!` line naming the venv's `python.exe`, then a zip whose `__main__.py` imports `main`, strips `.exe` from `sys.argv[0]` and calls `sys.exit(main())` | `bin/lab-greet`, a 165-byte text file: the line `#!<venv>/bin/python`, then the same five lines as the Windows `__main__.py` |
   | Its line in the installed `RECORD` | `../../Scripts/lab-greet.exe,sha256=…,108376`, with forward slashes; `site-packages` is `Lib\site-packages`, two levels below the venv | `../../../bin/lab-greet,sha256=…,165`; `site-packages` is `lib/python3.15/site-packages`, three levels below |
   | The wrapper's hash, run 1 against run 2 | Different, same size: the appended zip dates `__main__.py` with the install time (`2026-12-03 10:10:24` and `10:17:46`) | The same |
   | `sys.argv[0]` inside the command | `<venv>\Scripts\lab-greet` | `<venv>/bin/lab-greet` |
   | Every other `RECORD` line | The same as in the container, hash for hash | The same as on Windows |
   | After `pip uninstall -y lab-greet` | No `lab-greet*` file left in `Scripts` | No `lab-greet*` file left in `bin` |

   On Windows, `console_scripts` get a console executable and `gui_scripts` a GUI one; other platforms make no such difference ✅[^entry-points]. The `RECORD` specification allows `/` or `\` on Windows ✅[^recording]. pip writes the launcher with its vendored `distlib`, which adds the zip entry with the current date unless `SOURCE_DATE_EPOCH` is set ✅[^src-distlib][^zipfile]. With `SOURCE_DATE_EPOCH=1580601600`, two installs into the same venv gave identical launchers dated 2020-02-02; without it, two installs whose zip dates were 4 to 6 seconds apart did not. Venvs in two different folders still got different launchers with the variable set (`012f2601…`, `9c577998…`), as the `#!` line names each venv's `python.exe` ✅[^lab-compare].

8. **Install each package name from one index only.** Dependency confusion is a shop-name trick: someone puts a product with your private package's name, and a higher version number, in a public shop that your installer also visits, and the installer buys theirs. pip searches `--index-url`, `--extra-index-url` and `--find-links` locations with no priority and takes the best version among them ✅[^pip-install]; its documentation calls `--extra-index-url` for private packages unsafe for that reason, and the TestPyPI guide tells you not to combine TestPyPI and PyPI that way ✅[^pip-install][^testpypi]. uv's default `first-index` strategy takes a package only from the first index that has it ✅[^uv-indexes], but the default index is always consulted last: `--index-url` maps to `--default-index` and `--extra-index-url` to `--index` ✅[^uv-indexes]. The lab put 0.1.0 on index A and 9.0.0 on index B, then installed with pip 26.2.2 and uv 0.13.12 ✅[^lab-win][^lab-linux]:

   | Command (A = the lab's own index, B = the other one) | Installed |
   |---|---|
   | `pip install --index-url A --extra-index-url B lab-greet` | `lab-greet-9.0.0`, from B |
   | `uv pip install --index-url A --extra-index-url B lab-greet` | `lab-greet==9.0.0`: B, the extra index, was searched first |
   | `uv pip install --index A --default-index B lab-greet` | `lab-greet==0.1.0`, from A |
   | the same with `--index-strategy unsafe-best-match` | `lab-greet==9.0.0`: this strategy takes the best version across all indexes, as pip does ✅[^uv-indexes] |

   So, with uv, give your own index as `--index` (or a `[[tool.uv.index]]` entry) and leave the public one as the default; with pip, serve every package from one index, for example a private index that mirrors what you use.

9. **Publish from GitHub Actions with Trusted Publishing (read from the docs, not run).** Trusted Publishing uploads to PyPI without an API token stored in the CI system; PyPI recommends it wherever the CI platform supports it ✅[^pypi-publishing], and as of November 2024 it supported GitHub Actions, GitLab CI/CD, ActiveState and Google Cloud ✅[^toolrec]. Three actors take part:
   - **The release workflow** — its job: build the files, then ask for an identity token, via a job with `id-token: write`.
   - **GitHub's OIDC provider** — its job: sign a token naming the repository and workflow that asked, via the Actions runtime.
   - **PyPI** — its job: match the token against the project's trusted publishers and mint a short-lived upload token, via its OIDC exchange.

   ```
   [GitHub Actions job]                 [GitHub OIDC provider]          [PyPI]
   publish job (id-token: write)
     └─ request OIDC token ───────────▶ signs claims: repo, workflow,
                                        environment
     ◀───────────── OIDC token ─────────┘
     └─ ═══ network ═══ send OIDC token ─────────────────────────────▶ matches a trusted publisher
                                                                        of the project?
     ◀──────────────────────────────── API token, valid ≤ 15 minutes ──┘
     └─ upload dist/* with that token ───────────────────────────────▶ stores the files
   ```
   1. *You, on PyPI (once):* register a trusted publisher for the project: repository owner and name, the workflow file name, and the GitHub environment name (`pypi`). For a project that does not exist yet, a "pending" publisher creates it on first use ✅[^gha].
   2. *GitHub Actions (each release):* the publish job, which has `permissions: id-token: write`, obtains an OIDC token from GitHub ✅[^tp][^tp-using].
   3. *The publish action → PyPI (network):* `pypa/gh-action-pypi-publish` sends that token; PyPI checks it against the project's publishers and, on a match, returns an API token that behaves like a project-scoped token but is valid for at most 15 minutes ✅[^tp][^tp-security].
   4. *The publish action → PyPI (network):* the action uploads `dist/` with that token, and since action version 1.11.0 also generates and uploads PEP 740 attestations by default ✅[^gha][^gh-action].

   A workflow along the Guide's lines (`.github/workflows/release.yml`) ✅[^gha]:
   ```yaml
   name: release
   on: push
   jobs:
     build:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v6
           with: {persist-credentials: false}
         - uses: actions/setup-python@v6
           with: {python-version: "3.x"}
         - run: python3 -m pip install build --user
         - run: python3 -m build
         - uses: actions/upload-artifact@v5
           with: {name: python-package-distributions, path: dist/}
     publish-to-pypi:
       if: startsWith(github.ref, 'refs/tags/')
       needs: [build]
       runs-on: ubuntu-latest
       environment: {name: pypi, url: "https://pypi.org/p/<project>"}
       permissions:
         id-token: write
       steps:
         - uses: actions/download-artifact@v6
           with: {name: python-package-distributions, path: dist/}
         - uses: pypa/gh-action-pypi-publish@release/v1
   ```
   What each choice protects, from the docs:
   - The build runs in its own job; the publish job only downloads the artifacts and uploads them, so the fewest steps can reach the OIDC token ✅[^gha][^tp-security].
   - `id-token: write` sits on the publish job, not on the workflow: without it the action cannot identify itself, and job level limits the exposure ✅[^tp-using][^tp-security].
   - The `pypi` environment should require a manual approval on each run ✅[^gha]; anyone who can push to the repository can otherwise edit the workflow to run on other triggers ✅[^tp-security].
   - A TestPyPI job looks the same with environment `testpypi`, a separate trusted publisher on TestPyPI, and `with: repository-url: https://test.pypi.org/legacy/` ✅[^gha]. The Guide's version publishes every push to TestPyPI, and warns that this can exceed the project size limit, suggesting pypiserver in CI instead ✅[^gha].
   - The action is a Docker container action, so it runs only in Linux jobs; it cannot do Trusted Publishing from inside a reusable workflow ✅[^gh-action].
   - Trusted publishers belong to the project, not to the user who added them, so review them when a maintainer leaves ✅[^tp-security]. Trusted Publishing does not prove that the files were not changed before or after the build; attestations address that ✅[^tp-security].
   - Without Trusted Publishing, use an API token scoped to the project, with user name `__token__` and the token, `pypi-` prefix included, as the password ✅[^pypi-publishing].

10. **Ship a single-file script with inline metadata (PEP 723).** A comment block at the top of a script declares what it needs, like a packing list taped to a parcel: Python itself ignores it, and a script runner reads it ✅[^inline]. The lab's script ✅[^lab-win]:
    ```python
    # /// script
    # requires-python = ">=3.12"
    # dependencies = ["lab-greet >= 0.1, < 1"]
    # ///
    ```
    The block starts with `# /// script` and ends with `# ///`; every line between starts with `#`, and a `#` followed by text needs a space; the content is TOML (Tom's Obvious Minimal Language) with `dependencies`, `requires-python` and an optional `[tool]` table ✅[^inline]. Two `script` blocks must be an error, runners must fail when the dependencies cannot be provided, and they should fail when no matching Python can be found ✅[^inline]. With CPython 3.15.2, uv 0.13.12 and pip 26.2.2 ✅[^lab-win][^lab-linux]:

    | Command | Result |
    |---|---|
    | `python -I greet_report.py` | `ModuleNotFoundError: No module named 'lab_greet'`: the block is only a comment |
    | `uv run --python <3.15.2> --default-index <A>/simple/ greet_report.py` | `Installed 1 package`, then `hello, script, from lab-greet 0.1.0`, running in a cached environment under `<cache>/environments-v2/greet-report-…`; the second run reused it without installing |
    | `pip install --index-url <A>/simple/ --requirements-from-script greet_report.py`, then `python greet_report.py` in that venv | Installed `lab-greet` into the venv; the script ran there |
    | A script with two `script` blocks | uv: `error: The script contains multiple PEP 723 metadata blocks` (exit 2); pip: `ERROR: Multiple 'script' blocks found in …` |
    | `requires-python = ">=3.16"`, uv with `--python` 3.15.2 | Only `warning: The requested interpreter resolved to Python 3.15.2, which is incompatible with the script's Python requirement: >=3.16`, and the script ran |
    | The same, uv without `--python`, downloads off | `error: No interpreter found for Python >=3.16 in virtual environments, managed installations, or search path` (exit 2); on Windows the list ends `search path, or registry` |
    | The same, pip | `ERROR: Script '…needs_future.py' requires a different Python: 3.15 not in '>=3.16'` |
    | The script saved with CRLF line endings | uv and pip read the block; the specification's reference `read()` found it in text mode but returned `None` on the bytes decoded without newline translation |

    uv runs a script in an environment it creates on demand, ignores the surrounding project's dependencies when the script has inline metadata, and downloads a matching Python when none is installed ✅[^uv-scripts]. Where that is not allowed, set the `python-downloads` setting to `"never"` or `"manual"`, the `UV_PYTHON_DOWNLOADS` variable, or `--no-python-downloads` ✅[^uv-settings][^uv-env]; the lab set `UV_PYTHON_DOWNLOADS=never` ✅[^lab-win][^lab-linux]. `uv lock --script` writes a lock file next to the script, and `exclude-newer` under `[tool.uv]` limits resolution to files released before a date ✅[^uv-scripts].

## Verify
| Check | Command | Expected (recorded on 2026-12-03) |
|---|---|---|
| Both files built, the wheel from the sdist | `python -m build` | `* Building wheel from sdist` and `Successfully built <name>-<version>.tar.gz and <name>-<version>-py3-none-any.whl` ✅[^lab-win][^lab-linux] |
| Metadata renders on PyPI | `python -m twine check --strict dist/*` | `PASSED` for each file, exit code 0 ✅[^lab-win][^lab-linux] |
| No development tool leaked into the metadata | `python -c "import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); m = next(n for n in z.namelist() if n.endswith('.dist-info/METADATA')); print([l for l in z.read(m).decode().splitlines() if l.startswith(('Requires-Dist', 'Provides-Extra'))])" <wheel>`, or the lab's `tools/inspect_dist.py dist` | Only your runtime dependencies and extras; for the lab's wheel, which has none, `[]` ✅[^lab-compare], and `dependency fields in METADATA: none` ✅[^lab-win][^lab-linux] |
| The index serves what you built | Open `<index>/simple/<name>/` | One link per file, its `#sha256=` fragment equal to `sha256sum` of the local file ✅[^lab-win][^lab-linux] |
| The package installs and runs | In a new venv: `pip install --index-url <index>/simple/ --no-deps --only-binary=:all: <name>`, then the command | `Successfully installed <name>-<version>`, and the command's output ✅[^lab-win][^lab-linux] |
| A group resolves | `python -m pip install --dry-run --group pyproject.toml:<group>` | `Would install …` with the group's packages ✅[^lab-win][^lab-linux] |
| A script's block is read | `pip install --dry-run --requirements-from-script <script>` | The script's dependencies are resolved ✅[^lab-win][^lab-linux] |

The lab did not check a TestPyPI upload or a Trusted Publishing release, since neither ran.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `HTTPError: 400 Bad Request` on the second upload (pypiserver: `Package '…' already exists!`); on PyPI "Filename or contents already exists" or "Filename has been previously used" | The same file name was uploaded before ✅[^lab-win][^pypi-troubleshooting] | Raise the version and rebuild; a used file name never comes back on PyPI ✅[^pypi-troubleshooting] |
| `UnsupportedConfiguration: … --skip-existing` | twine supports `--skip-existing` only for PyPI ✅[^twine][^lab-win] | Delete the file on your index first, or start pypiserver with `-o` to allow overwriting ✅[^pypiserver] |
| `NonInteractive: Credential not found for username.` | twine needs a user name and password even when the index does not check them ✅[^lab-win][^pypiserver] | Pass `-u` and `-p` (`TWINE_USERNAME`, `TWINE_PASSWORD` in CI) ✅[^twine]; for PyPI, the user name `__token__` ✅[^pypi-publishing] |
| `WARNING: The repository located at <host> is not a trusted or secure host and is being ignored` | An `http://` index on a host other than `localhost`, `127.0.0.0/8` or `::1` ✅[^lab-linux][^src-pip-session] | Serve the index over HTTPS, or add `--trusted-host <host>` ✅[^pip-general] |
| A local index returns packages you never uploaded | pypiserver redirects unknown names to PyPI by default ✅[^pypiserver][^lab-win] | `--disable-fallback` ✅[^pypiserver] |
| A higher version from another index was installed | `--extra-index-url` merges indexes with no priority (pip), or the extra index is searched before the default one (uv) ✅[^pip-install][^uv-indexes][^lab-win] | One index per name; with uv, your index as `--index` and the public one as `--default-index` (Step 8) |
| `twine check --strict` fails with `` `long_description` missing. `` | No `readme` in `[project]` ✅[^lab-win] | Add `readme = "README.md"` ✅[^tutorial] |
| `ERROR: [dependency-groups] data was invalid …: Duplicate dependency group names` | Two group names that normalize to the same name ✅[^lab-win][^depgroups] | Rename one |
| `Cyclic dependency group include` | Two groups include each other ✅[^lab-win][^depgroups] | Break the cycle |
| The wheels built on Windows and on Linux (a container or CI) have different hashes | With Hatchling, python.org CPython on Windows against CPython on Linux, even from identical files: the zip creator field and the zlib implementation differ; often also permission bits (a Docker bind mount of a Windows folder shows files as `0o777`) or line endings (`core.autocrlf=true`) ✅[^lab-compare][^lab-linux][^src-hatchling] | Compare `RECORD` lines rather than whole-file hashes; build releases in one CI job from a fresh checkout |
| A runner ignores a script's dependencies | The block was malformed, for example `#dependencies` without the space, or a parser read CRLF bytes without newline translation ✅[^inline][^lab-win] | Follow the block format of Step 10; save scripts with LF line endings |
| A build of the project inside a Git checkout produces an sdist with missing files | Hatchling applies the first `.gitignore` in the project folder or above it ✅[^hatch-build] | Check the sdist member list (Step 4); set `ignore-vcs = true` or explicit include rules ✅[^hatch-build] |

## Rollback
A file on PyPI cannot be replaced: deleting it does not free its name ✅[^pypi-troubleshooting]. To withdraw a bad release, yank it: installers then ignore that release unless it is the only one that matches an `==` or `===` specifier; PyPI yanks whole releases, not single files, and shows the reason you give ✅[^pypi-yanking]. Then publish a fixed version. TestPyPI may delete projects and accounts on its own ✅[^tutorial][^testpypi]. The lab's rehearsal index is removed with `docker rm -f <container>`; its files live only inside the container ✅[^lab-win].

## Takeaways
- Build with `python -m build` and check with `twine check --strict` before every upload. [rule-candidate]
- Never upload a version to PyPI before installing the same files from a rehearsal index; a used file name never comes back. [rule-candidate]
- Publish from CI with Trusted Publishing: `id-token: write` on the publish job only, a separate build job, an environment with required approval. [rule-candidate]
- Install each package name from exactly one index; never use `--extra-index-url` for private names. With uv, pass your own index as `--index`. [rule-candidate]
- Keep test, lint and release tools in `[dependency-groups]` instead of extras or `requirements-dev.txt`; install them with `pip install --group` (pip ≥ 25.1). [rule-candidate]
- Give one-file scripts a `# /// script` block with `dependencies` and `requires-python`, and run them with a runner that reads it.

## Verification status
- Verified: 139 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab, native Windows: Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel Core i7-10750H; python.org CPython 3.15.2 (`tags/v3.15.2:5e58eaa`), pip 26.3, build 1.6.1, twine 7.0.0, hatchling 1.33.0, uv 0.13.12; indexes `pypiserver/pypiserver@sha256:038126afe344248e83f938c1fd889a064c683322074373636821099a721f1fcf` (pypiserver 2.4.3) in Docker Desktop, Docker Engine 29.9.2, published on `127.0.0.1`; driver `lab_steps.py` run twice by `run_native.ps1` on 2026-12-03; run 2 printed the same as run 1 except the `.exe` launcher's hash and the uv cache folder names (each run had its own work folder); transcripts `out/win-run1.txt`, `out/win-run2.txt` in [research/python/packaging-lab](../../../research/python/packaging-lab/README.md). Rank 1 (primary measurement). Backs: Summary, Goal & prerequisites, Steps 1–8, 10, Verify, Troubleshooting, Rollback. [^lab-win]
- Lab, Linux container: the `python:3.15.2-slim` image by digest `sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5` (linux/amd64), the same tool versions and pypiserver image on a Docker network, the lab folder bind-mounted read-only; run twice by `run_container.sh` on 2026-12-03, with identical transcripts `out/linux-run1.txt`, `out/linux-run2.txt` in the same folder. Rank 1 (primary measurement). Backs: Summary, Steps 2–8, 10, Verify, Troubleshooting. [^lab-linux]
- Lab, Windows against Linux build: `run_compare.ps1` printed the Docker Engine version (29.9.2) and the index image's pypiserver version (2.4.3, on Python 3.14.10), rebuilt the demo from mode-0644 copies in the same `python:3.15.2-slim` container (build 1.6.1, hatchling 1.33.0) and ran `tools/compare_archives.py` on that build and the native Windows build, once with each platform's zlib, then the Verify table's metadata one-liner on both wheels, listed the zip appended to the `lab-greet.exe` that pip 26.2.2 wrote in that run, and ran `tools/launcher_check.py` (four installs into one new venv, two of them with `SOURCE_DATE_EPOCH`); 2026-12-03, once per run; transcripts `out/compare-run1.txt`, `out/compare-run2.txt` in the same folder. Rank 1 (primary measurement). Backs: Summary, Goal & prerequisites, Steps 4, 7, Verify, Troubleshooting. [^lab-compare]
- [Packaging Python Projects](https://packaging.python.org/en/latest/tutorials/packaging-projects/) — Python Packaging Authority, living. Rank 1. Backs: Steps 1, 6 (backend in `requires`, token prompt with `pypi-` prefix, no local versions on PyPI), Troubleshooting, Rollback. [^tutorial]
- [Using TestPyPI](https://packaging.python.org/en/latest/guides/using-testpypi/) — Python Packaging Authority, living. Rank 1. Backs: Steps 6–8 (separate instance and accounts, pruning, `--repository testpypi`, install flags, the `--extra-index-url` warning, `.pypirc`), Rollback. [^testpypi]
- [Publishing package distribution releases using GitHub Actions CI/CD workflows](https://packaging.python.org/en/latest/guides/publishing-package-distribution-releases-using-github-actions-ci-cd-workflows/) — Python Packaging Authority, living. Rank 1. Backs: Step 9 (pending publishers, the workflow, separate build job, manual approval, TestPyPI job, attestations since v1.11.0, project size limit). [^gha]
- [Tool recommendations](https://packaging.python.org/en/latest/guides/tool-recommendations/) — Python Packaging Authority, living. Rank 1. Backs: Goal & prerequisites (build, twine), Step 9 (Trusted Publishing providers as of November 2024). [^toolrec]
- [Dependency Groups](https://packaging.python.org/en/latest/specifications/dependency-groups/) — Python Packaging Authority, living (PEP 735, October 2024). Rank 1. Backs: Steps 1, 2, 4 (format, includes, normalization, cycles, lazy validation, no metadata, tool interfaces), Troubleshooting. [^depgroups]
- [Inline script metadata](https://packaging.python.org/en/latest/specifications/inline-script-metadata/) — Python Packaging Authority, living (PEP 723). Rank 1. Backs: Step 10 (block format, fields, errors, reference implementation), Troubleshooting. [^inline]
- [Writing your pyproject.toml](https://packaging.python.org/en/latest/guides/writing-pyproject-toml/) — Python Packaging Authority, living. Rank 1. Backs: Step 1 (`license`, `license-files`, backend versions). [^writing]
- [Wheel distribution format](https://packaging.python.org/en/latest/specifications/binary-distribution-format/) — Python Packaging Authority, living. Rank 1. Backs: Step 4 (`RECORD` hashes checked at install). [^wheel]
- [Recording installed projects](https://packaging.python.org/en/latest/specifications/recording-installed-packages/) — Python Packaging Authority, living. Rank 1. Backs: Step 7 (`RECORD` path separators on Windows). [^recording]
- [Entry points specification](https://packaging.python.org/en/latest/specifications/entry-points/) — Python Packaging Authority, living. Rank 1. Backs: Step 7 (console and GUI wrappers on Windows). [^entry-points]
- [pip install](https://pip.pypa.io/en/stable/cli/pip_install/) — pip developers, living (26.3). Rank 1. Backs: Steps 2, 8 (`--group`, `--requirements-from-script`, no priority between indexes, dependency confusion warning), Troubleshooting. [^pip-install]
- [pip: General options](https://pip.pypa.io/en/stable/cli/pip/) — pip developers, living (26.3). Rank 1. Backs: Step 7 (`--trusted-host`), Troubleshooting. [^pip-general]
- [pip User Guide: Dependency Groups](https://pip.pypa.io/en/stable/user_guide/#dependency-groups) — pip developers, living (26.3). Rank 1. Backs: Step 2 (added in 25.1; no search for `pyproject.toml`; path syntax). [^pip-guide]
- [pip Changelog](https://pip.pypa.io/en/stable/news/) — pip developers, living (26.3). Rank 1. Backs: Goal & prerequisites, Step 2 (`--group` in 25.1, `--requirements-from-script` in 26.0, `pylock.toml` groups in 26.3). [^pip-news]
- [src/pip/_internal/network/session.py at 26.3](https://github.com/pypa/pip/blob/26.3/src/pip/_internal/network/session.py) — pip developers, 2026. Rank 1. Backs: Step 7 (`SECURE_ORIGINS`), Troubleshooting. [^src-pip-session]
- [src/pip/_vendor/distlib/scripts.py at 26.3](https://github.com/pypa/pip/blob/26.3/src/pip/_vendor/distlib/scripts.py) — pip developers (distlib 0.4.4, vendored), 2026, read as installed by pip 26.3; pip 26.2.2's distlib 0.4.2 has the same launcher code. Rank 1. Backs: Step 7 (launcher, `#!` line and zip; `SOURCE_DATE_EPOCH`). [^src-distlib]
- [build: How it works](https://build.pypa.io/en/stable/explanation/how-it-works.html) — build developers, living. Rank 1. Backs: Goal & prerequisites, Step 3 (isolation, sdist first, wheel from the sdist). [^build-how]
- [Twine](https://twine.readthedocs.io/en/stable/) — twine developers, living (7.0.0). Rank 1. Backs: Goal & prerequisites, Steps 5, 6 (`check --strict`, `--repository-url`, `--non-interactive`, `--skip-existing` for PyPI only, environment variables), Troubleshooting. [^twine]
- [Hatch: Build configuration](https://hatch.pypa.io/latest/config/build/) — Hatch developers, living. Rank 1. Backs: Steps 3, 4 (`.gitignore` lookup, reproducible builds, `SOURCE_DATE_EPOCH`), Troubleshooting. [^hatch-build]
- [Hatch: Wheel builder](https://hatch.pypa.io/latest/plugins/builder/wheel/) — Hatch developers, living. Rank 1. Backs: Step 3 (default file selection). [^hatch-wheel]
- [Hatch: Source distribution builder](https://hatch.pypa.io/latest/plugins/builder/sdist/) — Hatch developers, living. Rank 1. Backs: Step 3 (sdist default file selection). [^hatch-sdist]
- [Hatchling history](https://hatch.pypa.io/latest/history/hatchling/) — Hatch developers, living (1.33.0). Rank 1. Backs: Step 4 (core metadata 2.5 default since 1.32.0). [^hatchling-history]
- [backend/src/hatchling/builders/utils.py at hatchling-v1.33.0](https://github.com/pypa/hatch/blob/hatchling-v1.33.0/backend/src/hatchling/builders/utils.py) — Hatch developers, 2026. Rank 1. Backs: Step 4 (`normalize_file_permissions`: 644 or 755), Troubleshooting. [^src-hatchling]
- [zipfile — Work with ZIP archives](https://docs.python.org/3/library/zipfile.html) — Python Software Foundation, living (3.15). Rank 1. Backs: Steps 4, 7 (`ZipInfo.create_system`, the system that created the archive; `writestr()` with a name dates the entry now). [^zipfile]
- [Lib/zipfile/\_\_init\_\_.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/zipfile/__init__.py) — Python Software Foundation, 2026, read as installed by the python.org 3.15.2 build. Rank 1. Backs: Step 4 (`create_system` is `0` on `win32`, `3` elsewhere). [^src-zipfile]
- [What’s new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, section zlib. Rank 1. Backs: Step 4 (zlib-ng in the Windows binaries). [^whatsnew314]
- [git-config Documentation](https://git-scm.com/docs/git-config) — Git project, living. Rank 1. Backs: Step 4 (`core.autocrlf=true`). [^git-config]
- [uv: Running scripts](https://docs.astral.sh/uv/guides/scripts/) — Astral, living (uv 0.13). Rank 1. Backs: Goal & prerequisites, Step 10 (on-demand environments, project ignored, Python downloads, `uv lock --script`, `exclude-newer`). [^uv-scripts]
- [uv: Package indexes](https://docs.astral.sh/uv/concepts/indexes/) — Astral, living (uv 0.13). Rank 1. Backs: Step 8 (`first-index`, default index last, mapping of `--index-url` and `--extra-index-url`, `unsafe-best-match`), Troubleshooting. [^uv-indexes]
- [uv: Settings](https://docs.astral.sh/uv/reference/settings/) — Astral, living (uv 0.13). Rank 1. Backs: Step 10 (`python-downloads`: `automatic`, `manual`, `never`). [^uv-settings]
- [uv: Environment variables](https://docs.astral.sh/uv/reference/environment/) — Astral, living (uv 0.13). Rank 1. Backs: Step 10 (`UV_PYTHON_DOWNLOADS`, `--no-python-downloads`). [^uv-env]
- [pypiserver](https://github.com/pypiserver/pypiserver) — pypiserver developers, living (2.4.3). Rank 1. Backs: Goal & prerequisites, Step 6 (Docker usage, `-P . -a .`, bogus credentials, upload protection advice, fallback and `--disable-fallback`, `-o`), Troubleshooting. [^pypiserver]
- [Trusted Publishers](https://docs.pypi.org/trusted-publishers/) — PyPI, living. Rank 1. Backs: Step 9 (OIDC exchange, 15-minute tokens). [^tp]
- [Publishing with a Trusted Publisher](https://docs.pypi.org/trusted-publishers/using-a-publisher/) — PyPI, living. Rank 1. Backs: Step 9 (`id-token: write` at job level, environment encouraged). [^tp-using]
- [Security model and considerations](https://docs.pypi.org/trusted-publishers/security-model/) — PyPI, living. Rank 1. Backs: Step 9 (token lifetime, workflow trust, environments, minimal publish job, publishers tied to projects, attestations). [^tp-security]
- [Publishing to PyPI](https://docs.pypi.org/publishing/publishing-to-pypi/) — PyPI, living. Rank 1. Backs: Step 9 (Trusted Publishing recommended; API token with `__token__`), Troubleshooting. [^pypi-publishing]
- [Publishing troubleshooting](https://docs.pypi.org/publishing/troubleshooting/) — PyPI, living. Rank 1. Backs: Step 6, Troubleshooting, Rollback (file names are never reused). [^pypi-troubleshooting]
- [Yanking](https://docs.pypi.org/project-management/yanking/) — PyPI, living. Rank 1. Backs: Rollback. [^pypi-yanking]
- [pypa/gh-action-pypi-publish](https://github.com/pypa/gh-action-pypi-publish) — Python Packaging Authority, living. Rank 1. Backs: Step 9 (Linux jobs only, no Trusted Publishing from reusable workflows, attestations by default). [^gh-action]

## Related
- `python/modules-and-packaging/virtual-environments-and-packaging.md` — what wheels, sdists, `pyproject.toml`, entry points and lock files are, and how installing works.
- `python/best-practices/modules-packaging-and-projects.md` — project layout and installation habits.
- `python/python-lab-setup.md` — the CPython 3.15 lab and its container.
