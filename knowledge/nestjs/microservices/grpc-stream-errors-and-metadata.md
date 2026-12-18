---
schema: knowledge-doc/v1
type: concept
topic: nestjs/microservices
status: verified
applies-to: ["NestJS 11.2.4 (@nestjs/microservices server-grpc, client-grpc, rpc-proxy; read 2026-12-18)", "@grpc/grpc-js 1.14.5", "RxJS 7.8.2"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [nestjs, grpc, server-streaming, error, status-code, metadata, trailers, exception-filter, backpressure, cancel]
---

# NestJS gRPC streams: how an error travels from the handler to the client's `error` callback

## Summary
**TL;DR:** For an rpc declared with a response stream, Nest subscribes to the Observable the handler returns and writes each value to the call. An exception (thrown, or emitted with `subscriber.error`) is caught by Nest's RPC proxy, passed to the exception filters, and the filter's error is emitted on the call. grpc-js turns that error into the call's status: `code` if it is an integer, otherwise `UNKNOWN` (2); `details` or the message; and the error's `metadata` as trailers. On the client, grpc-js raises a `ServiceError` with the same `code`, `details` and `metadata`, and Nest's gRPC client passes it unchanged to the subscriber's `error` callback.
**Use this when:** a gRPC streaming handler must refuse a request with a reason the caller can read, a caller must tell refusal codes apart, or you wonder why a refusal arrives as `UNKNOWN`.
**Not this doc:** v12 status-specific gRPC exceptions and the built-in filter → [grpc-and-brokers.md](grpc-and-brokers.md); transports and the message pipeline in general → [transports-clients-and-pipeline.md](transports-clients-and-pipeline.md).

## Problem
A backend streams frames to a gateway over gRPC. Before the first frame it may refuse: an expired token, too many open streams, a store that is down. The gateway turns each refusal into an HTTP status. The backend team writes `throw new SomeHttpStyleException(429)`, and the question is what actually crosses the wire: which gRPC code, which text, which extra fields, and where the gateway code sees them.

## Mental model
**Analogy:** a parcel service with a delivery slip. The frames are parcels. A refusal is the slip that ends the delivery: a status code printed on it, a short note (`details`), and stickers (`metadata` trailers) with anything else the sender wants to say. The parcel service only knows the printed code; the stickers are read by whoever receives the slip.

**Artifact:** the path of one refusal.

```
backend handler                     Nest RPC proxy                  custom filter
throw / subscriber.error(e) ──► result$.pipe(catchError(...)) ──► returns throwError(() => rpcErr)
                                                                   rpcErr = { code: 2, message, metadata: {error_code, message} }
writeObservableToGrpc: error(rpcErr) ──► call.emit('error', rpcErr) ──► grpc-js serverErrorToStatus
   status = { code: 2, details: message, metadata } ──► sent as the call's status + trailers
──────────────────────────── network ────────────────────────────
grpc-js client: callErrorFromStatus ──► ServiceError "2 UNKNOWN: <details>" { code, details, metadata }
Nest client-grpc: call.on('error') ──► observer.error(err)   (same object)
```

## How it works
Server side, NestJS 11.2.4 ✅[^1]:
1. **The method kind comes from the proto.** `server-grpc` uses the proto definition: a response stream gets `createStreamServiceMethod`, a plain rpc gets `createUnaryServiceMethod` (request streams have their own methods) ✅[^1].
2. **Unary calls answer on `next`.** The unary method subscribes to the handler's result and calls the gRPC callback with each value it emits (`next: data => callback(null, data)`), or with the error ✅[^1]. Emit one value from a unary handler.
3. **Streams write every value.** `writeObservableToGrpc` subscribes and calls `call.write(value)` for each `next`. When `write` returns `false`, later values wait in an array until the call emits `drain` ✅[^1].
4. **Complete ends the call; error is emitted on it.** `complete` → `call.end()`. `error` → `call.emit('error', err)`; if values are still waiting for `drain`, the error is sent after them ✅[^1].
5. **A client cancel unsubscribes.** On the call's `cancelled` event Nest unsubscribes from the handler's Observable, so its teardown runs ✅[^1].
6. **Exceptions go through the filters.** The RPC proxy awaits the handler; a thrown error, or an Observable that errors (`result.pipe(catchError(...))`), is handed to the exceptions handler, which runs the `@UseFilters()` filters ✅[^2]. A filter for gRPC returns an Observable, typically `throwError(() => err)` with `code` and `metadata` set ✅[^2].
7. **An error inside `new Observable(cb)` takes the same path.** An exception thrown synchronously in `cb`, or a rejected setup Promise forwarded with `subscriber.error(e)`, reaches `catchError` in step 6 ✅[^2][^5].

grpc-js 1.14.5 ✅[^3]:

8. **Error object to status.** `serverErrorToStatus(err)`: `code` = `err.code` when it is an integer, else `UNKNOWN`; `details` = `err.details` when it is a string, else `err.message`; trailers = `err.metadata` ✅[^3].
9. **Metadata keys are lower-cased.** `Metadata.add` and `get` lower-case the key, so `add('ERROR_CODE', …)` and `get('ERROR_CODE')` both use `error_code` ✅[^3].
10. **Client error object.** The client builds `new Error("<code> <STATUS NAME>: <details>")` and copies `code`, `details` and `metadata` onto it ✅[^3].

Client side, NestJS 11.2.4 ✅[^4]:

11. **The request is sent on `subscribe`.** A streaming client method returns an Observable; its callback creates the call. `data` → `observer.next`, `end` → `observer.complete`, `error` → `observer.error(serializeError(err))`, and `serializeError` returns the error unchanged ✅[^4].
12. **Unsubscribe cancels.** The teardown calls `call.cancel()` unless the call has finished; the resulting `Cancelled` error is not forwarded when the client cancelled ✅[^4].

## Worked example
A backend keeps at most 3 open streams per token. Its global gRPC filter turns HTTP-style exceptions into gRPC errors: HTTP status → gRPC code through a lookup table that has no entry for 429 (so 429 → `UNKNOWN`), and the app's error code and message into metadata. Measured with a real grpc-js server and the Nest gRPC client in one process ✅[^5]:

| Step | Who | Value |
|---|---|---|
| 1 | Handler, 4th stream for the token | `throw new TooManyRequestsException('Too many open streams for this token')` (status 429, code `ERR-429`) inside the stream setup; forwarded with `subscriber.error` |
| 2 | RPC proxy → filter | Filter returns `throwError(() => grpcErr)` with `code: 2`, metadata `ERROR_CODE=ERR-429`, `MESSAGE=Too many open streams for this token` |
| 3 | `writeObservableToGrpc` → grpc-js | Status `2`, details `Too many open streams for this token`, trailers `error_code`, `message` |
| 4 | grpc-js client | `ServiceError`: message `2 UNKNOWN: Too many open streams for this token`, `code: 2`, `metadata` |
| 5 | Nest client → caller's `error` callback | The same object; `err.metadata.get('ERROR_CODE')[0]` is `ERR-429` |

A caller that maps errors to HTTP can then use the metadata code instead of the gRPC code (here, any code ending in `429` → HTTP 429).

## Edge cases
| Case | What happens | Notes |
|---|---|---|
| Error after some frames were written | The frames arrive, then the error status ✅[^1] | The caller's `next` ran before its `error` |
| Error while values wait for `drain` | Sent after the waiting values ✅[^1] | |
| Error object with a non-integer `code` (for example `'ERR-429'`) | Status `UNKNOWN` ✅[^3] | Put app codes in metadata, not in `code` |
| Client cancels | Server teardown runs; the client's own `Cancelled` error is swallowed ✅[^1][^4] | Release per-stream resources in teardown |
| Streaming client method never subscribed | No call is made ✅[^4] | |

## Trade-offs
| Choice | Gain | Cost |
|---|---|---|
| Real gRPC code (`RESOURCE_EXHAUSTED` for limits) | Any gRPC client understands it | Needs an entry in the HTTP-to-gRPC table, which every endpoint shares |
| `UNKNOWN` + app code in metadata | No shared table change; the caller reads one field for every app error | Plain gRPC tools only see `UNKNOWN` |

## Takeaways
- In a Nest gRPC filter, set `code` to an integer status and put app error codes in `metadata`; grpc-js sends both. [rule-candidate]
- Read refusal reasons on the client from `err.metadata.get(key)`, not from `err.message`, which grpc-js prefixes with the code.
- Release per-stream resources in the Observable's teardown: a client cancel runs it.

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18
- Sources read 2026-12-18 in NestJS 11.2.4 and grpc-js 1.14.5; the Worked example was run as an in-process gRPC test on 2026-12-18.

## References
- NestJS 11.2.4 `@nestjs/microservices/server/server-grpc.js` (`createServiceMethod`, `createUnaryServiceMethod`, `createStreamServiceMethod`, `writeObservableToGrpc`), read in the installed package 2026-12-18; on GitHub (default branch): [nestjs/nest `packages/microservices/server/server-grpc.ts`](https://github.com/nestjs/nest/blob/master/packages/microservices/server/server-grpc.ts). Backs: server steps 1–5, Edge cases. [^1]
- NestJS 11.2.4 `@nestjs/microservices/context/rpc-proxy.js` and `exceptions/rpc-exceptions-handler.js`, read 2026-12-18; [nestjs/nest `packages/microservices/context/rpc-proxy.ts`](https://github.com/nestjs/nest/blob/master/packages/microservices/context/rpc-proxy.ts). Backs: steps 6–7 (`catchError` on Observable results, custom filters first). [^2]
- @grpc/grpc-js 1.14.5 `build/src/server-call.js` (`serverErrorToStatus`), `metadata.js` (`normalizeKey`), `call.js` (`callErrorFromStatus`), read 2026-12-18; [grpc/grpc-node `packages/grpc-js/src/server-call.ts`](https://github.com/grpc/grpc-node/blob/master/packages/grpc-js/src/server-call.ts). Backs: steps 8–10. [^3]
- NestJS 11.2.4 `@nestjs/microservices/client/client-grpc.js` (stream method, teardown, `GRPC_CANCELLED`) and `client/client-proxy.js` (`serializeError`), read 2026-12-18; [nestjs/nest `packages/microservices/client/client-grpc.ts`](https://github.com/nestjs/nest/blob/master/packages/microservices/client/client-grpc.ts). Backs: steps 11–12. [^4]
- In-process gRPC test, 2026-12-18: a NestJS 11.2.4 gRPC server and `ClientProxyFactory` client over grpc-js 1.14.5; the 4th stream of one token ended with code `UNKNOWN` and metadata `ERROR_CODE=ERR-429`, and a client unsubscribe ran the server teardown that released the slot. Backs: Worked example, step 7, Edge cases. [^5]

## Related
- [grpc-and-brokers.md](grpc-and-brokers.md) — v12 status-specific exceptions and `GrpcExceptionFilter`.
- [nestjs/request-pipeline/sse-handler-lifecycle.md](../request-pipeline/sse-handler-lifecycle.md) — turning the refusal into an HTTP status before an SSE stream starts.
- [rxjs/observable-observer-and-subscriber.md](../../rxjs/observable-observer-and-subscriber.md) — why the client call is sent on `subscribe`.
