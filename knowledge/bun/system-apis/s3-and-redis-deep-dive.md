---
schema: deep-dive/v1
topic: bun/system-apis
status: draft
applies-to: ["Bun 1.4.5 (oven/bun:1.4.5, linux/amd64 under Docker Desktop on Windows 11)", "Redis 8.12.0 (redis:8)", "S3: client side with no server, then against the S3 gateway of SeaweedFS 4.56 (chrislusf/seaweedfs:4.56, weed mini); MinIO not run"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: bun/system-apis/s3-and-redis-clients.md, on: 2026-12-04 }
tags: [bun, s3, s3client, presign, minio, seaweedfs, multipart, redis, redisclient, pubsub, reconnect, offline-queue, windows, docker]
ranked-sources: true
---

# Bun's S3 and Redis clients against real servers: deep dive

## Summary
**TL;DR:** Bun's `S3Client` builds every request, and every presigned URL, locally: `presign()` makes no network call, a custom `endpoint` without a `region` signs for region `auto`, and `new Response(s3file)` answers `302` with a URL valid for 900 s, not the 24-hour default of `presign()` ✅[^s3] ✅[^lab]. Credentials come from `S3_*` variables first, then `AWS_*`, read once at start-up ✅[^s3] ✅[^lab]. `RedisClient` connects lazily, queues commands while disconnected and reconnects on its own after a server restart ✅[^redis] ✅[^lab]. Against Redis 8.12.0, a `duplicate()` subscriber came back `connected` after a restart but with no subscription: `PUBSUB NUMSUB` showed 0 and later messages never arrived ✅[^lab]. Re-subscribing in the subscriber's `onconnect` restored delivery, but a second `subscribe()` alone ran the handler twice for each of the two messages published after the restart; `unsubscribe()` first gave one delivery each ✅[^lab-t200] (t200-redis:33–37). Against the S3 gateway of SeaweedFS 4.56, reads, writes, `list` paging, presigned `PUT`/`GET`, the `302` and `s3://` URLs all worked; `write()` of a 12 MiB buffer went up as one `PUT` while `writer()` split it into 5 MiB parts, and `exists()`, `stat()` and `size()` turned authentication failures into a code-less `UnknownError` ✅[^lab-s3] (srv:50, srv:140–149, srv:94–97).
**Use this when:** using `Bun.s3`/`S3Client` with MinIO or another S3-compatible (Amazon Simple Storage Service API) store, or `Bun.redis`/`RedisClient` for caching and pub/sub, and deciding what to do about credentials, regions, presigned links, reconnects and lost subscriptions.
**Depth:** S3: presign defaults, methods and expiry, region and endpoint choice, virtual-hosted style, credential precedence and run-time changes, lazy `file()`, `Response` and `Bun.serve` redirects, errors before a request and with no server. Redis: lazy connect, RESP3 (Redis Serialization Protocol version 3), strings, expiry, counters, hashes, type errors, pub/sub and subscriber mode, a server restart with an auto-reconnecting client, an offline-queued command, a subscriber and a client with `autoReconnect: false`, plus `maxRetries`, `enableOfflineQueue` and `connectionTimeout`. S3 against a server (SeaweedFS 4.56, §3.6): writes and reads, `slice` ranges, `exists`/`size`/`stat`/`delete`, `list` with prefix, delimiter and both paging styles, multipart uploads and their limits, presigned `PUT` from `curl`, `GET`, `HEAD`, `DELETE` and expired URLs, the `302` followed by `fetch`, `s3://` in `fetch` and `Bun.file`, regions and endpoints, and the errors for missing keys and buckets, bad keys and a read-only identity; plus the raw requests Bun sends, seen by a capture server. Not run: MinIO, AWS S3 itself, Valkey, TLS (Transport Layer Security), passwords, timing. Updated on 2026-12-04: before the SeaweedFS run this line read "Not run: any S3 request to a server (the MinIO image could not be pulled), Valkey, TLS (Transport Layer Security), passwords, timing."

## 1. Mental model

**Analogy:** the S3 client is a **cheque book**: writing a cheque (a signed request or presigned URL) needs only your signature and the bank's address, never a call to the bank; a mistake in the address or branch code (endpoint, region) shows up only when someone cashes it. The Redis client is a **phone with redial and a voicemail queue**: if the line drops it redials, and what you say while it redials is held and sent when the call reconnects; but the radio stations you were tuned to (subscriptions) on a second phone are not retuned.

| Term | Plain meaning | Example |
|---|---|---|
| Presigned URL | A URL carrying a signature, so anyone holding it can make one request until it expires ✅[^s3] | `…?X-Amz-Expires=86400&X-Amz-Signature=…` |
| Credential scope | The `<key id>/<date>/<region>/s3/aws4_request` part of a signature; a wrong region can make the server refuse it: versitygw refused `auto` (`bun/system-apis/builtin-utilities-reference.md`), while SeaweedFS 4.56 accepted any region ✅[^lab-s3] (srv:75–78). Corrected on 2026-12-04: this cell read "a wrong region makes the server refuse it (analysis, ours)", marked unverified, which §3.1 item 2 narrows | `lab-key-id/20261203/auto/s3/aws4_request` ✅[^lab] |
| Offline queue | Commands accepted while disconnected and sent after reconnect ✅[^redis] | `get k` issued while Redis restarted → `"v"` ✅[^lab] |
| Subscriber mode | A connection that has subscribed accepts only subscription commands and `ping` ✅[^redis] ✅[^redis145] | `set` → `ERR_REDIS_INVALID_STATE` ✅[^lab] |
| At-most-once | A published message reaches each subscriber that is listening at that moment, once or never ✅[^pubsub] | `publish` returns the number of receivers ✅[^lab] |

