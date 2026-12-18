---
schema: knowledge-doc/v1
type: concept
topic: nestjs/microservices
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/microservices, @nestjs/platform-express)", "NestJS 11.2.4 source (pipe metadata type for @Payload, read 2026-12-18)", "rxjs 7.8.2", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-18
last-updated: 2026-12-18
derived-from: [nestjs/microservices/microservices-deep-dive.md]
tags: [nestjs, microservices, transports, tcp, ClientProxy, MessagePattern, EventPattern, RpcException, hybrid-application, pre-request-hooks, inheritAppConfig]
ranked-sources: true
---

# NestJS microservices: transports, clients and the message pipeline

## Summary
**TL;DR:** A Nest microservice receives messages through a transporter (TCP by default; Redis, MQTT, NATS, RabbitMQ, Kafka, gRPC or a custom one) and routes them by pattern to `@MessagePattern()` handlers (request-response) or `@EventPattern()` handlers (fire-and-forget) ✅[^docs-basics]. On the client side, `ClientProxy.send()` returns a cold `Observable` that sends nothing until subscribed and has no default timeout, while `emit()` is hot and sends at once ✅[^docs-basics][^lab]. Each message runs through v12 pre-request hooks, then guards, interceptors, pipes and the handler; errors travel back as `{"status":"error","message":…}` from `RpcException`, and an `HttpException` arrives as `Internal server error` ✅[^docs-hooks][^docs-filters][^lab].
**Use this when:** you build a Nest microservice or a client for one, add a microservice listener to an HTTP app, or wonder why a guard, interceptor or timeout does not apply to messages.
**Not this doc:** gRPC and broker-specific behaviour (NATS, Kafka) → `nestjs/microservices/grpc-and-brokers.md`; the HTTP pipeline → `nestjs/request-pipeline/request-lifecycle.md`.

## Problem
A microservice call looks like a function call but crosses a network. Code written as if it were local forgets to subscribe (so nothing is sent), never times out (so a lost reply hangs the caller), throws HTTP exceptions (which arrive as generic errors), or assumes the HTTP app's global guards and interceptors also protect message handlers, which they do not by default.

## Mental model
**Analogy:** a company switchboard. Patterns are extension numbers; `@MessagePattern` is a desk that answers the phone, `@EventPattern` is a notice board. `send()` is a call you have prepared but not dialled until you subscribe; `emit()` is a notice pinned the moment you write it. Pre-request hooks are the reception desk that every caller passes before security (guards).

**Artifact:**
```ts
@Controller() class MathController {
  @MessagePattern({ cmd: 'sum' }) sum(@Payload() data: number[]) { return data.reduce((a, b) => a + b, 0); }
  @EventPattern('user_created') created(@Payload() user: unknown) {}
}
const server = await NestFactory.createMicroservice(AppModule, { transport: Transport.TCP, options: { port: 4100 } });
server.registerPreRequestHook((ctx, next) => next());          // before listen()
await server.listen();
await lastValueFrom(client.send({ cmd: 'sum' }, [1, 2, 3]).pipe(timeout(5000)));  // 6
```

## How it works
1. **Transporters and patterns.** Nest ships several transporters, TCP by default; most support both request-response and event-based messaging ✅[^docs-basics]. A pattern is a plain value, a string or an object, serialized with the message ✅[^docs-basics].
2. **Handlers.** `@MessagePattern()` handlers answer; they may return a value, a promise, or an `Observable` whose values are emitted until it completes ✅[^docs-basics]. `@EventPattern()` handlers do not answer ✅[^docs-basics].
3. **Clients.** `ClientsModule.register([{ name, transport, options }])` provides a `ClientProxy` under the `name` token; `ClientProxyFactory.create()` builds one from runtime configuration ✅[^docs-basics]. The proxy connects lazily on the first call, or eagerly with `await client.connect()` ✅[^docs-basics].
4. **`send()` and `emit()`.** `send(pattern, payload)` returns a cold `Observable`: nothing is sent until you subscribe; `emit()` returns a hot one and delivers whether or not you subscribe ✅[^docs-basics]. `send()` has no default timeout; use RxJS `timeout()` ✅[^docs-basics].
5. **Metadata.** `client.setOnDispatchHook((packet) => { packet.metadata = {…}; })` attaches values to every outgoing message; handlers read them with the transport context's `getMetadata()`; TCP and Redis carry them in the packet, NATS, Kafka, RabbitMQ, MQTT 5 and gRPC as headers ✅[^docs-basics].
6. **Pre-request hooks (v12).** Hooks registered with `registerPreRequestHook()` run in registration order before guards, interceptors and pipes; each receives an `ExecutionContext` and `next`; a hook that does not call `next()` stops the handler; hooks registered after initialization are ignored with a warning ✅[^docs-hooks]. In a hybrid app, `connectMicroservice()` initializes the microservice at once unless `deferInitialization: true` ✅[^docs-hooks].
7. **Errors.** Throw `RpcException`: a string becomes `{ status: 'error', message }`, an object is returned as is ✅[^docs-filters]. An `HttpException` reaches the client as a generic `Internal server error` unless a filter converts it ✅[^docs-pipes]. A guard that returns `false` produces an `RpcException` with `Forbidden resource` ✅[^docs-guards]. A microservice exception filter's `catch()` must return an `Observable`, and an event handler has no response stream for errors ✅[^docs-filters].
8. **Hybrid applications.** `app.connectMicroservice()` adds listeners to an HTTP app and `startAllMicroservices()` starts them ✅[^docs-hybrid]. Global pipes, interceptors, guards and filters of the HTTP app (`useGlobal*()` or `APP_*`) do not apply to connected microservices unless `connectMicroservice()` gets `inheritAppConfig: true`, with the `useGlobal*()` calls made before it ✅[^docs-hybrid]. Starting microservices before `app.listen()` or `app.init()` lets them consume messages before lifecycle hooks complete ✅[^docs-hybrid].

