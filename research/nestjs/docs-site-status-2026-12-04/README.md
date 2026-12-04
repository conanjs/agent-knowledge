# docs.nestjs.com status codes for missing pages, 2026-12-04

Backs `[^lab]` in `knowledge/nestjs/learning-path.md` (the claim that the docs site answers HTTP 200 for a page that does not exist). The review of 2026-12-04 first ran this check at 04:01 UTC without saving the output; this folder re-runs it and keeps the output.

Command (Git Bash, Windows 11 x64): `curl -s -o /dev/null -w %{http_code} https://docs.nestjs.com<path>` for one missing page, one real page and one missing section. Output: `out-status.txt`.
