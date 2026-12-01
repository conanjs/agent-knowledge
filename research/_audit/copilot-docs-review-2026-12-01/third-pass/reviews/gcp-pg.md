# Review: group `gcp-pg` (uncommitted changes on branch kb/java-postgresql-batch-review)

Scope: `knowledge/gcp/storage-copy-preconditions.md` (new), its row in `knowledge/gcp/index.md`, and the new `Subquery Scan` paragraph, footnote [^36] and count in `knowledge/postgresql/advisory-locks.md`.
The files did not change while I reviewed them: the MD5 checksums were the same at the start and at the end (00:57 and the final check).

## Findings (most severe first)

### P1 · knowledge/postgresql/advisory-locks.md:119-121 · gap · confidence high
- **Claim:** "…the expression it evaluates for each returned row is `pg_advisory_xact_lock($1, lock_key)`, which is why the lock call appears in that node's `Output:` line." The sentence has no marker, and the ✅[^36] before it backs only the generic node description.
- **What is true:** `EXPLAIN` prints an `Output:` line only with `VERBOSE`. In the printed line, `$1` is already replaced by its value (`80259`). The evidence for this sentence is the lab's saved plan [^30], not the source file [^36].
- **Evidence:**
  - explain.c at REL_19_0, lines 1946-1947: `if (es->verbose) show_plan_tlist(planstate, ancestors, es);`.
  - Lab script `research/postgresql/concurrency-lab/advisory-order-proof.cjs:250` runs `'EXPLAIN (VERBOSE, COSTS OFF) ' + ordered`.
  - The saved plans in `out/advisory-order-pg17.json` and `-pg18.json` show `Subquery Scan on lock_keys` / `Output: pg_advisory_xact_lock(80259, lock_keys.lock_key), lock_keys.lock_key`.
  - Re-run on the `postgres:19` image (19.0) with a prepared statement executed as `(80259, '{XYZ9,ABC1,MNO5}')`. Plain `EXPLAIN (COSTS OFF)` prints `Subquery Scan on lock_keys -> Unique -> Sort -> Function Scan on unnest k`, with no `Output:` line. `EXPLAIN (VERBOSE, COSTS OFF)` prints the same `Output:` line as the lab.
- **Suggested fix:** "Here the subquery is `lock_keys`, and the node evaluates `pg_advisory_xact_lock($1, lock_key)` for each returned row: `EXPLAIN (VERBOSE)` shows it in that node's `Output:` line, as `pg_advisory_xact_lock(80259, lock_keys.lock_key)` with `$1` already bound ✅[^30]." This adds one ✅, so the count becomes 139.

### P2 · knowledge/postgresql/advisory-locks.md:292 (reference [^36]) · gap · confidence high
- **Claim:** "[PostgreSQL 17 source: …](https://github.com/postgres/postgres/blob/REL_17_STABLE/src/include/nodes/plannodes.h) — …, `REL_17_STABLE`, checked 2026-12-02; `src/backend/commands/explain.c` maps `T_SubqueryScan` …"
- **What is true:** The content is correct, but the reference has four problems:
  - It links a moving branch, not a tag.
  - `explain.c` is named but not linked.
  - Its style differs from the doc's other source references, for example line 271: "[src/include/catalog/pg_proc.dat at REL_19_0](…blob/REL_19_0/…) — PostgreSQL source, tag REL_19_0, 2026".
  - It says "checked 2026-12-02", while `last-verified` and the Verification status line both say 2026-12-01. The doc's `applies-to` also lists "source tag REL_19_0", not 17.
- **Evidence:**
  - The text is identical at tag REL_17_12: plannodes.h lines 572-579 ("SubqueryScan is for scanning the output of a sub-query in the range table. We often need an extra plan node above the sub-query's plan to perform expression evaluations (which we can't push into the sub-query without risking changing its semantics).") and explain.c lines 1477-1478 (`case T_SubqueryScan: pname = sname = "Subquery Scan";`).
  - It is also identical at REL_19_0: plannodes.h lines 744-752 and explain.c lines 1474-1475.
  - The cited blob URL returned 503 three times to curl without a user agent, then 200 three times with a browser user agent. The 503s look transient; the link is not dead.
- **Suggested fix:** "- [src/include/nodes/plannodes.h at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/include/nodes/plannodes.h) and [src/backend/commands/explain.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/explain.c) — PostgreSQL source, tag REL_19_0, 2026; the same `SubqueryScan` comment and `Subquery Scan` name are in REL_17_12. Backs: One client query with ordered lock calls (what a `Subquery Scan` node is and why the planner keeps one above a subquery). [^36]"

