---
schema: deep-dive/v1
topic: python
status: draft
applies-to: ["CPython 3.11 to 3.15 and main (3.16), support status as published on 2026-12-04", "Local interpreters of 2026-12-04: pyenv-win CPython 3.12.7 and 3.13.0 (Windows 11 x64), WSL Ubuntu-24.04 system Python 3.12.3"]
last-updated: 2026-12-04
synthesized-into:
  - { path: python/python-versions-and-support.md, on: 2026-12-04 }
tags: [python, versions, release-cycle, support, end-of-life, pep-602, bugfix, security, whats-new]
ranked-sources: true
---

# Python versions and support status: how the release calendar works

## Summary
**TL;DR:** CPython ships one feature version a year, in October, and supports each one for five years: since 3.13, two years of bug fixes with binary installers about every two months, then three years of source-only security fixes; 3.9 to 3.12 had only 18 months of bug fixes ✅[^pep602] ✅[^devguide]. On 2026-12-04 the Python Developer's Guide lists 3.15 and 3.14 in bugfix, 3.13, 3.12 and 3.11 in security, and 3.10 as end-of-life since 2026-10-01 ✅[^devguide]. This machine has 3.12.7, 3.13.0 and the Ubuntu 24.04 system 3.12.3, all on security-only branches, and no 3.14 or 3.15 ✅[^devguide] ✅[^lab].
**Use this when:** you pick the Python version for a project or a container, decide when to drop an old version from a support matrix, read a "What's New" page to see what a version bump brings, or need to know whether a fix will still reach a given branch.
**Depth:** the five phases of a branch and who decides them (PEP 602 and the Developer's Guide); the full support table as published on 2026-12-04, with the dates worked out for 3.12 and 3.13; the headline features of 3.12, 3.13, 3.14 and 3.15 from their "What's New" pages; where the local interpreters sit; and the misreadings that cause trouble (patch level, distribution Pythons, italic dates).

## 1. Mental model

A Python branch is like a car model year. Each October a new model comes out (3.X.0). For the first two years the maker recalls and fixes anything (bugfix phase, new installers about every two months). For the next three years it only fixes safety problems, and you have to fit the parts yourself (security phase, source-only releases). After five years the model is retired (end-of-life, EOL): nothing changes any more ✅[^pep602] ✅[^devguide].

The calendar itself is set by PEP 602 (a Python Enhancement Proposal, the project's design-document format), and each branch's own dates sit in its release-schedule PEP, which the Developer's Guide links from its versions table ✅[^pep602] ✅[^devguide].

## 2. Concept architecture

| Actor | Role | Source |
|---|---|---|
| PEP 602, "Annual Release Cycle for Python" | Sets the yearly October release, the length of each phase and the five-year life; status Active | ✅[^pep602] |
| A release-schedule PEP per branch (PEP 693 for 3.12, PEP 719 for 3.13, PEP 745 for 3.14, PEP 790 for 3.15, PEP 826 for main) | Holds that branch's dates and names its release manager | ✅[^devguide] |
| The Developer's Guide "Status of Python versions" page | The current status of every branch, with first-release and end-of-life dates; dates in italics are scheduled and can move | ✅[^devguide] |
| "What's New In Python 3.X" | What a feature version adds, changes, deprecates and removes | ✅[^wn312] ✅[^wn313] ✅[^wn314] ✅[^wn315] |

## 3. How it works

### 3.1 The five phases

The Developer's Guide names five phases and says they follow PEP 602 ✅[^devguide]:

1. **feature**: before the first beta, the next version accepts new features, bug fixes and security fixes ✅[^devguide].
2. **prerelease**: after the first beta, no new features go in ✅[^devguide]. PEP 602's example timeline marks beta 1 with "No new features beyond this point" ✅[^pep602].
3. **bugfix**: once the version is released, bug fixes and security fixes are accepted, and new binaries come out roughly every two months ✅[^devguide].
4. **security**: after two years (18 months for versions before 3.13), only security fixes are accepted and no more binaries are released ✅[^devguide]. PEP 602 calls these source-only releases, made as needed with no fixed cadence ✅[^pep602].
5. **end-of-life**: five years after the release, support ends and the branch is frozen ✅[^devguide].

### 3.2 The development timeline before X.Y.0

PEP 602 gives each feature version about 17 months of development: five months overlapping the previous version's beta and release-candidate (RC) stages, seven months of alphas, three months of four betas with no new features, and two months of release candidates ending in the final release ✅[^pep602]. The final release lands in October every year ✅[^pep602].

### 3.3 The 3.13 change: two years of bug fixes

PEP 602 was amended so that full support lasts 24 months starting with 3.13; 3.9 to 3.12 keep their 18 months of full support followed by 3½ years of security fixes ✅[^pep602]. The 3.13 "What's New" page states the same rule: two years of full support, then three years of security fixes ✅[^wn313]. Either way the total is five years ✅[^pep602].

### 3.4 Working the dates out

The Developer's Guide gives first-release and end-of-life dates, but not the day a branch moves from bugfix to security ✅[^devguide]. The rule in §3.3 gives it approximately; each branch's schedule PEP records the actual last bugfix release ✅[^pep693] ✅[^pep719]:

| Branch | First release | Bugfix length | Bugfix to security | End of life (scheduled) |
|---|---|---|---|---|
| 3.12 | 2023-10-02 ✅[^devguide] | 18 months ✅[^devguide] | 3.12.10 on 2025-04-08, the "final regular bugfix release with binary installers" ✅[^pep693] (the rule gives 2023-10-02 + 18 months = 2025-04-02) | 2028-10 ✅[^devguide] |
| 3.13 | 2024-10-07 ✅[^devguide] | 2 years ✅[^devguide] | 3.13.16 on 2026-10-01, the final regular bugfix release ✅[^pep719] (the rule gives 2024-10-07 + 24 months = 2026-10-07); the guide already lists 3.13 as security ✅[^devguide] | 2029-10 ✅[^devguide] |

The full branch table, with release managers, is in `python/python-versions-and-support.md` (Catalog, table 1).

## 4. Worked examples

### 4.1 The local interpreters on the calendar

`python -I -VV` on each interpreter, 2026-12-04 (raw files in `research/python/python-versions-2026-12-04/out/`) ✅[^lab]:

```text
Python 3.12.7 (tags/v3.12.7:0b05ead, Oct  1 2024, 03:06:41) [MSC v.1941 64 bit (AMD64)]   win-3.12.7.txt
Python 3.13.0 (tags/v3.13.0:60403a5, Oct  7 2024, 09:38:07) [MSC v.1941 64 bit (AMD64)]   win-3.13.0.txt
Python 3.12.3 (main, Jul 15 2026, 23:46:41) [GCC 13.3.0]                                  wsl-3.12.3.txt
```

| Interpreter | Branch status on 2026-12-04 | Scheduled end of life |
|---|---|---|
| pyenv-win 3.12.7, Windows 11 x64 | 3.12: security ✅[^devguide] | 2028-10 ✅[^devguide] |
| pyenv-win 3.13.0, Windows 11 x64 | 3.13: security ✅[^devguide] | 2029-10 ✅[^devguide] |
| WSL Ubuntu-24.04 `python3` 3.12.3 | 3.12: security ✅[^devguide] | 2028-10 ✅[^devguide] |

Two things the output shows. First, 3.13.0 is the first release of its branch, built on 2024-10-07, the same day as the branch's first release in the guide ✅[^lab] ✅[^devguide]; every fix released later on that branch is missing from it ⚠️ unverified (analysis, ours, from the bugfix rule in §3.1). Second, the Ubuntu interpreter reports 3.12.3 but a build date of 2026-07-15 ✅[^lab]: a Linux distribution can rebuild and patch its own Python without changing the version number ✅[^t200-x4]. The installed package's changelog (`/usr/share/doc/python3.12/changelog.Debian.gz`, package `3.12.3-1ubuntu0.16`) lists 15 Ubuntu revisions of 3.12.3, from `3.12.3-1ubuntu0.1` to `0.16` (there is no `0.14`), 13 of them uploaded to `noble-security`; the `0.15` entry, for example, adds CVE patches such as the one for CVE-2025-13462 in `Lib/tarfile.py`; the newest entry, `0.16`, is dated `Thu, 16 Jul 2026 01:46:41 +0200`, which is 2026-07-15 23:46:41 UTC, the same date and time as the `Jul 15 2026, 23:46:41` that `-VV` prints ✅[^t200-x4]. (Updated on 2026-12-04, T-200: this was marked unverified, "analysis, ours; not checked against Ubuntu's sources"; the T-200 re-run read the changelog on the same WSL interpreter.)

### 4.2 What a version bump brings

The "What's New" highlights of each version, condensed; the full row-per-feature table is in `python/python-versions-and-support.md` (Catalog, table 3):

- **3.12** (2023): the `type` statement and type-parameter syntax (PEP 695), f-strings in the grammar (PEP 701), a per-interpreter GIL (global interpreter lock, PEP 684), low-impact monitoring (PEP 669), and `distutils` removed (PEP 632) ✅[^wn312].
- **3.13** (2024): a new interactive interpreter, an experimental free-threaded mode (PEP 703), an experimental just-in-time (JIT) compiler (PEP 744), defined `locals()` semantics (PEP 667), and the last 19 "dead batteries" removed (PEP 594) ✅[^wn313].
- **3.14** (2025): deferred evaluation of annotations (PEPs 649 and 749), template strings (PEP 750), multiple interpreters in the standard library (PEP 734), `except` without brackets (PEP 758), Zstandard compression (PEP 784), free-threaded Python officially supported (PEP 779), and `forkserver` as the default start method on Unix other than macOS ✅[^wn314].
- **3.15** (2026): UTF-8 as the default encoding (PEP 686), explicit lazy imports (PEP 810), unpacking in comprehensions (PEP 798), `frozendict` (PEP 814) and a sentinel type (PEP 661) as built-ins, and a `profiling` package (PEP 799) ✅[^wn315].

None of these features was run in this lab: 3.14 and 3.15 are not on this machine, and the item asked only for the version check (not run on 3.14/3.15).

## 5. Reference & invariants

- Every feature version is supported for five years from its X.Y.0 release ✅[^pep602] ✅[^devguide].
- From 3.13 on, the bugfix phase is two years; before 3.13, 18 months ✅[^devguide].
- Only bugfix-phase branches get new binary installers; security-phase releases are source-only ✅[^devguide] ✅[^pep602].
- An italic date on the versions page is a plan, not a fact: release managers can adjust it ✅[^devguide].

## 6. Trade-offs, pitfalls & misconceptions

| Misreading | What is true | Source |
|---|---|---|
| "3.13 is supported, so my 3.13.0 is fine" | Support applies to the branch's latest release; a `.0` has none of the later fixes | ⚠️ unverified (analysis, ours, from the phase rules ✅[^devguide]) |
| "A security-phase branch still gets Windows installers" | No more binaries are released in the security phase | ✅[^devguide] |
| "Every branch gets two years of bug fixes" | Only 3.13 and later; 3.9 to 3.12 got 18 months | ✅[^pep602] |
| "The end-of-life month is fixed" | Scheduled dates are in italics and can be adjusted | ✅[^devguide] |
| "`python3 -VV` on Ubuntu tells me which upstream fixes I have" | The version number and the build date disagree on Ubuntu 24.04 (3.12.3, built 2026-07-15), so the distribution's own changelog is the record | ✅[^lab] for the output; ✅[^t200-x4] for the reading: Ubuntu's `changelog.Debian.gz` for `python3.12` lists each package revision and the patches it added (§4.1). (Updated on 2026-12-04, T-200: the reading was marked unverified, "analysis, ours".) |

## Verification status
- Verified: 69 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/python-versions-2026-12-04/` — `run.sh` and `wsl_vv.sh` with their raw outputs `out/win-3.12.7.txt`, `out/win-3.13.0.txt`, `out/wsl-3.12.3.txt`; Windows 11 Pro 10.0.26300 x64 and WSL Ubuntu-24.04, 2026-12-04 01:22 local time; `-I -VV` only. Rank 1 (primary measurement). Backs: Summary, §4.1, §6. [^lab]
- Lab: `research/linux/threads-and-futexes-2026-12-04/t200-rerun/run-all.out.txt` lines 97–198 — T-200 re-run of 2026-12-04 on the same WSL Ubuntu-24.04 `python3` (`-VV` on line 6, package `python3.12 3.12.3-1ubuntu0.16` on line 15): the first 60 lines of `/usr/share/doc/python3.12/changelog.Debian.gz` (newest entry line 98, its date line 103, a CVE patch line 111) and every entry header in the file (lines 159–198). Rank 1 (primary measurement). Backs: §4.1, §6. [^t200-x4]
- [Status of Python versions](https://devguide.python.org/versions/) — Python Developer's Guide, living, retrieved 2026-12-04. Rank 1. Backs: the five phases, the branch table, the 18-month rule before 3.13, italic dates. [^devguide]
- [PEP 602 – Annual Release Cycle for Python](https://peps.python.org/pep-0602/) — Łukasz Langa, created 2019-06-04, status Active, retrieved 2026-12-04 (corrected on 2026-12-04: the author was given as "Python core developers"; the PEP names Łukasz Langa). Rank 1. Backs: October cadence, 17-month development timeline, 24 months of full support from 3.13, five-year life, source-only security releases. [^pep602]
- [PEP 693 – Python 3.12 Release Schedule](https://peps.python.org/pep-0693/) — Thomas Wouters, created 2022-05-24, status Active, retrieved 2026-12-04. Rank 1. Backs: the last 3.12 bugfix release. [^pep693]
- [PEP 719 – Python 3.13 Release Schedule](https://peps.python.org/pep-0719/) — Thomas Wouters, created 2023-05-26, status Active, retrieved 2026-12-04. Rank 1. Backs: the last 3.13 bugfix release. [^pep719]
- [What's New In Python 3.12](https://docs.python.org/3/whatsnew/3.12.html) — Python Software Foundation, 2023, retrieved 2026-12-04. Rank 1. Backs: §4.2 3.12 highlights. [^wn312]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: §3.3 support rule, §4.2 3.13 highlights. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: §4.2 3.14 highlights. [^wn314]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: §4.2 3.15 highlights. [^wn315]

## Related
- `python/python-versions-and-support.md` — the typed reference synthesized from this dive: branch table, phase rules, feature-by-version table.
- `python/python-lab-setup.md` — how the other `python/` docs set up their CPython lab.
- `python/learning-path.md` — the order to read the `python/` docs in.
