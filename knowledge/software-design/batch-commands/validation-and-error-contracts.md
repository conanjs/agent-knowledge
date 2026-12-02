---
schema: deep-dive/v1
topic: software-design/batch-commands
status: verified
applies-to: ["TypeScript 5.9 strict", "Node.js 24.22.1", "synchronous rules over a materialized batch"]
last-verified: 2026-12-01
last-updated: 2026-12-01
synthesized-into:
  - { path: software-design/batch-commands/verification-playbook.md, on: 2026-12-01 }
tags: [validation, functional-core, error-handling, contracts, determinism]
---

# Validation contracts for a batch command: which errors come back, in which order

## Summary
**TL;DR:** For a command that books several items at once, "write all or nothing" does not say whether the caller gets **one** reason or **every** reason for a refusal. Keep three jobs apart: reading untrusted input, deciding from facts already gathered, and only then writing. Done that way, you can change how data is fetched without changing what the caller sees.

**Use this when:** writing a `validate` or `submit` function, turning a chain of `if` statements into `map`/`flatMap`, or explaining why two invalid items produced three error rows.

**Depth:** a seat-booking example with two rule stages; normalization and limits; the error contract, ordering and duplicate data; the boundary between pure rules and operations that can fail. The example's code and tests are in the [lab folder](../../../research/batch-commands/).

## 1. Fix what the caller observes before writing the function

Think of the batch as a booking form. A clerk first checks the form is readable, then looks up the ledger to see whether each seat is open, then checks payment conditions. "The ledger could not be read" is not the same as "the customer wrote a wrong seat number". In the **illustrative contract** below, input that has been read is handed to later steps in exactly one shape. The policy is a product choice, not a TypeScript rule. ✅[^1]

| Decision to make | Policy in the example | Counter-example if chosen differently |
|---|---|---|
| What is counted? | 1–10 items **before** removing duplicates | Eleven copies of one code are still refused; counting after deduplication would accept them |
| Which code is one seat? | Trim both ends, check 1–8 ASCII letters or digits `0–9`, uppercase, keep the first occurrence | `[" s2 ","S1","s2"]` becomes `["S2","S1"]`; letters are checked before uppercasing so `ß` cannot become the code `SS` |
| A seat fails a basic condition? | Stage 1 takes **the first reason per code**: not found → closed → already held. If any code fails stage 1, the whole batch stops there | This is not "stop at the first bad *code*" |
| The whole batch passes stage 1? | Stage 2 collects **every** missing condition, in order: unpaid, unconfirmed | One seat can appear twice in the error list |
| Which error comes first? | The order of codes the caller sent, then the rule order within that code | Database row order, network reply order and alphabetical order are not this contract |

✅ The rows above describe [the `parseKeys` and `decide` functions](../../../research/batch-commands/contract.mts); the tests have separate cases for each stage. If "book whatever seats are available" is the real requirement, change the result contract **and** the transaction boundary, not just one `return` statement. [^1]

## 2. Four roles, three kinds of outcome

- **Input reader** — its job: turn an unknown value into a list of codes, via `parseKeys(raw)`.
- **Orchestrator** — its job: gather facts and decide whether to call the write step, via injected read/write functions.
- **Rule core** — its job: decide from values already received, via `decide(ids, rows, taken)`.
- **Data store** — its job: decide which changes are actually saved, via a transaction.

```text
raw data → parseKeys ──malformed──→ bad-input
               │
               ▼
           read facts  ←────── process / data-store boundary
               │ read succeeded
               ▼
           decide (local) ──rule violated──→ refused
               │ ready: not yet saved
               ▼
           conditional write ──commit──→ receipt
```

1. **The reader** checks the value at run time. With a synchronous Zod schema, `safeParse` returns `{success: true, data}` or `{success: false, error}`; `parse` throws `ZodError` on invalid input. Casting a value to a TypeScript type does not replace this step. ✅[^2][^3]
2. **The orchestrator** gathers *one set of facts* for this decision. The core does not read the clock, dynamic configuration, the network or the database. If "still valid" is a rule, pass both `now` and the expiry time; you can then test just before, exactly at and just after the cutoff without waiting for a clock. This applies the [functional core](../functional-modeling/functional-core.md) idea.
3. **The core** builds a lookup table with one row per code, but iterates over **the input code array**. A `Map` holds one value per key; setting a key again replaces the value. The example deliberately throws if the data read breaks the one-row-per-code assumption. If several rows per code are legitimate, group them or pick one by an explicit rule before calling the core. ✅[^1][^4]
4. **Orchestrator → store:** only the `ready` branch reaches the write step. Facts can change after the read; `ready` is a conclusion about *the facts that were read*, not a promise that the seat is held. How to keep that promise at the write is covered in the [transactions doc](atomic-writes-and-retries.md).

A tagged type says which branch carries which data. In the implementation, `ready` has `ids` and `refused` has `phase, issues`; a dependency failure must not be turned into either of them. When a set of tags grows, the compiler can be asked to flag every place that does not handle the new tag:

```ts
import type { Decision } from "./contract.mts";
function impossible(value: never): never { throw new Error("Unhandled outcome"); }
function describe(d: Decision): string {
  switch (d.kind) {
    case "ready":   return `ready: ${d.ids.length}`;
    case "refused": return `${d.phase}: ${d.issues.length}`;
    default:        return impossible(d);
  }
}
```