### P3 · knowledge/postgresql/advisory-locks.md:115-119 · nit (KB-7 plus precision) · confidence medium
- **Claim:** "`Subquery Scan` is a real PostgreSQL plan node name, … PostgreSQL often adds it above the subquery's plan to evaluate expressions that cannot be pushed into the subquery without changing its meaning ✅[^36]."
- **What is true:**
  - "is a real … name" answers a question the doc never asks (a chat leftover, KB-7).
  - The source says "without **risking** changing its semantics".
  - There is a more precise reason the node appears in this plan: the planner deletes a `SubqueryScan` that only passes rows through, so here it stays because it computes the lock call.
- **Evidence:**
  - setrefs.c at REL_19_0, `set_subqueryscan_references`, lines 1472-1479: `if (trivial_subqueryscan(plan))` … "We can omit the SubqueryScan node and just pull up the subplan."
  - Re-run on 19.0: `EXPLAIN (VERBOSE, COSTS OFF) SELECT lock_key FROM (SELECT DISTINCT hashtext(k) AS lock_key FROM unnest('{a,b}'::text[]) AS k) lock_keys ORDER BY lock_key` gives `Unique -> Sort -> Function Scan`, with no Subquery Scan.
- **Suggested fix:** "`Subquery Scan` is the name `EXPLAIN` prints for the `SubqueryScan` plan node, which scans the rows of a subquery in `FROM`; PostgreSQL often needs such a node above the subquery's plan to evaluate expressions it cannot push into the subquery without risking a change in its meaning, and drops the node when it would only pass rows through ✅[^36]." If they keep the "drops the node" clause, add setrefs.c at REL_19_0 to [^36].

### G1 · knowledge/gcp/storage-copy-preconditions.md:66-70 · gap · confidence high
- **Claim:** "In 5.20.5, the tested `File.copy(destination, {preconditionOpts: {ifGenerationMatch: 0}})` moved recognized copy options such as the continuation token into the query, but sent this precondition object as part of the JSON body instead ✅[^3][^4]."
- **What is true:**
  - In 5.20.5, `preconditionOpts` **is** a declared `CopyOptions` field, so the call type-checks with no warning. `copy` simply never reads it.
  - `token` is not moved: it is copied to the `rewriteToken` query parameter and also left in the JSON body.
  - Only `userProject`, `predefinedAcl` and `destinationKmsKeyName` are moved, meaning deleted from the body.
- **Evidence:** In `raw.githubusercontent.com/googleapis/nodejs-storage/v5.20.5/src/file.ts`:
  - Lines 317-328: `export interface CopyOptions { … token?: string; userProject?: string; preconditionOpts?: PreconditionOptions; }`.
  - In `copy` (lines 1065-1185): `query.rewriteToken = options.token;` with no delete; `delete options.userProject`, `delete options.predefinedAcl` and `delete options.destinationKmsKeyName`; then `qs: query, json: options`. Nothing in `copy` mentions `preconditionOpts`.
  - The published `unpkg.com/@google-cloud/storage@5.20.5/build/src/file.js`, lines 710-752, matches.
- **Suggested fix:** "In 5.20.5, `CopyOptions` declares `preconditionOpts`, so `File.copy(destination, {preconditionOpts: {ifGenerationMatch: 0}})` compiles, but `copy` never reads it: it copies `token` into the `rewriteToken` query parameter, moves `userProject`, `predefinedAcl` and `destinationKmsKeyName` into the query, and sends every remaining option, including `preconditionOpts`, as the JSON body ✅[^3][^4]."

### G2 · knowledge/gcp/storage-copy-preconditions.md:117 and 126-127 · gap · confidence high
- **Claim:** "Newer or different SDK | Behavior must be checked for that exact version | The live finding above covers 5.20.5, not every SDK version". The Takeaway says "Prefer a correctly functioning built-in when an independently tested SDK version supports the required contract."
- **What is true:** The source shows which version changed this. v6.4.0 (2022-08-10) added `if (options.preconditionOpts?.ifGenerationMatch !== undefined) { query.ifGenerationMatch = options.preconditionOpts?.ifGenerationMatch; delete options.preconditionOpts; }` to `File.copy`. v6.0.0 and v6.3.0 still send `json: options` with no such translation. 6.4.0 translates only `ifGenerationMatch`.
- **Evidence:**
  - v6.4.0 `src/file.ts`: the lines quoted above, just before the `rewriteTo` request.
  - v6.4.0 CHANGELOG: "add functionality for passing preconditions at the function level ([#1993])".
  - v6.0.0 and v6.3.0 `src/file.ts` have no `preconditionOpts` line in `copy`.
