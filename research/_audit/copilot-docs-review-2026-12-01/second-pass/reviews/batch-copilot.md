# Second-pass review: batch-copilot (2026-12-01)

Scope: `knowledge/software-design/batch-commands/` (5 files), the Miro bullet and [^14] of `knowledge/ai-agents/copilot-usage-reference.md`, and today's rows in `knowledge/index.md` and `knowledge/software-design/index.md`. Read-only; work files in `/tmp/kb-review/work2-batch-copilot/`.

## Findings (most severe first)

**C1** · `knowledge/ai-agents/copilot-usage-reference.md:94` · error
- **Text:** "found the Miro tools at 02:29 UTC and called them directly from 02:35 UTC" … "Until a chat lists the tools, `copilot -p` can use them"
- **Problem:** the tools were listed at 02:29, but the chat's first two direct Miro calls failed because the chat was not signed in. The closing advice treats "listed" as "usable".
- **Evidence:** `c467b924…/events.jsonl` `tool.execution_complete`:
  - 2026-11-30T02:35:59Z `canvas_read_as_svg` → `success:false`, "MCP server 'io.github.miroapp/mcp-server' requires authentication…", `failure_category: auth_required`.
  - 03:53:14Z: the same failure.
  - First successful Miro call: 09:14:03Z (`user_who_am_i`), after resumes at 09:12:50Z and 09:15:39Z.
- **Fix:** replace the sentence with: "The same VS Code chat, resumed again on 2026-11-30, listed the Miro tools at 02:29 UTC, but its first two direct calls (02:35 and 03:53 UTC) failed with "requires authentication"; the first direct call that succeeded was at 09:14 UTC." Replace the last sentence with: "Until a direct call from the chat succeeds, `copilot -p` can use the tools; a listed tool is not yet a signed-in one."
- **Confidence:** high.

**C2** · `copilot-usage-reference.md:94`, `:126` ([^14]), `:6` (applies-to) · error
- **Text:** "…identical to what was sent (Copilot CLI 1.0.114)"; [^14] "(GitHub Copilot CLI 1.0.114; …)"
- **Problem:** the CLI updated itself to 1.0.116 between the sign-in and the runs. Every `copilot -p` run, the read-back included, ran 1.0.116. The text predates today, but it sits in the changed bullet.
- **Evidence:** `~/.copilot/logs/process-1795750980130-11542.log`:
  - 03:43:00Z "Starting Copilot CLI: 1.0.114"
  - 03:43:46Z "restart to update to version 1.0.116"
  - 03:45:10Z "Successfully updated binary"

  The log of every `copilot -p` process that day (03:46:28Z onward) says "Starting Copilot CLI: 1.0.116". Session `2ec1899c` (the create run) has `copilotVersion` 1.0.116.
- **Fix:**
  - Bullet: "(sign-in in Copilot CLI 1.0.114, which then updated itself; the `copilot -p` runs ran 1.0.116)".
  - [^14]: "(GitHub Copilot CLI 1.0.114 for the sign-in, 1.0.116 for the `copilot -p` runs; Copilot agent in VS Code)".
  - applies-to: "GitHub Copilot CLI 1.0.114 and 1.0.116 (local test 2026-11-27)".
- **Confidence:** high.

**C3** · `copilot-usage-reference.md:94` · gap
- **Text:** heading "A VS Code chat that was already open when … sign-in finished did not get that server's tools…"; and "What made the tools appear between those days (a restart of VS Code, or the resume itself) was not recorded"
- **Problem 1:** the logs do not support "already open" as the cause. VS Code's own Copilot runtime kept failing to sign in to Miro after the CLI sign-in, so the data fit equally well "VS Code's runtime does not use the CLI's sign-in".
- **Problem 2:** a restart is recorded.
- **Evidence:**
  - VS Code agent-host log `process-1795564280876-65956.log` (2026-11-24 to 11-28), on 2026-11-27 after 03:44:58Z:
    - 03:51:26Z "MCP authorization was cancelled";
    - 03:51:29Z and 03:51:55Z "MCP OAuth authorization failed";
    - 03:52:04Z and 03:52:08Z OAuth challenges;
    - 06:59:26–32Z HTTP 401.
  - That log ends at 2026-11-28T01:57:43Z, the same second as the chat's `session.shutdown` (01:57:42Z). A new runtime log starts at 2026-11-28T03:19:24Z. That runtime (pid 2980) holds the chat's `inuse` lock now.
