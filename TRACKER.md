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

### T-216 Vue: run the lab probes left open
- status: open
- next: Add probes in research/vue/lab-2026-12-16 for Nuxt swr route rules, Vapor .delegate with stopPropagation, getCurrentInstance under Vapor, v-memo issues 4262 and 12708, array params on catch-all routes, devalue escaping; record each result in its vue/ doc
- from: 2026-12-16

### T-217 Vue: re-judge the TypeScript deep dive (draft, 3 unverified claims)
- status: open
- next: Run a knowledge-judge round on knowledge/vue/typescript/typescript-deep-dive.md with the lab results in out/vue-tsc-*.txt and out/sfc-types.txt; mark it verified if it passes
- from: 2026-12-16

### T-218 Vue: cover the 18 guide pages not yet covered
- status: open
- next: Pick from the map in knowledge/vue/learning-path.md (Template Syntax, Event Handling, Forms, Custom Directives, Plugins, Testing, Security, Web Components...) and run a research run per group
- from: 2026-12-16

### T-219 Vue: decide source-rank rules for Vue sites
- status: open
- next: V decides whether to add vuejs.org, blog.vuejs.org, router.vuejs.org, pinia.vuejs.org, nuxt.com/docs, volarjs.dev and github.com/vuejs as Rank 1 (svelte.dev/blog Rank 4) in source-ranks.json
- from: 2026-12-16
