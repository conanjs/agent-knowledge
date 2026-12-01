# batch-copilot fixes (2026-12-01)

## Applied

**B1 → `research/batch-commands/isolation-variants.sh` (new) and `atomic-writes-and-retries.md` [^14]**
- The script follows `postgres.sh`'s style. Its header comment says what it checks and gives the `docker run` command.
- It runs the 7 cases from the review (3 isolation levels × COMMIT/ROLLBACK, plus the lock_timeout case). Each case checks with `pg_blocking_pids` that A blocks B before A ends, and the script stops on any unexpected result.
- Run once from the repo copy: exit 0 on postgres:17 (17.12) and postgres:19 (19.0), with 7 result lines each.
- [^14] now cites the script instead of "postgres.sh, varied by hand", and records the run (command, images, date, results).
- The lock_timeout case now uses `'1s'` instead of `'200ms'`. This gives the observer time to see the wait before B gives up. The §3 row text was changed to match.

**B2 → `atomic-writes-and-retries.md:63`**
- Added that in this schedule B takes its snapshot with its first statement, the `UPDATE`, before A commits.
- Added that if B's first statement came after A's commit, B would match 0 rows with no error. I ran this case by hand on 17.12 at REPEATABLE READ and SERIALIZABLE (0 rows, holder A) and recorded the run in [^14].

**B3 → `atomic-writes-and-retries.md:63`**
- The TypeORM wrapper rolls back and rethrows "when the callback throws, for example because a query in it failed with `40001` and the callback did not catch the error".

**B4 → `atomic-writes-and-retries.md:86`**
- Now quotes the manual: "It may also be advisable to retry deadlock failures". This is backed by [^10], the PG 17 page on handling serialization failures.

**B5 → `atomic-writes-and-retries.md:5`**
- applies-to now reads: "PostgreSQL 17.12; isolation-level and lock_timeout variants also on 19.0; postgres.sh also on 18.7 and 19.0" and "READ COMMITTED; REPEATABLE READ and SERIALIZABLE in the §2 contrast".

**P1 → `performance-and-evidence.md:52`, `:5` and [^10]**
- "0.50–0.60 µs each time" became the range across all ten re-runs:
  - 8 on macOS arm64: 5 full runs and 3 read only for `n=10`;
  - 2 full runs on linux-arm64 in the `node:24.22.1-bookworm-slim` container.
- At `n=10`:
  - the ranges overlapped in 3 of the 10 runs;
  - the `scanSort` median was higher than the `rankSort` median every time, by 0.18–0.68 µs;
  - by platform: 0.50–0.68 µs on macOS; 0.18 µs in one container run and 0.50–0.60 µs in the other.
- At `n=1,000` the `scanSort` median was 47,451.34–73,287.57 µs across the 7 full re-runs.
- [^10] now records my 4 runs with their medians.
- applies-to notes the Linux re-runs.

## Not applied
- **I2** (software-design/index.md Related): the coordinator said to skip it.
- **C1–C5 and I1**: the coordinator fixed or owns them.
- **Follow-up, outside the allowed files:** `verification-playbook.md` does not mention `isolation-variants.sh`.

## Validator
`knowledge validate: 644 docs, 61 deep dives, 182 indexes — PASS (5 warning(s))`. The warnings are KD-6 for `ai-agents/graph-engineering-study-guide.md` and four DD-4 warnings in `documentation/` and `architecture-styles/`; none is in the edited files. No `/tmp` paths in the edited files or in the new script.
