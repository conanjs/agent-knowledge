---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Google Engineering Practices: code review guide (living)", "Google Style Guides: C++, Go, Python (living)", "ESLint ≥ 9.24.0 (bulk suppressions)", "arc42 template, section 2", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [code-review, style-guide, naming-conventions, linting, formatting, code-health, conventions]
ranked-sources: true
---

# Code conventions and code review

## Summary
**TL;DR:** A reviewer approves a change once it definitely improves the overall health of the code, not once it is perfect, and the written style guide is the only authority on style: a style wish the guide does not state is a non-blocking "Nit" ✅[^standard]. Layout and every other mechanical rule belong to a formatter and a linter run as a CI (continuous integration) gate, which leaves the reviewer design, behaviour, complexity, tests, name quality and comments ✅[^effgo] ✅[^prettier]. A convention change applies to new code at once and reaches old code gradually, but no change may spread an existing deviation ✅[^goabout] ✅[^goguide].
**Use this when:** deciding who may set a naming or style rule, what a reviewer may block on, what to hand to a linter or formatter, where a convention is written down, or how to roll a new rule out over existing code.
**Not this doc:** which project document wins on conflict (constitution, ADR = architecture decision record, repo conventions) → `project-foundation-documents.md`; domain terms inside names → `domain-language-and-glossaries.md`; which tests a change needs → `test-strategy.md`; Go's own style tools → `go/best-practices/code-style-and-naming.md`.

## Problem
Without an agreed authority and an agreed bar, review fails in one of three ways:
- **It stalls on taste.** Two people argue about brace placement or a name they merely prefer. Effective Go calls formatting "the most contentious but the least consequential" topic ✅[^effgo].
- **It lets the code rot.** Google's guide notes that codebases usually degrade through many small decreases in health, especially under time pressure ✅[^standard].
- **A new convention never lands.** Turning a new lint rule on is hard once a codebase has many violations: fixing them all first takes time, and new violations appear meanwhile ✅[^eslintsupp].

A reviewer agent has the same gap as a human reviewer: given no stated standard and no list of what the tools already decide, it cannot tell a blocking finding from a preference.

## Mental model
**Analogy:** a driving test. The traffic code is the style guide: the only law. Road cameras are the formatter and linter: they catch mechanical offences without debate. The examiner is the reviewer: they judge what no camera sees, such as whether the driving was safe and sensible. An examiner cannot fail you for using a lane they personally dislike when the code allows it; they can mention it.

**Artifact:** one change, sorted by who catches what.
```text
change: src/orders/csv-export.ts  (+118 −4)

prettier . --check         layout (quotes, wrapping)           machine fixes it; never a review comment
eslint . (rules = "error") const total_amount → naming pattern  CI fails until fixed
reviewer                   "Builds all 200,000 rows in memory;  blocking: design
                            stream them instead."
reviewer                   "Nit: buildRow → toCsvRow"           non-blocking: preference
```

## How it works

