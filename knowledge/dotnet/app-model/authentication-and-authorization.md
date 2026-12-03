---
schema: knowledge-doc/v1
type: concept
topic: dotnet/app-model
status: verified
applies-to: ["ASP.NET Core 10.0 (Microsoft.AspNetCore.App 10.0.12, .NET SDK 10.0.401), Windows 11 x64 native (Smart App Control off)", "Microsoft.AspNetCore.Authentication.JwtBearer 10.0.12 with Microsoft.IdentityModel.JsonWebTokens 8.19.2", "ASP.NET Core 11.0 (Microsoft.AspNetCore.App 11.0.0, .NET SDK 11.0.100) in mcr.microsoft.com/dotnet/sdk:11.0, linux/amd64"]
last-verified: 2026-12-03
last-updated: 2026-12-04
tags: [dotnet, aspnet-core, authentication, authorization, cookies, jwt-bearer, claims, policies, authorization-handlers, fallback-policy, allowanonymous, route-groups, problem-details, cors, middleware-order, metrics, dotnet-11]
ranked-sources: true
---

# Authentication and authorization in ASP.NET Core

## Summary
**TL;DR:** Authentication answers "who is this?": a scheme (a handler plus its options, such as `Cookies` or `Bearer`) turns a cookie or an `Authorization: Bearer` token into the `ClaimsPrincipal` in `HttpContext.User`, and never rejects a request by itself. Authorization answers "may they do this?": the authorization middleware combines the policies in the endpoint's metadata, runs every registered handler against the policy's requirements, and either runs the endpoint, challenges (`401`, or a login redirect for cookies on browser endpoints) or forbids (`403`). An endpoint with no metadata is open unless a fallback policy is set. Order the middleware `UseRouting`, `UseCors`, `UseAuthentication`, `UseAuthorization`; on .NET 10 an app that calls `UseRouting` itself must also call the two auth methods, or protected endpoints fail with `500` (.NET 11 fixes this). A `401` or `403` has no body unless status-code pages run before the auth middleware or a custom result handler writes one.
**Use this when:** an API redirects to `/Account/Login` instead of answering `401`, a valid token still gets `401`, a user gets `403` you did not expect, roles from a JSON Web Token (JWT) do not match, policies, handlers or route groups combine differently than you thought, everything is reachable without a token, browser preflights fail, `401` bodies are empty, or a protected endpoint throws about a missing authorization middleware.
**Not this doc:** middleware, routing and problem details in general → `dotnet/app-model/aspnet-core-pipeline.md`; handler lifetimes and DI scopes → `dotnet/app-model/dependency-injection.md`; the meter API the auth metrics use → `dotnet/app-model/tracing-metrics-and-diagnostic-tools.md`. ASP.NET Core Identity, OpenID Connect and external sign-in providers, issuing tokens, Blazor and SignalR authorization are not covered.

## Problem
Each of these came out of the same few registration lines in the lab ✅[^lab]:
- An API endpoint protected by cookies answered `302` to `/Account/Login?ReturnUrl=%2Fpage` for one route and `401` for the next, depending only on whether the handler returned a `string` or JSON.
- A valid bearer token got `401` because the app's default scheme was `Cookies`, and an admin token got `403` from `RequireRole("admin")` once `MapInboundClaims` was turned off.
- An endpoint with `RequireAuthorization("admin")` answered `200` to an anonymous caller because its route group had `AllowAnonymous()`.
- `app.UseRouting()` added to a working .NET 10 app turned the protected endpoint `/secure` into a `500` (any endpoint with authorization metadata fails the same way, How it works step 8).
- Moving `UseCors()` after `UseAuthorization()` removed `Access-Control-Allow-Origin` from the `401`, so a browser script sees a CORS error instead of the status; with a fallback policy, preflight requests got `401` too.
- `AddProblemDetails()` plus `UseStatusCodePages()` still left `401` and `403` with no body.

## Mental model
**Analogy:** an office building. The reception desk (authentication) looks at whatever the visitor shows, a staff badge (cookie) or a visitor pass (bearer token), and writes a name tag (`ClaimsPrincipal`); a visitor with nothing gets a blank tag and still walks in. Each room (endpoint) may have a lock (policy) made of conditions (requirements); guards (handlers) check the conditions: any one guard can vouch for a condition, every condition must be met, and any guard can veto the visit outright (`Fail`). A door with no lock is open, unless the building puts a default lock on every unlocked door (fallback policy). A blank tag at a locked door is sent back to reception (challenge: `401` or a login redirect); a real tag without clearance is turned away (forbid: `403`).

