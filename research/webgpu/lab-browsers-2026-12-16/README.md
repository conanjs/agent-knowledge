# WebGPU browser lab, 2026-12-16 (TRACKER T-jg4bp0)

Behaviours that only a browser can show, run once in each of three browsers: the code of `knowledge/webgpu/support/detect-support-and-fall-back.md` assembled into one page (F), canvas configuration and presentation (C), and a real device loss (D). V approved Chrome, Firefox and Edge on 2026-12-16; Safari does not run on Windows, so its current version was read from Apple's release-notes data instead (saved in `research/webgpu/support-and-webgl2-2026-12-16/cache/cda3b1bc2c0d.txt`).

## Set-up

| Item | Value |
|---|---|
| Machine | Windows 11 Pro x64 (10.0.26300), Intel UHD Graphics (Chromium reports vendor `intel`, architecture `gen-9`), Direct3D 12 |
| Browsers (file version of the installed executable) | Chrome 159.0.8154.59; Edge 159.0.4402.55 (Chromium 159.0.8154.59); Firefox 162.0.1 |
| How each ran | `server.mjs` served `page/` on `http://127.0.0.1:<port>` (a secure context), started the browser with a new, empty profile, and saved what the page posted to `out-<browser>.json`. For D1 and D5 the page asked the server to kill that browser instance's GPU process (found as the child of the instance's main process with `--type=gpu-process` in Chrome and Edge, or `gpu` as process type in Firefox). Afterwards the server ended the instance and deleted the profile. No flags were set; Firefox got only first-run prefs (`user.js` in `server.mjs`) |
| Runs | One full run per browser (`out-chrome.json`, `out-edge.json`, `out-firefox.json`), then one short run of C6 and C7 read with `toDataURL()` (`out-<browser>-mini.json`), because C0 showed that in Chrome and Edge `drawImage()` and `createImageBitmap()` read transparent black after presentation, and C6 of the full run fetched its texture before an `await`. A first Chrome run without C0 was discarded for the same reason |
| Re-run | `LAB_PROFILES=<empty folder> node server.mjs chrome edge firefox`; add `LAB_ONLY=mini` for the short run |

## Results

PASS = what the knowledge doc or the specification says; DIFFERS = the browser did something else. "All three" = Chrome, Edge and Firefox.

| Probe | What was checked | Chrome 159 and Edge 159 | Firefox 162.0.1 |
|---|---|---|---|
| F1 | The assembled start-up code takes the WebGPU path | PASS (`'webgpu'`) | PASS (`'webgpu'`; the canvas read back `[0, 0, 102, 255]`) |
| F2 | A canvas with a WebGPU context: `getContext('webgl2')` and `getContext('2d')` | PASS: both `null` | PASS: both `null` |
| F3 | `fallback()` after the context was taken | PASS: device lost with `"destroyed"`, the handler ignored it, the canvas was replaced and WebGL 2 started; a second call did nothing | PASS, same |
| F4 | `requiredFeatures: ['texture-compression-astc']`, which the adapter lacks | PASS: `TypeError` "Unsupported feature: texture-compression-astc", then WebGL 2 on the untouched canvas | PASS: `TypeError`, then WebGL 2 |
| F4b | An unknown feature name | PASS: `TypeError` (not a valid enum value) | PASS: `TypeError` |
| F5 | `createBuffer({ usage: 0 })` inside the setup scopes | PASS: `popErrorScope()` gave a `GPUValidationError` ("Buffer usages must not be 0."), then WebGL 2 | PASS: `GPUValidationError` from wgpu ("Invalid usage flags"), then WebGL 2 |
| F6 | A second `requestDevice()` on one adapter | PASS: `OperationError` (adapter is "consumed") | PASS: `OperationError` ("The adapter has already been consumed.") |
| F7 | `requiredLimits.maxBindGroups` one above the adapter's | PASS: `OperationError` (adapter limit 4) | PASS: `OperationError` (adapter limit 8) |
| F8 | `device.destroy()`, then `createBuffer()` | PASS: reason `"destroyed"`, no throw, no `uncapturederror` | PASS, same |
| C0 | Reading the canvas back after a clear to `[0, 0, 0.4, 1]` | DIFFERS: `drawImage()` in the submitting task and `toDataURL()` after presentation gave `[0, 0, 102, 255]`; `drawImage()` and `createImageBitmap()` after presentation gave `[0, 0, 0, 0]` | PASS: every method gave `[0, 0, 102, 255]` |
| C1 | Before `configure()` | PASS: `getConfiguration()` `null`; `getCurrentTexture()` threw `InvalidStateError` | PASS, same |
| C2 | `getConfiguration()` after `configure({ device, format })` | PASS: `format` `bgra8unorm`, `usage` 16, `viewFormats` `[]`, `colorSpace` `"srgb"`, `alphaMode` `"opaque"`, `toneMapping` `{ mode: "standard" }` | DIFFERS: `format`, `usage` 16, `viewFormats` `[]` and `alphaMode` `"opaque"`, but no `colorSpace` and no `toneMapping` |
| C3 | Two `getCurrentTexture()` calls in one task | PASS: same object, 64 × 64 like the canvas, texture `usage` 16 | PASS: same object, 64 × 64; texture `usage` 17 (`RENDER_ATTACHMENT` plus `COPY_SRC`) |
| C4 | The how-to's `frame()` | PASS read with `toDataURL()` (C0); `drawImage()` gave `[0, 0, 0, 0]` | PASS: `[0, 0, 102, 255]` |
| C5 | A texture kept past presentation | PASS: a new texture object; using the old one was a validation error ("Destroyed texture … used in a submit") | PASS: new object; validation error (texture "has been destroyed") |
| C6r | `canvas.width = canvas.width` after a presented frame, read with `toDataURL()` | DIFFERS: the picture was kept (`[0, 0, 102, 255]` before and after) | DIFFERS: kept, same values |
| C7r | `alphaMode: "opaque"`, clear to `[0.4, 0, 0, 0]`, read with `toDataURL()` | PASS: `[102, 0, 0, 255]` | PASS: `[102, 0, 0, 255]` |
| C8 | Formats `configure()` accepts | PASS: `bgra8unorm`, `rgba8unorm`, `rgba16float` accepted; `bgra8unorm-srgb`, `rgba8unorm-srgb`, `r8unorm` threw `TypeError` | DIFFERS: `rgba16float` also threw `TypeError`; the others as Chromium |
| C9 | Non-srgb format with the srgb format in `viewFormats`, rendered through an srgb view | PASS: no error | PASS: no error |
| C10 | `usage: TEXTURE_BINDING` set by hand, then rendering to the canvas texture | PASS: validation error (usage does not include `RenderAttachment`) | PASS: validation error |
| C11 | Canvas 8,193 pixels wide, `maxTextureDimension2D` 8,192 | PASS: `getCurrentTexture()` did not throw; the error scope caught a validation error | PASS, same |
| C12 | After `unconfigure()` | PASS: `getConfiguration()` `null`; `getCurrentTexture()` threw `InvalidStateError` | PASS, same |
| D1 | GPU process killed while the page holds a device | PASS: `device.lost` resolved with `"unknown"` about 4.9 s after the kill request; message "A valid external Instance reference no longer exists." | PASS: `"unknown"` about 4.9 s after; message "WebGPUChild destroyed" |
| D2 | `createBuffer()`, `getCurrentTexture()` and a submit on the lost device | PASS: no throw, no `uncapturederror` | PASS, same |
| D3 | `requestDevice()` on an adapter requested before the crash and never used | DIFFERS: rejected with `OperationError` ("A valid external Instance reference no longer exists.") | PASS: resolved with a device already lost, reason `"unknown"` |
| D4 | A new adapter and device after the loss | PASS: a compute pass wrote 42 and it was read back (the canvas readback used `drawImage()`, which C0 shows cannot be trusted here) | PASS: 42, and the same canvas showed `[0, 0, 102, 255]` |
| D5 | A second GPU-process kill (about 5 s after the first in Chrome and Edge, 50 s in Firefox), then `requestAdapter()` | `"unknown"`, then `null` | `"unknown"`, then `null` |

