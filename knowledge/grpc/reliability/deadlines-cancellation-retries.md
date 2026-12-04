---
schema: knowledge-doc/v1
type: concept
topic: grpc/reliability
status: verified
applies-to: ["grpc-go v1.85.0 on go1.27.4 (golang:1.27.4, linux/amd64)", "gRPC retry semantics of gRFC A6 (all languages that implement it)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [grpc/reliability/deadlines-cancellation-retries-deep-dive.md]
tags: [grpc, deadlines, timeouts, cancellation, retry, service-config, status-codes, grpc-go]
---

# Deadlines, cancellation and retries in gRPC

## Summary
**TL;DR:** gRPC sets no deadline by default. A deadline set by the first client travels down the call chain as a shrinking timeout, and expiry or a client cancel reaches every hop whose handler passes its incoming context on (the default in Go and Java; C++ needs it switched on), but each handler must notice it and stop. Apart from transparent retries of calls that no server handler saw, retries come only from a service-config `retryPolicy`, only for the listed status codes, only before the server sends headers, at most 5 attempts (the client-side default cap), all inside the one deadline. ✅[^dl][^can][^a6][^l04][^l07] Corrected on 2026-12-04: this summary said "Retries come only from a service-config `retryPolicy`" and "reaches every hop" with no conditions; transparent retries happen without a policy (How it works), propagation depends on the handler passing its context on, and the cap of 5 can be changed by the client's channel arguments.

**Use this when:** setting client deadlines, writing a handler that calls other services or runs long, adding a `retryPolicy`, or choosing which status code a server returns.

**Not this doc:** every lab case, wait-for-ready, hedging and the full status-code table → [the deep dive](deadlines-cancellation-retries-deep-dive.md); silent dead connections → `grpc/stale-connection-keepalive.md`.

**Abbreviations.** RPC: remote procedure call. gRFC: gRPC Request for Comments (A6 is the retry design). JSON: JavaScript Object Notation. `ctx`: Go's `context.Context`.

## Problem
Without a deadline, a client calling a stuck server waits forever, and in a chain of services the waiting requests pile up at every hop. ✅[^dl] With a deadline but a handler that never checks for cancellation, the server keeps working on answers nobody will read. ✅[^dl][^can] And a retry policy written without knowing its rules either retries nothing (wrong code, headers already sent) or multiplies load. ✅[^a6]

## Mental model
**Analogy:** a "cook by 12:00" ticket clipped to an order. Each cook who hands part of the order to another cook copies the ticket, so the last cook knows when to stop. A retry is the waiter re-placing an order that the kitchen rejected as "busy", but never one the kitchen already started serving, and never after 12:00.

**Artifact:** the service config that turns retries on (the grpc.io example, used in the lab) ✅[^rt][^l07]:

```json
{"methodConfig": [{
  "name": [{"service": "grpc.testing.TestService"}],
  "retryPolicy": {
    "maxAttempts": 4, "initialBackoff": "0.1s", "maxBackoff": "1s",
    "backoffMultiplier": 2, "retryableStatusCodes": ["UNAVAILABLE"]
  }
}]}
```

## How it works
**4 actors:** the client application (sets the deadline, may cancel), the client library (sends the timeout, retries, fails the call), the server library (puts the deadline on the handler's `ctx`, cancels the call), and the server handler (does the work and must stop when cancelled). ✅[^dl][^can]

1. **Client application:** sets a deadline or timeout on the call; a timeout is turned into a deadline by adding it to the start time. ✅[^dl]
2. **Client library → server (network):** sends the deadline as a timeout with the time already spent deducted, so clock skew between servers does not matter. ✅[^dl]
3. **Server handler → next server:** in Go and Java, passing the incoming `ctx` to the outgoing call propagates the deadline and cancellation; C++ needs it switched on. ✅[^dl][^can]
4. **Deadline passes:** the client library fails the call with `DEADLINE_EXCEEDED`; each server library cancels its side of the call (`CANCELLED`). ✅[^dl]
5. **Server handler:** the library cannot interrupt it; a long handler must check for cancellation and stop, and cancel its own outgoing calls. ✅[^can]
6. **Retry decision (client library):** if the call failed with a code in `retryableStatusCodes`, is not committed, has attempts left and has time left, the library starts a new attempt after a jittered exponential backoff; otherwise the error goes to the application. ✅[^a6][^rt]

Retry rules ✅[^a6][^rt]:
- `maxAttempts` counts the first attempt; above 5 is treated as 5.
- Backoff before retry *n*: `min(initialBackoff × backoffMultiplier^(n−1), maxBackoff) × random(0.8, 1.2)`.
- Committed (no more retries) once response headers arrive, or once the outgoing messages overflow the retry buffer.
- The deadline covers all attempts and backoffs.
- Without a policy, only transparent retries happen: RPCs that never reached a handler.
- The request header `grpc-previous-rpc-attempts` tells the server how many attempts came before.

## Worked example
grpc-go v1.85.0 over loopback: client → `front` (waits 500 ms, then calls `back` with the same `ctx`) → `back` (5 s of work, checking `ctx.Done()` every 100 ms).

**Deadline, 2 s** ✅[^l04]:
```text
[front] recv mode=chain ... deadline-remaining=2s
[back]  recv mode=slow ... deadline-remaining=1.5s
[front] downstream call ended: code=Canceled; own ctx.Err()=context canceled
[back]  stopped work after 1.5s: ctx.Err()=context canceled
[client] mode=chain result code=DeadlineExceeded (4) msg="context deadline exceeded" elapsed~2s
```

**Client `cancel()` after 1 s, no deadline:** client `Canceled (1)`; `back` logged `stopped work after 500ms: ctx.Err()=context canceled`. ✅[^l05]

**Retry policy above, server always returns `UNAVAILABLE`:** the server saw 4 attempts, with `grpc-previous-rpc-attempts` `-`, `1`, `2`, `3`; the client got `max retries exhausted: failed after 4 attempts`. ✅[^l07]

## Edge cases
| Case | What happens | Why |
|---|---|---|
| No deadline set | The call waits as long as the server takes; forever if it hangs | No default deadline ✅[^dl][^l03] |
| Code not in `retryableStatusCodes` (`INVALID_ARGUMENT`, `INTERNAL`) | One attempt, error returned | Fatal codes are not retried ✅[^a6][^l09][^l10] |
| Server sends headers, then `UNAVAILABLE` | One attempt | The RPC is committed ✅[^a6][^l11] |
| `maxAttempts: 10` | 5 attempts | Client-side cap of 5 ✅[^a6][^l12] |
| 1 s backoff, 5 attempts, 2.5 s deadline | 3 attempts, then `DEADLINE_EXCEEDED` | One deadline for all attempts ✅[^a6][^l13] |
| `UNAVAILABLE` with no policy | One attempt | No default retry policy ✅[^rt][^l06] |
| `DEADLINE_EXCEEDED` on a write | The write may have succeeded | Response can arrive after the deadline ✅[^sc] |
| Nothing listening, no wait-for-ready | `UNAVAILABLE` at once | Fail fast is the default ✅[^wfr][^l14] |
| Go client with a `hedgingPolicy` | Not implemented in Go | gRFC A6 status ✅[^a6] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Short deadline | Fails fast; frees resources along the chain | More `DEADLINE_EXCEEDED` under normal slow periods ✅[^dl] |
| Retry policy on `UNAVAILABLE` | Hides brief outages | Extra load; only safe for idempotent methods ✅[^sc][^rt] |
| `retryThrottling` | Retries stop when most calls fail | One more setting to tune; counted per server name, not per method ✅[^rt][^a6] |
| Wait-for-ready | Batch jobs ride out restarts | Calls wait until the deadline instead of failing fast ✅[^wfr][^l15] |

## Takeaways
- Set a deadline on every gRPC client call. [rule-candidate]
- Pass the incoming `ctx` to every downstream call and check `ctx.Done()` in long handlers. [rule-candidate]
- Retry only `UNAVAILABLE` (or codes you know are safe), only for idempotent methods, with `maxAttempts` ≤ 5. [rule-candidate]
- Send response headers with the first message, not before work that can fail, or retries cannot happen.

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Deadlines](https://grpc.io/docs/guides/deadlines/) — gRPC project, living (retrieved 2026-12-04). Backs: no default, `DEADLINE_EXCEEDED`, server cancels, handler must stop, propagation, timeout with elapsed time deducted. [^dl]
- [Cancellation](https://grpc.io/docs/guides/cancellation/) — gRPC project, living (retrieved 2026-12-04). Backs: handler must check; automatic outgoing cancellation. [^can]
- [Retry](https://grpc.io/docs/guides/retry/) — gRPC project, living (retrieved 2026-12-04). Backs: no default policy, the example config, jitter, throttling, commit on headers. [^rt]
- [Status Codes](https://grpc.io/docs/guides/status-codes/) — gRPC project, living (retrieved 2026-12-04). Backs: `DEADLINE_EXCEEDED` after success; `UNAVAILABLE` and idempotency. [^sc]
- [gRFC A6: gRPC Retry Design](https://github.com/grpc/proposal/blob/master/A6-client-retries.md) — gRPC project, 2017, living (retrieved 2026-12-04). Backs: retry rules, cap of 5, commit, deadline across attempts, `grpc-previous-rpc-attempts`, Go without hedging. [^a6]
- [Wait-for-Ready](https://grpc.io/docs/guides/wait-for-ready/) — gRPC project, living (retrieved 2026-12-04). Backs: fail fast by default. [^wfr]
- [out/03-no-deadline-slow.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/03-no-deadline-slow.txt) — lab, no deadline. [^l03]
- [out/04-deadline-chain.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/04-deadline-chain.txt) — lab, 2 s deadline through two hops. [^l04]
- [out/05-cancel-chain.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/05-cancel-chain.txt) — lab, client cancel. [^l05]
- [out/06-unavailable-no-policy.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/06-unavailable-no-policy.txt) — lab, no policy. [^l06]
- [out/07-unavailable-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/07-unavailable-retry.txt) — lab, 4 attempts. [^l07]
- [out/09-invalid-argument-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/09-invalid-argument-retry.txt) — lab, `INVALID_ARGUMENT` not retried. [^l09]
- [out/10-internal-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/10-internal-retry.txt) — lab, `INTERNAL` not retried. [^l10]
- [out/11-committed-no-retry.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/11-committed-no-retry.txt) — lab, committed. [^l11]
- [out/12-maxattempts-10.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/12-maxattempts-10.txt) — lab, cap of 5. [^l12]
- [out/13-deadline-caps-retries.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/13-deadline-caps-retries.txt) — lab, deadline ends retries. [^l13]
- [out/14-no-server.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/14-no-server.txt) — lab, fail fast. [^l14]
- [out/15-no-server-wfr.txt](../../../research/grpc/deadlines-cancellation-retries-2026-12-04/out/15-no-server-wfr.txt) — lab, wait-for-ready. [^l15]
- `grpc/reliability/deadlines-cancellation-retries-deep-dive.md` — the deep dive this doc was distilled from (lab setup, all cases, status-code table).

## Related
- [Deep dive: deadlines, cancellation, retries and status codes](deadlines-cancellation-retries-deep-dive.md)
- `grpc/stale-connection-keepalive.md` — keepalive and dead connections (legacy).
