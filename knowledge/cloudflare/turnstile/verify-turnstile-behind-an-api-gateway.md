---
schema: knowledge-doc/v1
type: how-to
topic: cloudflare/turnstile
status: draft
applies-to: ["NestJS 11.2.4 (@nestjs/common, @nestjs/core, @nestjs/testing) with @nestjs/axios 4.0.1, Node.js 24.22.1", "@grpc/proto-loader 0.7.10, @grpc/grpc-js 1.14.5", "Fastify gateway with trustProxy; Cloudflare Turnstile docs read 2026-12-04"]
last-verified: 2026-12-04
last-updated: 2026-12-04
tags: [cloudflare, turnstile, nestjs, guard, mixin, grpc, api-gateway, siteverify]
ranked-sources: true
---

# Verify Turnstile tokens in a service behind an API gateway

## Summary
**TL;DR:** Let the service that owns the protected action call siteverify, and make the gateway forward the token header and the client IP as explicit request fields: with gRPC, a field missing from the sender's `.proto` is dropped silently ✅[^lab-proto]. In NestJS, a guard factory built with `mixin()` takes the feature flag and the secret's env-var name as parameters ✅[^nest-mixin] ✅[^lab-nest]; register it before guards that touch the database, because guards run in the order they are bound ✅[^nest-life].
**Use this when:** a browser calls an HTTP gateway that calls an internal service over gRPC, and that internal service must check a Turnstile token.
**Not this doc:** why the server must verify at all → `how-turnstile-verification-works.md`; codes and fields → `turnstile-reference.md`.

## Goal & prerequisites
**End state:** `browser → gateway (HTTP) → service (gRPC)`. The browser sends the token in a header; the gateway copies it, with the client's IP, into the gRPC request; a guard in the service validates it with siteverify before any other work and refuses with a distinct error code that the gateway passes back to the browser as HTTP 400.

**Needs:** the widget's secret, available to the service as an environment variable; NestJS 11 with `@nestjs/axios` for the service (measured on 11.2.4 / 4.0.1 ✅[^lab-nest]); a gateway that can change both `.proto` files; a feature-flag client if the check must be switchable. Spelled-out terms: gRPC = gRPC Remote Procedure Calls; IP = Internet Protocol; DI = dependency injection.

## Steps
1. **Pick the verifier.** Verify where the action runs, inside the protected action's handler path, not in a separate endpoint ✅[^rt-val]. A gateway that already checks Turnstile for other routes with one secret cannot verify tokens of a different widget: a secret belongs to one widget ✅[^sv], and a token validated with another widget's secret got `invalid-input-secret` ✅[^obs].
2. **Add the fields to both `.proto` files, with the same numbers:**
   ```proto
   message SubmitRequest {
     // existing fields 1..7
     optional string turnstileToken = 8;
     optional string clientIp = 9;
   }
   ```
   Without the field on the gateway's side, `@grpc/proto-loader` serializes only the declared fields and the service receives `turnstileToken=undefined` ✅[^lab-proto].
3. **Gateway: copy the header and the IP over any body value.** In a NestJS gateway on Fastify:
   ```ts
   @Post('/submit')
   submit(
     @Body() body: SubmitRequest,
     @Headers('x-turnstile-token') turnstileToken: string | undefined,
     @Ip() clientIp: string,
   ) {
     return this.service.submit({ ...body, turnstileToken, clientIp });
   }
   ```
   `@Ip()` maps to `req.ip` ✅[^nest-ctrl]. Behind a load balancer, enable Fastify's `trustProxy` so `request.ip` comes from `X-Forwarded-For` instead of the proxy's socket address ✅[^fastify-req]. Spreading `body` first and the header values last stops a client from setting `turnstileToken` or `clientIp` in the JSON body.