Environment the pages reported: every browser gave `isSecureContext` true and `getPreferredCanvasFormat()` `"bgra8unorm"`. Chrome and Edge: 19 adapter features, 13 WGSL language features, `adapter.info` vendor `intel`, architecture `gen-9`. Firefox: 13 adapter features, 3 WGSL language features, every `adapter.info` string empty.

## Third run: rules of the two reference docs of 2026-12-16 (`LAB_ONLY=wave2`)

Same browsers, same machine, one run each, after the docs `draw-calls-and-render-state.md` and `statements-operators-and-texture-types.md` were written. Rendering goes to a 4x4 `rgba8unorm` texture read back through a buffer, so the canvas readback problem of C0 does not apply. Output: `out-<browser>-wave2.json`.

| Probe | Rule | Chrome | Edge | Firefox |
|---|---|---|---|---|
| W1 | Indirect `firstInstance` 1 without `indirect-first-instance` is a no-op, no error (control with 0 draws red) | PASS | PASS | PASS |
| W2 | Indirect offset 2 is a validation error | PASS | PASS | PASS |
| W3 | Blend `"min"` with `"src-alpha"` fails pipeline creation | PASS | PASS | PASS |
| W4 | `"src1"` without `dual-source-blending` throws `TypeError` | PASS | PASS | DIFFERS: validation error, no throw |
| W5 | `draw()` after `executeBundles()` needs `setPipeline()` again | PASS | PASS | PASS |
| W6 | Occlusion: covering draw non-zero, empty query 0 | PASS (1, 0) | PASS (1, 0) | PASS (1, 0) |
| W7 | Depth format without `depthWriteEnabled` fails pipeline creation | PASS | PASS | PASS |
| W8 | `switch` without `default` does not compile | PASS | PASS | PASS |
| W9 | `a && b \|\| a` without parentheses does not compile | PASS | PASS | DIFFERS: compiles |
| W10 | `continue` inside `continuing` does not compile | PASS | PASS | PASS |
| W11 | WGSL language features (count, `buffer_view`) | 13, yes | 13, yes | 3, no |

W6: a draw covering all 16 pixels gave 1, not 16, in all three; the specification only promises non-zero. Leftovers: the profile folder was deleted and no lab browser process was left.

## What this does and does not show

- One run per browser on one machine and one GPU. A DIFFERS row says what these versions did here, not what every machine does.
- The specification says the drawing buffer keeps its contents after presentation and that reading an `"opaque"` canvas gives alpha 1 (C0), that setting `width` or `height` replaces the drawing buffer even when the value does not change (C6r), that `rgba16float` is a supported context format (C8), and that `requestDevice()` on an expired adapter resolves with a lost device (D3). The DIFFERS rows are those four points.
- D5 matches what one guide (Rank 6) reports for Chrome: no adapter for the page after a second crash within two minutes. Firefox gave `null` too, 50 s after its first crash. The guide's three-crash limit was not tried.

## Files

- `page/index.html`, `page/lab.js` — the page; `lab.js` holds the probes and the how-to's code, assembled.
- `server.mjs` — the lab server.
- `out-chrome.json`, `out-edge.json`, `out-firefox.json` — full runs; `out-*-mini.json` — the short C6/C7 run.

Leftovers removed after the runs: the three throw-away browser profiles; no browser process from the lab was left running.
