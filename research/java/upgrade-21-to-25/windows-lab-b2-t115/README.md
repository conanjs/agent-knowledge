# Lab folder `round-1203\b2-t115`: the raw files behind `../out/` (T-115)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b2-t115\`, the lab folder of tracker item T-115 (upgrading services from JDK 21 to JDK 25), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/java/upgrading-21-to-25.md` (§1 to §12; notes `[^lab]`, `[^win21]`, `[^win25]`, `[^lin21]`, `[^lin25]`, `[^xlin]` and the JDBC references). Runs: 2026-12-03, 02:42 to 03:21 UTC (file times), Windows 11 x64 native (Smart App Control off, Git Bash 2.56.0) with the Temurin 21.0.13.1+2 and 25.0.5.1+2 Windows x64 zips, and Docker Desktop 29.9.2 linux/amd64 with the pinned `eclipse-temurin:21` and `:25` images. Other jobs shared the machine, so no time in these files is evidence.

`../out/` holds the outputs the doc quotes, with the work, source and JDK folders written `<work>`, `<src>` and `<jdk>`; they come from the lab's `final/` run. This folder holds what the lab wrote, unscrubbed.

| Path in `out.tar.gz` (158 files, 9.3 MB unpacked) | What it is |
|---|---|
| `final/` | The run the doc quotes: `win-21/`, `win-25/`, `linux-21/run/`, `linux-25/run/`, `cross-win/`, `cross-linux/`, `jdbc-linux-*.txt`, and each run's console log `final/*.log`; only the files that differ from `../out/` or are not there (the JFR recordings `*.jfr`, `dyn-load.txt`, `aot-load.txt`, `jlink-help.txt`, the `jstat` app logs) |
| `run-win-21/`, `run-win-25/`, `run-win-*.log`, `ctr-21/`, `ctr-25/`, `ctr-*.log`, `cross-win/` | The first native and container runs, before the final one |
| `jdbc-win/initdb.txt`, `jdbc-win/pg.log`, `jdbc-win.txt` | The native JDBC fixture run (`../fixtures-jdbc-native.ps1`) against PostgreSQL on Windows |
| `timing-check/` | A trial of `../timing/timing.sh` before the quiet run of T-177 (`../windows-lab-w2-t177/`); not evidence |
| `download/OpenJDK25U-jdk_x64_windows_hotspot_25.0.5.1_2.zip.sha256.txt` | The checksum file published with the Temurin 25 zip |

Already in the repository, so not copied again: 214 files of `final/`, `run-win-*`, `ctr-*` and `timing-check/` that are byte for byte the same as files in `../out/` and `../processor/`.

How to re-run: `knowledge/java/upgrading-21-to-25.md` §1 (`run.sh`, `container.sh`, `cross.sh`, `container-cross.sh`, `fixtures-jdbc.sh`, `fixtures-jdbc-native.ps1` in `..`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `jdk/jdk-25.0.5.1+2/` (431 files, 304 MB), `download/OpenJDK25U-jdk_x64_windows_hotspot_25.0.5.1_2.zip` and `download/postgresql-42.7.8.jar` (2 files, 142 MB) | Third-party runtime and downloads (the Temurin 21 JDK came from `D:\Company\labs-windows\native-java\jdk\`) | Download the Temurin 25.0.5.1+2 Windows x64 zip from adoptium.net and check it against the `.sha256.txt` kept here; pgJDBC 42.7.8 from Maven Central |
| The `jlink` runtime images in every run folder (636 files, 650 MB) | Copies of JDK modules made by `jlink` | `run.sh` step 18 makes them again |
| The CDS archives `*.jsa` (11 files, 3.2 MB) and AOT caches `*.aot` (5 files, 55 MB) | Regenerable from the JDK and the lab's jar | `run.sh` step 17 and `cross.sh` make them again |
| Compiled classes, jars and other build output in every run folder (728 files, 112 MB) | Build output | `run.sh` compiles `../UpgradeLab.java` and `../processor/` again |