4. **Service: write the guard as a factory that returns a `mixin()` class.**
   ```ts
   export type TurnstileOptions = { flag: string; secretKey: string };

   export const TurnstileGuard = ({ flag, secretKey }: TurnstileOptions): Type<CanActivate> => {
     @Injectable()
     class TurnstileMixinGuard implements CanActivate {
       constructor(
         @Inject(HttpService) private readonly http: HttpService,
         @Inject(ConfigService) private readonly config: ConfigService,
         @Inject(FlagService) private readonly flags: FlagService,
         @Inject(Logger) private readonly logger: Logger,
       ) {}

       async canActivate(context: ExecutionContext): Promise<boolean> {
         if (!(await this.flags.isOn(flag))) return true;
         const { turnstileToken, clientIp } = context.switchToRpc().getData();
         if (!turnstileToken) throw new TurnstileValidationException('Turnstile token missing');

         const result = await this.siteVerify(turnstileToken, clientIp);
         if (!result || result.success) return true;            // undefined = siteverify unreachable
         const codes = result['error-codes'] ?? [];
         if (codes.includes('internal-error')) return true;      // fail open, logged
         this.logger.warn(`Turnstile token rejected: ${codes.join(', ')}`);
         throw new TurnstileValidationException();
       }

       private async siteVerify(token: string, remoteIp?: string) {
         try {
           const { data } = await firstValueFrom(this.http.post(SITE_VERIFY_URL,
             { secret: this.config.get(secretKey, ''), response: token, remoteip: remoteIp || undefined },
             { timeout: 5_000 }));
           return data as { success: boolean; 'error-codes'?: string[] };
         } catch (error) {
           this.logger.warn(`siteverify unavailable: ${(error as Error).message}`);
           return undefined;
         }
       }
     }
     return mixin(TurnstileMixinGuard);
   };
   ```
   `mixin()` gives each returned class a random 21-character name and marks it `@Injectable()` ✅[^nest-mixin] ✅[^lab-nest]; passport's `AuthGuard(type)` is built the same way ✅[^passport]. Each call returns a different class ✅[^lab-nest], so two routes with different flags or secrets get two guards. The explicit `@Inject(...)` tokens keep DI working inside the factory. `siteverify` accepts JSON ✅[^sv]; `remoteip` is optional ✅[^sv]; `internal-error` is Cloudflare's "retry" code ✅[^sv]. The fail-open branches are a policy choice (`how-turnstile-verification-works.md`, Trade-offs).
5. **Give the refusal its own error code.** For example a `TurnstileValidationException` with status 400 and code `TURNSTILE_VALIDATION_ERROR`, next to the service's other exceptions. A generic 400 code would make the client unable to tell a captcha refusal from a validation error. Check that the gateway's exception mapping copies the service's code into the HTTP body.
6. **Bind it first on the route.**
   ```ts
   @GrpcMethod('FormsService', 'submit')
   @UseGuards(
     TurnstileGuard({ flag: 'forms-turnstile-captcha', secretKey: 'FORMS_TURNSTILE_SECRET_KEY' }),
     UploadTokenGuard,                       // touches the database
   )
   @UsePipes(new ZodValidationPipe(submitSchema))
   submit(dto: SubmitDto) { /* … */ }
   ```
   Guards run after middleware and before interceptors and pipes ✅[^nest-guards], and guards in one `@UseGuards` run in the order bound ✅[^nest-life], so a bot is refused before the database lookup and before body validation.
7. **Make the guard's dependencies resolvable from every module.** A guard class in `@UseGuards` is instantiated by the framework with DI ✅[^nest-guards], from the module of the controller that uses it ✅[^lab-nest]. A `@Global()` module exposes what it exports everywhere ✅[^nest-mod], and a module may re-export modules it imports ✅[^nest-mod]:
   ```ts
   @Global()
   @Module({
     imports: [HttpModule, FlagModule],
     exports: [HttpModule, FlagModule],
   })
   export class SharedModule {}
   ```
   `ConfigService` must be global too, for example `ConfigModule.forRoot({ isGlobal: true })` in the root module ⚠️ unverified (the lab provided the dependency directly).
8. **Provision the secret** per environment from your secret store into the env var named in step 6; leave it empty in committed env files. An empty secret makes siteverify answer `missing-input-secret` ✅[^lab-sv], which this guard refuses.

