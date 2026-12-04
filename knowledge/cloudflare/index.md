---
schema: topic-index/v1
kind: topic
topic: cloudflare
last-updated: 2026-12-04
---

# Cloudflare

Cloudflare products used from application code, written from Cloudflare's own documentation with behaviours probed in small labs. Covered so far: Turnstile, the CAPTCHA replacement (widget, token, server-side siteverify, testing). Not covered: Cloudflare's CDN, DNS, WAF and Workers platform.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| — | — | No top-level docs; see Subtopics | — |

## Subtopics
| Subtopic | Summary |
|---|---|
| [turnstile/](turnstile/index.md) | How the browser token and server-side siteverify fit together; error codes, render options and test keys; verifying behind a gateway in NestJS; a React form; testing failure paths |

## References
- [Cloudflare Turnstile documentation](https://developers.cloudflare.com/turnstile/) — Cloudflare, living. Backs: topic scope.

## Related
- `../web-apis/index.md` — HTTP API design.
- `../security/index.md` — application security for tokens.
