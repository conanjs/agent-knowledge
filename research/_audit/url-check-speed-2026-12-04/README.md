# URL check speed-up (`validate-knowledge.mjs --urls`), 2026-12-04

**Why.** V, 2026-12-04: the full URL check took more than 10 minutes, which is too long. The T-206 agents reported that `pnpm run validate-docs-urls` did not finish within 600 s.

**Cause, read from the code before the change (main 6a6ceff, `validate-knowledge.mjs` lines 392–404):**
- URLs were sent in fixed batches of 8 (`Promise.all` per batch), so every batch waited for its slowest URL.
- Each URL got HEAD and then GET, each with a 15 s timeout, so one URL that hung cost up to 30 s.
- A host that answered 429 (too many requests) kept being asked at the same pace.
- Every run requested all URLs, even when only one doc had changed.

**Change (Node.js, no new dependency):**
- A pool of 32 requests at once, at most 4 per host.
- A 10 s timeout. A timeout or a 429 on HEAD no longer triggers a GET.
- GET response bodies are cancelled, so sockets are freed.
- A 429 limits that host to 1 request at a time, pauses it for its `Retry-After` (default 5 s, at most 60 s), and retries the URL up to 2 times. After 6 429s in a row, the host's remaining URLs are reported as not requested.
- A URL that answered < 400 is cached for 7 days in `.cache/url-check.json` (gitignored); `--no-cache` turns this off.
- `--changed[=<ref>]` checks only the URLs cited by docs that differ from `main`. New script: `pnpm run validate-docs-urls-changed`.

**Measurements.** All runs were on this Windows 11 machine with Node v24.22.1, on a network shared with nothing else heavy, one run at a time. Numbers depend on the network and on the sites' rate limits at the time.

| Run | File | URLs requested | Wall time | FAIL | Warnings | learn.microsoft.com 429s (of 950 URLs) |
|---|---|---|---|---|---|---|
| Before (main 6a6ceff) | `before-full.txt` | 6,878 | 826 s | 2 | 666 | 598 |
| New pool, no 429 handling | `after-full-no-cache.txt` | 6,878 | 268 s | 2 | 845 | 758 |
| v2 (429 pause, retry, host block), empty cache | `after-full-v2.txt` | 6,878 | 272 s | 2 | 861 | 806 (803 not requested) |
| v2, second run, with the cache | `after-full-v2-cached.txt` | 863 (6,015 in the cache) | 246 s | 2 | 55 | 0 |
| v2, `--changed --no-cache` (this branch changes 2 docs) | `after-changed.txt` | 25 | 5 s | 0 | 0 | — |

**Reading:**
- A full run is about 3 times faster: 268–272 s against 826 s. The 2 FAILs are the same as before: the `bun.report` placeholder and metacpan's 402.
- learn.microsoft.com rate-limits hard. The faster pace got more 429s in one run: 806 against 598. Those URLs were not checked; they were not marked as broken either.
  - The second run, with the cache, checked the rest with no 429.
  - After both runs, 6,823 of 6,878 URLs are cached as OK, including 948 of the 950 learn.microsoft.com URLs.
  - The 55 warnings left are 42 network errors, 6 HTTP 403 and 5 URLs that do not parse.
- Day to day, agents should run `validate-docs-urls-changed`: seconds, and only the URLs of the docs they touched.
- Right after the first two full runs, a single `curl -I` to learn.microsoft.com also got 429. Just before the v2 run it answered 200 (`after-full-v2.txt` line 2).

**Tests.** `pnpm run test-tools`: 129 scenarios passed, including a new KB-3 scenario: a URL that answers 429 only warns.