✅ `never` checks **that every branch is handled, at compile time**; it does not check data arriving over the network. A local array that is freshly created and then `push`ed to does not break observable purity, as long as no input or shared state is modified or leaked. In the lab, the same input values gave the same result even when the order of the rows read was changed; this is not a proof for every program that uses `push`. [^1][^3] This is looser than [immutability](../functional-modeling/immutability.md), which keeps mutation out of core steps unless a measured performance reason is recorded; here the local `push` is a readability choice, and the tests pass frozen `ids` and `rows`, so a write to them would throw. [^1]

## 3. One run you can compute by hand

**Input:** `[" s2 ", "S1", "s2"]`. Rows come back in reverse order: `S1` open, paid, unconfirmed; `S2` open, unpaid, unconfirmed. No seat is held.

| Step | State after the step |
|---|---|
| 1. Read the form | `["S2","S1"]` |
| 2. Check availability | Both found, open and not held; stage 2 may run |
| 3. Check final conditions | `S2/unpaid`, `S2/unconfirmed`, `S1/unconfirmed` |
| 4. Decide | `kind="refused"`, `phase="confirmation"`; no "booked" list |

**Change one fact:** if `S1` is closed, the result is only `S1/closed` at stage 1, without the two stage-2 errors of `S2`. If every condition holds, `ready.ids = ["S2","S1"]`. ✅[^1]

### Which transformations keep the meaning?

| Property of the example | What it allows | Limit or counter-example |
|---|---|---|
| Normalizing twice equals normalizing once: `N(N(x)) = N(x)` when the first pass is valid (`N` returns the code list) | Moving normalization to the boundary without creating extra codes | Do not drop the limit on the raw list: eleven copies do not become one valid form just because the reduced result has one code |
| Independent of the order of **rows read**, when each code has one row | Splitting reads into groups, then merging the facts before deciding | Changing the order of **requested codes** does change the order of reasons. The two orders are not interchangeable |
| Mapping one code to **0, 1 or many** reasons, then concatenating (`flatMap`) | Fits independent conditions inside stage 2; a plain `map` would give nested lists | Do not `flatMap` **whole decisions** per group: with `S1` closed and `S2` unpaid, deciding each separately and concatenating gives `closed,unpaid`; deciding the batch correctly gives only `closed` |

✅ The first two rows were tested with 27 input triples and all 6 permutations of three rows read; the last row has its own counter-example test. "Pure function" describes the relation between input and output; it does **not** mean the results of the parts add up to the result of the whole batch. [^1]

## 4. Define errors by what the receiver can do

This is **an interface-design suggestion**, not a mapping every service must follow. With gRPC (remote procedure calls), the status of the call and the business value in the response body are two separate channels. `INVALID_ARGUMENT` means the arguments are wrong whatever the system state; `FAILED_PRECONDITION` means the state must be fixed before retrying; `UNAVAILABLE` may be transient, but retrying a write is not automatically safe. ✅[^5]

| Situation | Suitable representation | Caller's action |
|---|---|---|
| Empty array, wrong type | Input error at the boundary; point at the position or field, no store read needed | Fix the form |
| Seat closed or unpaid | Business result with `id` and a stable reason code; only the message translation may change | Fix the state or choose another code; resending unchanged does not "fix" it |
| Store cannot be read | Error of the call; keep the cause for operators, never conclude `missing` | Reads may be retried within a budget; for writes, first find out whether anything was saved |
| Feature really disabled / configuration unreadable | A cautious policy may block both; in metrics, keep `disabled` apart from `dependency_error` | Do not blame the caller's data because the provider is unavailable |
| Two conflicting rows for one code | A data-contract error between two components; never silently take the last row | Check the query and uniqueness; do not ask the caller to change the form |
| Deadline passed after sending | "Outcome unknown" differs from "rolled back"; gRPC `DEADLINE_EXCEEDED` can happen even though a state-changing operation succeeded | Reconcile with an intent key or receipt before creating a new command ✅[^5] |

**Test before simplifying the code:** keep separate tests for malformed input, valid but ineligible input, and unexpected read failures. A test such as `expect(result).toBeDefined()` cannot tell the three apart; compare **the whole** ordered list and the expected number of writes. How to run the tests, and what they leave out, is in the [playbook](verification-playbook.md).

## References
- [contract.mts](../../../research/batch-commands/contract.mts) and [contract.test.mjs](../../../research/batch-commands/contract.test.mjs) — sample code, combination tables and counter-examples, run on Node.js 24.22.1. [^1]
- [Basic usage](https://zod.dev/basics) — Zod, living. Backs: `parse` versus `safeParse`. [^2]
- [Narrowing: discriminated unions and exhaustiveness checking](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#exhaustiveness-checking) — TypeScript Handbook, living. Backs: narrowing by tag, branch checks with `never`. [^3]
- [ECMAScript Language Specification: Keyed Collections](https://tc39.es/ecma262/multipage/keyed-collections.html) — Ecma TC39, living. Backs: `Map`, `Set`, keys and insertion order. [^4]
- [Status Codes](https://grpc.io/docs/guides/status-codes/) — gRPC, living. Backs: meaning of codes at the boundary, including deadlines on state-changing operations. [^5]

## Related
- [Types as rules](../functional-modeling/types-as-rules.md) · [when to use a Result](../../error-handling/result-type.md) · [handle errors once](../../error-handling/handle-errors-once.md).
- [Topic map](index.md).
