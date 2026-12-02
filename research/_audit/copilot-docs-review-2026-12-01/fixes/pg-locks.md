# pg-locks fixes (phase 2)

Files changed: `knowledge/postgresql/advisory-locks.md` (ADV) and `knowledge/postgresql/locking-deep-dive.md` (LDD). Nothing else was touched: no lab files, no TRACKER, no problem-classes doc, no git.

## Applied

**F1 (error) → LDD:223 (§3.8).** The original table counts are kept. Added:
- the re-run counts: 12,871 on 16.13 and 7,452 on 18.7;
- that tables are not lock entries: 16.13 and 18.3 hold 1 lock per `CREATE TABLE`, while 17.12, 18.7 and 19.0 hold 2;
- the 18.6 release note behind that change, with a new reference `[^pg-rel186]` (Rank 1);
- the derived limits in lock entries: ~13,000 / ~13,000 / ~14,900 / ~17,400.

The misleading "at the same setting the count varied by version" is removed.

**F2 (gap) → ADV, three places.**
- ADV:97–99: one sentence that §13.3.5 still cautions about `LIMIT` and evaluation order (✅[^1]), pointing to Edge cases.
- ADV:64: "another documented way to enforce this order" becomes "relies on the evaluation rule of the SELECT reference page, with the caveat given there".
- New Edge-cases row, ADV:207 "Manual pages disagree on `LIMIT` and lock functions": both manual statements, plus my 19.0 measurement (exactly 100 locks for the manual's LIMIT example, an ORDER BY DESC form and a forced parallel plan) ✅[^1][^29][^33].

**F3 (gap) → LDD and ADV, four places.**
- LDD:166 (§3.4 rule 2): a session holding a lock that conflicts with a waiter goes ahead and "is granted at once if nothing ahead conflicts".
- LDD:176: the incident now stops new queries "from sessions that hold no lock on it", plus the measured holder exception on 16.13 and 19.0 (`INSERT` and `CREATE INDEX` granted while the `ALTER` waited).
- LDD:292 (§5.3 invariant): exception widened.
- ADV:43: the same queue-jump clause added (✅[^25]).

**F4 (gap) → LDD:16 (TL;DR).** It now says `NOWAIT` fails at once for row locks and `LOCK TABLE`, while a `SELECT ... NOWAIT` still waits for its table lock (✅ adds [^pg-select] and [^rerun]).

**F6 (gap) → ADV:202, pool edge-case row.** Added:
- measured stacking: a key locked twice was still held after one unlock;
- the PgBouncer transaction-mode note: session-level advisory locks are not supported (new reference [^34]), and an unlock on another server connection returns `false` (✅[^1][^2]).

The Why column now also says requests stack (✅[^2]), and the Backs text of [^2] is extended.

**F7 (gap) → ADV, unsaved-run numbers replaced with saved-lab values and re-run ranges.**
- ADV:47–54 (T1/T2/T3 table): times are now seconds from start in the saved 17.12 run; T2 waited 2.310–2.313 s on 16.13–19.0 ([^24]). The earlier run [^16] is kept as "same order".
- ADV:69: dropped the unsaved 3.7 s and 7.5 s; the cell now gives 4.002 s on 16.13–19.0 (saved) and 4.05–4.19 s (re-run).
- ADV:72: dropped 5.5 s; the cell now gives 2.51–2.52 s (saved) and 2.53–2.56 s (re-run).
- ADV:75: "3.7 s" becomes "4.0 s" ([^24]).
- ADV:76: dropped the unsaved "1,006 ms"; kept the saved 1,001–1,006 ms and added 1,002–1,007 ms from the re-run.
- ADV:150–165 (Worked example): re-run on 16.13, 17.12, 18.3 and 19.0 with the artifact's exact sequence. The table is now in seconds from flow A's start (17.12), flow B waited 1.457–1.464 s across versions, and the pg_locks table shows sessions A/B instead of run-specific pids. [^22] is kept as the earlier run.
- ADV:196 (lock_timeout row): added [^24] to the 5.0 s claim.
- New local reference [^33] describes all re-runs: images, versions, date, steps and results.

**F8 (nit, a varying number) → ADV:200.** Added the re-run collision counts (3 on 16.13, 10 on 17.12, 6 on 18.3, 10 on 19.0). "0 in one sample does not show that 16.13 is safe" becomes "every measured version deadlocked".

**F9 (nit, misleading without the setting) → ADV:182–187.**
- Added that the 200-pair stress counts were measured with `deadlock_timeout` lowered to 100 ms, and noted the same in reference [^30].
- Added the re-run: the controlled deadlock on 16.13, 17.12 and 19.0, and 1, 8 and 1 victims/400.

**F10 (nit, broader than its source) → LDD:201.** The sentence now starts "When `statement_timeout` is non-zero, …", which is the manual's condition.

**F14 (nit, misdescribes the lab's key) → ADV:43.** The bigint key now reads `(80259::bigint << 32) | (hash::bigint & 4294967295)` with the reason for the mask, as `verify2.mjs` does.

**F15 (nit, KB-7: text that reads as a reply to the chat) → ADV.**
- ADV:76: "These are the versions the tested application pins" becomes "Only these two client versions were tested".
- ADV:146–147: '"always exactly 10 calls" is too broad (see Edge cases)' becomes a standalone sentence.
- ADV:208: the SQL Server row is reworded as "Assuming another database engine evaluates output expressions after sorting and limiting".

**Extra evidence from the re-run → LDD:100 and LDD:289.** "Neither case was measured" is replaced by the 16.13 and 19.0 measurement: on an error inside a savepoint, and inside a caught PL/pgSQL exception block, only the locks taken since it are released before `ROLLBACK TO`; a session-level advisory lock survived `ROLLBACK`. The §5.3 invariant gets [^rerun]. A new local reference `[^rerun]` in LDD describes all deep-dive re-runs.

ADV Verification status is updated to 132 ✅ / 0 ⚠️ (the validator's count).

## Not applied
- **F5** (cross-doc contradiction with problem-classes-orm-and-migrations.md:114): the coordinator said not to edit that file; it is tracked as T-68.
- **F11** (fast-path sizing attributed to the 19.0 source): the sentence is literally true. The 18.3 measurement in the same paragraph already shows the behaviour on 18, so the nit is not misleading enough to change.
- **F12** (TypeORM `err.code` also carries `55P03`): the current text (`driverError.code`) is correct; adding the property would widen scope.
- **F13** (`hashtext` is undocumented): the current text is not wrong; a note would be an addition.
- **F16** (a key-registry table with UNIQUE as a further trade-off): a new alternative design, so scope.
- Reference [^29] still cites the PG 17 SELECT page. The wording is identical on 19, so it is not wrong.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: `PASS (5 warning(s))`. None of the warnings is in `knowledge/postgresql/`; the 5 are pre-existing KD-6 and DD-4 warnings in other topics. The earlier KD-9 count warning on advisory-locks.md is fixed.
