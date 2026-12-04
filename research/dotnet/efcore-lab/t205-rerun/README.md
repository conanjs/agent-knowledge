# T-205 re-run: the PostgreSQL migration race with only the client OS changed (2026-12-04)

**What.** The three-instance `Database.Migrate()` race of `../postgres/lock-race.sh`, with one build of the T-175 migrations app (`../postgres/migr-pg`: `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.4, EF Core 10.0.15, `net10.0`, framework-dependent) run on .NET runtime 10.0.12 twice: natively on Windows 11, and in a Linux container. Both passes used the same files, the same runtime version and one fresh cluster of the same PostgreSQL 18.7 build. Three runs per pass, alternating.

**Why.** T-205 (scope extension from the coordinator): `knowledge/ef-core/applying-migrations.md`, the paragraph "The same race on Npgsql 11.0.0", said the failure belongs to the provider and EF Core, "not to the client's operating system (analysis, ours) ⚠️ unverified". The two earlier passes differed in more than the OS: 10.0.4 natively on Windows (`../out/postgres/lock-race-*.txt`) and 11.0.0 in a Linux container (`../out/postgres-npgsql11/lock-race-*.txt`). This run changes only the client's OS, and with it the client's path to the server (loopback on Windows, Docker Desktop's `host.docker.internal` from the container, as in the T-181 pass).

**Estimate** (written before the main run). The smoke test took about a minute. Each race run waits about 15 s (the 10 s pause plus fixed waits); 3 runs per pass, two passes, one build: about 5 minutes.

## Versions

| Item | Value |
|---|---|
| Host | Windows 11 Pro, `Microsoft Windows [Version 10.0.26300.9974]`, x64, Git Bash, Docker Desktop with WSL 2 (`out/versions.txt:1`) |
| Build | On the host, .NET SDK 10.0.401 (`out/versions.txt:2`), `dotnet build -c Release`, offline: its only `--source` was the T-175 lab's NuGet folder (`D:\Company\labs-windows\round-1203\b3-ef-pg\nuget`, the packages that pass downloaded and verified on 2026-12-03). `out/build.txt`: 0 warnings, 0 errors. The deps file names `Npgsql.EntityFrameworkCore.PostgreSQL/10.0.4` and `Microsoft.EntityFrameworkCore/10.0.15` (`out/build-files.txt:6–7`); `Npgsql.dll`, `Npgsql.EntityFrameworkCore.PostgreSQL.dll`, `Microsoft.EntityFrameworkCore.dll` and `Microsoft.EntityFrameworkCore.Relational.dll` (`out/build-files.txt:2–5`) have the same SHA-256 as in the T-175 pass's build folder (`D:\Company\labs-windows\round-1203\b3-ef-pg\work\migr-pg-bin`, checked with `sha256sum` on 2026-12-04; that folder is not in the repo) |
| Windows client | `dotnet` on the host, `Microsoft.NETCore.App 10.0.12` (`out/versions.txt:5`), server at `127.0.0.1` |
| Linux client | `mcr.microsoft.com/dotnet/runtime:10.0.12@sha256:b89586dc17781f25531909993658aa8161205ae38b8cec8847df4a8221a403d5` (index digest; its linux/amd64 manifest is `sha256:5b280fe869ce058778531aa13d9a3ddf1efa0e889524904753da6fc48aada91e`, 83149168 bytes compressed, 299766152 bytes as stored, `out/image-pull.txt`): Ubuntu 24.04.5 LTS, x86_64, `Microsoft.NETCore.App 10.0.12` (`out/versions.txt:8–10`); the lab folder mounted at `/lab`, server at `host.docker.internal` |
| Server | PostgreSQL 18.7, the native Windows build in `D:\Company\labs-windows\native-java\pg\18.7\pgsql\bin` (`out/server.txt:1`), a fresh cluster with the T-175 settings (`listen_addresses = '127.0.0.1'`, trust authentication, `log_line_prefix = '%m [%p] %a '`) on port 55486 |

**Download:** the runtime image above, pulled on 2026-12-04 from mcr.microsoft.com (`out/image-pull.txt`). Nothing else: no NuGet package was fetched (the build's only source was the local folder).

## Commands

```bash
PGBIN=/d/Company/labs-windows/native-java/pg/18.7/pgsql/bin NUGET_SRC=/d/Company/labs-windows/round-1203/b3-ef-pg/nuget sh smoke.sh > out/smoke.txt 2>&1
PGBIN=/d/Company/labs-windows/native-java/pg/18.7/pgsql/bin NUGET_SRC=/d/Company/labs-windows/round-1203/b3-ef-pg/nuget sh run.sh 3 > out/console.txt 2>&1
```

`run.sh` copies `../postgres` to a scratch folder (`$TEMP/t205-ef-os`), records the versions, builds once, starts the cluster, then runs `lock-race.sh` (unchanged) three times per pass: Windows run 1, Linux run 1, Windows run 2, and so on. The Linux runs are `docker run --rm --name t205-ef-lin<n>`. It stops the server, writes `out/lock-race-summary.txt`, and copies the outputs and the server log here. Containers: `t205-ef-versions`, `t205-ef-smoke` and `t205-ef-lin1` to `t205-ef-lin3`, all `--rm`.

## Results

| Pass | Run | Exit codes (app1, app2, app3) | The instance that failed | History afterwards |
|---|---|---|---|---|
| Windows | 1 | 0, 0, 1 (`out/lock-race-win-1.txt:9–11`) | `app3`: applied `Initial`, then `42701: column "Rating" of relation "Blogs" already exists` (`:46`) | both migrations once, `10.0.15` (`:49–50`) |
| Linux | 1 | 0, 1, 0 (`out/lock-race-lin-1.txt:13–15`) | `app2`, the same line (`:40`) | the same (`:55–56`) |
| Windows | 2 | 1, 0, 0 (`out/lock-race-win-2.txt:9–11`) | `app1` (`:27`) | the same (`:49–50`) |
| Linux | 2 | 0, 0, 1 (`out/lock-race-lin-2.txt:13–15`) | `app3` (`:50`) | the same (`:55–56`) |
| Windows | 3 | 1, 0, 0 (`out/lock-race-win-3.txt:9–11`) | `app1` (`:27`) | the same (`:49–50`) |
| Linux | 3 | 0, 1, 0 (`out/lock-race-lin-3.txt:13–15`) | `app2` (`:41`) | the same (`:55–56`) |

- In every run the instance that failed was the one that applied `Initial`; of the other two, one applied `AddRating` and one logged `No migrations were applied.` (`out/lock-race-summary.txt`).
- So with the provider, EF Core and runtime held fixed, the failure appeared in 3 of 3 runs from Windows and 3 of 3 from Linux: the client's operating system did not decide it.
- The Linux client printed `Cannot load library libgssapi_krb5.so.2` and `Error: libgssapi_krb5.so.2: cannot open shared object file …` (12 lines in each Linux output, none in the Windows outputs): the runtime image has no Kerberos library, which Npgsql tries to load. With trust authentication every command still went through; the race lines are the same as on Windows.

## Files

| File | What |
|---|---|
| `smoke.sh`, `out/smoke.txt` | The smoke test: the offline build, a cluster on port 55487, one `reset` from the host and one from the container, both exit 0 |
| `run.sh` | The exact commands of the run |
| `out/image-pull.txt` | The image pull and its digest |
| `out/versions.txt`, `out/server.txt` | Host and container versions; the server's version |
| `out/build.txt`, `out/build-files.txt` | The build output; hashes of the app and package assemblies and the package versions in the deps file |
| `out/lock-race-win-<n>.txt`, `out/lock-race-lin-<n>.txt` | `lock-race.sh` output per run and pass |
| `out/lock-race-summary.txt` | Exit codes, migration lines, errors and the final history of every run |
| `out/console.txt`, `out/pg.log` | `run.sh`'s own output (server start and stop); the server log |
