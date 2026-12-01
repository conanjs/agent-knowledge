---
schema: knowledge-doc/v1
type: how-to
topic: software-design/batch-commands
status: verified
applies-to: ["Node.js 24.22.1", "TypeScript 5.9.3", "Docker with PostgreSQL 17.12"]
derived-from: [software-design/batch-commands/validation-and-error-contracts.md, software-design/batch-commands/atomic-writes-and-retries.md, software-design/batch-commands/performance-and-evidence.md]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [testing, reproducibility, benchmarking]
---

# Verifying a change to a batch-command service

## Summary
**TL;DR:** Use value tests for rules, two real connections for synchronization, and a measurement with a reference output for optimization. Each can pass while the other two fail.

**Use this when:** reproducing the fake-seat examples, or judging a proposed change to a similar function without touching real data.

## Goal & prerequisites
Run from the **root** of this knowledge repository. You need Node.js 24 (tested with 24.22.1), Docker able to run the `postgres:17` image and, for type checking, `tsc` 5.9.3 on your `PATH`. Node can strip types from the `.mts` example and run it, but it does **not** type-check; that is `tsc`'s job. No passwords, database ports or mail services are needed. ✅[^1][^2]

## Steps
1. **Check the contract.** Run `node --test research/batch-commands/contract.test.mjs`. When changing a rule, add a case that tells the old behaviour from the new one, for example a seat that is both closed and already held. If `tsc` is available, also run `tsc --strict --target ES2022 --module NodeNext --noEmit research/batch-commands/contract.mts`.
2. **Check two independent sessions.** Run the command below. It reads the script from standard input, mounts no host folder, opens no port, and runs a fresh PostgreSQL cluster in a throwaway container. `postgres:17` is a moving tag; the version line at the top of the output shows what actually ran. Keep the image you used, or pin its digest, when comparing two runs. ✅[^2][^3]

   ```sh
   docker run --rm -i --network none --user postgres --entrypoint bash postgres:17 < research/batch-commands/postgres.sh
   ```

   If the change touches the isolation level or the lock timeout, run `research/batch-commands/isolation-variants.sh` the same way: it repeats the two-session schedule at READ COMMITTED, REPEATABLE READ and SERIALIZABLE, with the first session committing or rolling back, plus one `lock_timeout` case ([atomic writes and retries](atomic-writes-and-retries.md) §2 has the expected results).

3. **Check the cost.** Run `node research/batch-commands/measure.mjs`. It compares the three outputs with a reference implementation before timing. Keep the runtime versions, data sizes, probe counts, medians and min–max ranges, not only the winner. ✅[^4]
4. **Choose the tests your application still needs.** To prove the wiring, check that the real entry point applies the input reader, that every write uses the same transaction, and read back from **another connection after the transaction ends**. A lost reply after a write needs a receipt test; a duplicate delivery needs a test of the receiver's effect. A fake repository that only counts calls does not prove durable state.

## Verify

| Expected output on the tested versions | What it proves | What it does not prove |
|---|---|---|
| `node --test`: `tests 9`, `pass 9`, `fail 0`; `tsc` exits with code 0 | Normalization over 27 input triples, 16 flag combinations, 6 row orders, the counter-example for splitting a batch, and a task still alive after the combined promise rejected | No database or real server is involved in these tests ✅[^1] |
| `contended row: wait observed, A changed 1, B changed 0; holder=A` | A real wait between two sessions; the write condition was re-checked | Not that every isolation level or locking method gives the same output ✅[^3] |
| `partial match: 1 of 2; rollback left 102 free and removed tentative event` | After rollback, neither the matched seat nor the tentative event remains | A real application must still decide to roll back when the count falls short |
| `two deliveries, one receipt, one local increment; no external messages sent` | Applying the same key twice increments once **within the same store** | Not exactly-once email delivery |
| `command replay: same ticket, changed argument refused, different caller did not reuse ticket` | A resend with the same intent gets its receipt back; wrong parameters and a different caller are told apart | Receipt expiry policy was not tested ✅[^3] |
| The `n=10` line (JSON field `"n":10`) reports 20 errors and 60 comparisons on the recorded V8 build; lines for `n=100` and `n=1000` follow | The same output can be compared and the cost model checked | Comparison counts may change with the engine version; times are not pass/fail thresholds |

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Node runs fine, `tsc` reports errors | The two commands check different properties | Fix the type contract; do not drop `--strict` to get a green run |
| The container does not start, or `postgres:17` is missing | The synchronization test has not started yet | Use local Docker with the official image. Do not substitute a shared-environment connection string |
| B is not observed being blocked by A | The schedule's precondition was not met; the final value alone is not enough | Keep two separate connections and check the blocking relation; treat a script error as a failed test |
| Counts match, microseconds differ | Machine, background load and engine may differ | Repeat with the same versions and batch sizes; measure the path you want to improve before concluding |

## Takeaways
- When reporting a synchronization test, state the two connections, the isolation level, when the observation happened, and the state after `COMMIT` or `ROLLBACK`.
- When reporting an optimization, keep "same output", "less work" and "users wait less" as three separate results.

## Verification status
- Verified: 6 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- [Test runner](https://nodejs.org/docs/latest-v24.x/api/test.html) and [Modules: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html) — Node.js 24.x manual; [contract.test.mjs](../../../research/batch-commands/contract.test.mjs) — the cases and counts that were run. [^1]
- [docker container run](https://docs.docker.com/reference/cli/docker/container/run/) — Docker, living. Backs: running an image, standard input, network mode and container cleanup. [^2]
- [Transaction Isolation](https://www.postgresql.org/docs/17/transaction-iso.html) — PostgreSQL 17 manual; [postgres.sh](../../../research/batch-commands/postgres.sh) — the schedule, the observation method and the post-transaction checks. [^3]
- [Performance measurement APIs](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html) — Node.js 24.x manual; [measure.mjs](../../../research/batch-commands/measure.mjs) — how the measurement is built and its output checked. [^4]
- Source deep dives: [validation contracts](validation-and-error-contracts.md), [synchronization](atomic-writes-and-retries.md) and [performance](performance-and-evidence.md).

## Related
- [Topic map and self-check questions](index.md).
