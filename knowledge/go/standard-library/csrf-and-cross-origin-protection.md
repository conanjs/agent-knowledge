---
schema: knowledge-doc/v1
type: how-to
topic: go/standard-library
status: verified
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "http.CrossOriginProtection: Go ≥ 1.25"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [go, golang, net-http, csrf, crossoriginprotection, sec-fetch-site, origin, middleware, security]
derived-from: [go/standard-library/csrf-and-cross-origin-protection-deep-dive.md]
ranked-sources: true
---

# Protect a Go web app against CSRF with http.CrossOriginProtection

## Summary
**TL;DR:** Wrap your mux in `http.NewCrossOriginProtection().Handler(mux)` (Go ≥ 1.25): unsafe browser requests that `Sec-Fetch-Site` marks as `same-site` or `cross-site`, or whose `Origin` host differs from `Host`, get 403, while `GET`/`HEAD`/`OPTIONS`, same-origin requests and requests with neither header pass ✅[^pkg] ✅[^lab]. Add partners with `AddTrustedOrigin("https://partner.example")` (exact string, no trailing slash) and server-to-server endpoints with `AddInsecureBypassPattern`, which matches like `ServeMux` and does not cover paths the mux would redirect ✅[^pkg] ✅[^lab].
**Use this when:** a Go web app authenticates browsers with cookies and has state-changing `POST`, `PUT`, `PATCH` or `DELETE` handlers, and you want CSRF (cross-site request forgery) protection without tokens.
**Not this doc:** the decision algorithm and all 49 lab results → `go/standard-library/csrf-and-cross-origin-protection-deep-dive.md`; handlers, middleware and `ServeMux` patterns → `go/standard-library/net-http.md`; the review rule → `go/best-practices/security.md` (`GB-X8`).

## Goal & prerequisites
**End state:** every request to the app passes through the guard; a cross-site form post gets 403 (or your deny page), a same-origin post reaches the handler, a listed partner and listed webhook paths get through.

**Needs:**
- Go 1.25 or later (the lab ran 1.27.4) ✅[^go125].
- Handlers that change no state on `GET`, `HEAD` or `OPTIONS`: these methods are always allowed ✅[^pkg].
- The exact origins of any partner sites (`scheme://host[:port]`) and the paths of webhook endpoints.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| `Sec-Fetch-Site` | Header the browser sets: `same-origin`, `same-site`, `cross-site` or `none` (typed address, bookmark) | The postmark on a letter |
| `Origin` | Header with the requesting page's `scheme://host[:port]` | The return address |
| Bypass pattern | A `ServeMux` pattern exempt from the check | A delivery door that skips reception |

## Steps
1. Create the guard once, at start-up:
   ```go
   cop := http.NewCrossOriginProtection()
   ```
   The zero value `http.CrossOriginProtection{}` works too ✅[^pkg] ✅[^lab].
2. Add each partner origin and check the error; spell it exactly as browsers send `Origin`, with no path or trailing slash ✅[^lab]:
   ```go
   if err := cop.AddTrustedOrigin("https://partner.example"); err != nil {
       log.Fatal(err) // "partner.example" → scheme is required; ".../" → path ... not allowed
   }
   ```
3. Exempt server-to-server endpoints (webhooks) by pattern, the narrowest one that fits, and authenticate them another way (for example a signed payload):
   ```go
   cop.AddInsecureBypassPattern("POST /hooks/{id}")
   ```
   It panics on a conflicting or malformed pattern, so it fails at start-up, not per request ✅[^pkg] ✅[^lab].
4. Optionally serve your own rejection page:
   ```go
   cop.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
       http.Error(w, "request blocked", http.StatusForbidden)
   }))
   ```
   Without it the guard answers 403 with the error text ✅[^csrf-src].
5. Wrap the whole mux, so new routes are protected by default:
   ```go
   srv := &http.Server{Addr: ":8080", Handler: cop.Handler(mux)}
   ```
6. If you need the verdict without the middleware (for logging or a custom router), call `cop.Check(r)`; it returns an error and does not call the deny handler ✅[^pkg] ✅[^lab].