## Verify
| Check | Command or test | Expected |
|---|---|---|
| The token survives the gateway | Serialize a request with the gateway's `.proto`, decode with the service's | `turnstileToken` and `clientIp` present ✅[^lab-proto] |
| The guard builds in a feature module | Compile a testing module that imports the global module and a controller using the guard | Compiles ✅[^lab-nest] |
| Valid token | Service env secret = `1x0000000000000000000000000000000AA`, submit any token | The handler runs; siteverify answered `success: true` ✅[^lab-sv] |
| Rejected token | Secret = `2x0000000000000000000000000000000AA` | HTTP 400 with code `TURNSTILE_VALIDATION_ERROR`; siteverify answered `invalid-input-response` ✅[^lab-sv] |
| Reused or expired token | Secret = `3x0000000000000000000000000000000AA` | HTTP 400; siteverify answered `timeout-or-duplicate` ✅[^lab-sv] |
| No token | Omit the header | HTTP 400 before any siteverify call |
| Order | A request with a bad token and a bad upload token | The captcha error, not the upload-token error |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| The service never sees a token, though the browser sends the header | The gateway's `.proto` lacks the field; proto-loader drops it ✅[^lab-proto] | Add the field to both `.proto` files (step 2) |
| `Nest can't resolve dependencies of the 9c3110dfb781d9a7dfbd2 (?)` | The mixin guard's dependency is not available in the controller's module; the random name is the mixin class ✅[^lab-nest] | Export it from the global module (step 7) |
| Every token fails with `missing-input-secret` | The env var is empty ✅[^lab-sv] | Provision the secret (step 8) |
| Every real token fails with `invalid-input-secret` while the widget shows "Success!" | The service uses the secret of another widget than the page's sitekey ✅[^obs] (a made-up secret gives the same code ✅[^lab-sv]) | Use the secret of the widget whose sitekey the page renders |
| A junk token passes | The always-pass test secret `1x…AA` is deployed ✅[^lab-sv] | Replace it with the real secret |
| `remoteip` is the load balancer's address | `trustProxy` is off, so `request.ip` is the socket address ✅[^fastify-req] | Enable `trustProxy` for the proxies in front |

## Rollback
Turn the feature flag off: the guard returns `true` before reading the token, so the route behaves as before. The extra `.proto` fields are optional and can stay.

## Takeaways
- Forward a captcha token through a gateway as an explicit field in both `.proto` files; never rely on extra JSON keys crossing a gRPC hop. [rule-candidate]
- Parameterize per-route guards with a `mixin()` factory and explicit `@Inject` tokens. [rule-candidate]
- Bind the captcha guard before guards that read the database.
- Give captcha refusals their own error code.

## Verification status
- Verified: 37 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-04

## References
- [Validate the token](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) — Cloudflare, 2026. Rank 1. Backs: Steps 1, 4. [^sv]
- [Validating a token](https://docs.page/marsidev/react-turnstile/validating-a-token) — react-turnstile maintainers, living. Rank 1. Backs: Step 1. [^rt-val]
- [Guards](https://docs.nestjs.com/guards) — NestJS, living. Rank 1. Backs: Steps 6–7. [^nest-guards]
- [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle) — NestJS, living. Rank 1. Backs: Summary, Step 6. [^nest-life]
- [Modules](https://docs.nestjs.com/modules) — NestJS, living. Rank 1. Backs: Step 7. [^nest-mod]
- [Controllers](https://docs.nestjs.com/controllers) — NestJS, living. Rank 1. Backs: Step 3 (`@Ip()`). [^nest-ctrl]
- [injectable.decorator.ts](https://github.com/nestjs/nest/blob/master/packages/common/decorators/core/injectable.decorator.ts) — NestJS, living. Rank 1. Backs: Summary, Step 4 (`mixin`). [^nest-mixin]
- [auth.guard.ts](https://github.com/nestjs/passport/blob/master/lib/auth.guard.ts) — NestJS, living. Rank 1. Backs: Step 4 (passport's mixin guard). [^passport]
- [Request](https://fastify.dev/docs/latest/Reference/Request/) — Fastify, living. Rank 1. Backs: Step 3, Troubleshooting (`request.ip` and `trustProxy`). [^fastify-req]
- `research/cloudflare/turnstile-2026-12-04/out-proto.txt` ([README](../../../research/cloudflare/turnstile-2026-12-04/README.md)) — gRPC serialization with and without the fields. [^lab-proto]
- `research/cloudflare/turnstile-2026-12-04/out-nest-mixin.txt` — `mixin()` names and DI resolution in a testing module. [^lab-nest]
- `research/cloudflare/turnstile-2026-12-04/out-siteverify.txt` — siteverify with Cloudflare's test secrets and a made-up secret. [^lab-sv]
- `research/cloudflare/turnstile-2026-12-04/README.md`, section "Observations outside the scripts", O1 — another widget's secret answered `invalid-input-secret`. [^obs]

## Related
- `how-turnstile-verification-works.md` — the flow and the fail-open trade-off.
- `add-turnstile-to-a-react-form.md` — the browser side that sends the header.
- `test-turnstile-failure-paths.md` — making each branch of the guard fire.
- `../../nestjs/index.md` — NestJS topic.
