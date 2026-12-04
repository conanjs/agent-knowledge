# T-203 re-run of the OpenAPI lab: when ApiExplorer is filled, 2026-12-04

**What and why.** T-203 (background: `research/_audit/t202-markers-2026-12-04/README.md`, "R list"). The claim at
`knowledge/dotnet/app-model/openapi-deep-dive.md:100` (main at 7d42aa0) reads: "The `MapOpenApi` endpoint and
build-time generation both run after the app is built, so this matters only for code that reads ApiExplorer itself
(analysis, ours) ⚠️ unverified".

**Run-time estimate** (written before the run): path check a few seconds; smoke (build) about 1 minute; run time about
1 minute; build time about 2 minutes.
