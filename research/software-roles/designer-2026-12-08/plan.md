# Plan: the product designer role in software (deep dive)

## Question

What is the product designer in software (UX and UI, with accessibility, and service design as a section) accountable for, which standards and public frameworks define the work and its skill levels, which practices have reported outcomes, and which common beliefs about the role are wrong, with their harm and what to do instead? Company-neutral. The doc must carry enough facts to be synthesized later into: role-and-accountabilities (concept), skills-by-level (reference), practices-and-artifacts (reference), and a how-to on running a usability test.

## Sub-questions per profile

- **taxonomy**: What are the names and parts of design work in software, as their originators define them? Must find: (a) the Design Council's own description of the Double Diamond (its four phases, what diverging and converging mean, the design principles and methods it attaches to it, and when it was introduced or revised); (b) the definitions of human-centred design, usability, user experience and accessibility as ISO 9241-210 / ISO 9241-11 state them on free official pages (ISO Online Browsing Platform terms, iso.org abstract); (c) the public role names and how they split the work: interaction designer, service designer, user researcher, content designer (named only, as a neighbour), and where "UX designer", "UI designer" and "product designer" map onto them. Output: a term list the other workers use.
- **ground-truth**: What do the normative and official sources require or define? Must find: (a) ISO 9241-210:2019: its stated principles and human-centred design activities, from the free official pages, and a record of what could not be read because the standard is paywalled; (b) W3C WCAG 2.2: the four principles (perceivable, operable, understandable, robust), the guideline / success-criterion structure, the conformance levels A, AA, AAA and the conformance requirements, and what 2.2 added over 2.1; (c) the UK Government DDaT Capability Framework pages for interaction designer, service designer and user researcher: the role levels, what each level is expected to do, and the skills with their expected levels; (d) any duty to meet WCAG that an official source states (for example the GOV.UK Service Manual or Service Standard for UK public services), quoted with its scope, never generalized to other jurisdictions.
- **practitioner**: Which practices do designers use, and what outcomes do credible practitioners or studies report? Must find: user research (GOV.UK Service Manual: when and how, who takes part); prototyping (fidelity, what each is for); usability testing (how many participants, how a session runs, what it finds and misses, with the numbers the source gives); Jakob Nielsen's 10 usability heuristics as NN/g publishes them (names, one-line meaning, the year and revision); design systems (what one holds, what it buys and costs, for example the GOV.UK Design System); designer-developer collaboration (working in one multidisciplinary team, handoff versus continuous collaboration), each with the outcome the source reports.
- **pitfall**: Which beliefs about design work are wrong, why, what harm acting on them causes, and what to do instead? Must find a source that refutes each of: "design equals visuals" (design as styling, not problem framing and behaviour); "designers hand off finished mockups and are done" (no involvement in build, test and iteration); "accessibility can be added at the end" (retrofitting cost and the failures it leaves). Also any further misconception sources record (for example "users can tell you what they want", "five users is always enough", "a heuristic review replaces testing with users"), each with its harm and the fix the source gives.

## Out of scope

- Graphic, brand, marketing, game and industrial design; visual craft (typography, colour theory, illustration) beyond what WCAG requires (V's decision).
- One company's job ladder or org chart, hiring, pay and interviews.
- Tool tutorials (Figma, Sketch, prototyping tools) and component-library code.
- Legal analysis per jurisdiction (ADA, Section 508, European Accessibility Act): the doc quotes only a duty an official source states, with its scope.
- The full ISO 9241-210 text (paywalled): the doc names what was not read.
- Content design as a craft (named as a neighbouring role only); A/B-test statistics (covered under `knowledge/machine-learning/`).

## Existing docs to link, not repeat

- `knowledge/software-roles/index.md`: the role family and how roles divide decisions.
- `knowledge/software-roles/product-owner/index.md`, `knowledge/software-roles/software-engineer/index.md`, `knowledge/software-roles/quality-assurance-and-control/index.md`: neighbouring roles (empty indexes today; link only).
- `knowledge/javascript/browser/forms-focus-and-selection.md`: managing focus for accessibility in code (the developer side of operable keyboard interfaces).
- `knowledge/javascript/browser/web-components.md`: building a design system's components, and how customized built-ins keep built-in accessibility.
- No doc in `knowledge/` covers WCAG, usability testing, heuristics, the Double Diamond, ISO 9241 or design roles.

## Run settings

- Doc: `RUN/doc.md`, `topic: software-roles/designer`, `schema: deep-dive/v1`.
- MODE: `full-verified`. CAP: 4 sources per profile (at most 16 sources).
- Seeds (candidates; each worker confirms a seed before relying on it):
  - taxonomy: https://www.designcouncil.org.uk/our-resources/the-double-diamond/
  - ground-truth: https://www.iso.org/standard/77520.html (ISO 9241-210:2019 abstract); https://www.w3.org/TR/WCAG22/ ; https://ddat-capability-framework.service.gov.uk/role/interaction-designer
  - practitioner: https://www.nngroup.com/articles/ten-usability-heuristics/ ; https://www.gov.uk/service-manual/user-research
  - pitfall: none
- Known risks: the ISO page gives the abstract only (the Online Browsing Platform may render no text when saved); the DDaT site may split one role over several pages (levels, skills), which costs sources under a cap of 4.

## Token estimate

- 4 workers at about 135k each: about 540k.
- Judge: at most 80 claims at about 2,600 tokens each, about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, scripts): about 150k.
- Total: about 900k expected, about 1.3M at worst.
