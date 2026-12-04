---
schema: deep-dive/v1
topic: grpc/reliability
status: draft
applies-to: ["grpc-go v1.85.0 on go1.27.4 (golang:1.27.4, linux/amd64), loopback in one Docker container", "gRPC retry semantics of gRFC A6 (all languages that implement it)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: grpc/reliability/deadlines-cancellation-retries.md, on: 2026-12-04 }
tags: [grpc, deadlines, timeouts, cancellation, retry, service-config, status-codes, wait-for-ready, grpc-go]
---

# gRPC deadlines, cancellation, retries and status codes

## Summary
**TL;DR:** gRPC sets **no deadline** unless the client sets one, so a call to a stuck server can wait forever. A deadline set on the first call travels down a chain of services as a shrinking timeout, and when it expires every hop's handler is told to stop; but the library cannot interrupt a handler, so the handler must check for cancellation itself. Apart from transparent retries of calls that no server handler saw (§5.1), retries happen only for the status codes a service-config `retryPolicy` lists, only before the server has sent response headers, at most 5 attempts (the client-side default cap, which the client's channel arguments can change), and always inside the one original deadline. ✅[^dl][^can][^a6][^l04][^l07] Corrected on 2026-12-04: the summary said "Retries happen only for the status codes a service-config `retryPolicy` lists" without the transparent-retry exception of §5.1, and "at most 5 attempts" without saying it is a default.

**Use this when:** choosing a deadline for a gRPC client; a chain of microservices piles up requests behind one slow service; writing a long-running handler; adding a `retryPolicy` or deciding which status code a server should return for a failure.

**Depth:** client and server deadline behaviour and propagation through a two-hop chain; client cancellation reaching the last hop; transparent retry vs policy retry, the `retryPolicy` fields, the cap of 5, the commit rule, how the deadline bounds retries, throttling and pushback; hedging; wait-for-ready; which status code to return. One lab in grpc-go v1.85.0 with 15 cases, all in one container over loopback.

**Abbreviations.** RPC: remote procedure call. gRFC: gRPC Request for Comments, the design proposals in the `grpc/proposal` repository (A6 is the retry design). HTTP/2: version 2 of the Hypertext Transfer Protocol, which gRPC runs on. JSON: JavaScript Object Notation. `ctx`: Go's `context.Context`, the object that carries a call's deadline and cancellation in grpc-go.

## 1. Mental model

**Analogy:** a deadline is a "cook by 12:00" ticket that the waiter clips to an order. Every cook who passes part of the order to another cook copies the ticket, so the last cook also knows when the dish stops being wanted. Cancellation is the waiter shouting "table 4 left": the shout reaches every cook, but a cook who never looks up keeps cooking.

**Artifact:** the lab's two-hop chain with a 2 s client deadline ✅[^l04]:

```text
client (deadline 2s) ──► front (sees 2s left, works 500 ms) ──► back (sees 1.5s left, 5 s of work)
21:14:30.483811 [front] recv mode=chain ... deadline-remaining=2s
21:14:30.985538 [back] recv mode=slow ... deadline-remaining=1.5s
21:14:32.483421 [front] downstream call ended: code=Canceled; own ctx.Err()=context canceled
21:14:32.483475 [back] stopped work after 1.5s: ctx.Err()=context canceled
21:14:32.483491 [client] mode=chain result code=DeadlineExceeded (4) msg="context deadline exceeded" elapsed~2s
```

## 2. The actors

- **Client application**: sets the deadline (or a timeout, which the library turns into a deadline) and may cancel. ✅[^dl][^can]
- **Client library (channel)**: sends the deadline as a timeout, applies the service config's retry policy, and fails the call with `DEADLINE_EXCEEDED` when the deadline passes. ✅[^dl][^rt]
- **Server library**: turns the received timeout into a deadline on the handler's `ctx` and cancels the call when it passes or when the client cancels. ✅[^dl][^can]
- **Server handler (your code)**: does the work, and must stop when the call is cancelled; when it calls another service it is also a client. ✅[^dl][^can]
- **Service owner**: publishes the service config (here: the retry policy) with name resolution; a grpc-go client can also supply a default with `grpc.WithDefaultServiceConfig`, as the lab does. ✅[^a6][^l07]

