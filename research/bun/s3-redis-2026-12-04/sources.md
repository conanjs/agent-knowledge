# Sources for T-140 (retrieved 2026-12-04)

Quotes are short excerpts.

1. **S3 (current Bun docs)** — https://bun.com/docs/runtime/s3 (living)
   - Options `accessKeyId`, `secretAccessKey`, `bucket`, `sessionToken`, `endpoint`, `region`, `virtualHostedStyle`; without an endpoint the region defaults to `us-east-1`.
   - `S3_*` variables first, then `AWS_*`; read from `.env` or the environment at start-up: "Bun does not use `process.env` for this."
   - `client.file(key)` is lazy; `S3File` extends `Blob`; `size` is `NaN`, use `stat()`; `slice()` sends a `Range` header.
   - `write()`, `writer({ partSize, queueSize, retry })`, multipart handled automatically.
   - `presign()` is synchronous, no network request; default `GET`, 24 hours; `expiresIn` in seconds; methods `GET`, `PUT`, `DELETE`, `HEAD`, `POST`.
   - `new Response(s3file)` gives a `302` to a presigned URL.
   - `list()` with `prefix`, `maxKeys`, `startAfter`, `fetchOwner`; up to 1,000 objects; `isTruncated`.
   - MinIO: set `endpoint` to its URL, for example `http://localhost:9000`.
   - Error codes `ERR_S3_MISSING_CREDENTIALS`, `ERR_S3_INVALID_METHOD`, `ERR_S3_INVALID_PATH`, …; server errors are `S3Error`.
2. **Redis (current Bun docs)** — https://bun.com/docs/runtime/redis (living)
   - `new RedisClient(url, options)`; `REDIS_URL`, then `VALKEY_URL`, else `redis://localhost:6379`; lazy connect; Redis 7.2 and later.
   - Defaults: `connectionTimeout` 10000 ms, `idleTimeout` 0, `autoReconnect` true, `maxRetries` 20, `enableOfflineQueue` true, `enableAutoPipelining` true, `tls` false.
   - Backoff from 50 ms, doubling, capped at 2000 ms.
   - Commands `set`/`get`/`del`/`exists` (boolean)/`expire`/`ttl`/`incr`, hashes `hmset`/`hmget`/`hget`/`hincrby`; `send()` for any command.
   - Pub/sub experimental (since 1.2.23); a subscribed client takes only subscription commands, `pubsub` and `ping`; `duplicate()`.
   - `onconnect`, `onclose(error)`; error codes `ERR_REDIS_CONNECTION_CLOSED`, `ERR_REDIS_CONNECTION_TIMEOUT`, …
   - `increx` needs Redis 8.8 or Valkey 9.2 (documented after 1.4.5).
3. **Redis docs at bun-v1.4.5** — https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/redis.mdx
   - Same defaults and backoff as the current page; `idleTimeout` closes without reconnecting even with `autoReconnect`; no `increx`.
4. **Redis Pub/sub** — https://redis.io/docs/latest/develop/pubsub/ (living)
   - "at-most-once" delivery; a message the subscriber cannot handle, for example during "a network disconnect", "is forever lost".
   - RESP2 subscribed clients may issue only subscription commands, `PING`, `QUIT`, `RESET`; with RESP3 any command.
   - Pub/sub ignores database numbers.
5. **Deploy MinIO AIStor as a Container** — https://docs.min.io/community/minio-object-store/operations/deployments/baremetal-deploy-minio-as-a-container.html (living; the page now describes MinIO AIStor)
   - Port 9000 is the S3 API endpoint, 9001 the console; the run command uses `quay.io/minio/aistor/minio`.
