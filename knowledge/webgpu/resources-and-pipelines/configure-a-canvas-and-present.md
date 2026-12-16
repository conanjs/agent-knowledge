---
schema: knowledge-doc/v1
type: how-to
topic: webgpu/resources-and-pipelines
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "lab observation: Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1 on Windows 11 x64, Intel UHD Graphics, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, canvas, gpucanvascontext, configure, getpreferredcanvasformat, alphamode, getcurrenttexture, presentation, resize]
derived-from: [webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md]
ranked-sources: true
---

# Configure a WebGPU canvas and present a frame

## Summary
**TL;DR:** Get the canvas's `"webgpu"` context, configure it once with the device and the preferred format, and in every frame ask the context for its current texture, draw into it and submit. The browser shows that texture when it next updates the page and then destroys it, so the texture is fetched again each frame and never kept.
**Use this when:** putting the first pixels of a WebGPU program on a page; a canvas stays blank, loses its picture on resize, or shows odd colors where it should be transparent; `getCurrentTexture()` throws or returns a destroyed texture.
**Not this doc:** getting the `GPUDevice` → `webgpu/model/`; what goes inside the render pass → `webgpu/resources-and-pipelines/command-encoding-and-render-passes.md`; which browsers ship WebGPU → `webgpu/support/`.

## Goal & prerequisites
**End state:** a `<canvas>` whose `GPUCanvasContext` is configured for your device, and a frame function whose output appears on the page each time it runs.

**You need:**
- A `GPUDevice` named `device` (see `webgpu/model/`). The graphics processing unit (GPU) work in this doc all goes through it.
- A `<canvas>` element in the page, here `canvas`.
- A render pipeline whose color target uses the same format as the canvas (see `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md`), or, to try the steps, a pass that only clears.

**Terms used below.** The **drawing buffer** is the canvas's own image, the thing the page shows; think of the sheet of paper on a clipboard. The **current texture** is the `GPUTexture` that lets one frame write to that image; think of a pen lent for one frame and taken back when the sheet is shown. **Presenting** is the browser showing the drawing buffer on the page. **Premultiplied alpha** means each color value has already been multiplied by its alpha (opacity) value, so 100% red at 50% alpha is written `[0.5, 0, 0, 0.5]` ✅[^spec].

## Steps
1. **Get the context.** A `GPUCanvasContext` is created by the canvas's `getContext()` method with the string `'webgpu'` ✅[^spec].
   ```js
   const context = canvas.getContext('webgpu');
   ```
2. **Ask for the preferred format.** `navigator.gpu.getPreferredCanvasFormat()` returns an optimal format for displaying 8-bit depth, standard dynamic range content on the system, and must only return `"rgba8unorm"` or `"bgra8unorm"` ✅[^spec]. MDN recommends using it: with another format the canvas may incur additional overhead, such as additional texture copies, depending on the platform ✅[^mdn-configure].
   ```js
   const format = navigator.gpu.getPreferredCanvasFormat();
   ```
3. **Configure the context once.** `device` and `format` are required; `usage` defaults to `RENDER_ATTACHMENT`, `viewFormats` to `[]`, `colorSpace` to `"srgb"` and `alphaMode` to `"opaque"` ✅[^spec]. `format` must be one of the supported context formats, `"bgra8unorm"`, `"rgba8unorm"` or `"rgba16float"`, or `configure()` throws a `TypeError` ✅[^spec]. `configure()` also clears the drawing buffer to transparent black ✅[^spec].
   ```js
   context.configure({ device, format });
   ```
4. **Only if the page must show through the canvas, set `alphaMode`.** With the default `"opaque"`, alpha values are ignored; with `"premultiplied"`, color values are read as premultiplied by their alpha value ✅[^spec]. Every color written to the canvas must then already be multiplied by alpha ✅[^wgf-transparency].
   ```js
   context.configure({ device, format, alphaMode: 'premultiplied' });
   ```