## 3. Deadlines

### 3.1 No deadline by default

gRPC sets no deadline by default, so a client can wait for a response effectively forever; the guide says to always set a realistic one. ✅[^dl] In the lab a call with no deadline to a handler doing 5 s of work showed `deadline-remaining=none` on the server and simply returned `OK` after about 5 s. ✅[^l03] Had the server hung, the client would have hung with it.

A timeout (a duration) and a deadline (a point in time) are two spellings of the same limit: the library adds the timeout to the start time. ✅[^dl] Go uses `context.WithTimeout` or `context.WithDeadline` on the `ctx` passed to the stub.

### 3.2 What each side sees when it expires

| Side | What happens | Source |
|---|---|---|
| Client | The call fails with `DEADLINE_EXCEEDED` (code 4) | ✅[^dl]; lab: `DeadlineExceeded (4) msg="context deadline exceeded"` ✅[^l04] |
| Server library | Cancels the call (`CANCELLED`) once the client's deadline passed | ✅[^dl]; lab: both servers' `ctx.Err()` was `context canceled` ✅[^l04] |
| Server handler | Keeps running unless it checks: "the server application is responsible for stopping any activity it has spawned" | ✅[^dl]; lab: the back handler's loop saw `ctx.Done()` and stopped after 1.5 s ✅[^l04] |

`DEADLINE_EXCEEDED` does not mean the work failed: for calls that change state it "may be returned even if the operation has completed successfully", for example when a successful response arrived too late. ✅[^sc] So a client that retries a write after `DEADLINE_EXCEEDED` may apply it twice unless the write is idempotent. ⚠️ unverified (analysis, ours; follows from the status-codes text)

### 3.3 Propagation down a chain

When a handler calls another server, it should honour the original deadline. Java and Go propagate it by default; C++ needs it switched on. ✅[^dl] In Go, "by default" means: pass the handler's incoming `ctx` (or a child of it) to the outgoing call. A handler that starts a fresh `context.Background()` drops the deadline and the cancellation: Go's docs say a `Background` context "is never canceled, has no values, and has no deadline". ✅[^goctx] (Documented, not run: the lab only ran the passing case. Upgraded on 2026-12-04 from "⚠️ unverified (analysis, ours)" after reading the Go `context` docs.)

The deadline is not sent as a clock time. The library converts it to a **timeout with the time already spent deducted**, so servers with skewed clocks still agree. ✅[^dl] The lab shows the shrinking budget: front received 2 s, spent 500 ms, and back received 1.5 s. ✅[^l04]

### 3.4 Choosing the value

The guide's method: start from an educated guess (network latency, server processing time) and validate it with load tests. ✅[^dl] In a chain, each hop sees only what is left. ✅[^dl][^l04] In Go, an inner service's own timeout set on the incoming `ctx` cannot extend that budget: if the parent's deadline is earlier, `context.WithDeadline` (and so `WithTimeout`) keeps the parent's. ✅[^goctx] Corrected on 2026-12-04: this read "so an inner service's own timeouts never extend the caller's budget", citing only the deadlines guide and the lab, which do not cover inner timeouts; the rule is Go's `context` rule, and other languages were not checked.

## 4. Cancellation

A client cancels when it no longer wants the result; deadline expiry and I/O errors also cancel. The cancellation should travel to every call the original RPC started. ✅[^can] Go, Java and C++ cancel outgoing RPCs automatically when the incoming one is cancelled. ✅[^can]

The library cannot stop a busy handler. A long handler must check regularly whether its call was cancelled and then stop, and cancel its own outgoing calls. ✅[^can] In Go that means a `select` on `ctx.Done()` between work steps, or passing `ctx` to every blocking call. The lab's handler checked every 100 ms. ✅[^l05]

