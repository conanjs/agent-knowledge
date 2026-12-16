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

### T-216 webgpu: decide the source-rank rules the five runs proposed
- status: open
- next: V decides: gpuweb.github.io/gpuweb/ 1, dawn.googlesource.com/dawn/ 1, webkit.org/blog/ 1, www.firefox.com/en-US/firefox/ 1, codelabs.developers.google.com/ 4, developer.chrome.com/docs/ 4, toji.dev/ 6, and webgpufundamentals.org/ (judges rated it 3 in one run and 6 in three); reports are in research/webgpu/*/report.md
- from: 2026-12-16

### T-217 webgpu: run the browser-only behaviours in real browsers
- status: open
- next: In Chrome, Firefox and Safari: the detect-and-fall-back how-to's code (assembled, never executed), a device loss with reason unknown, canvas presentation; record each browser version. Also read the current Safari version (Apple's release-notes page needs JavaScript)
- from: 2026-12-16

### T-218 webgpu: cover the specification chapters the learning path marks not yet
- status: open
- next: A second research wave: render bundles, draw calls, blending and stencil, occlusion queries, external textures, canvas colour spaces, per-feature behaviour, texture format tables; WGSL statements, operators, texture and sampler types, per-function built-in signatures; a Direct3D 12 / Metal / Vulkan mapping table (no source found yet)
- from: 2026-12-16

### T-219 webgpu: re-read the unsampled claims of the wgsl typed docs
- status: open
- next: The review of 2026-12-16 re-read 87 of 346 claims in knowledge/webgpu/wgsl/ and corrected 4 (dropped conditions); re-read the rest against research/webgpu/wgsl-2026-12-16/cache, and merge the uniformity rules that entry-points-and-built-ins.md and what-the-compiler-rejects.md both state
- from: 2026-12-16

### T-220 webgpu: link threejs and babylonjs once those topics are merged
- status: open
- next: Check that knowledge/threejs/ and knowledge/babylonjs/ exist, then re-add the Related line removed from knowledge/webgpu/wgsl/entry-points-and-built-ins.md and confirm the other webgpu docs' path links resolve
- from: 2026-12-16
