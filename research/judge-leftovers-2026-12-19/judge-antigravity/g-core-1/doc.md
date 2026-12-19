# Phase-2 judge input: commit 55a0f674 excerpts (4 docs of knowledge/react/)

Phase-2 check of the React judge leftovers fixed in commit 55a0f674. This file holds only the passages added, changed, or moved by commit 55a0f674 (plus surrounding context lines/table headers/heading names and the References entries those lines cite). Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the exact claims to ground, each with its doc, doc_line, and the earlier finding it replaces (or null for a new/updated passage without an earlier claim id).

## [D1] React custom Hooks: what they share, how to name them and when to extract one
Doc D1: `knowledge/react/core/custom-hooks.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"] · earlier group: `react/g-refs-hooks-and-hydration-r3-1`

## [D1] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| Two Effects in one component fetch different things (cities, then areas) | Keep them as separate Effects; you can extract their shared code into one Hook (`useData(url)`) that is called twice ✅[^D1-hooks] | They synchronize two different things, so they should not be merged into one Effect ✅[^D1-hooks] |

## [D1] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Wrap an Effect in a custom Hook named after its purpose (`useChatRoom`, `useImpressionLog`) | The data flow in and out is explicit, components show intent instead of implementation, and when React adds new features the Effect can be removed without changing any component ✅[^D1-hooks]; hiding the Effect also keeps others from adding unnecessary dependencies to it ✅[^D1-hooks] | A very abstract custom Hook API that does not constrain its use cases is likely, in the long run, to introduce more problems than it solves ✅[^D1-hooks] |

## [D2] React Effects: setup, cleanup, dependencies and when not to use one
Doc D2: `knowledge/react/core/effects.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3", "Node.js 24.22.1 (probe)"] · earlier group: `react/g-effects-r3`

## [D2] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| An Effect shows a notification when `product.isInCart` is true | In the example where the app remembers the cart across reloads, `product.isInCart` is already true on load, so the notification reappears whenever that product’s page is refreshed ✅[^D2-no-effect] | The logic is caused by a click, not by the component being displayed: put it in the event handler ✅[^D2-no-effect] |
…
| The linter's dependency warning is suppressed | A high risk of introducing bugs ✅[^D2-useeffect] | The list no longer matches the code; instead prove the omitted dependencies are unnecessary, for example by moving `serverUrl` outside the component so it is not reactive ✅[^D2-useeffect] |

## [D3] React refs and DOM access: `useRef`, ref callbacks, `ref` as a prop and imperative handles
Doc D3: `knowledge/react/core/refs-and-dom-access.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"] · earlier group: `react/g-refs-hooks-and-hydration-r3-2`

## [D3] Trade-offs
| Option | Gains | Costs |
|---|---|---|
| A ref for a value the screen does not show | Changing it does not re-render; it can be changed outside rendering ✅[^D3-refvalues] | It should not be read or written during rendering ✅[^D3-refvalues]; if much of your application logic and data flow relies on refs, react.dev suggests rethinking the approach ✅[^D3-refvalues] |
…
| Pass the `ref` straight to the inner DOM node | The parent can call `focus()` on the node ✅[^D3-domrefs] | The parent can also do something else, for example change the node’s CSS styles ✅[^D3-domrefs] |

## [D4] React rendering, commit and state snapshots
Doc D4: `knowledge/react/core/render-commit-and-state.md` · type: concept · status: verified · applies-to: ["react 19.0 to 19.3", "react-dom 19.0 to 19.3"] · earlier group: `react/g-core-r3-1`

## [D4] Edge cases
| Case | What happens | Why |
|---|---|---|
…
| A render changes an object or variable that existed before it | Confusing bugs and unpredictable behaviour as the codebase grows in complexity ✅[^D4-render-commit] | Rendering should not change objects or variables that existed before it; in development, Strict Mode's double call can help surface mistakes caused by impure functions ✅[^D4-render-commit] |

## References

### D1: `react/core/custom-hooks.md`
- [Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 5, Worked example, Edge cases, Trade-offs. [^D1-hooks]

### D2: `react/core/effects.md`
- [useEffect](https://react.dev/reference/react/useEffect) — React team (react.dev), living. Rank 1. Backs: How it works 1 to 8, Worked example, Edge cases, Trade-offs. [^D2-useeffect]
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) — React team (react.dev), living. Rank 1. Backs: How it works 1, Worked example, Edge cases, Trade-offs. [^D2-no-effect]

### D3: `react/core/refs-and-dom-access.md`
- [Referencing Values with Refs](https://react.dev/learn/referencing-values-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 2, Trade-offs (refs and state compared). [^D3-refvalues]
- [Manipulating the DOM with Refs](https://react.dev/learn/manipulating-the-dom-with-refs) — React team (react.dev), living. Rank 1. Backs: How it works 4 and 7, Worked example, Edge cases, Trade-offs. [^D3-domrefs]

### D4: `react/core/render-commit-and-state.md`
- [Render and Commit](https://react.dev/learn/render-and-commit) — React team (react.dev), living. Rank 1. Backs: Mental model analogy, How it works 1 to 4, Edge cases (input, mutation, tree height). [^D4-render-commit]
