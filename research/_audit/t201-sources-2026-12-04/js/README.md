# T-201 source reads: Bun and NestJS (JS group), 2026-12-04

**What:** the four "B list" claims of the T-200 plan (`research/_audit/t200-plan-2026-12-04/README.md` §4) that belong to Bun and NestJS, settled by reading source code and official docs, not by a lab run.

**Who and where:** a Claude Code subagent (Opus 5.5) on Windows 11 Pro 10.0.26300, worktree `kb/t201-js`, 2026-12-04.

**How:**
- Bun source: oven-sh/bun at tag `bun-v1.4.5` (commit `a7733435cf40429e3b35c36072769df2052b80f1`, the commit `bun --version` reports as `1.4.5+a7733435c`). Files were read raw from `raw.githubusercontent.com/oven-sh/bun/<commit>/<path>`; the tag was resolved with `gh api repos/oven-sh/bun/git/refs/tags/bun-v1.4.5`.
- NestJS docs: nestjs/docs.nestjs.com at commit `6c3251a` (2026-12-02), the commit the deep dive's other references use. None of the three pages read changed after it.
- Kafka docs: apache/kafka at tag `4.4.0` (`docs/design/design.md`, `docs/getting-started/introduction.md`, and `GROUP_ID_DOC` in `clients/.../CommonClientConfigs.java`), because kafka.apache.org renders with JavaScript and gave no text to `curl`.
- AWS and RabbitMQ docs: the live pages, fetched with `curl` on 2026-12-04 (HTTP 200), converted to text with `h2t.py` (in this folder: tags stripped, one block per line). The line numbers in the excerpt files are those of that conversion. Only short excerpts of these copyrighted pages are kept.
- Every excerpt file gives the URL, the version or tag, the date read, the line numbers and the exact lines.

**Doc lines:** the plan's line numbers are from `main` at 3db1bd7; the claims were re-found by text after the L12 re-run had moved the Bun doc (`:149` is now §4.3, after the table).

## Results

| Claim (doc, section) | Before | Source | Result |
|---|---|---|---|
| `bun/system-apis/s3-and-redis-deep-dive.md` §3.4 item 3 (plan `:85`) | "The docs say `onclose` is called when the connection closes; it seems to mean the final close (analysis, ours) ⚠️ unverified" | `bun-redis-onclose.txt`: `valkey.rs:623–626`, `:667–720`, `:1501–1510`; `js_valkey.rs:1397–1408`, `:1445–1452` | ✅ `onclose` runs only when no reconnect follows (`close()`, a failure the client detects, `autoReconnect: false`, `maxRetries` used up); a drop followed by a reconnect only arms the reconnect timer |
| same doc, §3.6 item 11 (plan `:108`) | "which suggests Bun assumed HTTPS (analysis, ours) ⚠️ unverified" | `bun-s3-endpoint-scheme.txt`: `url/lib.rs:379–406`, `:836–856`; `credentials_jsc.rs:96–109`; `s3_signing/credentials.rs:373–374` | ✅ an endpoint with no `scheme://` is parsed as `https://`; plain HTTP only for scheme `http` |
| same doc, §4.3 after the table (plan `:149`) | "The uploader, not the URL, chose the content type; signing more than `host` would be needed to pin it (analysis, ours) ⚠️ unverified" | `bun-s3-presign-signed-headers.txt`: Bun `s3_signing/credentials.rs:464–469`, `:607`, `:636`; AWS IAM "Create a signed AWS API request" lines 163–166, 196–199, 207–211, 221–224; AWS S3 "Uploading objects with presigned URLs" lines 93, 107–108, 117 | ✅ SigV4 covers the headers in `SignedHeaders` (`host`, `x-amz-*` required, `content-type` optional); AWS has the uploader repeat the content type the URL was made with; Bun 1.4.5 signs presigned URLs for `host` only. New ⚠️: what AWS S3 itself does with an unsigned `Content-Type` was not tested, and the IAM page is inconsistent on it |
| `nestjs/microservices/microservices-deep-dive.md` §6 "Replicas and events" (plan `:92`) | "the same holds for other brokers by their own consumer-group rules ⚠️ unverified (analysis, ours; only NATS was run)" | `nestjs-broker-consumer-groups.txt`: NestJS `kafka.md:402`, `:410–416`; `rabbitmq.md:20–28`, `:56–57`; `redis.md:3`, option table; Kafka `design.md:157`, `introduction.md:83`, `CommonClientConfigs.java:193`; RabbitMQ Consumers line 346, Work Queues tutorial lines 139–141 | ✅ with Nest's defaults, Kafka (one consumer group, one consumer per partition) and RabbitMQ (one queue, round-robin) give each event to one replica; Redis Pub/Sub gives it to every subscriber, with no group option. MQTT not checked |

## Files

| File | Content |
|---|---|
| `bun-redis-onclose.txt` | Bun 1.4.5 Redis client: `on_close`, `fail_with_js_value`, `disconnect`, the reconnect and close callbacks; the type definitions and docs at the tag |
| `bun-s3-endpoint-scheme.txt` | Bun 1.4.5 S3 `endpoint` option, `URL::parse_s3_endpoint`, `URL::parse_protocol`, the request protocol |
| `bun-s3-presign-signed-headers.txt` | Bun 1.4.5 presign signing (`host` only); AWS SigV4 canonical and signed headers; AWS presigned upload guide |
| `nestjs-broker-consumer-groups.txt` | NestJS Kafka, RabbitMQ and Redis pages at `6c3251a`; Kafka 4.4.0 design and introduction docs and the `group.id` description; RabbitMQ 4.4 Consumers page and Work Queues tutorial |
| `h2t.py` | The HTML-to-text conversion used for the AWS and RabbitMQ line numbers |
