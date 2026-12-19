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

### T-bda7xm Have a judge check the claims the React and Next.js typed docs added beyond their deep dives
- status: open
- next: Typed docs cite saved pages for claims no judge saw (sampled at about 470 claims in the pre-commit review); run knowledge-judge on the typed docs with each run's cache
- from: 2026-12-16

### T-0az0t0 Settle the two definitional Next.js conflicts: what makes a Server Action, and which APIs are request-time APIs
- status: open
- next: No run can settle them: read the next.js source at v16.5.2 (packages/next/src) for how it classifies a Server Action and which APIs it treats as request data, or ask on the Next.js repo; update the ⚖️ entries in nextjs/data-and-caching/server-functions.md, caching-layers.md and data-and-caching-deep-dive.md
- from: 2026-12-17

### T-382dh5 Re-check the partly settled React lab conflicts on a production build
- status: open
- next: research/nextjs/lab-conflicts-2026-12-16/README.md runs 1 and 2 used React's development build: rerun run 1 (several Transitions) with the production build and inside Next.js, and run 2 (compiler) with panicThreshold and the lint rule; update the ⚖️ rows in react/core/suspense-transitions-and-actions.md and react-compiler.md
- from: 2026-12-17

### T-2p8mnj FastAPI: 16 official docs pages still 'not yet' after the T-pkpnc2 runs
- status: open
- next: knowledge/fastapi/learning-path.md map and research/fastapi/research-plan.md section 10 list them (schema-extra-example, extra-data-types, query-param-models, request-forms, request-forms-and-files, frontend, debugging, path-operation-advanced-configuration, response-change-status-code, using-request-directly, dataclasses, advanced-python-types, json-base64-bytes and index pages); ask V whether any matter before another run
- from: 2026-12-17

### T-sbdrg3 Close SSE knowledge gaps left open on 2026-12-16
- status: open
- next: Research or lab: the HTTP/2 case of the 6-connection cap (needs a TLS lab), Cloudflare buffering and 125 s between bytes, Google Cloud LB idle timeout, ASP.NET Core keep-alive default, NATS JetStream replay, and the example server's 64 KiB slow-client branch (research/web-apis/sse-lab-2026-12-16/resumable-server.mjs)
- from: 2026-12-16

