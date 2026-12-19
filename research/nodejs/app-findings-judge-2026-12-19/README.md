# App findings judge run (2026-12-19)

Independent `knowledge-judge` verification (prompt SHA `8fdb9db`, model `gemini (Antigravity)`) of the three app findings added in commit `cdd28a4f` (evidence entries E2–E4 in `research/social-network-app-2026-12-16/README.md`).

## Scope
- **D1 (`knowledge/nestjs/data/typeorm-module.md`, line 71):** the TypeORM 1.1.4 `UPDATE … RETURNING` / `DELETE … RETURNING` Edge cases row (3 ✅ claims).
- **D2 (`knowledge/nodejs/pnpm-dependency-build-approval.md`, full doc):** all 22 ✅ claims (23 after splitting the Summary sentence in patch round 1).
- **D3 (`knowledge/nestjs/security-and-observability/authentication-and-authorization.md`, line 71):** the Next.js rewrite trusted-origins Edge cases row (6 ✅ claims).

The six cited external pages were saved with `frameworks/knowledge/tools/fetch-source/fetch-source.mjs` into `cache/` (git-ignored). Local `[^app]` references were not placed in `cache/` and were marked `not_checkable` when they were a claim's only citation.

## Results

| Round | Input | Claims | Verdict | Scores (C/R/G/D) | Quotes check |
|---|---|---|---|---|---|
| 1 | `verdicts/round-1.input/` (D1 row, full D2, D3 row) | 31 (17 entails, 8 overstates, 1 unsupported, 5 `not_checkable`) | FAIL | 4.5 (5/5/3/5) | 23 found, 0 missing |
| 2 | `r2-patched/verdicts/round-2.input/` (D2 patched lines) | 6 (4 entails, 1 overstates/WARN, 1 `not_checkable`) | PASS | 4.75 (5/5/4/5) | 2 found, 0 missing |
| 3 | `r3-patched/verdicts/round-3.input/` (D2 Summary `D2-P1`) | 1 (1 entails) | PASS | 5.0 (5/5/5/5) | 0 missing |

### Findings per doc
- **D1 (`typeorm-module.md`):** 0 CRITICAL_FAIL, 0 WARN, 2 role-6 `SOFT_WARN` (`D1-C1`, `D1-C3`), 1 `not_checkable` (`D1-C2`).
  - Left as reported: `PostgresQueryRunner.ts` shows `UPDATE`/`DELETE` setting `[raw.rows, raw.rowCount]` when `raw` is truthy and `useStructuredResult` is false (default), and `DataSource.ts` delegates `query()`, but neither saved file defines `EntityManager.query()` or mentions `RETURNING`/`SELECT`/`INSERT`.
- **D2 (`pnpm-dependency-build-approval.md`):** Round 1 had 0 CRITICAL_FAIL, 5 `WARN` (`D2-C2`, `D2-C6`, `D2-C9`, `D2-C12`, `D2-C22`), 2 `not_checkable` (`D2-C5`, `D2-C16`).
  - Patch round 1 fixed all 5 WARNs from the saved pnpm Build Settings page (`permissions`/`dangerouslyAllowAllBuilds` overrides, `crate:` dev dependencies since v12.29.0, placeholder entries vs unlisted packages, non-exclusive cause of non-zero install exits, Rollback preconditions) and split the local `[^app]` linked-packages observation into its own ✅ sentence (Verification status count updated from 22 to 23).
  - Round 2 passed 4.75 with 1 WARN (`D2-P1`: missing "unapproved" before `crate:` dev dependencies, plus `build` entry in `permissions`).
  - Patch round 2 fixed `D2-P1`; round 3 passed 5.0 (1/1 entails).
- **D3 (`authentication-and-authorization.md`):** 0 CRITICAL_FAIL, 0 WARN, 2 role-6 `SOFT_WARN` (`D3-C1`, `D3-C5`), 2 `not_checkable` (`D3-C3`, `D3-C6`).
  - Left as reported: `proxy-request.ts` sets `changeOrigin: true` and `x-forwarded-host` without showing the caller that routes external rewrites to it; `session.cookie` covers more attributes than `cookie.secure` alone.
