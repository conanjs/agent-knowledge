---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["NIST SP 800-218 SSDF v1.1 (February 2022, final)", "NIST SP 800-218r1 SSDF v1.2 initial public draft (December 2025)", "OWASP ASVS 5.0.0 (May 2025)", "OWASP SAMM v2", "SWEBOK Guide v4.0 (2024) via public summary", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [security, sdlc, ssdf, asvs, samm, threat-modeling, sast, sca, sbom, secret-scanning, vulnerability-management, spec-driven-development]
ranked-sources: true
---

# Security in the software development life cycle

## Summary
**TL;DR:** Security is not one phase but a thread through every document a project keeps. NIST's Secure Software Development Framework (SSDF) names four groups of practices: Prepare the Organization (PO), Protect the Software (PS), Produce Well-Secured Software (PW) and Respond to Vulnerabilities (RV) ✅[^ssdf]. OWASP's Application Security Verification Standard (ASVS) 5.0.0 supplies testable requirements with stable IDs such as `v5.0.0-6.2.3`, grouped into three levels ✅[^asvsrepo] ✅[^asvsuse]. So: the project picks an ASVS level once (constitution), records its security decisions and threat model (architecture docs and ADRs), turns secure coding into repo conventions and scanner rules, cites ASVS IDs in each feature spec, runs scanners as continuous integration (CI) gates, and treats vulnerability response as an operations duty that feeds back into all of these.
**Use this when:** you decide where a security rule belongs, who owns threat modelling, which scanner gates to run and what they miss, or how a reported vulnerability flows back into specs and conventions.
**Not this doc:** where a browser app stores JWT tokens → `security/jwt-storage-and-revocation-deep-dive.md`; how specs and the constitution relate in general → `ai-agents/spec-driven-development-deep-dive.md`.

## Problem
NIST observes that few life-cycle models address software security in detail, so secure-development practices usually have to be added to whatever model a team already uses ✅[^ssdf]. The Software Engineering Body of Knowledge (SWEBOK) points the same way: its version 4 (2024) lists Software security as one of 18 knowledge areas, a knowledge area that version 3's list of 15 did not have ✅[^swebok].

Without a placement rule, three failures repeat. Security requirements stay vague ("the app must be secure") and nobody can test them. Scanner results become the definition of "secure", although scanners cannot judge business logic or access control ✅[^asvsauto]. And a vulnerability found after release is fixed once, while the convention or spec gap that let it in stays open.

## Mental model
**Analogy:** a city building code. The city adopts one edition of the code and a building class (the constitution picks ASVS 5.0.0, Level 2). The architect's fire plan records how this building meets the code (threat model, ADRs). Trades follow standard practice (repo conventions). Each room's spec cites the code clauses it must meet (feature spec cites ASVS IDs). An inspector checks what can be measured (CI gates), and the fire department handles what happens after people move in (vulnerability response).

**Artifact:** a feature spec's security requirements, each citing a version-pinned ASVS ID, which is the reference form the ASVS project recommends because bare IDs can change between versions ✅[^asvsrepo]:

```markdown
## Non-functional requirements: security (target: ASVS v5.0.0 Level 2, see constitution)
- NFR-SEC-01 (v5.0.0-6.2.3): Changing a password requires the current and the new password.
- NFR-SEC-02 (v5.0.0-6.2.1): A new password has at least 8 characters.
- NFR-SEC-03 (v5.0.0-6.3.1): Brute force on the current-password field is limited as ADR-0007 documents.
- NFR-SEC-04 (v5.0.0-7.4.3): After a password change the user can end all other sessions.
```

The four IDs are real ASVS 5.0.0 requirements: 6.2.3 and 6.2.1 at Level 1, 6.3.1 at Level 1 and pointing at the application's security documentation, and 7.4.3 at Level 2 ✅[^asvsv6] ✅[^asvsv7].

## How it works

### The SSDF: four practice groups, outcomes not tools
SSDF v1.1 (SP 800-218, February 2022) is the final version; it states that it does not prescribe how to implement each practice and focuses on outcomes rather than tools ✅[^ssdf]. NIST also says the intention "is not to create a checklist to follow" but to support a risk-based approach ✅[^ssdf].

| Group | Goal (paraphrased) | Practices in v1.1 |
|---|---|---|
| PO | People, processes and technology are ready for secure development | PO.1 define security requirements; PO.2 roles and responsibilities; PO.3 supporting toolchains; PO.4 criteria for security checks; PO.5 secure development environments ✅[^ssdf] |
| PS | All components are protected from tampering and unauthorized access | PS.1 protect all forms of code; PS.2 a way to verify release integrity; PS.3 archive and protect each release ✅[^ssdf] |
| PW | Releases ship with minimal vulnerabilities | PW.1 design to meet requirements and mitigate risk; PW.2 review the design; PW.4 reuse well-secured software; PW.5 secure coding practices; PW.6 secure build configuration; PW.7 review or analyze code; PW.8 test executable code; PW.9 secure defaults (PW.3 was moved into PO.1.3 and PW.4) ✅[^ssdf] |
| RV | Find residual vulnerabilities, respond, prevent recurrence | RV.1 identify and confirm vulnerabilities continuously; RV.2 assess, prioritize, remediate; RV.3 analyze root causes ✅[^ssdf] |

**Newer revision.** SP 800-218r1 (SSDF v1.2) exists as an initial public draft dated December 2025; it adds PO.6, a continuous process-improvement plan, and PS.4, robust and reliable updates ✅[^ssdf12]. This doc treats v1.1 as the governing text and v1.2 as a draft. A separate SSDF community profile, SP 800-218A (July 2024), covers generative AI and dual-use foundation models ✅[^ssdfai].

### Where security requirements enter
SSDF PO.1.2 asks the organization to identify and document all security requirements its own software must meet, and to maintain them over time ✅[^ssdf]. ASVS is a ready-made source for that list:
- It contains only requirements ("must"), written to be independent of one implementation or verification method ✅[^asvsuse].
- Each requirement has an ID `<chapter>.<section>.<requirement>`; the project recommends the version-qualified form `v5.0.0-1.2.5` in documents and tools ✅[^asvsrepo].
- Three levels: Level 1 holds about 20% of the requirements as the minimum starting point; Level 2, which most applications should aim for, means meeting about 70% (all L1 and L2); Level 3 adds the final ~30% for the highest assurance ✅[^asvsuse].
- ASVS does not prescribe a level: the organization analyzes its risks and chooses ✅[^asvsuse]. It encourages a tailored fork (dropping irrelevant chapters), starting from Level 1, as long as an ID keeps the same meaning ✅[^asvsuse].

**Documented security decisions.** Some ASVS requirements demand that a decision be written down, such as how rate limiting defends against credential stuffing (6.1.1) or the remediation time frames for vulnerable third-party components (15.1.1) ✅[^asvsv6] ✅[^asvsv15]. Each documentation requirement is paired with an implementation requirement, and checking the document and checking the implementation are separate activities ✅[^asvsuse]. ASVS expects the organization, not individual developers, to make these decisions, recorded either in a document or in a mandated common library ✅[^asvsuse]. In a layered project that maps to architecture docs and ADRs, which the feature spec then cites.

The ASVS site names three intended uses: a yardstick (metric) for developers and owners, guidance for builders of security controls, and a basis for verification requirements in procurement contracts ✅[^asvssite].

OWASP SAMM (Software Assurance Maturity Model) measures how far an organization has taken these practices. It defines five business functions (Governance, Design, Implementation, Verification, Operations) with three security practices each, fifteen in all ✅[^samm]. Each practice has three maturity levels and splits its activities into two streams, and the model is technology- and process-agnostic ✅[^sammabout]. SAMM describes the requirements step as maturity: at level 1 of its Software Requirements stream, high-level security objectives are mapped to functional requirements; at level 2, structured security requirements exist and teams use them ✅[^sammsr].

### Threat modelling and design review
SSDF PW.1.1 asks for risk modelling such as threat modelling, attack modelling or attack-surface mapping; its example is to train the team (security champions in particular) or work with a risk-modelling expert ✅[^ssdf]. OWASP frames threat modelling as four questions: "What are we working on?", "What can go wrong?", "What are we going to do about it?", "Did we do a good job?" ✅[^tm]. A high-level model is ideally made early and refined through the life cycle, and updated after a new feature, a security incident or an architecture change ✅[^tm]. The OWASP cheat sheet adds that the model should be reviewed by all stakeholders, not only development or security, and maintained alongside the system ✅[^tmcs].

None of these sources names a single owner role ✅[^tm] ✅[^sammta]. What they do fix is independence of the check: SSDF PW.2.1 has the design reviewed by a qualified person not involved in the design, and/or by automated processes in the toolchain ✅[^ssdf]. SAMM's Threat Modeling stream grows from best-effort brainstorming with checklists (level 1) to standardized training and tooling (level 2) to an optimized, automated method (level 3) ✅[^sammta].

### Secure coding as repo conventions
SSDF PW.5.1 asks teams to follow secure coding practices suited to their languages, with examples such as validating input, encoding output and avoiding unsafe functions ✅[^ssdf]. PW.7.2 asks that code review or analysis use the organization's secure coding standard and that findings be triaged in the team's tracker; one example is a static analysis tool checking against that standard with a human reviewing what it reports ✅[^ssdf]. ASVS suggests using itself as the basis of an organization-specific secure coding reference, ideally pointing to approved security mechanisms and libraries ✅[^asvsuse]. SSDF PW.1.3 prefers standardized security services (identity, logging, access control) over home-grown ones ✅[^ssdf]. These are repo conventions: a document plus the lint and analyzer rules that encode it.

### Automated gates, and what they cannot find
SSDF PO.3.1 asks the organization to specify which tools each toolchain must include ✅[^ssdf], and PO.4 to define criteria for security checks (for example inside the Definition of Done) and automate decisions on them ✅[^ssdf]. SAMM's Secure Build practice moves from a defined build (level 1) to pipeline security checks that can fail the build (level 2) to mandatory checks where non-compliant artifacts fail (level 3) ✅[^sammsb].

| Gate | Backed by | Finds | Cannot find |
|---|---|---|---|
| Static analysis (SAST) | PW.7.2 example 4 ✅[^ssdf] | Basic technical issues such as missing output encoding, once tuned ✅[^asvsauto] | Business logic and access-control flaws; untuned, its noise hides real issues ✅[^asvsauto] |
| Dependency scanning (SCA) | PW.4.4 example 2: automatic detection of known vulnerabilities in components ✅[^ssdf]; ASVS 15.2.1 ✅[^asvsv15] | Components with publicly known vulnerabilities ✅[^ssdf] | Flaws not yet published, and flaws in the project's own code ✅[^ssdf] |
| Software bill of materials (SBOM) | PS.3.2 provenance data, e.g. an SBOM ✅[^ssdf]; ASVS 15.1.2 inventory (L2) ✅[^asvsv15] | Nothing by itself: it is provenance data that PS.3.2 says to share with operations and response teams ✅[^ssdf] | Whether a listed component is safe |
| Secret scanning | ASVS 13.3.1: secrets must not be in source code or build artifacts (L2) ✅[^asvsv13] | Breaches of 13.3.1 in committed files (this doc's mapping) | Whether access to secrets follows least privilege (13.3.2) ✅[^asvsv13] |
| Project-specific security tests | ASVS as a guide for automated unit and integration tests ✅[^asvsuse]; PW.8.2 example 3, regression tests for past vulnerabilities ✅[^ssdf] | Whatever the test-author encodes, including abuse cases | Requirements nobody selected |

ASVS sums it up: "testable using automation != running an off the shelf tool" ✅[^asvsauto]. Many requirements need tests written for this application, and architecture and documentation requirements need review ✅[^asvsuse].

### Vulnerability response is an operations duty
RV.1.1 gathers vulnerability reports from users, acquirers and public sources and investigates credible ones, for example by monitoring vulnerability databases ✅[^ssdf]. RV.1.3 requires a disclosure and remediation policy with roles to run it, for example a Product Security Incident Response Team (PSIRT) ✅[^ssdf]. RV.2.2 makes a risk-based decision per vulnerability: remediate, or accept or transfer the risk, with temporary mitigations when no fix exists ✅[^ssdf]. RV.3 analyzes root causes, and RV.3.3 reviews the software for similar vulnerabilities to remove the whole class ✅[^ssdf]. RV.1.2 keeps automated analysis running on all supported releases ✅[^ssdf]. This work continues after a feature's spec is closed, so it belongs to whoever operates the software, and its outputs (a new test, a new analyzer rule, a new spec requirement) flow back into the build documents.

### Which layer holds which rule
| Layer | Security content | Source practice |
|---|---|---|
| Constitution | Target ASVS version and level; gates that must pass; remediation time frames; "no secrets in source"; who may accept risk | PO.1.2, PO.4.1 ✅[^ssdf]; level choice ✅[^asvsuse] |
| Architecture docs and ADRs | System threat model; documented security decisions (ASVS documentation requirements); standard security services | PW.1.1, PW.1.3 ✅[^ssdf]; ✅[^asvsuse] |
| Repo conventions | Secure coding standard, approved libraries, analyzer and lint rules, review checklist | PW.5.1, PW.7.2 ✅[^ssdf] |
| Feature spec and plan | Security requirements citing ASVS IDs; threat-model delta for the feature | PO.1.2, PW.1.1 ✅[^ssdf] |
| CI configuration | SAST, SCA, secret scanning, SBOM generation, security tests | PO.3.1, PO.4.2 ✅[^ssdf] |
| Operations documents | Disclosure policy, vulnerability intake, triage records | RV.1.3, RV.2 ✅[^ssdf] |

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis for a build with an architect, orchestrator, test-author, implementer, reviewer, qa and a human owner; each row rests on a sourced fact cited earlier in this section.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| Choose ASVS version and level (organization decides by risk) | Human owner | Architect records it | Constitution | Script: constitution names a pinned ASVS version and a level | Whether the level fits the risk |
| Documented security decisions (ASVS documentation requirements) | Architect with human owner | Architect | Architecture doc / ADR | Script: every documentation requirement at the chosen level maps to an ADR or section | Whether the decision is appropriate |
| Feature security requirements (PO.1.2) | Architect | Test-author turns each into tests | Feature spec | Script: each cited ID exists in the pinned ASVS version and has a linked test | Whether relevant requirements were missed |
| Threat model (PW.1.1) | Architect drafts; human owner and a security reviewer sign off | Architect | Architecture doc (system), plan (feature delta) | Script: plan has a threat-model section when the feature changes a trust boundary | Whether the threats and mitigations are right |
| Independent design review (PW.2.1) | Human owner | Reviewer (not the designer) | Review record on the plan | Gate: plan cannot be marked ready without a review record | The review itself |
| Secure coding standard (PW.5.1, PW.7.2) | Architect / human owner | Implementer; reviewer enforces | Repo conventions, analyzer config | SAST and lint rules in CI | Logic and access-control flaws |
| Known-vulnerable components (PW.4.4, ASVS 15.2.1) | Human owner sets time frames | Orchestrator runs gate | Constitution (time frames), CI config | SCA fails when a component breaches its time frame | Risk acceptance (RV.2.2) |
| SBOM (PS.3.2) | Architect | Orchestrator | CI config, release archive | CI produces and archives an SBOM per release | None at build time |
| Secrets out of source (ASVS 13.3.1) | Human owner | Implementer | Constitution, CI config | Secret scanner in CI and pre-commit | Secret-store access (13.3.2) |
| Security and regression tests (PW.8.2) | Architect | Test-author | Test suite | Tests run in CI | Coverage of abuse cases |
| Vulnerability response (RV.1–RV.3) | Human owner / operations | Orchestrator opens cards; implementer fixes; test-author adds regression test | Operations docs, run state | Advisory monitoring against the SBOM | Remediate-or-accept decision, root cause |

## Worked example
Feature `specs/014-password-change/` in a web application whose constitution says: target ASVS v5.0.0 Level 2; SAST, SCA and secret scanning must pass; high-severity component vulnerabilities fixed within 7 days (the project's own value for ASVS 15.1.1 ✅[^asvsv15]).

1. **Spec (architect).** `spec.md` lists NFR-SEC-01 to NFR-SEC-03 from the Mental model artifact, citing `v5.0.0-6.2.3`, `v5.0.0-6.2.1` and `v5.0.0-6.3.1` ✅[^asvsv6]. NFR-SEC-03 points at ADR-0007, which records the rate limit: 5 failed current-password attempts per account per 15 minutes. That ADR is the documented decision ASVS 6.1.1 asks for ✅[^asvsv6].
2. **Threat-model delta (architect, in `plan.md`).** "What can go wrong?" yields: a stolen session changes the password (mitigated by NFR-SEC-01) and brute force on the current-password field (NFR-SEC-03). A security reviewer signs off; the reviewer did not write the plan.
3. **Tests (test-author).** Four failing tests: change without current password returns 400; a 7-character password returns 422; a password from the top-3000 common-passwords list returns 422 (ASVS 6.2.4 ✅[^asvsv6]); the 6th wrong attempt within 15 minutes returns 429.
4. **Code and gates (implementer, orchestrator).** The implementer uses the approved password-hashing library from the repo conventions. CI runs the ASVS-ID script (3 IDs, all exist in 5.0.0, all linked to tests), SAST (clean), secret scanning (clean) and SCA: one transitive library has a high-severity advisory published 2 days earlier. That is inside the 7-day frame, so the gate passes and the orchestrator opens a remediation card due in 5 days.
5. **Review (reviewer).** SAST cannot tell whether the limit is keyed per account or per IP; the reviewer checks it against ADR-0007 by reading the code and the test.
6. **After release (operations, RV).** A researcher reports through the disclosure program that other sessions stay alive after a password change. Triage (RV.2) rates it medium and schedules a fix. Root cause (RV.3): the spec missed `v5.0.0-7.4.3`, a Level 2 requirement ✅[^asvsv7]. Outputs: NFR-SEC-04 added to the spec, a regression test, and a new line in the spec template's security checklist so later auth features select V7 requirements too.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Spec cites a bare ID such as `6.2.3` | After an ASVS upgrade the ID may point to different text | IDs can change between versions; the version-qualified form avoids it ✅[^asvsrepo] |
| Tool reports "ASVS compliant" | Only basic technical requirements are covered | Off-the-shelf tools cannot verify business logic or access control, and running a tool alone is insufficient for certification ✅[^asvsauto] |
| A rule fits only some apps (e.g. session timeout) | ASVS leaves room via a documented decision | Documentation requirements exist to allow flexibility ✅[^asvsuse] |
| SCA finding with no fix available | Temporary mitigation or explicit risk acceptance, recorded | RV.2.2 allows remediation, acceptance or transfer ✅[^ssdf] |
| Team cites SSDF v1.2 practice PS.4 or PO.6 | The practice exists only in a draft | SP 800-218r1 is an initial public draft ✅[^ssdf12] |
| App uses no GraphQL, WebSockets or SOAP | Those ASVS sections are dropped from the project's fork | ASVS encourages a tailored fork that omits irrelevant sections ✅[^asvsuse] |
| Threat model written once at project start | It drifts from the system | It should be updated after new features, incidents and architecture changes ✅[^tm] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Cite ASVS IDs in specs | Testable, traceable requirements; a shared vocabulary with auditors | Selecting requirements per feature takes effort; missed IDs stay invisible to scripts |
| Write own security requirements | Fits the domain exactly | No external baseline; harder to show coverage |
| ASVS Level 1 | Low barrier to entry ✅[^asvsuse] | Covers about 20% of requirements ✅[^asvsuse] |
| ASVS Level 2 or 3 | Matches most applications (L2) or highest assurance (L3) ✅[^asvsuse] | More documentation and verification work |
| Blocking scanner gates | Regressions cannot merge, as at SAMM Secure Build level 3 ✅[^sammsb] | Untuned tools produce noise that blocks work ✅[^asvsauto] |
| Advisory-only scanner reports | No blocked merges | Findings pile up untriaged |
| Threat model per feature | Catches feature-specific threats early | Cost per feature; needs a trained person ✅[^ssdf] |

## Takeaways
- Pick one ASVS version and level in the constitution and cite version-pinned IDs (`v5.0.0-x.y.z`) in every feature spec ✅[^asvsrepo]. [rule-candidate]
- Write the decisions ASVS documentation requirements ask for into ADRs, and have the spec cite the ADR ✅[^asvsuse]. [rule-candidate]
- Have a person who did not design a feature review its design and threat model ✅[^ssdf]. [rule-candidate]
- Treat scanner gates as a floor: a green SAST/SCA run does not verify logic or access control ✅[^asvsauto]. [rule-candidate]
- Every fixed vulnerability yields a regression test and a root-cause change to a convention, rule or template ✅[^ssdf]. [rule-candidate]
- SSDF says what outcome to reach, not which tool to buy; choose tools per toolchain and record them ✅[^ssdf].

## Verification status
- Verified: 99 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- [NIST SP 800-218: Secure Software Development Framework (SSDF) Version 1.1](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-218.pdf) — NIST (Souppaya, Scarfone, Dodson), 2022. Rank 1. Backs: Summary, Problem, How it works, Edge cases, Trade-offs, Takeaways. [^ssdf]
- [NIST SP 800-218r1 ipd: SSDF Version 1.2 (initial public draft)](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-218r1.ipd.pdf) — NIST (Booth, Ogata, Souppaya, Kent, Dodson), 2025. Rank 1. Backs: How it works (newer revision), Edge cases. [^ssdf12]
- [NIST SP 800-218A: Secure Software Development Practices for Generative AI and Dual-Use Foundation Models](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-218A.pdf) — NIST, 2024. Rank 1. Backs: How it works (newer revision). [^ssdfai]
- [OWASP ASVS repository README](https://github.com/OWASP/ASVS) — OWASP, living (5.0.0 dated May 2025). Rank 1. Backs: Summary, Mental model, Edge cases, Takeaways. [^asvsrepo]
- [ASVS 5.0.0: What is the ASVS?](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x03-What-is-the-ASVS.md) — OWASP, 2025. Rank 1. Backs: Summary, How it works, Edge cases, Trade-offs, Takeaways. [^asvsuse]
- [ASVS 5.0.0: Assessment and Certification](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x04-Assessment_and_Certification.md) — OWASP, 2025. Rank 1. Backs: Problem, How it works (gates), Edge cases, Trade-offs, Takeaways. [^asvsauto]
- [ASVS 5.0.0: V6 Authentication](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x15-V6-Authentication.md) — OWASP, 2025. Rank 1. Backs: Mental model, How it works, Worked example. [^asvsv6]
- [ASVS 5.0.0: V7 Session Management](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x16-V7-Session-Management.md) — OWASP, 2025. Rank 1. Backs: Mental model, Worked example. [^asvsv7]
- [ASVS 5.0.0: V13 Configuration](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x22-V13-Configuration.md) — OWASP, 2025. Rank 1. Backs: How it works (secret scanning). [^asvsv13]
- [ASVS 5.0.0: V15 Secure Coding and Architecture](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md) — OWASP, 2025. Rank 1. Backs: How it works, Worked example. [^asvsv15]
- [OWASP ASVS project site](https://asvs.owasp.org/) — OWASP, living. Rank 1. Backs: use as metric, guidance and procurement basis (How it works). [^asvssite]
- [OWASP SAMM: The model](https://owaspsamm.org/model/) — OWASP SAMM project, living (v2). Rank 1. Backs: How it works (business functions). [^samm]
- [OWASP SAMM: About](https://owaspsamm.org/about/) — OWASP SAMM project, living. Rank 1. Backs: How it works (maturity levels, streams). [^sammabout]
- [OWASP SAMM: Threat Assessment](https://owaspsamm.org/model/design/threat-assessment/) — OWASP SAMM project, living. Rank 1. Backs: How it works (threat modelling). [^sammta]
- [OWASP SAMM: Security Requirements](https://owaspsamm.org/model/design/security-requirements/) — OWASP SAMM project, living. Rank 1. Backs: How it works (requirements). [^sammsr]
- [OWASP SAMM: Secure Build](https://owaspsamm.org/model/implementation/secure-build/) — OWASP SAMM project, living. Rank 1. Backs: How it works (gates), Trade-offs. [^sammsb]
- [Threat Modeling](https://community.owasp.org/Threat_Modeling) — OWASP community page (Victoria Drake), living. Rank 1. Backs: How it works (threat modelling), Edge cases. [^tm]
- [Threat Modeling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html) — OWASP Cheat Sheet Series, living. Rank 3. Backs: How it works (threat modelling). [^tmcs]
- [Software Engineering Body of Knowledge](https://en.wikipedia.org/wiki/Software_Engineering_Body_of_Knowledge) — Wikipedia, living. Rank 5. Backs: Problem (SWEBOK v4 knowledge areas, via public summary). [^swebok]

## Related
- `ai-agents/spec-driven-development-deep-dive.md` — Spec Kit pipeline and the authority order between constitution, spec, plan and code.
- `security/jwt-storage-and-revocation-deep-dive.md` — one concrete security decision (token storage) worked through in depth.
- `operations/config-at-startup.md` — validating configuration at process start.
- `software-design/ddd/bounded-contexts.md` — how a system is split into bounded contexts.
- `software-engineering/project-foundation-documents.md` — constitution, architecture docs and ADRs, the layers this doc places security rules in.
- `software-engineering/testable-requirements.md` — what makes a requirement testable and traceable to a test.
- `software-engineering/code-conventions-and-review.md` — conventions, linters and the review standard that secure coding rides on.
- `software-engineering/delivery-release-and-configuration.md` — the CI gate as integration point.
- `software-engineering/operations-and-observability.md` — operations duties that vulnerability response joins.
