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

### T-216 Decide source-ranks rules proposed by the SSE research runs
- status: open
- next: Review the proposed rules (redis.io/docs/ 1, fastapi.tiangolo.com/ 1, starlette.dev/ 1, github.com/nestjs/nest/ 1, github.com/sysid/sse-starlette/ 1, mercure.rocks/docs/ 1, developers.cloudflare.com/ 1, bun.com/ 1, evilmartians.com/chronicles/ 4) in research/web-apis/sse-*-2026-12-16/report.md and add the approved ones to source-ranks.json
- from: 2026-12-16

### T-217 Close SSE knowledge gaps left open on 2026-12-16
- status: open
- next: Research or lab: the HTTP/2 case of the 6-connection cap (needs a TLS lab), Cloudflare buffering and 125 s between bytes, Google Cloud LB idle timeout, ASP.NET Core keep-alive default, NATS JetStream replay, and the example server's 64 KiB slow-client branch (research/web-apis/sse-lab-2026-12-16/resumable-server.mjs)
- from: 2026-12-16

### T-218 Point nestjs/learning-path.md SSE row at the new SSE docs
- status: open
- next: In knowledge/nestjs/learning-path.md, link the Server-Sent Events row to web-apis/server-sent-events/sse-server-frameworks.md (outside the SSE session's folder, so left for a NestJS-owned change)
- from: 2026-12-16