**Artifact** (lab, Bun 1.4.5 ✅[^lab]; the last two S3 lines against SeaweedFS 4.56 ✅[^lab-s3] (srv:48, srv:94, srv:140–149)):
```text
S3     presign("a/x.txt"), endpoint http://d2-minio:9000, no region → X-Amz-Expires=86400, credential …/auto/s3/aws4_request
S3     new Response(minio.file("a/x.txt"))                        → 302, Location presigned with X-Amz-Expires=900
Redis  get k while d2-redis restarted                               → "v" after c.onconnect (#2); c.onclose did not run
Redis  duplicate() subscriber after the restart                     → connected=true, PUBSUB NUMSUB news → 0
S3     write(key, 12 MiB) → one PUT;  file(key).writer() → POST ?uploads, parts 5+5+2 MiB → ETag "…-3"
S3     wrong secret: text() → SignatureDoesNotMatch;  exists() → UnknownError "an unexpected error has occurred"
```

## 2. Concept architecture

```
 S3Client({ accessKeyId, secretAccessKey, bucket, endpoint?, region? })  ◄── S3_* then AWS_* (read at start-up)
   ├─ presign(key, { method, expiresIn })  → URL, signed locally (no request)
   ├─ file(key) → S3File (lazy Blob) ─ text()/bytes()/exists()/stat() → HTTP request → S3 server
   ├─ write(key, in-memory data) → one PUT;  file(key).writer({ partSize, queueSize }) → multipart once a part is full
   └─ new Response(s3file) → 302 Location: presigned URL (client fetches from the store directly)

 RedisClient(url, { autoReconnect, maxRetries, enableOfflineQueue, connectionTimeout, … })  ◄── REDIS_URL then VALKEY_URL
   ├─ first command → connect (RESP3) → onconnect
   ├─ connection lost → backoff 50 ms ×2 … ≤ 2 s, up to maxRetries; commands wait in the offline queue
   └─ duplicate() → second connection → subscribe(channel, listener) → subscriber mode
```
The S3 options, the `S3_*`/`AWS_*` order and the `302` come from the S3 page ✅[^s3]; the Redis defaults, backoff and subscriber rules from the Redis pages ✅[^redis] ✅[^redis145]. MinIO's container guide maps port 9000 and points the `mc` S3 client at it, with the console on 9001 ✅[^minio] (Corrected on 2026-12-04: this read "MinIO serves the S3 API on port 9000"; the page shows it only through those examples). The `write`/`writer()` split is what Bun sent in the lab ✅[^lab-s3] (srv:140–151) and what its source describes: data smaller than `partSize` goes as one request ✅[^bun-src].

## 3. How it works

### 3.1 S3: signing, regions and credentials
1. **Presign is local.** `presign()` is synchronous and sends nothing; the default is a `GET` URL valid for 24 hours, and `expiresIn` is in seconds ✅[^s3]. The lab URL carried `X-Amz-Expires=86400`, `X-Amz-SignedHeaders=host` and was built for host `d2-minio`, which did not exist ✅[^lab]. A `PUT` URL with `expiresIn: 60` had `X-Amz-Expires=60` and a different signature; the method is not written in the URL, only signed ✅[^lab].
2. **Region.** With no endpoint Bun targets AWS (Amazon Web Services) and defaults the region to `us-east-1` ✅[^s3]: host `s3.us-east-1.amazonaws.com`, path-style `/b1/a/x.txt` ✅[^lab]. With `virtualHostedStyle: true` and `eu-west-1` the bucket moved into the host: `b1.s3.eu-west-1.amazonaws.com`, path `/a/x.txt` ✅[^lab]. With a custom `endpoint` and no `region`, the signature's region was `auto`; with `region: "us-east-1"` it was `us-east-1` ✅[^lab]. Bun's source picks `auto` for any endpoint that is not an `amazonaws.com` host ✅[^bun-src]. A server that expects `us-east-1` refuses `auto` (versitygw did, `bun/system-apis/builtin-utilities-reference.md`). SeaweedFS 4.56 accepted `auto`, `us-east-1`, `eu-west-1` and a made-up `xx-fake-9` alike, so with it a wrong region goes unnoticed ✅[^lab-s3] (srv:75–78); this is SeaweedFS's behaviour, not a property of S3. MinIO's answer was not tested ⚠️ unverified. Updated on 2026-12-04: the sentences on Bun's source and on SeaweedFS are new; the rest of this item is unchanged.
3. **Credentials from the environment.** `S3_*` variables win over `AWS_*`, and Bun reads them at start-up, not from `process.env` ✅[^s3]. With both `S3_ACCESS_KEY_ID` and `AWS_ACCESS_KEY_ID` set, the credential was the `S3_` value; with only `AWS_*` set, the `AWS_` value; `S3_REGION` won over `AWS_REGION`; setting `process.env.S3_ACCESS_KEY_ID` at run time changed nothing ✅[^lab].
4. **Lazy files.** `client.file(key)` returns an `S3File`, a `Blob`, without a request; its `size` is `NaN`, so use `stat()` ✅[^s3]. In the lab it reported `name=a/x.txt`, `size=NaN`, `instanceof Blob` true ✅[^lab].
5. **Redirects.** `new Response(s3file)` answers `302` to a presigned URL so the bytes do not pass through the server ✅[^s3]. Both `new Response(s3file)` and a `Bun.serve` handler returning it gave `302`; the `Location` URL had `X-Amz-Expires=900` (15 minutes) ✅[^lab].
6. **Errors before a request.** No credentials → `ERR_S3_MISSING_CREDENTIALS`; key `""` → `ERR_S3_INVALID_PATH` ✅[^s3] ✅[^lab]. `method: "FOO"` raised `TypeError` `ERR_INVALID_ARG_TYPE` "method must be GET, PUT, DELETE or HEAD when using s3 protocol", not `ERR_S3_INVALID_METHOD`, and the message leaves out `POST`, which the docs list ✅[^s3] ✅[^lab]. Yet `presign(key, { method: "POST" })` returned a URL in 1.4.5 ✅[^lab-s3] (srv:64), not signed for `GET` or `PUT`: its signature differed from those of the `GET` and `PUT` URLs built for the same key in the same second ✅[^lab-t200] (t200-b3:6–7). `curl -X POST --data-binary` with that URL got `405` `MethodNotAllowed` "The specified method is not allowed against this resource." from SeaweedFS 4.56, and nothing was stored; the same URL used for a `PUT` or a `GET` got `403` `SignatureDoesNotMatch` ✅[^lab-t200] (t200-b3:10–24, t200-b3:28–33, t200-b3:40–42). AWS S3 and MinIO were not tried. Corrected on 2026-12-04: this item ended "using that URL for an upload was not run".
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
3. `c.get("k")` issued while the server was down waited in the offline queue and returned `"v"` after `c.onconnect` ran a second time ✅[^redis] ✅[^lab]. `c.onclose` did not run for this drop; it ran only at the final `close()` ✅[^lab]. The docs say `onclose` is called when the connection closes ✅[^redis]. In the 1.4.5 source, `onclose` runs only when no reconnect follows: after `close()`, after a failure the client detects itself (such as `idleTimeout`), with `autoReconnect: false`, and once `maxRetries` is used up. A drop that is followed by a reconnect only arms the reconnect timer ✅[^bun-src] (`valkey.rs:623–626`, `valkey.rs:667–720`, `valkey.rs:1501–1510`, `js_valkey.rs:1397–1408`, `js_valkey.rs:1445–1452`). Updated on 2026-12-04 (T-201): this sentence read "it seems to mean the final close (analysis, ours) ⚠️ unverified".
4. `sub.connected` was `true`, yet `publish` returned `0`, `PUBSUB NUMSUB news` → `["news",0]` 1.5 s later, and no later message arrived: the subscription was not restored ✅[^lab].
5. `noAuto.get` failed with `ERR_REDIS_CONNECTION_CLOSED` "Connection has failed"; after `noAuto.connect()` it returned `"v"` ✅[^lab].
6. **Re-subscribing in `onconnect`** (T-200 re-run, added 2026-12-04: three `duplicate()` subscribers, each on its own channel, and the same `docker restart`). All three got `onconnect` after the restart ✅[^lab-t200] (t200-redis:21–23). The control, whose `onconnect` only logged, stayed at `NUMSUB` 0 and received nothing, as in item 4 ✅[^lab-t200] (t200-redis:33, t200-redis:36, t200-redis:46). The one whose `onconnect` called `subscribe()` again got `NUMSUB` 1 and `publish` counted 1 receiver, yet its handler ran twice for each of the two later messages ✅[^lab-t200] (t200-redis:33–36, t200-redis:40–43). The one whose `onconnect` called `unsubscribe()` (resolved `undefined`) and then `subscribe()` got `NUMSUB` 1 and one delivery per message ✅[^lab-t200] (t200-redis:26, t200-redis:29, t200-redis:33, t200-redis:37, t200-redis:44). `redis-cli` showed the same counts and `sub=1` on exactly two connections, so the doubling happened in the client, not on the server ✅[^lab-t200] (t200-host:3–15).

