---
schema: knowledge-doc/v1
type: how-to
topic: threejs/fundamentals
status: verified
applies-to: ["three.js r187 (npm three 0.187.0), WebGLRenderer", "lab: Node.js 24.22.1 and headless Chrome 159 with three 0.187.0, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [threejs, render-loop, setAnimationLoop, timer, clock, resize, pixel-ratio, render-on-demand]
derived-from: [threejs/fundamentals/fundamentals-deep-dive.md]
ranked-sources: true
---

# Set up a Three.js render loop with timing and resizing

## Summary
**TL;DR:** Drive the loop with `renderer.setAnimationLoop()`, time it with a `Timer` connected to the document (`Clock` is deprecated since r183), and on each frame resize the drawing buffer to the canvas's display size, updating `camera.aspect` and the projection only when the size changed. For a page that does not animate, render on demand instead.
**Use this when:** you write the main loop of a Three.js page, replace `Clock`, fix a stretched or blurry canvas, or stop a static scene from burning battery.
**Not this doc:** camera properties and `updateProjectionMatrix()` → `threejs/fundamentals/cameras-and-depth-precision.md`; draw-call and pixel cost → `threejs/performance/`.

## Goal & prerequisites
**End state:** a canvas sized by CSS whose drawing buffer matches its display size (capped for very large screens), a camera aspect that follows it, and animation steps that do not jump after the tab was hidden.
**Needs:** three r187 (`WebGLRenderer` uses WebGL 2; "WebGL 1 is not supported since r163" ✅[^webgl-docs]); a canvas styled to the size you want, for example `width: 100%; height: 100%`.

## Steps
1. **Create the timer and connect it.** `Timer` uses the Page Visibility API "to avoid large time delta values when the app is inactive (e.g. tab switched or browser hidden)", but only after `connect(document)`, which is optional ✅[^timer-docs].
   ```js
   const timer = new THREE.Timer();
   timer.connect(document);
   ```
2. **Write the resize check** from the manual: display size from `clientWidth`/`clientHeight` times `devicePixelRatio`, a cap on the pixel count, and `setSize(width, height, false)` so CSS keeps the display size ✅[^m-resp].
   ```js
   function resizeRendererToDisplaySize(renderer, maxPixelCount = 3840 * 2160) {
     const canvas = renderer.domElement;
     const pixelRatio = window.devicePixelRatio;
     let width = Math.floor(canvas.clientWidth * pixelRatio);
     let height = Math.floor(canvas.clientHeight * pixelRatio);
     const pixelCount = width * height;
     const renderScale = pixelCount > maxPixelCount ? Math.sqrt(maxPixelCount / pixelCount) : 1;
     width = Math.floor(width * renderScale);
     height = Math.floor(height * renderScale);
     const needResize = canvas.width !== width || canvas.height !== height;
     if (needResize) renderer.setSize(width, height, false);
     return needResize;
   }
   ```
3. **Write the frame function.** Call `timer.update()` once per step, before `getDelta()` ("This method should be called once per simulation step") ✅[^timer-docs]; update the camera only when the size changed ✅[^m-resp].
   ```js
   function animate(timestamp) {
     timer.update(timestamp);                       // ms, from the loop's callback
     const delta = timer.getDelta();                // seconds
     if (resizeRendererToDisplaySize(renderer)) {
       const canvas = renderer.domElement;
       camera.aspect = canvas.clientWidth / canvas.clientHeight;
       camera.updateProjectionMatrix();
     }
     mixer?.update(delta);                          // anything time-based uses delta
     renderer.render(scene, camera);
   }
   ```
4. **Start it with `setAnimationLoop`.** "Applications are advised to always define the animation loop with this method" ✅[^webgl-docs]; it also hands the callback to the WebXR manager, which pauses the renderer's own loop during an XR session, and `setAnimationLoop(null)` stops it ✅[^webgl-src].
   ```js
   renderer.setAnimationLoop(animate);
   ```
5. **Or render on demand** for a scene that only changes on input: render once, then request a frame through a flag that blocks duplicates, so `OrbitControls` damping (which fires `change` while it settles) cannot loop forever ✅[^m-demand]. The manual's code:
   ```js
   let renderRequested = false;
   function render() { renderRequested = false; /* resize as in step 3 */ renderer.render(scene, camera); }
   render();
   function requestRenderIfNotRequested() {
     if (!renderRequested) { renderRequested = true; requestAnimationFrame(render); }
   }
   controls.addEventListener('change', requestRenderIfNotRequested);
   window.addEventListener('resize', requestRenderIfNotRequested);
   ```

## Verify
- **Sizes.** On an 800x600 CSS canvas with `devicePixelRatio` 2, step 2 calls `setSize(1600, 1200, false)`; on 2560x1440 at ratio 2 (14,745,600 pixels, over the 8,294,400 cap), `renderScale` is √0.5625 = 0.75 and it calls `setSize(3840, 2160, false)` (worked from the code in step 2). `renderer.getDrawingBufferSize(v)` returns physical pixels and "honors the pixel ratio"; `getSize(v)` returns logical pixels and "does not honor the pixel ratio" ✅[^webgl-docs]. In headless Chrome 159, `setPixelRatio(2)` then `setSize(400, 200, false)` gave `getSize` 400x200, `getDrawingBufferSize` 800x400 and a canvas of 800x400 ✅[^lab-browser].
- **No jump after a hidden tab.** In the lab, a 2-second hidden period gave a next delta of 2.152 s without `connect(document)` and 0.084 s with it; a deprecated `Clock` gave 2.207 s and logged "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead." ✅[^lab] (the step sleeps on Windows took 50–100 ms instead of 16, so read the small deltas as noise).
- **Aspect.** A sphere stays round while you resize the window; it stretches when `camera.aspect` does not match the canvas's display aspect ✅[^m-resp].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Image stretched after a resize | `camera.aspect` not updated, or `updateProjectionMatrix()` not called | Step 3 ✅[^m-resp] |
| Blocky, blurry canvas | Drawing buffer smaller than the display (a canvas with no size is 300x150) | Step 2 ✅[^m-resp] |
| Low frame rate on phones and 150%-scaled laptops | Matching `devicePixelRatio` means 9x the rendering at ratio 3, and fractional OS scaling inflates the pixel count | Keep the pixel-count cap of step 2, or lower it ✅[^m-resp] |
| Animation leaps forward after switching tabs | `Clock`, or a `Timer` never connected, has no visibility handling ✅[^lab] | Step 1 |
| CSS size overwritten | `setSize(w, h)` with `updateStyle` left true writes `canvas.style.width`/`height` in px ✅[^webgl-src] | Pass `false` (step 2) |
| `setSize` does nothing during VR | It warns "Can't change size while VR device is presenting" and returns ✅[^webgl-src] | Resize after the XR session |
| The loop does not run in an XR session | A hand-written `requestAnimationFrame` loop is not registered with the WebXR manager ✅[^webgl-src] | Step 4 |

**Two ways the official sources size the canvas.** The manual calls `renderer.setPixelRatio(window.devicePixelRatio)` "strongly NOT RECOMMENDED" and computes the size itself, because post-processing, shaders reading `gl_FragCoord`, screenshots and GPU picking need the real drawing-buffer size ✅[^m-resp]; the r187 example `webgl_animation_keyframes.html` calls `setPixelRatio(window.devicePixelRatio)` and `setSize(window.innerWidth, window.innerHeight)` ✅[^ex-keyframes]. Both work; the manual's way keeps one size to reason about and caps the cost.

## Rollback
Remove the `setAnimationLoop(animate)` call or call `renderer.setAnimationLoop(null)` to stop the loop ✅[^webgl-src]; remove the `controls` and `resize` listeners to stop on-demand rendering.

## Takeaways
- Start the loop with `setAnimationLoop`, not a hand-written `requestAnimationFrame` loop. [rule-candidate]
- Use `Timer` with `connect(document)` and one `update()` per frame; replace `Clock`. [rule-candidate]
- Size the drawing buffer from the CSS size with a pixel cap, and pass `false` to `setSize`.

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Goal, Step 4, Verify. [^webgl-docs]
- [src/renderers/WebGLRenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/WebGLRenderer.js) — three.js authors, 2026. Rank 1. Backs: Step 4, Troubleshooting, Rollback. [^webgl-src]
- [Timer](https://threejs.org/docs/pages/Timer.html) — three.js authors, living (read 2026-12-16). Rank 1. Backs: Steps 1, 3. [^timer-docs]
- [examples/webgl_animation_keyframes.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgl_animation_keyframes.html) — three.js authors, 2026. Rank 1. Backs: Troubleshooting, sizing note. [^ex-keyframes]
- [Responsive Design](https://threejs.org/manual/pages/responsive.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: Steps 2–3, Verify, Troubleshooting. [^m-resp]
- [Rendering on Demand](https://threejs.org/manual/pages/rendering-on-demand.html) — three.js manual, living (read 2026-12-16). Rank 1. Backs: Step 5. [^m-demand]
- `research/threejs/lab-2026-12-16/src/r1-timer.mjs` and `out/r1-timer.txt` — lab run, Node.js 24.22.1, three 0.187.0, Windows 11, 2026-12-16, with a stand-in `document`: `Timer` and `Clock` deltas across a 2-second hidden period. [^lab]
- `research/threejs/lab-2026-12-16/browser/r1-r2-webgl.html` and `out/r1-r2-webgl.json` — lab run, headless Chrome 159.0.8154.59 on Windows 11, three 0.187.0, 2026-12-16: the size results above. [^lab-browser]
- `threejs/fundamentals/fundamentals-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `threejs/fundamentals/cameras-and-depth-precision.md` — what `updateProjectionMatrix()` recomputes.
- `javascript/browser/css-and-javascript-animation.md` — `requestAnimationFrame` and background-tab throttling.
- `performance/runtime-and-client-performance.md` — client frame budgets in general.