### T-s9kcbs Point nestjs/learning-path.md SSE row at the new SSE docs
- status: open
- next: In knowledge/nestjs/learning-path.md, link the Server-Sent Events row to web-apis/server-sent-events/sse-server-frameworks.md (outside the SSE session's folder, so left for a NestJS-owned change)
- from: 2026-12-16

### T-ms27wy PyTorch KB: run the GPU and multi-process claims
- status: open
- next: knowledge/pytorch/devices-and-speed/ and distributed/ rest on documentation only (lab 2026-12-16 was CPU-only Windows): on a CUDA machine run once each of async timing, allocated vs reserved memory, autocast+GradScaler, a 2-process DDP job with set_epoch; also torch.compile's default backend (lab had no C++ compiler). Record in research/pytorch/ and the matching docs
- from: 2026-12-16

### T-8pp3rf PyTorch KB: docs the runs left out
- status: open
- next: From the run reports in research/pytorch/*-2026-12-16/report.md: a DDP constructor-options reference, an ExecuTorch how-to (docs read were 1.5, PyPI had 1.6.0 on 2026-12-16), AOTInductor, SafeTensors and CVE-2025-32434 in serialization, data-loading gaps (padding collate example, /dev/shm, forkserver NumPy seeding), torch.func, FSDP; see knowledge/pytorch/learning-path.md 'Not covered here yet'
- from: 2026-12-16

### T-j1dc7e Research tools: CAP from the run, probe timeout, Windows-safe fetch-source lock
- status: open
- next: (1) the sources.json lock is on main (PR #119); left: (2) make the ledger and stage1 checks read each profile's cap from the run's plan.md instead of --cap flags; (3) raise or make configurable the 10-15 s probe timeout; (4) fetch-source.mjs retries its 'wx' lock only on EEXIST, but on Windows a busy lock file can also give EPERM, EACCES or EBUSY (lock lab 2026-12-17: 547 of 800 increments, then a stale lock): retry on those too; add a scenario for each
- from: 2026-12-16
- updated: 2026-12-19

### T-bqx645 Babylon.js: cover the physics, particle and loader areas the runs left out
- status: open
- next: Run research-orchestrator (full-verified) for knowledge/babylonjs/physics-and-particles/ and assets-and-animation/: physics constraints, raycast and shape cast, character controller, PhysicsMaterial combine modes, sub-emitters, ParticleHelper, the Node Particle Editor, the GLTF2Export API, Draco/meshopt decoder config, ContainerAssetTask; synthesize into the existing subtopics
- from: 2026-12-16

### T-42v82c Babylon.js: textures doc and the uncovered docs sections
- status: open
- next: rendering/ has no textures doc (formats and KTX2, sampling modes, render targets); docs sections with no subtopic yet: Audio, Post Processes, Sprites, Frame Graph, Flow Graph, Viewer, Crowd Navigation, Exporters (see knowledge/babylonjs/learning-path.md). Plan one run per area V wants
- from: 2026-12-16

### T-qpb0py Babylon.js: settle the open conflicts left in the pitfalls sections
- status: open
- next: Six ⚖️ conflicts in knowledge/babylonjs/: Playground build version, localhost over HTTPS for WebXR, WebGL2 morph-target attribute limit, AssetsManager task count, maxSimultaneousLights ceiling, shadow filter default (docs vs 9.40.0 source). Settle each with one lab run or a source read, then edit the doc
- from: 2026-12-16

### T-swtdwt Three.js: re-judge the textures-color-and-assets deep dive (draft)
- status: open
- next: knowledge/threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md is status draft after 3 FAIL rounds (4.0, 3.75, 4.25): fix its 3 warning claims from the saved cache in research/threejs/textures-color-and-assets-2026-12-16/, re-run the knowledge-judge once, set verified on PASS (the typed docs are already verified)
- from: 2026-12-16

### T-f0cc2n Three.js: cover the 31 manual pages not yet in the KB
- status: open
- next: knowledge/threejs/learning-path.md lists them (WebXR, physics, fog, text, lines, OffscreenCanvas, Setup, most Tips and Solutions); also settle the R3F legacy prop conflict (Canvas page says Enables, hooks page says Disables) from the @react-three/fiber 9.8.2 source; plan one research run per group with V's approval
- from: 2026-12-16

### T-thgfey Vite KB: settle the open conflicts the research left
- status: open
- next: Each is marked in its doc: default build.target Baseline date (2026-01-01 vs 2025-05-01), optimizeDeps.entries default, handleHotUpdate per environment, whether the Environment API is recommended, runner.import return type, runInlinedModule, Node require(esm) on <=22, the Vitest browser provider; re-read the pages after the next Vite/Vitest minor or run a small lab probe
- from: 2026-12-16

### T-a5s0na Vite lab: find why the dev-mode SSR script printed nothing
- status: open
- next: research/vite/lab-2026-12-16/ssr/dev.mjs (createServer middleware mode, ssrLoadModule and createServerModuleRunner) printed nothing in 90 s on vite 8.4.4; rerun with DEBUG=vite:* and a timeout, then add a dev-mode SSR claim to knowledge/vite/environments-and-ssr/server-side-rendering.md
- from: 2026-12-16

### T-3bepq6 Vite/Vitest KB: cover what the research left out
- status: open
- next: Not covered: CVE-2026-39364, Preview and Worker options pages, Getting Started scaffolding; Vitest 5.0 -> 5.1.2 changes, mockReset/restoreMocks defaults, browser provider pages, the CLI flag list; lab probes suggested: vitest.config without mergeConfig drops define, nested vi.mock error, DEBUG=vitest:projects shared vs own server
- from: 2026-12-16

### T-cgjqsq TensorFlow KB: run the GPU, TensorFlow Serving and tensorflowjs_converter behaviours in a lab
- status: open
- next: On a Linux or WSL2 machine with an NVIDIA GPU and Docker, run one probe per documentation-only statement (memory growth, memory_limit, mixed precision speed, XLA, Serving REST call, tfjs conversion) and record it in knowledge/tensorflow/lab-setup.md
- from: 2026-12-16

### T-39pssv TensorFlow KB: patch the judge's remaining warnings in the six promoted deep dives
- status: open
- next: Apply the warnings listed in research/tensorflow/*/verdicts/ to knowledge/tensorflow/*/*-deep-dive.md; the typed docs already carry the corrected wording
- from: 2026-12-16

### T-6n41rn TensorFlow KB: settle the open conflicts and unsourced points
- status: open
- next: Work through the open conflicts in each doc's pitfalls section (map parallelism default, tf.lite.Interpreter removal version, ai-edge-litert minimum Python, reset_states vs reset_state, REST regress result key) and the gaps in research/tensorflow/*/report.md
- from: 2026-12-16

### T-ht5brk Vue: run the lab probes left open
- status: open
- next: Add probes in research/vue/lab-2026-12-16 for Nuxt swr route rules, Vapor .delegate with stopPropagation, getCurrentInstance under Vapor, v-memo issues 4262 and 12708, array params on catch-all routes, devalue escaping; record each result in its vue/ doc
- from: 2026-12-16

### T-59nm5d Vue: re-judge the TypeScript deep dive (draft, 3 unverified claims)
- status: open
- next: Run a knowledge-judge round on knowledge/vue/typescript/typescript-deep-dive.md with the lab results in out/vue-tsc-*.txt and out/sfc-types.txt; mark it verified if it passes
- from: 2026-12-16

### T-7d270w Vue: cover the 18 guide pages not yet covered
- status: open
- next: Pick from the map in knowledge/vue/learning-path.md (Template Syntax, Event Handling, Forms, Custom Directives, Plugins, Testing, Security, Web Components...) and run a research run per group
- from: 2026-12-16

### T-b5xe9h Research: AI-agent app development process (idea to production)
- status: open
- next: V approves research/ai-agent-apps/research-plan.md decisions D1-D6, then start Phase 1 issue-catalog run
- from: 2026-12-19 · carried over from 2026-12-16

### T-921t1z Record findings from building the social network app in the knowledge base
- status: open
- next: Write up, with the review-knowledge-doc skill: a Server Component calling a function from a 'use client' module fails only at request time (Next.js 16.5.2); TypeORM 1.1.4 UPDATE/DELETE ... RETURNING returns [rows, count]; pnpm 12 allowBuilds for ERR_PNPM_IGNORED_BUILDS; session cookie and trusted origins behind a Next.js rewrite. Evidence: D:/Company/social-network-app/docs/DECISIONS.md
- from: 2026-12-19 · carried over from 2026-12-16

### T-4h8yd2 KB doc: driving the Antigravity agent from another agent (agentapi CLI, permission grants)
- status: open
- next: Write a knowledge-doc/v1 how-to under knowledge/ai-agents/ from the 2026-12-19 runs: agentapi lives in %LOCALAPPDATA%/Programs/Antigravity/resources/bin/language_server.exe (agentapi subcommand; needs ANTIGRAVITY_LS_ADDRESS=127.0.0.1:<httpPort> and ANTIGRAVITY_CSRF_TOKEN from ~/.gemini/antigravity/daemon/hub_*.json of the live pid); new-conversation sets no workspace (metadata workspaces: []), so every file and command asked for approval although the global preset was TURBO; adding allow grants command(*), read_url(*), read_file(<dir>), write_file(<dir>) to ~/.gemini/config/config.json userSettings.globalPermissionGrants took effect without restarting (probe conversation 147ca1ff finished unattended); transcript via POST /exa.language_server_pb.LanguageServerService/ConvertTrajectoryToMarkdown with header x-codeium-csrf-token. Check Antigravity's official docs before writing; Antigravity language server 2.32.1.
- from: 2026-12-19
