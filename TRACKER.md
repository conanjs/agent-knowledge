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

### T-216 Three.js: re-judge the textures-color-and-assets deep dive (draft)
- status: open
- next: knowledge/threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md is status draft after 3 FAIL rounds (4.0, 3.75, 4.25): fix its 3 warning claims from the saved cache in research/threejs/textures-color-and-assets-2026-12-16/, re-run the knowledge-judge once, set verified on PASS (the typed docs are already verified)
- from: 2026-12-16

### T-217 Three.js: decide the proposed source-ranks rules
- status: open
- next: research/threejs/research-plan.md section 10 lists the proposed Rank 1 rules (threejs.org docs and manual, mrdoob/three.js source, Khronos glTF registry, gltf-transform.dev, pmndrs R3F/postprocessing/drei, three-types); V decides which to add to source-ranks.json
- from: 2026-12-16

### T-218 Three.js: cover the 31 manual pages not yet in the KB
- status: open
- next: knowledge/threejs/learning-path.md lists them (WebXR, physics, fog, text, lines, OffscreenCanvas, Setup, most Tips and Solutions); also settle the R3F legacy prop conflict (Canvas page says Enables, hooks page says Disables) from the @react-three/fiber 9.8.2 source; plan one research run per group with V's approval
- from: 2026-12-16

### T-219 Research tooling: lock sources.json in fetch-source.mjs and per-profile ledger caps
- status: open
- next: fetch-source.mjs rewrites sources.json without a lock, so parallel research workers erased each other's entries (Three.js R8, 2026-12-16); the ledger check takes one --cap for all profiles, so ground-truth runs with cap 6 fail at the default 4: add a file lock and read each profile's cap from plan.md
- from: 2026-12-16
