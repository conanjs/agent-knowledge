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

### T-204 Settle the 3 T-200 D-list claims that need outside resources
- status: open
- next: research/_audit/t200-plan-2026-12-04/README.md section 5: MinIO wrong-region answer (needs a MinIO image source), the Deno GitHub Actions workflow (needs a push and an Actions run, V's OK as T-29), a glibc/ICU collation change (large image downloads): ask V which are worth it
- from: 2026-12-04

### T-212 Software roles KB: add PMI material to the project-manager docs
- status: open
- next: pmi.org refuses the fetch tool and web.archive.org returned HTTP 429 to every request on 2026-12-09 (research/software-roles/project-risk-and-pmi-2026-12-09/report.md). Retry at another time or network: research PMBOK principles and performance domains, Talent Triangle, Agile Practice Guide roles, PMI risk-response names; then add PMI rows to knowledge/software-roles/project-manager/role-and-accountabilities.md and practices-and-artifacts.md
- from: 2026-12-09

### T-213 Software roles KB: decide 7 more proposed source-ranks.json rules
- status: open
- next: Proposed by the 2026-12-09 follow-up runs (their report.md files): gov.uk/government/publications/orange-book/ 1, gov.uk/government/publications/functional-standards-common-glossary/ 1, gao.gov/assets/ 4, nao.org.uk/reports/ 4, agilebusiness.org/dsdm-project-framework/ 1, framework.scaledagile.com/ 1, blackswanfarming.com/ 6; also dora.dev (runs rated 1 and 4) and cognitect.com/blog/ (left out: it would downgrade Nygard, cited as ADR originator)
- from: 2026-12-09
