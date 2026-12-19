---
schema: knowledge-doc/v1
type: concept
topic: web-apis/server-sent-events
status: verified
applies-to: ["WHATWG HTML Living Standard, server-sent events (checked 2026-12-18)", "browser EventSource API"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [sse, eventsource, reconnect, retry, readystate, last-event-id]
---

# EventSource reconnection: when the browser retries and when it stops

## Summary
**TL;DR:** An `EventSource` retries by itself, without a limit, after a network error, waiting the reconnection time that the server can set with `retry:`. It stops for good when the server answers with a status other than 200 or a wrong `Content-Type`, on the first connection or any later one, and it cannot tell the page which status it was.
**Use this when:** writing the `onerror` handler of an SSE client, choosing a `retry:` value, or deciding whether the page must retry on its own.
**Not this doc:** proxies that cut long streams → [sse-proxy-timeouts.md](sse-proxy-timeouts.md).

## Problem
A page opens an SSE stream and sees `onerror`. The developer does not know if the browser is already retrying, if the page must retry, or if retrying is pointless, so the page either retries forever on a refused token or gives up on a short network drop.

## Mental model
**Analogy:** a phone that redials on its own when the line drops, but hangs up for good when the other side answers "wrong number". The phone never tells you which of the two happened; you only see whether it is still dialling.
**Artifact:**
```text
open / reconnect ──► fetch
   network error ............ readyState = CONNECTING, onerror, wait reconnection time, fetch again (no limit)
   status != 200 or bad type . readyState = CLOSED,     onerror, never retries
   200 text/event-stream ..... readyState = OPEN; "retry: 1000" sets the wait to 1 s; "id:" is sent back as Last-Event-ID
```

## How it works
1. When the fetch ends in a network error, the user agent reestablishes the connection, unless it knows that to be futile ✅[^1]
2. When the status is not 200 or the `Content-Type` is not `text/event-stream`, the user agent fails the connection: `readyState` becomes `CLOSED`, an `error` event fires, and it does not attempt to reconnect ✅[^1]
3. These two rules apply to every fetch, the first connection and each reconnection ✅[^1]
4. Before reconnecting it waits the reconnection time; user agents might add an exponential backoff ✅[^1]
5. The initial reconnection time is implementation-defined, "probably in the region of a few seconds"; a `retry:` field with only digits sets it in milliseconds ✅[^1]
6. When the last event id is not empty, the reconnect request carries a `Last-Event-ID` header set from the last `id:` field ✅[^1]

## Worked example
A page streams from `/events?token=T` (token valid until 10:15). The server sends `retry: 1000` first.

| Time | What happens | readyState | Page should |
|---|---|---|---|
| 10:00:00 | Stream opens, `retry: 1000` | OPEN | — |
| 10:04:00 | Wi-Fi drops | CONNECTING | nothing |
| 10:04:01, 10:04:02, … | Each retry fails with a network error (`onerror` each time) | CONNECTING | nothing |
| 10:06:30 | Wi-Fi back; the next retry gets 200 | OPEN | re-check state: events during 10:04–10:06 were not received |
| 10:15:30 | After another drop, the retry gets 403 (token expired) | CLOSED | stop, or get a new token and open a new `EventSource` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The very first connection gets 503 | CLOSED at once, no retry | Same rule as any non-200 response |
| The page needs the status (403 vs 429 vs 503) | `EventSource` cannot read it | Use a fetch-based SSE client, or retry a limited number of times |
| The page never calls `close()` while offline for hours | The browser keeps retrying | Network errors have no retry limit |
| The server sends `retry: abc` | Ignored | Only ASCII digits are accepted |

## Takeaways
- In `onerror`, branch on `readyState`: CONNECTING means the browser is retrying; CLOSED means it stopped for good. [rule-candidate]
- Send `retry:` with the first event so reconnection time is known, and re-check state after a reconnect because events in the gap are lost unless the server replays from `Last-Event-ID`.
- Always `close()` when the page no longer needs the stream; otherwise offline retries never end.

## Verification status
- Verified: 6 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18

## References
- [HTML Standard, server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, Living Standard last updated 2026-12-17, checked 2026-12-18. Backs: reestablish on network error, fail the connection on non-200 or wrong type, no reconnect after failing, reconnection time and optional backoff, implementation-defined initial value, `retry` and `id` fields, `Last-Event-ID`. [^1]

[^1]: https://html.spec.whatwg.org/multipage/server-sent-events.html

## Related
- [how-server-sent-events-work.md](how-server-sent-events-work.md) — the full connect, reconnect and fail cycle with `Last-Event-ID`; this doc covers only what the page must do in `onerror`.
- [sse-on-the-wire.md](sse-on-the-wire.md) — what the SSE response looks like on the wire, and why there is no protocol switch
- [sse-proxy-timeouts.md](sse-proxy-timeouts.md) — why streams get cut, and choosing a heartbeat and a self-close time