The cancel reason string a client passes stays on the client: gRPC does not send it to the server. ✅[^can]

Lab, `cancel()` called by the client after 1 s with no deadline: the client got `Canceled (1)`; front's downstream call ended `Canceled`; back logged `stopped work after 500ms: ctx.Err()=context canceled`, about 2 ms after the client's `cancel()`. ✅[^l05]

## 5. Retries

### 5.1 Two kinds of retry

| Kind | When | Needs a policy? | Counts toward `maxAttempts`? |
|---|---|---|---|
| Transparent retry | The RPC never left the client (retried until success or the deadline), or it reached the server library but no handler saw it (retried once) | No: always on | No ✅[^a6] |
| Policy retry | The server handler saw the RPC and it failed with a code in `retryableStatusCodes` | Yes: `retryPolicy` in the service config | Yes ✅[^a6][^rt] |

Retries are enabled by default, but there is **no default retry policy**, so without one only the transparent cases are retried. ✅[^rt] Lab: `UNAVAILABLE` without a service config reached the server once and came back as `Unavailable (14)`. ✅[^l06]

### 5.2 The policy

The guide's example, which the lab used as `sc-retry.json` ✅[^rt]:

```json
"retryPolicy": {"maxAttempts": 4, "initialBackoff": "0.1s", "maxBackoff": "1s", "backoffMultiplier": 2, "retryableStatusCodes": ["UNAVAILABLE"]}
```

