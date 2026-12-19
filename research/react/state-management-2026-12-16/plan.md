# Plan: React state management (research run 2026-12-16)

## Question

Which state belongs where in a React 19 app, and how do the main stores model state and subscriptions? Covers local state, lifted state, reducers, context (and what a context change costs in re-renders), `useSyncExternalStore`; Redux Toolkit 2.16 with react-redux 9.3, Zustand 5.1, Jotai 3.1, MobX 7.1 with mobx-react-lite 5.1, XState 5.33 with @xstate/react 6.1 (npm `latest` on 2026-12-16; workers confirm which version each page describes); when each fits; why server state (data a backend owns) should not be copied into a client store; and how stores behave with Next.js App Router Server Components (a store per request, no global store on the server).

## Sub-questions per profile

- **taxonomy**: the vocabulary and the categories of state. What the React docs call each kind of state and each technique (local state, lifting state up, reducer, context, external store, derived/redundant state, "single source of truth"); what "server state" versus "client state" (UI state) means, and who uses those terms; the store families by how they model state (one immutable tree with actions, a hook store, atoms, observables, state machines/actors). Output: the terms every later worker uses, each backed by a Rank 1 or 3 fact.
- **ground-truth**: the exact rules and APIs from the official docs. `useSyncExternalStore` (signature, `getSnapshot` caching, `getServerSnapshot`); `useContext`/context re-render behaviour; Redux style guide rules (priority A/B, what goes in the store); Zustand `create`, selectors and `useShallow`; Jotai `atom`/`Provider`/store; MobX observables, actions, `observer`; XState machines, actors and `useActor`/`useSelector`. For each store: how state is held, how a component subscribes, what re-renders it, and the version the page describes.
- **practitioner**: how stores are set up in real apps, above all with the Next.js App Router: a store per request created in a client provider (Redux and Zustand Next.js guides), why Server Components cannot read a store, hydration of initial state; scaling up with reducer plus context (react.dev); when each store fits, as the maintainers say it.
- **pitfall**: the misconceptions and failure modes, each with its harm as the source states it: "context is a state manager"; "every app needs a global store"; "API data belongs in the Redux/Zustand store"; "a module-level store is safe on the server" (state shared across requests or users). Also: context value rebuilt on every render, selectors returning new objects, redundant/duplicated state.

## Out of scope

- Fetching and caching libraries (TanStack Query, SWR, RTK Query, Apollo Client): a sibling run (`react/data-fetching`). The doc names them only as the home of server state.
- Form state: `knowledge/react-hook-form/` covers it.
- The JavaScript language (closures, modules, immutability basics): `knowledge/javascript/`.
- React rendering internals beyond what a state choice needs (`react/core`, sibling run), and Next.js caching layers (`nextjs/data-and-caching`, sibling run).
- React Native; class components; Recoil, Valtio, Signals and other stores not named in the request.

## Existing docs to link instead of repeating

- `knowledge/javascript/best-practices/browser-component-frameworks.md`: rules `JB-F2` (a Redux selector returning a new object re-renders on every action), `JB-F3` (cache the `useSyncExternalStore` snapshot), `JB-F4` (split fast-changing context values, memoize the provider value). The new doc links these rules and does not restate their evidence.
- `knowledge/performance/code-review/problem-classes-web-and-mobile-clients.md`: problem class `broad-store-subscription`.
- `knowledge/react-hook-form/index.md`: form state.
- `knowledge/javascript/index.md`: the language.
- Sibling subtopics, empty today: `knowledge/react/data-fetching/`, `knowledge/react/core/`, `knowledge/nextjs/rendering-and-routing/`.

## Settings

- `topic:` `react/state-management` (folder exists, empty index).
- `MODE`: `full-verified`.
- `CAP`: 4 per profile, as requested. **Decision for V:** ground-truth has 6 seeds (one React page and five store doc sites) and needs at least 7 pages to cover React's `useSyncExternalStore` and `useContext` plus five stores. At CAP 4, two or three stores lose their Rank 1 page and their claims would rest on practitioner pages or drop out. Proposal: CAP 7 for ground-truth only (about +100k tokens); otherwise keep 4 and accept thinner store coverage.
- Rate limits: eight other sessions fetch at the same time; every worker is told to back off on a rate limit rather than retry hard.
- Client-rendered doc sites (zustand.docs.pmnd.rs, jotai.org, stately.ai): workers fall back to the Markdown source in the project's own GitHub repository (pmndrs/zustand `docs/`, pmndrs/jotai `docs/`, statelyai/docs) when the rendered page saves little text.

## Seeds (workers confirm each)

- taxonomy: https://react.dev/learn/managing-state
- ground-truth: https://react.dev/reference/react/useSyncExternalStore , https://redux.js.org/style-guide/ , https://zustand.docs.pmnd.rs/ , https://jotai.org/docs , https://mobx.js.org/README.html , https://stately.ai/docs
- practitioner: https://redux.js.org/usage/nextjs , https://zustand.docs.pmnd.rs/guides/nextjs , https://react.dev/learn/scaling-up-with-reducer-and-context
- pitfall: https://redux.js.org/faq/general#when-should-i-use-redux , https://tkdodo.eu/blog (the worker picks the posts on server state versus client state and on context)
- Suggested, not requested (worker may take them within CAP): https://react.dev/reference/react/useContext (ground-truth: re-render rule), https://react.dev/learn/passing-data-deeply-with-context ("Before you use context", pitfall).

## Probes

Most claims are about library behaviour that needs `react` and the store packages installed, which the probe runtimes do not provide; those rest on the docs. One possible `node24` probe with no dependencies: a module-level object mutated by two simulated requests in one process shows that module state is shared across requests (worded as an observation on Node 24).

## Doc budget

At most 80 ✅ claims: about 25 for built-in React state and context, about 30 for the five stores (state model, subscription, when it fits, for each), about 10 for server state and Next.js, the rest for `## 6.` misconceptions.

## Token estimate

- 4 workers at CAP 4: about 4 × 135k = 540k (with ground-truth at CAP 7: about 640k).
- Judge: about 2,600 tokens per claim; 80 claims ≈ 210k per round; up to 3 rounds (2 patch rounds) ≈ 210k–630k.
- Orchestrator (reading passages, writing, patching): about 250k.
- Total: about 1.0M tokens with one judge round, up to about 1.5M with two patch rounds.
