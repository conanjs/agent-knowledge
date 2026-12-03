---
schema: knowledge-doc/v1
type: how-to
topic: bun/system-apis
status: draft
applies-to: ["Bun 1.4.5", "Redis 7.2 or later (lab: Redis 8.12.0)", "S3-compatible stores such as MinIO (lab: client side only, no server)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [bun/system-apis/s3-and-redis-deep-dive.md]
tags: [bun, s3, s3client, presign, minio, redis, redisclient, pubsub, reconnect]
ranked-sources: true
---

# Connect Bun's S3 and Redis clients to real servers

## Summary
**TL;DR:** Give `S3Client` an explicit `endpoint` and `region` and its keys through `S3_*` variables, which win over `AWS_*` and are read once at start-up ✅[^s3] ✅[^lab]. Presigned URLs and `302` redirects are built locally, with no request ✅[^s3] ✅[^lab]. Give `RedisClient` a URL, let it connect on the first command, run pub/sub on a `duplicate()` connection, and subscribe again whenever that connection comes back: after a Redis restart in Bun 1.4.5 the subscriber reconnected with no subscription ✅[^redis] ✅[^lab].
**Use this when:** wiring `Bun.s3`/`S3Client` to MinIO or another S3-compatible (Amazon Simple Storage Service API) store, or `Bun.redis`/`RedisClient` to Redis or Valkey for caching and pub/sub, and checking that both survive misconfiguration and restarts.
**Not this doc:** every lab case and the restart sequence → `bun/system-apis/s3-and-redis-deep-dive.md`; one-line catalog rows (multipart, `list`, auto-pipelining, run against versitygw and Redis 7.4) → `bun/system-apis/builtin-utilities-reference.md`.

## Goal & prerequisites
**End state:** an app that reads, writes and links to objects in an S3-compatible bucket, and uses Redis for keys and pub/sub, with settings that fail loudly instead of silently.

**Analogy:** the S3 client writes cheques: it needs your signature, the bank's address and its branch code (region), and it never phones the bank to write one ✅[^s3]. The Redis client is a phone with redial: it redials after a drop and holds what you said meanwhile, but a second phone tuned to radio stations comes back tuned to none ✅[^redis] ✅[^lab].

**Needs:**
- Bun 1.4.5 (the lab used `oven/bun:1.4.5`) ✅[^lab].
- An S3-compatible endpoint, a bucket, an access key and secret. MinIO serves the S3 API on port 9000 ✅[^minio].
- Redis 7.2 or later ✅[^redis]; the lab used Redis 8.12.0, which spoke RESP3 (Redis Serialization Protocol version 3) ✅[^lab].

**Artifact** (lab ✅[^lab]):
```text
S3_ACCESS_KEY_ID=from-S3-var AWS_ACCESS_KEY_ID=from-AWS-var  → X-Amz-Credential=from-S3-var/…/auto/s3/aws4_request
redis.get("k") while Redis restarts                         → "v" after onconnect (#2)
```

## Steps
1. **Put the S3 keys in `S3_*` variables** (`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`), in the environment or `.env` before Bun starts. `S3_*` wins over `AWS_*`, and a later `process.env` change is ignored ✅[^s3] ✅[^lab].
2. **Create the client with the endpoint and the region the server expects:**
   ```ts
   import { S3Client } from "bun";
   const s3 = new S3Client({ endpoint: "http://minio:9000", region: "us-east-1", bucket: "uploads" }); // keys from S3_*
   ```
   Without `region`, a custom endpoint is signed for region `auto` ✅[^lab]; without an endpoint, Bun targets AWS (Amazon Web Services) in `us-east-1` ✅[^s3] ✅[^lab].
3. **Read and write through `S3File`:** `const f = s3.file("a/x.txt")` makes no request ✅[^s3] ✅[^lab]; then `await f.write("…")` or `await s3.write(key, data)`, `await f.text()`, `await f.exists()`, `await f.stat()` ✅[^s3]. Use `stat()` for the size; `f.size` is `NaN` ✅[^s3] ✅[^lab].
4. **Hand out links instead of proxying bytes:** `s3.presign(key)` gives a `GET` URL for 24 hours; `s3.presign(key, { method: "PUT", expiresIn: 600 })` lets a client upload ✅[^s3] ✅[^lab]. From `Bun.serve`, `return new Response(s3.file(key))` answers `302` to a presigned URL that, in 1.4.5, expires after 900 s ✅[^s3] ✅[^lab].
5. **List with a prefix and page with `startAfter`:** `await s3.list({ prefix: "a/", maxKeys: 500, startAfter: lastKey })`, repeating while `isTruncated` is `true` ✅[^s3].
6. **Create the Redis client:** `const redis = new RedisClient(process.env.REDIS_URL)`; with no URL it uses `REDIS_URL`, then `VALKEY_URL`, then `redis://localhost:6379` ✅[^redis]. It connects at the first command ✅[^redis] ✅[^lab].
7. **Use typed commands, and `send()` for the rest:** `set`, `get`, `expire`, `ttl`, `incr`, `del`, `exists` (a boolean), `hmset`, `hget`, `hmget`, `hincrby`; `send("SET", [k, v, "PX", "300"])` ✅[^redis] ✅[^lab].
8. **Run pub/sub on its own connection and re-subscribe on reconnect:**
   ```ts
   const sub = await redis.duplicate();
   const listen = () => sub.subscribe("news", (message, channel) => handle(channel, message));
   await listen();
   sub.onconnect = () => { listen().catch(console.error); };
   ```
   A subscribed connection refuses other commands ✅[^redis] ✅[^lab], and a restart left the subscriber connected but unsubscribed ✅[^lab]. Whether this `onconnect` re-subscribe restores delivery was not run (analysis, ours) ⚠️ unverified. Messages published while it was away are lost ✅[^pubsub].
9. **Choose the failure behaviour:** keep `autoReconnect` (default `true`) and the offline queue for caches; set `enableOfflineQueue: false` to fail fast instead of waiting; lower `connectionTimeout` (default 10000 ms) and `maxRetries` (default 20) where a request has a deadline ✅[^redis] ✅[^lab].

## Verify
| Check | Command | Expected (lab ✅[^lab]) |
|---|---|---|
| Credential source | `console.log(new URL(Bun.s3.presign("k")).searchParams.get("X-Amz-Credential"))` with both variable sets | Starts with the `S3_ACCESS_KEY_ID` value |
| Region | Same line with your client | `…/<your region>/s3/aws4_request`, not `…/auto/…` |
| Redirect | `fetch(serverUrl, { redirect: "manual" })` against step 4 | `302`, `Location` with `X-Amz-Expires=900` |
| Redis reachable | `await redis.send("PING", [])` | `"PONG"` |
| Protocol | `(await redis.send("HELLO", [])).proto` | `3` |
| Pub/sub | `await redis.publish("news", "x")` | `1` per subscribed connection |
| After a Redis restart | `await redis.send("PUBSUB", ["NUMSUB", "news"])` | Without step 8 it was `["news",0]`; with step 8 it should read `["news",1]` (not run) ⚠️ unverified |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `ERR_S3_MISSING_CREDENTIALS` | No keys in options or variables ✅[^s3] ✅[^lab] | Set `S3_*` before start-up |
| Requests signed with the wrong key | Leftover `S3_*` beside the intended `AWS_*` ✅[^s3] ✅[^lab] | Unset one family |
| Server refuses the signature's region | Custom endpoint, no `region` → `auto` ✅[^lab] | Pass `region` |
| `S3Error` `DNSResolveFailed`, "an unexpected error has occurred" | Endpoint host unreachable ✅[^lab] | Check the endpoint from the app's network |
| `TypeError` "method must be GET, PUT, DELETE or HEAD" | Unsupported presign method in 1.4.5 ✅[^lab] | Use one of those four |
| `ERR_REDIS_INVALID_STATE … subscriber mode` | A command on the subscribed connection ✅[^redis] ✅[^lab] | Use `duplicate()` for commands |
| Subscriber silent after a Redis restart | Subscription not restored ✅[^lab] | Re-subscribe in `sub.onconnect` (step 8) |
| `ERR_REDIS_CONNECTION_CLOSED` "Connection has failed" | `autoReconnect: false` after a drop ✅[^lab] | Call `connect()` |
| "Max reconnection attempts reached" | `maxRetries` used up ✅[^redis] ✅[^lab] | Raise `maxRetries` or fix the server |
| "Connection is closed and offline queue is disabled" | `enableOfflineQueue: false` while disconnected ✅[^redis] ✅[^lab] | Retry later or enable the queue |
| `ERR_REDIS_CONNECTION_TIMEOUT` | Server unreachable within `connectionTimeout` ✅[^redis] ✅[^lab] | Check address and firewall |
| `onclose` never runs during outages | It ran only at the final `close()` ✅[^lab] | Track `onconnect` and `connected` |

## Takeaways
- Always pass `region` with a custom S3 endpoint. [rule-candidate]
- Keep S3 credentials in one variable family (`S3_*` or `AWS_*`), set before Bun starts. [rule-candidate]
- Serve private objects with `new Response(s3file)` or `presign()` instead of streaming them through the app.
- Run Redis pub/sub on a `duplicate()` connection and subscribe again whenever it reconnects. [rule-candidate]
- Use Redis Streams, not pub/sub, when a missed message matters.

## Verification status
- Verified: 59 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/bun/s3-redis-2026-12-04/` ([README](../../../research/bun/s3-redis-2026-12-04/README.md)) — lab of 2026-12-04 on Windows 11 Pro 10.0.26300 x64 with Docker engine 29.9.2: Bun 1.4.5 (`oven/bun:1.4.5`) and Redis 8.12.0 (`redis:8`, `sha256:56a17377…`) on network `d2-net`; outputs `out-s3-offline.txt`, `out-s3-env.txt`, `out-redis.txt`, `out-redis-host.txt`, `out-redis-server.txt`. No S3 server ran: the MinIO image could not be pulled. [^lab]
- `bun/system-apis/s3-and-redis-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [S3](https://bun.com/docs/runtime/s3) — Bun documentation (Oven), living. Rank 1. Backs: Summary, Goal, Steps 1–5, Troubleshooting. [^s3]
- [Redis](https://bun.com/docs/runtime/redis) — Bun documentation (Oven), living. Rank 1. Backs: Summary, Goal, Steps 6–9, Troubleshooting. [^redis]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: Step 8 (at-most-once delivery). [^pubsub]
- [Deploy MinIO AIStor as a Container](https://docs.min.io/community/minio-object-store/operations/deployments/baremetal-deploy-minio-as-a-container.html) — MinIO, living. Rank 1. Backs: Goal (port 9000 is the S3 API). [^minio]

## Related
- `bun/system-apis/s3-and-redis-deep-dive.md` — every lab case, the restart sequence and the pitfalls table.
- `bun/system-apis/builtin-utilities-reference.md` — catalog rows for `S3Client` and `RedisClient`.
- `bun/http-and-networking/bun-serve.md` — the server that returns the `302`.
