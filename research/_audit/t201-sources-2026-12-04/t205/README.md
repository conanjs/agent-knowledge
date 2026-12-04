# T-205 source excerpts (2026-12-04)

**What.** The pinned sources behind the T-205 changes, one `.txt` per source: URL, ref, date read, the lines quoted and the exact lines, numbered as in the source.

**Why.** T-205 fixes consistency leftovers from T-202 (`research/_audit/t202-markers-2026-12-04/README.md`, "Follow-up on 2026-12-04"), plus the coordinator's scope extension: bring `knowledge/ef-core/applying-migrations.md`, `knowledge/dotnet/data/ado-net-deep-dive.md` and `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` back to `status: verified` only by a run, a pinned source, or a narrowed sentence.

**How.**
- GitHub files were fetched with `curl` from `https://raw.githubusercontent.com/<repo>/<ref>/<path>`; refs came from `gh api` (tags `nodejs/node` `v24.22.1`, `dotnet/runtime` `v10.0.12`; the newest commit touching each docs file). learn.microsoft.com pages were read from their GitHub repositories, as in the T-201 .NET excerpts. The man page was fetched from man7.org with `curl` (HTTP 200).
- `make-excerpts.py` writes every excerpt from the fetched files: `python -I make-excerpts.py <folder of fetched files> .`. The fetched full files are not committed (public at the pinned refs).
- Absence checks were run on the whole fetched files with `grep -c -i pool` (0 in `DbConnection.cs`, `DbCommand.cs`, `DbTransaction.cs`, `DbParameter.cs`), `grep -n "Dispose(bool"` (none in `DbConnection.cs`) and `grep -n -i pool` on `System.Data.Common.csproj` (only lines 208–209). The pool classes' locations come from `gh api repos/dotnet/runtime/git/trees/<v10.0.12 commit>?recursive=1`, whose listing was truncated, so it shows where the two `DbConnectionPool.cs` files are, not that no other exists; the csproj is what shows that `System.Data.Common` compiles none.
- No lab here; the runs are in `research/js-runtime/node-diagnostics-channel-2026-12-04/t205-rerun/` and `research/dotnet/efcore-lab/t205-rerun/`.

## Claims and results

| Doc and claim (before) | Result | Excerpts |
|---|---|---|
| `knowledge/dotnet/data/ado-net-deep-dive.md` Summary: "Pooling, transaction rollback on dispose and parameter handling are provider features" (unverified) | ✅ The base classes leave `Open`, `Close`, `Commit`, `Rollback`, `ExecuteNonQuery`, `ExecuteScalar`, `ExecuteDbDataReader` and the parameter's `DbType`, `Direction`, `ParameterName` and `Value` abstract (`Precision`, `Scale` and `SourceVersion` are virtual, lines 46, 52 and 70 of `DbParameter.cs`, not quoted); `DbTransaction.Dispose(bool)` is empty; no base file mentions a pool; the ADO.NET docs (for the .NET Framework providers) say pooling is handled differently per provider (OLE DB session pooling, the ODBC Driver Manager, the Oracle provider) and placeholders and parameter types are provider-specific. Sentence kept, with the ODBC detail added | `runtime-*.txt`, `docs-adonet-*.txt` |
| Same doc §2: "real I/O, pooling and protocol work are in the provider (analysis, ours, from the defaults above)" (unverified) | ✅ As above; `DbConnectionPool.cs` sits in the ODBC and OLE DB libraries, and `System.Data.Common.csproj` compiles only `DbConnectionPoolKey.cs` | `runtime-*.txt`, `docs-adonet-connection-pooling.txt`, `docs-adonet-oledb-odbc-oracle-pooling.txt` |
| Same doc §3.2 "Real providers close on dispose" and §6 "providers do" (no marker) | Corrected: the sources back SqlClient, OLE DB and Oracle only, and the lab's own provider stayed open | `docs-adonet-oledb-odbc-oracle-pooling.txt` (lines 21, 47) |
| `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` §3: "Exit 137 is 128 + 9, a `SIGKILL`" (label "analysis, ours") | ✅ Node.js docs: a fatal signal gives 128 plus the signal number; signal(7): `SIGKILL` is 9 | `node-doc-process-exit-codes.txt`, `man7-signal7.txt` |
| Same doc §5: `exec`, `execFile` and `fork` publish `child_process` (unverified, inferred) | ✅ by the T-205 run; the source shows the two channels and the call chain, and a grep of all 376 `lib/**/*.js` files at the tag found no other channel named for child processes (native code not searched) | `node-internal-child_process.txt`, `node-child_process.txt`, `node-doc-diagnostics_channel-child_process.txt`, `node-lib-channel-grep.txt` |
| `knowledge/ef-core/applying-migrations.md` Trade-offs: "a bundle or script once per deployment, or `Migrate()` from a single instance, does not depend on the lock at all" (unverified) | Corrected (narrowed): scripts are outside the lock (`applying.md:444`); the lock's documented job is to keep concurrent instances from corrupting the database (`:435`); the lab's single `Migrate()` applied both migrations | `ef-docs-applying.txt` |

