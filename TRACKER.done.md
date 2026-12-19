# Done items

Items closed or dropped in TRACKER.md, newest first. Format and tool: tracker/v1 (agent-config, home/hooks/tracker/runtime/).

## Done

### T-rvf4k6 Record real runs for the React and Next.js worked examples that only trace a docs page
- status: done
- priority: low
- next: research/react/typed-docs-judge-2026-12-19/README.md (Left as reported) lists 11 docs whose worked example the judge rated a trace, not a run; pick the ones worth a lab run (next 16.5.2, react 19.3) and replace or extend the trace with recorded input and output
- from: 2026-12-19 · T-bda7xm, commit d40100f7
- closed: 2026-12-19 · Worked examples of 9 Next.js and 5 React docs are recorded harness runs (next16, reactlibs1), browser-only steps in Chromium (browser1, reactbrowser1); cross-judged and re-judged (research/judge-leftovers-2026-12-19/rejudge-claude-nextjs/, research/judge-leftovers-2026-12-19/rejudge-claude-react/). The React DevTools 'Memo' badge stays not run: it needs a browser extension in full Chromium, which the images do not have

### T-s8sf27 Code harness: browser probes for cookie and Proxy claims (D3-C6)
- status: done
- next: D3-C6 in knowledge/nestjs/security-and-observability/authentication-and-authorization.md (the web-side Proxy check must accept the cookie name in use) still rests on the app report: it needs a browser, which run-code-harness design section 3.6 leaves out of v1. Decide whether a headless-browser runtime is worth adding; if so, add it with a scenario, probe D3-C6 and re-judge
- from: 2026-12-19
- closed: 2026-12-19 · browser1 runtime (Playwright 1.66.1, Chromium 161.0.8219.4, Debian 12); probe-05 observed D3-C6 for both cookie settings; Codex judge plus a fix round, re-judged PASS (research/judge-leftovers-2026-12-19/rejudge-claude-nextjs/)

### T-gxdnq6 KB doc: reclaiming WSL 2 and Docker Desktop disk space on Windows
- status: done
- next: Write a knowledge-doc/v1 how-to (check the WSL and Docker Desktop docs first) from the 2026-12-19 run: WSL 3.0.5.0 'wsl --manage Ubuntu-24.04 --compact' ran without admin rights after 'wsl --terminate' and shrank ext4.vhdx from 27.53 GB to 4.18 GB (df showed 3.6 GB used); Docker Desktop's %LOCALAPPDATA%/Docker/wsl/disk/docker_data.vhdx (15.3 GB, ~11 GB of images, volumes and build cache per 'docker system df') is not sparse (fsutil sparse queryflag) and is not a WSL distribution, so it needs Optimize-VHD or diskpart 'compact vdisk' from an elevated shell with Docker Desktop stopped; that step was not run
- from: 2026-12-19
- closed: 2026-12-19 · knowledge/windows/storage/wsl2-docker-disk-reclaim.md (how-to, 9 saved official pages, lab note research/windows/wsl-disk-reclaim-2026-12-19); Claude judge PASS after one fix round (research/judge-leftovers-2026-12-19/judge-claude-t5b/)

### T-0g5ds0 research-orchestrator: allow the new harness runtimes (next16, typeorm1, pnpm12, nestauth1)
- status: done
- next: frameworks/knowledge/agents/research-orchestrator/body.md still lists only node24, python3, c and tsc as probe runtimes; the harness gained next16, typeorm1, pnpm12 and nestauth1 on branch claude/harness-app-runtimes-2026-12-19 (commit db35827f). Read knowledge/ai-agents/instruction-wording-findings.md first, then add them with when to use each and the image build step (docker build -t <image> - < <runtime>.Dockerfile)
- from: 2026-12-19
- closed: 2026-12-19 · research-orchestrator/body.md lists next16, typeorm1, pnpm12, nestauth1, reactlibs1, browser1, reactbrowser1 and tsc7 with limits and build order; also states that every probe value a doc reports must be in expect=

### T-1zg5az knowledge-judge: map 'Lookup notes' (and other knowledge-doc headings) to roles from the schema's section map
- status: done
- next: Judges mapped '## Lookup notes' to role 5 (reference) although frameworks/knowledge/schemas/_system.md section map puts it in role 6 (Pitfalls, ranks 1-6): Antigravity's phase-2 D1-P1 and Claude's phase-3 re-judge (r-nextjs-2, r-react-2 on 2026-12-19, research/judge-leftovers-2026-12-19/rejudge-claude/) raised CRITICAL_FAIL/WARN on Rank 6 and KB-17 findings that are allowed in role 6. body.md's role table lists only the research headings and says 'map each heading by what its content does'. Read knowledge/ai-agents/instruction-wording-findings.md, then make body.md take the knowledge-doc heading map from the schema (or put it into the judge input), add a calibration case, and re-run r-nextjs-2 and r-react-2
- from: 2026-12-19
- closed: 2026-12-19 · knowledge-judge/body.md step 1 takes knowledge-doc roles from the _system.md section map (embedded; a validator scenario keeps the two in sync); re-runs of r-nextjs-2 and r-react-2 dropped the role-dependent findings, calibration run-l6q2 PASS (research/judge-leftovers-2026-12-19/judge-claude-t5/); IW-24 records it as a non-blind test

### T-10v392 Code harness: runtimes for app-level probes (next build, TypeORM with PostgreSQL, pnpm)
- status: done
- next: 8 app/lab claims stay not_checkable (research/judge-leftovers-2026-12-19/app-labs-claude/README.md, on branch claude/leftovers-labs-2026-12-19): run-code-harness only has node:24.22.1-alpine, linlab:1 and tsc images, runs with no network on a read-only disk, rebuilds probes/ from the doc's code blocks and gives each probe 10 s. Add pinned images with the packages built in (next 16.5.2 + react 19.3.1, typeorm 1.1.4 + pg with a PostgreSQL service, pnpm 12.21.0, the auth package), a longer timeout for next build, then write one probe per claim (D1-C2, D3-C3, D3-C6, D2-P2, S2, S3, S5, S10) and re-judge
- from: 2026-12-19
- closed: 2026-12-19 · Harness runtimes next16, typeorm1, pnpm12, nestauth1 with per-runtime limits (commit db35827f); probes for 7 of 8 claims pass; D3-C6 moved to T-s8sf27; Antigravity judged the probe-backed claims (judge-antigravity-p3)

### T-y3dtyh Re-judge the six React and Next.js docs patched after round 2 of the typed-docs judge
- status: done
- priority: low
- next: research/react/typed-docs-judge-2026-12-19/README.md (Fixed after round 2) names the passages; copy each run's cache/ into this clone, write a spec for scripts/excerpt.mjs with those lines, and run one knowledge-judge (about 150,000 tokens)
- from: 2026-12-19 · T-bda7xm, commit d40100f7
- closed: 2026-12-19 · Independent re-judge on 2026-12-19 (Claude, research/judge-leftovers-2026-12-19/rejudge-claude/): the four WARN passages D1-J3, D1-J10, D1-J1, D2-J5 in the six docs pass; earlier: Codex and Antigravity shares, Claude phase-2 judge

### T-921t1z Record findings from building the social network app in the knowledge base
- status: done
- next: Write up, with the review-knowledge-doc skill: a Server Component calling a function from a 'use client' module fails only at request time (Next.js 16.5.2); TypeORM 1.1.4 UPDATE/DELETE ... RETURNING returns [rows, count]; pnpm 12 allowBuilds for ERR_PNPM_IGNORED_BUILDS; session cookie and trusted origins behind a Next.js rewrite. Evidence: D:/Company/social-network-app/docs/DECISIONS.md
- from: 2026-12-19 · carried over from 2026-12-16
- closed: 2026-12-19 · the four findings are in the KB (commit cdd28a4f): nextjs/rendering-and-routing/server-and-client-components.md, nestjs/data/typeorm-module.md, nodejs/pnpm-dependency-build-approval.md (new), nestjs/security-and-observability/authentication-and-authorization.md; evidence in research/social-network-app-2026-12-16/README.md; not judged yet

### T-bda7xm Have a judge check the claims the React and Next.js typed docs added beyond their deep dives
- status: done
- next: Typed docs cite saved pages for claims no judge saw (sampled at about 470 claims in the pre-commit review); run knowledge-judge on the typed docs with each run's cache
- from: 2026-12-16
- closed: 2026-12-19 · d40100f7: 328 sampled claims judged, 2 patch rounds; research/react/typed-docs-judge-2026-12-19/README.md

### T-0az0t0 Settle the two definitional Next.js conflicts: what makes a Server Action, and which APIs are request-time APIs
- status: done
- next: No run can settle them: read the next.js source at v16.5.2 (packages/next/src) for how it classifies a Server Action and which APIs it treats as request data, or ask on the Next.js repo; update the ⚖️ entries in nextjs/data-and-caching/server-functions.md, caching-layers.md and data-and-caching-deep-dive.md
- from: 2026-12-17
- closed: 2026-12-19

### T-s9kcbs Point nestjs/learning-path.md SSE row at the new SSE docs
- status: done
- next: In knowledge/nestjs/learning-path.md, link the Server-Sent Events row to web-apis/server-sent-events/sse-server-frameworks.md (outside the SSE session's folder, so left for a NestJS-owned change)
- from: 2026-12-16
- closed: 2026-12-19 · Linked Server-Sent Events in the HTTP row of knowledge/nestjs/learning-path.md to ../web-apis/server-sent-events/sse-server-frameworks.md (2026-12-19).

### T-8qe4kr fetch-source: parallel workers overwrite sources.json
- status: done
- next: frameworks/knowledge/tools fetch-source.mjs rewrites RUN/sources.json without a lock, so parallel workers lose entries (seen in the 2026-12-16 Babylon.js runs; one cache file cc165147ea06.txt has no entry). Add a lock or append-merge, plus a test scenario
- from: 2026-12-16
- closed: 2026-12-19 · fetch-source.mjs merges sources.json under a lock file since c17a796, on main through PR #119

### T-swtdwt Three.js: re-judge the textures-color-and-assets deep dive (draft)
- status: done
- next: knowledge/threejs/textures-color-and-assets/textures-color-and-assets-deep-dive.md is status draft after 3 FAIL rounds (4.0, 3.75, 4.25): fix its 3 warning claims from the saved cache in research/threejs/textures-color-and-assets-2026-12-16/, re-run the knowledge-judge once, set verified on PASS (the typed docs are already verified)
- from: 2026-12-16
- closed: 2026-12-19

### T-mf6csp Research tooling: lock sources.json in fetch-source.mjs and per-profile ledger caps
- status: done
- next: fetch-source.mjs rewrites sources.json without a lock, so parallel research workers erased each other's entries (Three.js R8, 2026-12-16); the ledger check takes one --cap for all profiles, so ground-truth runs with cap 6 fail at the default 4: add a file lock and read each profile's cap from plan.md
- from: 2026-12-16
- closed: 2026-12-19 · lock and --cap <profile>=<n> on main through PR #119; reading caps from plan.md moved to T-j1dc7e

### T-a5s0na Vite lab: find why the dev-mode SSR script printed nothing
- status: done
- next: research/vite/lab-2026-12-16/ssr/dev.mjs (createServer middleware mode, ssrLoadModule and createServerModuleRunner) printed nothing in 90 s on vite 8.4.4; rerun with DEBUG=vite:* and a timeout, then add a dev-mode SSR claim to knowledge/vite/environments-and-ssr/server-side-rendering.md
- from: 2026-12-16
- closed: 2026-12-19 · Reran research/vite/lab-2026-12-16/ssr/dev.mjs with DEBUG=vite:* on 2026-12-19 (vite 8.4.4, Node 24.22.1): did not reproduce the 90 s silence, finished in ~4.6 s printing both renders (640 lodash-es files transformed with noExternal: true; 2026-12-16 cause remains unknown). Added dated section to README.md and one lab-checked row to knowledge/vite/environments-and-ssr/server-side-rendering.md.

### T-578mta research tools: fetch-source overwrites sources.json when workers run in parallel
- status: done
- next: Seen in the Vite runs of 2026-12-16 (parallel research workers in one run folder); make fetch-source merge into sources.json under a lock or per-worker files, and add a scenario under frameworks/knowledge/tools/*/tests/
- from: 2026-12-16
- closed: 2026-12-19 · same fix as T-8qe4kr: fetch-source.mjs lock, on main through PR #119

### T-39pssv TensorFlow KB: patch the judge's remaining warnings in the six promoted deep dives
- status: done
- next: Apply the warnings listed in research/tensorflow/*/verdicts/ to knowledge/tensorflow/*/*-deep-dive.md; the typed docs already carry the corrected wording
- from: 2026-12-16
- closed: 2026-12-19 · Applied judge warnings from research/tensorflow/*/verdicts/ (latest rounds) to all six knowledge/tensorflow/*/*-deep-dive.md files using saved verdict quotes and matching typed-doc wording (no new sources; cache/ is not present in the worktree), keeping footnotes and References consistent (2026-12-19).

### T-59nm5d Vue: re-judge the TypeScript deep dive (draft, 3 unverified claims)
- status: done
- next: Run a knowledge-judge round on knowledge/vue/typescript/typescript-deep-dive.md with the lab results in out/vue-tsc-*.txt and out/sfc-types.txt; mark it verified if it passes
- from: 2026-12-16
- closed: 2026-12-19

### T-sphxee Decide source-ranks rules proposed by the SSE research runs
- status: done
- next: Review the proposed rules (redis.io/docs/ 1, fastapi.tiangolo.com/ 1, starlette.dev/ 1, github.com/nestjs/nest/ 1, github.com/sysid/sse-starlette/ 1, mercure.rocks/docs/ 1, developers.cloudflare.com/ 1, bun.com/ 1, evilmartians.com/chronicles/ 4) in research/web-apis/sse-*-2026-12-16/report.md and add the approved ones to source-ranks.json
- from: 2026-12-16
- closed: 2026-12-19 · rank rules committed in 4f60585

### T-7nx2am Source ranks for Babylon.js hosts: V decides
- status: done
- next: research/babylonjs/research-plan.md section 10 lists 8 proposed source-rank rules (doc.babylonjs.com, github.com/BabylonJS, jsDelivr/unpkg/raw @babylonjs, registry.khronos.org/glTF -> 1; blogs.windows.com/windowsdeveloper -> 4). Ask V which to add to the source-ranks config
- from: 2026-12-16
- closed: 2026-12-19

### T-9xnjtb Three.js: decide the proposed source-ranks rules
- status: done
- next: research/threejs/research-plan.md section 10 lists the proposed Rank 1 rules (threejs.org docs and manual, mrdoob/three.js source, Khronos glTF registry, gltf-transform.dev, pmndrs R3F/postprocessing/drei, three-types); V decides which to add to source-ranks.json
- from: 2026-12-16
- closed: 2026-12-19

### T-h96fy0 Vite KB: add source-rank rules for Vite and Vitest sites
- status: done
- next: V decides: vite.dev/, github.com/vitejs/ and raw.githubusercontent.com/vitejs/ (issues and pulls stay 6), rolldown.rs/, v6/v7.vite.dev/guide/, vitest.dev/, github.com/vitest-dev/vitest/ -> Rank 1; voidzero.dev/posts/, offsec.com/blog/, mercedes-benz.io/blog/ -> Rank 4; the judges ranked these by hand in research/vite/*/verdicts/
- from: 2026-12-16
- closed: 2026-12-19 · rank rules committed in de7fd1a

### T-bbhf85 TensorFlow KB: decide source-rank rules for tensorflow.org, keras.io, ai.google.dev/edge/litert, openxla.org, github.com/tensorflow and github.com/keras-team/keras
- status: done
- next: V reads the proposed rules in research/tensorflow/*/report.md and approves or rejects each; none was added
- from: 2026-12-16
- closed: 2026-12-19 · rank rules committed in 978d5fa

### T-ak7jqz Vue: decide source-rank rules for Vue sites
- status: done
- next: V decides whether to add vuejs.org, blog.vuejs.org, router.vuejs.org, pinia.vuejs.org, nuxt.com/docs, volarjs.dev and github.com/vuejs as Rank 1 (svelte.dev/blog Rank 4) in source-ranks.json
- from: 2026-12-16
- closed: 2026-12-19 · rank rules committed in dad51cb

### T-raj5py source-ranks: developer.chrome.com/docs/ and webkit.org/blog/ rules
- status: done
- next: V decides: as host-wide rules they contradict existing docs (cloudflare/turnstile and js-runtime rate Chrome docs Rank 1, WebKit blog Rank 4); options: no rule (rate per claim), or the rule plus changing those docs
- from: 2026-12-16
- closed: 2026-12-19

### T-qww5xj Settle or re-check the five open conflicts in the React and Next.js docs
- status: done
- next: grep '⚖️' knowledge/react knowledge/nextjs; re-read the official pages (Transitions batching in 19.3, compiler vs manual memoization, Server Function vs Server Action naming, request-time API lists, where updateTag may be called, next/link as a component prop)
- from: 2026-12-16
- closed: 2026-12-17

### T-pkpnc2 FastAPI: cover the official docs pages marked 'not yet'
- status: done
- next: knowledge/fastapi/learning-path.md map lists them (response status codes, cookies and headers, OpenTelemetry, templates, static files, WSGI, OpenAPI callbacks/webhooks, generate-clients, JSON Lines streaming, GraphQL and others); ask V which matter, then research them as new runs
- from: 2026-12-16
- closed: 2026-12-17

### T-zfz6w6 FastAPI: run the lab items the 2026-12-16 lab left out
- status: done
- next: Not run: JSON speed (orjson vs default), Nginx proxy buffering for streams, pydantic-settings case_sensitive on Windows, a dependency override across a relative import, per-worker memory and SIGTTIN/SIGTTOU with --workers. Add probes to research/fastapi/lab-2026-12-16/ (one run each), then update the matching knowledge/fastapi docs
- from: 2026-12-16
- closed: 2026-12-17

### T-cxafnd FastAPI: decide the source-rank rules the six runs proposed
- status: done
- next: research/fastapi/research-plan.md section 10 lists them (Rank 1: fastapi.tiangolo.com, github.com/fastapi/fastapi, starlette.dev, github.com/Kludex/starlette, uvicorn.dev, docs.sqlalchemy.org, sqlmodel.tiangolo.com, docs.pydantic.dev, github.com/agronholm/anyio; Rank 4: goshippo.com/blog, honeybadger.io/blog, render.com/articles); each run's report.md has the full list. Ask V which to add to the rank rules
- from: 2026-12-16
- closed: 2026-12-17

### T-qdsmdr Re-run the primitives-in-Server-Components deep dive to a judge PASS
- status: done
- next: research/react/primitives-in-server-components-2026-12-16 ended FAIL with three ⚠️ claims (Radix package.json link, Slot error without Slottable, Headless UI report reading); fix them from the saved files and run a fresh knowledge-judge round, then set the promoted deep dive to verified
- from: 2026-12-16
- closed: 2026-12-16

### T-4px9xm Fix the sources.json write race in fetch-source.mjs
- status: done
- next: Parallel research-workers of one run overwrite each other's entries (3 of 7 runs on 2026-12-16); lock or merge on write, and make evaluate-research take the cap per ledger
- from: 2026-12-16
- closed: 2026-12-16

### T-tzqmmt Decide the source-rank rules proposed by the T-33hcp5 follow-up runs
- status: done
- next: Read research/nextjs/research-plan.md §9.1 'Proposed rank rules' (nextjs.org/blog/, raw.githubusercontent.com/vercel/next.js/, headlessui.com/, unpkg.com npm scopes) and add the approved ones to source-ranks.json
- from: 2026-12-16
- closed: 2026-12-16

### T-33hcp5 Fill the gaps listed in react/learning-path.md and nextjs/learning-path.md
- status: done
- next: Pick from the 'not yet' rows: refs and custom Hooks, hydration and streaming SSR, Metadata, image and font optimization, i18n, staleTimes defaults, connection(), RTK Query with the App Router, UI primitives in Server Components
- from: 2026-12-16
- closed: 2026-12-16

### T-6m9kke Decide the source-rank rules proposed by the Next.js and React research runs
- status: done
- next: Read the 'Proposed rules' line of each research/react/*/report.md and research/nextjs/*/report.md (Rank 1 for nextjs.org/docs/, react.dev/, github.com/react/react/ and the library docs hosts; Rank 6 for tkdodo.eu/blog/), then add the approved ones to source-ranks.json
- from: 2026-12-16
- closed: 2026-12-16

### T-qwck2c webgpu: decide the source-rank rules the five runs proposed
- status: done
- next: V decides: gpuweb.github.io/gpuweb/ 1, dawn.googlesource.com/dawn/ 1, webkit.org/blog/ 1, www.firefox.com/en-US/firefox/ 1, codelabs.developers.google.com/ 4, developer.chrome.com/docs/ 4, toji.dev/ 6, and webgpufundamentals.org/ (judges rated it 3 in one run and 6 in three); reports are in research/webgpu/*/report.md
- from: 2026-12-16
- closed: 2026-12-16

### T-jf9kgr webgpu: cover the specification chapters the learning path marks not yet
- status: done
- next: A second research wave: render bundles, draw calls, blending and stencil, occlusion queries, external textures, canvas colour spaces, per-feature behaviour, texture format tables; WGSL statements, operators, texture and sampler types, per-function built-in signatures; a Direct3D 12 / Metal / Vulkan mapping table (no source found yet)
- from: 2026-12-16
- closed: 2026-12-16

### T-22q3w6 webgpu: link threejs and babylonjs once those topics are merged
- status: done
- next: Check that knowledge/threejs/ and knowledge/babylonjs/ exist, then re-add the Related line removed from knowledge/webgpu/wgsl/entry-points-and-built-ins.md and confirm the other webgpu docs' path links resolve
- from: 2026-12-16
- closed: 2026-12-16

### T-cc861t webgpu: re-read the unsampled claims of the wgsl typed docs
- status: done
- next: The review of 2026-12-16 re-read 87 of 346 claims in knowledge/webgpu/wgsl/ and corrected 4 (dropped conditions); re-read the rest against research/webgpu/wgsl-2026-12-16/cache, and merge the uniformity rules that entry-points-and-built-ins.md and what-the-compiler-rejects.md both state
- from: 2026-12-16
- closed: 2026-12-16

### T-jg4bp0 webgpu: run the browser-only behaviours in real browsers
- status: done
- next: In Chrome, Firefox and Safari: the detect-and-fall-back how-to's code (assembled, never executed), a device loss with reason unknown, canvas presentation; record each browser version. Also read the current Safari version (Apple's release-notes page needs JavaScript)
- from: 2026-12-16
- closed: 2026-12-16

### T-215 Validator: stripFences misses indented code fences
- status: done
- next: frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs line 91: the stripFences pattern only matches a fence that starts at column 0, so a fence indented inside a list item is read as prose by every rule that uses it (URL extraction, KD-9 counts, headings, KB-7). Seen as 5 KB-3 warnings for http://127.0.0.1:3000 curl lines in knowledge/rust/async/building-an-async-http-service.md. Allow leading spaces per the CommonMark fenced-code-block rule, add scenarios to tests/validate-knowledge.feature, and diff the validator output over knowledge/ before and after.
- from: 2026-12-16
- closed: 2026-12-16

### T-214 Software roles KB: decide pmi.org rank rules and save more PMI pages
- status: done
- next: Proposed by run pmi-project-management-2026-12-09 (report.md): www.pmi.org /standards/, /certifications/, /about/ at Rank 1 (not /learning/library/). Pages to save through the built-in browser for a follow-up: PMP new-exam page and Exam Content Outline (domain weights), rest of the PMP page (training options), Talent Triangle update FAQs, /standards/pmbok/about, Code of Ethics PDF
- from: 2026-12-09
- closed: 2026-12-09

### T-212 Software roles KB: add PMI material to the project-manager docs
- status: done
- next: pmi.org refuses the fetch tool and web.archive.org returned HTTP 429 to every request on 2026-12-09 (research/software-roles/project-risk-and-pmi-2026-12-09/report.md). Retry at another time or network: research PMBOK principles and performance domains, Talent Triangle, Agile Practice Guide roles, PMI risk-response names; then add PMI rows to knowledge/software-roles/project-manager/role-and-accountabilities.md and practices-and-artifacts.md
- from: 2026-12-09
- closed: 2026-12-09

### T-213 Software roles KB: decide 7 more proposed source-ranks.json rules
- status: done
- next: Proposed by the 2026-12-09 follow-up runs (their report.md files): gov.uk/government/publications/orange-book/ 1, gov.uk/government/publications/functional-standards-common-glossary/ 1, gao.gov/assets/ 4, nao.org.uk/reports/ 4, agilebusiness.org/dsdm-project-framework/ 1, framework.scaledagile.com/ 1, blackswanfarming.com/ 6; also dora.dev (runs rated 1 and 4) and cognitect.com/blog/ (left out: it would downgrade Nygard, cited as ADR originator)
- from: 2026-12-09
- closed: 2026-12-09

