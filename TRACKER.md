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

### T-65 java: cover the lookup-only Java branches with labs
- status: open
- next: HttpClient timeouts, System.Logger/JUL and modules/jlink are lab-backed since 2026-12-04 (research/java/lookup-branches-2026-12-04/). Left: reflection limits and the G1 vs ZGC pause comparison, still lookup-only in knowledge/java/decision-map.md
- from: 2026-12-01
- updated: 2026-12-04
- note: 2026-12-04: 3 of 5 branches done

### T-184 EF Core on PostgreSQL: recheck the concurrent Migrate() race after an upstream fix
- status: waiting
- priority: low
- next: Startup migrate, idempotent script and kill-lock reran on Npgsql 11.0.0 on 2026-12-04 (research/dotnet/efcore-lab/postgres/npgsql11/rerun-2026-12-04/): lock behaviour same as 10.0.4. Left: when npgsql/efcore.pg#4163 or dotnet/efcore#39868 merges, or 11.0.1 ships (both PRs open, 11.0.0 newest on 2026-12-04), rerun npgsql11/run.sh with the fixed version (3 lock-race runs) and update the #4162 rows in knowledge/ef-core/applying-migrations.md
- waiting-on: npgsql/efcore.pg#4163, dotnet/efcore#39868 or Npgsql EF 11.0.1
- from: 2026-12-03
- updated: 2026-12-04

### T-198 ORM problem classes: cite the measured SET NOT NULL lock
- status: open
- next: knowledge/performance/code-review/problem-classes-orm-and-migrations.md:123 says the manual does not state which lock SET NOT NULL takes when it validates a NOT VALID not-null constraint; cite research/postgresql/review-additions-2026-12-04/out/f8-pg18.txt lines 99 and 105 (AccessExclusiveLock with a full scan, PG 18.7)
- from: 2026-12-04
