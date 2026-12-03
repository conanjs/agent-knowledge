---
schema: deep-dive/v1
topic: bun/system-apis
status: draft
applies-to: ["Bun 1.4.5 (oven/bun:1.4.5, linux/amd64 under Docker Desktop on Windows 11)", "Redis 8.12.0 (redis:8)", "S3: no server ran (MinIO image unavailable); client-side behaviour only"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: bun/system-apis/s3-and-redis-clients.md, on: 2026-12-04 }
tags: [bun, s3, s3client, presign, minio, redis, redisclient, pubsub, reconnect, offline-queue, windows, docker]
ranked-sources: true
---

# Bun's S3 and Redis clients against real servers: deep dive

## Summary
**TL;DR:** Bun's `S3Client` builds every request, and every presigned URL, locally: `presign()` makes no network call, a custom `endpoint` without a `region` signs for region `auto`, and `new Response(s3file)` answers `302` with a URL valid for 900 s, not the 24-hour default of `presign()` ✅[^s3] ✅[^lab]. Credentials come from `S3_*` variables first, then `AWS_*`, read once at start-up ✅[^s3] ✅[^lab]. `RedisClient` connects lazily, queues commands while disconnected and reconnects on its own after a server restart ✅[^redis] ✅[^lab]. Against Redis 8.12.0, a `duplicate()` subscriber came back `connected` after a restart but with no subscription: `PUBSUB NUMSUB` showed 0 and later messages never arrived ✅[^lab].
**Use this when:** using `Bun.s3`/`S3Client` with MinIO or another S3-compatible (Amazon Simple Storage Service API) store, or `Bun.redis`/`RedisClient` for caching and pub/sub, and deciding what to do about credentials, regions, presigned links, reconnects and lost subscriptions.
**Depth:** S3: presign defaults, methods and expiry, region and endpoint choice, virtual-hosted style, credential precedence and run-time changes, lazy `file()`, `Response` and `Bun.serve` redirects, errors before a request and with no server. Redis: lazy connect, RESP3 (Redis Serialization Protocol version 3), strings, expiry, counters, hashes, type errors, pub/sub and subscriber mode, a server restart with an auto-reconnecting client, an offline-queued command, a subscriber and a client with `autoReconnect: false`, plus `maxRetries`, `enableOfflineQueue` and `connectionTimeout`. Not run: any S3 request to a server (the MinIO image could not be pulled), Valkey, TLS (Transport Layer Security), passwords, timing.

## 1. Mental model

**Analogy:** the S3 client is a **cheque book**: writing a cheque (a signed request or presigned URL) needs only your signature and the bank's address, never a call to the bank; a mistake in the address or branch code (endpoint, region) shows up only when someone cashes it. The Redis client is a **phone with redial and a voicemail queue**: if the line drops it redials, and what you say while it redials is held and sent when the call reconnects; but the radio stations you were tuned to (subscriptions) on a second phone are not retuned.

| Term | Plain meaning | Example |
|---|---|---|
| Presigned URL | A URL carrying a signature, so anyone holding it can make one request until it expires ✅[^s3] | `…?X-Amz-Expires=86400&X-Amz-Signature=…` |
| Credential scope | The `<key id>/<date>/<region>/s3/aws4_request` part of a signature; a wrong region makes the server refuse it (analysis, ours) ⚠️ unverified | `lab-key-id/20261203/auto/s3/aws4_request` ✅[^lab] |
| Offline queue | Commands accepted while disconnected and sent after reconnect ✅[^redis] | `get k` issued while Redis restarted → `"v"` ✅[^lab] |
| Subscriber mode | A connection that has subscribed accepts only subscription commands and `ping` ✅[^redis] ✅[^redis145] | `set` → `ERR_REDIS_INVALID_STATE` ✅[^lab] |
| At-most-once | A published message reaches each subscriber that is listening at that moment, once or never ✅[^pubsub] | `publish` returns the number of receivers ✅[^lab] |

