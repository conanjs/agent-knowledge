# review-knowledge-doc pass over PR #61, 2026-12-04

The 166 knowledge files that PR #61 (branch `kb/docs-2026-12-04`) adds or changes against `kb/windows-round-2026-12-03` were committed by lab agents without the `review-knowledge-doc` skill, which `AGENTS.md` requires before a commit. On 2026-12-04, seven review agents each ran the skill on one topic group, in its own worktree (`kb/rev-a` … `kb/rev-g`), and committed their fixes. The G1 vs ZGC docs were reviewed by their own lab agent (`kb/docs-gc2`, commit `62b05fd`). Every review commit message carries a "Reviewed with review-knowledge-doc: …" line.

| Group | Files (list) | Topics | Merge commit subject |
|---|---|---|---|
| A | `A.txt` (33) | NestJS | Merge kb/rev-a |
| B | `B.txt` (22) | Python | Merge kb/rev-b |
| C | `C.txt` (23) | Java, Kubernetes | Merge kb/rev-c |
| D | `D.txt` (18) | .NET, EF Core | Merge kb/rev-d |
| E | `E.txt` (17) | PostgreSQL, performance, root index | Merge kb/rev-e |
| F | `F.txt` (24) | Go, Rust, Linux | Merge kb/rev-f |
| G | `G.txt` (29) | Node.js runtime, Deno, Bun, gRPC | Merge kb/rev-g |

- **Brief:** every agent got the same brief, `review-brief.md`.
- **URL check:** `pnpm run validate-docs-urls` ran once over the merged branch. The output is `out-validate-docs-urls.txt`: 6,800 URLs probed.
  - FAIL (1): `https://bun.report/1.4.5/<trace` in `bun/fundamentals/configuration-and-environment.md`. This is a placeholder inside a quoted command, the doc came from PR #60, and it is not a real link.
  - Warnings (699):
    - 643 are HTTP 429 (rate limited, mostly learn.microsoft.com). Those pages were not checked by this run.
    - 45 are fetch failures, mostly lab-local `localhost`/`127.0.0.1` addresses quoted in the docs.
    - 6 are HTTP 403.
    - 5 are placeholder URLs that do not parse.
- **Claims the review left unverified until a lab re-run:** tracked as T-200.
