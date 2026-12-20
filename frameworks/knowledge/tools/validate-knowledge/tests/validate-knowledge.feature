# Requirements for frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs, as executable scenarios (specs/001).
# Each scenario title starts with the rule code it covers. The rules themselves are defined in
# frameworks/knowledge/schemas/ (knowledge-doc, deep-dive, topic-index, _system).
# Every printed code is a rule id in those schemas (specs/002), and a test checks it.
#
# Change policy (constitution principle IV):
# - A rule changes: change its scenario in the same commit as the validator.
# - A rule is added: add scenarios; every existing scenario keeps passing unchanged.
# - The output text of a check is part of the requirement: scenarios compare it exactly.
#
# These scenarios were first written as characterization tests: they pin what the validator did on
# 2026-10-29. Behavior that looked questionable is listed in specs/001-knowledge-validator-tests/research.md
# and was fixed by specs/002-knowledge-validator-findings.

Feature: Knowledge validator
  The validator checks the v1 docs in a knowledge tree against the knowledge framework schemas.
  It exits 1 when a check fails and 0 otherwise; warnings never fail the run.
  Paths in the output are relative to the knowledge root.

  Background:
    Given the base fixture tree of "validate-knowledge"

  # ---- baseline --------------------------------------------------------------------------------

  Scenario: The base fixture tree passes with no warnings
    When the tool runs
    Then it passes with no warnings

  # ---- knowledge-doc: sections and front matter ------------------------------------------------

  Scenario: KD-1 an unknown section fails and names the expected order
    Given in "knowledge/demo/concept.md", `## Edge cases` becomes `## Corner cases`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-1  demo/concept.md: unexpected or out-of-order section "## Corner cases" (expected order: Summary → Problem → Mental model → How it works → Worked example → Edge cases → Trade-offs? → Case studies? → Takeaways → Used by? → Verification status → References → Related)
      """

  Scenario: KD-1 a missing required section fails
    Given in "knowledge/demo/concept.md", `## Related\n- _None yet._` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-1  demo/concept.md: missing section(s) "## Related"
      """

  Scenario: KB-10 a front-matter key the schema does not define fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]` becomes `tags: [fixture]\nowner: me`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-10  demo/concept.md: front-matter key "owner" is not defined by knowledge-doc/v1 (allowed: schema, type, topic, status, applies-to, last-verified, last-updated, tags, derived-from, ranked-sources)
      """

  Scenario: KB-9 a missing required front-matter key fails
    Given in "knowledge/demo/concept.md", `applies-to: ["any"]\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-9  demo/concept.md: front-matter "applies-to" missing
      """

  Scenario: KB-9 an unknown status fails, and the index row no longer matches
    Given in "knowledge/demo/concept.md", `status: verified` becomes `status: done`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        KB-9  demo/concept.md: status "done" not one of draft|verified|stale
        TI-5  demo/index.md: concept.md Status "verified" ≠ "done"
      """

  Scenario: KB-9 applies-to that is not a list fails
    Given in "knowledge/demo/concept.md", `applies-to: ["any"]` becomes `applies-to: any`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-9  demo/concept.md: applies-to must be a list
      """

  Scenario: KB-9 a last-updated date not in YYYY-MM-DD form fails
    Given in "knowledge/demo/concept.md", `last-updated: 2026-10-01` becomes `last-updated: 1 Oct 2026`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-9  demo/concept.md: last-updated must be YYYY-MM-DD
      """

  Scenario: KB-9 a topic that differs from the doc's folder fails
    Given in "knowledge/demo/concept.md", `topic: demo` becomes `topic: other`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-9  demo/concept.md: topic "other" ≠ folder "demo"
      """

  Scenario: KB-9 an unknown doc type fails and skips the doc's other checks
    Given in "knowledge/demo/concept.md", `type: concept` becomes `type: essay`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        KB-9  demo/concept.md: type "essay" not one of concept|how-to|reference|case-study
        TI-5  demo/index.md: concept.md Type "concept" ≠ "essay"
      """

  Scenario: KD-2 a verified doc without last-verified fails
    Given in "knowledge/demo/concept.md", `last-verified: 2026-10-01\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-2  demo/concept.md: status verified needs last-verified (YYYY-MM-DD)
      """

  Scenario: KD-2 a verified doc with an unverified claim fails, and KD-9 warns about the count
    Given in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nNone. ⚠️ unverified`
    When the tool runs
    Then it exits with 1 and prints:
      """
        warn  KD-9  demo/concept.md: Verification status says 1 ✅ / 0 ⚠️ but body has 1 / 1
      FAIL (1)
        KD-2  demo/concept.md: status verified but contains "⚠️ unverified" claims
      """

  Scenario: KD-6 a concept doc over 400 lines warns
    Given 400 lines are appended to "knowledge/demo/concept.md"
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KD-6  demo/concept.md: 450 lines (> ~400); split or move to a deep dive
      PASS (1 warning(s))
      """

  # ---- Summary head, title and tail sections (knowledge docs and deep dives) --------------------

  Scenario: KB-11 a Summary without TL;DR fails
    Given in "knowledge/demo/concept.md", `**TL;DR:**` becomes `**Summary:**`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-11  demo/concept.md: Summary lacks **TL;DR:**
      """

  Scenario: KB-11 a Summary without Use this when fails
    Given in "knowledge/demo/concept.md", `**Use this when:**` becomes `**When:**`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-11  demo/concept.md: Summary lacks **Use this when:**
      """

  Scenario: KB-11 a doc without a "# Title" line fails
    Given in "knowledge/demo/concept.md", `# Demo concept` becomes `Demo concept`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-11  demo/concept.md: no "# Title"
      """

  Scenario: KB-12 a References section with no entries fails
    Given in "knowledge/demo/deep-dive.md", `## References\n- ` becomes `## References\nSee `
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-12  demo/deep-dive.md: References has no entries
      """

  Scenario: KB-12 a Related section with no entries fails
    Given in "knowledge/demo/deep-dive.md", `## Related\n- ` becomes `## Related\nSee `
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-12  demo/deep-dive.md: Related is empty (use "- _None yet._")
      """

  Scenario: KB-12 a footnote with no References entry fails
    Given in "knowledge/demo/concept.md", `✅ [^1]` becomes `✅ [^2]`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-12  demo/concept.md: footnote [^2] is used but no References entry carries it
      """

  # ---- VS: the Verification status line -------------------------------------------------------

  Scenario: KD-9 a missing Verification status line fails
    Given in "knowledge/demo/concept.md", `- Verified: 1 claim (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-10-01` becomes `- Checked.`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-9  demo/concept.md: Verification status line missing ("- Verified: n claims (✅) · Unverified: n claims (⚠️) · Last verified: date")
      """

  Scenario: KD-9 a count that differs from the ✅ marks in the body warns
    Given in "knowledge/demo/concept.md", `Verified: 1 claim (✅)` becomes `Verified: 2 claims (✅)`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KD-9  demo/concept.md: Verification status says 2 ✅ / 0 ⚠️ but body has 1 / 0
      PASS (1 warning(s))
      """

  Scenario: KD-9 ✅ marks inside a fenced code block are not counted as claims
    Given in "knowledge/demo/concept.md", `## Worked example\n` becomes `## Worked example\n```text\nok ✅\n```\n`
    When the tool runs
    Then it passes with no warnings

  Scenario: KD-2 an unverified marker inside a fenced code block is not a claim
    Given in "knowledge/demo/concept.md", `## Worked example\n` becomes `## Worked example\n```text\nstill ⚠️ unverified\n```\n`
    When the tool runs
    Then it passes with no warnings

  Scenario: KD-9 ✅ marks inside a fenced code block indented in a list item are not counted as claims
    Given in "knowledge/demo/concept.md", `## Worked example\n` becomes `## Worked example\n1. Run it.\n   ```text\n   ok ✅\n   ```\n`
    When the tool runs
    Then it passes with no warnings

  Scenario: KD-2 an unverified marker inside a fenced code block indented in a list item is not a claim
    Given in "knowledge/demo/concept.md", `## Worked example\n` becomes `## Worked example\n1. Run it.\n   ```text\n   still ⚠️ unverified\n   ```\n`
    When the tool runs
    Then it passes with no warnings

  Scenario: KB-3 a URL inside a fenced code block indented in a list item is not probed
    Given in "knowledge/demo/concept.md", `## Worked example\n` becomes `## Worked example\n1. Run it.\n   ```text\n   $ curl http://127.0.0.1:9/closed\n   ```\n`
    When the tool runs with "--urls"
    Then it passes with no warnings

  Scenario: KB-3 a URL inside inline code is not probed
    Given in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nA request such as `GET http://127.0.0.1:9/closed` returns the item.`
    When the tool runs with "--urls"
    Then it passes with no warnings

  Scenario: KD-9 a status line in another wording fails
    Given in "knowledge/demo/concept.md", `- Verified: 1 claim (✅)` becomes `- Verified: 1 claim ✅`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-9  demo/concept.md: Verification status line must read exactly "- Verified: n claims (✅) · Unverified: n claims (⚠️) · Last verified: YYYY-MM-DD"
      """

  Scenario: KD-9 a wrong singular or plural fails
    Given in "knowledge/demo/concept.md", `Verified: 1 claim (✅)` becomes `Verified: 1 claims (✅)`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-9  demo/concept.md: write "1 claim" and "0 claims"
      """

  Scenario: KD-9 a date that differs from last-verified fails
    Given in "knowledge/demo/concept.md", `Last verified: 2026-10-01` becomes `Last verified: 2026-10-02`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-9  demo/concept.md: Verification status says last verified 2026-10-02, front-matter says 2026-10-01
      """

  # ---- KD-7, DD-1, DD-3, DD-4: deep dives and the docs synthesized from them -------------------

  Scenario: KD-7 derived-from a doc that does not exist fails
    Given in "knowledge/demo/concept.md", `derived-from: [demo/deep-dive.md]` becomes `derived-from: [demo/gone.md]`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        KD-7  demo/concept.md: derived-from demo/gone.md does not exist
        DD-3  demo/deep-dive.md: demo/concept.md has no derived-from pointing back here
      """

  Scenario: KD-7 derived-from a deep dive that does not list the doc fails
    Given in "knowledge/demo/deep-dive.md", `synthesized-into:\n  - path: demo/concept.md\n    on: 2026-10-01` becomes `synthesized-into: []`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KD-7  demo/concept.md: derived-from demo/deep-dive.md, but its synthesized-into does not list this doc
      """

  Scenario: DD-1 a deep dive without synthesized-into fails
    Given in "knowledge/demo/deep-dive.md", `synthesized-into:\n  - path: demo/concept.md\n    on: 2026-10-01\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        KD-7  demo/concept.md: derived-from demo/deep-dive.md, but its synthesized-into does not list this doc
        DD-1  demo/deep-dive.md: front-matter "synthesized-into" missing (use [] until synthesized)
      """

  Scenario: DD-1 a deep dive that does not start with Summary fails
    Given in "knowledge/demo/deep-dive.md", `## Summary` becomes `## Overview`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        DD-1  demo/deep-dive.md: first section must be "## Summary"
      """

  Scenario: DD-1 a deep dive that does not end with References and Related fails
    Given in "knowledge/demo/deep-dive.md", `## Related` becomes `## See also`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        DD-1  demo/deep-dive.md: last sections must be "## References", "## Related"
      """

  Scenario: DD-1 a deep dive Summary without Depth fails
    Given in "knowledge/demo/deep-dive.md", `**Depth:** fixture only.\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        DD-1  demo/deep-dive.md: Summary lacks **Depth:**
      """

  Scenario: KB-9 a verified deep dive without last-verified fails
    Given in "knowledge/demo/deep-dive.md", `last-verified: 2026-10-01\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-9  demo/deep-dive.md: status verified needs last-verified (YYYY-MM-DD)
      """

  Scenario: DD-3 synthesized into a doc that does not exist fails
    Given in "knowledge/demo/deep-dive.md", `path: demo/concept.md` becomes `path: demo/gone.md`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        KD-7  demo/concept.md: derived-from demo/deep-dive.md, but its synthesized-into does not list this doc
        DD-3  demo/deep-dive.md: synthesized-into demo/gone.md does not exist
      """

  Scenario: DD-3 synthesized into a doc with no derived-from back fails
    Given in "knowledge/demo/concept.md", `derived-from: [demo/deep-dive.md]\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        DD-3  demo/deep-dive.md: demo/concept.md has no derived-from pointing back here
      """

  Scenario: DD-4 a deep dive updated after its synthesis warns
    Given in "knowledge/demo/deep-dive.md", `last-updated: 2026-10-01` becomes `last-updated: 2026-10-05`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  DD-4  demo/deep-dive.md: updated 2026-10-05 after synthesis into demo/concept.md (2026-10-01); re-synthesize
      PASS (1 warning(s))
      """

  # ---- IDX: topic indexes ---------------------------------------------------------------------

  Scenario: TI-1 a topic index not named index.md fails
    Given the file "knowledge/demo/other.md" contains:
      """
      ---
      schema: topic-index/v1
      kind: topic
      topic: demo
      last-updated: 2026-10-01
      ---

      # Other
      """
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-1  demo/other.md: topic-index/v1 must be named index.md
      """

  Scenario: TI-1 an unknown kind fails
    Given in "knowledge/demo/index.md", `kind: topic` becomes `kind: chapter`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-1  demo/index.md: kind "chapter" not root|topic|subtopic
      """

  Scenario: TI-1 a kind that does not match the index's location fails
    Given in "knowledge/demo/index.md", `kind: topic` becomes `kind: root`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        TI-1  demo/index.md: kind root does not match location
        TI-3  demo/index.md: root index needs "## Topics"
      """

  Scenario: TI-1 a topic that differs from the index's folder fails
    Given in "knowledge/demo/index.md", `topic: demo` becomes `topic: misc`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-1  demo/index.md: topic "misc" ≠ folder path "demo"
      """

  Scenario: TI-1 an index without last-updated fails
    Given in "knowledge/demo/index.md", `last-updated: 2026-10-01\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-1  demo/index.md: last-updated missing
      """

  Scenario: TI-2 an index that does not end with References and Related fails
    Given in "knowledge/demo/index.md", `## Related` becomes `## See also`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-2  demo/index.md: must end with "## References", "## Related"
      """

  Scenario: TI-3 a root index without Topics fails, and its folders are then unlisted
    Given in "knowledge/index.md", `## Topics` becomes `## Areas`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        TI-3  index.md: root index needs "## Topics"
        TI-3  index.md: topic folder "demo" not listed in Topics
      """

  Scenario: TI-3 a topic folder missing from the root Topics table fails
    Given in "knowledge/index.md", `| [demo/](demo/index.md) | One doc of each kind | 2 |\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-3  index.md: topic folder "demo" not listed in Topics
      """

  Scenario: TI-3 a root Topics row for a folder that does not exist fails
    Given in "knowledge/index.md", `| [demo/](demo/index.md) | One doc of each kind | 2 |` becomes `| [demo/](demo/index.md) | One doc of each kind | 2 |\n| [gone/](gone/index.md) | Missing | 0 |`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-3  index.md: Topics lists "gone", which does not exist
      """

  Scenario: TI-4 a topic index without Docs fails, and its docs are then unlisted
    Given in "knowledge/demo/index.md", `## Docs` becomes `## Pages`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (3)
        TI-4  demo/index.md: "## Docs" missing
        TI-4  demo/index.md: v1 doc concept.md has no Docs row
        TI-4  demo/index.md: v1 doc deep-dive.md has no Docs row
      """

  Scenario: TI-4 a Docs row for a file that does not exist fails
    Given in "knowledge/demo/index.md", `| [deep-dive.md](deep-dive.md) | deep-dive | A valid deep dive. | verified |` becomes `| [deep-dive.md](deep-dive.md) | deep-dive | A valid deep dive. | verified |\n| [gone.md](gone.md) | concept | Missing. | draft |`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-4  demo/index.md: Docs lists gone.md, which does not exist
      """

  Scenario: TI-4 a doc listed twice in Docs fails
    Given in "knowledge/demo/index.md", `| [concept.md](concept.md) | concept | A valid concept doc. | verified |` becomes `| [concept.md](concept.md) | concept | A valid concept doc. | verified |\n| [concept.md](concept.md) | concept | Again. | verified |`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-4  demo/index.md: concept.md listed twice
      """

  Scenario: TI-5 a legacy doc whose Docs Type is not "legacy" fails
    Given the file "knowledge/demo/old.md" contains:
      """
      # Old notes

      Written before the knowledge framework; no schema.
      """
    And in "knowledge/demo/index.md", `| [concept.md](concept.md)` becomes `| [old.md](old.md) | concept | Old notes. | — |\n| [concept.md](concept.md)`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-5  demo/index.md: old.md is a legacy doc; Type must be "legacy"
      """

  Scenario: TI-5 a Docs Type that differs from the doc's type fails
    Given in "knowledge/demo/index.md", `| [concept.md](concept.md) | concept |` becomes `| [concept.md](concept.md) | how-to |`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-5  demo/index.md: concept.md Type "how-to" ≠ "concept"
      """

  Scenario: TI-5 a Docs Status that differs from the doc's status fails
    Given in "knowledge/demo/index.md", `| A valid concept doc. | verified |` becomes `| A valid concept doc. | draft |`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-5  demo/index.md: concept.md Status "draft" ≠ "verified"
      """

  Scenario: TI-4 a v1 doc with no Docs row fails
    Given in "knowledge/demo/index.md", `| [deep-dive.md](deep-dive.md) | deep-dive | A valid deep dive. | verified |\n` becomes ``
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-4  demo/index.md: v1 doc deep-dive.md has no Docs row
      """

  Scenario: TI-6 a subfolder missing from Subtopics fails
    Given the folder "knowledge/demo/extra" exists
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-6  demo/index.md: subfolder "extra" not listed in Subtopics
      """

  Scenario: TI-6 a subtopic with its own subfolder fails with one line only
    Given the file "knowledge/demo/sub/index.md" contains:
      """
      ---
      schema: topic-index/v1
      kind: subtopic
      topic: demo/sub
      last-updated: 2026-10-01
      ---

      # Sub

      ## Docs
      | Doc | Type | Summary | Status |
      |---|---|---|---|

      ## References
      - _None._

      ## Related
      - _None yet._
      """
    And the folder "knowledge/demo/sub/deeper" exists
    And in "knowledge/demo/index.md", `## References` becomes `## Subtopics\n| Subtopic | Summary |\n|---|---|\n| [sub/](sub/index.md) | Nested. |\n\n## References`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-6  demo/sub/index.md: subfolders nest at most one level deep
      """

  Scenario: TI-7 a folder holding v1 docs without a topic index fails
    Given the file "knowledge/demo/index.md" is removed
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        TI-7  demo/index.md (topic-index/v1) is required: folder holds or contains v1 docs
      """

  # ---- KB: knowledge-base hygiene ---------------------------------------------------------------

  Scenario: KB-7 a paragraph that opens with a bare Yes warns
    Given in "knowledge/demo/concept.md", `Scenarios need a known good doc.` becomes `**Yes.** Scenarios need a known good doc.`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KB-7  demo/concept.md: "**Yes." — paragraph opens with a bare "Yes"/"No" answer; state the question it answers
      PASS (1 warning(s))
      """

  Scenario: KB-7 a reference to the conversation warns
    Given in "knowledge/demo/concept.md", `Scenarios need a known good doc.` becomes `As we discussed, scenarios need a known good doc.`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KB-7  demo/concept.md: "As we discussed" — refers to a conversation the reader cannot see
      PASS (1 warning(s))
      """

  Scenario: KB-8 a long paragraph repeated in one doc warns
    Given in "knowledge/demo/deep-dive.md", `Free-form text.` becomes `Free-form text.\n\nA paragraph long enough for the repeated-paragraph check, which ignores anything shorter than one hundred and twenty characters.\n\nA paragraph long enough for the repeated-paragraph check, which ignores anything shorter than one hundred and twenty characters.`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KB-8  demo/deep-dive.md: paragraph repeated: "A paragraph long enough for the repeated-paragraph check, which ignore…"
      PASS (1 warning(s))
      """

  Scenario: KB-8 a paragraph directly under its heading is compared too
    Given in "knowledge/demo/deep-dive.md", `Free-form text.` becomes `A paragraph long enough for the repeated-paragraph check, which ignores anything shorter than one hundred and twenty characters.\n\nA paragraph long enough for the repeated-paragraph check, which ignores anything shorter than one hundred and twenty characters.`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KB-8  demo/deep-dive.md: paragraph repeated: "A paragraph long enough for the repeated-paragraph check, which ignore…"
      PASS (1 warning(s))
      """

  Scenario: KB-8 the same fenced block of 5 or more lines in two docs warns
    Given in "knowledge/demo/concept.md", `Change one line, run the validator, read the one new line it prints.` becomes `Change one line.\n\n```\none\ntwo\nthree\nfour\nfive\n```\n`
    And in "knowledge/demo/deep-dive.md", `Free-form text.` becomes `Free-form text.\n\n```\none\ntwo\nthree\nfour\nfive\n```\n`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KB-8  identical 5-line block in demo/concept.md, demo/deep-dive.md; keep one copy and link to it
      PASS (1 warning(s))
      """

  Scenario: KB-3 a URL that answers 404 fails with --urls
    Given a local web server that answers "/<code>" with that status code
    And in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nSee {server}/200 and {server}/404 for details.`
    When the tool runs with "--urls"
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-3  demo/concept.md: {server}/404 → HTTP 404
      """

  Scenario: KB-3 a URL that answers 403 only warns
    Given a local web server that answers "/<code>" with that status code
    And in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nSee {server}/403 for details.`
    When the tool runs with "--urls"
    Then it exits with 0 and prints:
      """
        warn  KB-3  demo/concept.md: {server}/403 → HTTP 403
      PASS (1 warning(s))
      """

  Scenario: KB-3 a URL that answers 429 only warns
    Given a local web server that answers "/<code>" with that status code
    And in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nSee {server}/429 for details.`
    When the tool runs with "--urls"
    Then it exits with 0 and prints:
      """
        warn  KB-3  demo/concept.md: {server}/429 → HTTP 429
      PASS (1 warning(s))
      """

  Scenario: KB-3 a URL that cannot be reached only warns
    Given in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nSee http://127.0.0.1:9/closed for details.`
    When the tool runs with "--urls"
    Then it exits with 0 and prints:
      """
        warn  KB-3  demo/concept.md: http://127.0.0.1:9/closed → TypeError: fetch failed
      PASS (1 warning(s))
      """

  Scenario: KB-3 URLs are not probed without --urls
    Given in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nSee http://127.0.0.1:9/closed for details.`
    When the tool runs
    Then it passes with no warnings

  # ---- --urls --changed: only the docs that differ from the reference branch ---------------------
  # The third scenario was written before the fix (QB-3, tests first): until 2026-12-21 a doc that git did not
  # track yet was left out, because its path was read relative to the knowledge folder and joined to the repo root.

  Scenario: KB-3 with --changed a URL in a tracked doc that was edited is probed
    Given a local web server that answers "/<code>" with that status code
    And "." is a git repository with everything committed
    And in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nSee {server}/404 for details.`
    When the tool runs with "--urls --changed --no-cache"
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-3  demo/concept.md: {server}/404 → HTTP 404
      """

  Scenario: KB-3 with --changed a URL in a doc that did not change is not probed
    Given a local web server that answers "/<code>" with that status code
    And in "knowledge/demo/concept.md", `## Edge cases\nNone.` becomes `## Edge cases\nSee {server}/404 for details.`
    And "." is a git repository with everything committed
    When the tool runs with "--urls --changed --no-cache"
    Then it passes with no warnings

  Scenario: KB-3 with --changed a URL in a doc that git does not track yet is probed
    Given a local web server that answers "/<code>" with that status code
    And "." is a git repository with everything committed
    And the file "knowledge/demo/new-dive.md" contains:
      """
      ---
      schema: deep-dive/v1
      topic: demo
      status: draft
      applies-to: ["any"]
      last-updated: 2026-10-01
      synthesized-into: []
      ---

      # A deep dive that git does not track yet

      ## Summary
      **TL;DR:** A new file in the working tree, not added and not committed.
      **Use this when:** checking which docs `--changed` looks at.
      **Depth:** one link.

      ## The link
      See {server}/404 for details.

      ## References
      - `frameworks/knowledge/schemas/deep-dive.schema.md` — the shape of this file.

      ## Related
      - _None yet._
      """
    And in "knowledge/demo/index.md", `| [deep-dive.md](deep-dive.md) | deep-dive | A valid deep dive. | verified |` becomes `| [deep-dive.md](deep-dive.md) | deep-dive | A valid deep dive. | verified |\n| [new-dive.md](new-dive.md) | deep-dive | A deep dive that git does not track yet. | draft |`
    When the tool runs with "--urls --changed --no-cache"
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-3  demo/new-dive.md: {server}/404 → HTTP 404
      """

  # ---- specs/022 phase 1 (US9): the knowledge area stands alone ---------------------------------
  # Written before the code (QB-3, tests first); T097 (validator) and T098 (framework schemas) made them pass.

  Scenario: AC-9.2 a doc without a Used by section passes
    Given in "knowledge/demo/concept.md", `## Used by\n| Where | Id / path | How |\n|---|---|---|\n| foundation rule | DEMO-1 | Source: |\n\n` becomes ``
    When the tool runs
    Then it passes with no warnings

  Scenario: AC-9.2 a leftover Used by table is ignored, whatever it lists
    Given in "knowledge/demo/concept.md", `| foundation rule | DEMO-1 | Source: |` becomes `| nothing | GONE-9 | none |`
    When the tool runs
    Then it passes with no warnings

  Scenario: AC-9.2 a leftover Used by section with no table is ignored
    Given in "knowledge/demo/concept.md", `| Where | Id / path | How |\n|---|---|---|\n| foundation rule | DEMO-1 | Source: |` becomes `- See the rules.`
    When the tool runs
    Then it passes with no warnings

  Scenario: AC-9.2 the validator source holds no backlink scan and does not read the SDLC framework
    Given the repo's "frameworks/knowledge/tools/validate-knowledge" folder is copied to "validator"
    Then the file "validator/validate-knowledge.mjs" has no line containing "backlink"
    And the file "validator/validate-knowledge.mjs" has no line containing "KD-4"
    And the file "validator/validate-knowledge.mjs" has no line containing "sdlc"

  Scenario: AC-9.4 a company or repository name is no longer refused
    Given in "knowledge/demo/concept.md", `Scenarios need a known good doc.` becomes `Scenarios need a known good doc, like the one in widget-api at acme.`
    When the tool runs
    Then it passes with no warnings

  Scenario: AC-9.4 the validator source never reads a company folder and the deny-list check is gone
    Given the repo's "frameworks/knowledge/tools/validate-knowledge" folder is copied to "validator"
    Then the file "validator/validate-knowledge.mjs" has no line containing "companies"
    And the file "validator/validate-knowledge.mjs" has no line containing "deny"

  # ---- KB-14 … KB-16: source ranks (ranked-sources: true) -------------------------------------

  Scenario: KB-14 a ranked doc whose References carry ranks in order passes
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `✅ [^1]` becomes `✅ [^1][^2]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [RFC 9113](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: How it works. [^2]`
    When the tool runs
    Then it passes with no warnings

  Scenario: KB-14 a doc without ranked-sources needs no ranks
    Given in "knowledge/demo/concept.md", `✅ [^1]` becomes `✅ [^1][^2]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [RFC 9113](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Backs: How it works. [^2]`
    When the tool runs
    Then it passes with no warnings

  Scenario: KB-14 an external reference with no rank fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `✅ [^1]` becomes `✅ [^1][^2]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [RFC 9113](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Backs: How it works. [^2]`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-14  demo/concept.md: References entry [^2] has no "Rank <1–6>." (https://www.rfc-editor.org/rfc/rfc9113)
      """

  Scenario: KB-14 References out of rank order fail
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `✅ [^1]` becomes `✅ [^1][^2][^3]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [Fast properties](https://v8.dev/blog/fast-properties) — V8 team, 2017. Rank 4. Backs: How it works. [^2]\n- [RFC 9113](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: How it works. [^3]`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-14  demo/concept.md: References are not in rank order: [^3] (Rank 1) comes after a Rank 4 entry
      """

  Scenario: KB-14 a rank that differs from the rank rules fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `None.` becomes `None. [^2]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [A forum answer](https://stackoverflow.com/q/1) — community, 2020. Rank 1. Backs: one claim. [^2]`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-14  demo/concept.md: [^2] is written as Rank 1, but source-ranks.json gives https://stackoverflow.com/q/1 Rank 6 (rule stackoverflow.com/)
      """

  Scenario: KB-15 a Rank 6 source cited in How it works fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `✅ [^1]` becomes `✅ [^1][^2]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [A forum answer](https://stackoverflow.com/q/1) — community, 2020. Rank 6. Backs: one claim. [^2]`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-15  demo/concept.md: "## How it works" cites [^2], a Rank 6 source; this section allows Rank 1–4
      """

  Scenario: KB-15 a Rank 6 source with a hyphenated footnote label in How it works fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `✅ [^1]` becomes `✅ [^1][^so-answer]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [A forum answer](https://stackoverflow.com/q/1) — community, 2020. Rank 6. Backs: one claim. [^so-answer]`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-15  demo/concept.md: "## How it works" cites [^so-answer], a Rank 6 source; this section allows Rank 1–4
      """

  Scenario: KB-15 a Rank 6 source cited in a Worked example only warns
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `read the one new line it prints.` becomes `read the one new line it prints. [^2]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [A forum answer](https://stackoverflow.com/q/1) — community, 2020. Rank 6. Backs: one claim. [^2]`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KB-15  demo/concept.md: "## Worked example" cites [^2], a Rank 6 source; worked examples should use Rank 1–5
      PASS (1 warning(s))
      """

  Scenario: KB-15 a Rank 6 source cited in Edge cases passes
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `None.` becomes `None. [^2]`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [A forum answer](https://stackoverflow.com/q/1) — community, 2020. Rank 6. Backs: one claim. [^2]`
    When the tool runs
    Then it passes with no warnings

  Scenario: KB-15 a ✅ with no footnote in a core section fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `A fixture is a photograph of a valid state.` becomes `A fixture is a photograph of a valid state. ✅`
    When the tool runs
    Then it exits with 1 and prints:
      """
        warn  KD-9  demo/concept.md: Verification status says 1 ✅ / 0 ⚠️ but body has 2 / 0
      FAIL (1)
        KB-15  demo/concept.md: "## Mental model" has a ✅ with no footnote: "A fixture is a photograph of a valid state. ✅"
      """

  Scenario: KB-15 a ✅ cited to a probe footnote passes, and KB-12 resolves the probe's entry
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `A fixture is a photograph of a valid state.` becomes `A fixture is a photograph of a valid state. ✅[^probe-01]`
    Given in "knowledge/demo/concept.md", `Verified: 1 claim (✅)` becomes `Verified: 2 claims (✅)`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- `probes/probe-01.js` — verify, Node 24.22.1, prints true. [^probe-01]`
    When the tool runs
    Then it passes with no warnings

  Scenario: KB-12 a probe footnote with no References entry fails
    Given in "knowledge/demo/concept.md", `A fixture is a photograph of a valid state.` becomes `A fixture is a photograph of a valid state. ✅[^probe-01]`
    Given in "knowledge/demo/concept.md", `Verified: 1 claim (✅)` becomes `Verified: 2 claims (✅)`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-12  demo/concept.md: footnote [^probe-01] is used but no References entry carries it
      """

  Scenario: KB-17 a verified ranked doc with an open conflict marked ⚖️ in Edge cases passes, since KD-2 counts only ⚠️
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `None.` becomes `⚖️ open conflict: two Rank 3 sources disagree, and no Rank 1 source settles it.`
    When the tool runs
    Then it passes with no warnings

  Scenario: KB-17 an open conflict marked ⚖️ in How it works fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `The validator reads each section in order.` becomes `The validator reads each section in order (⚖️ open conflict).`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-17  demo/concept.md: "## How it works" holds an open conflict (⚖️); open conflicts belong in the pitfalls section
      """

  Scenario: KB-15 a ranked deep dive with a section that has no rank role fails
    Given in "knowledge/demo/deep-dive.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-15  demo/deep-dive.md: "## Body" has no rank role; a ranked doc uses the section names in schemas/_system.md §4.1
      """

  Scenario: KB-16 a References footnote never cited in the body warns
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: true\n`
    Given in "knowledge/demo/concept.md", `the shape this doc follows. [^1]` becomes `the shape this doc follows. [^1]\n- [RFC 9113](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: nothing yet. [^2]`
    When the tool runs
    Then it exits with 0 and prints:
      """
        warn  KB-16  demo/concept.md: References entry [^2] is never cited in the body
      PASS (1 warning(s))
      """

  Scenario: KB-9 a ranked-sources value other than true or false fails
    Given in "knowledge/demo/concept.md", `tags: [fixture]\n` becomes `tags: [fixture]\nranked-sources: yes\n`
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (1)
        KB-9  demo/concept.md: ranked-sources must be true or false
      """

  # ---- DD-6: code-probe tags ---------------------------------------------------------------------

  Scenario: DD-6 a deep dive with valid probe tags passes
    Given in "knowledge/demo/deep-dive.md", `Free-form text.` becomes `Free-form text.\n\n```js verify id=probe-01 runtime=node24 expect=stdout:ok\nconsole.log('ok');\n```\n\n```js\nan untagged illustration\n````
    When the tool runs
    Then it passes with no warnings

  Scenario: DD-6 a probe tag with an unknown runtime, or a verify block without expect, fails
    Given in "knowledge/demo/deep-dive.md", `Free-form text.` becomes `Free-form text.\n\n```js verify id=probe-01 runtime=deno\nconsole.log('ok');\n```\n\n```js verify id=probe-02 runtime=node24\nconsole.log('ok');\n````
    When the tool runs
    Then it exits with 1 and prints:
      """
      FAIL (2)
        DD-6  demo/deep-dive.md: line 24: runtime "deno" is not one of node24, python3, c, tsc, tsc7, next16, typeorm1, pnpm12, nestauth1, reactlibs1, browser1, reactbrowser1
        DD-6  demo/deep-dive.md: line 28: expect "" is not exit:<n>, throws:<Name> or stdout:<text>
      """

  # ---- traceability (TST-14) -------------------------------------------------------------------

  Scenario: KB-15 the judge and schema knowledge-doc section maps stay in sync
    Then the judge knowledge-doc section map agrees with the schema

  Scenario: Every rule code the validator prints has a scenario
    Then every rule code the tool prints is named by a scenario in this feature

  Scenario: Every rule code the validator prints is a rule in the knowledge schemas
    Then every rule code the tool prints is a rule row in its schemas
