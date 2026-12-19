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

### T-ms27wy PyTorch KB: run the GPU and multi-process claims
- status: open
- next: GPU lab of 2026-12-19 (research/pytorch/gpu-lab-2026-12-19/) ran async timing, memory, autocast+GradScaler, 2-process DDP with set_epoch and the omitted backend on one GTX 1650 Ti in WSL2; left: torch.compile's default backend succeeding on the GPU, which needs a compiler: V runs 'sudo apt-get install -y build-essential python3.12-dev' in WSL Ubuntu-24.04, then rerun g07_compile.py per that README and update devices-and-speed/torch-compile.md
- from: 2026-12-16
- updated: 2026-12-19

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

### T-f0cc2n Three.js: cover the 31 manual pages not yet in the KB
- status: open
- next: knowledge/threejs/learning-path.md lists them (WebXR, physics, fog, text, lines, OffscreenCanvas, Setup, most Tips and Solutions); also settle the R3F legacy prop conflict (Canvas page says Enables, hooks page says Disables) from the @react-three/fiber 9.8.2 source; plan one research run per group with V's approval
- from: 2026-12-16

### T-thgfey Vite KB: settle the open conflicts the research left
- status: open
- next: Each is marked in its doc: default build.target Baseline date (2026-01-01 vs 2025-05-01), optimizeDeps.entries default, handleHotUpdate per environment, whether the Environment API is recommended, runner.import return type, runInlinedModule, Node require(esm) on <=22, the Vitest browser provider; re-read the pages after the next Vite/Vitest minor or run a small lab probe
- from: 2026-12-16

### T-3bepq6 Vite/Vitest KB: cover what the research left out
- status: open
- next: Not covered: CVE-2026-39364, Preview and Worker options pages, Getting Started scaffolding; Vitest 5.0 -> 5.1.2 changes, mockReset/restoreMocks defaults, browser provider pages, the CLI flag list; lab probes suggested: vitest.config without mergeConfig drops define, nested vi.mock error, DEBUG=vitest:projects shared vs own server
- from: 2026-12-16