**Artifact** (lab, Bun 1.4.5 ✅[^lab]):
```text
S3     presign("a/x.txt"), endpoint http://d2-minio:9000, no region → X-Amz-Expires=86400, credential …/auto/s3/aws4_request
S3     new Response(minio.file("a/x.txt"))                        → 302, Location presigned with X-Amz-Expires=900
Redis  get k while d2-redis restarted                               → "v" after c.onconnect (#2); c.onclose did not run
Redis  duplicate() subscriber after the restart                     → connected=true, PUBSUB NUMSUB news → 0
```

## 2. Concept architecture

```
 S3Client({ accessKeyId, secretAccessKey, bucket, endpoint?, region? })  ◄── S3_* then AWS_* (read at start-up)
   ├─ presign(key, { method, expiresIn })  → URL, signed locally (no request)
   ├─ file(key) → S3File (lazy Blob) ─ text()/bytes()/exists()/stat() → HTTP request → S3 server
   └─ new Response(s3file) → 302 Location: presigned URL (client fetches from the store directly)

 RedisClient(url, { autoReconnect, maxRetries, enableOfflineQueue, connectionTimeout, … })  ◄── REDIS_URL then VALKEY_URL
   ├─ first command → connect (RESP3) → onconnect
   ├─ connection lost → backoff 50 ms ×2 … ≤ 2 s, up to maxRetries; commands wait in the offline queue
   └─ duplicate() → second connection → subscribe(channel, listener) → subscriber mode
```
The S3 options, the `S3_*`/`AWS_*` order and the `302` come from the S3 page ✅[^s3]; the Redis defaults, backoff and subscriber rules from the Redis pages ✅[^redis] ✅[^redis145]. MinIO serves the S3 API on port 9000 ✅[^minio].

## 3. How it works

### 3.1 S3: signing, regions and credentials
1. **Presign is local.** `presign()` is synchronous and sends nothing; the default is a `GET` URL valid for 24 hours, and `expiresIn` is in seconds ✅[^s3]. The lab URL carried `X-Amz-Expires=86400`, `X-Amz-SignedHeaders=host` and was built for host `d2-minio`, which did not exist ✅[^lab]. A `PUT` URL with `expiresIn: 60` had `X-Amz-Expires=60` and a different signature; the method is not written in the URL, only signed ✅[^lab].
2. **Region.** With no endpoint Bun targets AWS (Amazon Web Services) and defaults the region to `us-east-1` ✅[^s3]: host `s3.us-east-1.amazonaws.com`, path-style `/b1/a/x.txt` ✅[^lab]. With `virtualHostedStyle: true` and `eu-west-1` the bucket moved into the host: `b1.s3.eu-west-1.amazonaws.com`, path `/a/x.txt` ✅[^lab]. With a custom `endpoint` and no `region`, the signature's region was `auto`; with `region: "us-east-1"` it was `us-east-1` ✅[^lab]. A server that expects `us-east-1` refuses `auto` (versitygw did, `bun/system-apis/builtin-utilities-reference.md`); MinIO's answer was not tested ⚠️ unverified.
3. **Credentials from the environment.** `S3_*` variables win over `AWS_*`, and Bun reads them at start-up, not from `process.env` ✅[^s3]. With both `S3_ACCESS_KEY_ID` and `AWS_ACCESS_KEY_ID` set, the credential was the `S3_` value; with only `AWS_*` set, the `AWS_` value; `S3_REGION` won over `AWS_REGION`; setting `process.env.S3_ACCESS_KEY_ID` at run time changed nothing ✅[^lab].
4. **Lazy files.** `client.file(key)` returns an `S3File`, a `Blob`, without a request; its `size` is `NaN`, so use `stat()` ✅[^s3]. In the lab it reported `name=a/x.txt`, `size=NaN`, `instanceof Blob` true ✅[^lab].
5. **Redirects.** `new Response(s3file)` answers `302` to a presigned URL so the bytes do not pass through the server ✅[^s3]. Both `new Response(s3file)` and a `Bun.serve` handler returning it gave `302`; the `Location` URL had `X-Amz-Expires=900` (15 minutes) ✅[^lab].
6. **Errors before a request.** No credentials → `ERR_S3_MISSING_CREDENTIALS`; key `""` → `ERR_S3_INVALID_PATH` ✅[^s3] ✅[^lab]. `method: "FOO"` raised `TypeError` `ERR_INVALID_ARG_TYPE` "method must be GET, PUT, DELETE or HEAD when using s3 protocol", not `ERR_S3_INVALID_METHOD`, and the message leaves out `POST`, which the docs list ✅[^s3] ✅[^lab].
7. **No server.** `text()` and `exists()` against the missing host both rejected with `S3Error` `code=DNSResolveFailed`, message "an unexpected error has occurred" ✅[^lab].

