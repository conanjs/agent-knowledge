---
schema: topic-index/v1
kind: topic
topic: cpp
last-updated: 2026-12-09
---

# C++ best practices and style guides

What the public C++ guidelines and style guides say to do, why, where they disagree and which tool enforces each rule: the C++ Core Guidelines, the Google C++ Style Guide, the LLVM Coding Standards and related official sources. Not covered: the C++ language from the basics, build systems, and one company's private rules. Claims rest on the saved sources; no code was run in a lab.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|

## Subtopics
| Subtopic | Summary |
|---|---|
| [style-guides/](style-guides/index.md) | What the main public C++ style guides decide (naming, formatting, headers, allowed features), where they differ and why, and how a style is enforced with clang-format and clang-tidy. |
| [resource-management/](resource-management/index.md) | Ownership and lifetime in C++: RAII, smart pointers, raw pointers and references, the rule of zero and five, move semantics. |
| [functions-and-classes/](functions-and-classes/index.md) | Designing functions and classes: parameter passing, return values, const, interfaces, constructors, inheritance, operator overloading. |
| [error-handling/](error-handling/index.md) | Reporting and handling errors in C++: exceptions versus error codes, noexcept, optional and expected, assertions, and why some guides ban exceptions. |
| [undefined-behavior-and-safety/](undefined-behavior-and-safety/index.md) | Undefined behaviour in C++ and what catches it: lifetime, bounds, integer and type errors; warnings, sanitizers and library hardening. |
| [concurrency/](concurrency/index.md) | Sharing data between threads in C++: threads, mutexes and lock guards, condition variables, atomics, and finding data races. |
| [templates-and-performance/](templates-and-performance/index.md) | Templates, concepts and constexpr, and what the guides say about performance: measure first, copies and moves, containers. |

## References
- `../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [performance/](../performance/index.md) — caches, false sharing, benchmarking
- [concurrency/](../concurrency/index.md) — cross-language data races and structured concurrency
- [error-handling/](../error-handling/index.md) — cross-language error design
- [rust/](../rust/index.md) — ownership and borrowing, for comparison
