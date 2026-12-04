# Writes one excerpt file per source: header, then the quoted lines numbered as in the fetched file.
# Usage: python -I make-excerpts.py <folder with the fetched files> <output folder>
import sys, os, io
src, out = sys.argv[1], sys.argv[2]
items = [
 ("rust-reference-static-items.txt", "static-items.md",
  ["Repository: https://github.com/rust-lang/reference",
   "Ref: commit 19330a51e1437f23a9379339902c735093c5b296 (the last commit touching this file on master, from `gh api repos/rust-lang/reference/commits?path=src/items/static-items.md&per_page=1`)",
   "File: src/items/static-items.md",
   "URL: https://github.com/rust-lang/reference/blob/19330a51e1437f23a9379339902c735093c5b296/src/items/static-items.md (rendered: https://doc.rust-lang.org/reference/items/static-items.html)",
   "Date read: 2026-12-04",
   "Backs: a static is one allocation that every reference points to; the Reference's own advice to use a static when the single-address property is required"],
  [(12,13),(131,137)]),
 ("ef-docs-extensions-logging.txt", "extensions-logging.md",
  ["Repository: https://github.com/dotnet/EntityFramework.Docs",
   "Ref: commit f000667fb492e2ddd85ba6474b48be897b762b2a (the last commit touching this file on main, from `gh api repos/dotnet/EntityFramework.Docs/commits?path=...&per_page=1`)",
   "File: entity-framework/core/logging-events-diagnostics/extensions-logging.md",
   "URL: https://github.com/dotnet/EntityFramework.Docs/blob/f000667fb492e2ddd85ba6474b48be897b762b2a/entity-framework/core/logging-events-diagnostics/extensions-logging.md (rendered: https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/extensions-logging)",
   "Date read: 2026-12-04",
   "Backs: an application can configure EF Core to throw for a warning (line 106, rendered prose). Lines 108-111 are inside an HTML comment in the source, so the rendered page does not show them; they are quoted only to show the `ConfigureWarnings(b => b.Throw(...))` call the prose refers to"],
  [(2,2),(78,78),(104,111)]),
 ("cargo-book-config.txt", "config.txt",
  ["Page: https://doc.rust-lang.org/cargo/reference/config.html (The Cargo Book, living)",
   "Fetched: curl, HTTP 200, 110504 bytes; converted to text by stripping HTML tags inside <main> (line numbers are those of the converted text)",
   "Date read: 2026-12-04",
   "Backs: build.target-dir lists both environment variables with no order between them; the general precedence lines say nothing about two variables for one key"],
  [(186,188),(418,428)]),
 ("cargo-book-environment-variables.txt", "envvars.txt",
  ["Page: https://doc.rust-lang.org/cargo/reference/environment-variables.html (The Cargo Book, living)",
   "Fetched: curl, HTTP 200, 62332 bytes; converted to text as above",
   "Date read: 2026-12-04",
   "Backs: CARGO_TARGET_DIR and CARGO_BUILD_TARGET_DIR are described separately, with no order between them"],
  [(20,22),(91,91)]),
 ("docker-docs-resource-constraints.txt", "resource_constraints.md",
  ["Repository: https://github.com/docker/docs",
   "Ref: commit c44db82915fe71f916cb73776aa5e45a1ab5bb9f (the last commit touching this file, from `gh api repos/docker/docs/commits?path=...&per_page=1`)",
   "File: content/manuals/engine/containers/resource_constraints.md",
   "URL: https://github.com/docker/docs/blob/c44db82915fe71f916cb73776aa5e45a1ab5bb9f/content/manuals/engine/containers/resource_constraints.md (rendered: https://docs.docker.com/engine/containers/resource_constraints/)",
   "Date read: 2026-12-04",
   "Backs: by default, an out-of-memory error in a container makes the kernel kill processes in that container (the --oom-kill-disable row)"],
  [(2,2),(89,89)]),
 ("moby-daemon-monitor.txt", "monitor.go",
  ["Repository: https://github.com/moby/moby",
   "Ref: tag docker-v29.9.2 (tag object d7dfd6629b22aed77600050ab53695149b8c550d, commit 0367cbeb49b9d98cb0b4f51e95f7b54b4803e76c), the Docker Engine version of the T-202 run (29.9.2)",
   "File: daemon/monitor.go",
   "URL: https://github.com/moby/moby/blob/docker-v29.9.2/daemon/monitor.go",
   "Date read: 2026-12-04",
   "Backs: the daemon sets State.OOMKilled = true when the container runtime (libcontainerd) reports an OOM event for the container"],
  [(191,205)]),
]
for name, f, head, ranges in items:
    lines = io.open(os.path.join(src, f), encoding="utf-8").read().split("\n")
    body = []
    for a, b in ranges:
        if body: body.append("     ...")
        body += [f"{i:6d} | {lines[i-1]}" for i in range(a, b+1)]
    q = ", ".join(f"{a}-{b}" if a != b else str(a) for a, b in ranges)
    io.open(os.path.join(out, name), "w", encoding="utf-8", newline="\n").write("\n".join(head + [f"Lines quoted: {q}", ""] + body) + "\n")
print("ok")
