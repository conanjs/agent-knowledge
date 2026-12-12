# Research plan: software delivery roles in the knowledge base

Status: **done 2026-12-09** (outcome in section 10) · approved Written 2026-12-08 · V accepted the recommendation for D1–D6 on 2026-12-08 and asked for all phases to be completed ("I accepted. Complete them"), which this plan takes as approval of each run's `plan.md` when it follows section 5.

## 1. Goal

Compile, for nine roles, what the role is accountable for, the skills it needs at each career level, and the practices that work and fail:
architect, QA (quality assurance), QC (quality control), developer, software engineer, product owner, scrum master, project manager, designer.

The result is a new topic `knowledge/software-roles/`: one research run per role (a verified deep dive), then each deep dive synthesized into small typed docs, plus one cross-role run on boundaries and handoffs.

What the knowledge base is and is not for (`frameworks/knowledge/index.md`) shapes the scope:

| In scope | Out of scope |
|---|---|
| What public standards and guides say a role owns (Scrum Guide, SWEBOK, ISTQB, PMI, ISO, W3C) | One company's job ladder or org chart (KB-2: company-neutral; that goes in a company KB) |
| Skills by level, mapped to public frameworks (UK Government DDaT framework, SFIA) | Hiring, salaries, interview questions |
| Practices, artifacts, events, and their failure modes (anti-patterns, misconceptions) | Rules an agent must follow ("must/must not"): those belong in a rules framework that cites these docs |
| How roles divide decisions and hand work to each other | Tool tutorials (Jira, Figma, TestRail) |

Already in the knowledge base, to link rather than repeat: `testing/` (characterization tests, Gherkin scenarios), `software-design/` (architecture styles, DDD), `ai-agents/spec-driven-development-deep-dive.md` (spec-driven roles), `documentation/` (doc templates).

## 2. Decisions for V (before any run)

| Id | Question | Recommendation | Why |
|---|---|---|---|
| D1 | Developer and software engineer: two subtopics or one? | **One** subtopic `software-engineer/`, with a concept doc `developer-vs-software-engineer.md` | SWEBOK and the DDaT framework describe one engineering role; the title split is mostly company convention. Saves one run (~1M tokens) |
| D2 | QA and QC: two runs or one? | **One** run and subtopic `quality-assurance-and-control/`, with a typed doc per role | ISO 9000 defines them as two halves of quality management (QA: confidence that requirements *will* be met, a process view; QC: checking that they *are* met, a product view). One deep dive keeps the contrast in one place |
| D3 | Which designer? | **Product designer (UX + UI)**, with accessibility; service design as a section; graphic/brand design out | Closest to software delivery; has Rank 1 sources (ISO 9241-210, WCAG, GOV.UK Service Manual) |
| D4 | Product owner only, or also product manager? | PO as the role; product manager covered as a comparison in the cross-role run | The Scrum Guide defines the PO accountability; "product manager" is a job title that often holds it |
| D5 | Verification depth | **`full-verified`** (judge on every claim) for the pilot; decide for the rest after it | The judge is ~20% of a run's cost; the pilot shows whether it earns it |
| D6 | Include "how roles change with AI coding agents"? | **Yes, as a section of the cross-role run**, linking `ai-agents/` | Live question for this KB's readers; too thin and fast-moving for its own run |

With D1 and D2 as recommended: **7 role runs + 1 cross-role run = 8 runs**.

## 3. Target layout

```
knowledge/software-roles/
├── index.md                                  topic index
├── role-boundaries-deep-dive.md              cross-role run (deep-dive/v1)
├── decision-rights-raci.md                   reference: who decides / does / is consulted, per lifecycle stage
├── po-vs-product-manager-vs-project-manager.md   concept
├── scrum-master-vs-project-manager.md        concept
├── <role>/                                   one subtopic per role (one level deep, per the framework)
│   ├── index.md
│   ├── <role>-deep-dive.md                   deep-dive/v1, ranked-sources: true
│   ├── role-and-accountabilities.md          concept: purpose, accountabilities, decision rights, interfaces
│   ├── skills-by-level.md                    reference: skill × level (entry → principal), mapped to DDaT/SFIA
│   ├── practices-and-artifacts.md            reference: practices, artifacts, events, measures
│   └── <core-workflow>.md                    how-to: the one workflow the role is known for
```

Role subtopics and their how-to:

