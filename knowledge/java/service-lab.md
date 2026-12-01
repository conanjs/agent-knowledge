---
schema: knowledge-doc/v1
type: how-to
topic: java
status: verified
applies-to: ["Temurin 21.0.13+9", "pgJDBC 42.7.8", "PostgreSQL 18.7", "JMH 1.37", "Docker Linux containers, Bash on the host"]
last-updated: 2026-12-01
last-verified: 2026-12-01
tags: [lab, reproducibility, java, jdbc, jfr, jmh]
---

# Run the Java and JDBC labs without touching an application database

## Summary
**TL;DR:** One command compiles real Java 21 code, forces thread interleavings, reads back a JFR recording and runs JDBC against two independent connections to a throwaway PostgreSQL. A second command runs the JMH timing. Nothing reads a database address from the environment. ✅[^run][^core][^jdbc][^benchr]

**Use this when:** you want to re-check a claim in the Java docs, or try a counter-example before applying a performance or concurrency change.

## Goal & prerequisites
Work from the repository root that contains `research/java/service-practices/`. You need Bash, a **local** Docker engine, and `curl` on the host for the JDBC and JMH steps. No JDK or PostgreSQL install on the host. The first run may need network access to pull images; the JDBC step downloads the pgJDBC 42.7.8 JAR to a temporary folder and checks its SHA-256 before use. Versions are pinned for reproducibility, not as an upgrade recommendation. ✅[^run][^docker][^release]

## Steps
1. Run the plain-Java labs (no database):
   ```sh
   bash research/java/service-practices/run.sh core
   ```
   The runner compiles with `javac --release 21`, runs `LanguageLab`, `PagingLab`, `AsyncLab` and `PracticesLab`, then reads the recording with `jfr summary`. No preview flags. ✅[^javac][^jfr][^run]
2. Run the JDBC lab:
   ```sh
   bash research/java/service-practices/run.sh jdbc
   ```
   PostgreSQL listens only on `127.0.0.1` inside an isolated network namespace; the JDK container joins that namespace. The runner creates a non-superuser role for the test and publishes no host port. ✅[^run][^docker]
3. To get one pass/fail for both, use `all` instead of `core` or `jdbc`. Read the exit code and the version lines before comparing numbers; any failed assertion fails the command. ✅[^run][^core][^jdbc]
4. To **time** lookups after correctness passes:
   ```sh
   bash research/java/service-practices/bench.sh
   ```
   It downloads four JARs with pinned checksums, then runs JMH in a container with no network. The results table and its limits are in [measuring Java work](measuring-java-work.md). `all` does not run this benchmark. ✅[^benchr][^run]

## Verify
Run on **2026-12-01**, Linux arm64: Temurin **21.0.13+9**, pgJDBC **42.7.8**, PostgreSQL **18.7**. `core` printed **36** lines starting with `PASS`, two `OBSERVED` lines, and one `jfr summary` line showing `lab.LookupWork` with **1** event; `jdbc` printed **9** `PASS` lines. A line count does not replace reading what each line checks. ✅[^core][^jdbc][^run]

| Line to look for | What it actually checks |
|---|---|
| `OBSERVED get() calls: stream skip/limit=990010, subList copy=10` | Work done for one offset page in memory; the first number is JDK behaviour, not an API promise |
| `keyset page [12,11] keeps the timestamp tie` and `token still works after its anchor row is deleted` | In-memory keyset paging over a total order |
| `cancel(true): CompletableFuture task not interrupted, executor Future task interrupted` | The two cancellation behaviours |
| `removing b during for-each: no CME and c is silently skipped` | Fail-fast iteration is best effort |
| `forced interleaving: volatile=1 atomic=2` | Both threads read before either wrote; not a race probability |
| `fetchSize=7 autoCommit=false named portals=1` / `autoCommit=true named portals=0` | Same fetch size and sum (325); only the server-side cursor differs |
| `two empty pre-checks, one database claim` and `23505 then rollback undoes first insert as well` | The constraint decides the race; rollback leaves no partial insert |

## Troubleshooting
| Symptom | Likely cause | What to do |
|---|---|---|
| `core` or `all` printed no Java version (`jdbc` never prints one) | Docker not running, wrong (remote) context, or the pinned image cannot be pulled | Check `docker version` on a local context; never point the lab at a live database |
| Driver or JMH JAR checksum mismatch | Corrupt download or a different artifact | Stop, compare with the publisher's release, download again; do not remove the check |
| `BrokenBarrierException`, timeout, wrong portal count | A task never reached the barrier, the server did not answer, or a version or mode differs | Read the first error, the versions, and the auto-commit / result-set type / fetch-size settings; do not raise timeouts without limit or delete assertions |

## Rollback
Each run removes its containers and their data, and deletes downloaded JARs. Pulled images stay in the Docker cache for later runs. If the host crashes before cleanup, remove only the lab containers you can identify; do not run a machine-wide prune. ✅[^run][^docker]

## Takeaways
- Check data and race outcomes before comparing speed. The labs do not measure production latency, network failover, or the defaults of other pools and ORMs.

## Verification status
- Verified: 8 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- [The javac Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html) — Oracle, JDK 21. Backs: `--release`. [^javac]
- [The jfr Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html) — Oracle, JDK 21. Backs: reading recordings. [^jfr]
- [docker container run](https://docs.docker.com/reference/cli/docker/container/run/) — Docker, living. Backs: network, mounts, `--rm`. [^docker]
- [PostgreSQL JDBC Driver 42.7.8 Released](https://jdbc.postgresql.org/changelogs/2025-09-18-42.7.8-release/) — pgJDBC, 2025. Backs: pinned driver version. [^release]
- [run.sh](../../research/java/service-practices/run.sh) — commands, image digests, driver SHA-256, cleanup. [^run]
- [bench.sh](../../research/java/service-practices/bench.sh) — JMH runner, separate from functional checks. [^benchr]
- [PracticesLab.java](../../research/java/service-practices/PracticesLab.java), [LanguageLab.java](../../research/java/service-practices/LanguageLab.java), [PagingLab.java](../../research/java/service-practices/PagingLab.java), [AsyncLab.java](../../research/java/service-practices/AsyncLab.java) — plain-Java assertions. [^core]
- [JdbcBoundaryLab.java](../../research/java/service-practices/JdbcBoundaryLab.java) — SQL fixture, two connections, row counts. [^jdbc]

## Related
- [Java decision map](decision-map.md)
- [PostgreSQL lab for plans, replication and recovery](../postgresql/reproduce-lab.md)