- **Fix:**
  - Heading: "**After a remote MCP server's OAuth sign-in in the CLI, the VS Code chat that was open did not get that server's tools that day, while `copilot -p` used the sign-in at once.**"
  - Replace the "was not recorded" sentence with: "On 2026-11-27, VS Code's Copilot runtime still got HTTP 401 from the Miro server after the CLI sign-in (03:51 and 06:59 UTC). Between the two days that runtime was restarted: its log ends 2026-11-28 01:57 UTC and a new one starts 03:19 UTC. Which event made the tools appear, and later work, was not isolated, and a new chat started right after the sign-in was not tried."
- **Confidence:** medium-high: the process roles are inferred from log contents.

**B1** · `software-design/batch-commands/atomic-writes-and-retries.md:112` ([^14]) · gap
- **Text:** "[postgres.sh](…), varied by hand — review re-runs…"
- **Problem:** the evidence for §2's isolation-level and rollback claims and for §3's `55P03` claim is a script that is not in the repo. A reader cannot rerun it, and the playbook's rerun steps do not cover it.
- **Evidence:** `research/batch-commands/` holds only `contract.mts`, `contract.test.mjs`, `measure.mjs` and `postgres.sh`.
- **Fix:** commit the variant as `research/batch-commands/isolation-variants.sh`, then change [^14] to start "[isolation-variants.sh](../../../research/batch-commands/isolation-variants.sh) — the §2 schedule with B's isolation level and A's ending varied, plus the `lock_timeout` case; review re-runs on 2026-12-01 …". `/tmp/kb-review/work2-batch-copilot/lab/iso-review.sh` is a working candidate: 7 cases, and it checks `pg_blocking_pids`.
- **Confidence:** high.

**I1** · `knowledge/index.md:32` (postgresql row) · gap
- **Text:** Docs column "topic index and learning path"; summary "…English deep dives on lock modes, lock queues and deadlocks, and on isolation levels…"
- **Problem:** the Docs column has no count. The folder holds 14 docs: 11 deep dives, 1 concept, 1 reference, 1 how-to. The summary leaves out two English docs: `statement-transition-tables.md` (a deep dive, run on 18.7) and `advisory-locks.md` (a concept).
- **Evidence:** front matter of `knowledge/postgresql/*.md`; `postgresql/index.md` lists all 14.
- **Fix:**
  - Docs column: "11 deep dives + 1 concept + 1 reference + 1 how-to".
  - At the end of the summary, add: ", an English concept doc on advisory locks, and statement-level triggers with transition tables run on 18.7".
- **Confidence:** high.

**B2** · `atomic-writes-and-retries.md:63` · nit (scope)
- **Text:** "At `REPEATABLE READ` or `SERIALIZABLE`, B does not get 0 rows: once A commits, B's `UPDATE` fails with `40001`"
- **Problem:** this holds only because B takes its snapshot before A commits. If B's first statement came after A's commit, B would see `holder='A'` and get 0 rows without an error.
- **Evidence:** PG 17 transaction-iso: a repeatable read transaction "cannot modify or lock rows changed by other transactions after the repeatable read transaction began".
- **Fix:** "**The outcome depends on B's isolation level.** In this schedule B takes its snapshot before A commits; at `REPEATABLE READ` or `SERIALIZABLE` B then does not get 0 rows: …"
- **Confidence:** high.

**B3** · `atomic-writes-and-retries.md:63` · nit
- **Text:** "when the callback throws, as it does on `40001`"
- **Problem:** the callback throws only if it does not catch the query error.
- **Fix:** "when the callback throws (for example because a query in it failed with `40001` and the callback did not catch the error), the wrapper rolls back and rethrows the error".
- **Confidence:** high.

**B4** · `atomic-writes-and-retries.md:86` · nit
- **Text:** "The manual calls retrying `40P01` advisable"
- **Problem:** the hedge is lost. The manual says: "It may also be advisable to retry deadlock failures."
- **Fix:** "The manual says it may be advisable to retry `40P01` and gives no retry advice for `55P03`, …"
- **Confidence:** high.

