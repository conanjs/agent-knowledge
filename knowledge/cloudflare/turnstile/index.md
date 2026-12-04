---
schema: topic-index/v1
kind: subtopic
topic: cloudflare/turnstile
last-updated: 2026-12-04
---

# Cloudflare Turnstile

Cloudflare Turnstile end to end: what the widget's token means, why only server-side siteverify trusts it, the exact fields, error codes, options and test keys, how to verify the token in a service behind an API gateway (NestJS, gRPC), how to wire the widget into a React form, and how to test the failure paths. Written from Cloudflare's documentation, the React wrapper's and the frameworks' docs, and labs run on 2026-12-04 (`research/cloudflare/turnstile-2026-12-04/`). Not covered: Turnstile pre-clearance, Enterprise-only features and the China-domain endpoint.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [how-turnstile-verification-works.md](how-turnstile-verification-works.md) | concept | The widget's "Success!" only means a token exists; the server must validate it with siteverify; 300 s, one validation; fail-open vs fail-closed; forwarding through a gateway | verified |
| [turnstile-reference.md](turnstile-reference.md) | reference | siteverify request and response, server and client error codes with retry, retry/expiry options and callbacks, test keys, `@marsidev/react-turnstile` props and defaults | verified |
| [verify-turnstile-behind-an-api-gateway.md](verify-turnstile-behind-an-api-gateway.md) | how-to | Forward the token and client IP through both `.proto` files; a NestJS `mixin()` guard taking the flag and secret name; guard order; DI through a global module | draft |
| [add-turnstile-to-a-react-form.md](add-turnstile-to-a-react-form.md) | how-to | Token in a ref with take-and-clear, Submit disabled until a token exists, reset after every response | verified |
| [test-turnstile-failure-paths.md](test-turnstile-failure-paths.md) | how-to | Always-fail test sitekey locally or via DevTools Local Overrides on a deployed page, request blocking, server refusals with test secrets | draft |

## References
- [Cloudflare Turnstile documentation](https://developers.cloudflare.com/turnstile/) — Cloudflare, living. Backs: subtopic scope.
- `research/cloudflare/turnstile-2026-12-04/README.md` — the labs behind the docs.

## Related
- `../../nestjs/index.md` — NestJS guards, modules and DI in depth.
- `../../web-apis/index.md` — mapping errors to HTTP status codes.