### T-211 Software roles KB: decide the proposed source-ranks.json rules
- status: done
- next: Each research/software-roles/*-2026-12-08/report.md lists proposed host rules (e.g. scrumguides.org 1, ddat-capability-framework.service.gov.uk 1, www.gov.uk/service-manual/ 1, dora.dev 1 or 4 - runs disagree); V picks which to add to frameworks/knowledge/tools/classify-source/source-ranks.json
- from: 2026-12-09
- closed: 2026-12-09

### T-210 Software roles KB: product-owner backlog-ordering how-to
- status: done
- next: Find a seeded Rank 1-4 source on ordering a Product Backlog toward a Product Goal (run research-orchestrator with SEEDS), then write knowledge/software-roles/product-owner/order-a-product-backlog.md
- from: 2026-12-09
- closed: 2026-12-09

### T-209 Software roles KB: fill the project-manager PMI and risk-register gap
- status: done
- next: V decides whether archived (Wayback) copies of refused pages are acceptable (the permission classifier refused them in research/software-roles/project-manager-2026-12-08); if yes or with new seeds, rerun the project-manager research for PMI PMBOK/Agile Practice Guide accountabilities and risk-register practice, then write build-and-maintain-a-risk-register.md
- from: 2026-12-09
- closed: 2026-12-09

### T-208 Software roles KB: settle plan decisions D1-D6 and run the scrum master pilot
- status: done
- next: V answers D1-D6 in research/software-roles/research-plan.md section 2; then scaffold knowledge/software-roles/index.md and start research-orchestrator for scrum-master (full-verified, CAP 4)
- from: 2026-12-08
- closed: 2026-12-09

### T-207 Small leftovers from T-206
- status: done
- next: (1) const-evaluation-deep-dive.md:243 still has an unmarked '(analysis, ours)' clause: a table baked into the file grows the binary even if the code path is cold (check against the T-203 result that an unused table is not linked); (2) Node 24.22.1 permissions docs omit the node:permission-model:openssl-store channel (doc note only); (3) the full pnpm run validate-docs-urls now takes over 10 minutes
- from: 2026-12-04
- closed: 2026-12-04 · Done 2026-12-04: (1) const deep dive :243 clauses stated with the T-203 runs and scoped, label dropped; d04 citation 19-23 -> 2-6 fixed in 3 files; (2) openssl-store channel noted in node-permission deep dive section 3; (3) the slow full URL check is a tooling speed-up, not done: V decided to skip optimizing tools and validators

### T-206 Follow-ups the T-203 and T-205 agents noticed outside their briefs
- status: done
- next: Running 2026-12-04 (V: run all): parts 1, 4, 5 on kb/t206-node; parts 2, 3, 6 on kb/t206-rust, then the :243 build timing once nothing else runs; integration kb/t206-plan
- from: 2026-12-04
- updated: 2026-12-04
- closed: 2026-12-04 · Done 2026-12-04 on kb/t206-plan: enforce mode publishes on node:permission-model channels (corrected); openapi.md empty-document row; exit 139 = PID 1 ignores SIGABRT, glibc abort hlt, SIGSEGV (134 under --init); rss in bytes incl. ~45 MiB uncharged binary pages; zero-sized Box::pin exception; boxed async callback run; const deep dive :79 :124 settled, :243 timed (heavy table 10.7 s vs 0.4 s); async-traits and const-evaluation deep dives verified

### T-205 Finish the T-202 consistency leftovers in the PR #61 docs
- status: done
- next: Running 2026-12-04 on kb/t203-t205: ado-net heading and :167, node-diagnostics Step 6/Takeaway with a heap-limit lab, [^lab-pg-kill] line numbers, :133 labels, applying-migrations :213, child_process channel lab for deep dive :159
- from: 2026-12-04
- updated: 2026-12-04
- closed: 2026-12-04 · Done 2026-12-04 on kb/t203-plan: ado-net settled from dotnet/runtime v10.0.12, heap-limit lab (120 MiB of 128 wrote a report, 122+ OOMKilled), child_process channel lab (exec/execFile/fork publish), [^lab-pg-kill] line numbers, applying-migrations :213 class S, :122 run on Windows and Linux, :238 narrowed

### T-203 Run the 17 runnable '(analysis, ours)' claims T-202 marked (R list)
- status: done
- next: Running 2026-12-04 (V approved all R rows and downloads if needed): .NET localization (4) and openapi-deep-dive:100 on kb/t203-dotnet; node-permission :129, :139 and require-esm :71 on kb/t203-node; Rust async (4) and const (2) on kb/t203-rust; integration branch kb/t203-plan. node-diagnostics :133 was already settled by the T-202 follow-up (OOMKilled=true)
- from: 2026-12-04
- updated: 2026-12-04
- closed: 2026-12-04 · Done 2026-12-04 on kb/t203-plan: every R row run (.NET localization 4 + openapi :100, Node permission 2 + require-esm on 18.20.8 and 20.18.3, Rust async 4 + const 2); corrected: RegionInfo("fr") reads FR, openapi early ApiExplorer read empties the document, npx with a linked package needs the link target granted, adapter makes several indirect calls, unused static is dropped by the MSVC linker; plus the M rows, so the 12 docs T-202 turned draft are verified again with 0 markers

### T-202 Mark the '(analysis, ours)' lines without a warning marker in the PR #61 docs
- status: done
- next: 78 lines in the 168 PR #61 files say '(analysis, ours)' with no warning marker (T-200 plan section 7 flag 2); some are runnable behaviour claims (require-esm-and-cjs-interop.md:64, node-diagnostics-channel-and-reports-deep-dive.md:133, ado-net-deep-dive.md:64): add the marker or settle them, consistently
- from: 2026-12-04
- closed: 2026-12-04 · Done 2026-12-04: 68 lines classified (record research/_audit/t202-markers-2026-12-04/); 28 warning markers and 16 check marks added; the exit 137 claim settled by docker inspect OOMKilled=true for m02 and m03 (node-diagnostics t200-rerun/); consistency fixes in localization, ado-net, const, cargo-config, applying-migrations (2 corrected). Runnable claims moved to T-203, leftovers to T-205

### T-200 PR #61 review: lab re-runs to settle the claims the review left unverified
- status: done
- next: Done 2026-12-04: the 11 local labs (L1-L10, L12) settled T-200 items 1-7, 11, 12 and most of 10, plus about 40 more claims; results and corrections in research/_audit/t200-plan-2026-12-04/README.md 'Results'. Left: #8 and #9 need the L5-dl downloads (Deno debian/distroless 2.9.8 and alpine 2.8.1/2.8.3 images, about 221 MiB compressed, plus denort): ask V; #10's 'why exit 0' needs a read of the Deno 2.9.8 source. Optional with V's OK: L8-dl (OpenAPI packages, about 6.2 MB), L11 (22 MB of Go modules)
- from: 2026-12-04
- updated: 2026-12-04
- closed: 2026-12-04 · Done 2026-12-04: 11 local labs plus L5-dl (#8), #10 from the Deno 2.9.8 source, and L8-dl; results in research/_audit/t200-plan-2026-12-04/README.md 'Results' and 'Wave 2'. Not run, by V's choice of the recommended set: #9 (Deno 2.8.x images) and L11 (Go modules). The D list moves to its own item

### T-201 Settle the 38 source-only claims PR #61 left unverified (T-200 plan B list)
- status: done
- next: Work through research/_audit/t200-plan-2026-12-04/README.md section 4: open each named doc or source file, cite it, turn the marker into a check mark or a correction; no lab runs needed; review-knowledge-doc before each docs commit
- from: 2026-12-04
- closed: 2026-12-04 · Done 2026-12-04: 39 claims settled from pinned source in 5 groups (js 4, dotnet 10, sys 11, cloud 10, deno 4), 2 corrected (http.client proxy, proxy/xDS row); excerpts in research/_audit/t201-sources-2026-12-04/; merged into kb/t200-plan (PR #62)

### T-199 PR #61: run the review-knowledge-doc skill over its 168 changed docs
- status: done
- next: After the T-65 2 GiB run: split the 168 knowledge files changed in kb/docs-2026-12-04 vs kb/windows-round-2026-12-03 (125 new, 16,328 lines added) by topic across a few review agents; each runs the skill steps 1-5 (read every file in full, checks a-j, fix without erasing), then one validate-docs-urls run over the branch; needs V's go-ahead
- from: 2026-12-04
- closed: 2026-12-04 · All 166 PR #61 knowledge files reviewed with review-knowledge-doc by 7 topic agents (merges of kb/rev-a..g) plus the GC docs (62b05fd); validate-docs-urls run once: 1 FAIL (bun.report placeholder from PR #60), 643 URLs unchecked (HTTP 429); record in research/_audit/pr61-review-2026-12-04/; re-runs tracked as T-200

### T-65 java: cover the lookup-only Java branches with labs
- status: done
- next: HttpClient timeouts, System.Logger/JUL and modules/jlink are lab-backed since 2026-12-04 (research/java/lookup-branches-2026-12-04/). Left: reflection limits and the G1 vs ZGC pause comparison, still lookup-only in knowledge/java/decision-map.md
- from: 2026-12-01
- updated: 2026-12-04
- closed: 2026-12-04 · Reflection limits (research/java/reflection-limits-2026-12-04/, 38 cases on Temurin 25) and G1 vs ZGC pauses (research/java/gc-pauses-2026-12-04/, quiet machine, 2 CPUs, 1 GiB heap, 400 and 200 MB/s, 3 repeats each; medians re-derived from gc.log: G1 max pause 94.3/91.5 ms with evacuation failures and Full GCs in both sets, ZGC max 0.039/0.042 ms, ZGC +14.5-16.8% process CPU) now lab-backed; decision-map rows moved. Not covered: other heap sizes, more CPUs, tuned G1
- note: 2026-12-04: 3 of 5 branches done

### T-198 ORM problem classes: cite the measured SET NOT NULL lock
- status: done
- next: knowledge/performance/code-review/problem-classes-orm-and-migrations.md:123 says the manual does not state which lock SET NOT NULL takes when it validates a NOT VALID not-null constraint; cite research/postgresql/review-additions-2026-12-04/out/f8-pg18.txt lines 99 and 105 (AccessExclusiveLock with a full scan, PG 18.7)
- from: 2026-12-04
- closed: 2026-12-04 · Lookup note now cites research/postgresql/review-additions-2026-12-04/out/f8-pg18.txt lines 98-105 (AccessExclusiveLock with a full scan, PG 18.7) and links operations-and-migrations.md §3; the manual-gap sentence kept

### T-97 Decide on the scope additions the 2026-12-01 doc review did not apply
- status: done
- next: Read the 'Not applied' lists in research/_audit/copilot-docs-review-2026-12-01/fixes/*.md (e.g. PostgreSQL 18 WITHOUT OVERLAPS, NOT NULL NOT VALID, failover slots and incremental backup, pg_upgrade statistics step, transaction_timeout not covering prepared transactions, virtual-thread pinning flags); ask V which to add, then add them with sources or a lab run and run the review-knowledge-doc skill
- from: 2026-12-01
- closed: 2026-12-04 · Added 2026-12-04 with labs (research/postgresql/review-additions-2026-12-04/, research/java/vthread-pinning-2026-12-04/): PG18 WITHOUT OVERLAPS (specialist-sql), NOT NULL NOT VALID and SET NOT NULL scan skip, pg_upgrade 17->18 statistics (operations-and-migrations), transaction_timeout vs PREPARE TRANSACTION (transactions deep dive), missing replica identity (replication-and-recovery), virtual-thread pinning detection JDK 21 vs 25 (synchronization-and-virtual-threads). Left out per V's 2026-12-04 choice (note only): failover slots and incremental backup, PG19 full-text/pg_trgm, pg_stat_statements plan counts, EXPLAIN IO, HOT/fillfactor, remote 2PC isolation, CIC on partitioned tables, PG19 sequence publication, key-registry design, JB-9 key id

### T-140 Bun KB: S3 and Redis clients against real servers doc
- status: done
- priority: high
- next: Redis part and offline S3 checks done 2026-12-04 (research/bun/s3-redis-2026-12-04/). Left: run the S3 cases (put, get, list and paging, multipart, presigned PUT) against a real S3-compatible server; minio/minio is gone from Docker Hub (404), so V picks another server image first
- from: 2026-12-02
- updated: 2026-12-04
- closed: 2026-12-04 · S3 cases that need a server ran 2026-12-04 against SeaweedFS 4.56's S3 gateway with Bun 1.4.5 (research/bun/s3-redis-2026-12-04/s3-server/): reads, ranges, list paging, writer() multipart, presigned PUT via curl, s3:// fetch, regions, error codes; SeaweedFS-only behaviour labelled as such in s3-and-redis-clients.md and the deep dive. Not tried: presigned POST upload, writer() retries, stream bodies, acl/sessionToken; no AWS S3 run
- note: 2026-12-04: S3 server cases not run

### T-75 NestJS docs: testing, API styles, AI/MCP and tooling
- status: done
- priority: low
- next: Cover unit and e2e testing (Jest on Node 24.9+, Vitest), OpenAPI, GraphQL, WebSockets, the AI and MCP modules, the CLI and monorepos, devtools, deployment and serverless, and coming from other frameworks
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- updated: 2026-12-04
- closed: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-74 NestJS docs: security, reliability and observability
- status: done
- priority: low
- next: Cover authentication and authorization, helmet, CORS, CSRF, rate limiting, encryption; resilience, durable workflows, health checks (Terminus v12), @nestjs/observe and OpenTelemetry
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- updated: 2026-12-04
- closed: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-71 NestJS docs: data integrations and caching
- status: done
- priority: normal
- next: Cover the TypeORM module in depth, Prisma, Drizzle, MikroORM, Mongoose, Sequelize side by side, and @nestjs/cache-manager
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- closed: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-137 Kubernetes KB: ConfigMaps, ResourceQuota, LimitRange and PID limits doc
- status: done
- priority: normal
- next: Write knowledge/kubernetes/configuration/configmaps-quotas-and-limitranges.md (reference). Gap: This is listed as a gap in the learning path, with no doc and no tracker item. The Configuration and Policies sections cover how a ConfigMap update reaches a pod (a mounted volume refreshes, an env var does not), how LimitRange defaults change QoS classes, how a quota rejects pods, and how PID limits stop fork bombs. Next: Read the kubernetes.io Configuration section (ConfigMaps) and the Policies section (Limit Ranges, Resource Quotas, Process ID Limits And Reservations). Lab: in k3s v1.33.5, update a ConfigMap and time the refresh of the mounted file against the env var. Show a LimitRange default being injected and changing the pod's QoS class, a ResourceQuota rejecting a pod, and a podPidsLimit on the kubelet stopping a fork bomb (read pids.max in the pod's cgroup). Sources opened in the 2026-12-02 topic survey: https://kubernetes.io/docs/concepts/
- from: 2026-12-02
- closed: 2026-12-04

### T-136 Kubernetes KB: custom resources, operators and admission webhooks doc
- status: done
- priority: normal
- next: Write knowledge/kubernetes/architecture/custom-resources-operators-and-webhooks.md (concept). Gap: The learning path lists this under 'not yet covered' and no tracker item plans it. Practitioners install operators and webhooks every day (cert-manager, the Prometheus operator), and a broken webhook can block every API write in the cluster. Next: Read the kubernetes.io pages Operator pattern, Custom Resources, Extend the API with CustomResourceDefinitions, Dynamic Admission Control and Admission Webhook Good Practices. Lab: in k3s v1.33.5, apply a CRD with OpenAPI validation and a status subresource and show that an invalid object is rejected. Run a small Kopf or kubebuilder controller that reconciles it, and register a ValidatingAdmissionPolicy (CEL) and a webhook with failurePolicy Fail, then stop the webhook pod to show that writes are blocked. Sources opened in the 2026-12-02 topic survey: https://kubernetes.io/docs/concepts/extend-kubernetes/operator/, https://kubernetes.io/docs/concepts/
- from: 2026-12-02
- closed: 2026-12-04

### T-135 gRPC KB: load balancing and name resolution on Kubernetes
- status: done
- priority: high
- next: Write knowledge/grpc/operations/load-balancing-on-kubernetes.md (how-to). Gap: services-and-kube-proxy.md shows that a long-lived HTTP/2 connection sticks to one pod, but no doc gives the fix: a headless Service with the dns resolver and the round_robin policy, server MAX_CONNECTION_AGE, Gateway GRPCRoute or a proxy, and health checking. This is a common production problem. Next: Read the grpc.io guides Custom Name Resolution, Custom Load Balancing Policies, Health Checking and Keepalive (the MAX_CONNECTION_AGE part), plus the Kubernetes Service and DNS pages. Lab: in k3s v1.33.5 (kubernetes/lab-setup.md), deploy 3 replicas of a grpc-go echo server. Count requests per pod for a ClusterIP Service with pick_first, then for a headless Service with dns:/// and round_robin, then with MAX_CONNECTION_AGE=30s after scaling from 3 to 5 pods. Sources opened in the 2026-12-02 topic survey: https://grpc.io/docs/guides/, https://kubernetes.io/docs/concepts/
- from: 2026-12-02
- closed: 2026-12-04

### T-134 gRPC KB: deadlines, cancellation, retries and status codes doc
- status: done
- priority: high
- next: Write knowledge/grpc/reliability/deadlines-cancellation-retries.md (concept). Gap: gRPC sets no deadline by default, and the server application must stop its own work when a call is cancelled. Deadline propagation, retry and hedging policies in service config, and the choice between status codes such as DEADLINE_EXCEEDED, CANCELLED and UNAVAILABLE decide whether a microservice chain fails fast or piles up. Apart from keepalive, the gRPC folder has no doc and no tracker item on this. Next: Read grpc.io guides Deadlines, Cancellation, Retry, Request Hedging, Service Config, Status Codes and Wait-for-Ready. Lab: a three-hop chain in Docker, written in grpc-go (current 1.7x) and Python grpcio. Set a 2 s client deadline, add a slow downstream hop, and show the remaining-time propagation in the grpc-timeout header, that the server sees CANCELLED, and a retryPolicy on UNAVAILABLE with tc netem injecting packet loss. Record the versions and the date. Sources opened in the 2026-12-02 topic survey: https://grpc.io/docs/guides/, https://grpc.io/docs/guides/deadlines/
- from: 2026-12-02
- closed: 2026-12-04

### T-72 NestJS docs: microservices and gRPC
- status: done
- priority: normal
- next: Cover transports, ClientProxy, hybrid apps, gRPC (v12 GrpcExceptionFilter), message brokers (NATS v3, Kafka regex) and the microservice pipeline with pre-request hooks
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- closed: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-70 NestJS docs: application techniques
- status: done
- priority: normal
- next: Cover configuration (@nestjs/config 12 Standard Schema), logging (v12 structured params), events and CQRS, queues (@nestjs/bullmq), HTTP client, file upload and storage, mail and i18n
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- closed: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-69 NestJS docs: remaining fundamentals and pipeline pages
- status: done
- priority: normal
- next: Cover dynamic modules, async providers, module reference and lazy loading, discovery, execution context, controllers and routing (v12 route conflicts), custom decorators, interceptors in depth and serialization
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- closed: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-93 dotnet KB: gRPC and SignalR doc
- status: done
- priority: low
- next: Write app-model docs for gRPC services and clients and for SignalR hubs, each run in the .NET 10 lab
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered
- updated: 2026-12-04
- closed: 2026-12-04

### T-133 PostgreSQL KB: testing database code (pgTAP, Testcontainers, transactional rollback fixtures)
- status: done
- priority: low
- next: Write knowledge/postgresql/testing-database-code.md (how-to). Gap: Nothing tells practitioners how to test SQL, migrations, constraints, row-level security policies or triggers against a real PostgreSQL (pgTAP: 0, Testcontainers: 0). The existing lab docs measure engine behavior; they do not show how to write application tests. This also gives the other docs a pattern for verifying their claims. Next: Read pgtap.org documentation, the Testcontainers PostgreSQL module docs and regression tests chapter 31 (index entry only; not yet opened). Lab on postgres:19.0: install pgTAP from the PGXN extension, write tests for a CHECK constraint, a row-level security policy and a trigger, and run them with pg_prove; then do the same test from Testcontainers (Java 21 or Node 22), compare per-test rollback fixtures with template-database cloning (CREATE DATABASE ... TEMPLATE) and record timings. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/index.html
- from: 2026-12-02
- updated: 2026-12-04
- closed: 2026-12-04

### T-132 PostgreSQL KB: pipelining and the extended query protocol (round trips, implicit transactions, error semantics)
- status: done
- priority: normal
- next: Write knowledge/postgresql/pipelining-and-round-trips.md (concept). Gap: Latency-bound applications pay one network round trip per statement. Pipeline mode (libpq 14+; also exposed by drivers such as pgx, psycopg 3 and node-postgres forks) removes those round trips, but its error semantics are subtle: a failure aborts everything up to the next sync point, and a COMMIT that was sent but whose result never arrived is not confirmed. This is not covered (pipeline: 0 mentions). Next: Read libpq 32.5 Pipeline Mode and protocol chapter 54 (extended query and Sync). Lab: psycopg 3.2 on Python with postgres:19.0, adding about 50 ms of latency with tc netem in a sidecar container; time 100 INSERTs with and without the pipeline; trigger an error mid-pipeline and record which statements committed for (a) implicit transactions per sync point, (b) one explicit BEGIN/COMMIT and (c) two explicit transactions. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/libpq-pipeline-mode.html
- from: 2026-12-02
- closed: 2026-12-04

### T-131 PostgreSQL KB: JSONB querying and indexing (containment, jsonpath, jsonb_ops vs jsonb_path_ops)
- status: done
- priority: normal
- next: Write knowledge/postgresql/jsonb-querying-and-indexing.md (deep-dive). Gap: data-model-and-sql only introduces JSONB. Which GIN operator class serves which operator (? needs jsonb_ops; jsonb_path_ops is smaller but cannot answer key existence and indexes nothing for empty structures), when an expression index on a subtree wins, and how jsonpath @? and @@ use an index are all missing (jsonb_path: 0 mentions). Teams storing JSON documents need this to pick indexes. Next: Read sections 8.14.3 to 8.14.7 of the JSON Types page, plus 9.16 JSON Functions and the GIN built-in operator classes. Lab on postgres:19.0: load about 1 million synthetic documents; for each query shape (@>, ?, @? with a filter, @@, ->> with equality) run EXPLAIN (ANALYZE, BUFFERS) with no index, with GIN jsonb_ops, with GIN jsonb_path_ops and with a B-tree expression index, and record index sizes from pg_relation_size; also run the subscripting UPDATE edge cases (null padding, error on a scalar intermediate). Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/datatype-json.html
- from: 2026-12-02
- closed: 2026-12-04

### T-130 PostgreSQL KB: collations, ICU and the builtin provider, version drift and index corruption
- status: done
- priority: high
- next: Write knowledge/postgresql/collations-and-text-ordering.md (concept). Gap: A glibc or ICU upgrade can change sort order without warning. B-tree indexes on text then return wrong results until a REINDEX, and ALTER COLLATION REFRESH VERSION alone only hides the warning. None of this is covered (2 mentions of collation, 3 of ICU), and neither are case-insensitive nondeterministic collations or the builtin provider added in 17. Next: Read the Collation Support page (23.2) and the ALTER COLLATION and CREATE COLLATION reference pages. Lab on postgres:17 and postgres:19.0 in Docker: compare ORDER BY under C, pg_c_utf8, en-US-x-icu and a libc locale; create a nondeterministic level-2 collation and test equality, LIKE (and its support), UNIQUE constraints and the absence of deduplication; query pg_collation for collversion against pg_collation_actual_version. Simulating drift needs two images with different glibc versions (for example Debian bookworm versus trixie based images); mark it unverified if that cannot be run. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/collation.html
- from: 2026-12-02
- closed: 2026-12-04

### T-129 PostgreSQL KB: client authentication and TLS doc (pg_hba.conf, SCRAM, certificates, OAuth)
- status: done
- priority: high
- next: Write knowledge/postgresql/client-authentication-and-tls.md (how-to). Gap: No doc covers how a connection is authenticated. pg_hba.conf, SCRAM versus md5, sslmode and certificate auth, and the OAuth method added in 18 each get 0 mentions, and operations-and-migrations covers only roles and row-level security. Application and ops engineers misconfigure these as a matter of routine: trust lines, md5 hashes left in place, sslmode=prefer allowing downgrade. Next: Read chapter 20 sections 20.1 (pg_hba.conf), 20.5 (password and SCRAM), 20.11 (certificate) and 20.14 (OAuth), plus libpq's SSL support page. Lab on the pinned postgres:19.0 image in Docker: (1) a first-match pg_hba ordering trap; (2) password_encryption md5 versus scram-sha-256, then log in after switching; (3) sslmode=prefer/require/verify-full against a self-signed certificate, recording which modes connect; (4) clientcert=verify-full; (5) pg_hba_file_rules after reload. Sources opened in the 2026-12-02 topic survey: https://www.postgresql.org/docs/current/client-authentication.html, https://www.postgresql.org/docs/current/index.html
- from: 2026-12-02
- closed: 2026-12-04

### T-147 Go KB: coverage for integration tests (build -cover, GOCOVERDIR, covdata)
- status: done
- priority: low
- next: Write knowledge/go/tooling/integration-test-coverage.md (how-to). Gap: Today one row in go-command-and-build-reference.md mentions GOCOVERDIR. Teams that test the real binary (CLI or e2e tests) need the three-step flow: go build -cover with -coverpkg, run with GOCOVERDIR, then go tool covdata percent/textfmt/merge. They also need the trap that data is lost on unrecovered panics and fatal signals. Next: Read go.dev/doc/build-cover and go help testflag/buildflag. Lab in golang:1.27.4: build a two-package CLI with -cover and -coverpkg, run it 3 times with different flags into one GOCOVERDIR, check that one covmeta and 3 covcounters files exist, then run covdata percent, textfmt into go tool cover -func, and merge two directories. Show that a run ending in panic writes no counters, that os.Exit(1) does write them, and that GOCOVERDIR unset prints a warning. Sources opened in the 2026-12-02 topic survey: https://go.dev/doc/build-cover
- from: 2026-12-02
- updated: 2026-12-04
- closed: 2026-12-04

### T-146 Go KB: writing custom static analyzers with go/analysis
- status: done
- priority: normal
- next: Write knowledge/go/tooling/custom-analyzers-with-go-analysis.md (how-to). Gap: The tooling subtopic only mentions go vet -vettool in one row. Teams that want to enforce house rules mechanically (banned calls, a required context argument) need the Analyzer/Pass/Facts model, singlechecker/multichecker, analysistest // want comments, and how vet runs an analyzer once per package with caching. This does not overlap T-82, which only checks staticcheck SA1019. Next: Read pkg.go.dev/golang.org/x/tools/go/analysis plus its singlechecker, unitchecker and analysistest subpackages, and pkg.go.dev/cmd/vet. Lab in golang:1.27.4, with the module proxy allowed to fetch a pinned golang.org/x/tools (v0.53.0 per the fetched page): write an analyzer that flags time.Sleep in non-test code, test it with analysistest, run it standalone and through go vet -vettool=$(which mychecker) ./..., and confirm that a second go vet run is served from the build cache (timings, or the -x output). Sources opened in the 2026-12-02 topic survey: https://pkg.go.dev/golang.org/x/tools/go/analysis, https://go.dev/doc/security/best-practices
- from: 2026-12-02
- closed: 2026-12-04

### T-145 Go KB: CSRF protection with http.CrossOriginProtection
- status: done
- priority: normal
- next: Write knowledge/go/standard-library/csrf-and-cross-origin-protection.md (how-to). Gap: net-http.md covers timeouts and MaxBytesReader but has no CSRF guidance. Go 1.25 added http.CrossOriginProtection, which works from Sec-Fetch-Site and Origin with no tokens. Its rules are subtle (GET/HEAD/OPTIONS always allowed; requests with neither header allowed; AddTrustedOrigin; AddInsecureBypassPattern uses ServeMux precedence and matches only direct requests). Web-service authors need them spelled out. Next: Read pkg.go.dev/net/http#CrossOriginProtection, the Go 1.25 release notes and the net/http source (csrf.go). Lab in golang:1.27.4 with httptest: send POST requests with Sec-Fetch-Site same-origin, same-site, cross-site and none; with only an Origin that matches or does not match Host; and with neither header. Check that GET is allowed, that AddTrustedOrigin lets a listed origin through, that a bypass pattern does not cover a path ServeMux would redirect, and that SetDenyHandler is called. Record the status code for each case. Sources opened in the 2026-12-02 topic survey: https://pkg.go.dev/net/http#CrossOriginProtection
- from: 2026-12-02
- closed: 2026-12-04

### T-144 Go KB: FIPS 140-3 mode (GOFIPS140 and GODEBUG fips140)
- status: done
- priority: normal
- next: Write knowledge/go/standard-library/fips-140-3-mode.md (reference). Gap: Teams that sell to regulated customers need to know how Go 1.24+ native FIPS mode works: the GOFIPS140 build values (off, latest, v1.0.0, v1.26.0, inprocess/certified), GODEBUG fips140=on/only, the self-tests at init, pairwise tests up to 2x slower on key generation, the DRBG in crypto/rand, the 32 MiB CPU-jitter entropy buffer in v1.26.0, the unsupported platforms and the BoringCrypto incompatibility. No doc covers any of it. Next: Read go.dev/doc/security/fips140 and pkg.go.dev/crypto/fips140. Lab: golang:1.27.4 for v1.0.0, plus 1.27.5 or later, because the page says module v1.26.0 needs Go 1.27.5+. Build with GOFIPS140=v1.0.0 and print fips140.Enabled() and fips140.Version(). Run with GODEBUG=fips140=only and record which calls fail or panic (md5, ed25519 variants, a non-approved TLS cipher suite). Benchmark ecdsa.GenerateKey with fips140 off vs on (-count 10, on a quiet machine per T-80). Check a TLS handshake: in FIPS mode it must not negotiate non-approved suites. Sources opened in the 2026-12-02 topic survey: https://go.dev/doc/security/fips140
- from: 2026-12-02
- closed: 2026-12-04

### T-81 Go standard library: containers, hashing and compression reference
- status: done
- priority: low
- next: Write knowledge/go/standard-library/containers-hashing-and-compression.md (container/heap, list, ring; hash/maphash, fnv, crc32/crc64; math/big and math/bits; compress/gzip Close and footer, multistream; archive basics linking GB-X9) with each row run in golang:1.27.4
- from: 2026-12-01 · 2026-12-01 Go best-practices session: planned with regexp, only the regexp part had lab evidence
- updated: 2026-12-04
- closed: 2026-12-04

### T-119 Java KB: startup time and footprint in containers (CDS and AOT cache)
- status: done
- priority: low
- next: Write knowledge/java/startup-and-footprint.md (deep-dive). Gap: Container autoscaling and short-lived jobs pay JVM startup and warm-up on every launch. JDK 24 and 25 add an AOT cache (ahead-of-time cache) on top of CDS (Class Data Sharing), and JDK 25 adds compact object headers, which lowers heap footprint. Both are measurable with a lab, and neither is covered by measuring-java-work or T-65. Next: Read the JDK 25 Java Virtual Machine Guide sections on Class Data Sharing, the java launcher man page (-XX:AOTCacheOutput, -XX:AOTMode, -XX:+UseCompactObjectHeaders), and JEPs 483, 514, 515 and 519. Lab on Temurin 25 in Docker: time startup of the service-lab jar, from launch to first request, over 10 runs each with no cache, default CDS and an AOT cache. Compare heap after a fixed allocation with and without compact object headers, using 'jcmd GC.heap_info'. Report medians and spread. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/
- from: 2026-12-02
- updated: 2026-12-04
- closed: 2026-12-04

### T-118 Java KB: TLS, keystores and crypto defaults for service clients
- status: done
- priority: normal
- next: Write knowledge/java/tls-and-crypto-defaults.md (how-to). Gap: Services call HTTPS and databases over TLS (Transport Layer Security). Failures such as handshake errors, untrusted certificates, disabled algorithms and keystore types are frequent and need careful debugging. T-65 covers HttpClient timeouts only, not TLS trust or crypto configuration. Next: Read the JDK 25 Security Guide chapters on JSSE (Java Secure Socket Extension), keystores and keytool, plus the Migration Guide 'Security Updates' page (PKCS12 default keystore, unlimited-strength crypto policy) and Java Security Standard Algorithm Names. Lab on Temurin 25 in Docker: create a self-signed CA with keytool, run a local TLS server, and connect with java.net.http.HttpClient under three conditions: the default truststore (expect a PKIX failure), a custom truststore (success), and TLSv1.1 forced (expect a disabled-protocol failure). Capture the -Djavax.net.debug=ssl:handshake excerpts. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/, https://docs.oracle.com/en/java/javase/25/migrate/getting-started.html
- from: 2026-12-02
- closed: 2026-12-04

### T-117 Java KB: deserialization safety with ObjectInputFilter and jdk.serialFilter
- status: done
- priority: normal
- next: Write knowledge/java/deserialization-filters.md (deep-dive). Gap: Deserializing untrusted data is a classic Java remote-code-execution class, and the KB has no security doc for Java. Reviewers need the allow-list pattern, resource limits (maxdepth, maxrefs, maxbytes, maxarray) and filter factories, each with a run showing a rejected stream. Next: Read the JDK 25 Core Libraries 'Serialization Filtering' chapter and its subpages: pattern syntax, jdk.serialFilter and filter factories. Also read the Java Serialization specification and the Secure Coding Guidelines section on serialization. Lab on Temurin 25: serialize an allowed record and a disallowed class. Read both with -Djdk.serialFilter='com.example.*;!*' and with a per-stream ObjectInputFilter, then assert InvalidClassException with 'REJECTED' status. Assert the maxarray and maxdepth limits too, using crafted streams. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/core/serialization-filtering1.html, https://docs.oracle.com/en/java/javase/25/
- from: 2026-12-02
- closed: 2026-12-04

### T-114 Python KB: shipping types from a library (py.typed, stub files, overloads, annotation quality)
- status: done
- priority: normal
- next: Write knowledge/python/typing/typing-libraries-and-stubs.md (how-to). Gap: The typing docs cover writing annotations but not how a library publishes them. This proposed doc would cover the py.typed marker, inline types versus stub-only packages (-stubs), the .pyi syntax rules, @overload, testing annotation quality, and how type checkers treat a package with no types. Library authors need it, and today the KB mentions stubs and .pyi files only 4 times. Next: Read the typing.python.org guides 'Typing Python Libraries' and 'Writing and Maintaining Stub Files', the reference 'Testing and Ensuring Type Annotation Quality', and the spec chapters 'Distributing type information' and 'Overloads'. Lab in the python:3.15.2-slim container: build two small wheels, one with py.typed and one with a separate -stubs package; install each and run mypy and pyright (record their versions) against a consumer project, to show which types each checker resolves, and the reports with and without py.typed. Sources opened in the 2026-12-02 topic survey: https://typing.python.org/en/latest/
- from: 2026-12-02
- closed: 2026-12-04

### T-113 Python KB: subinterpreters and InterpreterPoolExecutor (concurrent.interpreters)
- status: done
- priority: normal
- next: Write knowledge/python/concurrency/subinterpreters.md (concept). Gap: Python 3.14 added concurrent.interpreters and InterpreterPoolExecutor, a third way to run code in parallel next to processes and free threading. Today the KB mentions them only in passing (3 hits). Practitioners need the trade-offs: which objects are shared and which are pickled, NotShareableError, the fact that subinterpreters are not a security boundary, extension modules that do not support them, and how start-up cost and throughput compare with ProcessPoolExecutor and python3.15t threads. Next: Read the concurrent.interpreters library page, the InterpreterPoolExecutor section of concurrent.futures, PEP 734 and the What's New in 3.14 entry. Lab on CPython 3.15.2 (macOS host, with a Linux container re-run next to T-103): time the same CPU-bound job under ProcessPoolExecutor, InterpreterPoolExecutor and ThreadPoolExecutor on python3.15t; test passing objects through a Queue (mutable objects arrive as copies, memoryview is shared); trigger NotShareableError; check whether an extension module that is not isolated fails to import. Sources opened in the 2026-12-02 topic survey: https://docs.python.org/3/library/concurrent.interpreters.html
- from: 2026-12-02
- closed: 2026-12-04

### T-85 Python KB: C extensions and ctypes subtopic
- status: done
- priority: low
- next: Build a minimal C extension for python3.15 and python3.15t (Py_mod_gil, abi3) and probe ctypes; write a python/extending/ subtopic
- done-when: exists knowledge/python/extending/index.md
- from: 2026-12-01
- updated: 2026-12-04
- closed: 2026-12-04

### T-83 Python KB: interactive shell (PyREPL) doc
- status: done
- priority: low
- next: Probe PyREPL on CPython 3.15.2 through a pty, write python/tooling/interactive-shell.md, then map Tutorial chapters 14 and 16 in python/learning-path.md
- done-when: exists knowledge/python/tooling/interactive-shell.md
- from: 2026-12-01
- updated: 2026-12-04
- closed: 2026-12-04

### T-109 dotnet KB: web security middleware doc (CORS, antiforgery, HTTPS and HSTS, Data Protection, user secrets)
- status: done
- priority: normal
- next: Write knowledge/dotnet/app-model/web-security-middleware.md (concept). Gap: best-practices/secure-coding.md covers cryptography and code-level rules but not the ASP.NET Core protections listed on the official security page. Misconfigured CORS, missing antiforgery on form endpoints, and Data Protection keys lost on container restart (cookies stop decrypting) are common production bugs that a lab can reproduce. Next: Read the security overview's linked pages: CORS, Prevent XSRF/CSRF, Enforce HTTPS, Data Protection introduction and key management, and Safe storage of app secrets in development. Lab on .NET 10 using only the shared framework: preflight requests with and without a CORS policy (AllowAnyOrigin plus credentials), antiforgery validation on a minimal API form post, Data Protection keys in an ephemeral container directory against PersistKeysToFileSystem across a restart (sdk:11.0 container), and the dotnet user-secrets store location and precedence. First check secure-coding.md so this doc does not repeat it. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/security/
- from: 2026-12-02
- closed: 2026-12-04

### T-108 dotnet KB: health checks, readiness and liveness, and SDK container publishing
- status: done
- priority: normal
- next: Write knowledge/dotnet/app-model/health-checks-and-containers.md (how-to). Gap: This is the operations gap: nothing covers how a .NET service reports health to an orchestrator or how it is packaged as an image. The docs carry claims worth checking: Degraded returns HTTP 200 by default, checks run on every probe with no timer, the publisher Delay and Period defaults are 5 s and 30 s, and ShortCircuit does not silence Kestrel logs. Next: Read the Health checks in ASP.NET Core page (.NET 10 and 11 view) and the .NET SDK container creation overview, then the sdk-publish and container properties reference pages. Lab: a .NET 10 minimal API with AddHealthChecks, tagged ready and live endpoints, a throwing check, custom ResultStatusCodes, an IHealthCheckPublisher with timestamps, and MapHealthChecks(...).ShortCircuit() with log output; then dotnet publish /t:PublishContainer inside the already pulled mcr.microsoft.com/dotnet/sdk:11.0 image (or the host Docker daemon) and inspect the image's base image, user, exposed port and size, including ContainerFamily chiseled variants (base image pull, V's OK). Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks, https://learn.microsoft.com/en-us/dotnet/core/containers/overview
- from: 2026-12-02
- closed: 2026-12-04

### T-87 Python KB: versions and support-status doc
- status: done
- priority: low
- next: From the devguide versions page and PEP 602, write python/python-versions-and-support.md with a feature-by-version table checked in the lab
- done-when: exists knowledge/python/python-versions-and-support.md
- from: 2026-12-01
- updated: 2026-12-04
- closed: 2026-12-04

### T-86 Python KB: sockets, network clients and pickle docs
- status: done
- priority: low
- next: Write python/standard-library docs for socket/ssl/urllib clients and for pickle protocols and __reduce__, each with lab probes
- done-when: exists knowledge/python/standard-library/sockets-and-network-clients.md
- from: 2026-12-01
- updated: 2026-12-04
- closed: 2026-12-04

### T-84 Python KB: sqlite3 databases doc
- status: done
- priority: low
- next: Run sqlite3 probes on 3.15.2 (autocommit, transactions, placeholders, adapters, row factories) and write python/standard-library/sqlite3-databases.md
- done-when: exists knowledge/python/standard-library/sqlite3-databases.md
- from: 2026-12-01
- updated: 2026-12-04
- closed: 2026-12-04

### T-138 Linux KB: threads, futexes and NPTL doc
- status: done
- priority: low
- next: Write knowledge/linux/processes/threads-and-futexes.md (concept). Gap: The Linux learning path lists this as a gap, with no tracker item. Lock contention shows up as futex calls in strace and perf, and runtime docs elsewhere in the KB (Go, .NET, Python free-threading) need a kernel-level explanation of the uncontended fast path in user space against the kernel slow path. Next: Read man7 futex(7), futex(2), pthreads(7), clone(2) and set_robust_list(2). Lab: in the Linux lab VM (kernel 6.17.8, linux/lab-setup.md), compile a C program with a pthread mutex. Run strace -f -c with 1 thread and with 8 contended threads to show no futex calls without contention and FUTEX_WAIT/FUTEX_WAKE under contention, then list the threads with /proc/<pid>/task and perf trace. Sources opened in the 2026-12-02 topic survey: https://man7.org/linux/man-pages/man7/futex.7.html
- from: 2026-12-02
- updated: 2026-12-04
- closed: 2026-12-04

### T-110 dotnet KB: built-in OpenAPI document generation doc
- status: done
- priority: low
- next: Write knowledge/dotnet/app-model/openapi.md (how-to). Gap: The app-model index lists OpenAPI as not covered, and the pipeline doc already recommends TypedResults for OpenAPI metadata without showing the output. Since .NET 9, Microsoft.AspNetCore.OpenApi replaced Swashbuckle in templates. Build-time generation and transformers are concrete behavior that a lab can diff. Next: Read the OpenAPI overview, the Generate OpenAPI documents (aspnetcore-openapi) page, and the transformers and include-metadata pages for .NET 10 and 11. Lab on .NET 10: AddOpenApi and MapOpenApi with Microsoft.AspNetCore.OpenApi 10.x and Microsoft.Extensions.ApiDescription.Server (NuGet download, V's OK). Compare the documents produced for a handler returning an anonymous value, TypedResults and Results<Ok<T>, NotFound>; check the OpenAPI version emitted by .NET 10 against .NET 11 (sdk:11.0 container); generate at build time with OpenApiGenerateDocumentsOnBuild; add a document transformer; check how .NET 10 validation attributes and nullable annotations show in the schema. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview
- from: 2026-12-02
- updated: 2026-12-04
- closed: 2026-12-04

### T-94 dotnet KB: localization and resources doc
- status: done
- priority: low
- next: Write an app-model doc on IStringLocalizer, resource files and satellite assemblies, with a lab run
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered
- updated: 2026-12-04
- closed: 2026-12-04

### T-92 dotnet KB: ADO.NET and data access doc
- status: done
- priority: normal
- next: Start a dotnet/data/ subtopic: DbConnection, DbCommand, parameters, pooling and transactions, run with Microsoft.Data.Sqlite in a lab folder
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered
- closed: 2026-12-04

### T-124 Rust KB: async fn in traits, dyn compatibility and async closures doc
- status: done
- priority: low
- next: Write knowledge/rust/async/async-traits-and-async-closures.md (concept). Gap: The Async Book itself says that some uses of async in traits are not yet well supported, and the group has no doc on async fn or return-position impl Trait in traits, the Send-bound problem, using an async trait as dyn (Box<dyn Future> or the async-trait crate), or async closures. People who design library APIs over async code meet these problems often. Next: Read the Async Book (the Development of Async Rust section and its async traits chapter), the Reference on associated functions and impl Trait in traits, and the Rust 1.75 and 1.85 release announcements (async fn in traits, async closures). Lab: rustlab:1 (Rust 1.100.0) with tokio 1.54.x. Write a trait with async fn and record the error when it is spawned on a multi-thread runtime without a Send bound. Fix it with return-type notation or an explicit -> impl Future + Send. Record the dyn-compatibility error for dyn Trait, then the workaround through the async-trait crate. Show where an AsyncFn closure compiles and an Fn() -> impl Future closure does not. Sources opened in the 2026-12-02 topic survey: https://rust-lang.github.io/async-book/
- from: 2026-12-02
- updated: 2026-12-04
- closed: 2026-12-04

### T-123 Rust KB: const evaluation, const fn and const generics doc
- status: done
- priority: normal
- next: Write knowledge/rust/traits-and-generics/const-evaluation-and-const-generics.md (concept). Gap: The Reference chapter on constant evaluation has no doc: const fn has 0 mentions, and const generics are only touched in passing. Practitioners need to know what may run at compile time, what a const context forces, that const evaluation uses the target's properties rather than the host's, and how inline const blocks and const generic parameters are used to build lookup tables and fixed-size APIs. Next: Read the Reference pages on Constant evaluation, Constant items and static items, and Generic parameters (const generics), plus the std docs for the const-stable functions they use. Lab: rustlab:1 (Rust 1.100.0, edition 2024). Show the compile error from calling a non-const fn inside const fn. Show that arithmetic overflow in a const context is a compile error while the same code at runtime only panics. Show usize::MAX evaluated for wasm32-unknown-unknown against the aarch64 host. Build a table at compile time with a const block and compare the code size with cargo asm or objdump. Sources opened in the 2026-12-02 topic survey: https://doc.rust-lang.org/reference/const_eval.html, https://doc.rust-lang.org/reference/
- from: 2026-12-02
- closed: 2026-12-04

### T-122 Rust KB: Cargo configuration, build cache and cross-compilation doc
- status: done
- priority: normal
- next: Write knowledge/rust/project-structure/cargo-config-and-cross-compilation.md (reference). Gap: The existing Cargo doc covers manifests, workspaces, features, profiles and build.rs. The Cargo Reference sections on Configuration (.cargo/config.toml precedence), Environment Variables, the Build Cache, Source Replacement and vendoring, Registries, and target-specific builds have no doc. CI, offline builds and cross-compiling releases depend on these sections. Next: Read these Cargo Book reference pages: Configuration, Environment Variables, Build Cache, Source Replacement, Registries, and Reporting build timings. Lab: rustlab:1 (Rust 1.100.0). Set one key at three levels (workspace config, CARGO_HOME config, environment variable) and record which value wins. Run cargo vendor and then build with --offline. Cross-compile to x86_64-unknown-linux-musl and aarch64-unknown-linux-musl through rustup target add plus a [target.*] linker in config, and check the output with file. Record cargo build --timings for the same crate. Sources opened in the 2026-12-02 topic survey: https://doc.rust-lang.org/cargo/, https://doc.rust-lang.org/cargo/reference/index.html
- from: 2026-12-02
- closed: 2026-12-04

### T-128 Node.js KB: diagnostics_channel, TracingChannel and diagnostic reports for production debugging
- status: done
- priority: normal
- next: Write knowledge/js-runtime/node-diagnostics-channel-and-reports.md (how-to). Gap: AsyncLocalStorage is covered in nodejs-event-loop-and-threads.md, and --cpu-prof is mentioned there. But nothing covers the stable diagnostics_channel/TracingChannel API (stable in 26.8) that APM tools and OpenTelemetry instrumentations build on. Nothing covers which built-in channels (HTTP, net, child_process, worker) are still experimental, or process.report diagnostic reports for crashes and OOMs. T-74 covers observability only at the NestJS level. Next: Read nodejs.org/api/diagnostics_channel.html (including the offset past 100000 for undici/fetch and SQLite channels), nodejs.org/api/report.html and nodejs.org/api/async_context.html. Lab on Node 24.22.1 and 26.14.0: (1) subscribe to the http.client and http.server built-in channels and log one request lifecycle; (2) use tracingChannel.tracePromise around your own function and check the order of start/end/asyncStart/asyncEnd; (3) confirm that events published with no subscriber at trace start are dropped; (4) write a diagnostic report on an uncaught exception (--report-on-fatalerror, --report-uncaught-exception) and on an OOM inside a memory-limited container, and record which fields show the heap limit and libuv handles. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/diagnostics_channel.html, https://nodejs.org/api/
- from: 2026-12-02
- closed: 2026-12-04

### T-127 Node.js KB: require(esm) and CommonJS/ESM interop in Node 22-26
- status: done
- priority: high
- next: Write knowledge/js-runtime/require-esm-and-cjs-interop.md (concept). Gap: modules/es-modules.md is browser-focused and never mentions require(). require(esm) became unflagged in 20.19/22.12 and stable in 25.4. It changes how libraries ship dual packages (ERR_REQUIRE_ASYNC_MODULE when top-level await is in the import graph, the namespace object shape, the __esModule flag, and the 'module.exports' string export). This is a correctness topic for every Node service and library. Next: Read nodejs.org/api/modules.html (the require(esm) section), nodejs.org/api/esm.html (interop with CommonJS) and nodejs.org/api/packages.html (dual package hazard and conditional exports). Lab on Node 20.19, 22.x, 24.22.1 and 26.14.0 containers: (1) require an .mjs file with a default and named exports and compare the namespace object; (2) add top-level await deep in the import graph and confirm ERR_REQUIRE_ASYNC_MODULE, plus the --experimental-print-required-tla output; (3) compare `export { X as 'module.exports' }` with and without static properties; (4) show the dual-package hazard: one module instance via import and another via require; (5) compare process.features.require_module and --no-require-module. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/modules.html, https://nodejs.org/api/
- from: 2026-12-02
- closed: 2026-12-04

### T-126 Node.js KB: permission model (--permission, audit mode) and its escape hatches
- status: done
- priority: high
- next: Write knowledge/js-runtime/node-permission-model.md (concept). Gap: This is a stable security feature with no doc and no tracker item. The official docs call it a seat belt, not a sandbox. The documented gaps (symlinks followed outside granted paths, inherited file descriptors, workers inheriting flags, --env-file not checked, process._debugProcess not gated) are exactly what someone adopting it needs to verify before trusting it. Next: Read nodejs.org/api/permissions.html plus the config-file section of nodejs.org/api/cli.html. Lab on Node 24.22.1 and 26.14.0 (Linux container; Windows later through T-53): (1) check that a denied fs read gives ERR_ACCESS_DENIED; (2) confirm that --permission-audit with a diagnostics_channel subscriber logs and continues; (3) read a file outside the grant through a symlink inside a granted directory; (4) confirm that a Worker inherits the restriction unless execArgv is set; (5) confirm that process.permission.drop does not close an fd that is already open; (6) check whether npx works with --node-options=--permission. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/permissions.html, https://nodejs.org/api/diagnostics_channel.html
- from: 2026-12-02
- closed: 2026-12-04

### T-142 Deno KB: Docker images and continuous integration doc
- status: done
- priority: normal
- next: Write knowledge/deno/advanced/docker-and-ci.md (how-to). Gap: The official Advanced section has Docker and Continuous integration pages, but the KB mentions Docker only as the lab container. Nothing tells a practitioner how to build a production image (deno cache or install layer, the non-root deno user, distroless versus alpine, compiled-binary images) or set up a CI pipeline (setup-deno, DENO_DIR caching, deno ci, fmt, lint, test and coverage gates). Next: Read docs.deno.com/runtime/reference/docker/ and docs.deno.com/runtime/reference/continuous_integration/, plus the denoland/deno_docker README. Locally with Docker, using Deno 2.9.8: build the same Deno.serve app as (a) a denoland/deno:alpine-2.9.8 image with a dependency-cache layer and USER deno, (b) a distroless image, and (c) a deno compile binary on a scratch or distroless base. Record image sizes, cold-start time and layer cache hits after a source-only change. Run the documented CI steps locally in the container (deno ci, fmt --check, lint, test --coverage). A real GitHub Actions run needs V's OK to push, as in T-29. Sources opened in the 2026-12-02 topic survey: https://docs.deno.com/runtime/
- from: 2026-12-02
- closed: 2026-12-04

### T-141 Deno KB: npm trust policy and publishing-trust levels doc
- status: done
- priority: normal
- next: Write knowledge/deno/modules/supply-chain-trust-policy.md (how-to). Gap: The Supply chain guide adds trust-policy=no-downgrade in .npmrc and per-entry trust levels recorded in deno.lock: staged publishing ranks above trusted publishing (OIDC), which ranks above provenance. It also covers min-release-age in .npmrc and deno ci (2.8+). The KB covers frozen lockfiles, vendoring, provenance and the minimum package age, but has no mention of the trust policy or the trust-level ordering, which security reviewers need to stop a compromised-maintainer downgrade. Next: Read docs.deno.com/runtime/packages/supply_chain/ plus the CLI reference pages for deno ci and deno audit. In denoland/deno:alpine-2.9.8 with network access: install an npm package published with provenance and inspect the trust field in deno.lock. Set trust-policy=no-downgrade and pin a lower-trust older version, recording the error. Compare min-release-age in .npmrc with --minimum-dependency-age. Run deno ci on a lockfile with a missing entry and record the exit code and message. Sources opened in the 2026-12-02 topic survey: https://docs.deno.com/runtime/packages/supply_chain/, https://docs.deno.com/runtime/
- from: 2026-12-02
- closed: 2026-12-04

### T-139 Deno KB: loader hooks with module.registerHooks doc
- status: done
- priority: high
- next: Write knowledge/deno/advanced/loader-hooks.md (how-to). Gap: The docs now have a Loader hooks page: synchronous resolve and load hooks through node:module registerHooks, preloaded with --import or --preload. The KB has no mention of registerHooks. Practitioners need it for module aliasing, virtual modules, custom file formats and test mocks, and they need to know its traps: no async module.register, LIFO chaining, and jsr:, npm: or https: specifiers in generated source not being resolved. Next: Read docs.deno.com/runtime/reference/loader_hooks/ and the Node.js module.registerHooks docs. In denoland/deno:alpine-2.9.8, run: (1) a resolve hook that aliases a bare name; (2) a load hook that serves a virtual module and a .txt-as-JSON module; (3) the same hooks under deno test --import; (4) a hook that emits an npm: import missing from deno.json, recording the 'Could not find constraint' error and the imports-map fix; (5) the two-loader LIFO order; (6) that module.register throws. Find the version that introduced the hooks in the release notes. Sources opened in the 2026-12-02 topic survey: https://docs.deno.com/runtime/reference/loader_hooks/, https://docs.deno.com/runtime/
- from: 2026-12-02
- closed: 2026-12-04

### T-168 Event-loop blocking: the cases left on Windows (windowed browsers, HTTPS/gzip/large bodies, traces)
- status: done
- next: Runners ready (phase 0 merged 2026-12-03, 36fef3b; smoke runs only). V deferred the measurement (about 120 min). Run alone on a quiet machine, windowed parts first while the screen is attended (about 55 min: w-browser, w-dl, webkit-trace), the rest can run unattended (about 60 min): pwsh -NoProfile -File research/javascript/event-loop-blocking/windows/pass-t168b.ps1 -Part w-browser,w-dl,webkit-trace,extra-chromium,extra-firefox,dl-extra,traces,server-native,server-container,server-gctrace,cleanup. Re-pull node:24.22.1-bookworm-slim, oven/bun:1.4.5, denoland/deno:alpine-2.9.8 and the tc image first if T-183's Docker reinstall removed them. Then write the results beside the macOS ones in windows/RESULTS.md and knowledge/js-runtime/event-loop-blocking/ (the macOS session stays out of those docs until the PR)
- from: 2026-12-03 · 2026-12-03 (event-loop-blocking session; was T-106 on its branch)
- updated: 2026-12-03
- closed: 2026-12-04 · e6568a6; shortened pass (1 run per case, 4 parts) V 2026-12-04; Deno HTTPS fetch not measured (lab cert marked CA, not re-run)

### T-195 dotnet processes doc: Windows signal counterparts (PosixSignalRegistration, console control events)
- status: done
- priority: low
- next: Port research/dotnet/processes-2026-12-03/sig.cs to Windows 11 native: register PosixSignalRegistration for SIGINT, SIGQUIT and SIGTERM, raise CTRL_C_EVENT/CTRL_BREAK_EVENT/CTRL_CLOSE_EVENT to a child (GenerateConsoleCtrlEvent, a new process group), record which handlers run and the exit codes, and add the Windows rows to knowledge/dotnet/io/processes-and-signals.md (its applies-to says signals in your own process are Unix only, Windows not run)
- from: 2026-12-03 · 2026-12-03 · T-185 follow-up
- closed: 2026-12-04 · 1f33032; research/dotnet/processes-2026-12-03/out-sig-windows.txt

### T-197 Chrome on Windows: when the navigation effect ends (T-189 follow-up)
- status: dropped
- priority: low
- next: After location.replace(), start the probe from timers of 250, 500, 1000, 2000 and 3000 ms, 3 runs each with phase4.ps1's gates; T-189 found Maglev at 0 ms and TurboFan at 10000 ms
- from: 2026-12-03
- closed: 2026-12-04
- why: Dropped 2026-12-04 at V's request to cut the tracker to needed work: low-value follow-up, not needed

### T-196 Chrome on Windows: read the tier of tier-long.js's batch loop (T-189 follow-up)
- status: dropped
- priority: low
- next: Add %GetOptimizationStatus of the batch function itself (and an OSR marker) to tier-long.js; rerun hidden, hidden no-eff and shown-again 3 times each with phase4.ps1's gates, to test whether on-stack replacement plus TurboFan inlining explains why status 25 runs at two speeds (51.7-67.3 ms with efficiency mode on, 26.7-31.0 ms off)
- from: 2026-12-03
- closed: 2026-12-04
- why: Dropped 2026-12-04 at V's request to cut the tracker to needed work: low-value follow-up, not needed

### T-187 Quiet-wave leftovers: EF identity resolution, Java footprint gap, Rust release-build repeats
- status: dropped
- priority: low
- next: From the 2026-12-03 quiet wave: find why AsNoTrackingWithIdentityResolution allocates more than tracking (knowledge/ef-core/dbcontext-and-change-tracking.md How it works 5); explain the ~2.86 MB gap between the Java footprint and the object-layout prediction (knowledge/java/upgrading-21-to-25.md section 13); repeat the Rust sqlx pool matrix several times with a release build and find where the 23-35 late requests waited (knowledge/rust/async/building-an-async-http-service.md Verify 7). Each timing run alone on a quiet machine
- from: 2026-12-03
- closed: 2026-12-04
- why: Dropped 2026-12-04 at V's request to cut the tracker to needed work: low-value follow-up, not needed

### T-186 Python on Windows: explain the build differences behind max(), str.count and s += p
- status: dropped
- priority: low
- next: From T-159's quiet pass (research/python/best-practices-lab/t159-quiet-2026-12-03/): find which python.org build difference makes max() about twice as fast as the Linux image (native Linux host, or profile or disassemble both builds); disassemble count_char_no_maxcount in python315.dll to see whether the loop is vectorized; explain the slow Windows CRT realloc for a block growing 10 bytes per call and the slower ''.join in the container; explain why the max() loop slows with mimalloc and malloc; time min(), sum(), any(), all(); optionally cite the PYTHONMALLOC result in item 9 of knowledge/python/runtime/memory-management-and-garbage-collection.md
- from: 2026-12-03
- closed: 2026-12-04
- why: Dropped 2026-12-04 at V's request to cut the tracker to needed work: low-value follow-up, not needed

### T-169 Event-loop blocking: browser downloads over a delayed, lossy link
- status: dropped
- next: Mac part done 2026-12-03 with a user-level delay proxy (Chrome, RTT 20 and 50 ms, no loss; deep dive B §4 'Pages over a delayed link'). Left, on the Windows x64 PC: packet loss with clumsy (needs UAC, V's OK), plus Edge, Firefox and WebKit through the delay; add the values beside the Mac ones
- from: 2026-12-03 · 2026-12-03 (event-loop-blocking session; was T-108 on its branch)
- updated: 2026-12-03
- closed: 2026-12-04
- why: Dropped 2026-12-04 at V's request to cut the tracker to needed work: low-value follow-up, not needed

### T-188 JS/V8: settle the rest of the pointer-compression gap (T-152 follow-up)
- status: done
- priority: low
- next: perf installed in Ubuntu-24.04 WSL on 2026-12-03 at V's request (linux-tools-generic 6.8.0-151, perf 6.8.12, D:\Company\labs-windows\round-1203\w9-t188\perf-install.log); perf_event_paranoid is 2, user-only sampling with --user-callchains -g works without changing it. Next, alone on a quiet machine: perf record -e cycles:u the T-152 prototype cases on the pointer-compression and plain builds to cut timer skid in the 28-41% cage-base shares; optionally a same-compiler build pair to split the remaining 60-71% between compression and GCC 15.1.0 vs 12.2.1
- waiting-on: 
- from: 2026-12-03 · T-152, 2026-12-03
- updated: 2026-12-03
- closed: 2026-12-04 · 7e27c6f; perf on T-152's cases, stub fix corrected T-152 and T-188 shares; same-compiler build pair not needed

### T-189 Chrome on Windows: why hidden Maglev code runs about twice as slow (T-153 follow-up)
- status: done
- priority: low
- next: On a quiet machine, run a visible tab with 1-second batch spacing in Maglev code against the hidden-tab case, to separate timer spacing from the renderer's low-priority/EcoQoS setting; also the macOS checks not yet run on Windows (timers 0 and 10,000 ms, cross-origin and cross-site navigation, workers loaded via location.replace())
- from: 2026-12-03 · T-153, 2026-12-03
- closed: 2026-12-03 · f79fcd5; hidden Maglev slowness follows V8 efficiency mode, research/js-runtime/v8-chrome-background-tabs-windows/results/20261203-221801

### T-183 dotnet: HttpClient slow-DNS run in a Windows container, after reinstalling Docker Desktop for all users
- status: done
- next: Deferred by V on 2026-12-03 until V is at the machine: the all-users Docker Desktop installer needs an elevation (UAC) prompt, per docs.docker.com/desktop/setup/install/windows-install/. When V is ready: save the image list and check volumes, uninstall the per-user Docker Desktop (destroys local images and volumes), install for all users (V clicks UAC and Docker's licence), re-pull the lab images, switch to Windows containers, build research/dotnet/httpclient-dns-lab/src on a .NET 10 Windows image with dnsd as the container's DNS server, compare with out/dnsprobe-windows-pass*.txt, update How it works 14-15 and the learning-path row, switch back to Linux containers
- waiting-on: V at the machine (UAC for the all-users installer)
- from: 2026-12-03
- updated: 2026-12-03
- closed: 2026-12-03 · Done 2026-12-03 (7c71c63): Docker Desktop 4.96.3 reinstalled for all users (--always-run-service, V clicked UAC, logged out and accepted the licence); the DNS probe ran twice in Windows containers (aspnet:10.0.12-nanoserver-ltsc2025, Hyper-V isolation) on a nat network with disable_gatewaydns and --dns at dnsd: every outcome matches native Windows, no AAAA queries in the container (link-local IPv6 only); httpclient-and-ihttpclientfactory.md How it works 14-15 (Verified 139 -> 148) and the learning-path row updated. Not run: Docker's gateway resolver, process isolation, Server Core

### T-172 NestJS docs: run the rest of @nestjs/locks and @nestjs/outbox in the reliability lab
- status: done
- next: Extend research/nestjs/reliability-lab-2026-12-03 (two instances, shared PostgreSQL and Redis, counts not timings): @WithoutOverlapping(), a fenced write that checks LocksContext.fencingToken after a lease is lost, the outbox local transport with @OnOutboxMessage(), and retry and dead-letter handling; add the results to knowledge/nestjs/concurrency/choosing-a-concurrency-guard.md and replicas-and-scheduled-jobs.md without erasing (the T-73 run of 2026-12-03 covered locks, idempotency and outbox publish only)
- from: 2026-12-03
- closed: 2026-12-03 · Ran on 2026-12-03 (b9db736), two runs each, counts only, local images: @WithoutOverlapping with a shared store 4 runs of 38 calls (max 1 at once; in-memory store 7-8, max 2); a frozen holder's unfenced write restored in_stock 12, the fenced write was refused (affected 0), signal.throwIfAborted stopped it with LockLostError; outbox local transport 40 of 40 per consumer, exhausted after 5 attempts, NonRetryable and retryIf rejected at attempt 1, a topic with no handler dead-lettered (outbox.md says retried). choosing-a-concurrency-guard.md (Verified 60 -> 78) and replicas-and-scheduled-jobs.md (48 -> 58)

### T-185 dotnet processes doc: Windows run of proc.cs (arguments and redirection)
- status: done
- priority: low
- next: On Windows 11 native, run research/dotnet/processes-2026-12-03/proc.cs's argument-quoting and redirection sections (the doc knowledge/dotnet/io/processes-and-signals.md documents signals and exit codes for macOS and Linux only); add the Windows rows and outputs next to the Unix ones
- from: 2026-12-03
- closed: 2026-12-03 · Ran on 2026-12-03 (7321a8c) natively on Windows 11 with .NET 10.0.401, three byte-identical outputs: ArgumentList quoting via one command line, cmd.exe expands %OS% and runs x&echo; stderr pipe 4096 bytes (a 4097-byte write blocks a sequential read); ExitCode 256/257/-1 kept in full; Kill() = TerminateProcess -1, entireProcessTree kills the grandchild; Environment keys case-insensitive. processes-and-signals.md gained Windows rows and a three-column output table (Verified 117 -> 178). Not run on Windows: the signal, pipe-size and .NET 11 programs

### T-178 Java: synthesize the JDK 21 to 25 upgrade deep dive into typed docs
- status: done
- next: Synthesize knowledge/java/upgrading-21-to-25.md (deep-dive/v1) per frameworks/knowledge/schemas/_system.md: for example a reference for the launch-option table and a how-to checklist for the upgrade; record synthesized-into in the deep dive
- from: 2026-12-03
- closed: 2026-12-03 · Synthesized on 2026-12-03 (b1d31e5) into java/upgrade-service-jdk-21-to-25.md (how-to, 61 claims), java/jdk-25-launch-options.md (reference, 46) and java/jdk-21-to-25-behaviour-changes.md (reference, 108); synthesized-into recorded in the deep dive, decision-map row 12 added; gaps kept in the deep dive only: no fix for the three-letter time-zone warning, JDK 21 result for Thread.suspend() only

### T-170 validate-knowledge crashes on native Windows (run-code-harness.mjs URL pathname)
- status: done
- next: Reproduce on Windows: node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs fails at frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs:183 (a URL pathname used as a file path, likely /C:/...); fix with fileURLToPath and add a scenario; reported by the Windows session on 2026-12-03
- from: 2026-12-03 · 2026-12-03 (event-loop-blocking session; was T-109 on its branch)
- closed: 2026-12-03 · Fixed on the 2026-12-03 Windows round branch by 2ae4bd4 (run-code-harness.mjs compares realpaths through fileURLToPath); after merging main (98f1bff), node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs ran natively on Windows 11 from Git Bash: PASS, 727 docs, 5 warnings

### T-153 Chrome background tabs: keep the Windows runner and extend the cases
- status: done
- priority: low
- next: Decide whether to keep D:\Company\labs-windows\chrome's browser-run.mjs and win32.ps1 in the repo; run the navigation case, a hidden tab shown again and workers; re-run the 12 runs that started at 15% CPU or more, with the fixed wait, on a quiet machine. Battery, Energy Saver and loaded-machine cases dropped by V on 2026-12-03
- from: 2026-12-02
- updated: 2026-12-03
- closed: 2026-12-03 · 2026-12-03: Windows runner kept in the repo (research/js-runtime/v8-chrome-background-tabs-windows/, V's decision); 12 re-runs and 50 new runs (navigation, tab shown again, workers), all valid; navigation runs accepted under the Windows focus rule (V's decision), 19/19 checked from runs.jsonl; results in v8-compiler-pipeline-deep-dive.md 6.2 and two best-practice notes

### T-152 JS/V8: why pointer compression slows the odd-squares loops and __proto__ literals on x64
- status: done
- priority: low
- next: Profile E9n against E9c (the WSL Linux x64 builds) for those cases.
- from: 2026-12-02
- closed: 2026-12-03 · Profiled 2026-12-03 (native Linux x64 in WSL 2, E9c vs E9n): odd-squares gap = 31-bit Smi overflow plus reused feedback (confirmed; reduce rows had no gap); prototype and Object.prototype[0] gaps sit in V8's C++ runtime (confirmed), 28-41% on per-thread cage-base reads (partly confirmed); rest not split from the GCC 12.2.1 vs 15.1.0 change. Docs: problem-classes-javascript-engine.md, v8-compiler-pipeline-deep-dive.md 6.5, three best-practice notes

### T-24 dotnet: measure Microsoft's headline performance figures
- status: done
- priority: low
- next: With BenchmarkDotNet, measure the Dynamic PGO gain (default versus DOTNET_TieredPGO=0) on a few realistic benchmarks and check BenchmarkDotNet's MemoryDiagnoser accuracy claim; update knowledge/dotnet/runtime/jit-tiering-and-aot.md and performance/measuring-and-reducing-allocations.md, which cite those figures from Microsoft and BenchmarkDotNet only
- from: 2026-11-24
- updated: 2026-11-24
- closed: 2026-12-03 · Measured 2026-12-03 on Windows 11 x64 (BenchmarkDotNet 0.15.8, .NET 10.0.12): Dynamic PGO ratios 0.19-0.59 on chosen cases, controls 1.00-1.02; MemoryDiagnoser 99.5% claim holds, mechanism is process-wide GC.GetTotalAllocatedBytes(precise: true) on .NET 6+; docs updated in jit-tiering-and-aot.md, measuring-and-reducing-allocations.md, lab-setup.md
- note: Requires: BenchmarkDotNet 0.15.8 re-restored into a lab NUGET_PACKAGES folder (the 2026-11-24 copy is in a session scratchpad and will not persist); a project, not a file-based app (BenchmarkDotNet 0.15.8 cannot run from a file-based app); a quiet machine.

### T-31 Bun docs: static-route speed with a real load generator
- status: done
- priority: low
- next: V approved on 2026-12-03 pulling the official oha image ghcr.io/hatoo/oha (MIT, v1.17.0). Quiet wave, alone: rerun the 'static routes are at least 15% faster' check in knowledge/bun/http-and-networking/bun-serve.md with oha in its own container on its own CPUs (docker --cpuset-cpus), median of 5 or more; the in-container fetch client was the bottleneck (ratios 1.06 and 0.89)
- from: 2026-11-25
- updated: 2026-12-03
- closed: 2026-12-03 · Measured 2026-12-03 13:33-13:37 (UTC+7) on Windows 11 x64, Docker Desktop 4.96.3/WSL 2: oven/bun:1.4.5 amd64 (sha256:3aa040e5...) on CPU 2, oha 1.17.0 (sha256:9e8cd746...) on CPUs 6-11, 7 alternating 10 s runs per route at -c 64. Medians /s 45,665 vs /h 37,112 req/s, ratio 1.23; 6 of 7 pairs favour /s (run 6 the other way); server-limited (docker stats 101.32% vs client 140.85% of 600%). Recorded in knowledge/bun/http-and-networking/bun-serve.md, files in research/bun/windows-serve-oha-2026-12-03/ (commit f3ccbe7).

### T-159 Python on Windows: why max()/min(), s += p and str.count perform differently in the python.org build
- status: done
- priority: low
- next: Source part done (lab deep dive 4.14, commit e83cd0a). Quiet wave, alone on the machine: pwsh -NoProfile -File D:\Company\labs-windows\round-1203\w1-python\run_t159_quiet.ps1 (3 interleaved runs of win_default, win_default_mimalloc, win_default_malloc, win_ft, linux_default, linux_default_mimalloc; outputs in out-t159\). Then compare ns per item of Windows and Linux default builds for max()/loop, and whether PYTHONMALLOC=mimalloc brings the Windows default build's s += p near the free-threaded 38-45 ns per part; record in 4.14.
- from: 2026-12-03
- updated: 2026-12-03
- closed: 2026-12-03 · Quiet pass of 2026-12-03 13:26-13:31 recorded in lab deep dive 4.14 and performance.md (commit 0087bc3): on one CPU the loops cost the same on Windows and in Linux while the Windows build's max() took 0.53 of the Linux time and str.count 5.48 times; PYTHONMALLOC=mimalloc cut the Windows default build's s += p to 0.32-0.35 of pymalloc's, level with the free-threaded build, and =malloc did not. Causes behind max() and str.count (compiler, PGO, dispatch, C library, VM) still open.

### T-173 Rust KB: sqlx pool load matrix for the async HTTP service (quiet wave)
- status: done
- next: Quiet machine, alone: recreate PostgreSQL per step 1 of research/rust/async-http-service-lab/README.md (network r1203-b2-t121-net, postgres:18.3 on 127.0.0.1:55421, setup.sql), build the lab with DATABASE_URL set, then run pwsh -NoProfile -File research/rust/async-http-service-lab/quiet-wave.ps1 -Bin <debug dir>: POOL_MAX 5 and 20 x acquire_timeout 1000 and 5000 ms, 200 concurrent GET /db/sleep/0.1; record the PoolTimedOut share and p50/p99 latency in the Verify section of knowledge/rust/async/building-an-async-http-service.md (its last paragraph says this is not measured yet)
- from: 2026-12-03
- closed: 2026-12-03 · Quiet-wave load matrix recorded in rust/async/building-an-async-http-service.md Verify 7 (be53bc9): 200 GET /db/sleep/0.1, debug build; 5x1000 ms 71 OK / 129 PoolTimedOut, 5x5000 200 OK, 20x1000 162 / 38, 20x5000 200 OK; outputs and server logs in research/rust/async-http-service-lab/out/

### T-177 Java: JDK 21 against 25 startup and heap timing (quiet wave)
- status: done
- next: Quiet machine, alone, in Git Bash from the repo: bash research/java/upgrade-21-to-25/timing/timing.sh <Temurin 21.0.13.1 bin> <Temurin 25.0.5.1 bin> <output dir> 21 (startup for 21, 25 and 25 with an AOT cache; heap of 2,000,000 records for 21, 25 and 25 with -XX:+UseCompactObjectHeaders); record the results in section 13 of knowledge/java/upgrading-21-to-25.md. Temurin 25 is unpacked under D:\Company\labs-windows\round-1203\b2-t115\jdk\
- from: 2026-12-03
- closed: 2026-12-03 · Quiet-wave timing recorded in java/upgrading-21-to-25.md section 13 (be53bc9): start-up medians JDK 21 236 ms, JDK 25 201 ms, JDK 25 + AOT cache 161 ms; 2,000,000 records 53,138,560 / 53,138,600 / 37,138,472 bytes (compact headers save 8 bytes per record); outputs in research/java/upgrade-21-to-25/out/timing-win/

### T-174 EF Core: tracking against no-tracking timing and allocations (quiet wave)
- status: done
- next: Quiet machine, alone: from a copy of research/dotnet/efcore-lab (run.sh makes one), in Git Bash run NUGET_PACKAGES=<lab>/nuget dotnet run src/efprobe.cs -c Release -- bench <lab>/work 50 (AsTracking, AsNoTracking, AsNoTrackingWithIdentityResolution over 20 blogs x 100 posts); add rows, allocated bytes and time per iteration to step 5 of knowledge/ef-core/dbcontext-and-change-tracking.md, which cites only Microsoft's benchmark now
- from: 2026-12-03
- closed: 2026-12-03 · Quiet-wave bench recorded in ef-core/dbcontext-and-change-tracking.md How it works 5 (be53bc9): round 2 medians AsTracking 16.500 ms / 2,657.8 KB, AsNoTracking 9.935 ms / 1,946.2 KB, AsNoTrackingWithIdentityResolution 19.044 ms / 3,378.4 KB per 2,000-post query; outputs in research/dotnet/efcore-lab/out/bench-quiet/

### T-182 EF Core on SQL Server: rowversion and the migration lock
- status: done
- next: Running (agent in D:\Company\ak-wt\b4-t182, branch kb/b4-t182-sqlserver). V accepted on 2026-12-03 the SQL Server 2025 Developer image licence and the Microsoft Software License Terms of Microsoft.Data.SqlClient.SNI.runtime 6.0.3 and Microsoft.Identity.Client.NativeInterop 0.20.6, for this lab only (packages stay in the lab's NuGet folder, not committed). Merge the branch into the round when the agent reports
- waiting-on: V
- from: 2026-12-03
- updated: 2026-12-03
- closed: 2026-12-03 · Done in c590eda on kb/b4-t182-sqlserver (not pushed): SQL Server 2025 RTM-CU11 Developer container, EF Core SqlServer 10.0.15. rowversion conflicts, client wins and ReloadAsync confirmed; SNAPSHOT 3960 arrives as InvalidOperationException. Migration lock sp_getapplock (Session, Exclusive) held through 3 of 3 three-instance races and freed when a killed holder's session ended; gaps: CREATE DATABASE before the lock (1801, 2 of 3 instances) and the command timeout (SqlException -2). Licences approved by V on 2026-12-03 for this lab only: the SQL Server 2025 Developer edition image licence, and the Microsoft Software License Terms of Microsoft.Data.SqlClient.SNI.runtime 6.0.3 and Microsoft.Identity.Client.NativeInterop 0.20.6 (packages kept in the lab's NuGet folder, not committed)

### T-181 EF Core on PostgreSQL: recheck npgsql/efcore.pg#4162 and try Npgsql 11
- status: done
- next: Check whether #4162 (concurrent Migrate() fails with 42701 column already exists) is fixed; rerun research/dotnet/efcore-lab/postgres/run.sh with Npgsql 11 and record how it maps concurrency errors and whether the race still happens, in knowledge/ef-core/
- from: 2026-12-03
- closed: 2026-12-03 · Done 2026-12-03 (commit d5db53f): #4162 still open, no release fixes it (fix PRs npgsql/efcore.pg#4163 and dotnet/efcore#39868 open); Npgsql 11.0.0 / EF Core 11.0.0 still fails the three-instance Migrate() race 3 of 3 (42701); C6 serialization failure now DbUpdateConcurrencyException. Docs: knowledge/ef-core/applying-migrations.md, optimistic-concurrency.md

### T-193 dotnet: HttpClient behind a slow DNS server on Windows
- status: done
- next: Windows container run blocked: Docker Desktop here is a per-user install, which has no Windows engine (docker desktop engine use windows -> engine is disabled; no com.docker.service); Docker docs say Windows containers need the all-users install, and switching mode means uninstall and reinstall, which destroys local images and volumes, and makes docker-users members admin-equivalent. V decides: close T-193 on the native Windows and Linux container runs, or reinstall Docker Desktop for all users (UAC) after the quiet-wave timings and re-pull the lab images; the lab plan for the container run is unchanged (build research/dotnet/httpclient-dns-lab/src on a .NET 10 Windows image, dnsd as the container's DNS server, compare with out/dnsprobe-windows-pass*.txt, update How it works 14-15)
- waiting-on: V
- from: 2026-12-03
- updated: 2026-12-03
- closed: 2026-12-03 · Native Windows run (NRPT rule, dnsd at 127.203.21.53) and Linux container run recorded in How it works 13-15 of knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md; the Windows container run moved to its own item because Docker Desktop here is a per-user install with no Windows engine

### T-180 Python KB: upload to TestPyPI and a Trusted Publishing release (needs V)
- status: dropped
- next: Needs V: a TestPyPI account and V's OK. (1) Upload the packaging lab's demo (research/python/packaging-lab/demo) to TestPyPI with a test token typed by V, then pip install it from TestPyPI; (2) set up a pending Trusted Publisher and a testpypi environment, push a tag on a throwaway repo and let the GitHub Actions release publish to TestPyPI over OIDC. Record both in knowledge/python/modules-and-packaging/building-and-publishing-packages.md, which marks them as read from the docs only
- from: 2026-12-03
- closed: 2026-12-03
- why: V, 2026-12-03: what the docs record is enough; no TestPyPI upload

### T-176 EF Core: does Migrate() inside an explicit transaction throw on EF Core 9?
- status: done
- next: The EF Core 9 breaking-change page says Migrate() in a user transaction throws; on 10.0.15 it only logged MigrationsUserTransactionWarning[20412] and applied the migrations (knowledge/ef-core/applying-migrations.md shows both). Run the migr project's migrate-in-tx mode against Microsoft.EntityFrameworkCore.Sqlite 9.0.x and record which it does
- from: 2026-12-03
- closed: 2026-12-03 · Done 2026-12-03: on Microsoft.EntityFrameworkCore.Sqlite 9.0.23, Migrate() inside BeginTransaction() only logged MigrationsUserTransactionWarning[20412], no exception, both migrations applied; the 9.0.0 and 9.0.23 default throw lists omit the warning. research/dotnet/efcore-lab/ef9, out/ef9; knowledge/ef-core/applying-migrations.md

### T-175 EF Core: row versions and the migration lock on SQL Server or PostgreSQL
- status: done
- next: Repeat the concurrency (C2-C5) and migration-lock (held-lock.sh) checks of research/dotnet/efcore-lab on a server database in a container: SQL Server rowversion and sp_getapplock (is the lock released when the connection closes?), or PostgreSQL xmin and its advisory lock; update knowledge/ef-core/optimistic-concurrency.md and applying-migrations.md, which quote the official pages only for these providers. SQL Server images need V's OK for Microsoft's licence; PostgreSQL does not
- from: 2026-12-03
- closed: 2026-12-03 · Done 2026-12-03 on PostgreSQL 18.7 (native Windows build) with Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4 and EF Core 10.0.15: lost update, [ConcurrencyCheck], xmin as [Timestamp] uint with retry, 40001 under REPEATABLE READ; the Npgsql migration lock is LOCK TABLE in each migration's transaction, so three concurrent Migrate() calls re-applied AddRating (42701 in 3 of 3 runs); a killed holder's lock ends when the server notices the lost connection. research/dotnet/efcore-lab/postgres, out/postgres; knowledge/ef-core/optimistic-concurrency.md and applying-migrations.md. SQL Server not run (licence not approved), its rows stay docs-only

### T-179 Rust KB: ThreadSanitizer in a container without the ASLR workaround
- status: done
- next: In the T-120 lab (research/rust/fuzz-sanitizer-lab), TSan failed to start in 9 of 10 bug runs ('incompatible memory layout but was unable to disable ASLR') because Docker's default seccomp profile blocks personality(ADDR_NO_RANDOMIZE) and the WSL 2 kernel has vm.mmap_rnd_bits=32. Needs V's OK first, since it relaxes a security setting for one lab container only: rerun with a seccomp profile that allows personality (or --security-opt seccomp=unconfined on that container), never a host or kernel change; record whether every start succeeds in knowledge/rust/best-practices/fuzzing-and-sanitizers.md
- from: 2026-12-03
- closed: 2026-12-03 · Rerun with a lab seccomp profile (Docker Engine 29.9.2's default plus personality(0x0040000)) on one container: data_race and data_race ok started 10 of 10 each (2 TSan warnings, exit 66; atomic counter = 20000, exit 0), the TSan fuzz binary 10 of 10, and cargo fuzz run -s thread --build-std found the planted panic; the default-profile control started 1 of 10 of each. Recorded in knowledge/rust/best-practices/fuzzing-and-sanitizers.md (step 11, Verify, Troubleshooting) and research/rust/fuzz-sanitizer-lab (seccomp/, steps 46-48).

### T-121 Rust KB: async network service with tokio::net, axum and sqlx doc
- status: done
- priority: high
- next: Write knowledge/rust/async/building-an-async-http-service.md (how-to). Gap: The async docs teach futures, Pin and Tokio cancellation, and the only server example is the Book's single-threaded std server. No doc covers the stack people ship: a TCP or HTTP server on tokio::net or axum, a database pool, timeouts, and graceful shutdown under load. The Async Book's async I/O chapters are still TODO, so this gap is not covered upstream either. Next: Read the Tokio tutorial (I/O and framing), the axum docs (Router, State, graceful shutdown) and the sqlx docs (pools, compile-time checked queries). Lab: rustlab:1 (Rust 1.100.0) with tokio 1.54.x, axum 0.8.x and sqlx 0.8.x against a postgres:17 container. Measure the effect of the pool size and acquire_timeout under 200 concurrent requests (oha or wrk), check that in-flight requests finish when SIGTERM arrives, and show the compile error from sqlx::query! when a column name is wrong. Sources opened in the 2026-12-02 topic survey: https://rust-lang.github.io/async-book/
- from: 2026-12-02
- closed: 2026-12-03 · e088302: knowledge/rust/async/building-an-async-http-service.md and research/rust/async-http-service-lab/; load matrix (quiet-wave.ps1) left for the quiet wave

### T-107 dotnet KB: Entity Framework Core topic (DbContext, change tracking, queries, migrations, concurrency)
- status: done
- priority: high
- next: Write knowledge/ef-core/index.md (first doc knowledge/ef-core/dbcontext-and-change-tracking.md) (concept). Gap: learning-path.md lists EF Core as a future topic of its own and T-92 covers only raw ADO.NET. The official overview names the production pitfalls (many Includes, lazy loading, migrations at startup, concurrency handling, default column types), and each can be shown with SQL logs in a lab. Next: Read the EF Core overview, then DbContext lifetime and pooling, Change tracking, Efficient querying (single versus split queries, N+1), Applying migrations, and Handling concurrency conflicts. Lab on .NET 10 with Microsoft.EntityFrameworkCore.Sqlite 10.x and the dotnet-ef tool (NuGet download, V's OK): log the generated SQL with LogTo, show N+1 against Include and AsSplitQuery, AsNoTracking memory and time, a DbUpdateConcurrencyException from a row-version token, a scoped DbContext against AddDbContextPool, and a migration bundle against Database.Migrate at startup. Build on the T-92 data/ subtopic if it lands first. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/ef/core/
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03 on branch kb/b2-t107-efcore: knowledge/ef-core/ (index + 4 concept docs: dbcontext-and-change-tracking, loading-related-data, optimistic-concurrency, applying-migrations), registered in knowledge/index.md; lab in research/dotnet/efcore-lab/ (EF Core 10.0.15 + SQLite 3.53.3, Windows 11 native, four probes also in mcr.microsoft.com/dotnet/sdk:10.0). Left: the memory/time bench for a quiet machine (command in research/dotnet/efcore-lab/run.sh).

### T-115 Java KB: upgrading services from JDK 21 to JDK 25 LTS
- status: done
- priority: high
- next: Write knowledge/java/upgrading-21-to-25.md (deep-dive). Gap: Every doc pins Java 21, but JDK 25 is the current LTS (long-term support) release. Teams need to know what breaks: the Security Manager is permanently disabled, and removed APIs and internal-API use show up in jdeps. They also need to know which final features they can adopt now, such as scoped values, flexible constructor bodies and module import declarations, and what a lab shows instead of release notes. Next: Read the JDK 25 Migration Guide sections 'Significant Changes in the JDK', 'Security Updates', 'Removed APIs' and 'Preparing for Migration', plus the JEP pages for scoped values (JEP 506), flexible constructor bodies (JEP 513), module import declarations (JEP 511) and Security Manager removal (JEP 486). Lab: compile and run the existing research/java/service-practices fixtures on Temurin 21.0.13 and Temurin 25.0.x containers side by side. Run 'jdeps --jdk-internals' on the lab jar, then record every warning, behaviour difference and passing assertion. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/, https://docs.oracle.com/en/java/javase/25/migrate/getting-started.html
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03: knowledge/java/upgrading-21-to-25.md (deep-dive/v1) and research/java/upgrade-21-to-25/ committed on kb/b2-t115-java25 (9db3bfc); Temurin 21.0.13.1+2 vs 25.0.5.1+2 on Windows native and Linux containers; timing/timing.sh left for the quiet wave

### T-120 Rust KB: fuzzing and sanitizers (cargo-fuzz, ASan, TSan) doc
- status: done
- priority: high
- next: Write knowledge/rust/best-practices/fuzzing-and-sanitizers.md (how-to). Gap: Parsers and unsafe or FFI code need bug-finding beyond unit tests, proptest and Miri, and the group mentions neither cargo-fuzz nor -Zsanitizer even once. Security and correctness work needs to know which sanitizer runs on which target, that the flag works only on nightly, and when Miri is the better tool. Next: Read the Unstable Book sanitizer page and the rust-fuzz book (cargo-fuzz, libFuzzer). Lab: in rustlab-bp:1 (Rust 1.100.0 plus nightly, aarch64-unknown-linux-gnu), run cargo +nightly fuzz on a small parser with a planted out-of-bounds bug and record the time to the first crash and the reproducer. Run the same unsafe bug under RUSTFLAGS=-Zsanitizer=address with -Zbuild-std, and a data race under -Zsanitizer=thread. Compare each result with Miri on the same code. Sources opened in the 2026-12-02 topic survey: https://doc.rust-lang.org/beta/unstable-book/compiler-flags/sanitizer.html
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03 on kb/b2-t120-rust-fuzz (2ae7510): knowledge/rust/best-practices/fuzzing-and-sanitizers.md (how-to, verified) and research/rust/fuzz-sanitizer-lab/. Time to first crash not measured (quiet-wave command in the lab README). TSan in Docker ran only after retries under the default seccomp profile; a re-run with personality allowed or lower ASLR entropy needs V's approval.

### T-111 Python KB: building and publishing a package to PyPI (TestPyPI, Trusted Publishing, dependency groups, inline script metadata)
- status: done
- priority: high
- next: Write knowledge/python/modules-and-packaging/building-and-publishing-packages.md (how-to). Gap: The current packaging doc stops at building a wheel locally. Practitioners also need the release path and the newer metadata specs: building the sdist and wheel and checking them, uploading to TestPyPI and then PyPI, a GitHub Actions release that uses Trusted Publishing (OIDC, OpenID Connect) instead of API tokens, PEP 735 [dependency-groups], and PEP 723 inline script metadata. The KB mentions none of these (0 hits), and they touch both security and day-to-day operations. Next: Read the packaging.python.org tutorial 'Packaging Python Projects', 'Using TestPyPI', 'Publishing package distribution releases using GitHub Actions CI/CD workflows', 'Tool recommendations', and the specs 'Dependency Groups' and 'Inline script metadata'. Lab in the python:3.15.2-slim container: run python -m build on a demo project and inspect the wheel and sdist contents; resolve a [dependency-groups] table with pip install --group (pip 25.1 or later); run a PEP 723 script with a runner that supports it; upload to TestPyPI only with V's OK and a test token (otherwise mark Trusted Publishing unverified and cite only the docs). Sources opened in the 2026-12-02 topic survey: https://packaging.python.org/en/latest/guides/
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03 on kb/b2-t111-pypi (833d432): knowledge/python/modules-and-packaging/building-and-publishing-packages.md (how-to, 139 claims verified) with the lab in research/python/packaging-lab (Windows 11 native and python:3.15.2-slim, two runs each, local pypiserver indexes). TestPyPI upload and a Trusted Publishing release were not run (docs only); they need V's account and OK.

### T-190 JS/V8: bump the synthesized-into dates of the three V8 deep dives to clear DD-4
- status: done
- priority: low
- next: In v8-compiler-pipeline (3 entries), v8-memory-and-startup (6) and v8-object-and-value-representation (5) deep dives, set each synthesized-into on: 2026-11-29 to 2026-12-03 (metadata only; the 9 typed docs were re-synthesized against 3e0467e on 2026-12-03 under T-150). Do it after T-151, which edits the same files. Then the validator shows no V8 DD-4 warning
- from: 2026-12-03
- closed: 2026-12-03 · Bumped the 14 synthesized-into dates (compiler-pipeline 3, memory-and-startup 6, object-and-value-representation 5) from 2026-11-29 to 2026-12-03 with V's OK in chat; T-150 re-synthesized the typed docs on 2026-12-03 and T-151's later deep-dive edits are lab-script portability whose pitfalls measuring-performance.md already states

### T-192 Node.js KB: node:test on Node 26.14 (forbid-only, mock.module, subtest wait)
- status: done
- priority: low
- next: Run research/js-runtime/node-test-lab-2026-12-03/run-lab.mjs on Node 26.14.0 (node:26.14.0-alpine and Windows native) and extend knowledge/js-runtime/node-test-runner.md with a 26.14.0 column: check --test-forbid-only and run({ forbidOnly }) (documented on the v26.14.0 test page, a bad option on 22.23.4, 24.22.1 and 25.7.0), what mock.module needs on 26, and whether 26 still has the 24.22.1-only features (randomize, tags, workerId, mock.module exports). T-125 ran 22/24/25 only
- from: 2026-12-03
- closed: 2026-12-03 · Ran the lab on Node 26.14.0 (Windows native and node:26.14.0-alpine) plus a new forbidonly case on all versions; node-test-runner.md now has a 26.14.0 column: --test-forbid-only and run({ forbidOnly }) work (an only test fails its whole file), mock.module still needs --experimental-test-module-mocks, randomize/tags/workerId/exports all present, watch mode Stable, folder arguments searched (26.8.0)

### T-191 JS/V8: carry the engine catalogs' Windows and E7w results into the best-practice docs
- status: done
- priority: low
- next: problem-classes-javascript-engine.md, problem-classes-javascript-language.md and problem-classes-nodejs-runtime.md gained Windows x64 (2026-12-02) and E7w (2026-12-03) results that T-150 did not carry over; add them to the notes that cite those catalogs (for example JE-F1, JE-F3, JE-O5, JE-O6, JE-N8) without erasing
- from: 2026-12-03
- closed: 2026-12-03 · Engine, language and Node.js runtime catalog results of Windows x64 (2026-12-02), native Linux x64 timings and pointer-compression cost, Electron 45.6.0 E7w (2026-12-03) and the T-151 Git Bash notes carried into ten best-practice docs (functions, objects, numbers, strings, measuring, language-patterns, async, event loop, streams, worker threads), qualified by platform; corrections: language-patterns JL-L6 spread limit at 120,000 on V8 12.4 is macOS arm64 only, objects-and-shapes Scope no longer says JE-O5/JE-O6 timings were not run on Windows, Machine/Not-run lines narrowed to their dates

### T-194 Go learning path: add cryptography-and-tls.md to stage 11
- status: done
- priority: low
- next: Add go/standard-library/cryptography-and-tls.md to stage 11 of knowledge/go/learning-path.md with one exercise (for example: dial a server with MinVersion TLS 1.3 from a client with MaxVersion TLS 1.2 and read both errors) and a self-check clause, and update the doc count in its intro; the answers are in the doc's Steps 7 to 9
- from: 2026-12-03 · T-143, 2026-12-03
- closed: 2026-12-03 · Done 2026-12-03 in the round integration: stage 11 lists cryptography-and-tls.md with a TLS version-mismatch exercise and self-check; Scope counts 62 docs

### T-151 JS/V8: make the deep dives' lab scripts portable to Windows
- status: done
- priority: low
- next: Use `fileURLToPath(import.meta.url)` and `os.tmpdir()`, accept CR-LF and addresses with or without `0x`, and widen the `.sh` address masks.
- from: 2026-12-02
- closed: 2026-12-03 · 2026-12-03: the printed scripts of the compiler (19), object (flags.mjs), memory (6) deep dives and engine problem classes (big.sh, constlet.sh, mega.sh) use fileURLToPath(import.meta.url), os.tmpdir(), split(/\r?\n/) and address patterns with or without 0x; run as printed natively on Windows (Node.js 24.22.1, Git Bash 2.56.0) and in node:24.22.1-alpine: alpine output same as the earlier text for 29 of 29; Windows output as recorded in each doc's §6.5. Trace order through a pipe on Windows (5 compiler scripts, overflow.sh) is not a script fix.

### T-53 V8, Node.js and Chrome labs: run the matrix on Windows
- status: done
- next: Node.js part DONE on 2026-12-02 (branch kb/windows-js; Windows 11 x64, Intel i7-10750H; Node.js 22.23.4, 24.22.1, 25.7.0): column W in the six docs' matrices; Windows findings (scripts as printed fail on Windows: self re-run path, /tmp/, CR-LF and 0x-less addresses; V8 trace order lost in a pipe); process.memoryUsage() on Windows (rss falls only after the timer turn); the threadpool script; startup timings; the pointer-compression case in GitHub Desktop 3.6.10's signed Electron 44.9.1 (the npm Electron 45.6.0 is unsigned and Smart App Control blocks it); see the compiler deep dive section 6.5. Chrome part DONE on 2026-12-02 (branch kb/windows-chrome): every case of section 6.2 run on Windows 11 Pro 10.0.26300 x64 with Chrome 158.0.8127.37, 64 runs, recorded in knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md section 6.2, bullet 'Chrome 158 on Windows 11 x64' (hidden tab, minimized and covered window: Maglev code as on macOS, renderer in IDLE_PRIORITY_CLASS with EcoQoS on; but TurboFan code in a hidden tab ran at front-tab speed and later batches did not slow). Electron part DONE natively on 2026-12-03 (branch kb/windows-t53-electron; Windows 11 x64, Smart App Control already off; no security setting changed by the run): the npm Electron 45.6.0 (not Authenticode-signed; Node.js 24.23.0 API, V8 15.6.75.63; default fuses, RunAsNode on) run as Node with ELECTRON_RUN_AS_NODE=1 on every script of the six docs that prints no timing, compared with E7 (Electron 43.7.7 on macOS) and with GitHub Desktop's Electron 44.9.1; recorded as E7w in the compiler, object and memory deep dives (section 6.5) and in the Lookup notes of the engine, language and Node.js runtime catalogs; outputs kept with the lab (out/electron-45.6.0); timing scripts not run (other jobs shared the machine). LEFT: arm64 Windows if one is at hand
- from: 2026-11-27
- updated: 2026-12-03
- closed: 2026-12-03 · Electron part done natively 2026-12-03 with npm Electron 45.6.0 (E7w); arm64 Windows dropped by V on 2026-12-03 (no lab machine runs it). Timing scripts on E7w go to the quiet wave

### T-104 Cloud Storage copy preconditions: re-run the live test
- status: dropped
- next: With credentials for a versioned development bucket, re-run the guarded and built-in copy sequence of knowledge/gcp/storage-copy-preconditions.md on @google-cloud/storage 5.20.5 and on 6.4.0 or later (the doc's 6.4.0 claim is from source only); record versions and results without bucket or identity identifiers
- from: 2026-12-02
- closed: 2026-12-03
- why: Needs credentials for a real versioned cloud bucket. V's rule, 2026-12-03: native Mac, native Windows and Linux containers are enough; items needing other hardware, personal credentials, a person at the screen or long waits are closed

### T-61 JavaScript best practices: build a compact skill index from the knowledge-base docs (only if V asks)
- status: dropped
- priority: low
- next: V, 2026-11-28: the best practices live in knowledge/javascript/best-practices/ as documents and are not installed as skills or a plugin. If V later wants them as agent skills, build a separate, compact Markdown index from those docs: only the rules and a short explanation a person or an AI can follow, no evidence tables. Do nothing until V asks. Starting material from the first attempt (four SKILL.md wrappers with a 'How to apply' list for an agent, and 17 reference files): commit 03e5d51 of conanjs/agent-config-next, kept by GitHub as refs/pull/1/head of the closed pull request 1 after the branch skills/js-practices was deleted (git fetch origin pull/1/head). The knowledge-base docs are newer and more complete than those files: take rules and numbers from the docs, only the agent-facing wording from the old wrappers.
- from: 2026-11-28
- updated: 2026-11-28
- closed: 2026-12-03
- why: Conditional on V asking; reopen if V wants the skill index

### T-35 Bun docs: the 24-hour default of Bun.CSRF
- status: dropped
- priority: low
- next: Generate a Bun.CSRF token, keep it, and verify it again after 24 hours and 1 minute without maxAge (the system clock cannot be faked for it); record the result in knowledge/bun/system-apis/builtin-utilities-reference.md
- from: 2026-11-25
- closed: 2026-12-03
- why: Needs a 24-hour wait with a real clock; the default stays cited to the docs. V's rule, 2026-12-03: native Mac, native Windows and Linux containers are enough; items needing other hardware, personal credentials, a person at the screen or long waits are closed

### T-33 Bun docs: checks that need a person at the screen
- status: dropped
- priority: low
- next: Open a Bun heap snapshot (Bun.generateHeapSnapshot and v8.writeHeapSnapshot) in Safari Web Inspector and Chrome DevTools (knowledge/bun/internals/javascriptcore-engine.md), and debug a script with the Bun VS Code extension (fundamentals/watch-hot-and-debugging.md); both need someone at the window, so V or a session with screen control
- from: 2026-11-25
- closed: 2026-12-03
- why: Needs a person at the screen (DevTools, VS Code extension). V's rule, 2026-12-03: native Mac, native Windows and Linux containers are enough; items needing other hardware, personal credentials, a person at the screen or long waits are closed

### T-29 Bun docs: GitHub Actions annotations on a real runner
- status: dropped
- priority: low
- next: With V's OK to push, run a one-off workflow on a throwaway branch (oven-sh/setup-bun, bun test with one failing test and one load error) and record how the ::error lines Bun prints under GITHUB_ACTIONS=true render as annotations; update knowledge/bun/testing/test-config-coverage-reporters.md, then delete the branch
- from: 2026-11-25
- closed: 2026-12-03
- why: Needs a push and a real GitHub Actions runner. V's rule, 2026-12-03: native Mac, native Windows and Linux containers are enough; items needing other hardware, personal credentials, a person at the screen or long waits are closed

### T-28 Bun docs: sign and notarize a compiled executable with V's Developer ID
- status: dropped
- priority: low
- next: With V's own Developer ID Application certificate (security find-identity -v -p codesigning): sign a bun build --compile binary with the entitlements of the Bun codesign guide, notarize it with xcrun notarytool, then check spctl --assess --type open --context context:primary-signature (expect 'Notarized Developer ID', as the Homebrew bun binary shows) and a quarantined download; record it in knowledge/bun/bundler/single-file-executables.md
- from: 2026-11-25
- closed: 2026-12-03
- why: Needs V's own Apple Developer ID certificate and notarization. V's rule, 2026-12-03: native Mac, native Windows and Linux containers are enough; items needing other hardware, personal credentials, a person at the screen or long waits are closed

### T-164 dotnet: VSTest with Microsoft's JavaScript adapter (licence acceptance)
- status: dropped
- priority: low
- next: V decides on the Microsoft.JavaScript.UnitTest licence.
- from: 2026-12-03
- closed: 2026-12-03
- why: Needs accepting the Microsoft.JavaScript.UnitTest licence; the Chutzpah adapter runs are recorded. V's rule, 2026-12-03: what native Mac, native Windows and Linux containers already show is enough; items that need other hardware, licences or power states are closed

### T-163 dotnet: Microsoft Fakes needs a licensed Visual Studio Enterprise
- status: dropped
- priority: low
- next: V decides on a licence or trial, then runs the Fakes example of tooling/testing.md. Split out of T-19.
- from: 2026-12-03
- closed: 2026-12-03
- why: Microsoft Fakes needs a licensed Visual Studio Enterprise. V's rule, 2026-12-03: what native Mac, native Windows and Linux containers already show is enough; items that need other hardware, licences or power states are closed

### T-161 Rust: Windows crash test of the RB-I7 recipe in a Hyper-V guest
- status: dropped
- priority: low
- next: With V's OK for a Windows image and its licence, kill the guest with `Stop-VM -TurnOff` during writes. On NTFS the recipe's folder `sync_all` is refused; test the `FILE_FLAG_BACKUP_SEMANTICS` variant.
- from: 2026-12-03
- closed: 2026-12-03
- why: Needs a licensed Windows guest image; the RB-I7 crash test already ran in Linux (WSL distro) and the NTFS folder-sync refusal is recorded natively. V's rule, 2026-12-03: what native Mac, native Windows and Linux containers already show is enough; items that need other hardware, licences or power states are closed

### T-155 Bun: check that a Bun.cron task does not start on battery power
- status: dropped
- priority: low
- next: Unplug the laptop and register a task with one UAC prompt. Task Scheduler's battery defaults were true.
- from: 2026-12-03
- closed: 2026-12-03
- why: Battery-power case not needed. V's rule, 2026-12-03: what native Mac, native Windows and Linux containers already show is enough; items that need other hardware, licences or power states are closed

### T-154 Bun: run the bun-windows-arm64 compiled executable on arm64 Windows
- status: dropped
- priority: low
- next: On an arm64 Windows machine, run the bun-windows-arm64 .exe made by bun build --compile and record the result in knowledge/bun/bundler/single-file-executables.md
- from: 2026-12-03
- closed: 2026-12-03
- why: Needs arm64 Windows; neither lab machine runs it. V's rule, 2026-12-03: what native Mac, native Windows and Linux containers already show is enough; items that need other hardware, licences or power states are closed

### T-90 dotnet SIMD: measure AVX-512 on an x64 CPU that has it
- status: done
- priority: low
- next: Native Windows x64 timings recorded 2026-12-03 (wave B, run-phase2-native.ps1 alone on a quiet machine) next to the container x64 and M2 rows in performance/simd-and-vectorization.md. Still open: the AVX-512 half; the i7-10750H has no AVX-512, so rebuild simd.cs, count.cs and pnse.cs on a CPU with AVX-512, run with and without its .NET 10 disable switch, and add those rows
- from: 2026-12-01 · 2026-12-01 · f4a6c0b
- updated: 2026-12-03
- closed: 2026-12-03 · Native Windows x64 timings done 2026-12-03. AVX-512 half dropped by V on 2026-12-03: neither lab machine has AVX-512 (i7-10750H, Apple M2)

### T-68 ORM and migration problem classes: update the queued ACCESS EXCLUSIVE note
- status: done
- next: knowledge/performance/code-review/problem-classes-orm-and-migrations.md Lookup notes says no PostgreSQL 19 page states that a waiting ACCESS EXCLUSIVE request blocks later readers; functions-info (pg_blocking_pids soft block) and src/backend/storage/lmgr/README do, and knowledge/postgresql/locking-deep-dive.md §3.4 and §4.1 measured it on 16.13–19.0. Rewrite that note with those sources and a link, then run review-knowledge-doc
- from: 2026-12-01 · 2026-12-01 · locking-deep-dive review
- closed: 2026-12-03 · Fixed 2026-12-03 (branch kb/w1-small): Lookup notes now cite pg_blocking_pids (functions-info, soft block) and src/backend/storage/lmgr/README at REL_19_0, plus a no-timing lab on postgres:19.0 (research/postgresql/concurrency-lab/queue-soft-block.sh): pg_blocking_pids(C) = {B_alter} only, NOWAIT reader fails once the ALTER queues, C ran after the ALTER; with lock_timeout the queued SELECT ran while the reader still held its lock. Links locking-deep-dive.md §3.4/§4.1

### T-166 Go KB: fix go-command-and-build-reference.md
- status: done
- priority: low
- next: Line 16 says "26 go fix modernizers"; line 53 should say that `-s` implies `-w`.
- from: 2026-12-03
- closed: 2026-12-03 · Fixed 2026-12-03 (branch kb/w1-small): TL;DR now says 26 go fix analyzers, 23 of them modernizers (go tool fix help natively on Windows, go1.27.4; suite/fix/fix.go and passes/modernize/modernize.go at tag go1.27.4); -ldflags row and a Lookup note say -s implies -w, negated by -w=0 (cmd/link docs, Go 1.22 release notes, native build lab in research/go/fix-and-ldflags-windows/)

### T-67 PostgreSQL topic: translate the Vietnamese docs to English
- status: done
- next: Translate field-map, data-model-and-sql, pagination, query-performance, transactions-and-locks, queues-and-events, replication-and-recovery, operations-and-migrations, specialist-sql, statement-transition-tables, reproduce-lab and the postgresql/index.md intro to English without dropping any unit (KB-13); then drop the '(in Vietnamese)' notes in advisory-locks.md and the two deep dives
- waiting-on: V: which session does it (session db752705 wrote them and is stopped)
- from: 2026-12-01 · 2026-12-01 · V asked that KB docs be written in English
- closed: 2026-12-03 · Translated field-map, data-model-and-sql, pagination, query-performance, transactions-and-locks, queues-and-events, replication-and-recovery, operations-and-migrations, specialist-sql, reproduce-lab and the postgresql/index.md intro to English with every claim, footnote, table row, code block and link kept (counts match per file); statement-transition-tables was already English; dropped the (in Vietnamese) notes in advisory-locks.md and transactions-and-isolation-deep-dive.md (locking-deep-dive had none); root index row updated

### T-162 dotnet: find why Chutzpah's JsDom engine fails only under VSTest
- status: done
- priority: low
- next: Run the JsDom case of dotnet/tooling/testing.md under vstest.console with /Diag logging and compare it with Chutzpah's own console runner; the Phantom engine runs under VSTest
- from: 2026-12-03
- updated: 2026-12-03
- closed: 2026-12-03 · Root cause: Chutzpah's JsDom engine serves pages from in-process Kestrel 2.2, whose Kestrel.Core references System.Numerics.Vectors 4.1.3.0; chutzpah.console.exe.config redirects it to 4.1.4.0, but vstest.console.exe.config / testhost.exe.config (18.12.0) have no such redirect, so Kestrel throws FileLoadException, jsdom gets 'socket hang up', node exits 2. Adding the redirect to a VSTest config copy fixed it; removing it from Chutzpah's config reproduced it. Recorded in dotnet/tooling/testing.md Edge cases; lab in research/dotnet/chutzpah-jsdom-vstest-lab/.

### T-143 Go KB: cryptography and TLS with the standard library
- status: done
- priority: high
- next: Write knowledge/go/standard-library/cryptography-and-tls.md (how-to). Gap: Security-critical code has no doc at all: nothing explains which crypto package to use for a job (crypto/rand vs math/rand, AES-GCM AEAD and nonce reuse, HMAC with hmac.Equal / crypto/subtle constant-time compare, ed25519/ecdsa signing, the ML-KEM hybrid key exchange) or how to configure a crypto/tls server and client (MinVersion, certificates, InsecureSkipVerify risks). Backend developers need it to avoid the classic crypto mistakes. Next: Read pkg.go.dev/crypto, crypto/tls, crypto/cipher, crypto/hmac, crypto/subtle and crypto/mlkem, plus the Go 1.24-1.27 release notes for crypto changes. Lab in golang:1.27.4 with no network: (1) show that a reused GCM nonce lets XOR of the ciphertexts reveal XOR of the plaintexts; (2) compare hmac.Equal with bytes.Equal for correctness; (3) run a crypto/tls server and client over net.Pipe or loopback with a self-signed certificate, log ConnectionState (version, cipher suite, CurveID including X25519MLKEM768), and confirm that MinVersion: tls.VersionTLS13 rejects a TLS 1.2-only client. Sources opened in the 2026-12-02 topic survey: https://go.dev/doc/, https://go.dev/doc/security/best-practices, https://go.dev/doc/security/fips140
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03: knowledge/go/standard-library/cryptography-and-tls.md (how-to, 11 steps, 156 claims verified). Lab research/go/crypto-tls-lab/ ran natively on Windows 11 x64 (Go 1.27.4) and in golang:1.27.4 (linux/amd64, no network): GCM nonce reuse, hmac.Equal vs bytes.Equal, 21 TLS cases (MinVersion TLS 1.3 rejects a TLS 1.2-only client, X25519MLKEM768 in ConnectionState), root sets per platform (Go 1.27 SSL_CERT_FILE on Windows), removed tls10server is fatal. Linked from crypto-and-tls.md and the standard-library index.

### T-150 JS/V8: re-synthesize the best-practice docs derived from the updated V8 deep dives
- status: done
- priority: normal
- next: Clear the DD-4 warnings, for example javascript/best-practices/browser-rendering-and-interaction.md, measuring-performance.md and functions-and-optimization.md. One example to fix: "a hidden tab's code ran slower from the script's fourth task on" holds on macOS only.
- from: 2026-12-02
- closed: 2026-12-03 · Re-synthesized on 2026-12-03 against the deep dives at 3e0467e (Windows x64 2026-12-02, E7w 2026-12-03): browser-rendering-and-interaction, measuring-performance, functions-and-optimization, memory-and-garbage-collection, nodejs-heap-limits-and-containers, nodejs-startup, numbers-and-arrays, objects-and-shapes, strings-and-collections; the hidden-tab fourth-task claim now names macOS and gives the Windows Chrome 158 results. The 14 DD-4 warnings clear only when the deep dives' synthesized-into dates are bumped (T-190), which this run was not allowed to do.

### T-112 Python KB: logging configuration for applications (dictConfig, QueueHandler, multi-process, structured logging)
- status: done
- priority: high
- next: Write knowledge/python/tooling/logging-configuration.md (how-to). Gap: The tooling doc covers only the basics of logging (levels, basicConfig, defaults). Production services need more than that: dictConfig, handlers that do not block (QueueHandler and QueueListener), adding context with LoggerAdapter, filters and contextvars, logging safely from several processes, file rotation, structured or JSON logging, and the cookbook's 'patterns to avoid' (for example, adding a handler other than NullHandler inside a library). The KB mentions dictConfig only 3 times and QueueHandler not at all. Next: Read the Logging HOWTO, the Logging Cookbook (dictConfig, QueueHandler, the contextvars and multiprocessing sections, structured logging, 'Patterns to avoid') and the logging.config reference. Lab on CPython 3.15.2 (and python3.15t): load a dictConfig with a QueueHandler (the 3.12+ 'listener' key) and check that it does not block; send ProcessPoolExecutor workers' output to one file through a queue; attach a request ID with a contextvars filter in asyncio tasks; show what goes wrong when two handlers rotate the same file. Sources opened in the 2026-12-02 topic survey: https://docs.python.org/3/howto/logging-cookbook.html
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03: knowledge/python/tooling/logging-configuration.md (how-to, verified, 101 claims); lab programs and outputs in research/python/logging-lab/ (Windows 11 x64 native, CPython 3.15.2 default and free-threaded builds; python:3.15.2-slim container); Python index, tooling index and learning path updated.

### T-156 Java lab scripts: make run.sh and bench.sh work under Git Bash on Windows
- status: done
- priority: low
- next: Convert paths with `cygpath -m`, or pass the Docker mounts unconverted with `MSYS_NO_PATHCONV=1`; Git Bash's curl cannot write to the mktemp `/tmp` path.
- from: 2026-12-03
- closed: 2026-12-03 · run.sh and bench.sh now detect cygpath (Git Bash, MSYS2): export MSYS_NO_PATHCONV=1 and MSYS2_ARG_CONV_EXCL='*', pass docker -v and curl -o host paths through cygpath -m. Git Bash 2026-12-03: run.sh all exit 0 (45 PASS), bench.sh -f 1 -wi 0 -i 1 -r 100ms exit 0. Recorded in knowledge/java/service-lab.md.

### T-157 PostgreSQL on Windows: node-postgres reports ECONNRESET after server-side timeouts
- status: done
- priority: normal
- next: Find why, and why once 25P03 never arrived on 16.13. Check how Windows PostgreSQL closes the socket.
- from: 2026-12-03
- closed: 2026-12-03 · Root cause found (2026-12-03): the backend leaves its socket open until exit (pqcomm.c socket_close, same 16.13-19.0); Windows closes it abortively (RST) at process exit; on Windows an RST also discards received-but-unread data, and Node's libuv reads only when its loop thread runs, so a late loop loses the FATAL. Reproduced 105/105 with a blocked loop; Linux containers give FIN. Recorded in knowledge/postgresql/transactions-and-isolation-deep-dive.md section 3.7 and concurrency-lab/windows-reset/.

### T-116 Java KB: diagnosing memory leaks, hangs and OutOfMemoryError with JDK tools
- status: done
- priority: high
- next: Write knowledge/java/troubleshooting-leaks-and-hangs.md (how-to). Gap: The KB measures work but has no runbook for production incidents: heap that keeps growing, a stuck thread pool, an OOM kill in a container. On-call engineers need exact jcmd, jstack and heap-dump steps, plus how to read the results. Every step can be reproduced in a lab. Next: Read the JDK 25 Troubleshooting Guide part I pages 'Prepare Java for Troubleshooting', 'Diagnostic Tools' and 'Troubleshoot Memory Leaks', plus the jcmd man page from JDK Tool Specifications. Lab on Temurin 25 in Docker with --memory=512m: (1) a deliberately leaking map, captured with -XX:+HeapDumpOnOutOfMemoryError and 'jcmd GC.class_histogram', with the top class asserted; (2) a deadlock between two locks, found with 'jcmd Thread.print', with the deadlock report asserted; (3) NMT (Native Memory Tracking) summary output, comparing heap with direct buffers. Record the exact commands and outputs. Sources opened in the 2026-12-02 topic survey: https://docs.oracle.com/en/java/javase/25/troubleshoot/general-java-troubleshooting.html, https://docs.oracle.com/en/java/javase/25/
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03 in f868e12: knowledge/java/troubleshooting-leaks-and-hangs.md (how-to, 78 claims verified); lab diagnose.sh 42 PASS on Windows 11 x64 native Temurin 21.0.13.1+2 and in eclipse-temurin:21/25 containers, container.sh 28 PASS; java index and decision map updated

### T-125 Node.js KB: node:test runner, mocking, snapshots and coverage reference
- status: done
- priority: high
- next: Write knowledge/js-runtime/node-test-runner.md (reference). Gap: The KB has no testing doc for plain Node: writing-and-testing-code.md mentions BDD only in a single line, and T-75 covers Jest and Vitest inside NestJS only. Practitioners need to know which node:test features are stable and which are still experimental or in early development (coverage, tags, randomization, global setup), and how mock.timers/Date, mock.module, snapshot files and process isolation actually behave. Next: Read nodejs.org/api/test.html in full (the page has more than 250k characters, so read it in offsets to reach mock.module and reporters) and nodejs.org/api/cli.html for the --test-* flags. Lab in a node:24.22.1 container and a node:26.14.0 container: (1) check that mock.timers.tick also advances Date.now; (2) check that mock.module needs --experimental-test-module-mocks on 24 and see what it needs on 26; (3) compare a shared global between --test-isolation=process and none; (4) confirm that coverage thresholds give exit code 1 and that lcov output is written; (5) confirm that --test-forbid-only fails on 26.14 and does not exist on 24. Sources opened in the 2026-12-02 topic survey: https://nodejs.org/api/test.html, https://nodejs.org/api/
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03: knowledge/js-runtime/node-test-runner.md (knowledge-doc/v1 reference, 133 claims verified) from a lab run natively on Windows 11 x64 (Node 22.23.4, 24.22.1, 25.7.0) and in node:24.22.1-alpine; lab in research/js-runtime/node-test-lab-2026-12-03/. Node 26.14 checks moved to a new item.

### T-106 dotnet KB: ASP.NET Core authentication and authorization doc
- status: done
- priority: high
- next: Write knowledge/dotnet/app-model/authentication-and-authorization.md (concept). Gap: Every real ASP.NET Core service needs it and the app-model index lists it as not covered; the pipeline doc only shows a 401 problem-details response. Practitioners get 401 versus 403, scheme selection, middleware order and policy evaluation wrong, and all of it is observable in a lab. Next: Read the ASP.NET Core security overview, then the Authentication overview (aspnet/core/security/authentication/), Authorization introduction and policy-based authorization pages, and the JWT bearer configuration page. Lab on .NET 10 (Homebrew SDK 10.0.x, plus the sdk:11.0 container for .NET 11 differences): a minimal API with cookie authentication (shared framework, no download) and JWT bearer (Microsoft.AspNetCore.Authentication.JwtBearer 10.x, NuGet download, V's OK); probe 401 versus 403 with problem details, RequireAuthorization and AllowAnonymous on groups, policies with requirements and handlers, a default and a fallback policy, and the order UseAuthentication/UseAuthorization relative to routing and CORS. Sources opened in the 2026-12-02 topic survey: https://learn.microsoft.com/en-us/aspnet/core/security/
- from: 2026-12-02
- closed: 2026-12-03 · knowledge/dotnet/app-model/authentication-and-authorization.md (concept, verified, 120 claims) with the lab in research/dotnet/aspnet-auth-lab/: Windows 11 x64 native on .NET 10.0.12 and mcr.microsoft.com/dotnet/sdk:11.0 (11.0.0); app-model index updated

### T-160 Python on Windows: os.process_cpu_count() ignores CPU affinity in 3.15.2
- status: done
- priority: low
- next: Confirm in the CPython source and record it.
- from: 2026-12-03
- closed: 2026-12-03 · Commit e83cd0a: Lib/os.py makes process_cpu_count an alias of cpu_count where sched_getaffinity is missing (Windows); cpu_count uses GetActiveProcessorCount(ALL_PROCESSOR_GROUPS). Native probe: 12 under masks 0xf/0xff/0x3 on both builds, executors 16 threads/12 processes; -X cpu_count=5 gives 5; Linux container --cpuset-cpus=0-3 gives 4. Recorded in lab deep dive 4.13 and threads-processes-and-the-gil.md

### T-158 Python KB: re-synthesize the catalogs flagged DD-4 after the Windows runs
- status: done
- priority: normal
- next: modules-packaging-and-projects.md: PY-D1, PY-D8, PY-D10; synchronization-primitives.md and concurrency-and-synchronization.md: BoundedSemaphore and signals on Windows, plus the load caveat; a date bump for idioms-and-style.md, functions-and-api-design.md, errors-and-exceptions.md and type-hints.md
- from: 2026-12-03
- closed: 2026-12-03 · Commit e83cd0a on kb/w1-python: seven catalogs re-synthesized (PY-D1/D8/D10 Windows lines; BoundedSemaphore, signals, load caveat, Manager ratios in the two sync catalogs; Windows Scope line in idioms, functions, errors, type-hints); synthesized-into dates 2026-12-03; validator shows no python/ warnings

### T-32 Bun docs: canary DOM test environment with happy-dom and jsdom
- status: done
- priority: low
- next: In oven/bun:canary (1.4.6-canary.1 or later), bun add -d happy-dom jsdom, then check that [test] environment, --environment and the @vitest-environment comment give tests a document; update knowledge/bun/testing/bun-test-runner.md and test-config-coverage-reporters.md (only 'the key is read' is verified now)
- from: 2026-11-25
- closed: 2026-12-03 · 2026-12-03, oven/bun:canary 1.4.6-canary.1+c24943ad0 with happy-dom 21.0.4 and jsdom 31.0.1: [test] environment, --environment (flag beats the key) and @vitest-environment / top-of-file /** @jest-environment */ comments (beat both) give tests a document; same-environment files share one window unless --isolate; 1.4.5 still gives no document with both installed. Recorded in bun-test-runner.md and test-config-coverage-reporters.md

