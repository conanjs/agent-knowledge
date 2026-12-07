# Spec check lab (2026-12-07)

Backs the Worked example of `knowledge/software-engineering/testable-requirements.md`.

**What:** a 25-line Node.js script that checks a Spec Kit-style `spec.md` for open `[NEEDS CLARIFICATION:` markers, functional requirements (`FR-###`) with no acceptance scenario naming them, vague words in requirement lines, and, given a features folder, requirements with no `@FR-###` tag in any `.feature` file.

**Run on:** Node.js 24.22.1, macOS, 2026-12-07 (first run by the doc's writer, re-run by the coordinator the same day with identical output).

```bash
node scripts/check-spec.mjs draft/spec.md                  # exit 1, see out-draft.txt
node scripts/check-spec.mjs final/spec.md final/features   # exit 0, see out-final.txt
```

| File | Content |
|---|---|
| `scripts/check-spec.mjs` | The check script |
| `draft/spec.md` | The `specify` draft: one marker, vague words, scenarios without FR IDs |
| `final/spec.md`, `final/features/renew.feature` | After `clarify`: EARS-shaped FRs, scenarios ending in `(FR-00n)`, tagged tests |
| `out-draft.txt`, `out-final.txt` | Captured output, with the exit code on the last line |

The step-6 case in the doc (a missing `@FR-003` tag, exit 1) was produced by removing that scenario from `renew.feature`; it is not kept as a separate file.
