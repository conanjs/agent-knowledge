"""Write the T-201 .NET source excerpts (one text file per source file).

Usage: python -I make-excerpts.py <raw-dir> <out-dir>   (run from this folder: python -I make-excerpts.py <raw-dir> .)
<raw-dir> holds the files fetched on 2026-12-04 from raw.githubusercontent.com at the
refs below (file name = repo and path with '/' replaced by '_', see RAW_NAME).
Each excerpt keeps the source's own line numbers.
"""
import os
import sys

DATE = "2026-12-04"
AC_TAG, AC_SHA = "v10.0.12", "cb21a42eafcd44cc35fad48d99dc82ff7512ce2f"
DOCS_ASP = "12c347e4e3ae7df993c8fe5910358a6b81aa3e9c"   # dotnet/AspNetCore.Docs main, committed 2026-12-03T21:56:53Z
DOCS_NET = "f513795f04edb537bf69455627736ac5c6eb3d93"   # dotnet/docs main, committed 2026-12-03T22:22:49Z
DDOCKER = "f5e48d530e5b86baebb87e555673fa074b5ee3f1"    # dotnet/dotnet-docker, 2026-09-08 "Update .NET 10.0 to 10.0.401 SDK / 10.0.12 Runtime"
K8S = "d1d4cc6b9a60eb78e6943a64cea4b2da99ae0f4f"        # kubernetes/website main, committed 2026-12-04T08:17:06Z
FETCH = "d6b1dec85d149401525a3b0f16fe1022a8733218"      # whatwg/fetch main, committed 2026-11-30T07:36:32Z

