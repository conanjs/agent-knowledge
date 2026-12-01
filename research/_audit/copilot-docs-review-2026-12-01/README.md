# Review of the uncommitted Java, PostgreSQL and batch-command docs, 2026-12-01

**What:** an accuracy review of the docs another agent session (GitHub Copilot) wrote and had not yet committed:
`knowledge/java/` (10 files), `knowledge/postgresql/` (15), `knowledge/software-design/batch-commands/` (5),
the new bullet in `knowledge/ai-agents/copilot-usage-reference.md`, and the rows added to `knowledge/index.md`
and `knowledge/software-design/index.md`.

**How:** seven reviewer agents (Claude Opus 5.5), one per doc group, each read every line, opened the cited
sources (PostgreSQL 18/19 manual and source at REL_19_0, Java SE 21 API and JLS, pgJDBC at REL42.7.8, TypeORM at
0.3.31, Prometheus, gRPC) and re-ran the labs in Docker: `postgres:16` (16.13), `postgres:17` (17.12),
`postgres:latest` (18.3), `postgres:18` (18.7), `postgres:19` (19.0), `eclipse-temurin:21-jdk` (21.0.13+9),
Node.js 24.22.1. No downloads: `run.sh jdbc` (pgJDBC jar) and `bench.sh` (JMH jars) were not re-run.
The lead re-checked the most serious findings with its own runs before any edit, then each reviewer applied its
own findings; the lead read the diffs and corrected two of them (below). Instructions: `BRIEF.md`, `FIX-BRIEF.md`.

**Files:** `reviews/<group>.md` — findings with evidence; `fixes/<group>.md` — what was applied and what was not,
with the reason.

## Results

| Group | Docs | Findings (error / gap / nit) | Applied |
|---|---|---|---|
| java-a | values-and-errors, types-and-pipelines, synchronization-and-virtual-threads, async-timeouts-and-cancellation | 2 / 6 / 10 | 18 (V5 partly) |
| java-b | pagination-in-java, measuring-java-work, jdbc-transactions-and-paging, service-lab, decision-map, index | 2 / 9 / 8 | 17 |
| pg-locks | advisory-locks, locking-deep-dive | 1 / 6 / 9 | 11, plus one measurement the doc had marked "not measured" |
| pg-tx | transactions-and-isolation-deep-dive, transactions-and-locks, statement-transition-tables | 3 / 5 / 8 (F1, F2, F4 errors) | 14 |
| pg-sql | data-model-and-sql, pagination, query-performance, specialist-sql, field-map | 1 / 8 / 6 | 12 |
| pg-ops | queues-and-events, replication-and-recovery, operations-and-migrations, reproduce-lab, index | 1 / 7 / 12 | 12 |
| batch | the five batch-commands docs | 0 / 6 / 7 | 10 |

Lead checks of reviewer findings before editing (all held): `ForkJoinPool.submit(...).cancel(true)` does not
interrupt and `get(timeout)` interrupts nothing (Temurin 21.0.13); the mixed-direction keyset `OR` form is only a
Filter (79,900 rows removed, 80,229 buffers) until `score <= s` is added (Index Cond, 23 buffers) on 18.7;
70 × `SAVEPOINT; INSERT; RELEASE` leaves `subxact_count = 64`, `subxact_overflowed = true` on 18.7;
100 `CREATE TABLE` hold 101 object locks on 17.12 and 1 on 16.13; pgJDBC 42.7.8 declares `08007` but its core
classes do not raise it; the 18.6 release note (2026-08-13) adds the shared lock on depended-on objects.

Lead corrections to the applied fixes:
- `transactions-and-isolation-deep-dive.md`: the reviewer recorded 70 × `SAVEPOINT; INSERT; ROLLBACK TO` as leaving
  0 subxids. Re-run on 18.7 and 19.0 (read from a second session on 19.0): without `RELEASE` it leaves 64 and
  `true`, with one name or 70 names, because `ROLLBACK TO` keeps the savepoint open and the next one nests inside
  it; `ROLLBACK TO` followed by `RELEASE` leaves 0 and `false`. §3.1, the pitfall row and the re-run note now say so.
- `specialist-sql.md`: `postgres_fdw` commits remote transactions one after another and has no two-phase commit,
  so there is no all-or-nothing guarantee across servers; added as an inference from the manual.
- `copilot-usage-reference.md` (checked by the lead from `~/.copilot` logs): the chat that was open at sign-in got
  the Miro tools on 2026-11-30, so the headline was narrowed to what was observed; the costs are 24.66 and 31.92
  AI credits per run, not "about 25 per call"; the untested "start a new chat" advice and the board and item IDs
  were removed.

