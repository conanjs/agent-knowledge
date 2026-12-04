# Bun S3 and Redis clients lab, 2026-12-04 (T-140)

Probes behind `[^lab]` and `[^lab-s3]` in `knowledge/bun/system-apis/s3-and-redis-clients.md` and
`knowledge/bun/system-apis/s3-and-redis-deep-dive.md`. The first run (this folder) covered Redis and the S3 cases that
need no server; the second (`s3-server/`, section "SeaweedFS run" below) ran the S3 cases against a real S3 gateway.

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

## SeaweedFS run (`s3-server/`), 2026-12-04

**What:** Bun 1.4.5 `S3Client` against the S3 gateway of SeaweedFS 4.56 (`weed mini`), the cases the first run could
not do: writes and reads, `slice` ranges, `exists`/`size`/`stat`/`delete`, `list` with prefix and pagination,
multipart uploads, presigned `PUT`/`GET`/`HEAD`/`DELETE` (the `PUT` from `curl`), the `302` from `new Response(s3file)`
followed by `fetch`, `s3://` URLs, regions and endpoints, and the errors. S10 points the client at a local `Bun.serve`
that only records the requests Bun sends (method, path, query, `Range`, body size, `Content-Type`), to show what
the client asked for, not what SeaweedFS did.

**Machine:** the same Windows 11 Pro 10.0.26300 x64, Docker engine 29.9.2, Git Bash. Containers on network `s3w-net`:
`s3w-weed` from `chrislusf/seaweedfs:4.56` (`weed` "version 30GB 4.56 604d39101 linux amd64", Go 1.27.4), and
throw-away containers from `oven/bun:1.4.5` (Bun `1.4.5+a7733435c`) and, for `curl` 8.23.0, from the SeaweedFS image.
`out-versions.txt` has the digests.

**Downloads:** `chrislusf/seaweedfs:4.56` only, approved by V for this run:
`chrislusf/seaweedfs@sha256:01e431db4f26c46be5c9a038e52931e7a067066b4d1fa3cbf08f720481f8466d`, 1,118,416,593 bytes
uncompressed as `docker image inspect` reports it (the download itself was smaller; its size was not recorded).

**Server set-up:** `weed mini -dir=/data -s3.config=/cfg/s3-config.json -bucket=lab-bucket -s3.domainName=s3w-weed
-master.telemetry=false`, with network alias `lab-bucket.s3w-weed` for the virtual-hosted-style case.
`s3-config.json` defines two identities whose keys are labels, not credentials: `lab-key-id` (actions `Admin`, `Read`,
`Write`, `List`, `Tagging`) and `lab-reader-id` (`Read`, `List`). The JSON format and the actions come from
SeaweedFS's "S3 Credentials" wiki page; `weed mini -h` (`s3-server/out-weed-mini-help.txt`) lists `-s3.config`,
`-bucket`, `-s3.domainName` and `-s3.autoCreateBucket` (default `true`). The first smoke used bucket `b1`, which
SeaweedFS refused ("bucket name must be between 3 and 63 characters"); that attempt is kept in
`s3-server/out-attempt1-bucket-b1.txt`, and every later run uses `lab-bucket`. Presigned URLs are masked in the
outputs (signature, date); the live URLs passed to `curl` went through `.urls.tmp`, which `run.sh` deletes.

**Estimate:** set before the run as about 1 minute for the smoke and about 3 minutes for the full run (container
start-up and the 12 MiB uploads); it is written here after the run because the README edit made before it failed.
No durations were measured or recorded as findings.

```bash
bash s3-server/run.sh smoke   # start SeaweedFS, one write and read, clean up
bash s3-server/run.sh         # everything
```

| File | What it is |
|---|---|
| `s3-server/run.sh` | Records versions and `weed mini -h`, creates `s3w-net` and `s3w-weed`, waits for port 8333, runs the smoke, the main script, the presign-and-`curl` sequence, saves the server log, removes `s3w-*` |
| `s3-server/s3-server.ts` | Modes `smoke`, `main` (S1–S4, S6–S10), `put-presign` and `put-check` |
| `s3-server/s3-config.json` | The two lab identities (labels, not credentials) |

| Output | Cases |
|---|---|
| `s3-server/out-versions.txt` | Docker version; Bun and SeaweedFS image digests, sizes, creation dates; `weed version`; `curl --version` |
| `s3-server/out-weed-mini-help.txt` | `weed mini -h` of 4.56 |
| `s3-server/out-ready.txt` | First answer of port 8333 (unsigned `GET /` → `403`), and the clean-up check (`containers=0 networks=0`) |
| `s3-server/out-smoke.txt` | One `write` and `text()` |
| `s3-server/out-attempt1-bucket-b1.txt` | The first smoke with bucket `b1`: `InvalidBucketName`, and the server's reason |
| `s3-server/out-s3-server.txt` | S1 writes and reads; S2 `exists`/`size`/`stat`/`delete`; S3 `list`; S4 multipart; S6 presign and the `302`; S7 `s3://`; S8 regions and endpoints; S9 errors; S10 the requests Bun sends (capture server) |
| `s3-server/out-s3-presign-curl.txt` | Presigned `PUT` from `curl`, `GET` back, the `PUT` URL used for `GET`, an expired URL, Bun reading the upload |
| `s3-server/out-weed-server.txt` | The SeaweedFS log: start-up, `created bucket lab-bucket`, the range error of S1 and the unknown-key warnings of S9 |

## Not run

**Run on 2026-12-04 with SeaweedFS 4.56** (section above; kept the first list as it was): `write`, reads, `list` and
pagination, multipart uploads, a presigned `PUT` from `curl`, following the `302`, and `s3://` in `fetch` now ran
against SeaweedFS's S3 gateway. The region-`auto` case ran against SeaweedFS, which accepted every region; MinIO itself
was still not run, so its answer stays unknown.

- Every S3 case that needs a server: `write`, reads, `list` and pagination, multipart uploads, a presigned `PUT` from
  `curl`, following the `302`, `s3://` in `fetch` against a server, and the region-`auto` trap against MinIO.
- Still not run after the SeaweedFS run: MinIO, AWS S3 itself or any other store; a presigned `POST` used for an
  upload (only the URL was built); `writer()` `retry` after a failed part; `stream()` of a large object; `acl`,
  `contentDisposition` and `sessionToken`; SeaweedFS with no credentials ("Allow All" mode).
- Valkey; Redis with a password or TLS; `idleTimeout`; auto-pipelining; timing of reconnects (no timing was measured).

**T-200 re-run, 2026-12-04** (`t200-rerun/`, same images; the lists above are kept as they were): an upload with the
presigned `POST` URL now ran (SeaweedFS answered `405` `MethodNotAllowed`, nothing stored), as did a subscriber that
re-subscribes in `onconnect` across a Redis restart, and `stat()` followed by `slice(size - 4)`. Results in
`t200-rerun/README.md`.