## Worked example
One TCP microservice with two pre-request hooks, a guard, an interceptor and a pipe on the `pipeline` pattern; a client with a dispatch hook that sets `x-correlation-id: corr-42` ✅[^lab]:

| Client call | Result |
|---|---|
| `send({ cmd: 'sum' }, [1, 2])` and `emit('user_created', { id: 7 })`, neither subscribed | sum handler calls: 0; event handler calls: 1 |
| `send({ cmd: 'sum' }, [1, 2, 3])` | `6` |
| `send({ cmd: 'stream' })`, handler returns `of(1, 2, 3)` | `[1,2,3]` |
| `send('no.such.pattern')` | error `"There is no matching message handler defined in the remote service."` |
| handler throws `RpcException('Invalid credentials.')` | error `{"status":"error","message":"Invalid credentials."}` |
| handler throws `RpcException({ code: 'E_RATE', retryAfter: 5 })` | error `{"code":"E_RATE","retryAfter":5}` |
| handler throws `ForbiddenException('nope')` | error `{"status":"error","message":"Internal server error"}` |
| handler never resolves, `.pipe(timeout(300))` | `TimeoutError` `Timeout has occurred` |
| `send('meta')`, handler returns `{ metadata: ctx.getMetadata() }` | `{"metadata":{"x-correlation-id":"corr-42"}}` (corrected on 2026-12-04: this row said the handler returned `ctx.getMetadata()` and showed `{"x-correlation-id":"corr-42"}`; `src/tcp-pipeline.ts` wraps the value in `metadata`, and `out/tcp-pipeline.txt` prints the wrapped object) |
| `send('pipeline', { n: 1 })` | order: hook 1 → hook 2 → guard (`type=rpc`) → interceptor before → pipe → handler → interceptor after |
| `send('pipeline', { deny: true })` | hooks → guard, then error `Forbidden resource` |
| `send('pipeline', { block: true })`, hook 2 returns `of({ blockedByHook: true })` without `next()` | `{"blockedByHook":true}`; no guard, pipe or handler ran |
| a hook registered after `listen()` | warning `Cannot apply global preRequest hooks: registration must occur before initialization.`; never ran |
| hybrid app, `useGlobalInterceptors(tag)`, `inheritAppConfig: false` / `true` | TCP reply `"pong over tcp"` / `{"taggedBy":"global interceptor (rpc)",…}`; HTTP tagged both times |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `send()` result never subscribed | Nothing sent ✅[^lab] | Cold `Observable` ✅[^docs-basics] |
| `emit()` result ignored | Event still delivered ✅[^lab] | Hot `Observable` ✅[^docs-basics] |
| No `timeout()` on `send()` | Waits until the connection closes, then `Connection closed` ✅[^docs-basics] | No default timeout ✅[^docs-basics] |
| `HttpException` in a message handler | Client sees `Internal server error` ✅[^lab] | Only `RpcException` is serialized with its message ✅[^docs-pipes][^docs-filters] |
| Global HTTP guard in a hybrid app | Does not protect message handlers ✅[^docs-hybrid] | Not inherited unless `inheritAppConfig` ✅[^docs-hybrid][^lab] |
| Hook registered after `listen()` | Ignored, warning logged ✅[^lab] | Hooks bind at initialization ✅[^docs-hooks] |
| A pipe that only checks `metadata.type === 'body'` on a `@Payload()` (gRPC or any transport) | It runs: the pipe sees `type: 'body'` ✅[^src-paramtype] | `RpcParamtype.PAYLOAD` is 3, the same number as `RouteParamtypes.BODY`; the RPC context passes that number to the pipes consumer, whose `exchangeEnumForString` turns 3 into `'body'` ✅[^src-paramtype]. A body-only validation pipe (for example a Zod pipe that skips non-body params) therefore validates gRPC requests too |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Request-response (`send`) | Caller learns the result and errors ✅[^docs-basics] | Two channels, timeouts to manage ✅[^docs-basics] |
| Events (`emit`) | No waiting ✅[^docs-basics]; one-to-many on brokers such as NATS ✅[^docs-nats] | No reply and no error path back ✅[^docs-filters] |
| Pre-request hook | Runs before guards, for context such as `AsyncLocalStorage` ✅[^docs-hooks] | Must be registered before initialization ✅[^docs-hooks] |