**B5** · `atomic-writes-and-retries.md:5` · nit
- **Text:** `applies-to: ["PostgreSQL 17.12", "READ COMMITTED", …]`
- **Problem:** §2 now covers REPEATABLE READ, SERIALIZABLE, 18.7 and 19.0.
- **Fix:** `applies-to: ["PostgreSQL 17.12 (isolation and lock_timeout re-runs also on 19.0; postgres.sh also on 18.7)", "READ COMMITTED (REPEATABLE READ and SERIALIZABLE contrasted in §2)", "TypeORM 0.3.31 transaction API"]`
- **Confidence:** medium.

**P1** · `software-design/batch-commands/performance-and-evidence.md:52`, `:5` · nit
- **Text:** "Six later re-runs with the same Node and V8 build … the `scanSort` median exceeded the `rankSort` median by 0.50–0.60 µs each time"
- **Problem:**
  - One of the six runs was linux-arm64, while applies-to says macOS arm64.
  - The 0.50–0.60 µs band does not reproduce.
- **Evidence:** my 4 re-runs (Node 24.22.1, V8 13.6.233.17-node.58) at `n=10`:

  | Run | `scanSort` median | `rankSort` median | Gap | Ranges overlap? |
  |---|---:|---:|---:|---|
  | macOS 1 | 2.34 µs | 1.66 µs | 0.68 µs | no |
  | macOS 2 | 2.36 µs | 1.73 µs | 0.63 µs | no |
  | macOS 3 | 2.35 µs | 1.68 µs | 0.67 µs | no |
  | `node:24.22.1-bookworm-slim` container | 2.26 µs | 2.08 µs | 0.18 µs | yes |
- **Fix:** "Six later re-runs with the same Node and V8 versions (five on macOS arm64, one on linux-arm64 in the `node:24.22.1-bookworm-slim` container) gave the same counts; timings varied: at `n=10` the two ranges overlapped in two of the six, and the `scanSort` median was higher than the `rankSort` median every time (by 0.50–0.60 µs in those runs; 0.18 µs in a later container run); …". Add "linux-arm64 (re-run)" to applies-to.
- **Confidence:** medium.

**C4** · `copilot-usage-reference.md:94`, `:126` · nit
- **Text:** "gave Mermaid source identical to what was sent"; [^14] "matched the sent file with `diff`"
- **Problem:** the `diff` compared copies with trailing spaces and blank lines removed: `diff <(sed 's/[[:space:]]*$//' … | grep -v '^$') <(…)`, which printed "IDENTICAL (ignoring blank lines/trailing spaces)".
- **Fix:**
  - Bullet: "…gave Mermaid source identical to what was sent, apart from trailing spaces and blank lines".
  - [^14]: "…matched the sent file with `diff` after trailing spaces and blank lines were removed from both".
- **Confidence:** high.

**C5** · `copilot-usage-reference.md:8`, `:107` · nit
- **Text:** `last-verified: 2026-11-27`; status line date 2026-11-27
- **Problem:** [^14] and applies-to both record a re-check on 2026-12-01.
- **Fix:** set both dates to 2026-12-01 (KD-9 needs them equal).
- **Confidence:** medium (a judgment call).

**I2** · `knowledge/software-design/index.md:32–37` · nit
- **Problem:** Related lists the 5 older subfolders but not `batch-commands/`.
- **Fix:** add "- `software-design/batch-commands/`".
- **Confidence:** high.

## Verified

**`validation-and-error-contracts.md`**
- 1 added sentence, 3 claims verified:
  - `immutability.md` lines 89 and 96 say what the sentence says it says.
  - The `decided` helper freezes `ids` and `rows`, and each slot.
  - Writes to frozen arrays and objects throw `TypeError` in a module (`push`, index assignment and property assignment checked with Node).
- `node --test` passes 9 of 9 on Node 24.22.1.
- Unchanged content checked: stage order, 27 input triples and 6 row orders, the hand-computed run, and gRPC code meanings against grpc.io.
- KB-13: nothing removed.

