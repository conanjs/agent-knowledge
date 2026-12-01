---
schema: topic-index/v1
kind: subtopic
topic: go/best-practices
last-updated: 2026-12-01
---

# Go best practices

Practices for writing production Go, in small catalogs. Each practice names the situation in the code, what to prefer, when it matters and its evidence: a run in the Go 1.27.4 lab of this knowledge base, or a statement of an official source. Not covered: how the language and runtime work (the other `go/` subtopics explain that, and these catalogs link to them).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [concurrency-and-synchronization.md](concurrency-and-synchronization.md) | reference | Sixteen practices for shared state and coordination: primitive by problem, atomics and local or padded counters, `atomic.Pointer` for read-mostly data, when `RWMutex` and `sync.Map` pay off, no locks across I/O, one lock order, `close` and `Cond` loops, batching tiny tasks, buffer sizes, `rate.Limiter`, contention profiles (`GB-C`) | verified |

## References
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living. Backs: subtopic scope.

## Related
- `go/learning-path.md` — where the language itself is taught, before these practices.