## Takeaways
- Pipe every `send()` through `timeout()`. [rule-candidate]
- Throw `RpcException` (or a transport-specific exception) from message handlers, guards and pipes, never `HttpException`. [rule-candidate]
- In hybrid apps, set `inheritAppConfig: true` (after `useGlobal*()`) or bind guards on the microservice controllers themselves. [rule-candidate]
- Register pre-request hooks before `listen()`, and pass `deferInitialization: true` to `connectMicroservice()` when hooks are needed in a hybrid app.

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18
- 2026-12-18: the `@Payload()` pipe row was read in the NestJS 11.2.4 sources and seen in a gRPC service whose Zod pipe rejected a malformed request with its validation error.

## References
- [`research/nestjs/microservices-grpc-2026-12-04/`](../../../research/nestjs/microservices-grpc-2026-12-04/README.md) — the lab of 2026-12-04: `@nestjs/microservices` 12.6.3 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`; probes `src/tcp-pipeline.ts`, `src/hybrid.ts`, raw outputs `out/tcp-pipeline.txt`, `out/hybrid.txt`. [^lab]
- [Microservices: overview](https://docs.nestjs.com/microservices/basics) — NestJS, living. Rank 1. Backs: transporters, patterns, handlers, clients, lazy connection, cold `send()` and hot `emit()`, timeouts, metadata hooks. [^docs-basics]
- [Pre-request hooks](https://docs.nestjs.com/microservices/pre-request-hooks) — NestJS, living. Rank 1. Backs: hook order, `next()`, registration timing, hybrid `deferInitialization`. [^docs-hooks]
- [Microservices: exception filters](https://docs.nestjs.com/microservices/exception-filters) — NestJS, living. Rank 1. Backs: `RpcException` shapes, filters return an `Observable`, event handlers have no response stream. [^docs-filters]
- NestJS 11.2.4 sources (installed packages, read 2026-12-18): `@nestjs/microservices/enums/rpc-paramtype.enum.js` (`PAYLOAD = 3`), `@nestjs/common/enums/route-paramtypes.enum.js` (`BODY = 3`), `@nestjs/microservices/context/rpc-context-creator.js` line 115 (`pipesConsumer.apply(value, { metatype, type, data }, pipes)`), `@nestjs/core/pipes/params-token-factory.js` (`exchangeEnumForString`: `BODY` → `'body'`). Same file on GitHub (default branch): [nestjs/nest `packages/microservices/enums/rpc-paramtype.enum.ts`](https://github.com/nestjs/nest/blob/master/packages/microservices/enums/rpc-paramtype.enum.ts). Rank 1. Backs: the `@Payload()` pipe row. [^src-paramtype]
- [Microservices: pipes](https://docs.nestjs.com/microservices/pipes) — NestJS, living. Rank 1. Backs: `HttpException` becomes `Internal server error`. [^docs-pipes]
- [Microservices: guards](https://docs.nestjs.com/microservices/guards) — NestJS, living. Rank 1. Backs: a `false` guard throws `RpcException` `Forbidden resource`. [^docs-guards]
- [Hybrid application](https://docs.nestjs.com/faq/hybrid-application) — NestJS, living. Rank 1. Backs: `connectMicroservice`, `startAllMicroservices` order, `inheritAppConfig`. [^docs-hybrid]
- [NATS](https://docs.nestjs.com/microservices/nats) — NestJS, living. Rank 1. Backs: Trade-offs, events fan out to every subscriber on a broker. [^docs-nats]
- `nestjs/microservices/microservices-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/microservices/grpc-and-brokers.md` — gRPC, NATS and Kafka specifics.
- `nestjs/request-pipeline/request-lifecycle.md` — the HTTP pipeline the message pipeline mirrors.
- `nestjs/request-pipeline/execution-context-and-custom-decorators.md` — `getType()` and `switchToRpc()`.
