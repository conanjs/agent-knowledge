# pg-tx second-pass fixes, 2026-12-01

The three pg-tx doc files were edited; nothing else. The validator passes with 7 warnings, none in these files.

| Finding | Where | What changed |
|---|---|---|
| S2-1 | EN:299 (Fix cell) | Rewritten: "at 64 or fewer"; `RELEASE` does not free a subxid. "Roll back and then release" now applies only to a path that discards the savepoint's work. Added that the overflow mark stays until the transaction ends. Cites ✅[^src-xact][^rerun]. |
| S2-1 | EN:347 [^rerun] (3) | Recorded the outer-savepoint run: 70 released inserts, then `ROLLBACK TO` the outer savepoint, gave 0 and `true` on 16.13–19.0. Also recorded 10 iterations of `ROLLBACK TO` without `RELEASE` giving 9 and `false`. |
| S2-2 | EN:59 | 40001 also comes when a recovery conflict cancels a query or ends its session ✅[^src-postgres]. |
| S2-2 | EN:248 | Now reads "hot-standby recovery conflicts, some of which close the connection (retry on a new one)". |
| S2-2 | EN:289 | Hot-standby cases spelled out: the statement is cancelled with 40001; inside a subtransaction or idle in a transaction, FATAL 40001; a replayed `DROP DATABASE` gives 57P04. |
| S2-2 | EN:344 | The [^src-postgres] "Backs:" now covers the FATAL path and 57P04. |
| S2-3 | EN:244 | The REPEATABLE READ snapshot exemption list is now the source's full list: adds `RESET`, `SET CONSTRAINTS`, `UNLISTEN`, `FETCH`, `CHECKPOINT`, and `WAIT FOR` on 19. Cites ✅[^src-pquery][^rerun]. |
| S2-3 | EN:101 | Adds "the source exempts a fixed list of statements, given in §5.1 ✅[^src-pquery]". |
| S2-3 | EN:345 | New Rank 1 reference [^src-pquery], `pquery.c` at REL_19_0 (GitHub blob URL), placed after [^src-postgres] and before the local entries. |
| S2-3 | EN:347 [^rerun] | Recorded the run on 16.13 and 19.0: `SET CONSTRAINTS ALL DEFERRED`, `UNLISTEN *`, `CHECKPOINT` and `RESET work_mem` did not take the snapshot. |
| S2-3 | VN:37 | Same exemption list, in Vietnamese. Cites ✅[^iso][^pquery][^rerun]. |
| S2-3 | VN:82 | [^rerun] now records the second run (16.13, 19.0). |
| S2-3 | VN:83 | New reference [^pquery], the `pquery.c` blob URL. |
| S2-4 | EN:119 | "concurrent delete" now covers `UPDATE` or `DELETE`. `FOR UPDATE` says "concurrent delete" on 19.0 and "concurrent update" on 16.13–18.7. The run is recorded in [^rerun] (3). |
| S2-5 | EN:152 | Now reads "when only one of them checked, or neither did, the second failed with 23505". The four combinations are recorded in [^rerun] (3). |
| S2-6 | EN:5 | `applies-to` now ends "…rechecked 2026-12-01, some checks also on 18.7". |
| S2-6 | EN:81 | Now "only once it, or a subtransaction inside it, writes" (covered by the existing [^pg-subxacts]). The `ROLLBACK TO` overflow now holds "on 16.13, 17.12, 18.7 and 19.0". |
| S2-6 | EN:347 | "Lead reviewer check…" replaced by "(3) A second set of `psql` runs, same day, on 16.13, 17.12, 18.7 and 19.0, with `pg_stat_get_backend_subxact()` read from a second session on the same server", followed by the results. No review roles remain. |
| S2-7 | TT:53 | Cost now rests on transition relations holding every changed row image ✅[^create] and on the `AFTER` event being kept to the end of the statement ✅[^trigger]. Notes that the manual's "`BEFORE` is cheaper" is about row-level triggers, and that transition tables need `AFTER` ✅[^create]. |
| S2-7 | TT:72–73 | The "Backs:" text of [^create] and [^trigger] is extended to match. |
| S2-8 | VN:65 | ✅[^tx] moved to the end of the pool-lifecycle sentence. The request-key advice is left unmarked. |
| S2-9 | EN:341 | The [^pg-rel17] URL is now `https://www.postgresql.org/docs/17/release-17.html`, matching its title. |

Not applied: none.

KB-13: only the wrong or unscoped parts were replaced. Front-matter keys and dates are unchanged. No /tmp paths were added.

Validator: `PASS (7 warning(s))`. The two new KD-9 warnings are in gcp/storage-copy-preconditions.md and postgresql/advisory-locks.md, which belong to other groups.
