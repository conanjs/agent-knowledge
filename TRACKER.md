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

### T-216 Babylon.js: cover the physics, particle and loader areas the runs left out
- status: open
- next: Run research-orchestrator (full-verified) for knowledge/babylonjs/physics-and-particles/ and assets-and-animation/: physics constraints, raycast and shape cast, character controller, PhysicsMaterial combine modes, sub-emitters, ParticleHelper, the Node Particle Editor, the GLTF2Export API, Draco/meshopt decoder config, ContainerAssetTask; synthesize into the existing subtopics
- from: 2026-12-16

### T-217 Babylon.js: textures doc and the uncovered docs sections
- status: open
- next: rendering/ has no textures doc (formats and KTX2, sampling modes, render targets); docs sections with no subtopic yet: Audio, Post Processes, Sprites, Frame Graph, Flow Graph, Viewer, Crowd Navigation, Exporters (see knowledge/babylonjs/learning-path.md). Plan one run per area V wants
- from: 2026-12-16

### T-218 Babylon.js: settle the open conflicts left in the pitfalls sections
- status: open
- next: Six ⚖️ conflicts in knowledge/babylonjs/: Playground build version, localhost over HTTPS for WebXR, WebGL2 morph-target attribute limit, AssetsManager task count, maxSimultaneousLights ceiling, shadow filter default (docs vs 9.40.0 source). Settle each with one lab run or a source read, then edit the doc
- from: 2026-12-16

### T-219 Source ranks for Babylon.js hosts: V decides
- status: open
- next: research/babylonjs/research-plan.md section 10 lists 8 proposed source-rank rules (doc.babylonjs.com, github.com/BabylonJS, jsDelivr/unpkg/raw @babylonjs, registry.khronos.org/glTF -> 1; blogs.windows.com/windowsdeveloper -> 4). Ask V which to add to the source-ranks config
- from: 2026-12-16

### T-220 fetch-source: parallel workers overwrite sources.json
- status: open
- next: frameworks/knowledge/tools fetch-source.mjs rewrites RUN/sources.json without a lock, so parallel workers lose entries (seen in the 2026-12-16 Babylon.js runs; one cache file cc165147ea06.txt has no entry). Add a lock or append-merge, plus a test scenario
- from: 2026-12-16
