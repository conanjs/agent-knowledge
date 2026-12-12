---
schema: topic-index/v1
kind: topic
topic: software-roles
last-updated: 2026-12-08
---

# Software delivery roles

What each role in software delivery is accountable for, the skills it needs at each level, and the practices that work and fail, from public standards and guides (Scrum Guide, SWEBOK, ISTQB, PMI, ISO, W3C, the UK Government DDaT framework, SFIA), plus how the roles divide decisions and hand work to each other. Not covered: one company's job ladder or org chart (company knowledge bases), hiring and pay, and tool tutorials.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [role-boundaries-deep-dive.md](role-boundaries-deep-dive.md) | deep-dive | How delivery roles divide decisions and hand off work: RACI by lifecycle stage, PO / product manager / project manager, scrum master / delivery manager, QA / QC / tester, architect / tech lead / staff engineer, one person in several roles, DDaT and SFIA levels, Conway and Team Topologies, AI coding agents. | verified |
| [decision-rights-raci.md](decision-rights-raci.md) | reference | Who decides, does, takes part and is told per delivery stage, in the words of the Scrum Guide, the GOV.UK Service Manual, the capability framework and GitHub's agent PR rules; RACI terms and Scrum's whole-team "accountable". | verified |
| [po-vs-product-manager-vs-project-manager.md](po-vs-product-manager-vs-project-manager.md) | concept | Where the Scrum Product Owner, the GOV.UK and capability-framework product manager, the service owner and the project manager divide product decisions; what the sources leave undefined. | verified |
| [scrum-master-vs-project-manager.md](scrum-master-vs-project-manager.md) | concept | Scrum Master versus delivery manager and project manager: team effectiveness, cadence and self-management, and the PO-plus-SM double role. | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [scrum-master/](scrum-master/index.md) | The Scrum Master accountability: what it owns in Scrum, the skills it needs, its practices and their failure modes. |
| [product-owner/](product-owner/index.md) | The Product Owner accountability: Product Goal, Product Backlog ordering, value decisions, skills and anti-patterns. |
| [project-manager/](project-manager/index.md) | The project manager role: what it is accountable for under PMI, ISO and PRINCE2, risk and schedule practice, and how it differs in agile delivery. |
| [architect/](architect/index.md) | The software architect role: architecture decisions and descriptions (ISO/IEC/IEEE 42010, ADRs, C4, arc42), skills by level, anti-patterns. |
| [software-engineer/](software-engineer/index.md) | The software engineer role, which covers the developer title: what SWEBOK and public frameworks say it owns, skills by level, practices such as code review. |
| [quality-assurance-and-control/](quality-assurance-and-control/index.md) | The QA and QC roles side by side: ISO 9000 definitions, ISTQB test roles, test strategy, release checks, and common misconceptions. |
| [designer/](designer/index.md) | The product designer role (UX and UI, with accessibility and service design): human-centred design, usability testing, skills and anti-patterns. |

## References
- `../../frameworks/knowledge/schemas/topic-index.schema.md` — defines the topic index shape.

## Related
- [testing/](../testing/index.md) — characterization tests and Gherkin scenarios
- [software-design/](../software-design/index.md) — architecture styles and DDD
- [ai-agents/](../ai-agents/index.md) — spec-driven development and agent roles
