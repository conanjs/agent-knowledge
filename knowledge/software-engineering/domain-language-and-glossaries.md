---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Eric Evans, Domain-Driven Design Reference (2015-03)", "arc42 template section 12 and tips 12-1 to 12-6 (docs.arc42.org)", "ESLint rules id-denylist and id-match (docs, latest)", "Vale vocabularies (section-level Vocab needs Vale ≥ 3.22.0)", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [ubiquitous-language, glossary, ddd, bounded-context, naming, arc42, linting, sdlc]
ranked-sources: true
---

# Domain language and glossaries

## Summary
**TL;DR:** A glossary records the ubiquitous language of one bounded context: the words that domain experts and developers agree to use in speech, documents and code. A change to a word is a change to the model, so it is carried into class, method, module and test names in the same change. The glossary decides *which word*; the repo's naming convention decides *its shape* (`InvoiceApprover`, `invoice_approver`).
**Use this when:** setting up a project's glossary, deciding who may add or rename a term, renaming a domain concept across the code, or wiring a check that rejects words the glossary says to avoid.
**Not this doc:** what a bounded context is and how contexts relate → `software-design/ddd/bounded-contexts.md`; naming shape, style guides and linters in general → `code-conventions-and-review.md`; where the glossary sits among the constitution, architecture docs and ADRs → `project-foundation-documents.md`.

## Problem
Domain experts use their own jargon and developers use a design vocabulary; the words of daily talk drift away from the words in the code, and every translation between them loses knowledge ✅[^evans]. Evans calls the code "ultimately the most important product of a software project" ✅[^evans], so a term that never reaches the code has not done its job. When several models are mixed without a stated boundary, the software becomes buggy and hard to understand and the team's communication gets confused ✅[^evans]. arc42 frames the glossary as one case of "better explicit than implicit": people can believe they agree while meaning different things ✅[^tip121].

Typical symptoms in a codebase: one concept with three names (`Bill`, `Invoice`, `Statement`), one name with two meanings (`validate` for a format check and for a human sign-off), and a spec whose words cannot be found in the code.

## Mental model
**Analogy:** a sports team's playbook. Every play has one name; the coach, the players and the drills all use it. If the coach renames a play, the playbook, the whiteboard and the training drills change the same day, otherwise half the team runs the wrong play. A second team (another bounded context) may use the same name for a different play, and that is fine, because each team has its own playbook.

**Artifact:** one glossary per bounded context, as a table. arc42 asks for at least Term and Definition ✅[^arc42]; the Context, Avoid and Code names columns are this doc's additions, so that the table can be checked by a script.

```markdown
<!-- docs/glossary/billing.md : Billing context -->
| Term     | Context | Definition                                                   | Avoid                | Code names                          |
|----------|---------|--------------------------------------------------------------|----------------------|-------------------------------------|
| Invoice  | Billing | A request for payment sent to a customer for delivered work. | bill, bills          | `Invoice`, `invoice_id`             |
| Approve  | Billing | A finance clerk's decision that an invoice may be sent.      | validate, validation | `InvoiceApprover.approve()`         |
```

Reading a row: *Term* is the one word to use; *Context* says which bounded context the definition holds in; *Definition* is in the domain experts' words; *Avoid* lists synonyms and old names that must not appear in new text or code; *Code names* shows the word after the naming convention shaped it.

## How it works

