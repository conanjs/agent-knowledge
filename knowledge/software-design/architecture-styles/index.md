---
schema: topic-index/v1
kind: subtopic
topic: software-design/architecture-styles
last-updated: 2026-12-16
---

# Architecture styles

How the code inside one deployable is arranged so that business rules stay independent of technology: hexagonal (ports and adapters), clean architecture's dependency rule, onion, and how they combine with DDD; and how one deployable is divided into business areas whose boundaries a tool checks (the modular monolith). Not covered: DDD modeling building blocks (see `software-design/ddd/`) and how services talk to each other (contracts, distributed systems).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [hexagonal-architecture.md](hexagonal-architecture.md) | concept | Ports, driving and driven adapters; the application as the hub, so adapters never call each other. | verified |
| [clean-architecture.md](clean-architecture.md) | concept | Concentric rings, the inward dependency rule, the input/output/gateway ports, return vs. output port, what data may cross, and what a presenter is. Distilled from the deep dive. | verified |
| [clean-architecture-deep-dive.md](clean-architecture-deep-dive.md) | deep-dive | The whole story: analogies, circles, the official diagram, input/output/gateway ports, driving vs. driven, the request/response form, data across boundaries with a real before/after mistake and Martin's own demo code, principles, critics, and a review of the stack reference. Synthesized into `clean-architecture.md`. | verified |
| [hexagonal-architecture-deep-dive.md](hexagonal-architecture-deep-dive.md) | deep-dive | Cockburn's ports and adapters: driving vs. driven with his own code, the configurator, staged examples, known uses, costs. | verified |
| [onion-architecture-deep-dive.md](onion-architecture-deep-dive.md) | deep-dive | Palermo's four tenets, why traditional layering ages, his CodeCampServer example, the 2013 retrospective. | verified |
| [screaming-architecture-deep-dive.md](screaming-architecture-deep-dive.md) | deep-dive | Folders that show the business, not the framework: packaging options and when to switch to feature-first. | verified |
| [combining-styles.md](combining-styles.md) | concept | What DDD, layered, onion, hexagonal and clean each contribute, and which one a given import rule comes from. | verified |
| [vertical-slice-architecture.md](vertical-slice-architecture.md) | concept | One folder per request across all layers; the slice rule (no slice imports another) that replaces the layer rule, and the tested `eslint-plugin-boundaries` configuration. | verified |
| [modular-monolith.md](modular-monolith.md) | concept | One deployable program divided by business area, with boundaries a tool checks: who uses the name, the six rules the Go and Rust service docs share (what broke without each in the labs, what can enforce it), the rules at the edges, and the trade-off against layer folders and separate services. | verified |
| [use-case-folders.md](use-case-folders.md) | concept | Folders inside a module: one per use case in each layer (default) and one per aggregate in `domain/`, full vertical slices, or commands/queries; the placement rule (deepest folder containing all users) and where it needs a second rule. | verified |

## References
- `copilot/frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.
- [Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/) — Alistair Cockburn, 2005. Backs: topic scope.
- [The Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) — Robert C. Martin, 2012. Backs: topic scope.

## Related
- `software-design/ddd/`
- `software-design/design-principles/`
- `software-design/oop/`
