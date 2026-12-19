---
schema: topic-index/v1
kind: topic
topic: redis
last-updated: 2026-12-18
---

# Redis

Redis covers behaviour of the Redis server seen from the application that calls it: Lua scripts, atomic counters, key expiry, and the Node.js client ioredis (connections per role, error events). It does not cover Redis Pub/Sub delivery guarantees (see `software-design/messaging/`) or running and operating a Redis server.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [lua-scripts-atomic-counters.md](lua-scripts-atomic-counters.md) | concept | One `EVAL` script for "increment, set the expiry, check, undo": why separate commands fail, `KEYS`/`ARGV` and `tonumber`, `INCR`/`DECR` on a missing key, the `EXISTS` guard on release, no rollback on error, `EVALSHA` and `NOSCRIPT`, versus `MULTI`/`EXEC` — run on Redis 7.4.12 | verified |
| [ioredis-connections-and-error-events.md](ioredis-connections-and-error-events.md) | concept | Why a publisher that also subscribes needs two ioredis connections (subscriber mode), what ioredis does with an `error` event that has no listener (`console.error`, no crash), and why `??` turns an empty `REDIS_PORT` into port 0 — ioredis 5.11.1 | verified |

## References
- [Scripting with Lua](https://redis.io/docs/latest/develop/programmability/eval-intro/) — Redis, living. Backs: topic scope (scripts).
- [Transactions](https://redis.io/docs/latest/develop/using-commands/transactions/) — Redis, living. Backs: topic scope (atomic groups of commands).

## Related
- `software-design/messaging/`
- `rxjs/`
