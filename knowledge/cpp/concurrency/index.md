---
schema: topic-index/v1
kind: subtopic
topic: cpp/concurrency
last-updated: 2026-12-09
---

# Concurrency

Sharing data between threads in C++: threads, mutexes and lock guards, condition variables, atomics, and finding data races.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [concurrency-deep-dive.md](concurrency-deep-dive.md) | deep-dive | Judged deep dive: the data-race definition, mutexes, condition variables, atomics, tasks, ThreadSanitizer and Thread Safety Analysis, with the open conflicts between sources | verified |
| [data-races-and-shared-state.md](data-races-and-shared-state.md) | concept | What a data race is in C++ and why it is undefined behaviour; the Core Guidelines model (CP.1-CP.4, CP.8, CP.9, CP.20), what a mutex protects, and five common misconceptions. | verified |
| [concurrency-rules-and-facilities.md](concurrency-rules-and-facilities.md) | reference | Catalog of the 33 Core Guidelines CP rules (strength, reason, stated enforcement), Google thread_local and static rules, Abseil absl::Mutex advice, and ThreadSanitizer and Clang Thread Safety Analysis flags and limits. | verified |
| [protect-shared-state-with-a-mutex.md](protect-shared-state-with-a-mutex.md) | how-to | Steps to guard shared data with a mutex (Core Guidelines CP.3, CP.20 to CP.26, CP.42 to CP.50), then check it with Clang -Wthread-safety annotations and ThreadSanitizer; deadlock and tool-limit troubleshooting. | verified |

## References
- `../../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [C++ best practices and style guides](../index.md)
