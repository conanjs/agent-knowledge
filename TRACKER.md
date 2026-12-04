# Tracker

Work this repo still owes, carried from one session to the next. Format and tool: tracker/v1 (agent-config, home/hooks/tracker/runtime/).

## Open

### T-3 Keep the agent message-error notes and turn them into lessons
- status: open
- next: Add each new misreading to research/_notes/agent-message-errors.md after every run (words, read as, expected, fix); after Phase 4, move the tested ones into instruction-wording-findings.md as IW rows and settle the open entries E8, E19, E20
- from: 2026-11-22

### T-50 perf-patterns skill: one index per kind of repository, measured
- status: open
- next: V's plan (2026-11-26): when a perf-reviewer agent is set up per kind of repo (client, server, data), give each an index with only its rows. Build the split from skills/perf-patterns/SKILL.md (its domain groups), run arm S with each smaller index on the samples of its domains, and compare class ids, trap results and USD per review with round 3 (0.084 USD with 135 rows; calibration doc 6.5). Calibration runs cost money: get V's go-ahead with an estimate first
- from: 2026-11-26

### T-184 EF Core on PostgreSQL: recheck the concurrent Migrate() race after an upstream fix
- status: waiting
- priority: low
- next: Startup migrate, idempotent script and kill-lock reran on Npgsql 11.0.0 on 2026-12-04 (research/dotnet/efcore-lab/postgres/npgsql11/rerun-2026-12-04/): lock behaviour same as 10.0.4. Left: when npgsql/efcore.pg#4163 or dotnet/efcore#39868 merges, or 11.0.1 ships (both PRs open, 11.0.0 newest on 2026-12-04), rerun npgsql11/run.sh with the fixed version (3 lock-race runs) and update the #4162 rows in knowledge/ef-core/applying-migrations.md
- waiting-on: npgsql/efcore.pg#4163, dotnet/efcore#39868 or Npgsql EF 11.0.1
- from: 2026-12-03
- updated: 2026-12-04
- note: V, 2026-12-04: done as far as we can go; the rest waits on upstream (both PRs open, unmerged; do not build unmerged PR code). Docs already state current behaviour and the workaround (SQL script or bundle)

### T-199 PR #61: run the review-knowledge-doc skill over its 168 changed docs
- status: open
- next: After the T-65 2 GiB run: split the 168 knowledge files changed in kb/docs-2026-12-04 vs kb/windows-round-2026-12-03 (125 new, 16,328 lines added) by topic across a few review agents; each runs the skill steps 1-5 (read every file in full, checks a-j, fix without erasing), then one validate-docs-urls run over the branch; needs V's go-ahead
- from: 2026-12-04

### T-200 PR #61 review: lab re-runs to settle the claims the review left unverified
- status: open
- next: From the 2026-12-04 review-knowledge-doc pass (merge commits of kb/rev-a..g): Rust: Cargo fingerprint with the default target/ dir, 'const X: u8 = 255 + 1' under -O; Linux: robust mutex whose owner dies while another task is blocked; Python: multi-phase module without Py_mod_multiple_interpreters in an own-GIL interpreter, -i with PyREPL and PYTHONSTARTUP; PostgreSQL: pg_prove one session per file, DDL rolled back inside the pgTAP transaction; Deno: Debian and distroless images, 2.8.x register(), why offline jsr: deno ci exits 0; Node: native addons in permission audit mode on 24.22.1; NestJS: CQRS rethrowUnhandled. Give V a run table (tracker-status pattern) before running
- from: 2026-12-04