## Verify
Run the app (the lab's `server/main.go` is Steps 1, 2, 3 and 5 on `127.0.0.1:8080`) and send these requests. Expected, from the lab's curl run ✅[^lab]:

| Request | Expected |
|---|---|
| `curl -X POST -H 'Sec-Fetch-Site: cross-site' http://127.0.0.1:8080/x` | `403` and `cross-origin request detected from Sec-Fetch-Site header` |
| `curl -X POST -H 'Sec-Fetch-Site: same-origin' http://127.0.0.1:8080/x` | your handler's response (200) |
| `curl -X POST -H 'Origin: https://evil.example' http://127.0.0.1:8080/x` | `403` and `cross-origin request detected, and/or browser is out of date: …` |
| `curl -X POST -H 'Sec-Fetch-Site: cross-site' -H 'Origin: https://partner.example' http://127.0.0.1:8080/x` | 200 (trusted origin) |
| `curl -X POST -H 'Sec-Fetch-Site: cross-site' http://127.0.0.1:8080/hooks/42` | 200 (bypass) |
| `curl -X GET -H 'Sec-Fetch-Site: cross-site' http://127.0.0.1:8080/x` | 200 (safe method) |


## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| 403 for a form on `admin.example` posting to `app.example` | `same-site` is rejected like `cross-site` ✅[^lab] | `AddTrustedOrigin("https://admin.example")` |
| 403 for a partner you added | The added string differs from the `Origin` header: scheme, port or a trailing slash ✅[^lab] | Log `r.Header.Get("Origin")` and add exactly that value |
| `AddTrustedOrigin` returns `scheme is required` or `path, query, and fragment are not allowed` | Value is a bare host or has `/` or a path ✅[^lab] | Use `scheme://host[:port]` only |
| Webhook at `/webhook` gets 403 though `/webhook/` is bypassed | The mux would redirect `/webhook` to `/webhook/`; redirected paths are not exempt ✅[^pkg] ✅[^lab] | Register the exact path too (`/webhook`), or send to `/webhook/` |
| Panic at start-up in `AddInsecureBypassPattern` | Same pattern added twice, or bad syntax such as `/bad/{x` ✅[^lab] | Add each pattern once; fix the wildcard |
| A cross-site `GET` still changes data | Safe methods are never checked ✅[^pkg] | Move the change to `POST` |
| Old browser posts from `http://app.example` to `https://app.example` pass | The `Origin` fallback compares host and port, not scheme ✅[^csrf-src] ✅[^lab] | Serve HSTS (HTTP Strict Transport Security), as the source comment suggests |

## Rollback
Serve `mux` instead of `cop.Handler(mux)`; the guard keeps no state outside the value.

## Takeaways
- Wrap the whole mux in `http.NewCrossOriginProtection().Handler`, not single routes, so new routes start protected. [rule-candidate]
- Never change state on `GET`, `HEAD` or `OPTIONS`; the guard always lets them through. [rule-candidate]
- Add trusted origins as exact `scheme://host[:port]` strings, and bypass only narrow, separately authenticated paths.
- The guard defends browsers' cookies; non-browser clients pass, so API (application programming interface) authentication is still needed.

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/go/csrf-cross-origin-protection-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`): `main.go` (49 `httptest` cases), `server/main.go` with the curl requests in `run.sh`, raw output `out/run.txt`. [^lab]
- [net/http/csrf.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/net/http/csrf.go) — Go team, 2026. Rank 1. Backs: Steps 4, Troubleshooting (default 403 body, scheme not compared). [^csrf-src]
- [Package net/http: CrossOriginProtection](https://pkg.go.dev/net/http#CrossOriginProtection) — Go team, go1.27.4 (added in go1.25.0). Rank 1. Backs: Summary, prerequisites, Steps, Troubleshooting. [^pkg]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: prerequisites (new in Go 1.25). [^go125]
- `go/standard-library/csrf-and-cross-origin-protection-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `go/standard-library/csrf-and-cross-origin-protection-deep-dive.md` — the full decision path and every lab case.
- `go/standard-library/net-http.md` — middleware and `ServeMux` patterns.
- `go/best-practices/security.md` — `GB-X8`.
