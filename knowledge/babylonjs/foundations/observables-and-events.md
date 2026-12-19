---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/foundations
status: verified
applies-to: ["Babylon.js 9.x (source read at tag 9.40.0; docs read 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/foundations/engine-and-scene-deep-dive.md]
tags: [babylonjs, observable, observer, eventstate, mask, addonce, notifyiftriggered, scene-observables, frame-order]
ranked-sources: true
---

# Babylon.js observables and the frame's events

## Summary
**TL;DR:** An `Observable` keeps a list of `Observer`s; `notifyObservers` calls, in list order, each observer whose mask shares a bit with the notification's mask, and stops early when one of them sets `skipNextObservers` ✅[^observable-src]. Removing an observer is deferred to the next JavaScript tick, and you need the `Observer` that `add()` returned to remove it with `remove()` ✅[^observable-src][^observables-doc]. The scene fires its observables in a fixed order inside each frame, some of them once per camera ✅[^scene-src].
**Use this when:** you run code at a precise point of a frame, register or remove a callback on a Babylon.js object, filter notifications with a mask, or wonder why an observer ran, did not run, or is still listed.
**Not this doc:** what the engine and the scene do in a frame, readiness and dispose → `babylonjs/foundations/engine-scene-and-render-loop.md`; pointer and keyboard input → not covered in this subtopic.

## Problem
Per-frame code in Babylon.js does not go in a loop of its own: the scene has over 20 observables, most of them checked on each frame in a deterministic order ✅[^observables-doc]. To use them you need to know which one fires where, and how the API behaves at the edges. A removed observer can still be listed in `observers` until the next tick ✅[^observable-src]. The docs' order list shows the render-target observables once per frame, while the 9.40.0 code fires them a second time for each camera ✅[^observables-doc][^scene-src]. And for the two "after camera" observables, the property comments describe the reverse of what the code does ✅[^scene-src].

## Mental model
**Analogy:** a dispatcher with a radio and a list of listeners. Each listener has tuned in to some channels (its mask). For each message, the dispatcher goes down the list and reads it to every listener tuned to that message's channel; any listener can say "stop here", and the rest of the list hears nothing this time. Signing off takes effect at the end of the round, so the name stays on the list a moment longer.

**Artifact:** a mask in four channels. The values are those of the example in the source's own comment ✅[^observable-src]; the outputs are what the 9.40.0 code computes, not a recorded run.

```js
const MOVE = 0x01, STOP = 0x02, TURN_RIGHT = 0x04, TURN_LEFT = 0x08;
const motion = new Observable();
motion.add((data, state) => console.log(data, state.mask), MOVE | STOP); // mask 0x03
motion.notifyObservers("go", MOVE);          // 0x03 & 0x01 = 1 → logs "go 1"
motion.notifyObservers("right", TURN_RIGHT); // 0x03 & 0x04 = 0 → not called
```

## How it works
**4 actors:**
- **Observable** — its job: hold the observers and notify them, via `add`, `remove` and `notifyObservers`.
- **Observer** — its job: carry one registration (callback, mask, scope), via the object `add()` returns.
- **EventState** — its job: carry the state of one notification to each callback, via the callback's second argument.
- **Notifier** (the scene or the engine) — its job: fire the observable at a fixed point of a frame, via `notifyObservers(…)` calls in its code.

### Registering and notifying
1. **You → Observable.** `add(callback, mask = -1, insertFirst = false, scope = null, unregisterOnFirstCall = false)` returns the new `Observer`, or `null` with no callback. By default the observer is appended and runs after those already present; with `insertFirst` it runs before them ✅[^observable-src].
2. **You → Observable.** `addOnce(callback)` is `add` with `unregisterOnFirstCall` true ✅[^observable-src].
3. **Notifier → Observable.** `notifyObservers(eventData, mask = -1, …)` walks the list and calls an observer only when `observer.mask & mask` is non-zero; an `addOnce` observer is marked for removal just before its callback runs ✅[^observable-src].
4. **Observable → callback.** Each callback gets the event data and the `EventState`, which carries the notification's `mask`, the `skipNextObservers` flag, and `lastReturnValue`, the previous callback's return value ✅[^observable-src].
5. **Callback → Observable.** If a callback sets `skipNextObservers`, `notifyObservers` stops after it and returns `false`; it returns `true` when every observer ran ✅[^observable-src].

### Removing
1. **You → Observable.** `remove(observer)` and `removeCallback(callback, scope?)` mark the observer; it is spliced out of the list in a `setTimeout(…, 0)`. Until then the marked observer is skipped, but it may still appear in the `observers` list ✅[^observable-src].
2. **You → your own code.** To remove an observer with `remove()`, store the `Observer` that `add()` returned ✅[^observables-doc].

### Late observers
With `notifyIfTriggered = true` (default `false`), an observer added after the observable already fired is notified at once with the last value; the source suggests it for single-state observables such as the scene's ready and dispose observables ✅[^observable-src].

### The order of the observables in one frame
At tag 9.40.0, one engine frame that renders one scene notifies, in this order ✅[^abstract-engine][^scene-src]:
1. Engine: `onBeginFrameObservable`.
2. Scene: `onBeforeAnimationsObservable`, then the animations. Without deterministic lockstep, `onAfterAnimationsObservable` follows the animations; with it, each sub-step fires `onBeforeStepObservable`, the animations, `onAfterAnimationsObservable` and then `onAfterStepObservable`.
3. Scene: `onBeforeRenderObservable`, then `onBeforeRenderTargetsRenderObservable`, the scene's own render targets, `onAfterRenderTargetsRenderObservable`.
4. Scene, for each rendered camera: `onBeforeCameraRenderObservable`; `onBeforeActiveMeshesEvaluationObservable` and `onAfterActiveMeshesEvaluationObservable` around the active-mesh evaluation; `onBeforeRenderTargetsRenderObservable` and `onAfterRenderTargetsRenderObservable` again, around the material and camera render targets; `onBeforeDrawPhaseObservable` and `onAfterDrawPhaseObservable` around the draw; then the post-processes and `onAfterCameraRenderObservable`, last. Each sub-camera of a rig counts as a rendered camera here; for a rig rendered camera by camera, `onBeforeCameraRenderObservable` also fires once for the rig camera itself, before its sub-cameras.
5. Scene, once per active camera, with the rig camera itself: `onAfterRenderCameraObservable`.
6. Scene: `onAfterRenderObservable`, then the queued disposals.
7. Engine: `onEndFrameObservable`.

`onReady`, `onDataLoaded` and `onDispose` are scene observables too, but rendering does not trigger them ✅[^observables-doc].

**Physics observables.** `onBeforePhysicsObservable` and `onAfterPhysicsObservable` exist only once the physics engine component has created them in its constructor; a scene without that component has neither ✅[^physics-component]. In 9.40.0, without deterministic lockstep, `scene.animate()` calls `_advancePhysicsEngineStep` right after notifying `onAfterAnimationsObservable`, when `physicsEnabled` is true; with lockstep, the call sits in each sub-step, between `onAfterAnimationsObservable` and `onAfterStepObservable` ✅[^scene-js]. The component's `_advancePhysicsEngineStep` notifies `onBeforePhysicsObservable`, steps the physics engine, then notifies `onAfterPhysicsObservable`: once per call, or once per physics sub-step when the engine has a sub time step ✅[^physics-component].

**One recorded frame.** In a headless run on 9.40.0 (`NullEngine`, one box, one free camera, no physics), the first frame notified the observables the probe listened to in this order ✅[^lab]: `engine.onBeginFrameObservable`, `onBeforeAnimationsObservable`, `onAfterAnimationsObservable`, `onBeforeRenderObservable`, `onBeforeRenderTargetsRenderObservable`, `onAfterRenderTargetsRenderObservable`, `onBeforeCameraRenderObservable`, `onBeforeActiveMeshesEvaluationObservable`, `onAfterActiveMeshesEvaluationObservable`, `onBeforeRenderTargetsRenderObservable`, `onAfterRenderTargetsRenderObservable`, `onBeforeDrawPhaseObservable`, `onAfterDrawPhaseObservable`, `onAfterCameraRenderObservable`, `onAfterRenderObservable`, `engine.onEndFrameObservable`. The render-target pair fired twice: once before `onBeforeCameraRenderObservable` and once after the active-mesh evaluation ✅[^lab]. The scene had no `onBeforePhysicsObservable` or `onAfterPhysicsObservable` ✅[^lab]. Since `onAfterAnimationsObservable` fired before `onBeforeRenderObservable` in that run, a physics step, when physics is enabled, falls between those two ✅[^lab][^scene-js].

## Worked example
Three observers on `scene.onBeforeRenderObservable`, which the scene notifies once per frame with itself as the event data ✅[^scene-src]. The trace follows the 9.40.0 code of `Observable` ✅[^observable-src]; it was not run for this doc.

```js
let n = 0;
const obs = scene.onBeforeRenderObservable;
obs.add(() => console.log("A"));
obs.add((s, state) => { n++; console.log("B" + n); state.skipNextObservers = n === 1; }, -1, true);
obs.addOnce(() => console.log("C"));
```

| Frame | List before the frame | Logs | Why |
|---|---|---|---|
| — | B, A, C | — | B was added with `insertFirst`, so it went to the front; A and C were appended |
| 1 | B, A, C | `B1` | B sets `skipNextObservers`, so `notifyObservers` returns `false` and A and C do not run; C's one call is still pending |
| 2 | B, A, C | `B2`, `A`, `C` | C is marked for removal just before its callback runs |
| 3 | B, A | `B3`, `A` | C was spliced out on the tick after frame 2; even had it still been listed, a marked observer is skipped |

A headless run on 9.40.0 checked two of these rules on a bare `Observable`, notified twice. An `addOnce` observer registered before an `add` observer ran in the first notification only: the log read `once,always,always` ✅[^lab]. With one observer added with mask 1 and one with mask 2, a notification with mask 2 reached only the mask-2 observer ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `observers.length` read right after `remove()` | The removed observer may still be counted ✅[^observable-src] | The splice runs in a `setTimeout(…, 0)` |
| An observer removes a later observer from inside its callback | In a headless run on 9.40.0, the removed observer was not called in that same notification, nor in the next: with observers `first` (which removes `second`), `second` and `third`, the first notification logged `first,third` and so did the second ✅[^lab] | A marked observer is skipped even while it is still in the list ✅[^observable-src] |
| `add(null)` | Returns `null`, registers nothing ✅[^observable-src] | No callback to call |
| An observer added after the observable fired | With `notifyIfTriggered` false (the default), it waits for the next notification; with true, it is called at once with the last value ✅[^observable-src] | Only an observable built with the flag keeps the last value |
| Active meshes frozen, or the engine in fast snapshot mode | `onBeforeActiveMeshesEvaluationObservable` and `onAfterActiveMeshesEvaluationObservable` do not fire for that camera: the frozen path (with a non-empty active-mesh list) only recomputes world matrices, unless that is skipped too, and animates particle systems; fast snapshot mode returns before both ✅[^scene-src] | Both early returns in `_evaluateActiveMeshes` come before the two notifications, as does the one for a missing active camera ✅[^scene-src] |
| `scene.customRenderFunction` set | It is called instead of the built-in path, so `onBeforeRenderObservable`, the render-target pairs and the per-camera observables are not fired by the scene ✅[^scene-src] | The function replaces the render-target and camera steps |
| Per-sub-camera work on a camera rig | The property comments say `onAfterRenderCameraObservable` fires for each sub-camera and `onAfterCameraRenderObservable` for the full rig camera only; the code does the reverse ✅[^scene-src] | The code governs (same file, Rank 1): `onAfterCameraRenderObservable` ends `_renderForCamera`, called once per sub-camera, and `onAfterRenderCameraObservable` ends `_processSubCameras`, called once per active camera ✅[^scene-src] |
| Relying on the docs' frame-order list for render targets | The list shows `onBeforeRenderTargetsRenderObservable` and `onAfterRenderTargetsRenderObservable` once, between `onBeforeRenderObservable` and `onBeforeCameraRenderObservable` ✅[^observables-doc] | That matches the scene-level firing only; the 9.40.0 code fires the pair again for each camera after active-mesh evaluation ✅[^scene-src], and a headless run on 9.40.0 recorded both firings in one frame ✅[^lab] |
| `removeCallback` with a function used by several observers | Removes the first matching observer (and scope, if given) that is not already marked ✅[^observable-src] | It stops at the first match |

## Takeaways
- Keep the `Observer` that `add()` returns whenever you will need to remove it; `removeCallback` needs the very same function reference instead. [rule-candidate]
- Do not use `observers.length` to test whether a removal happened; the list catches up on the next tick.
- Put per-camera work in the camera observables and frame-wide work in `onBeforeRenderObservable` or `onAfterRenderObservable`; expect the render-target pair to fire once for the scene and again for each camera.
- At 9.40.0, use `onAfterCameraRenderObservable` for work after each sub-camera of a rig, whatever the property comments say. [rule-candidate]
- Use `skipNextObservers` and `insertFirst` sparingly: both change what other code's observers see.

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Engines/abstractEngine.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Engines/abstractEngine.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `onBeginFrameObservable` and `onEndFrameObservable` in the frame order. [^abstract-engine]
- [scene.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/scene.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: the scene observables' order, the per-camera pairs, the rig observables, the active-mesh early returns, `customRenderFunction`. [^scene-src]
- [Misc/observable.pure.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/Misc/observable.pure.ts) — Babylon.js project, 2026. Rank 1. Backs: `Observable`, `Observer`, `EventState`, masks, `add`, `addOnce`, removal, `notifyObservers`, `notifyIfTriggered`. [^observable-src]
- [Observables](https://doc.babylonjs.com/features/featuresDeepDive/events/observables) — Babylon.js documentation, living. Rank 1. Backs: the scene's observables and their documented order, storing an `Observer` to remove it. [^observables-doc]
- [scene.pure.js in @babylonjs/core 9.40.0](https://cdn.jsdelivr.net/npm/@babylonjs/core@9.40.0/scene.pure.js) — Babylon.js project, 2026. Rank 1. Backs: where `animate()` calls the physics step. [^scene-js]
- [Physics/joinedPhysicsEngineComponent.pure.js in @babylonjs/core 9.40.0](https://cdn.jsdelivr.net/npm/@babylonjs/core@9.40.0/Physics/joinedPhysicsEngineComponent.pure.js) — Babylon.js project, 2026. Rank 1. Backs: the physics observables, their creation by the physics component and their notification around each step. [^physics-component]
- `research/babylonjs/lab-2026-12-16/` — headless probe run of 2026-12-16 (`@babylonjs/core` 9.40.0, `NullEngine`, Node.js 24.22.1, Windows 11); script `lab.mjs`, raw output `output.txt`; steps in `babylonjs/lab-setup.md`. [^lab]
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/foundations/engine-scene-and-render-loop.md` — the engine frame and `scene.render()` that fire these observables.
- `babylonjs/foundations/engine-and-scene-deep-dive.md` — the full investigation.
- `babylonjs/backends/how-the-webgpu-engine-renders.md` — snapshot rendering, the mode that skips the active-mesh observables.
- `javascript/misc/design-patterns-deep-dive.md` — the observer pattern in general.
