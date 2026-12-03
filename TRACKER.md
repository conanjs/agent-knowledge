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

### T-69 NestJS docs: remaining fundamentals and pipeline pages
- status: open
- priority: normal
- next: Cover dynamic modules, async providers, module reference and lazy loading, discovery, execution context, controllers and routing (v12 route conflicts), custom decorators, interceptors in depth and serialization
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-70 NestJS docs: application techniques
- status: open
- priority: normal
- next: Cover configuration (@nestjs/config 12 Standard Schema), logging (v12 structured params), events and CQRS, queues (@nestjs/bullmq), HTTP client, file upload and storage, mail and i18n
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-71 NestJS docs: data integrations and caching
- status: open
- priority: normal
- next: Cover the TypeORM module in depth, Prisma, Drizzle, MikroORM, Mongoose, Sequelize side by side, and @nestjs/cache-manager
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-72 NestJS docs: microservices and gRPC
- status: open
- priority: normal
- next: Cover transports, ClientProxy, hybrid apps, gRPC (v12 GrpcExceptionFilter), message brokers (NATS v3, Kafka regex) and the microservice pipeline with pre-request hooks
- from: 2026-12-01 · 2026-12-01 NestJS knowledge session (branch kb/nestjs)
- note: Write verified knowledge-doc/v1 docs under knowledge/nestjs/ with lab probes, following the brief in the session that wrote nestjs/ (lab-setup.md lists the stack), then update nestjs/learning-path.md coverage

