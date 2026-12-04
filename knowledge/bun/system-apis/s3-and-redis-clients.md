---
schema: knowledge-doc/v1
type: how-to
topic: bun/system-apis
status: draft
applies-to: ["Bun 1.4.5", "Redis 7.2 or later (lab: Redis 8.12.0)", "S3-compatible stores (lab: client side with no server, then SeaweedFS 4.56; MinIO not run)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [bun/system-apis/s3-and-redis-deep-dive.md]
tags: [bun, s3, s3client, presign, minio, seaweedfs, multipart, redis, redisclient, pubsub, reconnect]
ranked-sources: true
---

# Connect Bun's S3 and Redis clients to real servers

## Summary
**TL;DR:** Give `S3Client` an explicit `endpoint` and `region` and its keys through `S3_*` variables, which win over `AWS_*` and are read once at start-up ✅[^s3] ✅[^lab]. Presigned URLs and `302` redirects are built locally, with no request ✅[^s3] ✅[^lab]. In Bun 1.4.5, upload big data through `writer()`, which split 12 MiB into 5 MiB parts, while `write()` sent the same in-memory buffer as one `PUT`; and do not trust `exists()`, `stat()` or `size()` error codes, which came back as `UnknownError` for bad keys ✅[^lab-s3] (srv:94, srv:140–149). Give `RedisClient` a URL, let it connect on the first command, run pub/sub on a `duplicate()` connection, and subscribe again whenever that connection comes back: after a Redis restart in Bun 1.4.5 the subscriber reconnected with no subscription ✅[^redis] ✅[^lab]. Call `unsubscribe()` before subscribing again: a second `subscribe()` alone ran the handler twice for each of the two messages published after a restart ✅[^lab-t200] (t200-redis:33–37).
**Use this when:** wiring `Bun.s3`/`S3Client` to MinIO or another S3-compatible (Amazon Simple Storage Service API) store, or `Bun.redis`/`RedisClient` to Redis or Valkey for caching and pub/sub, and checking that both survive misconfiguration and restarts.
**Not this doc:** every lab case and the restart sequence → `bun/system-apis/s3-and-redis-deep-dive.md`; one-line catalog rows (multipart, `list`, auto-pipelining, run against versitygw and Redis 7.4) → `bun/system-apis/builtin-utilities-reference.md`.

## Goal & prerequisites
**End state:** an app that reads, writes and links to objects in an S3-compatible bucket, and uses Redis for keys and pub/sub, with settings that fail loudly instead of silently.

**Analogy:** the S3 client writes cheques: it needs your signature, the bank's address and its branch code (region), and it never phones the bank to write one ✅[^s3]. The Redis client is a phone with redial: it redials after a drop and holds what you said meanwhile, but a second phone tuned to radio stations comes back tuned to none ✅[^redis] ✅[^lab].

**Needs:**
- Bun 1.4.5 (the lab used `oven/bun:1.4.5`) ✅[^lab].
- An S3-compatible endpoint, a bucket (3 to 63 characters ✅[^aws-bucket]), an access key and secret. MinIO's container guide maps port 9000 and points the `mc` S3 client at `http://localhost:9000`, with the console on 9001 ✅[^minio] (Corrected on 2026-12-04: this read "MinIO serves the S3 API on port 9000"; the page shows it only through those examples, without naming the port); SeaweedFS's `weed mini` on port 8333 ✅[^sw-mini], which the second lab used (SeaweedFS 4.56) ✅[^lab-s3].
- Redis 7.2 or later ✅[^redis]; the lab used Redis 8.12.0, which spoke RESP3 (Redis Serialization Protocol version 3) ✅[^lab].

**Artifact** (lab ✅[^lab]; the third line against SeaweedFS 4.56 ✅[^lab-s3] (srv:48, srv:50)):
```text
S3_ACCESS_KEY_ID=from-S3-var AWS_ACCESS_KEY_ID=from-AWS-var  → X-Amz-Credential=from-S3-var/…/auto/s3/aws4_request
redis.get("k") while Redis restarts                         → "v" after onconnect (#2)
write(key, 12 MiB) → ETag "d0d5…";  writer() of 12 MiB    → ETag "45be…-3" (3 parts)
```

## Steps
1. **Put the S3 keys in `S3_*` variables** (`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`), in the environment or `.env` before Bun starts. `S3_*` wins over `AWS_*`, and a later `process.env` change is ignored ✅[^s3] ✅[^lab].
2. **Create the client with the endpoint and the region the server expects:**
   ```ts
   import { S3Client } from "bun";
   const s3 = new S3Client({ endpoint: "http://minio:9000", region: "us-east-1", bucket: "uploads" }); // keys from S3_*
   ```
   Without `region`, a custom endpoint is signed for region `auto` ✅[^lab]; without an endpoint, Bun targets AWS (Amazon Web Services) in `us-east-1` ✅[^s3] ✅[^lab].
3. **Read and write through `S3File`:** `const f = s3.file("a/x.txt")` makes no request ✅[^s3] ✅[^lab]; then `await f.write("…")` or `await s3.write(key, data)`, `await f.text()`, `await f.exists()`, `await f.stat()` ✅[^s3] ✅[^lab-s3] (srv:4–9, srv:20–24). Use `stat()` for the size; `f.size` is `NaN` ✅[^s3] ✅[^lab] ✅[^lab-s3] (srv:21). Pass `type` when the extension does not say it: with no `type` Bun sent `application/octet-stream` for binary data ✅[^lab-s3] (srv:137–143). Read a range with `f.slice(start, end)`, which sends `Range: bytes=start-(end-1)`; a negative start failed with `InvalidRange` on SeaweedFS ✅[^s3-145] ✅[^lab-s3] (srv:10–13, srv:117–123).
   **Large uploads:** use `const w = f.writer({ partSize: 5 * 1024 * 1024, queueSize: 2 })`, `w.write(chunk)` per chunk, then `await w.end()`. `partSize` runs from 5 MiB to 5120 MiB (default 5 MiB) and `queueSize` defaults to 5 ✅[^bun-types]; in the lab `writer()` sent a multipart upload of 5, 5 and 2 MiB parts, while `s3.write(key, data)` sent the same 12 MiB, held in memory as a `Uint8Array` or `Blob`, as one `PUT` ✅[^lab-s3] (srv:140–149). An earlier run of Bun 1.4.5 (Linux arm64, versitygw, 2026-11-24) found that `write()` of 12 MiB from a `Bun.file` or a `ReadableStream` did go up in 3 parts, and a `Response` in one request (`bun/system-apis/builtin-utilities-reference.md`); added on 2026-12-04, so the one-`PUT` rule covers in-memory data only.
4. **Hand out links instead of proxying bytes:** `s3.presign(key)` gives a `GET` URL for 24 hours; `s3.presign(key, { method: "PUT", expiresIn: 600 })` lets a client upload ✅[^s3] ✅[^lab]. From `Bun.serve`, `return new Response(s3.file(key))` answers `302` to a presigned URL that, in 1.4.5, expires after 900 s ✅[^s3] ✅[^lab]; a `fetch` that follows it gets the object ✅[^lab-s3] (srv:58–59). The uploader sends `curl -X PUT --data-binary @file "$URL"`; the URL works only for the signed method and until it expires (`403` `SignatureDoesNotMatch` for a `GET`, `403` "Request has expired" after `expiresIn`) ✅[^lab-s3] (curl:7–20).
5. **List with a prefix and page with `startAfter`:** `await s3.list({ prefix: "a/", maxKeys: 500, startAfter: lastKey })`, repeating while `isTruncated` is `true` ✅[^s3]. `continuationToken: page.nextContinuationToken` works too ✅[^bun-types]; both returned every key once over 3 pages on SeaweedFS ✅[^lab-s3] (srv:32–39). Pass the token back unchanged: AWS says it is not a real key ✅[^aws-list], though SeaweedFS returned the last key ✅[^lab-s3] (srv:32).
6. **Create the Redis client:** `const redis = new RedisClient(process.env.REDIS_URL)`; with no URL it uses `REDIS_URL`, then `VALKEY_URL`, then `redis://localhost:6379` ✅[^redis]. It connects at the first command ✅[^redis] ✅[^lab].
7. **Use typed commands, and `send()` for the rest:** `set`, `get`, `expire`, `ttl`, `incr`, `del`, `exists` (a boolean), `hmset`, `hget`, `hmget`, `hincrby`; `send("SET", [k, v, "PX", "300"])` ✅[^redis] ✅[^lab].
8. **Run pub/sub on its own connection and re-subscribe on reconnect:**
   ```ts
   const sub = await redis.duplicate();
   const listen = () => sub.subscribe("news", (message, channel) => handle(channel, message));
   await listen();
   sub.onconnect = () => { sub.unsubscribe("news").then(listen).catch(console.error); };
   ```
   A subscribed connection refuses other commands ✅[^redis] ✅[^lab], and a restart left the subscriber connected but unsubscribed ✅[^lab]. Re-subscribing in `onconnect` restored delivery after a `docker restart` of Redis 8.12.0: `PUBSUB NUMSUB news` read 1 and `publish` reached the subscriber ✅[^lab-t200] (t200-redis:33–37, t200-host:3–9). With `listen()` alone in `onconnect`, the handler ran twice for each of the two messages published after the restart while `publish` counted one receiver; with `unsubscribe()` first, as above, it ran once per message ✅[^lab-t200] (t200-redis:34–37, t200-redis:41–44). Corrected on 2026-12-04: the `onconnect` line read `sub.onconnect = () => { listen().catch(console.error); };`, and this paragraph said "Whether this `onconnect` re-subscribe restores delivery was not run (analysis, ours)", marked unverified. Messages published while it was away are lost ✅[^pubsub].
9. **Choose the failure behaviour:** keep `autoReconnect` (default `true`) and the offline queue for caches; set `enableOfflineQueue: false` to fail fast instead of waiting; lower `connectionTimeout` (default 10000 ms) and `maxRetries` (default 20) where a request has a deadline ✅[^redis] ✅[^lab].

## Verify
| Check | Command | Expected (lab ✅[^lab]) |
|---|---|---|
| Credential source | `console.log(new URL(Bun.s3.presign("k")).searchParams.get("X-Amz-Credential"))` with both variable sets | Starts with the `S3_ACCESS_KEY_ID` value |
| Region | Same line with your client | `…/<your region>/s3/aws4_request`, not `…/auto/…` |
| Redirect | `fetch(serverUrl, { redirect: "manual" })` against step 4 | `302`, `Location` with `X-Amz-Expires=900` |
| Round trip (SeaweedFS ✅[^lab-s3] (srv:4, srv:7)) | `await s3.write("t/hello.txt", "Hello SeaweedFS"); await s3.file("t/hello.txt").text()` | `15`, then `"Hello SeaweedFS"` |
| Multipart happened (SeaweedFS ✅[^lab-s3] (srv:48)) | `(await s3.stat(key)).etag` after a 12 MiB `writer()` upload | Ends in `-3` on SeaweedFS (3 parts); a `write()` upload has no suffix |
| Paging (SeaweedFS ✅[^lab-s3] (srv:35, srv:39)) | Loop `list({ prefix, maxKeys: 3, continuationToken })` while `isTruncated` | Every key once |
| Redis reachable | `await redis.send("PING", [])` | `"PONG"` |
| Protocol | `(await redis.send("HELLO", [])).proto` | `3` |
| Pub/sub | `await redis.publish("news", "x")` | `1` per subscribed connection |
| After a Redis restart | `await redis.send("PUBSUB", ["NUMSUB", "news"])` | Without step 8 it was `["news",0]`; with step 8, `["news",1]` ✅[^lab-t200] (t200-redis:33, t200-host:3–9). Also count handler calls per `publish`: one with step 8 as written, two with the old `listen()`-only line ✅[^lab-t200] (t200-redis:34–37). Corrected on 2026-12-04: the step-8 part read "it should read `["news",1]` (not run)", marked unverified |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `ERR_S3_MISSING_CREDENTIALS` | No keys in options or variables ✅[^s3] ✅[^lab] | Set `S3_*` before start-up |
| Requests signed with the wrong key | Leftover `S3_*` beside the intended `AWS_*` ✅[^s3] ✅[^lab] | Unset one family |
| Server refuses the signature's region | Custom endpoint, no `region` → `auto` ✅[^lab]; SeaweedFS 4.56 accepted any region ✅[^lab-s3] (srv:75–78), versitygw refused `auto` (`bun/system-apis/builtin-utilities-reference.md`) | Pass `region` |
| `S3Error` `UnknownError` "an unexpected error has occurred" from `exists()`, `stat()` or `size()` | Those calls send `HEAD`, whose error response has no body to read a code from ✅[^aws-head] ✅[^lab-s3] (srv:94–102) | Retry the call with `text()` or `list()` to see the code (`SignatureDoesNotMatch`, `InvalidAccessKeyId`, …) |
| `SignatureDoesNotMatch` | Wrong secret, or a presigned URL used with another method ✅[^lab-s3] (srv:92, curl:13–16) | Fix the secret; presign for the method you call |
| `InvalidAccessKeyId` | The store does not know the key id ✅[^lab-s3] (srv:99) | Check the key id for this store |
| `AccessDenied` "Request has expired" | Presigned URL past `expiresIn` ✅[^lab-s3] (curl:17–20) | Presign again, or a longer `expiresIn` |
| `AccessDenied` "Access Denied." | The identity may read but not write or delete ✅[^lab-s3] (srv:104–105) | Grant write rights |
| `NoSuchKey` / `NoSuchBucket` | Missing object or bucket; `exists()` returns `false` instead ✅[^lab-s3] (srv:85–90, srv:106–108) | Check the key, or call `exists()` first |
| `InvalidBucketName` | Name shorter than 3 characters (`b1`) ✅[^aws-bucket] ✅[^lab-s3] (b1:4–5) | Use 3–63 characters |
| `InvalidRange` from `slice()` | Negative start: Bun cannot count from the end ✅[^lab-s3] (srv:13, srv:123) | `stat()` first, then positive offsets: `slice(size - 4)` returned the last 4 bytes ✅[^lab-t200] (t200-b2:6–8) |
| `RangeError` `ERR_OUT_OF_RANGE` "partSize" | `partSize` below 5 MiB or above 5120 MiB ✅[^bun-types] ✅[^lab-s3] (srv:52) | Stay in range |
| `S3Error` `TLSHandshakeFailed` | Endpoint written without `http://` ✅[^lab-s3] (srv:80) | Write the scheme |
| `fetch("s3://…")` resolves with status `404` | `fetch` does not reject on a missing key ✅[^lab-s3] (srv:69) | Check `response.ok` |
| `S3Error` `DNSResolveFailed`, "an unexpected error has occurred" | Endpoint host unreachable ✅[^lab] | Check the endpoint from the app's network |
| `TypeError` "method must be GET, PUT, DELETE or HEAD" | Unsupported presign method in 1.4.5 ✅[^lab] | Use one of those four |
| `ERR_REDIS_INVALID_STATE … subscriber mode` | A command on the subscribed connection ✅[^redis] ✅[^lab] | Use `duplicate()` for commands |
| Subscriber silent after a Redis restart | Subscription not restored ✅[^lab] | Re-subscribe in `sub.onconnect` (step 8) |
| Each message handled twice after a Redis restart | `onconnect` called `subscribe()` again without `unsubscribe()` first; the server had one subscriber ✅[^lab-t200] (t200-redis:33–36, t200-host:3–9) | `unsubscribe()` the channel, then subscribe (step 8) |
| `ERR_REDIS_CONNECTION_CLOSED` "Connection has failed" | `autoReconnect: false` after a drop ✅[^lab] | Call `connect()` |
| "Max reconnection attempts reached" | `maxRetries` used up ✅[^redis] ✅[^lab] | Raise `maxRetries` or fix the server |
| "Connection is closed and offline queue is disabled" | `enableOfflineQueue: false` while disconnected ✅[^redis] ✅[^lab] | Retry later or enable the queue |
| `ERR_REDIS_CONNECTION_TIMEOUT` | Server unreachable within `connectionTimeout` ✅[^redis] ✅[^lab] | Check address and firewall |
| `onclose` never runs during outages (a client with `autoReconnect` on, the default) | It ran only at the final `close()`; a client with `autoReconnect: false` did get `onclose` when Redis restarted ✅[^lab] | Track `onconnect` and `connected` |

## Takeaways
- Always pass `region` with a custom S3 endpoint. [rule-candidate]
- Keep S3 credentials in one variable family (`S3_*` or `AWS_*`), set before Bun starts. [rule-candidate]
- Serve private objects with `new Response(s3file)` or `presign()` instead of streaming them through the app.
- Upload large data with `writer()`; in Bun 1.4.5 `write()` of an in-memory buffer (`Uint8Array`, `Blob`) sent one `PUT` at 12 MiB, while a `Bun.file` or `ReadableStream` source went up in parts (Step 3). Corrected on 2026-12-04: this read "`write()` sends one `PUT` whatever the size"; an earlier Bun 1.4.5 run (2026-11-24) sent a 12 MiB `Bun.file` or `ReadableStream` source in 3 parts, so the one-`PUT` rule holds for in-memory data only (Step 3; reason added on 2026-12-04).
- Treat an `UnknownError` from `exists()`, `stat()` or `size()` as an access or connection failure, not as a missing object. [rule-candidate]
- Run Redis pub/sub on a `duplicate()` connection and, whenever it reconnects, unsubscribe and subscribe again (Step 8). [rule-candidate] Corrected on 2026-12-04: this read "…and subscribe again whenever it reconnects"; a second `subscribe()` alone doubled both deliveries after a restart in the Bun 1.4.5 lab.
- Use Redis Streams, not pub/sub, when a missed message matters.

## Verification status
- Verified: 102 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/bun/s3-redis-2026-12-04/` ([README](../../../research/bun/s3-redis-2026-12-04/README.md)) — lab of 2026-12-04 on Windows 11 Pro 10.0.26300 x64 with Docker engine 29.9.2: Bun 1.4.5 (`oven/bun:1.4.5`) and Redis 8.12.0 (`redis:8`, `sha256:56a17377…`) on network `d2-net`; outputs `out-s3-offline.txt`, `out-s3-env.txt`, `out-redis.txt`, `out-redis-host.txt`, `out-redis-server.txt`. No S3 server ran in that run: the MinIO image could not be pulled. [^lab]
- `research/bun/s3-redis-2026-12-04/s3-server/` ([README](../../../research/bun/s3-redis-2026-12-04/README.md#seaweedfs-run-s3-server-2026-12-04)) — lab of 2026-12-04, same machine: Bun 1.4.5 against SeaweedFS 4.56 (`chrislusf/seaweedfs:4.56`, `sha256:01e431db…`, `weed mini`); `srv:N` is line N of `out-s3-server.txt`, `curl:N` of `out-s3-presign-curl.txt`, `b1:N` of `out-attempt1-bucket-b1.txt`. [^lab-s3]
- `research/bun/s3-redis-2026-12-04/t200-rerun/` ([README](../../../research/bun/s3-redis-2026-12-04/t200-rerun/README.md)) — T-200 re-run of 2026-12-04, same machine and image digests: Bun 1.4.5 against Redis 8.12.0 and SeaweedFS 4.56 on network `t200-l12-net`; `t200-redis:N` is line N of `out/b1-redis.txt`, `t200-host:N` of `out/b1-host.txt`, `t200-b2:N` of `out/b2-s3.txt`. [^lab-t200]
- `bun/system-apis/s3-and-redis-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [S3](https://bun.com/docs/runtime/s3) — Bun documentation (Oven), living. Rank 1. Backs: Summary, Goal, Steps 1–5, Troubleshooting. [^s3]
- [Redis](https://bun.com/docs/runtime/redis) — Bun documentation (Oven), living. Rank 1. Backs: Summary, Goal, Steps 6–9, Troubleshooting. [^redis]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: Step 8 (at-most-once delivery). [^pubsub]
- [Deploy MinIO AIStor as a Container](https://docs.min.io/community/minio-object-store/operations/deployments/baremetal-deploy-minio-as-a-container.html) — MinIO, living. Rank 1. Backs: Goal (port 9000 is the S3 API). [^minio]
- [S3 (docs at bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/s3.mdx) — Bun documentation in the Bun repository (Oven), 2026, read 2026-12-04. Rank 1. Backs: Step 3 (`slice` sends `Range`). [^s3-145]
- [S3 type definitions (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-types/s3.d.ts) — Bun repository (Oven), 2026, read 2026-12-04. Rank 1. Backs: Steps 3 and 5 (`partSize`, `queueSize`, `continuationToken`), Troubleshooting. [^bun-types]
- [Quick Start with weed mini](https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini) — SeaweedFS wiki, living, read 2026-12-04. Rank 1. Backs: Goal (port 8333). [^sw-mini]
- [ListObjectsV2](https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListObjectsV2.html) — Amazon S3 API Reference (AWS), living, read 2026-12-04. Rank 1. Backs: Step 5 (the token is not a real key). [^aws-list]
- [HeadObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_HeadObject.html) — Amazon S3 API Reference (AWS), living, read 2026-12-04. Rank 1. Backs: Troubleshooting (`HEAD` errors have no body). [^aws-head]
- [General purpose bucket naming rules](https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucketnamingrules.html) — Amazon S3 User Guide (AWS), living, read 2026-12-04. Rank 1. Backs: Goal, Troubleshooting (3–63 characters). [^aws-bucket]

## Related
- `bun/system-apis/s3-and-redis-deep-dive.md` — every lab case, the restart sequence and the pitfalls table.
- `bun/system-apis/builtin-utilities-reference.md` — catalog rows for `S3Client` and `RedisClient`.
- `bun/http-and-networking/bun-serve.md` — the server that returns the `302`.