### 3.2 Redis: connection, commands and types
1. **Lazy connect.** No connection opens before the first command ✅[^redis]: `connected` was `false`, then `onconnect` ran with the first `set` ✅[^lab]. Redis 8.12.0 answered `HELLO` with `proto=3` ✅[^lab].
2. **Strings and expiry.** `set` → `"OK"`, `get` of a missing key → `null` ✅[^lab]. `expire` sets seconds and `ttl` returns the seconds left ✅[^redis]: `expire t 100` → `1`, `ttl` → `100`, `-1` for a key with no expiry and `-2` for a missing key ✅[^lab]. `SET … PX 300` through `send()` expired as expected ✅[^lab]. `exists` returns a boolean ✅[^redis] ✅[^lab].
3. **Hashes.** `hmset` takes a flat field/value array; `hget` of a missing field → `null`; `hmget` → an array with `null` holes; `hincrby` → the new number; `HGETALL` through `send()` → an object ✅[^redis] ✅[^lab].
4. **Server errors.** `incr` on a hash → `RedisError` `ERR_REDIS_SERVER_ERROR` with the server's `WRONGTYPE …` text ✅[^redis] ✅[^lab].

### 3.3 Redis: pub/sub
1. A subscribed client accepts only subscription commands, `pubsub` and `ping`; `duplicate()` gives a second connection for the rest ✅[^redis] ✅[^redis145]. RESP3 itself would allow any command while subscribed ✅[^pubsub]; Bun refused `set` with `ERR_REDIS_INVALID_STATE` "RedisClient.prototype.set cannot be called while in subscriber mode.", and `ping` → `"PONG"` ✅[^lab].
2. `publish` returned `1` with one listener and `0` for a channel nobody followed; the listener got `(message, channel)` ✅[^redis] ✅[^lab].
3. Delivery is at-most-once: a subscriber that is disconnected loses the message for good ✅[^pubsub].

### 3.4 Redis: a server restart mid-session (R5)
Actors: client `c` (defaults), its `duplicate()` subscriber `sub`, client `noAuto` (`autoReconnect: false`), and the Redis server, restarted with `docker restart` ✅[^lab].
1. The server saves an RDB (Redis Database file) snapshot on shutdown and loads it on start (`out-redis-server.txt`: "3 keys saved", "keys loaded: 3"), so keys survived ✅[^lab].
2. `noAuto.onclose` ran with `ERR_REDIS_CONNECTION_CLOSED`; `c.connected` was `false` ✅[^lab].
3. `c.get("k")` issued while the server was down waited in the offline queue and returned `"v"` after `c.onconnect` ran a second time ✅[^redis] ✅[^lab]. `c.onclose` did not run for this drop; it ran only at the final `close()` ✅[^lab]. The docs say `onclose` is called when the connection closes ✅[^redis]; it seems to mean the final close (analysis, ours) ⚠️ unverified.
4. `sub.connected` was `true`, yet `publish` returned `0`, `PUBSUB NUMSUB news` → `["news",0]` 1.5 s later, and no later message arrived: the subscription was not restored ✅[^lab].
5. `noAuto.get` failed with `ERR_REDIS_CONNECTION_CLOSED` "Connection has failed"; after `noAuto.connect()` it returned `"v"` ✅[^lab].