It sits inside a `methodConfig` entry whose `name` selects the service or method; the whole file is shown in the [concept doc](deadlines-cancellation-retries.md#mental-model) and in the lab's `sc-retry.json`.

| Field | Meaning | Rule |
|---|---|---|
| `maxAttempts` | Attempts **including** the first | Required, integer > 1; values above 5 are treated as 5 ✅[^a6] |
| `initialBackoff` | Delay before the first retry | Required, > 0, proto3 Duration JSON such as `"0.1s"` ✅[^a6] |
| `maxBackoff` | Upper bound of the delay | Required, > 0 ✅[^a6] |
| `backoffMultiplier` | Growth per retry | Required, > 0 ✅[^a6] |
| `retryableStatusCodes` | Codes that trigger a retry | Required, non-empty; names (any case) or numbers, e.g. `["UNAVAILABLE"]` or `[14]` ✅[^a6] |

Delay before retry *n*: `min(initialBackoff × backoffMultiplier^(n−1), maxBackoff)`, multiplied by a random factor between 0.8 and 1.2 (jitter, so many clients do not retry in step). ✅[^a6][^rt] With the example, the first retry waits 80 to 120 ms. ✅[^rt]

The policy is part of the service config, which A6 describes as delivered during DNS resolution, and can be set per method, per service or per server name. ✅[^a6] In grpc-go the client default is `grpc.WithDefaultServiceConfig(json)`, as in the lab. ✅[^l07]

### 5.3 What the lab showed

| Case | Server attempts (`grpc-previous-rpc-attempts`) | Client result | Raw file |
|---|---|---|---|
| `UNAVAILABLE`, policy 4 attempts | 4 (`-`, 1, 2, 3) | `Unavailable`, "max retries exhausted: failed after 4 attempts" | ✅[^l07] |
| `UNAVAILABLE` twice, then OK | 3 | `OK` | ✅[^l08] |
| `INVALID_ARGUMENT`, same policy | 1 | `InvalidArgument (3)` | ✅[^l09] |
| `INTERNAL`, same policy | 1 | `Internal (13)` | ✅[^l10] |
| Headers sent, then `UNAVAILABLE` | 1 | `Unavailable (14)`: committed, no retry | ✅[^l11] |
| `maxAttempts: 10` | 5 (up to 4) | "failed after 5 attempts" | ✅[^l12] |
| 1 s backoff, 5 attempts, 2.5 s deadline | 3 | `DeadlineExceeded (4)` at ~2.5 s | ✅[^l13] |
| Nothing listening, policy 4 attempts | — | `Unavailable`, "failed after 4 attempts", ~700 ms | ✅[^l16] |

The `grpc-previous-rpc-attempts` request header is absent on the first attempt and counts the earlier attempts after that, so a server can see that a request is a retry. ✅[^a6][^l07]

### 5.4 Rules that bound retries

- **Fatal codes are not retried.** A code not in `retryableStatusCodes` returns to the application at once. ✅[^a6][^l09][^l10]
- **Committed calls are not retried.** An RPC is committed once the client receives response headers, or once its outgoing messages overflow the client's retry buffer; after that no new attempt starts. ✅[^a6][^rt] A server that sends headers early and then fails turns a retryable error into a final one. ✅[^l11] A6 asks servers to hold headers until the first response message, so that errors before then go out as a trailers-only response and stay retryable. ✅[^a6]
- **One deadline for all attempts.** The call deadline applies across every attempt; backoff time counts against it. ✅[^a6][^l13] In the lab's case 13 the deadline cut the policy's 5 attempts down to 3.
- **Cap of 5.** A client-side maximum of 5 applies by default and can be changed only by the client's channel arguments. ✅[^a6][^l12]
- **Throttling.** With `retryThrottling` (`maxTokens`, `tokenRatio`), the client keeps a token count per server: a failed RPC subtracts 1, a success adds `tokenRatio`, and below half of `maxTokens` retries stop until it recovers. ✅[^rt] Throttling is kept per server name, across all its methods. ✅[^a6] Not run in the lab.
- **Server pushback.** A server can set the response header `grpc-retry-pushback-ms` to ask for a retry after exactly that many milliseconds, or send a negative or unparsable value to stop retries. ✅[^a6] Not run in the lab.

### 5.5 Hedging

A `hedgingPolicy` sends copies of the request without waiting for a failure: the first at once, then one per `hedgingDelay`, up to `maxAttempts`; the first good response wins and the rest are cancelled. Only safe for methods that may run more than once. ✅[^a6] A method config takes either a retry or a hedging policy, not both. ✅[^a6] gRFC A6 lists Go as implementing retries **except hedging**. ✅[^a6] Not run in the lab.

## 6. Wait-for-ready

By default an RPC started while the channel has failed to connect fails at once; with wait-for-ready it is queued until the connection is ready, and the deadline still applies. ✅[^wfr]

| Lab case (nothing listening on the port, 2 s deadline) | Result | Raw file |
|---|---|---|
| Default | `Unavailable (14)`, "connect: connection refused", immediately | ✅[^l14] |
| `grpc.WaitForReady(true)` | `DeadlineExceeded (4)` after ~2 s; the message keeps the last connection error | ✅[^l15] |

Wait-for-ready without a deadline would queue forever while the server is down: the call stays queued until the channel becomes ready or fails permanently, and the deadline is what the guide names to interrupt that wait ✅[^wfr]; gRPC sets no deadline by default ✅[^dl]. The client can still cancel the call (§4). Not run in the lab. (Settled on 2026-12-04 from the grpc.io Wait-for-Ready and Deadlines guides, excerpt `research/_audit/t201-sources-2026-12-04/cloud/grpc-io-deadlines-and-wait-for-ready.txt`; this was "⚠️ unverified (analysis, ours: the guide says the deadline is what interrupts the wait)".)

## 7. Choosing a status code

All 17 codes, 0 to 16, are listed on the status-codes page. ✅[^sc] The ones that decide retry and fail-fast behaviour:

| Code (number) | Meaning | Who usually produces it | Retry? |
|---|---|---|---|
| `CANCELLED` (1) | The caller cancelled | Library (client cancel, server after the deadline) | No: nobody wants the answer ✅[^sc][^l05] |
| `INVALID_ARGUMENT` (3) | Bad input whatever the system state | Only application code | No ✅[^sc] |
| `DEADLINE_EXCEEDED` (4) | Deadline passed; the work may still have completed | Library | Only if idempotent; and the caller's own deadline is gone ✅[^sc] |
| `RESOURCE_EXHAUSTED` (8) | A quota or resource ran out | Library or application | ⚠️ unverified (analysis, ours: only with backoff, since it signals overload) |
| `FAILED_PRECONDITION` (9) | System not in the required state | Only application code | No, not until the state is fixed ✅[^sc] |
| `ABORTED` (10) | Concurrency conflict, e.g. a transaction abort | Only application code | At a higher level (retry the read-modify-write), per the status-codes guidance ✅[^sc] |
| `INTERNAL` (13) | A broken invariant; a serious error | Library or application | Not by the lab's policy, which does not list it ✅[^l10]; the status-codes page reserves the code for serious errors and gives no retry advice for it ✅[^sc]. Corrected on 2026-12-04: this cell read "No ✅[^sc][^l10]", but the page does not say not to retry `INTERNAL` |
| `UNAVAILABLE` (14) | Most likely transient; retry with backoff | Library (connection refused) or application | Yes: the guide says to use it when the client can retry just the failing call; but not always safe for non-idempotent calls ✅[^sc][^l14] |

Seven codes are **never** produced by the library: `INVALID_ARGUMENT`, `NOT_FOUND`, `ALREADY_EXISTS`, `FAILED_PRECONDITION`, `ABORTED`, `OUT_OF_RANGE`, `DATA_LOSS`. Seeing one means application code returned it. ✅[^sc]

## 8. Edge cases and pitfalls

| Case | What happens | Evidence |
|---|---|---|
| No deadline and a hung server | The client waits forever | ✅[^dl]; lab with a 5 s handler ✅[^l03] |
| Handler ignores `ctx` | Work continues after the client gave up; resources wasted | ✅[^dl][^can] |
| Handler starts a new `context.Background()` for a downstream call | Deadline and cancellation stop at that hop | ✅[^goctx] (Go docs; not run. Upgraded on 2026-12-04 from ⚠️ unverified) |
| Retrying `DEADLINE_EXCEEDED` at the caller | May repeat a write that already succeeded | ✅[^sc] |
| `maxAttempts` above 5 | Treated as 5 without an error | ✅[^a6][^l12] |
| Server sends headers before failing | Not retried, even for `UNAVAILABLE` | ✅[^a6][^l11] |
| Long backoff, short deadline | Fewer attempts than `maxAttempts`, final `DEADLINE_EXCEEDED` | ✅[^a6][^l13] |
| Hedging configured in a Go client | Not implemented in Go per gRFC A6 | ✅[^a6] |
| Several layers each retrying 5 times | Up to 5 × 5 = 25 calls reach the deepest service for one user request | ⚠️ unverified (analysis, ours; arithmetic, not run) |
| Server ctx error after the client's deadline | `context canceled` in this run, not `deadline exceeded` | ✅[^l04] (one run) |

## 9. Checklist

1. Every client call has a deadline, chosen from measured latency. ✅[^dl]
2. Handlers pass their incoming `ctx` to downstream calls and check `ctx.Done()` in long loops. ✅[^dl][^can]
3. A `retryPolicy` lists only `UNAVAILABLE` (or other codes known to be safe) and only for idempotent methods. ✅[^sc][^rt]
4. `maxAttempts` ≤ 5, and the deadline leaves room for the backoff. ✅[^a6]
5. Servers send headers with the first response, not before a possible failure. ✅[^a6]
6. Retry only at one layer of a chain. ⚠️ unverified (analysis, ours)

## References
- [Deadlines](https://grpc.io/docs/guides/deadlines/) — gRPC project, living (retrieved 2026-12-04). Backs: §3 no default, client `DEADLINE_EXCEEDED`, server cancels, handler must stop, propagation in Go/Java/C++, timeout with elapsed time deducted, choosing a value; §6 no default deadline (excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/grpc-io-deadlines-and-wait-for-ready.txt`). [^dl]
- [Cancellation](https://grpc.io/docs/guides/cancellation/) — gRPC project, living (retrieved 2026-12-04). Backs: §4 causes, propagation, handler must check, automatic outgoing cancellation, reason stays on the client. [^can]
- [Retry](https://grpc.io/docs/guides/retry/) — gRPC project, living (retrieved 2026-12-04). Backs: §5 on by default with no default policy, transparent retry, policy example, jitter, throttling, commit on headers. [^rt]
- [Status Codes](https://grpc.io/docs/guides/status-codes/) — gRPC project, living (retrieved 2026-12-04). Backs: §7 codes and meanings, codes never produced by the library; §3.2 `DEADLINE_EXCEEDED` after success. [^sc]
- [gRFC A6: gRPC Retry Design](https://github.com/grpc/proposal/blob/master/A6-client-retries.md) — gRPC project, 2017, living (retrieved 2026-12-04 as raw Markdown). Backs: §5 field rules, cap of 5, backoff formula, deadline across attempts, commit rules, transparent retries, `grpc-previous-rpc-attempts`, pushback, throttling scope; §5.5 hedging and Go not implementing it. [^a6]
- [Wait-for-Ready](https://grpc.io/docs/guides/wait-for-ready/) — gRPC project, living (retrieved 2026-12-04). Backs: §6, including the wait ending at ready, a permanent failure or the deadline (excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/grpc-io-deadlines-and-wait-for-ready.txt`). [^wfr]
- [context package](https://pkg.go.dev/context) — The Go Authors, living (retrieved 2026-12-04, go1.27.4). Backs: §3.3 `Background` has no deadline and is never canceled; §3.4 a child context keeps the parent's earlier deadline; §8. [^goctx]
- [Lab README](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/README.md) — `research/grpc/deadlines-cancellation-retries-2026-12-04/`: `main.go`, `run.sh`, the service configs, `go.mod`, `go.sum`, `sources.md`; grpc-go v1.85.0, go1.27.4 in `golang:1.27.4`, Docker Desktop 29.9.2 linux/amd64, 2026-12-04.
- [out/03-no-deadline-slow.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/03-no-deadline-slow.txt) — no deadline, 5 s handler. Backs: §3.1. [^l03]
- [out/04-deadline-chain.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/04-deadline-chain.txt) — 2 s deadline through front and back. Backs: Summary, §1, §3. [^l04]
- [out/05-cancel-chain.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/05-cancel-chain.txt) — client `cancel()` through the chain. Backs: §4. [^l05]
- [out/06-unavailable-no-policy.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/06-unavailable-no-policy.txt) — no policy. Backs: §5.1. [^l06]
- [out/07-unavailable-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/07-unavailable-retry.txt) — 4 attempts. Backs: Summary, §5.3. [^l07]
- [out/08-fail-twice-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/08-fail-twice-retry.txt) — recovers on attempt 3. Backs: §5.3. [^l08]
- [out/09-invalid-argument-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/09-invalid-argument-retry.txt) — not retried. Backs: §5.3, §5.4. [^l09]
- [out/10-internal-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/10-internal-retry.txt) — not retried. Backs: §5.3, §7. [^l10]
- [out/11-committed-no-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/11-committed-no-retry.txt) — committed. Backs: §5.4. [^l11]
- [out/12-maxattempts-10.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/12-maxattempts-10.txt) — capped at 5. Backs: §5.4. [^l12]
- [out/13-deadline-caps-retries.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/13-deadline-caps-retries.txt) — deadline ends retries. Backs: §5.4. [^l13]
- [out/14-no-server.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/14-no-server.txt) — fail fast. Backs: §6, §7. [^l14]
- [out/15-no-server-wfr.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/15-no-server-wfr.txt) — wait-for-ready. Backs: §6. [^l15]
- [out/16-no-server-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/16-no-server-retry.txt) — retry with nothing listening. Backs: §5.3. [^l16]

## Related
- [Deadlines, cancellation and retries](deadlines-cancellation-retries.md): the concept doc distilled from this dive.
- `grpc/stale-connection-keepalive.md`: the legacy keepalive deep dive, the other way a gRPC call fails silently.