**Artifact** (section B1 of the lab: bearer scheme, policy `admin` = `RequireRole("admin")` on `/admin`, no problem details ✅[^lab]):
```csharp
builder.Services.AddAuthentication("Bearer").AddJwtBearer(o => o.TokenValidationParameters =
    new() { ValidIssuer = "lab-issuer", ValidAudience = "lab-api", IssuerSigningKey = key });
builder.Services.AddAuthorizationBuilder().AddPolicy("admin", p => p.RequireRole("admin"));
app.MapGet("/admin", () => "admin only").RequireAuthorization("admin");
```
```console
B1a GET /admin [anon] -> 401 | WWW-Authenticate: Bearer
B1b GET /admin [token] -> 403
B1c GET /admin [token; expired 10 min ago] -> 401 | WWW-Authenticate: Bearer error="invalid_token", error_description="The token expired at '12/03/2026 01:27:47'"
```
The token in B1b carries `role=user`: the caller is known (authenticated) but lacks the role, so the answer is `403`, not `401`. The B1c time was corrected on 2026-12-04 from the raw files: was `01:25:56`, which appears only in `run2.txt` inside `windows-lab-r1-t106/out.tar.gz`, not in the committed native output.

## How it works
Five actors handle a protected request:
- **Routing** — its job: pick the endpoint and expose its metadata (`RequireAuthorization`, `AllowAnonymous`, policies), via `UseRouting`.
- **Authentication middleware** — its job: run the default authenticate scheme and set `HttpContext.User`, via `UseAuthentication`.
- **Authentication handler** (one per scheme) — its job: read and validate credentials, then answer a challenge or a forbid, via `AddCookie` or `AddJwtBearer`.
- **Authorization middleware** — its job: build the endpoint's policy, evaluate it and act on the result, via `UseAuthorization` and `IAuthorizationMiddlewareResultHandler`.
- **Authorization handlers** — their job: decide requirements, via `IAuthorizationHandler` services in DI.

```
request
  │ UseRouting ────────► endpoint + metadata (policies, AllowAnonymous)
  │ UseCors ───────────► answers preflights; adds Access-Control-Allow-Origin to later responses
  │ UseAuthentication ─► default scheme reads cookie / "Authorization: Bearer <jwt>" → HttpContext.User
  │                      missing or invalid credentials: anonymous User, request continues
  │ UseAuthorization ──► policy = combine(all metadata) | DefaultPolicy | FallbackPolicy | none
  │                      AllowAnonymous → skip; policy names schemes → authenticate those instead
  │                      every IAuthorizationHandler runs → all requirements met and no Fail()?
  │                        ├─ yes ─────────────────► endpoint runs
  │                        ├─ no, anonymous ───────► Challenge(scheme): 401 + WWW-Authenticate | 302 login
  │                        └─ no, authenticated ───► Forbid(scheme):    403                    | 302 access denied
  ▼ response (no body from the auth middleware itself)
```

1. **Routing: the endpoint and its metadata.** `RequireAuthorization` and `AllowAnonymous` on an endpoint or on its route group both reached the authorization middleware in the lab, and a policy on the group combined with one on the endpoint ✅[^lab]. The middleware learns the endpoint from routing: with `UseAuthorization` placed before `UseRouting`, a protected endpoint failed with `500` (step 8) ✅[^lab].
2. **Authentication middleware: one default scheme.**
   - A scheme is a registered handler plus its options ✅[^authn]. `AddAuthentication("Cookies")` makes `Cookies` the default; with a single registered scheme and no name, that scheme becomes the default automatically ✅[^authn]: the lab's `AddAuthentication().AddJwtBearer()` left `AuthenticationOptions.DefaultScheme=null`, yet the scheme provider returned `Bearer` for both authenticate and challenge ✅[^lab].
   - Authentication does not short-circuit unauthenticated requests ✅[^middleware]: no credentials, or bad ones, leave an anonymous user and the request goes on, so registering authentication restricts nothing by itself ✅[^authn].
   - Only the default scheme runs here. In the lab a valid bearer token sent to the app whose default was `Cookies` was ignored, and the cookie handler challenged (`401` with the login `Location`) ✅[^lab].