### 3.5 Redis: failure options
- Reconnect backoff starts at 50 ms, doubles, is capped at 2000 ms and stops after `maxRetries` (default 20) ✅[^redis] ✅[^redis145]. With `maxRetries: 2` against a closed port, `get` rejected with `ERR_REDIS_CONNECTION_CLOSED` "Max reconnection attempts reached" ✅[^lab].
- `enableOfflineQueue: false` rejects commands at once while disconnected ✅[^redis]: "Connection is closed and offline queue is disabled" ✅[^lab].
- `connectionTimeout` (default 10000 ms) ✅[^redis]: `1000` to an unroutable address → `ERR_REDIS_CONNECTION_TIMEOUT` "Connection timeout reached after 1000ms" ✅[^lab].
- `idleTimeout` closes without reconnecting, even with `autoReconnect` ✅[^redis145] (not run here).

## 4. Worked examples

### 4.1 Serving a private download (lab `out-s3-offline.txt`, O1 and O6 ✅[^lab])
| Step | Code | Result |
|---|---|---|
| 1 | `new S3Client({ accessKeyId, secretAccessKey, bucket: "b1", endpoint: "http://d2-minio:9000" })` | No request |
| 2 | `Bun.serve({ fetch: () => new Response(client.file("a/x.txt")) })` | — |
| 3 | `fetch(server, { redirect: "manual" })` | `302`, `Location: http://d2-minio:9000/b1/a/x.txt?…X-Amz-Credential=lab-key-id/20261203/auto/…&X-Amz-Expires=900…` |
The browser would then download from the store for 15 minutes with that link; the signature's region is `auto` because no `region` was set.

### 4.2 A cache plus invalidation channel across a Redis restart (lab `out-redis.txt`, R4 and R5 ✅[^lab])
| Step | Event | Result |
|---|---|---|
| 1 | `sub = await c.duplicate(); sub.subscribe("news", …)`; `c.publish("news", "hello")` | `1` receiver; `sub` got `news:hello` |
| 2 | Server restarts | `noAuto.onclose`; `c.connected=false` |
| 3 | `await c.get("k")` | `"v"` after `c.onconnect (#2)` |
| 4 | `c.publish("news", "after-restart")`, then `"later"` 1.5 s on | `0` receivers both times; `NUMSUB news` 0 |
A cache client recovers on its own; an invalidation subscriber silently stops hearing. Re-subscribing when the subscriber connects again, and reloading state missed while down, closes the gap (analysis, ours) ⚠️ unverified.

## 5. Reference & invariants

