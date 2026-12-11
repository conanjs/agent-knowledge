# Avoid-term diff check lab (2026-12-07)

Backs the Worked example and one Edge cases row of `knowledge/software-engineering/domain-language-and-glossaries.md`.

**What:** `check-avoid-terms.sh` reads the Avoid column of a glossary table and fails when an added line of a git diff uses one of those words, alone, at the start of a camelCase name or as a snake_case part, but not inside a longer lower-case word (`Billing` passes).

**Run on:** macOS 26.1 arm64, GNU bash 3.2.57, git 2.50.1, 2026-12-07. First run by the doc's writer on a throwaway repo; re-run by the coordinator the same day with `run.sh`, which rebuilds that repo in a temp folder. Output identical to the doc.

```bash
./run.sh   # see out.txt
```

| File | Content |
|---|---|
| `check-avoid-terms.sh` | The check, as printed in the doc |
| `glossary.md` | The Billing glossary table from the doc's Mental model |
| `before.ts`, `after.ts` | The class before and after the `Bill`/`validate` → `Invoice`/`approve` rename |
| `run.sh` | Builds a temp git repo, stages each version, runs the check with `--cached` |
| `out.txt` | Captured output: before exits 1 with the hits for `bill` and `validate`; after exits 0 |
