# Run report: FastAPI applications deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** round 1 FAIL, 4.25 (citations 5, ranks 5, grounding 3, structure 4); the blocking error was in §4.5 (the override line placed inside the `try:` block, where the page sets it on the line before). Round 2 PASS, 4.5 (grounding 4): 79 of 79 claims checkable; 76 entail, 2 overstate, 1 contradicts.
2. **Warnings left after the PASS:** §3.3 states env-var names are case-insensitive unless `case_sensitive=True`, leaving out that on Windows the option has no effect for environment variables (only §6 says so); §6 leaves out the condition "without such access being synchronized" for a `Session` shared across threads; §6 misquoted the `run_sync` example (`as session:` for the page's `as async_session:`); §6 has no decision table and some entries lack a Harm or Instead line.
3. **Tokens of the agents it started:** taxonomy 73,548; ground-truth 80,193; practitioner 76,886; pitfall 70,913; judge round 1 174,554; judge round 2 174,647; 650,741 in all, not counting the orchestrator's own work.
4. **Sources and ranks:** 18 tier B sources, all project docs or repositories, all Rank 1 per the judge; two tier A sources are Rank 6 (Starlette PR #3291, FastAPI discussion #6245), used only in §6.
5. **Proposed `source-ranks.json` rules (none added):** Rank 1 for `fastapi.tiangolo.com/`, `sqlmodel.tiangolo.com/`, `starlette.dev/`, `docs.sqlalchemy.org/`, `docs.pydantic.dev/`, `pydantic.dev/docs/`, `github.com/florimondmanca/asgi-lifespan/`.
6. **Terms:** none dropped or renamed; `AsyncAttrs` kept (later backed by the practitioner ledger); `SessionDep`, `AsyncClient`, `ASGITransport`, `lifespan` passed on unconfirmed and confirmed later.
7. **Conflicts:** none open. httpx versus httpx2: Starlette's own TestClient page governs; FastAPI's "first install httpx" sits in §6. Five other recorded conflicts were differences of detail, each noted in §6.
8. **Quote check:** all found (round 1: 5 of 5; round 2: 3 of 3). The judge noted Starlette's 1.3.1 release notes do not list #3119; only the downstream commit says it shipped in 1.3.1.
9. **Left out for want of a source:** a FastAPI `yield` dependency over `AsyncSession`/`async_sessionmaker` (no official page shows one); async test databases and fixtures; the old sentence "AsyncClient does not trigger lifespan events"; the exact text of the httpx deprecation warning; the version that will remove the httpx fallback.
10. **Not covered:** Alembic, SQLModel with async sessions, testing against a real PostgreSQL, secrets and nested settings.
11. **For the lab:** the exact deprecation warning and `-W error`; whether pydantic-settings 2.16.4 installs python-dotenv; `AsyncClient` + `ASGITransport` and lifespan; an async `yield` session over `async_sessionmaker(expire_on_commit=False)` (closed after the response, rolled back on a raise); `expire_on_commit=True` and `MissingGreenlet`; the error without greenlet; a plain `with AsyncSession(engine)`; a mounted sub-app and the parent's `dependency_overrides`; an override with a relative import; `case_sensitive=True` on Windows.

## Caller's checks and edits (2026-12-16)

- `evaluate-research.mjs verdict verdicts/round-2.json`: final PASS, 79 of 79 claims checkable (100%, threshold 70%).
- **Edit after the PASS:** in §6, the `run_sync` example's quote was corrected from `as session:` to `as async_session:`, after reading line 6923 of the saved SQLAlchemy asyncio page (`cache/dedbb7505bb1.txt`). Nothing else changed.
- The go-ahead for step 2 came from the caller under V's request of 2026-12-16 (master plan §Status), not from V in chat.
- Wall clock: about 47 minutes for steps 2–10.
- Lab items run as `p17` and `p18` in `research/fastapi/lab-2026-12-16/`. Not run: the relative-import override (a Python module-identity question, Rank 6 only) and `case_sensitive=True` on Windows (the lab runs Linux containers). pydantic-settings 2.16.4 declares `python-dotenv>=1.2.2` as a dependency on PyPI, and the lab image got python-dotenv 1.2.4 with it.
