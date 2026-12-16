---
schema: knowledge-doc/v1
type: concept
topic: babylonjs/gui-and-xr
status: verified
applies-to: ["Babylon.js 9 (9.0.0 to 9.40.0)", "@babylonjs/gui 9.40.0", "WebXR Device API, W3C Candidate Recommendation Draft of 2026-12-04"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md]
tags: [babylonjs, webxr, vr, ar, default-experience, features-manager, hit-test, anchors, teleportation, reference-space, webgpu]
ranked-sources: true
---

# WebXR in Babylon.js: the experience helpers, sessions, the features manager and WebGPU in XR

## Summary
**TL;DR:** WebXR is the web API for VR (virtual reality) and AR (augmented reality) experiences, and Babylon.js supports it on WebGL and, experimentally, on WebGPU ✅[^xr-overview]. In 9.40.0, `WebXRDefaultExperience.CreateAsync` (the equivalent of `scene.createDefaultXRExperienceAsync`) builds the basic helper and a `WebXRInput`, and enables pointer selection, teleportation, near interaction and hand tracking unless their `disable…` options are set ✅[^src-default]; other features are enabled through the features manager ✅[^xr-fm]. The browser exposes `navigator.xr` only in secure contexts and denies an immersive session request that was not made with transient activation ✅[^w3c].
**Use this when:** you add a VR or AR mode to a Babylon.js 9 scene; you choose a session mode or reference space; you enable teleportation, hit test or anchors; you read controller input; you try WebGPU in a headset; or a session does not start, a feature is "not found", or an object drifts from where it was placed.
**Not this doc:** 2D and 3D user interfaces, including which GUI mode works in a headset → `babylonjs/gui-and-xr/gui.md`; the full investigation with every source → `babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md`; choosing WebGL or WebGPU outside XR → `babylonjs/backends/`.

## Problem
WebXR code can be correct and still fail for reasons outside it:
- `navigator.xr` is exposed only in secure contexts ✅[^w3c].
- An immersive session request that was not made while the page had transient activation (a fresh user gesture such as a click) is rejected with a `SecurityError` ✅[^w3c].
- With the ES6 (ECMAScript 2015 modules) loader, a feature you did not import is not available, and enabling it throws "feature not found" ✅[^xr-fm].
- The strings in `optionalFeatures`, such as `"anchors"`, are native WebXR feature descriptors, not the Babylon feature names the features manager takes ✅[^xr-ar].

## Mental model
**Analogy:** entering XR is like entering a club. The browser is the door guard: it lets you in only at a secure venue (a secure context) and only right after you ask in person (a click). The default experience helper is the host who brings you to the door, hands you controllers and plugs in a few machines. The features manager is a power strip: each feature (teleportation, hit test, anchors…) is a plug you *enable* to load it and *attach* to switch it on.

**Artifact:** who acts, in which layer, from page load to the first XR frame.

```text
[Your page]                         [Babylon.js 9.40.0 — local]                     [Browser — WebXR Device API]
createDefaultXRExperienceAsync() ─▶ WebXRDefaultExperience.CreateAsync
                                      ├─ WebXRExperienceHelper.CreateAsync   (throws if no XR support)
                                      ├─ input = new WebXRInput(...)
                                      └─ enable pointer selection, teleportation,
                                         near interaction, hand tracking
user clicks the Enter-XR button ──▶ enter XR (immersive-vr, local-floor)       ─▶ secure context? transient activation?
                                                                                    consent? features supported?
                                    state ENTERING_XR → IN_XR  ◀──── session ─────┘
                                    enabled features attach
```

## How it works

### Entering an XR session
Four actors take part:
- **Your page** — its job: create the experience and let the user ask for XR, via `scene.createDefaultXRExperienceAsync` and the Enter-XR button.
- **The default experience helper (`WebXRDefaultExperience`)** — its job: build the basic helper, controller input and the default features, via its static `CreateAsync`.
- **The basic experience helper (`WebXRExperienceHelper`)** — its job: own the XR camera, the session manager and the features manager, and enter or leave XR, via `enterXRAsync` and `exitXRAsync`.
- **The browser** — its job: grant or reject the session, via the WebXR Device API.

