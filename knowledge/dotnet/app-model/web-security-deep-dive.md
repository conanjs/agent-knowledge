---
schema: deep-dive/v1
topic: dotnet/app-model
status: draft
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12) with CORS, antiforgery, HTTPS policy, Data Protection, cookie authentication and user secrets from the Microsoft.AspNetCore.App 10.0.12 shared framework", "lab: Windows 11 x64 native, offline, HTTP-level checks (no browser)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: dotnet/app-model/web-security-middleware.md, on: 2026-12-04 }
tags: [dotnet, aspnet-core, security, cors, preflight, antiforgery, csrf, https-redirection, hsts, data-protection, key-ring, user-secrets, configuration]
ranked-sources: true
---

# ASP.NET Core web security middleware: deep dive

## Summary
**TL;DR:** Five ASP.NET Core features guard the HTTP boundary, each against a different mistake. CORS (Cross-Origin Resource Sharing) only tells the *browser* which other sites may read a response; the server still runs every request, allowed or not ✅[^cors] ✅[^lab]. Antiforgery stops a forged form post: a minimal API that binds a form answers `400` unless the request carries both the antiforgery cookie and the matching token ✅[^csrf] ✅[^lab]. `UseHttpsRedirection` sends `307` to the HTTPS port it can find, and `UseHsts` adds `Strict-Transport-Security` only to HTTPS responses for non-loopback hosts ✅[^https] ✅[^lab]. Data Protection encrypts cookies and tokens with a key ring; a restart with a new, empty key folder or a different content root makes every earlier cookie unreadable ✅[^dpkeys] ✅[^dpconfig] ✅[^lab]. User secrets are a plain JSON file outside the repo, loaded only in `Development`, below environment variables and the command line ✅[^secrets] ✅[^lab].
**Use this when:** a browser reports a CORS error, a form post returns `400` or `500`, HTTPS redirects or HSTS headers do not appear, users are signed out after a deploy or container restart, or a secret value comes from the wrong configuration source.
**Depth:** the CORS policy model and 21 requests (simple, preflight, credentials, wildcard and trailing-slash origins, the any-origin-plus-credentials error); antiforgery tokens, which endpoints are validated, failure results in Production and Development, and the missing-middleware `500`; HTTPS redirection port discovery and HSTS exclusions; Data Protection key storage, encryption at rest, the application discriminator, and five restart cases; user secrets storage and configuration precedence. Code-level security (cryptography, injection, paths) is in `dotnet/best-practices/secure-coding.md`.

## 1. Mental model

**Analogy:** a bank branch.
- **CORS** is the sign on the door saying which partner companies' couriers may *take documents back out*. The teller still processes whatever slip a courier hands in; the sign only tells the courier's company (the browser) whether it may read the answer.
- **Antiforgery** is the paired ticket: the branch hands you half a ticket (cookie) and writes the other half on your form (token). A form that arrives by post from somewhere else lacks the matching half and is refused.
- **HTTPS redirection and HSTS (HTTP Strict Transport Security)** are the guard who walks you from the side door to the secure main entrance, and the sticker on your card saying "always use the main entrance next time".
- **Data Protection** is the safe holding the stamp used to seal every document. Replace the safe with an empty one and every sealed document issued before becomes unreadable.
- **User secrets** is a drawer in your desk at home: handy while you practise, never shipped to the branch.