### 1. The approval standard: better, not perfect
- Review exists to keep the overall code health of the codebase improving over time ✅[^standard].
- The senior rule: favour approving once a CL (changelist, Google's word for one change under review, like a pull request) definitely improves overall code health, even if it is not perfect ✅[^standard]. A reviewer may still refuse a feature they do not want in the system, however well built ✅[^standard].
- Nothing justifies merging a change that definitely worsens code health, except an emergency ✅[^standard]. Small complexities matter because most systems become complex through many small changes ✅[^lookfor].
- A comment that is not important, or only educational, is prefixed "Nit:" so the author knows it is optional ✅[^standard].
- "I'll clean it up later" usually means never: Google's guide says to insist on the cleanup now, and to require it before submission when the change adds new complexity ✅[^pushback]. Problems the change only exposes go into a bug the author assigns to themselves, optionally with a TODO that cites it ✅[^pushback].
- Disagreements go: consensus using the guides, then a live talk whose result is recorded on the CL, then escalation to the team, a tech lead, a maintainer of the code or a manager; a CL must not sit idle because of a dispute ✅[^standard].

### 2. Who decides a convention, and the guide's authority
Google's principles for review, in order ✅[^standard]:
1. Technical facts and data overrule opinions and personal preference.
2. On style, the style guide is "the absolute authority". A pure style point the guide does not cover is personal preference; follow what the code already does, and if nothing exists, accept the author's choice.
3. Design is almost never pure style: weigh it on engineering principles, and if the author shows several options are equally valid, accept the author's.
4. If nothing else applies, the reviewer may ask for consistency with the current codebase, as long as that does not worsen code health.

When existing code contradicts the guide: a requirement in the guide wins; a recommendation is a judgement call biased toward the guide unless the local inconsistency would confuse readers; either way the author files a bug and a TODO for the old code ✅[^lookfor].

The guide is owned outside any single review:
- Google's public style guides are copies of internal ones; changes are made internally first, and outside pull requests are not accepted ✅[^sgreadme].
- The Go guide says its recommendations change only "with due discourse", and Go programmers are asked to follow it even where they disagree ✅[^goabout]. It separates a *canonical* guide (rules all code, old and new, should follow, held to a high bar and rarely changed) from *normative* decisions (agreed points that keep reviewers consistent and may change) ✅[^goabout].
- The C++ guide states its goals as the "why" behind every rule, so that readers can tell when a rule may be waived and what argument would change it ✅[^cppguide]. Its first goal: a rule must pull its weight, meaning its benefit justifies asking every engineer to remember it ✅[^cppguide]. Waivers for tricky constructs go through the project leads ✅[^cppguide].
- Where the guide is silent, the Go guide lets the author choose unless nearby code (file, package, sometimes team directory) has taken a consistent stance ✅[^goguide].

At project level, arc42 treats conventions (programming guidelines, naming conventions) as one category of constraint in section 2, because architects must know where they are free to decide and where they are not ✅[^arc42c].

### 3. What the formatter and linter take off the reviewer
- **Layout goes to a formatter.** Go lets "the machine take care of most formatting issues"; if gofmt's output looks wrong, rearrange the program or file a bug against gofmt rather than work around it ✅[^effgo]. Google's Go guide requires every Go file to match gofmt output and enforces it with a presubmit check ✅[^goguide]. As a gate: `gofmt -l` prints the names of files whose formatting differs ✅[^gofmt]; `prettier . --check` lists unformatted files and exits with code 1 ✅[^prettiercli].
- **Why one fixed style:** consistency lets tools format code automatically, and many "be consistent" rules come down to picking one option and not arguing again ✅[^cppguide]. Google's Python guide notes that many teams run the Black or Pyink formatter to avoid arguing over formatting, and tells authors to run pylint with the guide's own `pylintrc` ✅[^pyguide].
- **Formatter and linter split the work.** Prettier's docs divide linter rules into formatting rules, which a formatter makes unnecessary, and code-quality rules, which catch real bugs: "use Prettier for formatting and linters for catching bugs!" ✅[^prettier]. ESLint deprecated its core formatting rules in v8.53.0 and recommends a source formatter instead, citing rule clashes and the maintenance cost of endless style options ✅[^eslintfmt].
- **Naming: the pattern is lintable, the quality is not.** typescript-eslint's `naming-convention` rule enforces case styles, prefixes and similar patterns per kind of identifier ✅[^tsnaming]. It is now feature-frozen because naming rules "grow incomprehensibly complex" as obscure requests pile up ✅[^tsnaming]. Whether a name is good (long enough to say what the thing is, short enough to read) stays a review question ✅[^lookfor].

### 4. Review scope: what is left for the reviewer
Google's reviewers look at design, functionality, complexity, tests, naming, comments, style and documentation ✅[^reviewidx]. Design is the most important ✅[^lookfor]. The reviewer also:
- reviews every line they were asked to, and reads the whole file when the diff alone hides a problem (four new lines inside a method that now needs splitting) ✅[^lookfor];
- checks the code is not more complex than needed and does not build for future needs nobody has yet ✅[^lookfor];
- expects comments to explain *why*, not *what* ✅[^lookfor];
- says what was done well ✅[^lookfor].

With formatting and lint rules gated in CI, the reviewer's style work shrinks to what the written guide says and no tool checks.

### 5. Size, separation and speed
- **Size.** The right size is one self-contained change; around 100 lines is usually reasonable and 1,000 usually too large, and a reviewer may reject a change for size alone ✅[^smallcls]. A large change produced by an automatic refactoring tool the team fully trusts is acceptable: the reviewer mainly confirms they want it ✅[^smallcls].
- **Separation.** Refactorings go in their own change, apart from features and bug fixes; a small cleanup such as renaming a local variable may ride along ✅[^smallcls]. A major style change, such as reformatting a whole file, goes in its own change before the functional one ✅[^lookfor].
- **Speed.** Google optimises for the team's speed, not one developer's; one business day is the maximum time to respond to a review, and a reviewer in focused work finishes it first ✅[^speed]. A reviewer may approve with comments when they trust the author to address them, when the comments are optional, or when they are minor ✅[^speed].
- **Author side.** Google pairs the reviewer guide with a CL author's guide: writing CL descriptions, small CLs, handling reviewer comments ✅[^authorguide].

The loop, as one picture (three actors: author, CI gate, reviewer; a human owner on escalation):
```text
author ──push──▶ CI gate: formatter --check, linter at "error", tests
                   │ red ──▶ back to author (no reviewer time spent)
                   │ green
                   ▼
                 reviewer: design, behaviour, complexity, tests, names, comments
                   ├─ blocking finding ──▶ author fixes it in this change
                   ├─ "Nit:" ───────────▶ author may ignore
                   ├─ exposed old problem ▶ bug/tracker item + TODO
                   ├─ deadlock ─────────▶ escalate to human owner
                   └─ improves health ──▶ approve ──▶ merge
```

### 6. Where conventions live
Each tier holds what its enforcement point can carry; the tiers are this doc's synthesis of the sources cited in the rows.

| Tier | Holds | Example file | Basis |
|---|---|---|---|
| Formatter config | Layout only | `.prettierrc.json`; for Go, gofmt's own output | The machine decides layout ✅[^effgo] |
| Lint config | Mechanical rules, naming patterns, severity per rule | `eslint.config.mjs`, `pylintrc` | Linters catch bugs and patterns ✅[^prettier] ✅[^pyguide] |
| Written guide or per-area coding notes | Rules no tool checks, each with its reason | style guide, area conventions file | Rationale tells when a rule may be waived ✅[^cppguide] |
| Architecture doc, constraints section | Project-wide conventions every designer must follow | arc42 section 2 table | Conventions are constraints ✅[^arc42c] |
| Glossary | Domain terms names must use | per bounded context | → `domain-language-and-glossaries.md` |

Google's Go material shows the written tier can itself be layered by audience: a canonical guide for everyone, decisions for readability mentors, best practices for anyone interested ✅[^goabout].

### 7. Rolling out a convention change
- **New code first, old code over time.** The Go guide says guidance changes are "no reason to cause extra churn" in existing code: write new code the new way and fix nearby issues over time; the guide is not meant to justify large-scale changes ✅[^goabout].
- **But never spread a deviation.** If a change would worsen a deviation, expose it in more APIs (application programming interfaces), copy it into more files or add a bug, local consistency no longer excuses it; the author cleans up in the same change, refactors first, or finds another way ✅[^goguide].
- **Old style is not sacred.** Consistency is not a reason to keep writing in an old style without weighing the new one, since codebases converge on newer styles ✅[^cppguide] ✅[^pyguide].
- **Lint mechanics.** ESLint added bulk suppressions in v9.24.0 ✅[^eslint924]. Enable the rule as `"error"`, run `eslint --fix --suppress-all` (or `--suppress-rule <name>`), and commit the generated `eslint-suppressions.json`; new violations fail, recorded ones do not ✅[^eslintsupp]. When a recorded violation is fixed, ESLint exits non-zero about the unused suppression until `--prune-suppressions` is run, so the file can only shrink ✅[^eslintsupp]. Only rules set to `"error"` are suppressed, not `"warn"` ✅[^eslintsupp].
- **Mass fixes travel alone.** An auto-fix or reformat of old code is its own change, reviewed as a trusted-tool change, never mixed with feature work ✅[^smallcls] ✅[^lookfor].

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis for a build with architect, orchestrator, test-author, implementer, reviewer and qa roles plus a human owner; each row rests on the sourced subsection named in its first cell.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| Code layout (§3) | Human owner picks the formatter; architect records it | Implementer and test-author run it before pushing | Repo conventions: formatter config | `prettier . --check` or `gofmt -l` in the CI gate | Nothing: the reviewer never comments on layout |
| Mechanical rules and naming patterns (§3, §6) | Architect proposes, human owner approves | Implementer, test-author | Repo conventions: lint config, rules at `"error"` | Linter exit code in CI; script on the diff counts new disable comments | Whether each new disable comment is justified |
| Judgement conventions with their reasons (§2, §6) | Human owner; architect drafts | Implementer writes to them; reviewer cites them | Per-area coding notes or written style guide | None beyond keyword greps | Name quality, comments that explain why, local consistency |
| Project-wide conventions as constraints (§2) | Architect with the human owner | Every role | Architecture doc constraints section; constitution if never negotiable | None in general | Whether a change breaks one |
| Approval standard and Nit marking (§1) | Human owner | Reviewer | Constitution (the bar); reviewer instructions | Gate: review starts only after CI is green | "Definitely improves code health"; blocking vs Nit |
| Review scope (§4) | Human owner | Reviewer; qa later checks user needs, not code | Reviewer instructions or checklist | Script on the diff: source changed without a test file changed | Design, behaviour, complexity, test quality |
| Change size and separation (§5) | Orchestrator, when it slices work cards | Implementer | Orchestrator card rules | Script on the diff: line and file counts against a threshold; flag reformat mixed with logic | Whether the change is self-contained |
| Disputes and cleanup-later (§1) | Human owner | Orchestrator escalates; reviewer files the follow-up item | Constitution (escalation path) | Timer on cards stuck in review; tracker item exists for each TODO | The decision itself |
| Convention rollout (§7) | Architect with the human owner; an ADR if the reason matters later | Implementer, in dedicated cards | Lint config plus suppressions file | Suppressions count never grows versus main; ESLint fails on unpruned suppressions | No deviation spread in touched code |

## Worked example
One feature, "export orders as CSV", in a TypeScript service. Repo conventions: Prettier config, ESLint flat config with `@typescript-eslint/naming-convention` at `"error"`, and a per-area note for `src/orders/` saying "money is integer minor units, named `…Cents` (floats round wrongly)".

1. **Orchestrator slices** the feature into three cards: (a) reformat `src/orders/legacy-report.ts` only, 310 lines, no logic; (b) CSV serializer with tests, about 120 lines; (c) endpoint wiring, about 60 lines.
2. **Implementer, card b, push 1:** CI fails twice: `prettier . --check` lists `csv-export.ts`, and ESLint flags `const total_amount`. The implementer runs `prettier --write`, renames to `totalAmountCents`, and pushes; CI is green. No reviewer time spent yet.
3. **Reviewer, round 1**, reads the diff and the whole serializer file:
   - Blocking (design): the serializer builds one string for all 200,000 orders; stream rows instead.
   - Blocking (written convention): `amount: 12.5` is a float; the area note requires cents.
   - `Nit: buildRow → toCsvRow`.
   - Nothing on quote style or wrapping: the formatter owns it.
4. **Implementer pushes back:** "stream it in a follow-up". The reviewer insists, since later cleanups rarely happen. The reviewer also notices `legacy-report.ts` uses floats for money; that is outside this card, so a tracker item is filed and the code gets `// TODO(tracker-118): migrate to cents`.
5. **Round 2:** streaming and cents are fixed; the nit is ignored. The change definitely improves code health, so the reviewer approves.
6. **Meanwhile, a convention change:** the human owner approves turning on `@typescript-eslint/no-floating-promises`. The architect records it in the lint config at `"error"`; a dedicated card runs `eslint --fix --suppress-rule @typescript-eslint/no-floating-promises`, which leaves 37 existing violations in `eslint-suppressions.json`, committed alone.
7. **Card c** adds `sendAuditEvent(order)` without `await`: a new violation, so CI fails and the implementer adds `await`. Two weeks later a cleanup card fixes 5 old violations; ESLint fails on unused suppressions until `--prune-suppressions` runs, and the count drops from 37 to 32.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Reviewer wants a style the guide does not state | Comment as "Nit:"; never blocks | Pure style outside the guide is personal preference ✅[^lookfor] |
| Old code in the file contradicts the guide | New code follows a guide requirement; a guide recommendation is a judgement call; file a bug + TODO | Guide is the authority, local confusion is weighed ✅[^lookfor] |
| Following local style would copy a deviation into more files | Clean up first or in the same change | Local consistency stops excusing a spreading deviation ✅[^goguide] |
| Author argues a design choice is "just style" | Weigh it on design principles; if equally valid, author wins | Design is almost never pure style ✅[^standard] |
| Formatter output looks wrong | Restructure the code or file a bug against the formatter; do not hand-format | Effective Go says not to work around it ✅[^effgo] |
| 2,000-line diff from a trusted codemod | Acceptable; reviewer confirms intent | Trusted automatic refactors may be large ✅[^smallcls] |
| New rule set to `"warn"` with bulk suppressions | Existing warnings are not suppressed | Only `"error"` rules are suppressed ✅[^eslintsupp] |
| Naming rule needs an option the lint rule lacks | Keep it in the written guide; review enforces it | `naming-convention` is feature-frozen ✅[^tsnaming] |
| Author and reviewer deadlock | Record the discussion, escalate to the owner | A CL must not sit idle over a dispute ✅[^standard] |
| Well-built feature nobody wants | Reviewer may refuse it | The standard allows denying unwanted features ✅[^standard] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Opinionated formatter with few options | No layout debate; one CI check | When output looks wrong, the code is restructured or a bug filed; no local override ✅[^effgo] |
| Formatting rules inside the linter | One tool | Rule clashes and option sprawl; ESLint itself dropped them ✅[^eslintfmt] |
| Approve at "improves health" | Steady progress; authors keep sending improvements | Imperfections merge, tracked as nits or bugs ✅[^standard] |
| Block until perfect | Fewer known flaws | Slow reviews discourage cleanups and refactorings ✅[^speed] |
| Fix all old violations before enabling a rule | Clean baseline at once | One huge change; new violations appear meanwhile ✅[^eslintsupp] |
| Suppress old violations, enforce on new code | Rule live today; burn-down at own pace | Suppressions file to maintain ✅[^eslintsupp] |
| Lint-only conventions, no written reasons | Fully automatic | No basis to waive or change a rule ✅[^cppguide] |

## Takeaways
- Approve when the change definitely improves code health; mark everything optional as "Nit:". [rule-candidate]
- The written style guide is the only style authority; a reviewer's unwritten preference never blocks. [rule-candidate]
- Put layout in a formatter and mechanical rules (including naming patterns) in a linter at `"error"`, both as CI gates that run before review starts. [rule-candidate]
- Give every written convention its reason, so a waiver or change can be argued on it.
- Keep reformatting, mass auto-fixes and refactorings in changes of their own. [rule-candidate]
- Roll out a new rule on new code at once; record old violations, let the record only shrink, and never let a change spread a deviation. [rule-candidate]
- Insist on cleanup in the change that causes it; what the change only exposes becomes a tracked item. [rule-candidate]

## Verification status
- Verified: 84 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- [The Standard of Code Review](https://google.github.io/eng-practices/review/reviewer/standard.html) — Google Engineering Practices, living. Rank 1. Backs: Summary, Problem, How it works §1–§2, Edge cases, Trade-offs. [^standard]
- [What to look for in a code review](https://google.github.io/eng-practices/review/reviewer/looking-for.html) — Google Engineering Practices, living. Rank 1. Backs: How it works §1–§5, §7, Edge cases. [^lookfor]
- [Code Review Developer Guide](https://google.github.io/eng-practices/review/) — Google Engineering Practices, living. Rank 1. Backs: How it works §4. [^reviewidx]
- [Speed of Code Reviews](https://google.github.io/eng-practices/review/reviewer/speed.html) — Google Engineering Practices, living. Rank 1. Backs: How it works §5, Trade-offs. [^speed]
- [Handling pushback in code reviews](https://google.github.io/eng-practices/review/reviewer/pushback.html) — Google Engineering Practices, living. Rank 1. Backs: How it works §1. [^pushback]
- [Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html) — Google Engineering Practices, living. Rank 1. Backs: How it works §5, §7, Edge cases. [^smallcls]
- [The CL author's guide to getting through code review](https://google.github.io/eng-practices/review/developer/) — Google Engineering Practices, living. Rank 1. Backs: How it works §5. [^authorguide]
- [Google Style Guides](https://google.github.io/styleguide/) — Google, living. Rank 1. Backs: How it works §2. [^sgreadme]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: How it works §2, §3, §6, §7, Trade-offs. [^cppguide]
- [Go Style: Overview](https://google.github.io/styleguide/go/) — Google, living. Rank 1. Backs: Summary, How it works §2, §6, §7. [^goabout]
- [Go Style Guide](https://google.github.io/styleguide/go/guide) — Google, living. Rank 1. Backs: Summary, How it works §2, §3, §7, Edge cases. [^goguide]
- [Google Python Style Guide](https://google.github.io/styleguide/pyguide.html) — Google, living. Rank 1. Backs: How it works §3, §6, §7. [^pyguide]
- [Effective Go: Formatting](https://go.dev/doc/effective_go#formatting) — The Go Authors, living. Rank 1. Backs: Summary, Problem, How it works §3, §6, Edge cases, Trade-offs. [^effgo]
- [gofmt command](https://pkg.go.dev/cmd/gofmt) — The Go Authors, living. Rank 1. Backs: How it works §3. [^gofmt]
- [Prettier vs. Linters](https://prettier.io/docs/comparison) — Prettier, living. Rank 1. Backs: Summary, How it works §3, §6. [^prettier]
- [Prettier CLI](https://prettier.io/docs/cli) — Prettier, living. Rank 1. Backs: How it works §3. [^prettiercli]
- [Deprecation of formatting rules](https://eslint.org/blog/2023/10/deprecating-formatting-rules/) — ESLint team, 2023. Rank 1. Backs: How it works §3, Trade-offs. [^eslintfmt]
- [Bulk Suppressions](https://eslint.org/docs/latest/use/suppressions) — ESLint, living. Rank 1. Backs: Problem, How it works §7, Edge cases, Trade-offs. [^eslintsupp]
- [ESLint v9.24.0 released](https://eslint.org/blog/2025/04/eslint-v9.24.0-released/) — ESLint team, 2025. Rank 1. Backs: How it works §7. [^eslint924]
- [naming-convention](https://typescript-eslint.io/rules/naming-convention/) — typescript-eslint, living. Rank 1. Backs: How it works §3, Edge cases. [^tsnaming]
- [arc42 section 2: Architecture Constraints](https://docs.arc42.org/section-2/) — arc42 (Hruschka, Starke), living. Rank 1. Backs: How it works §2, §6. [^arc42c]

## Related
- `software-engineering/project-foundation-documents.md` — which document wins on conflict, and how to sort a rule into constitution, ADR or repo convention.
- `software-engineering/domain-language-and-glossaries.md` — domain terms in names, and checking forbidden terms in a diff.
- `software-engineering/test-strategy.md` — what tests a reviewed change should carry.
- `software-engineering/delivery-release-and-configuration.md` — the CI gate these checks run in.
- `go/best-practices/code-style-and-naming.md` — Go style practices gofmt does not settle, and the tools that check them.
- `go/tooling/static-analysis-and-linters.md` — how Go linters and analyzers work.
- `deno/toolchain/formatting-linting-and-docs.md` — a formatter and linter built into one runtime.