3. **The bearer handler: validation and claims.**
   - It reads `Authorization: Bearer <token>` and checks signature, issuer, audience and expiry; any failure is `401` ✅[^jwt]. The defaults in 10.0.12 were `MapInboundClaims=True`, `IncludeErrorDetails=True`, `RequireHttpsMetadata=True` and a clock skew of `00:05:00` ✅[^lab] ✅[^jwtopts].
   - With `IncludeErrorDetails`, an invalid token's challenge carries `error` and `error_description` ✅[^jwtopts]: an expired token gave `error="invalid_token", error_description="The token expired at '…'"`, a token signed with another key and a token whose payload was edited both gave `"The signature key was not found"` ✅[^lab].
   - `MapInboundClaims` renames JWT claim types to the long `ClaimTypes` URIs ✅[^claims]: `sub` became `…/nameidentifier`, `role` became `…/role` and `birthdate` became `…/dateofbirth`, while `name` stayed `name`, so `Identity.Name` was `null` and the identity's type was `AuthenticationTypes.Federation` ✅[^lab].
4. **The cookie handler.** `SignInAsync` writes an encrypted cookie through Data Protection, and servers behind a load balancer need a shared key ring ✅[^cookie]. The 10.0.12 defaults were cookie `.AspNetCore.Cookies` (`HttpOnly`, `SameSite=Lax`), `LoginPath=/Account/Login`, `AccessDeniedPath=/Account/AccessDenied`, `ExpireTimeSpan=14.00:00:00` and `SlidingExpiration=True` ✅[^lab]; sliding expiration re-issues the cookie once more than half the time span has passed ✅[^cookieopts].
5. **Authorization middleware: which policy.**
   - Several policies on one endpoint are combined and every one must succeed ✅[^policies]; in the lab that held for a group's policy plus the endpoint's, and for two `RequireAuthorization` calls on one endpoint ✅[^lab]. `RequireAuthorization()` with no name uses `DefaultPolicy`, which by default only requires an authenticated user ✅[^policies] (`DenyAnonymousAuthorizationRequirement` in the lab ✅[^lab]).
   - An endpoint with no authorization metadata uses `FallbackPolicy`, which is `null` by default, so it is open; the fallback is never combined with a named or default policy ✅[^policies]. The fallback also applies to requests that match no endpoint, when the authorization middleware runs ✅[^policies].
   - `AllowAnonymous` stops the middleware from enforcing a failure; authentication still runs ✅[^policies]. In the lab no handler ran at all for such endpoints (no `X-Trace` line), even when the endpoint also had `RequireAuthorization("admin")` or sat in a group with a policy ✅[^lab].
   - A policy that lists authentication schemes makes the middleware authenticate exactly those schemes for this endpoint ✅[^schemes]: a cookie sent to a policy naming `Bearer` got `401 WWW-Authenticate: Bearer` ✅[^lab]. With `AuthenticationSchemes = "Cookies,Bearer"` both ran and the user carried two identities ✅[^schemes] ✅[^lab].
6. **Authorization handlers: requirements.**
   - Every requirement of a policy must be met (AND); when several handlers handle one requirement, one `Succeed` is enough (OR) ✅[^policies].
   - `context.Fail()` makes the evaluation fail whatever else succeeded, and the other handlers still run unless `InvokeHandlersAfterFailure` is `false` (default `true`) ✅[^policies] ✅[^lab].
   - Handlers run even when authentication failed, and their order is not guaranteed ✅[^policies]; the lab saw them in registration order, and saw the age handler run for an anonymous caller ✅[^lab].
   - Authorization attributes are evaluated before data binding, so a check against the loaded resource is imperative: inject `IAuthorizationService` and call `AuthorizeAsync(user, resource, policy)` with an `AuthorizationHandler<TRequirement, TResource>` ✅[^resource]. The lab's `/docs/{id}` did that and returned `Results.Forbid()` on failure: `200` for the owner, `403` for another user ✅[^lab].
7. **The result: challenge or forbid.** Challenge is what a scheme does for an unauthenticated user, forbid for an authenticated one without access ✅[^authn]:

   | Scheme | Challenge | Forbid |
   |---|---|---|
   | Bearer | `401` with `WWW-Authenticate: Bearer` ✅[^authn] ✅[^lab] | `403`, no header, no body ✅[^lab] |
   | Cookies, browser endpoint | `302` to `LoginPath?ReturnUrl=…` ✅[^cookieopts] ✅[^lab] | `302` to `AccessDeniedPath?ReturnUrl=…` ✅[^cookieopts] ✅[^lab] |
   | Cookies, known API endpoint (.NET 10+) | `401`, `Location` still set ✅[^cookie-break] ✅[^lab] | `403`, `Location` still set ✅[^cookie-break] ✅[^lab] |

   A `401` must carry `WWW-Authenticate`, and APIs should not redirect ✅[^jwt]. Since .NET 10 an endpoint with `IDisableCookieRedirectMetadata` is a known API endpoint: `[ApiController]`, minimal APIs that read or write JSON, `TypedResults` return types and SignalR get it automatically; `AllowCookieRedirect()` overrides it in any order, `DisableCookieRedirect()` adds it, and requests with `X-Requested-With: XMLHttpRequest` get `401`/`403` regardless ✅[^cookie-break]. The `IAuthorizationMiddlewareResultHandler` service turns the result into the response, and a custom one can delegate to the default `AuthorizationMiddlewareResultHandler` ✅[^customize].
