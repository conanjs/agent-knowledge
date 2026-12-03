---
schema: knowledge-doc/v1
type: how-to
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18.3 and 19.0 official Docker images", "Bash and Docker; measured on Linux arm64 containers"]
last-updated: 2026-12-03
last-verified: 2026-12-01
tags: [lab, reproducibility, explain, concurrent-sessions, backup, replication]
---

# Rerunning the PostgreSQL tests in a throwaway cluster

## Summary
**TL;DR:** One command builds an empty database, generates fake data, runs checks with pass/fail conditions, reads plans, and replicates and recovers into another cluster. The script takes no database URL, mounts no data directory from the host and opens no network port. ✅[^runner][^docker]

**Use this when:** rechecking a conclusion before you use it in a design, or comparing it against a supported PostgreSQL version.

## Goal & prerequisites
Work from the root of the knowledge repository, which holds `research/postgresql/application-lab/`. You need Bash, a running Docker, and the ability to pull the official images if the machine does not have them yet; `psql`, `pg_ctl`, `pg_dump`, `pg_restore`, `pg_basebackup`, `dblink` and `btree_gist` run **inside** the image. Results were recorded on 2026-12-01 (UTC+7, seven hours ahead of UTC), on two Debian Linux arm64 builds. 18.3 was chosen to reproduce the measurement, **not** as a recommendation to deploy an old patch release; the base manual was read on the 18.7 branch and checked against release 19.0. ✅[^runner][^image][^versions][^releases]

## Steps
1. From the repository root, run the 18.3 build, pinned by the image digest instead of `latest`:
   ```sh
   bash research/postgresql/application-lab/run.sh postgres@sha256:69e8582b781cb44fa4557b98ed586fe68361e320d9b12f9707494335634f4f3d
   ```
2. Run the 19.0 build separately with the same SQL; a branch only for 19 also checks the command that waits for standby replay:
   ```sh
   bash research/postgresql/application-lab/run.sh postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e
   ```
3. Read the `version()` line and the exit code before comparing any numbers. `core.sql` loads 110,000 rows; `dblink` creates a real backend B and moves on to the next step only after the previous command has finished. `planner-and-ddl.sql` compares the two kinds of plan, statistics, migrations and privileges. `specialist.sql` checks the specialized structures. `boundary-contracts.sql` checks mixed keys, null values, late commits and expired job claims. `run.sh` restores the dump, runs PostgreSQL processes with separate data directories, then checks the subscription with a separate database. Each run starts from a fresh state. ✅[^core][^ddl][^special][^edges][^runner]

## Verify
Both commands must return exit code **0**. Merge stderr into the output (`2>&1`) and count the lines that contain `PASS`: the 18.3 build has 56, the 19.0 build has 57 because of the extra `WAIT FOR LSN` check. Five of those lines are `NOTICE`s that psql prints to stderr, so if you keep only stdout you count 51 and 52. The `EXPLAIN` lines are observations, **not** a requirement that the planner always choose one scan type. Below are the checkpoints that tell a data error apart from a normal difference in plans. ✅[^core][^ddl][^special][^edges][^runner][^record][^rerun]

| Checkpoint | Expected result on the fixture |
|---|---|
| Pagination + keys with equal timestamps | Both methods return `50000 … 49981`; after the write that cuts in, the offset page has `[104,103]` and the keyset page has `[103,102]`. |
| Isolation levels | Two different rows changed concurrently at `REPEATABLE READ` leave 0 doctors on call; the `SERIALIZABLE` schedule cancels one transaction with `40001`, leaving 1. |
| Schema changes and privileges | `NOT VALID` blocks new bad rows, and validation finds the old bad row; the reader role sees 0 rows before the policy and 1 after it. |
| Specialized SQL | The overlapping range gets `23P01`, the cycle is marked, only the February partition is read, and the materialized total goes `33 → 66` after the refresh. |
| Recovery | `110000:e3f2cf7b73f94a99d181754ecbf67d65` for the `feed` table on both sides; the copy recovered to the restore point has 42 while the primary no longer does. The checksum here compares test data; it is not a security signature. |
| Replication | Standby paused: 0 rows at the marker; after replay: 1. The subscriber of a tables-only publication receives inserts, updates and deletes; it does not pick up new columns or the current value of sequences by itself. |

## Troubleshooting
| Symptom | Likely cause | What to try |
|---|---|---|
| No `version()` line | Docker is not running, the image could not be pulled, or the cluster failed to initialize. | Run `docker version`, check free disk space and access to the registry; do not swap in a database that is serving traffic. |
| Same results, but different estimates or times | `ANALYZE` samples, and cache, architecture and system load can differ. | Compare the exact set of ids first, and only then the nodes, estimated/actual rows and loops. Do not use the time of one run as a production threshold. ✅[^stats] |
| `Timed out` while waiting for a replica or subscription, or an error during the restore | The target did not reach the state within the limit, or resources ran short. | Treat that run as a **failure**, read the first error, and rerun in an environment with enough resources; do not drop the replay or data checks. |

## Rollback
The script uses its own container, `--rm --network none`, with only a Unix socket and local authentication for the lab. On exit it removes **exactly the container it created**, including that container's anonymous volumes. No schema changes happen in any user database; the downloaded images may stay in the Docker cache. Do not carry this `trust` configuration over to a networked environment. ✅[^docker][^runner]

## Takeaways
- Reproduce the exact version and data first, then change one variable. Local results do not measure network speed, large-scale concurrent load, region failover time or production data.

## Verification status
- Verified: 6 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- [docker container run](https://docs.docker.com/reference/cli/docker/container/run/) — Docker, living. Backs: network isolation and --rm. [^docker]
- [postgres — Official Image](https://hub.docker.com/_/postgres) — Docker Official Images / PostgreSQL Docker Community, living. Backs: the image and initialization. [^image]
- [PostgreSQL 18.7 Documentation](https://www.postgresql.org/docs/18/index.html) — PostgreSQL Global Development Group, living. Backs: the manual version. [^versions]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — same author, 2026. Backs: version differences. [^releases]
- [Statistics Used by the Planner](https://www.postgresql.org/docs/18/planner-stats.html) — same author, living. Backs: estimates based on sampling. [^stats]
- [run.sh](../../research/postgresql/application-lab/run.sh) — isolation, dump/restore, physical standby, PITR, logical mirror and cleanup. [^runner]
- [core.sql](../../research/postgresql/application-lab/core.sql) — constraints, two snapshots and two backends. [^core]
- [planner-and-ddl.sql](../../research/postgresql/application-lab/planner-and-ddl.sql) — plans, statistics, migrations and an ordinary role. [^ddl]
- [specialist.sql](../../research/postgresql/application-lab/specialist.sql) — specialized data and checks. [^special]
- [boundary-contracts.sql](../../research/postgresql/application-lab/boundary-contracts.sql) — null and mixed keys, the watermark, and lease reassignment. [^edges]
- [Verification record](../../research/postgresql/application-lab/verification.md) — observed figures per version, the points fixed after review, and the limits. [^record]
- Review lab on 2026-12-01 — reran the two commands in Steps on a copy of the lab folder (only adding `--name` to the container), Docker on macOS arm64, the pinned 18.3 and 19.0 images: both exited 0; `grep -c PASS` on the merged `2>&1` output gave 56 and 57, stdout only (`grep -c '^PASS'`) gave 51 and 52; the `feed` checksum and the checkpoints in the Verify table matched. Backs: Verify. [^rerun]

## Related
- [Map by question](field-map.md)
- [Performance analysis](query-performance.md)