- **Suggested fix (row):** "| Newer SDK | From 6.4.0, `File.copy` moves `preconditionOpts.ifGenerationMatch` into the rewrite query (the source shows it; not live-tested here) | The 6.4.0 change added function-level preconditions; versions before it, including 5.20.5, send the option in the body ✅[^3] |". Add a reference to `https://github.com/googleapis/nodejs-storage/blob/v6.4.0/src/file.ts`, which raises the ✅ count to 17.

### G3 · knowledge/gcp/storage-copy-preconditions.md:87-101 (Worked example) · gap · confidence medium
- **Claim:** The test description and the row "Two simultaneous guarded copies to a third new destination | Exactly one success and one 412".
- **What is true:** The doc never states the conditions these results depend on:
  - The bucket had Object Versioning enabled and a soft-delete policy. The doc implies this only through "live/noncurrent versions were removed".
  - Source and destination were in the same bucket, the objects were small text, and no KMS or customer-supplied keys were used. "same-bucket" appears only in an edge-case row.
  - The number of concurrent pairs is not given. The run notes show one pair per run: two environments, each with an initial and a final run, plus one final local run.
  - Separately, Google documents a per-object write-rate limit, so concurrent writers to one name can also get throttling errors, not only 412.
- **Evidence:**
  - The company-side run notes (agent-config companies folder, the feature note that references this doc) record "versioning enabled and a seven-day soft-delete policy", "Both environments reproduced all checks in initial and final-source runs", and "Scope is same-bucket copies … not every encryption/KMS/cross-bucket variant".
  - https://docs.cloud.google.com/storage/quotas : "Maximum rate of writes to the same object name — One write per second. Writing to the same object name at a rate above the limit might result in throttling errors."
- **Suggested fix (one sentence after line 90):** "The bucket had Object Versioning and a soft-delete policy enabled; every copy was a same-bucket copy of a small text object without customer-managed or customer-supplied keys, and each run made one concurrent pair, so the concurrency row is a few observations, not a guarantee; concurrent writes to one name can also be throttled by the one-write-per-second per-object limit." Add the quotas page as a reference.

### G4 · knowledge/gcp/storage-copy-preconditions.md:75-79 · gap · confidence medium
- **Claim:** "**The guarded wrapper** uses the SDK's authenticated `bucket.request` to call the same server-side rewrite endpoint …"
- **What is true:**
  - In 5.20.5, `Bucket.request` is documented as private, so the wrapper depends on a method outside the SDK's public API.
  - "The guarded wrapper" is never introduced. It reads as the reader's own code (KB-7).
- **Evidence:** In `nodejs-storage/v5.20.5/src/bucket.ts`, the JSDoc at lines 3307-3314 on `request(reqOpts, callback?)` reads: "Makes request and applies userProject query parameter if necessary. @private".
- **Suggested fix:** "3. **A guarded wrapper** (application code that bypasses `File.copy`) calls the same server-side rewrite endpoint through the bucket's `request` method, which 5.20.5 marks `@private`, with `qs: {ifGenerationMatch: 0}`. On an incomplete rewrite it sends the latest `rewriteToken` until `done` is true; any repeated fields must match the first request ✅[^2]."

### G5 · knowledge/index.md:50 (not in the diff) and knowledge/gcp/index.md References · gap · confidence high
- **Claim:** The root index row still reads "| [gcp/](gcp/index.md) | Google Cloud: Apigee limits, GKE access | 1 concept + 2 legacy |".
- **What is true:** The gcp topic now has 2 concept docs and covers Cloud Storage. The topic index intro now claims Cloud Storage scope, but its `## References` backs the topic scope only with the Apigee and GKE documentation.
- **Evidence:** `grep -n gcp knowledge/index.md` prints line 50 as quoted. `knowledge/gcp/index.md` References lists only Apigee and GKE.
- **Suggested fix:**
  - Root index row: "| [gcp/](gcp/index.md) | Google Cloud: Apigee limits, GKE access, Cloud Storage copy preconditions | 2 concept + 2 legacy |".
  - gcp/index.md References: "- [Cloud Storage documentation](https://docs.cloud.google.com/storage/docs) — Google, living. Backs: topic scope."