# (excerpt file, repo, ref label, ref, path, raw file name, backs, [(first, last), ...])
SOURCES = [
    ("signalr-01-DefaultHubCallerContext.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/SignalR/server/Core/src/Internal/DefaultHubCallerContext.cs", None,
     "C1, C2: Context.Abort() calls HubConnectionContext.Abort()", [(39, 40)]),
    ("signalr-02-HubConnectionContext.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/SignalR/server/Core/src/HubConnectionContext.cs", None,
     "C1, C2: Abort() sets _allowReconnect to false before aborting; AbortAllowReconnect() alone leaves it true (the default)",
     [(46, 46), (84, 88), (155, 156), (494, 512)]),
    ("signalr-03-HubConnectionHandler.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/SignalR/server/Core/src/HubConnectionHandler.cs", None,
     "C1, C2: the close message sent on disconnect carries connection.AllowReconnect",
     [(216, 217), (239, 256)]),
    ("signalr-04-CloseMessage.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/SignalR/common/SignalR.Common/src/Protocol/CloseMessage.cs", None,
     "C1, C2: meaning of CloseMessage.AllowReconnect; CloseMessage.Empty has it false", [(14, 27), (39, 46)]),
    ("signalr-05-HubProtocol-spec.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/SignalR/docs/specs/HubProtocol.md", None,
     "C1, C2: the Close message's allowReconnect field in the hub protocol", [(485, 487)]),
    ("signalr-06-HubConnection-client.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/SignalR/clients/csharp/Client.Core/src/HubConnection.cs", None,
     "C1, C2: the .NET client stops (no reconnect) on a CloseMessage with AllowReconnect=false",
     [(1661, 1675), (1746, 1767), (2149, 2150)]),
    ("signalr-07-docs-dotnet-client.txt", "dotnet/AspNetCore.Docs", f"main (commit {DOCS_ASP})", DOCS_ASP,
     "aspnetcore/signalr/dotnet-client.md", None,
     "C1, C2: the docs page on lost connections (silent on Context.Abort)", [(5, 5), (45, 52), (124, 124)]),
    ("signalr-08-docs-hubs.txt", "dotnet/AspNetCore.Docs", f"main (commit {DOCS_ASP})", DOCS_ASP,
     "aspnetcore/signalr/hubs.md", None,
     "C1, C2: the hubs page lists Abort as 'Aborts the connection.' only", [(96, 96)]),
    ("k8s-01-probes-concept.txt", "kubernetes/website", f"main (commit {K8S})", K8S,
     "content/en/docs/concepts/workloads/pods/probes.md", None,
     "C4, C5, C6: what a failing liveness or readiness probe does; the cascading-failure caution; liveness vs readiness with back-end dependencies",
     [(2, 2), (16, 17), (39, 40), (43, 50), (55, 66), (77, 80), (110, 119), (138, 142), (192, 199)]),
    ("k8s-02-probes-task.txt", "kubernetes/website", f"main (commit {K8S})", K8S,
     "content/en/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes.md", None,
     "C3, C5: the liveness HTTP probe and that readiness HTTP configuration is identical", [(2, 2), (110, 125), (342, 349), (374, 379)]),
    ("k8s-03-http-liveness-example.txt", "kubernetes/website", f"main (commit {K8S})", K8S,
     "content/en/examples/pods/probe/http-liveness.yaml", None,
     "C3: the livenessProbe httpGet YAML shape", [(1, 21)]),
    ("aspnet-docs-health-checks.txt", "dotnet/AspNetCore.Docs", f"main (commit {DOCS_ASP})", DOCS_ASP,
     "aspnetcore/host-and-deploy/health-checks.md", None,
     "C4, C6: what liveness means in the ASP.NET Core docs; the Kubernetes example", [(6, 6), (19, 19), (204, 209)]),
    ("chiseled-01-ubuntu-chiseled.txt", "dotnet/dotnet-docker", f"commit {DDOCKER}", DDOCKER,
     "documentation/ubuntu-chiseled.md", None,
     "C7: what a chiseled image is", [(1, 11)]),
    ("images-01-runtime-deps-noble.txt", "dotnet/dotnet-docker", f"commit {DDOCKER}", DDOCKER,
     "src/runtime-deps/10.0/noble/amd64/Dockerfile", None,
     "C8: APP_UID=1654 and ASPNETCORE_HTTP_PORTS=8080; user app with that UID", [(1, 9), (25, 33)]),
    ("images-02-runtime-deps-noble-chiseled.txt", "dotnet/dotnet-docker", f"commit {DDOCKER}", DDOCKER,
     "src/runtime-deps/10.0/noble-chiseled/amd64/Dockerfile", None,
     "C7, C8: the chiseled runtime-deps image sets the same values and runs as USER $APP_UID", [(44, 57)]),
    ("images-03-aspnet-noble.txt", "dotnet/dotnet-docker", f"commit {DDOCKER}", DDOCKER,
     "src/aspnet/10.0/noble/amd64/Dockerfile", None,
     "C8: aspnet:10.0 builds on runtime:10.0.12", [(1, 1), (20, 20)]),
    ("images-04-runtime-noble.txt", "dotnet/dotnet-docker", f"commit {DDOCKER}", DDOCKER,
     "src/runtime/10.0/noble/amd64/Dockerfile", None,
     "C8: runtime:10.0 builds on runtime-deps:10.0.12", [(1, 1), (20, 20)]),
    ("images-05-runtime-deps-8.0-noble.txt", "dotnet/dotnet-docker", f"commit {DDOCKER}", DDOCKER,
     "src/runtime-deps/8.0/noble/amd64/Dockerfile", None,
     "C8: the .NET 8 image sets the same values", [(1, 9)]),
    ("images-06-runtime-deps-9.0-noble.txt", "dotnet/dotnet-docker", f"commit {DDOCKER}", DDOCKER,
     "src/runtime-deps/9.0/noble/amd64/Dockerfile", None,
     "C8: the .NET 9 image sets the same values", [(1, 9)]),
    ("images-07-breaking-change-port-8080.txt", "dotnet/docs", f"main (commit {DOCS_NET})", DOCS_NET,
     "docs/core/compatibility/containers/8.0/aspnet-port.md", None,
     "C8: .NET 8 changed the container default port from 80 to 8080", [(2, 4), (8, 10), (22, 24)]),
    ("images-08-breaking-change-app-user.txt", "dotnet/docs", f"main (commit {DOCS_NET})", DOCS_NET,
     "docs/core/compatibility/containers/8.0/app-user.md", None,
     "C8: .NET 8 Linux images define the non-root user app", [(2, 4), (15, 21)]),
    ("cors-01-fetch-preflight.txt", "whatwg/fetch", f"main (commit {FETCH})", FETCH,
     "fetch.bs", None,
     "C9: CORS-safelisted methods; HTTP fetch returns the preflight network error (no main request); the CORS-preflight fetch method check; the CORS check",
     [(582, 584), (5723, 5723), (5845, 5866), (7025, 7025), (7083, 7084), (7091, 7094), (7104, 7115), (7271, 7303)]),
    ("cors-02-RequireCors.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/Middleware/CORS/src/Infrastructure/CorsEndpointConventionBuilderExtensions.cs", None,
     "C10: RequireCors(Action<CorsPolicyBuilder>) builds the policy inside the call, before adding the convention",
     [(47, 67)]),
    ("cors-03-CorsPolicyBuilder-Build.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/Middleware/CORS/src/Infrastructure/CorsPolicyBuilder.cs", None,
     "C10: Build() throws for AllowAnyOrigin + credentials", [(224, 236)]),
    ("cors-04-Resources-resx.txt", "dotnet/aspnetcore", f"tag {AC_TAG} (commit {AC_SHA})", AC_TAG,
     "src/Middleware/CORS/src/Resources.resx", None,
     "C10: the InsecureConfiguration message", [(120, 122)]),
]