### T-cgjqsq TensorFlow KB: run the GPU, TensorFlow Serving and tensorflowjs_converter behaviours in a lab
- status: open
- next: GPU lab of 2026-12-19 (research/tensorflow/gpu-lab-2026-12-19/) ran memory growth, memory_limit, XLA jit_compile, the mixed precision policy, a Serving REST call and tensorflowjs_converter; left: mixed precision speed, which needs a GPU with Tensor Cores (the lab's GTX 1650 Ti has none): time it once on such a card and record it in devices-and-performance/mixed-precision-and-xla.md
- from: 2026-12-16
- updated: 2026-12-19

### T-6n41rn TensorFlow KB: settle the open conflicts and unsourced points
- status: open
- next: Work through the open conflicts in each doc's pitfalls section (map parallelism default, tf.lite.Interpreter removal version, ai-edge-litert minimum Python, reset_states vs reset_state, REST regress result key) and the gaps in research/tensorflow/*/report.md
- from: 2026-12-16

### T-ht5brk Vue: run the lab probes left open
- status: open
- next: Add probes in research/vue/lab-2026-12-16 for Nuxt swr route rules, Vapor .delegate with stopPropagation, getCurrentInstance under Vapor, v-memo issues 4262 and 12708, array params on catch-all routes, devalue escaping; record each result in its vue/ doc
- from: 2026-12-16

### T-7d270w Vue: cover the 18 guide pages not yet covered
- status: open
- next: Pick from the map in knowledge/vue/learning-path.md (Template Syntax, Event Handling, Forms, Custom Directives, Plugins, Testing, Security, Web Components...) and run a research run per group
- from: 2026-12-16

### T-aytwn9 Vue TypeScript deep dive: patch the round-4 judge warnings
- status: open
- next: research/vue/typescript-2026-12-16/report.md Round 4 lists them: §1 'the same runtime options' holds only outside production (KB-17); the peer-dep message also needs an fs option (R6); with a loader registered and TypeScript missing a relative import fails too, so 'takes the fast path instead' misleads (R7); a commenter's hedge was dropped (R25); §4.6 shows no run. Patch them, then run one knowledge-judge round, since a change no judge saw makes the PASS stale
- from: 2026-12-19

### T-mzftj7 Three.js textures deep dive: patch the round-4 soft warnings
- status: open
- next: research/threejs/textures-color-and-assets-2026-12-16/report.md Round 4 lists them: claims C60 and C62 in §6.1 overstate their sources, and §4 still has only two real runs. Patch §6.1, add a run only if a claim needs one, then run one knowledge-judge round
- from: 2026-12-19

### T-9zhskp Research tooling: stage1 ledger check fails runs recorded before the 2026-12-19 rank rules
- status: open
- next: evaluate-research.mjs stage1 failed the Vue and Three.js runs of 2026-12-16 on 2026-12-19 only because their ledgers record tier B where the rank rules added that day give tier A; make the check accept a ledger's recorded tier for runs older than the rule, or migrate the old ledgers
- from: 2026-12-19

### T-b5xe9h Research: AI-agent app development process (idea to production)
- status: open
- next: V approves research/ai-agent-apps/research-plan.md decisions D1-D6, then start Phase 1 issue-catalog run
- from: 2026-12-19 · carried over from 2026-12-16

### T-4h8yd2 KB doc: driving the Antigravity agent from another agent (agentapi CLI, permission grants)
- status: open
- next: Write a knowledge-doc/v1 how-to under knowledge/ai-agents/ from the 2026-12-19 runs: agentapi lives in %LOCALAPPDATA%/Programs/Antigravity/resources/bin/language_server.exe (agentapi subcommand; needs ANTIGRAVITY_LS_ADDRESS=127.0.0.1:<httpPort> and ANTIGRAVITY_CSRF_TOKEN from ~/.gemini/antigravity/daemon/hub_*.json of the live pid); new-conversation sets no workspace (metadata workspaces: []), so every file and command asked for approval although the global preset was TURBO; adding allow grants command(*), read_url(*), read_file(<dir>), write_file(<dir>) to ~/.gemini/config/config.json userSettings.globalPermissionGrants took effect without restarting (probe conversation 147ca1ff finished unattended); transcript via POST /exa.language_server_pb.LanguageServerService/ConvertTrajectoryToMarkdown with header x-codeium-csrf-token. Check Antigravity's official docs before writing; Antigravity language server 2.32.1. Also from the 2026-12-19 afternoon runs: the hub's GetAvailableModels endpoint (same POST + CSRF header) lists model ids, quota fraction and reset time (Claude Opus 5.5 High/Medium/Low, Claude Sonnet 5.5, Gemini models); new-conversation --model=claude-opus-5-5-high ran on that model (get-conversation-metadata planModel MODEL_PLACEHOLDER_M402); send-message --as-user is refused outside a sidecar ('--as-user can only be used by a sidecar'), and a plain send-message to a conversation id returned OK but did not show in the transcript; after an app restart the hub file and port change (hub_62324.json, Antigravity 2.39.0).
- from: 2026-12-19
- updated: 2026-12-19

### T-6pambr Settle where updateTag may be called (two Rank 1 Next.js pages disagree)
- status: open
- next: Read the next.js v16.5.2 source for updateTag's caller check (packages/next/src), and run one lab on next 16.5.2 calling it from a Route Handler and from a Server Function that is not a Server Action; then settle the ⚖️ entries in nextjs/data-and-caching/caching-and-revalidation-reference.md (Pitfalls) and revalidation.md (Edge cases). Split from T-0az0t0, which the 2026-12-19 source read closed for its two other conflicts
- from: 2026-12-19

### T-14dhcm Blind-test the knowledge-judge wording changed on 2026-12-19 and reinstall the agents
- status: open
- next: The role-map rule (IW-24) and the new rule that every probe value a doc reports must be in expect= were applied by hand by Claude agents that knew the expected outcome. Build the agents from main (agent-config-next agents/build/build-agents.mjs; research/judge-leftovers-2026-12-19/codex-items/build-local-agents.mjs shows an isolated build), run a fresh knowledge-judge on calibration run-l6q2 and on one probe case with a value printed outside expect=, record the result in instruction-wording-findings.md, then reinstall ~/.claude/agents with V's OK
- from: 2026-12-19

### T-kfcv8b Harness: make stdout expect= checks end-anchored, and record absent headers as absent
- status: open
- next: run-code-harness's stdout: check is a substring test, so the last value of an expect= line is open-ended (probe-13's apiHits=4 also matches 40-49); end each result line with a fixed token or match whole lines, with a scenario. probe-04 prints 'none' for a missing Sec-Fetch-Site, which is also a real header value: print 'absent' and rerun once (research/judge-leftovers-2026-12-19/rejudge-claude-nextjs/README.md, SOFT_WARN on authentication-and-authorization.md:71)
- from: 2026-12-19