### G6 · knowledge/gcp/storage-copy-preconditions.md:35, 136 ([^1] "Backs: … atomic guard") and the gcp/index.md row "Atomic create-only copies" · nit · confidence medium
- **What is true:** The request-preconditions page never uses "atomic". It says: "Preconditions are often used to prevent race conditions in mutating requests … when independent processes each attempt to modify the same resource." It also says the request "only proceeds if no object with the specified name exists … If there is a live version with the specified name, the request fails with a status code of 412 Precondition Failed."
- **Evidence:** `curl -sL https://docs.cloud.google.com/storage/docs/request-preconditions | sed 's/<[^>]*>//g' | grep -i atomic` finds nothing. The race-condition sentences are in the Introduction.
- **Suggested fix:**
  - [^1] Backs: "JSON API query parameter, the server-side check that prevents race conditions, zero's special meaning and 412."
  - Line 35: "A create-only precondition tells the storage server, inside the same request: …"
  - Index summary: "Create-only copies with `ifGenerationMatch=0`, rewrite query versus metadata body, SDK 5.20.5 pitfall, live overwrite tests and versioning caveats."

### G7 · knowledge/gcp/storage-copy-preconditions.md:115 · nit · confidence high
- **Claim:** "Continue with the returned token until done; preserve any supplied fields."
- **What is true:** The rewrite page says "Calls that provide a rewriteToken can omit all other request fields, but if included those fields must match the values provided in the first rewrite request". The token must be used within one week; an expired token returns 410.
- **Suggested fix:** "Continue with the returned `rewriteToken` until `done` is true, within a week of its creation; other fields may be omitted, but any that are sent must match the first request."

### G8 · knowledge/gcp/storage-copy-preconditions.md:114 · nit · confidence high
- **Claim:** "Delete without a generation | A live object can become noncurrent rather than disappearing from all history".
- **What is true:** This holds only with Object Versioning enabled. The object-versioning page says Cloud Storage "retains a noncurrent object version each time you replace or delete a live object version … as long as you don't specify the generation number of the live version". With versioning off, the object is soft-deleted if the bucket has a soft-delete policy, and otherwise deleted.
- **Suggested fix:** "| Delete without a generation, versioning enabled | The live object becomes noncurrent instead of disappearing from history | Versioning keeps the old generation; soft delete then governs generation-specific deletes ✅[^5] |".

### G9 · knowledge/gcp/storage-copy-preconditions.md:139 ([^4]) · nit (KB-7 / KB-2 spirit) · confidence medium
- **Claim:** "A local script imported the real application helper via ts-node …" and "Company-specific bucket/identity/run identifiers are kept in the company knowledge base, not this technology-neutral document."
- **What is true:** The reference points to an application and to a private company knowledge base that a reader of this repo cannot see. Unlike the lab references in the PostgreSQL docs, it has no script or saved output in `research/`. So the 8 ✅ marks that rest on [^4] cannot be re-checked from the repo.
- **Suggested fix:** "Local live verification, 2026-12-01, Node.js 24.22.1 / Storage SDK 5.20.5, one versioned development bucket with a soft-delete policy: from two workloads and from local Application Default Credentials, a probe script tested encoded object keys, content, unchanged generation on a guarded 412, the unguarded built-in overwrite with two distinct contents, concurrent create-only copies, a missing source and exact-generation cleanup; an offline interception captured the built-in request before authentication (empty query, `preconditionOpts` in the body). Bucket, identity and run identifiers are omitted. [^4]" Optionally, commit a company-neutral copy of the probe under `research/gcp/`.

### G10 · knowledge/gcp/storage-copy-preconditions.md:128-129 · nit · confidence medium
- **Claim:** "Keep credentials outside source code; authenticate through credential-file paths or default credentials."
- **What is true:** Google advises against key files where it can: "Service account keys can become a security risk if not managed carefully. You should choose a more secure alternative for authentication whenever possible." This takeaway is also unrelated to the doc's subject.
- **Evidence:** https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys
- **Suggested fix:** "Keep credentials out of source code; prefer Application Default Credentials from an attached service account over service-account key files."