### What the language is and where it holds
- **Definition.** Evans defines the ubiquitous language as a language built around the domain model and used by every team member inside a bounded context, tying the team's activities to the software ✅[^evans]. Fowler stresses that it must be rigorous, because software does not cope with ambiguity ✅[^fowlerul].
- **One language per bounded context.** A bounded context is the boundary (often a subsystem or one team's work) inside which one model is defined and applies ✅[^evans], and DDD's own three-line summary ends with "speak a ubiquitous language within an explicitly bounded context" ✅[^evans]. The same word can legitimately mean different things in different contexts: Fowler's example is "meter" at a utility, which can mean a grid connection to a location, a connection to a customer, or the physical device ✅[^fowlerbc]. Hence one glossary per bounded context, or one table with a Context column; never one global definition per word. How contexts relate and translate is covered in `software-design/ddd/bounded-contexts.md`.
- **Context names are terms too.** Evans asks that each bounded context be named and that those names join the ubiquitous language ✅[^evans].

### Who owns a term, and how disagreements close
- **Negotiated, not dictated.** Domain experts should object to terms or structures that are awkward or fail to convey the domain; developers should watch for ambiguity or inconsistency that will trip up the design ✅[^evans]. Fowler describes the language as built jointly by developers and users and tested in their conversations ✅[^fowlerul].
- **How it closes.** Try alternative expressions (each reflects an alternative model), then settle confusion in conversation, the way people agree on the meaning of ordinary words ✅[^evans]. The language is expected to keep changing as understanding deepens ✅[^fowlerul].
- **Who keeps the file.** arc42 tip 12-6 puts maintenance of the glossary with the product owner in agile projects (the project manager otherwise) ✅[^tip126]. So the domain side decides what a word means; someone accountable for the product keeps the written record current.
- **Developers must take part.** Every developer should take part in model discussions and have contact with domain experts, and anyone who changes code must learn to express the model through it ✅[^evans].

### A term change is a model change
Evans: "Recognize that a change in the language is a change to the model." ✅[^evans] The follow-up step is to refactor the code, renaming classes, methods and modules to match ✅[^evans]. The reverse also holds: since the code expresses the model, a change to the code may change the model, and the effect must ripple through the rest of the project ✅[^evans]; developers who do not see this weaken the model with their refactorings ✅[^evans].

In practice one accepted term change produces one change set that touches, in order:
1. the glossary row (term, definition, avoid list gains the old word);
2. specs and docs that use the word;
3. code names: classes, methods, modules, files, database columns where the migration cost is acceptable;
4. test names and scenario text (this doc's extension: Evans names classes, methods and modules; tests are where the old word survives longest).

Evans pairs this with continuous integration: merge all code and artifacts often, with automated tests that flag fragmentation early, and keep using the language so the shared view does not drift ✅[^evans].

### Glossary versus naming convention
The glossary decides the **word**; the naming convention decides the **shape**. Evans asks that class and operation names describe effect and purpose and conform to the ubiquitous language ✅[^evans]; he does not prescribe case or suffixes. So "Invoice" + "Approve" comes from the glossary, while `InvoiceApprover` (a class), `invoice-approver.ts` (a file) and `invoice_approvals` (a table) come from the repo's conventions (`code-conventions-and-review.md`). A naming rule such as "classes are PascalCase" is checkable by a regex linter like ESLint's `id-match` ✅[^idmatch]; whether `Approver` is the right word is not.

### What a glossary entry holds, and what it leaves out
- arc42's form is a simple table of Term and Definition, optionally with translation columns ✅[^arc42]; its goal is that all stakeholders share one understanding and that synonyms and homonyms are avoided ✅[^arc42].
- Keep it compact: arc42 tip 12-5 reports that about 10 to 30 terms usually cover the important concepts, and warns against trivia and general knowledge ✅[^tip125]. A term earns a row when it is specific to this problem or solution domain ✅[^tip125].
- arc42 tip 12-2 notes the glossary may be identical or similar to the DDD ubiquitous language ✅[^tip122].

### What can be checked automatically
| Check | Tool behaviour it relies on |
|---|---|
| Avoided words in docs and specs | Vale reads a vocabulary from `<StylesPath>/config/vocabularies/<name>/`; every entry in `reject.txt` is reported as an error by `Vale.Avoid`, and `accept.txt` makes `Vale.Terms` flag other spellings of an accepted term ✅[^vale] |
| Scoping words to one context | Vale's `Vocab` key can be set per file-glob section (Vale ≥ 3.22.0), so `src/billing/**` can load the Billing vocabulary only ✅[^vale] |
| Avoided words as code identifiers | ESLint `id-denylist` rejects listed names in declarations, object-literal properties, class fields and methods, and property assignments, but not in function calls or plain property reads, so third-party APIs stay usable ✅[^denylist] |
| Word inside a longer identifier (`billId`) | `id-denylist` lists whole names; for parts of names use a regex: `id-match` requires identifiers to match a pattern, with options for properties and class fields ✅[^idmatch], or a script on the diff (Worked example) |
| Glossary file shape | A script: every row has Term, Context and Definition; no Term repeated inside one Context; no Avoid word is also a Term of the same Context. (Own design; no tool cited.) |

Vale vocabulary entries are case-sensitive regular expressions, so `[Bb]ills?\b` is a valid entry ✅[^vale]. What no tool decides: whether a definition is right, whether a new concept deserves a new term, and whether a word is used in its glossary sense.

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis for a build with architect, orchestrator, test-author, implementer, reviewer and qa roles plus a human owner; each row rests on a sourced fact above.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| Choose and define a term (experts object, developers flag ambiguity ✅[^evans]) | Human domain owner (product owner keeps the file ✅[^tip126]) | Architect drafts rows during spec clarification; every role uses them | Glossary, one per bounded context (architecture layer) | Glossary-shape script on the glossary file | Is the definition right in the domain's terms? |
| One language per context ✅[^evans] | Architect with the human owner | Architect names contexts in the architecture doc | Architecture doc / context map + glossary Context column | Path-scoped vocabularies (Vale section `Vocab`) ✅[^vale] | Where a boundary should lie |
| Avoid list | Architect, on the human's term decision | Implementer and test-author write only glossary words | Glossary Avoid column, generated into repo conventions (Vale `reject.txt`, ESLint config) | `Vale.Avoid` on specs and docs ✅[^vale]; `id-denylist` / `id-match` ✅[^denylist] ✅[^idmatch]; diff script in CI, run by the orchestrator as a gate | Homonyms and legitimate uses (third-party APIs, other contexts) |
| Term change = model change ✅[^evans] | Human owner accepts the change; architect records it | Implementer renames classes, methods, modules; test-author renames tests and scenarios | Glossary diff + the feature's tasks | Diff script reports zero hits of the old word in the changed area; build and tests pass | Rename is complete and consistent; no half-renamed module |
| Names conform to the language ✅[^evans]; shape follows conventions | Architect (word: glossary; shape: conventions) | Implementer | Repo conventions / lint config | `id-match` regex for shape ✅[^idmatch] | Name states purpose and effect |
| User-facing wording matches the experts' words | Human owner | qa validates screens and messages against the glossary | Glossary + feature spec | Vale over UI string files | Whether users understand the wording |

## Worked example
Billing context, one feature: "a finance clerk approves an invoice before it is sent".

1. **Dispute surfaces.** The existing code has `BillValidator.validateBill()`. While the feature spec is clarified, the finance expert objects to both words: the department says *invoice*, and *validate* already means the automated format check run by the e-invoicing gateway, not a clerk's decision. This is the objection Evans asks experts to raise ✅[^evans].
2. **Glossary change.** The human owner accepts *Invoice* and *Approve*; the architect writes the two rows shown in the Mental model, moving `bill`, `bills`, `validate` and `validation` into Avoid.
3. **Model change in code**, one change set ✅[^evans]:

   | Before | After |
   |---|---|
   | `class BillValidator` | `class InvoiceApprover` |
   | `validateBill(bill, billId)` | `approve(invoice, approverId)` |
   | `src/billing/bill-validator.ts` | `src/billing/invoice-approver.ts` |
   | test "validates a bill" | test "approves an invoice" |

4. **Gate.** A script reads the Avoid column and searches the added lines of the staged diff. A word matches alone, at the start of a camelCase name (`billId`) or as a snake_case part, but not when a lower-case letter follows (so the context name *Billing* passes) and not right after another letter (so in `validateBill` only the `validate` prefix is caught):

   ```bash
   #!/usr/bin/env bash
   # check-avoid-terms.sh <glossary.md> [git diff args]; exit 1 if an added line uses an Avoid word.
   set -euo pipefail
   glossary=$1; shift
   terms=$(awk -F'|' 'NR>2 && NF>5 {print $5}' "$glossary" | tr ',' '\n' | sed 's/^ *//; s/ *$//' | grep -v '^$')
   status=0
   while IFS= read -r t; do
     first=${t:0:1}; rest=${t:1}
     re="(^|[[:space:][:punct:][:digit:]])[$(printf %s "$first" | tr a-z A-Z)${first}]${rest}([[:upper:][:space:][:punct:][:digit:]]|$)"
     hits=$(git diff "$@" -U0 | grep -E '^\+[^+]' | grep -nE "$re" || true)
     if [ -n "$hits" ]; then echo "avoid-term '$t':"; echo "$hits"; status=1; fi
   done <<< "$terms"
   exit $status
   ```

   Run with `check-avoid-terms.sh docs/glossary.md --cached` on the old file, it printed (line numbers count added lines, not file lines) and exited 1 ✅[^lab]:

   ```text
   avoid-term 'bill':
   2:+// Billing module: validate a bill before sending.
   3:+export class BillValidator {
   4:+  validateBill(bill: Invoice, billId: string): boolean { return bill.invoiceId === billId; }
   avoid-term 'validate':
   2:+// Billing module: validate a bill before sending.
   4:+  validateBill(bill: Invoice, billId: string): boolean { return bill.invoiceId === billId; }
   ```

   After the rename (`InvoiceApprover.approve(invoice, approverId)`, comment "a finance clerk approves an invoice"), the same command printed nothing and exited 0 ✅[^lab].
5. **Review.** The reviewer checks what the script cannot: that `approverId` really identifies the clerk, and that no other module still says "bill" in a read-only call to a third-party client, which `id-denylist` would also let through ✅[^denylist].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A system with several bounded contexts but one arc42 section 12 | One flat Term/Definition table forces one meaning per word | arc42's form is one table ✅[^arc42], while the language holds per bounded context ✅[^evans]; add a Context column or one file per context |
| Same word, two contexts (`validate` in Billing vs Gateway) | A repo-wide avoid list rejects a correct use | Words mean different things per context ✅[^fowlerbc]; scope vocabularies per path ✅[^vale] |
| Avoid word inside an allowed word (`bill` in `Billing`) | A naive substring match blocks the context name | Vale entries are regexes, so add boundaries ✅[^vale]; the lab's not-followed-by-lower-case rule passed `Billing` ✅[^lab] |
| Avoid word only inside a longer identifier (`billId`) | `id-denylist` misses it | It lists names; parts of names need `id-match` or a diff script ✅[^denylist] ✅[^idmatch] |
| Third-party API uses an avoided word (`client.bills.list()`) | `id-denylist` lets it pass; the diff script flags it | `id-denylist` skips calls and plain property reads ✅[^denylist]; give the script an allowlist |
| Developers rename code without touching the glossary | Code and glossary disagree; the next spec reintroduces the old word | A code change can be a model change and must ripple outward ✅[^evans] |
| Experts disagree among themselves on a word | No single definition fits | Settle it in conversation ✅[^evans]; if two groups truly speak differently, it may be two contexts: language is usually what draws the boundary ✅[^fowlerbc] |
| The renamed term is part of a published language other contexts consume | Renaming breaks consumers | Translation between contexts needs a shared language ✅[^evans]; treat it as a contract change (see `software-design/ddd/bounded-contexts.md`) |
| Glossary grows to hundreds of rows | Nobody reads it; trivia hides key terms | arc42 suggests about 10 to 30 specific terms ✅[^tip125] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Glossary in arc42 section 12 | Standard place stakeholders look | One table per system; contexts need a column ✅[^arc42] |
| Glossary as the ubiquitous language in arc42 section 8 (crosscutting concepts) | Sits next to the domain model ✅[^tip122] | Harder to find for non-technical readers |
| One file per bounded context | Context is unambiguous; path-scoped checks are simple | Shared words repeated across files |
| Avoid-term check fails CI | Old words cannot creep back | False positives on homonyms and third-party names need an allowlist |
| Avoid-term check only warns | No blocked merges | Drift returns quietly |
| Compact glossary (10–30 terms) ✅[^tip125] | Read and kept current | Less-central words rely on code and conversation |

## Takeaways
- Keep one glossary per bounded context, or a Context column; never one global meaning per word. [rule-candidate]
- Give every entry Term, Context, Definition and Avoid; the Avoid column is what makes the glossary checkable. [rule-candidate]
- Domain experts decide what a word means; developers raise ambiguity; the product owner keeps the file current.
- Land a term change as one change set: glossary row, specs, code names, test names. [rule-candidate]
- The glossary picks the word, the naming convention picks the shape; check shape with a regex linter and words with an avoid list. [rule-candidate]
- Run the avoid-term check on the diff in CI, scoped per context path, with an allowlist for third-party names. [rule-candidate]
- Leave to review: whether a definition is right and whether a new concept deserves a new term.

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- `research/software-engineering/avoid-terms-2026-12-07/` ([README](../../research/software-engineering/avoid-terms-2026-12-07/README.md)) — lab of 2026-12-07 (macOS 26.1 arm64, GNU bash 3.2.57, git 2.50.1): the script above, the glossary, the class before and after the rename, `run.sh` that rebuilds the throwaway repo, and `out.txt`. Backs: Worked example step 4, Edge cases. [^lab]
- [Domain-Driven Design Reference: Definitions and Pattern Summaries (PDF)](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) — Eric Evans / Domain Language, 2015. Rank 1. Backs: Problem; How it works (definitions, bounded context, ubiquitous language, model-driven design, hands-on modelers, continuous integration, intention-revealing interfaces, context map); Worked example; Edge cases; roles table. [^evans]
- [arc42 section 12: Glossary](https://docs.arc42.org/section-12/) — arc42 (Gernot Starke), living. Rank 1. Backs: Mental model (table form), How it works (purpose, form), Edge cases, Trade-offs. [^arc42]
- [arc42 tip 12-1: Take the glossary seriously](https://docs.arc42.org/tips/12-1/) — arc42, living. Rank 1. Backs: Problem. [^tip121]
- [arc42 tip 12-2: Document the glossary as a table](https://docs.arc42.org/tips/12-2/) — arc42, living. Rank 1. Backs: How it works (glossary vs ubiquitous language), Trade-offs. [^tip122]
- [arc42 tip 12-5: Keep the glossary compact](https://docs.arc42.org/tips/12-5/) — arc42, living. Rank 1. Backs: How it works (size, no trivia), Edge cases, Trade-offs. [^tip125]
- [arc42 tip 12-6: Product owner responsible for the glossary](https://docs.arc42.org/tips/12-6/) — arc42, living. Rank 1. Backs: How it works (who keeps the file), roles table. [^tip126]
- [Vale: Vocabularies](https://docs.vale.sh/keys/vocabularies) — Vale project, living. Rank 1. Backs: How it works (checks table), roles table, Edge cases. [^vale]
- [ESLint rule id-denylist](https://eslint.org/docs/latest/rules/id-denylist) — ESLint project, living (rule since v7.4.0). Rank 1. Backs: How it works (checks table), Worked example step 5, Edge cases. [^denylist]
- [ESLint rule id-match](https://eslint.org/docs/latest/rules/id-match) — ESLint project, living (rule since v1.0.0, now frozen). Rank 1. Backs: How it works (naming shape, checks table), Edge cases. [^idmatch]
- [UbiquitousLanguage](https://martinfowler.com/bliki/UbiquitousLanguage.html) — Martin Fowler, 2006. Rank 4. Backs: How it works (rigour, joint building, evolution); Fowler writes up Evans' concept. [^fowlerul]
- [BoundedContext](https://martinfowler.com/bliki/BoundedContext.html) — Martin Fowler, 2014. Rank 4. Backs: How it works ("meter" example), Edge cases; Fowler writes up Evans' concept. [^fowlerbc]

## Related
- `software-design/ddd/bounded-contexts.md` — what a bounded context is; context-map relationships and translation between contexts
- `software-design/ddd/building-blocks.md` — the model elements whose names come from the language
- `software-engineering/project-foundation-documents.md` — where the glossary sits next to the constitution, architecture docs and ADRs
- `software-engineering/code-conventions-and-review.md` — naming shape, style guides, linters and review scope
- `software-engineering/testable-requirements.md` — clarifying ambiguous words in feature specs
- `ai-agents/spec-driven-development-deep-dive.md` — the spec pipeline and authority between document layers
