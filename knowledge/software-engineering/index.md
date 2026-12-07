---
schema: topic-index/v1
kind: topic
topic: software-engineering
last-updated: 2026-12-07
---

# Software engineering practices across the life cycle

The project-level practices that sit around the code: the standing documents a project keeps (constitution, architecture docs, ADRs, glossary, repo conventions) and which one wins on conflict, domain language, testable requirements, conventions and code review, test strategy, security, delivery and release, and operations. Each doc also says which role in a multi-agent build (architect, orchestrator, test-author, implementer, reviewer, qa, human owner) owns or applies the practice, which project document it lives in, and what a script or CI gate can check. Not covered: design principles and architecture styles (`software-design/`), the spec-driven pipeline itself (`ai-agents/spec-driven-development-deep-dive.md`), and SemVer rules (`versioning/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [project-foundation-documents.md](project-foundation-documents.md) | concept | Constitution, architecture docs (arc42, C4, ISO/IEC/IEEE 42010), ADRs, glossary and repo conventions: what goes where, which wins on conflict, how each is amended and versioned, and a six-question test that sorts a new rule | verified |
| [domain-language-and-glossaries.md](domain-language-and-glossaries.md) | concept | Ubiquitous language per bounded context: who owns a term, why a rename is a model change carried into code and tests, glossary (the word) versus naming convention (the shape), and an avoid-term diff check run in a lab | verified |
| [testable-requirements.md](testable-requirements.md) | concept | What makes a requirement testable, how Spec Kit's `specify` and `clarify` find and close ambiguity (3-marker and 5-question caps), requirement → scenario → test tracing with IDs and tags, and a spec-check script run in a lab | verified |
| [code-conventions-and-review.md](code-conventions-and-review.md) | concept | Google's review standard (approve when code health improves; the style guide is the only style authority), what formatters and linters take off the reviewer, where conventions live, and rolling out a new lint rule with bulk suppressions | verified |
| [test-strategy.md](test-strategy.md) | concept | TDD, test pyramid and testing trophy, acceptance and contract tests (Pact `can-i-deploy`), coverage versus mutation score, and test-first split between a test-author and an implementer with red and green gates | verified |
| [security-in-the-sdlc.md](security-in-the-sdlc.md) | concept | NIST SSDF v1.1 practice groups (and the v1.2 draft), OWASP ASVS 5.0.0 levels and version-pinned IDs in specs, SAMM, threat modelling, scanner gates and what they miss, vulnerability response, and which layer holds which security rule | verified |
| [delivery-release-and-configuration.md](delivery-release-and-configuration.md) | concept | Trunk-based development and short-lived card branches for many agents, the CI gate, feature flags, everything in version control, release ownership, and the five DORA metrics computed from run records | verified |
| [operations-and-observability.md](operations-and-observability.md) | concept | SLI, SLO and SLA, where SLOs live (arc42 §1.2 and §10, an SLO document), who sets them, the error-budget policy as a release gate, golden signals and burn-rate alerts, and the operations checks that can run before deploy | verified |

## References
- `../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.
- [GitHub Spec Kit](https://github.com/github/spec-kit) — GitHub, living. Backs: topic scope (constitution, spec, plan and tasks documents).
- [arc42 documentation](https://docs.arc42.org/home/) — arc42, living. Backs: topic scope (architecture documentation).

## Related
- `ai-agents/spec-driven-development-deep-dive.md` — the spec-driven pipeline these practices plug into
- `software-design/` — design principles, DDD and architecture styles
- `versioning/semantic-versioning.md` — SemVer rules and pinning
- `testing/characterization-tests.md` — tests for code that has none
- `operations/` — config at startup, structured logging
