---
schema: knowledge-doc/v1
type: concept
topic: threejs/releases-and-ecosystem
status: verified
applies-to: ["@react-three/fiber 9 (docs v9.8.2, read 2026-12-16) with react 19", "three r187 (npm three 0.187.0)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, react-three-fiber, r3f, react, canvas, useFrame, useThree, drei, frameloop]
derived-from: [threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md]
ranked-sources: true
---

# React Three Fiber in one page

## Summary
**TL;DR:** React Three Fiber (R3F, `@react-three/fiber`) is a React renderer for three.js: JSX such as `<mesh />` becomes `new THREE.Mesh()`, `<Canvas>` creates the renderer, scene, camera and raycaster, and `useFrame` runs code every frame. R3F 9 pairs with React 19. Animate by mutating refs inside `useFrame` with `delta`, never with `setState`, and use hooks only inside `<Canvas>`.
**Use this when:** you consider R3F for a React app, start a first scene, or review R3F code for render-loop mistakes.
**Not this doc:** three.js itself → the other `threejs/` subtopics; React's own rules → `javascript/best-practices/browser-component-frameworks.md`.

## Problem
A React app needs a 3D view, and plain three.js code fights React: objects created in effects, state updated 60 times a second, hooks called in the wrong component. R3F maps three.js onto React, but only if its render-loop rules are followed.

## Mental model
**Analogy:** R3F is an interpreter between two people who keep different notebooks. React keeps the component tree; three.js keeps the scene graph. R3F writes each JSX element into the scene graph once, then lets the frame loop (`useFrame`) talk to three.js directly, without going through React each frame.

**The rule:** "`<mesh />` dynamically turns into `new THREE.Mesh()`", and `@react-three/fiber@9` pairs with `react@19` ✅[^r3f-intro].

## How it works
1. **`<Canvas>`.** It creates a `WebGLRenderer` with `antialias`, `alpha` and `powerPreference: "high-performance"`, sets `outputColorSpace` to sRGB and `toneMapping` to `ACESFilmicToneMapping`, and creates a perspective camera, a scene that receives all the JSX, and a raycaster ✅[^r3f-canvas]. Its camera defaults to `fov` 75, `near` 0.1, `far` 1000 at `[0, 0, 5]`, and `dpr` to `[1, 2]` ✅[^r3f-canvas].
2. **`useFrame`.** Its callback runs on every rendered frame, just before rendering, with the state and a delta in seconds; a positive `renderPriority` takes over rendering, so that component must render ✅[^r3f-hooks].
3. **`useThree`.** It returns the state (renderer, scene, camera, size) and is reactive; a selector such as `useThree( ( state ) => state.camera )` avoids needless re-renders ✅[^r3f-hooks].
4. **Rendering on demand.** With `frameloop="demand"` R3F renders when it detects prop changes, and `invalidate()` only requests a frame ✅[^r3f-perf].
5. **WebGPU.** The Canvas page creates a `WebGPURenderer` from `three/webgpu` in an async `gl` factory that awaits `renderer.init()`, and R3F waits for the promise before rendering ✅[^r3f-canvas].

## Worked example
The pitfalls page's animation pattern ✅[^r3f-pit].

```jsx
const meshRef = useRef()
useFrame((state, delta) => (meshRef.current.position.x += delta))
return <mesh ref={meshRef} />
```

The ref is mutated in the frame loop, so React never re-renders the component, and `delta` makes the speed the same on every refresh rate ✅[^r3f-pit].

## Edge cases
- **Hooks outside `<Canvas>`.** `useThree` in the component that renders `<Canvas>` crashes; call it from a child of `<Canvas>` ✅[^r3f-hooks].
- **Deep reactivity.** `useThree( ( state ) => state.camera.zoom )` does not re-render on a zoom change: reactivity does not include three.js internals ✅[^r3f-hooks].
- **Controls with `frameloop="demand"`.** Anything mutating outside React must call `invalidate`; drei's controls do it automatically ✅[^r3f-perf].
- **Deprecated three.js classes.** R3F's `state.clock` is typed `THREE.Clock` ✅[^r3f-hooks], which three.js deprecated in 182 → 183 ✅[^wiki-mig]; `<Canvas shadows>` creates a `PCFSoftShadowMap` ✅[^r3f-canvas], deprecated with `WebGLRenderer` since 181 → 182 ✅[^wiki-mig].
- **⚖️ What `legacy` does.** The Canvas page says the prop "Enables THREE.ColorManagement" ✅[^r3f-canvas]; the hooks page says the state "Disables global color management" ✅[^r3f-hooks]. Both are Rank 1; read the R3F source before relying on it.
- **v8 → v9.** Strict Mode is inherited from the parent renderer; the `gl` callback receives constructor parameters; automatic sRGB conversion of texture props is removed, so custom shaders must set `texture.colorSpace = THREE.SRGBColorSpace` ✅[^r3f-v9].

## Trade-offs
- **Mounting vs visibility.** Mounting objects compiles materials and processes geometries again; share them (for example with `useMemo`) and toggle `visible` instead ✅[^r3f-pit].
- **Loaders.** A `TextureLoader` in an effect re-fetches per component instance; `useLoader` caches ✅[^r3f-pit].
- **drei.** `@react-three/drei` provides ready-made helpers and uses the stand-alone `three-stdlib` instead of `three/examples/jsm` ✅[^drei], so its addons are not the copies in the `three` package.

## Takeaways
- Mutate refs in `useFrame` with `delta`; never `setState` there.
- Hooks only inside `<Canvas>`.
- Share geometries and materials, and cache loads with `useLoader`.

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Introduction (React Three Fiber)](https://r3f.docs.pmnd.rs/getting-started/introduction) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Mental model. [^r3f-intro]
- [Canvas (React Three Fiber)](https://r3f.docs.pmnd.rs/api/canvas) — pmndrs, living (read 2026-12-16). Rank 1. Backs: How it works 1, 5, Edge cases. [^r3f-canvas]
- [Hooks (React Three Fiber)](https://r3f.docs.pmnd.rs/api/hooks) — pmndrs, living (read 2026-12-16). Rank 1. Backs: How it works 2–3, Edge cases. [^r3f-hooks]
- [Scaling performance (React Three Fiber)](https://r3f.docs.pmnd.rs/advanced/scaling-performance) — pmndrs, living (read 2026-12-16, v9.8.2 build). Rank 1. Backs: How it works 4, Edge cases. [^r3f-perf]
- [Performance pitfalls (React Three Fiber)](https://r3f.docs.pmnd.rs/advanced/pitfalls) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Worked example, Trade-offs. [^r3f-pit]
- [v9 Migration Guide (React Three Fiber)](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Edge cases. [^r3f-v9]
- [pmndrs/drei](https://github.com/pmndrs/drei) — pmndrs, living (read 2026-12-16). Rank 1. Backs: Trade-offs. [^drei]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living (last edited 2026-12-15). Rank 1. Backs: Edge cases. [^wiki-mig]
- `threejs/releases-and-ecosystem/releases-and-ecosystem-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/fundamentals/render-loop-and-resizing.md` — the loop `useFrame` hooks into.
- `threejs/performance/free-gpu-memory.md` — what re-mounting costs in GPU resources.
- `javascript/best-practices/browser-component-frameworks.md` — React re-render rules.
