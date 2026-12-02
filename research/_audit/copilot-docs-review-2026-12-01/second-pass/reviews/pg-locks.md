# Second-pass review: pg-locks

Files: `knowledge/postgresql/advisory-locks.md` (ADV, knowledge-doc concept) and `knowledge/postgresql/locking-deep-dive.md` (LDD, deep dive, `ranked-sources: true`). Line numbers are for the current files.

## Findings (most severe first)

**G1** · LDD:223 (§3.8) · gap · confidence high
- **Text:** "16.13 and 18.3 held one lock per table (the new relation), while 17.12, 18.7 and 19.0 held two … the 18.6 release notes describe that change"
- **Problem:** This reads as a difference between major versions, as if the 16 line keeps one lock per table. In fact the minor release decides it. 16.13 and 18.3 (the stale `postgres:16` and `postgres:latest` images, both built 2026-02-27) came out before the fix. The same change shipped on 2026-08-13 in 16.15, 17.11 and 18.6. A current 16.x (16.16) will behave like 17.12, not like 16.13.
- **Evidence:**
  - https://www.postgresql.org/docs/16/release-16-15.html: release date 2026-08-13. It has the item "Prevent creation of dangling object dependencies by acquiring a shared lock on any object being depended on".
  - https://www.postgresql.org/docs/17/release-17-11.html: release date 2026-08-13, same item.
  - https://www.postgresql.org/docs/18/release-18-6.html: release date 2026-08-13, same item. This page also says 18.5 was never released.
  - https://www.postgresql.org/docs/16/release-16-13.html and https://www.postgresql.org/docs/18/release-18-3.html: both have release date 2026-02-26; the 16.13 notes have no such item.
  - `docker images`: `postgres:16` and `postgres:latest` were created 2026-02-27; `postgres:17`, `:18` and `:19` were created 2026-11-24.
- **Fix:** Replace the two clauses with: "Tables are not lock entries: in a transaction of 100 `CREATE TABLE` statements, 16.13 and 18.3 held one lock per table (the new relation), while 17.12, 18.7 and 19.0 held two (the relation and an `object` lock on the table's row type in `pg_type`, which the table's array type depends on) ✅[^rerun]. The minor release decides this, not the major version. The releases of 2026-08-13 (16.15, 17.11, 18.6) take a shared lock on every object a new object depends on ✅[^pg-rel186][^pg-rel1615]. 16.13 and 18.3 (both 2026-02-26) came out before them."
- **New reference:** add `- [PostgreSQL: Documentation: 16: E.2. Release 16.15](https://www.postgresql.org/docs/16/release-16-15.html) — PostgreSQL Global Development Group, release notes (released 2026-08-13), 2026. Rank 1. Backs: §3.8, the same dependency lock in the 16 branch. [^pg-rel1615]`. It is Rank 1 (postgresql.org /docs/ rule), so it can go next to [^pg-rel186].

**G2** · ADV:97–99 · gap · confidence medium
- **Text:** "The manual's advisory-lock section still carries an older caution that with `LIMIT` the lock function may run before the limit applies ✅[^1]; how measurement settled that disagreement is in Edge cases."
- **Problem 1:** The paraphrase keeps only the LIMIT half of the caution. §13.3.5 says the caution applies "especially in queries involving explicit ordering and LIMIT clauses". The doc's recommended outer query has explicit ordering, so the dropped half is the one that applies to it.
- **Problem 2:** "settled" overclaims. Three runs on one version cannot settle a disagreement between two manual pages. The Edge-cases row itself says only "followed the SELECT page in these runs".
- **Evidence:**
  - https://www.postgresql.org/docs/19/explicit-locking.html §13.3.5: "In certain cases using advisory locking methods, especially in queries involving explicit ordering and LIMIT clauses, care must be taken to control the locks acquired because of the order in which SQL expressions are evaluated."
  - "older" is correct: the same caution is already in https://www.postgresql.org/docs/9.5/explicit-locking.html, before the 9.6 guarantee.
- **Fix:** "The manual's advisory-lock section still warns that queries with explicit ordering and `LIMIT` need care, because the order in which SQL expressions are evaluated decides which locks are taken, and that with `LIMIT` the lock function may run before the limit applies ✅[^1]. What was measured is in Edge cases."

