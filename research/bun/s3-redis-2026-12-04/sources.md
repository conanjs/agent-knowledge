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

## Added for the SeaweedFS run (retrieved 2026-12-04)

6. **S3 docs at bun-v1.4.5** — https://github.com/oven-sh/bun/blob/bun-v1.4.5/docs/runtime/s3.mdx
   - Line 158: multipart uploads are handled automatically "for large files"; lines 160–176: `writer({ retry, queueSize, partSize })`.
   - Line 620: `slice` uses the HTTP `Range` header. Line 631: `delete` is the same as `unlink`.
   - Lines 713–746: `list` up to 1,000 objects; paging example with `startAfter: uploads.contents!.at(-1)!.key`.
   - Lines 855–879: `fetch` and `Bun.file()` accept `s3://`; `s3` options can be passed to both.
7. **S3 type definitions at bun-v1.4.5** — https://github.com/oven-sh/bun/blob/bun-v1.4.5/packages/bun-types/s3.d.ts
   - Lines 250–254: `partSize` minimum 5 MiB, maximum 5120 MiB, default 5 MiB. Lines 270–273: `queueSize` default 5, maximum 255.
   - Line 815: `continuationToken` list option; line 909: `nextContinuationToken` in the result.
8. **Bun 1.4.5 source** — https://github.com/oven-sh/bun/tree/bun-v1.4.5/src
   - `src/s3_signing/credentials.rs` lines 1115–1130 (`guess_region`): `auto` for an R2 endpoint and for any endpoint that is not `amazonaws.com`; `us-east-1` with no endpoint.
   - `src/runtime/webcore/s3/credentials_jsc.rs` lines 182–193: `queueSize` below 1 is a `RangeError`; above 255 it is clamped to 255 (`queue_size.min(i32::from(u8::MAX))`).
   - `src/runtime/webcore/s3/simple_request.rs` lines 231–254: the error code defaults to `UnknownError` and the message to "an unexpected error has occurred" unless the response body is an XML error.
   - `src/runtime/webcore/s3/multipart.rs` line 2: a buffer smaller than `partSize` is sent as one request, otherwise a multipart upload starts.
9. **SeaweedFS wiki** (living; the project's own docs)
   - https://github.com/seaweedfs/seaweedfs/wiki/S3-Credentials — the `identities` JSON for `-config`; actions `Admin` ("Full access to all S3 operations"), `Read`, `Write`, …
   - https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini — S3 endpoint on port 8333; with no credentials configured the gateway runs in "Allow All" mode; `-s3.config` for a JSON file.
   - https://github.com/seaweedfs/seaweedfs/wiki/Amazon-S3-API — ListObjectsV2, multipart operations and presigned URLs supported; differences from AWS S3 (only `/` as delimiter, multi-range reads, `DeleteObject` also deletes folders).
10. **Amazon S3 API Reference** (living)
   - https://docs.aws.amazon.com/AmazonS3/latest/API/API_ListObjectsV2.html — `ContinuationToken` "is obfuscated and is not a real key"; `MaxKeys` default up to 1,000.
   - https://docs.aws.amazon.com/AmazonS3/latest/API/API_HeadObject.html — a `HEAD` response has no body, so an error "returns a generic code" and the exact exception cannot be retrieved.
   - https://docs.aws.amazon.com/AmazonS3/latest/API/API_DeleteObject.html — success is HTTP 204.
   - https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucketnamingrules.html — bucket names are 3 to 63 characters long.
   - https://docs.aws.amazon.com/AmazonS3/latest/API/ErrorResponses.html — could not be read on 2026-12-04 (the fetch returned only the title); no claim rests on it.