### 3.5 Redis: failure options
- Reconnect backoff starts at 50 ms, doubles, is capped at 2000 ms and stops after `maxRetries` (default 20) ✅[^redis] ✅[^redis145]. With `maxRetries: 2` against a closed port, `get` rejected with `ERR_REDIS_CONNECTION_CLOSED` "Max reconnection attempts reached" ✅[^lab].
- `enableOfflineQueue: false` rejects commands at once while disconnected ✅[^redis]: "Connection is closed and offline queue is disabled" ✅[^lab].
- `connectionTimeout` (default 10000 ms) ✅[^redis]: `1000` to an unroutable address → `ERR_REDIS_CONNECTION_TIMEOUT` "Connection timeout reached after 1000ms" ✅[^lab].
- `idleTimeout` closes without reconnecting, even with `autoReconnect` ✅[^redis145] (not run here).

### 3.6 S3 against a server: SeaweedFS 4.56 (added 2026-12-04)
Set-up: `weed mini` with a `-s3.config` file of two identities, `lab-key-id` (actions `Admin`, `Read`, `Write`, `List`, `Tagging`) and the read-only `lab-reader-id`, in the JSON format of SeaweedFS's credentials page ✅[^sw-creds] (the identities are named `lab-admin` and `lab-reader`; the page lists `Admin`, `Read` and `Write` as global actions and shows `List` and `Tagging` only bucket-scoped, as `List:<bucket>` and `Tagging:<bucket>` ✅[^sw-creds], so the unscoped `List` and `Tagging` here are the lab's choice, not the page's; added on 2026-12-04); the S3 port is 8333, and once any credentials are configured every request must be signed ✅[^sw-mini]; an unsigned `GET /` got `403` ✅[^lab-s3] (ready:1). The client used `endpoint: "http://s3w-weed:8333"` with no `region`, so it signed for `auto`. Line references: `srv:N` is line N of `s3-server/out-s3-server.txt`, `curl:N` of `out-s3-presign-curl.txt`, `log:N` of `out-weed-server.txt`, `help:N` of `out-weed-mini-help.txt`, `b1:N` of `out-attempt1-bucket-b1.txt`, `ready:N` of `out-ready.txt` (all under `s3-server/`).