**`atomic-writes-and-retries.md`**
- About 12 changed claims verified against:
  - PG17 transaction-iso: the RC and RR rollback/commit branches, and RC as the default level;
  - mvcc-serialization-failure-handling: `40001`, `40P01` "may be advisable", `23505`, and no mention of `55P03`;
  - the `lock_timeout` entry: per attempt, default 0, no retry advice;
  - TypeORM 0.3.31 `EntityManager.ts`: a string first argument is the isolation level, and the `catch` block rolls back and then rethrows;
  - TypeORM `2-transactions.md`: "DO NOT USE GLOBAL ENTITY MANAGER", isolation level as the first parameter.
- Re-runs, with `pg_blocking_pids` confirming the wait in every case:
  - My own variant script on 17.12 and 19.0: RC gave 0 rows on commit and 1 on rollback; RR and SERIALIZABLE gave `40001` "could not serialize access due to concurrent update" on commit and 1 row on rollback; `SET LOCAL lock_timeout='200ms'` gave `55P03` "canceling statement due to lock timeout".
  - The unchanged `postgres.sh` printed its 4 lines on 17.12, 18.7 and 19.0.
- The new link to the isolation deep dive agrees with its row 162.
- KB-13: four units were replaced, and each old wording was imprecise. "classify before retrying" is absorbed by the split into two codes. Nothing correct was lost.

**`performance-and-evidence.md`**
- 4 changed claims verified:
  - `rankSort` rebuilds its `Map` on every call (`measure.mjs`).
  - Counts are identical in all 4 re-runs (60/655, 1,280/129,287, 19,265/19,288,780).
  - The order `scanSort` > `rankSort` > `bucketWalk` held in every run.
  - The gRPC `DEADLINE_EXCEEDED` sentence and the Prometheus naming caution (user IDs, email addresses) are quoted correctly.
- KB-13: OK.

**`verification-playbook.md` and the batch-commands `index.md`**
- Both unchanged.
- The test counts, the five output lines and the `n=10` line (20 errors, 60 comparisons) match the re-runs.

**All 5 batch files**
- Every relative link resolves.
- The validator passes, with no warnings for these files.
- No reference cites `/tmp` or a private identifier.

**`copilot-usage-reference.md`, Miro bullet and [^14]**
- Verified:
  - sign-in at 03:44:58Z;
  - earlier 401 and "authorization was cancelled" lines;
  - tool searches at 03:45, 03:52, 04:48 and 06:40Z returned only other servers' tools;
  - resume at 03:52:01Z;
  - the 2026-11-30 02:29:46Z search returned Miro tools;
  - first Miro `tool.execution_start` at 02:35:59Z;
  - read run footer "4 calls … ≈ 24.66 AI credits";
  - `2ec1899c`: 9 `session.usage_record` events, 31,918,680,000 nano-AIU = 31.92 AI credits;
  - the `--allow-tool`/`--deny-tool` flags;
  - the workspace `.mcp.json` declares `io.github.miroapp/mcp-server`;
  - the ✅ count of 47 is right.
- Wrong or misleading: the version (C2), the 11-30 "called" sentence (C1), and the "not recorded" sentence (C3).
- KB-13: the removals were justified:
  - "about 25 AI credits" each was wrong for the create run (31.92);
  - "start a new chat after signing in" was never tried;
  - board and item IDs are private identifiers.

**Index rows**
- java: 7 deep dives + 1 reference + 1 how-to, and the summary matches.
- software-design: "6 subtopics" matches its 6 folders.
- batch-commands subtopic summary matches its 4 docs.
- All 39 topic folders are listed in the root index.

## Not checked
- `tsc`: not installed and no downloads were allowed. So neither the playbook's "tsc exits 0" nor the `import type … "./contract.mts"` snippet was type-checked.
- Unchanged pages not re-fetched: Zod, MDN, Docker, Node.js docs, AWS pages and gRPC Deadlines. `validate-docs-urls` was not run.
- The read run's own session log was not persisted. Its figures come from the CLI footer captured in the VS Code chat's tool result.
- Parts of the Copilot doc outside the Miro bullet and [^14].
- Containers `kbrev2-batch-copilot-*` were removed.
