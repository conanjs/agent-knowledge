---
schema: knowledge-doc/v1
type: reference
topic: python
status: draft
applies-to: ["CPython 3.11 to 3.15 and main (3.16), support status as published on 2026-12-04"]
last-updated: 2026-12-04
last-verified: 2026-12-04
derived-from: [python/python-versions-and-support-deep-dive.md]
tags: [python, versions, release-cycle, support, end-of-life, pep-602, bugfix, security, whats-new]
ranked-sources: true
---

# Python versions and support status

## Summary
**TL;DR:** Each CPython feature version is released in October and supported for five years: since 3.13, two years of bug fixes with binaries about every two months, then three years of source-only security fixes (18 months of bug fixes for 3.9 to 3.12) ✅[^pep602] ✅[^devguide]. On 2026-12-04, 3.15 and 3.14 are in bugfix, 3.13, 3.12 and 3.11 in security, and 3.10 and older are end-of-life ✅[^devguide].
**Use this when:** you choose a Python version, plan when to drop one, or look up which version introduced a headline feature.
**Not this doc:** why the calendar works this way, the worked dates and the local interpreters → `python/python-versions-and-support-deep-dive.md`; setting up a CPython lab → `python/python-lab-setup.md`.

## Scope
Branches 2.6 to 3.15 and main as listed by the Python Developer's Guide on 2026-12-04, the phase rules of PEP 602 (Python Enhancement Proposal 602), and the release highlights of 3.12 to 3.15 from their "What's New" pages. Status values change over time: re-check the versions page before relying on a row.

## Catalog

### Table 1: branches and their status on 2026-12-04

Dates in italics on the source page are scheduled and can move; here they are marked "(scheduled)" ✅[^devguide].

| Branch | Schedule PEP | Status | First release | End of life | Release manager |
|---|---|---|---|---|---|
| main (3.16) | PEP 826 | feature | 2027-10-06 (scheduled) | 2032-10 (scheduled) | Savannah Ostrowski |
| 3.15 | PEP 790 | bugfix | 2026-10-09 | 2031-10 (scheduled) | Hugo van Kemenade |
| 3.14 | PEP 745 | bugfix | 2025-10-07 | 2030-10 (scheduled) | Hugo van Kemenade |
| 3.13 | PEP 719 | security | 2024-10-07 | 2029-10 (scheduled) | Thomas Wouters |
| 3.12 | PEP 693 | security | 2023-10-02 | 2028-10 (scheduled) | Thomas Wouters |
| 3.11 | PEP 664 | security | 2022-10-24 | 2027-10 (scheduled) | Pablo Galindo Salgado |
| 3.10 | PEP 619 | end-of-life | 2021-10-04 | 2026-10-01 | Pablo Galindo Salgado |
| 3.9 | PEP 596 | end-of-life | 2020-10-05 | 2025-10-31 | Łukasz Langa |
| 3.8 | PEP 569 | end-of-life | 2019-10-14 | 2024-10-07 | Łukasz Langa |
| 3.7 | PEP 537 | end-of-life | 2018-06-27 | 2023-06-27 | Ned Deily |

All rows ✅[^devguide]. Older branches (3.0 to 3.6, 2.6, 2.7) are end-of-life; 2.7 ended on 2020-01-01 ✅[^devguide].

### Table 2: the phases

| Phase | What is accepted | Releases | Length |
|---|---|---|---|
| feature | New features, bug fixes, security fixes ✅[^devguide] | Alphas ✅[^pep602] | About 12 months, 7 of them as versioned alphas ✅[^pep602] |
| prerelease | No new features after beta 1 ✅[^devguide] | 4 betas over 3 months, then release candidates over 2 months ✅[^pep602] | About 5 months ✅[^pep602] |
| bugfix | Bug fixes and security fixes ✅[^devguide] | Sources and installers about every two months ✅[^devguide] ✅[^pep602] | 2 years from 3.13; 18 months for 3.9 to 3.12 ✅[^devguide] ✅[^pep602] |
| security | Security fixes only ✅[^devguide] | Source-only, as needed, no fixed cadence ✅[^pep602] | Until 5 years after X.Y.0 ✅[^devguide] |
| end-of-life | Nothing; the branch is frozen ✅[^devguide] | None ✅[^devguide] | — |

### Table 3: headline features by version (3.12 to 3.15)