### T-30 Bun docs: version-history checks that need more Bun images
- status: done
- priority: low
- next: With V's OK to pull oven/bun:1.3.0, 1.3.2, 1.3.5, 1.3.10 and 1.3.11 (about 87 MB each), check the claims still cited only to release notes: the isolated-linker default by configVersion (1.3.0, 1.3.2), default trust only for npm packages and YAML 1.2 (1.3.5), the emitDecoratorMetadata change (1.3.11); files: knowledge/bun/package-manager/linkers-hoisted-and-isolated.md, lifecycle-scripts-and-supply-chain.md, fundamentals/module-resolution-and-loaders.md, running-code-and-transpilation.md
- from: 2026-11-25
- closed: 2026-12-03 · 2026-12-03, linux/amd64 containers on Windows 11: 1.3.0 made a fresh monorepo isolated with no configVersion, 1.3.2 wrote configVersion 1 and laid configVersion-0 or field-less lockfiles (1.3.0's included) out flat; a file: package named esbuild ran its postinstall in 1.3.0/1.3.2, blocked in 1.3.5; ignoreScripts ignored in 1.3.0, honoured in 1.3.2; YAML on/yes/no/off booleans in 1.3.0/1.3.2, strings in 1.3.5; standard decorators in 1.3.10 (legacy in 1.3.5); emitDecoratorMetadata alone gave standard decorators and no metadata in 1.3.10, legacy plus design:paramtypes in 1.3.11; global store env ignored in 1.3.11. Recorded in linkers-hoisted-and-isolated.md, lifecycle-scripts-and-supply-chain.md, module-resolution-and-loaders.md, running-code-and-transpilation.md

### T-21 dotnet: HttpClient behind a slow DNS server, and the resilience rate limiter under load
- status: done
- priority: low
- next: Run a local DNS server that delays answers, resolve a test host through it from a probe in a container, and measure the documented DNS caveats in knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md; then load the standard resilience pipeline until its rate limiter rejects and record where it sits in the order
- from: 2026-11-24
- closed: 2026-12-03 · Run 2026-12-03 in mcr.microsoft.com/dotnet/sdk:10.0 (runtime 10.0.15) behind a lab DNS server that holds answers: long-lived handler kept the old address after a DNS change; PooledConnectionLifetime and the .NET 9+ default factory primary handler re-resolve; HttpClient.Timeout and a token end the call while the lookup runs, ConnectTimeout alone waits for it; late lookups still open a connection (PendingConnectionTimeoutOnRequestCompletion); same-name lookups queue. Standard resilience rate limiter (11.0.1): 1,050 calls -> 1,000 served, 50 RateLimiterRejectedException, outermost, not retried, per client name. Recorded in knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md; lab in research/dotnet/httpclient-dns-lab/.
- note: Requires: a DNS server image that can add latency (for example CoreDNS or dnsmasq, a new Docker image download, V's OK), run on a private Docker network so the macOS resolver is untouched; Microsoft.Extensions.Http.Resilience 11.0.1 re-restored into a lab NUGET_PACKAGES folder.

### T-73 NestJS docs: run @nestjs/locks, @nestjs/idempotency and @nestjs/outbox in the lab
- status: done
- priority: normal
- next: Run two app instances against PostgreSQL and Redis for each package; replace the docs-only rows in nestjs/concurrency/choosing-a-concurrency-guard.md and replicas-and-scheduled-jobs.md with lab results
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- closed: 2026-12-03 · Lab run 2026-12-03 in research/nestjs/reliability-lab-2026-12-03/: @nestjs/locks 0.0.6, @nestjs/idempotency 0.0.4 and @nestjs/outbox 0.1.4 as two instances in node:24.22.1-bookworm-slim containers against postgres:18.3 and redis:8.12.0; docs-only rows replaced with the counts in nestjs/concurrency/choosing-a-concurrency-guard.md and replicas-and-scheduled-jobs.md; learning-path.md coverage, concurrency/index.md and best-practices.md NB-24 updated
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-165 Go: commit the first lab's Go programs and outputs from the Mac
- status: done
- priority: normal
- next: G5 and the F10 lint.go, from the PR #51 review.
- from: 2026-12-03
- closed: 2026-12-03 · Committed the first Go lab under research/go/lab-2026-11/ (programs, scripts, outputs; 13 [^lab] footnotes point there). F10: the original file re-run 2026-12-03 with the same image digest and tools gives 4 issues by default and 6 with uniq-by-line false; both staticcheck findings sit on the ineffassign line

### T-167 Event-loop blocking: re-run the Firefox download cases on a quiet machine
- status: done
- next: From research/javascript/event-loop-blocking, run the Firefox lines of download-browser/pass.sh (tools/resume-list.sh output filtered to firefox, or the 41 firefox-* lines) at night with the screen unlocked and LOAD_WAIT=120, into a separate out folder; then add the re-run values beside the first ones (29 of 41 first runs missed the load gate, load up to 15.3) in knowledge/js-runtime/event-loop-blocking/downloads-and-the-main-thread-deep-dive.md and its derived doc
- from: 2026-12-03 · 2026-12-03 (event-loop-blocking session; was T-105 on its branch)
- closed: 2026-12-03 · Quiet re-run of the 41 headless Firefox download cases (2026-12-03 22:41–22:52, load gate 2.0 reached in 41 of 41, start load 1.53–1.98) written beside the first-run values in downloads-and-the-main-thread-deep-dive.md and downloads-and-the-main-thread.md ([^db-ff-quiet]); verdicts held; independent verifier's 1 error, 1 gap, 7 nits fixed.

### T-91 dotnet: re-run timing claims on a quiet macOS arm64 machine
- status: done
- priority: low
- next: Native Windows x64 rows recorded 2026-12-03 for the BenchmarkDotNet suite (best-practices/performance-strings-and-collections.md) and the signaling, expression-trees and SIMD probes. Still open: re-run the same suite and probes on the M2 at a load average below 2 and update the M2 ranges
- from: 2026-12-01 · 2026-12-01 · f4a6c0b
- updated: 2026-12-03
- closed: 2026-12-03 · quiet M2 re-run 2026-12-03 (load below 2, rebuilt probes from the Windows lab, runtime 10.0.15): values added beside the first M2 column in the four docs; lab research/dotnet/m2-timing-2026-12-03/

### T-59 Cross-engine checks: Safari itself, and bytes on SpiderMonkey
- status: done
- next: DONE on 2026-11-28: bytes, closures and slices on SpiderMonkey, measured in the SpiderMonkey shell of Firefox 161.0 (downloaded from Mozilla's archive with V's OK, checksum checked, run in a container): part 4.34 of knowledge/js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md. LEFT: Safari itself. One attempt on 2026-11-28 with V's permission (open -a Safari on a local test page): Safari did not start on V's work Mac, and it does not exist for Linux, so no container can run it. On a Mac where Safari opens: serve each check's script from 127.0.0.1 as the doc's section 2.3 describes, open it in Safari, and compare with the JSC-mac and JSC-page columns.
- from: 2026-11-28
- updated: 2026-11-28
- closed: 2026-12-03 · SpiderMonkey part done 2026-11-28; Safari itself dropped per V 2026-12-03: Safari does not open on the work Mac and the JSC-mac and JSC-page columns already cover JavaScriptCore
- note: Safari's CFBundleVersion on this Mac is 21622.2.11.11.9, the same number as the JavaScriptCore framework that the jsc shell runs.

### T-171 Event-loop blocking: WebKit over HTTPS and a 1 GiB WebKit download
- status: done
- next: WebKit can trust the lab certificate only through the macOS keychain or Playwright's blanket ignoreHTTPSErrors (ruled out); with V's OK to add the throwaway cert to a test keychain, run download-browser/pass-extra-webkit.sh with --https for arrayBuffer and reader-discard 256M, plus the 1 GiB browser-saved download, then add the values to downloads-and-the-main-thread-deep-dive.md
- from: 2026-12-03 · 2026-12-03 (event-loop-blocking session; was T-107 on its branch)
- closed: 2026-12-03 · Done 2026-12-03: 19 headless WebKit runs over HTTPS and HTTP (ignoreHTTPSErrors on a loopback-only throwaway context, no keychain change) and the 1 GiB browser-saved download

### T-95 dotnet KB: processes and OS signals doc
- status: done
- priority: low
- next: Write an io doc on System.Diagnostics.Process (ArgumentList, redirection, exit codes) and PosixSignalRegistration, run on macOS and in the Linux container
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered
- closed: 2026-12-03 · knowledge/dotnet/io/processes-and-signals.md (117 ✅), lab research/dotnet/processes-2026-12-03/ run on macOS .NET 10.0.15 and Linux .NET 11.0.0; two review rounds applied

### T-34 Bun docs: checks that need special hardware or system settings
- status: done
- priority: low
- next: Windows parts done and rerun natively on 2026-12-02 evening with Smart App Control off (fundamentals/configuration-and-environment.md Lookup notes: crash upload tried by default for bun and for a compiled .exe; stopped by DO_NOT_TRACK=1 or true, BUN_ENABLE_CRASH_REPORTING=0, bunfig telemetry=false, an empty BUN_CRASH_REPORT_URL; not by DO_NOT_TRACK=0; BUN_ENABLE_CRASH_REPORTING=1 beats DO_NOT_TRACK). The 'x64 CPU without SSE4.2' check still needs an older x64 CPU (the i7-10750H has SSE4.2). Still open as before: trace clonefile/fcopyfile and kevent64 on macOS with dtruss, which needs System Integrity Protection off (system-apis/file-io.md, internals/event-loop-and-scheduling.md); observe DO_NOT_TRACK on macOS. Leave 'natively implemented dlopen' and 'you free native memory' docs-only
- from: 2026-11-25
- updated: 2026-12-03
- closed: 2026-12-03 · macOS part done 2026-12-03 without root or SIP changes: clonefile/fcopyfile and kevent64 traced by dyld interposing (Bun allows DYLD_INSERT_LIBRARIES), DO_NOT_TRACK crash-report matrix run with a fake curl; research/bun/macos-2026-12-03/. Windows parts done 2026-12-02; the no-SSE4.2 case dropped by V; dlopen and native-memory claims stay docs-only

### T-19 dotnet: run the Windows-only checks
- status: done
- priority: low
- next: Native run 2026-12-02/03 with Smart App Control off done (net48 MTP app passed, C# WPF WeakEventManager probe matched the PowerShell one, VSTest + Chutzpah 4.4.13 ran with the Phantom engine; see dotnet/tooling/testing.md). Left: Microsoft Fakes needs a licensed Visual Studio Enterprise (machine has Build Tools 2026 only); the Microsoft.JavaScript.UnitTest adapter needs V to accept its licence; Chutzpah's JsDom engine fails under VSTest only ('Received exit code of 2'), cause not found
- from: 2026-11-24
- updated: 2026-12-03
- closed: 2026-12-03 · Windows checks done natively on 2026-12-03 with Smart App Control off (net48 MTP app, C# WPF probe, VSTest with Chutzpah's Phantom engine; see dotnet/tooling/testing.md and lab-setup.md). The three remaining points are split out: T-162 (Chutzpah JsDom under VSTest), T-163 (Microsoft Fakes needs a licensed Visual Studio Enterprise), T-164 (Microsoft's JavaScript adapter licence)
- note: Requires: Windows 11 (machine or VM), .NET SDK 10, .NET Framework 4.8 developer pack, Visual Studio Enterprise 17.11 or later for Fakes; a Windows section in dotnet/lab-setup.md; V's OK for those installs. Not possible on the macOS lab.

### T-149 dotnet: Native AOT test executables on Windows
- status: done
- priority: low
- next: With V's OK, an administrator installs Visual Studio Build Tools with the Desktop development with C++ workload. Then publish the MsAot and TUnitAot projects with `-r win-x64`, run them, and record the results in dotnet/tooling/testing.md.
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-03: Visual Studio Build Tools 2026 18.12.1 (MSVC 14.52.37025); MsAot.exe (19,160,064 bytes) and TUnitAot.exe (21,511,680 bytes) published with -r win-x64 ran 5 tests, 1 failed, exit 2, as on Linux; publish needed NoDefaultCurrentDirectoryInExePath removed from the shell (MSB3073 otherwise); recorded in dotnet/tooling/testing.md and lab-setup.md Steps 20-22

### T-148 dotnet: native Windows runs once Smart App Control allows locally built code
- status: done
- priority: normal
- next: V decides on Smart App Control on the Windows lab machine. Then natively rerun the blocked checks: the xUnit lab and the probes, the GC Windows row, `dotnet test` / `dotnet watch` in MTP mode, the netstandard2.0 library on .NET Framework 4.8.1, the net48 MTP app, and the C# WPF WeakEventManager probe. Also run D:\Company\labs-windows\dotnet-timing\run-phase2.ps1 natively, and add native Windows x64 rows next to the container rows.
- from: 2026-12-02
- closed: 2026-12-03 · Done 2026-12-02/03, Windows 11 x64 native (Smart App Control off), SDK 10.0.401 / runtime 10.0.12: xUnit lab and probes, HybridCache, TensorPrimitives (simd.cs), FakeTimeProvider, GC DATAS on/off (12 CPUs and DOTNET_PROCESSOR_COUNT=8), dotnet test and dotnet watch test in MTP mode, netstandard2.0 C# 15 statics on .NET Framework 4.8.1, net48 MTP app, C# WPF probe; all matched the container/PowerShell runs; recorded in the dotnet docs with [^winnative]. Native timing run prepared as run-phase2-native.ps1 (T-90/T-91)

### T-27 Bun docs: run the Windows-only checks
- status: done
- priority: low
- next: Windows lab of 2026-12-02 (Windows 11 build 26300, i7-10750H, Bun 1.4.5 via Scoop) ran every check and recorded it in the eight knowledge/bun docs; still blocked: (1) register an OS-level Bun.cron job from an elevated shell, since Bun's S4U task gave 'Access is denied' without elevation, and watch a scheduled run; (2) run the bun build --compile .exe files (native and cross-compiled) on a Windows machine where Smart App Control is off, since it blocked all six unsigned ones. Both need admin rights or V changing a security setting
- from: 2026-11-25
- updated: 2026-12-02
- closed: 2026-12-03 · Native rerun 2026-12-02 evening, Windows 11 x64 with Smart App Control off: every x64 bun build --compile .exe ran (built on Windows and cross-compiled in oven/bun:1.4.5), embedded root B:/~BUN/root/, --windows-hide-console has no console window, --windows-* metadata and icon shown in Explorer's Details; elevated Bun.cron registered Bun's own S4U task, which ran every minute with the full administrator token, IgnoreNew refused an overlapping start, the 48-trigger cap held against the real schtasks, every task removed. Recorded in knowledge/bun/bundler/single-file-executables.md and system-apis/builtin-utilities-reference.md. Not run: the bun-windows-arm64 .exe (x64 Windows cannot run it; needs an arm64 Windows machine)

### T-88 Python best practices: Windows and x86-64 checks
- status: done
- priority: low
- next: Wave B, native Windows timings on a quiet machine (nothing else running): pwsh -NoProfile -File D:\Company\labs-windows\python\quiet_native.ps1 (57 runs, both python.org builds: bench_perf.py and bench_builtins.py 3 per build; bench_passwords, probe_classes, probe_testing, bench_manager and rr1_one_thread 3 on the default build; sync_threads, probe_rwlock_starve, rw_writer_pref, as6_nowake and sync_pipeline 3 per build; affinity 0xFF; waits for CPU below 15%); expect about 13 to 16 min. Then add the Windows ranges from out-quiet\sum_perf.txt, sum_builtins.txt, sum_timed.txt and the thread outputs next to the arm64 and x86-64 Linux ones (performance.md, lab deep dive 2.2, 4.3, 4.6, synchronization-deep-dive.md 4.5). Smoke test with tiny counts passed on 2026-12-02 (57 of 57 runs exit 0, 413 s on a loaded machine)
- from: 2026-12-01
- updated: 2026-12-03
- closed: 2026-12-03 · Native Windows wave B done 2026-12-03 00:35-00:46 (quiet_native.ps1, both python.org builds, affinity 0xFF, every start below 15% Windows CPU, 57 runs exit 0, 627 s): ranges recorded as Windows x64 next to arm64 and x86-64 Linux in performance.md, lab deep dive 2.2, 4.3, 4.6, classes-and-data-modeling.md, testing-logging-and-debugging.md, security.md, synchronization-deep-dive.md 4.5. Windows differs: max()/min() beat a plain loop (loop 1.69-1.79x), s += p 24x join on the default build, str.count only 15x its loop, scrypt 1.3-1.5x Linux; Manager/Value 105-111. Quiet re-check: free-threaded races lost updates in 64 of 64 trials and RR7b woke at the watchdog in 12 of 12, so the wave-A exceptions came from load
- note: Closed once on 2026-12-02: Done 2026-12-02 (quiet pass, 18:09-18:18): bench_perf.py and bench_builtins.py 3 runs per build on x86-64 Linux (python:3.15.2-slim amd64 for the default build, pylab-ft:3.15.2 for python3.15t, one container per run, --cpuset-cpus=0-7, WSL VM 1-min load 0.05-0.87, Windows CPU 4.9-19.4%), plus the timed probes of lab deep dive section 4.3 and the timed thread probes (TH4, RR6, RR6b, RR7b, pipeline) on both builds; ranges recorded next to the arm64 ones in performance.md, the lab deep dive sections 2.2, 4.3 and 4.6, security.md, classes-and-data-modeling.md, testing-logging-and-debugging.md and synchronization-deep-dive.md section 4.5. Windows security probes recorded earlier the same day. Reopened on 2026-12-03 for the native Windows timings (wave B), now that Smart App Control is off; the native behaviour and memory runs are recorded under T-103

### T-103 Python best practices: run the free-threaded probes in a Linux container
- status: done
- next: Build or obtain a CPython 3.15.2 free-threaded (python3.15t) Linux image with V's OK, re-run the free-threaded probes of knowledge/python/best-practices/python-best-practices-lab-deep-dive.md and concurrency/synchronization-deep-dive.md §4.5 (so far run only on the macOS host), and record the results
- from: 2026-12-02
- updated: 2026-12-03
- closed: 2026-12-03 · Linux run: Done 2026-12-02: image pylab-ft:3.15.2 (linux/amd64 variant of the lab's python:3.15.2-slim digest plus python3.15t built from the SHA-256-checked 3.15.2 tarball with the base CONFIG_ARGS and --disable-gil), Linux x86-64 on the i7-10750H under Docker Desktop, two runs; behaviour and memory recorded in python-best-practices-lab-deep-dive.md sections 2.2, 4.6, 4.7 (memory identical to macOS on both builds) and synchronization-deep-dive.md section 4.5 (every compound update lost updates; TH6 only T1 timed out in 42 of 42); memory.md PY-M12 notes the match. Free-threaded x86-64 timings moved to T-88 (quiet pass). Native Windows run, 2026-12-02 late (Smart App Control off): python.org python-freethreaded NuGet 3.15.2 (SHA-512 matches the nuget.org catalog, repository signature verified, PSF Authenticode), two runs on a loaded machine; probe_specialize and probe_memory identical to macOS and Linux on both builds (lab deep dive 2.2, 4.6, 4.7, 4.12); thread probes at the end of synchronization-deep-dive.md 4.5 (free-threaded trials kept every update in 22 of 96 under 100% CPU load; early RR7b wake-ups explained by a 1 s variant; BoundedSemaphore checked for every start value on Windows). Native Windows timings: T-88 wave B

### T-79 Rust best practices: re-run the synchronization timings on a quiet machine
- status: done
- next: Wave B, Windows 11 x64 native, on a quiet machine: pwsh -NoProfile -File D:\Company\labs-windows\rust\native\sync\run_wave_b_native.ps1 (binaries prebuilt; waits for Windows CPU < 15%; about 3 to 4 min); then record the native x86-64 results next to the arm64 and Docker x86-64 ranges in synchronization-patterns-deep-dive.md §4.2 and §4.3 (y10 uses 12 threads natively; y11 CPU time has 15.6 ms steps)
- from: 2026-12-01
- updated: 2026-12-03
- closed: 2026-12-03 · Docker quiet pass of 2026-12-02 (WSL 2 VM, 8 CPUs, 217 s): every arm64 real difference held; parking_lot Mutex vs std became real; tokio Mutex vs actor noise. Windows 11 x64 native quiet pass (Smart App Control off) of 2026-12-03 00:24-00:28, 247 s, rustc 1.100.0 MSVC, no CPU limit (rayon and y10 12 threads), y11 CPU times in 15.6 ms steps: every structural order held 9/9; reversed one-key lookup orders (parking_lot RwLock beat its Mutex 9/9, std Mutex beat parking_lot 9/9); read guard out-read ArcSwap 9/9; tokio Mutex beat the actor 9/9 again. Recorded in synchronization-patterns-deep-dive.md §4.2, §4.3, §6, threads-and-locks.md RB-C5 to RB-C10, RB-C12 and async-tasks-and-coordination.md RB-A4.
- note: Closed once on 2026-12-02: Quiet pass run on 2026-12-02 on the Windows x86-64 machine (i7-10750H, Docker Desktop WSL 2 VM, container --cpuset-cpus=0-7): each script started below VM load 3.0 and 15% Windows CPU, nothing else running; 217 s. Every arm64 real difference held (all 9 of 9); parking_lot Mutex vs std became real (1.5x, 9/9); tokio Mutex vs actor became noise (3/9); ArcSwap read rate stayed noise. Recorded next to the arm64 ranges in synchronization-patterns-deep-dive.md §4.2 and §4.3, threads-and-locks.md and async-tasks-and-coordination.md; the y18 parsers in the listings now accept µs. The macOS (arm64) quiet re-run is not done.

### T-102 Rust best practices: re-run the cargo-deny experiment D4
- status: done
- next: Record the Windows 11 x64 native runs of 2026-12-02/03
- from: 2026-12-02
- updated: 2026-12-03
- closed: 2026-12-03 · Linux x86-64 run of 2026-12-02: cargo-deny 0.22.2, cargo deny init; check advisories exit 1 (RUSTSEC-2021-0003), check licenses exit 4, check exit 5. Windows 11 x64 native (Smart App Control off), 2026-12-02: cargo-deny 0.22.2 built natively with cargo install --locked, the same output apart from paths (exit 1, 4, 5). Recorded in best-practices-lab-deep-dive.md §4.5 D4 and dependencies-and-releases.md RB-D4.
- note: Closed once on 2026-12-02: Run on x86-64 on 2026-12-02: cargo-deny 0.22.2 (cargo install --locked), RustSec database of 2026-12-02, in vuln/: init (allow = []), check advisories exit 1 (RUSTSEC-2021-0003, as on arm64), check licenses exit 4 (MIT/Apache-2.0 not allowed, root crate unlicensed), check exit 5 (bitset). Recorded in best-practices-lab-deep-dive.md §4.5 D4 and dependencies-and-releases.md RB-D4.

### T-78 Rust best practices: run RB-D5 to RB-D7 in the lab
- status: done
- next: Record the Windows 11 x64 native runs of 2026-12-02/03
- from: 2026-12-01
- updated: 2026-12-03
- closed: 2026-12-03 · Linux x86-64 run of 2026-12-02 in rustlab-bp:1: D5 hexyl@0.16.0 on Cargo 1.100.0 (lock used with or without --locked) and 1.99.0 (newer versions without it); D6 -Z direct-minimal-versions on nightly 1.102.0 (E0599, lowest working serde_json 1.0.129); D7 cargo-semver-checks 0.52.0 (exit 100 for field, variant, late non_exhaustive). Windows 11 x64 native (Smart App Control off), 2026-12-02/03, MSVC toolchains via Git Bash: the same results; D5 counts 33 and 36 (one more platform package than Linux). Recorded in best-practices-lab-deep-dive.md §4.5 and dependencies-and-releases.md RB-D5 to RB-D7.
- note: Closed once on 2026-12-02: Run on x86-64 on 2026-12-02 in rustlab-bp:1: D5 cargo install hexyl@0.16.0 on Cargo 1.100.0 (lock used with or without --locked) and 1.99.0 (newer versions without it); D6 -Z direct-minimal-versions and -Z minimal-versions on nightly 1.102.0, a too-low serde_json requirement caught (E0599, lowest working 1.0.129); D7 cargo-semver-checks 0.52.0: field, variant and late non_exhaustive flagged major, exit 100; non_exhaustive from 1.0.0 accepted. Recorded in best-practices-lab-deep-dive.md §4.5 and dependencies-and-releases.md RB-D5 to RB-D7.

### T-77 Rust best practices: crash test of the atomic-replace recipe
- status: done
- next: Record the Windows 11 x64 native runs of 2026-12-02/03
- from: 2026-12-01
- updated: 2026-12-03
- closed: 2026-12-03 · Linux x86-64 crash test of 2026-12-02: i12_crash_replace in a QEMU guest (TCG, ext4 defaults), 15 kills per form: the RB-I7 recipe 15/15 intact; rename without sync_all 1/15 torn, 6/15 at version 0; in place 6/15 torn; wsl --terminate is a clean unmount. Windows 11 x64 native (Smart App Control off), 2026-12-02, NTFS: fs::rename = MoveFileExW(MOVEFILE_REPLACE_EXISTING) with a FileRenameInfoEx POSIX-semantics fallback on access denied (std 1.100.0 source); I7 rename 0 torn reads in 3 runs; the recipe's File::open(dir).sync_all() fails (access denied), works with FILE_FLAG_BACKUP_SEMANTICS and write access. No Windows crash test: Hyper-V is enabled but needs admin, and no Windows guest image exists (licence acceptance is the owner's call); the host was not killed. Recorded in best-practices-lab-deep-dive.md §4.2, §5, §6 and io-files-and-processes.md RB-I7.
- note: Closed once on 2026-12-02: Crash test on x86-64 on 2026-12-02: i12_crash_replace in a QEMU guest (TCG, ext4 defaults), the QEMU process killed 15 times per form: the RB-I7 recipe 15/15 intact at the last durable version or the next; rename without sync_all 1/15 torn, 6/15 back at version 0; in place 6/15 torn. wsl --terminate measured as a clean unmount, not a VM kill (5 runs per form on a dedicated distro). Recorded in best-practices-lab-deep-dive.md §4.2 (I12) and io-files-and-processes.md RB-I7.

### T-76 Rust best practices: allocation limits under other overcommit modes
- status: done
- next: Record the Windows 11 x64 native runs of 2026-12-02/03
- from: 2026-12-01
- updated: 2026-12-03
- closed: 2026-12-03 · Linux x86-64 run of 2026-12-02 (WSL 2 VM of Docker Desktop): S1 programs and run_sec3.sh under vm.overcommit_memory 1, 0 and 2; modes 0 and 2 refused 1 TiB (abort 134, try_reserve Err); try_reserve granted up to 16 GiB (mode 0) and 8 GiB (mode 2); the 256 MiB container killed the filler in every mode. Windows 11 x64 native (Smart App Control off), 2026-12-02, rustc 1.100.0 MSVC: no overcommit modes, commit limit 33.92 GiB (Get-Counter); 1 TiB refused (abort 0xC0000409, try_reserve Err); try_reserve granted up to 72 GiB and refused 73 GiB by growing the system-managed page file (cap RAM + volume/8); a 256 MiB Job Object limit made try_reserve(1 GiB) Err and read_to_end OutOfMemory instead of a kill. Recorded in best-practices-lab-deep-dive.md §2, §4.3, §5, §6 and untrusted-input-and-secrets.md RB-S1/RB-S2.
- note: Closed once on 2026-12-02: Run on x86-64 on 2026-12-02 (WSL 2 VM of Docker Desktop, Windows 11): S1 programs and run_sec3.sh in rustlab-bp:1 under vm.overcommit_memory 1, 0 and 2 (set with wsl sysctl for about 2 s each, restored to 1). Modes 0 and 2 refused 1 TiB (abort 134, try_reserve Err); try_reserve granted up to 16 GiB (mode 0) and 8 GiB (mode 2); the 256 MiB container killed the filler in every mode. Recorded in best-practices-lab-deep-dive.md §4.3 and untrusted-input-and-secrets.md RB-S1/RB-S2.

### T-64 java: tighten the JMH lookup benchmark
- status: done
- next: Wave B on the quiet machine (nothing else running): run natively 'pwsh -File D:\Company\labs-windows\native-java\scripts\t64-native.ps1 current D:\Company\labs-windows\native-java\t64\quiet-current.txt' (current LookupBench, about 6.5 min), then '... t64-native.ps1 baseline D:\Company\labs-windows\native-java\t64\quiet-baseline.txt' (LookupBench of commit f55223b, about 30 s); add Windows 11 x64 native rows next to the x86-64 rows of knowledge/java/measuring-java-work.md and commit the outputs under research/java/service-practices/out/
- waiting-on: Wave B: a quiet machine with no other lab jobs
- from: 2026-12-01
- updated: 2026-12-03
- closed: 2026-12-03 · 2026-12-02: native Windows x64 wave B (quiet machine, run alone; CPU 6-18 %, queue 0): Temurin 21.0.13.1+2 Windows x64, JMH 1.37, forks with -Xms256m -Xmx256m -XX:+UseSerialGC -XX:ActiveProcessorCount=2 and no CPU quota; current settings 17:28-17:34 UTC (6 min 13 s), first settings 17:34-17:35 UTC (22 s); reuse < scan < build with no overlap in every row; 10 of 12 cells overlap the x86-64 container run; rows added to measuring-java-work.md, output in research/java/service-practices/out/jmh-win64-*. Earlier: phase 1 and the x86-64 quiet pass of 2026-12-02 (error bars 1.7 to 10.9 times smaller with the longer settings)
- note: 2026-12-02: phase 1 done on Linux x86-64; the same container limits give the Serial collector on amd64 as on arm64. Closed 2026-12-02 after the quiet pass on Linux x86-64 (Windows 11 x64, Docker Desktop amd64; WSL 2 VM load average 0.10 at the start, 1.00 at the end): 3 forks, 5 x 1 s warm-up and measurement, missPercent 0 and 50; error bars 1.7 to 10.9 times smaller than with the first settings, so LookupBench.java and bench.sh use the longer settings; x86-64 rows added next to the arm64 table in measuring-java-work.md. Reopened 2026-12-02 for the native Windows run. Native prep: Temurin 21.0.13.1+2 Windows x64 zip, JMH 1.37 JARs (pinned SHA-256 OK); both LookupBench versions compiled; tiny-count smoke (-f 1 -wi 0 -i 1 -r 100ms) passed for both (24 s and 17 s, loaded machine); the forks get -Xms256m -Xmx256m -XX:+UseSerialGC -XX:ActiveProcessorCount=2 because natively JDK 21 picks G1 even with -XX:MaxRAM=1g

### T-98 Re-run the Java JDBC lab the 2026-12-01 review could not run
- status: done
- next: With V's OK to download postgresql-42.7.8.jar from Maven Central, run 'bash research/java/service-practices/run.sh jdbc' and compare every printed value with knowledge/java/jdbc-transactions-and-paging.md (the review only replayed its SQL in psql); the JMH half is T-64
- from: 2026-12-01
- updated: 2026-12-03
- closed: 2026-12-03 · 2026-12-02 · run.sh jdbc ran twice on Linux x86-64 (Windows 11 x64, Docker Desktop linux/amd64; Bash in a docker:29-cli container with the Docker socket): 9 PASS each, pgJDBC 42.7.8, PostgreSQL 18.7, Temurin 21.0.13.1+2 (the amd64 build of the pinned image); the jar's SHA-1 matched Maven Central's .sha1 and its SHA-256 the script's pin; every printed value matches jdbc-transactions-and-paging.md; recorded there and in service-lab.md and decision-map.md. Native Windows re-run 2026-12-02 (Windows 11 x64, Smart App Control off): run.sh core and jdbc commands by hand with the Temurin 21.0.13.1+2 Windows x64 zip and PostgreSQL 18.7 from EDB's Windows x64 zip on 127.0.0.1:5432: core printed the same 42 lines as the container run, jdbc 9 PASS twice (only the version string lacks the Debian suffix); under Git Bash 2.56.0 run.sh as written fails (path conversion); with MSYS_NO_PATHCONV=1 core passes and jdbc fails at curl; recorded in jdbc-transactions-and-paging.md and service-lab.md

### T-80 Go best practices: re-run the timing labs on a quiet machine
- status: done
- priority: low
- next: Run the quiet pass of research/go/sync-lab-windows (rebuilt §4 and GB-P15 benchmarks, native Windows 11 x64, Go 1.27.4): pwsh -File research/go/sync-lab-windows/run-quiet.ps1 -Go <go.exe>, about 25 minutes; then compare with benchstat and update the ratios in the deep dive, concurrency-and-synchronization.md and performance-and-memory.md if any order changes
- waiting-on: V's signal that the machine is quiet (no other agent running)
- from: 2026-12-01 · 2026-12-01 Go best-practices session; the first runs had load averages of 4.7 to 15.7
- updated: 2026-12-03
- closed: 2026-12-03 · Quiet pass of research/go/sync-lab-windows on 2026-12-03, Windows 11 x64 native, Go 1.27.4 (1,664 s): results next to the Apple M2 ones in synchronization-deep-dive.md §4 and §6, concurrency-and-synchronization.md and performance-and-memory.md GB-P15; orders changed for CAS vs mutex, RWMutex vs Mutex (reads, config), sync.Map from 90% reads, Cond vs channel queue, batches vs sequential on 8 CPUs; no practice changed
- note: Original lab programs stayed on the Mac; rebuilt from the docs' descriptions on 2026-12-03, smoke-tested with -benchtime 1x (all 120 configurations exit 0). Update of 2026-12-02 on PR #52's branch: waited on PR #51 (branch kb/go-best-practices) being merged, since it holds the Go best-practices docs and the lab programs go-lab/sync-deep-dive and go-lab/performance were not on the Windows lab machine; plan then was to build them in golang:1.27.4 (linux/amd64 image pulled on the Windows lab) and check each benchmark starts with -count 1

### T-82 Go API design: check staticcheck SA1019 and apidiff across modules
- status: done
- priority: low
- next: In two modules (library and importer) mark a function Deprecated: and confirm staticcheck 2026.2.2 reports SA1019 in the importer; run golang.org/x/exp/cmd/apidiff on the GB-A2/GB-A3 breaking changes; add the results to knowledge/go/best-practices/package-and-api-design.md
- from: 2026-12-01 · 2026-12-01: SA1019 did not fire within one module; apidiff not run
- closed: 2026-12-03 · research/go/api-compat-lab (from PR #52's branch) plus a GB-A3 case (nocompare), re-run in golang:1.27.4 linux/amd64 and natively on Windows 11 x64 (Go 1.27.4, staticcheck 2026.2.2, apidiff x/exp 769317750722): same reports and exit codes; recorded in knowledge/go/best-practices/package-and-api-design.md (GB-A2, GB-A3, GB-A6, [^compat])
- note: 2026-12-02 on PR #52's branch: lab ran on linux/amd64 with golang:1.27.4, staticcheck 2026.2.2 and apidiff golang.org/x/exp v0.0.0-20261201173642-769317750722 (SA1019 is silent only inside the deprecated object's own package and its tests, and fires from another package of the same module, through replace and through go.work; apidiff exits 0 even when it prints incompatible changes); the item then waited on PR #51 being merged, since that holds package-and-api-design.md

### T-105 Knowledge tools: evaluate-research scenarios fail on Windows
- status: done
- next: Fix the backslash paths
- from: 2026-12-02
- closed: 2026-12-02 · Fixed 2026-12-02 on Windows 11 x64 (Node 24.22.1): evaluate-research prints its output folder with forward slashes; the shared steps read both root forms as {root}; run-code-harness.mjs uses fileURLToPath (it crashed every validator run in a fresh Windows checkout with ENOENT lstat 'D:\D:'). verify-before-commit: 128 of 128 scenarios pass on Windows

### T-96 dotnet: Windows checks for the 2026-12-01 docs
- status: done
- priority: low
- next: On Windows: named EventWaitHandle and Semaphore (signaling-and-coordination.md), PerfView/ETW next to dotnet-trace (tracing-metrics-and-diagnostic-tools.md); record results in those docs
- from: 2026-12-01 · 2026-12-01 · f4a6c0b
- closed: 2026-12-02 · Done 2026-12-02 on the Windows lab (Windows 11 Pro 10.0.26300 x64, Smart App Control on, no admin): named EventWaitHandle/Semaphore/Mutex shared by two pwsh 7.6.9 processes (.NET 10.0.14) with Local\, Global\ and no prefix, plus namespace/case/type checks (signaling-and-coordination.md); dotnet-trace 10.0.750501 collected without admin, logman ETW user-mode and NT Kernel Logger sessions got Access is denied, PerfView 4.0.2 (Microsoft-signed) converted the .nettrace without admin; PerfView collect not run because it relaunches itself elevated via UAC (tracing-metrics-and-diagnostic-tools.md)
- note: Complements T-19, which covers the 2026-11-24 docs

### T-20 dotnet: Native AOT test runs and dotnet watch
- status: done
- priority: low
- next: Publish an MTP test project and a TUnit project with PublishAot=true, run the native test executables, and run dotnet watch test; record results in knowledge/dotnet/tooling/testing.md
- from: 2026-11-24
- updated: 2026-11-24
- closed: 2026-12-02 · Ran 2026-12-02 on x64 in sdk:10.0.401 with clang 18.1.3: MSTest.Sdk 4.5.3 and TUnit 1.87.12 native test executables match dotnet test; dotnet watch test reruns in MTP mode; recorded in tooling/testing.md. Windows: AOT publish fails without the C++ linker, test runs blocked by Smart App Control.
- note: Requires: the pinned test packages re-restored into a lab NUGET_PACKAGES folder (the 2026-11-24 lab folder is in a session scratchpad and will not persist: MSTest/MSTest.Sdk 4.5.3, TUnit 1.87.12, xunit.v3 4.0.3); the ILCompiler runtime pack, which the Homebrew SDK ships under packs/runtime.osx-arm64.Microsoft.DotNet.ILCompiler/10.0.12 (check before downloading); LIBRARY_PATH=/opt/homebrew/opt/openssl@3/lib:/opt/homebrew/lib for the native link; V's OK for any new download.

### T-23 dotnet: measure DATAS on Linux
- status: done
- priority: low
- next: Rerun the Server GC probes from knowledge/dotnet/runtime/garbage-collection.md with DATAS on and off (DOTNET_GCDynamicAdaptationMode=1/0) in a Linux container, where GC regions are enabled, and add the heap-count and memory numbers next to the macOS result (DATAS has no effect on macOS because regions are off there)
- from: 2026-11-24
- closed: 2026-12-02 · Ran 2026-12-02 in linux/amd64 sdk:10.0.401 and sdk:11.0 (--cpus 8), DATAS on/off, two repetitions; heap counts, gen0 counts and peak committed memory recorded in runtime/garbage-collection.md. Windows host row blocked by Smart App Control.
- note: Requires: the already-pulled mcr.microsoft.com/dotnet/sdk:11.0 image for .NET 11 (offline); for .NET 10 numbers, the sdk:10.0 image (about 900 MB download, V's OK). Give the container several CPUs (docker run --cpus 8).

### T-22 dotnet: C# 15 static interface members on an older runtime
- status: done
- priority: low
- next: Compile a C# 15 interface with non-virtual static members against net9.0 or net8.0 in the sdk:11.0 container and run it on that runtime; add the result to knowledge/dotnet/platform/csharp-and-dotnet-versions.md (the seventh C# 15 feature) and the generics docs
- from: 2026-11-24
- closed: 2026-12-02 · Ran 2026-12-02 in linux/amd64 sdk:11.0: net9.0/net8.0 compile at C# 13/12 and 15 and run on runtime 9.0.23/8.0.34; netstandard2.0 needs C# 15 (CS9327 at 14), static abstract/virtual still CS8919; recorded in csharp-and-dotnet-versions.md and generic-math.md. .NET Framework run blocked by Smart App Control.
- note: Requires: an older runtime and its targeting pack inside the container (for example net8.0 via dotnet-install or the sdk:8.0 image; a download, V's OK). The sdk:11.0 image (digest sha256:2794448a…) is already pulled.

### T-101 dotnet: re-run the labs that need NuGet packages
- status: done
- next: With V's OK to download from nuget.org: run the xUnit lab of knowledge/dotnet/best-practices/testing.md (xunit.v3 4.0.3, Microsoft.Extensions.TimeProvider.Testing 10.11.1), and the HybridCache (caching.md), TensorPrimitives (performance/simd-and-vectorization.md) and FakeTimeProvider probes the 2026-12-02 review cut out; compare with each doc and record the run in its References
- from: 2026-12-02
- closed: 2026-12-02 · Ran 2026-12-02 on x64: xUnit lab, HybridCache, TensorPrimitives and FakeTimeProvider probes in mcr.microsoft.com/dotnet/sdk:10.0.401 (Linux container on Windows 11); all matched the docs; recorded in best-practices/testing.md, caching.md, simd-and-vectorization.md, dates-times-and-time-zones.md. Windows host: builds only, runs blocked by Smart App Control. x64 SIMD timings wait for a quiet machine.

### T-99 Fix the PostgreSQL concurrency-lab README: run window and image
- status: done
- next: research/postgresql/concurrency-lab/README.md says the runs were at 18:20 and its run command starts postgres:18 (18.7), while locking-deep-dive.md and transactions-and-isolation-deep-dive.md say 18:35 and 18.3; find the real window from the out/*.txt timestamps and make README and docs agree (review finding pg-tx F14)
- from: 2026-12-01
- closed: 2026-12-02 · 2026-12-02 · out/*.txt hold no clock times (scenario-relative times, server-log excerpts without timestamps, one commit), so the window stays the session's record: the README and both deep dives now give 17:46-18:35 UTC and say why; the README pins postgres:16.13, 17.12, 18.3 and 19.0 on loopback. An x86-64 re-run (2026-12-02 08:14-08:23 UTC, out-amd64/) matched every scenario except timing-dependent counts

### T-55 V8 and Node.js labs: timings on real x64 hardware
- status: done
- next: This Mac is arm64 (Apple M2): x64 Node.js runs only under emulation, where V8 starts with --no-turbofan and timings mean nothing. On an Intel or AMD machine (Linux, an Intel Mac, or the Windows x64 machine of T-53): (1) confirm the top compiler is on by default (node --v8-options | grep turbofan); (2) run the timing scripts marked 'not run' in the E2 and E9 columns of the 'Other builds and versions' parts of knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md, v8-object-and-value-representation-deep-dive.md, v8-memory-and-startup-deep-dive.md and of the three JavaScript and Node.js catalogs under knowledge/performance/code-review/; (3) on Linux x64 also run them on the unofficial build node-v24.22.3-linux-x64-pointer-compression (same V8 13.6) to get the compute cost of pointer compression, which the emulated runs could not measure; record per doc as the E9 pass did.
- from: 2026-11-27
- closed: 2026-12-02 · Done on 2026-12-02 on the Windows x64 laptop (Intel i7-10750H): (1) TurboFan on by default on native x64 (Windows Node.js 22/24/25 and Linux x64 in WSL 2: 24.22.1, 24.22.3, 24.22.3 with pointer compression), so E2/E9's --no-turbofan came from the emulation; (2) the timing scripts of the six docs on Windows x64 and native Linux x64, 3 runs each, CPU below 15 % at each start; (3) node-v24.22.3-linux-x64-pointer-compression (SHA-256 checked) against the official 24.22.3: compute cost per doc in the sections 6.5 and Lookup notes

### T-89 dotnet best practices: push kb/dotnet-best-practices and open its PR
- status: done
- priority: high
- next: From the conanjs account: git -C /Users/vinh.doq/workspace/agent-knowledge-dotnet-bp push -u origin kb/dotnet-best-practices, then gh pr create; after the merge, git worktree remove /Users/vinh.doq/workspace/agent-knowledge-dotnet-bp
- waiting-on: V (push permission: vinh-doq-otsv got 403 on conanjs/agent-knowledge)
- done-when: merged kb/dotnet-best-practices into main
- from: 2026-12-01 · 2026-12-01 · f4a6c0b
- closed: 2026-12-02 · Pushed, PR #48 merged 2026-12-02; worktree removed

### T-66 Commit the PostgreSQL lock and transaction docs
- status: done
- next: Commit knowledge/postgresql/advisory-locks.md, locking-deep-dive.md, transactions-and-isolation-deep-dive.md, their rows in knowledge/postgresql/index.md and knowledge/index.md, and research/postgresql/concurrency-lab/; the other files in knowledge/postgresql/ belong to another session
- waiting-on: V's review and approval
- from: 2026-12-01 · 2026-12-01 · session 0f188909
- closed: 2026-12-02 · All listed files merged to main in PR #49 (2026-12-02)

### T-100 Push the four reviewed branches and open or update their pull requests
- status: done
- next: With V's go-ahead: push kb/python-bp-review (new; fixes to the merged PR #46) and open a PR against main; push kb/rust-best-practices (updates open PR #45); push kb/dotnet-best-practices and open its PR; push kb/java-postgresql-batch-review and open its PR (Java, PostgreSQL, batch commands, Cloud Storage, audit). The review record is research/_audit/copilot-docs-review-2026-12-01/README.md on the last branch
- from: 2026-12-02
- closed: 2026-12-02 · PRs #47 (Python), #48 (.NET), #45 (Rust), #49 (Java, PostgreSQL, batch commands, Cloud Storage, audit) merged 2026-12-02; verify-before-commit passed locally on each merged state

### T-60 Chrome background tabs on phones (everything else is done or moved)
- status: done
- next: DONE (compiler deep dive section 6.2; agent-knowledge PR 41 and PR 42): hidden tab, minimized and covered window; a hidden tab shown again; workers; Energy Saver; a front tab that is then hidden; a window without the focus; the cause of the slowdown that --disable-renderer-backgrounding leaves (1-second timer spacing); headless Chromium on Linux; a second set of runs for the three macOS cases (2026-11-29); and the finding that a page reached by a same-site navigation can run its first script as Maglev code in the front tab (9 of 10 runs), with the control showing that hiding alone still keeps code in Maglev (15 of 15 and 6 of 6). DECIDED by V on 2026-11-29: battery power not needed; Linux done with the headless case; Chrome on Windows moved to T-53. LEFT: phones only (Chrome on Android; Chrome on iOS uses WebKit, so it is a JavaScriptCore case). No phone or emulator is set up on the lab machine. V has not said whether phones are wanted: drop this item if not.
- from: 2026-11-28
- updated: 2026-11-29
- closed: 2026-11-29 · Closed on 2026-11-29 by V's decision: every case that can run on the lab machine is done and reviewed (agent-knowledge PR 41 and PR 42); battery power and a Linux desktop are not needed; Chrome on Windows moved to T-53; phones dropped.
- note: Needs the Mac's screen UNLOCKED: on 2026-11-28, with the screen locked, a tab put behind another tab or a minimized window kept document.visibilityState at 'visible' (the page never saw 'hidden' in 20 s) while the probe still stayed in Maglev code, so the runner's wait-for-hidden step does not work then. A mode hidden-then-visible (--show-after=ms) and the scripts tier-long.js and worker-probe.js are ready next to the runner (session notes folder, v8-lab-tools).

### T-63 Two cited URLs return 404 (found by the validator's --urls run on 2026-11-28)
- status: done
- priority: low
- next: knowledge/ai-agents/graph-engineering-vs-sdd-ai-dlc-spec-kit.md cites https://github.github.com/spec-kit/concepts/complex-features.html and knowledge/deno/std-and-jsr/jsr-and-publishing.md cites https://github.com/jsr-io/jsr/blob/main/crates/jsr_types/src/ids.rs; both answered HTTP 404. Find the page's new address (or an archived copy), check that it still backs the claim, and update the reference; run the review-knowledge-doc skill before committing. Neither doc belongs to the JavaScript best-practice work; check that no other session is editing them first.
- from: 2026-11-28
- closed: 2026-11-29 · Fixed on 2026-11-28 in agent-knowledge PR 41: Spec Kit's guide moved from concepts/ to how-to/ (the sentence now cites the command reference and the guide each for its own wording); the JSR registry's ids.rs moved to shared/src/ (permanent link at commit 96d8bd4, limits unchanged: scope 2 to 20, package 2 to 58 characters). Both old addresses answered 404 and the new ones 200; validator --urls passes.

### T-62 Two sourced statements to correct in older docs (found while reviewing the JavaScript best practices)
- status: done
- priority: low
- next: (1) knowledge/js-runtime/barrel-files.md attributes a tree-shaking statement to a personal blog post that, opened on 2026-11-28, never mentions tree shaking (it says test runners and linters rebuild the module graph through a barrel and that a flat bundle ran faster): open the page, reword or unmark the sentence. (2) knowledge/performance/code-review/problem-classes.md says a long task is '50 ms or more' citing the W3C Long Tasks draft; the draft's definition says 'exceeds 50ms' (its introduction says '50ms or more') and web.dev says 'longer than 50 ms': make the sentence say which wording it quotes. Both are one-sentence fixes; run the review-knowledge-doc skill before committing.
- from: 2026-11-28
- closed: 2026-11-28 · Fixed on 2026-11-28 in agent-knowledge PR 39: barrel-files.md cites a source for each part of the tree-shaking row (the unsourced step is marked as analysis); problem-classes.md and problem-classes-web-and-mobile-clients.md cite web.dev, the W3C draft and MDN for the 50 ms long-task threshold, each for its own wording.

### T-58 JavaScript practice skills: measure triggering and effect (needs V's OK for the API cost)
- status: dropped
- next: The four js-* skills in agent-config (skills/plugin/skills/js-language-and-memory, js-engine-performance, js-nodejs-runtime, js-browser-performance; 157 rules checked against the knowledge base) were not run in an agent. Plan: (1) triggering: 12 prompts (3 per skill that should load it, plus prompts that should not), 2 runs each headless with Sonnet, read from the transcript which skills loaded; (2) effect: 8 coding tasks with a planted situation (for example a delete on a hot record, await in a loop, a barrel import, a no-gain rewrite request), each with and without the skills, scored on whether the code follows the row and whether a no-gain rewrite is refused. About 40 headless sessions; estimate 2 to 4 USD at the cost seen in the perf-reviewer calibration (0.02 to 0.08 USD per session), to confirm with V before running. Record wording results in knowledge/ai-agents/instruction-wording-findings.md and the numbers in a calibration doc.
- from: 2026-11-28
- closed: 2026-11-28
- why: V, 2026-11-28: the JavaScript best practices are knowledge-base documents, not installable skills, so there is nothing to measure in an agent. The agent-config-next PR 1 was closed without merging.

### T-56 JavaScript engine rules: check them on Firefox and Safari engines
- status: done
- next: The V8 deep dives and the js-* skills rest on V8 only (Node.js, Electron, Chrome, Deno). Firefox (SpiderMonkey) and Safari (JavaScriptCore) are installed on this Mac and can run headless or from their shell, but the labs use V8-only natives (%HaveSameMap, %GetOptimizationStatus). Decide with V which rules are worth re-measuring by timing and memory alone (object shapes, array kinds, megamorphic sites, chained array passes), write engine-neutral versions of those scripts, run them, and mark each rule in the skills as V8-only or cross-engine.
- from: 2026-11-27
- closed: 2026-11-28 · 2026-11-28: 33 engine-neutral checks of the rules run on SpiderMonkey (Firefox 161) and JavaScriptCore (macOS 26.1 framework shell, Bun 1.4.5, a WebKit page) beside V8: knowledge/js-runtime/v8-rules-on-spidermonkey-and-javascriptcore-deep-dive.md (21 hold on all three engines, 8 weaker on one or two, 2 engine-specific numbers, 2 not measurable on SpiderMonkey); 46 skill rules carry an Other engines line. Safari itself was not run (it cannot be opened on this Mac and does not exist for Linux containers). Merged as PR 36. Left: T-59.

### T-57 Chrome labs: hidden or minimized tab, and which signal turns V8 efficiency mode on
- status: done
- next: Measured 2026-11-27 (knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md section 6.2): in default headless Chrome 158 the page's V8 ran in efficiency mode in some runs (functions stayed in Maglev); with --disable-renderer-backgrounding, with --js-flags=--no-efficiency-mode and in a visible window the probe reached TurboFan in every run. Not run: (1) a hidden tab (another tab in front), a minimized window and an occluded window of a visible Chrome, each 5 runs of the probe; this needs the Chrome DevTools Protocol over WebSocket (Target.createTarget, Browser.setWindowBounds with windowState minimized) instead of reading document.title; (2) the doc scripts other than the probe and the loop-timing script in a visible window; (3) the Chromium source for what sets the isolate's priority (search for SetPriority and efficiency mode in the V8 and Blink sources) to name the signal. Record in section 6.2 and in rule JE-M13 of the js-engine-performance skill.
- from: 2026-11-28
- closed: 2026-11-28 · 2026-11-28: probe run in Chrome 158 in a hidden tab, a minimized window and a covered window (15 runs, 12 more by a reviewer): Maglev code in every run, also after 5.46 million calls over 19.9 s; the front tab reached TurboFan; both flags give TurboFan in a hidden tab; more scripts run in a visible window; mechanism read in V8 15.8 and Chromium main sources (renderer hidden sets the isolate priority; efficiency mode below user-blocking). In knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md sections 6.2 and 6.4 and skill rule JE-M13. Merged as PR 36. Left: T-60.

### T-54 V8 labs: run on a Node.js build with pointer compression (needs V's OK for one download)
- status: done
- next: With V's OK, download node-v24.22.3-linux-x64-pointer-compression.tar.xz (36.2 MB) and SHASUMS256.txt from https://unofficial-builds.nodejs.org/download/release/v24.22.3/, check the SHA-256, unpack it, and run it in the local amd64 Debian container without network; re-run the scripts whose result differed on Electron (lists in /tmp/perf-reviewer/v8-lab/matrix/*/RESULTS.md, or the docs' parts 'Other builds and versions'). It has the baseline's V8 13.6, so it separates pointer compression from the V8 version and the sandbox; then replace 'cause not isolated' in the six docs where a run settles it. On 2026-11-27 the download was refused by the permission system
- from: 2026-11-27
- closed: 2026-11-28 · 2026-11-27: with V's OK the unofficial build node-v24.22.3-linux-x64-pointer-compression was downloaded (SHA-256 checked), run in a network-less amd64 Debian container, and the labs of all six docs re-run on it beside the official 24.22.1 x64 build; each Electron-only difference now says whether pointer compression is the cause; then run in Chrome 158, Deno 2.9.8 and Electron 38.8.6 too. Merged as conanjs/agent-knowledge PR 34 (a493fb6). Left: timings on real x64 hardware (T-55).

### T-49 perf-reviewer calibration: repair two flawed traps and one sample, then re-run them
- status: done
- next: In ~/workspace/archkit/build/calibration/perf-reviewer/samples: G41-lexicon (src/tagWorker.ts:10 scans the whole lexicon per word: make that lookup cheap), G23-payment-capture (one serial consumer at 400 ms per record cannot keep up with 15 records per second: lower the rate or the work), B128-shard-router (the overflowing hash also sends every key to shard 0: remove that second problem). Drop the flaw and note fields from expected.json, run arms S and N on the three samples, update perf-reviewer-calibration.md 6.5
- from: 2026-11-26
- closed: 2026-11-27 · G41, G23 and B128 repaired; both arms re-run on them (results/2026-11-27-repaired, 0.35 USD); recorded in perf-reviewer-calibration.md 6.5, PR 30

### T-41 Review and commit the remaining uncommitted ai-agents and js-runtime KB work from 2026-11-23/24
- status: done
- next: Reviewed 2026-11-27 (not committed; changes kept staged on top of main b725e92, backup in ~/.agent-config-backups/20261127-t41-shared-checkout/). Fix first: eslint-custom-rules.md (status verified but Lookup notes and the Version limits table lack ✅ sources; oxlint/dependency-cruiser versions in applies-to only; versions now stale: typescript-eslint 8.74.0, oxlint 1.95.0); spec-driven deep dive (converge claim cites [^2], which lacks the phrase; CodeSpec row needs the model DeepSeek-V4-Pro; Context-files row numbers not on the abstract page; the 'licensed copy' clause; ✅ tags in the failure matrix); Spec Kit page title is 'How to adopt Spec Kit in an existing project' in both docs; prompt-engineering front matter last-verified/applies-to for the Gemini row. Then run review-knowledge-doc and commit from a worktree off origin/main
- from: 2026-11-25
- updated: 2026-11-27
- closed: 2026-11-27 · Reviewed twice and fixed 2026-11-27; PR #29 merged (13b8b10)

### T-52 Commit harness lab E34 (first real-repository run)
- status: done
- next: Run the review-knowledge-doc skill on knowledge/ai-agents/harness-lab/lab-notebook.md (E34, the Depth, Verification and applies-to lines) and harness-lab/index.md; diff against origin/main (the shared checkout is behind it); commit from a worktree off origin/main and open a PR once V agrees
- from: 2026-11-27
- closed: 2026-11-27 · PR #28 merged (b725e92)

### T-51 Commit harness deep dive §6.6 (improving agents across runs)
- status: done
- next: Run the review-knowledge-doc skill on knowledge/ai-agents/harness-engineering-deep-dive.md (§6.6, the Depth line, applies-to and the reference lines that now back §6.6); commit it from a worktree off origin/main and open a PR once V agrees
- from: 2026-11-26
- closed: 2026-11-27 · PR #28 merged (b725e92)

### T-48 Commit harness lab E30 and E31
- status: done
- next: Run the review-knowledge-doc skill on knowledge/ai-agents/harness-lab/lab-notebook.md (E30, E31 and E32, and the Depth and Verification lines) and harness-lab/index.md; commit only those paths from a worktree off origin/main and open a PR once V agrees
- from: 2026-11-26
- updated: 2026-11-26
- closed: 2026-11-26 · Committed E30–E33 as 8dafd3d on kb/harness-lab-e30-e33; PR #27 open, not merged

### T-47 perf-patterns skill: decide whether the 57 domain classes go into the agent, then calibrate them
- status: done
- next: V approved on 2026-11-26 (night): merge PRs; write the 57 reference files and index rows; research more topics (V8 internals, JavaScript and Node.js, ORM and migrations, API and RPC, containers); record them the same way; then ONE calibration run for all new classes. State and remaining steps are in the hand-over note 'perf-reviewer-handover.md', section 'Pipeline of 2026-11-26 night'
- from: 2026-11-26
- updated: 2026-11-26
- closed: 2026-11-26 · 57 + 39 classes added to the skill (135 rows, 127 new reference files), six more catalogs and three V8 deep dives merged (PR 25), calibration round 3 run and recorded (calibration doc 6.5, PR 26)

### T-45 Commit harness lab E24 and harness-engineering deep dive §6.4
- status: done
- next: Run the review-knowledge-doc skill on knowledge/ai-agents/harness-lab/lab-notebook.md (E24–E29, §4 four ways, lessons 11–12, the [^lab]/[^cc_settings] references), harness-lab/index.md and harness-engineering-deep-dive.md (§6.4, §6.5 and their reference lines); commit only those paths from a worktree off origin/main and open a PR once V agrees
- from: 2026-11-26
- updated: 2026-11-26
- closed: 2026-11-26 · PR #23 merged (2856529)

### T-46 performance/code-review: seven more problem-class docs (datastores, messaging and jobs, clients, runtimes, data pipelines, ML and LLM, network)
- status: done
- next: Seven writer agents are writing knowledge/performance/code-review/problem-classes-<domain>.md from /tmp/perf-reviewer/classes-brief.md; when they finish: add index rows, run one independent reviewer per doc with /tmp/perf-reviewer/classes-review-brief.md, run pnpm run verify-before-commit, commit on a branch in the worktree /tmp/perf-reviewer/ak, copy the ledgers /tmp/perf-reviewer/research/H*.md into ~/workspace/archkit/build/skills/perf-patterns/research-ledgers/
- from: 2026-11-26
- closed: 2026-11-26 · seven catalogs with 57 classes written, each reviewed by an independent agent; commit fc1c6b9 on branch kb/perf-reviewer-index-only-arm (not pushed)

### T-44 perf-patterns skill: review the 40 reference files against their sources, and keep them in step with the KB catalog
- status: dropped
- next: Have an independent agent re-open the Sources of each file in ~/workspace/archkit/build/skills/perf-patterns/references/ (34 were never compared with the reviewed catalog knowledge/performance/code-review/problem-classes.md) and fix every claim that says more than its page; then add a script that fails when a class id or a cited URL differs between SKILL.md, references/ and the catalog
- from: 2026-11-26
- closed: 2026-11-26
- why: V judged it not needed (2026-11-26). The index-only arm (T-43) showed the reference files change no verdict and no fix on 58 samples; review them only if they are kept for facts newer than the model or published as documentation. Class ids match in SKILL.md, references/ and the catalog (39, checked 2026-11-26).

### T-43 perf-reviewer: test an index-only arm
- status: done
- next: Add a third arm to archkit build/calibration/perf-reviewer/run.mjs: the agent reads SKILL.md (class ids and signals) but no reference file; run it on all 57 samples and compare label accuracy and cost with arms S and N in perf-reviewer-calibration.md
- from: 2026-11-25
- closed: 2026-11-26 · arm I run on 58 samples, results in perf-reviewer-calibration.md §6.4, commit 0841098 on branch kb/perf-reviewer-index-only-arm (not pushed)

### T-42 Review and commit the seven complexity docs in algorithms/fundamentals
- status: done
- next: Run the review-knowledge-doc skill on knowledge/algorithms/fundamentals/ (asymptotic-notation-and-cases, calculating-complexity-from-code, recurrences-and-the-master-theorem, space-complexity, growth-classes-and-feasible-input-sizes, measuring-complexity-empirically, intractable-problems-and-np-hardness), its index.md, the fundamentals row in algorithms/index.md and stage 1 of algorithms/learning-path.md; commit only those paths from a worktree off origin/main once V agrees
- from: 2026-11-25
- closed: 2026-11-26

### T-38 Review and commit the performance/code-review subtopic and IW-22
- status: done
- next: Run the review-knowledge-doc skill on knowledge/performance/code-review/ (index.md, problem-classes.md, perf-reviewer-calibration.md), the code-review row in performance/index.md, the performance row in knowledge/index.md and the IW-22 row in ai-agents/instruction-wording-findings.md; commit only those paths from a worktree off origin/main once V agrees
- from: 2026-11-25
- closed: 2026-11-26

### T-40 perf-reviewer: calibrate the 18 classes added on 2026-11-25
- status: done
- next: Write one known-bad and, where a trap exists, one known-good sample per new class (sequence-shift-in-loop … hot-path-constants) under archkit build/calibration/perf-reviewer/samples with expected.json entries; run S:2,N:1; record detection, false positives and cost in perf-reviewer-calibration.md, and remove or rewrite any reference file that causes false positives
- from: 2026-11-25
- closed: 2026-11-26

### T-39 perf-reviewer round 2: harder calibration samples
- status: done
- next: Add trap samples where the reference files hold facts a model may not know (Prisma findUnique batching in one tick, React Compiler on, PostgreSQL skip scan, nearly sorted Array.sort) and multi-problem flows across several files; rerun S:2,N:1 with archkit-build calibration/perf-reviewer/run.mjs and record whether the skill closes a gap in perf-reviewer-calibration.md
- from: 2026-11-25
- closed: 2026-11-26

### T-37 Review and commit the new ai-agents/harness-lab subtopic and its linked edits
- status: done
- next: Run the review-knowledge-doc skill on knowledge/ai-agents/harness-lab/ (index.md, lab-notebook.md), the ai-agents/index.md Subtopics row, the shortened §4.1 of efficient-coding-agents-deep-dive.md and the two new rows in claude-code-agents-and-skills.md; commit with T-18's files from a worktree off origin/main once V agrees
- from: 2026-11-25
- closed: 2026-11-25

### T-18 Review and commit the efficient-coding-agents deep dive and its 3 companion edits
- status: done
- next: Run the review-knowledge-doc skill on knowledge/ai-agents/efficient-coding-agents-deep-dive.md, the edited rows in context-engineering-deep-dive.md, harness-engineering-deep-dive.md, session-start-context-by-agent.md and ai-agents/index.md, then commit only those paths from a worktree off origin/main once V agrees
- from: 2026-11-24
- closed: 2026-11-25

### T-36 ML docs: give two Worked examples a single end-to-end run (KD-8)
- status: done
- next: In knowledge/machine-learning/recommender-systems/retrieval-and-ranking-pipelines.md and ml-systems/model-compression-and-quantization.md, keep one run in Worked example and move the second (feedback loop; pruning and distillation) into its own doc or section, then re-run the embedded scripts and the review skill; do it after PRs #14 and #16 merge
- from: 2026-11-25
- closed: 2026-11-25

### T-25 Sync the shared checkout's main with origin/main after the topic PRs merge
- status: done
- next: git fetch; for each untracked folder or modified file that origin/main now holds, compare it with origin/main (diff -r against git archive origin/main <path>); delete or restore the identical ones, keep and report any that differ; then git merge --ff-only origin/main
- waiting-on: V: merge the remaining topic PRs (go, python, bun, deno, machine-learning, plus the ai-agents and linux edits) and say so
- from: 2026-11-24
- closed: 2026-11-25
- note: State on 2026-11-24 after PR #9: local main at 87cbc42, origin/main at 42ce141. knowledge/dotnet/ and knowledge/rust/ are untracked but identical to origin/main; source-ranks.json is modified but identical; knowledge/index.md differs only by the rows of unmerged topics (go, python, bun, deno, machine-learning); knowledge/linux/lab-setup.md differs by 65 lines (another session's edits). Until then a pull stops with 'untracked working tree files would be overwritten' or 'local changes would be overwritten' and changes nothing. Do not edit knowledge/dotnet/ in this checkout before the sync: change it through a branch made from origin/main.

### T-26 Review and commit the 13 new deep-learning docs
- status: done
- next: Run the review-knowledge-doc skill on the 10 new docs in knowledge/machine-learning/deep-learning/ and the 3 in transformers/ (vision-transformers, mixture-of-experts, efficient-attention-and-state-space-models) plus the edited deep-learning, transformers, machine-learning and root indexes and learning-path.md; commit them with the machine-learning topic PR once V agrees
- from: 2026-11-25
- closed: 2026-11-25 · merged in conanjs/agent-knowledge#14 (5cd0372)

### T-17 Bun docs: run the remaining docs-only checks
- status: done
- next: In bunlab:1 (linux/lab-setup.md step 12), run what knowledge/bun/ still marks as docs only or not run: Bun.redis and S3Client against redis:7-alpine and a local S3 server, fetch protocol http2/http3, TCP drain/timeout/handshake and upgradeTLS, UDP multicast, --inspect-brk pause, x64 and musl compiled binaries under --platform linux/amd64, Bun.cron, Bun.WebView; ask V before any new download
- from: 2026-11-24
- closed: 2026-11-25 · every docs-only Bun check that can run on Linux, the Mac or other Bun images now has a lab result; what cannot run moved to T-27 to T-35

### T-10 Python lab: third-party installs blocked by the 3.15.2 bottle's pyexpat on macOS 26.1
- status: done
- next: Re-check 'python3.15 -I -c "import pyexpat"' after a new python@3.15 bottle or a macOS update; once it loads, measure pip install, console scripts and pip install -e in knowledge/python/modules-and-packaging/virtual-environments-and-packaging.md and update python-lab-setup.md Troubleshooting
- from: 2026-11-24
- closed: 2026-11-25

### T-9 Python lab: measure the free-threaded build
- status: done
- next: Get a python3.15t interpreter (Homebrew python-freethreading or the python.org installer, with V's OK to download), rerun the CPU-bound timing from knowledge/python/concurrency/threads-processes-and-the-gil.md, add the measured thread scaling there
- from: 2026-11-24
- closed: 2026-11-25

### T-16 Decide a source-ranks rule for github.com/dotnet/
- status: done
- next: Ask V whether to add an org rule github.com/dotnet/ → Rank 1 (like golang, rust-lang) to frameworks/knowledge/tools/classify-source/source-ranks.json; the dotnet docs rated it tier B Rank 1
- from: 2026-11-24
- closed: 2026-11-24

### T-15 Verify the docs-only parts of knowledge/dotnet/ in a lab
- status: done
- next: With V's approval for the downloads, run the test frameworks, BenchmarkDotNet, dotnet-counters, ReadyToRun (Crossgen2 pack) and the .NET 11 / C# 15 claims, then switch their ✅ from docs-only to [^lab] where they match
- from: 2026-11-24
- closed: 2026-11-24

### T-14 Review and commit the new knowledge/dotnet/ topic
- status: done
- next: Run the review-knowledge-doc skill over all 47 files in knowledge/dotnet/ plus the dotnet row in knowledge/index.md, then commit on a branch once V agrees
- from: 2026-11-24
- closed: 2026-11-24

### T-13 Run profile-guided optimization (PGO) in the Rust lab
- status: done
- next: With V's OK to download llvm-tools, add the component to rustlab:1, follow the rustc book PGO steps, and record the measured gain in rust/performance/zero-cost-abstractions-and-optimization.md
- from: 2026-11-24
- closed: 2026-11-24

### T-12 Cover Rust Book 21.1: a single-threaded TCP/HTTP server
- status: done
- next: Write a how-to under knowledge/rust/ for a std::net::TcpListener server that reads the request line and answers; run it in rustlab:1 and link it from rust/learning-path.md (ch 21 row)
- from: 2026-11-24
- closed: 2026-11-24

### T-11 Review and commit the Deno topic (knowledge/deno/, 30 docs)
- status: done
- next: Run review-knowledge-doc steps 2-3 (read every Deno doc in full) with fresh reviewers, fix findings, then commit on a branch after V's yes
- from: 2026-11-24
- closed: 2026-11-24

### T-8 Judge v10: search every cited page before an 'absent' finding
- status: done
- next: Add to the knowledge-judge body: before calling a name, number or version absent, search every page the claim cites and read past the first matching passage (notes E28); bundle with the next judge change and recalibrate once (about 0.55M tokens)
- from: 2026-11-23
- closed: 2026-11-23 · judge v10 (af565c2) merged in #6; the semantic-exception miss is kept in research/_notes/ai-limitations.md

### T-6 Move the SE-01 PostgreSQL MVCC and wraparound deep dive into knowledge/
- status: done
- next: V picks the folder (performance, or a new databases folder with its topic index); move the two ⚠️ points of §6.2 to a note, add the ACCESS EXCLUSIVE lock to misconception 8, re-check, review-knowledge-doc, commit
- from: 2026-11-23
- closed: 2026-11-23 · done in main via #3 (fec5c0e)

### T-5 Move the LS-03 JWT storage and revocation deep dive into knowledge/web-apis
- status: done
- next: Run review-knowledge-doc on research/_phase4/ls03-e2e/doc.md (status verified, PASS 4.75 on the baseline's method), place it in web-apis or a new security folder as V decides, commit with V's yes
- from: 2026-11-23
- closed: 2026-11-23 · done in main via #3 (fec5c0e)

### T-4 Move the SE-02 HTTP/2 vs HTTP/3 HOL deep dive into knowledge/web-apis
- status: done
- next: Run review-knowledge-doc on research/_phase4/se02-e2e/doc.md, add the transport-versions line to web-apis/index.md's scope, link the related docs the plan named, commit with V's yes
- from: 2026-11-23
- closed: 2026-11-23 · done in main via #3 (fec5c0e)

### T-2 Fix private-fields.md How it works item 5 (scope wider than MDN)
- status: done
- next: With V's yes: reword knowledge/js-runtime/private-fields.md line 39 to the MDN rule (an object that does not have the field; the class-declared wording is V8's error message, and a field can be stamped onto a plain object), re-check it, run review-knowledge-doc, commit
- from: 2026-11-22
- closed: 2026-11-23 · done in main via #3 (fec5c0e)

### T-1 Move the SE-04 EPOLLET deep dive into knowledge/linux/networking
- status: done
- next: After Phase 4: run review-knowledge-doc on research/_phase3/se04-e2e/doc.md, decide with V how it joins io-multiplexing-epoll-io-uring.md (merge or link, no duplicate), mark its §6.7 open conflicts ⚖️ open conflict, then commit
- from: 2026-11-22
- closed: 2026-11-23 · done in main via #3 (fec5c0e)

### T-7 Judge v9: reader-comment boundary and multi-section criteria, one recalibration
- status: done
- next: Teach the judge the READER COMMENTS line (Rank 6 below it) and one reading for criteria that name several sections (notes E8); recalibrate once (about 0.5M tokens); then promote percona.com/blog/ and lwn.net/Articles/ to rules
- from: 2026-11-23
- closed: 2026-11-23 · judge v9 (450720c) recalibrated; percona and lwn rules; merged in #4 (05466f5)
