# Sources for T-109 (retrieved 2026-12-04)

Dates are each page's `ms.date` / `updated_at`. Quotes are short excerpts.

1. **Enable Cross-Origin Requests (CORS) in ASP.NET Core** (aspnetcore-10.0) — https://learn.microsoft.com/en-us/aspnet/core/security/cors?view=aspnetcore-10.0 (ms.date 2026-05-12, updated 2026-11-16)
   - CORS "Is **not** a security feature, CORS relaxes security"; the browser enforces it, the server "executes the request and returns the response".
   - Same origin = same scheme, host and port (RFC 6454).
   - `UseCors` after `UseRouting`, before `UseAuthorization`; `app.UseCors()` alone with no default policy doesn't enable CORS.
   - Origins must not end with `/`: "the comparison returns `false` and no header is returned".
   - `AllowAnyOrigin` + `AllowCredentials` "is an insecure configuration"; "The CORS service returns an invalid CORS response"; `SetIsOriginAllowed(_ => true)` with credentials is also insecure.
   - `SetIsOriginAllowedToAllowWildcardSubdomains` with `https://*.example.com`.
   - Preflight skipped only for GET/HEAD/POST with safe headers and content types; a denied preflight returns `204` without CORS headers.
   - `SetPreflightMaxAge` sets `Access-Control-Max-Age`; credentials need `Access-Control-Allow-Credentials`; `*` invalid with credentials.
   - HTTP→HTTPS redirect of a preflight fails with `ERR_INVALID_REDIRECT`; APIs can reject HTTP instead.
2. **Prevent Cross-Site Request Forgery (XSRF/CSRF) attacks in ASP.NET Core** (aspnetcore-10.0) — https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery?view=aspnetcore-10.0 (ms.date 2026-10-26, updated 2026-11-11)
   - Minimal APIs: `AddAntiforgery` + `UseAntiforgery`; registering the services doesn't add the middleware.
   - Validation only for endpoints with `IAntiforgeryMetadata.RequiresValidation`, methods POST, PUT, PATCH.
   - "Minimal APIs that accept form data require antiforgery token validation and fail before running application code".
   - The middleware "doesn't short-circuit the request pipeline"; `IAntiforgeryValidationFeature`.
   - `DisableAntiforgery()`; form field `__RequestVerificationToken`; header `RequestVerificationToken`.
   - Antiforgery is built on Data Protection; must run after authentication and authorization.
   - .NET 11 adds a separate CSRF middleware (not run).
3. **Enforce HTTPS in ASP.NET Core** (aspnetcore-10.0) — https://learn.microsoft.com/en-us/aspnet/core/security/enforcing-ssl?view=aspnetcore-10.0 (ms.date 2026-10-27, updated 2026-11-02)
   - `UseHttpsRedirection` default 307; port from `HttpsPort`, `https_port`/`ASPNETCORE_HTTPS_PORT`, or `IServerAddressesFeature`; none found → "Failed to determine the https port for redirect" and no redirect.
   - `UseHsts` not in development; excludes `localhost`, `127.0.0.1`, `[::1]`; `MaxAge` 30 days by default.
   - Web APIs: don't listen on HTTP or close with 400; no `RequireHttpsAttribute`; HSTS is a browser instruction.
   - Dev certificate installed but not trusted; `dotnet dev-certs https --trust`.
4. **Data Protection key management and lifetime** (aspnetcore-10.0) — https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/default-settings?view=aspnetcore-10.0 (ms.date 2016-10-14, updated 2026-11-18)
   - Default locations: Azure App Service `%HOME%\ASP.NET\DataProtection-Keys`; user profile `%LOCALAPPDATA%\ASP.NET\DataProtection-Keys` (DPAPI-encrypted on Windows); IIS: HKLM registry; else "keys aren't persisted outside of the current process".
   - Docker: persist keys in a volume or an external provider.
   - A specific repository disables automatic encryption at rest.
   - 90-day key lifetime; AES-256-CBC + HMACSHA256; don't delete keys.
5. **Configure ASP.NET Core Data Protection** (aspnetcore-10.0) — https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/overview?view=aspnetcore-10.0 (ms.date 2025-10-08, updated 2026-11-02)
   - `PersistKeysToFileSystem`, `SetDefaultKeyLifetime`, `SetApplicationName`.
   - "By default, the Data Protection system isolates apps from one another based on their content root paths"; same `SetApplicationName` to share payloads; it sets `ApplicationDiscriminator`.
   - .NET 6 `WebApplicationBuilder` content root ends with a directory separator.
6. **Safe storage of app secrets in development** (aspnetcore-10.0) — https://learn.microsoft.com/en-us/aspnet/core/security/app-secrets?view=aspnetcore-10.0 (ms.date 2026-05-13, updated 2026-11-02)
   - Store: `%APPDATA%\Microsoft\UserSecrets\<user_secrets_id>\secrets.json`; `~/.microsoft/usersecrets/...` on Linux/macOS.
   - "Secret Manager doesn't encrypt the stored secrets and shouldn't be treated as a trusted store."
   - `dotnet user-secrets init/set/list/remove/clear`; JSON flattened to `a:b` keys.
   - `WebApplication.CreateBuilder` calls `AddUserSecrets` when the environment is `Development`.
   - Environment variables override earlier sources; `__` for hierarchy.