| Version | Language and interpreter | Standard library and runtime | Removed or changed default |
|---|---|---|---|
| 3.12 | `type` statement and type-parameter syntax (PEP 695); f-strings in the grammar (PEP 701); per-interpreter GIL, global interpreter lock (PEP 684); low-impact monitoring (PEP 669) ✅[^wn312] | `sqlite3` command-line interface and `Connection.autocommit` ✅[^wn312] | `distutils` removed (PEP 632); `datetime.utcnow()` deprecated ✅[^wn312] |
| 3.13 | New interactive interpreter; experimental free-threaded mode (PEP 703); experimental JIT, just-in-time compiler (PEP 744); defined `locals()` semantics (PEP 667); type-parameter defaults (PEP 696) ✅[^wn313] | `warnings.deprecated()` (PEP 702); `ssl.create_default_context()` adds `VERIFY_X509_STRICT` and `VERIFY_X509_PARTIAL_CHAIN` ✅[^wn313] | 19 "dead batteries" removed (PEP 594), including `cgi`, `crypt`, `telnetlib` and `nntplib` ✅[^wn313] |
| 3.14 | Deferred evaluation of annotations (PEPs 649 and 749); template strings (PEP 750); `except` without brackets (PEP 758); control flow in `finally` (PEP 765) ✅[^wn314] | Multiple interpreters in the standard library (PEP 734); Zstandard (PEP 784); free-threaded Python officially supported (PEP 779) ✅[^wn314] | `forkserver` replaces `fork` as the default start method on Unix other than macOS; PGP signatures discontinued for releases (PEP 761) ✅[^wn314] |
| 3.15 | Explicit lazy imports (PEP 810); unpacking in comprehensions (PEP 798); `frozendict` (PEP 814) and sentinel (PEP 661) built-ins ✅[^wn315] | `profiling` package with a sampling profiler (PEP 799); stable ABI for free-threaded builds (PEPs 803, 820, 793) ✅[^wn315] | UTF-8 is the default encoding (PEP 686), revert with `PYTHONUTF8=0` or `-X utf8=0`; `profile` module deprecated for removal in 3.17 ✅[^wn315] |

## Lookup notes
- The status column is the branch's, not a patch release's: a 3.13.0 install sits on a security-phase branch but lacks every later fix ⚠️ unverified (analysis, ours; the local example is in the deep dive §4.1).
- The bugfix-to-security date is not printed on the versions page ✅[^devguide]; each branch's schedule PEP names its final regular bugfix release, for example 3.12.10 on 2025-04-08 and 3.13.16 on 2026-10-01 ✅[^pep693] ✅[^pep719]. The first release plus 18 months or 2 years gives it only approximately. (Corrected on 2026-12-04: this note said to derive the date from the first release plus 18 months or 2 years.)
- Table 3 comes from the "What's New" pages only; none of it was run here, and 3.14 and 3.15 were not available in the lab (not run on 3.14/3.15).

## Takeaways
- Target a branch in bugfix status for new work, and track its latest patch release. [rule-candidate]
- Drop a version from a support matrix at its end-of-life date, and re-check scheduled dates against the versions page. [rule-candidate]
- Read the "What's New" page's Removed section before a version bump; 3.13 removed 19 modules and 3.14 changed the Unix start method.

## Verification status
- Verified: 37 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-04

## References
- [Status of Python versions](https://devguide.python.org/versions/) — Python Developer's Guide, living, retrieved 2026-12-04. Rank 1. Backs: Summary, Tables 1 and 2, Lookup notes. [^devguide]
- [PEP 602 – Annual Release Cycle for Python](https://peps.python.org/pep-0602/) — Łukasz Langa, created 2019-06-04, status Active, retrieved 2026-12-04 (corrected on 2026-12-04: the author was given as "Python core developers"; the PEP names Łukasz Langa). Rank 1. Backs: Summary, Table 2. [^pep602]
- [PEP 693 – Python 3.12 Release Schedule](https://peps.python.org/pep-0693/) — Thomas Wouters, created 2022-05-24, status Active, retrieved 2026-12-04. Rank 1. Backs: Lookup notes (last 3.12 bugfix release). [^pep693]
- [PEP 719 – Python 3.13 Release Schedule](https://peps.python.org/pep-0719/) — Thomas Wouters, created 2023-05-26, status Active, retrieved 2026-12-04. Rank 1. Backs: Lookup notes (last 3.13 bugfix release). [^pep719]
- [What's New In Python 3.12](https://docs.python.org/3/whatsnew/3.12.html) — Python Software Foundation, 2023, retrieved 2026-12-04. Rank 1. Backs: Table 3, 3.12. [^wn312]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: Table 3, 3.13. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: Table 3, 3.14. [^wn314]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: Table 3, 3.15. [^wn315]
- `python/python-versions-and-support-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/python-versions-and-support-deep-dive.md` — the calendar explained, worked dates, and the local interpreters.
- `python/python-lab-setup.md` — the CPython lab the other `python/` docs use.
- `python/learning-path.md` — the order to read the `python/` docs in.
