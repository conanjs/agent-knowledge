# T-200 re-run L12: Bun 1.4.5 Redis re-subscribe, S3 `stat()` then `slice`, presigned `POST` (2026-12-04)

**What:** three cases the first runs of this lab left unverified, run with the same images and set-up as `../run.sh`
(Redis) and `../s3-server/run.sh` (SeaweedFS):

- **B1:** a `duplicate()` subscriber whose `onconnect` calls `subscribe()` again (step 8 of
  `knowledge/bun/system-apis/s3-and-redis-clients.md`), across a `docker restart` of Redis: `PUBSUB NUMSUB` and
  whether a later `publish` is delivered. Beside it, in the same run, a control subscriber with no re-subscribe (the
  original R5 case) and a third subscriber whose `onconnect` calls `unsubscribe()` and then `subscribe()`. Each uses
  its own channel (`news`, `news-ctl`, `news-c`) so `PUBSUB NUMSUB` counts them apart.
- **B2:** against SeaweedFS, `stat()` first, then `slice(size - 4)` and `slice(size - 4, size)` of a text and a
  binary object: are the last 4 bytes returned?
- **B3:** `presign(key, { method: "POST" })` URL used by `curl` for an upload: what SeaweedFS answers and what is
  stored. The same run compares the `POST` URL's signature with the `GET` and `PUT` URLs built in the same second.

**Why:** T-200, lab row "L12 Bun 1.4.5" of `research/_audit/t200-plan-2026-12-04/README.md` §3 and §7 flag 5. The claims:
`knowledge/bun/system-apis/s3-and-redis-clients.md` step 8 and the Verify row "After a Redis restart" (B1);
`knowledge/bun/system-apis/s3-and-redis-deep-dive.md` §4.2 closing sentence (B1), §3.6 item 4 closing sentence (B2) and
the §6 row "`method: "POST"` presign" (B3).

**Estimate (written before the run):** smoke about 1 minute (SeaweedFS start-up), full run about 3 minutes.
No durations are recorded as findings.

## Run

```bash
bash run.sh smoke   # versions, start Redis and SeaweedFS, bun --version, PING, one S3 write and read, clean up
bash run.sh         # smoke, then B1, B2, B3, clean up
```

## Machine, versions and digests

Windows 11 Pro 10.0.26300 x64, Docker Desktop with Linux engine 29.9.2 (WSL 2), Git Bash, 2026-12-04. All containers on
network `t200-l12-net` (the original `d2-net` and `s3w-net` no longer exist), names `t200-l12-*`; `out/ready.txt` ends
with the clean-up check `containers=0 networks=0`. Images (all local, nothing downloaded), each digest equal to the
one in `../README.md`:

| Image | Digest | Version seen |
|---|---|---|
| `oven/bun:1.4.5` | `sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18` | `bun --version` 1.4.5, `bun --revision` 1.4.5+a7733435c |
| `redis:8` | `sha256:56a1737794e36c3ebe8a4544a8ab421af3ab1a6488fb2238aec228c404933fed` | Redis 8.12.0 |
| `chrislusf/seaweedfs:4.56` | `sha256:01e431db4f26c46be5c9a038e52931e7a067066b4d1fa3cbf08f720481f8466d` | `weed` "version 30GB 4.56 604d39101 linux amd64"; `curl` 8.23.0 |

SeaweedFS ran as in `../s3-server/run.sh`: `weed mini -dir=/data -s3.config=/cfg/s3-config.json -bucket=lab-bucket
-s3.domainName=t200-l12-weed -master.telemetry=false`, with `../s3-server/s3-config.json` mounted read-only (two
identities whose keys are labels, not credentials). Presigned URLs are masked in the outputs (signature, date); the
live URLs passed to `curl` went through `.urls.tmp`, which `run.sh` deletes.

**Downloads:** none.

## Results

