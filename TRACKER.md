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

### T-65 java: cover the lookup-only Java branches with labs
- status: open
- next: HttpClient timeouts, System.Logger/JUL and modules/jlink are lab-backed since 2026-12-04 (research/java/lookup-branches-2026-12-04/). Left: reflection limits and the G1 vs ZGC pause comparison, still lookup-only in knowledge/java/decision-map.md
- from: 2026-12-01
- updated: 2026-12-04
- note: 2026-12-04: 3 of 5 branches done

### T-71 NestJS docs: data integrations and caching
- status: open
- priority: normal
- next: Cover the TypeORM module in depth, Prisma, Drizzle, MikroORM, Mongoose, Sequelize side by side, and @nestjs/cache-manager
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-97 Decide on the scope additions the 2026-12-01 doc review did not apply
- status: open
- next: Read the 'Not applied' lists in research/_audit/copilot-docs-review-2026-12-01/fixes/*.md (e.g. PostgreSQL 18 WITHOUT OVERLAPS, NOT NULL NOT VALID, failover slots and incremental backup, pg_upgrade statistics step, transaction_timeout not covering prepared transactions, virtual-thread pinning flags); ask V which to add, then add them with sources or a lab run and run the review-knowledge-doc skill
- from: 2026-12-01

### T-140 Bun KB: S3 and Redis clients against real servers doc
- status: open
- priority: high
- next: Redis part and offline S3 checks done 2026-12-04 (research/bun/s3-redis-2026-12-04/). Left: run the S3 cases (put, get, list and paging, multipart, presigned PUT) against a real S3-compatible server; minio/minio is gone from Docker Hub (404), so V picks another server image first
- from: 2026-12-02
- updated: 2026-12-04
- note: 2026-12-04: S3 server cases not run

### T-184 EF Core on PostgreSQL: recheck the concurrent Migrate() race after an upstream fix
- status: waiting
- priority: low
- next: When npgsql/efcore.pg#4163 or dotnet/efcore#39868 merges, or 11.0.1 ships, rerun research/dotnet/efcore-lab/postgres/npgsql11/run.sh with the fixed version (3 lock-race runs) and update the #4162 rows in knowledge/ef-core/applying-migrations.md; kill-lock.sh, startup-migrate and the idempotent-script checks were not rerun on 11.0.0
- waiting-on: npgsql/efcore.pg#4163, dotnet/efcore#39868 or Npgsql EF 11.0.1
- from: 2026-12-03

### T-74 NestJS docs: security, reliability and observability
- status: open
- priority: low
- next: Cover authentication and authorization, helmet, CORS, CSRF, rate limiting, encryption; resilience, durable workflows, health checks (Terminus v12), @nestjs/observe and OpenTelemetry
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- updated: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-75 NestJS docs: testing, API styles, AI/MCP and tooling
- status: open
- priority: low
- next: Cover unit and e2e testing (Jest on Node 24.9+, Vitest), OpenAPI, GraphQL, WebSockets, the AI and MCP modules, the CLI and monorepos, devtools, deployment and serverless, and coming from other frameworks
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- updated: 2026-12-04
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage
