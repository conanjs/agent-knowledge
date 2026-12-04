---
schema: knowledge-doc/v1
type: concept
topic: dotnet/app-model
status: draft
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12)", "CORS, antiforgery, HTTPS policy, Data Protection, cookie authentication and user secrets from the Microsoft.AspNetCore.App 10.0.12 shared framework", "lab: Windows 11 x64 native, offline, HTTP-level checks (no browser)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [dotnet/app-model/web-security-deep-dive.md]
tags: [dotnet, aspnet-core, security, cors, antiforgery, csrf, https-redirection, hsts, data-protection, user-secrets]
ranked-sources: true
---

# ASP.NET Core web security middleware: CORS, antiforgery, HTTPS and HSTS, Data Protection, user secrets

## Summary
**TL;DR:** CORS (Cross-Origin Resource Sharing) decides which other sites' pages may *read* a response; it never stops the server from running a request ✅[^cors] ✅[^lab]. Antiforgery makes a form post prove it came from your own page with a cookie-plus-token pair; minimal API form endpoints answer `400` without it ✅[^csrf] ✅[^lab]. `UseHttpsRedirection` and `UseHsts` move browsers to HTTPS and keep them there, but only when an HTTPS port is known and only for non-loopback hosts ✅[^https] ✅[^lab]. Data Protection holds the keys behind auth cookies and antiforgery tokens: lose the key folder or change the content root and every earlier cookie stops decrypting ✅[^dpkeys] ✅[^dpconfig] ✅[^lab]. User secrets keep development secrets out of the repo in a plain JSON file that is read only in `Development` ✅[^secrets] ✅[^lab].
**Use this when:** you configure these five protections in an ASP.NET Core app, or debug a CORS error, a `400`/`500` on a form post, a missing redirect or HSTS header, users signed out after a restart, or a configuration value from the wrong source.
**Not this doc:** every lab request, the preflight matrix and the five restart cases → `dotnet/app-model/web-security-deep-dive.md`; CORS order against authentication and `401` → `dotnet/app-model/authentication-and-authorization.md`; cryptography, injection and path rules in code → `dotnet/best-practices/secure-coding.md`.

## Problem
- A browser shows "blocked by CORS policy", yet the server log shows the request ran, and the data was changed.
- A team adds `AllowAnyOrigin().AllowCredentials()` to fix a CORS error and the app no longer starts.
- A form post that worked returns `400`, or every form endpoint returns `500` after a refactor of `Program.cs`.
- An API behind HTTPS still answers on HTTP, or HSTS never appears in tests.
- After a container restart or a new deployment slot, every user is signed out.
- A secret set with `dotnet user-secrets` is ignored.

## Mental model
**Analogy:** a bank branch. CORS is the sign telling partner companies' couriers whether they may carry documents back out; the teller still processes every slip handed in. Antiforgery is a two-part ticket: half in your pocket (cookie), half on your form (token). HTTPS redirection is the guard walking you to the main entrance; HSTS is the sticker saying "always use the main entrance". Data Protection is the safe with the seal stamp: swap the safe and old seals cannot be checked. User secrets are notes in a drawer at home, never brought to the branch.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```text
CORS    GET /api/specific  Origin: https://evil.example → 200 body "specific", no Access-Control-Allow-Origin
CSRF    POST /todo (form) without token                → 400;  with cookie + __RequestVerificationToken → 200
HTTPS   GET http://127.0.0.1:…/                        → 307 Location: https://127.0.0.1:51003/
HSTS    GET https://… Host: www.seclab.test            → Strict-Transport-Security: max-age=2592000
DP      restart with a new, empty key folder           → old cookie: "Unprotect ticket failed"
Config  Development: Lab:Key from secrets.json; Lab__Key environment variable set → the variable wins
```

## How it works
Actors: the browser, the middleware in order (`UseHsts`, `UseHttpsRedirection`, `UseRouting`, `UseCors`, `UseAuthentication`, `UseAuthorization`, `UseAntiforgery`), the endpoint, the Data Protection key ring, and the configuration providers.

1. **HTTPS first.** `UseHttpsRedirection` answers an HTTP request with `307` to the HTTPS port from `HttpsPort`, `ASPNETCORE_HTTPS_PORT`/`https_port`, or the server's own addresses ✅[^https]; with no port it logs "Failed to determine the https port for redirect." and serves HTTP ✅[^https] ✅[^lab]. The `Location` keeps the request's host and path ✅[^lab].
2. **HSTS.** `UseHsts` adds `Strict-Transport-Security` (default `max-age` 30 days) to HTTPS responses only, skipping `localhost`, `127.0.0.1` and `[::1]` ✅[^https] ✅[^lab].
3. **CORS.** `UseCors` sits after `UseRouting` and before `UseAuthorization` ✅[^cors]. For a request with an `Origin` that a policy allows, it adds `Access-Control-Allow-Origin` (and `Access-Control-Allow-Credentials` if allowed); for any other origin it adds nothing and the endpoint still runs ✅[^cors] ✅[^lab]. For a preflight `OPTIONS` it answers `204` itself: with the allowed origin, methods, headers and max-age ✅[^cors] ✅[^lab], or, for an origin not allowed, with no CORS headers ✅[^cors] ✅[^lab]. The browser compares and decides ✅[^cors].
4. **Antiforgery.** `GetAndStoreTokens` issues a cookie (`.AspNetCore.Antiforgery.<suffix>`, `SameSite=Strict`, `HttpOnly`) and a request token for the form field `__RequestVerificationToken` or header `RequestVerificationToken` ✅[^csrf] ✅[^lab]. `UseAntiforgery` checks `POST`, `PUT` and `PATCH` requests to endpoints with antiforgery metadata, which minimal API form binding adds; it records the result and does not short-circuit, and the form binding then rejects an invalid request with `400` ✅[^csrf] ✅[^lab].
5. **Data Protection.** Cookie authentication encrypts its ticket with the current key, so the cookie dies with the key ✅[^dpkeys] ✅[^lab]; antiforgery tokens use the same key ring: after a restart with a new, empty key folder and the same content root, the old antiforgery cookie and token got `400` on a minimal API form post, with "The antiforgery token could not be decrypted." and an inner "The key {…} was not found in the key ring." ✅[^rerun] (`t200-rerun/out/n2-afdp.txt:57–60`). (Settled on 2026-12-04 by the T-200 re-run: this read "(not tested here)", marked unverified.) Keys live 90 days, and retired keys still decrypt as long as they stay on the system ✅[^dpkeys]. Without configuration, keys go to the user profile (DPAPI (Windows Data Protection API)-encrypted on Windows) or, with no profile, stay in memory and die with the process ✅[^dpkeys]. Payloads are bound to an application discriminator, by default the content root path ✅[^dpconfig] ✅[^lab].
6. **User secrets.** In `Development`, `WebApplication.CreateBuilder` reads `%APPDATA%\Microsoft\UserSecrets\<UserSecretsId>\secrets.json` after the `appsettings` files and before environment variables and the command line ✅[^secrets] ✅[^lab].

## Worked example
A shop's browser app on `https://app.example` calls its API; the API signs users in with a cookie and runs in a container. One run of each concern in the lab ✅[^lab]:

