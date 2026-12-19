---
schema: knowledge-doc/v1
type: concept
topic: redis
status: verified
applies-to: ["Redis 7.x (run on 7.4.12)", "EVAL / EVALSHA ephemeral scripts", "standalone and cluster deployments"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [redis, lua, eval, evalsha, atomic, counter, rate-limit, incr, decr, expireat, ttl]
---

# Redis Lua scripts for atomic counters with expiry

## Summary
**TL;DR:** A Lua script sent with `EVAL` runs inside Redis as one uninterrupted step: no other client's command runs between its `redis.call`s. That is what makes "increment, set the expiry, check the limit, undo if over" safe as a shared limit across many app servers. It is not a transaction with rollback: if the script fails halfway, the writes it already made stay.
**Use this when:** writing an acquire/release counter or limiter in Redis, reading a script that uses `KEYS[1]`, `ARGV[1]` and `tonumber`, or deciding between separate commands, `MULTI`/`EXEC` and a script.
**Not this doc:** Redis Pub/Sub delivery guarantees → [software-design/messaging/delivery-semantics-and-idempotent-consumer.md](../software-design/messaging/delivery-semantics-and-idempotent-consumer.md).

## Problem
Several app servers share one limit, for example "at most 3 open streams per access token". Each server could send `INCR`, then `EXPIREAT`, then compare, then maybe `DECR`, as separate commands. Three things go wrong:
- **A key that never expires.** If the app server dies after `INCR` and before `EXPIREAT`, the counter is left without expiry: `INCR` on a missing key creates it ✅[^4] with no TTL (`TTL` = -1) ✅[^9].
- **Wrong answers in the gap.** Between the separate commands, other clients run theirs. `INCR` itself is atomic, so the counter never ends above the limit for long, but a request can be refused because another request's over-limit increment has not been undone yet.
- **Several network round trips** per check instead of one.

A common explanation is "two servers read and write at the same time and the limit is exceeded". That is the race of a read-then-write pattern (`GET`, compare, `SET`). An `INCR`-first pattern does not have it: `INCR` is one command, and no other client's command runs in the middle of it, so each caller gets a different count ✅[^10]. The real reasons to use a script are the three above.

## Mental model
**Analogy:** a bank teller window with one teller. A script is a customer who hands over a written list ("add one to my counter, set it to close at 10:15, if it is over 3 take the one back"). The teller works through the whole list before calling the next customer. If step 2 of the list is impossible, the teller stops there, but step 1 has already been done; nothing is undone.

**Artifact:** an acquire script and a release script for "at most N per token, forgotten when the token expires".

```lua
-- ACQUIRE: KEYS[1] = counter key, ARGV[1] = token expiry (Unix seconds), ARGV[2] = limit
local count = redis.call('INCR', KEYS[1])
redis.call('EXPIREAT', KEYS[1], ARGV[1])
if count > tonumber(ARGV[2]) then
  redis.call('DECR', KEYS[1])
  return 0            -- refused
end
return count          -- 1..limit: granted

-- RELEASE: KEYS[1] = counter key
if redis.call('EXISTS', KEYS[1]) == 1 then
  return redis.call('DECR', KEYS[1])
end
return 0              -- key already expired: do nothing
```

**Reading a script line:** each `redis.call(...)` is the same command you would type in `redis-cli`, with `KEYS[n]` and `ARGV[n]` standing for the values the caller passed. With `KEYS[1] = "streams:ab12"`, `ARGV[1] = "1797567124"`, `ARGV[2] = "3"`:

| Typed in `redis-cli` | Written in the script |
|---|---|
| `INCR streams:ab12` | `redis.call('INCR', KEYS[1])` |
| `EXPIREAT streams:ab12 1797567124` | `redis.call('EXPIREAT', KEYS[1], ARGV[1])` |
| `DECR streams:ab12` | `redis.call('DECR', KEYS[1])` |
| `EXISTS streams:ab12` | `redis.call('EXISTS', KEYS[1])` |

`EXPIREAT` does not write a field inside the value: it sets a timeout on the key itself, after which Redis deletes the whole key ✅[^11]. The value stays the plain number `3`.

Called from Node.js with ioredis 5, whose `eval` takes the script, `numkeys`, then the keys and arguments ✅[^8]. Each value after `numkeys` lands in one slot:

```text
redis.eval( ACQUIRE,   1,         "streams:ab12",  1797567124,  3 )
            │          │          │                │            │
            script     numkeys    KEYS[1]          ARGV[1]      ARGV[2]
                       (how many of the next values are key names)
```


```ts
const count = await redis.eval(ACQUIRE, 1, `streams:${sha256(token)}`, tokenExp, 3);
const granted = Number(count) > 0;
```

## How it works
Three actors:
- **App server** — its job: build the key and arguments and send the script, via `EVAL` (or `EVALSHA`) on its Redis connection.
- **Redis server** — its job: run the script to the end before any other command, via its embedded Lua interpreter.
- **Lua script** — its job: read `KEYS` and `ARGV`, call commands, return one value, via `redis.call`.

```text
[App server]                               [Redis server]
EVAL <script> 1 streams:ab12… 1797567124 3
   │ ── one request over the network ──►  blocks every other client
   │                                      KEYS = {"streams:ab12…"}, ARGV = {"1797567124", "3"}
   │                                      INCR → 4; EXPIREAT …; 4 > 3 → DECR → 3
   │ ◄── one reply: 0 ─────────────────   unblocks
granted = false
```

1. **App server → Redis: the call.** `EVAL script numkeys key [key …] arg [arg …]`: the number after the script says how many of the following values are key names; the rest are plain arguments ✅[^3].
2. **Redis: what the script sees.** Plain Lua has no `redis` object: Redis pre-populates each script's execution context with the `redis` singleton, whose `redis.call(command, ...)` runs a Redis command and returns its reply ✅[^2]. The global `KEYS` table holds the key names and `ARGV` holds the other arguments ✅[^2]. Redis asks for every key name in `KEYS`, not built inside the script, because key names are what a cluster uses to place data: all key names a script accesses must be passed as input key arguments for correct execution in clustered deployments ✅[^1], the cluster's key space is split into 16384 hash slots, and multi-key operations work only when all the keys hash to the same slot ✅[^12]. Lua tables start at index 1, so the first key is `KEYS[1]`. Every `ARGV` value arrives as a string, even when the client sent a number: `type(ARGV[1])` returned `string` for `42` ✅[^9]. Comparing it with a number without `tonumber` fails with "attempt to compare number with string" ✅[^9].
3. **Redis: atomic run.** Redis runs the whole script atomically, and all other server activity is blocked while it runs, so to other clients its effects have either not happened yet or all happened ✅[^1]. This is often explained as "Redis is single-threaded"; the guarantee to rely on is this documented one, that a script is never interleaved with other commands.
4. **Redis: the commands.**
   - `INCR` and `DECR`: if the key does not exist, it is first set to 0 ✅[^4][^5]. So `INCR` on a missing key returns 1 and `DECR` on a missing key returns -1, both with no expiry ✅[^9].
   - `EXPIREAT key unix-seconds` sets an absolute expiry; a timestamp in the past deletes the key at once ✅[^6]. Here every acquire sets the same timestamp (the token's expiry), so repeating it is harmless. Measured: after three acquires, `EXPIRETIME` equalled the token expiry ✅[^9].
   - `DECR` keeps an existing expiry: after releases the `TTL` was still 899 seconds ✅[^9]. Commands that change a value without replacing it, such as `INCR`, leave the timeout untouched; `DEL`, `SET`, `GETSET` and the `*STORE` commands clear it ✅[^11].
   - `EXISTS` returns 1 when the key exists and 0 when it does not ✅[^7].
5. **Redis → App server: the reply.** A Lua number becomes an integer reply (3.7 becomes 3), Lua `false` becomes a null reply, and a Lua table becomes an array cut at its first `nil` ✅[^2][^9]. The script returns 0 for "refused" and the new count for "granted", so the caller tests `Number(count) > 0`.

## Worked example
Limit 3, token expiry `1797567124` (900 seconds after the run started), key `c:t`, on Redis 7.4.12 ✅[^9]:

| Step | Call | Reply | Counter after |
|---|---|---|---|
| 1 | ACQUIRE | 1 | 1 |
| 2 | ACQUIRE | 2 | 2 |
| 3 | ACQUIRE | 3 | 3 |
| 4 | ACQUIRE | 0 (refused: `INCR` → 4, then `DECR`) | 3 |
| 5 | ACQUIRE | 0 | 3 |
| 6–8 | RELEASE ×3 | 2, 1, 0 | 0 |
| 9 | RELEASE (one too many) | -1 | -1 |
| — | RELEASE on a key that does not exist | 0, key not created | — |

After step 5, `EXPIRETIME` returned `1797567124` (the token expiry) and `TTL` 899 seconds; after step 9, `TTL` was still 899 seconds.

Step 9 shows what the `EXISTS` guard does not protect: it stops a release from recreating an expired key, but not from counting below zero while the key lives. The caller must release once per granted acquire, for example by remembering "I acquired" in the stream's own state.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Release after the key expired, without the `EXISTS` guard | `DECR` creates the key at -1 with no expiry, kept forever ✅[^9] | A missing key is set to 0 before `DECR` ✅[^5] |
| More releases than acquires | Counter goes negative while the key lives; later acquires are granted beyond the limit ✅[^9] | The guard only checks that the key exists; the caller must pair each release with a granted acquire |
| The script fails halfway (unknown command, wrong type) | The error reaches the caller, and the earlier writes stay: `INCR` then an unknown command left the counter at 1 ✅[^9] | Atomic means no other command runs in between ✅[^1], not that failed scripts are rolled back. Use `redis.pcall` to catch a command error inside the script ✅[^2] |
| `EXPIREAT` with a time already past (a token that just expired) | The key is deleted at once ✅[^6] | The acquire then returns 1 but the key is gone; check the token's expiry before calling |
| Comparing `ARGV[n]` with a number without `tonumber` | Script error ✅[^9] | `ARGV` values are strings |
| Returning a non-integer number | Truncated to an integer ✅[^2][^9] | Return `tostring(x)` to keep decimals |
| A key name built inside the script instead of passed in `KEYS` | Worked on a standalone server ✅[^9], but is not allowed | All key names a script accesses must be passed as input key arguments, for standalone and cluster ✅[^1] |
| `EVALSHA` with a digest the server does not have (restart, failover, `SCRIPT FLUSH`) | `NOSCRIPT No matching script` ✅[^1][^9] | The script cache is not persistent; load again with `SCRIPT LOAD` or fall back to `EVAL` ✅[^1] |
| `SET` on the counter key (for example a reset written as `SET key 0`) | The expiry is cleared and the key becomes persistent ✅[^11] | `SET` overwrites the value; use `DEL`, or set the expiry again in the same script |
| A slow script | Every other client waits | The server is blocked for the script's whole runtime ✅[^1]; keep scripts to a few commands |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Separate commands (`INCR`, `EXPIREAT`, compare, `DECR`) | No Lua | A crash between `INCR` and `EXPIREAT` leaves a key without expiry; spurious refusals in the gap; 2–3 round trips |
| `MULTI` / `EXEC` transaction | Commands run in sequence, none from other clients in between ✅[^10] | A queued command only runs at `EXEC` ✅[^10], so the code cannot branch on `INCR`'s result inside the transaction and "undo if over the limit" needs a second round trip; no rollback either ✅[^10] |
| `EVAL` script (this doc) | One round trip, branching on results, no other command in between ✅[^1] | No rollback on error; the script text travels with every call |
| `SCRIPT LOAD` + `EVALSHA` | Only the 40-character digest travels ✅[^1] | Must handle `NOSCRIPT` after a cache flush; most clients do this for you ✅[^1] |
| ioredis `defineCommand` | The script becomes a named method; ioredis sends `EVALSHA` and resends with `EVAL` on `NOSCRIPT` ✅[^8] | Defined once per client; the plain `eval` call is simpler when there are only one or two scripts |

## Takeaways
- Put "increment, set the expiry, check, undo" in one Lua script; never set the expiry in a separate command. [rule-candidate]
- Pass every key the script touches in `KEYS`, and convert `ARGV` values with `tonumber` before comparing. [rule-candidate]
- Guard `DECR` with `EXISTS` so a release never recreates an expired counter, and release only after a granted acquire. [rule-candidate]
- "Atomic" in Redis scripts means "not interleaved", not "rolled back on error".

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18

## References
- [Scripting with Lua](https://redis.io/docs/latest/develop/programmability/eval-intro/) — Redis, living. Backs: atomic execution and blocking, key names passed as input keys, script cache, `SCRIPT LOAD`, `EVALSHA`, `NOSCRIPT`. [^1]
- [Redis Lua API reference](https://redis.io/docs/latest/develop/programmability/lua-api/) — Redis, living. Backs: `KEYS` and `ARGV` globals, `redis.call` and `redis.pcall`, Lua-to-RESP type conversion (number to integer, `false` to null, table cut at `nil`). [^2]
- [EVAL](https://redis.io/docs/latest/commands/eval/) — Redis, living. Backs: `EVAL script numkeys key … arg …` syntax. [^3]
- [INCR](https://redis.io/docs/latest/commands/incr/) — Redis, living. Backs: a missing key is set to 0 before incrementing. [^4]
- [DECR](https://redis.io/docs/latest/commands/decr/) — Redis, living. Backs: a missing key is set to 0 before decrementing. [^5]
- [EXPIREAT](https://redis.io/docs/latest/commands/expireat/) — Redis, living. Backs: absolute Unix-seconds expiry; a past timestamp deletes the key. [^6]
- [EXISTS](https://redis.io/docs/latest/commands/exists/) — Redis, living. Backs: returns whether the key exists. [^7]
- [ioredis v5.11.1: README "Lua Scripting", `lib/utils/RedisCommander.ts`, `lib/Script.ts`](https://github.com/redis/ioredis/blob/v5.11.1/README.md) — ioredis, tag v5.11.1. Backs: `eval(script, numkeys, …)` signature; `defineCommand`; `Script` sends `evalsha` and resends on `NOSCRIPT`. [^8]
- Local test on Redis 7.4.12 (`redis:7-alpine` Docker image, arm64), 2026-12-18: acquire ×5 with limit 3, `EXPIRETIME` against the token expiry, release ×4, release on a missing key, plain `INCR`/`DECR` on a missing key and their `TTL`, `EXPIREAT` in the past, `type(ARGV[1])`, a returned 3.7, a string-number comparison, an error after `INCR`, `SCRIPT LOAD`/`EVALSHA` and an unknown digest, `return false`, a table with a `nil` hole, a key not declared in `KEYS`. Script and output: `../../research/redis/lua-counter-lab/`. Backs: How it works §2, §4, §5, Worked example, Edge cases. [^9]
- [Transactions](https://redis.io/docs/latest/develop/using-commands/transactions/) — Redis, living. Backs: commands of a transaction are serialized and no other client's request is served in the middle; a queued command runs at `EXEC`; no rollback; other commands still run when one fails. [^10]
- [EXPIRE](https://redis.io/docs/latest/commands/expire/) — Redis, living. Backs: a timeout is set on the key and the key is deleted when it expires; `DEL`, `SET`, `GETSET`, `*STORE` clear the timeout, while `INCR` and other in-place changes leave it. [^11]
- [Redis cluster specification](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/) — Redis, living. Backs: 16384 hash slots; multi-key operations only when all keys hash to the same slot. [^12]

## Related
- [software-design/messaging/delivery-semantics-and-idempotent-consumer.md](../software-design/messaging/delivery-semantics-and-idempotent-consumer.md) — Redis Pub/Sub as at-most-once fan-out.
- [rxjs/observable-subject-and-teardown.md](../rxjs/observable-subject-and-teardown.md) — releasing the counter from a stream's teardown.
