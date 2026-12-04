# Writes one excerpt file per source: header, then the quoted lines numbered as in the fetched file.
# Usage: python -I make-excerpts.py <folder with the fetched files> <output folder>
import sys, os, io
src, out = sys.argv[1], sys.argv[2]
NODE = "Ref: tag v24.22.1 (tag object d01285110044365f0ad4fec24482a585646640e2, commit ce7aaf1cee78b8cf0ce17364260535c418d3ed26, 2026-10-20), the Node.js version of the lab"
RT = "Ref: tag v10.0.12 (commit 4271d88e0aebf3d04f188f1334c2220d80555ef6, 2026-08-21), the .NET runtime version of the ADO.NET lab (runtime 10.0.12)"
DOCS = "Ref: commit f513795f04edb537bf69455627736ac5c6eb3d93 (main on 2026-12-03T22:22:49Z, the pin of the T-201 .NET excerpts)"
def gh(repo, ref, path): return f"URL: https://github.com/{repo}/blob/{ref}/{path}"
items = [
 ("node-internal-child_process.txt", "node-lib-internal-child_process.js",
  ["Repository: https://github.com/nodejs/node", NODE, "File: lib/internal/child_process.js",
   gh("nodejs/node", "v24.22.1", "lib/internal/child_process.js"), "Date read: 2026-12-04",
   "Backs: the module's only diagnostics channels are `child_process` (published in the ChildProcess constructor) and the tracing channel `child_process.spawn` (start and end published in ChildProcess.prototype.spawn, error on a spawn failure)"],
  [(67,69),(285,285),(337,341),(385,385),(426,428),(455,457),(480,482),(489,491)]),
 ("node-child_process.txt", "node-lib-child_process.js",
  ["Repository: https://github.com/nodejs/node", NODE, "File: lib/child_process.js",
   gh("nodejs/node", "v24.22.1", "lib/child_process.js"), "Date read: 2026-12-04",
   "Backs: fork ends in spawn(); exec calls execFile, which calls spawn(); spawn() creates a ChildProcess and calls its spawn(); spawnSync takes another path (no ChildProcess)"],
  [(125,125),(174,175),(234,238),(326,326),(349,349),(805,813),(884,884)]),
 ("node-doc-diagnostics_channel-child_process.txt", "node-diagnostics_channel.md",
  ["Repository: https://github.com/nodejs/node", NODE, "File: doc/api/diagnostics_channel.md",
   gh("nodejs/node", "v24.22.1", "doc/api/diagnostics_channel.md"), "Date read: 2026-12-04",
   "Backs: the documented child_process channels and what the docs tie them to (`child_process.spawn()`)"],
  [(1476,1502)]),
 ("runtime-DbConnection.txt", "rt-DbConnection.cs",
  ["Repository: https://github.com/dotnet/runtime", RT, "File: src/libraries/System.Data.Common/src/System/Data/Common/DbConnection.cs",
   gh("dotnet/runtime", "v10.0.12", "src/libraries/System.Data.Common/src/System/Data/Common/DbConnection.cs"), "Date read: 2026-12-04",
   "Backs: Open, Close, BeginDbTransaction and CreateDbCommand are abstract; DisposeAsync calls Dispose(). Checked on the whole file (344 lines): no line contains 'pool' (any case), and no 'Dispose(bool' override"],
  [(11,11),(51,51),(90,90),(105,109),(141,141),(320,320)]),
 ("runtime-DbCommand.txt", "rt-DbCommand.cs",
  ["Repository: https://github.com/dotnet/runtime", RT, "File: src/libraries/System.Data.Common/src/System/Data/Common/DbCommand.cs",
   gh("dotnet/runtime", "v10.0.12", "src/libraries/System.Data.Common/src/System/Data/Common/DbCommand.cs"), "Date read: 2026-12-04",
   "Backs: parameter creation and every execute method are abstract. Checked on the whole file (251 lines): no line contains 'pool'"],
  [(11,11),(105,109),(223,225)]),
 ("runtime-DbTransaction.txt", "rt-DbTransaction.cs",
  ["Repository: https://github.com/dotnet/runtime", RT, "File: src/libraries/System.Data.Common/src/System/Data/Common/DbTransaction.cs",
   gh("dotnet/runtime", "v10.0.12", "src/libraries/System.Data.Common/src/System/Data/Common/DbTransaction.cs"), "Date read: 2026-12-04",
   "Backs: the base Dispose(bool) is empty and Commit/Rollback are abstract, so a rollback on dispose is the provider's code"],
  [(9,9),(21,21),(41,43),(51,51)]),
 ("runtime-DbParameter.txt", "rt-DbParameter.cs",
  ["Repository: https://github.com/dotnet/runtime", RT, "File: src/libraries/System.Data.Common/src/System/Data/Common/DbParameter.cs",
   gh("dotnet/runtime", "v10.0.12", "src/libraries/System.Data.Common/src/System/Data/Common/DbParameter.cs"), "Date read: 2026-12-04",
   "Backs: the parameter's type, direction, name and value are abstract properties"],
  [(9,9),(16,16),(23,23),(32,32),(78,78)]),
 ("runtime-System.Data.Common-csproj.txt", "rt-System.Data.Common.csproj",
  ["Repository: https://github.com/dotnet/runtime", RT, "File: src/libraries/System.Data.Common/src/System.Data.Common.csproj",
   gh("dotnet/runtime", "v10.0.12", "src/libraries/System.Data.Common/src/System.Data.Common.csproj"), "Date read: 2026-12-04",
   "Backs: of the 269 <Compile Include> entries, the only lines with 'pool' (any case) are these two: DbConnectionPoolKey.cs, an internal key class (Common/src/System/Data/Common/DbConnectionPoolKey.cs lines 8-10: 'Base class implementation of a key to connection pool groups', 'internal sealed class DbConnectionPoolKey'). The pool class itself, DbConnectionPool (internal sealed class in System.Data.ProviderBase), is in the provider libraries: src/libraries/System.Data.Odbc/src/Common/System/Data/ProviderBase/DbConnectionPool.cs and src/libraries/System.Data.OleDb/src/System/Data/ProviderBase/DbConnectionPool.cs (lines 11-13 of each)"],
  [(208,209)]),
 ("docs-adonet-connection-pooling.txt", "pinned-connection-pooling.md",
  ["Repository: https://github.com/dotnet/docs", DOCS, "File: docs/framework/data/adonet/connection-pooling.md (last changed by ff740340743d03ecdfe9466e5cf6301f9d426f8b, 2025-01-14)",
   gh("dotnet/docs", "f513795f04edb537bf69455627736ac5c6eb3d93", "docs/framework/data/adonet/connection-pooling.md") + " (rendered: https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/connection-pooling)",
   "Date read: 2026-12-04 (from GitHub; learn.microsoft.com not fetched, as in the T-201 .NET excerpts)",
   "Backs: connection pooling is handled differently by each data provider; the section's pages are per provider"],
  [(7,9),(21,27)]),
 ("docs-adonet-oledb-odbc-oracle-pooling.txt", "pinned-ole-db-odbc-and-oracle-connection-pooling.md",
  ["Repository: https://github.com/dotnet/docs", DOCS, "File: docs/framework/data/adonet/ole-db-odbc-and-oracle-connection-pooling.md (last changed by 50b1d401e2e6dda7a3bbf323a4003853ed2ee93c, 2025-07-30)",
   gh("dotnet/docs", "f513795f04edb537bf69455627736ac5c6eb3d93", "docs/framework/data/adonet/ole-db-odbc-and-oracle-connection-pooling.md") + " (rendered: https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/ole-db-odbc-and-oracle-connection-pooling)",
   "Date read: 2026-12-04 (from GitHub)",
   "Backs: OLE DB pools through OLE DB session pooling, ODBC through the ODBC Driver Manager, Oracle in the provider; close or dispose returns a connection to the pool"],
  [(11,13),(21,21),(25,27),(31,33),(47,47)]),
 ("docs-adonet-configuring-parameters.txt", "docs-configuring-parameters-and-parameter-data-types.md",
  ["Repository: https://github.com/dotnet/docs", DOCS, "File: docs/framework/data/adonet/configuring-parameters-and-parameter-data-types.md",
   gh("dotnet/docs", "f513795f04edb537bf69455627736ac5c6eb3d93", "docs/framework/data/adonet/configuring-parameters-and-parameter-data-types.md") + " (rendered: https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/configuring-parameters-and-parameter-data-types, already cited as [^params])",
   "Date read: 2026-12-04 (from GitHub)",
   "Backs: each provider handles parameter naming and placeholders, and parameter data types are provider-specific"],
  [(30,30),(41,41)]),
]
for name, f, head, ranges in items:
    lines = io.open(os.path.join(src, f), encoding="utf-8").read().split("\n")
    q = ", ".join(f"{a}-{b}" if a != b else f"{a}" for a, b in ranges)
    body = head + [f"Lines quoted: {q}", ""]
    for a, b in ranges:
        for n in range(a, b + 1):
            body.append(f"{n:6d} | {lines[n-1]}")
        body.append("")
    io.open(os.path.join(out, name), "w", encoding="utf-8", newline="\n").write("\n".join(body))
    print("wrote", name)