| Subtopic | How-to (core workflow) |
|---|---|
| `scrum-master/` | Facilitate a Sprint Retrospective |
| `product-owner/` | Order a Product Backlog toward a Product Goal |
| `project-manager/` | Build and maintain a risk register |
| `architect/` | Record an architecture decision (ADR, architecture decision record) |
| `software-engineer/` | Review a change (code review) |
| `quality-assurance-and-control/` | Write a test strategy (QA); run a release quality check (QC) |
| `designer/` | Run a usability test |

Anti-patterns and misconceptions live in each doc's pitfalls section (Trade-offs, Edge cases, Lookup notes), as the schema's section map requires, not in a separate doc.

## 4. How each run works

Each run uses the existing pipeline: the `research-orchestrator` agent (`frameworks/knowledge/agents/research-orchestrator/body.md`), started with `REQUEST`, `RUN = research/software-roles/<role>-<date>`, `REPO`, `MODE`. It writes `RUN/plan.md` and stops for V's approval, then runs four `research-worker` profiles and the `knowledge-judge`.

Per-role sub-questions follow one template, so the deep dives line up:

| Profile | Sub-question template | Must find |
|---|---|---|
| `taxonomy` | What does the defining body call this role, and what are its terms? | The official name (Scrum calls the PO and SM *accountabilities*, not job titles), key terms, the artifacts it owns |
| `ground-truth` | What does the Rank 1 source say the role is accountable for, and what may it decide? | Accountabilities with their modal verbs, decision rights, levels from DDaT/SFIA |
| `practitioner` | Which practices and artifacts do experienced practitioners use, and with what result? | Practices with a reported outcome, not opinion lists |
| `pitfall` | What do people believe about this role that is wrong, and what does it break? | Each misconception stated, refuted, its harm, what to do instead |

## 5. Per-role research briefs

Seed sources are **candidates from general knowledge, not yet fetched**: the workers confirm each URL, edition and rank. Paywalled standards are marked $; workers can save only their free pages (abstracts, term browsers, official summaries).

| Role | Rank 1 seeds (official, originator) | Rank 3–4 seeds | Misconceptions to target |
|---|---|---|---|
| Scrum master | Scrum Guide 2020 (scrumguides.org); Manifesto for Agile Software Development and its 12 principles (agilemanifesto.org); Kanban Guide (kanbanguides.org) | Scrum.org and Scrum Alliance role pages; Lyssa Adkins, *Coaching Agile Teams*; Derby & Larsen, *Agile Retrospectives* | SM is the team's project manager or secretary; SM assigns tasks; SM is a part-time admin role |
| Product owner | Scrum Guide 2020 (PO accountability, Product Goal); GOV.UK Service Manual and DDaT product manager role | Roman Pichler; Marty Cagan, *Inspired* (SVPG); Jeff Patton, *User Story Mapping*; Bill Wake's INVEST | PO is a committee; PO is a backlog clerk or stakeholder proxy; velocity equals value |
| Project manager | PMI: PMBOK Guide (7th ed. principles and performance domains; check whether an 8th ed. is current) $, PMI Agile Practice Guide $; ISO 21502:2020 $; PRINCE2 (PeopleCert) $; DDaT delivery manager | PMI public articles; GOV.UK Service Manual delivery manager | Project management equals scheduling; agile teams need no project management; a PM owns scope and the PO too |
| Architect | ISO/IEC/IEEE 42010:2022 $ (free summary at iso-architecture.org); arc42 (arc42.org); C4 model (c4model.com); Michael Nygard's 2011 ADR post; SEI (sei.cmu.edu) architecture pages; DDaT technical/solution/enterprise architect | Martin Fowler, *Who Needs an Architect?*; Bass, Clements & Kazman, *Software Architecture in Practice*; Richards & Ford, *Fundamentals of Software Architecture*; Gregor Hohpe, *The Software Architect Elevator*; AWS Well-Architected; Azure Architecture Center | Architect as ivory tower; architecture equals diagrams; all design decided up front |
| Software engineer (incl. developer) | SWEBOK Guide v4.0 (IEEE Computer Society); ACM/IEEE-CS Software Engineering Code of Ethics; Google Engineering Practices (google.github.io/eng-practices); DORA research (dora.dev); DDaT software developer | *Software Engineering at Google* (free online); SPACE framework paper (ACM Queue); Will Larson, staffeng.com | Productivity equals lines of code or tickets; seniority equals years; the "10x engineer" |
| QA and QC | ISTQB Foundation syllabus (CTFL v4.0) and glossary (istqb.org); ISO 9000:2015 terms for QA and QC (free in the ISO Online Browsing Platform); ISO/IEC 25010 quality model $; ISO/IEC/IEEE 29119 $; DDaT test engineer and QA analyst | Crispin & Gregory, *Agile Testing* (testing quadrants, first from Brian Marick); Fowler's test pyramid; Google Testing Blog; *Software Engineering at Google* testing chapters; ASQ glossary | QA equals testing; quality is QA's job alone; testing at the end as a gate; 100% coverage means quality |
| Designer | ISO 9241-210:2019 human-centred design $; W3C WCAG 2.2; Design Council's Double Diamond (originator); Jakob Nielsen's 10 usability heuristics (originator, nngroup.com); GOV.UK Service Manual design roles; DDaT interaction, service, user-research roles | Nielsen Norman Group articles; Material Design and Apple Human Interface Guidelines (official for their platforms) | Design equals visuals; designers hand off finished mockups; accessibility is added at the end |
| Cross-role run | DDaT Capability Framework; SFIA 9 (sfia-online.org); Scrum Guide; PMI Agile Practice Guide $; Mel Conway's original paper (Conway's law) | *Team Topologies* (Skelton & Pais); RACI as described by PMI | One person can hold PO, SM and PM at once without cost; QA, QC and tester are synonyms; architect and tech lead are the same role |