| Step | Request | Result | Why |
|---|---|---|---|
| 1 | `GET http://api/` | `307` to `https://…:51003/` | HTTPS port discovered from the server's endpoints |
| 2 | Preflight `OPTIONS /api/specific` from `https://app.example`, `PUT`, `content-type` | `204`, allow origin, `PUT`, `content-type`, `Access-Control-Max-Age: 600` | Policy allows all three |
| 3 | Same preflight from `https://evil.example` | `204`, no CORS headers | Origin not allowed; the browser will not send the `PUT` ✅[^cors] |
| 4 | `GET` from `https://evil.example` | `200` with the body, no CORS header | The server ran it; only the browser hides it |
| 5 | Form `POST /todo` with cookie and token | `200 saved milk` | Pair matches |
| 6 | Same post without the token | `400` (Production: empty body, debug log) | Form binding refused before the handler |
| 7 | Container restarted with a new, empty key folder; old auth cookie sent | `302` to `/Account/Login`, log "Unprotect ticket failed" | The key that sealed the cookie is gone |
| 8 | Same restart with the key folder kept (volume) | `200 hello alice` | Same key ring and discriminator |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `AllowAnyOrigin().AllowCredentials()` as a named policy | App fails at start: `InvalidOperationException` ✅[^lab] | "The CORS protocol does not allow specifying a wildcard (any) origin and credentials at the same time." ✅[^lab]; the CORS spec forbids `*` with credentials ✅[^cors] |
| Same, inside `RequireCors(p => …)` | Throws at the `RequireCors` call; the endpoint stays mapped and answers with no CORS headers ✅[^lab] | The inline policy is built when the endpoint is mapped ✅[^requirecors]: `RequireCors(Action<CorsPolicyBuilder>)` runs the delegate and calls `CorsPolicyBuilder.Build()` inside the call, and only then adds the convention that attaches the policy; `Build()` throws for any origin plus credentials, so the throw comes before the convention is added and the endpoint keeps no CORS metadata ✅[^requirecors]. (Settled on 2026-12-04 by T-201 from the ASP.NET Core v10.0.12 source, excerpts `research/_audit/t201-sources-2026-12-04/dotnet/cors-02-RequireCors.txt` to `cors-04-Resources-resx.txt`: this cell read "The inline policy is built when the endpoint is mapped (analysis, ours)", marked unverified.) |
| `SetIsOriginAllowed(_ => true).AllowCredentials()` | Echoes any origin with credentials ✅[^lab] | Allowed by the code, insecure per the docs ✅[^cors] |
| `WithOrigins("https://app.example/")` | Never matches ✅[^cors] ✅[^lab] | Trailing slash |
| Preflight for a method or header outside the policy | `204` listing only the allowed values ✅[^lab] | The docs describe this case as `204` with no CORS headers ✅[^cors]; in 10.0.12 the browser does the comparison ✅[^lab] |
| `https://*.example.com` with wildcard subdomains | Matches `https://api.example.com`, not `https://example.com` or `http://api.example.com` ✅[^lab] | Wildcard covers subdomains of that scheme ✅[^cors] |
| JSON body or `DisableAntiforgery()` | Not validated, `200` ✅[^lab] | Only form-binding or marked endpoints carry the metadata ✅[^csrf] |
| `DELETE` with a form body | Not validated, `200` ✅[^lab] | Only `POST`, `PUT`, `PATCH` ✅[^csrf] |
| `UseAntiforgery()` missing | `500`: "contains anti-forgery metadata, but a middleware was not found" ✅[^lab] | Registering the services does not add the middleware ✅[^csrf] |
| Antiforgery failure in Development | `400` with the exception text in the body ✅[^lab] | Developer exception page ✅[^csrf] |
| No HTTPS port known | No redirect, one warning ✅[^https] ✅[^lab] | Nothing to redirect to |
| HSTS on `localhost` or over HTTP | No header ✅[^https] ✅[^lab] | Excluded hosts; the header is only valid over HTTPS ✅[^lab] |
| Same key folder, different content root | Cookie fails; `Unprotect`: "The payload was invalid." ✅[^lab] | Discriminator differs ✅[^dpconfig] |
| `PersistKeysToFileSystem` alone | Warning; master key stored as plain XML ✅[^lab] | A specific repository disables automatic encryption at rest ✅[^dpkeys] |
| Secret set, app in Production | Not read ✅[^lab] | User secrets load only in `Development` ✅[^secrets] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Named CORS policy on chosen endpoints (`RequireCors`, `[EnableCors]`) | Narrowest exposure ✅[^cors] | One more place to keep in sync |
| Default CORS policy for all endpoints | Simple ✅[^cors] | Every endpoint is readable by those origins |
| Automatic antiforgery for form endpoints | No code per endpoint ✅[^csrf] | JSON APIs with cookies stay uncovered ✅[^lab] |
| Redirect HTTP to HTTPS | Browsers land on HTTPS ✅[^https] | Unsafe for APIs; breaks preflights ✅[^https] ✅[^cors] |
| Not listening on HTTP (APIs) | Nothing leaves over HTTP ✅[^https] | Clients must use HTTPS from the start |
| Keys in a volume or external store | Sessions survive restarts and scale-out ✅[^dpkeys] ✅[^lab] | Must protect keys at rest yourself ✅[^dpkeys] |
| User secrets | Out of the repo, zero setup ✅[^secrets] | Plain text, one machine, development only ✅[^secrets] |