| Term | Plain meaning | Example |
|---|---|---|
| Origin | Scheme + host + port ✅[^cors] | `https://app.example` and `http://app.example` differ |
| Preflight | An `OPTIONS` request a browser sends before a non-simple cross-origin request ✅[^cors] | `Access-Control-Request-Method: PUT` |
| CSRF (cross-site request forgery) | Another site makes the user's browser send an authenticated request ✅[^csrf] | A hidden form posting to `/transfer` |
| Key ring | The set of Data Protection keys an app can use ✅[^dpkeys] | `key-<guid>.xml` files |
| Application discriminator | A value that keeps apps sharing one key ring from reading each other's payloads ✅[^dpconfig] | The content root path, or `SetApplicationName("x")` |

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```text
GET  /api/specific  Origin: https://evil.example  → 200 body=specific, no Access-Control-Allow-Origin   (server ran it)
POST /todo [FromForm], cookie + __RequestVerificationToken → 200;  no token → 400
GET  http://…/        (UseHttpsRedirection)       → 307 Location: https://127.0.0.1:51003/
restart with a new empty key folder               → old auth cookie: "Unprotect ticket failed"
Development config: Lab:Key from secrets.json; with env var Lab__Key set → the env var wins
```

## 2. Concept architecture

```
 browser ──request──► Kestrel ─► UseHsts ─► UseHttpsRedirection ─► UseRouting ─► UseCors ─► UseAuthentication
                                  (HTTPS     (HTTP → 307/308)                    (preflight   ─► UseAuthorization ─► UseAntiforgery
                                   only)                                          answers,      (form endpoints)       │
                                                                                  headers)                            ▼
                                                                                                    endpoint (binds form → checks the
                                                                                                    antiforgery validation feature)
 Data Protection key ring ◄── used by: cookie authentication, antiforgery tokens, IDataProtector
   stored: file system / registry / external store; isolated by application discriminator
 Configuration: appsettings.json → appsettings.{Env}.json → secrets.json (Development) → environment variables → command line
```
The order of `UseCors` after `UseRouting` and before `UseAuthorization` comes from the CORS page ✅[^cors]; antiforgery after authentication and authorization from the CSRF page ✅[^csrf]; HSTS before redirection from the HTTPS page's sample ✅[^https]. How CORS interacts with `401` and the fallback policy is in `dotnet/app-model/authentication-and-authorization.md`.

## 3. How it works

### 3.1 CORS
1. The same-origin policy is the browser's; CORS lets a server relax it. It "relaxes security", the server runs the request, and the browser decides whether the page sees the response ✅[^cors].
2. `AddCors` registers policies; `UseCors()` applies the default policy or endpoint metadata; with no default policy and no `RequireCors`, `UseCors()` alone enables nothing ✅[^cors]. Lab: `AddCors()` + `UseCors()` on an endpoint without metadata sent no CORS header for the one origin tried, `https://app.example`, which the named policy would allow ✅[^lab]. Corrected on 2026-12-04: this said "for any origin"; `out-cors.txt` has a single request for this case.
3. **Simple request** from an allowed origin: `Access-Control-Allow-Origin: <origin>`; from any other origin: `200` with the body and no CORS header ✅[^lab]. A cross-origin `POST` (`text/plain`) to an endpoint with no policy ran twice on the server (`hits=1`, `hits=2`) ✅[^lab].
4. **Preflight** (`OPTIONS` with `Access-Control-Request-Method`) for an allowed origin, method and header: `204` with `Access-Control-Allow-Origin`, `-Methods`, `-Headers`, and `Access-Control-Max-Age: 600` from `SetPreflightMaxAge(10 min)` ✅[^cors] ✅[^lab].
5. Denied preflights in the lab ✅[^lab]:
   - origin not allowed → `204` with no CORS headers (as the docs say ✅[^cors]);
   - method mapped on the endpoint but not in the policy (`DELETE`), or a header not in the policy (`x-other`) → `204` **with** the CORS headers, listing only `PUT` and `content-type`; the browser compares and blocks. The docs describe a header not in `WithHeaders` as `204` without CORS headers ✅[^cors], so 10.0.12 differs from that text;
   - method not mapped at all (`PATCH`) → `404`; on an endpoint with no policy → `405`.
6. Origin matching: `WithOrigins("https://app.example/")` never matches (trailing slash) ✅[^cors] ✅[^lab]; `https://*.example.com` with `SetIsOriginAllowedToAllowWildcardSubdomains` matched `https://api.example.com`, not `https://example.com` nor `http://api.example.com` ✅[^cors] ✅[^lab].
7. Credentials: `WithOrigins(...).AllowCredentials()` returns the exact origin plus `Access-Control-Allow-Credentials: true` ✅[^cors] ✅[^lab]. `AllowAnyOrigin()` returns `*` ✅[^cors] ✅[^lab].
8. `AllowAnyOrigin().AllowCredentials()`: the docs call it insecure ✅[^cors]. In .NET 10 `CorsPolicyBuilder.Build()` throws `InvalidOperationException` ("The CORS protocol does not allow specifying a wildcard (any) origin and credentials at the same time…"): as a named policy the app failed at `StartAsync`; inside `RequireCors(p => …)` the call threw while mapping, and the endpoint stayed mapped with no CORS policy ✅[^lab].
9. `SetIsOriginAllowed(_ => true).AllowCredentials()` is accepted and echoes any origin with credentials (`https://evil.example`, `Access-Control-Allow-Credentials: true`); the docs call it insecure ✅[^cors] ✅[^lab].
10. `Vary: Origin` appeared for the wildcard and the echo-any policies, not for a single fixed origin or `*` ✅[^lab].

### 3.2 Antiforgery
1. `AddAntiforgery()` registers services; `UseAntiforgery()` adds the middleware; registering does not add it ✅[^csrf]. Order: after authentication and authorization ✅[^csrf].
2. Tokens: `IAntiforgery.GetAndStoreTokens` sets a cookie and returns a request token ✅[^csrf]. Lab defaults: cookie `.AspNetCore.Antiforgery.<suffix>`, `SameSite=Strict`, `HttpOnly`, `path=/`; form field `__RequestVerificationToken`; header `RequestVerificationToken` ✅[^csrf] ✅[^lab].
3. Validation runs only for endpoints with antiforgery metadata and methods `POST`, `PUT`, `PATCH` ✅[^csrf]. Minimal API endpoints that bind form data get that metadata and fail before the handler runs ✅[^csrf].
4. Lab, `POST /todo ([FromForm] string name)` ✅[^lab]:

   | Sent | Result |
   |---|---|
   | nothing | `400`, "The required antiforgery cookie … is not present." |
   | cookie only | `400`, "The required antiforgery request token was not provided in either form field … or header value …" |
   | token only | `400`, cookie not present |
   | cookie + token in the form | `200` |
   | cookie + token in the `RequestVerificationToken` header | `200` |

5. Failure output: in Production the `400` had an empty body and only a `Debug` log (`RequestDelegateFactory[9]`); in Development the developer exception page logged an `Error` and returned the `BadHttpRequestException` text in the `400` body ✅[^lab]. The docs say an exception is thrown in Development and a message is logged in Production ✅[^csrf].
6. Not validated ✅[^lab]: `DisableAntiforgery()` (`200`) ✅[^csrf]; a JSON body (`200`); `DELETE` with a form body (`200`, only POST/PUT/PATCH are checked ✅[^csrf]).
7. The middleware does not short-circuit ✅[^csrf]: an endpoint with `RequireAntiforgeryTokenAttribute` metadata and no form binding ran and saw `IAntiforgeryValidationFeature.IsValid = False` ✅[^lab].
8. Forgetting `UseAntiforgery()`: every endpoint with antiforgery metadata (form binding, the metadata attribute, even `DELETE`) returned `500` with `InvalidOperationException: Endpoint … contains anti-forgery metadata, but a middleware was not found…`; JSON and `DisableAntiforgery` endpoints still worked ✅[^lab].

### 3.3 HTTPS redirection and HSTS
1. Defaults: `HttpsRedirectionOptions.RedirectStatusCode = 307`, `HttpsPort = null`; `HstsOptions.MaxAge = 30 days`, `IncludeSubDomains = false`, `Preload = false`, excluded hosts `localhost`, `127.0.0.1`, `[::1]` ✅[^https] ✅[^lab].
2. Port discovery: `HttpsPort`, then `https_port` / `ASPNETCORE_HTTPS_PORT`, then the server's addresses ✅[^https]. Lab with HTTP and HTTPS endpoints: "Https port '51003' discovered from server endpoints", `307 Location: https://127.0.0.1:51003/` ✅[^lab].
3. No HTTPS port anywhere: warning "Failed to determine the https port for redirect." and the request is served over HTTP (`200`) ✅[^https] ✅[^lab].
4. The `Location` keeps the request's `Host` header and path: `Host: www.seclab.test` → `https://www.seclab.test:51003/`; with `HttpsPort = 443` and `308`: `GET /path?q=1` → `https://www.seclab.test/path?q=1` ✅[^lab].
5. HSTS: on HTTP, "The request is insecure. Skipping HSTS header."; on HTTPS for `127.0.0.1` or `localhost`, "The host … is excluded"; for `www.seclab.test`, `Strict-Transport-Security: max-age=2592000` ✅[^lab]. With `MaxAge = 365 days`, `IncludeSubDomains`, `Preload`: `max-age=31536000; includeSubDomains; preload` ✅[^lab]. The docs advise against `UseHsts` in development because browsers cache it ✅[^https].
6. APIs: do not listen on HTTP (or close with `400`) rather than redirect, and do not use `RequireHttpsAttribute`, since API clients may send data over HTTP before following a redirect ✅[^https]. A redirected CORS preflight fails in the browser with `ERR_INVALID_REDIRECT` ✅[^cors].

### 3.4 Data Protection
1. Default key storage: Azure App Service `%HOME%\ASP.NET\DataProtection-Keys`; else the user profile `%LOCALAPPDATA%\ASP.NET\DataProtection-Keys` (DPAPI (Windows Data Protection API)-encrypted on Windows); else, under IIS (Internet Information Services), a registry key in HKLM (`HKEY_LOCAL_MACHINE`); else in memory only, lost when the process ends ✅[^dpkeys].
2. In Docker, keys belong in a volume or an external store ✅[^dpkeys].
3. Pointing to a specific repository turns off automatic encryption at rest ✅[^dpkeys]. Lab: `PersistKeysToFileSystem` alone logged `No XML encryptor configured. Key {…} may be persisted to storage in unencrypted form.` and stored the master key in a plain `<value>` element; with `ProtectKeysWithDpapi()` the key file held `encryptedSecret` with `DpapiXmlDecryptor` and no warning ✅[^lab].
4. Keys live 90 days ✅[^dpkeys]: a key created 2026-12-03 18:38 UTC (Coordinated Universal Time) expires 2027-03-03 18:38 UTC ✅[^lab].
5. Isolation: by default apps are isolated by content root path; `SetApplicationName` with the same value lets apps share payloads ✅[^dpconfig]. Lab: `ApplicationDiscriminator` was the content root with a trailing `\` (`…\rootA\`), or `seclab` after `SetApplicationName("seclab")` ✅[^dpconfig] ✅[^lab].
6. Five restarts (run 1 signs in and protects a string; run 2 reads them) ✅[^lab]:

   | Case | Auth cookie in run 2 | `Unprotect` in run 2 |
   |---|---|---|
   | D1 new, empty key folder (container without a volume) | "Unprotect ticket failed", `302` to `/Account/Login` | `CryptographicException`: "The key {d3ea283e-…} was not found in the key ring." |
   | D2 same key folder (volume) | `200 hello alice` | `secret from run 1` |
   | D3 same folder, other content root | failed, `302` | "The payload was invalid." |
   | D4 same as D3 plus `SetApplicationName("seclab")` both runs | `200` | works |
   | D5 same folder, `ProtectKeysWithDpapi()` | `200` | works |

### 3.5 User secrets and configuration precedence
1. `dotnet user-secrets init` adds `<UserSecretsId>`; secrets go to `%APPDATA%\Microsoft\UserSecrets\<id>\secrets.json` (`~/.microsoft/usersecrets/<id>/secrets.json` on Linux and macOS) ✅[^secrets]. Lab: `set Lab:Key` wrote `{ "Lab:Key": "from user secrets" }` there ✅[^lab].
2. The file is not encrypted and is for development only ✅[^secrets].
3. `WebApplication.CreateBuilder` adds the user secrets source only in `Development` ✅[^secrets]. Lab: Production read `from appsettings.json`; Development read `from user secrets` ✅[^lab].
4. Order observed in Development (later wins): `appsettings.json`, `appsettings.Development.json`, `SecLab.settings.json`, `SecLab.settings.Development.json`, `secrets.json`, environment variables, command line ✅[^lab]. Environment variables override earlier sources ✅[^secrets]; `Lab__Key` beat the secret, and `--Lab:Key=` beat both ✅[^lab]. The `<AppName>.settings.json` and `<AppName>.settings.<Environment>.json` sources come from the .NET 10 host defaults, which add them after the `appsettings` files when the application name is not empty ✅[^hostdefaults]. Corrected on 2026-12-04: this was marked ⚠️ unverified ("not on the cited pages, seen in `out-user-secrets.txt` only"); the host's source code now backs it.

## 4. Worked examples

### 4.1 A browser app on `https://app.example` calling an API cross-origin (lab `out-cors.txt` ✅[^lab])
Policy: `WithOrigins("https://app.example").WithMethods("PUT").WithHeaders("content-type").SetPreflightMaxAge(10 min)`. ACRM = `Access-Control-Request-Method`, ACRH = `Access-Control-Request-Headers`.

| Step | Request | Response | Browser outcome |
|---|---|---|---|
| 1 | `OPTIONS /api/specific`, `Origin: https://app.example`, `ACRM: PUT`, `ACRH: content-type` | `204`, allow origin, `PUT`, `content-type`, max-age 600 | Sends the `PUT` (docs ✅[^cors]) |
| 2 | Same with `ACRM: DELETE` | `204`, allow methods `PUT` only | Blocks: `DELETE` not listed ✅[^fetch]. The response passes the CORS check, since its `Access-Control-Allow-Origin` is the request's origin ✅[^lab] (`out-cors.txt:22`) ✅[^fetch]; but `DELETE` is neither in `Access-Control-Allow-Methods` nor a CORS-safelisted method (`GET`, `HEAD`, `POST`), so the Fetch standard's CORS-preflight fetch returns a network error and the `DELETE` itself is never sent ✅[^fetch]. Settled from the standard, not from a browser run. (Settled on 2026-12-04 by T-201, excerpt `research/_audit/t201-sources-2026-12-04/dotnet/cors-01-fetch-preflight.txt`: this cell read "Blocks: `DELETE` not listed", marked unverified ("no browser run").) |
| 3 | `GET` from `https://evil.example` | `200`, body, no allow-origin | Page cannot read it ✅[^cors]; the server still ran it ✅[^lab] |

### 4.2 Lost sign-ins after a container restart (lab `out-dp.txt`, D1 and D2 ✅[^lab])
Run 1 issues `.AspNetCore.Cookies` (324 characters) with key `d3ea283e-…`. Run 2 starts with an empty key folder, creates key `2a0438c3-…`, and cannot read the cookie: the user is sent to the login page. With the folder kept (D2), run 2 reads the same cookie and answers `hello alice`.

## 5. Reference & invariants