def raw_name(repo, path):
    return (repo + "__" + path).replace("/", "_")


def main(raw_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for out, repo, ref_label, ref, path, raw, backs, ranges in SOURCES:
        raw = raw or raw_name(repo, path)
        with open(os.path.join(raw_dir, raw), encoding="utf-8") as f:
            lines = f.read().split("\n")
        spans = ", ".join(f"{a}" if a == b else f"{a}-{b}" for a, b in ranges)
        hdr = [
            f"Repository: https://github.com/{repo}",
            f"Ref: {ref_label}",
            f"File: {path} ({len(lines) - (1 if lines[-1] == '' else 0)} lines)",
            f"URL: https://github.com/{repo}/blob/{ref}/{path}",
            f"Fetched from: https://raw.githubusercontent.com/{repo}/{ref}/{path}",
            f"Date read: {DATE}",
            f"Backs: {backs}",
            f"Lines quoted: {spans}",
            "",
        ]
        body = []
        for a, b in ranges:
            if body:
                body.append("     ...")
            for n in range(a, b + 1):
                body.append(f"{n:>6} | {lines[n - 1]}")
        with open(os.path.join(out_dir, out), "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(hdr + body) + "\n")
        print(out, spans)
    write_rd10_table(raw_dir, out_dir)



def write_rd10_table(raw_dir, out_dir):
    r"""images-09: APP_UID and ASPNETCORE_HTTP_PORTS in every runtime-deps 10.0 amd64 Dockerfile.

    <raw-dir>/rd10-list.txt lists the paths (from the git tree of DDOCKER, filtered with
    ^src/runtime-deps/10\.0/[^/]+/amd64/Dockerfile$); <raw-dir>/rd10/ holds the files.
    """
    import re
    with open(os.path.join(raw_dir, "rd10-list.txt"), encoding="utf-8") as f:
        paths = [l.strip() for l in f if l.strip()]
    rows = []
    for path in paths:
        with open(os.path.join(raw_dir, "rd10", raw_name("dotnet/dotnet-docker", path)), encoding="utf-8") as f:
            lines = f.read().split("\n")

        def find(pat):
            for i, l in enumerate(lines, 1):
                m = re.search(pat, l)
                if m:
                    return f"{i}:{m.group(0)}"
            return "absent"
        rows.append(f"{path} | {find(r'APP_UID=[0-9]+')} | {find(r'ASPNETCORE_HTTP_PORTS=[0-9]+')}")
    hdr = [
        "Repository: https://github.com/dotnet/dotnet-docker",
        f"Ref: commit {DDOCKER} (2026-09-08, \"Update .NET 10.0 to 10.0.401 SDK / 10.0.12 Runtime\")",
        "Files: every src/runtime-deps/10.0/<os>/amd64/Dockerfile in the tree at that commit",
        f"How: gh api repos/dotnet/dotnet-docker/git/trees/{DDOCKER}?recursive=1, paths matching " + r"^src/runtime-deps/10\.0/[^/]+/amd64/Dockerfile$;",
        f"     each fetched from https://raw.githubusercontent.com/dotnet/dotnet-docker/{DDOCKER}/<path>",
        f"Date read: {DATE}",
        "Backs: C8: every Linux .NET 10 runtime-deps image (the base of runtime and aspnet) sets APP_UID=1654 and ASPNETCORE_HTTP_PORTS=8080",
        f"Files found: {len(paths)}",
        "",
        "path | line:APP_UID | line:ASPNETCORE_HTTP_PORTS",
    ]
    out = "images-09-runtime-deps-10.0-all-linux.txt"
    with open(os.path.join(out_dir, out), "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(hdr + rows) + "\n")
    print(out, len(paths), "files")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
