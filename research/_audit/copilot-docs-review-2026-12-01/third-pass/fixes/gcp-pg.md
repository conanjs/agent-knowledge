# Fix round 3: group `gcp-pg`

Worktree: <workspace>/agent-knowledge (branch kb/java-postgresql-batch-review). Nothing is committed.
None of these files changed on disk while I worked: the MD5 checksums before my first edit matched the ones from the review. I edited only the files I own, and only the gcp row of `knowledge/index.md`.

## Applied

### knowledge/postgresql/advisory-locks.md
- **P1:** lines 119-123 now say that `EXPLAIN (VERBOSE)` shows the lock call in the `Output:` line, as `pg_advisory_xact_lock(80259, lock_keys.lock_key)` with `$1` already bound. They also say that plain `EXPLAIN` prints no `Output:` lines. Cited ✅[^30][^36][^37].
- **P3:** lines 115-119. Removed "is a real … name" (KB-7). The wording now follows the source: "without risking a change in its meaning". Added that the planner drops a pass-through `SubqueryScan`; line 124 adds the re-run showing it (`SELECT lock_key` plans as Unique → Sort, no Subquery Scan) ✅[^37].
- **P2:** line 296. [^36] now links plannodes.h, explain.c and setrefs.c at tag REL_19_0, in the doc's existing source-reference style. It notes that the text is the same in REL_17_12. The dated "checked 2026-12-02" is gone.
- **New reference:** line 297, [^37], a local-artifact entry for my re-run: `postgres:19` (19.0), 2026-12-02, the commands and the resulting plans.
- **Counts and dates:** Verification status (line 258) went from 138 to 140 ✅, Last verified 2026-12-02. Front matter `last-verified` and `last-updated` are now 2026-12-02, consistent with the 2026-12-02 re-run.

### knowledge/gcp/storage-copy-preconditions.md
- **G1:** lines 65-73. 5.20.5 `CopyOptions` declares `preconditionOpts`, so the call compiles, but `copy` never reads it. `token` is copied into `rewriteToken` and also left in the body. `userProject`, `predefinedAcl` and `destinationKmsKeyName` are moved into the query. Everything else, including `preconditionOpts`, goes in the JSON body. Cited ✅[^3][^4].
- **G2:**
  - Row 131: from 6.4.0, `File.copy` moves `preconditionOpts.ifGenerationMatch` into the query; 6.3.0 and earlier, including 5.20.5, send it in the body. The row also says this was read in the source, not tested live. Cited ✅[^3][^7].
  - The takeaway at about line 139 gets the same fact ✅[^7].
  - New reference [^7]: v6.4.0 `file.ts` plus its CHANGELOG, released 2022-08-10.
- **G3:**
  - Lines 91-97 now state the test conditions: one development bucket with Object Versioning and a soft-delete policy enabled, two application workloads plus one local machine, same-bucket copies, small text objects, and no customer-managed or customer-supplied keys ✅[^4].
  - Lines 110-115 add how many runs there were (twice per workload, once locally, one concurrent pair per run, so five observations, not a guarantee), plus the one-write-per-second limit and the possible throttling ✅[^4][^6].
  - New reference [^6]: Cloud Storage quotas and limits.
- **G4:** lines 78-83. "The guarded wrapper" becomes "A guarded wrapper, application code that bypasses `File.copy`". The text now says `request` is marked `@private` in the 5.20.5 source ✅[^9]. New reference [^9]: v5.20.5 `bucket.ts`.
- **G5:**
  - `knowledge/index.md:50`: the gcp row now reads "Google Cloud: Apigee limits, GKE access, Cloud Storage copy preconditions | 2 concepts + 2 legacy".
  - `knowledge/gcp/index.md:23`: added the Cloud Storage documentation reference backing the topic scope. `last-updated` is now 2026-12-02.
- **G6:** the source never says "atomic".
  - Line 35: "atomically" becomes "inside the same request".
  - [^1] Backs: "atomic guard" becomes "preconditions preventing race conditions between independent writers".
  - `gcp/index.md:15` summary: "Atomic create-only copies … real overwrite tests" becomes "Create-only copies with `ifGenerationMatch=0` … live overwrite tests".
- **G7:** row 129. "preserve any supplied fields" becomes: other fields may be omitted, but any that are sent must match the first request. Added the one-week token lifetime (410 after expiry) ✅[^2]. [^2] Backs is updated to match.
- **G8:** row 128. Scoped to "versioning enabled"; the Why column now states the soft-delete effect on a later generation delete ✅[^5].
- **G9 / KB-2:** line 155. [^4] is rewritten generically: one versioned development bucket with soft delete, two application workloads and one local machine, and what each run tested. Removed "the real application helper via ts-node" and the sentence pointing to a company knowledge base. Added "Bucket, identity and run identifiers are omitted."
- **G10:** line 143. The takeaway now prefers Application Default Credentials from an attached service account over key files, following Google's IAM guidance ✅[^8]. New reference [^8].
- **G11:** lines 152, 153 and 156. [^1], [^2] and [^5] now use the canonical docs.cloud.google.com URLs and are marked checked 2026-12-02. [^3] also records the check against the published npm build.
- **Counts and dates:** Verification status (line 148) went from 16 to 23 ✅, Last verified 2026-12-02. Front matter `last-verified` and `last-updated` are now 2026-12-02. All new URLs returned HTTP 200.

## Not applied
- None. Every finding from P1 to P3 and G1 to G11 was applied. No pure scope additions were made.
- I left the root `knowledge/index.md` front matter (`last-updated`) unchanged, because I own only the gcp row.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs 2>&1 | tail -8` → `PASS (5 warning(s))`. These are the same 5 warnings as before the fixes (KD-6 and DD-4 in ai-agents/, documentation/ and software-design/). None is in my files.
