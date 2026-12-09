---
schema: topic-index/v1
kind: subtopic
topic: cpp/templates-and-performance
last-updated: 2026-12-09
---

# Templates and performance

Templates, concepts and constexpr, and what the guides say about performance: measure first, copies and moves, containers.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [templates-and-performance-deep-dive.md](templates-and-performance-deep-dive.md) | deep-dive | Judged deep dive: concepts, constexpr, inline, copy elision and the guides' performance rules, with where the guides differ and what the sources leave open | verified |
| [generic-code-with-concepts-and-constexpr.md](generic-code-with-concepts-and-constexpr.md) | concept | How the Core Guidelines and Google's guide want generic and compile-time code written: templates, concepts as template requirements, rare metaprogramming, what constexpr promises, and where the two guides differ. | verified |
| [template-constexpr-and-performance-rules.md](template-constexpr-and-performance-rules.md) | reference | Rule catalog: Core Guidelines Per, SL.con, T, F.4, F.5, Con.5 and ES.11 beside Google and LLVM rules on auto, inline, constexpr, containers and performance habits, each with its reason and matching clang-tidy check. | verified |
| [constrain-a-template-with-a-concept.md](constrain-a-template-with-a-concept.md) | how-to | Steps to constrain a template: when a template is warranted, a concept per argument (Core Guidelines T.10 to T.26), Google's stricter concept rules, static_assert checks (T.150), fixes for ambiguity and over-constraint. | verified |

## References
- `../../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [C++ best practices and style guides](../index.md)