### T-97 Decide on the scope additions the 2026-12-01 doc review did not apply
- status: open
- next: Read the 'Not applied' lists in research/_audit/copilot-docs-review-2026-12-01/fixes/*.md (e.g. PostgreSQL 18 WITHOUT OVERLAPS, NOT NULL NOT VALID, failover slots and incremental backup, pg_upgrade statistics step, transaction_timeout not covering prepared transactions, virtual-thread pinning flags); ask V which to add, then add them with sources or a lab run and run the review-knowledge-doc skill
- from: 2026-12-01

### T-134 gRPC KB: deadlines, cancellation, retries and status codes doc
- status: open
- priority: high
- next: Write knowledge/grpc/reliability/deadlines-cancellation-retries.md (concept). Gap: gRPC sets no deadline by default, and the server application must stop its own work when a call is cancelled. Deadline propagation, retry and hedging policies in service config, and the choice between status codes such as DEADLINE_EXCEEDED, CANCELLED and UNAVAILABLE decide whether a microservice chain fails fast or piles up. Apart from keepalive, the gRPC folder has no doc and no tracker item on this. Next: Read grpc.io guides Deadlines, Cancellation, Retry, Request Hedging, Service Config, Status Codes and Wait-for-Ready. Lab: a three-hop chain in Docker, written in grpc-go (current 1.7x) and Python grpcio. Set a 2 s client deadline, add a slow downstream hop, and show the remaining-time propagation in the grpc-timeout header, that the server sees CANCELLED, and a retryPolicy on UNAVAILABLE with tc netem injecting packet loss. Record the versions and the date. Sources opened in the 2026-12-02 topic survey: https://grpc.io/docs/guides/, https://grpc.io/docs/guides/deadlines/
- from: 2026-12-02

### T-135 gRPC KB: load balancing and name resolution on Kubernetes
- status: open
- priority: high
- next: Write knowledge/grpc/operations/load-balancing-on-kubernetes.md (how-to). Gap: services-and-kube-proxy.md shows that a long-lived HTTP/2 connection sticks to one pod, but no doc gives the fix: a headless Service with the dns resolver and the round_robin policy, server MAX_CONNECTION_AGE, Gateway GRPCRoute or a proxy, and health checking. This is a common production problem. Next: Read the grpc.io guides Custom Name Resolution, Custom Load Balancing Policies, Health Checking and Keepalive (the MAX_CONNECTION_AGE part), plus the Kubernetes Service and DNS pages. Lab: in k3s v1.33.5 (kubernetes/lab-setup.md), deploy 3 replicas of a grpc-go echo server. Count requests per pod for a ClusterIP Service with pick_first, then for a headless Service with dns:/// and round_robin, then with MAX_CONNECTION_AGE=30s after scaling from 3 to 5 pods. Sources opened in the 2026-12-02 topic survey: https://grpc.io/docs/guides/, https://kubernetes.io/docs/concepts/
- from: 2026-12-02

### T-136 Kubernetes KB: custom resources, operators and admission webhooks doc
- status: open
- priority: normal
- next: Write knowledge/kubernetes/architecture/custom-resources-operators-and-webhooks.md (concept). Gap: The learning path lists this under 'not yet covered' and no tracker item plans it. Practitioners install operators and webhooks every day (cert-manager, the Prometheus operator), and a broken webhook can block every API write in the cluster. Next: Read the kubernetes.io pages Operator pattern, Custom Resources, Extend the API with CustomResourceDefinitions, Dynamic Admission Control and Admission Webhook Good Practices. Lab: in k3s v1.33.5, apply a CRD with OpenAPI validation and a status subresource and show that an invalid object is rejected. Run a small Kopf or kubebuilder controller that reconciles it, and register a ValidatingAdmissionPolicy (CEL) and a webhook with failurePolicy Fail, then stop the webhook pod to show that writes are blocked. Sources opened in the 2026-12-02 topic survey: https://kubernetes.io/docs/concepts/extend-kubernetes/operator/, https://kubernetes.io/docs/concepts/
- from: 2026-12-02

### T-137 Kubernetes KB: ConfigMaps, ResourceQuota, LimitRange and PID limits doc
- status: open
- priority: normal
- next: Write knowledge/kubernetes/configuration/configmaps-quotas-and-limitranges.md (reference). Gap: This is listed as a gap in the learning path, with no doc and no tracker item. The Configuration and Policies sections cover how a ConfigMap update reaches a pod (a mounted volume refreshes, an env var does not), how LimitRange defaults change QoS classes, how a quota rejects pods, and how PID limits stop fork bombs. Next: Read the kubernetes.io Configuration section (ConfigMaps) and the Policies section (Limit Ranges, Resource Quotas, Process ID Limits And Reservations). Lab: in k3s v1.33.5, update a ConfigMap and time the refresh of the mounted file against the env var. Show a LimitRange default being injected and changing the pod's QoS class, a ResourceQuota rejecting a pod, and a podPidsLimit on the kubelet stopping a fork bomb (read pids.max in the pod's cgroup). Sources opened in the 2026-12-02 topic survey: https://kubernetes.io/docs/concepts/
- from: 2026-12-02

### T-140 Bun KB: S3 and Redis clients against real servers doc
- status: open
- priority: high
- next: Write knowledge/bun/system-apis/s3-and-redis-clients.md (how-to). Gap: S3 and Redis appear only as one row each in builtin-utilities-reference.md, and those rows were tested without a server. Still unverified: lazy S3File reads and writes, list pagination, multipart and streaming writers, presigned-URL redirects from Response, s3:// in fetch, S3_* versus AWS_* credential precedence, and Redis commands, pub/sub and reconnect behaviour against a live Valkey. Teams use these clients for production storage and caching. Next: Read bun.com/docs/runtime/s3 and bun.com/docs/runtime/redis. In oven/bun:1.4.5, with V's OK to pull minio/minio and valkey/valkey containers on a docker network, run: write and read an S3File; list with prefix and pagination; a multipart writer with a small partSize on a 50 MB stream; a presigned PUT used from curl; returning an S3File from Bun.serve (expect a 302 to the presigned URL); S3_* overriding AWS_*; the missing-region trap with a custom endpoint. For Redis: get, set and expire, hash commands, pub/sub, a server restart mid-session showing reconnect timing, and the maxRetries and connectionTimeout effects. Measure against node with @aws-sdk/client-s3 and ioredis only if useful. Sources opened in the 2026-12-02 topic survey: https://bun.com/docs/runtime/s3, https://bun.com/docs
- from: 2026-12-02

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

### T-93 dotnet KB: gRPC and SignalR doc
- status: open
- priority: low
- next: Write app-model docs for gRPC services and clients and for SignalR hubs, each run in the .NET 10 lab
- from: 2026-12-01 · 2026-12-01 · learning-path not-yet-covered
- updated: 2026-12-04