**N1** · LDD:223 · nit · confidence high
- **Text:** "(the relation and an `object` lock on what it depends on)"
- **Problem:** The second lock is not on something the table depends on. It is on the table's own row type (`pg_type`, `typtype = 'c'`), which the new array type depends on. What the table itself depends on (its schema) is a single `pg_namespace` lock for all 100 tables, and 16.13 holds that one too.
- **Evidence:** 100 `CREATE TABLE` in one transaction, grouped by `classid`:
  - 17.12, 18.7, 19.0: `object pg_namespace 1`, `object pg_type 100`, `relation AccessExclusiveLock 100`.
  - 16.13, 18.3: `object pg_namespace 1`, `relation AccessExclusiveLock 100`.
  - On 19.0 a single `CREATE TABLE ct_x` locked `pg_type` row `ct_x`, typtype `c`.
- **Fix:** Included in G1's text.

**N2** · LDD:223 · nit · confidence high
- **Text:** "A re-run gave the same counts (12,871 on 16.13) and 7,452 on 18.7"
- **Problem:** "the same counts" next to 12,871 contradicts the 12,872 in the sentence before. The 16.13 count also varies between runs.
- **Evidence:** My re-run of the lab's `DO` block, 2026-12-01: 16.13 **12,824**; 17.12 6,500; 18.3 14,904; 18.7 7,452; 19.0 8,700. Only 16.13 moved. 7,452 × 2 = 14,904 exactly, which confirms the two-locks-per-table reading.
- **Fix:** "Re-runs gave the same counts on 17.12, 18.3 and 19.0, 7,452 on 18.7, and 12,824–12,871 on 16.13 (the 16.13 count varies by a few dozen) ✅[^rerun]". Record the extra run in [^rerun].

**N3** · LDD:166 (§3.4 rule 2) and LDD:292 (§5.3) · nit · confidence high
- **Text:** "if its request conflicts with nothing ahead of that point it is granted at once" and "granted if nothing ahead conflicts"
- **Problem:** The README's condition covers both held locks and earlier waiters. "Nothing ahead" can be read as "no earlier waiter" only.
- **Evidence:** lmgr README at REL_19_0, rule 2: "if the process's request does not conflict with any existing lock nor any waiting request before its insertion point, then go ahead and grant the lock without waiting."
- **Fix (§3.4):** "…and if its request conflicts with no held lock and no waiting request ahead of that point, it is granted at once."
- **Fix (§5.3):** "…(then it goes ahead of that waiter, and is granted at once if it conflicts with no held lock and no earlier waiter)".

**N4** · LDD:176 · nit (check i, over-broad) · confidence medium
- **Text:** "The open transaction itself is not stopped:"
- **Problem:** The holder skips the queue only. It still waits for any held lock of another session that conflicts with its new request. The measured case had no other holders.
- **Fix:** "The open transaction itself is not queued behind the `ALTER`:"

**N5** · LDD:16 (TL;DR) · nit (check j) · confidence medium
- **Text:** "A request that conflicts with a held lock, or with an earlier request that is still waiting, joins a queue ✅[^src-lmgr]"
- **Problem:** §3.4 and §5.3 now narrow this, but the TL;DR does not point to the exception. A session that already holds a lock conflicting with the waiter is put ahead of it, and is granted at once if nothing conflicts.
- **Fix:** add "(a session that already holds a lock on the object goes ahead of a waiter it conflicts with, §3.4)" after "joins a queue".

**N6** · ADV:43 · nit · confidence high
- **Text:** "…or if the session already holds that lock type, and a session that already holds a lock conflicting with a waiter's request goes ahead of that waiter ✅[^25], so a shared request queued behind a waiting exclusive one although only shared locks were held ✅[^24]"
- **Problem:** The inserted clause sits before "so". The measured shared-behind-exclusive queueing now reads as a result of the queue jump, when it follows from the first rule. Also, the Backs text of [^25] (ADV:254) does not mention the queue jump.
- **Fix:**
  - Move the new clause after the [^24] clause: "…or if the session already holds that lock type ✅[^25], so a shared request queued behind a waiting exclusive one although only shared locks were held ✅[^24]; a session that already holds a lock conflicting with a waiter's request goes ahead of that waiter ✅[^25] (the general queue rule is in …)".
  - Add "; a session holding a lock that conflicts with a waiter goes ahead of it" to [^25] Backs.

