# ioredis error-event lab

Backs `knowledge/redis/ioredis-connections-and-error-events.md`.

- **What:** connects ioredis to a closed port (127.0.0.1:1, `retryStrategy: () => null`) once without and once with an `error` listener, captures `console.error`, checks a plain `EventEmitter` emitting `error` with no listener, and compares `Number('' ?? '6379')` with `Number('' || '6379')`.
- **Run:** `node error-event.cjs <node_modules folder that has ioredis>`. No Redis server needed.
- **Run on:** 2026-12-18, ioredis 5.11.1, Node.js v24.22.1, macOS. Output: `output.txt`.
