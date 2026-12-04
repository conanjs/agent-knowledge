---
schema: deep-dive/v1
topic: go/standard-library
status: draft
applies-to: ["Go 1.27.4 (go line 1.27.4), lab of 2026-12-04 in the golang:1.27.4 image (index digest sha256:6c84d962…bd5, linux/amd64)", "http.CrossOriginProtection: Go ≥ 1.25"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: go/standard-library/csrf-and-cross-origin-protection.md, on: 2026-12-04 }
tags: [go, golang, net-http, csrf, crossoriginprotection, sec-fetch-site, origin, fetch-metadata, servemux, security]
ranked-sources: true
---

# CSRF protection in Go with http.CrossOriginProtection: the decision path, case by case

## Summary
**TL;DR:** Go 1.25 added `http.CrossOriginProtection`, a CSRF (cross-site request forgery) guard that needs no tokens or cookies: it rejects unsafe browser requests whose `Sec-Fetch-Site` header says they came from another origin, and falls back to comparing the `Origin` header with `Host` when `Sec-Fetch-Site` is missing ✅[^go125] ✅[^csrf-src]. In the lab every case followed one fixed path: `GET`/`HEAD`/`OPTIONS` always pass; `Sec-Fetch-Site: same-origin` or `none` pass; any other value (`same-site`, `cross-site`) gives 403 unless a trusted origin or a bypass pattern exempts it; with no `Sec-Fetch-Site`, a missing `Origin` passes and an `Origin` whose host differs from `Host` gives 403 ✅[^lab]. Bypass patterns use `ServeMux` matching, so a request the mux would redirect (`/webhook` for the pattern `/webhook/`, or an unclean path) is not exempt ✅[^pkg] ✅[^lab].
**Use this when:** you protect a cookie-authenticated Go web app against CSRF, decide between this guard and tokens, add a partner origin or a webhook exemption, or debug a 403 whose body says "cross-origin request detected".
**Depth:** the `Check` algorithm line by line from the go1.27.4 source; 49 lab cases in 50 result lines (corrected on 2026-12-04: first written "49 lab result lines"; `out/run.txt` has 50, because the deny group adds a summary line `deny total deny-handler calls=1`) (each `Sec-Fetch-Site` value, `Origin`-only requests, trusted-origin spelling, bypass patterns and redirects, the deny handler, the zero value, a real Go client); the API as a reference table; what the guard does not cover.

## 1. Mental model

### 1.1 Words first

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| CSRF (cross-site request forgery) | Another site makes the user's browser send a state-changing request to your site, and the browser attaches the user's cookies | A forged letter on your own letterhead, posted by someone else |
| Origin | Scheme, host and port of a page, for example `https://app.example:443` | The return address on an envelope |
| `Sec-Fetch-Site` | A request header the browser sets (Fetch metadata) to say how the request's initiator relates to the target: `same-origin`, `same-site`, `cross-site` or `none` (user typed the address or used a bookmark) | A postmark that says which town the letter was posted from |
| Safe method | A method that must not change state: `GET`, `HEAD`, `OPTIONS` | Reading a notice board, not writing on it |
| Bypass pattern | A `ServeMux` pattern whose requests skip the check | A side door for deliveries that skips the receptionist |
| Trusted origin | An exact `Origin` value allowed even when cross-origin | A guest list at the reception desk |

The guard is a receptionist who only checks visitors who want to change something (unsafe methods), reads the postmark first (`Sec-Fetch-Site`), and only if there is none compares the return address with the building's own address (`Origin` versus `Host`) ✅[^csrf-src]. It never asks for a token.

### 1.2 Artifact

```go
cop := http.NewCrossOriginProtection()          // zero value is also valid
_ = cop.AddTrustedOrigin("https://partner.example")
cop.AddInsecureBypassPattern("POST /hooks/{id}") // webhook from a server, not a browser
http.ListenAndServe(":8080", cop.Handler(mux))   // 403 Forbidden on rejection
```

## 2. Concept architecture

Four actors take part in one request:

| Actor | What it contributes |
|---|---|
| Browser | Sets `Sec-Fetch-Site` (all browsers since 2023, per the doc comment) and `Origin` on the request ✅[^pkg] |
| `CrossOriginProtection.Handler` | Calls `Check`; on an error calls the deny handler, or `http.Error` with 403 and the error text ✅[^csrf-src] |
| `Check` | The decision: method, then `Sec-Fetch-Site`, then `Origin` versus `Host`, consulting the exemptions only on the rejecting branches ✅[^csrf-src] |
| Bypass `ServeMux` and trusted-origin set | The two exemptions; the mux is an ordinary `http.ServeMux` whose handlers are a sentinel ✅[^csrf-src] |

