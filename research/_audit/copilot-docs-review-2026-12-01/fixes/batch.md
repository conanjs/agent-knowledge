# batch — phase 2 fixes

## Applied
- **B1:** `atomic-writes-and-retries.md` §2, step 3 plus a new paragraph after it.
  - New paragraph: at `REPEATABLE READ` / `SERIALIZABLE`, B gets `40001` "could not serialize access due to concurrent update" instead of 0 rows.
  - States the re-run: 17.12 and 19.0; RC (READ COMMITTED) gave 0 rows; RR (REPEATABLE READ) and SER (SERIALIZABLE) gave `40001`; 1 row at every level when A rolls back.
  - TypeORM 0.3.31: the isolation level is an optional first argument; on a throw, it rolls back and rethrows.
  - Cites [^2][^7][^10][^14]. [^7] now also cites `EntityManager.ts` at tag 0.3.31. New local-artifact entry [^14] describes the run.
- **B2:** `atomic-writes-and-retries.md` §3, retry table, `40P01` row.
  - Names `55P03` for a `lock_timeout` expiry, with my re-run: `SET LOCAL lock_timeout='200ms'` gave "ERROR: 55P03: canceling statement due to lock timeout" on 17.12 and 19.0.
  - Says the manual calls retrying `40P01` advisable and gives no advice for `55P03`.
  - Links the isolation deep dive. Cites [^5][^10][^11][^14].
- **B3:** `performance-and-evidence.md` References [^9]: added Prometheus *Metric and label naming*, the page that says no user IDs or email addresses as labels.
- **B4:** `atomic-writes-and-retries.md`, §1 table row "Take a seat" and §2 step 3.
  - The re-check happens only when the other session commits.
  - On rollback, B updates the row it originally found, with no re-check; the manual describes both branches.
  - Measured: 1 row, holder `B`.
- **B5:** `atomic-writes-and-retries.md`, §1 table row "Two changes in the same store": "Calls through the global entity manager, even to the same database, calls to another store, …".
- **B6:** `atomic-writes-and-retries.md` §4, step 3: the deliveries ran "one after the other, at the default `READ COMMITTED`"; added "Concurrent deliveries were not tested." Added [^2].
- **B7:** `performance-and-evidence.md` References [^7]: added the gRPC *Status Codes* page (`DEADLINE_EXCEEDED` even when a state change completed).
- **B8:** `performance-and-evidence.md` §2.
  - Changed "the ranges overlap" to "in that run the ranges overlap"; the original numbers are kept.
  - Added the re-run ranges: same counts in 6 re-runs; at n=10 the ranges overlapped in 2 of 6; the median gap was 0.50–0.60 µs; at n=1,000 the `scanSort` median was 48,895.92–73,287.57 µs in the 3 full re-runs; the order never changed.
  - New local-artifact entry [^10].
- **B9:** `validation-and-error-contracts.md` §2, after the `never`/`push` paragraph.
  - Says this is looser than [immutability](../functional-modeling/immutability.md), with the link.
  - The `push` is a readability choice, and the tests pass frozen `ids`/`rows` [^1].
  - The functional-modeling docs are untouched.
- **B12:** `performance-and-evidence.md` §1 table, `rankSort` row: "the table has a fixed cost" → "rebuilds the `n`-entry table on every call".

## Not applied
- **B10** (the "Feature really disabled" row): evidence too weak. The row is generic and not wrong; my confidence was low.
- **B11** (widen `applies-to` to 18.7/19.0; add Related links to the PostgreSQL deep dives): scope.
  - The current text is not wrong.
  - The 18.7/19.0 identical runs are recorded in [^14].
  - The isolation deep dive is now linked from the B2 row.
- **B13** (`batch-commands/index.md` vs the folder form): not wrong. Both links resolve, and GitHub does not auto-render `index.md`, so the explicit file link is not worse.

## Validator
- `knowledge validate: 644 docs, 61 deep dives, 182 indexes … FAIL (3)`.
- All three FAILs are KB-12 errors in `postgresql/transactions-and-isolation-deep-dive.md`, which belongs to another group.
- No FAIL or warning in `batch-commands/` or `software-design/index.md`.

## Files changed
- `knowledge/software-design/batch-commands/atomic-writes-and-retries.md`
- `knowledge/software-design/batch-commands/performance-and-evidence.md`
- `knowledge/software-design/batch-commands/validation-and-error-contracts.md`

Unchanged: `index.md`, `verification-playbook.md`, `knowledge/software-design/index.md`. No lab files edited, no git commands run.