| Setting | Default | Source |
|---|---|---|
| CORS policy (`new CorsPolicy()`) | no origins, methods or headers; no credentials; no max-age | ✅[^lab] |
| Antiforgery form field / header | `__RequestVerificationToken` / `RequestVerificationToken` | ✅[^csrf] ✅[^lab] |
| Antiforgery cookie | `.AspNetCore.Antiforgery.<suffix>`, `SameSite=Strict`, `HttpOnly`, `SecurePolicy=None` | ✅[^lab] |
| Antiforgery methods validated | `POST`, `PUT`, `PATCH` | ✅[^csrf] ✅[^lab] |
| `HttpsRedirectionOptions` | `307`, port discovered | ✅[^https] ✅[^lab] |
| `HstsOptions` | 30 days, no subdomains, no preload, loopback excluded | ✅[^https] ✅[^lab] |
| Data Protection key lifetime | 90 days | ✅[^dpkeys] ✅[^lab] |
| Data Protection algorithms | AES-256-CBC (Advanced Encryption Standard) + HMACSHA256 (hash-based message authentication code) | ✅[^dpkeys] |
| Application discriminator | content root path (trailing separator) | ✅[^dpconfig] ✅[^lab] |
| User secrets | `%APPDATA%\Microsoft\UserSecrets\<id>\secrets.json`, Development only | ✅[^secrets] ✅[^lab] |

Invariants:
- CORS never stops the server from running a request ✅[^cors] ✅[^lab].
- A form-binding minimal API endpoint never runs without a valid antiforgery pair while `UseAntiforgery` is in place ✅[^csrf] ✅[^lab].
- HSTS is never sent over HTTP ✅[^lab].
- A payload can be read only with the key that protected it and the same discriminator ✅[^dpconfig] ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "CORS protects my API" | It only controls what a browser page may read; any client gets the response ✅[^cors] ✅[^lab] |
| "A disallowed origin gets an error status" | It gets `200` and the body, without CORS headers ✅[^lab] |
| "A denied preflight never carries CORS headers" | For a disallowed origin, true ✅[^cors] ✅[^lab]; for a disallowed method or header the lab saw `204` with the allowed lists, and the browser does the comparison ✅[^lab] |
| `AllowAnyOrigin` + `AllowCredentials` | The docs: insecure, invalid response ✅[^cors]. .NET 10: an exception at startup or at mapping ✅[^lab] |
| `SetIsOriginAllowed(_ => true)` + credentials as a workaround | Accepted, and it lets any site read credentialed responses ✅[^cors] ✅[^lab] |
| Origins with a trailing slash | Never match ✅[^cors] ✅[^lab] |
| "Antiforgery covers JSON APIs" | JSON bodies were not validated ✅[^lab]; protect cookie-authenticated JSON APIs another way (analysis, ours) ⚠️ unverified |
| Forgetting `UseAntiforgery()` | Form endpoints answer `500` ✅[^lab] |
| A `DELETE` with a form body | Not validated ✅[^csrf] ✅[^lab] |
| HTTPS redirect in an API | Clients may send secrets over HTTP first; stop listening on HTTP ✅[^https] |
| Redirect when no HTTPS port is known | Silently none, one warning ✅[^https] ✅[^lab] |
| Testing HSTS on `localhost` | Excluded by default ✅[^https] ✅[^lab] |
| Keys in the container's file system | Lost on recreate; auth cookies stop decrypting ✅[^dpkeys] ✅[^lab]; antiforgery tokens too: after a restart with a new, empty key folder (same content root, same antiforgery cookie name), the cookie and token from run 1 got `400` on a minimal API form post, and the validation feature reported `AntiforgeryValidationException: The antiforgery token could not be decrypted.` with the inner `CryptographicException: The key {…} was not found in the key ring.`; with the key folder kept, the same pair got `200`, and a fresh pair from the new run also got `200` ✅[^rerun] (`t200-rerun/out/n2-afdp.txt:18–31, 52–67`). (Settled on 2026-12-04 by the T-200 re-run: this read "antiforgery tokens likely too (not tested)", marked unverified.) |
| Two instances behind a load balancer with different content roots | Cannot read each other's cookies without `SetApplicationName` ✅[^dpconfig] ✅[^lab] |
| `PersistKeysToFileSystem` alone | Keys stored unencrypted ✅[^dpkeys] ✅[^lab] |
| Deleting old keys | Data protected with them is lost for good ✅[^dpkeys] |
| User secrets as a vault | Plain JSON, development only ✅[^secrets] |
| A secret "ignored" in Development | An environment variable or command-line value overrides it ✅[^secrets] ✅[^lab] |