| Fact | Value | Source |
|---|---|---|
| `presign()` default | `GET`, 86400 s, no request | ✅[^s3] ✅[^lab] |
| `new Response(s3file)` | `302`, presigned for 900 s | ✅[^s3] ✅[^lab] |
| Region, no endpoint | `us-east-1`, host `s3.us-east-1.amazonaws.com` | ✅[^s3] ✅[^lab] |
| Region, custom endpoint, none given | `auto` in the signature | ✅[^lab] |
| Credential order | `S3_*`, then `AWS_*`; read at start-up | ✅[^s3] ✅[^lab] |
| `S3File.size` | `NaN`; use `stat()` | ✅[^s3] ✅[^lab] |
| Redis URL | `REDIS_URL`, `VALKEY_URL`, else `redis://localhost:6379` | ✅[^redis] |
| Redis defaults | `connectionTimeout` 10000, `idleTimeout` 0, `autoReconnect` true, `maxRetries` 20, offline queue on, auto-pipelining on | ✅[^redis] ✅[^redis145] |
| Backoff | 50 ms, doubling, ≤ 2000 ms | ✅[^redis] ✅[^redis145] |
| After a server restart | Commands resume; `onconnect` again; `onclose` not called; subscriptions of a `duplicate()` subscriber gone | ✅[^lab] |
| Pub/sub delivery | At-most-once | ✅[^pubsub] |

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall or belief | What is true |
|---|---|
| "`presign()` checks the key exists" | It sends nothing; a URL for a missing host was built ✅[^s3] ✅[^lab] |
| Custom endpoint without `region` | Signs for `auto`; set the region your server expects ✅[^lab] |
| Changing `process.env.S3_*` at run time | Ignored by `Bun.s3` ✅[^s3] ✅[^lab] |
| `AWS_*` left over beside `S3_*` | `S3_*` wins ✅[^s3] ✅[^lab] |
| `new Response(s3file)` links last 24 hours | They lasted 900 s in 1.4.5 ✅[^lab] |
| `method: "POST"` presign | Docs list it ✅[^s3]; 1.4.5's error text lists only `GET`, `PUT`, `DELETE`, `HEAD` ✅[^lab]; not tried with `POST` ⚠️ unverified |
| No S3 server reachable | `S3Error` `DNSResolveFailed`, generic message ✅[^lab] |
| `onclose` tells me about every drop | Not for an auto-reconnected drop ✅[^lab]; watch `onconnect` instead |
| Subscriber survives a restart | Connected again, subscribed to nothing ✅[^lab] |
| Pub/sub as a queue | At-most-once; use Redis Streams for durable delivery ✅[^pubsub] |
| `autoReconnect: false` recovers by itself | Needs `connect()` ✅[^lab] |
| `idleTimeout` reconnects | It does not, even with `autoReconnect` ✅[^redis145] |

## References
- `research/bun/s3-redis-2026-12-04/` ([README](../../../research/bun/s3-redis-2026-12-04/README.md)) — lab of 2026-12-04 on Windows 11 Pro 10.0.26300 x64 with Docker engine 29.9.2: Bun 1.4.5 (`oven/bun:1.4.5`, `sha256:3aa040e5…`) and Redis 8.12.0 (`redis:8`, `sha256:56a17377…`) on network `d2-net`; scripts `s3-offline.ts`, `redis.ts`, `run.sh`; outputs `out-versions.txt`, `out-smoke.txt`, `out-s3-offline.txt`, `out-s3-env.txt`, `out-redis.txt`, `out-redis-host.txt`, `out-redis-server.txt`. No S3 server ran: the MinIO image could not be pulled. [^lab]
- [S3](https://bun.com/docs/runtime/s3) — Bun documentation (Oven), living. Rank 1. Backs: Summary, §1, §2, §3.1, §5, §6. [^s3]
- [Redis](https://bun.com/docs/runtime/redis) — Bun documentation (Oven), living. Rank 1. Backs: §1, §2, §3.2–§3.5, §5. [^redis]
- [Redis (docs at bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/redis.mdx) — Bun documentation in the Bun repository (Oven), 2026. Rank 1. Backs: §1, §2, §3.3, §3.5, §5, §6. [^redis145]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: §1, §3.3, §5, §6. [^pubsub]
- [Deploy MinIO AIStor as a Container](https://docs.min.io/community/minio-object-store/operations/deployments/baremetal-deploy-minio-as-a-container.html) — MinIO, living. Rank 1. Backs: §2 (port 9000 is the S3 API). [^minio]

## Related
- `bun/system-apis/s3-and-redis-clients.md` — the how-to distilled from this deep dive.
- `bun/system-apis/builtin-utilities-reference.md` — the S3 and Redis catalog rows, run on Linux arm64 against versitygw and Redis 7.4.
- `bun/system-apis/file-io.md` — `Bun.file` and `Bun.write`, which `S3File` mirrors.
- `bun/http-and-networking/bun-serve.md` — returning responses from `Bun.serve`.
