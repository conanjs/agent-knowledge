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
