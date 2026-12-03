# Bun S3 and Redis clients lab, 2026-12-04 (T-140)

Probes behind `[^lab]` in `knowledge/bun/system-apis/s3-and-redis-clients.md` and
`knowledge/bun/system-apis/s3-and-redis-deep-dive.md`.

**Machine:** Windows 11 Pro 10.0.26300 x64, Docker Desktop with Linux engine 29.9.2, Git Bash. Everything ran in
containers on a Docker network `d2-net`: Bun 1.4.5 (`1.4.5+a7733435c`) from the local `oven/bun:1.4.5` image
(`sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18`, already present) and Redis 8.12.0 from
`redis:8` (`redis@sha256:56a1737794e36c3ebe8a4544a8ab421af3ab1a6488fb2238aec228c404933fed`). `out-versions.txt` has both.

**Downloads:** `redis:8` only (image size 222,454,404 bytes uncompressed, as `docker image inspect` reports it).

**MinIO could not be pulled, so no S3 server ran.** `minio/minio` no longer exists on Docker Hub (the Hub API answers
`404`; `docker pull` says "pull access denied … repository does not exist"), and `quay.io/minio/minio:latest` answered
`401 UNAUTHORIZED`; nothing was downloaded (`out-versions.txt`). Using another S3-compatible server needs V's approval.
The S3 cases that need no server ran instead (`s3-offline.ts`): presigned URLs, region and endpoint choice, credential
precedence from the environment, lazy `file()`, `new Response(s3file)` and `Bun.serve`, and the errors Bun raises
before a request. The S3 keys in these runs are labels (`lab-key-id`, `from-S3-var`), not credentials, and signatures
are masked in the output; the URL host `d2-minio` never existed.

| File | What it is |
|---|---|
| `run.sh` | Creates `d2-net` and `d2-redis`, runs the smoke test, the S3 cases and the Redis script, restarts `d2-redis` when the script prints `RESTART-NOW`, then removes the `d2-*` containers and the network |
| `s3-offline.ts` | O1–O8 (mode `main`) and the environment case (mode `env`) |
| `redis.ts` | R1–R8 against `redis://d2-redis:6379` |

| Output | Cases |
|---|---|
| `out-versions.txt` | Docker version, image digests and sizes, the failed MinIO pulls |
| `out-smoke.txt` | `PING` → `PONG` from Bun 1.4.5 |
| `out-s3-offline.txt` | O1 presign defaults; O2 `PUT` and `expiresIn`; O3 custom endpoint with a region; O4 no endpoint and virtual-hosted style; O5 lazy `file()`; O6 `new Response(s3file)` and `Bun.serve`; O7 errors before a request; O8 a read with no server |
| `out-s3-env.txt` | `S3_*` versus `AWS_*` keys; `AWS_*` only; `S3_REGION` versus `AWS_REGION`; a `process.env` change at run time |
| `out-redis.txt` | R1 lazy connect, `get`/`set`, server version and protocol; R2 expiry, `incr`, `del`; R3 hashes and a type error; R4 pub/sub; R5 a server restart mid-session (auto-reconnecting client, offline queue, subscriber, `autoReconnect: false`); R6 `maxRetries`; R7 `enableOfflineQueue: false`; R8 `connectionTimeout` |
| `out-redis-host.txt` | The restart, the Bun container's exit code, and the clean-up check (`containers=0 networks=0`) |
| `out-redis-server.txt` | The Redis server log: the RDB (Redis Database file) snapshot saved on shutdown and loaded on start |

## Run

```bash
bash run.sh     # about 1 minute
```

## Not run

- Every S3 case that needs a server: `write`, reads, `list` and pagination, multipart uploads, a presigned `PUT` from
  `curl`, following the `302`, `s3://` in `fetch` against a server, and the region-`auto` trap against MinIO.
- Valkey; Redis with a password or TLS; `idleTimeout`; auto-pipelining; timing of reconnects (no timing was measured).