## References
- `research/dotnet/web-security-2026-12-04/` ([README](../../../research/dotnet/web-security-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, `Microsoft.AspNetCore.App` 10.0.12, offline: project `SecLab`, `run-windows.ps1`; outputs `out-options.txt`, `out-cors.txt`, `out-antiforgery.txt`, `out-https.txt`, `out-dp.txt`, `out-user-secrets.txt`. [^lab]
- `research/dotnet/web-security-2026-12-04/t200-rerun/` ([README](../../../research/dotnet/web-security-2026-12-04/t200-rerun/README.md)) — T-200 re-run of 2026-12-04 on the same machine, SDK and runtime (`dotnet --info` identical to the lab's), offline: `SecLab` with an added `afdp` mode (antiforgery cookie and token from run 1 posted to a restarted run 2, key folder kept or replaced), `run-t200.ps1`; output `out/n2-afdp.txt`. Backs: §6 (keys in the container's file system). [^rerun]
- [Fetch Standard (whatwg/fetch source, fetch.bs)](https://github.com/whatwg/fetch/blob/d6b1dec85d149401525a3b0f16fe1022a8733218/fetch.bs) — WHATWG, living (commit d6b1dec of 2026-11-30, opened 2026-12-04). Rank 1. Backs: §4.1 step 2 (CORS-safelisted methods, lines 582–584; HTTP fetch returns the preflight's network error, lines 5845–5866; the CORS-preflight fetch method check, lines 7083–7084 and 7104–7115; the CORS check, lines 7271–7303); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/cors-01-fetch-preflight.txt`. [^fetch]
- [HostingHostBuilderExtensions.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.Hosting/src/HostingHostBuilderExtensions.cs) — .NET runtime team, living (opened 2026-12-04). Rank 1. Backs: §3.5 (`<AppName>.settings.json`). [^hostdefaults]
- [Enable Cross-Origin Requests (CORS) in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/cors?view=aspnetcore-10.0) — Microsoft, 2026-05-12 (updated 2026-11-16). Rank 1. Backs: Summary, §1, §2, §3.1, §3.3, §4, §5, §6. [^cors]
- [Prevent Cross-Site Request Forgery (XSRF/CSRF) attacks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery?view=aspnetcore-10.0) — Microsoft, 2026-10-26 (updated 2026-11-11). Rank 1. Backs: Summary, §1, §2, §3.2, §5, §6. [^csrf]
- [Enforce HTTPS in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/enforcing-ssl?view=aspnetcore-10.0) — Microsoft, 2026-10-27 (updated 2026-11-02). Rank 1. Backs: Summary, §2, §3.3, §5, §6. [^https]
- [Data Protection key management and lifetime in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/default-settings?view=aspnetcore-10.0) — Microsoft, 2016-10-14 (updated 2026-11-18). Rank 1. Backs: Summary, §1, §3.4, §5, §6. [^dpkeys]
- [Configure ASP.NET Core Data Protection](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/overview?view=aspnetcore-10.0) — Microsoft, 2025-10-08 (updated 2026-11-02). Rank 1. Backs: Summary, §1, §3.4, §5, §6. [^dpconfig]
- [Safe storage of app secrets in development in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/app-secrets?view=aspnetcore-10.0) — Microsoft, 2026-05-13 (updated 2026-11-02). Rank 1. Backs: Summary, §3.5, §5, §6. [^secrets]

## Related
- `dotnet/app-model/web-security-middleware.md` — the concept doc distilled from this deep dive.
- `dotnet/app-model/authentication-and-authorization.md` — cookie and JWT (JSON Web Token) schemes, and CORS order against authentication.
- `dotnet/app-model/aspnet-core-pipeline.md` — middleware order and short-circuiting.
- `dotnet/app-model/host-configuration-options-and-logging.md` — configuration providers and environment variables.
- `dotnet/best-practices/secure-coding.md` — code-level security: randomness, password hashing, injection, paths, TLS.
