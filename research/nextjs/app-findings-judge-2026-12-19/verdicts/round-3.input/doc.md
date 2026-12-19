# Client-function finding audit

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A Server Component calls a plain function exported from a `'use client'` module, for example a parser kept next to the Client Component that uses it | The call throws "Attempted to call parseTab() from the server but parseTab is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component." ✅[^flight-refs][^lab-client-fn]. In a lab on next 16.5.2, a prerendered page with the call failed `next build`; a page that awaits `searchParams` built cleanly and answered a request with status 500 ✅[^lab-client-fn]. An app on 16.5.2 hit it on such a per-request page, which `next build` had passed, and fixed it by moving the function to a module without the directive ✅[^app] | A server module that imports from a `'use client'` module may use what it imports only as a component or as serializable prop values: "Any other use case will throw an exception" ✅[^useclient]. The error is thrown where the page renders, so in the lab `next build` reported it only for the page it prerendered ✅[^lab-client-fn] |

## References
- ['use client'](https://react.dev/reference/rsc/use-client) — React team, living (v19.3). Rank 1. Backs: directive rules, the module dependency tree, serializable props, Server Components as JSX props. [^useclient]
- [ReactFlightWebpackReferences.js at v19.3.1](https://github.com/react/react/blob/v19.3.1/packages/react-server-dom-webpack/src/ReactFlightWebpackReferences.js) — React team, 2026. Rank 1. Backs: Edge cases, the error a server call of a client function throws. [^flight-refs]
- [`research/nextjs/lab-client-function-2026-12-19/`](../../../research/nextjs/lab-client-function-2026-12-19/README.md) — the lab of 2026-12-19: next 16.5.2 (Turbopack), react 19.3.1, Node.js 24.22.1 on Windows 11; raw outputs `out/build-1-static-and-dynamic.txt`, `out/build-2-dynamic-only.txt`, `out/start.txt`, `out/curl-dynamic.txt`. [^lab-client-fn]
- [`research/social-network-app-2026-12-16/`](../../../research/social-network-app-2026-12-16/README.md) — findings from building an app on next 16.5.2 (entry E1). [^app]
