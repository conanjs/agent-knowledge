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

### T-217 Settle or re-check the five open conflicts in the React and Next.js docs
- status: open
- next: grep '⚖️' knowledge/react knowledge/nextjs; re-read the official pages (Transitions batching in 19.3, compiler vs manual memoization, Server Function vs Server Action naming, request-time API lists, where updateTag may be called, next/link as a component prop)
- from: 2026-12-16

### T-218 Fill the gaps listed in react/learning-path.md and nextjs/learning-path.md
- status: open
- next: Pick from the 'not yet' rows: refs and custom Hooks, hydration and streaming SSR, Metadata, image and font optimization, i18n, staleTimes defaults, connection(), RTK Query with the App Router, UI primitives in Server Components
- from: 2026-12-16

### T-219 Have a judge check the claims the React and Next.js typed docs added beyond their deep dives
- status: open
- next: Typed docs cite saved pages for claims no judge saw (sampled at about 470 claims in the pre-commit review); run knowledge-judge on the typed docs with each run's cache
- from: 2026-12-16

### T-220 Fix the sources.json write race in fetch-source.mjs
- status: open
- next: Parallel research-workers of one run overwrite each other's entries (3 of 7 runs on 2026-12-16); lock or merge on write, and make evaluate-research take the cap per ledger
- from: 2026-12-16

### T-221 Decide the source-rank rules proposed by the T-218 follow-up runs
- status: open
- next: Read research/nextjs/research-plan.md §9.1 'Proposed rank rules' (nextjs.org/blog/, raw.githubusercontent.com/vercel/next.js/, headlessui.com/, unpkg.com npm scopes) and add the approved ones to source-ranks.json
- from: 2026-12-16

### T-222 Re-run the primitives-in-Server-Components deep dive to a judge PASS
- status: open
- next: research/react/primitives-in-server-components-2026-12-16 ended FAIL with three ⚠️ claims (Radix package.json link, Slot error without Slottable, Headless UI report reading); fix them from the saved files and run a fresh knowledge-judge round, then set the promoted deep dive to verified
- from: 2026-12-16