**N7** · ADV:201 (Why column) and ADV:43 · nit (unchanged text, over-broad) · confidence high
- **Text:** "A session that already holds an advisory lock gets every further request for it at once, even while others wait ✅[^1]"
- **Problem:** This holds for the mode already held, not for every request. A shared holder that asks for the exclusive lock waits for other sessions' shared locks.
- **Evidence:** 16.13 and 19.0. S1 and S2 each held `pg_advisory_lock_shared(5)`. S1 then ran `pg_advisory_lock(5)` under a 500 ms `lock_timeout` and got `55P03` after 505 ms. S1's repeated shared request was granted in 1–2 ms. The lmgr README's rule 1 also speaks of "an instance of the same lock type".
- **Fix:** "A session that already holds an advisory lock gets every further request for it in the same mode at once, even while others wait ✅[^1][^25]".

**N8** · ADV:200 · nit · confidence high
- **Text:** "a re-run gave 10, 6, 10 and 3 ✅[^33]"
- **Problem:** The numbers carry no version labels; the reader must map them onto the order "17.12, 18.3 and 19.0 and none on 16.13". They do match [^33] (3/10/6/10 for 16.13/17.12/18.3/19.0).
- **Evidence:** My own re-run gave yet another set: 9, 4, 3 and 4 on 16.13, 17.12, 18.3 and 19.0. That supports the row's "the count depends on timing, and every measured version deadlocked".
- **Fix:** "a re-run gave 3 on 16.13, 10 on 17.12, 6 on 18.3 and 10 on 19.0 ✅[^33]".

**N9** · ADV:64 · nit (KB-7) · confidence medium
- **Text:** "relies on the evaluation rule of the SELECT reference page, with the caveat given there."
- **Problem:** "there" is ambiguous: the SELECT page, or the section below.
- **Fix:** "relies on the evaluation rule of the SELECT reference page; the manual's older advisory-lock caution and what was measured are in the section below and in Edge cases."