1. **Bucket names.** A first run with bucket `b1` failed: SeaweedFS refused to create it ("bucket name must be between 3 and 63 characters") and the write got `S3Error` `InvalidBucketName` "The specified bucket is not valid." ✅[^lab-s3] (b1:4–5, b1:11). AWS has the same 3-to-63 rule ✅[^aws-bucket]. The offline run's `b1` (§3.1) was never sent to a server.
2. **Writes and reads.** `s3.write(key, string)` resolved to the byte count (15), as did `file(key).write(json, { type })` (17) and `Bun.write(s3file, string)` (13); a second `write` replaced the object ✅[^s3] ✅[^lab-s3] (srv:4–6, srv:15). `text()`, `json()`, `arrayBuffer()` and `bytes()` returned the content as a string, an object, an `ArrayBuffer` of 15 bytes and a `Uint8Array` ✅[^s3] ✅[^lab-s3] (srv:7–9). The key `t/sp ace/ü+ö.txt` round-tripped ✅[^lab-s3] (srv:16), and `stream()` of a 3,000-byte object gave one chunk ✅[^lab-s3] (srv:17).
3. **Content type.** With no `type`, Bun sent `application/json;charset=utf-8` for a `.json` key and `application/octet-stream` for binary data, and with `type: "text/csv"` it sent `text/csv` ✅[^lab-s3] (srv:137–143). `stat()` reported `text/plain;charset=utf-8` for a string written with no type, and `application/json;charset=utf-8` for one written with `type: "application/json"` ✅[^lab-s3] (srv:22–23).
4. **Ranges.** `slice` sends an HTTP `Range` header ✅[^s3-145]. The capture server saw `slice(0, 5)` → `bytes=0-4`, `slice(6, 9)` → `bytes=6-8`, and `slice(6)` → `bytes=6-4503599627370494`; SeaweedFS answered `"Hello"`, `"Sea"` and `"SeaweedFS"` ✅[^lab-s3] (srv:10–12, srv:117–121). `slice(-4)` sent `bytes=4503599627370491-4503599627370494` (srv:123), which SeaweedFS refused with `S3Error` `InvalidRange` "The requested range is not satisfiable" and logged as "invalid range start" ✅[^lab-s3] (srv:13, log:165). `size` stayed `NaN`, even after `stat()` on the same `S3File` ✅[^lab-t200] (t200-b2:5, t200-b2:9), so read the size with `stat()` or `s3.size()` and slice with positive offsets: on SeaweedFS, `slice(size - 4)` and `slice(size - 4, size)` returned `"edFS"` from the 15-byte object, and the last 4 bytes of a 1,000-byte binary object ✅[^lab-t200] (t200-b2:6–8, t200-b2:10, t200-b2:15–17). Corrected on 2026-12-04: this sentence read "The client cannot count from the end because it does not know the size (`size` is `NaN`); read `stat()` first and slice with positive offsets (analysis, ours)", marked unverified; the run backs the advice, and the "because" stays an unmeasured reading, left out.
5. **`exists`, `size`, `stat`, `delete`.** `exists()` → `true`/`false`; `size()` → `15` while `file().size` stayed `NaN`; `stat()` → an `S3Stat` with `etag`, `lastModified`, `size` and `type` ✅[^s3-145] ✅[^lab-s3] (srv:20–24). All three are one `HEAD` request each ✅[^lab-s3] (srv:124–129). `delete()` and `unlink()` resolved `true` and the key was gone; deleting a key that never existed also resolved `true`, and a presigned `DELETE` got `204` for a missing key and for an existing one ✅[^lab-s3] (srv:25–27, srv:63). `delete` is the same as `unlink` ✅[^s3-145], and AWS answers a successful `DeleteObject` with `204` ✅[^aws-delete].
6. **Listing.** `list({ prefix: "l/" })` returned 8 keys with `maxKeys` 1000 and `isTruncated` `false`; each entry had `key`, `eTag`, `lastModified`, `size` and `storageClass` ✅[^lab-s3] (srv:30–31). With `maxKeys: 3`, paging by `continuationToken`/`nextContinuationToken` (in the 1.4.5 type definitions ✅[^bun-types], not on the docs page) and paging by `startAfter` (the docs' example ✅[^s3-145]) both took 3 pages and returned the 8 keys once each ✅[^lab-s3] (srv:32–39). SeaweedFS's `nextContinuationToken` was the page's last key (`"l/k02"`) ✅[^lab-s3] (srv:32); AWS describes the token as obfuscated and "not a real key" ✅[^aws-list], so pass it back unchanged and never build one. `delimiter: "/"` gave `commonPrefixes` `l/`, `m/`, `t/` beside the top-level key, with `keyCount` 4 counting the prefixes; `fetchOwner: true` gave `owner` `{ id: "admin", displayName: "admin" }` although the identity is named `lab-admin`; `maxKeys: 0` returned an empty page without an error ✅[^lab-s3] (srv:40–44). Bun sent a ListObjectsV2 query: `list-type=2` with `continuation-token`, `delimiter`, `fetch-owner`, `max-keys`, `prefix` and `start-after` ✅[^aws-list] ✅[^lab-s3] (srv:133–135).
7. **Multipart uploads.** `partSize` is 5 MiB to 5120 MiB, default 5 MiB; `queueSize` defaults to 5, at most 255 ✅[^bun-types]. A `writer({ partSize: 5 MiB, queueSize: 2 })` fed twelve 1 MiB chunks sent `POST ?uploads`, three part `PUT`s of 5, 5 and 2 MiB, then `POST ?uploadId` to complete ✅[^lab-s3] (srv:144–149); on SeaweedFS the object was 12,582,912 bytes with ETag `"…-3"` and the same SHA-256 when read back, and `writer()` with defaults gave the same ✅[^lab-s3] (srv:48–49). `s3.write(key, data)` with the same 12 MiB as a `Uint8Array` or a `Blob` went up as one `PUT` of 12,582,912 bytes, ETag without a part suffix, also with `partSize: 6 MiB` ✅[^lab-s3] (srv:50, srv:53, srv:140–143); a `writer()` given 1 MiB in total also sent one `PUT` ✅[^lab-s3] (srv:51, srv:150–151). The docs say multipart is automatic "for large files" ✅[^s3-145]; in this run only `writer()` did it. `s3.write()` with a `ReadableStream` or `Response` was not run. An earlier run of Bun 1.4.5 (Linux arm64, against versitygw, 2026-11-24) did run them: 12 MiB from a `Bun.file` or a `ReadableStream` went up in 3 parts, a `Response` in one request (`bun/system-apis/builtin-utilities-reference.md`; added on 2026-12-04), so the one-`PUT` result holds for in-memory data. `partSize` of 1 MiB or 6000 MiB threw `RangeError` `ERR_OUT_OF_RANGE` "The value of \"partSize\" is out of range. It must be >= 5242880 and <= 5368709120." ✅[^lab-s3] (srv:52, srv:55); `queueSize: 300` raised nothing ✅[^lab-s3] (srv:54), because the 1.4.5 source clamps it to 255 ✅[^bun-src].
8. **Presigned URLs from another client.** A `PUT` URL (`expiresIn: 600`) used by `curl` got `200`; the matching `GET` URL returned "uploaded by curl", and Bun read the same text ✅[^lab-s3] (curl:7–12, curl:24). The stored type was `application/x-www-form-urlencoded`, the type `curl --data-binary` sends: with `X-Amz-SignedHeaders=host` the URL does not pin the content type ✅[^lab-s3] (curl:3, curl:25). The `PUT` URL used for a `GET` got `403` `SignatureDoesNotMatch`, so the method is part of the signature, as §3.1 inferred from the different signatures ✅[^lab-s3] (curl:13–16). A URL with `expiresIn: 1`, used 3 s later, got `403` `AccessDenied` "Request has expired" and nothing was stored ✅[^lab-s3] (curl:17–20, curl:26). A presigned `HEAD` answered `200` with `content-length: 15`; a presigned `GET` of a missing key answered `404` with a `NoSuchKey` XML body ✅[^lab-s3] (srv:61–62).
9. **The `302`, followed.** `Bun.serve` returning `new Response(s3.file(key))` answered `302` with a 900-second URL; a plain `fetch` of the server followed it and got `200`, `redirected: true`, the URL on `s3w-weed:8333` and the body "Hello SeaweedFS" ✅[^s3] ✅[^lab-s3] (srv:58–59).
10. **`s3://` URLs.** `fetch` and `Bun.file()` accept `s3://` and an `s3` options object ✅[^s3-145]. `fetch("s3://lab-bucket/t/hello.txt", { s3 })` → `200` with the body; with `range: "bytes=0-4"` → `206` "Hello", the header passed through unchanged; `Bun.file("s3://…", { …keys, endpoint }).text()` → the body ✅[^lab-s3] (srv:67–68, srv:71, srv:153). A missing key gave a `404` `Response` with the XML error body, not a rejection, unlike `S3File.text()`, which throws ✅[^lab-s3] (srv:69, srv:85). With no `s3` option and no `S3_*` variables, `fetch` threw `ERR_S3_MISSING_CREDENTIALS` ✅[^lab-s3] (srv:70). `fetch("s3://…", { method: "PUT", body, s3 })` → `200` and the object existed ✅[^lab-s3] (srv:72); the docs page shows only reads.
11. **Endpoints.** A trailing slash (`http://s3w-weed:8333/`) worked; an endpoint without a scheme (`s3w-weed:8333`) failed with `S3Error` `TLSHandshakeFailed` "an unexpected error has occurred" ✅[^lab-s3] (srv:79–80). Bun 1.4.5 treats an endpoint with no `scheme://` as `https://`, and sends plain HTTP only when the endpoint's scheme is `http`; `s3w-weed:8333` has no `://`, so Bun opened TLS to SeaweedFS's plain-HTTP port ✅[^bun-src] (`url/lib.rs:379–406`, `url/lib.rs:836–856`, `credentials_jsc.rs:96–109`, `s3_signing/credentials.rs:373–374`). Updated on 2026-12-04 (T-201): the sentence after the result read "which suggests Bun assumed HTTPS (analysis, ours) ⚠️ unverified". With `virtualHostedStyle: true` and `endpoint: "http://lab-bucket.s3w-weed:8333"` (no `bucket` option; SeaweedFS started with `-s3.domainName=s3w-weed` ✅[^lab-s3] (help:189–190)), presigned URLs used host `lab-bucket.s3w-weed:8333` and path `/t/hello.txt`, and `text()` worked ✅[^lab-s3] (srv:81–82); the type definitions say the `bucket` option is ignored in that case ✅[^bun-types].
12. **Errors.** Server errors are `S3Error`, an `Error` named `"S3Error"` ✅[^s3]; in the lab its own properties were `message`, `name`, `code` and `path` (the key) ✅[^lab-s3] (srv:91).

| Case | `text()`, `write()`, `list()`, `delete()` | `exists()`, `stat()`, `size()` (one `HEAD`) | Lines |
|---|---|---|---|
| Missing key | `text()` → `NoSuchKey` "The specified key does not exist." (also `json()`, `bytes()`, `slice()`); `delete()` → `true` (srv:27); `write()` creates the key | `exists()` → `false`; `stat()`, `size()` → `NoSuchKey` | srv:20, srv:27, srv:85–90 |
| Wrong secret | `SignatureDoesNotMatch` "The request signature we calculated does not match the signature you provided. Check your key and signing method." | `UnknownError` "an unexpected error has occurred" | srv:92–98 |
| Unknown access key | `text()`, `write()` → `InvalidAccessKeyId` "The access key ID you provided does not exist in our records." (`list()`, `delete()` not run) | `UnknownError` "an unexpected error has occurred" | srv:99–102, log:171–174 |
| Read-only identity | reads work; `write()`, `delete()` → `AccessDenied` "Access Denied." | — | srv:103–105 |
| Missing bucket | `NoSuchBucket` "The specified bucket does not exist" | `exists()` → `false` | srv:106–108 |
| Write to a missing bucket | read-only identity → `AccessDenied`; admin identity → the bucket was created and the write succeeded | — | srv:109–111 |

All cells ✅[^lab-s3]. The `HEAD` column follows from the protocol: a `HEAD` response has no body, so an error carries only a generic status ✅[^aws-head], and Bun takes `code` from the XML body, falling back to `UnknownError` and "an unexpected error has occurred" ✅[^bun-src]; for a `404` it substitutes `NoSuchKey` ✅[^bun-src]. The bucket created on write is SeaweedFS's `-s3.autoCreateBucket`, "for admin identities only (default true)" ✅[^lab-s3] (help:169–170), not S3 behaviour; AWS's answer to the same write was not tested.

## 4. Worked examples

### 4.1 Serving a private download (lab `out-s3-offline.txt`, O1 and O6 ✅[^lab])
| Step | Code | Result |
|---|---|---|
| 1 | `new S3Client({ accessKeyId, secretAccessKey, bucket: "b1", endpoint: "http://d2-minio:9000" })` | No request |
| 2 | `Bun.serve({ fetch: () => new Response(client.file("a/x.txt")) })` | — |
| 3 | `fetch(server, { redirect: "manual" })` | `302`, `Location: http://d2-minio:9000/b1/a/x.txt?…X-Amz-Credential=lab-key-id/20261203/auto/…&X-Amz-Expires=900…` |
| 4 | The same with a real store (SeaweedFS 4.56, bucket `lab-bucket`) and a plain `fetch(server)` | `200`, `redirected: true`, body "Hello SeaweedFS" ✅[^lab-s3] (srv:58–59) |
The browser would then download from the store for 15 minutes with that link; the signature's region is `auto` because no `region` was set. Step 4 (added 2026-12-04) shows the download happening: SeaweedFS accepted the `auto` signature.

### 4.2 A cache plus invalidation channel across a Redis restart (lab `out-redis.txt`, R4 and R5 ✅[^lab])
| Step | Event | Result |
|---|---|---|
| 1 | `sub = await c.duplicate(); sub.subscribe("news", …)`; `c.publish("news", "hello")` | `1` receiver; `sub` got `news:hello` |
| 2 | Server restarts | `noAuto.onclose`; `c.connected=false` |
| 3 | `await c.get("k")` | `"v"` after `c.onconnect (#2)` |
| 4 | `c.publish("news", "after-restart")`, then `"later"` 1.5 s on | `0` receivers both times; `NUMSUB news` 0 |
| 5 | T-200 re-run: `sub.onconnect` calls `subscribe()` again | `NUMSUB news` 1; each of the two later messages handled twice ✅[^lab-t200] (t200-redis:33–36, t200-redis:40–43) |
| 6 | T-200 re-run: `sub.onconnect` calls `unsubscribe()`, then `subscribe()` | `NUMSUB` 1; each message handled once ✅[^lab-t200] (t200-redis:33, t200-redis:37) |
A cache client recovers on its own; an invalidation subscriber silently stops hearing. Re-subscribing when the subscriber connects again restored delivery, with `unsubscribe()` first so the handler runs once (§3.4 item 6) ✅[^lab-t200]. Messages published while it was down are lost ✅[^pubsub], so state that changed meanwhile has to be reloaded from its source. Corrected on 2026-12-04: this read "Re-subscribing when the subscriber connects again, and reloading state missed while down, closes the gap (analysis, ours)", marked unverified.

### 4.3 A browser-style upload with a presigned `PUT` (lab `s3-server/out-s3-presign-curl.txt` ✅[^lab-s3])
| Step | Actor and action | Result |
|---|---|---|
| 1 | Bun: `s3.presign("p/put.txt", { method: "PUT", expiresIn: 600 })` | A URL with `X-Amz-Expires=600`, `X-Amz-SignedHeaders=host` (curl:3) |
| 2 | `curl -X PUT --data-binary 'uploaded by curl' <url>` | `http=200` (curl:7–9) |
| 3 | `curl <the same URL>` (a `GET`) | `403` `SignatureDoesNotMatch` (curl:13–16) |
| 4 | Bun: `s3.file("p/put.txt").text()` and `stat()` | "uploaded by curl", 16 bytes, type `application/x-www-form-urlencoded` (curl:24–25) |
The uploader, not the URL, chose the content type ✅[^lab-s3] (curl:3, curl:25). A Signature Version 4 (SigV4) signature covers the headers listed in `SignedHeaders`: `host` and any `x-amz-*` headers must be there, and `content-type` may be added ✅[^aws-sigv4]. AWS's upload guide has the uploader send the same content type that the URL was made with ✅[^aws-presign-put]. So pinning the type takes a signature over more than `host`, and Bun 1.4.5 cannot produce one: it signs every presigned URL for `host` alone ✅[^bun-src] (`s3_signing/credentials.rs:464–469`, `:607`, `:636`). What AWS S3 itself does with an unsigned `Content-Type` on a `host`-only URL was not tested ⚠️ unverified. The same AWS page says both that a `Content-Type` present in a request must be in the signed headers and that only `host` and `x-amz-*` are required ✅[^aws-sigv4]. Updated on 2026-12-04 (T-201): this paragraph read "The uploader, not the URL, chose the content type; signing more than `host` would be needed to pin it (analysis, ours) ⚠️ unverified".

## 5. Reference & invariants

| Fact | Value | Source |
|---|---|---|
| `presign()` default | `GET`, 86400 s, no request | ✅[^s3] ✅[^lab] |
| `new Response(s3file)` | `302`, presigned for 900 s | ✅[^s3] ✅[^lab] |
| Region, no endpoint | `us-east-1`, host `s3.us-east-1.amazonaws.com` | ✅[^s3] ✅[^lab] |
| Region, custom endpoint, none given | `auto` in the signature | ✅[^lab] |
| Credential order | `S3_*`, then `AWS_*`; read at start-up | ✅[^s3] ✅[^lab] |
| `write(key, data)` with in-memory data | One `PUT`, 12 MiB included | ✅[^lab-s3] (srv:140–143) |
| `writer()` | Multipart: `POST ?uploads`, parts of `partSize`, `POST ?uploadId`; one `PUT` when the data is smaller than `partSize` | ✅[^bun-src] ✅[^lab-s3] (srv:144–151) |
| `partSize` | 5 MiB–5120 MiB, default 5 MiB; outside → `RangeError` `ERR_OUT_OF_RANGE` | ✅[^bun-types] ✅[^lab-s3] (srv:52, srv:55) |
| `queueSize` | Default 5, maximum 255; larger values clamped, no error | ✅[^bun-types] ✅[^bun-src] ✅[^lab-s3] (srv:54) |
| `slice(a, b)` | `Range: bytes=a-(b-1)`; a negative start sends a huge offset | ✅[^s3-145] ✅[^lab-s3] (srv:117–123) |
| `list` paging | `continuationToken` + `nextContinuationToken`, or `startAfter` the last key | ✅[^bun-types] ✅[^s3-145] ✅[^lab-s3] (srv:32–39) |
| `exists`/`stat`/`size` errors | One `HEAD`; auth failures → `UnknownError`; missing key → `false` / `NoSuchKey` | ✅[^aws-head] ✅[^lab-s3] (srv:85–102) |
| `fetch("s3://…")`, missing key | A `404` `Response`, no rejection | ✅[^lab-s3] (srv:69) |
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
| `method: "POST"` presign | Docs list it ✅[^s3]; 1.4.5's error text lists only `GET`, `PUT`, `DELETE`, `HEAD` ✅[^lab], yet `presign` with `POST` returned a URL ✅[^lab-s3] (srv:64). Uploading with it failed on SeaweedFS 4.56: `405` `MethodNotAllowed`, nothing stored ✅[^lab-t200] (t200-b3:10–24); details in §3.1 item 6. Corrected on 2026-12-04: this cell ended "not tried with `POST` ⚠️ unverified". Corrected again on 2026-12-04 (T-200 re-run): it then ended "an upload with that URL was not run" |
| "`write()` of a large buffer is a multipart upload" | A 12 MiB `Uint8Array` or `Blob` went as one `PUT`; only `writer()` split it into parts ✅[^lab-s3] (srv:140–149). A `Bun.file` or `ReadableStream` source did go up in parts in an earlier run (§3.6 item 7) |
| "`slice(-4)` reads the last 4 bytes" | Bun sent `bytes=4503599627370491-4503599627370494` and SeaweedFS answered `InvalidRange` ✅[^lab-s3] (srv:13, srv:123); `slice(size - 4)` after `stat()` does ✅[^lab-t200] (t200-b2:7) |
| "`exists()` is `false` or `true`, never throws" | With a wrong secret or unknown key it threw `S3Error` `UnknownError`; only a missing key or bucket gave `false` ✅[^lab-s3] (srv:94, srv:101, srv:108) |
| "`err.code` says why a `HEAD` call failed" | `HEAD` errors have no body, so `stat()`/`size()`/`exists()` report `UnknownError` ✅[^aws-head] ✅[^bun-src] ✅[^lab-s3] (srv:94–102) |
| "`nextContinuationToken` is a key I can build" | SeaweedFS returned the last key; AWS says the token is obfuscated, not a real key; pass it back unchanged ✅[^aws-list] ✅[^lab-s3] (srv:32) |
| "A store refuses a wrong region" | SeaweedFS 4.56 accepted `auto` and a made-up region ✅[^lab-s3] (srv:75–78); versitygw refused `auto` (`bun/system-apis/builtin-utilities-reference.md`, not this lab); test against the store you deploy to |
| "Writing to a missing bucket fails" | On SeaweedFS an admin identity creates the bucket (`-s3.autoCreateBucket`, default `true`); a read-only one gets `AccessDenied` ✅[^lab-s3] (srv:109–111, help:169–170) |
| "A bucket can be called `b1`" | SeaweedFS refused it (`InvalidBucketName`); names are 3–63 characters, as on AWS ✅[^aws-bucket] ✅[^lab-s3] (b1:4–5, b1:11) |
| "`fetch(\"s3://…\")` rejects on a missing key" | It resolved to a `404` `Response`; `S3File.text()` rejects ✅[^lab-s3] (srv:69, srv:85) |
| "The endpoint can omit `http://`" | `s3w-weed:8333` failed with `TLSHandshakeFailed` ✅[^lab-s3] (srv:80) |
| No S3 server reachable | `S3Error` `DNSResolveFailed`, generic message ✅[^lab] |
| `onclose` tells me about every drop | Not for an auto-reconnected drop ✅[^lab]; watch `onconnect` instead |
| Subscriber survives a restart | Connected again, subscribed to nothing ✅[^lab]; re-subscribe in `onconnect`, after `unsubscribe()` (§3.4 item 6) ✅[^lab-t200] |
| Pub/sub as a queue | At-most-once; use Redis Streams for durable delivery ✅[^pubsub] |
| `autoReconnect: false` recovers by itself | Needs `connect()` ✅[^lab] |
| `idleTimeout` reconnects | It does not, even with `autoReconnect` ✅[^redis145] |

## References
- `research/bun/s3-redis-2026-12-04/` ([README](../../../research/bun/s3-redis-2026-12-04/README.md)) — lab of 2026-12-04 on Windows 11 Pro 10.0.26300 x64 with Docker engine 29.9.2: Bun 1.4.5 (`oven/bun:1.4.5`, `sha256:3aa040e5…`) and Redis 8.12.0 (`redis:8`, `sha256:56a17377…`) on network `d2-net`; scripts `s3-offline.ts`, `redis.ts`, `run.sh`; outputs `out-versions.txt`, `out-smoke.txt`, `out-s3-offline.txt`, `out-s3-env.txt`, `out-redis.txt`, `out-redis-host.txt`, `out-redis-server.txt`. No S3 server ran in that run: the MinIO image could not be pulled. [^lab]
- `research/bun/s3-redis-2026-12-04/s3-server/` ([README](../../../research/bun/s3-redis-2026-12-04/README.md#seaweedfs-run-s3-server-2026-12-04)) — lab of 2026-12-04, same machine: Bun 1.4.5 against SeaweedFS 4.56 (`chrislusf/seaweedfs:4.56`, `sha256:01e431db…`, `weed mini`) on network `s3w-net`; scripts `run.sh`, `s3-server.ts`, `s3-config.json` (lab labels, not credentials); outputs `out-s3-server.txt` (`srv:N`), `out-s3-presign-curl.txt` (`curl:N`), `out-weed-server.txt` (`log:N`), `out-weed-mini-help.txt` (`help:N`), `out-attempt1-bucket-b1.txt` (`b1:N`), `out-ready.txt` (`ready:N`), `out-versions.txt`, `out-smoke.txt`. [^lab-s3]
- `research/bun/s3-redis-2026-12-04/t200-rerun/` ([README](../../../research/bun/s3-redis-2026-12-04/t200-rerun/README.md)) — T-200 re-run of 2026-12-04, same machine and image digests: Bun 1.4.5 against Redis 8.12.0 and SeaweedFS 4.56 on network `t200-l12-net`; scripts `run.sh`, `b1-redis.ts`, `s3-b2-b3.ts`; `t200-redis:N` is line N of `out/b1-redis.txt`, `t200-host:N` of `out/b1-host.txt`, `t200-b2:N` of `out/b2-s3.txt`, `t200-b3:N` of `out/b3-post-presign.txt`. [^lab-t200]
- [S3](https://bun.com/docs/runtime/s3) — Bun documentation (Oven), living. Rank 1. Backs: Summary, §1, §2, §3.1, §5, §6. [^s3]
- [Redis](https://bun.com/docs/runtime/redis) — Bun documentation (Oven), living. Rank 1. Backs: §1, §2, §3.2–§3.5, §5. [^redis]
- [Redis (docs at bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/redis.mdx) — Bun documentation in the Bun repository (Oven), 2026. Rank 1. Backs: §1, §2, §3.3, §3.5, §5, §6. [^redis145]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: §1, §3.3, §5, §6. [^pubsub]
- [Deploy MinIO AIStor as a Container](https://docs.min.io/community/minio-object-store/operations/deployments/baremetal-deploy-minio-as-a-container.html) — MinIO, living. Rank 1. Backs: §2 (port 9000 is the S3 API). [^minio]
- [S3 (docs at bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/s3.mdx) — Bun documentation in the Bun repository (Oven), 2026, read 2026-12-04. Rank 1. Backs: §3.6 (`Range` for `slice`, `delete` = `unlink`, `stat` fields, `startAfter` paging, multipart "for large files", `s3://`), §5. [^s3-145]
- [S3 type definitions (bun-v1.4.5)](https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-types/s3.d.ts) — Bun repository (Oven), 2026, read 2026-12-04. Rank 1. Backs: §3.6 (`partSize` and `queueSize` limits and defaults, `continuationToken`, `virtualHostedStyle`), §5. [^bun-types]
- [Bun 1.4.5 source](https://github.com/oven-sh/bun/tree/bun-v1.4.5/src) — Bun repository (Oven), 2026, read 2026-12-04: `s3_signing/credentials.rs` (`guess_region`), `runtime/webcore/s3/credentials_jsc.rs` (`queueSize` clamp), `runtime/webcore/s3/simple_request.rs` (`UnknownError` fallback, `NoSuchKey` for a bare 404), `runtime/webcore/s3/multipart.rs` (single request below `partSize`); added on 2026-12-04 (T-201): `runtime/valkey_jsc/valkey.rs` (`on_close`, `disconnect`), `runtime/valkey_jsc/js_valkey.rs` (`on_valkey_reconnect`, `on_valkey_close`), `url/lib.rs` (`parse_s3_endpoint`, `parse_protocol`), `runtime/webcore/s3/credentials_jsc.rs` (the `endpoint` option), `s3_signing/credentials.rs` (`sign_request`: protocol, `host`-only signed headers for presigned URLs), excerpts in `research/_audit/t201-sources-2026-12-04/js/` (`bun-redis-onclose.txt`, `bun-s3-endpoint-scheme.txt`, `bun-s3-presign-signed-headers.txt`). Rank 1. Backs: §2, §3.1, §3.4, §3.6, §4.3, §5, §6. [^bun-src]
- [S3 Credentials](https://github.com/seaweedfs/seaweedfs/wiki/S3-Credentials) — SeaweedFS wiki, living, read 2026-12-04. Rank 1. Backs: §3.6 (config file format, actions; the project's own wiki). [^sw-creds]
- [Quick Start with weed mini](https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini) — SeaweedFS wiki, living, read 2026-12-04. Rank 1. Backs: §3.6 (port 8333; signing required once credentials exist). [^sw-mini]
- [ListObjectsV2](https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListObjectsV2.html) — Amazon S3 API Reference (AWS), living, read 2026-12-04. Rank 1. Backs: §3.6 (query parameters; the token is not a real key), §6. [^aws-list]
- [HeadObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_HeadObject.html) — Amazon S3 API Reference (AWS), living, read 2026-12-04. Rank 1. Backs: §3.6, §5, §6 (no body, generic error code). [^aws-head]
- [DeleteObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_DeleteObject.html) — Amazon S3 API Reference (AWS), living, read 2026-12-04. Rank 1. Backs: §3.6 (success is `204`). [^aws-delete]
- [General purpose bucket naming rules](https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucketnamingrules.html) — Amazon S3 User Guide (AWS), living, read 2026-12-04. Rank 1. Backs: §3.6, §6 (3–63 characters). [^aws-bucket]
- [Create a signed AWS API request](https://docs.aws.amazon.com/IAM/latest/UserGuide/create-signed-request.html) — AWS Identity and Access Management User Guide (AWS), living, read 2026-12-04. Rank 1. Backs: §4.3 (`SignedHeaders`; `host` and `x-amz-*` required, `content-type` optional; the `Content-Type` sentence). Excerpt: `research/_audit/t201-sources-2026-12-04/js/bun-s3-presign-signed-headers.txt`. [^aws-sigv4]
- [Uploading objects with presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html) — Amazon S3 User Guide (AWS), living, read 2026-12-04. Rank 1. Backs: §4.3 (the uploader repeats the content type the URL was made with). Excerpt: same file. [^aws-presign-put]

## Related
- `bun/system-apis/s3-and-redis-clients.md` — the how-to distilled from this deep dive.
- `bun/system-apis/builtin-utilities-reference.md` — the S3 and Redis catalog rows, run on Linux arm64 against versitygw and Redis 7.4.
- `bun/system-apis/file-io.md` — `Bun.file` and `Bun.write`, which `S3File` mirrors.
- `bun/http-and-networking/bun-serve.md` — returning responses from `Bun.serve`.