A non-browser client (curl, a Go `http.Client`, a webhook sender) sets neither header, so the guard lets it through: it defends browsers' ambient cookies, not an API (application programming interface) against arbitrary callers ✅[^pkg] ✅[^lab].

## 3. How it works

`Check(req)` in go1.27.4, in order ✅[^csrf-src]:

1. Method `GET`, `HEAD` or `OPTIONS` → allow. The comparison is on the exact strings, so the protection relies on the handler not changing state on these methods ✅[^pkg].
2. Read `Sec-Fetch-Site`:
   - `same-origin` or `none` → allow, without looking at `Origin`.
   - any other non-empty value (`same-site`, `cross-site`, or anything else) → allow only if `isRequestExempt`, else error `cross-origin request detected from Sec-Fetch-Site header`.
   - empty → go on.
3. Read `Origin`. Empty → allow ("either same-origin or not a browser request").
4. Parse `Origin`; if it parses and its host (with port) equals `req.Host` → allow. The source comments that the scheme is not compared, so an HTTP-to-HTTPS cross-origin request passes here, and suggests HSTS (HTTP Strict Transport Security) as the mitigation.
5. Otherwise allow only if `isRequestExempt`, else error `cross-origin request detected, and/or browser is out of date: Sec-Fetch-Site is missing, and Origin does not match Host`.

`isRequestExempt(req)` ✅[^csrf-src]:
- If any bypass pattern was added, call `bypass.Handler(req)`; the request is exempt only when the returned handler is the sentinel. `ServeMux.Handler` returns a redirect handler for a path it would clean or extend with a slash, so those requests are not exempt ✅[^mux].
- Else, exempt if the `Origin` header is non-empty and is a key in the trusted set (exact string match).

`Handler(h)`: on a `Check` error, the deny handler (if set) serves the request; otherwise `http.Error(w, err.Error(), 403)`. `Check` itself never calls the deny handler ✅[^csrf-src] ✅[^pkg].

## 4. Worked examples

All from `research/go/csrf-cross-origin-protection-2026-12-04/out/run.txt` (Go 1.27.4, `httptest`), `Host` `app.example` where it matters ✅[^lab].

### 4.1 Default guard

| Request | Status |
|---|---|
| `GET`, `HEAD`, `OPTIONS` with `Sec-Fetch-Site: cross-site` | 200 |
| `POST` with `Sec-Fetch-Site: same-origin` | 200 |
| `POST` with `Sec-Fetch-Site: none` | 200 |
| `POST` with `Sec-Fetch-Site: same-site` | 403 |
| `POST`, `PUT`, `DELETE`, `PATCH` with `Sec-Fetch-Site: cross-site` | 403 |
| `POST`, `Sec-Fetch-Site: same-origin` and `Origin: https://evil.example` | 200 |
| `POST`, only `Origin: https://app.example` | 200 |
| `POST`, only `Origin: http://app.example` (other scheme) | 200 |
| `POST`, only `Origin: https://evil.example` | 403 |
| `POST`, only `Origin: https://app.example:8443` (other port) | 403 |
| `POST`, only `Origin: null` | 403 |
| `POST`, neither header | 200 |
| Go `http.Post` to an `httptest.NewServer` over loopback (server saw `SFS="" Origin=""`) | 200 |

The 403 bodies are the two error texts of §3; the zero value `var z http.CrossOriginProtection` also returned 403 for a cross-site `POST` ✅[^lab].

### 4.2 Trusted origins

`AddTrustedOrigin` accepted `https://partner.example` and `https://partner.example:8443`, and returned errors for `partner.example` (`scheme is required`) and for `https://partner.example/` and `https://partner.example/path` (`path, query, and fragment are not allowed`) ✅[^lab]. With `https://partner.example` and `:8443` trusted, cross-site `POST` requests got:

| `Origin` sent | Status |
|---|---|
| `https://partner.example` | 200 |
| `https://partner.example:8443` | 200 |
| `https://partner.example/` | 403 |
| `http://partner.example` | 403 |
| `https://evil.example` | 403 |
| `https://partner.example` with no `Sec-Fetch-Site` | 200 |

### 4.3 Bypass patterns

Patterns `/webhook/`, `POST /hooks/{id}` and `api.example/callback`; every request cross-site with a foreign `Origin` ✅[^lab]:

| Request | Status | Why |
|---|---|---|
| `POST /webhook/github`, `POST /webhook/` | 200 | Direct match of the subtree pattern |
| `POST /webhook` | 403 | The mux would redirect to `/webhook/` |
| `POST /webhook/./x`, `POST /a/../webhook/x` | 403 | The mux would clean the path and redirect |
| `POST /hooks/42` | 200 | Method and wildcard match |
| `PUT /hooks/42` | 403 | Pattern is `POST` only |
| `POST /callback` with `Host: api.example` | 200 | Host pattern matches |
| `POST /callback` with `Host: app.example` | 403 | Host differs |

