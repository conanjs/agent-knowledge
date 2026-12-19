---
schema: knowledge-doc/v1
type: reference
topic: react/core
status: verified
applies-to: ["react 18.3 to 19.0", "react-dom 18.3 to 19.0", "@types/react and @types/react-dom 19", "React 19 Upgrade Guide (react.dev, read 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-19
tags: [react, react-19, react-18, upgrade, migration, breaking-changes, codemod, typescript, removed-apis]
derived-from: [react/core/react-core-deep-dive.md]
ranked-sources: true
---

# Upgrading React 18 to 19: breaking changes, removals and codemods

## Summary
**TL;DR:** The official path is React 18.3 first (18.2 plus warnings for everything 19 removes), then React 19 with the new JSX transform, then the codemod recipe `npx codemod@latest react/19/migration-recipe` and, for TypeScript, `npx types-react-codemod@latest preset-19`. React 19 removes APIs that were deprecated for years (`propTypes` checks, string refs, Legacy Context, `ReactDOM.render`, `findDOMNode`, UMD builds), stops re-throwing render errors, and changes some TypeScript types.
**Use this when:** you plan or review an upgrade from React 18 to 19, a build or test fails after the version bump, or you need the replacement for a removed API and the codemod that applies it.
**Not this doc:** what the new React 19 APIs do → `react/core/suspense-transitions-and-actions.md`; which later minor added what → `react/core/react-19-apis-and-rules.md`; upgrading Next.js itself → `nextjs/versions-and-upgrade.md`.

## Scope
Everything the React 19 Upgrade Guide lists for moving an application from React 18 to React 19.0: the order of work, the install and codemod commands, removed and deprecated APIs with their replacements, behaviour changes, and TypeScript type changes, plus the React 19 release post's replacements for `forwardRef`, `<Context.Provider>` and `useFormState`. A codemod is a script that rewrites source code automatically, here run through the `codemod` and `types-react-codemod` command-line tools. JSX is JavaScript XML, the HTML-like syntax components return; UMD is Universal Module Definition, a script format that loads without a build step; ESM is ECMAScript modules; a CDN is a content delivery network. This is a reference, not a how-to: the guide gives an order of work but no single check that proves an upgrade complete. Changes in 19.1 to 19.3 are not covered.

## Catalog
### Order of work

| # | Action | Command or detail |
|---|---|---|
| 1 | Upgrade to React 18.3 first | `react@18.3` is identical to 18.2 but adds warnings for deprecated APIs and other changes that are needed for React 19; the guide recommends it to identify issues before upgrading ✅[^upgrade] |
| 2 | Enable the new JSX transform | Required in React 19; without it React logs a warning that the app or one of its dependencies is using an outdated JSX transform ✅[^upgrade] |
| 3 | Install React 19 | `npm install --save-exact react@^19.0.0 react-dom@^19.0.0` ✅[^upgrade] |
| 4 | Update the types (TypeScript only) | `npm install --save-exact @types/react@^19.0.0 @types/react-dom@^19.0.0` ✅[^upgrade] |
| 5 | Run the codemod recipe | `npx codemod@latest react/19/migration-recipe`; it runs `replace-reactdom-render`, `replace-string-ref`, `replace-act-import`, `replace-use-form-state` and `prop-types-typescript`, and does not include the TypeScript changes ✅[^upgrade] |
| 6 | Run the type codemods (TypeScript only) | `npx types-react-codemod@latest preset-19 ./path-to-app`; optionally, if you have a lot of legacy code relying on unsound access to `element.props`, you can also run `npx types-react-codemod@latest react-element-default-any-props ./path-to-your-react-ts-files` ✅[^upgrade] |

### Removed in React 19

| Removed | Deprecated since | Replacement | Codemod (`npx codemod@latest …`) |
|---|---|---|---|
| `propTypes` checks: using them is silently ignored ✅[^upgrade] | April 2017 (v15.5.0) | TypeScript or another type-checking solution | `react/prop-types-typescript` |
| `defaultProps` on function components ✅[^upgrade] | — | ES6 default parameters; class components continue to support `defaultProps` | — |
| Legacy Context (`contextTypes`, `getChildContext`) ✅[^upgrade] | October 2018 (v16.6.0) | `contextType` | — |
| String refs ✅[^upgrade] | March 2018 (v16.3.0) | Ref callbacks | `react/19/replace-string-ref` |
| Module pattern factories ✅[^upgrade] | August 2019 (v16.9.0) | Regular functions | — |
| `React.createFactory` ✅[^upgrade] | February 2020 (v16.13.0) | JSX | — |
| `react-test-renderer/shallow` ✅[^upgrade] | — | Install `react-shallow-renderer` directly; the guide recommends migrating tests to `@testing-library/react` or `@testing-library/react-native` | — |
| `react-dom/test-utils`, every function except `act` ✅[^upgrade] | — | None in the package: they error when called; the warning page lists alternatives | — |
| `ReactDOM.render` ✅[^upgrade] | March 2022 (v18.0.0) | `createRoot` from `react-dom/client` | `react/19/replace-reactdom-render` |
| `ReactDOM.hydrate` ✅[^upgrade] | March 2022 (v18.0.0) | `hydrateRoot` from `react-dom/client` | `react/19/replace-reactdom-render` |
| `ReactDOM.unmountComponentAtNode` ✅[^upgrade] | March 2022 (v18.0.0) | `root.unmount()` | `react/19/replace-reactdom-render` |
| `ReactDOM.findDOMNode` ✅[^upgrade] | October 2018 (v16.6.0) | DOM refs | — |
| UMD builds ✅[^upgrade] | — | For a script tag, an ESM-based CDN such as esm.sh | — |

### Deprecated in React 19, or announced for deprecation

| Deprecated | Use instead | Source |
|---|---|---|
| `element.ref` | `element.props.ref`, because `ref` is now a regular prop | ✅[^upgrade] |
| `react-test-renderer` (logs a deprecation warning and has switched to concurrent rendering) | `@testing-library/react` or `@testing-library/react-native` | ✅[^upgrade] |
| `ReactDOM.useFormState`, the Canary-release name | `React.useActionState` | ✅[^blog-19] |
| `act` from `react-dom/test-utils`, which logs that it is deprecated in favor of `React.act` | `act` from `react` (codemod `react/19/replace-act-import`) | ✅[^upgrade] |
| `forwardRef` (not yet deprecated: the post says future versions will deprecate and remove it) | `ref` as a prop of a function component; new function components no longer need `forwardRef` | ✅[^blog-19] |
| `<Context.Provider>` (not yet deprecated: the post says future versions will deprecate it) | Render `<Context>` itself as the provider | ✅[^blog-19] |
| Calling a ref callback with `null` on unmount (not yet deprecated: the post says future versions will deprecate it) | Return a cleanup function from the ref callback; React then calls the cleanup on unmount and skips the `null` call | ✅[^blog-19] |

### Behaviour changes

| Area | React 18 | React 19 |
|---|---|---|
| Errors thrown during render | Caught and rethrown; in development also logged to `console.error`, giving duplicate logs ✅[^upgrade] | Not re-thrown: errors not caught by an Error Boundary are reported to `window.reportError`, and caught ones to `console.error`; `createRoot` and `hydrateRoot` accept `onUncaughtError` and `onCaughtError` for custom handling ✅[^upgrade] |
| A component suspends | The suspended siblings were rendered, and then the fallback was committed ✅[^upgrade] | The fallback is committed, and then the suspended siblings are rendered, so fallbacks display faster ✅[^upgrade] |
| Strict Mode, second render in development | — | `useMemo` and `useCallback` reuse the memoized results of the first render; ref callback functions are double-invoked on initial mount ✅[^upgrade] |
| React internals | `SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED` | Suffix renamed to `_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE`; libraries that depend on internals may block the upgrade ✅[^upgrade] |

### TypeScript type changes

| Change | What to do | Codemod name in `types-react-codemod` |
|---|---|---|
| A ref callback may only return a cleanup function; any other return value is rejected ✅[^upgrade] | Stop using implicit returns: `ref={current => (instance = current)}` becomes `ref={current => {instance = current}}` | `no-implicit-ref-callback-return` (in `preset-19`) |
| `useRef` requires an argument; all refs are mutable; `MutableRefObject` is deprecated in favour of a single `RefObject` type ✅[^upgrade] | Pass an initial value, for example `useRef<T>(null)` or `useRef(undefined)` | `refobject-defaults` (in `preset-19`) |
| The props of a `ReactElement` default to `unknown` instead of `any` ✅[^upgrade] | Pass a type argument to `ReactElement`, or handle `unknown` | `react-element-default-any-props` (separate) |
| The global `JSX` namespace is removed in favour of `React.JSX` ✅[^upgrade] | Wrap module augmentation of the JSX namespace in `declare module "…"`, with the specifier of your JSX runtime | `scoped-jsx` (in `preset-19`) |
| `useReducer` no longer accepts the full reducer type as a type parameter ✅[^upgrade] | Pass no type arguments and annotate the reducer's parameters, or pass both the state and the action type | — |

## Lookup notes
- **How much breaks.** The guide's own estimate is that the breaking changes are not expected to impact most apps ✅[^upgrade]. The 19.0.0 changelog repeats the advice with a patch number: upgrade to 18.3.1 first ✅[^changelog].
- **One codemod, three removals.** `react/19/replace-reactdom-render` covers `ReactDOM.render`, `ReactDOM.hydrate` and `unmountComponentAtNode` ✅[^upgrade].
- **`codemod`, not `react-codemod`.** The codemods live in the `react-codemod` repository, but the guide recommends running them with the `codemod` command because it runs faster, handles more complex migrations and supports TypeScript better ✅[^upgrade].
- **Error reporting in production.** The guide says the error change should not impact most apps, but an app whose production error reporting relies on errors being re-thrown may need to update its error handling ✅[^upgrade].
- **Tests.** Shallow rendering depends on React internals and can block future upgrades ✅[^upgrade]; plan the move off `react-test-renderer` with the upgrade, not after it.
- **Form resets after the upgrade.** Passing a function to a `<form>` `action` resets the form automatically for uncontrolled components when the Action succeeds ✅[^blog-19]; the mechanism is in `react/core/suspense-transitions-and-actions.md`.
- **Dates on the two posts.** The release post was first published on 04/25/2024 and updated on 12/05/2024 with the stable release ✅[^blog-19]; 19.0.0 itself is dated December 5, 2024 in the changelog ✅[^changelog].
- **Next.js.** The Next.js side of an upgrade is in `nextjs/versions-and-upgrade.md`.

## Takeaways
- Go through 18.3 and clear its warnings before installing 19. [rule-candidate]
- Run `react/19/migration-recipe` and, in TypeScript projects, `preset-19`, then review the diff: neither covers every row above.
- Search the codebase and its dependencies for the removed APIs, and for libraries that touch React internals, before the version bump.
- After the upgrade, re-test error reporting, loading states and anything that ran once per mount in development.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `react/core/react-core-deep-dive.md` — the deep dive this doc was distilled from (§3.6, §3.8, §5.6).
- [CHANGELOG.md at v19.3.1](https://github.com/react/react/blob/v19.3.1/CHANGELOG.md) — React repository, 2026 (newest entry 19.2.7). Rank 1. Backs: Lookup notes (18.3.1 first, the 19.0.0 date). [^changelog]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (deprecations), Lookup notes (form resets, post dates). [^blog-19]
- [React 19 Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (order of work, removals, deprecations, behaviour changes, TypeScript changes), Lookup notes. [^upgrade]

## Related
- `react/core/suspense-transitions-and-actions.md` — the React 19 APIs that replace hand-written pending and optimistic state.
- `react/core/react-19-apis-and-rules.md` — the API inventory and what 19.1 to 19.3 added.
- `react/core/render-commit-and-state.md` — Strict Mode's double calls.
- `nextjs/versions-and-upgrade.md` — upgrading Next.js.
- `versioning/` — semantic versioning and pinning.