8. **Where `WebApplication` puts the middleware.** When `Program.cs` calls none of them, `WebApplication` adds `UseRouting` and then `UseAuthentication` and `UseAuthorization` (if endpoints exist and the auth services are registered) before the app's own middleware ✅[^middleware] ✅[^src10]; the app must call `UseAuthentication` and `UseAuthorization` itself if it calls `UseCors` ✅[^middleware]. The lab's middleware order runs gave these results ✅[^lab] ✅[^lab11], the same on both versions unless a row names one:

   | Order in `Program.cs` | Anonymous | Valid token |
   |---|---|---|
   | nothing (implicit) | `401` | `200` |
   | `UseRouting()` only, .NET 10.0.12 | `500` | `500` |
   | `UseRouting()` only, .NET 11.0.0 | `401` | `200` |
   | `UseAuthentication(); UseAuthorization(); UseRouting()` | `500` | `500` |
   | `UseRouting(); UseAuthorization(); UseAuthentication()` | `401` | `401` (`200` on a policy that names `Bearer`) |

   The `500` is `InvalidOperationException: Endpoint HTTP: GET /secure contains authorization metadata, but a middleware was not found that supports authorization.` ✅[^lab]. With `UseAuthorization` before `UseAuthentication`, the policy was evaluated while `HttpContext.User` was still anonymous, so a valid token got `401`; the policy that names `Bearer` authenticated by itself (step 5) and passed ✅[^lab]. In the 10.0 source the implicit authentication and authorization middleware are added to the outer pipeline before the app's pipeline ✅[^src10], so they run before an explicit `UseRouting` and see no endpoint. The 11.0 source defers them until after an explicit `UseRouting` "so they observe the matched endpoint" ✅[^src11]. The ASP.NET Core 11 breaking-changes list names no change to the cookie, JWT bearer or authorization middleware ✅[^break11].
9. **Metrics (.NET 10+).** Meter `Microsoft.AspNetCore.Authentication` has `aspnetcore.authentication.authenticate.duration`, `.challenges`, `.forbids`, `.sign_ins` and `.sign_outs`; meter `Microsoft.AspNetCore.Authorization` has `aspnetcore.authorization.attempts` with the result and whether the user was authenticated ✅[^metrics]. In section A the failures were tagged with the exception type, for example `error.type=Microsoft.IdentityModel.Tokens.SecurityTokenExpiredException`, and challenges through the default scheme had no scheme tag while those through a policy naming `Bearer` had `aspnetcore.authentication.scheme=Bearer` (7 each) ✅[^lab].

