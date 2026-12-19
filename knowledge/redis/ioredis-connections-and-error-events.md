---
schema: knowledge-doc/v1
type: concept
topic: redis
status: verified
applies-to: ["ioredis 5.11.1", "Node.js 24.22.1", "Redis Pub/Sub over RESP2 connections"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [redis, ioredis, pubsub, subscriber-mode, error-event, eventemitter, configuration, env]
---

# ioredis: one connection per role, and its `error` event

## Summary
**TL;DR:** An ioredis client that calls `subscribe()` enters subscriber mode and then accepts only subscription commands, so a service that both publishes and subscribes needs two connections. Each connection reports network failures through an `error` event. With no listener, ioredis does not crash the process the way a plain Node.js `EventEmitter` would: it prints `[ioredis] Unhandled error event: …` with `console.error`, which bypasses the application's logger. Building the options from environment variables with `??` keeps an empty string, and `Number('')` is `0`, so an empty `REDIS_PORT=` becomes port 0.
**Use this when:** wiring a Redis client in a Node.js service that uses Pub/Sub, deciding where Redis connection errors are logged, or reading defaults for `REDIS_HOST` / `REDIS_PORT`.
**Not this doc:** Redis Pub/Sub delivery guarantees → [software-design/messaging/delivery-semantics-and-idempotent-consumer.md](../software-design/messaging/delivery-semantics-and-idempotent-consumer.md); atomic counters → [lua-scripts-atomic-counters.md](lua-scripts-atomic-counters.md).

## Problem
A service publishes events to a Redis channel and also listens to the same channel, so every instance of the service hears every event. Three mistakes are easy to make:
- **One connection for both roles.** After `subscribe()`, a later `publish()` or `get()` on the same connection is refused ✅[^1].
- **No `error` listener.** Network failures (Redis restarting, a wrong host) go to `console.error` instead of the service's logger, so they miss the log format, levels and fields the team searches by ✅[^2][^3].
- **An empty env value.** A deployment that sets `REDIS_PORT=` (empty) gets port 0 with `Number(config.get('REDIS_PORT') ?? 6379)`, and the client cannot connect ✅[^3][^4].

## Mental model
**Analogy:** a radio and a phone. The subscriber connection is a radio tuned to a channel: while it listens it cannot dial out. The command connection is the phone used to call Redis, including to broadcast (`PUBLISH`). A service that broadcasts and listens needs both devices.

**Artifact:** the two connections of one service instance.

```
service instance
├── client      (commands: GET, EVAL, PUBLISH …)        on('error') → app logger
└── subscriber  (SUBSCRIBE channel; then only (P)SUBSCRIBE,
                 (P)UNSUBSCRIBE, PING, QUIT)            on('error') → app logger
```

## How it works
1. **Subscriber mode.** When a connection issues `subscribe()` or `psubscribe()`, it enters subscriber mode. Until its subscription set is empty again, only `subscribe`, `psubscribe`, `unsubscribe`, `punsubscribe`, `ping` and `quit` are valid on it ✅[^1]. The ioredis README states that one `Redis` instance cannot play both roles ✅[^1].
2. **How ioredis emits `error`.** Connection errors go through an internal `silentEmit("error", err)`. If the client has at least one `error` listener, the event is emitted normally. If it has none, ioredis calls `console.error("[ioredis] Unhandled error event:", error.stack)` and returns ✅[^2]. Errors during a manual `quit()`/`disconnect()` (connection closed, `connect`/`read` failures) and errors after the status is `end` are dropped ✅[^2].
3. **Why that differs from a plain `EventEmitter`.** Node.js throws when an `EventEmitter` emits `error` with no listener; ioredis replaces that with the console message, so the process keeps running ✅[^3].
4. **Defaults from env.** `a ?? b` replaces only `null` and `undefined`, while `a || b` also replaces `''`, `0` and `false` ([javascript/fundamentals/operators-and-comparisons.md](../javascript/fundamentals/operators-and-comparisons.md)). `Number('')` is `0` ✅[^3]. For a port read from the environment, `Number(env || 6379)` turns an empty value into the default; `Number(env ?? 6379)` turns it into 0 ✅[^3].

## Worked example
A NestJS service creates `client` and `subscriber` from `REDIS_HOST` / `REDIS_PORT`, publishes to `orders:events` with `client.publish`, and receives it with `subscriber.subscribe` plus `subscriber.on('message')`.

| Setup | Observed (ioredis 5.11.1, Node 24.22.1, port 1 closed, `retryStrategy: () => null`) ✅[^3] |
|---|---|
| No `error` listener | `console.error`: `[ioredis] Unhandled error event: Error: connect ECONNREFUSED 127.0.0.1:1`; the process keeps running |
| `client.on('error', log)` | Nothing on `console.error`; the listener gets `ECONNREFUSED` |
| `new EventEmitter().emit('error', new Error('boom'))` | Throws `boom` |
| `Number('' ?? '6379')` / `Number('' \|\| '6379')` | `0` / `6379` |

Fix applied in that service: `this.client.on('error', (e) => logger.error(\`[Redis] Client error=${e.message}\`))` and the same for `subscriber`, and `Number(config.get('REDIS_PORT') || 6379)`, `config.get('REDIS_HOST') || 'localhost'`.

## Edge cases
| Case | Behaviour | Notes |
|---|---|---|
| `publish()` on the subscriber connection | Refused while the connection is in subscriber mode ✅[^1] | Use the command connection |
| A listener on `client` only | The subscriber's errors still go to `console.error` ✅[^2] | Each `Redis` instance has its own listeners |
| `quit()` during shutdown | Connection-closed errors are not emitted ✅[^2] | No noise on a planned stop |
| `REDIS_PORT=0` on purpose | `||` also replaces it with the default | Port 0 is never a valid Redis port to connect to |

## Trade-offs
| Choice | Gain | Cost |
|---|---|---|
| Two connections per instance | Publishing never waits on or breaks the subscription | Twice the Redis connections (N instances → 2N) |
| `error` listener that logs | Errors appear in the service's log pipeline | One line per failed reconnect attempt while Redis is down |
| `||` for env defaults | Empty and missing values both get the default | A deliberate `0` or `''` cannot be set through that variable |

## Takeaways
- Give a service that publishes and subscribes two ioredis connections: one for commands and `PUBLISH`, one for `SUBSCRIBE`. [rule-candidate]
- Attach an `error` listener to every ioredis instance and send it to the service's logger. [rule-candidate]
- Read numeric env values with `||` (or an explicit empty check) before `Number()`, never with `??` alone. [rule-candidate]

## Verification status
- Verified: 14 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18
- Tested 2026-12-18 with ioredis 5.11.1 on Node.js 24.22.1, no Redis server (closed port): script and output in `../../research/redis/ioredis-error-event-lab/`. Subscriber mode is backed by the ioredis README only; no Redis server was available to run it.

## References
- [ioredis v5.11.1 README, "Pub/Sub"](https://github.com/redis/ioredis/blob/v5.11.1/README.md#pubsub) — ioredis, tag v5.11.1 (read from the installed package's `README.md`, 2026-12-18). Backs: subscriber mode, the commands allowed in it, one instance cannot play both roles. [^1]
- [ioredis v5.11.1 `lib/Redis.ts` `silentEmit`](https://github.com/redis/ioredis/blob/v5.11.1/lib/Redis.ts) — ioredis, tag v5.11.1 (read in the installed `built/Redis.js`, lines 530–556, 2026-12-18). Backs: emit when a listener exists, otherwise `console.error("[ioredis] Unhandled error event:")`; errors dropped at status `end` and during a manual close. [^2]
- Local test, 2026-12-18: `../../research/redis/ioredis-error-event-lab/error-event.cjs` and `output.txt`. Backs: the Worked example rows, `Number('')`, the plain `EventEmitter` throw. [^3]
- [Number() constructor](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/Number) — MDN, living. Backs: string-to-number conversion of the env value (the `0` itself is from the local test). [^4]

## Related
- [lua-scripts-atomic-counters.md](lua-scripts-atomic-counters.md) — the counter the command connection runs.
- [software-design/messaging/delivery-semantics-and-idempotent-consumer.md](../software-design/messaging/delivery-semantics-and-idempotent-consumer.md) — what Redis Pub/Sub does and does not guarantee.
- [javascript/fundamentals/operators-and-comparisons.md](../javascript/fundamentals/operators-and-comparisons.md) — `||` versus `??`.
