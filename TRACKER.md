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

### T-200 PR #61 review: lab re-runs to settle the claims the review left unverified
- status: open
- next: Done 2026-12-04: the 11 local labs (L1-L10, L12) settled T-200 items 1-7, 11, 12 and most of 10, plus about 40 more claims; results and corrections in research/_audit/t200-plan-2026-12-04/README.md 'Results'. Left: #8 and #9 need the L5-dl downloads (Deno debian/distroless 2.9.8 and alpine 2.8.1/2.8.3 images, about 221 MiB compressed, plus denort): ask V; #10's 'why exit 0' needs a read of the Deno 2.9.8 source. Optional with V's OK: L8-dl (OpenAPI packages, about 6.2 MB), L11 (22 MB of Go modules)
- from: 2026-12-04
- updated: 2026-12-04

### T-201 Settle the 38 source-only claims PR #61 left unverified (T-200 plan B list)
- status: open
- next: Work through research/_audit/t200-plan-2026-12-04/README.md section 4: open each named doc or source file, cite it, turn the marker into a check mark or a correction; no lab runs needed; review-knowledge-doc before each docs commit
- from: 2026-12-04

### T-202 Mark the '(analysis, ours)' lines without a warning marker in the PR #61 docs
- status: open
- next: 78 lines in the 168 PR #61 files say '(analysis, ours)' with no warning marker (T-200 plan section 7 flag 2); some are runnable behaviour claims (require-esm-and-cjs-interop.md:64, node-diagnostics-channel-and-reports-deep-dive.md:133, ado-net-deep-dive.md:64): add the marker or settle them, consistently
- from: 2026-12-04