# Second part (written after the first run, same session): the exit-code sources and the EF Core applying page.
import re
def write(name, head, lines, ranges, strip=None):
    body = head + ["Lines quoted: " + ", ".join(f"{a}-{b}" if a != b else f"{a}" for a, b in ranges), ""]
    for a, b in ranges:
        body += [f"{n:6d} | {strip(lines[n-1]) if strip else lines[n-1]}" for n in range(a, b + 1)] + [""]
    io.open(os.path.join(out, name), "w", encoding="utf-8", newline="\n").write("\n".join(body)); print("wrote", name)
rd = lambda f: io.open(os.path.join(src, f), encoding="utf-8").read().split("\n")
write("node-doc-process-exit-codes.txt",
 ["Repository: https://github.com/nodejs/node", NODE, "File: doc/api/process.md", gh("nodejs/node", "v24.22.1", "doc/api/process.md"),
  "Date read: 2026-12-04", "Backs: a fatal signal gives the exit code 128 plus the signal's number"],
 rd("node-process.md"), [(4614, 4620)])
tags = lambda s: re.sub(r"<[^>]*>", "", s).replace("&mdash;", "-").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
write("man7-signal7.txt",
 ["Page: https://man7.org/linux/man-pages/man7/signal.7.html (Linux man-pages 6.19, 2026-02-08, footer line 741)",
  "Fetched: curl, HTTP 200; the line numbers are those of the fetched HTML, quoted with the tags removed",
  "Date read: 2026-12-04", "Backs: SIGKILL is signal number 9 on x86 and ARM (the first number column)"],
 rd("man-signal7.html"), [(405, 414), (427, 427), (741, 741)], tags)
write("ef-docs-applying.txt",
 ["Repository: https://github.com/dotnet/EntityFramework.Docs",
  "Ref: commit bb42937f803f6bf9293d0a7a1c24a5d4b7adf7cb (the last commit touching this file on main, 2026-08-11, from `gh api repos/dotnet/EntityFramework.Docs/commits?path=...&per_page=1`)",
  "File: entity-framework/core/managing-schemas/migrations/applying.md",
  "URL: https://github.com/dotnet/EntityFramework.Docs/blob/bb42937f803f6bf9293d0a7a1c24a5d4b7adf7cb/entity-framework/core/managing-schemas/migrations/applying.md (rendered: https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying)",
  "Date read: 2026-12-04 (from GitHub; learn.microsoft.com not fetched)",
  "Backs: which ways use the migration lock; what the lock protects against (several instances migrating concurrently); SQL scripts are outside it"],
 rd("ef-applying.md"), [(22, 29), (433, 444)])