## Files

| File | Source | Lines quoted |
|---|---|---|
| `node-internal-child_process.txt` | nodejs/node v24.22.1 `lib/internal/child_process.js` | 67–69, 285, 337–341, 385, 426–428, 455–457, 480–482, 489–491 |
| `node-child_process.txt` | nodejs/node v24.22.1 `lib/child_process.js` | 125, 174–175, 234–238, 326, 349, 805–813, 884 |
| `node-doc-diagnostics_channel-child_process.txt` | nodejs/node v24.22.1 `doc/api/diagnostics_channel.md` | 1476–1502 |
| `node-doc-process-exit-codes.txt` | nodejs/node v24.22.1 `doc/api/process.md` | 4614–4620 |
| `man7-signal7.txt` | man7.org `signal(7)`, Linux man-pages 6.19 | 405–414, 427, 741 (HTML lines, tags removed) |
| `runtime-DbConnection.txt` | dotnet/runtime v10.0.12 `System.Data.Common/.../DbConnection.cs` | 11, 51, 90, 105–109, 141, 320 |
| `runtime-DbCommand.txt` | same, `DbCommand.cs` | 11, 105–109, 223–225 |
| `runtime-DbTransaction.txt` | same, `DbTransaction.cs` | 9, 21, 41–43, 51 |
| `runtime-DbParameter.txt` | same, `DbParameter.cs` | 9, 16, 23, 32, 78 |
| `runtime-System.Data.Common-csproj.txt` | same, `System.Data.Common.csproj` | 208–209 |
| `docs-adonet-connection-pooling.txt` | dotnet/docs `docs/framework/data/adonet/connection-pooling.md` | 7–9, 21–27 |
| `docs-adonet-oledb-odbc-oracle-pooling.txt` | dotnet/docs `.../ole-db-odbc-and-oracle-connection-pooling.md` | 11–13, 21, 25–27, 31–33, 47 |
| `docs-adonet-configuring-parameters.txt` | dotnet/docs `.../configuring-parameters-and-parameter-data-types.md` | 30, 41 |
| `ef-docs-applying.txt` | dotnet/EntityFramework.Docs `entity-framework/core/managing-schemas/migrations/applying.md` | 22–29, 433–444 |
| `node-lib-channel-grep.txt` | nodejs/node v24.22.1, every `lib/**/*.js` (376 files, tree listing not truncated) | `grep` output: channels with `child_process` in the name, and every `dc.channel(` / `dc.tracingChannel(` call |
| `out-validate-docs-urls.txt` | `pnpm run validate-docs-urls` after the change | — |
| `make-excerpts.py` | Writes the excerpts above (not the grep or the URL check) | — |
