# Phase-2 judge input: commit 55a0f674 excerpts (3 docs of knowledge/react/)

Phase-2 check of the React judge leftovers fixed in commit 55a0f674. This file holds only the passages added, changed, or moved by commit 55a0f674 (plus surrounding context lines/table headers/heading names and the References entries those lines cite). Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the exact claims to ground, each with its doc, doc_line, and the earlier finding it replaces (or null for a new/updated passage without an earlier claim id).

## [D1] React 19 APIs, minor releases and the Rules of React
Doc D1: `knowledge/react/core/react-19-apis-and-rules.md` · type: reference · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "react.dev reference labelled react@19.3 (read 2026-12-16)"] · earlier group: `react/g-core-r3-2`

## [D1] Lookup notes
…
- **`use` is the exception to "never in a condition".** It may be called conditionally ✅[^D1-blog-19], and it is listed under APIs, not Hooks ✅[^D1-ref-index]. 19.3.0 nevertheless warns in development about a component that appears to have been unblocked by a conditional `use()` call; the release notes do not describe the pattern further.

## [D2] React Compiler: automatic memoization at build time
Doc D2: `knowledge/react/core/react-compiler.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3 (the compiler also supports React 17 and 18)", "babel-plugin-react-compiler (react.dev installation page, read 2026-12-16)", "eslint-plugin-react-hooks, preset recommended-latest", "@vitejs/plugin-react 6.0.0 or later for the Vite preset"] · earlier group: `react/g-core-r3-2`

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| The lint rule reports an error in a component | That component or Hook is not optimized; the compiler continues optimizing other parts of the codebase ✅[^D2-compiler-install] | Skipping is the compiler's safe default (How it works 4) |

## [D2] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Enable for the whole codebase | Nothing to annotate; the compiler is designed to optimize an entire codebase automatically ✅[^D2-compiler-incr] | Addressing Rules of React violations the compiler might find across the entire codebase at once, rather than systematically as coverage expands ✅[^D2-compiler-incr] |
…
| `"use memo"` annotation mode | Maximum control over single components and Hooks ✅[^D2-compiler-incr] | A directive in every component you want optimized and every custom Hook; remember to add it to new components ✅[^D2-compiler-incr] |
| Runtime gating | Controls compilation with feature flags so you can run A/B tests to measure real-world impact ✅[^D2-compiler-incr] | The optimized code sits behind a runtime check, and you write and maintain the gating function ✅[^D2-compiler-incr] |

## [D3] Suspense, Transitions and Actions in React 19
Doc D3: `knowledge/react/core/suspense-transitions-and-actions.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"] · earlier group: `react/g-core-r3-1`

## [D3] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| Navigating to different content of the same kind (another user's profile) inside a Transition | The previous content stays visible while the next loads, unless a different `key` on the boundary or a component above it resets the boundary ✅[^D3-suspense] | With a different key React treats it as different content and resets the boundary, so the fallback shows ✅[^D3-suspense] |
…
| A Promise is created during render and passed to `use` | React warns that the component was suspended by an uncached promise ✅[^D3-blog-19] | Pass a Promise from a Suspense-powered library or framework that supports caching Promises ✅[^D3-blog-19] |

## References

### D1: `react/core/react-19-apis-and-rules.md`
- [React Reference Overview](https://react.dev/reference/react) — React team (react.dev), react@19.3, living. Rank 1. Backs: Scope, Catalog (the `react` package, `react-dom` and the other sections), Lookup notes. [^D1-ref-index]
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: Catalog (`use`), Lookup notes (Server Actions). [^D1-blog-19]

### D2: `react/core/react-compiler.md`
- [Installation](https://react.dev/learn/react-compiler/installation) — React team (react.dev, React Compiler section), living. Rank 1. Backs: Mental model artifact, How it works 2 to 6, Worked example, Edge cases. [^D2-compiler-install]
- [Incremental Adoption](https://react.dev/learn/react-compiler/incremental-adoption) — React team (react.dev, React Compiler section), living. Rank 1. Backs: How it works 6, Edge cases, Trade-offs. [^D2-compiler-incr]

### D3: `react/core/suspense-transitions-and-actions.md`
- [React v19](https://react.dev/blog/2024/12/05/react-19) — React team (react.dev blog), 2024. Rank 1. Backs: How it works 8, 9 and 11, the Server Functions note, Edge cases (uncached Promise, the async wording). [^D3-blog-19]
- [&lt;Suspense&gt;](https://react.dev/reference/react/Suspense) — React team (react.dev), living. Rank 1. Backs: How it works 1, 2, 4, 6 and 11, Edge cases, Trade-offs. [^D3-suspense]