### G11 · knowledge/gcp/storage-copy-preconditions.md:136, 137, 140 · nit · confidence high
- All three cloud.google.com URLs return `301` to `https://docs.cloud.google.com/storage/docs/…`. KB-3 still passes because 301 is below 400.
- **Suggested fix:** Use the canonical docs.cloud.google.com URLs.

### KB-2 scan of the new GCS text, the index row and the PG diff
- **No identifiers found.** I grepped for these strings and each had 0 hits: the real bucket name, the environment names, the cluster names, the object prefixes, the run UUID, the source SHA-256, the helper class and method names, `GOOGLE_APPLICATION…`, `GCP_KEY…`, the company and repo names, ticket IDs (`T-30`), `bl_no`, `BL0…` and the region. I took these strings from the run notes.
- **Generic but context-revealing strings, flagged for a decision:**
  - "development bucket" (line 87)
  - "two workloads with their mounted credentials" (88) and "no credentials were … copied out of workloads" (90)
  - "Two development workloads" (139)
  - "the real application helper via ts-node" (139)
  - "Company-specific bucket/identity/run identifiers are kept in the company knowledge base" (139)
- **Placeholders, fine:** `example-bucket`, `source.txt`, `final.txt`.

## Checked and correct

**storage-copy-preconditions.md:** I checked 22 claims, including all 16 ✅ marks. The ✅ count of 16 matches the body. These hold:
- TL;DR: `ifGenerationMatch=0` goes in the JSON API query, not in the metadata body. The rewrite page says "Setting ifGenerationMatch to 0 makes the operation succeed only if there is no live destination object", and the request body is the destination's object-resource metadata.
- The 5.20.5 body shape `{"preconditionOpts":{"ifGenerationMatch":0}}` with an empty query, when the source has no generation, token, userProject, ACL or KMS key. Confirmed from the source and the published build.
- The 412 result for a live destination, and that zero still succeeds when only noncurrent versions exist. The page says: "or if there are only noncurrent versions of the object in the bucket".
- The rewrite URL format `/storage/v1/b/…/o/…/rewriteTo/b/…/o/…`.
- Separate source parameters: `sourceGeneration` and `ifSource*`.
- The continuation contract: `done`, `rewriteToken`, and repeated fields must match.
- A rewrite completes in one call only when location and storage class are the same, which is consistent with the "small same-bucket tests did not force continuation" row.
- Versioning: replacing a live object makes the old one noncurrent.
- Generation-specific delete under soft delete: "The noncurrent version is soft-deleted".
- The check-then-write race in Problem (line 29) is supported by the page's race-condition introduction and its "Object metadata association" scenario.
- 5.20.5 honours `preconditionOpts` in the constructor, `createResumableUpload`, `save`, `startResumableUpload_` and `startSimpleUpload_`, but not in `copy`. This is consistent with the doc's narrow claim.
- **Consistency of the live-test claims:** the table matches the run notes: guarded 412 with content and generation unchanged, the built-in overwrite with two contents, one success plus one 412, 404 for a missing source, and exact-generation cleanup with soft-delete retention. The missing conditions are in G3.

**advisory-locks.md (diff only):**
- The ✅ count of 138 is right. The file has 139 ✅ including the status line; HEAD had 138 including its status line, which is 137 in the body plus the 1 new ✅.
- [^36] appears once in the body and is defined once, after [^35].
- The node name, its purpose and the EXPLAIN mapping are confirmed in REL_17_12, REL_17_STABLE and REL_19_0.
- The paragraph fits the plan the doc describes. The saved 17.12 and 18.7 plans and my 19.0 re-run all print Subquery Scan on lock_keys over Unique, Sort and Function Scan (unnest).
- **Lab re-run:** I ran only the EXPLAIN part, on image `postgres:19` (19.0), in container `kbrev3-gcp-pg-19` (now removed). Result: the plan matches; the `Output:` line appears only with VERBOSE.

## Not checked
- **Live Cloud Storage behaviour** (overwrite, 412, concurrency, 404, cleanup): there are no credentials, and the task said not to try. I checked it only for consistency with the run notes and the official pages.
- **The "installed `build/src/file.js`" on the test machine:** I read the published 5.20.5 build on unpkg and the v5.20.5 tag instead. Both match.
- **SDK versions after 6.4.0:** I read the source of 6.4.0 only (plus 6.0.0 and 6.3.0 for contrast). Later versions were not inspected beyond a count of `ifGenerationMatch` mentions in `copy`.
