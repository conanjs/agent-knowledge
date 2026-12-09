---
schema: topic-index/v1
kind: subtopic
topic: cpp/resource-management
last-updated: 2026-12-09
---

# Resource management

Ownership and lifetime in C++: RAII, smart pointers, raw pointers and references, the rule of zero and five, move semantics.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [resource-management-deep-dive.md](resource-management-deep-dive.md) | deep-dive | Judged deep dive: ownership, RAII, smart pointers, special member functions, move and copy elision, with the F.48 versus ES.56 open conflict | verified |
| [ownership-and-raii.md](ownership-and-raii.md) | concept | The ownership model the guides teach: resource and owner, RAII, raw pointers and references as non-owning, unique_ptr and shared_ptr as owners, what std::move does, the Google guide's pros, cons and decision. | verified |
| [smart-pointers-and-special-members.md](smart-pointers-and-special-members.md) | reference | Rule catalog: Core Guidelines R rules on owners and smart pointers, C.20 to C.82 on special member functions, Google and Abseil rules, each with strength, stated reason and clang-tidy check. | verified |
| [choose-how-to-hold-a-resource.md](choose-how-to-hold-a-resource.md) | how-to | How-to: pick scoped object, unique_ptr, shared_ptr or weak_ptr in order (R.5, R.20-R.24), type parameters by ownership (F.7, R.30-R.36), apply C.20/C.21, verify with clang-tidy, GCC warnings and AddressSanitizer. | verified |

## References
- `../../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [C++ best practices and style guides](../index.md)