1. **Your page → default helper.** `await scene.createDefaultXRExperienceAsync(options)` is equivalent to `WebXRDefaultExperience.CreateAsync(scene, options)`, and every option, including the options object, is optional ✅[^xr-helpers].
2. **Default helper (local).**
   - Registers four features: pointer selection, teleportation, near interaction and hand tracking ✅[^src-default].
   - Builds the basic helper, then sets `input` to a `WebXRInput` made from the helper's session manager and camera ✅[^src-default].
   - Enables pointer selection, then teleportation only inside the pointer-selection branch, then near interaction and hand tracking, the last one with `required = false`, each unless its `disable…` option is set ✅[^src-default].
   - On an error it logs `"Error initializing XR"` and still returns the partly built result ✅[^src-default].
3. **Basic helper (local).** `WebXRExperienceHelper.CreateAsync(scene)` throws when the browser does not support XR; the basic helper initializes the XR scene, creates an XR camera and initializes the features manager ✅[^xr-helpers].
4. **Default helper → your page.** When the browser supports XR, the Enter-XR button appears at the bottom right of the screen, and otherwise it is not displayed; test `baseExperience` to know whether the experience was created ✅[^xr-helpers]. The button defaults to an immersive VR session in the `local-floor` reference space, which `uiOptions.sessionMode` changes, for example to `"immersive-ar"` ✅[^xr-helpers].
5. **Your page → basic helper.** The Enter-XR button is the recommended way to enter and exit XR; otherwise `enterXRAsync(sessionMode, referenceSpaceType, optionalRenderTarget)`, for example `enterXRAsync("immersive-vr", "local-floor")`, enters XR and resolves with the session manager, and `exitXRAsync()` leaves ✅[^xr-helpers].
6. **Babylon → browser (the request leaves Babylon).** For an immersive mode, `requestSession` rejects with `SecurityError` when the request is not allowed, and with `InvalidStateError` while another immersive session is pending or active ✅[^w3c]. A request is allowed only if it was made while the page had transient activation (or when launching a web application) and the user's intent is well understood through explicit or implicit consent; because `"local"` is always requested for immersive sessions, they always need such consent ✅[^w3c].
7. **Browser: features.** A value of `requiredFeatures` that is not recognized, not supported, or (where needed) lacks a clear signal of user intent stops the session from being created; a value of `optionalFeatures` is enabled if supported and, if necessary, given a clear signal of user intent, and never blocks creation when absent ✅[^w3c].
8. **Basic helper: states.** `onStateChangedObservable` reports `ENTERING_XR` (enter requested), `IN_XR` (initialized, one frame already submitted), `EXITING_XR` (exit requested, not done) and `NOT_IN_XR`; `onInitialXRPoseSetObservable` fires once the camera pose is set and before the first frame renders, for example to apply a height offset ✅[^xr-helpers].
9. **Errors back to your page.** `uiOptions.onError` receives XR entry failures when the default button is used; with `disableDefaultUI` the app handles the rejections of `baseExperience.enterXRAsync()` instead ✅[^src-default].

### Session modes and reference spaces (W3C)
- **Modes.** `XRSessionMode` is `"inline"`, `"immersive-vr"` or `"immersive-ar"`; user agents MUST allow inline sessions; immersive sessions MUST provide some level of viewer tracking and MUST get exclusive access to the immersive XR device ✅[^w3c].
- **Support query.** `isSessionSupported("inline")` resolves `true`, and for an immersive mode it rejects with `SecurityError` when the document's origin is not allowed to use the `"xr-spatial-tracking"` permissions policy ✅[^w3c].
- **Required spaces.** Every session MUST support `"viewer"` reference spaces, and a device that supports `"local"` MUST support `"local-floor"`, through emulation if necessary, and the reverse ✅[^w3c].
- **The floor.** In `local-floor` the Y axis is 0 at floor level; an unknown floor level MUST be estimated, and a non-default estimate MUST be rounded enough to prevent fingerprinting ✅[^w3c].
- **Which spaces a session supports.** Only types in the session's granted features: `viewer` always; `local` and `local-floor` for immersive sessions or devices that report orientation; `bounded-floor` for immersive sessions on devices that support bounded spaces; `unbounded` for immersive sessions on devices with stable tracking over an unlimited distance ✅[^w3c].