## Worked example
Section P of the lab: one bearer app, five handlers (the four below plus `SameOwnerHandler` for `/docs/{id}`) and five named policies, called with different tokens ✅[^lab]. Each handler appends to an `X-Trace` response header: `Succeed`, `Fail`, or `no call` (it ran and called neither); `pending=N` is how many requirements were still unmet when `BlockedHandler` ran. P08x comes from a second app with the same handlers and policies plus `SetInvokeHandlersAfterFailure(false)`, which maps only `/p/entry`. The code is condensed from `authlab.cs`; in the output, `resource=DefaultHttpContext` is shortened to `…` and the `Content-Type` and body of `200` responses are left out.
```csharp
s.AddSingleton<IAuthorizationHandler, BlockedHandler>();    // IAuthorizationHandler: Fail() if claim blocked=true
s.AddSingleton<IAuthorizationHandler, MinimumAgeHandler>(); // AuthorizationHandler<MinimumAgeRequirement>: age from ClaimTypes.DateOfBirth
s.AddSingleton<IAuthorizationHandler, BadgeHandler>();      // AuthorizationHandler<BuildingEntryRequirement>: claim "badge"
s.AddSingleton<IAuthorizationHandler, StickerHandler>();    // AuthorizationHandler<BuildingEntryRequirement>: claim "sticker"
s.AddAuthorizationBuilder()
    .AddPolicy("adult", p => p.Requirements.Add(new MinimumAgeRequirement(18)))
    .AddPolicy("entry", p => p.Requirements.Add(new BuildingEntryRequirement()))
    .AddPolicy("adult-entry", p => { p.Requirements.Add(new MinimumAgeRequirement(18)); p.Requirements.Add(new BuildingEntryRequirement()); })
    .AddPolicy("admin", p => p.RequireRole("admin"))
    .SetDefaultPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().RequireClaim("scope", "api").Build())
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
var g = app.MapGroup("/g").RequireAuthorization("adult");
g.MapGet("/admin", () => "group + admin ok").RequireAuthorization("admin");
app.MapGroup("/g2").AllowAnonymous().MapGet("/locked", () => "…").RequireAuthorization("admin");
```
```console
P05 GET /p/entry [token; alice: badge] -> 200 | X-Trace: Blocked(no call; pending=1) > Badge(Succeed) > Sticker(no call)
P06 GET /p/entry [token; kid: sticker] -> 200 | X-Trace: Blocked(no call; pending=1) > Badge(no call) > Sticker(Succeed)
P07 GET /p/entry [token; carol: neither] -> 403 | X-Trace: Blocked(no call; pending=1) > Badge(no call) > Sticker(no call)
P08 GET /p/entry [token; mallory: badge + blocked] -> 403 | X-Trace: Blocked(Fail; pending=1) > Badge(Succeed) > Sticker(no call)
P08x GET /p/entry [token; mallory: badge + blocked] -> 403 | X-Trace: Blocked(Fail; pending=1)
P09 GET /p/adult-entry [token; kid: sticker, born 2015] -> 403 | X-Trace: Blocked(no call; pending=2) > MinimumAge(age 11 no call; …) > Badge(no call) > Sticker(Succeed)
P10 GET /p/adult-entry [token; alice: badge, born 2000] -> 200 | X-Trace: Blocked(no call; pending=2) > MinimumAge(age 26 Succeed; …) > Badge(Succeed) > Sticker(no call)
P12 GET /p/default [token; carol: no scope] -> 403 | X-Trace: Blocked(no call; pending=2)
P14 GET /p/unmarked [token; carol] -> 200 | X-Trace: Blocked(no call; pending=1)
P20 GET /g/admin [token; erin: adult, admin] -> 200 | X-Trace: Blocked(no call; pending=2) > MinimumAge(age 46 Succeed; …)
P21 GET /g/admin [token; frank: born 2014, admin] -> 403 | X-Trace: Blocked(no call; pending=2) > MinimumAge(age 12 no call; …)
P23 GET /g2/locked [anon] -> 200
P27 GET /nope [anon] -> 401 | WWW-Authenticate: Bearer | X-Trace: Blocked(no call; pending=1)
```
Reading it:
- **OR inside a requirement:** P05 and P06 pass through different handlers of the one `BuildingEntryRequirement`; P07 has neither claim and gets `403`.
- **Veto:** in P08 `Badge` succeeded, yet `Fail()` made it `403`; with `InvokeHandlersAfterFailure=false` (P08x) the remaining handlers were skipped.
- **AND across requirements:** `adult-entry` has two requirements (`pending=2`); P09 met only the entry one.
- **Default and fallback:** `RequireAuthorization()` used the custom default policy (authenticated plus `scope=api`, `pending=2`), so carol's token without `scope` got `403` (P12); the endpoint with no metadata used the fallback (P14), and so did the unknown path `/nope` (P27).
- **Groups:** the group's `adult` policy and the endpoint's `admin` policy combined (`pending=2`): erin passed, frank, an admin aged 12, did not. Under the `AllowAnonymous` group, the endpoint's `RequireAuthorization("admin")` was ignored (P23).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two schemes, no default (`AddAuthentication().AddCookie().AddJwtBearer()`) | `500 InvalidOperationException: No authenticationScheme was specified, and there was no DefaultChallengeScheme found.…`, even with a valid token; an endpoint naming `Bearer` worked ✅[^lab] | Only a single scheme becomes the default automatically ✅[^authn], so the token was never read and the challenge had no scheme ✅[^lab]; the docs quote the same message naming `DefaultAuthenticateScheme` ✅[^authn] |
| Token expired 2 minutes ago | `200` ✅[^lab] | The default clock skew is 5 minutes ✅[^lab] |
| Token for another audience | `401 … error_description="The audience '(null)' is invalid"`, although the token said `other-api` ✅[^lab] | Observed on 10.0.12 with IdentityModel 8.19.2 |
| `Authorization: Token <jwt>` | `401 WWW-Authenticate: Bearer` with no error details ✅[^lab] | By default the handler reads only the `Bearer` format; another format needs `OnMessageReceived` ✅[^jwt] |
| `MapInboundClaims = false` | `role=admin` stays `role`, `IsInRole("admin")` is false, `RequireRole("admin")` gives `403`; setting `RoleClaimType = "role"` and `NameClaimType = "name"` fixes both, and `Name=Alice` appears ✅[^lab] | Role and name checks use `TokenValidationParameters.RoleClaimType`/`NameClaimType`, whose defaults are the long URIs ✅[^claims] ✅[^lab] |
| A handler looks for the JWT claim `birthdate` | `FindFirst("birthdate")` finds nothing with the default mapping: the token's `birthdate` arrived as `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/dateofbirth=2000-01-01` ✅[^lab] | `MapInboundClaims` renames it to `ClaimTypes.DateOfBirth` ✅[^lab]; the lab's handler reads `ClaimTypes.DateOfBirth` |
| Cookie-protected minimal API returning `string` | `302` to the login page; the JSON endpoint next to it answered `401` ✅[^lab] | A declared return type of `string`, `void` or `IResult` adds no API metadata; the request's `Accept` header plays no part ✅[^api-auth] |
| `.DisableCookieRedirect()` on a text endpoint; `.AllowCookieRedirect()` on a JSON one | `401` and `302` ✅[^lab] | The opt-in metadata; allow wins over disable ✅[^cookie-break] |
| What's new in ASP.NET Core 10 names the API-endpoint metadata `IApiEndpointMetadata` ✅[^whatsnew10] (Rank 1) | No type of that name in `Microsoft.AspNetCore.App` 10.0.12 or 11.0.0; `IDisableCookieRedirectMetadata` and `IAllowCookieRedirectMetadata` exist ✅[^types] | The breaking-change page ✅[^cookie-break] and the 10.0 source ✅[^src-cookie] (both Rank 1) name `IDisableCookieRedirectMetadata`; the release-notes name is wrong |
| `AllowAnonymous()` on a group, `RequireAuthorization("admin")` on its endpoint | Anonymous `200` ✅[^lab] | `AllowAnonymous` bypasses enforcement ✅[^policies] |
| Fallback policy set, unknown URL | Anonymous `401`, authenticated `404` ✅[^lab] | The fallback covers requests with no endpoint ✅[^policies] |
| Fallback policy set, static files | Files served before `UseAuthorization` stay public ✅[^policies] | The middleware never sees them |
| Custom handler wants a `403` body | A custom `IAuthorizationMiddlewareResultHandler` wrote problem details with `"detail":"account is blocked","failCalled":true,"failedRequirements":[]` for a `Fail()` veto, and `"failedRequirements":["RolesAuthorizationRequirement:User.IsInRole must be true for one of the following roles: (admin)"]` for a missing role ✅[^lab] | `PolicyAuthorizationResult.Forbidden` and `AuthorizationFailure` carry the failure ✅[^customize] |
| `AddProblemDetails()` + `UseStatusCodePages()`, auth middleware left implicit | `401`/`403` with no body ✅[^lab] | The implicit auth middleware runs before the app's middleware (How it works step 8), so status-code pages never see the response |
| The same with `UseStatusCodePages()` before explicit `UseAuthentication()`/`UseAuthorization()` | `application/problem+json` with `"title":"Unauthorized","status":401` or `"title":"Forbidden","status":403` ✅[^lab] | Status-code pages fill bodiless 400–599 responses, as problem details when `AddProblemDetails` is registered ✅[^errors-api] |
| Same, client sends `Accept: text/html` | `text/plain` `Status Code: 401; Unauthorized` plus 500 spaces ✅[^lab] | Problem details need `Accept` to allow JSON ✅[^errors-api] |
| `UseCors()` after `UseAuthorization()`, or implicit auth plus `UseCors()` | Cross-origin `401` without `Access-Control-Allow-Origin`; the `200` keeps it ✅[^lab] | CORS must come before authentication and authorization ✅[^middleware] |
| Same order plus a fallback policy | Preflight `OPTIONS` gets `401`; with CORS first it gets `204` with `Access-Control-Allow-Headers: authorization` ✅[^lab] | Routing matched the preflight to `405 HTTP Method Not Supported`, an endpoint without metadata, so the fallback applies ✅[^lab] |
| .NET 11 authorization metadata | `IAuthorizationRequirementData` and `AuthorizationPolicy` metadata also apply to MVC, SignalR hubs and Blazor `AuthorizeView` ✅[^whatsnew11]; in 10.0 `IAuthorizationRequirementData` attributes are enforced only on minimal API and routed endpoints ✅[^policies] | A .NET 11 change; not run in this lab |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Cookies | Built-in login and access-denied redirects for browser pages; sliding expiry ✅[^cookieopts] | Data Protection keys must be shared across servers ✅[^cookie]; redirects on non-API endpoints ✅[^lab] |
| JWT bearer | Standard `401`/`403` with `WWW-Authenticate`, no redirects ✅[^jwt] | Every request must carry `Authorization: Bearer` ✅[^jwt]; validation settings and claim mapping need care ✅[^lab]; tokens made by the app itself suit testing only, and access tokens should use asymmetric keys ✅[^jwt] |
| Fallback policy | Secure by default, including unknown URLs ✅[^policies] | Every public endpoint needs `AllowAnonymous`; preflights need CORS first ✅[^lab] |
| Policy scheme with `ForwardDefaultSelector` | One default that picks `Bearer` or `Cookies` per request ✅[^policyschemes] ✅[^lab] | Selector logic to test; the lab's anonymous API call fell to the cookie handler (`401` with a login `Location`) ✅[^lab] |
| Explicit `UseAuthentication`/`UseAuthorization` | Visible, controllable order ✅[^minapi-sec] | Easy to misplace (How it works step 8) |

