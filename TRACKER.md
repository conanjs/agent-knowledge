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

### T-203 Run the 17 runnable '(analysis, ours)' claims T-202 marked (R list)
- status: open
- next: The 15 rows of 'R list' in research/_audit/t202-markers-2026-12-04/README.md: .NET localization (4 rows, one needs an Alpine runtime-deps image), openapi-deep-dive:100 (ApiExplorer timing), node-permission :129 and :139, require-esm :71 (older Node image: ask V), Rust async (4 rows) and const (2 rows) with rustc 1.100.1. node-diagnostics :133 is being settled in the T-202 follow-up. One lab per topic, review-knowledge-doc before each docs commit
- from: 2026-12-04
- updated: 2026-12-04

### T-204 Settle the 3 T-200 D-list claims that need outside resources
- status: open
- next: research/_audit/t200-plan-2026-12-04/README.md section 5: MinIO wrong-region answer (needs a MinIO image source), the Deno GitHub Actions workflow (needs a push and an Actions run, V's OK as T-29), a glibc/ICU collation change (large image downloads): ask V which are worth it
- from: 2026-12-04

### T-205 Finish the T-202 consistency leftovers in the PR #61 docs
- status: open
- next: From the T-202 follow-up report: ado-net-deep-dive section 3.3 heading and :167 still state unmarked what :17/:57 mark unverified; node-diagnostics how-to Step 6 (:49) and Takeaway (:81) generalize from one 64 MiB-in-128 MiB run; [^lab-pg-kill] has no line numbers; node-diagnostics deep dive :133 keeps '(analysis, ours)' beside the new check marks; applying-migrations.md:213 disputed (A vs S); optional lab for node-diagnostics deep dive :159 (child_process channel for exec/execFile/fork). Review-knowledge-doc before the commit
- from: 2026-12-04