## Takeaways
- Never combine `AllowCredentials()` with any-origin or echo-any-origin CORS policies; list origins explicitly. [rule-candidate]
- Treat CORS as a browser read permission, not access control: authorize every endpoint on the server. [rule-candidate]
- Persist Data Protection keys to a volume or external store, protect them at rest, and set `SetApplicationName` when instances' content roots differ. [rule-candidate]
- Call `UseAntiforgery()` whenever endpoints bind forms, and protect cookie-authenticated JSON endpoints separately (analysis, ours) ⚠️ unverified.
- For APIs, stop listening on HTTP instead of redirecting; use HSTS for browser apps outside development.
- Keep user secrets for development; production secrets come from environment variables or a secret store.

## Verification status
- Verified: 88 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-04

## References
- `research/dotnet/web-security-2026-12-04/` ([README](../../../research/dotnet/web-security-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, offline; project `SecLab` and `run-windows.ps1`; outputs `out-cors.txt`, `out-antiforgery.txt`, `out-https.txt`, `out-dp.txt`, `out-user-secrets.txt`, `out-options.txt`. [^lab]
- `research/dotnet/web-security-2026-12-04/t200-rerun/` ([README](../../../research/dotnet/web-security-2026-12-04/t200-rerun/README.md)) — T-200 re-run of 2026-12-04 on the same machine, SDK and runtime, offline: an antiforgery cookie and token from run 1 posted to a restarted run 2, with the key folder kept or replaced; output `out/n2-afdp.txt`. Backs: How it works 5 (antiforgery and the key ring). [^rerun]
- `dotnet/app-model/web-security-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [Enable Cross-Origin Requests (CORS) in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/cors?view=aspnetcore-10.0) — Microsoft, 2026-05-12 (updated 2026-11-16). Rank 1. Backs: Summary, How it works 3, Worked example, Edge cases, Trade-offs. [^cors]
- [Prevent Cross-Site Request Forgery (XSRF/CSRF) attacks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery?view=aspnetcore-10.0) — Microsoft, 2026-10-26 (updated 2026-11-11). Rank 1. Backs: Summary, How it works 4, Edge cases, Trade-offs. [^csrf]
- [Enforce HTTPS in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/enforcing-ssl?view=aspnetcore-10.0) — Microsoft, 2026-10-27 (updated 2026-11-02). Rank 1. Backs: Summary, How it works 1–2, Edge cases, Trade-offs. [^https]
- [Data Protection key management and lifetime in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/default-settings?view=aspnetcore-10.0) — Microsoft, 2016-10-14 (updated 2026-11-18). Rank 1. Backs: Summary, How it works 5, Edge cases, Trade-offs. [^dpkeys]
- [Configure ASP.NET Core Data Protection](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/overview?view=aspnetcore-10.0) — Microsoft, 2025-10-08 (updated 2026-11-02). Rank 1. Backs: Summary, How it works 5, Edge cases. [^dpconfig]
- [CorsEndpointConventionBuilderExtensions.cs, v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/Middleware/CORS/src/Infrastructure/CorsEndpointConventionBuilderExtensions.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: Edge cases (`RequireCors(Action<CorsPolicyBuilder>)` calls `Build()` at line 60, before `builder.Add` at lines 62–65; `CorsPolicyBuilder.Build()` throws `InvalidOperationException(Resources.InsecureConfiguration)` for any origin plus credentials, `CorsPolicyBuilder.cs` lines 228–236, message in `Resources.resx` lines 120–122); excerpts `research/_audit/t201-sources-2026-12-04/dotnet/cors-02-RequireCors.txt`, `cors-03-CorsPolicyBuilder-Build.txt`, `cors-04-Resources-resx.txt`. [^requirecors]
- [Safe storage of app secrets in development in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/app-secrets?view=aspnetcore-10.0) — Microsoft, 2026-05-13 (updated 2026-11-02). Rank 1. Backs: Summary, How it works 6, Edge cases, Trade-offs. [^secrets]

## Related
- `dotnet/app-model/web-security-deep-dive.md` — every lab request, the preflight matrix and the five restart cases.
- `dotnet/app-model/authentication-and-authorization.md` — cookie and JWT (JSON Web Token) schemes, and CORS order against authentication.
- `dotnet/app-model/aspnet-core-pipeline.md` — middleware order.
- `dotnet/app-model/host-configuration-options-and-logging.md` — configuration providers and precedence.
- `dotnet/best-practices/secure-coding.md` — code-level security practices.
