---
schema: topic-index/v1
kind: subtopic
topic: software-design/batch-commands
last-updated: 2026-12-01
---

# Designing a batch-command service: from request form to saved result

A learning path for anyone writing or maintaining a service that accepts many codes in one request. The question running through it: **if two people book the same seat, one seat is sold out and one caller never gets a reply, what must the system return, and what ends up saved?** Three deep dives and one how-to use fake seat data; they do not describe any running system. Not covered: distributed transactions across services, and in-process locking details (see `concurrency/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [Validation and error contracts](validation-and-error-contracts.md) | deep-dive | From unknown data to a pure decision: normalization, staged errors, code and reason order, expected errors versus infrastructure errors. | verified |
| [Synchronization, transactions and resends](atomic-writes-and-retries.md) | deep-dive | From a condition on one row to a batch-wide invariant: two sessions writing at once, rollback, receipts and the outbox. | verified |
| [Performance with evidence](performance-and-evidence.md) | deep-dive | Three order-preserving algorithms, probe counts and measured times; separating processing cost from waiting for connections, queries and locks. | verified |
| [Verification playbook](verification-playbook.md) | how-to | Commands, expected outputs and limits: type checking, 9 Node tests, two PostgreSQL sessions and the JavaScript measurement. | verified |

**Read by problem**, not necessarily in order:

| When you face this question | Read next | Self-check |
|---|---|---|
| How do I split a function so it is easy to change without changing the business behaviour? | [Functional core and imperative shell](../functional-modeling/functional-core.md), [design principles](../design-principles/index.md) | Turn one rule into a function that receives facts; does its test need no network, real clock or mock? |
| Why does bad data get in even though I use types? | [Types as rules](../functional-modeling/types-as-rules.md), [immutability](../functional-modeling/immutability.md) | Point to where real data is read and where the compiler checks the program. |
| Throw, return a reason, or log? | [Stable error codes](../../error-handling/error-codes.md), [HTTP error mapping](../../web-apis/http-error-mapping.md), [structured logging](../../operations/structured-logging.md) | Does the receiver need to fix the input, change state or reconcile? Are contact details leaking into logs? |
| Can every read run concurrently? | [Structured concurrency](../../concurrency/structured-concurrency.md), [cancellation in Node](../../js-runtime/abort-signal.md) | Who is still working after the combined call fails, and who may stop it? |
| Do I need a lock, a cache or a resend? | [The synchronization deep dive](atomic-writes-and-retries.md), [optimization techniques](../../performance/optimization/index.md) | Which facts may be stale? If the write finished but the caller does not know, what identifies the *attempt*? |
| Change the algorithm or change the query? | [Asymptotic notation and cases](../../algorithms/fundamentals/asymptotic-notation-and-cases.md), [performance measurement](../../performance/measurement/index.md), [JavaScript best practices](../../javascript/best-practices/index.md) | With 10 codes and then 1,000, which part changes the probe count and which changes the number of round trips? |
| What do I test when replacing the store or versioning the contract? | [Testing functional cores](../functional-modeling/testing.md), [architecture styles with adapters](../architecture-styles/index.md), [versioning](../../versioning/index.md) | Do reason codes, repeatability, order and historical snapshots keep their old meaning? |

## References
- [TypeScript Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) — TypeScript, living. Backs: type branches at the boundary and in the core.
- [Transaction Isolation](https://www.postgresql.org/docs/17/transaction-iso.html) — PostgreSQL 17 manual. Backs: the basis of the two-session test.
- [Lab folder](../../../research/batch-commands/) — synthetic data and the code to rerun everything.

## Related
- [Software design](../index.md) · [error handling](../../error-handling/index.md) · [concurrency](../../concurrency/index.md) · [performance](../../performance/index.md).