Checks after the edits: `pnpm run verify-before-commit` passes (validator PASS with 5 old warnings in other
topics; 128 scenarios passed); all 248 original and 26 newly added URLs resolve (GitHub `blob` pages checked
through `raw.githubusercontent.com`). Not checked: PgBouncer behaviour (feature page only), the TypeORM half of
`driver.mjs`, timings on a quiet machine.

## Second pass (same day, before commit)

Five fresh reviewer agents, given the final docs and the diff against the original drafts but not the first
pass's reports, re-checked every added or changed sentence against its source or a re-run, applied checklist a–j
of the `review-knowledge-doc` skill to every file in full, and then fixed their own findings
(`second-pass/BRIEF2.md`, `second-pass/reviews/`, `second-pass/fixes/`; pg-locks logged its fixes at the end of its
review file).

| Group | Findings (error / gap / nit) | Main corrections |
|---|---|---|
| java | 1 / 3 / 6 | timeouts: `invokeAll(tasks, timeout)` does cancel, and a polled flag also stops a task; `ForkJoinPool.submit` interrupts on `cancel(true)` from JDK 22 (checked at `jdk-22+36`); a link to the local, untracked tracker removed; JEP 491's remaining pinning cases |
| pg-locks | 0 / 2 / 12 | one lock vs two per `CREATE TABLE` depends on the minor release (16.15, 17.11, 18.6, all 2026-08-13), not the major; the manual's §13.3.5 caution quoted in full |
| pg-tx | 0 / 3 / 6 | savepoint advice scoped; the overflow flag stays set until the transaction ends; hot-standby conflicts can end the session (`FATAL 40001`, `57P04`); the full list of statements that do not take the REPEATABLE READ snapshot, from `pquery.c` |
| pg-vn | 1 / 2 / 8 | hot-standby account rewritten: an idle-in-transaction session loses its connection; the lock conflict needs `VACUUM` truncation; the `score <= s` bound only moves the scan start; the `postgres_fdw` inference now has a lab run |
| batch-copilot | 2 / 3 / 8 | Copilot bullet: the 2026-11-30 direct Miro calls failed with "requires authentication" until 09:14 UTC, and the `copilot -p` runs used CLI 1.0.116; hand-varied isolation runs replaced by the committed `research/batch-commands/isolation-variants.sh` |

Checks after the second pass: `pnpm run verify-before-commit` passes (validator PASS, 5 old warnings in other
topics; 128 scenarios, 797 steps passed); `pnpm run validate-docs-urls` reports no warning in the changed docs; the
8 URLs added in the second pass return 2xx; all 319 relative links in the committed files resolve; no removed line
lacks a replacement or a stated reason (KB-13).

## Third pass (2026-12-02): Python, .NET and Rust best practices, and the other session's new changes

Scope: the Copilot-drafted work committed elsewhere — Python best practices (merged as PR #46), .NET best
practices and ten concept docs (branch `kb/dotnet-best-practices`), Rust best practices (PR #45, branch
`kb/rust-best-practices`) — and the changes the Copilot session made after the second pass
(`knowledge/gcp/storage-copy-preconditions.md`, a paragraph in `knowledge/postgresql/advisory-locks.md`).
Ten reviewers (`third-pass/reviews/`), fixes by the same reviewers (`third-pass/fixes/`), then four
independent verifiers that saw only the final docs and the diff (`third-pass/verify/`), whose findings were
also fixed. Instructions: `third-pass/BRIEF3.md`, `third-pass/FIX-BRIEF3.md`.

| Area | Commit | Branch |
|---|---|---|
| Python | `Python best practices: corrections from a three-pass review of PR #46` | `kb/python-bp-review` (new, off `origin/main`) |
| .NET | `dotnet best practices and concept docs: corrections from a three-pass review` | `kb/dotnet-best-practices` |
| Rust | `Rust best practices: corrections from a three-pass review` | `kb/rust-best-practices` |
| Cloud Storage, advisory locks | two commits on this branch | `kb/java-postgresql-batch-review` |

The lead re-ran before any edit: lost updates on the GIL build with the lab's `counts.get` increment at
1,000,000 per thread (1,181,449 to 2,824,497 of 4,000,000 kept) against none with `d[k] = d[k] + 1`;
`gc.is_tracked({})` True in 3.15.2; `import asyncio` adding 115 modules; parking_lot 0.13.0 removing eventual
fairness; `@google-cloud/storage` `copy()` ignoring `preconditionOpts` until 6.4.0; `NamedWaitHandleOptions`
having only `CurrentUserOnly` and `CurrentSessionOnly` in the .NET 11 reference pack. Each verifier round
found errors the fix round had introduced (for example `NamedWaitHandleOptions.None`, a "cannot run pip"
sentence the deep dive had already corrected, an overstated channel-timing range), all fixed before commit.
Checks per branch before commit: validator PASS (5 old warnings in other topics), no review or personal paths,
every new URL 2xx, every relative link resolves, no removed line without a reason.
