# Run report: software architect deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-08)

1. **Verdict:** round 1 PASS, 4.25 (citation integrity 5, rank compliance 4, factual grounding 4, Diátaxis rigor 4). 79 of 79 claims checkable: 72 entail, 7 overstate, 0 fail. Stage 1 passed. No probes (Docker not available).
2. **One edit after the PASS:** the Nygard References entry relabelled Rank 4 as the judge rated it, and reordered; no claim changed.
3. **Tokens of the agents it started:** taxonomy 61,517; ground-truth 103,498; practitioner 68,242; pitfall 72,963; judge 181,469; 487,689 in all.
4. **Tier B ranks the judge gave:** Rank 1: four iso-architecture.org pages, three DDaT role pages, the SEI ATAM page, three c4model.com pages, arc42.org, evolutionaryarchitecture.com. Rank 4: Nygard's post on cognitect.com (no saved page shows he originated ADRs). Rank 6: three martinfowler.com pages (architecture guide, "Is Design Dead?", Hohpe's guest article). Tier A: AWS ADR page (1), arXiv report (2), Simon Brown's dev.to post (6).
5. **Proposed rules (none added):** Rank 1 `iso-architecture.org/`, `ddat-capability-framework.service.gov.uk/`, `c4model.com/`, `arc42.org/`, `evolutionaryarchitecture.com/`; Rank 4 `cognitect.com/blog/`.
6. **Warnings left (judge's patch instructions, not applied after PASS):** §3.2 and §5.3 drop three modal verbs (Nygard's "should use" Markdown; AWS's review meeting "should start" with a reading slot; Nygard's "may be proposed"); §6.2 generalizes Fowler's point about CASE-tool diagrams to all diagrams; §6.6 "in the same exchange" not on the page; §6.8 and §4.2 call the arXiv report "SEI-authored" (first author at the University of Victoria) and drop "can" from "can characterize"; §6.9 the requirements page does mention correspondence rules; §4.1 is a template with placeholders; §4.3 rests only on the Rank 6 Brown post; the Summary's "costly to change" has no source.
7. **Terms:** dropped "architecture description language (ADL)" (no ledger fact, out of scope); kept DDaT's "technical architect" as the closest role (DDaT has no "software architect").
8. **Open conflicts (§6.4, §6.5, both Rank 6, no Rank 1 to settle):** Fowler (defer or make reversible) vs Brown (settle significant decisions up front); Hohpe (teams decide within principles) vs Fowler (coach teaches developers to decide). Settled: Nygard vs AWS conventions (§6.7, not contradictory); 42010 requirements page vs FAQ (§6.9); ATAM page (1) over the six-part scenario (2), moved to §6.8; 42010 website Rank 1 by the project's-own-site rule.
9. **Quote check:** all 7 judge quotes found.
10. **Left out for want of a source:** that 42010 is paywalled and its exact 2022 wording; ISO/IEC 25010 (no free official page); Fowler's "Architectus Reloadus vs Oryzus" (PDF refused); "last responsible moment"; architect as bottleneck; architecture-astronaut harm (Spolsky page dropped for the cap); a measured ADR outcome beyond Nygard's 6–10 developers; a published fitness-function case; arc42 in practice. Not covered: DDaT data, security, network, business, information architect roles (names only); enterprise and solution skill levels per role level. Cached but not cited: GDS ADR standard (its "update an ADR if not yet implemented" conflicts with AWS immutability), AWS ADR intro, SEI Quality Attribute Workshop pages, IEEE 1471:2000 model page.

## Caller's checks (2026-12-08)

- `verdicts/round-1.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-08`.
- Tokens: orchestrator's own 194,209; with its agents, 681,898. Wall clock about 28 minutes for steps 2–10.
- Promoted to `knowledge/software-roles/architect/architect-deep-dive.md` with an index row; validator PASS with no warning on it.
