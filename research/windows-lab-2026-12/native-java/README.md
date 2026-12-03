# Lab folder `native-java`: native Windows re-runs of the Java and PostgreSQL labs (2026-12-02)

Copied on 2026-12-03 from `D:\Company\labs-windows\native-java\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The folder serves three tracker items, so it stays whole here instead of being split across their research folders. It is the native twin of `../jvm-go/` (the container runs).

All runs: 2026-12-02, 16:35 to 17:35 UTC (file times), Windows 11 x64 native with Smart App Control off: Temurin 21.0.13.1+2 from the Windows x64 zip (`jdk/`), PostgreSQL 16.13, 17.12, 18.3, 18.7 and 19.0 from EDB's Windows x64 binary zips (`pg/<version>/`), each server with its own data folder, trust authentication and `127.0.0.1` only (`scripts/pg-servers.ps1`).

## What ran, and what it backs

| Folder | What ran | Research folder with the committed outputs | Backs | Tracker |
|---|---|---|---|---|
| `t99/` (`scripts/t99-native.ps1`), servers `pglab16` to `pglab19` and `pg2pc16` to `pg2pc19` (with `max_prepared_transactions=5`) | `research/postgresql/concurrency-lab` natively, in the order of the x86-64 container run | `research/postgresql/concurrency-lab/out-win64/` | `knowledge/postgresql/locking-deep-dive.md`, `transactions-and-isolation-deep-dive.md`, `advisory-locks.md` (their Windows x64 run) | T-99 |
| `t98/` (`scripts/t98-native.ps1`), server `jdbc187` (PostgreSQL 18.7 on port 5432) | The `core` and `jdbc` commands of `research/java/service-practices/run.sh` by hand (`native-*.txt`), then `run.sh` itself under Git Bash 2.56.0 as written and with `MSYS_NO_PATHCONV=1` (`gitbash-*.txt`), and a JFR recording of the core run (`work-core/work.jfr`) | none: the doc quotes the values | `knowledge/java/jdbc-transactions-and-paging.md`, `service-lab.md` | T-98 (and the Git Bash failure fixed by T-156) |
| `t64/` (`scripts/t64-native.ps1`) | JMH 1.37 `LookupBench` with the current and the earlier settings, a tiny functional run of each (`tiny-*.txt`), then the quiet runs, alone on the machine (17:28 to 17:35 UTC) | `research/java/service-practices/out/jmh-win64-2026-12-02*.txt` (`quiet-*.txt`) | `knowledge/java/measuring-java-work.md` | T-64 |
| `logs/` | `initdb`, `pg_ctl` and server logs of the nine servers; `start-1.txt`, the first start | | | |

## Files

- Plain files: `scripts/pg-servers.ps1`, `scripts/t64-native.ps1`, `scripts/t98-native.ps1`, `scripts/t99-native.ps1`.
- `out.tar.gz` (47 files, 347 KB unpacked): `logs/`, `t64/tiny-*.txt`, `t98/*.txt`, `t98/work-core/work.jfr`, `t99/lab/package-lock.json`, `gnupg/adoptium.asc` (Adoptium's public key, used to check the JDK zip's `.sig`), and the checksum and signature files published with the downloads (`download/jdk/*.sha256.txt`, `*.sig`, `download/pg/*.sha256`); paths as in the lab folder.

Already in the repository, byte for byte, so not copied again: `t64/quiet-*.txt` and `t64/src-current/LookupBench.java` (in `research/java/service-practices/`), `t99/idle-repeat.txt` and the lab's copy of the concurrency lab in `t99/lab/` with its `out-win64/` (in `research/postgresql/concurrency-lab/`). Two files of the lab differ from the current versions there and are kept here as plain files: `t64/src-baseline/LookupBench.java` (the earlier settings; CR-LF line endings; the LF version was committed in 944b0ac) and `t99/lab/compare-runs.mjs` (first committed in 31501a0; `research/postgresql/concurrency-lab/compare-runs.mjs` is a later edit).

## How to re-run

`pwsh -NoProfile -File scripts/pg-servers.ps1 init`, then `start`; then `scripts/t99-native.ps1`, `scripts/t98-native.ps1 core|jdbc <output file>` and `scripts/t64-native.ps1 current|baseline <output file>` (usage at the top of each script; `t64` alone on the machine); `pg-servers.ps1 stop` at the end. The scripts expect the JDK, the PostgreSQL binaries and the data folders under `D:\Company\labs-windows\native-java`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `data/` (nine PostgreSQL clusters, 9,488 files, 477 MB) | Database data directories | `scripts/pg-servers.ps1 init` |
| `pg/` (PostgreSQL 16.13, 17.12, 18.3, 18.7 and 19.0 unpacked, 86,379 files, 4.0 GB), `jdk/` (Temurin 21.0.13.1+2 unpacked, 490 files, 344 MB) | Third-party runtimes | Unpack the zips below |
| `download/` zips (6 files, 1.7 GB): `OpenJDK21U-jdk_x64_windows_hotspot_21.0.13.1_2.zip` and `postgresql-<version>-windows-x64-binaries.zip` for the five versions | Downloads | From adoptium.net and EDB's PostgreSQL binaries page; check them with the `.sha256`, `.sha256.txt` and `.sig` files kept here (`gpg --import gnupg/adoptium.asc`, then `gpg --verify`) |
| `gnupg/` except `adoptium.asc` (7 files, 2 KB: agent sockets, keyring, trust database, an empty `private-keys-v1.d`) | The lab's GnuPG home folder | `gpg --homedir gnupg --import gnupg/adoptium.asc` |
| `t64/classes-*/` (JMH-generated sources, `BenchmarkList`, classes), `t64/deps/*.jar`, `t98/work-*/*.class`, `t99/lab/node_modules/` (5,008 files, 28 MB) | Build output and a package cache | `scripts/t64-native.ps1` and `t98-native.ps1` compile again; `npm ci` in `t99/lab` |