### The features manager
- **Role.** `WebXRFeaturesManager` enables or disables the features required for the current XR session, is mainly used in AR sessions, and gives each feature a version defined by Babylon, not by WebXR ✅[^src-fm].
- **Versions.** `"latest"` maps to the highest version number and is always available, `"stable"` maps to the latest stable version and might be missing for features not yet considered stable, and enabling another version disposes the previously enabled version and its configuration ✅[^xr-fm].
- **Enable, then attach.** Enabling makes a feature ready; attaching lets it act on the scene (for teleportation, enabling registers the controller-added and controller-removed observers and attaching registers each controller's observers); an enabled feature attaches automatically when the session starts unless you pass `attachIfPossible = false` (default `true`) ✅[^xr-fm]. On the default experience, `teleportation.detach()` and `pointerSelection.detach()` turn those features off at runtime and `attach()` turns them back on ✅[^xr-helpers].
- **Required features.** The fifth argument of `enableFeature`, `required`, defaults to `true`: a required feature that is not compatible throws `"required feature not compatible"`, while an optional one only logs a warning ✅[^src-fm].
- **Imports.** The AR features page imports the hit-test feature from `@babylonjs/core/XR/features/WebXRHitTest` ✅[^xr-ar], and the 9.40.0 `core/src/XR/webXRFeaturesManager.ts` imports its hit-test types from `./features/WebXRHitTest`, the same folder ✅[^src-fm].

Some `WebXRFeatureName` constants at 9.40.0, with their strings ✅[^src-fm], and whether `CreateAsync` registers the feature itself ✅[^src-default]:

| Constant | String | Registered by the default experience |
|---|---|---|
| `POINTER_SELECTION` | `xr-controller-pointer-selection` | yes |
| `TELEPORTATION` | `xr-controller-teleportation` | yes |
| `NEAR_INTERACTION` | `xr-near-interaction` | yes |
| `HAND_TRACKING` | `xr-hand-tracking` | yes |
| `HIT_TEST` | `xr-hit-test` | no |
| `ANCHOR_SYSTEM` | `xr-anchor-system` | no |
| `PLANE_DETECTION` | `xr-plane-detection` | no |
| `LAYERS` | `xr-layers` | no |
| `DOM_OVERLAY` | `xr-dom-overlay` | no |
| `MOVEMENT` | `xr-controller-movement` | no |

For the session request, `optionalFeatures: true` on the default experience adds `["hit-test", "anchors", "plane-detection", "hand-tracking"]` to the enter button's request, and a `string[]` is passed as given ✅[^src-default].

### Input sources and controllers
- **The `input` member.** In 9.40.0 it is a `WebXRInput` built from the session manager and the XR camera ✅[^src-default].
- **Controllers.** WebXR controllers are no longer considered gamepads and support all pointer events; an input source may have no gamepad at all (gaze input), so wait for a motion controller to initialize before looking up its components, whose main one depends on the controller profile ✅[^xr-intro].
- **Teleportation.** The default experience takes `floorMeshes` and `teleportationOptions`; the feature's only obligatory option is `xrInput` (the controllers it uses), and `addFloorMesh` and `removeFloorMesh` change the floors later ✅[^xr-teleport].

### WebGPU in XR
- **Set-up.** The WebGPU engine must have been created with `xrCompatible: true`; WebGPU-XR uses an `XRProjectionLayer`, so the WebXR Layers feature is required and must be enabled before `enterXRAsync`; with tree shaking, the page imports `@babylonjs/core/XR/features/WebXRLayers.js` to register it ✅[^xr-webgpu].
- **Three separate checks.** `WebGPUEngine.IsSupportedAsync` checks the engine, `WebXRSessionManager.IsSessionSupportedAsync("immersive-vr")` the session mode, and `WebXRSessionManager.IsWebGPUXRSupported` the projection-layer methods Babylon needs ✅[^xr-webgpu].
- **Not on this path.** Multiview is not available with WebGPU-XR yet (`preferMultiviewOnInit` does not enable it), and Raw Camera Access and Space Warp are unavailable ✅[^xr-webgpu].

## Worked example
Place a model (`model`, any mesh of the scene) on a real floor in AR: show a marker where the hit test lands, then anchor the model there.

```ts
import { WebXRHitTest } from "@babylonjs/core/XR/features/WebXRHitTest";
import { WebXRAnchorSystem } from "@babylonjs/core/XR/features/WebXRAnchorSystem";

const xr = await scene.createDefaultXRExperienceAsync({
  uiOptions: { sessionMode: "immersive-ar" },
  optionalFeatures: ["hit-test", "anchors"],
});
const fm = xr.baseExperience.featuresManager;
const hitTest = fm.enableFeature(WebXRHitTest, "latest");
const anchors = fm.enableFeature(WebXRAnchorSystem.Name, "latest");
const dot = SphereBuilder.CreateSphere("dot", { diameter: 0.05 }, scene);
let lastHit;
hitTest.onHitTestResultObservable.add((results) => {
  dot.isVisible = results.length > 0;
  if (results.length) { lastHit = results[0]; lastHit.transformationMatrix.decompose(dot.scaling, dot.rotationQuaternion, dot.position); }
});
// in your own tap handler: anchors.addAnchorPointUsingHitTestResultAsync(lastHit);
anchors.onAnchorAddedObservable.add((anchor) => { anchor.attachedNode = model; });
```

| Step | What happens | Source |
|---|---|---|
| Request | An `immersive-ar` session is requested with the native descriptors `"hit-test"` and `"anchors"` | The AR page's request ✅[^xr-ar] |
| Browser | Each optional feature is enabled if supported and, if necessary, given a clear signal of user intent; a missing one does not block the session | ✅[^w3c] |
| Hit test | By default, one ray is sent forward from the centre of the display on each frame | ✅[^xr-ar] |
| Marker | The 0.05-diameter dot is shown only while the hit test returns results; on an AR device (probably an Android phone) pointed at a textured plane, it shows at the right location if and when the system has scanned the plane correctly | ✅[^xr-ar] |
| Anchor | `addAnchorPointUsingHitTestResultAsync(lastHit)` adds an anchor at the hit-test result, and `attachedNode` keeps the model at the tracked point, updated with the anchor | ✅[^xr-ar] |
| Session ends | Anchors are session-scoped by default: they are removed, the meshes attached to them stay | ✅[^xr-ar] |

The docs give no observed output for this exact code. To hit-test only on screen touches instead of every frame, enable `WebXRFeatureName.HIT_TEST` with `{ enableTransientHitTest: true, disablePermanentHitTest: true }` ✅[^xr-fm].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A Chrome user loads a WebXR page from `http://127.0.0.1` | Gets "WebXR can only be served over HTTPS" (one 2024 forum report) ✅[^forum-https] | `navigator.xr` is exposed only in secure contexts ✅[^w3c] |
| An immersive session requested from a timer or right after page load, not from a user gesture | The browser does not allow the request, and `requestSession` rejects with `SecurityError` ✅[^w3c] | Immersive requests need transient activation or the launch of a web application ✅[^w3c] |
| A second immersive request while one is pending or active | Rejects with `InvalidStateError` ✅[^w3c] | — |
| A `requiredFeatures` value the device does not support | The session is not created ✅[^w3c] | Unlike required features, optional ones never block creation when absent ✅[^w3c] |
| `enableFeature(...)` (fifth argument left at `true`) on a feature the browser cannot run | Throws `"required feature not compatible"` ✅[^src-fm] | Pass `required = false` to get a warning instead ✅[^src-fm] |
| Enabling `"xr-hit-test"` under the ES6 loader without importing it | Throws "feature not found"; the docs say only teleportation and pointer selection are available without imports ✅[^xr-fm] | In 9.40.0 the default experience's `CreateAsync` registers four features itself: pointer selection, teleportation, near interaction and hand tracking ✅[^src-default] |
| Copying the features-manager page's ES6 import | It imports `WebXRHitTestLegacy` from `@babylonjs/core/Cameras/xr/features/WebXRHitTestLegacy` ✅[^xr-fm] | The 9.40.0 source keeps the hit-test feature under `XR/features/` (`./features/WebXRHitTest` from `webXRFeaturesManager.ts`) ✅[^src-fm], the path the AR page imports ✅[^xr-ar] |
| Reading the experience-helpers page for what the default experience sets up | It names pointer selection and teleportation, and calls `input` an initialized `WebXRInputSource` ✅[^xr-helpers] | The 9.40.0 source also enables near interaction and hand tracking and types `input` as `WebXRInput`; the source is the code that runs ✅[^src-default] |
| `disablePointerSelection: true` | Teleportation is disabled too ✅[^src-default] | Teleportation is enabled only inside the pointer-selection branch ✅[^src-default] |
| `teleportationOptions` containing `floorMeshes` or `xrInput` | They override the experience's defaults ✅[^src-default] | The options are spread after the default `floorMeshes` and `xrInput` ✅[^src-default] |
| A mesh placed at a hit-test pose with no anchor | Works, but the system might later update its information about that position ✅[^xr-ar] | The anchor system keeps the transformation updated as the system's understanding of the space improves ✅[^xr-ar] |
| `IsWebGPUXRSupported` is `true` | Not a guarantee: it is an experimental, advisory check of the API's shape, and the session request can still reject ✅[^xr-webgpu] | It does not test the device, GPU (graphics processing unit) adapter, permissions and session together ✅[^xr-webgpu] |
| A WebGPU session fails after the scene was built | Babylon.js never swaps an existing WebGPU engine or scene to WebGL; falling back means reloading or fully rebuilding with WebGL ✅[^xr-webgpu] | Hence the page's advice to test every target browser and headset and keep a WebGL entry path ✅[^xr-webgpu] |
| WebGPU XR entry without the Layers feature enabled | Babylon rejects the entry with actionable guidance ✅[^xr-webgpu] | WebGPU-XR needs an `XRProjectionLayer` ✅[^xr-webgpu] |
| Porting a WebVR app with the WebVR helper's `useXR` flag | Some features do not work correctly or at all (camera gaze not at all), and VR-specific observers likely need adjusting; the docs recommend WebXR directly ✅[^xr-intro] | — |
| AR on Android Chrome, or on iOS | On Android Chrome the AR features can be enabled behind a `chrome://flags` flag and change from version to version; no official iOS support is planned ✅[^xr-intro] | — |

**⚖️ open conflict: is `localhost` exempt from HTTPS?** The spec requires a secure context, but no saved source says whether `localhost` counts as one; the two replies in one forum thread (both Rank 6) disagree.
- **First reply.** WebXR must be served over HTTPS, the replier believes `localhost` is an exception, and a self-signed certificate is fine for tests and local development ✅[^forum-https].
- **Later reply.** There is no way around it: WebXR must be served over HTTPS ✅[^forum-https].

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Default experience helper | The docs' recommendation: a full XR experience with UI, teleportation and more ✅[^xr-helpers] | Enables four features unless you set their `disable…` options ✅[^src-default] |
| Basic experience helper | More control over the specifics ✅[^xr-helpers] | No enter button, input or default features; `CreateAsync` throws without XR support, so you catch it ✅[^xr-helpers] |
| Your own implementation | Neither helper is mandatory ✅[^xr-helpers] | Everything the helpers do is yours to write |
| WebGPU engine in XR | XR on the WebGPU backend, experimental ✅[^xr-overview] | Layers required; no multiview, Raw Camera Access or Space Warp; no switch to WebGL after the fact ✅[^xr-webgpu] |

## Takeaways
- Start XR only from a user gesture, on a page served from a secure context; treat a rejected `enterXRAsync` as normal and show the user why. [rule-candidate]
- Put anything the experience can live without in `optionalFeatures`, and enable Babylon features with `required = false` when the app works without them. [rule-candidate]
- Under ES6 imports, import every feature module you enable from `@babylonjs/core/XR/features/`; only with the default experience may you skip the four it registers (pointer selection, teleportation, near interaction, hand tracking in 9.40.0). [rule-candidate]
- Attach an anchor to content placed from a hit test, so it stays on the real point as tracking improves.
- For WebGPU in XR, create the engine with `xrCompatible: true`, enable Layers before entering, and keep a WebGL entry path.

## Verification status
- Verified: 89 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebXR Device API](https://www.w3.org/TR/webxr/) — W3C, 2026 (Candidate Recommendation Draft, 4 December 2026). Rank 1. Backs: Summary, Problem, entering a session steps 6–7, session modes and reference spaces, Worked example, Edge cases. [^w3c]
- [WebXR (section overview)](https://doc.babylonjs.com/features/featuresDeepDive/webXR) — Babylon.js documentation, living. Rank 1. Backs: Summary, Trade-offs. [^xr-overview]
- [WebXR Experience Helpers](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRExperienceHelpers) — Babylon.js documentation, living. Rank 1. Backs: entering a session, attach and detach, Edge cases (doc versus source), Trade-offs. [^xr-helpers]
- [webXRDefaultExperience.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/XR/webXRDefaultExperience.ts) — Babylon.js source, 2026. Rank 1. Backs: Summary, entering a session, feature registration, `optionalFeatures`, input, Edge cases, Trade-offs. [^src-default]
- [webXRFeaturesManager.ts at 9.40.0](https://github.com/BabylonJS/Babylon.js/blob/9.40.0/packages/dev/core/src/XR/webXRFeaturesManager.ts) — Babylon.js source, 2026. Rank 1. Backs: features manager role, required features, imports, feature names, Edge cases. [^src-fm]
- [WebXR Features Manager](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRFeaturesManager) — Babylon.js documentation, living. Rank 1. Backs: Summary, Problem, versions, enable and attach, Worked example (touch-only hit test), Edge cases. [^xr-fm]
- [WebXR Augmented Reality Features](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webXRARFeatures) — Babylon.js documentation, living. Rank 1. Backs: Problem, imports, Worked example, Edge cases. [^xr-ar]
- [WebXR Teleportation feature](https://doc.babylonjs.com/features/featuresDeepDive/webXR/WebXRSelectedFeatures/WebXTTeleportation) — Babylon.js documentation, living. Rank 1. Backs: teleportation options. [^xr-teleport]
- [WebXR (introduction and migration from WebVR)](https://doc.babylonjs.com/features/featuresDeepDive/webXR/introToWebXR) — Babylon.js documentation, living. Rank 1. Backs: controllers, Edge cases (WebVR helper, platform support). [^xr-intro]
- [WebGPU in WebXR](https://doc.babylonjs.com/features/featuresDeepDive/webXR/webGPUXR) — Babylon.js documentation, living. Rank 1. Backs: WebGPU in XR, Edge cases, Trade-offs. [^xr-webgpu]
- [WebXr Exception https](https://forum.babylonjs.com/t/webxr-exception-https/48721) — Babylon.js forum, 2024. Rank 6. Backs: Edge cases (HTTP report, localhost conflict). [^forum-https]
- `babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `babylonjs/gui-and-xr/gui.md` — which GUI mode works in a headset, and the 3D GUI's near and hand menus.
- `babylonjs/gui-and-xr/gui-and-webxr-deep-dive.md` — GUI and WebXR together, with every source.
- `babylonjs/backends/` — WebGL and WebGPU engines outside XR.
- `javascript/browser/resource-loading-windows-and-frames.md` — user activation expiring after an `await`, the same kind of activation an immersive session request needs.
- `javascript/browser/ui-events-mouse-pointer-keyboard.md` — browser pointer events, which XR controllers also raise.