## Takeaways
- Order the pipeline `UseRouting` → `UseCors` → `UseAuthentication` → `UseAuthorization`, and call all four explicitly once you call any of them. [rule-candidate]
- Set a fallback policy (`RequireAuthenticatedUser`) for APIs and mark the public endpoints `AllowAnonymous`; remember that `AllowAnonymous` on a group beats every policy below it. [rule-candidate]
- An API that uses cookies should return JSON or `TypedResults`, or call `DisableCookieRedirect()`, so clients get `401`/`403` instead of a login page.
- With JWT bearer, decide on claim mapping once: keep `MapInboundClaims` and use `ClaimTypes`, or turn it off and set `RoleClaimType` and `NameClaimType`.
- Put "who may touch this record" in a resource handler called through `IAuthorizationService`, and keep the veto (`Fail`) for rules that must override every other success.

## Verification status
- Verified: 120 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [authlab.cs](../../../research/dotnet/aspnet-auth-lab/authlab.cs), its runner [run-native.ps1](../../../research/dotnet/aspnet-auth-lab/run-native.ps1) and [the native output](../../../research/dotnet/aspnet-auth-lab/out/authlab-windows-native.txt) — Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, `Microsoft.AspNetCore.App` 10.0.12, JwtBearer 10.0.12, run on 2026-12-03 (setup: `dotnet/lab-setup.md`). [^lab]
- [The .NET 11 output](../../../research/dotnet/aspnet-auth-lab/out/sdk11-linux-amd64.txt) and [run-container.sh](../../../research/dotnet/aspnet-auth-lab/run-container.sh) — the same program in `mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112` (SDK 11.0.100, `Microsoft.AspNetCore.App` 11.0.0, linux/amd64, no network) on 2026-12-03, with the JwtBearer 10.0.12 package. [^lab11]
- [types.cs](../../../research/dotnet/aspnet-auth-lab/types.cs) and [its output](../../../research/dotnet/aspnet-auth-lab/out/types-windows-native.txt) — the cookie-redirect metadata types in `Microsoft.AspNetCore.App` 10.0.12 (native) and 11.0.0 (end of the .NET 11 output), 2026-12-03. [^types]
- [Overview of ASP.NET Core Authentication](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/) — Microsoft, living. Rank 1. Backs: schemes, the automatic default scheme, the missing-default error, challenge and forbid per scheme, authentication alone restricts nothing. [^authn]
- [Policy-based authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/policies) — Microsoft, living. Rank 1. Backs: default and fallback policies, combining, `AllowAnonymous`, unmatched requests and static files, AND/OR of requirements and handlers, `Fail`, `InvokeHandlersAfterFailure`, handlers after failed authentication, `IAuthorizationRequirementData` scope in 10.0. [^policies]
- [Configure JWT bearer authentication in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/configure-jwt-bearer-authentication) — Microsoft, living. Rank 1. Backs: what is validated, `401` versus `403`, `WWW-Authenticate`, no redirects for APIs, asymmetric keys, self-made tokens for testing, the `Bearer` header format. [^jwt]
- [ASP.NET Core middleware](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/) — Microsoft, living. Rank 1. Backs: middleware added by `WebApplication`, CORS before authentication and authorization, authentication does not short-circuit. [^middleware]
- [Cookie login redirects are disabled for known API endpoints](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/10/cookie-authentication-api-endpoints) — Microsoft, living. Rank 1. Backs: `IDisableCookieRedirectMetadata`, which endpoints get it, `Location` on `401`/`403`, XHR behaviour, `AllowCookieRedirect` and `DisableCookieRedirect`. [^cookie-break]
- [API endpoint authentication behavior in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/api-endpoint-auth) — Microsoft, living. Rank 1. Backs: how API endpoints are detected; `string`, `void` and `IResult` return types; not the `Accept` header. [^api-auth]
- [Use cookie authentication without ASP.NET Core Identity](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/cookie) — Microsoft, living. Rank 1. Backs: encrypted cookie through Data Protection, shared keys, return types that add no API metadata. [^cookie]
- [Map, customize, transform claims in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/claims) — Microsoft, living. Rank 1. Backs: `MapInboundClaims`, `NameClaimType` and `RoleClaimType`. [^claims]
- [Authorize with a specific scheme in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/limitingidentitybyscheme) — Microsoft, living. Rank 1. Backs: schemes named on a policy or attribute, several schemes giving several identities. [^schemes]
- [Policy schemes in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/policyschemes) — Microsoft, living. Rank 1. Backs: `ForwardDefaultSelector`. [^policyschemes]
- [Customize the behavior of AuthorizationMiddleware](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/customizingauthorizationmiddlewareresponse) — Microsoft, living. Rank 1. Backs: `IAuthorizationMiddlewareResultHandler`, the default handler, `Forbidden` and `AuthorizationFailure`. [^customize]
- [Resource-based authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resource-based) — Microsoft, living. Rank 1. Backs: attributes run before binding, imperative `AuthorizeAsync`, `AuthorizationHandler<TRequirement, TResource>`. [^resource]
- [Authentication and authorization in Minimal APIs](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/security) — Microsoft, living. Rank 1. Backs: calling the auth middleware explicitly to control order. [^minapi-sec]
- [Handle errors in ASP.NET Core APIs](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling-api) — Microsoft, living. Rank 1. Backs: status-code pages and problem details for bodiless responses, the `Accept` condition. [^errors-api]
- [JwtBearerOptions Class](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.authentication.jwtbearer.jwtbeareroptions) — Microsoft, living. Rank 1. Backs: `IncludeErrorDetails`, `MapInboundClaims` and `RequireHttpsMetadata` defaults. [^jwtopts]
- [CookieAuthenticationOptions Class](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.authentication.cookies.cookieauthenticationoptions) — Microsoft, living. Rank 1. Backs: `LoginPath` and `AccessDeniedPath` with the return URL, sliding expiration. [^cookieopts]
- [ASP.NET Core built-in authentication and authorization metrics](https://learn.microsoft.com/en-us/aspnet/core/metrics/security) — Microsoft, living. Rank 1. Backs: meter and instrument names and tags. [^metrics]
- [What's new in ASP.NET Core in .NET 10](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-10.0) — Microsoft, living. Rank 1. Backs: the `IApiEndpointMetadata` name (Edge cases). [^whatsnew10]
- [What's new in ASP.NET Core in .NET 11](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-11) — Microsoft, living. Rank 1. Backs: authorization metadata beyond endpoints. [^whatsnew11]
- [Breaking changes in ASP.NET Core 11](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/11/overview) — Microsoft, living. Rank 1. Backs: no breaking change to the cookie, JWT bearer or authorization middleware. [^break11]
- [WebApplicationBuilder.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/DefaultBuilder/src/WebApplicationBuilder.cs) — .NET project, living. Rank 1. Backs: implicit `UseAuthentication`/`UseAuthorization` in the outer pipeline, before the app's pipeline. [^src10]
- [WebApplicationBuilder.cs, release/11.0](https://github.com/dotnet/aspnetcore/blob/release/11.0/src/DefaultBuilder/src/WebApplicationBuilder.cs) — .NET project, living. Rank 1. Backs: implicit auth middleware deferred after an explicit `UseRouting`. [^src11]
- [IDisableCookieRedirectMetadata.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/Http/Http.Abstractions/src/Metadata/IDisableCookieRedirectMetadata.cs) — .NET project, living. Rank 1. Backs: the interface name and its effect on the cookie handler. [^src-cookie]

## Related
- `dotnet/app-model/aspnet-core-pipeline.md` — middleware order, routing, status-code pages and problem details that these responses pass through.
- `dotnet/app-model/dependency-injection.md` — lifetimes of authorization handlers and `IAuthorizationService`.
- `dotnet/app-model/tracing-metrics-and-diagnostic-tools.md` — `MeterListener`, used here to read the auth metrics.
- `dotnet/best-practices/secure-coding.md` — cryptography and other secure-coding rules for .NET.
- `dotnet/lab-setup.md` — how the .NET lab is set up on Windows and in the .NET 11 container.