5. **Only if you set `usage` yourself, include `RENDER_ATTACHMENT`.** It is the default, but it is not included automatically when `usage` is set explicitly, and it is needed to use the canvas texture as a color target of a render pass ✅[^spec].
6. **Give the canvas its pixel size.** The canvas texture is created with size `[canvas.width, canvas.height, 1]` ✅[^spec]. The fundamentals lesson sets both attributes from a `ResizeObserver` (a browser object that reports an element's size changes) and clamps them between 1 and `device.limits.maxTextureDimension2D`, because a larger size makes WebGPU generate errors about a texture that is too large, and a size of zero also gives errors ✅[^wgf-fundamentals].
   ```js
   const max = device.limits.maxTextureDimension2D;
   new ResizeObserver(([entry]) => {
     const box = entry.contentBoxSize[0];
     canvas.width = Math.max(1, Math.min(box.inlineSize, max));
     canvas.height = Math.max(1, Math.min(box.blockSize, max));
     frame();
   }).observe(canvas);
   ```
7. **In each frame, get the current texture and draw into it in the same task.** `getCurrentTexture()` creates the texture for this frame if there is none and returns it ✅[^spec]. A note says an application should call it in the same task that renders to the canvas texture; otherwise the texture could be destroyed before the application has finished rendering to it ✅[^spec].
   ```js
   function frame() {
     const view = context.getCurrentTexture().createView();
     const encoder = device.createCommandEncoder();
     const pass = encoder.beginRenderPass({
       colorAttachments: [{ view, loadOp: 'clear', clearValue: [0, 0, 0.4, 1], storeOp: 'store' }],
     });
     // pass.setPipeline(...); pass.draw(...);
     pass.end();
     device.queue.submit([encoder.finish()]);
   }
   ```
8. **Return to the browser.** In the steady state of a visible canvas, the changes made through the current texture are presented when the browser updates the rendering of the canvas; at or before that point the texture is destroyed, and the next `getCurrentTexture()` call creates a new one ✅[^spec]. To update the canvas again, record and submit a new command buffer, calling `getCurrentTexture()` again ✅[^codelab].

## Verify
- `context.getConfiguration()` returns the configuration, or `null` if the context is not configured; for supported members it returns the values originally supplied ✅[^spec]. Expected after step 3: an object whose `format` equals your `format`. In one lab run, Chrome and Edge 159 returned every member, `colorSpace` `"srgb"` and `toneMapping` included, while Firefox 162 returned `format`, `usage`, `viewFormats` and `alphaMode` but no `colorSpace` and no `toneMapping` ✅[^lab-browsers].
- `context.getCurrentTexture() === context.getCurrentTexture()` inside one frame function. Expected: `true`, since every call returns the same `GPUTexture` object until the current texture is expired ✅[^spec]. It was `true` in all three browsers of the lab run ✅[^lab-browsers].
- `context.getCurrentTexture().width === canvas.width`. Expected: `true`, since the texture's size is taken from the canvas ✅[^spec].
- Run `frame()` from step 7 as written. Expected: the canvas is filled with dark blue, the `clearValue` of the pass. To check it in code, read the canvas back with `toDataURL()`: in the lab run it gave `[0, 0, 102, 255]` after presentation in Chrome 159, Edge 159 and Firefox 162, while in Chrome and Edge `drawImage()` into a 2D canvas and `createImageBitmap()` gave transparent black once the frame had been presented ✅[^lab-browsers]. The specification says the drawing buffer keeps its contents after presentation, and that reading an `"opaque"` canvas clears the alpha channel to 1.0 ✅[^spec].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `getCurrentTexture()` throws `InvalidStateError` | The context is not configured ✅[^spec] | Call `configure()` first (step 3) |
| `configure()` throws `TypeError` | `format` is not a supported context format, or `usage` includes `TRANSIENT_ATTACHMENT` ✅[^spec]. An `-srgb` format (one whose values are stored with the sRGB brightness curve) such as `"bgra8unorm-srgb"` cannot be used for canvas configuration ✅[^spec]. In the lab run, Firefox 162 also threw `TypeError` for `"rgba16float"`, which the specification lists as a supported context format; Chrome and Edge 159 accepted it ✅[^lab-browsers] | Configure with the non-srgb format, list the srgb format in `viewFormats`, and create the view with the srgb format ✅[^spec] |
| A validation error from `getCurrentTexture()` after a resize | The canvas became larger than `maxTextureDimension2D`; the specification says validation then fails inside `getCurrentTexture()` ✅[^spec] | Clamp `width` and `height` (step 6) |
| The picture disappears when the canvas is resized | Setting `width` or `height` replaces the drawing buffer and loses its contents; this happens even when the value does not change ✅[^spec]. In the lab run, setting `width` to its current value kept the picture in Chrome 159, Edge 159 and Firefox 162 ✅[^lab-browsers], so neither outcome can be relied on | Draw a frame right after setting the size, and set the attributes only when the size really changed |
| A texture kept from an earlier frame is destroyed | The current texture is destroyed at or before presentation ✅[^spec]; in the lab run, rendering to a texture kept past presentation was a validation error in all three browsers ✅[^lab-browsers] | Call `getCurrentTexture()` in every frame, in the task that renders (step 7) |
| The page behind the canvas does not show through | A WebGPU canvas is opaque by default; its alpha channel is ignored ✅[^wgf-transparency] | Configure with `alphaMode: 'premultiplied'` (step 4) |
| Bright, wrong colors with `alphaMode: 'premultiplied'` | A color that is not premultiplied was written. In the transparency lesson, clearing to `1, 0, 0, 0.01` gave two bright shades of pink on the author's machine, and the lesson says how such a color is displayed is undefined and up to the browser ✅[^wgf-transparency]. The specification says compositing results are undefined when out-of-gamut premultiplied values are displayed to the screen ✅[^spec] | Multiply the color by alpha: the lesson's premultiplied value is `0.01, 0, 0, 0.01` ✅[^wgf-transparency]; in a shader, return `vec4f(color.rgb * color.a, color.a)` ✅[^wgf-transparency] |
| A render pass rejects the canvas texture after `usage` was set by hand | `RENDER_ATTACHMENT` is not added automatically to an explicit `usage` ✅[^spec] | Include it (step 5) |
| Extra work before each frame is displayed, with a hand-picked format | Not using the device's preferred format may cause extra memory copies before the image can be displayed ✅[^codelab] | Use `getPreferredCanvasFormat()` (step 2) |
| The picture looks coarse on a high-resolution display or after zooming | The simple sizing code of step 6 does not handle zoom or high-resolution displays ✅[^wgf-fundamentals] | Outside what the sources read for this doc cover; the lesson points to its own article on resizing the canvas |

## Rollback
`context.unconfigure()` removes the context configuration and destroys any textures produced while configured ✅[^spec]. After it, `getCurrentTexture()` throws `InvalidStateError` until `configure()` is called again ✅[^spec].

## Takeaways
- Configure the canvas with `navigator.gpu.getPreferredCanvasFormat()` unless there is a stated reason not to. [rule-candidate]
- Call `getCurrentTexture()` every frame, in the same task that renders and submits; never store the texture or its view across frames. [rule-candidate]
- With `alphaMode: 'premultiplied'`, every color that reaches the canvas must be premultiplied. [rule-candidate]
- Clamp the canvas size between 1 and `device.limits.maxTextureDimension2D`, and redraw after every resize.
- One device can render to any number of canvases, because canvas configuration is separate from device creation ✅[^codelab].

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/resources-and-pipelines/resources-and-pipelines-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-browsers-2026-12-16/README.md` — browser lab run of 2026-12-16 (`page/lab.js`, `server.mjs`, output in `out-*.json`): Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1, each once with a new profile, on Windows 11 x64 with Intel UHD Graphics (Direct3D 12). Probes C0 to C12 (C6r and C7r in the short run). [^lab-browsers]
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: Steps 1–8, Verify, Rollback, the spec rows of Troubleshooting. [^spec]
- [GPUCanvasContext: configure() method](https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure) — MDN Web Docs, living. Rank 3. Backs: Step 2, the cost of a format other than the preferred one. [^mdn-configure]
- [WebGPU Fundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-fundamentals.html) — webgpufundamentals.org, living. Rank 3. Backs: Step 6, the limit of the simple sizing code. [^wgf-fundamentals]
- [WebGPU Transparency and Blending](https://webgpufundamentals.org/webgpu/lessons/webgpu-transparency.html) — webgpufundamentals.org, living. Rank 3. Backs: Step 4, the transparency rows of Troubleshooting. [^wgf-transparency]
- [Your first WebGPU app](https://codelabs.developers.google.com/your-first-webgpu-app?hl=en) — Google Codelabs, living. Rank 4. Backs: Step 8, extra copies with another format, several canvases per device. [^codelab]

## Related
- `webgpu/resources-and-pipelines/command-encoding-and-render-passes.md` — the encoder, the render pass and `submit()` used in step 7.
- `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md` — the pipeline whose color target format must equal the canvas format.
- `webgpu/resources-and-pipelines/resource-and-pipeline-defaults.md` — `GPUCanvasConfiguration` defaults in table form.
- `webgpu/model/` — requesting the adapter and the device, and reading limits.
- `webgpu/support/` — where `navigator.gpu` exists.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `threejs/`, `babylonjs/` — libraries that configure the canvas for you.