Adding `/webhook/` a second time panicked with `conflicts with pattern "/webhook/"`, and `/bad/{x` panicked with `bad wildcard segment (must end with '}')` ✅[^lab], as the doc comment says ✅[^pkg].

### 4.4 Deny handler

With `SetDenyHandler` writing 418, a cross-site `POST` got 418 `custom deny` and a same-origin `POST` 200; calling `Check` on a cross-site request returned the error and left the call count at 1; after `SetDenyHandler(nil)` the response was 403 again ✅[^lab].

## 5. Reference & invariants

| API | Behaviour |
|---|---|
| `NewCrossOriginProtection()` | Returns an empty guard; the zero value is equally valid ✅[^pkg] |
| `AddTrustedOrigin(origin) error` | Exact `Origin` match; needs scheme and host; rejects path (even `/`), query and fragment; safe to call concurrently, applies to future requests ✅[^pkg] ✅[^csrf-src] |
| `AddInsecureBypassPattern(pattern)` | `ServeMux` syntax and precedence; only direct matches; panics on conflict or bad syntax ✅[^pkg] |
| `SetDenyHandler(h)` | Handler for rejected requests; default 403; not used by `Check` ✅[^pkg]. `nil` restores the default ✅[^csrf-src] ✅[^lab] (the doc comment does not mention `nil`; corrected on 2026-12-04: this was footnoted to the package docs only) |
| `Check(req) error` | The decision of §3, no side effects ✅[^csrf-src] |
| `Handler(h) Handler` | Middleware wrapping `h` ✅[^pkg] |

Invariants: safe methods are never checked; `Sec-Fetch-Site` decides whenever present; exemptions are only consulted on a would-be rejection ✅[^csrf-src].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or trap | What is true |
|---|---|
| "Same-site is safe" | `same-site` (another subdomain of the same site) got 403; only `same-origin` and `none` pass ✅[^lab] |
| "The guard compares `Origin` when `Sec-Fetch-Site` is present" | It does not: `same-origin` plus a foreign `Origin` got 200 ✅[^lab] ✅[^csrf-src] |
| "The fallback checks the scheme" | It compares host and port only; `http://app.example` passed for `Host: app.example`. The source names HSTS as the mitigation ✅[^lab] ✅[^csrf-src] |
| "A trusted origin may end with a slash" | `AddTrustedOrigin("https://partner.example/")` returns an error, and an `Origin` header with a slash does not match ✅[^lab] |
| "Bypass `/webhook/` covers `/webhook`" | No: the mux would redirect, so it is not exempt ✅[^lab] ✅[^pkg] |
| "It protects `GET` handlers that change state" | No: safe methods always pass, so state changes on `GET` stay exposed ✅[^pkg] |
| "It blocks non-browser attackers" | Requests with neither header pass; authenticate API clients separately ✅[^pkg] ✅[^lab] |
| Tokens versus this guard | Tokens also work in browsers that send neither header, but need server state or a signed cookie and form changes; this guard needs none and relies on modern browsers sending `Sec-Fetch-Site` or `Origin` ⚠️ unverified (analysis, ours) |

## References
- `research/go/csrf-cross-origin-protection-2026-12-04/` — lab of 2026-12-04 in `golang:1.27.4` (index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64, `--network none`): `main.go`, `run.sh`, raw output `out/run.txt` (49 `httptest` cases in 50 result lines, then six curl requests to `server/main.go`), `go doc` text `godoc/crossoriginprotection.txt`. [^lab]
- [net/http/csrf.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/net/http/csrf.go) — Go team, 2026. Rank 1. Backs: Summary, §1, §2, §3, §5, §6 (the `Check` order, exemptions, error texts, scheme comment). [^csrf-src]
- [Package net/http: CrossOriginProtection](https://pkg.go.dev/net/http#CrossOriginProtection) — Go team, go1.27.4 (added in go1.25.0; also read as `go doc` output in the lab's `godoc/`). Rank 1. Backs: Summary, §2, §3, §4.3, §5, §6. [^pkg]
- [Package net/http: ServeMux](https://pkg.go.dev/net/http#ServeMux) — Go team, go1.27.4. Rank 1. Backs: §3 (trailing-slash redirect, path cleaning). [^mux]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: Summary (new in 1.25, Fetch metadata, no tokens or cookies, origin and pattern bypasses). [^go125]

## Related
- `go/standard-library/csrf-and-cross-origin-protection.md` — the how-to distilled from this deep dive.
- `go/standard-library/net-http.md` — handlers, middleware and `ServeMux` patterns.
- `go/best-practices/security.md` — `GB-X8`, the review rule for unprotected state-changing endpoints.