| Case | Result | Raw output |
|---|---|---|
| B1a: step-8 code, `onconnect` calls `subscribe()` again | Delivery restored: `PUBSUB NUMSUB` → `news` 1 from Bun and from `redis-cli`, `publish` → 1 receiver. But the listener ran **twice** for every message after the restart (`after-restart` and `later` each logged twice, while `publish` counted 1 receiver) | `out/b1-redis.txt:23, 25, 33–36, 40–43, 46`; `out/b1-host.txt:3–9` |
| B1b: control, no re-subscribe | As in the original R5: `onconnect` ran, `connected` was `true`, `NUMSUB` `news-ctl` 0, `publish` → 0, no message after the restart | `out/b1-redis.txt:22, 32–33, 36, 40, 46` |
| B1c: `onconnect` calls `unsubscribe()` then `subscribe()` | `unsubscribe()` resolved `undefined`, `subscribe()` resolved 1; `NUMSUB` `news-c` 1; each later message delivered once | `out/b1-redis.txt:21, 26, 29, 33, 37, 44, 46` |
| B2: `stat()` then `slice(size - 4)` | `stat()` size 15; `slice(11).text()` and `slice(11, 15).text()` → `"edFS"`; `s3.size()` then `slice(11)` → the same; a 1,000-byte binary object: `slice(996)` and `slice(996, 1000)` → the last 4 bytes; `file().size` stayed `NaN` after `stat()` on the same `S3File`; control `slice(-4)` → `InvalidRange` again | `out/b2-s3.txt:5–17` |
| B3: upload with the presigned `POST` URL | The `POST` URL's signature differed from the `GET` and `PUT` URLs built in the same second (same `X-Amz-Date`). `curl -X POST --data-binary` with it → `405` `MethodNotAllowed` "The specified method is not allowed against this resource." from SeaweedFS; nothing stored (`exists` `false`, `NoSuchKey`). The same URL used for `PUT` or `GET` → `403` `SignatureDoesNotMatch`, still nothing stored | `out/b3-post-presign.txt:6–7, 10, 18–19, 22–24, 28–29, 32–33, 40–42` |

Reading of the B1 counts (analysis, not a separate measurement): the server side had one subscription per connection
(`CLIENT LIST` in `out/b1-host.txt:11–15` shows `sub=1` on exactly two connections and `sub=0` on the rest), so the double
delivery happened inside the client: the second `subscribe()` added a second listener beside the one kept from before
the restart. Whether passing the same function object both times avoids the duplicate was not run.

B3 holds for SeaweedFS 4.56 only; AWS S3 and MinIO were not tried. A `405` does not show whether SeaweedFS checked the
signature first.

## Files

| File | What it is |
|---|---|
| `run.sh` | Records versions, creates `t200-l12-net`, `t200-l12-redis` and `t200-l12-weed`, waits for port 8333, runs the smoke (stops on failure), then B1 (restarts Redis when the script prints `RESTART-NOW`, runs `redis-cli` at `HOST-CHECK-NOW`), B2 and B3, saves the server logs, removes `t200-l12-*` |
| `b1-redis.ts` | B1a, B1b, B1c against `redis://t200-l12-redis:6379` |
| `s3-b2-b3.ts` | Modes `smoke`, `b2`, `b3-presign`, `b3-check` against `http://t200-l12-weed:8333` |
| `out/stage1-smoke/` | The passing `bash run.sh smoke` run (versions, smoke, ready, server log, console) |
| `out/superseded/smoke-1-version-check/` | The first smoke: it checked `bun --version` for `1.4.5+a7733435c`, but `--version` prints `1.4.5` (the revision string comes from `--revision`), so it stopped; every step had exit 0. Kept, not used |
| `out/versions.txt` | Full run: date, Docker version, image digests and sizes, `weed version`, `curl --version` |
| `out/smoke.txt` | Full run: `bun --version`, `bun --revision`, Redis `PING`, one S3 write and read |
| `out/ready.txt` | First answer of port 8333 (unsigned `GET /` → `403`) and the clean-up check |
| `out/b1-redis.txt` | B1, the Bun script's log |
| `out/b1-host.txt` | B1, the host side: `docker restart`, `redis-cli PUBSUB NUMSUB` and `CLIENT LIST` after the restart, the Bun container's exit code (0) |
| `out/b1-redis-server.txt` | B1, the Redis server log (start, shutdown, restart) |
| `out/b2-s3.txt` | B2 |
| `out/b3-post-presign.txt` | B3 |
| `out/weed-server.txt` | The SeaweedFS log of the full run (the `slice(-4)` range error at line 168) |
| `out/run-all.console.txt` | Console of `bash run.sh` (empty: no error) |
| `out/review-urls.txt` | Review step: `validate-knowledge.mjs --urls` run on a temporary copy holding only the two changed docs (the full-repo `pnpm run validate-docs-urls` did not finish within 600 s and was stopped). 14 of 15 URLs answered; the one `warn` is the example host `d2-minio`, which never existed. The 3 `TI-7` failures come from the copy having no `index.md` files |