**N10** · ADV:262 ([^33] Backs) and ADV:207 · nit · confidence high
- **Problem 1:** [^33] says it backs "How it works §6", but §6 (ADV:47) cites only [^16], [^21] and [^24].
- **Problem 2:** ADV:207 says "that query" (the manual's `pg_advisory_lock`) took exactly 100 locks, while [^33] records `pg_advisory_xact_lock`.
- **Evidence:** I ran the manual's exact `SELECT pg_advisory_lock(id) FROM foo WHERE id > 12345 LIMIT 100` on 16.13 and 19.0 over 100,000 rows: 100 session locks. The `ORDER BY id DESC` form and the forced-parallel form (plan: Limit over Gather Merge, lock evaluated at the Gather Merge) also gave 100 each. The claim holds.
- **Fix:**
  - Drop "§6" from [^33] Backs.
  - In [^33], write "`pg_advisory_xact_lock(id)` (and, in a later check on 16.13 and 19.0, `pg_advisory_lock(id)`)", or say "the same query with `pg_advisory_xact_lock`" in the row.

**N11** · LDD:196 (§3.6, `SKIP LOCKED` row) · nit (unchanged, incomplete) · confidence high
- **Problem:** The `NOWAIT` row says the `ROW SHARE` table lock is still taken the ordinary way. The `SKIP LOCKED` row does not, although the manual sentence covers both.
- **Evidence:**
  - https://www.postgresql.org/docs/19/sql-select.html: "NOWAIT and SKIP LOCKED apply only to the row-level lock(s) — the required ROW SHARE table-level lock is still taken in the ordinary way".
  - My run on 16.13 and 19.0: `SELECT … FOR UPDATE SKIP LOCKED` against `LOCK TABLE … IN EXCLUSIVE MODE` failed with `55P03` (lock timeout) after 707 ms on a 700 ms `lock_timeout`.
- **Fix:** in the `SKIP LOCKED` Scope cell add "; the `ROW SHARE` table lock still waits the ordinary way ✅[^pg-select]".

**N12** · LDD:5, ADV:6 (front matter `applies-to`) · nit · confidence high
- **Problem:** LDD's `applies-to` omits 18.7, although §3.8 and [^rerun] measure it. ADV's "Outer hash-order SELECT: PostgreSQL 17.12 and 18.7" omits the 2026-12-01 re-run on 16.13, 17.12 and 19.0 and the 19.0 `LIMIT` check.
- **Fix:**
  - LDD: add `"Lock-table re-run: PostgreSQL 18.7 (measured 2026-12-01)"`.
  - ADV: `"Outer hash-order SELECT: PostgreSQL 17.12 and 18.7, re-run on 16.13, 17.12 and 19.0 (2026-12-01)"`.

## Verified

### advisory-locks.md: about 35 changed claims verified
**Saved lab outputs, all matching:**
- T1/T2/T3 table on 17.12 (`out/advisory-17.txt`): 0.006, 0.707, 1.211 (0.002 s) and 3.020 (2.313 s).
- T2 waited 2.310–2.313 s on all four versions.
- Two keys under a 3 s limit took 4.002 s on all four.
- The session without the `SET` waited 2.511–2.517 s ("2.51–2.52").
- 5 s limit: 5.004–5.005 s.
- Drivers: 1,001–1,006 ms; `e.code=55P03` too.
- 300-round deadlocks: 0, 4, 3 and 2 on 16.13, 17.12, 18.3 and 19.0.
- [^30] JSON: `deadlock_timeout` 100 ms, 3/400 and 2/400.

**First-pass re-run files** (`/tmp/kb-review/work-pg-locks/lab/rerun`) match every [^33] number:
- 4.049–4.186 s, 2.529–2.557 s and 1,002–1,007 ms.
- 300-round deadlocks 3/10/6/10.
- Order proof 1, 8 and 1 victims per 400 on 16.13, 17.12 and 19.0, plus the controlled `40P01` and the plan.

**My re-runs:**
- `advisory.mjs` and `driver.mjs` on 16.13, 17.12, 18.3 and 19.0: outcomes identical to the saved files once timings are ignored. Timings: 4.005–4.007 s, 2.513–2.519 s, 5.017 s, drivers 1,004–1,010 ms, 300-round deadlocks 9/4/3/4.
- The worked example on all five images: same sequence and the same three `pg_locks` rows; B waited 1.453–1.462 s (the doc gives 1.457–1.464).
- The `LIMIT` checks (N10).
- Stacking on 16.13 and 19.0: two locks, after `ROLLBACK` the other session's try gives false; one unlock, still false; two unlocks, true; a third unlock returns false with the warning "you don't own a lock of type ExclusiveLock".
- Queue jump (below).
- `80259 << 32` returns `80259` (int4), and an unmasked negative hash fills the high bits. The old key formula was wrong, so the KB-13 removal is justified.

**Sources checked:**
- §13.3.5 caution text (19 and 9.5).
- SELECT 17 and 19: evaluation rule, the 9.6 note, `NOWAIT`/`SKIP LOCKED`.
- functions-admin 19: stacking, and unlock returning false with a warning.
- PgBouncer features: "Session-level advisory locks | Yes | Never" under Session / Transaction pooling.
- lmgr README rules 1–2.
- Verification status: 132 ✅ in the body, matching the line.

### locking-deep-dive.md: about 16 changed claims verified
**Re-runs on 16.13 and 19.0 confirmed:**
- **NOWAIT:** `FOR UPDATE NOWAIT` against an `EXCLUSIVE` table lock gave `55P03` lock timeout after 702–703 ms. `LOCK TABLE … ROW SHARE NOWAIT` gave `55P03` "could not obtain lock on relation" after 1–2 ms. Row-level `NOWAIT` failed in 0–1 ms.
- **Queue jump:** the holder's `INSERT`, `CREATE INDEX` and `LOCK … SHARE ROW EXCLUSIVE` were granted in 0–4 ms while the `ALTER` waited. A third session's `INSERT` and `SELECT` timed out at 502–503 ms. `pg_blocking_pids` showed the ALTER blocked by the holder.
- **Savepoint and PL/pgSQL `EXCEPTION`:** the table locked inside was readable at once after the error and before `ROLLBACK TO`, while the table locked before stayed locked.
- **Session advisory lock:** survives `ROLLBACK`.

**Lock-table exhaustion re-run (N2):** see the counts there. `pg_locks` by `classid` is in N1. Arithmetic: 6,500 × 2 = 13,000; 7,452 × 2 = 14,904; 8,700 × 2 = 17,400.

**Sources:**
- 18.6 notes: title "E.2. Release 18.6", date 2026-08-13, item text matches.
- `[^pg-rel18]` title "E.7. Release 18" is consistent with that numbering (E.5 = 18.2, 18.5 never released).
- `lock_timeout` page: "if statement_timeout is nonzero".
- Unchanged timings spot-checked against `out/locks-*.txt`: 23505 after 0.406 s on 19.0; deadlock after about 1.0 s.

**Rank rules:**
- KB-14: the new `[^pg-rel186]` is Rank 1 (`postgresql.org` `/docs/` rule) and well-formed; all external entries are Rank 1, so the order is valid.
- KB-15: new footnotes in Summary, §3.1, §3.4, §3.8 and §5.3 cite only Rank 1 sources or local lab notes; every ✅ has a footnote.
- KB-17: no same-rank conflict was introduced in LDD. ADV, which is not ranked, puts the §13.3.5-vs-SELECT disagreement under Edge cases.

**Footnotes:**
- Every `[^x]` used has an entry and every entry is used (both docs).
- Local paths exist (`concurrency-lab/*.mjs`, `out/*.json`, `out/lock-table-exhaustion.txt`, `out/serverlog-*.txt`).
- No `/tmp` paths or private identifiers.

**Validator:** `validate-knowledge.mjs` PASS (5 warnings, none in `postgresql/`).

### KB-13 (removed lines)
Every removal has a reason.

**ADV:**
- Unsaved-run numbers were replaced by saved-lab or re-run values: 3.7 s, 7.5 s, 5.5 s, 1,006 ms, the UTC T1/T2/T3 times, and the worked-example UTC times and pids 104/110. The outcomes are kept.
- The 7.5 s-under-5 s example was dropped, but 4.0 s under 3 s makes the same point. The [^16] entry still describes that run; this is harmless.
- The wrong bigint key formula was replaced.
- Chat leftovers were reworded: "versions the tested application pins", "always exactly 10 calls", the SQL Server row.
- "0 in one sample does not show that 16.13 is safe" was replaced by measured deadlocks on 16.13.

**LDD:**
- The over-broad `NOWAIT` TL;DR was replaced.
- "Neither case was measured" is now measured, and my run confirms it.
- "at the same setting the count varied by version" was dropped. It was literally true, but misleading. The numbers stay, so nothing is lost.

## Not checked
- `advisory-order-proof.cjs`, `locks.mjs`, `verify2.mjs`, `extra.mjs` and `cidx.mjs` were not re-run by me. I relied on the first-pass re-run files and the saved outputs.
- PgBouncer itself was not run.
- The first-pass F5 cross-doc contradiction (`performance/code-review/problem-classes-orm-and-migrations.md:114`) is outside this group and still open (T-68).
- Containers `kbrev2-pg-locks-*` were removed.
- Work copy: `/tmp/kb-review/work2-pg-locks/`.

## Applied (phase 2, on coordinator request)
LDD = locking-deep-dive.md, ADV = advisory-locks.md. New local references: LDD [^rerun2], ADV [^35] (second review re-run, 2026-12-01). New Rank 1 references in LDD: [^pg-rel1711] (17.11 notes), [^pg-rel1615] (16.15 notes), placed after [^pg-rel186].
- G1+N1 → LDD:223: per-table second lock = row type in `pg_type`, plus one schema lock on all five; "minor release decides, not major version": 16.15/17.11/18.6 of 2026-08-13 ✅[^pg-rel1615][^pg-rel1711][^pg-rel186]; 16.13 and 18.3 are earlier minors.
- N2 → LDD:223: 16.13 count given as 12,824–12,872 over three runs ✅[^rerun][^rerun2].
- N3 → LDD:166, LDD:292: grant condition now "no held lock and no waiting request ahead".
- N4 → LDD:176: "not queued behind the `ALTER`".
- N5 → LDD:16: TL;DR notes the holder exception (§3.4).
- N11 → LDD:196: SKIP LOCKED row: table lock still waits (707 ms) ✅[^pg-select][^rerun2].
- N12 → LDD:5, ADV:6: applies-to adds re-run dates, 18.7, release notes.
- G2 → ADV:97–101: caution now covers explicit ordering and LIMIT; "settled" → "what was measured".
- N6 → ADV:43: queue-jump clause moved after the [^24] clause; [^25] Backs (ADV:256) extended.
- N7 → ADV:43 and ADV:203: "in the same mode"; shared-holder exclusive request waited ✅[^35].
- N8 → ADV:202: re-run counts labelled by version, plus ranges over three samples ✅[^33][^35].
- N9 → ADV:64: ambiguous "there" replaced.
- N10 → ADV:209 (xact variant named; session variant repeated ✅[^35]) and ADV:264 ([^33] Backs: How it works §8 and §9, Worked example, Edge cases).
- ADV Verification status: 136 ✅ / 0 ⚠️.
- Validator: PASS (5 warning(s)), none in postgresql/.