## 6. Phases

| Phase | What | Output | Gate |
|---|---|---|---|
| 0 | V settles D1–D6 | This plan, updated | V's answers |
| 1 | Scaffold `knowledge/software-roles/index.md` and a row in `knowledge/index.md` (the orchestrator's `topic:` must name an existing folder) | Topic index (topic-index/v1), validator green | `pnpm run verify-before-commit` |
| 2 | **Pilot: scrum master**, `full-verified`, CAP (sources per profile) 4 | Verified deep dive + its typed docs | V reviews the doc, the token count and the judge verdict; adjust the template (section 4) and CAP |
| 3a | Product owner | Same | One PR (pull request) per wave |
| 3b | Architect, software engineer, QA and QC (can run as 3 parallel sessions) | Same | One PR |
| 3c | Project manager, designer | Same | One PR |
| 4 | Cross-role run (boundaries, RACI, handoffs, AI agents per D6) | Deep dive + the cross-role docs in section 3 | One PR |
| 5 | Close-out: indexes, Related links between all role docs, `applies-to` versions recorded | Topic complete | `review-knowledge-doc` skill on every doc |

Each run's deep dive is synthesized right after its PASS (`deep-dive.schema.md` §Synthesis), in the same PR, so typed docs never wait for the next wave.

## 7. Cost estimate

From the orchestrator's measured figures: a worker ≈ 135k tokens at CAP 4; a judge round ≈ 2,600 tokens per claim, at most 80 claims.

| Part | Arithmetic | Tokens |
|---|---|---|
| Workers per run | 4 profiles × 135k | 540k |
| Judge per round | 80 claims × 2,600 | 208k |
| Orchestrator writing + 1 patch round (assumed) | not measured; assumed | ~250k |
| **One run** | 540k + 208k + 250k | **~1.0M** |
| Synthesis per run (typed docs + review) | assumed | ~150k |
| **All 8 runs** | 8 × (1.0M + 0.15M) | **~9.2M** |

The pilot replaces the two assumed lines with measured ones before waves 3–4 start.

## 8. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Rank 1 standards are paywalled (PMBOK, PRINCE2, ISO 42010, 9241-210, 21502, 25010, 29119) | Workers cannot save their text; claims fall back to free official summaries or Rank 3–5 sources | The deep dive's Summary names each standard not read in full; `⚠️ unverified` stays out of verified docs |
| The field is opinion-heavy | Practitioner sources are Rank 4–6; Rank 6 may back only pitfalls | Prefer DDaT, SWEBOK, ISTQB and Scrum Guide for the core sections |
| Titles differ between companies | Docs drift into one company's ladder (KB-2) | Levels map only to DDaT and SFIA |
| Books (Cagan, Richards & Ford, Bass et al.) | Copyright | Own words, quotes ≤ 2 sentences (KB-1) |
| Editions change (Scrum Guide, PMBOK, ISTQB syllabus, WCAG, SFIA) | Docs go stale | `applies-to` lists the edition; a new edition marks the doc `stale` |

## 9. Done means

- Each role subtopic has a deep dive with judge verdict PASS (`status: verified`), or `draft` with a **Known issues:** line.
- Each role's accountabilities cite at least one Rank 1 source.
- `skills-by-level.md` maps each level to at least one public framework.
- Every misconception in section 5 is refuted in its doc, with its harm and what to do instead.
- `pnpm run verify-before-commit` passes, and the `review-knowledge-doc` skill ran on every doc before its PR.

## 10. Outcome (2026-12-09)

All 8 runs finished `full-verified`; each deep dive is `status: verified` in `knowledge/software-roles/`, synthesized into 32 typed docs (all `verified`). Each run's `report.md` holds its verdicts, tokens, proposed source-rank rules and the edits made after the judge's PASS.

| Run | Judge rounds | Final score | Agent tokens (run, incl. orchestrator) | Typed docs |
|---|---|---|---|---|
| scrum-master | PASS | 4.25 | 641,027 | 4 |
| architect | PASS | 4.25 | 681,898 | 4 |
| project-manager | PASS | 4.75 | 636,471 | 3 (risk-register how-to skipped: no usable source) |
| quality-assurance-and-control | PASS | 4.25 | 817,129 | 6 |
| designer | FAIL, PASS | 4.5 | 852,292 | 4 |
| software-engineer | FAIL, PASS | 4.5 | 921,871 | 5 |
| role-boundaries | FAIL, PASS | 4.75 | 871,475 | 3 |
| product-owner | FAIL, FAIL, PASS | 4.5 | 1,009,050 | 3 (backlog-ordering how-to skipped: no usable source) |

Tokens: research runs 6,431,213; syntheses 1,860,083; about 8.3M in all (estimate was ~9.2M).

Gaps carried to the tracker: PMI material and risk-register practice (every pmi.org page refused the fetch; archived copies were refused by the permission classifier); a Scrum-terms source for ordering a Product Backlog; the proposed `source-ranks.json` rules (V decides).

## 11. Follow-ups T-209 to T-211 (2026-12-09)

V approved all three in chat ("Do all three, then open PR").

- **T-211:** 21 host rules added to `frameworks/knowledge/tools/classify-source/source-ranks.json` (decided by V, 2026-12-09). Left out: `cognitect.com/blog/` (Rank 4 would downgrade Nygard's ADR post, cited as originator Rank 1 in `ai-agents/spec-driven-development-deep-dive.md`) and `dora.dev` (runs rated it 1 and 4). `abseil.io/resources/swe-book/` set to 3, the textbook class (judges rated 3 and 4). Docs whose written rank differed were relabelled and their References re-sorted.
- **T-210:** run `product-backlog-ordering-2026-12-09` (FAIL, FAIL, PASS 4.25; 1,057,321 tokens), synthesized into `product-owner/order-a-product-backlog.md` (how-to) and `product-owner/backlog-ordering-techniques.md` (reference).
- **T-209:** run `project-risk-and-pmi-2026-12-09` (PASS 4.5; 750,622 tokens), synthesized into `project-manager/build-and-maintain-a-risk-register.md` (how-to) and `project-manager/baselines-and-change-control.md` (reference). PMI material is still missing: pmi.org refused the fetch and web.archive.org returned HTTP 429 to every request, so a new tracker item carries it.

## 12. Follow-ups T-212 and T-213 (2026-12-09)

V asked to complete both in chat ("Complete the T-212 and T-213. Cause I can still access pmi.org").

- **T-213:** the 7 proposed rules added to `source-ranks.json` (Orange Book and functional-standards glossary 1, GAO and NAO reports 4, DSDM framework 1, SAFe framework 1, Black Swan Farming 6). `dora.dev` and `cognitect.com/blog/` stay out, for the reasons in section 11.
- **T-212:** pmi.org still refuses `fetch-source.mjs`, so 10 pmi.org pages were read in the desktop app's built-in browser and their text saved to the run's cache. Run `pmi-project-management-2026-12-09`: FAIL, PASS 4.5; about 843k tokens. Promoted as `project-manager/pmi-project-management-deep-dive.md` and synthesized into PMI material in `role-and-accountabilities.md`, `skills-by-level.md` and `practices-and-artifacts.md`. The full PMBOK Guide, Agile Practice Guide and risk practice guide were not read (members-only PDFs). Proposed pmi.org rank rules and further pages are tracked as a new item.

## 13. Follow-up T-214 (2026-12-09)

V approved the pmi.org rank rules and the extra pages in chat. The rules (`/standards/`, `/certifications/`, `/about/` at Rank 1) are added. Three more PMI pages were saved through the browser: the PMP page in full, the July 2026 new-exam page and the Talent Triangle page. The PMI deep dive was patched with them and passed judge round 4 (5.0); the project-manager typed docs now give the PMP domain weights, training options, renewal rule and the Talent Triangle's former names. The Exam Content Outline and the Code of Ethics are PDFs and stay unread.
