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

### T-216 Vite KB: add source-rank rules for Vite and Vitest sites
- status: open
- next: V decides: vite.dev/, github.com/vitejs/ and raw.githubusercontent.com/vitejs/ (issues and pulls stay 6), rolldown.rs/, v6/v7.vite.dev/guide/, vitest.dev/, github.com/vitest-dev/vitest/ -> Rank 1; voidzero.dev/posts/, offsec.com/blog/, mercedes-benz.io/blog/ -> Rank 4; the judges ranked these by hand in research/vite/*/verdicts/
- from: 2026-12-16

### T-217 Vite KB: settle the open conflicts the research left
- status: open
- next: Each is marked in its doc: default build.target Baseline date (2026-01-01 vs 2025-05-01), optimizeDeps.entries default, handleHotUpdate per environment, whether the Environment API is recommended, runner.import return type, runInlinedModule, Node require(esm) on <=22, the Vitest browser provider; re-read the pages after the next Vite/Vitest minor or run a small lab probe
- from: 2026-12-16

### T-218 Vite lab: find why the dev-mode SSR script printed nothing
- status: open
- next: research/vite/lab-2026-12-16/ssr/dev.mjs (createServer middleware mode, ssrLoadModule and createServerModuleRunner) printed nothing in 90 s on vite 8.4.4; rerun with DEBUG=vite:* and a timeout, then add a dev-mode SSR claim to knowledge/vite/environments-and-ssr/server-side-rendering.md
- from: 2026-12-16

### T-219 research tools: fetch-source overwrites sources.json when workers run in parallel
- status: open
- next: Seen in the Vite runs of 2026-12-16 (parallel research workers in one run folder); make fetch-source merge into sources.json under a lock or per-worker files, and add a scenario under frameworks/knowledge/tools/*/tests/
- from: 2026-12-16

### T-220 Vite/Vitest KB: cover what the research left out
- status: open
- next: Not covered: CVE-2026-39364, Preview and Worker options pages, Getting Started scaffolding; Vitest 5.0 -> 5.1.2 changes, mockReset/restoreMocks defaults, browser provider pages, the CLI flag list; lab probes suggested: vitest.config without mergeConfig drops define, nested vi.mock error, DEBUG=vitest:projects shared vs own server
- from: 2026-12-16
