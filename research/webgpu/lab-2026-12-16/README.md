# WebGPU behaviour lab, 2026-12-16

One run of `lab.mjs`, to observe behaviours the specification leaves to the implementation or that docs under `knowledge/webgpu/` state as observations.

| Item | Value |
|---|---|
| Date | 2026-12-16 |
| Runtime | Node.js 24.22.1, Windows 11 x64 |
| WebGPU implementation | npm package `webgpu` 0.6.2 (Dawn bindings for Node.js, `dawn-gpu/node-webgpu`) |
| Adapter | Intel UHD Graphics (architecture `gen-9`), Direct3D 12 backend, driver 26.20.100.7985 |
| Output | `out-lab.txt` |

Run again: `npm install`, then `node lab.mjs`. `node_modules/` is not committed.

These are observations of one implementation (Dawn) on one machine. A browser may word its error messages differently, and timings (probe P8) depend on the machine and on the driver's shader cache.

| Probe | Question | Observed |
|---|---|---|
| P1 | Does an invalid descriptor throw? | No: `createBuffer` with `MAP_READ \| MAP_WRITE` returned a `GPUBuffer`; `popErrorScope()` resolved with a `GPUValidationError` |
| P2 | Where does the error go with no error scope? | One `uncapturederror` event on the device |
| P3 | Does a WGSL compile error throw? | No: `getCompilationInfo()` gave one `error` message at line 3, column 7 ("cannot initialize 'let' of type 'i32' with value of type 'f32'"); the scope held a `GPUValidationError` |
| P4 | Where do the fields of `struct { a: f32, b: vec3f, c: f32 }` sit? | Fed floats 0 to 7 at 4-byte steps, the shader read `a`=0, `b`=(4,5,6), `c`=7: `b` starts at byte 16 and `c` at byte 28 |
| P5 | Is a 20-byte buffer accepted for that struct? | No: bind group creation failed, minimum binding size 32 |
| P6 | `writeBuffer` with 6 bytes | Threw `OperationError` synchronously ("size is not a multiple of 4 bytes"); nothing in the error scope |
| P7 | Submit while a used buffer is mapped; the `ArrayBuffer` after `unmap()` | `GPUValidationError` ("used in submit while mapped"); `byteLength` became 0 |
| P8 | How long do the two pipeline-creation calls hold JavaScript? | `createComputePipeline` returned after 66.0 ms; `createComputePipelineAsync` returned after 1.2 ms and resolved after 179.8 ms |
| P9 | A pipeline with a missing entry point | Async: rejected with `GPUPipelineError`, `reason` `validation`; sync: returned a `GPUComputePipeline` and raised a `GPUValidationError` |
| P10 | `dispatchWorkgroups(65536)` with the default limit 65535 | `GPUValidationError` |
| P11 | After `device.destroy()` | `device.lost` resolved with `reason` `"destroyed"`; a later `createBuffer` did not throw and raised no `uncapturederror` |
| P12 | A second `requestDevice()` on the same adapter | Rejected with `OperationError`: the adapter is "consumed" |

Dawn's messages name the objects involved by label: the buffers in probes P5 and P7 had no label and appear as `[Buffer (unlabeled)]` in `out-lab.txt`. No probe set a label.
