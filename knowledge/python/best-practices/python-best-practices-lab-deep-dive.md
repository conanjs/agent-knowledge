---
schema: deep-dive/v1
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 default build (python3.15) and free-threaded build (python3.15t), Homebrew, macOS 26.1 arm64 (Apple M2), lab of 2026-12-01", "python:3.15.2-slim container (Debian 13, arm64, Expat 2.9.0, pip 26.2.2) for the XML probe and the pip and metadata checks of PY-D1 and PY-D9, and for the review re-run of 2026-12-02", "CPython 3.13.7 (python.org installer), 3.13.13 and 3.14.5 (Homebrew), same host, for the version comparisons of the 2026-12-02 re-run", "CPython 3.15.2 free-threaded build (python3.15t, built from source) and default build in a python:3.15.2-slim based container, Linux x86-64 (Intel Core i7-10750H, Docker Desktop on Windows 11), 2026-12-02, for the free-threaded specialization and memory probes, and for the x86-64 quiet-pass timings of both builds (pinned to 8 virtual CPUs, 1-minute load average 0.05 to 0.87)", "CPython 3.15.2 (python.org build) on Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H), 2026-12-02, for the Windows security probes of §4.8, with a first run of the shell and file-mode probe in CPython 3.12.7", "CPython 3.15.2 default build (python.org `python` NuGet package) and free-threaded build (python.org `python-freethreaded` NuGet package), Windows 11 x64 native (Smart App Control off), same laptop, 2026-12-02 evening, two runs, for the behaviour and memory probes of §4 (§4.12)", "Both python.org builds of CPython 3.15.2 natively on Windows 11 x64, same laptop, quiet pass of 2026-12-03 (affinity on 8 logical CPUs, Windows CPU use below 15% at each start), for the timings of §4.3 and §4.6", "Both python.org builds of CPython 3.15.2 natively on Windows 11 x64 (Smart App Control off) and the python:3.15.2-slim linux/amd64 image, follow-ups of 2026-12-03 without timing: a CPU affinity probe (§4.13), the specialized instructions of three loops, and one CPython function compiled with MSVC 19.52 and GCC 14.2.0 for their vectorization reports (§4.14)", "Both python.org builds of CPython 3.15.2 natively on Windows 11 x64 (Smart App Control off; the default build also with PYTHONMALLOC=mimalloc and =malloc) and the python:3.15.2-slim linux/amd64 image (also with PYTHONMALLOC=mimalloc) in Docker Desktop's WSL 2 virtual machine pinned to 8 CPUs, same laptop, T-159 quiet pass of 2026-12-03 13:26-13:31, three runs per variant, for the absolute times of §4.14", "Python 3.15 documentation and PEPs as served on 2026-12-01, with the gc and ast pages and the CPython v3.15.2 source re-read on 2026-12-02, and the CPython v3.15.2 source tarball (SHA-256 checked) read on 2026-12-03 for §4.13 and §4.14"]
last-updated: 2026-12-03
last-verified: 2026-12-03
synthesized-into:
  - { path: python/best-practices/idioms-and-style.md, on: 2026-12-03 }
  - { path: python/best-practices/functions-and-api-design.md, on: 2026-12-03 }
  - { path: python/best-practices/classes-and-data-modeling.md, on: 2026-12-03 }
  - { path: python/best-practices/errors-and-exceptions.md, on: 2026-12-03 }
  - { path: python/best-practices/type-hints.md, on: 2026-12-03 }
  - { path: python/best-practices/performance.md, on: 2026-12-03 }
  - { path: python/best-practices/memory.md, on: 2026-12-03 }
  - { path: python/best-practices/security.md, on: 2026-12-03 }
  - { path: python/best-practices/text-files-and-data-formats.md, on: 2026-12-03 }
  - { path: python/best-practices/modules-packaging-and-projects.md, on: 2026-12-03 }
  - { path: python/best-practices/testing-logging-and-debugging.md, on: 2026-12-03 }
tags: [python, best-practices, lab, cpython, free-threading, performance, memory, security, idioms, pep-8, typing, testing, logging, packaging]
ranked-sources: true
---

# Python best practices, measured: the lab notebook behind the catalogs

## Summary
**TL;DR:** Sixteen probe scripts and three timing suites (plus one probe and a re-run from a review on 2026-12-02) checked the Python coding practices of eleven catalogs in CPython 3.15.2, on the default build and on the free-threaded build; each practice rests on a lab run, on an official source (the Python documentation, Python Enhancement Proposals (PEPs), the typing and packaging guides), or on both. Most advice held, some needed a condition, and a few well-known tips are now wrong: aliasing `append = out.append` made a loop 1.16–1.20 times slower because the specializing interpreter runs `out.append(x)` as a dedicated list-append instruction that the alias cannot use, as 3.13 and 3.14 did too ✅[^rerun], and 3.11 already had such an instruction (`PRECALL_NO_KW_LIST_APPEND`) ✅[^opcode311]; a `try` block costs nothing until it raises, so `try`/`except KeyError` beat `dict.get` at a 0% miss rate (0.77–0.79 of its time) and lost at 50% (2.36–2.41 times); `functools.total_ordering` made `>=` 1.62–1.69 times slower than a written method; and built-ins are not automatically faster, since a plain loop took 0.83–0.84 of the time of `max()` and `min()` on the default build and 0.46–0.53 of the time of `any()` or `all()` over a generator expression on both builds ✅[^lab]. The free-threaded build ran the same single-threaded benchmarks in a median 1.15 times the default build's time (0.48 to 2.06) ✅[^lab]. A quiet pass on an x86-64 laptop, in Linux containers pinned to 8 virtual CPUs, kept every direction of the default build while some sizes moved: the alias was 1.33–1.34 times slower, and the free-threaded build's median was 1.12 (0.78 to 3.04) ✅[^quiet-x86]. A native quiet pass on Windows on the same laptop kept most directions but reversed one: there `max()` and `min()` beat a plain loop (the loop took 1.69–1.79 times as long), and `s += p` took about 24 times as long as `join` instead of 8 ✅[^quiet-win]. Timed per item on the same CPU, the Windows build's `max()` took about half the Linux build's time while the loops cost the same, and `PYTHONMALLOC=mimalloc` cut the Windows default build's `s += p` to about a third, the free-threaded build's time, which points at the C library's `realloc` ✅[^quiet-t159].
**Use this when:** you want the evidence behind a practice in `python/best-practices/` (each catalog row points to a part of §4), you want to re-run a check on a newer CPython, or you want to know which popular advice the lab found outdated (§6).
**Not this doc:** the practices themselves, one row each → the catalogs listed in §2.1; synchronization and concurrency evidence → `python/concurrency/synchronization-deep-dive.md`; how the language works → the other `python/` subtopics (`python/learning-path.md`).
**Depth:** the properties of Python the practices follow from; the catalog map and the lab method; the mechanisms behind them (specialization, zero-cost exceptions, container costs, object layout, the trust boundaries of the standard library, import paths, warning filters), each with its source; every probe script in full with its verbatim default-build output, plus the free-threaded output of the timing, specialization and memory probes; a timing suite run three times per build, and the other timed probes three times each, with the load recorded; Windows runs of the security probes in CPython 3.15.2 on x86-64 (§4.8) and a Linux x86-64 run of the free-threaded behaviour and memory probes (§2.2, §4.6, §4.7); native Windows runs of the behaviour and memory probes on both builds, with the places where Windows behaves differently (§4.12), and a native Windows quiet pass of the timings (§2.2, §4.3, §4.6); why `os.process_cpu_count()` ignores the CPU affinity on Windows (§4.13), and what the CPython source and a quiet pass of absolute times on one CPU explain of the Windows timing differences (§4.14); the misconceptions the lab overturned, and the limits of the lab.

## 1. Mental model

A best practice here is a choice between two forms of code that both work, with a reason and a condition. The condition matters as much as the rule: "use a `set` for membership tests" is right in a loop over 100,000 items and irrelevant for one lookup among three. Think of each practice as a road sign with a small plate under it: "use low gear" plus "for the next 5 km". Every catalog row therefore carries an **Applies** value (§2.3) that says when the practice pays.

The practices are not arbitrary taste. They follow from a few properties of Python and of CPython, its reference implementation:

| Property | What it means in practice | Catalogs it drives |
|---|---|---|
| Readability is a design goal | "Readability counts." is one of the aphorisms of PEP 20 (Python Enhancement Proposal 20, "The Zen of Python") ✅[^pep20]; PEP 8 turns it into a style guide that ranks consistency within a project above consistency with the guide itself ✅[^pep8] | `idioms-and-style.md` |
| Asking forgiveness is idiomatic | The glossary calls EAFP (easier to ask for forgiveness than permission) the common Python coding style, and warns that LBYL (look before you leap) can race in multi-threaded code ✅[^glossary] | `idioms-and-style.md`, `errors-and-exceptions.md` |
| Annotations are not enforced | The runtime does not enforce function and variable type annotations; tools such as type checkers use them ✅[^typing] | `type-hints.md` |
| The interpreter specializes hot code | Since 3.11 CPython rewrites frequently run bytecode into faster, type-specific instructions (PEP 659) ✅[^pep659] | `performance.md` |
| `try` is free until it raises | 3.11 removed the cost of `try` statements when no exception is raised ✅[^whatsnew311] | `performance.md`, `errors-and-exceptions.md` |
| Objects carry their own bookkeeping | An instance normally has a `__dict__`; `__slots__` declares fixed fields and removes it, unless `'__dict__'` is itself listed or a parent class without `__slots__` provides one ✅[^datamodel] | `memory.md`, `classes-and-data-modeling.md` |
| Some modules trust their input | The documentation keeps a list of modules with security considerations, among them `pickle`, `shelve`, `random`, `subprocess`, `tempfile`, `xml` and `zipfile` ✅[^security] | `security.md` |

## 2. Concept architecture

### 2.1 The catalogs, their ids and their evidence

| Catalog | Ids | What it covers | Evidence here |
|---|---|---|---|
| `python/best-practices/idioms-and-style.md` | `PY-I` | Pythonic idioms, PEP 8 naming and layout, PEP 257 docstrings | §4.1 |
| `python/best-practices/functions-and-api-design.md` | `PY-F` | Parameters, defaults, return values, closures, decorators, deprecation | §4.2 |
| `python/best-practices/classes-and-data-modeling.md` | `PY-C` | Dataclasses, value objects, equality and hashing, properties, enums, ABCs, resource-owning classes | §4.3 |
| `python/best-practices/errors-and-exceptions.md` | `PY-E` | Catching, chaining, exception classes, `assert`, `finally`, exit codes, cancellation | §4.4 |
| `python/best-practices/type-hints.md` | `PY-Y` | What to annotate, modern syntax, lazy annotations, narrowing, run-time effects | §4.5 |
| `python/best-practices/performance.md` | `PY-P` | Measured speed of common forms on both builds, including outdated tips | §4.6 |
| `python/best-practices/memory.md` | `PY-M` | Measured memory of objects, containers, caches and cycles on both builds | §4.7 |
| `python/best-practices/security.md` | `PY-S` | Secrets, password hashing, untrusted data, shells, archives, paths, XML (Extensible Markup Language), file modes, SQL (Structured Query Language), TLS (Transport Layer Security), size limits | §4.8 |
| `python/best-practices/text-files-and-data-formats.md` | `PY-T` | Encodings, CSV (comma-separated values), streaming, atomic writes, TOML (Tom's Obvious, Minimal Language), JSON (JavaScript Object Notation), `Decimal`, dates, `struct`, text comparison | §4.9 |
| `python/best-practices/modules-packaging-and-projects.md` | `PY-D` | Project layout, import side effects, `-m`, import cycles, package data, import time | §4.10 |
| `python/best-practices/testing-logging-and-debugging.md` | `PY-Q` | Warnings in tests, mocks, subtests, cleanups, logging cost and queues, hang dumps, doctest | §4.11 |
| `python/best-practices/concurrency-and-synchronization.md` | `PY-K` | Threads, processes, `asyncio`, locks and queues | `python/concurrency/synchronization-deep-dive.md` |

### 2.2 Lab method

- **Machine and builds.** One Apple M2 laptop (8 logical central processing units (CPUs), 16 gigabytes (GB) of memory) on macOS 26.1. `python3.15` is the Homebrew CPython 3.15.2 default build, which has the GIL (global interpreter lock); `python3.15t` is the free-threaded build of the same release ✅[^lab]. The setup is in `python/python-lab-setup.md`. The host's `pyexpat` does not load (a known defect of that setup), so the XML probe ran in the `python:3.15.2-slim` container, whose Expat is 2.9.0, and so did the two checks that need pip (`PY-D1`, `PY-D9`), because the host interpreter cannot bootstrap pip (`python/python-lab-setup.md`) ✅[^lab-container].
- **Runner.** Every probe was copied to `/tmp/pylab` and run in isolated mode: `python3.15 -I probe.py` and `python3.15t -I probe.py` on the host, `python -I probe.py` in the container (the `run.sh` named in the scripts' docstrings is the lab's wrapper for these commands; it is not reproduced here). Isolated mode keeps the script's folder and the user's site-packages off `sys.path` and ignores all `PYTHON*` environment variables ✅[^cmdline], so none of them could change the probe's own interpreter; probes that start other interpreters, or create folders to import from, show the flags and folders those use ✅[^lab].
- **Timings.** `bench_perf.py` runs each group's variants interleaved in 5 rounds; a round keeps the best of 3 `timeit` repeats, and the printed value is the median of the rounds. The `timeit` documentation explains why the lowest of several repeats is the number to trust: higher values come from other processes interfering ✅[^timeit]. The suite ran 3 times on each build, one run at a time, and `summarize_perf.py` reports each ratio's range across the 3 runs ✅[^lab]. `bench_builtins.py` uses the same method and also ran 3 times on each build, summarized by the same script ✅[^lab]. The other timed probes (`bench_passwords.py`, `probe_classes.py`, `probe_testing.py`) also ran 3 times each, and `summarize_timed.py` prints their timing lines from every run (§4.3) ✅[^lab]. Other work ran on the machine: the 1-minute load average was 3.16 to 4.46 at the start of the 6 `bench_perf.py` runs, 3.30 to 3.63 around the 6 `bench_builtins.py` runs and 4.08 to 4.64 around the other timed runs, so the claims are the direction and size of ratios, not absolute times ✅[^lab]. A difference that one run shows and another reverses is reported as no stable difference.
- **Memory.** `tracemalloc` counts the bytes Python allocates; `sys.getsizeof()` gives an object's own size only ✅[^sys]. Per-instance sizes subtract the size of a list of `None` built the same way.
- **Behaviour.** Every other claim is a printed value, error, warning or exit code, quoted from the output below without editing.
- **Free-threaded build on Linux x86-64 (2026-12-02).** The free-threaded behaviour and memory probes, `probe_specialize.py` (§4.6) and `probe_memory.py` (§4.7) here and the thread probes of `python/concurrency/synchronization-deep-dive.md` (§4.1, §4.5), ran again in a Linux container on the Windows laptop of the §4.8 Windows runs (Intel Core i7-10750H, x86-64), under Docker Desktop 29.9.2, whose engine runs linux/amd64 containers. The macOS lab ran on arm64, so these results come from another architecture as well as another operating system. Docker Hub's `python` repository had no free-threaded tag for 3.15.2 on 2026-12-02: its twelve 3.15.2 tags are Debian, slim, Alpine and Windows Server Core variants. The image `pylab-ft:3.15.2` therefore adds `python3.15t`, built from the 3.15.2 source tarball, to the linux/amd64 variant of the `python:3.15.2-slim` index digest the lab used; its `python3` is that image's own default build. The tarball is checked against the `PYTHON_SHA256` value the base image carries, and `configure` gets the base image's own `CONFIG_ARGS` plus `--disable-gil`, a separate prefix and `--without-ensurepip`. Each probe ran with `-I` and `--network none`, one at a time, through `run_ft.sh`, in two runs ✅[^lab-ft-linux]. Other agents' work ran on the machine at the same time, so no timing from these runs is reported. The recipe:

  ```dockerfile
  # CPython 3.15.2 free-threaded build (python3.15t) next to the image's default build (python3).
  # Base: the python:3.15.2-slim index digest of the macOS lab, linux/amd64 variant.
  # Configure flags: the base image's own CONFIG_ARGS, plus --disable-gil and a separate prefix.
  FROM python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5
  RUN set -eux; \
      apt-get update; \
      apt-get install -y --no-install-recommends dpkg-dev gcc libbz2-dev libc6-dev libffi-dev libgdbm-dev liblzma-dev libmpdec-dev \
          libncursesw5-dev libreadline-dev libsqlite3-dev libssl-dev libzstd-dev make pkg-config uuid-dev wget xz-utils zlib1g-dev; \
      rm -rf /var/lib/apt/lists/*
  RUN set -eux; \
      wget -O python.tar.xz "https://www.python.org/ftp/python/${PYTHON_VERSION}/Python-${PYTHON_VERSION}.tar.xz"; \
      echo "$PYTHON_SHA256 *python.tar.xz" | sha256sum -c -; \
      mkdir -p /usr/src/python; tar --extract --directory /usr/src/python --strip-components=1 --file python.tar.xz; rm python.tar.xz; \
      cd /usr/src/python; \
      gnuArch="$(dpkg-architecture --query DEB_BUILD_GNU_TYPE)"; \
      ./configure --build="$gnuArch" --prefix=/opt/python3.15t --disable-gil --enable-loadable-sqlite-extensions \
          --enable-optimizations --enable-option-checking=fatal --enable-shared --with-lto --without-ensurepip; \
      EXTRA_CFLAGS="$(dpkg-buildflags --get CFLAGS)"; \
      LDFLAGS="$(dpkg-buildflags --get LDFLAGS)"; \
      LDFLAGS="${LDFLAGS:--Wl},-rpath='\$\$ORIGIN/../lib'"; \
      make -j "$(nproc)" "EXTRA_CFLAGS=${EXTRA_CFLAGS:-}" "LDFLAGS=${LDFLAGS:-}"; \
      make altinstall; \
      cd /; rm -rf /usr/src/python; \
      ln -s /opt/python3.15t/bin/python3.15t /usr/local/bin/python3.15t; \
      python3.15t -c "import sys, sysconfig; print(sys.version, sys._is_gil_enabled(), sysconfig.get_config_var('Py_GIL_DISABLED'))"
  ```

  The runner, started with `docker run --rm --network none -v <probe folder>:/work:ro -w /work pylab-ft:3.15.2 sh /work/run_ft.sh`, where the probe folder holds the scripts as this deep dive and the synchronization deep dive print them (`probe_rwlock_starve.py` and `rw_writer_pref.py` assembled as §4.5 there describes):

  ```sh
  #!/bin/sh
  # Run the free-threaded probes in the pylab-ft:3.15.2 container, one at a time, logging the load before and after each.
  # docker run --rm --network none -v <this folder>:/work:ro -w /work pylab-ft:3.15.2 sh /work/run_ft.sh
  set -u
  echo "== environment"
  uname -srm; nproc; grep -m1 'model name' /proc/cpuinfo
  python3.15t -I -c "import sys, sysconfig; print(sys.version); print('GIL enabled:', sys._is_gil_enabled(), '| Py_GIL_DISABLED:', sysconfig.get_config_var('Py_GIL_DISABLED'), '| thread_inherit_context:', sys.flags.thread_inherit_context); print(sysconfig.get_config_var('CONFIG_ARGS'))"
  python3 -I -c "import sys; print('default build in the same image:', sys.version, '| GIL enabled:', sys._is_gil_enabled())"
  run() {
    interp=$1; shift
    echo; echo "######## $interp -I $* | load before: $(cut -d' ' -f1-3 /proc/loadavg)"
    "$interp" -I "$@" 2>&1
    echo "######## exit $? | load after: $(cut -d' ' -f1-3 /proc/loadavg)"
  }
  for s in probe_specialize.py probe_memory.py; do run python3 "$s"; run python3.15t "$s"; done
  run python3.15t sync_threads.py
  run python3.15t probe_longer.py
  run python3.15t probe_nocall.py
  run python3.15t probe_switch.py
  run python3.15t probe_repeat.py 20
  run python3.15t probe_ctx_threads.py
  run python3.15t probe_ctx_pool.py
  run python3.15t probe_rwlock_starve.py
  run python3.15t rw_writer_pref.py
  run python3.15t as6_nowake.py
  run python3.15t bsem1.py
  run python3.15t sync_pipeline.py
  ```
- **Quiet pass on x86-64 (2026-12-02, 18:09 to 18:18 local time).** The timings then ran on the same laptop with nothing else running: no other container, on AC power, Windows power plan "Performance". The default build ran in the `python:3.15.2-slim` linux/amd64 image of the lab's digest, the free-threaded build in `pylab-ft:3.15.2`. Every run was its own container, started with `--network none` and pinned with `--cpuset-cpus=0-7`, so it saw 8 CPUs like the M2: `nproc` and `os.process_cpu_count()` printed 8 and `/proc/self/status` listed CPUs 0-7, while `os.cpu_count()` still printed the virtual machine's 12. Those 8 are virtual CPUs of the WSL 2 virtual machine that Docker Desktop uses, scheduled on the host's 6 cores and 12 hardware threads, not 8 physical cores. Before and after every run the runner logged the virtual machine's load averages (`wsl -d Ubuntu-24.04 -- cat /proc/loadavg`; all WSL 2 distributions share that virtual machine) and the Windows CPU use averaged over 2 seconds: the 1-minute load average stayed between 0.05 and 0.87, about one busy CPU, and the Windows CPU use between 4.9% and 19.4%. `bench_perf.py` and `bench_builtins.py` ran 3 times per build, as on the Mac, and `summarize_perf.py` produced the ranges; the timed probes of §4.3 ran 3 times on the default build, summarized by `summarize_timed.py`; the timed thread probes of the synchronization deep dive ran 3 times per build ✅[^quiet-x86]. The runner, `quiet.ps1`, in Windows PowerShell:

  ```powershell
  # Quiet pass for the Python best-practices timings on x86-64 Linux (2026-12-02).
  # Each run: one container, pinned to CPUs 0-7, no network, -I; the WSL VM load average and the Windows CPU use
  # are logged before and after it. Outputs go to out\<name>.out, the log to out\loadlog.txt.
  $ErrorActionPreference = 'Stop'
  $here = Split-Path -Parent $MyInvocation.MyCommand.Path
  $out = Join-Path $here 'out'
  New-Item -ItemType Directory -Force $out | Out-Null
  $log = Join-Path $out 'loadlog.txt'
  $default = 'python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5'
  $ft = 'pylab-ft:3.15.2'

  function Get-State {
      $la = (wsl -d Ubuntu-24.04 -- cat /proc/loadavg).Trim().Split(' ')[0..2] -join ' '
      try {
          $cpu = (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
              Measure-Object -Average | ForEach-Object { '{0:N1}%' -f $_.Average }
      } catch { $cpu = ('{0}% (Win32_Processor)' -f (Get-CimInstance Win32_Processor).LoadPercentage) }
      "WSL VM load averages: $la | Windows CPU (2 s): $cpu"
  }

  function Invoke-Run($label, $image, $interp, $script, $name, $extra = '') {
      Add-Content $log ("{0} start {1} {2}" -f $label, (Get-Date -Format 'HH:mm:ss'), (Get-State))
      docker run --rm --network none --cpuset-cpus=0-7 -v "${here}:/work:ro" -v "${out}:/out" -w /work $image `
          sh -c "mkdir -p /tmp/pylab && $interp -I $script $extra > /out/$name.out 2>&1; echo exit=`$? >> /out/$name.out"
      Add-Content $log ("{0} end   {1} {2}" -f $label, (Get-Date -Format 'HH:mm:ss'), (Get-State))
  }

  Add-Content $log ("== quiet pass {0}" -f (Get-Date -Format 'yyyy-MM-dd'))
  foreach ($stem in 'bench_perf', 'bench_builtins') {
      foreach ($r in 1..3) { Invoke-Run "$stem run$r" $default python3 "$stem.py" "${stem}_run$r" }
      foreach ($r in 1..3) { Invoke-Run "$stem ft_run$r" $ft python3.15t "$stem.py" "${stem}_ft_run$r" }
  }
  foreach ($stem in 'bench_passwords', 'probe_classes', 'probe_testing') {
      foreach ($r in 1..3) { Invoke-Run "$stem run$r" $default python3 "$stem.py" "${stem}_run$r" }
  }
  foreach ($stem in 'sync_threads', 'probe_rwlock_starve', 'rw_writer_pref', 'as6_nowake', 'sync_pipeline') {
      foreach ($r in 1..3) { Invoke-Run "$stem run$r" $default python3 "$stem.py" "${stem}_run$r" }
      foreach ($r in 1..3) { Invoke-Run "$stem ft_run$r" $ft python3.15t "$stem.py" "${stem}_ft_run$r" }
  }
  Add-Content $log ("== done {0}" -f (Get-Date -Format 'HH:mm:ss'))
  ```

  Every run exited with 0. The scripts are the ones this deep dive and the synchronization deep dive print; `probe_testing.py` writes under `/tmp/pylab`, which the runner creates inside each container.
- **Native Windows runs (2026-12-02, evening).** On the same laptop, with Smart App Control turned off (registry value `VerifiedAndReputablePolicyState` = 0), the behaviour and memory probes of §4 ran natively on Windows 11 Pro 10.0.26300 x64, on both builds of CPython 3.15.2 from python.org ✅[^lab-win-native]:
  - **Default build:** the `python` NuGet package already used for the Windows security runs of §4.8, `%LOCALAPPDATA%\Programs\python-lab\3.15.2\python.exe` (`[MSC v.1951 64 bit (AMD64)]`, Expat 2.9.0, OpenSSL 3.5.9).
  - **Free-threaded build:** the `python-freethreaded` NuGet package 3.15.2, which the Windows guide names as the package of free-threaded binaries and which holds `python3.15t.exe` and a `python.exe`, both free-threaded ✅[^using-windows]. Its SHA-512 hash matched the one nuget.org's catalog publishes, `dotnet nuget verify --all` (.NET SDK 10.0.401) accepted its nuget.org repository signature (owners `CPython` and `steve.dower`; the package carries no author signature), and its `python3.15t.exe`, `python.exe` and DLLs carry valid Authenticode signatures of the Python Software Foundation. Its contents went to `%LOCALAPPDATA%\Programs\python-lab\3.15.2-freethreaded\`; `python3.15t.exe -I` printed `3.15.2 free-threading build (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:19:11) [MSC v.1951 64 bit (AMD64)]`, `sys._is_gil_enabled()` `False` and `thread_inherit_context` 1.
  - **uv's launcher:** with Smart App Control off, uv's unsigned `python3.15.exe` in `%USERPROFILE%\.local\bin`, blocked earlier the same day (§4.8), started. It runs uv's own CPython 3.15.1 (`3.15.1 (main, Oct 21 2026, 17:51:31) [MSC v.1951 64 bit (AMD64)]`, uv 0.13.5), whose `python.exe` is not signed either, so no probe used it.
  - **Runner:** `run_native.ps1` (below) ran every probe with `-I`, one at a time, from one folder holding the scripts, and logged the Windows CPU use before and after each. The default build ran every §4 probe except the security probes, which ran natively earlier (§4.8), and the timing suites (`bench_*.py`); both builds ran `probe_specialize.py`, `probe_memory.py` and the thread probes of the synchronization deep dive. The whole set ran twice. Other agents' work kept the Windows CPU use at 34.8% to 100% (mostly 100%) around the runs, so no timing from these runs is reported.
  - **Windows copies:** four scripts needed a change. Three create their working folder under `/tmp/pylab`, a POSIX path; the copies create it in `%TEMP%`. The pip check uses a virtual environment's `bin/python`, which is `Scripts\python.exe` on Windows. `probe_text.py` also needed `PY-T5` changed: on Windows `os.replace` raised `PermissionError` in the main thread, which ended the main thread while the reader thread kept running, so the first run hung until it was stopped; the copy counts the failed writes instead (§4.12). The diff:

  ```diff
  --- probe_projects.py
  +++ probe_projects.py (Windows copy)
  @@ -14 +14 @@
  -work = Path(tempfile.mkdtemp(prefix="projlab-", dir="/tmp/pylab"))
  +work = Path(tempfile.mkdtemp(prefix="projlab-"))
  --- probe_testing.py
  +++ probe_testing.py (Windows copy)
  @@ -14 +14 @@
  -work = Path(tempfile.mkdtemp(prefix="testlab-", dir="/tmp/pylab"))
  +work = Path(tempfile.mkdtemp(prefix="testlab-"))
  --- probe_text.py
  +++ probe_text.py (Windows copy)
  @@ -11 +11 @@
  -work = Path(tempfile.mkdtemp(prefix="textlab-", dir="/tmp/pylab"))
  +work = Path(tempfile.mkdtemp(prefix="textlab-"))
  @@ -64 +64 @@
  -    end = time.perf_counter() + 1.5; k = 0
  +    end = time.perf_counter() + 1.5; k = 0; failed = []
  @@ -66 +66,3 @@
  -        writer("AB"[k % 2]); k += 1
  +        try: writer("AB"[k % 2])
  +        except PermissionError as e: failed.append(f"{type(e).__name__} [WinError {e.winerror}]")
  +        k += 1
  @@ -68,0 +71 @@
  +    print(f"{writer.__name__:12s} writes that raised: {len(failed)} {sorted(set(failed))}")
  --- probe_projects_container.py
  +++ probe_projects_container.py (Windows copy)
  @@ -12 +12 @@
  -py = f"{env}/bin/python"
  +py = f"{env}/Scripts/python.exe"
  ```

  The runner, in PowerShell 7, started as `pwsh -File run_native.ps1 r1` and then `r2`:

  ```powershell
  # Native Windows behaviour runs of the Python lab probes (wave A, 2026-12-02): both CPython 3.15.2 builds from python.org.
  # Each probe runs with -I, one at a time, from the run folder; the Windows CPU use (2 s average) is logged before and after.
  # Usage: pwsh -File run_native.ps1 <label>      Outputs: out\<label>\<build>__<script>.txt, out\<label>\loadlog.txt
  param([string]$Label = 'r1')
  $ErrorActionPreference = 'Stop'
  $here = Split-Path -Parent $MyInvocation.MyCommand.Path
  $run = Join-Path $here 'run'
  $out = Join-Path $here "out\$Label"
  New-Item -ItemType Directory -Force $out | Out-Null
  $log = Join-Path $out 'loadlog.txt'
  $py = @{
      default = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
      ft      = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
  }
  function Get-Cpu {
      try {
          (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
              Measure-Object -Average | ForEach-Object { '{0:N1}%' -f $_.Average }
      } catch { '{0}% (Win32_Processor)' -f (Get-CimInstance Win32_Processor).LoadPercentage }
  }
  function Invoke-Probe([string]$build, [string]$script, [string[]]$extra = @(), [string[]]$flags = @(), [string]$tag = '') {
      $name = "${build}__$([IO.Path]::GetFileNameWithoutExtension($script))$tag.txt"
      $t0 = Get-Date
      Add-Content $log ("{0,-45} start {1} Windows CPU (2 s): {2}" -f $name, $t0.ToString('HH:mm:ss'), (Get-Cpu))
      Push-Location $run
      try {
          $p = Start-Process -FilePath $py[$build] -ArgumentList (@('-I') + $flags + @($script) + $extra) -NoNewWindow -Wait -PassThru `
              -RedirectStandardOutput "$out\$name" -RedirectStandardError "$out\$name.err"
          $code = $p.ExitCode
      } finally { Pop-Location }
      $err = Get-Content "$out\$name.err" -Raw
      if ($err) { Add-Content "$out\$name" $err }
      Remove-Item "$out\$name.err"
      Add-Content "$out\$name" "exit=$code"
      Add-Content $log ("{0,-45} end   {1} Windows CPU (2 s): {2} | exit {3} | {4:N1} s" -f $name, (Get-Date).ToString('HH:mm:ss'), (Get-Cpu), $code, ((Get-Date) - $t0).TotalSeconds)
  }

  Add-Content $log ("== native run {0} {1}" -f $Label, (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
  foreach ($b in 'default', 'ft') {
      $v = & $py[$b] -I -c "import sys, sysconfig; print(sys.version, '| GIL enabled:', sys._is_gil_enabled(), '| Py_GIL_DISABLED:', sysconfig.get_config_var('Py_GIL_DISABLED'), '| thread_inherit_context:', sys.flags.thread_inherit_context)"
      Add-Content $log "$b : $($py[$b] -replace [regex]::Escape($env:LOCALAPPDATA), '%LOCALAPPDATA%') : $v"
  }
  # Best-practices behaviour probes, default build (the security probes ran natively earlier; bench_* are timing: wave B)
  foreach ($s in 'probe_idioms.py', 'probe_functions.py', 'probe_classes.py', 'probe_frozen.py', 'probe_radd.py',
                 'probe_errors.py', 'probe_typing.py', 'probe_builtins.py', 'probe_xml.py', 'probe_text.py',
                 'probe_projects.py', 'probe_projects_container.py', 'probe_testing.py') {
      Invoke-Probe default $s
  }
  Invoke-Probe default probe_oo.py -flags @('-OO') -tag '_OO'
  foreach ($s in 'probe_specialize.py', 'probe_memory.py') { Invoke-Probe default $s; Invoke-Probe ft $s }
  # Synchronization deep dive: section 4.1 to 4.3 on the default build, the thread probes on both builds
  Invoke-Probe default sync_processes.py
  Invoke-Probe default sync_asyncio.py
  foreach ($b in 'default', 'ft') {
      foreach ($s in 'sync_threads.py', 'probe_longer.py', 'probe_nocall.py', 'probe_switch.py', 'probe_ctx_threads.py',
                     'probe_ctx_pool.py', 'probe_rwlock_starve.py', 'rw_writer_pref.py', 'as6_nowake.py', 'bsem1.py',
                     'probe_mp_bsem.py', 'sync_pipeline.py') {
          Invoke-Probe $b $s
      }
      Invoke-Probe $b probe_repeat.py -extra @('20')
  }
  Invoke-Probe default probe_as6.py
  # Windows follow-ups: PY-T5's os.replace onto an open file, PY-Q13's empty environment, AS9 without SIGUSR1
  foreach ($s in 'replace_open_win.py', 'empty_env_win.py', 'as9_win.py') { Invoke-Probe default $s }
  Invoke-Probe ft replace_open_win.py
  Add-Content $log ("== done {0}" -f (Get-Date -Format 'HH:mm:ss'))
  ```

  The follow-up scripts at its end were added after the first run: they ran once by hand with the same interpreters, then again in the second run. Every probe exited with 0 in both runs except `probe_text.py` in the first run (stopped while hung, before the change above) and `sync_asyncio.py` in both (its last example uses `SIGUSR1`, which Windows lacks; synchronization deep dive §4.5). The timed lines in the outputs (for example `probe_classes.py`'s `total_ordering` medians) are left for the quiet pass.
- **Native quiet pass on Windows (2026-12-03, 00:35:30 to 00:45:56 local time).** The timings then ran natively on the same laptop with nothing else running (AC power, power plan "Performance"), on both python.org builds of §4.12. The same 57 runs as the Linux quiet pass, plus `bench_manager.py` and `rr1_one_thread.py` of the synchronization deep dive (3 runs each on the default build): `bench_perf.py` and `bench_builtins.py` 3 times per build, `bench_passwords.py`, `probe_classes.py` and `probe_testing.py` 3 times on the default build, and the timed thread probes 3 times per build. Every run was its own process with `-I`, started from one folder holding the scripts. The runner set its own CPU affinity to logical CPUs 0 to 7 (mask `0xFF`), which each child process inherited, so each run had 8 logical CPUs like the M2 and the Linux pass; those are 4 cores with 2 hardware threads each, not 8 cores. `os.process_cpu_count()` still printed 12 under that affinity, because on Windows it is `os.cpu_count()` under another name and ignores the affinity (§4.13) ✅[^lab-affinity]. Before each run the runner waited until the Windows CPU use averaged over 2 seconds was below 15%; every run started below it (4.6% to 15.0% at the starts as printed with one decimal, 5.1% to 23.5% at the ends), and every run exited with 0 ✅[^quiet-win]. The scripts are the ones this deep dive and the synchronization deep dive print, with one Windows change in the four timing scripts that log the load average: `os.getloadavg()` exists only on Unix ✅[^os], so the Windows copies print `nan` instead, for example in `bench_perf.py`:

  ```diff
  -print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled(), "| loadavg at start:", os.getloadavg())
  +print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled(), "| loadavg at start:", (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3))
  ```

  The same replacement went into `bench_builtins.py`, `bench_passwords.py` and `bench_manager.py`, at the start and at the end of each. The runner, `quiet_native.ps1`, in PowerShell 7 (a `-Smoke` run with smaller counts tested it first):

  ```powershell
  # Wave B: native Windows timings of the Python best-practices lab, both CPython 3.15.2 builds (python.org NuGet packages).
  # Run it alone on a quiet machine, from a normal (not elevated) PowerShell 7:
  #   pwsh -NoProfile -File D:\Company\labs-windows\python\quiet_native.ps1            # the real pass (3 runs per build)
  #   pwsh -NoProfile -File D:\Company\labs-windows\python\quiet_native.ps1 -Smoke -WaitSeconds 0   # tiny counts, runner test
  # Each run is its own process, started with -I from the scripts' folder, with the runner's CPU affinity (logical CPUs 0-7,
  # inherited by the child, so each run sees 8 logical CPUs like the M2 and the Linux quiet pass). Before each run the
  # runner waits until the Windows CPU use (2 s average) is below -MaxCpu (15%), for at most -WaitSeconds (120 s); a run
  # that starts above it is marked BUSY in the log.
  # Outputs: out-quiet\<name>.out (out-smoke\ with -Smoke), the log loadlog.txt there, and the summaries sum_perf.txt,
  # sum_builtins.txt and sum_timed.txt. The scripts come from quiet\ (smoke\), built by make_quiet.py.
  param([switch]$Smoke, [int]$Runs = 3, [double]$MaxCpu = 15, [int]$WaitSeconds = 120)
  $ErrorActionPreference = 'Stop'
  $here = Split-Path -Parent $MyInvocation.MyCommand.Path
  $src = Join-Path $here ($Smoke ? 'smoke' : 'quiet')
  $out = Join-Path $here ($Smoke ? 'out-smoke' : 'out-quiet')
  New-Item -ItemType Directory -Force $out | Out-Null
  $log = Join-Path $out 'loadlog.txt'
  $py = @{
      default = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
      ft      = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
  }
  [Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity = [IntPtr]0xFF

  function Get-Cpu {
      (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
          Measure-Object -Average | ForEach-Object Average
  }
  function Wait-Quiet {
      $deadline = (Get-Date).AddSeconds($WaitSeconds)
      do { $c = Get-Cpu; if ($c -lt $MaxCpu) { return ('{0:N1}%' -f $c) } } while ((Get-Date) -lt $deadline)
      return ('{0:N1}% BUSY' -f $c)
  }
  function Invoke-Run([string]$label, [string]$build, [string]$script, [string]$name, [string[]]$extra = @()) {
      $before = Wait-Quiet
      $t0 = Get-Date
      Add-Content $log ('{0,-30} start {1} Windows CPU (2 s): {2}' -f $label, $t0.ToString('HH:mm:ss'), $before)
      Push-Location $src
      try {
          $p = Start-Process -FilePath $py[$build] -ArgumentList (@('-I', $script) + $extra) -NoNewWindow -Wait -PassThru `
              -RedirectStandardOutput "$out\$name.out" -RedirectStandardError "$out\$name.err"
      } finally { Pop-Location }
      $err = Get-Content "$out\$name.err" -Raw
      if ($err) { Add-Content "$out\$name.out" $err }
      Remove-Item "$out\$name.err"
      Add-Content "$out\$name.out" "exit=$($p.ExitCode)"
      Add-Content $log ('{0,-30} end   {1} Windows CPU (2 s): {2:N1}% | exit {3} | {4:N1} s' -f $label, (Get-Date).ToString('HH:mm:ss'), (Get-Cpu), $p.ExitCode, ((Get-Date) - $t0).TotalSeconds)
  }

  $start = Get-Date
  Add-Content $log ('== {0} pass {1} | affinity 0x{2:X} | power plan: {3}' -f ($Smoke ? 'smoke' : 'quiet'), $start.ToString('yyyy-MM-dd HH:mm:ss'),
      [int][Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity, ((powercfg /getactivescheme) -replace '^.*\(|\)$', ''))
  foreach ($b in 'default', 'ft') {
      Add-Content $log ("$b : " + (& $py[$b] -I -c "import os, sys; print(sys.version.splitlines()[0], '| GIL enabled:', sys._is_gil_enabled(), '| os.process_cpu_count():', os.process_cpu_count())"))
  }
  foreach ($stem in 'bench_perf', 'bench_builtins') {
      foreach ($r in 1..$Runs) { Invoke-Run "$stem run$r" default "$stem.py" "${stem}_run$r" }
      foreach ($r in 1..$Runs) { Invoke-Run "$stem ft_run$r" ft "$stem.py" "${stem}_ft_run$r" }
  }
  foreach ($stem in 'bench_passwords', 'probe_classes', 'probe_testing', 'bench_manager', 'rr1_one_thread') {
      foreach ($r in 1..$Runs) { Invoke-Run "$stem run$r" default "$stem.py" "${stem}_run$r" }
  }
  foreach ($stem in 'sync_threads', 'probe_rwlock_starve', 'rw_writer_pref', 'as6_nowake', 'sync_pipeline') {
      foreach ($r in 1..$Runs) { Invoke-Run "$stem run$r" default "$stem.py" "${stem}_run$r" }
      foreach ($r in 1..$Runs) { Invoke-Run "$stem ft_run$r" ft "$stem.py" "${stem}_ft_run$r" }
  }
  Add-Content $log ('== done {0} | {1:N0} s in all' -f (Get-Date).ToString('HH:mm:ss'), ((Get-Date) - $start).TotalSeconds)

  # Summaries: the summarizers read their inputs from their own folder, so they run from a copy in the output folder.
  if ($Runs -eq 3) {
      Copy-Item "$src\summarize_perf.py", "$src\summarize_timed.py" $out
      & $py.default -I "$out\summarize_perf.py" bench_perf > "$out\sum_perf.txt"
      & $py.default -I "$out\summarize_perf.py" bench_builtins > "$out\sum_builtins.txt"
      & $py.default -I "$out\summarize_timed.py" > "$out\sum_timed.txt"
  }
  Get-Content $log | Select-Object -Last 3
  ```

### 2.3 How to read the Applies column

Every catalog row has one Applies value (two only when both are needed). The catalogs link here instead of repeating this table.

| Applies | Meaning |
|---|---|
| `always` | The better form is at least as clear as the other: use it by default |
| `hot path` | Only in code that runs per element, per request or per frame, or that a profile points at |
| `large data` | Only above the size the row gives |
| `startup` | Only when start-up time matters (command-line tools, short-lived processes) |
| `untrusted input` | Where data comes from outside the program's trust boundary (users, files, the network) |
| `library code` | Code that other projects import: its public application programming interface (API) and its behaviour as a dependency |
| `min version` | Depends on the oldest Python the code must run on; the row names the version |
| `free-threaded` | Matters on the free-threaded build, or for code that must run on it |
| `no gain` | Measured or documented to make no useful difference: no reason to rewrite code for it |

## 3. How it works

### 3.1 Why built-ins, comprehensions and plain method calls are often fast in 3.15

1. **Specialization.** Since 3.11 the interpreter watches which types each instruction sees and replaces it with a form specialized for those types ✅[^pep659]. In the lab, after warm-up, `out.append(x)` ran as `CALL_LIST_APPEND`, a dedicated list-append instruction, while the same call through an alias, `append(x)`, ran as `CALL_BUILTIN_O`, on both builds ✅[^lab]. Both are specialized forms of `CALL`: `CALL_LIST_APPEND` appends to the list directly, while `CALL_BUILTIN_O`, the form for built-in C functions declared to take exactly one argument (`METH_O`), calls that function through its pointer ✅[^bytecodes]. That is why an old tip, binding the method to a local name, now loses (§4.6).
2. **Zero-cost exceptions.** Since 3.11 a `try` statement costs nothing when no exception is raised ✅[^whatsnew311]; raising and catching still costs, so the cheaper form depends on how often the exception fires ✅[^lab].
3. **Inlined comprehensions.** Since 3.12 list, dict and set comprehensions run inline instead of in a hidden function, which made a comprehension-only microbenchmark up to twice as fast ✅[^pep709].
4. **Compiled loops.** `sum()`, `min()` and `str.join()` are compiled built-ins, so their loop runs in C rather than as Python bytecode, while `heapq.nsmallest()` is a Python function in `heapq.py` ✅[^lab]. Compiled does not mean faster in every case: `sum()` beat a `for` loop about 6 times and `str.count` about 40 times, but on the default build a plain loop beat `max()` and `min()` over a list of integers, and on both builds an explicit loop beat `any()` and `all()` over a generator expression (§4.6) ✅[^lab]. The `heapq` documentation says that `nsmallest()` is best for small n and that `min()` is better when n is 1 ✅[^heapq].
5. **Accurate float sums.** Since 3.12 `sum()` of floats uses Neumaier summation, a compensated algorithm ✅[^whatsnew312].

### 3.2 What containers cost

- A list is an array: `x in l` is O(n), and `l.pop(k)` and `l.insert(k, x)` are O(n − k), so the front of the list is the most expensive place to change; a `set` or `dict` lookup is O(1) in the average case ✅[^time-complexity].
- `collections.deque` gives fast appends and pops at both ends, while a list pays O(n) memory movement for `pop(0)` and `insert(0, v)` ✅[^collections].
- `sorted()` calls a key function exactly once per element ✅[^sorting]; `functools.cmp_to_key` calls the comparison many times per element instead, which is why it was about 8 times slower in the lab ✅[^lab].

### 3.3 What objects cost in memory

- `__slots__` declares the fields and denies the per-instance `__dict__` and `__weakref__`, unless they are listed in `__slots__` or a parent class provides them; a subclass gets both back unless it also defines `__slots__` ✅[^datamodel]. Instances of one class can share their attribute keys (PEP 412, key-sharing dictionaries) ✅[^pep412].
- `sys.getsizeof()` counts only the memory directly attributed to the object, not what it refers to ✅[^sys]; `tracemalloc` takes snapshots that can be compared to find the source line that allocated the growth ✅[^tracemalloc].
- As a general rule, instances of atomic types such as `int`, `float` and `str` are not tracked by the cyclic garbage collector, while containers and user-defined objects are, and some types skip tracking for simple instances ✅[^gc]. In 3.15.2 `tuple([1, 2])` was untracked as soon as it was built, while every dict was tracked, even an empty one; a tuple of atomic values built in other ways, such as `tuple(range(3))`, stayed tracked until a collection untracked it; and the dict example the `gc` page still gives stopped holding in 3.14 (§6) ✅[^rerun]. On the free-threaded build `int`, `float`, `str` and plain `object()` instances reported 16 bytes more each (`sys.getsizeof(10**6)`: 44 against 28; `object()`: 32 against 16), while empty tuples, lists and dicts reported the same sizes on both builds, and class instances measured within 0.1 byte of each other per instance ✅[^lab].

### 3.4 Where the standard library protects you, and where it does not

| Area | Default protection | What remains your job |
|---|---|---|
| `tarfile` | Since 3.14 extraction uses the `'data'` filter by default ✅[^tarfile] | Pass `filter='data'` explicitly on older versions; PEP 706 added the filters ✅[^pep706] |
| XML (Expat) | Expat versions before 2.7.2 may be vulnerable to billion-laughs and quadratic-blowup attacks; check `pyexpat.EXPAT_VERSION` ✅[^xml] | Use a current Expat and keep its limits at their defaults |
| Integer parsing | Conversion between `int` and decimal strings is limited to 4,300 digits by default ✅[^stdtypes] | Cap input sizes before parsing |
| TLS | `ssl.create_default_context()` returns a client context that requires a certificate and checks the host name ✅[^ssl] | Never turn verification off |
| `pickle` | None: unpickling can run arbitrary code ✅[^pickle] | Never unpickle untrusted data |
| `ast.literal_eval` | It does not execute code, but a small input can exhaust memory or the C stack; its documentation advises against calling it on untrusted data ✅[^ast] | Parse untrusted data with a data-format parser and a size limit |
| Shell commands | `subprocess` starts no shell unless `shell=True` ✅[^subprocess] | Pass a list of arguments; where a POSIX (Portable Operating System Interface) shell is unavoidable, quote with `shlex.quote`, which is designed for Unix shells only and can let injection through on Windows and other shells ✅[^shlex] |

### 3.5 Which folder Python puts first on the import path

When Python starts, it adds a folder to the start of `sys.path`: the script's folder for `python script.py`, and the current folder for `-c` and `-m` ✅[^cmdline]. `-P` (or `PYTHONSAFEPATH`) stops that, and `-I` (isolated mode) does not add it either and also ignores `PYTHON*` variables and the user's site-packages ✅[^cmdline]. That one rule explains two practices: a file next to a script that is named like a standard module which is neither built in, frozen, nor already imported at start-up (`random.py` or `json.py`, but not `os.py`, `time.py` or `runpy.py`) hijacks the import (`security.md`) ✅[^rerun], and a package in a flat layout is importable from its own folder without being installed (`modules-packaging-and-projects.md`).

### 3.6 Which warnings are shown

`DeprecationWarning` is ignored by the default filters unless the code that triggered it is in `__main__` ✅[^warnings], a rule PEP 565 introduced ✅[^pep565]. `-W error` turns warnings into exceptions, and development mode (`-X dev`) shows `ResourceWarning` and other checks that are off by default ✅[^devmode]. So a library's deprecation warnings reach an application's users only when `stacklevel` attributes them to code in `__main__`; a test run shows them only when its runner or `-W` enables them, and `-W error` turns them into failures (§4.11).

## 4. Worked examples

Each part holds one probe script, the command that ran it, its verbatim output and what the output shows. Commands run in `/tmp/pylab`.

### 4.1 Idioms and style (`PY-I`)

`python3.15 -I probe_idioms.py`:

```python
"""Probes for python/best-practices/idioms-and-style.md (PY-I). Run: python3.15 -I probe_idioms.py"""
import collections, dis, io, itertools, operator, os, sys, tempfile, traceback

def head(tag): print(f"\n== {tag}")

print(sys.version)

head("PY-I1 zip truncates silently; strict=True raises")
names, scores = ["ana", "bo", "cy"], [90, 85]
print(list(zip(names, scores)))
try:
    list(zip(names, scores, strict=True))
except ValueError as e:
    print("ValueError:", e)
for i, name in enumerate(names, start=1):
    print(i, name, end="; ")
print()

head("PY-I2 unpacking")
first, *rest = [10, 20, 30, 40]
print(first, rest)
a, b = 1, 2; a, b = b, a; print(a, b)
try:
    x, y = (1, 2, 3)
except ValueError as e:
    print("ValueError:", e)

head("PY-I3 a comprehension used for side effects builds a list of None")
out = [print(n, end=" ") for n in range(3)]
print("->", out)
print(sum(n * n for n in range(10)), max((len(w), w) for w in names))

head("PY-I4 None by identity, emptiness by truthiness")
class AlwaysEqual:
    def __eq__(self, other): return True
obj = AlwaysEqual()
print("obj == None:", obj == None, "| obj is None:", obj is None)
def set_timeout(t=None):
    return "default" if not t else t
print("truthiness treats 0 as missing:", set_timeout(0), "| is None keeps 0:", (lambda t=None: "default" if t is None else t)(0))
print("1 == True:", 1 == True, "| 1 is True:", 1 is True)

head("PY-I5 isinstance and startswith with a tuple")
class UserId(str): pass
u = UserId("u-42")
print("type(u) == str:", type(u) == str, "| isinstance(u, str):", isinstance(u, str))
print("isinstance(True, int):", isinstance(True, int))
print("'report.csv'.endswith(('.csv', '.tsv')):", "report.csv".endswith((".csv", ".tsv")))
print("'abcdef'[:2] == 'abc' (wrong slice length):", "abcdef"[:2] == "abc", "| 'abcdef'.startswith('abc'):", "abcdef".startswith("abc"))

head("PY-I6 dict idioms")
words = "red blue red green blue red".split()
counts = collections.Counter(words)
print(counts.most_common(2))
groups = collections.defaultdict(list)
for w in words: groups[len(w)].append(w)
print(dict(groups))
print({"a": 1, "b": 2} | {"b": 3}, {"host": "x"}.get("port", 8080))

head("PY-I7 a check does not protect the later action (check-then-act)")
d = tempfile.mkdtemp()
p = os.path.join(d, "data.txt")
open(p, "w").close()
if os.path.exists(p):
    os.remove(p)                      # stands in for another process deleting the file
    try:
        open(p).close()
    except FileNotFoundError as e:
        print("LBYL still failed:", type(e).__name__)
try:
    with open(p) as f: pass
except FileNotFoundError:
    print("EAFP handles the same case in one place")
os.rmdir(d)

head("PY-I8 f-string conversions and the = specifier")
port = "80"
print(f"bad port {port!r}", "|", f"bad port {port}")
total, n = 17, 4
print(f"{total=}, {total / n=:.2f}")

head("PY-I9 key functions and stable multi-key sorts")
rows = [("bo", "ops", 31), ("ana", "dev", 31), ("cy", "dev", 25)]
print(sorted(rows, key=operator.itemgetter(2, 0)))
by_name = sorted(rows, key=operator.itemgetter(0))
print(sorted(by_name, key=operator.itemgetter(2), reverse=True))

head("PY-I10 any() and all() stop at the first decisive item")
calls = 0
def is_negative(x):
    global calls; calls += 1; return x < 0
data = [5, -1] + list(range(1_000_000))
print(any(is_negative(x) for x in data), "calls:", calls)
calls = 0
print(any([is_negative(x) for x in data]), "calls with a list:", calls)

head("PY-I11 itertools helpers")
print(list(itertools.pairwise([1, 4, 9, 16])))
print(list(itertools.batched("abcdefg", 3)))
try:
    list(itertools.batched("abcdefg", 3, strict=True))
except ValueError as e:
    print("ValueError:", e)
print(list(reversed(names)))

head("PY-I12 walrus in a loop-and-a-half")
buf = io.BytesIO(b"x" * 10)
chunks = []
while chunk := buf.read(4):
    chunks.append(len(chunk))
print(chunks)

head("PY-I13 shadowing a built-in breaks later calls")
ns = {}
try:
    exec("list = [3, 1, 2]\nprint(sorted(list))\nlist((1, 2))", ns)
except TypeError as e:
    print("TypeError:", e)

head("PY-I15 mixing tabs and spaces")
try:
    compile("if True:\n\tx = 1\n        y = 2\n", "<mixed>", "exec")
except TabError as e:
    print("TabError:", e)

head("PY-I16 a wildcard import replaces names silently")
ns = {}
exec("from os import *", ns)
print("open after 'from os import *' is os.open:", ns["open"] is os.open)

head("PY-I17 a lambda bound to a name keeps the name <lambda>")
ratio = lambda a, b: a / b
def ratio2(a, b): return a / b
print(ratio.__name__, ratio2.__name__)
try:
    ratio(1, 0)
except ZeroDivisionError:
    print([l.strip() for l in traceback.format_exc().splitlines() if "in <lambda>" in l][0].split(", ")[-1])

head("PY-I18 docstrings: what help() reads, and -OO removes them")
def area(r):
    """Return the area of a circle of radius r."""
    return 3.14159 * r * r
print(repr(area.__doc__), "| sys.flags.optimize:", sys.flags.optimize)

head("PY-I19 leading underscore and __all__")
ns_mod = {}
exec("import types, sys\n"
     "m = types.ModuleType('shapes')\n"
     "exec('def area(): pass\\ndef _helper(): pass\\nclass _Cache: pass', m.__dict__)\n"
     "sys.modules['shapes'] = m\n", ns_mod)
ns2 = {}
exec("from shapes import *", ns2)
print(sorted(k for k in ns2 if not k.startswith("__")))
class Base:
    def __init__(self): self.__token = "base"
print([k for k in vars(Base())])
```

```text
/private/tmp/pylab/probe_idioms.py:41: SyntaxWarning: "is" with 'int' literal. Did you mean "=="?
  print("1 == True:", 1 == True, "| 1 is True:", 1 is True)
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-I1 zip truncates silently; strict=True raises
[('ana', 90), ('bo', 85)]
ValueError: zip() argument 2 is shorter than argument 1
1 ana; 2 bo; 3 cy; 

== PY-I2 unpacking
10 [20, 30, 40]
2 1
ValueError: too many values to unpack (expected 2, got 3)

== PY-I3 a comprehension used for side effects builds a list of None
0 1 2 -> [None, None, None]
285 (3, 'ana')

== PY-I4 None by identity, emptiness by truthiness
obj == None: True | obj is None: False
truthiness treats 0 as missing: default | is None keeps 0: 0
1 == True: True | 1 is True: False

== PY-I5 isinstance and startswith with a tuple
type(u) == str: False | isinstance(u, str): True
isinstance(True, int): True
'report.csv'.endswith(('.csv', '.tsv')): True
'abcdef'[:2] == 'abc' (wrong slice length): False | 'abcdef'.startswith('abc'): True

== PY-I6 dict idioms
[('red', 3), ('blue', 2)]
{3: ['red', 'red', 'red'], 4: ['blue', 'blue'], 5: ['green']}
{'a': 1, 'b': 3} 8080

== PY-I7 a check does not protect the later action (check-then-act)
LBYL still failed: FileNotFoundError
EAFP handles the same case in one place

== PY-I8 f-string conversions and the = specifier
bad port '80' | bad port 80
total=17, total / n=4.25

== PY-I9 key functions and stable multi-key sorts
[('cy', 'dev', 25), ('ana', 'dev', 31), ('bo', 'ops', 31)]
[('ana', 'dev', 31), ('bo', 'ops', 31), ('cy', 'dev', 25)]

== PY-I10 any() and all() stop at the first decisive item
True calls: 2
True calls with a list: 1000002

== PY-I11 itertools helpers
[(1, 4), (4, 9), (9, 16)]
[('a', 'b', 'c'), ('d', 'e', 'f'), ('g',)]
ValueError: batched(): incomplete batch
['cy', 'bo', 'ana']

== PY-I12 walrus in a loop-and-a-half
[4, 4, 2]

== PY-I13 shadowing a built-in breaks later calls
[1, 2, 3]
TypeError: 'list' object is not callable

== PY-I15 mixing tabs and spaces
TabError: inconsistent use of tabs and spaces in indentation (<mixed>, line 3)

== PY-I16 a wildcard import replaces names silently
open after 'from os import *' is os.open: True

== PY-I17 a lambda bound to a name keeps the name <lambda>
<lambda> ratio2
in <lambda>

== PY-I18 docstrings: what help() reads, and -OO removes them
'Return the area of a circle of radius r.' | sys.flags.optimize: 0

== PY-I19 leading underscore and __all__
['area']
['_Base__token']
```

The `-OO` check, with the same `area` function, `python3.15 -I -OO probe_oo.py`:

```python
"""PY-I18: -OO strips docstrings. Run: run.sh python3.15 probe_oo.py _OO -OO   (that is, python3.15 -I -OO probe_oo.py)"""
import sys

def area(r):
    """Return the area of a circle of radius r."""
    return 3.14159 * r * r

print(repr(area.__doc__), "| sys.flags.optimize:", sys.flags.optimize)
```

```text
None | sys.flags.optimize: 2
```

What it shows ✅[^lab]:
- `zip` dropped the third name silently; `strict=True` raised `ValueError: zip() argument 2 is shorter than argument 1` (`PY-I1`).
- An object whose `__eq__` returns `True` compares equal to `None`; `is None` does not. The compiler itself warns about `1 is True` (`SyntaxWarning: "is" with 'int' literal`) (`PY-I4`).
- A mistyped slice length made a prefix test false; `startswith` cannot get the length wrong (`PY-I5`).
- `os.path.exists()` followed by `open()` still failed when the file disappeared in between (`PY-I7`).
- `any()` over a generator stopped after 2 calls; over a list it made 1,000,002 (`PY-I10`).
- Mixing a tab and spaces in one block raised `TabError` (`PY-I15`); `from os import *` replaced the built-in `open` with `os.open` (`PY-I16`); a lambda bound to a name reports `<lambda>` in tracebacks (`PY-I17`); `-OO` removed the docstring (`PY-I18`); `import *` skipped `_helper` and `_Cache` (`PY-I19`).
- `PY-I14` (PEP 8 naming) has no probe: a naming convention cannot be observed at run time, so that row rests on PEP 8 alone.

### 4.2 Functions and API design (`PY-F`)

`python3.15 -I probe_functions.py`:

```python
"""Probes for python/best-practices/functions-and-api-design.md (PY-F). Run: run.sh python3.15 probe_functions.py"""
import functools, inspect, os, pickle, sys, textwrap, warnings

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version)

head("PY-F1 keyword-only options")
def connect(host, *, timeout=10.0, verify=True):
    return (host, timeout, verify)
print(connect("db", timeout=2.5))
try:
    connect("db", 2.5, False)
except TypeError as e:
    print("TypeError:", e)

head("PY-F2 positional-only parameters")
def scale(value, /, factor=2):
    return value * factor
print(scale(3), scale(3, factor=10))
try:
    scale(value=3)
except TypeError as e:
    print("TypeError:", e)
def render(template, /, **fields):
    return template.format(**fields)
print(render("{template} by {name}", template="report", name="ana"))

head("PY-F3 a mutable default is shared; a sentinel tells 'not given' from None")
def add(item, bucket=[]):
    bucket.append(item); return bucket
print(add(1), add(2), add(3))
_MISSING = object()
def lookup(key, default=_MISSING):
    table = {"a": 1}
    if key in table: return table[key]
    if default is _MISSING: raise KeyError(key)
    return default
print(lookup("zz", None), end=" | ")
try:
    lookup("zz")
except KeyError as e:
    print("KeyError:", e)

head("PY-F4 an error code flows on; an exception stops")
s = "report.csv"
print(repr(s[s.find("#"):]), "<- find() returned -1 and the slice kept the last character")
try:
    s.index("#")
except ValueError as e:
    print("ValueError:", e)

head("PY-F5 a function that sorts its argument in place changes the caller's list")
def top2_inplace(scores): scores.sort(reverse=True); return scores[:2]
def top2(scores): return sorted(scores, reverse=True)[:2]
mine = [3, 9, 1, 7]
print(top2(mine), mine)
print(top2_inplace(mine), mine)

head("PY-F6 a generator is consumed once")
evens = (x for x in range(7) if x % 2 == 0)
print(sum(evens), sum(evens))

head("PY-F7 closures bind late")
print([f() for f in [lambda: i for i in range(3)]])
print([f() for f in [lambda i=i: i for i in range(3)]])
print([f() for f in [functools.partial(pow, i, 2) for i in range(3)]])

head("PY-F8 lambdas cannot be pickled; partial of a module-level function can")
try:
    pickle.dumps(lambda x: x * 2)
except Exception as e:
    print(type(e).__name__ + ":", str(e)[:90])
print(len(pickle.dumps(functools.partial(pow, exp=2))), "bytes for partial(pow, exp=2)")

head("PY-F9 decorators without and with functools.wraps")
def plain(fn):
    def wrapper(*args, **kwargs): return fn(*args, **kwargs)
    return wrapper
def kept(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs): return fn(*args, **kwargs)
    return wrapper
def resize(width, height=100):
    """Resize the canvas."""
for deco in (plain, kept):
    w = deco(resize)
    print(deco.__name__, "->", w.__name__, inspect.signature(w), repr(w.__doc__))

head("PY-F10 DeprecationWarning is shown for __main__ code only, by default")
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "legacy_api.py"), "w") as f:
    f.write(textwrap.dedent('''\
        import warnings
        @warnings.deprecated("old_total() is deprecated; use total()")
        def old_total(xs): return sum(xs)
        def older_total(xs):
            warnings.warn("older_total() is deprecated", DeprecationWarning, stacklevel=2)
            return sum(xs)
    '''))
with open(os.path.join(here, "consumer.py"), "w") as f:
    f.write("import legacy_api\ndef run(): return legacy_api.old_total([1, 2]) + legacy_api.older_total([3])\n")
sys.path.insert(0, here)
import legacy_api, consumer
print("call from __main__:", flush=True)
legacy_api.old_total([1]); legacy_api.older_total([1])
sys.stderr.flush()
print("call from module consumer:", consumer.run(), flush=True)
print("__deprecated__ attribute:", legacy_api.old_total.__deprecated__)

head("PY-F11 singledispatch instead of an isinstance chain")
@functools.singledispatch
def describe(x): return f"object {x!r}"
@describe.register
def _(x: int): return f"int {x}"
@describe.register
def _(x: list): return f"list of {len(x)}"
class Celsius(float): pass
@describe.register
def _(x: Celsius): return f"{float(x)} °C"
print(describe(3), "|", describe([1, 2]), "|", describe(Celsius(21.5)), "|", describe("x"))
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-F1 keyword-only options
('db', 2.5, True)
TypeError: connect() takes 1 positional argument but 3 were given

== PY-F2 positional-only parameters
6 30
TypeError: scale() got some positional-only arguments passed as keyword arguments: 'value'
report by ana

== PY-F3 a mutable default is shared; a sentinel tells 'not given' from None
[1, 2, 3] [1, 2, 3] [1, 2, 3]
None | KeyError: 'zz'

== PY-F4 an error code flows on; an exception stops
'v' <- find() returned -1 and the slice kept the last character
ValueError: substring not found

== PY-F5 a function that sorts its argument in place changes the caller's list
[9, 7] [3, 9, 1, 7]
[9, 7] [9, 7, 3, 1]

== PY-F6 a generator is consumed once
12 0

== PY-F7 closures bind late
[2, 2, 2]
[0, 1, 2]
[0, 1, 4]

== PY-F8 lambdas cannot be pickled; partial of a module-level function can
PicklingError: Can't pickle <function <lambda> at 0x105ea9f30>: it's not found as __main__.<lambda>
78 bytes for partial(pow, exp=2)

== PY-F9 decorators without and with functools.wraps
plain -> wrapper (*args, **kwargs) None
kept -> resize (width, height=100) 'Resize the canvas.'

== PY-F10 DeprecationWarning is shown for __main__ code only, by default
call from __main__:
/private/tmp/pylab/probe_functions.py:105: DeprecationWarning: old_total() is deprecated; use total()
  legacy_api.old_total([1]); legacy_api.older_total([1])
/private/tmp/pylab/probe_functions.py:105: DeprecationWarning: older_total() is deprecated
  legacy_api.old_total([1]); legacy_api.older_total([1])
call from module consumer: 6
__deprecated__ attribute: old_total() is deprecated; use total()

== PY-F11 singledispatch instead of an isinstance chain
int 3 | list of 2 | 21.5 °C | object 'x'
```

What it shows ✅[^lab]:
- Positional options were rejected after `*`; a positional-only `value` left the name free for `**fields` (`PY-F1`, `PY-F2`).
- One default list collected all three calls; the sentinel told "passed `None`" from "passed nothing" (`PY-F3`).
- `str.find` returned −1 and the slice silently kept the last character; `str.index` raised (`PY-F4`).
- `top2_inplace` reordered the caller's list (`PY-F5`); a generator summed to 12, then to 0 (`PY-F6`).
- Loop lambdas all returned 2 until bound with a default argument or `partial` (`PY-F7`); a lambda could not be pickled (`PY-F8`).
- Without `wraps`, the decorated function lost its name, signature and docstring (`PY-F9`).
- Both deprecation warnings appeared for the calls made from `__main__`; the same functions called from the module `consumer` printed nothing (`PY-F10`).

### 4.3 Classes and data modeling (`PY-C`)

`python3.15 -I probe_classes.py`, run three times for the `total_ordering` timings (the output below is the third run):

```python
"""Probes for python/best-practices/classes-and-data-modeling.md (PY-C). Run: run.sh python3.15 probe_classes.py"""
import abc, copy, dataclasses, enum, functools, gc, statistics, sys, timeit
from typing import NamedTuple

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version)

head("PY-C1 a dataclass writes __init__, __repr__ and __eq__")
class PlainPoint:
    def __init__(self, x, y): self.x, self.y = x, y
@dataclasses.dataclass
class Point:
    x: float
    y: float
print(repr(PlainPoint(1, 2))[:28] + "...", "| equal:", PlainPoint(1, 2) == PlainPoint(1, 2))
print(Point(1, 2), "| equal:", Point(1, 2) == Point(1, 2))

head("PY-C2 frozen value objects, slots, replace")
@dataclasses.dataclass(frozen=True, slots=True)
class Money:
    amount: int
    currency: str = "EUR"
m = Money(500)
try:
    m.amount = 1
except dataclasses.FrozenInstanceError as e:
    print("FrozenInstanceError:", e)
print(hash(m) == hash(Money(500)), dataclasses.replace(m, amount=700), copy.replace(m, currency="USD"))
print("has __dict__:", hasattr(m, "__dict__"), "| __slots__:", Money.__slots__)

head("PY-C3 mutable defaults")
class Team:
    members = []
    def add(self, name): self.members.append(name)
t1, t2 = Team(), Team()
t1.add("ana")
print("t2.members:", t2.members)
try:
    @dataclasses.dataclass
    class Bad:
        tags: list = []
except ValueError as e:
    print("ValueError:", e)
@dataclasses.dataclass
class Good:
    tags: list = dataclasses.field(default_factory=list)
g1, g2 = Good(), Good(); g1.tags.append("x"); print("g2.tags:", g2.tags)

head("PY-C4 hash and equality")
@dataclasses.dataclass
class Tag:
    name: str
try:
    {Tag("a")}
except TypeError as e:
    print("TypeError:", e)
class Key:
    def __init__(self, v): self.v = v
    def __eq__(self, o): return isinstance(o, Key) and self.v == o.v
    def __hash__(self): return hash(self.v)
k = Key(1); s = {k}; k.v = 2
print("mutated key still found:", k in s, "| equal object found:", Key(1) in s, "| set size:", len(s))

head("PY-C5 a property keeps call sites unchanged")
class Thermostat:
    def __init__(self, celsius): self.celsius = celsius
class CheckedThermostat:
    def __init__(self, celsius): self.celsius = celsius
    @property
    def celsius(self): return self._celsius
    @celsius.setter
    def celsius(self, v):
        if not -50 <= v <= 60: raise ValueError(f"celsius out of range: {v!r}")
        self._celsius = v
for cls in (Thermostat, CheckedThermostat):
    t = cls(20); t.celsius = 22; print(cls.__name__, t.celsius, end=" | ")
try:
    CheckedThermostat(20).celsius = 99
except ValueError as e:
    print("ValueError:", e)

head("PY-C6 classmethod constructors build the subclass")
class Temperature:
    def __init__(self, celsius): self.celsius = celsius
    @classmethod
    def from_fahrenheit(cls, f): return cls((f - 32) * 5 / 9)
class RoomTemperature(Temperature): pass
r = RoomTemperature.from_fahrenheit(212)
print(type(r).__name__, r.celsius)

head("PY-C8 enums reject unknown values")
class Status(enum.StrEnum):
    ACTIVE = enum.auto()
    SUSPENDED = enum.auto()
print(list(Status), Status("active") is Status.ACTIVE, Status.ACTIVE == "active")
try:
    Status("activ")
except ValueError as e:
    print("ValueError:", e)
try:
    @enum.unique
    class Level(enum.Enum):
        LOW = 1
        MINOR = 1
except ValueError as e:
    print("ValueError:", e)

head("PY-C9 __init_subclass__ registers subclasses without a metaclass")
class Plugin:
    registry = {}
    def __init_subclass__(cls, /, name, **kwargs):
        super().__init_subclass__(**kwargs)
        Plugin.registry[name] = cls
class CsvExport(Plugin, name="csv"): pass
class JsonExport(Plugin, name="json"): pass
print({k: v.__name__ for k, v in Plugin.registry.items()}, "| type(Plugin):", type(Plugin).__name__)

head("PY-C10 an ABC refuses incomplete subclasses")
class Storage(abc.ABC):
    @abc.abstractmethod
    def save(self, key, data): ...
    @abc.abstractmethod
    def load(self, key): ...
class HalfStorage(Storage):
    def save(self, key, data): pass
try:
    HalfStorage()
except TypeError as e:
    print("TypeError:", e)

head("PY-C11 NotImplemented lets the other operand answer")
class Meters:
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, Meters): return NotImplemented
        return Meters(self.v + o.v)
class StrictMeters(Meters):
    pass
class Feet:
    def __init__(self, v): self.v = v
    def __radd__(self, o):
        if isinstance(o, Meters): return Meters(o.v + self.v * 0.3048)
        return NotImplemented
print("Meters(1) + Feet(10) ->", round((Meters(1) + Feet(10)).v, 3))
class RaisingMeters:
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, RaisingMeters): raise TypeError("only RaisingMeters")
        return RaisingMeters(self.v + o.v)
try:
    RaisingMeters(1) + Feet(10)
except TypeError as e:
    print("raising instead: TypeError:", e)
try:
    Meters(1) + 5
except TypeError as e:
    print("Meters(1) + 5: TypeError:", e)

head("PY-C12 total_ordering costs time on the derived operators")
@functools.total_ordering
class VersionTO:
    __slots__ = ("n",)
    def __init__(self, n): self.n = n
    def __eq__(self, o): return self.n == o.n
    def __lt__(self, o): return self.n < o.n
class VersionFull:
    __slots__ = ("n",)
    def __init__(self, n): self.n = n
    def __eq__(self, o): return self.n == o.n
    def __lt__(self, o): return self.n < o.n
    def __gt__(self, o): return self.n > o.n
    def __le__(self, o): return self.n <= o.n
    def __ge__(self, o): return self.n >= o.n
@dataclasses.dataclass(order=True, slots=True)
class VersionDC:
    n: int
pairs = {"total_ordering": (VersionTO(1), VersionTO(2)), "all five written": (VersionFull(1), VersionFull(2)), "dataclass(order=True)": (VersionDC(1), VersionDC(2))}
res = {(k, op): [] for k in pairs for op in (">=", "<")}
for _ in range(7):
    for k, (a, b) in pairs.items():
        for op in (">=", "<"):
            res[(k, op)].append(min(timeit.repeat(f"a {op} b", globals={"a": a, "b": b}, number=200_000, repeat=3)))
for op in (">=", "<"):
    base = statistics.median(res[("all five written", op)])
    for k in pairs:
        v = res[(k, op)]
        print(f"{k:24s} a {op:2s} b: median {statistics.median(v) / 200_000 * 1e9:6.1f} ns, ratio {statistics.median(v) / base:.2f}")

head("PY-C13 __del__ timing is not a cleanup contract; with is")
class Handle:
    def __init__(self, name): self.name = name; self.peer = None
    def close(self): print(f"  close {self.name}")
    def __enter__(self): return self
    def __exit__(self, *exc): self.close(); return False
    def __del__(self): print(f"  __del__ {self.name}")
with Handle("A") as h:
    print("  inside with")
print("after with")
a, b = Handle("B1"), Handle("B2"); a.peer, b.peer = b, a
del a, b
print("after del of a reference cycle (nothing printed yet)")
print("gc.collect() found", gc.collect(), "unreachable objects")

head("PY-C14 a NamedTuple is still a tuple")
class PointNT(NamedTuple):
    x: int
    y: int
@dataclasses.dataclass(frozen=True)
class PointDC:
    x: int
    y: int
p = PointNT(1, 2)
x, y = p
print("PointNT(1, 2) == (1, 2):", p == (1, 2), "| PointDC(1, 2) == (1, 2):", PointDC(1, 2) == (1, 2), "| p[0]:", p[0], "| len:", len(p))
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-C1 a dataclass writes __init__, __repr__ and __eq__
<__main__.PlainPoint object ... | equal: False
Point(x=1, y=2) | equal: True

== PY-C2 frozen value objects, slots, replace
FrozenInstanceError: cannot assign to field 'amount'
True Money(amount=700, currency='EUR') Money(amount=500, currency='USD')
has __dict__: False | __slots__: ('amount', 'currency')

== PY-C3 mutable defaults
t2.members: ['ana']
ValueError: mutable default <class 'list'> for field tags is not allowed: use default_factory
g2.tags: []

== PY-C4 hash and equality
TypeError: cannot use 'Tag' as a set element (unhashable type: 'Tag')
mutated key still found: False | equal object found: False | set size: 1

== PY-C5 a property keeps call sites unchanged
Thermostat 22 | CheckedThermostat 22 | ValueError: celsius out of range: 99

== PY-C6 classmethod constructors build the subclass
RoomTemperature 100.0

== PY-C8 enums reject unknown values
[<Status.ACTIVE: 'active'>, <Status.SUSPENDED: 'suspended'>] True True
ValueError: 'activ' is not a valid Status
ValueError: duplicate values found in <enum 'Level'>: MINOR -> LOW

== PY-C9 __init_subclass__ registers subclasses without a metaclass
{'csv': 'CsvExport', 'json': 'JsonExport'} | type(Plugin): type

== PY-C10 an ABC refuses incomplete subclasses
TypeError: Can't instantiate abstract class HalfStorage without an implementation for abstract method 'load'

== PY-C11 NotImplemented lets the other operand answer
Meters(1) + Feet(10) -> 4.048
raising instead: TypeError: only RaisingMeters
Meters(1) + 5: TypeError: unsupported operand type(s) for +: 'Meters' and 'int'

== PY-C12 total_ordering costs time on the derived operators
total_ordering           a >= b: median   74.6 ns, ratio 1.62
all five written         a >= b: median   46.0 ns, ratio 1.00
dataclass(order=True)    a >= b: median   96.6 ns, ratio 2.10
total_ordering           a <  b: median   44.9 ns, ratio 0.98
all five written         a <  b: median   45.9 ns, ratio 1.00
dataclass(order=True)    a <  b: median   84.8 ns, ratio 1.85

== PY-C13 __del__ timing is not a cleanup contract; with is
  inside with
  close A
after with
after del of a reference cycle (nothing printed yet)
  __del__ B1
  __del__ B2
gc.collect() found 29 unreachable objects

== PY-C14 a NamedTuple is still a tuple
PointNT(1, 2) == (1, 2): True | PointDC(1, 2) == (1, 2): False | p[0]: 1 | len: 2
  __del__ A
```

What `frozen=True` guarantees, `python3.15 -I probe_frozen.py`:

```python
"""PY-C2 and PY-C4: frozen=True stops rebinding a field, not changes inside a mutable field value; a hash needs hashable
field values; an object hashed by identity stays a valid key when it changes.
Run: run.sh python3.15 probe_frozen.py"""
import dataclasses, sys
print(sys.version.split()[0])

@dataclasses.dataclass(frozen=True)
class Box:
    items: list

b = Box([])
try:
    b.items = [1]
except dataclasses.FrozenInstanceError as e:
    print("rebinding a field:", type(e).__name__, e)
b.items.append(1)
print("appending to the list inside the frozen object worked:", b)
try:
    hash(b)
except TypeError as e:
    print("hash(Box([1])):", type(e).__name__, e)

@dataclasses.dataclass(frozen=True)
class Tag:
    names: tuple
print("a frozen dataclass with a tuple field is hashable:", isinstance(hash(Tag(("a", "b"))), int))

class Session:                       # no __eq__: equality and hash are by identity
    def __init__(self): self.hits = 0
s = Session(); cache = {s: "kept"}; s.hits += 1
print("an object hashed by identity is still found after it changed:", cache[s])
```

```text
3.15.2
rebinding a field: FrozenInstanceError cannot assign to field 'items'
appending to the list inside the frozen object worked: Box(items=[1])
hash(Box([1])): TypeError unhashable type: 'list'
a frozen dataclass with a tuple field is hashable: True
an object hashed by identity is still found after it changed: kept
```

Whether an `__add__` that raises blocks the other operand's `__radd__`, `python3.15 -I probe_radd.py`, added in the review re-run of 2026-12-02 (same output on the host and in the container) ✅[^rerun]. The `PY-C11` lines of `probe_classes.py` cannot show it: their `Feet.__radd__` returns `NotImplemented` for any left operand that is not a `Meters`, so `RaisingMeters(1) + Feet(10)` would fail even if `RaisingMeters.__add__` returned `NotImplemented`.

```python
"""PY-C11: an __add__ that raises stops Python before it tries the other operand's __radd__; NotImplemented lets __radd__ answer.
Run: python3.15 -I probe_radd.py"""
import sys
print(sys.version.split()[0])

class FeetAny:                        # adds itself to any left operand that has a value v in metres
    def __init__(self, v): self.v = v
    def __radd__(self, o):
        return type(o)(o.v + self.v * 0.3048) if hasattr(o, "v") else NotImplemented

class PoliteMeters:                   # returns NotImplemented for operands it does not know
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, PoliteMeters): return NotImplemented
        return PoliteMeters(self.v + o.v)

class RaisingMeters:                  # raises instead
    def __init__(self, v): self.v = v
    def __add__(self, o):
        if not isinstance(o, RaisingMeters): raise TypeError("only RaisingMeters")
        return RaisingMeters(self.v + o.v)

for cls in (PoliteMeters, RaisingMeters):
    try:
        print(f"{cls.__name__}(1) + FeetAny(10) ->", round((cls(1) + FeetAny(10)).v, 3))
    except TypeError as e:
        print(f"{cls.__name__}(1) + FeetAny(10) -> TypeError: {e}")
```

```text
3.15.2
PoliteMeters(1) + FeetAny(10) -> 4.048
RaisingMeters(1) + FeetAny(10) -> TypeError: only RaisingMeters
```

The timing lines of all three runs of `probe_classes.py`, of `probe_testing.py` (§4.11) and of the password-hash benchmark (§4.8), printed by `python3.15 -I summarize_timed.py`, then the load averages logged before and after each of those runs:

```python
"""Print, verbatim, the timing lines of the probes that were run three times (outputs *_run1.out to *_run3.out).
Run: python3.15 -I summarize_timed.py"""
import os
here = os.path.dirname(os.path.abspath(__file__))
plan = (("bench_passwords", ("ms per call", "times the sha256 median", "load average")),
        ("probe_classes", ("median",)),
        ("probe_testing", ("ns per disabled call", "log calls took")))
for probe, markers in plan:
    for r in (1, 2, 3):
        name = f"{probe}_run{r}.out"
        print(f"== {name}")
        for line in open(os.path.join(here, name), encoding="utf-8"):
            if any(m in line for m in markers):
                print(line.rstrip())
```

```text
== bench_passwords_run1.out
3.15.2 | load average at start: 4.27 4.10 4.73
sha256(salt + password)                  min    0.00034 ms | median    0.00036 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min   63.87287 ms | median   66.78871 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  274.20258 ms | median  288.61446 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 183,603 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 793,406 times the sha256 median
load average at end: 4.08 4.07 4.71
== bench_passwords_run2.out
3.15.2 | load average at start: 4.08 4.07 4.71
sha256(salt + password)                  min    0.00035 ms | median    0.00038 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min   62.77263 ms | median   70.21104 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  270.99892 ms | median  383.20146 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 185,356 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 1,011,644 times the sha256 median
load average at end: 4.64 4.18 4.75
== bench_passwords_run3.out
3.15.2 | load average at start: 4.64 4.18 4.75
sha256(salt + password)                  min    0.00034 ms | median    0.00039 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min   63.19729 ms | median   67.89529 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  273.87788 ms | median  300.53975 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 175,811 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 778,232 times the sha256 median
load average at end: 4.64 4.18 4.75
== probe_classes_run1.out
total_ordering           a >= b: median   80.5 ns, ratio 1.66
all five written         a >= b: median   48.4 ns, ratio 1.00
dataclass(order=True)    a >= b: median   92.1 ns, ratio 1.90
total_ordering           a <  b: median   46.2 ns, ratio 0.95
all five written         a <  b: median   48.6 ns, ratio 1.00
dataclass(order=True)    a <  b: median   88.4 ns, ratio 1.82
== probe_classes_run2.out
total_ordering           a >= b: median   78.1 ns, ratio 1.69
all five written         a >= b: median   46.1 ns, ratio 1.00
dataclass(order=True)    a >= b: median   85.1 ns, ratio 1.85
total_ordering           a <  b: median   45.8 ns, ratio 1.00
all five written         a <  b: median   45.8 ns, ratio 1.00
dataclass(order=True)    a <  b: median   86.6 ns, ratio 1.89
== probe_classes_run3.out
total_ordering           a >= b: median   74.6 ns, ratio 1.62
all five written         a >= b: median   46.0 ns, ratio 1.00
dataclass(order=True)    a >= b: median   96.6 ns, ratio 2.10
total_ordering           a <  b: median   44.9 ns, ratio 0.98
all five written         a <  b: median   45.9 ns, ratio 1.00
dataclass(order=True)    a <  b: median   84.8 ns, ratio 1.85
== probe_testing_run1.out
f-string        283 ns per disabled call, __str__ called 300000 times
%-arguments      99 ns per disabled call, __str__ called 0 times
direct  100 log calls took   606.8 ms in the caller
queued  100 log calls took     1.5 ms in the caller
== probe_testing_run2.out
f-string        259 ns per disabled call, __str__ called 300000 times
%-arguments      97 ns per disabled call, __str__ called 0 times
direct  100 log calls took   611.1 ms in the caller
queued  100 log calls took     0.8 ms in the caller
== probe_testing_run3.out
f-string        274 ns per disabled call, __str__ called 300000 times
%-arguments     107 ns per disabled call, __str__ called 0 times
direct  100 log calls took   605.8 ms in the caller
queued  100 log calls took     1.0 ms in the caller
```

```text
bench_passwords.py _run1 start 08:32:19 load averages: 4.27 4.10 4.73
bench_passwords.py _run1 end   08:32:22 load averages: 4.08 4.07 4.71
bench_passwords.py _run2 start 08:32:22 load averages: 4.08 4.07 4.71
bench_passwords.py _run2 end   08:32:25 load averages: 4.64 4.18 4.75
bench_passwords.py _run3 start 08:32:25 load averages: 4.64 4.18 4.75
bench_passwords.py _run3 end   08:32:29 load averages: 4.64 4.18 4.75
probe_classes.py _run1 start 08:32:29 load averages: 4.64 4.18 4.75
probe_classes.py _run1 end   08:32:31 load averages: 4.59 4.18 4.74
probe_classes.py _run2 start 08:32:31 load averages: 4.59 4.18 4.74
probe_classes.py _run2 end   08:32:34 load averages: 4.59 4.18 4.74
probe_classes.py _run3 start 08:32:34 load averages: 4.59 4.18 4.74
probe_classes.py _run3 end   08:32:36 load averages: 4.54 4.17 4.74
probe_testing.py _run1 start 08:32:36 load averages: 4.54 4.17 4.74
probe_testing.py _run1 end   08:32:39 load averages: 4.54 4.17 4.74
probe_testing.py _run2 start 08:32:39 load averages: 4.54 4.17 4.74
probe_testing.py _run2 end   08:32:41 load averages: 4.34 4.14 4.72
probe_testing.py _run3 start 08:32:41 load averages: 4.34 4.14 4.72
probe_testing.py _run3 end   08:32:44 load averages: 4.34 4.14 4.72
```

The same three probes on x86-64, in the quiet pass of §2.2: CPython 3.15.2 default build (`python3 -I`) in the `python:3.15.2-slim` linux/amd64 container, pinned to 8 CPUs, three runs each, printed by the same `summarize_timed.py` ✅[^quiet-x86]:

```text
== bench_passwords_run1.out
3.15.2 | load average at start: 0.59 0.44 0.19
sha256(salt + password)                  min    0.00077 ms | median    0.00081 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min  285.70545 ms | median  293.61340 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  339.22919 ms | median  347.64579 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 361,186 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 427,653 times the sha256 median
load average at end: 0.63 0.45 0.20
== bench_passwords_run2.out
3.15.2 | load average at start: 0.58 0.44 0.19
sha256(salt + password)                  min    0.00076 ms | median    0.00080 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min  293.07527 ms | median  306.03957 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  349.03227 ms | median  374.37135 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 382,145 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 467,470 times the sha256 median
load average at end: 0.61 0.45 0.20
== bench_passwords_run3.out
3.15.2 | load average at start: 0.56 0.44 0.20
sha256(salt + password)                  min    0.00074 ms | median    0.00076 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min  290.96600 ms | median  298.96635 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  345.14875 ms | median  350.11776 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 392,391 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 459,526 times the sha256 median
load average at end: 0.60 0.45 0.20
== probe_classes_run1.out
total_ordering           a >= b: median  149.5 ns, ratio 1.64
all five written         a >= b: median   91.2 ns, ratio 1.00
dataclass(order=True)    a >= b: median  182.3 ns, ratio 2.00
total_ordering           a <  b: median   88.4 ns, ratio 1.04
all five written         a <  b: median   85.2 ns, ratio 1.00
dataclass(order=True)    a <  b: median  182.5 ns, ratio 2.14
== probe_classes_run2.out
total_ordering           a >= b: median  140.0 ns, ratio 1.64
all five written         a >= b: median   85.6 ns, ratio 1.00
dataclass(order=True)    a >= b: median  177.8 ns, ratio 2.08
total_ordering           a <  b: median   87.2 ns, ratio 0.99
all five written         a <  b: median   88.4 ns, ratio 1.00
dataclass(order=True)    a <  b: median  180.1 ns, ratio 2.04
== probe_classes_run3.out
total_ordering           a >= b: median  134.5 ns, ratio 1.54
all five written         a >= b: median   87.1 ns, ratio 1.00
dataclass(order=True)    a >= b: median  181.8 ns, ratio 2.09
total_ordering           a <  b: median   87.5 ns, ratio 1.00
all five written         a <  b: median   87.5 ns, ratio 1.00
dataclass(order=True)    a <  b: median  178.6 ns, ratio 2.04
== probe_testing_run1.out
f-string        573 ns per disabled call, __str__ called 300000 times
%-arguments     188 ns per disabled call, __str__ called 0 times
direct  100 log calls took   521.8 ms in the caller
queued  100 log calls took     1.7 ms in the caller
== probe_testing_run2.out
f-string        557 ns per disabled call, __str__ called 300000 times
%-arguments     178 ns per disabled call, __str__ called 0 times
direct  100 log calls took   519.8 ms in the caller
queued  100 log calls took     1.7 ms in the caller
== probe_testing_run3.out
f-string        576 ns per disabled call, __str__ called 300000 times
%-arguments     184 ns per disabled call, __str__ called 0 times
direct  100 log calls took   519.6 ms in the caller
queued  100 log calls took     1.8 ms in the caller
```

The virtual machine's load averages and the Windows CPU use, logged before and after each of those runs:

```text
bench_passwords run1 start 18:13:13 WSL VM load averages: 0.64 0.45 0.19 | Windows CPU (2 s): 9.7%
bench_passwords run1 end   18:13:21 WSL VM load averages: 0.63 0.45 0.20 | Windows CPU (2 s): 15.6%
bench_passwords run2 start 18:13:23 WSL VM load averages: 0.63 0.45 0.20 | Windows CPU (2 s): 15.0%
bench_passwords run2 end   18:13:31 WSL VM load averages: 0.61 0.45 0.20 | Windows CPU (2 s): 6.4%
bench_passwords run3 start 18:13:34 WSL VM load averages: 0.61 0.45 0.20 | Windows CPU (2 s): 5.8%
bench_passwords run3 end   18:13:41 WSL VM load averages: 0.60 0.45 0.20 | Windows CPU (2 s): 9.1%
probe_classes run1 start 18:13:44 WSL VM load averages: 0.60 0.45 0.20 | Windows CPU (2 s): 6.5%
probe_classes run1 end   18:13:50 WSL VM load averages: 0.58 0.45 0.20 | Windows CPU (2 s): 8.1%
probe_classes run2 start 18:13:52 WSL VM load averages: 0.58 0.45 0.20 | Windows CPU (2 s): 7.6%
probe_classes run2 end   18:13:58 WSL VM load averages: 0.62 0.46 0.21 | Windows CPU (2 s): 10.6%
probe_classes run3 start 18:14:00 WSL VM load averages: 0.57 0.46 0.21 | Windows CPU (2 s): 10.6%
probe_classes run3 end   18:14:06 WSL VM load averages: 0.60 0.46 0.21 | Windows CPU (2 s): 8.7%
probe_testing run1 start 18:14:09 WSL VM load averages: 0.60 0.46 0.21 | Windows CPU (2 s): 9.7%
probe_testing run1 end   18:14:14 WSL VM load averages: 0.67 0.48 0.22 | Windows CPU (2 s): 11.2%
probe_testing run2 start 18:14:16 WSL VM load averages: 0.67 0.48 0.22 | Windows CPU (2 s): 10.9%
probe_testing run2 end   18:14:22 WSL VM load averages: 0.78 0.51 0.23 | Windows CPU (2 s): 6.6%
probe_testing run3 start 18:14:24 WSL VM load averages: 0.78 0.51 0.23 | Windows CPU (2 s): 12.0%
probe_testing run3 end   18:14:30 WSL VM load averages: 0.66 0.49 0.23 | Windows CPU (2 s): 6.4%
```

On x86-64 ✅[^quiet-x86]: one salted SHA-256 took a median 0.76–0.81 µs, PBKDF2 with 600,000 iterations 293.6–306.0 ms and scrypt with N = 2^17 347.6–374.4 ms, 361,186–392,391 and 427,653–467,470 times the plain hash. PBKDF2 took 4.2 to 4.6 times as long as on the M2 (66.8–70.2 ms), while scrypt's range overlapped the M2's (288.6–383.2 ms); this CPU's `/proc/cpuinfo` flags list `aes`, `avx2` and `sse4_2` but no `sha_ni`. `>=` through `total_ordering` took 1.54–1.64 times as long as a written method, `dataclass(order=True)` 2.00–2.09 times for `>=` and 2.04–2.14 for `<`, and the `<` control showed no stable difference (0.99–1.04). A disabled `logger.debug(f"…")` took 557–576 ns per call against 178–188 ns with `%s` arguments, and the queue cut 100 calls to the 5 ms handler from 519.6–521.8 ms to 1.7–1.8 ms in the caller. Every direction matched the M2.

The same three probes natively on Windows, in the native quiet pass of §2.2 (python.org default build, `python -I`, three runs each), printed by the same `summarize_timed.py`; `nan` is the Windows copies' placeholder for the load average ✅[^quiet-win]:

```text
== bench_passwords_run1.out
3.15.2 | load average at start: nan nan nan
sha256(salt + password)                  min    0.00085 ms | median    0.00090 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min  280.18950 ms | median  295.05830 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  500.79700 ms | median  523.98130 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 327,132 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 580,940 times the sha256 median
load average at end: nan nan nan
== bench_passwords_run2.out
3.15.2 | load average at start: nan nan nan
sha256(salt + password)                  min    0.00080 ms | median    0.00087 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min  274.53700 ms | median  278.15010 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  490.86170 ms | median  499.14600 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 319,477 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 573,309 times the sha256 median
load average at end: nan nan nan
== bench_passwords_run3.out
3.15.2 | load average at start: nan nan nan
sha256(salt + password)                  min    0.00076 ms | median    0.00089 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min  263.06360 ms | median  285.74570 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  494.57620 ms | median  506.89910 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 322,338 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 571,812 times the sha256 median
load average at end: nan nan nan
== probe_classes_run1.out
total_ordering           a >= b: median  127.6 ns, ratio 1.61
all five written         a >= b: median   79.1 ns, ratio 1.00
dataclass(order=True)    a >= b: median  141.0 ns, ratio 1.78
total_ordering           a <  b: median   78.3 ns, ratio 1.00
all five written         a <  b: median   78.0 ns, ratio 1.00
dataclass(order=True)    a <  b: median  142.1 ns, ratio 1.82
== probe_classes_run2.out
total_ordering           a >= b: median  125.5 ns, ratio 1.64
all five written         a >= b: median   76.4 ns, ratio 1.00
dataclass(order=True)    a >= b: median  138.1 ns, ratio 1.81
total_ordering           a <  b: median   75.8 ns, ratio 0.98
all five written         a <  b: median   77.2 ns, ratio 1.00
dataclass(order=True)    a <  b: median  138.7 ns, ratio 1.80
== probe_classes_run3.out
total_ordering           a >= b: median  129.0 ns, ratio 1.59
all five written         a >= b: median   81.3 ns, ratio 1.00
dataclass(order=True)    a >= b: median  142.3 ns, ratio 1.75
total_ordering           a <  b: median   79.4 ns, ratio 1.01
all five written         a <  b: median   78.7 ns, ratio 1.00
dataclass(order=True)    a <  b: median  142.0 ns, ratio 1.80
== probe_testing_run1.out
f-string        508 ns per disabled call, __str__ called 300000 times
%-arguments     149 ns per disabled call, __str__ called 0 times
direct  100 log calls took   549.0 ms in the caller
queued  100 log calls took     2.0 ms in the caller
== probe_testing_run2.out
f-string        491 ns per disabled call, __str__ called 300000 times
%-arguments     136 ns per disabled call, __str__ called 0 times
direct  100 log calls took   550.8 ms in the caller
queued  100 log calls took     2.5 ms in the caller
== probe_testing_run3.out
f-string        494 ns per disabled call, __str__ called 300000 times
%-arguments     146 ns per disabled call, __str__ called 0 times
direct  100 log calls took   552.5 ms in the caller
queued  100 log calls took     3.0 ms in the caller
```

Natively on Windows ✅[^quiet-win]: one salted SHA-256 took a median 0.87–0.90 µs, PBKDF2 with 600,000 iterations 278.2–295.1 ms and scrypt with N = 2^17 499.1–524.0 ms, 319,477–327,132 and 571,812–580,940 times the plain hash. PBKDF2 took about as long as in the Linux container on the same CPU (293.6–306.0 ms), while scrypt took 1.3 to 1.5 times as long (347.6–374.4 ms there). `>=` through `total_ordering` took 1.59–1.64 times as long as a written method, `dataclass(order=True)` 1.75–1.81 times for `>=` and 1.80–1.82 for `<`, and the `<` control showed no stable difference (0.98–1.01). A disabled `logger.debug(f"…")` took 491–508 ns per call against 136–149 ns with `%s` arguments, and the queue cut 100 calls to the 5 ms handler from 549.0–552.5 ms to 2.0–3.0 ms in the caller. Every direction matched the M2 and Linux.

What it shows ✅[^lab]:
- `Point(x=1, y=2)` is the generated `repr`, against `<__main__.PlainPoint object …>` for a plain class (`PY-C1`, `PY-C7`).
- A frozen dataclass refused `b.items = [1]` but let `b.items.append(1)` change its list, and `hash()` then raised `TypeError: unhashable type: 'list'`; with a tuple field it hashed; an object hashed by identity was still found after it changed (`PY-C2`, `PY-C4`).
- A class-attribute list was shared by two instances; a dataclass refused a list default and pointed to `default_factory` (`PY-C3`).
- A key mutated after insertion into a set could no longer be found, not even by an equal object (`PY-C4`).
- The property version kept `t.celsius = 22` working and rejected 99 (`PY-C5`).
- `Meters(1) + Feet(10)` gave 4.048 through `Feet.__radd__`, and `Meters(1) + 5` got Python's standard `TypeError` (`PY-C11`). With a `__radd__` that accepts any operand, an `__add__` returning `NotImplemented` let it answer (4.048), while an `__add__` that raised stopped the sum with its own `TypeError` (`probe_radd.py`, `PY-C11`) ✅[^rerun].
- In the three runs, `>=` through `total_ordering` took 1.62 to 1.69 times as long as a written method; the control `<`, the same hand-written method in both classes, measured 0.95 to 1.00, no stable difference; `dataclass(order=True)` took 1.85 to 2.10 times as long for `>=` and 1.82 to 1.89 for `<` (`PY-C12`).
- `__del__` of a reference cycle ran only at `gc.collect()`, and the `with` object's `__del__` only at interpreter exit, long after its `close()` (`PY-C13`).

### 4.4 Errors and exceptions (`PY-E`)

`python3.15 -I probe_errors.py`:

```python
"""Probes for python/best-practices/errors-and-exceptions.md (PY-E). Run: run.sh python3.15 probe_errors.py"""
import asyncio, contextlib, gc, os, subprocess, sys, textwrap, time, traceback, warnings, weakref

def head(tag): print(f"\n== {tag}", flush=True)
def run(code, *flags):
    r = subprocess.run([sys.executable, "-I", *flags, "-c", textwrap.dedent(code)], capture_output=True, text=True)
    return r.returncode, r.stdout.strip(), r.stderr.strip().splitlines()[-1] if r.stderr.strip() else ""
print(sys.version)

head("PY-E1 a broad try hides a typo")
class Settings:
    offset = 1000
def port_broad(text, cfg):
    try:
        return int(text) + cfg.offest          # typo: offest
    except Exception:
        return 8080
def port_narrow(text, cfg):
    try:
        port = int(text)
    except ValueError:
        return 8080
    return port + cfg.offest
print("broad, valid input '80':", port_broad("80", Settings()))
try:
    port_narrow("80", Settings())
except AttributeError as e:
    print("narrow: AttributeError:", e)

head("PY-E2 what each handler catches")
for exc in (ValueError("bad"), KeyboardInterrupt(), SystemExit(3)):
    caught = []
    for kind in ("bare", "Exception"):
        try:
            try:
                raise exc
            except Exception if kind == "Exception" else BaseException:
                caught.append(kind)
        except BaseException:
            pass
    print(f"{type(exc).__name__:17s} caught by: {caught}")
print("issubclass(KeyboardInterrupt, Exception):", issubclass(KeyboardInterrupt, Exception))

head("PY-E3 chaining headers")
def load(raw):
    try:
        return int(raw)
    except ValueError as err:
        raise LookupError(f"bad id {raw!r}") from err
def load_implicit(raw):
    try:
        return int(raw)
    except ValueError:
        raise LookupError(f"bad id {raw!r}")
def load_hidden(raw):
    try:
        return int(raw)
    except ValueError:
        raise LookupError(f"bad id {raw!r}") from None
for fn in (load, load_implicit, load_hidden):
    try:
        fn("x1")
    except LookupError as e:
        lines = traceback.format_exception(e)
        joint = [l.strip() for l in lines if "above exception" in l]
        print(f"{fn.__name__:13s} cause={e.__cause__!r:42s} suppress={e.__suppress_context__} header={joint}")

head("PY-E4 one base class per package")
class StoreError(Exception): """Base class for errors raised by this package."""
class NotFoundError(StoreError): pass
class ConflictError(StoreError): pass
for exc in (NotFoundError("k1"), ConflictError("k2")):
    try:
        raise exc
    except StoreError as e:
        print("caught", type(e).__name__, "via StoreError")

head("PY-E5 assert disappears under -O")
code = """
def withdraw(balance, amount):
    assert amount <= balance, "insufficient funds"
    return balance - amount
print(withdraw(100, 150))
"""
print("default:", run(code))
print("-O     :", run(code, "-O"))

head("PY-E6 return in finally")
src = "def f():\n    try:\n        raise ValueError('lost')\n    finally:\n        return 'swallowed'\n"
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    code_obj = compile(src, "<finally>", "exec")
print([f"{x.category.__name__}: {x.message}" for x in w])
ns = {}; exec(code_obj, ns); print("f() returned:", ns["f"]())

head("PY-E7 contextlib.suppress")
with contextlib.suppress(FileNotFoundError):
    os.remove("/tmp/pylab/does-not-exist.txt")
print("continued after suppress")

head("PY-E8 add_note")
try:
    try:
        int("4O2")
    except ValueError as e:
        e.add_note("while reading row 17 of orders.csv")
        raise
except ValueError as e:
    print(traceback.format_exception_only(e))

head("PY-E9 except* with a TaskGroup")
async def fail(exc, delay):
    await asyncio.sleep(delay); raise exc
async def main_tg():
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(fail(ValueError("bad amount"), 0.01))
            tg.create_task(fail(KeyError("missing id"), 0.01))
    except* ValueError as eg:
        print("ValueError group:", [str(x) for x in eg.exceptions])
    except* KeyError as eg:
        print("KeyError group:", [repr(x) for x in eg.exceptions])
asyncio.run(main_tg())

head("PY-E10 exit codes")
print("uncaught ValueError:", run("raise ValueError('boom')"))
print("sys.exit('bad config'):", run("import sys; sys.exit('bad config')"))
print("sys.exit(3):", run("import sys; sys.exit(3)"))
print("sys.exit(None):", run("import sys; sys.exit(None)"))

head("PY-E11 swallowing CancelledError defeats a timeout")
async def swallow():
    try:
        await asyncio.sleep(1)
    except asyncio.CancelledError:
        return "pretended to finish"
async def honest():
    await asyncio.sleep(1)
    return "finished"
async def main_timeout():
    for coro in (honest, swallow):
        t0 = time.perf_counter()
        try:
            async with asyncio.timeout(0.05):
                result = await coro()
            print(f"{coro.__name__}: no TimeoutError, result={result!r} after {time.perf_counter() - t0:.2f} s")
        except TimeoutError:
            print(f"{coro.__name__}: TimeoutError after {time.perf_counter() - t0:.2f} s")
asyncio.run(main_timeout())

head("PY-E12 a stored exception keeps the frame's locals alive")
class Big: pass
saved = []
def work():
    big = Big(); ref = weakref.ref(big)
    try:
        1 / 0
    except ZeroDivisionError as e:
        saved.append(e)
    try:
        e
    except NameError as ne:
        print("after the except block:", type(ne).__name__, ne)
    return ref
ref = work()
print("Big alive while the exception is stored:", ref() is not None)
saved.clear()
print("Big alive after clearing it:", ref() is not None)

head("PY-E13 stacklevel points the warning at the caller")
def parse(text, strict=None):
    if strict is None:
        warnings.warn("parse(): pass strict= explicitly", UserWarning, stacklevel=2)
    return text
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    parse("x")                                  # this line is reported
print([(os.path.basename(x.filename), x.lineno) for x in w])
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-E1 a broad try hides a typo
broad, valid input '80': 8080
narrow: AttributeError: 'Settings' object has no attribute 'offest'

== PY-E2 what each handler catches
ValueError        caught by: ['bare', 'Exception']
KeyboardInterrupt caught by: ['bare']
SystemExit        caught by: ['bare']
issubclass(KeyboardInterrupt, Exception): False

== PY-E3 chaining headers
load          cause=ValueError("invalid literal for int() with base 10: 'x1'") suppress=True header=['The above exception was the direct cause of the following exception:']
load_implicit cause=None                                       suppress=False header=['During handling of the above exception, another exception occurred:']
load_hidden   cause=None                                       suppress=True header=[]

== PY-E4 one base class per package
caught NotFoundError via StoreError
caught ConflictError via StoreError

== PY-E5 assert disappears under -O
default: (1, '', 'AssertionError: insufficient funds')
-O     : (0, '-50', '')

== PY-E6 return in finally
["SyntaxWarning: 'return' in a 'finally' block"]
f() returned: swallowed

== PY-E7 contextlib.suppress
continued after suppress

== PY-E8 add_note
["ValueError: invalid literal for int() with base 10: '4O2'\n", 'while reading row 17 of orders.csv\n']

== PY-E9 except* with a TaskGroup
ValueError group: ['bad amount']
KeyError group: ["KeyError('missing id')"]

== PY-E10 exit codes
uncaught ValueError: (1, '', 'ValueError: boom')
sys.exit('bad config'): (1, '', 'bad config')
sys.exit(3): (3, '', '')
sys.exit(None): (0, '', '')

== PY-E11 swallowing CancelledError defeats a timeout
honest: TimeoutError after 0.05 s
swallow: no TimeoutError, result='pretended to finish' after 0.05 s

== PY-E12 a stored exception keeps the frame's locals alive
after the except block: UnboundLocalError cannot access local variable 'e' where it is not associated with a value
Big alive while the exception is stored: True
Big alive after clearing it: False

== PY-E13 stacklevel points the warning at the caller
[('probe_errors.py', 177)]
```

What it shows ✅[^lab]:
- The broad `try` returned the fallback 8080 for the valid input "80", hiding the typo; the narrow one raised `AttributeError` (`PY-E1`).
- `except BaseException`, the handler the probe labels "bare", caught `KeyboardInterrupt` and `SystemExit`; `except Exception` did not (`PY-E2`).
- `assert` stopped the bad withdrawal by default and let it through (−50) under `-O` (`PY-E5`).
- `return` in `finally` produced a `SyntaxWarning` at compile time and swallowed the `ValueError` (`PY-E6`).
- A coroutine that caught `CancelledError` made `asyncio.timeout()` return a result instead of raising `TimeoutError` (`PY-E11`).
- A stored exception kept the frame's local `Big` object alive until it was dropped; the `except … as e` name was unbound after the block (`PY-E12`).

### 4.5 Type hints (`PY-Y`)

`python3.15 -I probe_typing.py`:

```python
"""Probes for python/best-practices/type-hints.md (PY-Y). Run: run.sh python3.15 probe_typing.py"""
import annotationlib, sys, typing
from typing import Final, NewType, TypeIs, assert_never, cast, override

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version)

head("PY-Y7 annotations are not enforced at run time")
def double(x: int) -> int:
    return x * 2
print(repr(double("ab")), double.__annotations__)

head("PY-Y2 built-in generics and | work at run time")
print(list[int], dict[str, list[int]], int | None, isinstance(3, int | str))
print("typing.List[int] still works:", typing.List[int], "| is a deprecated alias of list:", typing.List.__origin__ is list)

head("PY-Y6 annotations are lazy since 3.14")
def ship(order: Order, carrier: Carrier) -> Receipt:   # none of these names exist yet
    return None
print("def succeeded without quotes or a __future__ import")
try:
    ship.__annotations__
except NameError as e:
    print("reading __annotations__ now: NameError:", e)
print(annotationlib.get_annotations(ship, format=annotationlib.Format.FORWARDREF))
print(annotationlib.get_annotations(ship, format=annotationlib.Format.STRING))
class Order: pass
class Carrier: pass
class Receipt: pass
print("after the classes exist:", ship.__annotations__)

head("PY-Y6 TYPE_CHECKING is False at run time")
print(typing.TYPE_CHECKING)

head("PY-Y5 PEP 695 generics and the type statement")
def first[T](items: list[T]) -> T:
    return items[0]
type Pair[T] = tuple[T, T]
type Json = dict[str, Json] | list[Json] | str | int | float | bool | None
print(first.__type_params__, Pair.__type_params__, Pair.__value__, type(Pair).__name__)
print("recursive alias value:", Json.__value__)

head("PY-Y12 NewType costs nothing at run time")
UserId = NewType("UserId", int)
uid = UserId(42)
print(type(uid).__name__, uid == 42, UserId.__supertype__)

head("PY-Y8 assert_never fails loudly when a case is missed")
def label(kind: typing.Literal["a", "b"]) -> str:
    match kind:
        case "a": return "alpha"
        case "b": return "beta"
        case _: assert_never(kind)
print(label("a"))
try:
    label("c")
except AssertionError as e:
    print("AssertionError:", e)

head("PY-Y10 and PY-Y11 override only sets a marker; Final and cast check nothing at run time")
class Base:
    def save(self) -> None: ...
class Child(Base):
    @override
    def save(self) -> None: ...
print("Child.save.__override__:", Child.save.__override__)
RATE: Final = 0.2
RATE = 0.5
print("Final reassigned at run time:", RATE)
print("cast(int, 'x') ->", repr(cast(int, "x")))

head("PY-Y9 a TypeIs function is an ordinary bool function at run time")
def is_str_list(val: object) -> TypeIs[list[str]]:     # list[str] must be assignable to the parameter type
    return isinstance(val, list) and all(isinstance(x, str) for x in val)
print(is_str_list(["a", "b"]), is_str_list(["a", 1]), is_str_list("ab"), is_str_list.__annotations__["return"])
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-Y7 annotations are not enforced at run time
'abab' {'x': <class 'int'>, 'return': <class 'int'>}

== PY-Y2 built-in generics and | work at run time
list[int] dict[str, list[int]] int | None True
typing.List[int] still works: typing.List[int] | is a deprecated alias of list: True

== PY-Y6 annotations are lazy since 3.14
def succeeded without quotes or a __future__ import
reading __annotations__ now: NameError: name 'Order' is not defined
{'order': ForwardRef('Order', owner=<function ship at 0x10a15d380>), 'carrier': ForwardRef('Carrier', owner=<function ship at 0x10a15d380>), 'return': ForwardRef('Receipt', owner=<function ship at 0x10a15d380>)}
{'order': 'Order', 'carrier': 'Carrier', 'return': 'Receipt'}
after the classes exist: {'order': <class '__main__.Order'>, 'carrier': <class '__main__.Carrier'>, 'return': <class '__main__.Receipt'>}

== PY-Y6 TYPE_CHECKING is False at run time
False

== PY-Y5 PEP 695 generics and the type statement
(T,) (T,) tuple[T, T] TypeAliasType
recursive alias value: dict[str, __main__.Json] | list[__main__.Json] | str | int | float | bool | None

== PY-Y12 NewType costs nothing at run time
int True <class 'int'>

== PY-Y8 assert_never fails loudly when a case is missed
alpha
AssertionError: Expected code to be unreachable, but got: 'c'

== PY-Y10 and PY-Y11 override only sets a marker; Final and cast check nothing at run time
Child.save.__override__: True
Final reassigned at run time: 0.5
cast(int, 'x') -> 'x'

== PY-Y9 a TypeIs function is an ordinary bool function at run time
True False False typing.TypeIs[list[str]]
```

What it shows ✅[^lab]: an `int`-annotated function doubled a string (`PY-Y7`); a function annotated with three undefined names was defined without error, `__annotations__` raised `NameError` until the classes existed, and `annotationlib` returned forward references or strings on request (`PY-Y6`); `TYPE_CHECKING` was `False` (`PY-Y6`); `NewType` returned a plain `int`, with no wrapper object (`PY-Y12`), although the probe's label "costs nothing at run time" overstates: each `UserId(42)` is still a call, 31–43 ns against 15–22 ns for a plain Python function returning its argument (about twice as long) in two re-runs whose timings vary ✅[^rerun]; `assert_never` raised `AssertionError` for an unhandled value (`PY-Y8`); `@override` only set `Child.save.__override__` to `True`, and neither it, `Final` nor `cast` checked anything at run time (`PY-Y10`, `PY-Y11`); the `TypeIs` helper, written with an `object` parameter so that `list[str]` is assignable to its input type, returned plain booleans (`PY-Y9`).

### 4.6 Performance (`PY-P`)

The suite, `python3.15 -I bench_perf.py` (three runs) and `python3.15t -I bench_perf.py` (three runs):

```python
"""Timing probes for python/best-practices/performance.md (PY-P).
Run: run.sh python3.15 bench_perf.py _run1   (and python3.15t, suffix _ft_run1)
Each group's variants run interleaved in ROUNDS rounds; a round keeps the best of 3 repeats.
Printed: median of the round values per variant, and its ratio to the group's first variant.
"""
import collections, functools, heapq, itertools, operator, os, random, re, statistics, sys, sysconfig, timeit

ROUNDS = 5
random.seed(1)
print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled(), "| loadavg at start:", os.getloadavg())
results = []

def group(name, number, variants):
    """variants: list of (label, zero-argument callable doing the whole workload once)."""
    timers = [(label, timeit.Timer(fn)) for label, fn in variants]
    samples = {label: [] for label, _ in variants}
    for _ in range(ROUNDS):
        for label, t in timers:
            samples[label].append(min(t.repeat(repeat=3, number=number)) / number)
    base = statistics.median(samples[variants[0][0]])
    for label, _ in variants:
        med = statistics.median(samples[label])
        print(f"RESULT {name} | {label} | {med:.9f} | ratio {med / base:.2f}", flush=True)

# PY-P2 membership: last element (found) and a missing value
for n in (10, 1_000, 100_000):
    items = list(range(n)); as_set = set(items); last = n - 1
    group(f"PY-P2 membership n={n} hit", 2000 if n < 100_000 else 20,
          [("set", lambda: last in as_set), ("list", lambda: last in items)])
# PY-P3 queue ends
def drain_list(n):
    q = list(range(n))
    while q: q.pop(0)
def drain_deque(n):
    q = collections.deque(range(n))
    while q: q.popleft()
for n in (1_000, 100_000):
    group(f"PY-P3 drain FIFO n={n}", 5 if n == 1_000 else 1,
          [("deque.popleft", lambda: drain_deque(n)), ("list.pop(0)", lambda: drain_list(n))])
# PY-P4 string building
def join_parts(parts): return "".join(parts)
def plus_equal(parts):
    s = ""
    for p in parts: s += p
    return s
def plus_equal_aliased(parts):
    s = ""; keep = None
    for p in parts:
        keep = s            # a second reference to s defeats the in-place shortcut
        s += p
    return s
for n in (1_000, 10_000):
    parts = [f"{i:09d};" for i in range(n)]
    group(f"PY-P4 build string n={n}", 3,
          [("''.join", lambda: join_parts(parts)), ("s += p", lambda: plus_equal(parts)), ("s += p, aliased", lambda: plus_equal_aliased(parts))])
# PY-P5 comprehension vs loop vs map
data = list(range(10_000))
def loop_append():
    out = []
    for x in data: out.append(x * 2)
    return out
group("PY-P5 transform n=10000", 20,
      [("comprehension", lambda: [x * 2 for x in data]), ("for + append", loop_append),
       ("map(lambda)", lambda: list(map(lambda x: x * 2, data)))])
group("PY-P5 builtin transform n=10000", 20,
      [("map(str)", lambda: list(map(str, data))), ("[str(x) for x]", lambda: [str(x) for x in data])])
# PY-P6 built-ins vs a Python loop
big = list(range(100_000))
def loop_sum():
    t = 0
    for x in big: t += x
    return t
group("PY-P6 sum n=100000", 10, [("sum()", lambda: sum(big)), ("for loop", loop_sum)])
# PY-P7 and PY-P8 old tips: aliasing a bound method, local copy of a global
SCALE = 3
def plain_append():
    out = []
    for x in data: out.append(x)
    return out
def aliased_append():
    out = []; append = out.append
    for x in data: append(x)
    return out
def read_global():
    t = 0
    for x in data: t += x * SCALE
    return t
def read_local(scale=SCALE):
    t = 0
    for x in data: t += x * scale
    return t
group("PY-P7 method alias n=10000", 20, [("out.append(x)", plain_append), ("append = out.append", aliased_append)])
group("PY-P8 global vs local n=10000", 20, [("global SCALE", read_global), ("local scale", read_local)])
# PY-P9 exceptions: miss rates
table = {i: i for i in range(10_000)}
for miss in (0.0, 0.01, 0.1, 0.5):
    keys = [i if random.random() >= miss else -i - 1 for i in range(10_000)]
    def eafp():
        for k in keys:
            try: v = table[k]
            except KeyError: v = None
    def get():
        for k in keys: v = table.get(k)
    def lbyl():
        for k in keys: v = table[k] if k in table else None
    group(f"PY-P9 lookup 10000 keys, miss={miss:.0%}", 5, [("dict.get", get), ("try/except KeyError", eafp), ("if k in d", lbyl)])
# PY-P10 top-k and PY-P11 sort keys
nums = [random.random() for _ in range(100_000)]
group("PY-P10 smallest 10 of 100000", 3, [("heapq.nsmallest", lambda: heapq.nsmallest(10, nums)), ("sorted()[:10]", lambda: sorted(nums)[:10])])
group("PY-P10 smallest 1 of 100000", 3, [("min()", lambda: min(nums)), ("sorted()[0]", lambda: sorted(nums)[0])])
rows = [(i, random.random()) for i in range(10_000)]
cmp = functools.cmp_to_key(lambda a, b: (a[1] > b[1]) - (a[1] < b[1]))
group("PY-P11 sort 10000 rows by field 1", 5,
      [("key=itemgetter(1)", lambda: sorted(rows, key=operator.itemgetter(1))), ("key=lambda", lambda: sorted(rows, key=lambda r: r[1])),
       ("cmp_to_key", lambda: sorted(rows, key=cmp))])
# PY-P12 caching a pure function
def fib(n): return n if n < 2 else fib(n - 1) + fib(n - 2)
@functools.cache
def fib_cached(n): return n if n < 2 else fib_cached(n - 1) + fib_cached(n - 2)
def fib_cold():
    fib_cached.cache_clear(); return fib_cached(24)
group("PY-P12 fib(24)", 3, [("@cache, cold each run", fib_cold), ("plain recursion", lambda: fib(24))])
# PY-P13 regex: compiled pattern vs module-level function with the internal cache
pat_text = r"(\d{4})-(\d{2})-(\d{2})"
pat = re.compile(pat_text)
lines = [f"2026-{m:02d}-{d:02d} ok" for m in range(1, 13) for d in range(1, 29)] * 30
group("PY-P13 regex 10080 matches", 5,
      [("compiled.match", lambda: [pat.match(s) for s in lines]), ("re.match(text, s)", lambda: [re.match(pat_text, s) for s in lines])])
# PY-P14 flattening
for n in (100, 1_000):
    lists = [list(range(10)) for _ in range(n)]
    group(f"PY-P14 flatten {n} lists of 10", 5 if n == 100 else 1,
          [("chain.from_iterable", lambda: list(itertools.chain.from_iterable(lists))),
           ("nested comprehension", lambda: [x for sub in lists for x in sub]), ("sum(lists, [])", lambda: sum(lists, []))])
# PY-P15 formatting and PY-P16 call overhead
name, count = "orders", 1234
group("PY-P15 format one line", 20_000,
      [("f-string", lambda: f"{name}: {count}"), ("str.format", lambda: "{}: {}".format(name, count)),
       ("% operator", lambda: "%s: %s" % (name, count)), ("+ and str()", lambda: name + ": " + str(count))])
def sq(x): return x * x
group("PY-P16 square 10000 numbers", 20,
      [("inline x * x", lambda: [x * x for x in data]), ("helper sq(x)", lambda: [sq(x) for x in data])])
words = [f"w{i}" for i in range(100_000)]
group("PY-P16 join 100000 strings", 5,
      [("join(list comprehension)", lambda: ",".join([w.upper() for w in words])), ("join(generator)", lambda: ",".join(w.upper() for w in words))])
print("loadavg at end:", os.getloadavg())
```

The first default-build run:

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL enabled: True | loadavg at start: (4.3359375, 4.13818359375, 4.7216796875)
RESULT PY-P2 membership n=10 hit | set | 0.000000024 | ratio 1.00
RESULT PY-P2 membership n=10 hit | list | 0.000000075 | ratio 3.17
RESULT PY-P2 membership n=1000 hit | set | 0.000000024 | ratio 1.00
RESULT PY-P2 membership n=1000 hit | list | 0.000006120 | ratio 259.49
RESULT PY-P2 membership n=100000 hit | set | 0.000000035 | ratio 1.00
RESULT PY-P2 membership n=100000 hit | list | 0.000674408 | ratio 19050.84
RESULT PY-P3 drain FIFO n=1000 | deque.popleft | 0.000015750 | ratio 1.00
RESULT PY-P3 drain FIFO n=1000 | list.pop(0) | 0.000067542 | ratio 4.29
RESULT PY-P3 drain FIFO n=100000 | deque.popleft | 0.002698375 | ratio 1.00
RESULT PY-P3 drain FIFO n=100000 | list.pop(0) | 0.780792375 | ratio 289.36
RESULT PY-P4 build string n=1000 | ''.join | 0.000004431 | ratio 1.00
RESULT PY-P4 build string n=1000 | s += p | 0.000038208 | ratio 8.62
RESULT PY-P4 build string n=1000 | s += p, aliased | 0.000130889 | ratio 29.54
RESULT PY-P4 build string n=10000 | ''.join | 0.000043861 | ratio 1.00
RESULT PY-P4 build string n=10000 | s += p | 0.000369958 | ratio 8.43
RESULT PY-P4 build string n=10000 | s += p, aliased | 0.037850000 | ratio 862.95
RESULT PY-P5 transform n=10000 | comprehension | 0.000199163 | ratio 1.00
RESULT PY-P5 transform n=10000 | for + append | 0.000233910 | ratio 1.17
RESULT PY-P5 transform n=10000 | map(lambda) | 0.000429306 | ratio 2.16
RESULT PY-P5 builtin transform n=10000 | map(str) | 0.000422504 | ratio 1.00
RESULT PY-P5 builtin transform n=10000 | [str(x) for x] | 0.000418635 | ratio 0.99
RESULT PY-P6 sum n=100000 | sum() | 0.000291467 | ratio 1.00
RESULT PY-P6 sum n=100000 | for loop | 0.001783308 | ratio 6.12
RESULT PY-P7 method alias n=10000 | out.append(x) | 0.000110600 | ratio 1.00
RESULT PY-P7 method alias n=10000 | append = out.append | 0.000129483 | ratio 1.17
RESULT PY-P8 global vs local n=10000 | global SCALE | 0.000181750 | ratio 1.00
RESULT PY-P8 global vs local n=10000 | local scale | 0.000171777 | ratio 0.95
RESULT PY-P9 lookup 10000 keys, miss=0% | dict.get | 0.000292075 | ratio 1.00
RESULT PY-P9 lookup 10000 keys, miss=0% | try/except KeyError | 0.000225817 | ratio 0.77
RESULT PY-P9 lookup 10000 keys, miss=0% | if k in d | 0.000396650 | ratio 1.36
RESULT PY-P9 lookup 10000 keys, miss=1% | dict.get | 0.000271967 | ratio 1.00
RESULT PY-P9 lookup 10000 keys, miss=1% | try/except KeyError | 0.000227208 | ratio 0.84
RESULT PY-P9 lookup 10000 keys, miss=1% | if k in d | 0.000393917 | ratio 1.45
RESULT PY-P9 lookup 10000 keys, miss=10% | dict.get | 0.000276217 | ratio 1.00
RESULT PY-P9 lookup 10000 keys, miss=10% | try/except KeyError | 0.000316775 | ratio 1.15
RESULT PY-P9 lookup 10000 keys, miss=10% | if k in d | 0.000415700 | ratio 1.50
RESULT PY-P9 lookup 10000 keys, miss=50% | dict.get | 0.000292275 | ratio 1.00
RESULT PY-P9 lookup 10000 keys, miss=50% | try/except KeyError | 0.000703258 | ratio 2.41
RESULT PY-P9 lookup 10000 keys, miss=50% | if k in d | 0.000340133 | ratio 1.16
RESULT PY-P10 smallest 10 of 100000 | heapq.nsmallest | 0.000795236 | ratio 1.00
RESULT PY-P10 smallest 10 of 100000 | sorted()[:10] | 0.010676319 | ratio 13.43
RESULT PY-P10 smallest 1 of 100000 | min() | 0.000744597 | ratio 1.00
RESULT PY-P10 smallest 1 of 100000 | sorted()[0] | 0.010690667 | ratio 14.36
RESULT PY-P11 sort 10000 rows by field 1 | key=itemgetter(1) | 0.000958450 | ratio 1.00
RESULT PY-P11 sort 10000 rows by field 1 | key=lambda | 0.001134550 | ratio 1.18
RESULT PY-P11 sort 10000 rows by field 1 | cmp_to_key | 0.008031017 | ratio 8.38
RESULT PY-P12 fib(24) | @cache, cold each run | 0.000002903 | ratio 1.00
RESULT PY-P12 fib(24) | plain recursion | 0.003377125 | ratio 1163.46
RESULT PY-P13 regex 10080 matches | compiled.match | 0.001397300 | ratio 1.00
RESULT PY-P13 regex 10080 matches | re.match(text, s) | 0.002884567 | ratio 2.06
RESULT PY-P14 flatten 100 lists of 10 | chain.from_iterable | 0.000007883 | ratio 1.00
RESULT PY-P14 flatten 100 lists of 10 | nested comprehension | 0.000008667 | ratio 1.10
RESULT PY-P14 flatten 100 lists of 10 | sum(lists, []) | 0.000074008 | ratio 9.39
RESULT PY-P14 flatten 1000 lists of 10 | chain.from_iterable | 0.000067208 | ratio 1.00
RESULT PY-P14 flatten 1000 lists of 10 | nested comprehension | 0.000070458 | ratio 1.05
RESULT PY-P14 flatten 1000 lists of 10 | sum(lists, []) | 0.006613083 | ratio 98.40
RESULT PY-P15 format one line | f-string | 0.000000086 | ratio 1.00
RESULT PY-P15 format one line | str.format | 0.000000132 | ratio 1.53
RESULT PY-P15 format one line | % operator | 0.000000092 | ratio 1.07
RESULT PY-P15 format one line | + and str() | 0.000000093 | ratio 1.08
RESULT PY-P16 square 10000 numbers | inline x * x | 0.000168490 | ratio 1.00
RESULT PY-P16 square 10000 numbers | helper sq(x) | 0.000285696 | ratio 1.70
RESULT PY-P16 join 100000 strings | join(list comprehension) | 0.003630683 | ratio 1.00
RESULT PY-P16 join 100000 strings | join(generator) | 0.004515692 | ratio 1.24
loadavg at end: (4.45849609375, 4.17578125, 4.71728515625)
```

All six runs, summarized by `python3.15 -I summarize_perf.py`:

```python
"""Summarize timing runs: ratio range per variant on each build, and free-threaded/default time ratio.
Run: python3.15 -I summarize_perf.py [stem]   (stem defaults to bench_perf; reads <stem>_run{1,2,3}.out and <stem>_ft_run{1,2,3}.out)"""
import os, re, statistics, sys
here = os.path.dirname(os.path.abspath(__file__))
stem = sys.argv[1] if len(sys.argv) > 1 else "bench_perf"
pat = re.compile(r"^RESULT (.+?) \| (.+?) \| ([0-9.]+) \| ratio ([0-9.]+)")
def load(prefix):
    data = {}
    for r in (1, 2, 3):
        for line in open(os.path.join(here, f"{stem}_{prefix}{r}.out")):
            m = pat.match(line)
            if m:
                key = (m[1], m[2])
                data.setdefault(key, []).append((float(m[3]), float(m[4])))
    return data
default, ft = load("run"), load("ft_run")
print(f"{'group | variant':62s} {'ratio, default (3 runs)':24s} {'ratio, free-threaded':22s} {'ft/default time':>15s}")
for key in default:
    d, f = default[key], ft[key]
    rd = f"{min(r for _, r in d):.2f}-{max(r for _, r in d):.2f}"
    rf = f"{min(r for _, r in f):.2f}-{max(r for _, r in f):.2f}"
    slow = statistics.median(t for t, _ in f) / statistics.median(t for t, _ in d)
    print(f"{key[0] + ' | ' + key[1]:62s} {rd:24s} {rf:22s} {slow:15.2f}")
if stem == "bench_perf":
    allslow = [statistics.median(t for t, _ in ft[k]) / statistics.median(t for t, _ in default[k]) for k in default]
    print(f"PY-P17 free-threaded/default time over {len(allslow)} variants: median {statistics.median(allslow):.2f}, min {min(allslow):.2f}, max {max(allslow):.2f}")
```

```text
group | variant                                                ratio, default (3 runs)  ratio, free-threaded   ft/default time
PY-P2 membership n=10 hit | set                                1.00-1.00                1.00-1.00                         1.29
PY-P2 membership n=10 hit | list                               3.10-3.17                3.26-3.32                         1.32
PY-P2 membership n=1000 hit | set                              1.00-1.00                1.00-1.00                         1.25
PY-P2 membership n=1000 hit | list                             256.97-261.54            232.28-235.66                     1.15
PY-P2 membership n=100000 hit | set                            1.00-1.00                1.00-1.00                         1.21
PY-P2 membership n=100000 hit | list                           17951.25-19050.84        17193.74-18439.41                 1.17
PY-P3 drain FIFO n=1000 | deque.popleft                        1.00-1.00                1.00-1.00                         2.03
PY-P3 drain FIFO n=1000 | list.pop(0)                          4.29-4.43                2.76-2.79                         1.31
PY-P3 drain FIFO n=100000 | deque.popleft                      1.00-1.00                1.00-1.00                         1.33
PY-P3 drain FIFO n=100000 | list.pop(0)                        276.95-289.36            203.95-219.82                     0.99
PY-P4 build string n=1000 | ''.join                            1.00-1.00                1.00-1.00                         0.98
PY-P4 build string n=1000 | s += p                             8.19-8.62                6.41-6.50                         0.77
PY-P4 build string n=1000 | s += p, aliased                    28.31-29.54              26.15-26.65                       0.90
PY-P4 build string n=10000 | ''.join                           1.00-1.00                1.00-1.00                         1.02
PY-P4 build string n=10000 | s += p                            8.24-8.57                6.42-6.50                         0.77
PY-P4 build string n=10000 | s += p, aliased                   640.77-862.95            304.14-311.02                     0.48
PY-P5 transform n=10000 | comprehension                        1.00-1.00                1.00-1.00                         1.10
PY-P5 transform n=10000 | for + append                         1.17-1.22                1.30-1.31                         1.18
PY-P5 transform n=10000 | map(lambda)                          2.06-2.21                1.82-1.84                         0.91
PY-P5 builtin transform n=10000 | map(str)                     1.00-1.00                1.00-1.00                         1.07
PY-P5 builtin transform n=10000 | [str(x) for x]               0.99-1.19                1.10-1.14                         1.23
PY-P6 sum n=100000 | sum()                                     1.00-1.00                1.00-1.00                         1.30
PY-P6 sum n=100000 | for loop                                  5.94-6.25                5.22-5.24                         1.11
PY-P7 method alias n=10000 | out.append(x)                     1.00-1.00                1.00-1.00                         1.80
PY-P7 method alias n=10000 | append = out.append               1.16-1.20                1.21-1.22                         1.86
PY-P8 global vs local n=10000 | global SCALE                   1.00-1.00                1.00-1.00                         1.31
PY-P8 global vs local n=10000 | local scale                    0.92-0.95                0.94-0.95                         1.35
PY-P9 lookup 10000 keys, miss=0% | dict.get                    1.00-1.00                1.00-1.00                         1.10
PY-P9 lookup 10000 keys, miss=0% | try/except KeyError         0.77-0.79                0.90-0.91                         1.29
PY-P9 lookup 10000 keys, miss=0% | if k in d                   1.36-1.45                1.62-1.65                         1.26
PY-P9 lookup 10000 keys, miss=1% | dict.get                    1.00-1.00                1.00-1.00                         1.14
PY-P9 lookup 10000 keys, miss=1% | try/except KeyError         0.84-0.85                0.93-0.97                         1.27
PY-P9 lookup 10000 keys, miss=1% | if k in d                   1.45-1.47                1.57-1.61                         1.24
PY-P9 lookup 10000 keys, miss=10% | dict.get                   1.00-1.00                1.00-1.00                         1.15
PY-P9 lookup 10000 keys, miss=10% | try/except KeyError        1.14-1.15                1.19-1.22                         1.23
PY-P9 lookup 10000 keys, miss=10% | if k in d                  1.40-1.50                1.45-1.54                         1.25
PY-P9 lookup 10000 keys, miss=50% | dict.get                   1.00-1.00                1.00-1.00                         1.17
PY-P9 lookup 10000 keys, miss=50% | try/except KeyError        2.36-2.41                2.19-2.30                         1.07
PY-P9 lookup 10000 keys, miss=50% | if k in d                  1.13-1.16                1.22-1.24                         1.23
PY-P10 smallest 10 of 100000 | heapq.nsmallest                 1.00-1.00                1.00-1.00                         1.11
PY-P10 smallest 10 of 100000 | sorted()[:10]                   13.38-13.67              11.15-12.25                       1.01
PY-P10 smallest 1 of 100000 | min()                            1.00-1.00                1.00-1.00                         0.98
PY-P10 smallest 1 of 100000 | sorted()[0]                      13.63-14.36              14.32-14.52                       1.01
PY-P11 sort 10000 rows by field 1 | key=itemgetter(1)          1.00-1.00                1.00-1.00                         1.01
PY-P11 sort 10000 rows by field 1 | key=lambda                 1.16-1.18                1.16-1.22                         1.06
PY-P11 sort 10000 rows by field 1 | cmp_to_key                 8.08-8.38                7.93-8.66                         1.05
PY-P12 fib(24) | @cache, cold each run                         1.00-1.00                1.00-1.00                         1.13
PY-P12 fib(24) | plain recursion                               1157.83-1179.32          1171.78-1332.69                   1.17
PY-P13 regex 10080 matches | compiled.match                    1.00-1.00                1.00-1.00                         0.96
PY-P13 regex 10080 matches | re.match(text, s)                 2.05-2.13                1.95-2.06                         0.96
PY-P14 flatten 100 lists of 10 | chain.from_iterable           1.00-1.00                1.00-1.00                         1.82
PY-P14 flatten 100 lists of 10 | nested comprehension          1.08-1.13                0.83-0.87                         1.37
PY-P14 flatten 100 lists of 10 | sum(lists, [])                9.05-10.19               3.91-4.11                         0.75
PY-P14 flatten 1000 lists of 10 | chain.from_iterable          1.00-1.00                1.00-1.00                         2.06
PY-P14 flatten 1000 lists of 10 | nested comprehension         1.01-1.05                0.90-1.04                         1.77
PY-P14 flatten 1000 lists of 10 | sum(lists, [])               95.06-99.62              36.52-40.43                       0.76
PY-P15 format one line | f-string                              1.00-1.00                1.00-1.00                         1.07
PY-P15 format one line | str.format                            1.49-1.53                1.53-1.61                         1.09
PY-P15 format one line | % operator                            1.07-1.09                1.06-1.15                         1.05
PY-P15 format one line | + and str()                           1.08-1.12                1.08-1.09                         1.03
PY-P16 square 10000 numbers | inline x * x                     1.00-1.00                1.00-1.00                         1.27
PY-P16 square 10000 numbers | helper sq(x)                     1.66-1.70                1.54-1.62                         1.17
PY-P16 join 100000 strings | join(list comprehension)          1.00-1.00                1.00-1.00                         1.11
PY-P16 join 100000 strings | join(generator)                   1.23-1.26                1.33-1.40                         1.22
PY-P17 free-threaded/default time over 64 variants: median 1.15, min 0.48, max 2.06
```

The load averages logged before and after each of the six runs:

```text
run1 start 08:32:44 load averages: 4.34 4.14 4.72
run1 end   08:33:04 load averages: 4.46 4.18 4.72
run2 start 08:33:04 load averages: 4.46 4.18 4.72
run2 end   08:33:24 load averages: 4.33 4.17 4.70
run3 start 08:33:24 load averages: 4.33 4.17 4.70
run3 end   08:33:43 load averages: 3.98 4.09 4.66
ft_run1 start 08:33:43 load averages: 3.98 4.09 4.66
ft_run1 end   08:34:03 load averages: 3.73 4.03 4.63
ft_run2 start 08:34:03 load averages: 3.73 4.03 4.63
ft_run2 end   08:34:22 load averages: 3.16 3.88 4.56
ft_run3 start 08:34:22 load averages: 3.16 3.88 4.56
ft_run3 end   08:34:41 load averages: 3.10 3.82 4.52
```

The same suite on x86-64, in the quiet pass of §2.2: `python3 -I bench_perf.py` in the `python:3.15.2-slim` linux/amd64 container and `python3.15t -I bench_perf.py` in `pylab-ft:3.15.2`, three runs each, pinned to 8 CPUs, summarized by the same `summarize_perf.py` ✅[^quiet-x86]:

```text
group | variant                                                ratio, default (3 runs)  ratio, free-threaded   ft/default time
PY-P2 membership n=10 hit | set                                1.00-1.00                1.00-1.00                         1.15
PY-P2 membership n=10 hit | list                               3.32-3.38                3.26-5.97                         2.07
PY-P2 membership n=1000 hit | set                              1.00-1.00                1.00-1.00                         1.26
PY-P2 membership n=1000 hit | list                             260.47-281.11            224.24-231.20                     1.06
PY-P2 membership n=100000 hit | set                            1.00-1.00                1.00-1.00                         1.14
PY-P2 membership n=100000 hit | list                           16904.64-18433.39        16450.91-17554.20                 1.13
PY-P3 drain FIFO n=1000 | deque.popleft                        1.00-1.00                1.00-1.00                         1.81
PY-P3 drain FIFO n=1000 | list.pop(0)                          2.25-2.36                1.77-1.80                         1.43
PY-P3 drain FIFO n=100000 | deque.popleft                      1.00-1.00                1.00-1.00                         1.36
PY-P3 drain FIFO n=100000 | list.pop(0)                        156.70-165.57            113.35-125.05                     1.02
PY-P4 build string n=1000 | ''.join                            1.00-1.00                1.00-1.00                         1.04
PY-P4 build string n=1000 | s += p                             5.69-5.91                4.69-4.75                         0.87
PY-P4 build string n=1000 | s += p, aliased                    14.31-14.88              10.95-11.49                       0.79
PY-P4 build string n=10000 | ''.join                           1.00-1.00                1.00-1.00                         1.04
PY-P4 build string n=10000 | s += p                            6.51-6.58                4.91-5.10                         0.78
PY-P4 build string n=10000 | s += p, aliased                   98.99-102.56             97.39-102.77                      1.03
PY-P5 transform n=10000 | comprehension                        1.00-1.00                1.00-1.00                         1.17
PY-P5 transform n=10000 | for + append                         1.12-1.18                1.37-1.48                         1.38
PY-P5 transform n=10000 | map(lambda)                          1.97-2.12                1.76-1.94                         1.03
PY-P5 builtin transform n=10000 | map(str)                     1.00-1.00                1.00-1.00                         1.09
PY-P5 builtin transform n=10000 | [str(x) for x]               1.02-1.09                1.07-1.13                         1.09
PY-P6 sum n=100000 | sum()                                     1.00-1.00                1.00-1.00                         1.64
PY-P6 sum n=100000 | for loop                                  7.41-7.79                5.08-5.32                         1.11
PY-P7 method alias n=10000 | out.append(x)                     1.00-1.00                1.00-1.00                         1.96
PY-P7 method alias n=10000 | append = out.append               1.33-1.34                1.15-1.18                         1.72
PY-P8 global vs local n=10000 | global SCALE                   1.00-1.00                1.00-1.00                         1.37
PY-P8 global vs local n=10000 | local scale                    0.98-0.99                0.96-1.02                         1.33
PY-P9 lookup 10000 keys, miss=0% | dict.get                    1.00-1.00                1.00-1.00                         1.16
PY-P9 lookup 10000 keys, miss=0% | try/except KeyError         0.77-0.83                0.87-0.89                         1.29
PY-P9 lookup 10000 keys, miss=0% | if k in d                   1.53-1.58                1.55-1.60                         1.18
PY-P9 lookup 10000 keys, miss=1% | dict.get                    1.00-1.00                1.00-1.00                         1.10
PY-P9 lookup 10000 keys, miss=1% | try/except KeyError         0.81-0.85                0.93-0.97                         1.25
PY-P9 lookup 10000 keys, miss=1% | if k in d                   1.50-1.54                1.58-1.68                         1.14
PY-P9 lookup 10000 keys, miss=10% | dict.get                   1.00-1.00                1.00-1.00                         1.19
PY-P9 lookup 10000 keys, miss=10% | try/except KeyError        1.18-1.20                1.27-1.35                         1.27
PY-P9 lookup 10000 keys, miss=10% | if k in d                  1.42-1.48                1.50-1.67                         1.26
PY-P9 lookup 10000 keys, miss=50% | dict.get                   1.00-1.00                1.00-1.00                         1.15
PY-P9 lookup 10000 keys, miss=50% | try/except KeyError        2.76-2.95                2.69-2.84                         1.09
PY-P9 lookup 10000 keys, miss=50% | if k in d                  1.21-1.21                1.17-1.29                         1.17
PY-P10 smallest 10 of 100000 | heapq.nsmallest                 1.00-1.00                1.00-1.00                         1.21
PY-P10 smallest 10 of 100000 | sorted()[:10]                   9.38-9.49                8.31-8.34                         1.07
PY-P10 smallest 1 of 100000 | min()                            1.00-1.00                1.00-1.00                         1.16
PY-P10 smallest 1 of 100000 | sorted()[0]                      9.60-10.22               8.79-9.16                         1.06
PY-P11 sort 10000 rows by field 1 | key=itemgetter(1)          1.00-1.00                1.00-1.00                         1.05
PY-P11 sort 10000 rows by field 1 | key=lambda                 1.20-1.25                1.20-1.31                         1.08
PY-P11 sort 10000 rows by field 1 | cmp_to_key                 11.45-11.62              11.86-12.80                       1.11
PY-P12 fib(24) | @cache, cold each run                         1.00-1.00                1.00-1.00                         1.13
PY-P12 fib(24) | plain recursion                               922.32-969.15            838.44-881.70                     1.02
PY-P13 regex 10080 matches | compiled.match                    1.00-1.00                1.00-1.00                         0.86
PY-P13 regex 10080 matches | re.match(text, s)                 1.94-1.99                2.09-2.25                         0.97
PY-P14 flatten 100 lists of 10 | chain.from_iterable           1.00-1.00                1.00-1.00                         2.72
PY-P14 flatten 100 lists of 10 | nested comprehension          1.13-1.26                0.55-0.55                         1.26
PY-P14 flatten 100 lists of 10 | sum(lists, [])                6.62-6.88                2.27-2.33                         0.92
PY-P14 flatten 1000 lists of 10 | chain.from_iterable          1.00-1.00                1.00-1.00                         3.04
PY-P14 flatten 1000 lists of 10 | nested comprehension         1.17-1.17                0.53-0.56                         1.38
PY-P14 flatten 1000 lists of 10 | sum(lists, [])               61.18-64.46              20.53-21.31                       1.01
PY-P15 format one line | f-string                              1.00-1.00                1.00-1.00                         0.94
PY-P15 format one line | str.format                            1.46-1.52                1.48-1.59                         1.02
PY-P15 format one line | % operator                            1.05-1.07                1.00-1.13                         0.97
PY-P15 format one line | + and str()                           1.02-1.06                1.10-1.20                         1.08
PY-P16 square 10000 numbers | inline x * x                     1.00-1.00                1.00-1.00                         1.12
PY-P16 square 10000 numbers | helper sq(x)                     1.50-1.63                1.46-1.58                         1.09
PY-P16 join 100000 strings | join(list comprehension)          1.00-1.00                1.00-1.00                         0.96
PY-P16 join 100000 strings | join(generator)                   1.25-1.27                1.27-1.34                         0.99
PY-P17 free-threaded/default time over 64 variants: median 1.12, min 0.78, max 3.04
```

The virtual machine's load averages and the Windows CPU use, logged before and after each of the six x86-64 runs:

```text
bench_perf run1 start 18:09:18 WSL VM load averages: 0.05 0.01 0.00 | Windows CPU (2 s): 10.0%
bench_perf run1 end   18:09:51 WSL VM load averages: 0.58 0.15 0.05 | Windows CPU (2 s): 19.4%
bench_perf run2 start 18:09:53 WSL VM load averages: 0.58 0.15 0.05 | Windows CPU (2 s): 8.9%
bench_perf run2 end   18:10:21 WSL VM load averages: 0.76 0.24 0.08 | Windows CPU (2 s): 9.8%
bench_perf run3 start 18:10:24 WSL VM load averages: 0.76 0.24 0.08 | Windows CPU (2 s): 6.4%
bench_perf run3 end   18:10:51 WSL VM load averages: 0.80 0.30 0.11 | Windows CPU (2 s): 14.7%
bench_perf ft_run1 start 18:10:53 WSL VM load averages: 0.80 0.30 0.11 | Windows CPU (2 s): 10.9%
bench_perf ft_run1 end   18:11:22 WSL VM load averages: 0.83 0.35 0.13 | Windows CPU (2 s): 12.4%
bench_perf ft_run2 start 18:11:24 WSL VM load averages: 0.76 0.34 0.13 | Windows CPU (2 s): 4.9%
bench_perf ft_run2 end   18:11:53 WSL VM load averages: 0.84 0.40 0.15 | Windows CPU (2 s): 13.7%
bench_perf ft_run3 start 18:11:55 WSL VM load averages: 0.78 0.39 0.15 | Windows CPU (2 s): 9.7%
bench_perf ft_run3 end   18:12:25 WSL VM load averages: 0.87 0.45 0.18 | Windows CPU (2 s): 18.4%
```

Why the alias lost, `python3.15 -I probe_specialize.py`, then the same on `python3.15t`:

```python
"""Why aliasing list.append no longer pays: look at the specialized bytecode after warm-up.
Run: run.sh python3.15 probe_specialize.py"""
import dis, io, sys
print(sys.version)
def plain(data):
    out = []
    for x in data: out.append(x)
    return out
def aliased(data):
    out = []; append = out.append
    for x in data: append(x)
    return out
data = list(range(1000))
for _ in range(50):
    plain(data); aliased(data)
for fn in (plain, aliased):
    buf = io.StringIO()
    dis.dis(fn, adaptive=True, file=buf)
    calls = sorted({line.split()[1] if line.split()[0].isdigit() else line.split()[0]
                    for line in buf.getvalue().splitlines() if "CALL" in line and line.split()})
    calls = [c for c in calls if c.startswith("CALL")]
    print(f"{fn.__name__:8s} call instructions after warm-up: {calls}")
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]
plain    call instructions after warm-up: ['CALL_LIST_APPEND']
aliased  call instructions after warm-up: ['CALL_BUILTIN_O']
```

```text
3.15.2 free-threading build (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]
plain    call instructions after warm-up: ['CALL_LIST_APPEND']
aliased  call instructions after warm-up: ['CALL_BUILTIN_O']
```

In the Linux x86-64 container of §2.2, two runs each, `python3.15t -I probe_specialize.py` printed the same two instruction lines, and so did the image's default build (`3.15.2 (main, Nov 24 2026, 04:57:38) [GCC 14.2.0]`) ✅[^lab-ft-linux]:

```text
3.15.2 free-threading build (main, Dec  2 2026, 08:47:00) [GCC 14.2.0]
plain    call instructions after warm-up: ['CALL_LIST_APPEND']
aliased  call instructions after warm-up: ['CALL_BUILTIN_O']
```

Natively on Windows 11 x64, both python.org builds printed the same two instruction lines in both runs (§4.12) ✅[^lab-win-native].

Which helpers are compiled built-ins, `python3.15 -I probe_builtins.py`:

```python
"""Which of the helpers named in the catalogs are compiled built-ins and which are Python functions (CPython 3.15).
Supports python-best-practices-lab-deep-dive.md §3.1 (C loops) and idioms-and-style.md PY-I9 (itemgetter).
Run: run.sh python3.15 probe_builtins.py"""
import _operator, heapq, inspect, operator, sys
print(sys.version.split()[0])
for name, obj in (("sum", sum), ("min", min), ("str.join", str.join), ("heapq.heappush", heapq.heappush),
                  ("heapq.nsmallest", heapq.nsmallest), ("operator.itemgetter", operator.itemgetter)):
    code = getattr(obj, "__code__", None)
    kind = f"Python function from {code.co_filename.rsplit('/', 1)[-1]}" if code else f"built-in ({type(obj).__name__})"
    print(f"{name:20s} {kind}")
print("operator.itemgetter is _operator.itemgetter (the C accelerator module):", operator.itemgetter is _operator.itemgetter)
print("_operator is compiled into the interpreter or an extension:", not hasattr(_operator, "__file__") or _operator.__file__.endswith((".so", ".pyd")))
```

```text
3.15.2
sum                  built-in (builtin_function_or_method)
min                  built-in (builtin_function_or_method)
str.join             built-in (method_descriptor)
heapq.heappush       built-in (builtin_function_or_method)
heapq.nsmallest      Python function from heapq.py
operator.itemgetter  built-in (type)
operator.itemgetter is _operator.itemgetter (the C accelerator module): True
_operator is compiled into the interpreter or an extension: True
```

Built-ins against the loops they replace, `python3.15 -I bench_builtins.py` and `python3.15t -I bench_builtins.py`, three runs each, the third default-build run:

```python
"""Timing probes for python/best-practices/performance.md PY-P6: built-ins against the Python loops they replace.
Same method as bench_perf.py: each group's variants run interleaved in ROUNDS rounds; a round keeps the best of 3 repeats.
Printed: median of the round values per variant, and its ratio to the group's first variant (the built-in form).
Run: run.sh python3.15 bench_builtins.py _run1   (and python3.15t, suffix _ft_run1)"""
import os, random, statistics, sys, timeit

ROUNDS = 5
random.seed(1)
print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled(), "| loadavg at start:", os.getloadavg())

def group(name, number, variants):
    """variants: list of (label, zero-argument callable doing the whole workload once)."""
    timers = [(label, timeit.Timer(fn)) for label, fn in variants]
    samples = {label: [] for label, _ in variants}
    for _ in range(ROUNDS):
        for label, t in timers:
            samples[label].append(min(t.repeat(repeat=3, number=number)) / number)
    base = statistics.median(samples[variants[0][0]])
    for label, _ in variants:
        med = statistics.median(samples[label])
        print(f"RESULT {name} | {label} | {med:.9f} | ratio {med / base:.2f}", flush=True)

big = [random.randrange(1_000_000) for _ in range(100_000)]
def loop_max():
    best = big[0]
    for x in big:
        if x > best: best = x
    return best
def loop_min():
    best = big[0]
    for x in big:
        if x < best: best = x
    return best
group("PY-P6 max n=100000", 10, [("max()", lambda: max(big)), ("for loop", loop_max)])
group("PY-P6 min n=100000", 10, [("min()", lambda: min(big)), ("for loop", loop_min)])

# no item matches, so every form visits all 100,000 items
def loop_any():
    for x in big:
        if x < 0: return True
    return False
def loop_all():
    for x in big:
        if not x >= 0: return False
    return True
group("PY-P6 any, no match n=100000", 10,
      [("any(generator)", lambda: any(x < 0 for x in big)), ("for loop with return", loop_any)])
group("PY-P6 all, all match n=100000", 10,
      [("all(generator)", lambda: all(x >= 0 for x in big)), ("for loop with return", loop_all)])

text = "".join(random.choice("abcdefg\n") for _ in range(100_000))
def loop_count():
    n = 0
    for ch in text:
        if ch == "\n": n += 1
    return n
group("PY-P6 count newlines in 100000 characters", 10, [("str.count", lambda: text.count("\n")), ("for loop", loop_count)])
print("loadavg at end:", os.getloadavg())
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL enabled: True | loadavg at start: (3.49755859375, 5.38525390625, 7.46240234375)
RESULT PY-P6 max n=100000 | max() | 0.000821308 | ratio 1.00
RESULT PY-P6 max n=100000 | for loop | 0.000691463 | ratio 0.84
RESULT PY-P6 min n=100000 | min() | 0.000821679 | ratio 1.00
RESULT PY-P6 min n=100000 | for loop | 0.000690438 | ratio 0.84
RESULT PY-P6 any, no match n=100000 | any(generator) | 0.001393183 | ratio 1.00
RESULT PY-P6 any, no match n=100000 | for loop with return | 0.000734017 | ratio 0.53
RESULT PY-P6 all, all match n=100000 | all(generator) | 0.001427767 | ratio 1.00
RESULT PY-P6 all, all match n=100000 | for loop with return | 0.000750912 | ratio 0.53
RESULT PY-P6 count newlines in 100000 characters | str.count | 0.000034337 | ratio 1.00
RESULT PY-P6 count newlines in 100000 characters | for loop | 0.001415975 | ratio 41.24
loadavg at end: (3.49755859375, 5.38525390625, 7.46240234375)
```

All six runs, summarized by `python3.15 -I summarize_perf.py bench_builtins`, then the load averages logged before and after each run:

```text
group | variant                                                ratio, default (3 runs)  ratio, free-threaded   ft/default time
PY-P6 max n=100000 | max()                                     1.00-1.00                1.00-1.00                         1.11
PY-P6 max n=100000 | for loop                                  0.84-0.84                1.05-1.17                         1.42
PY-P6 min n=100000 | min()                                     1.00-1.00                1.00-1.00                         1.11
PY-P6 min n=100000 | for loop                                  0.83-0.84                1.03-1.06                         1.35
PY-P6 any, no match n=100000 | any(generator)                  1.00-1.00                1.00-1.00                         1.46
PY-P6 any, no match n=100000 | for loop with return            0.53-0.53                0.46-0.47                         1.29
PY-P6 all, all match n=100000 | all(generator)                 1.00-1.00                1.00-1.00                         1.43
PY-P6 all, all match n=100000 | for loop with return           0.53-0.53                0.47-0.48                         1.28
PY-P6 count newlines in 100000 characters | str.count          1.00-1.00                1.00-1.00                         0.98
PY-P6 count newlines in 100000 characters | for loop           40.15-41.24              41.21-41.37                       1.00
```

```text
run1 start 09:45:46 load averages: 3.63 5.44 7.49
run1 end   09:45:47 load averages: 3.63 5.44 7.49
run2 start 09:45:47 load averages: 3.63 5.44 7.49
run2 end   09:45:49 load averages: 3.50 5.39 7.46
run3 start 09:45:49 load averages: 3.50 5.39 7.46
run3 end   09:45:50 load averages: 3.50 5.39 7.46
ft_run1 start 09:45:50 load averages: 3.50 5.39 7.46
ft_run1 end   09:45:52 load averages: 3.50 5.39 7.46
ft_run2 start 09:45:52 load averages: 3.50 5.39 7.46
ft_run2 end   09:45:54 load averages: 3.30 5.31 7.42
ft_run3 start 09:45:54 load averages: 3.30 5.31 7.42
ft_run3 end   09:45:56 load averages: 3.30 5.31 7.42
```

The same on x86-64, in the quiet pass of §2.2, summarized by `summarize_perf.py bench_builtins`, then its load log ✅[^quiet-x86]:

```text
group | variant                                                ratio, default (3 runs)  ratio, free-threaded   ft/default time
PY-P6 max n=100000 | max()                                     1.00-1.00                1.00-1.00                         1.17
PY-P6 max n=100000 | for loop                                  0.83-0.85                0.84-0.89                         1.16
PY-P6 min n=100000 | min()                                     1.00-1.00                1.00-1.00                         1.20
PY-P6 min n=100000 | for loop                                  0.84-0.87                0.86-1.08                         1.26
PY-P6 any, no match n=100000 | any(generator)                  1.00-1.00                1.00-1.00                         1.25
PY-P6 any, no match n=100000 | for loop with return            0.53-0.57                0.53-0.55                         1.24
PY-P6 all, all match n=100000 | all(generator)                 1.00-1.00                1.00-1.00                         1.22
PY-P6 all, all match n=100000 | for loop with return           0.55-0.56                0.53-0.56                         1.19
PY-P6 count newlines in 100000 characters | str.count          1.00-1.00                1.00-1.00                         0.96
PY-P6 count newlines in 100000 characters | for loop           77.29-81.62              80.18-82.18                       0.99
```

```text
bench_builtins run1 start 18:12:27 WSL VM load averages: 0.87 0.45 0.18 | Windows CPU (2 s): 10.9%
bench_builtins run1 end   18:12:32 WSL VM load averages: 0.80 0.44 0.18 | Windows CPU (2 s): 11.0%
bench_builtins run2 start 18:12:35 WSL VM load averages: 0.81 0.45 0.19 | Windows CPU (2 s): 6.4%
bench_builtins run2 end   18:12:40 WSL VM load averages: 0.83 0.46 0.19 | Windows CPU (2 s): 9.7%
bench_builtins run3 start 18:12:42 WSL VM load averages: 0.83 0.46 0.19 | Windows CPU (2 s): 5.8%
bench_builtins run3 end   18:12:47 WSL VM load averages: 0.76 0.45 0.19 | Windows CPU (2 s): 10.5%
bench_builtins ft_run1 start 18:12:50 WSL VM load averages: 0.70 0.44 0.19 | Windows CPU (2 s): 9.1%
bench_builtins ft_run1 end   18:12:56 WSL VM load averages: 0.72 0.45 0.19 | Windows CPU (2 s): 9.4%
bench_builtins ft_run2 start 18:12:58 WSL VM load averages: 0.72 0.45 0.19 | Windows CPU (2 s): 10.2%
bench_builtins ft_run2 end   18:13:03 WSL VM load averages: 0.67 0.45 0.19 | Windows CPU (2 s): 9.4%
bench_builtins ft_run3 start 18:13:06 WSL VM load averages: 0.61 0.44 0.19 | Windows CPU (2 s): 8.5%
bench_builtins ft_run3 end   18:13:11 WSL VM load averages: 0.64 0.45 0.19 | Windows CPU (2 s): 9.5%
```

What the x86-64 quiet pass shows, next to the M2 numbers below ✅[^quiet-x86]:
- Every direction of the M2 held on the default build: sets beat lists (3.32–3.38 times at 10 items, 16,905–18,433 at 100,000), `deque` beat `list.pop(0)` (157–166 times at 100,000), `''.join` beat `+=` (5.69–6.58 times), comprehensions beat loops and `map(lambda)`, `heapq` and `min` beat sorting (9.38–10.22 times), key functions beat `cmp_to_key` (11.45–11.62 times), the cache beat recursion (922–969 times), compiled patterns beat module functions (1.94–1.99 times), `chain.from_iterable` beat `sum(lists, [])` (6.62–6.88 times at 100 lists, 61.18–64.46 at 1,000), and the `join` and helper costs repeated (`PY-P2` to `PY-P5`, `PY-P10` to `PY-P16`).
- Several sizes moved. Aliasing `append` cost more on x86-64: 1.33–1.34 times on the default build, 1.15–1.18 free-threaded (`PY-P7`). The local name saved only 1–2% on the default build (0.98–0.99) and showed no stable difference free-threaded (0.96–1.02) (`PY-P8`). `try`/`except` against `dict.get` was 0.77–0.83 at 0% misses, 0.81–0.85 at 1%, 1.18–1.20 at 10% and 2.76–2.95 at 50% (`PY-P9`). `sum()` beat its loop 7.41–7.79 times and `str.count` 77.29–81.62 times (`PY-P6`). The quadratic `+=` with a second reference reached 99–103 times `join` at 10,000 parts, against 641–863 on the M2 (`PY-P4`).
- Built-ins: a plain loop took 0.83–0.87 of the time of `max()` and `min()` on the default build, as on the M2; on the free-threaded build the `max()` loop took 0.84–0.89 and the `min()` loop 0.86 in two runs and 1.08 in one, where the M2 showed 1.03–1.17. An explicit loop took 0.53–0.57 of the time of `any()` and `all()` over a generator expression on both builds (`PY-P6`).
- The free-threaded build took a median 1.12 times the default build's time over the 64 variants, from 0.78 (`s += p` at 10,000 parts) to 3.04 (`chain.from_iterable` over 1,000 lists); on the free-threaded build the nested comprehension took 0.53–0.56 of the time of `chain.from_iterable` (`PY-P14`, `PY-P17`). On the free-threaded build the list search at 10 items took 3.26 times the set in one run and 5.83–5.97 in the other two, at 0.16–0.34 µs per search: a ratio that small in absolute time is not stable between runs, which is why every ratio here is a range.

The same two suites natively on Windows, in the native quiet pass of §2.2: `python -I bench_perf.py` and `python3.15t -I bench_perf.py` (python.org builds), then `bench_builtins.py`, three runs each, affinity on 8 logical CPUs, summarized by `summarize_perf.py` and `summarize_perf.py bench_builtins` ✅[^quiet-win]:

```text
group | variant                                                ratio, default (3 runs)  ratio, free-threaded   ft/default time
PY-P2 membership n=10 hit | set                                1.00-1.00                1.00-1.00                         1.13
PY-P2 membership n=10 hit | list                               3.12-3.21                3.36-3.52                         1.18
PY-P2 membership n=1000 hit | set                              1.00-1.00                1.00-1.00                         1.07
PY-P2 membership n=1000 hit | list                             170.09-264.74            217.66-239.38                     0.96
PY-P2 membership n=100000 hit | set                            1.00-1.00                1.00-1.00                         1.20
PY-P2 membership n=100000 hit | list                           18733.62-21224.89        18030.50-19812.62                 1.05
PY-P3 drain FIFO n=1000 | deque.popleft                        1.00-1.00                1.00-1.00                         2.16
PY-P3 drain FIFO n=1000 | list.pop(0)                          2.58-2.65                1.80-1.85                         1.51
PY-P3 drain FIFO n=100000 | deque.popleft                      1.00-1.00                1.00-1.00                         1.40
PY-P3 drain FIFO n=100000 | list.pop(0)                        179.71-189.50            129.25-132.04                     0.99
PY-P4 build string n=1000 | ''.join                            1.00-1.00                1.00-1.00                         1.00
PY-P4 build string n=1000 | s += p                             23.57-24.25              8.43-8.56                         0.36
PY-P4 build string n=1000 | s += p, aliased                    79.41-82.44              26.78-27.34                       0.34
PY-P4 build string n=10000 | ''.join                           1.00-1.00                1.00-1.00                         1.00
PY-P4 build string n=10000 | s += p                            24.28-24.46              8.65-8.92                         0.37
PY-P4 build string n=10000 | s += p, aliased                   294.58-311.93            268.82-281.12                     0.91
PY-P5 transform n=10000 | comprehension                        1.00-1.00                1.00-1.00                         1.14
PY-P5 transform n=10000 | for + append                         1.19-1.22                1.45-1.48                         1.39
PY-P5 transform n=10000 | map(lambda)                          2.14-2.21                1.88-1.95                         1.00
PY-P5 builtin transform n=10000 | map(str)                     1.00-1.00                1.00-1.00                         1.09
PY-P5 builtin transform n=10000 | [str(x) for x]               1.02-1.04                1.06-1.08                         1.15
PY-P6 sum n=100000 | sum()                                     1.00-1.00                1.00-1.00                         1.46
PY-P6 sum n=100000 | for loop                                  5.32-5.63                4.00-4.49                         1.15
PY-P7 method alias n=10000 | out.append(x)                     1.00-1.00                1.00-1.00                         1.81
PY-P7 method alias n=10000 | append = out.append               1.19-1.22                1.10-1.11                         1.65
PY-P8 global vs local n=10000 | global SCALE                   1.00-1.00                1.00-1.00                         1.33
PY-P8 global vs local n=10000 | local scale                    0.93-0.94                0.94-0.98                         1.35
PY-P9 lookup 10000 keys, miss=0% | dict.get                    1.00-1.00                1.00-1.00                         1.25
PY-P9 lookup 10000 keys, miss=0% | try/except KeyError         0.68-0.74                0.70-0.72                         1.20
PY-P9 lookup 10000 keys, miss=0% | if k in d                   1.35-1.43                1.29-1.31                         1.14
PY-P9 lookup 10000 keys, miss=1% | dict.get                    1.00-1.00                1.00-1.00                         1.19
PY-P9 lookup 10000 keys, miss=1% | try/except KeyError         0.73-0.79                0.76-0.78                         1.17
PY-P9 lookup 10000 keys, miss=1% | if k in d                   1.33-1.44                1.29-1.30                         1.08
PY-P9 lookup 10000 keys, miss=10% | dict.get                   1.00-1.00                1.00-1.00                         1.25
PY-P9 lookup 10000 keys, miss=10% | try/except KeyError        1.02-1.13                1.08-1.09                         1.26
PY-P9 lookup 10000 keys, miss=10% | if k in d                  1.31-1.45                1.23-1.27                         1.13
PY-P9 lookup 10000 keys, miss=50% | dict.get                   1.00-1.00                1.00-1.00                         1.20
PY-P9 lookup 10000 keys, miss=50% | try/except KeyError        2.24-2.48                2.42-2.45                         1.23
PY-P9 lookup 10000 keys, miss=50% | if k in d                  1.08-1.19                1.07-1.09                         1.13
PY-P10 smallest 10 of 100000 | heapq.nsmallest                 1.00-1.00                1.00-1.00                         1.12
PY-P10 smallest 10 of 100000 | sorted()[:10]                   8.49-8.64                8.05-8.10                         1.05
PY-P10 smallest 1 of 100000 | min()                            1.00-1.00                1.00-1.00                         1.37
PY-P10 smallest 1 of 100000 | sorted()[0]                      15.33-15.51              11.44-11.90                       1.04
PY-P11 sort 10000 rows by field 1 | key=itemgetter(1)          1.00-1.00                1.00-1.00                         1.03
PY-P11 sort 10000 rows by field 1 | key=lambda                 1.26-1.30                1.20-1.24                         1.00
PY-P11 sort 10000 rows by field 1 | cmp_to_key                 12.07-13.23              11.96-12.45                       1.03
PY-P12 fib(24) | @cache, cold each run                         1.00-1.00                1.00-1.00                         1.16
PY-P12 fib(24) | plain recursion                               923.51-953.54            785.47-828.02                     1.04
PY-P13 regex 10080 matches | compiled.match                    1.00-1.00                1.00-1.00                         0.90
PY-P13 regex 10080 matches | re.match(text, s)                 1.84-1.86                1.86-2.01                         0.96
PY-P14 flatten 100 lists of 10 | chain.from_iterable           1.00-1.00                1.00-1.00                         2.02
PY-P14 flatten 100 lists of 10 | nested comprehension          1.20-1.25                0.58-0.59                         0.97
PY-P14 flatten 100 lists of 10 | sum(lists, [])                6.54-6.76                3.06-3.11                         0.94
PY-P14 flatten 1000 lists of 10 | chain.from_iterable          1.00-1.00                1.00-1.00                         2.76
PY-P14 flatten 1000 lists of 10 | nested comprehension         1.22-1.35                0.58-0.59                         1.22
PY-P14 flatten 1000 lists of 10 | sum(lists, [])               68.23-74.05              27.37-28.33                       1.06
PY-P15 format one line | f-string                              1.00-1.00                1.00-1.00                         1.12
PY-P15 format one line | str.format                            1.93-1.93                1.72-1.75                         1.01
PY-P15 format one line | % operator                            1.06-1.06                1.05-1.07                         1.12
PY-P15 format one line | + and str()                           1.10-1.12                1.11-1.14                         1.16
PY-P16 square 10000 numbers | inline x * x                     1.00-1.00                1.00-1.00                         1.25
PY-P16 square 10000 numbers | helper sq(x)                     1.60-1.67                1.47-1.50                         1.15
PY-P16 join 100000 strings | join(list comprehension)          1.00-1.00                1.00-1.00                         0.91
PY-P16 join 100000 strings | join(generator)                   1.19-1.23                1.31-1.38                         0.99
PY-P17 free-threaded/default time over 64 variants: median 1.13, min 0.34, max 2.76
```

```text
group | variant                                                ratio, default (3 runs)  ratio, free-threaded   ft/default time
PY-P6 max n=100000 | max()                                     1.00-1.00                1.00-1.00                         1.39
PY-P6 max n=100000 | for loop                                  1.72-1.79                1.43-1.43                         1.13
PY-P6 min n=100000 | min()                                     1.00-1.00                1.00-1.00                         1.38
PY-P6 min n=100000 | for loop                                  1.69-1.73                1.40-1.42                         1.14
PY-P6 any, no match n=100000 | any(generator)                  1.00-1.00                1.00-1.00                         1.15
PY-P6 any, no match n=100000 | for loop with return            0.54-0.59                0.54-0.55                         1.14
PY-P6 all, all match n=100000 | all(generator)                 1.00-1.00                1.00-1.00                         1.12
PY-P6 all, all match n=100000 | for loop with return           0.55-0.56                0.55-0.57                         1.15
PY-P6 count newlines in 100000 characters | str.count          1.00-1.00                1.00-1.00                         1.00
PY-P6 count newlines in 100000 characters | for loop           15.22-15.58              15.18-15.58                       1.00
```

What the native Windows quiet pass shows, next to the M2 and Linux x86-64 numbers ✅[^quiet-win]:
- Most directions held on the default build: sets beat lists (3.12–3.21 times at 10 items, 18,734–21,225 at 100,000), `deque` beat `list.pop(0)` (180–190 times at 100,000), comprehensions beat loops (1.19–1.22) and `map(lambda)` (2.14–2.21), `heapq` and `min` beat sorting (8.49–8.64 and 15.33–15.51 times), key functions beat `cmp_to_key` (12.07–13.23 times) and lambdas (1.26–1.30), the cache beat recursion (924–954 times), compiled patterns beat module functions (1.84–1.86 times), `chain.from_iterable` beat `sum(lists, [])` (6.54–6.76 times at 100 lists, 68.23–74.05 at 1,000), and the formatting, helper and `join` costs repeated (`str.format` 1.93, the helper 1.60–1.67, `join(generator)` 1.19–1.23) (`PY-P2`, `PY-P3`, `PY-P5`, `PY-P10` to `PY-P16`). Aliasing `append` was 1.19–1.22 times slower (1.10–1.11 free-threaded), the local name took 0.93–0.94 of the time (0.94–0.98 free-threaded), and `try`/`except` against `dict.get` was 0.68–0.74 at 0% misses, 0.73–0.79 at 1%, 1.02–1.13 at 10% and 2.24–2.48 at 50% (`PY-P7` to `PY-P9`).
- **`max()` and `min()` won on Windows.** A plain loop took 1.72–1.79 times as long as `max()` and 1.69–1.73 times as long as `min()` on the default build (1.40–1.43 free-threaded), where it took 0.83–0.87 of their time on the M2 and in Linux on the same CPU. The explicit loop still took 0.54–0.59 of the time of `any()` and `all()` over a generator expression on both builds, as elsewhere. `sum()` beat its loop 5.32–5.63 times (4.00–4.49 free-threaded), and `str.count` beat its loop 15.22–15.58 times on both builds, against 40.15–41.24 on the M2 and 77.29–81.62 in Linux (`PY-P6`).
- **`s += p` cost more on the default build.** Without a second reference it took 23.57–24.46 times as long as `''.join` at both 1,000 and 10,000 parts, so it stayed linear, but at about three times the M2's ratio (8.2–8.6) and four times Linux's (5.69–6.58); the free-threaded build stayed at 8.43–8.92. With a second reference it took 294.6–311.9 times `join` at 10,000 parts (268.8–281.1 free-threaded) (`PY-P4`).
- The free-threaded build took a median 1.13 times the default build's time over the 64 variants, from 0.34 (`s += p` with a second reference, 1,000 parts) to 2.76 (`chain.from_iterable` over 1,000 lists); the nested comprehension took 0.58–0.59 of the time of `chain.from_iterable` there (`PY-P14`, `PY-P17`).
- These are ratios between forms in one build, and the quiet pass did not look for the cause of the Windows differences; §4.14 reads what the CPython source and the two compilers explain of them, and times the three cases in absolute terms on both systems on one CPU. The two Windows builds come from the same release as the other runs but from another compiler (`MSC v.1951` against Clang on macOS and GCC in Linux), so measure on the platform that runs the code.

What it shows ✅[^lab]:
- Membership in a list of 100,000 took 17,951 to 19,051 times as long as in a set; even with 10 items the list took 3.10 to 3.17 times as long for the last item (`PY-P2`).
- Draining 100,000 items with `list.pop(0)` took 277 to 289 times as long as with `deque.popleft()` (`PY-P3`).
- `s += p` stayed linear (8.19 to 8.62 times `''.join` at 1,000 parts, 8.24 to 8.57 at 10,000) until a second reference to `s` existed; then it went quadratic (28 to 30 times at 1,000 parts, 641 to 863 times at 10,000) (`PY-P4`).
- Aliasing `append` was 1.16 to 1.20 times slower (`PY-P7`); a local instead of a global name took 0.92 to 0.95 of the time (`PY-P8`).
- `try`/`except KeyError` against `dict.get`: 0.77–0.79 at 0% misses, 0.84–0.85 at 1%, 1.14–1.15 at 10%, 2.36–2.41 at 50% (`PY-P9`).
- `sum(lists, [])` grew from 9.1–10.2 times `chain.from_iterable` at 100 lists to 95–100 times at 1,000 lists: quadratic (`PY-P14`).
- `''.join(generator)` was 1.23 to 1.26 times slower than `''.join([list comprehension])` (`PY-P16`).
- The free-threaded build took a median 1.15 times the default build's time over the 64 variants (0.48 to 2.06) (`PY-P17`).
- `str.count` was 40.15 to 41.37 times faster than a character loop on both builds. A plain `for` loop took 0.83 to 0.84 of the time of `max()` and `min()` on the default build (1.03 to 1.17 on the free-threaded build), and an explicit loop with an early `return` took 0.46 to 0.53 of the time of `any()` and `all()` over a generator expression on both builds (`PY-P6`).
- `sum`, `min`, `str.join`, `heapq.heappush` and `operator.itemgetter` are compiled built-ins; `heapq.nsmallest` is a Python function from `heapq.py`; `operator.itemgetter` is the type from the C accelerator module `_operator` (§3.1, `PY-P10`, `PY-I9`).

### 4.7 Memory (`PY-M`)

`python3.15 -I probe_memory.py`:

```python
"""Memory probes for python/best-practices/memory.md (PY-M). Run: run.sh python3.15 probe_memory.py (and python3.15t)"""
import array, collections, dataclasses, functools, gc, sys, tracemalloc, weakref
from typing import NamedTuple

def head(tag): print(f"\n== {tag}", flush=True)
def traced(fn):
    """Return (bytes still allocated after fn, peak bytes during fn), measured by tracemalloc."""
    gc.collect(); tracemalloc.start(); tracemalloc.reset_peak()
    base = tracemalloc.get_traced_memory()[0]
    keep = fn()
    cur, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    del keep
    return cur - base, peak - base
print(sys.version, "| GIL enabled:", sys._is_gil_enabled())

head("PY-M1 a generator keeps one item alive; a list keeps all")
for label, fn in (("sum([x*x for x in range(N)])", lambda: sum([x * x for x in range(1_000_000)])),
                  ("sum(x*x for x in range(N))", lambda: sum(x * x for x in range(1_000_000)))):
    cur, peak = traced(fn)
    print(f"{label:30s} peak {peak / 1e6:8.2f} MB")

head("PY-M2 bytes per instance, 100,000 instances with two fields")
class Plain:
    def __init__(self, x, y): self.x = x; self.y = y
class Slotted:
    __slots__ = ("x", "y")
    def __init__(self, x, y): self.x = x; self.y = y
@dataclasses.dataclass
class DC:
    x: int
    y: int
@dataclasses.dataclass(slots=True)
class DCSlots:
    x: int
    y: int
class NT(NamedTuple):
    x: int
    y: int
N = 100_000
xs = list(range(10_000, 10_000 + N))     # ints created before measuring, so only the containers are counted
kinds = {"plain class": lambda: [Plain(v, v) for v in xs], "class with __slots__": lambda: [Slotted(v, v) for v in xs],
         "dataclass": lambda: [DC(v, v) for v in xs], "dataclass(slots=True)": lambda: [DCSlots(v, v) for v in xs],
         "NamedTuple": lambda: [NT(v, v) for v in xs], "tuple": lambda: [(v, v) for v in xs], "dict": lambda: [{"x": v, "y": v} for v in xs]}
list_overhead, _ = traced(lambda: [None for v in xs])
for label, fn in kinds.items():
    cur, _ = traced(fn)
    print(f"{label:24s} {(cur - list_overhead) / N:6.1f} bytes per instance")

head("PY-M3 a million integers: list vs array vs bytes")
vals = list(range(10_000, 1_010_000))
cur_list, _ = traced(lambda: [v + 1 for v in vals])
cur_arr, _ = traced(lambda: array.array("q", (v + 1 for v in vals)))
cur_b, _ = traced(lambda: bytes(v % 256 for v in vals))
print(f"list[int] {cur_list / 1e6:.1f} MB | array('q') {cur_arr / 1e6:.1f} MB | bytes (0-255 only) {cur_b / 1e6:.1f} MB")
shared = [int(s) is int(s) for s in ("256", "1024", "1025")]
print("the same int object returned for 256, 1024, 1025:", shared, "(values above the shared range were used above)")

head("PY-M4 slicing bytes copies; slicing a memoryview does not")
blob = bytes(50_000_000)
cur_copy, _ = traced(lambda: blob[1_000:40_000_000])
cur_view, _ = traced(lambda: memoryview(blob)[1_000:40_000_000])
print(f"bytes slice {cur_copy / 1e6:.1f} MB | memoryview slice {cur_view / 1e3:.1f} kB")
view = memoryview(blob)[:10]; del blob
print("the view still reads the buffer after `del blob`:", len(view.obj), "bytes kept alive")
del view

head("PY-M5 lru_cache on a method keeps every self alive")
class Report:
    def __init__(self, n): self.n = n
    @functools.lru_cache(maxsize=None)
    def total(self): return self.n * 2
class Report2:
    def __init__(self, n): self.n = n
    @functools.cached_property
    def total(self): return self.n * 2
for cls in (Report, Report2):
    r = cls(3); ref = weakref.ref(r); r.total if cls is Report2 else r.total(); del r; gc.collect()
    print(f"{cls.__name__} with {'lru_cache' if cls is Report else 'cached_property'}: instance alive after del: {ref() is not None}")
print("Report.total cache_info:", Report.total.cache_info())

head("PY-M7 a parent/child cycle waits for the collector; a weak back-reference does not")
class Node:
    def __init__(self, parent=None, weak=False):
        self.children = []
        self.parent = (weakref.ref(parent) if weak else parent) if parent is not None else None
        if parent is not None: parent.children.append(self)
gc.disable()
for weak in (False, True):
    root = Node(); child = Node(root, weak=weak); probe = weakref.ref(root)
    del root, child
    print(f"weak back-reference={weak}: root freed at once: {probe() is None}", end="")
    found = gc.collect()
    print(f" | after gc.collect(): {probe() is None} (collector found {found} objects)")
gc.enable()

head("PY-M8 tracemalloc snapshot diff points at the growing line")
leak = []
def handle(i): leak.append("x" * 100 + str(i))
tracemalloc.start()
s1 = tracemalloc.take_snapshot()
for i in range(20_000): handle(i)
s2 = tracemalloc.take_snapshot()
top = s2.compare_to(s1, "lineno")[0]
print(f"top growth: {top.traceback[0].filename.split('/')[-1]}:{top.traceback[0].lineno} +{top.size_diff / 1e6:.2f} MB in {top.count_diff} blocks")
tracemalloc.stop(); leak.clear()

head("PY-M9 getsizeof is shallow")
names = [f"customer-{i:06d}" for i in range(1_000)]
print("sys.getsizeof(list of 1000 strings):", sys.getsizeof(names), "| with its strings:", sys.getsizeof(names) + sum(map(sys.getsizeof, names)))

head("PY-M12 object header sizes on this build")
print({k: sys.getsizeof(v) for k, v in {"int 10**6": 10**6, "float": 1.5, "empty str": "", "tuple()": (), "[]": [], "{}": {}, "object()": object()}.items()})

head("PY-M10 interning repeated strings")
src = "alpha beta gamma delta " * 250_000
cur_plain, _ = traced(lambda: src.split())
cur_int, _ = traced(lambda: [sys.intern(w) for w in src.split()])
toks = src.split()[:5]
print(f"1,000,000 tokens of 4 words: split() {cur_plain / 1e6:.1f} MB | interned {cur_int / 1e6:.1f} MB | split() made separate objects for equal words: {toks[0] is not toks[4]}")

head("PY-M11 instance attributes: same order in __init__ vs added later vs varying order")
class Same:
    def __init__(self, v): self.a = v; self.b = v; self.c = v
class Late:
    def __init__(self, v): self.a = v
def _late(v):
    o = Late(v); o.b = v; o.c = v; return o
def _mixed(v):
    o = Late(v)
    if v % 2: o.b = v; o.c = v
    else: o.c = v; o.b = v
    return o
def _viewed(v):
    o = Same(v); vars(o); return o
for label, fn in (("all set in __init__", lambda: [Same(v) for v in xs]),
                  ("two added after creation", lambda: [_late(v) for v in xs]),
                  ("added in varying order", lambda: [_mixed(v) for v in xs]),
                  ("set in __init__, then vars(o)", lambda: [_viewed(v) for v in xs])):
    cur, _ = traced(fn)
    print(f"{label:30s} {(cur - list_overhead) / N:6.1f} bytes per instance")
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL enabled: True

== PY-M1 a generator keeps one item alive; a list keeps all
sum([x*x for x in range(N)])   peak    40.45 MB
sum(x*x for x in range(N))     peak     0.00 MB

== PY-M2 bytes per instance, 100,000 instances with two fields
plain class                88.0 bytes per instance
class with __slots__       48.0 bytes per instance
dataclass                  88.0 bytes per instance
dataclass(slots=True)      48.0 bytes per instance
NamedTuple                 72.0 bytes per instance
tuple                      64.0 bytes per instance
dict                      184.0 bytes per instance

== PY-M3 a million integers: list vs array vs bytes
list[int] 40.4 MB | array('q') 8.2 MB | bytes (0-255 only) 1.0 MB
the same int object returned for 256, 1024, 1025: [True, True, False] (values above the shared range were used above)

== PY-M4 slicing bytes copies; slicing a memoryview does not
bytes slice 40.0 MB | memoryview slice 0.4 kB
the view still reads the buffer after `del blob`: 50000000 bytes kept alive

== PY-M5 lru_cache on a method keeps every self alive
Report with lru_cache: instance alive after del: True
Report2 with cached_property: instance alive after del: False
Report.total cache_info: CacheInfo(hits=0, misses=1, maxsize=None, currsize=1)

== PY-M7 a parent/child cycle waits for the collector; a weak back-reference does not
weak back-reference=False: root freed at once: False | after gc.collect(): True (collector found 4 objects)
weak back-reference=True: root freed at once: True | after gc.collect(): True (collector found 0 objects)

== PY-M8 tracemalloc snapshot diff points at the growing line
top growth: probe_memory.py:99 +3.08 MB in 20001 blocks

== PY-M9 getsizeof is shallow
sys.getsizeof(list of 1000 strings): 8856 | with its strings: 64856

== PY-M12 object header sizes on this build
{'int 10**6': 28, 'float': 24, 'empty str': 41, 'tuple()': 48, '[]': 56, '{}': 64, 'object()': 16}

== PY-M10 interning repeated strings
1,000,000 tokens of 4 words: split() 54.2 MB | interned 8.4 MB | split() made separate objects for equal words: True

== PY-M11 instance attributes: same order in __init__ vs added later vs varying order
all set in __init__              96.0 bytes per instance
two added after creation         96.0 bytes per instance
added in varying order           96.0 bytes per instance
set in __init__, then vars(o)   160.0 bytes per instance
```

The same script on `python3.15t -I`:

```text
3.15.2 free-threading build (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL enabled: False

== PY-M1 a generator keeps one item alive; a list keeps all
sum([x*x for x in range(N)])   peak    61.02 MB
sum(x*x for x in range(N))     peak     0.00 MB

== PY-M2 bytes per instance, 100,000 instances with two fields
plain class                88.1 bytes per instance
class with __slots__       48.1 bytes per instance
dataclass                  88.1 bytes per instance
dataclass(slots=True)      48.1 bytes per instance
NamedTuple                 72.1 bytes per instance
tuple                      64.0 bytes per instance
dict                      184.1 bytes per instance

== PY-M3 a million integers: list vs array vs bytes
list[int] 56.4 MB | array('q') 8.2 MB | bytes (0-255 only) 1.0 MB
the same int object returned for 256, 1024, 1025: [True, True, False] (values above the shared range were used above)

== PY-M4 slicing bytes copies; slicing a memoryview does not
bytes slice 40.0 MB | memoryview slice 0.4 kB
the view still reads the buffer after `del blob`: 50000000 bytes kept alive

== PY-M5 lru_cache on a method keeps every self alive
Report with lru_cache: instance alive after del: True
Report2 with cached_property: instance alive after del: False
Report.total cache_info: CacheInfo(hits=0, misses=1, maxsize=None, currsize=1)

== PY-M7 a parent/child cycle waits for the collector; a weak back-reference does not
weak back-reference=False: root freed at once: False | after gc.collect(): True (collector found 5 objects)
weak back-reference=True: root freed at once: True | after gc.collect(): True (collector found 0 objects)

== PY-M8 tracemalloc snapshot diff points at the growing line
top growth: probe_memory.py:99 +3.40 MB in 20001 blocks

== PY-M9 getsizeof is shallow
sys.getsizeof(list of 1000 strings): 8856 | with its strings: 80856

== PY-M12 object header sizes on this build
{'int 10**6': 44, 'float': 40, 'empty str': 57, 'tuple()': 48, '[]': 56, '{}': 64, 'object()': 32}

== PY-M10 interning repeated strings
1,000,000 tokens of 4 words: split() 70.2 MB | interned 8.4 MB | split() made separate objects for equal words: True

== PY-M11 instance attributes: same order in __init__ vs added later vs varying order
all set in __init__              96.1 bytes per instance
two added after creation         96.1 bytes per instance
added in varying order           96.1 bytes per instance
set in __init__, then vars(o)   160.1 bytes per instance
```

In the Linux x86-64 container of §2.2, `probe_memory.py` printed every line of the two macOS outputs above except the first, in two runs on each build: the image's default build (`3.15.2 (main, Nov 24 2026, 04:57:38) [GCC 14.2.0] | GIL enabled: True`) matched the default-build output, and `python3.15t` (`3.15.2 free-threading build (main, Dec  2 2026, 08:47:00) [GCC 14.2.0] | GIL enabled: False`) the free-threaded one, down to the peak megabytes, the per-instance bytes and the collector's object counts ✅[^lab-ft-linux]. The free-threaded build's extra 16 bytes per `int`, `float`, `str` and `object()`, its 56.4 MB million-integer list and its 61.02 MB peak are therefore the same on Linux x86-64 as on macOS arm64.

Natively on Windows 11 x64, in two runs per build, the python.org default build and `python3.15t.exe` printed every line of the matching macOS output again apart from the version line and the file path that `tracemalloc` prints in `PY-M8` (the full path of the script instead of `probe_memory.py`): the same peaks, per-instance bytes, `getsizeof` values (`int 10**6` 28 and 44 bytes) and collector counts (§4.12) ✅[^lab-win-native].

What it shows ✅[^lab]:
- Summing a list comprehension of 1,000,000 squares peaked at 40.45 MB (61.02 MB free-threaded); the generator version peaked at 0.00 MB (`PY-M1`).
- 100,000 instances with two fields: 88 bytes each for a plain class or a dataclass, 48 with `__slots__`, 72 for a `NamedTuple`, 64 for a tuple, 184 for a dict; the free-threaded build measured the same to within 0.1 byte (`PY-M2`).
- A million integers: 40.4 MB as a list (56.4 MB free-threaded), 8.2 MB as `array('q')` (`PY-M3`).
- A `bytes` slice copied 40.0 MB; a `memoryview` slice cost 0.4 kB and kept the 50 MB buffer alive (`PY-M4`).
- `lru_cache` on a method kept the instance alive; `cached_property` did not (`PY-M5`).
- Reading `vars(o)` grew each instance from 96 to 160 bytes; setting attributes later or in varying order did not change the size (`PY-M11`).

### 4.8 Security (`PY-S`)

`python3.15 -I probe_security.py`:

```python
"""Security probes for python/best-practices/security.md (PY-S). All payloads are harmless and local.
Run: run.sh python3.15 probe_security.py"""
import ast, dataclasses, hashlib, hmac, io, json, os, pickle, random, secrets, shlex, sqlite3, ssl, stat, string
import subprocess, sys, tarfile, tempfile, time, zipfile
from pathlib import Path

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version)
work = Path(tempfile.mkdtemp(prefix="seclab-", dir="/tmp/pylab"))
os.umask(0o022)

head("PY-S1 secrets for tokens; a seeded random repeats")
print(len(secrets.token_urlsafe(32)), len(secrets.token_hex(16)), type(secrets.SystemRandom()).__mro__[1].__name__)
random.seed(2026); a = [random.randrange(10**6) for _ in range(3)]
random.seed(2026); b = [random.randrange(10**6) for _ in range(3)]
print("same seed, same 'random' tokens:", a == b)

head("PY-S2 compare secrets with hmac.compare_digest")
print("compare_digest:", hmac.compare_digest(b"expected-mac", b"expected-mac"), hmac.compare_digest("abc", "abd"))

# PY-S3 (password hashing cost) is timed separately, with repetitions: bench_passwords.py
head("PY-S3 scrypt memory: n=2**17, r=8 is above the default maxmem")
try:
    hashlib.scrypt(b"pw", salt=b"s" * 16, n=2**17, r=8, p=1)
    print("default maxmem: derived a key")
except ValueError as e:
    print("default maxmem: ValueError:", e)
print("maxmem=256 MiB: derived a key of", len(hashlib.scrypt(b"pw", salt=b"s" * 16, n=2**17, r=8, p=1, maxmem=256 * 2**20)), "bytes")

head("PY-S4 unpickling runs code chosen by the data")
class Payload:
    def __reduce__(self):
        return (print, ("  >>> this ran inside pickle.loads <<<",))
blob = pickle.dumps(Payload())
print("loading...")
pickle.loads(blob)
print("json cannot carry code:", json.loads('{"__reduce__": "print"}'))

head("PY-S5 eval runs code; literal_eval refuses it but is not hardened")
try:
    ast.literal_eval("__import__('os').getpid()")
except ValueError as e:
    print("literal_eval: ValueError:", e)
print("eval would have run it:", isinstance(eval("__import__('os').getpid()"), int))
for depth in (1_000, 100_000):
    try:
        ast.literal_eval("[" * depth + "]" * depth)
        print(f"depth {depth}: ok")
    except (RecursionError, MemoryError, SyntaxError, ValueError) as e:
        print(f"depth {depth}: {type(e).__name__}: {str(e)[:60]}")

head("PY-S6 shell=True with untrusted text")
(work / "report.txt").write_text("quarterly numbers\n")
name = "report.txt; echo INJECTED"
r = subprocess.run(f"cat {name}", shell=True, cwd=work, capture_output=True, text=True)
print("shell=True stdout:", r.stdout.split(), "| stderr:", r.stderr.strip()[-40:])
r = subprocess.run(["cat", name], cwd=work, capture_output=True, text=True)
print("list args stdout:", r.stdout.split(), "| stderr:", r.stderr.strip())
r = subprocess.run(f"cat {shlex.quote(name)}", shell=True, cwd=work, capture_output=True, text=True)
print("shlex.quote stdout:", r.stdout.split(), "| stderr:", r.stderr.strip())

head("PY-S7 archive extraction")
def make_tar(path):
    with tarfile.open(path, "w") as tf:
        for member_name in ("ok.txt", "../escape.txt", "/abs.txt"):
            data = b"x"; info = tarfile.TarInfo(member_name); info.size = len(data); tf.addfile(info, io.BytesIO(data))
        link = tarfile.TarInfo("link"); link.type = tarfile.SYMTYPE; link.linkname = "../../outside"; tf.addfile(link)
tar_path = work / "evil.tar"; make_tar(tar_path)
print("TarFile.extraction_filter default:", tarfile.TarFile.extraction_filter)
for member in ("ok.txt", "../escape.txt", "/abs.txt", "link"):
    dest = work / f"out-{member.strip('./').replace('/', '_') or 'x'}"; dest.mkdir()
    with tarfile.open(tar_path) as tf:
        try:
            tf.extract(member, dest)            # no filter argument: the 3.14+ default ('data') applies
            print(f"tar {member!r:16s} -> {[str(p.relative_to(work)) for p in dest.rglob('*')]}")
        except tarfile.FilterError as e:
            print(f"tar {member!r:16s} -> {type(e).__name__}: {e}")
zp = work / "evil.zip"
with zipfile.ZipFile(zp, "w") as zf:
    zf.writestr("../escape.txt", "x"); zf.writestr("/abs.txt", "x")
zdest = work / "zip-out"; zdest.mkdir()
with zipfile.ZipFile(zp) as zf:
    zf.extractall(zdest)
print("zip extractall wrote:", sorted(str(p.relative_to(work)) for p in zdest.rglob("*")))
print("anything written outside the destinations:", sorted(p.name for p in work.iterdir() if p.name in ("escape.txt", "abs.txt", "outside")))

head("PY-S8 path traversal")
base = Path("/srv/files")
for user in ("reports/q3.pdf", "../etc/passwd", "/etc/passwd"):
    target = (base / user).resolve()
    print(f"{user!r:18s} base / user = {str(base / user):26s} resolved inside base: {target.is_relative_to(base)}")
print("os.path.join('/srv/files', '/etc/passwd') =", os.path.join("/srv/files", "/etc/passwd"))

head("PY-S10 and PY-S11 file modes of temporary and secret files (umask 022)")
fd, p1 = tempfile.mkstemp(dir=work); os.close(fd)
with tempfile.NamedTemporaryFile(dir=work, delete=False) as nt: p2 = nt.name
p3 = tempfile.mkdtemp(dir=work)
p4 = work / "plain-open.txt"; p4.write_text("x")
fd = os.open(work / "secret.key", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600); os.close(fd)
for label, p in (("mkstemp", p1), ("NamedTemporaryFile", p2), ("mkdtemp", p3), ("open('w')", p4), ("os.open(..., 0o600)", work / "secret.key")):
    print(f"{label:22s} {stat.filemode(os.stat(p).st_mode)}")

head("PY-S12 SQL placeholders")
db = sqlite3.connect(":memory:")
db.execute("create table users(name text, role text)")
db.executemany("insert into users values (?, ?)", [("ana", "admin"), ("bo", "user")])
evil = "nobody' OR '1'='1"
print("f-string query rows:", db.execute(f"select name from users where name = '{evil}'").fetchall())
print("placeholder query rows:", db.execute("select name from users where name = ?", (evil,)).fetchall())

head("PY-S13 TLS defaults")
ctx = ssl.create_default_context()
print(ctx.verify_mode.name, "| check_hostname:", ctx.check_hostname, "| minimum_version:", ctx.minimum_version.name, "|", ssl.OPENSSL_VERSION)
print("unverified context:", ssl._create_unverified_context().verify_mode.name)

head("PY-S14 untrusted format strings")
SECRET_KEY = "s3cr3t-signing-key"
class Event:
    def __init__(self): self.name = "launch"
template_from_user = "{event.__init__.__globals__[SECRET_KEY]}"
print("str.format leaks:", template_from_user.format(event=Event()))
print("Template:", string.Template("Event: $name").safe_substitute(name=Event().name),
      "|", string.Template("${event.__init__}").safe_substitute(event=Event()))

head("PY-S15 limits against oversized input")
print("int max str digits:", sys.get_int_max_str_digits())
try:
    int("9" * 5_000)
except ValueError as e:
    print("ValueError:", str(e)[:95])
for depth in (100_000, 1_000_000):
    try:
        json.loads("[" * depth + "]" * depth)
        print(f"json.loads nesting {depth}: parsed")
    except RecursionError as e:
        print(f"json.loads nesting {depth}: RecursionError: {e}")

head("PY-S16 safe path: a file next to the script can shadow a standard module")
app = work / "app"; app.mkdir()
(app / "random.py").write_text("print('  shadow random.py imported!')\n")
(app / "main.py").write_text("import random\nprint('  random from:', 'stdlib' if 'lib/python' in random.__file__ else random.__file__)\n")
for flags in ([], ["-P"], ["-I"]):
    r = subprocess.run([sys.executable, *flags, str(app / "main.py")], capture_output=True, text=True, env={})
    print(f"python3.15 {' '.join(flags) or '(no flag)':4s}:", r.stdout.strip().replace("\n", " "))

head("PY-S17 audit hooks see sensitive operations")
seen = []
def hook(event, args):
    if event in ("open", "subprocess.Popen", "os.system"): seen.append(event)
sys.addaudithook(hook)
open(work / "report.txt").close()
subprocess.run(["true"])
print("events:", seen)

head("PY-S18 keep secrets out of repr")
@dataclasses.dataclass
class DbConfig:
    host: str
    password: str = dataclasses.field(repr=False)
print(DbConfig("db.internal", "hunter2"))
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-S1 secrets for tokens; a seeded random repeats
43 32 Random
same seed, same 'random' tokens: True

== PY-S2 compare secrets with hmac.compare_digest
compare_digest: True False

== PY-S3 scrypt memory: n=2**17, r=8 is above the default maxmem
default maxmem: ValueError: [digital envelope routines] memory limit exceeded
maxmem=256 MiB: derived a key of 64 bytes

== PY-S4 unpickling runs code chosen by the data
loading...
  >>> this ran inside pickle.loads <<<
json cannot carry code: {'__reduce__': 'print'}

== PY-S5 eval runs code; literal_eval refuses it but is not hardened
literal_eval: ValueError: malformed node or string on line 1: Call(func=Attribute(value=Call(func=Name(...), args=[Constant(...)], keywords=[]), attr='getpid', ctx=Load()), args=[], keywords=[])
eval would have run it: True
depth 1000: SyntaxError: too many nested parentheses (<unknown>, line 1)
depth 100000: SyntaxError: too many nested parentheses (<unknown>, line 1)

== PY-S6 shell=True with untrusted text
shell=True stdout: ['quarterly', 'numbers', 'INJECTED'] | stderr: 
list args stdout: [] | stderr: cat: report.txt; echo INJECTED: No such file or directory
shlex.quote stdout: [] | stderr: cat: report.txt; echo INJECTED: No such file or directory

== PY-S7 archive extraction
TarFile.extraction_filter default: None
tar 'ok.txt'         -> ['out-ok.txt/ok.txt']
tar '../escape.txt'  -> OutsideDestinationError: '../escape.txt' would be extracted to '/private/tmp/pylab/seclab-4blgxidd/escape.txt', which is outside the destination
tar '/abs.txt'       -> ['out-abs.txt/abs.txt']
tar 'link'           -> LinkOutsideDestinationError: 'link' would link to '/private/tmp/pylab/outside', which is outside the destination
zip extractall wrote: ['zip-out/abs.txt', 'zip-out/escape.txt']
anything written outside the destinations: []

== PY-S8 path traversal
'reports/q3.pdf'   base / user = /srv/files/reports/q3.pdf  resolved inside base: True
'../etc/passwd'    base / user = /srv/files/../etc/passwd   resolved inside base: False
'/etc/passwd'      base / user = /etc/passwd                resolved inside base: False
os.path.join('/srv/files', '/etc/passwd') = /etc/passwd

== PY-S10 and PY-S11 file modes of temporary and secret files (umask 022)
mkstemp                -rw-------
NamedTemporaryFile     -rw-------
mkdtemp                drwx------
open('w')              -rw-r--r--
os.open(..., 0o600)    -rw-------

== PY-S12 SQL placeholders
f-string query rows: [('ana',), ('bo',)]
placeholder query rows: []

== PY-S13 TLS defaults
CERT_REQUIRED | check_hostname: True | minimum_version: TLSv1_2 | OpenSSL 4.1.0 23 Oct 2026
unverified context: CERT_NONE

== PY-S14 untrusted format strings
str.format leaks: s3cr3t-signing-key
Template: Event: launch | ${event.__init__}

== PY-S15 limits against oversized input
int max str digits: 4300
ValueError: Exceeds the limit (4300 digits) for integer string conversion: value has 5000 digits; use sys.s
json.loads nesting 100000: parsed
json.loads nesting 1000000: RecursionError: Stack overflow (used 16352 kB) while decoding a JSON array from a unicode string

== PY-S16 safe path: a file next to the script can shadow a standard module
python3.15 (no flag): shadow random.py imported!   random from: /private/tmp/pylab/seclab-4blgxidd/app/random.py
python3.15 -P  : random from: stdlib
python3.15 -I  : random from: stdlib

== PY-S17 audit hooks see sensitive operations
events: ['open', 'subprocess.Popen']

== PY-S18 keep secrets out of repr
DbConfig(host='db.internal')
```

The XML probe, in the container: `docker run --rm --network none -v /private/tmp/pylab:/work -w /work python:3.15.2-slim python -I probe_xml.py`:

```python
"""XML probes for python/best-practices/security.md (PY-S), run in the python:3.15.2-slim container:
docker run --rm --network none -v "$PWD:/work" -w /work python:3.15.2-slim python probe_xml.py"""
import sys, time, pyexpat
import xml.etree.ElementTree as ET
print(sys.version.split()[0], "|", pyexpat.EXPAT_VERSION)

def head(tag): print(f"\n== {tag}", flush=True)

head("PY-S9 billion laughs: nested entities")
ents = ['<!ENTITY lol0 "lol">'] + [f'<!ENTITY lol{i} "' + f"&lol{i-1};" * 10 + '">' for i in range(1, 10)]
bomb = "<?xml version='1.0'?><!DOCTYPE lolz [" + "".join(ents) + "]><lolz>&lol9;</lolz>"
print("document size:", len(bomb), "bytes; full expansion would be", 3 * 10**9, "bytes")
t0 = time.perf_counter()
try:
    ET.fromstring(bomb)
    print("parsed (no protection)")
except ET.ParseError as e:
    print(f"ParseError after {time.perf_counter() - t0:.3f} s: {e}")

head("PY-S9 external entity: Expat does not fetch it")
ext = "<!DOCTYPE r [<!ENTITY ext SYSTEM 'file:///etc/hostname'>]><r>&ext;</r>"
try:
    root = ET.fromstring(ext)
    print("parsed, text:", repr(root.text))
except ET.ParseError as e:
    print("ParseError:", e)

head("PY-S9 the amplification limit applies above an activation threshold (8 MiB by default)")
small = "<!DOCTYPE r [<!ENTITY a '" + "x" * 50 + "'>]><r>" + "&a;" * 2000 + "</r>"
p = pyexpat.ParserCreate()
p.SetBillionLaughsAttackProtectionMaximumAmplification(2.0)
p.Parse(small, True); print("factor 2.0, default threshold: parsed", len(small), "bytes (expansion stays below the threshold)")
p = pyexpat.ParserCreate()
p.SetBillionLaughsAttackProtectionActivationThreshold(10_000)
p.SetBillionLaughsAttackProtectionMaximumAmplification(2.0)
try:
    p.Parse(small, True); print("parsed")
except pyexpat.ExpatError as e:
    print("factor 2.0, threshold 10000 bytes: ExpatError:", e)
```

```text
3.15.2 | expat_2.9.0

== PY-S9 billion laughs: nested entities
document size: 771 bytes; full expansion would be 3000000000 bytes
ParseError after 0.105 s: limit on input amplification factor (from DTD and entities) breached: line 1, column 758

== PY-S9 external entity: Expat does not fetch it
ParseError: undefined entity &ext;: line 1, column 61

== PY-S9 the amplification limit applies above an activation threshold (8 MiB by default)
factor 2.0, default threshold: parsed 6086 bytes (expansion stays below the threshold)
factor 2.0, threshold 10000 bytes: ExpatError: limit on input amplification factor (from DTD and entities) breached: line 1, column 643
```

The password-hash cost, `python3.15 -I bench_passwords.py`, run three times; the third run is below, and the timing lines of all three are in §4.3:

```python
"""PY-S3 cost of a plain hash versus password hashes, for python/best-practices/security.md.
Run 3 times: run.sh python3.15 bench_passwords.py _run1   (then _run2, _run3)
7 interleaved rounds: each round times every hash once (timeit, `number` calls); printed per call: min and median of the rounds."""
import hashlib, os, statistics, sys, timeit

pw, salt = b"correct horse battery staple", bytes(range(16))
cases = (
    ("sha256(salt + password)", lambda: hashlib.sha256(salt + pw).digest(), 100_000),
    ("pbkdf2_hmac sha256, 600,000 iterations", lambda: hashlib.pbkdf2_hmac("sha256", pw, salt, 600_000), 1),
    ("scrypt n=2**17 r=8 p=1", lambda: hashlib.scrypt(pw, salt=salt, n=2**17, r=8, p=1, maxmem=256 * 2**20), 1),
)
print(sys.version.split()[0], "| load average at start:", " ".join(f"{x:.2f}" for x in os.getloadavg()))
samples = {label: [] for label, _, _ in cases}
for _ in range(7):
    for label, fn, number in cases:
        samples[label].append(timeit.timeit(fn, number=number) / number)
for label, _, number in cases:
    xs = samples[label]
    print(f"{label:40s} min {min(xs) * 1e3:10.5f} ms | median {statistics.median(xs) * 1e3:10.5f} ms per call ({number:,} calls x 7 rounds)")
base = statistics.median(samples[cases[0][0]])
for label, _, _ in cases[1:]:
    print(f"{label:40s} median is {statistics.median(samples[label]) / base:,.0f} times the sha256 median")
print("load average at end:", " ".join(f"{x:.2f}" for x in os.getloadavg()))
```

```text
3.15.2 | load average at start: 4.64 4.18 4.75
sha256(salt + password)                  min    0.00034 ms | median    0.00039 ms per call (100,000 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   min   63.19729 ms | median   67.89529 ms per call (1 calls x 7 rounds)
scrypt n=2**17 r=8 p=1                   min  273.87788 ms | median  300.53975 ms per call (1 calls x 7 rounds)
pbkdf2_hmac sha256, 600,000 iterations   median is 175,811 times the sha256 median
scrypt n=2**17 r=8 p=1                   median is 778,232 times the sha256 median
load average at end: 4.64 4.18 4.75
```

What it shows ✅[^lab] ✅[^lab-container]:
- With the same seed, `random` produced the same "tokens" again (`PY-S1`).
- One salted SHA-256 took a median 0.36–0.39 microseconds (µs) across the three runs, PBKDF2 with 600,000 iterations 66.8–70.2 milliseconds (ms) and scrypt with N = 2^17 288.6–383.2 ms: 175,811–185,356 and 778,232–1,011,644 times the plain hash; scrypt with N = 2^17 and r = 8 failed under the default `maxmem` ("memory limit exceeded") and worked with 256 MiB (mebibytes) (`PY-S3`).
- The pickled payload printed its message during `pickle.loads` (`PY-S4`).
- `literal_eval` refused a function call that `eval` ran (`PY-S5`).
- `shell=True` ran the injected `echo INJECTED`; a list of arguments and `shlex.quote` both treated the whole string as one file name (`PY-S6`).
- With no `filter` argument, `tarfile` refused `../escape.txt` and a link pointing outside, and wrote `/abs.txt` inside the destination; `zipfile` wrote both crafted names inside its destination (`PY-S7`).
- `Path('/srv/files') / '/etc/passwd'` is `/etc/passwd`; after `resolve()`, `is_relative_to()` caught both escapes (`PY-S8`).
- `open()` created `-rw-r--r--` under umask 022; `mkstemp`, `NamedTemporaryFile` and `os.open(…, 0o600)` created `-rw-------` (`PY-S10`, `PY-S11`).
- The f-string query returned every user; the placeholder query returned none (`PY-S12`).
- A user-supplied `str.format` template read a module global through `__init__.__globals__` (`PY-S14`).
- A 771-byte billion-laughs document stopped after 0.105 s with "limit on input amplification factor … breached" on Expat 2.9.0, and an external entity was not fetched (`PY-S9`).

#### Windows run of the shell and file-mode probes (2026-12-02)

The `PY-S6`, `PY-S10` and `PY-S11` probes, rewritten for Windows: `cmd.exe` has no `cat`, so `type` and `findstr` stand in for it, and two cases were added: the `&` separator and a batch file. The machine: an ASUS ROG Strix G512LI laptop on AC power (Windows power plan "Performance"), Intel Core i7-10750H (6 cores, 12 threads, x86-64), 31.8 GB of memory, Windows 11 Pro 10.0.26300 x64, with Smart App Control on. The run used CPython 3.15.2, the python.org build (the `python` NuGet package, installed under `%LOCALAPPDATA%\Programs\python-lab\3.15.2\`), the same release as the macOS lab. Its `python.exe` carries a valid Authenticode signature of the Python Software Foundation and started normally under Smart App Control, while uv's `python3.15.exe` launcher in `%USERPROFILE%\.local\bin`, which carries no signature, was blocked on the same machine ("An Application Control policy has blocked this file", checked again on 2026-12-02). That matches Microsoft's description: Smart App Control blocks unknown unsigned code by default and still lets an app run when it is signed with a certificate from a certificate authority (CA) in the Trusted Root Program ✅[^sac]. A first run earlier the same day, in CPython 3.12.7 (python.org build, through pyenv-win), printed the same lines apart from the version line, which the output below keeps as its second line. Command: `python -I probe_security_windows.py`, where `python` is the 3.15.2 `python.exe` named above (for the first run, the pyenv-win `python`); the Windows commands below use `python` the same way.

```python
"""Windows probes for python/best-practices/security.md: PY-S6 (shells) and PY-S10, PY-S11 (file modes).
All payloads are harmless and confined to a temporary folder. Run: python -I probe_security_windows.py"""
import os, shlex, stat, subprocess, sys, tempfile
from pathlib import Path

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version, "|", sys.platform, "| COMSPEC:", os.environ.get("COMSPEC"))
work = Path(tempfile.mkdtemp(prefix="seclab-"))
print("umask was:", oct(os.umask(0o022)))
(work / "report.txt").write_text("quarterly numbers\n")

head("PY-S6 shell=True runs cmd.exe: which separators inject")
for name in ("report.txt; echo INJECTED", "report.txt & echo INJECTED"):
    r = subprocess.run(f"type {name}", shell=True, cwd=work, capture_output=True, text=True)
    print(f"shell=True   {name!r:30s} stdout: {r.stdout.split()} | stderr: {r.stderr.strip()[-60:]!r}")
    r = subprocess.run(f"type {shlex.quote(name)}", shell=True, cwd=work, capture_output=True, text=True)
    print(f"shlex.quote  {shlex.quote(name)!r:30s} stdout: {r.stdout.split()} | stderr: {r.stderr.strip()[-60:]!r}")
    r = subprocess.run(["findstr", "/n", ".", name], cwd=work, capture_output=True, text=True)
    print(f"list, .exe   {name!r:30s} stdout: {r.stdout.split()} | stderr: {r.stderr.strip()[-60:]!r}")

head("PY-S6 a batch file started with a list of arguments")
(work / "show.bat").write_text("@echo arg1=[%1]\r\n")
for arg in ("plain", "x & echo INJECTED", '"x & echo INJECTED"'):
    try:
        r = subprocess.run([str(work / "show.bat"), arg], cwd=work, capture_output=True, text=True)
        print(f"list args {arg!r:24s} stdout: {r.stdout.split()} | stderr: {r.stderr.strip()[-60:]!r}")
    except Exception as e:
        print(f"list args {arg!r:24s} {type(e).__name__}: {e}")

head("PY-S10 and PY-S11 file modes on NTFS (umask set to 022)")
fd, p1 = tempfile.mkstemp(dir=work); os.close(fd)
with tempfile.NamedTemporaryFile(dir=work, delete=False) as nt: p2 = nt.name
p3 = tempfile.mkdtemp(dir=work)
p4 = work / "plain-open.txt"; p4.write_text("x")
fd = os.open(work / "secret.key", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600); os.close(fd)
fd = os.open(work / "readonly.key", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o400); os.close(fd)
p5 = work / "chmod-600.txt"; p5.write_text("x"); os.chmod(p5, 0o600)
for label, p in (("mkstemp", p1), ("NamedTemporaryFile", p2), ("mkdtemp", p3), ("open('w')", p4),
                 ("os.open(..., 0o600)", work / "secret.key"), ("os.open(..., 0o400)", work / "readonly.key"), ("chmod 0o600", p5)):
    print(f"{label:22s} {stat.filemode(os.stat(p).st_mode)}")
r = subprocess.run(["icacls", str(work / "secret.key")], capture_output=True, text=True)
print("icacls secret.key:", " ; ".join(l.strip() for l in r.stdout.splitlines() if l.strip() and "Successfully" not in l))
r = subprocess.run(["icacls", str(work / "plain-open.txt")], capture_output=True, text=True)
print("icacls plain-open.txt:", " ; ".join(l.strip() for l in r.stdout.splitlines() if l.strip() and "Successfully" not in l))
```

Output of CPython 3.15.2. The user's temporary folder, printed in full by `icacls`, is shortened here to `%TEMP%\seclab-…`. The second line is the first line of the 3.12.7 run; every other line of that run was the same:

```text
3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)] | win32 | COMSPEC: C:\WINDOWS\system32\cmd.exe
3.12.7 (tags/v3.12.7:0b05ead, Oct  1 2024, 03:06:41) [MSC v.1941 64 bit (AMD64)] | win32 | COMSPEC: C:\WINDOWS\system32\cmd.exe
umask was: 0o0

== PY-S6 shell=True runs cmd.exe: which separators inject
shell=True   'report.txt; echo INJECTED'    stdout: ['quarterly', 'numbers'] | stderr: 'e file specified.\nError occurred while processing: INJECTED.'
shlex.quote  "'report.txt; echo INJECTED'"  stdout: [] | stderr: " file specified.\nError occurred while processing: INJECTED'."
list, .exe   'report.txt; echo INJECTED'    stdout: [] | stderr: 'FINDSTR: Cannot open report.txt; echo INJECTED'
shell=True   'report.txt & echo INJECTED'   stdout: ['quarterly', 'numbers', 'INJECTED'] | stderr: ''
shlex.quote  "'report.txt & echo INJECTED'" stdout: ["INJECTED'"] | stderr: 'The system cannot find the file specified.'
list, .exe   'report.txt & echo INJECTED'   stdout: [] | stderr: 'FINDSTR: Cannot open report.txt & echo INJECTED'

== PY-S6 a batch file started with a list of arguments
list args 'plain'                  stdout: ['arg1=[plain]'] | stderr: ''
list args 'x & echo INJECTED'      stdout: ['arg1=["x', '&', 'echo', 'INJECTED"]'] | stderr: ''
list args '"x & echo INJECTED"'    stdout: ['arg1=["\\"x]', 'INJECTED\\""'] | stderr: ''

== PY-S10 and PY-S11 file modes on NTFS (umask set to 022)
mkstemp                -rw-rw-rw-
NamedTemporaryFile     -rw-rw-rw-
mkdtemp                drwxrwxrwx
open('w')              -rw-rw-rw-
os.open(..., 0o600)    -rw-rw-rw-
os.open(..., 0o400)    -r--r--r--
chmod 0o600            -rw-rw-rw-
icacls secret.key: %TEMP%\seclab-…\secret.key NT AUTHORITY\SYSTEM:(I)(F) ; BUILTIN\Administrators:(I)(F) ; OWNER RIGHTS:(I)(F)
icacls plain-open.txt: %TEMP%\seclab-…\plain-open.txt NT AUTHORITY\SYSTEM:(I)(F) ; BUILTIN\Administrators:(I)(F) ; OWNER RIGHTS:(I)(F)
```

What it shows ✅[^lab-windows]:
- **`;` versus `&`:** `cmd.exe` does not treat `;` as a command separator. With `shell=True`, `type` read `report.txt`, then failed on `echo` and `INJECTED` as file names, and nothing was injected. `&` is the separator that injects: `shell=True` printed `INJECTED`. A payload tested only with `;` therefore says nothing about Windows (`PY-S6`).
- **`shlex.quote`:** it wrapped the name in single quotes, which `cmd.exe` does not treat as quoting, so the `&` payload still ran `echo INJECTED'` (`PY-S6`).
- **Argument lists:** with `findstr`, an `.exe`, the whole string reached the program as one file name, for both payloads (`PY-S6`).
- **Batch files:** a batch file started with a list of arguments received `x & echo INJECTED` as one quoted argument, so nothing ran. But an argument containing its own double quotes, `"x & echo INJECTED"`, broke out: the batch file printed `arg1=["\"x]`, and `cmd.exe` then ran `echo INJECTED\""`. This is the documented risk of batch files receiving untrusted arguments (`PY-S6`).
- **File modes:** on NTFS every file showed `-rw-rw-rw-` and the folder `drwxrwxrwx`, whatever the requested mode and the umask. The only mode bit that took effect was the write bit: `os.open(…, 0o400)` created a read-only file. Every test file carried only the access entries it inherited from its folder (`SYSTEM`, `Administrators`, `OWNER RIGHTS`). On Windows, a secret file is private only when its folder's access list makes it so (`PY-S10`, `PY-S11`).

#### Windows run of the full security probe (2026-12-02)

`probe_security.py` from the top of this section, run on the same Windows machine with the same CPython 3.15.2 build: `python -I probe_security_win.py`, from a folder under `%TEMP%`. The changes are the ones Windows needs (no `/tmp`, no `cat` or `true`, a standard-library check that does not look for `lib/python`), plus two added blocks that try Windows path forms on archives and on the path check:

```diff
--- probe_security.py
+++ probe_security_win.py
@@ -2 +2 @@
-Run: run.sh python3.15 probe_security.py"""
+Windows adaptation of probe_security.py. Run: python -I probe_security_win.py"""
@@ -9 +9 @@
-work = Path(tempfile.mkdtemp(prefix="seclab-", dir="/tmp/pylab"))
+work = Path(tempfile.mkdtemp(prefix="seclab-"))     # the user's temporary folder (%TEMP%)
@@ -55 +55 @@
-r = subprocess.run(f"cat {name}", shell=True, cwd=work, capture_output=True, text=True)
+r = subprocess.run(f"type {name}", shell=True, cwd=work, capture_output=True, text=True)
@@ -57 +57 @@
-r = subprocess.run(["cat", name], cwd=work, capture_output=True, text=True)
+r = subprocess.run(["findstr", ".", name], cwd=work, capture_output=True, text=True)
@@ -59 +59 @@
-r = subprocess.run(f"cat {shlex.quote(name)}", shell=True, cwd=work, capture_output=True, text=True)
+r = subprocess.run(f"type {shlex.quote(name)}", shell=True, cwd=work, capture_output=True, text=True)
@@ -85,0 +86,24 @@
+# Windows addition: member names with backslashes, drive letters and UNC prefixes
+win_names = ("..\\escape-bs.txt", "C:/abs-drive.txt", "C:\\abs-drive-bs.txt", "D:rel-drive.txt", "//server/share/unc.txt", "\\\\server\\share\\unc-bs.txt")
+wtar = work / "evil-win.tar"
+with tarfile.open(wtar, "w") as tf:
+    for member_name in win_names:
+        info = tarfile.TarInfo(member_name); info.size = 1; tf.addfile(info, io.BytesIO(b"x"))
+for i, member in enumerate(win_names):
+    dest = work / f"wout-{i}"; dest.mkdir()
+    with tarfile.open(wtar) as tf:
+        try:
+            tf.extract(member, dest)
+            print(f"tar {member!r:28s} -> {[str(p.relative_to(work)) for p in dest.rglob('*')]}")
+        except (tarfile.FilterError, ValueError, OSError) as e:
+            print(f"tar {member!r:28s} -> {type(e).__name__}: {e}")
+wzp = work / "evil-win.zip"
+with zipfile.ZipFile(wzp, "w") as zf:
+    for member_name in win_names: zf.writestr(member_name, "x")
+wzdest = work / "wzip-out"; wzdest.mkdir()
+with zipfile.ZipFile(wzp) as zf:
+    print("zip names as stored:", zf.namelist())
+    zf.extractall(wzdest)
+print("zip extractall wrote:", sorted(str(p.relative_to(work)) for p in wzdest.rglob("*")))
+outside = [work / "escape-bs.txt", Path("C:/abs-drive.txt"), Path("C:/abs-drive-bs.txt"), Path("D:/rel-drive.txt"), Path(os.path.abspath("D:rel-drive.txt"))]
+print("anything written outside the destinations:", sorted({str(p) for p in outside if p.exists()}))
@@ -92,0 +117,10 @@
+# Windows addition: drive letters, backslashes and UNC paths, checked against the resolved base
+wbase = Path("C:/srv/files")
+print("resolved base:", wbase.resolve())
+for user in ("reports\\q3.pdf", "..\\..\\Windows\\win.ini", "C:/Windows", "C:\\Windows", "/Windows", "C:x", "D:x",
+             "\\\\server\\share\\x", "//server/share/x"):
+    joined = wbase / user
+    unc = joined.drive.startswith("\\\\")
+    inside = (joined if unc else joined.resolve()).is_relative_to(wbase.resolve())
+    print(f"{user!r:26s} base / user = {str(joined):26s} os.path.join = {os.path.join(str(wbase), user):26s}"
+          f" inside base: {inside}{' (UNC, not resolved)' if unc else ''}")
@@ -141 +175 @@
-(app / "main.py").write_text("import random\nprint('  random from:', 'stdlib' if 'lib/python' in random.__file__ else random.__file__)\n")
+(app / "main.py").write_text("import os, random\nprint('  random from:', 'stdlib' if os.path.dirname(random.__file__) == os.path.dirname(os.__file__) else random.__file__)\n")
@@ -152 +186 @@
-subprocess.run(["true"])
+subprocess.run(["cmd", "/c", "exit", "0"])
```

The UNC paths are not resolved, so that the check makes no network lookup for the host `server`. The sections `PY-S1` to `PY-S5`, `PY-S12`, `PY-S14`, `PY-S17` and `PY-S18` printed the same lines as the macOS output above. The first line and the sections that differ, with the user's temporary folder shortened to `%TEMP%` and the random folder suffix to `seclab-…`:

```text
3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]

== PY-S6 shell=True with untrusted text
shell=True stdout: ['quarterly', 'numbers'] | stderr: ror occurred while processing: INJECTED.
list args stdout: [] | stderr: FINDSTR: Cannot open report.txt; echo INJECTED
shlex.quote stdout: [] | stderr: The system cannot find the file specified.
Error occurred while processing: 'report.txt.
The system cannot find the file specified.
Error occurred while processing: echo.
The system cannot find the file specified.
Error occurred while processing: INJECTED'.

== PY-S7 archive extraction
TarFile.extraction_filter default: None
tar 'ok.txt'         -> ['out-ok.txt\\ok.txt']
tar '../escape.txt'  -> OutsideDestinationError: '../escape.txt' would be extracted to '%TEMP%\\seclab-…\\escape.txt', which is outside the destination
tar '/abs.txt'       -> ['out-abs.txt\\abs.txt']
tar 'link'           -> LinkOutsideDestinationError: 'link' would link to '%TEMP%\\outside', which is outside the destination
zip extractall wrote: ['zip-out\\abs.txt', 'zip-out\\escape.txt']
anything written outside the destinations: []
tar '..\\escape-bs.txt'          -> OutsideDestinationError: '..\\escape-bs.txt' would be extracted to '%TEMP%\\seclab-…\\escape-bs.txt', which is outside the destination
tar 'C:/abs-drive.txt'           -> AbsolutePathError: member 'C:/abs-drive.txt' has an absolute path
tar 'C:\\abs-drive-bs.txt'       -> AbsolutePathError: member 'C:\\abs-drive-bs.txt' has an absolute path
tar 'D:rel-drive.txt'            -> ValueError: Paths don't have the same drive
tar '//server/share/unc.txt'     -> ['wout-4\\server', 'wout-4\\server\\share', 'wout-4\\server\\share\\unc.txt']
tar '\\\\server\\share\\unc-bs.txt' -> ['wout-5\\server', 'wout-5\\server\\share', 'wout-5\\server\\share\\unc-bs.txt']
zip names as stored: ['../escape-bs.txt', 'C:/abs-drive.txt', 'C:/abs-drive-bs.txt', 'D:rel-drive.txt', '//server/share/unc.txt', '//server/share/unc-bs.txt']
zip extractall wrote: ['wzip-out\\abs-drive-bs.txt', 'wzip-out\\abs-drive.txt', 'wzip-out\\escape-bs.txt', 'wzip-out\\rel-drive.txt', 'wzip-out\\unc-bs.txt', 'wzip-out\\unc.txt']
anything written outside the destinations: []

== PY-S8 path traversal
'reports/q3.pdf'   base / user = \srv\files\reports\q3.pdf  resolved inside base: False
'../etc/passwd'    base / user = \srv\files\..\etc\passwd   resolved inside base: False
'/etc/passwd'      base / user = \etc\passwd                resolved inside base: False
os.path.join('/srv/files', '/etc/passwd') = /etc/passwd
resolved base: C:\srv\files
'reports\\q3.pdf'          base / user = C:\srv\files\reports\q3.pdf os.path.join = C:\srv\files\reports\q3.pdf inside base: True
'..\\..\\Windows\\win.ini' base / user = C:\srv\files\..\..\Windows\win.ini os.path.join = C:\srv\files\..\..\Windows\win.ini inside base: False
'C:/Windows'               base / user = C:\Windows                 os.path.join = C:/Windows                 inside base: False
'C:\\Windows'              base / user = C:\Windows                 os.path.join = C:\Windows                 inside base: False
'/Windows'                 base / user = C:\Windows                 os.path.join = C:/Windows                 inside base: False
'C:x'                      base / user = C:\srv\files\x             os.path.join = C:\srv\files\x             inside base: True
'D:x'                      base / user = D:x                        os.path.join = D:x                        inside base: False
'\\\\server\\share\\x'     base / user = \\server\share\x           os.path.join = \\server\share\x           inside base: False (UNC, not resolved)
'//server/share/x'         base / user = \\server\share\x           os.path.join = //server/share/x           inside base: False (UNC, not resolved)

== PY-S10 and PY-S11 file modes of temporary and secret files (umask 022)
mkstemp                -rw-rw-rw-
NamedTemporaryFile     -rw-rw-rw-
mkdtemp                drwxrwxrwx
open('w')              -rw-rw-rw-
os.open(..., 0o600)    -rw-rw-rw-

== PY-S13 TLS defaults
CERT_REQUIRED | check_hostname: True | minimum_version: TLSv1_2 | OpenSSL 3.5.9 29 Sep 2026
unverified context: CERT_NONE

== PY-S15 limits against oversized input
int max str digits: 4300
ValueError: Exceeds the limit (4300 digits) for integer string conversion: value has 5000 digits; use sys.s
json.loads nesting 100000: RecursionError: Stack overflow (used 2912 kB) while decoding a JSON array from a unicode string
json.loads nesting 1000000: RecursionError: Stack overflow (used 2912 kB) while decoding a JSON array from a unicode string

== PY-S16 safe path: a file next to the script can shadow a standard module
python3.15 (no flag): shadow random.py imported!   random from: %TEMP%\seclab-…\app\random.py
python3.15 -P  : random from: stdlib
python3.15 -I  : random from: stdlib
```

Two follow-ups ran the same day with the same interpreter. The JSON depth limit and the stack size `python.exe` reserves, `python -I json_depth_win.py`:

```python
"""PY-S15 on Windows: the deepest JSON nesting json.loads parses in the main thread, and the stack the executable reserves."""
import json, struct, sys

def parses(depth):
    try:
        json.loads("[" * depth + "]" * depth); return True
    except RecursionError:
        return False

def stack_reserve(exe):
    """SizeOfStackReserve from the PE optional header (PE32+)."""
    with open(exe, "rb") as f:
        data = f.read(4096)
    pe = struct.unpack_from("<I", data, 0x3C)[0]
    opt = pe + 24
    magic = struct.unpack_from("<H", data, opt)[0]
    assert magic == 0x20B, hex(magic)          # PE32+
    reserve, commit = struct.unpack_from("<QQ", data, opt + 72)
    return reserve, commit

print(sys.version.split()[0], sys.platform, "| python.exe stack reserve, commit (bytes):", stack_reserve(sys.executable))
lo, hi = 1_000, 100_000
assert parses(lo) and not parses(hi)
while hi - lo > 100:
    mid = (lo + hi) // 2
    lo, hi = (mid, hi) if parses(mid) else (lo, mid)
print(f"deepest nesting that parsed: about {lo:,} (fails at {hi:,})")
try:
    json.loads("[" * hi + "]" * hi)
except RecursionError as e:
    print("at", f"{hi:,}:", e)
```

```text
3.15.2 win32 | python.exe stack reserve, commit (bytes): (3000000, 4096)
deepest nesting that parsed: about 20,625 (fails at 20,722)
at 20,722: Stack overflow (used 2912 kB) while decoding a JSON array from a unicode string
```

Tar members with a drive but no root, extracted to a destination on drive `C:`, `python -I tar_drive_win.py`:

```python
"""PY-S7 on Windows: tar members with a drive but no root, extracted with the default ('data') filter
to a destination on drive C:. Payloads are 1-byte files inside a temporary folder."""
import io, os, sys, tarfile, tempfile
from pathlib import Path

work = Path(tempfile.mkdtemp(prefix="tardrive-"))
print(sys.version.split()[0], sys.platform, "| destination drive:", work.drive)
tar_path = work / "drive.tar"
names = ("C:rel-same.txt", "c:rel-same-lower.txt", "D:rel-other.txt")
with tarfile.open(tar_path, "w") as tf:
    for n in names:
        info = tarfile.TarInfo(n); info.size = 1; tf.addfile(info, io.BytesIO(b"x"))
for i, n in enumerate(names):
    dest = work / f"out-{i}"; dest.mkdir()
    with tarfile.open(tar_path) as tf:
        try:
            tf.extract(n, dest)
            print(f"extract {n!r:24s} -> {[str(p.relative_to(work)) for p in dest.rglob('*')]}")
        except Exception as e:
            print(f"extract {n!r:24s} -> {type(e).__name__} (FilterError: {isinstance(e, tarfile.FilterError)}): {e}")
dest = work / "all"; dest.mkdir()
with tarfile.open(tar_path) as tf:
    try:
        tf.extractall(dest)
        print("extractall ->", [str(p.relative_to(work)) for p in dest.rglob('*')])
    except Exception as e:
        print(f"extractall -> {type(e).__name__} (FilterError: {isinstance(e, tarfile.FilterError)}): {e};",
              "written before it:", [str(p.relative_to(work)) for p in dest.rglob('*')])
print("written outside:", [p for p in ("D:/rel-other.txt", os.path.abspath("D:rel-other.txt")) if os.path.exists(p)])
```

```text
3.15.2 win32 | destination drive: C:
extract 'C:rel-same.txt'         -> ['out-0\\rel-same.txt']
extract 'c:rel-same-lower.txt'   -> ['out-1\\rel-same-lower.txt']
extract 'D:rel-other.txt'        -> ValueError (FilterError: False): Paths don't have the same drive
extractall -> ValueError (FilterError: False): Paths don't have the same drive; written before it: ['all\\rel-same-lower.txt', 'all\\rel-same.txt']
written outside: []
```

The same script in CPython 3.12.7, where extraction without a `filter` argument still trusts the archive fully and warns. The script's folder is shortened to `…\`, and the folder that was the current folder of drive `D:` for the process, a repository checkout, to `D:\…\`; the stray 1-byte file was deleted after the run:

```text
…\tar_drive_win.py:17: DeprecationWarning: Python 3.14 will, by default, filter extracted tar archives and reject files or modify their metadata. Use the filter argument to control this behavior.
  tf.extract(n, dest)
…\tar_drive_win.py:24: DeprecationWarning: Python 3.14 will, by default, filter extracted tar archives and reject files or modify their metadata. Use the filter argument to control this behavior.
  tf.extractall(dest)
3.12.7 win32 | destination drive: C:
extract 'C:rel-same.txt'         -> ['out-0\\rel-same.txt']
extract 'c:rel-same-lower.txt'   -> ['out-1\\rel-same-lower.txt']
extract 'D:rel-other.txt'        -> []
extractall -> ['all\\rel-same-lower.txt', 'all\\rel-same.txt']
written outside: ['D:\\…\\rel-other.txt']
```

What differs from the macOS output ✅[^lab-windows]:
- **Shells (`PY-S6`):** with the `;` payload nothing was injected, because `cmd.exe` does not separate commands at `;`; the `&` payload of the shell probe above is the one that injects there. The argument list gave `findstr` the whole string as one file name. `shlex.quote` did not keep the name together: `cmd.exe` ignored its single quotes, and `type` reported `'report.txt`, `echo` and `INJECTED'` as three missing files.
- **Archives (`PY-S7`):** the four original members gave the macOS outcomes, with Windows paths in the messages. Of the added names, `..\escape-bs.txt` was refused with `OutsideDestinationError`, because the backslash is a separator on Windows, and `C:/abs-drive.txt` and `C:\abs-drive-bs.txt` with `AbsolutePathError`. Both UNC forms were extracted inside the destination as `server\share\…`, since the filter strips leading slashes, `/` and `os.sep` ✅[^tarfile]. `zipfile` stored the backslash names with forward slashes, and its `extractall` removed the drive letters, the UNC prefix and the `..` component, as its documentation describes ✅[^zipfile], so all six files landed directly in its destination. Nothing was written outside.
- **Names with a drive but no root (`PY-S7`):** the 3.15.2 `'data'` filter extracted `C:rel-same.txt` and `c:rel-same-lower.txt` inside a destination on drive `C:`, and `D:rel-other.txt` stopped extraction with a plain `ValueError` from `os.path.commonpath` ("Paths don't have the same drive"). That error is not a `tarfile.FilterError`, so code that catches only `FilterError` fails on it, and `extractall` had already written the two earlier members. The tarfile page served on 2026-12-02 (the 3.15.2 documentation) says the filter refuses a name with a drive, such as `C:foo`, with `AbsolutePathError`, under a note "Changed in version 3.15.2 (unreleased)" ✅[^tarfile]. The `v3.15.2` tag's filter tests only `os.path.isabs(name)` ✅[^tarfile-v3152], while the `3.15` branch also tests `os.path.splitdrive(name)[0]` ✅[^tarfile-315], so the released 3.15.2 does not yet refuse these names. In 3.12.7 without a filter, `D:rel-other.txt` was written into the current folder of drive `D:`, outside the destination.
- **Path checks (`PY-S8`):** on Windows `Path('/srv/files')` has no drive and `resolve()` adds one (`C:\srv\files\…`), so even `reports/q3.pdf` failed `is_relative_to(base)`: compare against `base.resolve()`, as the catalog does. Against `C:\srv\files`, `/Windows` kept the base's drive and became `C:\Windows`; `C:x`, a relative path on the same drive, stayed inside; `D:x`, `C:/Windows`, `C:\Windows` and both UNC forms replaced the base completely; `..\..\Windows\win.ini` escaped once resolved. `os.path.join` gave the same paths, keeping the separators it was given. This is the documented rule: a segment on another drive, or an absolute one (on Windows a drive plus a root), discards everything before it, while a rooted segment such as `\foo` keeps the drive ✅[^os-path] ✅[^pathlib].
- **File modes (`PY-S10`, `PY-S11`):** every file `-rw-rw-rw-` and the folder `drwxrwxrwx`, as in the shell and file-mode probe above.
- **TLS (`PY-S13`):** the same defaults (`CERT_REQUIRED`, host-name check, TLS 1.2 minimum), with OpenSSL 3.5.9, as in the Linux re-run container ✅[^rerun]; the macOS Homebrew build linked OpenSSL 4.1.0.
- **JSON depth (`PY-S15`):** 100,000 nested arrays already failed, after 2,912 kB of stack. `python.exe` reserves 3,000,000 bytes of main-thread stack, and about 20,600 levels was the deepest that parsed, against about 47,400 in the Linux container (8 MiB stack) and more than 100,000 on the macOS host (16 MiB stack) ✅[^rerun].
- **Safe path (`PY-S16`):** the same result: a `random.py` next to the script was imported without a flag and ignored with `-P` and `-I`. The child interpreter started with an empty environment (`env={}`) on Windows too.
- **Audit hooks (`PY-S17`):** the same events, `open` and `subprocess.Popen`, with `cmd /c exit 0` as the child.

### 4.9 Text, files and data formats (`PY-T`)

`python3.15 -I probe_text.py`:

```python
"""Text, files and data-format probes for python/best-practices/text-files-and-data-formats.md (PY-T).
Run: run.sh python3.15 probe_text.py"""
import csv, datetime, decimal, io, json, locale, os, struct, subprocess, sys, tempfile, textwrap, threading, time, tomllib, tracemalloc, unicodedata, warnings
from pathlib import Path

def head(tag): print(f"\n== {tag}", flush=True)
def run(code, *flags):
    r = subprocess.run([sys.executable, "-I", *flags, "-c", textwrap.dedent(code)], capture_output=True, text=True, cwd=work)
    return [l for l in (r.stdout + r.stderr).strip().splitlines() if l.strip()]
print(sys.version)
work = Path(tempfile.mkdtemp(prefix="textlab-", dir="/tmp/pylab"))

head("PY-T1 the default text encoding in 3.15, and EncodingWarning")
(work / "note.txt").write_text("café\n", encoding="utf-8")
print("open().encoding:", open(work / "note.txt").encoding, "| sys.flags.utf8_mode:", sys.flags.utf8_mode,
      "| locale.getpreferredencoding(False):", locale.getpreferredencoding(False))
print("-X warn_default_encoding:", run("open('note.txt').close()", "-X", "warn_default_encoding"))
print("-X utf8=0 -X warn_default_encoding:", run("print(open('note.txt').encoding)", "-X", "utf8=0", "-X", "warn_default_encoding"))

head("PY-T2 decoding with the wrong codec garbles text silently")
raw = "café".encode("utf-8")
print(raw, "->", raw.decode("latin-1"), "| strict utf-8:", raw.decode("utf-8"))

head("PY-T3 csv needs newline=''")
rows = [["id", "note"], ["1", "line one\r\nline two"]]
with open(work / "notes.csv", "w", newline="", encoding="utf-8") as f:
    csv.writer(f).writerows(rows)
for nl in ("", None):
    with open(work / "notes.csv", newline=nl, encoding="utf-8") as f:
        print(f"read with newline={nl!r}: {list(csv.reader(f))[1][1]!r}")

head("PY-T4 read() holds the whole file; iterating holds one line")
big = work / "big.log"
with open(big, "w", encoding="utf-8") as f:
    for i in range(500_000): f.write(f"2026-12-01T07:00:00 request {i:07d} status=200\n")
print("file size:", round(big.stat().st_size / 1e6, 1), "MB")
for label in ("f.read().splitlines()", "for line in f"):
    tracemalloc.start()
    with open(big, encoding="utf-8") as f:
        n = sum(1 for _ in f.read().splitlines()) if label.startswith("f.read") else sum(1 for _ in f)
    peak = tracemalloc.get_traced_memory()[1]; tracemalloc.stop()
    print(f"{label:24s} {n} lines, peak {peak / 1e6:6.1f} MB")

head("PY-T5 readers see half-written files unless the writer replaces atomically")
target = work / "state.json"
SIZE = 2_000_000
def write_direct(ch):
    with open(target, "w", encoding="ascii") as f:
        f.write(ch * SIZE)
def write_atomic(ch):
    fd, tmp = tempfile.mkstemp(dir=work, prefix=".state-")
    with os.fdopen(fd, "w", encoding="ascii") as f:
        f.write(ch * SIZE); f.flush(); os.fsync(f.fileno())
    os.replace(tmp, target)
for writer in (write_direct, write_atomic):
    write_atomic("A")
    stop = threading.Event(); torn = reads = 0
    def reader():
        global torn, reads
        while not stop.is_set():
            data = target.read_text(encoding="ascii"); reads += 1
            if len(data) != SIZE or len(set(data)) != 1: torn += 1
    t = threading.Thread(target=reader); t.start()
    end = time.perf_counter() + 1.5; k = 0
    while time.perf_counter() < end:
        writer("AB"[k % 2]); k += 1
    stop.set(); t.join()
    print(f"{writer.__name__:12s} writes={k:4d} reads={reads:5d} torn reads={torn}")

head("PY-T6 tomllib wants bytes")
(work / "app.toml").write_text('name = "shop"\nport = 8080\n', encoding="utf-8")
try:
    with open(work / "app.toml", encoding="utf-8") as f: tomllib.load(f)
except TypeError as e:
    print("TypeError:", e)
with open(work / "app.toml", "rb") as f: print(tomllib.load(f))

head("PY-T7 json output choices")
print(json.dumps({"name": "Zoë"}), json.dumps({"name": "Zoë"}, ensure_ascii=False))
print(json.dumps({"ratio": float("nan")}), end=" | ")
try:
    json.dumps({"ratio": float("nan")}, allow_nan=False)
except ValueError as e:
    print("allow_nan=False: ValueError:", e)
print(json.dumps({"b": 1, "a": [1, 2]}, sort_keys=True, indent=2).replace("\n", "\\n"))

head("PY-T8 Decimal from a string, not a float")
print(decimal.Decimal(0.1), "|", decimal.Decimal("0.1"))
print("0.1 + 0.2 == 0.3:", 0.1 + 0.2 == 0.3, "| Decimal:", decimal.Decimal("0.1") + decimal.Decimal("0.2") == decimal.Decimal("0.3"),
      "| sum([0.1] * 10) (Neumaier summation since 3.12):", sum([0.1] * 10), "| a running total:", __import__("functools").reduce(lambda x, y: x + y, [0.1] * 10))
price = decimal.Decimal("2.675")
print("round(2.675, 2):", round(2.675, 2), "| quantize HALF_EVEN:", price.quantize(decimal.Decimal("0.01")),
      "| HALF_UP:", price.quantize(decimal.Decimal("0.01"), rounding=decimal.ROUND_HALF_UP),
      "| Decimal('2.665') HALF_EVEN:", decimal.Decimal("2.665").quantize(decimal.Decimal("0.01")))

head("PY-T9 aware datetimes")
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always"); datetime.datetime.utcnow()
print([f"{x.category.__name__}: {str(x.message)[:70]}" for x in w])
now = datetime.datetime.now(datetime.UTC)
print("aware:", now.tzinfo, "| naive < aware:", end=" ")
try:
    datetime.datetime.now() < now
except TypeError as e:
    print("TypeError:", e)

head("PY-T10 struct: native alignment vs explicit byte order")
print("calcsize('@bi') =", struct.calcsize("@bi"), "| calcsize('<bi') =", struct.calcsize("<bi"),
      "| pack('>I', 1) =", struct.pack(">I", 1), "| pack('<I', 1) =", struct.pack("<I", 1))

head("PY-T11 compare user text after casefold and normalization")
a, b = "Straße", "STRASSE"
print("lower():", a.lower() == b.lower(), "| casefold():", a.casefold() == b.casefold())
nfc, nfd = "é", "e\u0301"
print("NFC vs NFD equal:", nfc == nfd, "| after normalize('NFC'):", unicodedata.normalize("NFC", nfc) == unicodedata.normalize("NFC", nfd), "| len:", len(nfc), len(nfd))

head("PY-T12 an unclosed file under -X dev")
print(run("data = open('note.txt').read()\nprint('read', len(data), 'chars')", "-X", "dev"))
print("without -X dev:", run("data = open('note.txt').read()\nprint('read', len(data), 'chars')"))
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-T1 the default text encoding in 3.15, and EncodingWarning
open().encoding: utf-8 | sys.flags.utf8_mode: 1 | locale.getpreferredencoding(False): utf-8
-X warn_default_encoding: ["<string>:1: EncodingWarning: 'encoding' argument not specified"]
-X utf8=0 -X warn_default_encoding: ['UTF-8', "<string>:1: EncodingWarning: 'encoding' argument not specified"]

== PY-T2 decoding with the wrong codec garbles text silently
b'caf\xc3\xa9' -> cafÃ© | strict utf-8: café

== PY-T3 csv needs newline=''
read with newline='': 'line one\r\nline two'
read with newline=None: 'line one\nline two'

== PY-T4 read() holds the whole file; iterating holds one line
file size: 23.5 MB
f.read().splitlines()    500000 lines, peak   71.3 MB
for line in f            500000 lines, peak    0.1 MB

== PY-T5 readers see half-written files unless the writer replaces atomically
write_direct writes= 355 reads=  370 torn reads=325
write_atomic writes=  47 reads=   81 torn reads=0

== PY-T6 tomllib wants bytes
TypeError: File must be opened in binary mode, e.g. use `open('foo.toml', 'rb')`
{'name': 'shop', 'port': 8080}

== PY-T7 json output choices
{"name": "Zo\u00eb"} {"name": "Zoë"}
{"ratio": NaN} | allow_nan=False: ValueError: Out of range float values are not JSON compliant: nan
{\n  "a": [\n    1,\n    2\n  ],\n  "b": 1\n}

== PY-T8 Decimal from a string, not a float
0.1000000000000000055511151231257827021181583404541015625 | 0.1
0.1 + 0.2 == 0.3: False | Decimal: True | sum([0.1] * 10) (Neumaier summation since 3.12): 1.0 | a running total: 0.9999999999999999
round(2.675, 2): 2.67 | quantize HALF_EVEN: 2.68 | HALF_UP: 2.68 | Decimal('2.665') HALF_EVEN: 2.66

== PY-T9 aware datetimes
['DeprecationWarning: datetime.datetime.utcnow() is deprecated and scheduled for removal in ']
aware: UTC | naive < aware: TypeError: can't compare offset-naive and offset-aware datetimes

== PY-T10 struct: native alignment vs explicit byte order
calcsize('@bi') = 8 | calcsize('<bi') = 5 | pack('>I', 1) = b'\x00\x00\x00\x01' | pack('<I', 1) = b'\x01\x00\x00\x00'

== PY-T11 compare user text after casefold and normalization
lower(): False | casefold(): True
NFC vs NFD equal: False | after normalize('NFC'): True | len: 1 2

== PY-T12 an unclosed file under -X dev
['read 5 chars', "<string>:1: ResourceWarning: unclosed file <_io.TextIOWrapper name='note.txt' mode='r' encoding='utf-8'>", 'ResourceWarning: Enable tracemalloc to get the object allocation traceback']
without -X dev: ['read 5 chars']
```

What it shows ✅[^lab]:
- In 3.15 `open()` defaults to UTF-8, and `-X warn_default_encoding` still emits `EncodingWarning` for a call without `encoding=` (`PY-T1`).
- Reading the CSV without `newline=''` turned the field's `\r\n` into `\n` (`PY-T3`).
- `read().splitlines()` peaked at 71.3 MB for a 23.5 MB file; iterating peaked at 0.1 MB (`PY-T4`).
- A reader saw 325 torn files in 370 reads while the writer overwrote the file in place, and 0 in 81 with `os.replace` (`PY-T5`).
- `round(2.675, 2)` gave 2.67 because the float is slightly below 2.675; `Decimal("2.675")` rounded to 2.68 (`PY-T8`).

### 4.10 Modules, packaging and projects (`PY-D`)

`python3.15 -I probe_projects.py` (the child interpreters use the flags shown in the script):

```python
"""Project-layout and import probes for python/best-practices/modules-packaging-and-projects.md (PY-D).
Run: run.sh python3.15 probe_projects.py"""
import importlib.resources, os, subprocess, sys, tempfile, textwrap, zipfile
from pathlib import Path

def head(tag): print(f"\n== {tag}", flush=True)
def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True); path.write_text(textwrap.dedent(text))
def run(args, cwd, env=None):
    r = subprocess.run([sys.executable, *args], cwd=cwd, capture_output=True, text=True, env=env if env is not None else {})
    out = (r.stdout + r.stderr).strip().splitlines()
    return r.returncode, out[-1] if out else ""
print(sys.version)
work = Path(tempfile.mkdtemp(prefix="projlab-", dir="/tmp/pylab"))

head("PY-D3 a flat layout imports the working tree; a src layout does not")
write(work / "flat/shop/__init__.py", "WHERE = 'working tree'\n")
write(work / "srcl/src/shop/__init__.py", "WHERE = 'working tree'\n")
for proj in ("flat", "srcl"):
    print(f"{proj:5s}:", run(["-E", "-s", "-c", "import shop; print('imported shop from the', shop.WHERE)"], work / proj))

head("PY-D5 code at module top level runs on import")
write(work / "tool/report.py", """\
    print("connecting to the database...")          # runs on every import
    def main():
        print("report done")
    """)
write(work / "tool/report_guarded.py", """\
    def main():
        print("connecting to the database...")
        print("report done")
    if __name__ == "__main__":
        main()
    """)
print("import report        :", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import report"], work / "tool"))
print("import report_guarded:", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import report_guarded; print('nothing ran')"], work / "tool"))
print("run as a script      :", run(["-I", "report_guarded.py"], work / "tool"))

head("PY-D6 relative imports need the package: run modules with -m")
write(work / "app/billing/__init__.py", "")
write(work / "app/billing/rates.py", "VAT = 0.2\n")
write(work / "app/billing/invoice.py", "from .rates import VAT\nprint('total with VAT:', 100 * (1 + VAT))\n")
print("python billing/invoice.py :", run(["-I", "billing/invoice.py"], work / "app"))
print("python -m billing.invoice :", run(["-m", "billing.invoice"], work / "app"))

head("PY-D7 a circular from-import fails; a module import does not")
write(work / "cyc/orders.py", "from customers import DEFAULT_TIER\nDEFAULT_STATUS = 'new'\n")
write(work / "cyc/customers.py", "from orders import DEFAULT_STATUS\nDEFAULT_TIER = 'basic'\n")
print("from-import cycle:", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import orders"], work / "cyc"))
write(work / "cyc2/orders.py", "import customers\nDEFAULT_STATUS = 'new'\ndef tier(): return customers.DEFAULT_TIER\n")
write(work / "cyc2/customers.py", "import orders\nDEFAULT_TIER = 'basic'\ndef status(): return orders.DEFAULT_STATUS\n")
print("module-import cycle:", run(["-I", "-c", "import sys; sys.path.insert(0, '.'); import orders; print(orders.tier(), orders.customers.status())"], work / "cyc2"))

head("PY-D8 package data from a zip: importlib.resources works, __file__ paths do not")
zpath = work / "datapkg.zip"
with zipfile.ZipFile(zpath, "w") as zf:
    zf.writestr("datapkg/__init__.py", "")
    zf.writestr("datapkg/defaults.json", '{"currency": "EUR"}')
sys.path.insert(0, str(zpath))
import datapkg
print("importlib.resources:", importlib.resources.files("datapkg").joinpath("defaults.json").read_text())
try:
    open(os.path.join(os.path.dirname(datapkg.__file__), "defaults.json")).read()
except OSError as e:
    print("__file__ path:", type(e).__name__)

head("PY-D10 import cost and lazy imports")
r = subprocess.run([sys.executable, "-I", "-X", "importtime", "-c", "import asyncio"], capture_output=True, text=True)
rows = [l for l in r.stderr.splitlines() if l.startswith("import time:")]
last = rows[-1].split("|")
print(f"modules imported for 'import asyncio': {len(rows) - 1}; asyncio cumulative: {last[1].strip()} us")
write(work / "lazy/cli.py", """\
    import sys
    lazy import asyncio
    print("asyncio loaded before use:", "asyncio" in sys.modules)
    if "--serve" in sys.argv:
        asyncio.run(asyncio.sleep(0))
        print("asyncio loaded after use:", "asyncio" in sys.modules)
    """)
print(subprocess.run([sys.executable, "-I", "cli.py"], cwd=work / "lazy", capture_output=True, text=True).stdout.strip().replace("\n", " | "))
print(subprocess.run([sys.executable, "-I", "cli.py", "--serve"], cwd=work / "lazy", capture_output=True, text=True).stdout.strip().replace("\n", " | "))

head("PY-D11 python -c puts the current directory first")
write(work / "shadow/json.py", "print('local json.py imported')\n")
print("python -c 'import json':", run(["-c", "import json; print(hasattr(json, 'dumps'))"], work / "shadow"))
print("python -I -c 'import json':", run(["-I", "-c", "import json; print(hasattr(json, 'dumps'))"], work / "shadow"))

head("PY-D13 a package with __main__.py runs with -m")
write(work / "runner/exporter/__init__.py", "")
write(work / "runner/exporter/__main__.py", "import sys\nprint('exporter main, argv:', sys.argv[1:])\n")
print(run(["-m", "exporter", "--dry-run"], work / "runner"))
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-D3 a flat layout imports the working tree; a src layout does not
flat : (0, 'imported shop from the working tree')
srcl : (1, "ModuleNotFoundError: No module named 'shop'")

== PY-D5 code at module top level runs on import
import report        : (0, 'connecting to the database...')
import report_guarded: (0, 'nothing ran')
run as a script      : (0, 'report done')

== PY-D6 relative imports need the package: run modules with -m
python billing/invoice.py : (1, 'ImportError: attempted relative import with no known parent package')
python -m billing.invoice : (0, 'total with VAT: 120.0')

== PY-D7 a circular from-import fails; a module import does not
from-import cycle: (1, "ImportError: cannot import name 'DEFAULT_STATUS' from partially initialized module 'orders' (most likely due to a circular import) (/private/tmp/pylab/projlab-m1yxmmok/cyc/orders.py)")
module-import cycle: (0, 'basic new')

== PY-D8 package data from a zip: importlib.resources works, __file__ paths do not
importlib.resources: {"currency": "EUR"}
__file__ path: NotADirectoryError

== PY-D10 import cost and lazy imports
modules imported for 'import asyncio': 146; asyncio cumulative: 38019 us
asyncio loaded before use: False
asyncio loaded before use: False | asyncio loaded after use: True

== PY-D11 python -c puts the current directory first
python -c 'import json': (0, 'False')
python -I -c 'import json': (0, 'True')

== PY-D13 a package with __main__.py runs with -m
(0, "exporter main, argv: ['--dry-run']")
```

What it shows ✅[^lab]: the flat layout imported `shop` from the working tree and the `src` layout did not (`PY-D3`); importing a module ran its top-level `print` (`PY-D5`); `python billing/invoice.py` failed with "attempted relative import with no known parent package" and `python -m billing.invoice` worked (`PY-D6`); a from-import cycle failed with "partially initialized module" while plain module imports worked (`PY-D7`); `importlib.resources` read a file inside a zip where a `__file__`-based path raised `NotADirectoryError` (`PY-D8`); `import asyncio` printed 146 `-X importtime` lines and `lazy import asyncio` left `asyncio` unloaded until first use (`PY-D10`); the 146 lines include the 25 modules that start-up imports anyway and lines for modules that were not loaded, such as the Windows-only `nt` and `msvcrt`: in a re-run, `import asyncio` itself added 115 modules to `sys.modules`, and with `lazy import asyncio` the count stayed at its start-up value until first use ✅[^rerun]; `python -c` imported a local `json.py` (`PY-D11`); `python -m exporter --dry-run` ran the package's `__main__.py` with its argument (`PY-D13`).

The checks that need pip ran in the container, because on the host `python3.15 -m venv` cannot bootstrap pip into a new environment (`python/python-lab-setup.md`): `docker run --rm --network none -v /private/tmp/pylab:/work -w /work python:3.15.2-slim python -I probe_projects_container.py`:

```python
"""PY-D1 and PY-D9, run in the python:3.15.2-slim container: on the lab host, venv cannot bootstrap pip (python/python-lab-setup.md).
Run: docker run --rm --network none -v /private/tmp/pylab:/work -w /work python:3.15.2-slim python probe_projects_container.py"""
import subprocess, sys, tempfile
from importlib.metadata import PackageNotFoundError, version

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version.split()[0])

head("PY-D1 one environment per project: python -m venv, then python -m pip inside it")
env = tempfile.mkdtemp(prefix="venv-")
subprocess.run([sys.executable, "-m", "venv", env], check=True)
py = f"{env}/bin/python"
print(subprocess.run([py, "-c", "import sys; print('inside the venv:', sys.prefix != sys.base_prefix)"],
                     capture_output=True, text=True).stdout.strip())
r = subprocess.run([py, "-m", "pip", "--version"], capture_output=True, text=True)
print("python -m pip in the venv:", r.stdout.split()[1], "| installs into the venv:", env in r.stdout)

head("PY-D9 the version comes from installed metadata")
print('version("pip") =', version("pip"))
try:
    version("not-installed-dist")
except PackageNotFoundError as e:
    print("missing:", type(e).__name__, e)
```

```text
3.15.2

== PY-D1 one environment per project: python -m venv, then python -m pip inside it
inside the venv: True
python -m pip in the venv: 26.2.2 | installs into the venv: True

== PY-D9 the version comes from installed metadata
version("pip") = 26.2.2
missing: PackageNotFoundError No package metadata was found for not-installed-dist
```

What it shows ✅[^lab-container]: `python -m venv` created an environment whose interpreter reported `sys.prefix != sys.base_prefix`, and `python -m pip` run from it was pip 26.2.2 installed inside the environment (`PY-D1`); `importlib.metadata.version("pip")` returned `26.2.2`, and a missing distribution raised `PackageNotFoundError` (`PY-D9`).

### 4.11 Testing, logging and debugging (`PY-Q`)

`python3.15 -I probe_testing.py` (child interpreters as shown):

```python
"""Testing, logging and debugging probes for python/best-practices/testing-logging-and-debugging.md (PY-Q).
Run: run.sh python3.15 probe_testing.py"""
import io, logging, logging.handlers, os, queue, subprocess, sys, tempfile, textwrap, time, timeit, unittest
from pathlib import Path
from unittest import mock

def head(tag): print(f"\n== {tag}", flush=True)
def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True); path.write_text(textwrap.dedent(text))
def run(args, cwd, env=None):
    r = subprocess.run([sys.executable, *args], cwd=cwd, capture_output=True, text=True, env=env if env is not None else {})
    return r.returncode, [l for l in (r.stdout + r.stderr).splitlines() if l.strip()]
print(sys.version)
work = Path(tempfile.mkdtemp(prefix="testlab-", dir="/tmp/pylab"))
sys.path.insert(0, str(work))

head("PY-Q1 warnings in tests: default vs -W error")
write(work / "legacy.py", """\
    import warnings
    def parse(s):
        warnings.warn("parse() is deprecated", DeprecationWarning, stacklevel=2)
        return int(s)
    """)
write(work / "test_legacy.py", """\
    import unittest, legacy
    class T(unittest.TestCase):
        def test_parse(self):
            self.assertEqual(legacy.parse("4"), 4)
    """)
for flags in ([], ["-W", "error::DeprecationWarning"]):
    code, out = run([*flags, "-m", "unittest", "-q", "test_legacy"], work)
    print(f"{' '.join(flags) or '(default)':28s} exit={code} | {[l for l in out if 'Warning' in l or l.startswith(('OK', 'FAILED'))]}")

head("PY-Q2 patch the name where it is looked up")
write(work / "rates.py", "def fetch_rate(currency):\n    raise RuntimeError('network call')\n")
write(work / "pricing.py", "from rates import fetch_rate\ndef price(amount, currency):\n    return amount * fetch_rate(currency)\n")
import pricing
with mock.patch("rates.fetch_rate", return_value=2.0):
    try:
        pricing.price(10, "EUR")
    except RuntimeError as e:
        print("patch('rates.fetch_rate'): the real function ran:", e)
with mock.patch("pricing.fetch_rate", return_value=2.0):
    print("patch('pricing.fetch_rate'):", pricing.price(10, "EUR"))

head("PY-Q3 autospec rejects calls the real function would reject")
with mock.patch("pricing.fetch_rate", return_value=2.0) as m:
    print("plain mock accepts a wrong call:", pricing.fetch_rate("EUR", "USD", retry=3))
with mock.patch("pricing.fetch_rate", autospec=True, return_value=2.0):
    try:
        pricing.fetch_rate("EUR", "USD", retry=3)
    except TypeError as e:
        print("autospec: TypeError:", e)
m = mock.Mock()
try:
    m.assret_called_once()
except AttributeError as e:
    print("misspelled assert method: AttributeError:", str(e)[:80])

head("PY-Q4 subTest keeps going; assertRaises as a context manager")
class Cases(unittest.TestCase):
    def test_parse(self):
        for text, expected in [("1", 1), ("x", None), ("3", 3), ("", None)]:
            with self.subTest(text=text):
                self.assertEqual(int(text), expected)
    def test_raises(self):
        with self.assertRaisesRegex(ValueError, "invalid literal"):
            int("x")
stream = io.StringIO()
result = unittest.TextTestRunner(stream=stream, verbosity=0).run(unittest.defaultTestLoader.loadTestsFromTestCase(Cases))
print("tests run:", result.testsRun, "| failures:", len(result.failures), "| errors:", len(result.errors),
      "| subtests reported:", [str(t).split(" ")[-1] for t, _ in result.errors])

head("PY-Q5 cleanups run even when setUp fails")
log = []
class Fixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup); self.addCleanup(log.append, "cleanup ran")
        raise RuntimeError("setUp failed half-way")
    def tearDown(self): log.append("tearDown ran")
    def test_x(self): pass
unittest.TextTestRunner(stream=io.StringIO()).run(unittest.defaultTestLoader.loadTestsFromTestCase(Fixture))
print(log)

head("PY-Q6 set order of strings depends on the hash seed")
for seed in ("1", "2"):
    code, out = run(["-c", "print(list({'apple', 'banana', 'cherry', 'date'}))"], work, env={"PYTHONHASHSEED": seed})
    print(f"PYTHONHASHSEED={seed}:", out[0])
import random
print("random.Random(7) twice:", random.Random(7).random() == random.Random(7).random())

head("PY-Q8 the cost of an f-string in a disabled debug call")
class Expensive:
    calls = 0
    def __str__(self): Expensive.calls += 1; return "expensive"
logger = logging.getLogger("probe"); logger.setLevel(logging.INFO); logger.propagate = False
obj = Expensive()
for label, stmt in (("f-string", lambda: logger.debug(f"state {obj}")), ("%-arguments", lambda: logger.debug("state %s", obj))):
    Expensive.calls = 0
    t = min(timeit.repeat(stmt, number=100_000, repeat=3)) / 100_000
    print(f"{label:12s} {t * 1e9:6.0f} ns per disabled call, __str__ called {Expensive.calls} times")
print("isEnabledFor(DEBUG):", logger.isEnabledFor(logging.DEBUG))

head("PY-Q9 logger.exception records the traceback")
buf = io.StringIO(); h = logging.StreamHandler(buf); h.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
logger.addHandler(h)
try:
    {}["missing"]
except KeyError:
    logger.exception("order lookup failed")
print([l for l in buf.getvalue().splitlines() if l and not l.startswith("  ")])
logger.removeHandler(h)

head("PY-Q10 a slow handler blocks the caller; QueueHandler does not")
class SlowHandler(logging.Handler):
    def emit(self, record): time.sleep(0.005)
for mode in ("direct", "queued"):
    lg = logging.getLogger(f"slow.{mode}"); lg.propagate = False; lg.setLevel(logging.INFO)
    if mode == "direct":
        lg.addHandler(SlowHandler()); listener = None
    else:
        q = queue.SimpleQueue(); lg.addHandler(logging.handlers.QueueHandler(q))
        listener = logging.handlers.QueueListener(q, SlowHandler()); listener.start()
    t0 = time.perf_counter()
    for i in range(100): lg.info("request %d", i)
    t_calls = time.perf_counter() - t0
    if listener: listener.stop()
    print(f"{mode:7s} 100 log calls took {t_calls * 1000:7.1f} ms in the caller")

head("PY-Q11 faulthandler dumps a hung program's stack")
write(work / "hang.py", """\
    import faulthandler, time
    faulthandler.dump_traceback_later(0.3, exit=True)
    def wait_for_lock():
        time.sleep(5)
    wait_for_lock()
    """)
code, out = run(["-I", "hang.py"], work)
print("exit:", code, "|", [l.strip() for l in out][:4])

head("PY-Q12 PYTHONBREAKPOINT=0 turns breakpoint() into a no-op")
code, out = run(["-c", "breakpoint(); print('continued past breakpoint()')"], work, env={"PYTHONBREAKPOINT": "0"})
print(code, out)

head("PY-Q13 doctest checks the examples in docstrings")
write(work / "money.py", '''\
    def cents(amount):
        """Convert an amount in euros to cents.

        >>> cents(1.15)
        115
        """
        return int(amount * 100)
    ''')
code, out = run(["-I", "-m", "doctest", "money.py"], work)
print("exit:", code, "|", [l for l in out if l.startswith(("Expected", "Got", "    1", "***Test Failed"))], out[out.index("Got:") + 1].strip() if "Got:" in out else "")

head("PY-Q14 unittest --durations lists the slowest tests")
write(work / "test_speed.py", """\
    import time, unittest
    class T(unittest.TestCase):
        def test_fast(self): pass
        def test_slow(self): time.sleep(0.3)
    """)
code, out = run(["-E", "-s", "-m", "unittest", "--durations", "1", "test_speed"], work)   # not -I: unittest must import test_speed from the current folder
print([l for l in out if "Slowest" in l or "test_slow" in l])
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)]

== PY-Q1 warnings in tests: default vs -W error
(default)                    exit=0 | ['/private/tmp/pylab/testlab-jm2tvtrl/test_legacy.py:4: DeprecationWarning: parse() is deprecated', 'OK']
-W error::DeprecationWarning exit=1 | ['    warnings.warn("parse() is deprecated", DeprecationWarning, stacklevel=2)', 'DeprecationWarning: parse() is deprecated', 'FAILED (errors=1)']

== PY-Q2 patch the name where it is looked up
patch('rates.fetch_rate'): the real function ran: network call
patch('pricing.fetch_rate'): 20.0

== PY-Q3 autospec rejects calls the real function would reject
plain mock accepts a wrong call: 2.0
autospec: TypeError: too many positional arguments
misspelled assert method: AttributeError: 'assret_called_once' is not a valid assertion. Use a spec for the mock if 'assre

== PY-Q4 subTest keeps going; assertRaises as a context manager
tests run: 2 | failures: 0 | errors: 2 | subtests reported: ["(text='x')", "(text='')"]

== PY-Q5 cleanups run even when setUp fails
['cleanup ran']

== PY-Q6 set order of strings depends on the hash seed
PYTHONHASHSEED=1: ['cherry', 'date', 'apple', 'banana']
PYTHONHASHSEED=2: ['apple', 'banana', 'date', 'cherry']
random.Random(7) twice: True

== PY-Q8 the cost of an f-string in a disabled debug call
f-string        274 ns per disabled call, __str__ called 300000 times
%-arguments     107 ns per disabled call, __str__ called 0 times
isEnabledFor(DEBUG): False

== PY-Q9 logger.exception records the traceback
['ERROR order lookup failed', 'Traceback (most recent call last):', "KeyError: 'missing'"]

== PY-Q10 a slow handler blocks the caller; QueueHandler does not
direct  100 log calls took   605.8 ms in the caller
queued  100 log calls took     1.0 ms in the caller

== PY-Q11 faulthandler dumps a hung program's stack
exit: 1 | ['Timeout (0:00:00.300000)!', 'Thread 0x00000001ff19e080 (most recent call first):', 'File "/private/tmp/pylab/testlab-jm2tvtrl/hang.py", line 4 in wait_for_lock', 'File "/private/tmp/pylab/testlab-jm2tvtrl/hang.py", line 5 in <module>']

== PY-Q12 PYTHONBREAKPOINT=0 turns breakpoint() into a no-op
0 ['continued past breakpoint()']

== PY-Q13 doctest checks the examples in docstrings
exit: 1 | ['Expected:', '    115', 'Got:', '    114', '***Test Failed*** 1 failure.'] 114

== PY-Q14 unittest --durations lists the slowest tests
['Slowest test durations', '0.300s     test_slow (test_speed.T.test_slow)']
```

What it shows ✅[^lab]: `-W error::DeprecationWarning` turned a printed warning into a test error; patching `rates.fetch_rate` did not affect `pricing`, which had imported the name; `autospec` rejected a call with too many arguments; a misspelled `assret_called_once` raised `AttributeError`; all four subtests ran although two raised `ValueError` (counted as errors, not failures); a cleanup ran although `setUp` failed; the set order changed with `PYTHONHASHSEED`; a disabled `logger.debug(f"…")` called `__str__` 300,000 times while `%s` arguments called it 0 times, and cost 259–283 ns (nanoseconds) per call against 97–107 ns over the three runs; a queue cut 100 calls to a 5 ms handler from 606–611 ms to 0.8–1.5 ms in the caller; `faulthandler` printed the hung function's stack after 0.3 s.

### 4.12 Native Windows runs (2026-12-02)

The behaviour probes of §4.1 to §4.11 ran natively on Windows 11 x64 on 2026-12-02, twice each, with the python.org builds of CPython 3.15.2: the default build for every probe, and the free-threaded `python3.15t.exe` as well for `probe_specialize.py` and `probe_memory.py`. Method, Windows copies and runner are in §2.2. Each output was compared line by line with the macOS output printed for the same probe above ✅[^lab-win-native]:

| Probe | Windows against macOS (both runs) |
|---|---|
| `probe_idioms.py`, `probe_oo.py` with `-OO` (§4.1), `probe_functions.py` (§4.2), `probe_classes.py`, `probe_frozen.py`, `probe_radd.py` (§4.3), `probe_errors.py` (§4.4), `probe_typing.py` (§4.5), `probe_builtins.py`, `probe_specialize.py` on both builds (§4.6), `probe_memory.py` on both builds (§4.7) | The same lines, apart from the version line, file paths (full Windows paths where macOS printed `/private/tmp/pylab/…` or a bare file name), object addresses and printed times. `probe_functions.py` cuts its `PicklingError` line at a fixed length, so the longer Windows address pushed the final `>` off the line |
| `probe_xml.py` (§4.8) | The same lines apart from the time: the billion-laughs document stopped at the amplification limit and the external entity was not fetched, natively on the python.org build's Expat 2.9.0, where macOS needed the container |
| `probe_text.py` (§4.9) | Three differences, below: `PY-T1`, `PY-T4` and `PY-T5`. Every other section printed the macOS lines |
| `probe_projects.py` (§4.10) | `PY-D8`'s `__file__` path inside the zip raised `FileNotFoundError` instead of `NotADirectoryError`. `PY-D10` printed 148 `-X importtime` lines instead of 146 |
| `probe_projects_container.py` (§4.10) | The macOS host could not run it (its `venv` cannot bootstrap pip); natively on Windows it printed the container's lines: the environment's interpreter reported `sys.prefix != sys.base_prefix`, and pip 26.2.2 ran from inside it |
| `probe_testing.py` (§4.11) | The same lines apart from paths, times and the thread id format of `faulthandler` (`Thread 0x00003e6c` against `Thread 0x00000001ff19e080`), except `PY-Q13`, whose doctest printed nothing: `exit: 1 | []` (below) |

The three `probe_text.py` differences: the lines from a run of the Windows copy by hand, then the `PY-T5` lines of the second runner pass (its `PY-T1` and `PY-T4` lines were the same as in the first block):

```text
-X utf8=0 -X warn_default_encoding: ['cp1252', "<string>:1: EncodingWarning: 'encoding' argument not specified"]
file size: 24.0 MB
f.read().splitlines()    500000 lines, peak   72.1 MB
for line in f            500000 lines, peak    0.2 MB
write_direct writes=  78 reads=   94 torn reads=83
write_direct writes that raised: 0 []
write_atomic writes=  19 reads=   18 torn reads=0
write_atomic writes that raised: 19 ['PermissionError [WinError 5]']
```

```text
write_direct writes=  61 reads=  246 torn reads=237
write_direct writes that raised: 0 []
write_atomic writes=  50 reads=    4 torn reads=0
write_atomic writes that raised: 1 ['PermissionError [WinError 5]']
Exception in thread Thread-6 (reader):
PermissionError: [Errno 13] Permission denied: '%TEMP%\\textlab-v82wh9og\\state.json'
```

The second block keeps only the `PY-T5` lines and the last line of the reader thread's traceback, with the user's temporary folder shortened to `%TEMP%`. The first runner pass ran the original script, which printed `write_direct writes=  98 reads=  437 torn reads=426` and then hung at `write_atomic` (§2.2).

Why `os.replace` failed, `python -I replace_open_win.py`:

```python
"""PY-T5 on Windows: os.replace onto a file that another handle holds open, and the same after it is closed.
Payloads are small files in a temporary folder. Run: python -I replace_open_win.py"""
import os, sys, tempfile
from pathlib import Path

print(sys.version.split()[0], "|", sys.platform)
work = Path(tempfile.mkdtemp(prefix="replacelab-"))
target = work / "state.json"
target.write_text("old", encoding="ascii")


def attempt(label):
    fd, tmp = tempfile.mkstemp(dir=work, prefix=".state-")
    with os.fdopen(fd, "w", encoding="ascii") as f:
        f.write("new")
    try:
        os.replace(tmp, target)
        print(f"{label:44s} os.replace: ok, target now {target.read_text(encoding='ascii')!r}")
    except OSError as e:
        print(f"{label:44s} os.replace: {type(e).__name__} [WinError {e.winerror}] {e.strerror}; temp file left: {os.path.exists(tmp)}")
        os.remove(tmp)


with open(target, encoding="ascii") as reader:
    attempt("target open for reading (open(), 'r')")
with open(target, "rb") as reader:
    attempt("target open for reading (open(), 'rb')")
fd = os.open(target, os.O_RDONLY)
attempt("target open for reading (os.open)")
os.close(fd)
attempt("no other handle open")
target.write_text("old", encoding="ascii")
with open(target, encoding="ascii") as reader:
    try:
        os.remove(target); print("os.remove while open: ok")
    except OSError as e:
        print(f"os.remove while open: {type(e).__name__} [WinError {e.winerror}] {e.strerror}")
```

The same output on both builds, in both runs:

```text
3.15.2 | win32
target open for reading (open(), 'r')        os.replace: PermissionError [WinError 5] Access is denied; temp file left: True
target open for reading (open(), 'rb')       os.replace: PermissionError [WinError 5] Access is denied; temp file left: True
target open for reading (os.open)            os.replace: PermissionError [WinError 5] Access is denied; temp file left: True
no other handle open                         os.replace: ok, target now 'new'
os.remove while open: PermissionError [WinError 32] The process cannot access the file because it is being used by another process
```

Why `PY-Q13`'s doctest printed nothing: `probe_testing.py` starts its child interpreters with an empty environment (`env={}`), and on Windows that child failed before running the doctest. `python -I empty_env_win.py`:

```python
"""Why PY-Q13's doctest printed nothing on Windows: the probe starts its child interpreters with env={}.
Runs the same doctest with an empty environment and with SYSTEMROOT only. Run: python -I empty_env_win.py"""
import os, subprocess, sys, tempfile, textwrap
from pathlib import Path

print(sys.version.split()[0], "|", sys.platform)
work = Path(tempfile.mkdtemp(prefix="envlab-"))
(work / "money.py").write_text(textwrap.dedent('''\
    def cents(amount):
        """Convert an amount in euros to cents.

        >>> cents(1.15)
        115
        """
        return int(amount * 100)
    '''), encoding="utf-8")
for label, env in (("env={}", {}), ("env={'SYSTEMROOT': ...}", {"SYSTEMROOT": os.environ["SYSTEMROOT"]})):
    r = subprocess.run([sys.executable, "-I", "-m", "doctest", "money.py"], cwd=work, capture_output=True, text=True, env=env)
    lines = [l for l in (r.stdout + r.stderr).splitlines() if l.strip()]
    print(f"{label:26s} exit {r.returncode} | first lines: {lines[:3]} | last: {lines[-1:] }")
for label, env in (("env={}", {}), ("env={'SYSTEMROOT': ...}", {"SYSTEMROOT": os.environ["SYSTEMROOT"]})):
    r = subprocess.run([sys.executable, "-I", "-c", "import random; print('random ok', random.random() < 1)"], capture_output=True, text=True, env=env)
    print(f"{label:26s} import random: exit {r.returncode} | {(r.stdout + r.stderr).strip().splitlines()[-1:]}")
```

Output (the temporary folder shortened to `%TEMP%`), the same in both runs:

```text
3.15.2 | win32
env={}                     exit 1 | first lines: ['Traceback (most recent call last):', '  File "<frozen runpy>", line 201, in _run_module_as_main', '  File "<frozen runpy>", line 87, in _run_code'] | last: ['OSError: [WinError 10106] The requested service provider could not be loaded or initialized']
env={'SYSTEMROOT': ...}    exit 1 | first lines: ['**********************************************************************', 'File "%TEMP%\\envlab-c1bu1hya\\money.py", line 4, in money.cents', 'Failed example:'] | last: ['***Test Failed*** 1 failure.']
env={}                     import random: exit 0 | ['random ok True']
env={'SYSTEMROOT': ...}    import random: exit 0 | ['random ok True']
```

The traceback of `python -I -c "import doctest"` with `env={}` names the chain: `doctest.py` line 101 imports `pdb`, `pdb.py` line 87 imports `asyncio`, and `asyncio/__init__.py` line 45 imports `asyncio/windows_events.py`, whose line 8 raised the `OSError` ✅[^lab-win-native].

What it shows ✅[^lab-win-native]:
- **Most behaviour is the same on Windows.** Every probe of the idioms, functions, classes, errors and type-hints catalogs, the specialization probe and the memory probe printed the macOS lines natively on Windows; the memory sizes match macOS arm64 and Linux x86-64 on both builds, so the free-threaded build's extra 16 bytes per `int`, `float`, `str` and `object()` hold on Windows too (`PY-M12`).
- **`PY-T1`:** with UTF-8 mode turned off (`-X utf8=0`), the default encoding was `cp1252` on this Windows machine where macOS printed `UTF-8`. `locale.getencoding()` returns the ANSI code page on Windows ✅[^locale], so code that runs with UTF-8 mode off, or on Python before 3.15, still needs `encoding=` there.
- **`PY-T4`:** the same 500,000 lines made a 24.0 MB file instead of 23.5 MB, because text mode on Windows writes each `\n` as `\r\n`: with `newline=None`, the default, `\n` is translated to `os.linesep` when writing ✅[^open-func]. Each 47-byte line became 48 bytes (500,000 × 47 = 23.5 MB; 500,000 × 48 = 24.0 MB). Reading still peaked at about three times the file size, and iterating at 0.2 MB.
- **`PY-T5`:** writing in place still tore reads (83 of 94, 237 of 246), and the `os.replace` pattern produced no torn read, but on Windows it failed while a reader had the target open: 19 of 19 replacements raised `PermissionError [WinError 5]` in one run, 1 of 50 in the other, and in that run the reader itself got `PermissionError [Errno 13]` opening the file once and its thread died. `replace_open_win.py` isolates the cause: `os.replace` failed whenever any handle on the target was open (`open()` in text or binary mode, or `os.open`), on both builds, and worked once the handle was closed; `os.remove` failed the same way with `[WinError 32]`. On Windows, `os.replace` calls `MoveFileExW` with `MOVEFILE_REPLACE_EXISTING` ✅[^posixmodule]. The `os` documentation promises that `os.replace` replaces an existing file "silently if the user has permission" and says nothing about open files, while it does say that removing a file in use on Windows raises an exception ✅[^os]. So on Windows an atomic replace needs a retry loop (or readers that keep the file open only briefly), and readers must expect a short `PermissionError` while the file is being replaced.
- **`PY-D8`, `PY-D10`:** opening a path built from `__file__` inside a zip raised `FileNotFoundError` on Windows and `NotADirectoryError` on macOS; either way, `importlib.resources` was the form that worked. The 148 `-X importtime` lines of `import asyncio` include the Windows modules (`_overlapped`, `_winapi`, `msvcrt`, `asyncio.windows_events`) and lines for POSIX-only modules that Windows does not have (`posix`, `pwd`, `grp`, `fcntl`); `import asyncio` added 116 modules to `sys.modules` (115 in the macOS re-run).
- **`PY-D1`:** `python -m venv` with pip works on the python.org Windows build, whose environments keep the interpreter in `Scripts\python.exe` rather than `bin/python`.
- **`PY-Q13` and child environments:** a child interpreter started with `env={}` could not import `asyncio` on Windows (`OSError: [WinError 10106]` from `asyncio.windows_events`), so `doctest`, which imports `pdb` and through it `asyncio`, failed before testing anything; with only `SYSTEMROOT` set, the doctest reported the same failed example as on macOS. The `subprocess` documentation warns that on Windows an `env` must include a valid `%SystemRoot%` to run a side-by-side assembly ✅[^subprocess]. On Windows, pass `env={**os.environ, ...}` or at least `SYSTEMROOT` when a test isolates a child's environment. A plain `import random` worked with `env={}`, so the failure depends on which modules the child imports.

### 4.13 CPU affinity and `os.process_cpu_count()` on Windows (2026-12-03)

The Windows quiet pass limited each run to 8 logical CPUs, yet `os.process_cpu_count()` printed 12 (§2.2). The CPython 3.15.2 source explains why:

1. `Lib/os.py` defines `process_cpu_count()` as `len(sched_getaffinity(0))` only when the module has `sched_getaffinity` and no `-X cpu_count` override is set; otherwise it sets `process_cpu_count = cpu_count`, commented "Just an alias to cpu_count()" ✅[^os-src]. `sched_getaffinity` belongs to the scheduler interface that the `os` documentation calls "only available on some Unix platforms" ✅[^os], and the python.org Windows builds do not have it: the probe below printed `hasattr(os, 'sched_getaffinity'): False` ✅[^lab-affinity].
2. On Windows, `os.cpu_count()` returns `GetActiveProcessorCount(ALL_PROCESSOR_GROUPS)` unless `-X cpu_count` or `PYTHON_CPU_COUNT` gives a value ✅[^posixmodule]; that path never reads the process's affinity mask.
3. The documentation of `os.process_cpu_count()` says it "can be less than" `cpu_count()` "depending on the CPU affinity", and that `-X cpu_count` or `PYTHON_CPU_COUNT` overrides it; it has no Windows note ✅[^os]. On Windows it is never less.
4. Pools size themselves from it: by default `ThreadPoolExecutor` starts up to `min(32, (os.process_cpu_count() or 1) + 4)` threads and `ProcessPoolExecutor` `os.process_cpu_count()` processes ✅[^futures], and `multiprocessing.Pool` `os.process_cpu_count()` processes ✅[^multiprocessing].

The probe, `affinity_probe.py`, reads the process's affinity mask through `GetProcessAffinityMask` (and can first narrow it with `SetProcessAffinityMask`), then prints both counts and the default pool sizes:

```python
"""T-160: does os.process_cpu_count() follow the CPU affinity on Windows?
Prints the process's Windows affinity mask (GetProcessAffinityMask), os.cpu_count(), os.process_cpu_count(),
whether os.sched_getaffinity exists, and the default worker counts of the two executors that use process_cpu_count().
Run: python -I affinity_probe.py              (the affinity the process inherited or was started with)
     python -I affinity_probe.py --set 0x3    (the script first restricts its own process with SetProcessAffinityMask)"""
import concurrent.futures, ctypes, os, sys
from ctypes import wintypes

k32 = ctypes.WinDLL("kernel32", use_last_error=True)
k32.GetCurrentProcess.restype = wintypes.HANDLE
k32.GetProcessAffinityMask.argtypes = [wintypes.HANDLE, ctypes.POINTER(ctypes.c_size_t), ctypes.POINTER(ctypes.c_size_t)]
k32.GetProcessAffinityMask.restype = wintypes.BOOL
k32.SetProcessAffinityMask.argtypes = [wintypes.HANDLE, ctypes.c_size_t]
k32.SetProcessAffinityMask.restype = wintypes.BOOL
k32.GetActiveProcessorCount.argtypes = [wintypes.WORD]
k32.GetActiveProcessorCount.restype = wintypes.DWORD
ALL_PROCESSOR_GROUPS = 0xFFFF


def masks():
    proc, system = ctypes.c_size_t(), ctypes.c_size_t()
    if not k32.GetProcessAffinityMask(k32.GetCurrentProcess(), ctypes.byref(proc), ctypes.byref(system)):
        raise ctypes.WinError(ctypes.get_last_error())
    return proc.value, system.value


if __name__ == "__main__":
    if "--set" in sys.argv:
        mask = int(sys.argv[sys.argv.index("--set") + 1], 0)
        if not k32.SetProcessAffinityMask(k32.GetCurrentProcess(), mask):
            raise ctypes.WinError(ctypes.get_last_error())
    proc, system = masks()
    print(sys.version.split()[0], "| GIL enabled:", sys._is_gil_enabled(), "| -X cpu_count:", sys._get_cpu_count_config())
    print(f"process affinity mask {proc:#x} ({proc.bit_count()} CPUs) | system mask {system:#x} ({system.bit_count()} CPUs)"
          f" | GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) {k32.GetActiveProcessorCount(ALL_PROCESSOR_GROUPS)}")
    print("os.cpu_count():", os.cpu_count(), "| os.process_cpu_count():", os.process_cpu_count(),
          "| process_cpu_count is cpu_count:", os.process_cpu_count is os.cpu_count,
          "| hasattr(os, 'sched_getaffinity'):", hasattr(os, "sched_getaffinity"))
    with concurrent.futures.ThreadPoolExecutor() as tex:
        t_workers = tex._max_workers
    pex = concurrent.futures.ProcessPoolExecutor()
    p_workers = pex._max_workers
    pex.shutdown()
    print("default max_workers: ThreadPoolExecutor", t_workers, "| ProcessPoolExecutor", p_workers)
```

Its runner, `run_affinity.ps1`, in PowerShell 7, narrows the affinity in four ways on each python.org build: none, `cmd`'s `start /affinity F` (4 CPUs), a parent PowerShell limited to `0xFF` (8 CPUs, as in the quiet pass of §2.2), and the probe's own `SetProcessAffinityMask(0x3)` (2 CPUs), then adds `-X cpu_count=5`:

```powershell
# T-160: os.process_cpu_count() against the Windows CPU affinity, both python.org CPython 3.15.2 builds.
# Run from PowerShell 7: pwsh -NoProfile -File run_affinity.ps1   (writes affinity_probe.out next to this file)
# Four ways to limit the affinity: none; cmd's start /affinity; inherited from a parent limited to 0xFF (as quiet_native.ps1
# did); SetProcessAffinityMask called by the probe on its own process. Then the -X cpu_count override on top of the last.
$ErrorActionPreference = 'Stop'
$d = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $d 'affinity_probe.out'
$py = @{
    default = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
    ft      = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2-freethreaded\python3.15t.exe'
}
Set-Content $out ("== T-160 affinity probe, {0}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'))
Push-Location $d
try {
    foreach ($b in 'default', 'ft') {
        $exe = $py[$b]
        Add-Content $out "`n## $b : no restriction"
        & $exe -I affinity_probe.py *>> $out
        Add-Content $out "## $b : cmd start /affinity F (4 CPUs)"
        cmd.exe /d /c "start `"`" /affinity F /b /wait `"$exe`" -I affinity_probe.py" *>> $out
        Add-Content $out "## $b : inherited from a parent PowerShell limited to 0xFF (8 CPUs), as in quiet_native.ps1"
        $child = "[Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity = [IntPtr]0xFF; & '$exe' -I affinity_probe.py"
        pwsh -NoProfile -Command $child *>> $out
        Add-Content $out "## $b : SetProcessAffinityMask(0x3) by the probe itself (2 CPUs)"
        & $exe -I affinity_probe.py --set 0x3 *>> $out
        Add-Content $out "## $b : SetProcessAffinityMask(0x3) and -X cpu_count=5"
        & $exe -I -X cpu_count=5 affinity_probe.py --set 0x3 *>> $out
    }
} finally { Pop-Location }
Get-Content $out
```

Output of the default build, Windows 11 x64 native (Smart App Control off), 2026-12-03; the free-threaded build printed the same lines with `GIL enabled: False` ✅[^lab-affinity]:

```text
## default : no restriction
3.15.2 | GIL enabled: True | -X cpu_count: -1
process affinity mask 0xfff (12 CPUs) | system mask 0xfff (12 CPUs) | GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) 12
os.cpu_count(): 12 | os.process_cpu_count(): 12 | process_cpu_count is cpu_count: True | hasattr(os, 'sched_getaffinity'): False
default max_workers: ThreadPoolExecutor 16 | ProcessPoolExecutor 12
## default : cmd start /affinity F (4 CPUs)
3.15.2 | GIL enabled: True | -X cpu_count: -1
process affinity mask 0xf (4 CPUs) | system mask 0xfff (12 CPUs) | GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) 12
os.cpu_count(): 12 | os.process_cpu_count(): 12 | process_cpu_count is cpu_count: True | hasattr(os, 'sched_getaffinity'): False
default max_workers: ThreadPoolExecutor 16 | ProcessPoolExecutor 12
## default : inherited from a parent PowerShell limited to 0xFF (8 CPUs), as in quiet_native.ps1
3.15.2 | GIL enabled: True | -X cpu_count: -1
process affinity mask 0xff (8 CPUs) | system mask 0xfff (12 CPUs) | GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) 12
os.cpu_count(): 12 | os.process_cpu_count(): 12 | process_cpu_count is cpu_count: True | hasattr(os, 'sched_getaffinity'): False
default max_workers: ThreadPoolExecutor 16 | ProcessPoolExecutor 12
## default : SetProcessAffinityMask(0x3) by the probe itself (2 CPUs)
3.15.2 | GIL enabled: True | -X cpu_count: -1
process affinity mask 0x3 (2 CPUs) | system mask 0xfff (12 CPUs) | GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) 12
os.cpu_count(): 12 | os.process_cpu_count(): 12 | process_cpu_count is cpu_count: True | hasattr(os, 'sched_getaffinity'): False
default max_workers: ThreadPoolExecutor 16 | ProcessPoolExecutor 12
## default : SetProcessAffinityMask(0x3) and -X cpu_count=5
3.15.2 | GIL enabled: True | -X cpu_count: 5
process affinity mask 0x3 (2 CPUs) | system mask 0xfff (12 CPUs) | GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) 12
os.cpu_count(): 5 | os.process_cpu_count(): 5 | process_cpu_count is cpu_count: True | hasattr(os, 'sched_getaffinity'): False
default max_workers: ThreadPoolExecutor 9 | ProcessPoolExecutor 5
```

The same question in Linux, in the `python:3.15.2-slim` linux/amd64 image of §2.2, in a container limited to 4 of the WSL 2 virtual machine's 12 CPUs:

```bash
docker run --rm --name r1203-w1-python-affinity --network none --cpuset-cpus=0-3 python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5 python3 -I -c "import os, sys, concurrent.futures as cf; print(sys.version.split()[0], sys.platform, '| os.cpu_count():', os.cpu_count(), '| os.process_cpu_count():', os.process_cpu_count(), '| len(os.sched_getaffinity(0)):', len(os.sched_getaffinity(0)), '| process_cpu_count is cpu_count:', os.process_cpu_count is os.cpu_count); ex = cf.ThreadPoolExecutor(); print('ThreadPoolExecutor default max_workers:', ex._max_workers)"
```

```text
3.15.2 linux | os.cpu_count(): 12 | os.process_cpu_count(): 4 | len(os.sched_getaffinity(0)): 4 | process_cpu_count is cpu_count: False
ThreadPoolExecutor default max_workers: 8
```

What it shows ✅[^lab-affinity]:
- **On Windows the affinity changes nothing.** With 4, 8 or 2 CPUs allowed, set by `start /affinity`, inherited from the parent or set by the process itself, both builds printed 12 for `os.cpu_count()` and `os.process_cpu_count()`, `process_cpu_count is cpu_count: True`, and the default pools sized themselves for 12 CPUs: 16 threads and 12 processes.
- **Only the override changes it.** With `-X cpu_count=5` both functions printed 5, and the pools took 9 threads and 5 processes. `PYTHON_CPU_COUNT` is the documented environment form of the same override ✅[^os].
- **In Linux the count follows the affinity:** limited to 4 CPUs, `os.process_cpu_count()` printed 4 against `os.cpu_count()`'s 12, and `ThreadPoolExecutor` took 8 threads.
- So on Windows a program started with a narrowed affinity sizes its default pools for every logical CPU of the machine. Pass `max_workers` or `processes` explicitly, or set `-X cpu_count` or `PYTHON_CPU_COUNT`, when the affinity is narrower than the machine. The lab narrowed the affinity with `start /affinity`, an inherited mask and `SetProcessAffinityMask`; it did not test a job object.

### 4.14 Why `max()`, `s += p` and `str.count` differ on Windows: what the source and absolute times show (2026-12-03)

Three ratios of the native Windows quiet pass differed from macOS and Linux (§4.6) ✅[^quiet-win]: a plain loop took 1.69–1.79 times as long as `max()` and `min()` on the default build, against 0.83–0.87 on the M2 and in Linux on the same CPU; `s += p` took 23.57–24.46 times as long as `''.join` on the default build, against 8.2–8.6 on the M2, 5.69–6.58 in Linux and 8.43–8.92 on the free-threaded Windows build; and `str.count` beat its loop 15.22–15.58 times, against 40.15–41.24 on the M2 and 77.29–81.62 in Linux. This section reads the CPython 3.15.2 source behind those three paths and the build settings of the two x86-64 builds. That reading times nothing; the only times it uses are the ones the quiet passes already printed. A quiet pass later the same day then timed the three cases in nanoseconds per item, on both Windows builds, on the Windows default build with two other allocators, and in Linux on the same CPU ("Absolute times on one CPU", at the end of this section) ✅[^quiet-t159].

**The two builds.** The Windows numbers come from the python.org build, the Linux numbers from the `python:3.15.2-slim` image. The Linux column comes from `sysconfig` inside that image (`docker run --rm --network none <image of §2.2> python3 -I -c "import sysconfig; …"`, printing `CONFIG_ARGS`, `OPT`, `PY_CORE_CFLAGS`, `HAVE_COMPUTED_GOTOS`, `USE_COMPUTED_GOTOS` and `_Py_TAIL_CALL_INTERP`) and from `grep -n "COMPUTED_GOTOS\|TAIL_CALL" /usr/local/include/python3.15/pyconfig.h` in the same image ✅[^lab-t159]; the Windows build's `sysconfig` holds only 34 variables and none of these:

| | python.org Windows build | `python:3.15.2-slim` image, Linux x86-64 |
|---|---|---|
| Compiler | MSVC, `MSC v.1951` in `sys.version` ✅[^quiet-win] | `[GCC 14.2.0]` ✅[^lab-t159] |
| Optimization flags | `MaxSpeed` (`/O2`), whole-program optimization and link-time code generation outside debug builds ✅[^pyproject-props] | `-O3`, `-flto` ✅[^lab-t159] |
| Profile-guided optimization (PGO) | `/GENPROFILE` for the instrumented build, `/USEPROFILE` for the final one ✅[^pyproject-props]; the release script trains it with `-m test -q --pgo` ✅[^buildrelease] | `--enable-optimizations`, `-fprofile-use -fprofile-correction` ✅[^lab-t159] |
| How the interpreter jumps to the next instruction | The tail-calling interpreter: What's New in 3.15 says the official 64-bit Windows binaries use it, which MSVC 18 made possible ✅[^whatsnew315]; it needs `_MSC_VER` 1950 or later and uses `[[msvc::musttail]]` ✅[^ceval-macros], and the build turns it on through the `UseTailCallInterp` property ✅[^build-bat]. The release script in the tarball does not pass that option ✅[^buildrelease], and the binary does not report it, so the lab could not confirm it on this build | Computed gotos: `HAVE_COMPUTED_GOTOS` is 1 and `USE_COMPUTED_GOTOS` is left undefined in `pyconfig.h`, so `ceval_macros.h` sets it to 1; `_Py_TAIL_CALL_INTERP` is 0 ✅[^lab-t159] ✅[^ceval-macros] |
| Frame pointers | not checked | `-fno-omit-frame-pointer -mno-omit-leaf-frame-pointer` ✅[^lab-t159], on by default since 3.15 (PEP 831) ✅[^whatsnew315] |
| Allocator for Python objects | default build: pymalloc; free-threaded build: mimalloc ✅[^c-api-memory] | the same ✅[^c-api-memory] |

**The instructions each loop runs.** `t159_dis.py` warms the three loops of `bench_builtins.py` and `bench_perf.py` up, then prints the specialized instructions of each loop body:

```python
"""T-159 (no timing): which instructions the interpreter runs for the loops of bench_builtins.py and bench_perf.py
whose Windows ratios differed, after warm-up. Prints the specialized instruction names of each loop body.
Run: python -I t159_dis.py   (and python3.15t -I t159_dis.py)"""
import dis, random, sys

random.seed(1)
big = [random.randrange(1_000_000) for _ in range(100_000)]
text = "".join(random.choice("abcdefg\n") for _ in range(100_000))
parts = [f"{i:09d};" for i in range(1000)]


def loop_max():
    best = big[0]
    for x in big:
        if x > best: best = x
    return best


def loop_count():
    n = 0
    for ch in text:
        if ch == "\n": n += 1
    return n


def plus_equal(parts):
    s = ""
    for p in parts: s += p
    return s


for _ in range(5):
    loop_max(); loop_count(); plus_equal(parts)

print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled())
for f in (loop_max, loop_count, plus_equal):
    names = [i.opname for i in dis.get_instructions(f, adaptive=True)]
    loop = names[names.index("FOR_ITER") if "FOR_ITER" in names else next(k for k, n in enumerate(names) if n.startswith("FOR_ITER")):]
    print(f"{f.__name__:11s}", " ".join(n for n in loop if n not in ("CACHE", "NOT_TAKEN")))
print("max(big) is", type(max).__name__, "| text.count is", type(text.count).__name__)
```

`python -I t159_dis.py` and `python3.15t.exe -I t159_dis.py`, Windows 11 x64 native (Smart App Control off), 2026-12-03 ✅[^lab-t159]:

```text
3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)] | GIL enabled: True
loop_max    FOR_ITER_LIST STORE_FAST LOAD_FAST_BORROW_LOAD_FAST_BORROW COMPARE_OP_INT POP_JUMP_IF_TRUE JUMP_BACKWARD_NO_JIT LOAD_FAST STORE_FAST JUMP_BACKWARD_NO_JIT END_FOR POP_ITER LOAD_FAST_BORROW RETURN_VALUE
loop_count  FOR_ITER_VIRTUAL STORE_FAST LOAD_FAST_BORROW LOAD_CONST COMPARE_OP_STR POP_JUMP_IF_TRUE JUMP_BACKWARD_NO_JIT LOAD_FAST_BORROW LOAD_SMALL_INT BINARY_OP_ADD_INT STORE_FAST JUMP_BACKWARD_NO_JIT END_FOR POP_ITER LOAD_FAST_BORROW RETURN_VALUE
plus_equal  FOR_ITER_LIST STORE_FAST_LOAD_FAST LOAD_FAST_BORROW BINARY_OP_INPLACE_ADD_UNICODE STORE_FAST JUMP_BACKWARD_NO_JIT END_FOR POP_ITER LOAD_FAST_BORROW RETURN_VALUE
max(big) is builtin_function_or_method | text.count is builtin_function_or_method
3.15.2 free-threading build (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:19:11) [MSC v.1951 64 bit (AMD64)] | GIL enabled: False
loop_max    FOR_ITER_LIST STORE_FAST LOAD_FAST_BORROW_LOAD_FAST_BORROW COMPARE_OP_INT POP_JUMP_IF_TRUE JUMP_BACKWARD_NO_JIT LOAD_FAST STORE_FAST JUMP_BACKWARD_NO_JIT END_FOR POP_ITER LOAD_FAST_BORROW RETURN_VALUE
loop_count  FOR_ITER_VIRTUAL STORE_FAST LOAD_FAST_BORROW LOAD_CONST COMPARE_OP_STR POP_JUMP_IF_TRUE JUMP_BACKWARD_NO_JIT LOAD_FAST_BORROW LOAD_SMALL_INT BINARY_OP_ADD_INT STORE_FAST JUMP_BACKWARD_NO_JIT END_FOR POP_ITER LOAD_FAST_BORROW RETURN_VALUE
plus_equal  FOR_ITER_LIST STORE_FAST_LOAD_FAST LOAD_FAST_BORROW BINARY_OP_INPLACE_ADD_UNICODE STORE_FAST JUMP_BACKWARD_NO_JIT END_FOR POP_ITER LOAD_FAST_BORROW RETURN_VALUE
max(big) is builtin_function_or_method | text.count is builtin_function_or_method
```

**`max()` and `min()`.** Per item, the loop runs six specialized instructions, `FOR_ITER_LIST`, `STORE_FAST`, `LOAD_FAST_BORROW_LOAD_FAST_BORROW`, `COMPARE_OP_INT`, `POP_JUMP_IF_TRUE` and `JUMP_BACKWARD_NO_JIT`, plus `LOAD_FAST` and `STORE_FAST` when it finds a new maximum ✅[^lab-t159]. `COMPARE_OP_INT` reads the values of two compact integers and compares them inline, with no function call ✅[^bytecodes]. `max()` runs `min_max` in `bltinmodule.c`: for each item it calls `PyIter_Next`, takes a new reference, calls `PyObject_RichCompareBool(val, maxval, op)` and releases references ✅[^bltinmodule]; `PyObject_RichCompareBool` calls `PyObject_RichCompare`, which enters a recursion check, calls `do_richcompare` (the `int` type's comparison) and returns a `bool` object that the caller tests ✅[^object-c]. So this ratio sets the interpreter's dispatch of six specialized instructions against a chain of generic C calls, and both sides are machine code from the platform's compiler: the source cannot say which side the Windows build made faster or slower. The printed times only hint at it, on two different CPUs: per 100,000 items, `max()` took 0.842–0.875 ms on Windows and the loop 1.470–1.523 ms ✅[^quiet-win], against 0.821 ms and 0.691 ms in the M2's printed run ✅[^lab]. The same comparison on one CPU needs the absolute times of the Linux x86-64 quiet pass, whose raw outputs this notebook does not keep (§4.6 prints its ratio summary only), so the quiet pass at the end of this section timed both builds again on one CPU.

**`s += p`.** Both Windows builds run `s += p` as `BINARY_OP_INPLACE_ADD_UNICODE` ✅[^lab-t159]. The specializer picks that instruction when the next instruction is a `STORE_FAST` into the local that holds the left operand ✅[^specialize]. The instruction drops the local's reference before it appends, so the string is left with one reference, then calls `PyUnicode_Append`; its comment says it extends the string in place to "avoid quadratic behavior when one neglects to use str.join()" ✅[^bytecodes]. `PyUnicode_Append` appends in place when the left string is modifiable: an exact `str`, uniquely referenced, with no cached hash and not interned; it then calls `unicode_resize`, which reaches `_PyUnicode_ResizeCompact` and `PyObject_Realloc` with the exact new size, `struct_size + (length + 1) * char_size`, once per append ✅[^unicodeobject]. What that `realloc` costs depends on the allocator:
- **Default build:** `PyObject_Realloc` is pymalloc ✅[^c-api-memory], which handles blocks of up to 512 bytes and falls back to `PyMem_RawRealloc` above that ✅[^c-api-memory]: `pymalloc_realloc` leaves blocks it does not manage to the C allocator, and `_PyMem_RawRealloc` calls the C library's `realloc` ✅[^obmalloc]. An ASCII string of 471 characters takes 512 bytes and one of 472 takes 513 (`sys.getsizeof`), and each of the benchmark's parts has 10 characters (`f"{i:09d};"`) ✅[^lab-t159], so from about the 48th part on, every `s += p` is one call to the C library's `realloc`, 10 bytes larger each time: the Windows C runtime's on Windows, the C library's on macOS and Linux. Their `realloc` code was not read.
- **Free-threaded build:** mimalloc serves every domain ✅[^c-api-memory] ✅[^obmalloc], and its object `realloc` returns the same block, without allocating or copying, whenever the new size fits in the block's usable size and is at least half of it ✅[^obmalloc].
- **The printed times fit that reading:** per part, the Windows default build took 112–123 ns at 1,000 parts (111.6–122.9 µs per call) and 132–138 ns at 10,000, the free-threaded build 38–45 ns and 48–49 ns ✅[^quiet-win], and the M2's default build 38 ns and 37 ns (38.2 µs and 370.0 µs in its printed run) ✅[^lab]. The free-threaded build, slower than the default build at most things (median 1.13 times, §4.6), took 0.36–0.37 of its time here. The source does not prove that the C `realloc` is the slow step: running the default build with `PYTHONMALLOC=mimalloc` and `PYTHONMALLOC=malloc`, two documented values, would test it ✅[^cmdline] (with `-P -s` rather than `-I`, because `-I` implies `-E`, which ignores every `PYTHON*` variable ✅[^cmdline]). The quiet pass at the end of this section ran it.

**`str.count`.** For a one-character needle in a one-byte string, `str.count` without a limit ends in `count_char_no_maxcount`, a copy of `count_char` without the early exit at a maximum count, whose comment says: "As a result, the compiler is able to vectorize the loop." ✅[^fastsearch]. Both functions, copied verbatim for one-byte strings into `count_char.c`, were compiled on their own to see what each compiler makes of the loop:

```c
/* T-159: the two str.count loops of CPython 3.15.2 Objects/stringlib/fastsearch.h, copied verbatim for one-byte
   strings (STRINGLIB(x) = ucs1lib_x, STRINGLIB_CHAR = Py_UCS1), compiled on their own to see whether the compiler
   vectorizes them. Not a timing. */
#include <stddef.h>
typedef unsigned char Py_UCS1;
typedef ptrdiff_t Py_ssize_t;

Py_ssize_t
ucs1lib_count_char(const Py_UCS1 *s, Py_ssize_t n,
                   const Py_UCS1 p0, Py_ssize_t maxcount)
{
    Py_ssize_t i, count = 0;
    for (i = 0; i < n; i++) {
        if (s[i] == p0) {
            count++;
            if (count == maxcount) {
                return maxcount;
            }
        }
    }
    return count;
}

Py_ssize_t
ucs1lib_count_char_no_maxcount(const Py_UCS1 *s, Py_ssize_t n,
                               const Py_UCS1 p0)
/* A specialized function of count_char that does not cut off at a maximum.
   As a result, the compiler is able to vectorize the loop. */
{
    Py_ssize_t count = 0;
    for (Py_ssize_t i = 0; i < n; i++) {
        if (s[i] == p0) {
            count++;
        }
    }
    return count;
}
```

With MSVC 19.52.37029 for x64 (Visual Studio Build Tools 2026), `cl /nologo /c /O2 /Qvec-report:2 /FAs /Facount_char_msvc_O2.asm count_char.c` ✅[^lab-t159]:

```text
count_char.c

--- Analyzing function: ucs1lib_count_char_no_maxcount
count_char.c(31) : info C5002: loop not vectorized due to reason '1100'

--- Analyzing function: ucs1lib_count_char
count_char.c(13) : info C5002: loop not vectorized due to reason '506'
```

The loop it generated for `ucs1lib_count_char_no_maxcount` handles one byte per pass:

```text
$LL10@ucs1lib_co:
	cmp	BYTE PTR [r9+rcx], r8b
	lea	r10, QWORD PTR [rax+1]
	cmovne	r10, rax
	inc	r9
	mov	rax, r10
	cmp	r9, rdx
	jl	SHORT $LL10@ucs1lib_co
```

With GCC 14.2.0, installed from Debian's repository into a throwaway container of the `python:3.15.2-slim` image, `gcc -O3 -S -fopt-info-vec-optimized -fopt-info-vec-missed=gcc_vec_missed.txt -o count_char_gcc_O3.s count_char.c`, then the same at `-O2` ✅[^lab-t159]:

```text
gcc (Debian 14.2.0-19) 14.2.0
cc1: warning: ignoring possibly conflicting option ‘-fopt-info-vec-missed=gcc_vec_missed.txt’
count_char.c:31:30: optimized: loop vectorized using 16 byte vectors
---- -O2:
```

At `-O3` the main loop of `ucs1lib_count_char_no_maxcount` loads 16 bytes per pass (`movdqu (%rax), %xmm1`, `addq $16, %rax`) and compares them in one instruction (`pcmpeqb %xmm4, %xmm1`); at `-O2` GCC printed no vectorization line ✅[^lab-t159]. The MSVC documentation lists reason 1100 as "Loop contains control flow—for example, "if" or "?:"" and reason 506 as a loop structural or canonical form failure ✅[^msvc-vec]. The printed times fit: `str.count` took 0.1455–0.1533 ms per 100,000 characters on both Windows builds (1.46–1.53 ns per character), against 0.0343 ms on the M2 ✅[^quiet-win] ✅[^lab]. Limits: the python.org build was compiled by MSVC 19.51 (`MSC v.1951`) with PGO and link-time code generation, not by this stand-alone `/O2` compile, and its `python315.dll` was not disassembled; the Linux image's own machine code, built with `-O3`, LTO and PGO, was not disassembled either; and the macOS build's compiler was not checked.

What it shows:
- **`str.count`:** the source counts on the compiler to vectorize the loop ✅[^fastsearch]; GCC 14.2.0 did at `-O3`, and MSVC 19.52 did not at `/O2`, reporting the loop's `if` as the reason ✅[^lab-t159] ✅[^msvc-vec]. That fits a Windows `str.count` 4.2 to 4.5 times slower per character than the M2's while its character loop is 1.6 times slower ✅[^quiet-win] ✅[^lab], but the shipped binary's loop was not inspected. Timed on one CPU (below), the character loop cost the same in the Windows and Linux builds, and only `str.count` differed ✅[^quiet-t159].
- **`s += p`:** the in-place append works on both Windows builds, so it stays linear (§4.6); on the default build every append beyond 512 bytes is a C `realloc` call, while mimalloc on the free-threaded build keeps the block whenever the new size still fits ✅[^unicodeobject] ✅[^obmalloc]. That fits a default build almost three times slower than the free-threaded build here. The `PYTHONMALLOC` runs below tested it on this laptop: with mimalloc, the default build's `s += p` fell to the free-threaded build's time, and with `malloc` it stayed where pymalloc had it ✅[^quiet-t159].
- **`max()` and `min()`:** the two forms run different code (specialized instructions against generic C calls) built by different compilers with different dispatch (tail calls or computed gotos) ✅[^lab-t159] ✅[^bytecodes] ✅[^bltinmodule]; the source cannot say which side moved, so the explanation waits for absolute times of both builds on one CPU. Those times (below) show that `max()` moved: on the same CPU the Windows build's `max()` took about half the Linux build's time per item while the two loops cost about the same; which build difference made it faster is still open ✅[^quiet-t159].

**Absolute times on one CPU (2026-12-03, 13:26 to 13:31 local time).** The ratios above compare two forms within one build, so they cannot say which form moved. A quiet pass, run alone on the same laptop, timed the three cases again in nanoseconds per item (per list item, per character, per part), so that builds can be compared directly ✅[^quiet-t159]. `t159_quiet.py` uses the method of `bench_perf.py` (§2.2: 5 interleaved rounds, the best of 3 repeats per round, the median of the rounds) on the same data as `bench_builtins.py` and `bench_perf.py`; `min()` is not in it:

```python
"""T-159, timing for a quiet machine: absolute per-item costs of the three PY-P6 / PY-P4 cases whose Windows ratios
differed, so that builds on the same CPU can be compared directly (the earlier passes printed only ratios).
Same method as bench_perf.py: each group's variants run interleaved in ROUNDS rounds; a round keeps the best of
3 repeats; printed is the median of the rounds, in nanoseconds per item (per list item, per character, per part).
Also prints which allocator family the environment asks for, since PYTHONMALLOC is read only without -E / -I.
Run (see the deep dive for the full runner): python -I t159_quiet.py
     PYTHONMALLOC=mimalloc python -P -s t159_quiet.py      (env var honoured: no -E, so not -I)
     python -I t159_quiet.py --smoke                        (tiny counts, correctness only)"""
import os, platform, random, statistics, sys, timeit

SMOKE = "--smoke" in sys.argv
ROUNDS = 1 if SMOKE else 5
SCALE = 100 if SMOKE else 1  # smoke: 100 times fewer calls per repeat
random.seed(1)
print(sys.version.split("\n")[0], "|", platform.system(), platform.machine(), "| GIL enabled:", sys._is_gil_enabled(),
      "| PYTHONMALLOC:", os.environ.get("PYTHONMALLOC") if not sys.flags.ignore_environment else "(ignored, -E)",
      "| cpu_count:", os.cpu_count(), "| smoke:", SMOKE)


def group(name, items, number, variants):
    number = max(1, number // SCALE)
    timers = [(label, timeit.Timer(fn)) for label, fn in variants]
    samples = {label: [] for label, _ in variants}
    for _ in range(ROUNDS):
        for label, t in timers:
            samples[label].append(min(t.repeat(repeat=3, number=number)) / number)
    for label, _ in variants:
        med = statistics.median(samples[label])
        print(f"RESULT {name} | {label} | {med * 1e9 / items:8.2f} ns per item | {med * 1e6:10.2f} us per call", flush=True)


big = [random.randrange(1_000_000) for _ in range(100_000)]
def loop_max():
    best = big[0]
    for x in big:
        if x > best: best = x
    return best
group("PY-P6 max n=100000", len(big), 10, [("max()", lambda: max(big)), ("for loop", loop_max)])

text = "".join(random.choice("abcdefg\n") for _ in range(100_000))
def loop_count():
    n = 0
    for ch in text:
        if ch == "\n": n += 1
    return n
group("PY-P6 count newlines n=100000", len(text), 10, [("str.count", lambda: text.count("\n")), ("for loop", loop_count)])

def join_parts(parts): return "".join(parts)
def plus_equal(parts):
    s = ""
    for p in parts: s += p
    return s
for n in (1000, 10000):
    parts = [f"{i:09d};" for i in range(n)]
    assert plus_equal(parts) == join_parts(parts)
    group(f"PY-P4 build string n={n}", n, 300_000 // n, [("''.join", lambda: join_parts(parts)), ("s += p", lambda: plus_equal(parts))])
```

`run_t159_quiet.ps1` (PowerShell 7) ran it 3 times in six variants, the six interleaved within each run so that a slow drift hits all of them, each run its own process. The runner sets its own CPU affinity to `0xFF` (8 logical CPUs), which the Windows runs inherit, and gives each container `--cpuset-cpus=0-7`; before each run it waits until the Windows CPU use, averaged over 2 seconds, is below 15% ✅[^quiet-t159]. Its six variants:

```powershell
$variants = [ordered]@{
    'win_default'          = { param($f) & $py -I t159_quiet.py @extra *> $f }
    'win_default_mimalloc' = { param($f) $env:PYTHONMALLOC = 'mimalloc'; try { & $py -P -s t159_quiet.py @extra *> $f } finally { Remove-Item Env:PYTHONMALLOC } }
    'win_default_malloc'   = { param($f) $env:PYTHONMALLOC = 'malloc'; try { & $py -P -s t159_quiet.py @extra *> $f } finally { Remove-Item Env:PYTHONMALLOC } }
    'win_ft'               = { param($f) & $pyt -I t159_quiet.py @extra *> $f }
    'linux_default'        = { param($f) docker run --rm --name r1203-quiet-t159 --network none --cpuset-cpus=0-7 -v "${here}:/w:ro" -w /w $image python3 -I t159_quiet.py @extra *> $f }
    'linux_default_mimalloc' = { param($f) docker run --rm --name r1203-quiet-t159 --network none --cpuset-cpus=0-7 -e PYTHONMALLOC=mimalloc -v "${here}:/w:ro" -w /w $image python3 -P -s t159_quiet.py @extra *> $f }
}
```

| Variant | Build and flags | Allocator for Python objects |
|---|---|---|
| `win_default` | python.org default build, `-I` | pymalloc, the default build's default ✅[^c-api-memory] |
| `win_default_mimalloc` | the same build, `-P -s`, `PYTHONMALLOC=mimalloc` | mimalloc |
| `win_default_malloc` | the same build, `-P -s`, `PYTHONMALLOC=malloc` | the C library's `malloc` |
| `win_ft` | python.org free-threaded build, `-I` | mimalloc, the free-threaded build's default ✅[^c-api-memory] |
| `linux_default` | `python:3.15.2-slim` image, `-I` | pymalloc |
| `linux_default_mimalloc` | the same image, `-P -s`, `PYTHONMALLOC=mimalloc` | mimalloc |

`-I` implies `-E`, `-P` and `-s`, and `-E` ignores every `PYTHON*` variable, so the `PYTHONMALLOC` runs keep only `-P` and `-s`; `PYTHONMALLOC=mimalloc` puts the "mem" and object domains on mimalloc and the raw domain on the C `malloc`, and `PYTHONMALLOC=malloc` puts all three domains on the C `malloc` ✅[^cmdline]. The first line of each output shows the value the interpreter saw: `PYTHONMALLOC: mimalloc` or `PYTHONMALLOC: malloc` in those runs, `PYTHONMALLOC: (ignored, -E)` in the `-I` runs ✅[^quiet-t159]. On the default build, the mimalloc object allocator's `realloc` is mimalloc's own `mi_realloc`; the free-threaded build's version of it, described above, is compiled only into the free-threaded build ✅[^obmalloc]. `mi_realloc` makes the same test: it returns the same block when the new size fits in the block's usable size and is at least half of it ✅[^mi-alloc].

The load log, as the runner wrote it. Every run started below 15% (13.3% to 15.0% as printed), none is marked `BUSY`, and each took 3.7 to 5.2 s ✅[^quiet-t159]:

```text
== t159 quiet pass 2026-12-03 13:26:44 | affinity 0xFF
win_default                run1 start 13:27:05 CPU 14.1% | end CPU 27.1% | 5.2 s
win_default_mimalloc       run1 start 13:27:26 CPU 14.7% | end CPU 20.2% | 3.8 s
win_default_malloc         run1 start 13:27:58 CPU 14.6% | end CPU 15.5% | 4.6 s
win_ft                     run1 start 13:28:11 CPU 14.8% | end CPU 28.1% | 4.3 s
linux_default              run1 start 13:28:17 CPU 14.5% | end CPU 17.4% | 4.7 s
linux_default_mimalloc     run1 start 13:28:36 CPU 14.7% | end CPU 17.4% | 4.3 s
win_default                run2 start 13:28:51 CPU 14.3% | end CPU 18.3% | 4.5 s
win_default_mimalloc       run2 start 13:28:59 CPU 13.3% | end CPU 14.8% | 3.7 s
win_default_malloc         run2 start 13:29:05 CPU 14.2% | end CPU 15.1% | 4.7 s
win_ft                     run2 start 13:29:24 CPU 14.0% | end CPU 14.3% | 3.7 s
linux_default              run2 start 13:29:33 CPU 14.1% | end CPU 15.9% | 4.5 s
linux_default_mimalloc     run2 start 13:29:40 CPU 14.0% | end CPU 17.2% | 4.4 s
win_default                run3 start 13:29:46 CPU 14.3% | end CPU 23.2% | 4.6 s
win_default_mimalloc       run3 start 13:30:01 CPU 14.6% | end CPU 13.9% | 3.8 s
win_default_malloc         run3 start 13:30:07 CPU 14.9% | end CPU 15.5% | 4.6 s
win_ft                     run3 start 13:30:16 CPU 14.0% | end CPU 16.7% | 3.7 s
linux_default              run3 start 13:30:35 CPU 14.7% | end CPU 14.5% | 4.5 s
linux_default_mimalloc     run3 start 13:31:06 CPU 15.0% | end CPU 27.8% | 4.3 s
== done 13:31:11
```

`summarize_t159.py` reads the 18 outputs and prints, per case and variant, the median of the 3 runs with the lowest and highest run, the ratio of the second form to the first within each run, and ratios of the medians between variants. It times nothing:

```python
"""T-159 (no timing): summarizes the 18 outputs of run_t159_quiet.ps1. For each case and variant it prints the median of
the 3 runs in ns per item with the lowest and highest run, and the ratio of the second form to the first, taken within
each run (median of the 3 runs' ratios, lowest-highest). Then ratios of the medians between variants.
Run: python -I summarize_t159.py out-t159"""
import pathlib, statistics, sys

VARIANTS = ["win_default", "win_default_mimalloc", "win_default_malloc", "win_ft", "linux_default", "linux_default_mimalloc"]
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "out-t159")
ns, forms = {}, {}  # ns: (variant, case, form) -> ns per item, one per run; forms: case -> its two forms in printed order
for v in VARIANTS:
    for run in (1, 2, 3):
        for line in (out / f"{v}_run{run}.out").read_text().splitlines():
            if line.startswith("RESULT "):
                case, form, per_item, _ = (x.strip() for x in line[len("RESULT "):].split("|"))
                ns.setdefault((v, case, form), []).append(float(per_item.split()[0]))
                if form not in forms.setdefault(case, []):
                    forms[case].append(form)


def cell(xs):
    return f"{statistics.median(xs):.2f} ({min(xs):.2f}-{max(xs):.2f})"


print("T-159 quiet pass: ns per item, median of 3 runs (lowest-highest run); last column: second form / first form, per run")
for case, (first, second) in forms.items():
    print(f"\n{case:32s}{first:24s}{second:24s}{second} / {first}")
    for v in VARIANTS:
        a, b = ns[(v, case, first)], ns[(v, case, second)]
        print(f"{v:32s}{cell(a):24s}{cell(b):24s}{cell([y / x for x, y in zip(a, b)])}")

PAIRS = {"A": ("win_default_mimalloc", "win_default"), "B": ("win_default_malloc", "win_default"),
         "C": ("win_ft", "win_default"), "D": ("linux_default_mimalloc", "linux_default"),
         "E": ("win_default", "linux_default"), "F": ("win_default_mimalloc", "linux_default_mimalloc")}
print("\nRatios of the medians:")
for k, (a, b) in PAIRS.items():
    print(f"  {k} = {a} / {b}")
print(f"{'':42s}" + "".join(f"{k:>8s}" for k in PAIRS))
for case, case_forms in forms.items():
    for form in case_forms:
        med = {v: statistics.median(ns[(v, case, form)]) for v in VARIANTS}
        print(f"{case + ' | ' + form:42s}" + "".join(f"{med[a] / med[b]:8.2f}" for a, b in PAIRS.values()))
```

`python -I summarize_t159.py out-t159` ✅[^quiet-t159]:

```text
T-159 quiet pass: ns per item, median of 3 runs (lowest-highest run); last column: second form / first form, per run

PY-P6 max n=100000              max()                   for loop                for loop / max()
win_default                     9.21 (8.56-9.26)        15.26 (14.44-15.51)     1.68 (1.65-1.69)
win_default_mimalloc            9.16 (9.11-9.88)        16.58 (16.19-16.92)     1.77 (1.71-1.82)
win_default_malloc              9.98 (9.91-10.40)       18.41 (16.69-19.01)     1.83 (1.68-1.84)
win_ft                          13.02 (12.51-13.10)     18.41 (18.18-18.78)     1.41 (1.39-1.50)
linux_default                   17.46 (16.89-18.27)     14.28 (14.25-14.77)     0.82 (0.81-0.84)
linux_default_mimalloc          16.81 (16.72-17.45)     14.19 (13.81-14.34)     0.82 (0.82-0.85)

PY-P6 count newlines n=100000   str.count               for loop                for loop / str.count
win_default                     1.59 (1.55-1.62)        24.71 (23.84-26.09)     15.54 (15.38-16.10)
win_default_mimalloc            1.57 (1.56-1.68)        25.53 (25.23-25.85)     16.07 (15.20-16.57)
win_default_malloc              1.56 (1.55-1.56)        24.80 (24.35-24.89)     15.90 (15.61-16.06)
win_ft                          1.54 (1.52-1.58)        23.93 (23.88-24.37)     15.54 (15.42-15.71)
linux_default                   0.29 (0.29-0.30)        24.12 (23.26-24.29)     80.40 (80.21-83.76)
linux_default_mimalloc          0.29 (0.29-0.30)        23.69 (23.51-24.24)     81.07 (80.80-81.69)

PY-P4 build string n=1000       ''.join                 s += p                  s += p / ''.join
win_default                     5.86 (5.62-9.76)        144.99 (136.89-159.70)  23.36 (16.36-25.80)
win_default_mimalloc            5.65 (5.62-5.78)        46.90 (46.59-47.48)     8.29 (8.21-8.30)
win_default_malloc              5.59 (5.51-5.67)        135.42 (135.17-135.69)  24.18 (23.88-24.63)
win_ft                          5.54 (5.48-5.65)        48.64 (45.03-49.34)     8.73 (8.13-8.88)
linux_default                   14.63 (13.99-14.69)     80.79 (80.59-85.74)     5.77 (5.51-5.84)
linux_default_mimalloc          15.12 (14.84-15.78)     63.54 (62.47-64.35)     4.21 (4.03-4.26)

PY-P4 build string n=10000      ''.join                 s += p                  s += p / ''.join
win_default                     6.09 (5.94-9.57)        139.47 (125.67-141.63)  21.16 (14.80-22.90)
win_default_mimalloc            5.83 (5.82-5.86)        48.89 (48.67-49.03)     8.39 (8.31-8.42)
win_default_malloc              6.22 (6.15-6.28)        132.66 (129.49-141.21)  21.12 (21.06-22.70)
win_ft                          5.96 (5.93-6.09)        51.30 (50.50-51.32)     8.47 (8.43-8.65)
linux_default                   14.40 (14.37-14.93)     90.04 (86.71-91.09)     6.10 (6.02-6.27)
linux_default_mimalloc          15.85 (15.80-16.02)     65.52 (64.01-66.11)     4.15 (4.00-4.17)

Ratios of the medians:
  A = win_default_mimalloc / win_default
  B = win_default_malloc / win_default
  C = win_ft / win_default
  D = linux_default_mimalloc / linux_default
  E = win_default / linux_default
  F = win_default_mimalloc / linux_default_mimalloc
                                                 A       B       C       D       E       F
PY-P6 max n=100000 | max()                    0.99    1.08    1.41    0.96    0.53    0.54
PY-P6 max n=100000 | for loop                 1.09    1.21    1.21    0.99    1.07    1.17
PY-P6 count newlines n=100000 | str.count     0.99    0.98    0.97    1.00    5.48    5.41
PY-P6 count newlines n=100000 | for loop      1.03    1.00    0.97    0.98    1.02    1.08
PY-P4 build string n=1000 | ''.join           0.96    0.95    0.95    1.03    0.40    0.37
PY-P4 build string n=1000 | s += p            0.32    0.93    0.34    0.79    1.79    0.74
PY-P4 build string n=10000 | ''.join          0.96    1.02    0.98    1.10    0.42    0.37
PY-P4 build string n=10000 | s += p           0.35    0.95    0.37    0.73    1.55    0.75
```

The Windows and Linux default builds side by side, medians of the 3 runs in nanoseconds per item; the last column is column E above ✅[^quiet-t159]:

| Case | Windows default build | Linux default build | Windows / Linux |
|---|---|---|---|
| `max()` over 100,000 integers | 9.21 | 17.46 | 0.53 |
| its `for` loop | 15.26 | 14.28 | 1.07 |
| `str.count` over 100,000 characters | 1.59 | 0.29 | 5.48 |
| its `for` loop | 24.71 | 24.12 | 1.02 |
| `''.join`, 1,000 parts | 5.86 | 14.63 | 0.40 |
| `s += p`, 1,000 parts | 144.99 | 80.79 | 1.79 |
| `''.join`, 10,000 parts | 6.09 | 14.40 | 0.42 |
| `s += p`, 10,000 parts | 139.47 | 90.04 | 1.55 |

What the times show, on this laptop ✅[^quiet-t159]:
- **`max()`: the C side moved, not the loop.** The loop cost about the same per item in both builds (15.26 ns on Windows, 14.28 ns in Linux), while `max()` took 9.21 ns on Windows against 17.46 ns in Linux. So the loop took 1.68 times as long as `max()` on Windows (1.65–1.69 across the runs) and 0.82 of its time in Linux (0.81–0.84), the directions the quiet passes of §4.6 printed (1.72–1.79 and 0.83–0.87) ✅[^quiet-win] ✅[^quiet-x86]. The Windows build runs `min_max`'s chain of generic C calls in about half the Linux build's time. The two builds differ in compiler, profile training and dispatch, and perhaps in frame pointers, which the Windows build was not checked for (the table at the start of this section); they also link different C libraries, and the Linux side ran in a virtual machine. This pass does not separate these. On the free-threaded build `max()` took 13.02 ns and its loop 18.41 ns, 1.41 and 1.21 times the default build's, so the loop took 1.41 times as long as `max()` (1.39–1.50), as in §4.6 (1.43) ✅[^quiet-win].
- **`str.count`: only the C loop differs.** The character loop cost 24.71 ns per character on Windows and 24.12 ns in Linux, while `str.count` took 1.59 ns against 0.29 ns, 5.48 times as long. That one difference makes the gap between the ratios: the loop took 15.54 times as long as `str.count` on Windows (15.38–16.10) and 80.40 times in Linux (80.21–83.76). It fits the vectorization reading above (GCC vectorized the stand-alone loop at `-O3`, MSVC did not at `/O2`), but the shipped binaries were still not disassembled. The allocator did not matter here: `str.count` took 1.54 to 1.59 ns in all four Windows variants, as expected of a loop that only reads the string (the C code above).
- **`s += p`: the allocator decides it.** With `PYTHONMALLOC=mimalloc` the same Windows default build took 46.90 ns per part at 1,000 parts and 48.89 ns at 10,000, 0.32 and 0.35 of its time with pymalloc (144.99 and 139.47 ns), and about the free-threaded build's time in the same pass (48.64 and 51.30 ns; the earlier Windows quiet pass printed 38–45 and 48–49 ns for that build). With `PYTHONMALLOC=malloc` it took 135.42 and 132.66 ns, 0.93 and 0.95 of the pymalloc time. That is what the source reading above predicts: pymalloc hands every block above 512 bytes to the C library's `realloc`, so for these strings pymalloc and `malloc` do almost the same work, while mimalloc's `realloc` keeps the block whenever the new size still fits. With mimalloc on both systems, Windows took 0.74 and 0.75 of the Linux time (46.90 against 63.54 ns, 48.89 against 65.52 ns); with the default allocators, 1.79 and 1.55 times. So on this laptop the Windows default build's slow `s += p` lies in the C library's `realloc`, not in the interpreter. Why the Windows C runtime's `realloc` is slower than the Linux image's C library's for a block that grows by 10 bytes per call was neither profiled nor read. In Linux, mimalloc cut `s += p` to 0.79 and 0.73 of the default allocator's time.
- **`''.join` moved the other way.** On Windows `''.join` took 5.86 and 6.09 ns per part, 0.40 and 0.42 of the Linux time (14.63 and 14.40 ns), and neither another allocator nor the free-threaded build changed it by more than 10% (0.95 to 1.10 times the time of the same system's default build with its default allocator). So the ratio of `s += p` to `''.join` on Windows is about 4 times Linux's for two reasons at once. With the medians: 144.99 / 5.86 = 24.7 on Windows and 80.79 / 14.63 = 5.5 in Linux, 4.5 times apart, and 1.79 (the `s += p` gap) / 0.40 (the `''.join` gap) = 4.5. Why `''.join` is slower in the container was not looked at.
- **Two `''.join` outliers on the Windows default build.** Run 1 at 1,000 parts printed 9.76 ns and run 3 at 10,000 parts 9.57 ns, against 5.62 to 6.09 ns in the other four runs of those two cases. That is why that build's per-run `s += p` / `''.join` ratios spread from 16.36 to 25.80 and from 14.80 to 22.90; the median of 3 leaves each outlier out.
- **The `max()` loop moved with the allocator too.** With mimalloc and with `malloc`, the Windows default build's loop took 16.58 and 18.41 ns, 1.09 and 1.21 times its pymalloc time, and `max()` 0.99 and 1.08 times; the `malloc` runs of the loop spread from 16.69 to 19.01 ns. The pass does not explain it. One untested reading (analysis, ours): the list's 100,000 `int` objects are created through the chosen allocator, so they may lie differently in memory.

What these times do not show:
- **A general Windows or Linux result.** They come from one laptop, one 5-minute session and 3 runs per variant. Absolute values move between sessions: the default build's `s += p` at 1,000 parts took 111.6 to 122.9 ns per part in the Windows quiet pass of §4.6 ✅[^quiet-win] and 136.89 to 159.70 ns here. Compare the variants within this pass rather than its values with other passes, and do not carry the values over to other builds or CPUs.
- **Native Linux.** The Linux side is a container in Docker Desktop's WSL 2 virtual machine on the same CPU, not Linux installed on the laptop. The loops cost about the same in both (1.02 and 1.07 times), which suggests that the virtual machine adds little to interpreted code here, but this pass cannot tell how much of a difference in memory-heavy C work, such as `''.join` and `realloc`, comes from the virtual machine.
- **Which build difference moved `max()` and `str.count`.** The times show which form moved, not whether the compiler, the profile training, the dispatch, the frame pointers, the C library or the virtual machine moved it.
- **A controlled CPU.** The clock frequency was not recorded, and the runs started at 13.3% to 15.0% Windows CPU use, against 4.6% to 15.0% in the quiet pass of §4.6 ✅[^quiet-win].
- **The other cases.** `min()`, `sum()`, `any()`, `all()` and `s += p` with a second reference were not in this pass.

## 5. Reference & invariants

Rules that hold across all catalogs, with the evidence behind them:

| Invariant | Evidence |
|---|---|
| Measure the variants interleaved in one process and compare ratios across runs (the lab's method) | §2.2 ✅[^lab] |
| Within one timing, the lowest of several repeats is the estimate to trust | §2.2 ✅[^timeit] |
| On 3.15 the plain, common form is often the fast one, because the interpreter specializes it | §3.1, §4.6 ✅[^lab] |
| A `try` statement is free; a raised exception is not | §3.1 ✅[^whatsnew311] |
| A container's cost model (O(1) average for sets and dicts, O(n) for list search and front removal) decides more than micro-tuning does | §3.2 ✅[^time-complexity] |
| Untrusted input needs a parser that cannot run code, and a size limit | §3.4 ✅[^pickle] ✅[^ast] |
| Annotations, `Final`, `cast` and `@override` are promises to a type checker, not run-time checks | §4.5 ✅[^typing] |
| The folder Python adds to the start of `sys.path` decides what a bare `import` finds | §3.5 ✅[^cmdline] |
| The default filters hide many warnings (`DeprecationWarning` outside `__main__`, `ResourceWarning`); turn them on in tests and diagnostic runs with `-W error` or `-X dev` | §3.6 ✅[^warnings] ✅[^devmode] |

## 6. Trade-offs, pitfalls & misconceptions

| Popular belief | What the lab or the docs showed | Where |
|---|---|---|
| "Bind `append = out.append` before a loop to save the lookup" | 1.16–1.20 times slower on 3.15: the direct call runs as the list-specific `CALL_LIST_APPEND`, the alias as `CALL_BUILTIN_O`, the specialized form for built-in C functions declared to take exactly one argument (`METH_O`) ✅[^bytecodes] | §4.6, `PY-P7` |
| "Copy globals into locals for speed" | 5–8% faster in a tight loop: real, but only worth a less clear form in a hot path | §4.6, `PY-P8` |
| "`try`/`except` is slow" | Cheapest at 0–1% misses, already 1.14–1.15 times slower than `dict.get` at 10%, 2.36–2.41 times at 50% | §4.6, `PY-P9` |
| "`''.join(generator)` saves time" | 1.23–1.26 times slower than a list comprehension | §4.6, `PY-P16` |
| "`s += piece` in a loop is always quadratic" | Linear in CPython while the string has one reference, quadratic as soon as another reference exists; PEP 8 says not to rely on the shortcut, which other implementations lack | §4.6, `PY-P4` |
| "`total_ordering` and `order=True` are free" | `>=` took 1.62–1.69 times as long through `total_ordering`, and comparisons through `order=True` 1.82–2.10 times | §4.3, `PY-C12` |
| "A built-in is always faster than the loop it replaces" | True for `sum()` (about 6 times) and `str.count` (about 40 times); false for `max()` and `min()` on the default build on macOS and Linux (the loop took 0.83–0.84 of their time on the M2), but true on Windows (the loop took 1.69–1.79 times as long), because the python.org build's `max()` took about half the Linux build's time per item on the same CPU while the loops cost the same ✅[^quiet-t159], and false for `any()` and `all()` over a generator expression everywhere (the loop took 0.46–0.53 on the M2, 0.54–0.59 on Windows) | §4.6, §4.14, `PY-P6` |
| "Setting attributes in varying order breaks key sharing and costs memory" | No difference with three attributes in 3.15; reading `vars(o)` cost 64 bytes per instance | §4.7 |
| "`ast.literal_eval` is the safe `eval` for untrusted input" | Its documentation says it is "not free from attack" (a small input can exhaust memory or the C stack) and that calling it on untrusted data is not recommended ✅[^ast] | §3.4 |
| "Nested JSON is limited by `sys.getrecursionlimit()`" | The C stack decides, so the depth depends on the platform: on the macOS lab host, whose CPython links a 16 MiB main-thread stack ✅[^rerun], 100,000 levels parsed and 1,000,000 failed with a C-stack `RecursionError` ("Stack overflow (used 16352 kB)") ✅[^lab]; in the Linux container (8 MiB stack) 100,000 levels already failed ("used 8160 kB"), and about 47,400 was the deepest that parsed ✅[^rerun]. Cap the input size instead of relying on a depth | §4.8 |
| "Dicts that hold only atomic keys and values are not tracked by the garbage collector" | True up to 3.13: 3.13.7 left `{}` and `{'a': 1}` untracked, while 3.14.5 and 3.15.2 tracked both ✅[^rerun]. The `gc` page still names such dicts as its example of skipped tracking, while its own example shows `gc.is_tracked({"a": 1})` returning `True` ✅[^gc] | §3.3 |
| "`os.process_cpu_count()` counts the CPUs the process may use" | In Linux it follows the CPU affinity (4 in a container limited to 4 CPUs); on Windows in 3.15.2 it is `os.cpu_count()` and printed 12 under every affinity tried, so the default pools sized themselves for 12 CPUs ✅[^lab-affinity] ✅[^os-src] | §4.13 |
| "With UTF-8 as the default, `encoding=` is pointless" | Still needed for code that runs before 3.15, and `-X warn_default_encoding` still flags calls without it | §4.9 |
| "The typing guide says to use `TypeAlias`" | The guide's best-practices page still shows `TypeAlias`, while the `typing` module documentation deprecates it since 3.12 in favour of the `type` statement; on 3.12 and later follow the module documentation | `type-hints.md` |

Limits of this lab:
- One machine (arm64) with other work running: macOS for the lab, and a Linux container on the same machine for the 2026-12-02 re-run, which kept every ratio's direction ✅[^rerun]; the timings are ratios with their ranges, and x86-64 may shift them. The free-threaded build was measured single-threaded here; its multi-threaded behaviour is in `python/concurrency/`.
- On x86-64, the specialization and memory probes ran on both builds in a Linux container on 2026-12-02 and matched the macOS output (§4.6, §4.7) ✅[^lab-ft-linux]. The timings ran later that day in a quiet pass on the same machine, pinned to 8 virtual CPUs (§2.2, §4.3, §4.6) ✅[^quiet-x86]: one x86-64 laptop, inside a Linux virtual machine on Windows, so they show which results hold on a second architecture, not how every x86-64 machine behaves.
- Windows behaviour was first run only for the security probes of §4.8, on 2026-12-02, in CPython 3.15.2 (the python.org build) on an x86-64 laptop, after a first run of the shell and file-mode probe in CPython 3.12.7 ✅[^lab-windows]. Later that day the other behaviour probes and the memory probe ran natively on the same laptop, on both python.org builds, twice (§4.12) ✅[^lab-win-native]. Those runs found Windows differences in `PY-T1`, `PY-T4`, `PY-T5`, `PY-D8`, `PY-D10` and in child processes started with an empty environment; the Windows-only rows of the catalogs that no probe covers stay documentation only. Those behaviour runs shared the machine with other work, so the timings ran natively in a separate quiet pass on 2026-12-03 (§2.2, §4.3, §4.6) ✅[^quiet-win]: one laptop and one Windows build each, so they show which results hold on Windows, not how every Windows machine behaves. Why three Windows ratios differ (`max()` and `min()`, `s += p`, `str.count`) was read from the source and two compilers on 2026-12-03, without timing (§4.14) ✅[^lab-t159]: it explained the `str.count` and `s += p` differences in part and left `max()` open, until the absolute times of the Windows and Linux builds on the same CPU, and of the default build with `PYTHONMALLOC=mimalloc` and `malloc`, were measured. A quiet pass measured them that afternoon (§4.14) ✅[^quiet-t159]: the loops cost about the same in both builds, while the Windows build's `max()` took 0.53 of the Linux build's time per item and its `str.count` 5.48 times as long, and `PYTHONMALLOC=mimalloc` cut the Windows default build's `s += p` to 0.32–0.35 of its time, the free-threaded build's level. Three runs per variant on one laptop, with the Linux side in a virtual machine, show which form moved there, not how every Windows or Linux build behaves.
- TLS was checked through the default context's settings, without a network handshake.

## Verification status
- Verified: 236 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`, default build, and `python3.15t -I`, free-threaded build), Homebrew, macOS 26.1 arm64 (Apple M2, 8 logical CPUs), runs of 2026-12-01; every timed run logged its load, a 1-minute load average between 3.10 and 4.64 (`bench_perf_loadlog.txt`, `bench_builtins_loadlog.txt` and `timing_loadlog.txt`, embedded in §4.3 and §4.6); setup as in `python/python-lab-setup.md`; every script and output in §4. Rank 1 (primary measurement). Backs: Summary, §1–§6. [^lab]
- Windows lab: CPython 3.15.2 (python.org build from the `python` NuGet package, Authenticode-signed by the Python Software Foundation; `python -I`), Windows 11 Pro 10.0.26300 x64 (ASUS ROG Strix G512LI, Intel Core i7-10750H, 31.8 GB of memory, on AC power, power plan "Performance", Smart App Control on), 2026-12-02; scripts `probe_security_windows.py`, `probe_security_win.py` (the changes to `probe_security.py`), `json_depth_win.py` and `tar_drive_win.py` with their outputs in §4.8. A first run of `probe_security_windows.py` in CPython 3.12.7 (python.org build, through pyenv-win) printed the same lines apart from the version line, and `tar_drive_win.py` also ran in 3.12.7. uv's unsigned `python3.15.exe` launcher was blocked by Smart App Control on that machine. The lab's program and output files were lost (they were not on the lab machine when its evidence was committed on 2026-12-03); the brief the lab ran from is [`research/windows-lab-2026-12/briefs/windows-lab-brief.md`](../../../research/windows-lab-2026-12/briefs/windows-lab-brief.md). Rank 1 (primary measurement). Backs: §4.8 (Windows runs), §6. [^lab-windows]
- Native Windows lab: 2026-12-02, 23:33–23:55 local time, the same laptop (ASUS ROG Strix G512LI, Intel Core i7-10750H, 6 cores and 12 threads, 31.8 GB of memory, on AC power, power plan "Performance"), Windows 11 Pro 10.0.26300 x64, Smart App Control off (`VerifiedAndReputablePolicyState` = 0). CPython 3.15.2 default build from the python.org `python` NuGet package (`python -I`) and free-threaded build from the python.org `python-freethreaded` NuGet package 3.15.2 (`python3.15t.exe -I`; SHA-512 matched nuget.org's catalog, nuget.org repository signature verified with `dotnet nuget verify --all`, binaries Authenticode-signed by the Python Software Foundation). Two runs through `run_native.ps1` (§2.2) with the Windows copies shown there, plus `replace_open_win.py` and `empty_env_win.py` (§4.12); outputs compared line by line with the macOS outputs of §4. Other agents' work kept the Windows CPU use at 34.8% to 100% around the runs, so no timing is reported. uv's unsigned `python3.15.exe` launcher, blocked earlier the same day, started (uv's CPython 3.15.1). Results in §4.6, §4.7 and §4.12. Re-check on 2026-12-03 with the same default build: `python -I -c "import sys; a = set(sys.modules); import asyncio; print(len(set(sys.modules) - a))"` printed 116, and `python -I -X importtime -c "import asyncio"` printed 148 module lines after its header, among them `nt`, `_winapi`, `msvcrt`, `_overlapped`, `asyncio.windows_events` and `posix`, `pwd`, `grp`, `fcntl`. Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: §2.2, §4.6, §4.7, §4.12, §6. [^lab-win-native]
- Native quiet pass on Windows: 2026-12-03, 00:35:30–00:45:56 local time, the same laptop with nothing else running (AC power, power plan "Performance"), Windows 11 Pro 10.0.26300 x64; CPython 3.15.2 python.org default build (`python -I`) and free-threaded build (`python3.15t.exe -I`) of §4.12; runner `quiet_native.ps1` (§2.2) with CPU affinity `0xFF` (8 logical CPUs) inherited by each run and a wait for Windows CPU use below 15% before each start (4.6% to 15.0% at the starts as printed, 5.1% to 23.5% at the ends); `bench_perf.py` and `bench_builtins.py` 3 times per build, `bench_passwords.py`, `probe_classes.py` and `probe_testing.py` 3 times on the default build, and the timed thread probes of `python/concurrency/synchronization-deep-dive.md`; 57 runs, every one exit 0, 627 s in all; summaries in §4.3 and §4.6. Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Summary, §2.2, §4.3, §4.6, §4.14 (absolute times of the runs' `RESULT` lines, in seconds per call: default build `max()` 0.000842100 to 0.000875050 and its loop 0.001470460 to 0.001523420; `str.count` 0.000145530 to 0.000153320 on both builds; `s += p` at 1,000 parts 0.000111633 to 0.000122867 on the default build and 0.000037667 to 0.000045000 free-threaded, at 10,000 parts 0.001320633 to 0.001381267 and 0.000477967 to 0.000494367), §6. [^quiet-win]
- Affinity probe: 2026-12-03, 08:32 local time, the same laptop (Intel Core i7-10750H, 12 logical CPUs), Windows 11 Pro 10.0.26300 x64 native, Smart App Control off; both python.org builds of §4.12 (`3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]` and its free-threading build); `affinity_probe.py` through `run_affinity.ps1` (PowerShell 7), five cases per build, script and output in §4.13; and the `python:3.15.2-slim` linux/amd64 image of the digest below in a container `r1203-w1-python-affinity` with `--network none --cpuset-cpus=0-3` (Docker Desktop, WSL 2 virtual machine with 12 virtual CPUs). Not a timing. Programs and outputs: [`research/python/best-practices-lab/t159-quiet-2026-12-03/windows-lab-w1-python/`](../../../research/python/best-practices-lab/t159-quiet-2026-12-03/windows-lab-w1-python/README.md). Rank 1 (primary measurement). Backs: §2.2, §4.13, §6. [^lab-affinity]
- Source and build follow-up for §4.14: 2026-12-03, no timing. `t159_dis.py` with both python.org builds natively on Windows 11 x64 (Smart App Control off); `python -I -c "import sys; print(sys.getsizeof('x'*471), sys.getsizeof('x'*472), len(f'{0:09d};'))"` printed `512 513 10` on the default build, whose `sysconfig.get_config_vars()` held 34 variables, none of them about tail calls, computed gotos or PGO; `sysconfig` and `pyconfig.h` read inside the `python:3.15.2-slim` linux/amd64 image of the digest below (containers `r1203-w1-python-sysconfig` and `r1203-w1-python-pyconfig`, `--network none`): `3.15.2 (main, Nov 24 2026, 04:57:38) [GCC 14.2.0] | x86_64`, `CONFIG_ARGS` with `--enable-optimizations` and `--with-lto`, `PY_CORE_CFLAGS` with `-fno-omit-frame-pointer -mno-omit-leaf-frame-pointer`, `-O3`, `-flto` and `-fprofile-use -fprofile-correction`, `#define HAVE_COMPUTED_GOTOS 1`, `/* #undef USE_COMPUTED_GOTOS */`, `/* #undef _Py_TAIL_CALL_INTERP */`; `count_char.c` (the two `str.count` loops of `Objects/stringlib/fastsearch.h`, copied verbatim) compiled with MSVC 19.52.37029 for x64 (Visual Studio Build Tools 2026) at `/O2 /Qvec-report:2`, and with GCC `(Debian 14.2.0-19) 14.2.0`, installed with `apt-get` from Debian's repository into a throwaway container `r1203-w1-python-gcc` of the same image, at `-O3` and `-O2` with `-fopt-info-vec-optimized`. Commands and outputs in §4.14; every container was removed. Programs and outputs: [`research/python/best-practices-lab/t159-quiet-2026-12-03/windows-lab-w1-python/`](../../../research/python/best-practices-lab/t159-quiet-2026-12-03/windows-lab-w1-python/README.md). Rank 1 (primary measurement). Backs: §4.14, §6. [^lab-t159]
- T-159 quiet pass: 2026-12-03, 13:26:44–13:31:11 local time (UTC+7), the same laptop (Intel Core i7-10750H, 6 cores and 12 threads, 31.8 GB of memory, on AC power), Windows 11 Pro 10.0.26300 x64, with no other lab work running on the machine. `pwsh -NoProfile -File run_t159_quiet.ps1` (PowerShell 7) ran `t159_quiet.py` 3 times in each of six variants, interleaved within each run, each run its own process: Windows 11 x64 native (Smart App Control off) with the python.org default build (`3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]`) under `-I`, under `-P -s` with `PYTHONMALLOC=mimalloc` and under `-P -s` with `PYTHONMALLOC=malloc`, and the python.org free-threaded build (`3.15.2 free-threading build (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:19:11) [MSC v.1951 64 bit (AMD64)]`) under `-I`, all with CPU affinity `0xFF` (8 logical CPUs) inherited from the runner; and the `python:3.15.2-slim` linux/amd64 image of the digest below (`3.15.2 (main, Nov 24 2026, 04:57:38) [GCC 14.2.0]`) under `-I` and under `-P -s` with `PYTHONMALLOC=mimalloc`, one container `r1203-quiet-t159` per run with `--rm --network none --cpuset-cpus=0-7`, in Docker Desktop 29.9.2's WSL 2 virtual machine (12 virtual CPUs). Each run started when the Windows CPU use (2 s average) was below 15%: 13.3% to 15.0% at the starts as printed, 13.9% to 28.1% at the ends, none marked `BUSY`, 3.7 to 5.2 s per run; each of the 18 outputs holds all 8 `RESULT` lines. Medians, ranges and ratios by `summarize_t159.py`, which times nothing. The script, runner, summarizer, the 18 outputs, the load log and the summary are in [`research/python/best-practices-lab/t159-quiet-2026-12-03/`](../../../research/python/best-practices-lab/t159-quiet-2026-12-03/README.md), and all but the 18 outputs are also printed in §4.14. Rank 1 (primary measurement). Backs: Summary, §4.6, §4.14, §6. [^quiet-t159]
- Free-threaded lab on Linux x86-64: image `pylab-ft:3.15.2`, the linux/amd64 variant of the `python:3.15.2-slim` index digest below (Debian 13.8) plus `python3.15t` built from the 3.15.2 source tarball (SHA-256 checked) as §2.2 shows; Docker Desktop 29.9.2 on Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H, 6 cores and 12 threads, 12 CPUs in the container), `--network none`, `-I`, 2026-12-02, two runs; the results of `probe_specialize.py` and `probe_memory.py` on the image's `python3` and on `python3.15t` are in §4.6 and §4.7. Other agents' work ran on the machine at the same time (1-minute load average 1.96 to 7.04 inside the engine's virtual machine), so no timing is reported. The build left out only the optional modules `_dbm` and `_tkinter`. Docker Hub's `python` tag list, read through its API on 2026-12-02, had no free-threaded 3.15.2 tag. Rank 1 (primary measurement). Backs: §2.2, §4.6, §4.7, §6. [^lab-ft-linux]
- Quiet pass on x86-64: 2026-12-02, 18:09–18:18 local time, the same laptop with nothing else running (AC power, power plan "Performance"); `bench_perf.py` and `bench_builtins.py` 3 times per build, `bench_passwords.py`, `probe_classes.py` and `probe_testing.py` 3 times on the default build, and the timed thread probes of `python/concurrency/synchronization-deep-dive.md` 3 times per build; the default build in the `python:3.15.2-slim` linux/amd64 image of the digest below, the free-threaded build in `pylab-ft:3.15.2`, one container per run, `--network none`, `--cpuset-cpus=0-7` (8 of the WSL 2 virtual machine's 12 virtual CPUs), `-I`; before and after each run, the virtual machine's 1-minute load average was 0.05 to 0.87 and the Windows CPU use 4.9% to 19.4%; runner, summaries and load logs in §2.2, §4.3 and §4.6. Every run exited with 0. Rank 1 (primary measurement). Backs: §2.2, §4.3, §4.6, §6. [^quiet-x86]
- Lab container: `python:3.15.2-slim` (index digest `sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5`, CPython 3.15.2, Expat 2.9.0), run with `--network none` on 2026-12-01; scripts and outputs in §4.8 and §4.10. Rank 1 (primary measurement). Backs: §2.2, §4.8, §4.10. [^lab-container]
- Review re-run, 2026-12-02: every §4 script re-run unchanged in `python:3.15.2-slim` (the same index digest; CPython 3.15.2, GCC 14.2.0, Linux arm64, Expat 2.9.0, OpenSSL 3.5.9) with `--network none`, and the timing, specialization and memory probes again with the lab host's Homebrew `python3.15` and `python3.15t`; behaviour matched §4, and timings kept every ratio's direction (sizes differ on Linux, timings vary). Added checks, each on 3.15.2 unless a version is named:
  - `python -I -X importtime -c pass` printed 25 module lines, and `-c 'import asyncio'` 146, including never-loaded `nt` and `msvcrt`. `import asyncio` grew `sys.modules` by 115. With `lazy import asyncio`, `len(sys.modules)` stayed at 32 until first use and reached 148 after.
  - `gc.is_tracked({})` and `gc.is_tracked({'a': 1})` gave `False False` on 3.13.7 (python.org build) and Homebrew 3.13.13, and `True True` on 3.14.5 and 3.15.2. `gc.is_tracked(tuple([1, 2]))` gave `True` on 3.13 and `False` on 3.14.5 and 3.15.2. A later check the same day, on both 3.15.2 builds and in the container: `dict()`, `dict(a=1)` and a dict comprehension were also tracked; with `a, b = 1, 2`, `(a, b)` was untracked, while `tuple(range(3))` and `(a,) + (b,)` were tracked, and `tuple(range(3))` became untracked after `gc.collect()`.
  - `probe_specialize.py` on 3.13.7 (python.org build), Homebrew 3.13.13 and Homebrew 3.14.5 printed the same `CALL_LIST_APPEND` and `CALL_BUILTIN_O` pair as on 3.15.2. The aliased loop took 1.14–1.16 (3.13.7, two runs), 1.22 (3.13.13) and 1.07–1.09 (3.14.5, two runs) times as long as the direct one (median of 5 rounds, best of 3; timings vary).
  - `json.loads` of 100,000 nested arrays in the container raised `RecursionError: Stack overflow (used 8160 kB)` (`ulimit -s` 8192), and a bisection found about 47,400 levels as the deepest that parsed. On the host, `sysconfig.get_config_var('LINKFORSHARED')` contains `-Wl,-stack_size,1000000` (16 MiB), and 100,000 levels parsed again.
  - Files `os.py`, `time.py`, `json.py` and `math.py` next to a `main.py` that imports them, run as `python main.py` in the container: `json` and `math` were shadowed; `os` (imported at start-up) and `time` (built in) were not. A later check the same day added `random.py`, `runpy.py`, `ntpath.py` and `__hello__.py`, on the host and in the container: `random` was shadowed too, while `runpy`, `ntpath` and `__hello__` were not; `_imp.is_frozen()` was `True` for all three, and none was loaded at start-up.
  - `probe_radd.py` (§4.3) printed the quoted output on the host and in the container.
  - `timeit` of `42`, `ident(42)` (a Python function returning its argument) and `UserId(42)` (a `NewType` of `int`), 1,000,000 calls, best of 3, median of 5 rounds, 3 runs each: `UserId(42)` 33.9–34.2 ns on the host and 40.4–42.9 ns in the container, `ident(42)` 16.1–21.6 ns; `type(UserId(42))` was `int`. A second run the same day: `UserId(42)` 30.7–30.8 ns on the host and 33.2–33.3 ns in the container, `ident(42)` 15.1–16.0 ns.
  - On the host, `python3.15 -I -m pip list` listed pip 26.2.2, while `python3.15 -I -m venv` failed at its `ensurepip` step.

  Rank 1 (primary measurement). Backs: Summary, §3.3, §3.5, §4.3, §4.5, §4.8 (Windows run: the container's OpenSSL version and JSON depth), §4.10, §6. [^rerun]
- [PEP 20 – The Zen of Python](https://peps.python.org/pep-0020/) — Tim Peters, 2004. Rank 1. Backs: §1. [^pep20]
- [PEP 8 – Style Guide for Python Code](https://peps.python.org/pep-0008/) — Guido van Rossum, Barry Warsaw, Alyssa Coghlan, 2001. Rank 1. Backs: §1. [^pep8]
- [Glossary](https://docs.python.org/3/glossary.html) — Python Software Foundation, living. Rank 1. Backs: §1 (EAFP, LBYL). [^glossary]
- [typing — Support for type hints](https://docs.python.org/3/library/typing.html) — Python Software Foundation, living. Rank 1. Backs: §1, §5. [^typing]
- [PEP 659 – Specializing Adaptive Interpreter](https://peps.python.org/pep-0659/) — Mark Shannon, 2021. Rank 1. Backs: §1, §3.1. [^pep659]
- [Python/bytecodes.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/bytecodes.c) — CPython source, 2026. Rank 1. Backs: §3.1, §6 (`CALL_LIST_APPEND` calls `_PyList_AppendTakeRef` on the list; `_CALL_BUILTIN_O`, commented "Builtin METH_O functions", calls the C function through its pointer; both are members of the `CALL` family), §4.14 (`_COMPARE_OP_INT` compares the values of two compact integers inline; `_BINARY_OP_INPLACE_ADD_UNICODE` drops the local's reference, then calls `PyUnicode_Append`; read on 2026-12-03 in the 3.15.2 source tarball). [^bytecodes]
- [CPython source: Lib/opcode.py at v3.11.0](https://github.com/python/cpython/blob/v3.11.0/Lib/opcode.py) — CPython core developers, 2022. Rank 1. Backs: Summary (`PRECALL_NO_KW_LIST_APPEND` among 3.11's specialized instructions). [^opcode311]
- [What’s New In Python 3.11](https://docs.python.org/3/whatsnew/3.11.html) — Python Software Foundation, 2022. Rank 1. Backs: §1, §3.1, §5 (zero-cost exceptions). [^whatsnew311]
- [What’s New In Python 3.12](https://docs.python.org/3/whatsnew/3.12.html) — Python Software Foundation, 2023. Rank 1. Backs: §3.1 (Neumaier summation in `sum()`). [^whatsnew312]
- [PEP 709 – Inlined comprehensions](https://peps.python.org/pep-0709/) — Carl Meyer, 2023. Rank 1. Backs: §3.1. [^pep709]
- [heapq — Heap queue algorithm](https://docs.python.org/3/library/heapq.html) — Python Software Foundation, living. Rank 1. Backs: §3.1. [^heapq]
- [Time complexity of operations on built-in types](https://docs.python.org/3/library/time-complexity.html) — Python Software Foundation, living. Rank 1. Backs: §3.2, §5. [^time-complexity]
- [collections — Container datatypes](https://docs.python.org/3/library/collections.html) — Python Software Foundation, living. Rank 1. Backs: §3.2 (`deque`). [^collections]
- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) — Python Software Foundation, living. Rank 1. Backs: §3.2. [^sorting]
- [3. Data model](https://docs.python.org/3/reference/datamodel.html) — Python Software Foundation, living. Rank 1. Backs: §1, §3.3 (`__slots__`). [^datamodel]
- [PEP 412 – Key-Sharing Dictionary](https://peps.python.org/pep-0412/) — Mark Shannon, 2012. Rank 1. Backs: §3.3. [^pep412]
- [sys — System-specific parameters and functions](https://docs.python.org/3/library/sys.html) — Python Software Foundation, living. Rank 1. Backs: §2.2, §3.3 (`getsizeof`). [^sys]
- [tracemalloc — Trace memory allocations](https://docs.python.org/3/library/tracemalloc.html) — Python Software Foundation, living. Rank 1. Backs: §3.3. [^tracemalloc]
- [gc — Garbage Collector interface](https://docs.python.org/3/library/gc.html) — Python Software Foundation, living. Rank 1. Backs: §3.3 (which objects are tracked), §6. [^gc]
- [timeit — Measure execution time of small code snippets](https://docs.python.org/3/library/timeit.html) — Python Software Foundation, living. Rank 1. Backs: §2.2, §5. [^timeit]
- [Security Considerations](https://docs.python.org/3/library/security_warnings.html) — Python Software Foundation, living. Rank 1. Backs: §1. [^security]
- [tarfile — Read and write tar archive files](https://docs.python.org/3/library/tarfile.html) — Python Software Foundation, living. Rank 1. Backs: §3.4; §4.8 Windows run (the filter refuses names with a drive, "Changed in version 3.15.2 (unreleased)", page read on 2026-12-02). [^tarfile]
- [CPython source: Lib/tarfile.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/tarfile.py) — CPython core developers, 2026. Rank 1. Backs: §4.8 Windows run (`_get_filtered_attrs` raises `AbsolutePathError` only when `os.path.isabs(name)` is true, then calls `os.path.commonpath`; read on 2026-12-02). [^tarfile-v3152]
- [CPython source: Lib/tarfile.py on the 3.15 branch](https://github.com/python/cpython/blob/3.15/Lib/tarfile.py) — CPython core developers, living. Rank 1. Backs: §4.8 Windows run (the condition reads `os.path.isabs(name) or os.path.splitdrive(name)[0]`, commented "For example, 'C:/foo' or 'C:foo' on Windows"; read on 2026-12-02). [^tarfile-315]
- [zipfile — Work with ZIP archives](https://docs.python.org/3/library/zipfile.html) — Python Software Foundation, living. Rank 1. Backs: §4.8 Windows run (extraction strips a drive or UNC share, leading slashes and `..` components). [^zipfile]
- [os.path — Common pathname manipulations](https://docs.python.org/3/library/os.path.html) — Python Software Foundation, living. Rank 1. Backs: §4.8 Windows run (`join` on Windows: a segment on another drive or an absolute segment resets the drive; a rooted segment does not). [^os-path]
- [pathlib — Object-oriented filesystem paths](https://docs.python.org/3/library/pathlib.html) — Python Software Foundation, living. Rank 1. Backs: §4.8 Windows run (`PureWindowsPath('c:/Windows', 'd:bar')` is `d:bar`; a rooted segment keeps the drive; UNC shares count as drives). [^pathlib]
- [Smart App Control](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/overview) — Microsoft, 2026. Rank 1. Backs: §4.8 Windows run (unknown unsigned code is blocked; an app signed with a certificate from a CA in the Trusted Root Program may still run). [^sac]
- [PEP 706 – Filter for tarfile.extractall](https://peps.python.org/pep-0706/) — Petr Viktorin, 2023. Rank 1. Backs: §3.4. [^pep706]
- [XML Processing Modules](https://docs.python.org/3/library/xml.html) — Python Software Foundation, living. Rank 1. Backs: §3.4 (XML security). [^xml]
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html) — Python Software Foundation, living. Rank 1. Backs: §3.4 (integer string conversion length limitation). [^stdtypes]
- [ssl — TLS/SSL wrapper for socket objects](https://docs.python.org/3/library/ssl.html) — Python Software Foundation, living. Rank 1. Backs: §3.4. [^ssl]
- [pickle — Python object serialization](https://docs.python.org/3/library/pickle.html) — Python Software Foundation, living. Rank 1. Backs: §3.4, §5. [^pickle]
- [ast — Abstract syntax trees](https://docs.python.org/3/library/ast.html) — Python Software Foundation, living. Rank 1. Backs: §3.4, §5, §6 (`literal_eval`). [^ast]
- [subprocess — Subprocess management](https://docs.python.org/3/library/subprocess.html) — Python Software Foundation, living. Rank 1. Backs: §3.4; §4.12 (on Windows, `env` must include a valid `%SystemRoot%` to run a side-by-side assembly). [^subprocess]
- [os — Miscellaneous operating system interfaces](https://docs.python.org/3/library/os.html) — Python Software Foundation, living. Rank 1. Backs: §2.2 (`os.getloadavg()`: "Availability: Unix."), §4.12 (`os.replace` replaces an existing file "silently if the user has permission"; removing a file in use on Windows raises an exception), §4.13 (`process_cpu_count()` "can be less than" `cpu_count()` "depending on the CPU affinity"; `-X cpu_count` and `PYTHON_CPU_COUNT` override both; the scheduler interface is "only available on some Unix platforms"). [^os]
- [CPython source: Modules/posixmodule.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Modules/posixmodule.c) — CPython core developers, 2026. Rank 1. Backs: §4.12 (`internal_rename` calls `MoveFileExW` on Windows, with `MOVEFILE_REPLACE_EXISTING` for `os.replace`; read on 2026-12-02), §4.13 (`os_cpu_count_impl` returns the `-X cpu_count` value if one is set, and on Windows desktop builds otherwise `GetActiveProcessorCount(ALL_PROCESSOR_GROUPS)`; read on 2026-12-03 in the 3.15.2 source tarball). [^posixmodule]
- [CPython source: Lib/os.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/os.py) — CPython core developers, 2026. Rank 1. Backs: §4.13, §6 (`process_cpu_count` is `len(sched_getaffinity(0))` only where `sched_getaffinity` exists and `sys._get_cpu_count_config() < 0`, otherwise an alias of `cpu_count`; read on 2026-12-03 in the 3.15.2 source tarball). [^os-src]
- [concurrent.futures — Launching parallel tasks](https://docs.python.org/3/library/concurrent.futures.html) — Python Software Foundation, living. Rank 1. Backs: §4.13 (`ThreadPoolExecutor` defaults to `min(32, (os.process_cpu_count() or 1) + 4)` workers, `ProcessPoolExecutor` to `os.process_cpu_count()`). [^futures]
- [multiprocessing — Process-based parallelism](https://docs.python.org/3/library/multiprocessing.html) — Python Software Foundation, living. Rank 1. Backs: §4.13 (`Pool` uses `os.process_cpu_count()` processes when `processes` is `None`). [^multiprocessing]
- [CPython source: Python/bltinmodule.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/bltinmodule.c) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`min_max`: `PyIter_Next`, `PyObject_RichCompareBool` and reference counting per item; read on 2026-12-03 in the 3.15.2 source tarball). [^bltinmodule]
- [CPython source: Objects/object.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Objects/object.c) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`PyObject_RichCompareBool` calls `PyObject_RichCompare`, which wraps `do_richcompare` in a recursion check; read on 2026-12-03 in the 3.15.2 source tarball). [^object-c]
- [CPython source: Python/specialize.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/specialize.c) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`BINARY_OP_INPLACE_ADD_UNICODE` is chosen when the next instruction is a `STORE_FAST` into the local holding the left operand; read on 2026-12-03 in the 3.15.2 source tarball). [^specialize]
- [CPython source: Objects/unicodeobject.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Objects/unicodeobject.c) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`PyUnicode_Append`, `_PyUnicode_IsModifiable`, `unicode_resize` and `_PyUnicode_ResizeCompact`, which calls `PyObject_Realloc` with the exact new size; read on 2026-12-03 in the 3.15.2 source tarball). [^unicodeobject]
- [CPython source: Objects/obmalloc.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Objects/obmalloc.c) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`_PyMem_RawRealloc` calls `realloc`; `pymalloc_realloc` leaves blocks it does not manage to the C allocator; the free-threaded build uses mimalloc for the mem and obj domains, and its `_PyObject_MiRealloc` returns the same block when `nbytes <= mi_usable_size(ptr)` and `nbytes >= size / 2`; read on 2026-12-03 in the 3.15.2 source tarball. That test sits under `#ifdef Py_GIL_DISABLED`, and the `#else` branch, compiled into the default build, returns `mi_realloc(ptr, nbytes)`; the allocator `PYMEM_ALLOCATOR_MIMALLOC`, which `PYTHONMALLOC=mimalloc` selects, sets the object domain to `MIMALLOC_OBJALLOC`, whose `realloc` is `_PyObject_MiRealloc`; read on 2026-12-03 in the same tarball). [^obmalloc]
- [CPython source: Objects/mimalloc/alloc.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Objects/mimalloc/alloc.c) — CPython core developers (mimalloc, vendored), 2026. Rank 1. Backs: §4.14 (`mi_realloc` calls `mi_heap_realloc`, which calls `_mi_heap_realloc_zero`; that returns `p` itself when `newsize <= size && newsize >= (size / 2) && newsize > 0`, commented "reallocation still fits and not more than 50% waste", and otherwise allocates a new block, copies and frees the old one; read on 2026-12-03 in the 3.15.2 source tarball). [^mi-alloc]
- [Memory Management](https://docs.python.org/3/c-api/memory.html) — Python Software Foundation, living. Rank 1. Backs: §4.14 (default allocators per build; pymalloc handles objects of up to 512 bytes and falls back to `PyMem_RawMalloc` and `PyMem_RawRealloc` above that). [^c-api-memory]
- [CPython source: Objects/stringlib/fastsearch.h at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Objects/stringlib/fastsearch.h) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`count_char_no_maxcount` and its comment; `FASTSEARCH` calls it for a one-character count with `maxcount == PY_SSIZE_T_MAX`; read on 2026-12-03 in the 3.15.2 source tarball). [^fastsearch]
- [CPython source: Python/ceval_macros.h at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/ceval_macros.h) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`USE_COMPUTED_GOTOS` defaults to 1 where `HAVE_COMPUTED_GOTOS` is defined; the tail-calling interpreter needs `_MSC_VER` 1950 or later and uses `[[msvc::musttail]]` with MSVC; read on 2026-12-03 in the 3.15.2 source tarball). [^ceval-macros]
- [CPython source: PCbuild/pyproject.props at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/PCbuild/pyproject.props) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`<Optimization>MaxSpeed</Optimization>`, `<WholeProgramOptimization>true</WholeProgramOptimization>`, `UseLinkTimeCodeGeneration` outside debug builds, `/GENPROFILE` and `/USEPROFILE`; read on 2026-12-03 in the 3.15.2 source tarball). [^pyproject-props]
- [CPython source: PCbuild/build.bat at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/PCbuild/build.bat) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`--tail-call-interp` sets `UseTailCallInterp`, passed to MSBuild as `/p:UseTailCallInterp`; read on 2026-12-03 in the 3.15.2 source tarball). [^build-bat]
- [CPython source: Tools/msi/buildrelease.bat at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Tools/msi/buildrelease.bat) — CPython core developers, 2026. Rank 1. Backs: §4.14 (`set PGO=-m test -q --pgo`, passed to `build.bat` as `--pgo-job`; no tail-call option; read on 2026-12-03 in the 3.15.2 source tarball). [^buildrelease]
- [What’s New In Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026. Rank 1. Backs: §4.14 (64-bit builds with Visual Studio 2026 (MSVC 18) may use the tail-calling interpreter, which the official 64-bit Windows binaries on python.org use; PEP 831 frame pointers by default; read on 2026-12-03 in the 3.15.2 source tarball's `Doc/whatsnew/3.15.rst`). [^whatsnew315]
- [Vectorizer and parallelizer messages](https://learn.microsoft.com/en-us/cpp/error-messages/tool-errors/vectorizer-and-parallelizer-messages) — Microsoft, living. Rank 1. Backs: §4.14 (reason codes 1100 and 506 of `C5002`). [^msvc-vec]
- [locale — Internationalization services](https://docs.python.org/3/library/locale.html) — Python Software Foundation, living. Rank 1. Backs: §4.12 (`getencoding()` returns the ANSI code page on Windows). [^locale]
- [Built-in Functions: open()](https://docs.python.org/3/library/functions.html#open) — Python Software Foundation, living. Rank 1. Backs: §4.12 (with `newline=None`, written `\n` characters become `os.linesep`). [^open-func]
- [Using Python on Windows](https://docs.python.org/3/using/windows.html) — Python Software Foundation, living. Rank 1. Backs: §2.2 (the `python-freethreaded` NuGet package holds `python3.15t.exe` and `python.exe`, both free-threaded). [^using-windows]
- [shlex — Simple lexical analysis](https://docs.python.org/3/library/shlex.html) — Python Software Foundation, living. Rank 1. Backs: §3.4. [^shlex]
- [1. Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living. Rank 1. Backs: §3.5, §5, §4.14 (`PYTHONMALLOC` accepts `malloc`, `pymalloc` and `mimalloc`; `-I` implies `-E`, which ignores every `PYTHON*` variable; read on 2026-12-03 in the 3.15.2 source tarball's `Doc/using/cmdline.rst`, where `-I` "also implies `-E`, `-P` and `-s`", `malloc` uses the C `malloc` "for all domains" (raw, mem and object), and `mimalloc` uses mimalloc for the mem and object domains and `malloc` for the raw domain). [^cmdline]
- [warnings — Warning control](https://docs.python.org/3/library/warnings.html) — Python Software Foundation, living. Rank 1. Backs: §3.6. [^warnings]
- [PEP 565 – Show DeprecationWarning in __main__](https://peps.python.org/pep-0565/) — Alyssa Coghlan, 2017. Rank 1. Backs: §3.6. [^pep565]
- [Python Development Mode](https://docs.python.org/3/library/devmode.html) — Python Software Foundation, living. Rank 1. Backs: §3.6, §5. [^devmode]

## Related
- `python/best-practices/index.md` — the catalogs this notebook backs.
- `python/concurrency/synchronization-deep-dive.md` — the same kind of lab for threads, processes and `asyncio`.
- `python/python-lab-setup.md` — how to reproduce the lab.
- `python/runtime/bytecode-and-the-interpreter.md` — the specializing interpreter in depth.
- `python/runtime/memory-management-and-garbage-collection.md` — reference counting and the cyclic collector.
- `javascript/best-practices/index.md` — the same method applied to JavaScript.
