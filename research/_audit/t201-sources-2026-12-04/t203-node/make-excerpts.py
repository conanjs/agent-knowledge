# Writes one excerpt file per source: header, then the quoted lines numbered as in the fetched file.
# Usage: python -I make-excerpts.py <folder with the fetched files> <output folder>
# The fetched files are raw.githubusercontent.com/nodejs/node/v24.22.1/<path>, saved with "/" replaced by "_".
import sys, os, io
src, out = sys.argv[1], sys.argv[2]
TAG = "Ref: tag v24.22.1 (tag object d01285110044365f0ad4fec24482a585646640e2, commit ce7aaf1cee78b8cf0ce17364260535c418d3ed26), the Node.js version the docs and labs are about"
def head(path, backs):
    return ["Repository: https://github.com/nodejs/node", TAG, f"File: {path}",
            f"URL: https://github.com/nodejs/node/blob/v24.22.1/{path}",
            "Fetched: https://raw.githubusercontent.com/nodejs/node/v24.22.1/" + path + " (curl, HTTP 200)",
            "Date read: 2026-12-04", f"Backs: {backs}"]
items = [
 ("node-require-async-graph.txt", [
   ("lib/internal/modules/esm/loader.js", "require() of an ES module that is already in the load cache (for example after import()) runs throwIfAsyncGraph whenever the module is at least instantiated, before it returns an evaluated module's namespace (lines 288-294)", [(260,294)]),
   ("lib/internal/modules/esm/module_job.js", "throwIfAsyncGraph tests only this.module.hasAsyncGraph and throws ERR_REQUIRE_ASYNC_MODULE; it is defined on ModuleJobBase, shared by the async and sync jobs", [(243,243),(300,314)]),
   ("src/module_wrap.cc", "hasAsyncGraph is V8's Module::IsGraphAsync(), computed once and cached; the getter only requires the module to be instantiated, not evaluated", [(270,278),(984,997)]),
 ]),
 ("node-require-cycle.txt", [
   ("lib/internal/modules/cjs/loader.js", "a circular require() of a module whose required ES module is not yet evaluated (status not kEvaluated) throws ERR_REQUIRE_CYCLE_MODULE with the message 'Cannot require() ES Module <id> in a cycle. (from <parent>)'", [(1074,1089)]),
   ("lib/internal/modules/esm/loader.js", "in importSyncForRequire, a cached module still being evaluated (status kEvaluating) throws ERR_REQUIRE_CYCLE_MODULE, with the reason 'to maintain invariants mandated by the ECMAScript specification'; #checkCachedJobForRequireESM does the same for an import inside a required ESM", [(318,334),(361,371)]),
   ("doc/api/errors.md", "the docs' definition of ERR_REQUIRE_CYCLE_MODULE: an edge between CommonJS and ESM in an immediate cycle; not allowed because ES modules cannot be evaluated while they are already being evaluated; a lazy require() in an inner function avoids it", [(2860,2871)]),
 ]),
 ("node-permission-isolation.txt", [
   ("doc/api/permissions.md", "the isolation the 24.22.1 permissions docs name: OS-level process isolation, separate OS users per process, seccomp/AppArmor on Linux, OS-level isolation mechanisms outside of Node.js. The word 'container' appears nowhere in this file (grep -n -i container: no match)", [(360,381)]),
   ("SECURITY.md", "the threat model's Permission Model section: it limits mistakes in trusted code and is not a security boundary against intentional misuse. The word 'container' appears nowhere in this file (grep -n -i container: no match)", [(475,481),(486,496)]),
 ]),
]
for name, parts in items:
    body = []
    for path, backs, ranges in parts:
        lines = io.open(os.path.join(src, path.replace("/", "_")), encoding="utf-8").read().split("\n")
        if body: body += ["", "=" * 72, ""]
        body += head(path, backs)
        body.append("Lines quoted: " + ", ".join(f"{a}-{b}" if a != b else str(a) for a, b in ranges))
        body.append("")
        first = True
        for a, b in ranges:
            if not first: body.append("     ...")
            first = False
            body += [f"{i:6d} | {lines[i-1]}" for i in range(a, b + 1)]
    io.open(os.path.join(out, name), "w", encoding="utf-8", newline="\n").write("\n".join(body) + "\n")
print("ok")
