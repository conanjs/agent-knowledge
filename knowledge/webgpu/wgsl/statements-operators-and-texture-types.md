---
schema: knowledge-doc/v1
type: reference
topic: webgpu/wgsl
status: verified
applies-to: ["WGSL W3C Candidate Recommendation Draft, 28 November 2026", "Lab observations: Chrome 159.0.8154.59, Edge 159.0.4402.55, Firefox 162.0.1, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [wgsl, statements, switch, loop, continuing, discard, operator-precedence, texture-types, sampler, texture-external, storage-texture, texture-built-ins, buffer-view]
ranked-sources: true
---

# WGSL statements, operator precedence, texture and sampler types, and the texture and buffer-view functions

## Summary
**TL;DR:** A lookup of the rules on WGSL's statements (`switch`, `loop` and `continuing`, `break if`, `continue`, `discard`, `++`), the operator combinations that need parentheses, every texture and sampler type, the names of the texture built-in functions, and the `buffer_view` functions, with the specification's own "must".
**Use this when:** the compiler rejects a statement or an expression that mixes operators; you need the exact name of a texture type for a binding; you look for which texture function reads a video frame.
**Not this doc:** scalar, vector, matrix, array and structure types and their layout → `webgpu/wgsl/types-and-memory-layout.md`; in which shader stage a texture function may be called and the uniformity rules → `webgpu/wgsl/entry-points-and-built-ins.md` and `webgpu/wgsl/what-the-compiler-rejects.md`.

## Scope
Covers sections 6.6 (texture and sampler types), 8.20 (operator precedence), 9.3 and 9.4 (statements), 17.7 (texture built-in functions, names only) and 17.14 (buffer view built-in functions) of the WGSL (WebGPU Shading Language) W3C Candidate Recommendation Draft of 28 November 2026. A texture type is the type a shader gives a texture binding, like the label on a drawer saying what it holds and how it may be opened; for example `texture_2d<f32>` is a two-dimensional texture read as floating-point values. Not covered: the full parameter lists of each built-in function, the texel format table for storage textures (section 6.6.1), and the operator type rules (sections 8.7 to 8.10); the specification is the place to read those.

## Catalog

### Statements
| Statement | Rule |
|---|---|
| `switch` | Selector and every case selector must have the same concrete integer scalar type; case selectors must be const-expressions; two selectors must not have the same value ✅[^wgsl] |
| `switch` default | Each `switch` must have exactly one default clause: `default:` alone or `default` listed among a case's selectors ✅[^wgsl] |
| `loop { … continuing { … } }` | Repeats until `break` or `return`; an optional `continuing` statement must be the loop body's last statement ✅[^wgsl] |
| Unbounded loop | A loop that would run an unbounded number of iterations is a dynamic error; the effect may be early termination, other non-local effects, or device loss ✅[^wgsl] |
| `break if cond;` | Note: may only be the last statement in a `continuing` body; ends the loop when `cond` is true ✅[^wgsl] |
| `continue` | Must only be used in `loop`, `for` or `while`, and must not transfer control into an enclosing `continuing` statement ✅[^wgsl] |
| `while cond { }` | `cond` must be `bool`; it is syntactic sugar over `loop` or `for` ✅[^wgsl] |
| `for (init; cond; update) { }` | `init` may be a variable or value declaration, an assignment or a function call ✅[^wgsl] |
| `x++`, `x--` | `x` must be a reference with a concrete integer scalar store type and `read_write` access ✅[^wgsl] |
| `discard` | Must only be used in a fragment shader stage; makes the invocation a helper invocation and drops its fragment output; only statements executed before it have observable effects ✅[^wgsl] |

### Operators that need parentheses
| Group | Rule (from the non-normative section 8.20) |
|---|---|
| `&&`, `\|\|`, `&`, `\|`, `^` | Do not associate with other groups; each associates with itself ✅[^wgsl] |
| Shift (`<<`, `>>`) and relational (`<`, `>`, `==` …) | Do not associate with themselves ✅[^wgsl] |
| Examples the specification marks invalid | `x & y ^ z \| w`, `x + y << z >= w`, `x < y > z`, `x && y \|\| z`; each needs explicit parentheses ✅[^wgsl] |
| Multiplicative versus additive | `a + b * c` is read as `a + (b * c)` ✅[^wgsl] |

### Texture and sampler types
| Kind | Types | Rule |
|---|---|---|
| Sampled | `texture_1d<T>`, `texture_2d<T>`, `texture_2d_array<T>`, `texture_3d<T>`, `texture_cube<T>`, `texture_cube_array<T>` | `T`, the sampled type, must be `f32`, `i32` or `u32` ✅[^wgsl] |
| Multisampled | `texture_multisampled_2d<T>`, `texture_depth_multisampled_2d` | Same rule for `T` ✅[^wgsl] |
| External | `texture_external` | Opaque 2D float-sampled texture, like `texture_2d<f32>` but possibly in another representation; read only with `textureLoad` or `textureSampleBaseClampToEdge`; maps to WebGPU's `GPUExternalTexture` ✅[^wgsl] |
| Storage | `texture_storage_1d<F, A>`, `texture_storage_2d<F, A>`, `texture_storage_2d_array<F, A>`, `texture_storage_3d<F, A>` | `F` must be a storage texel format and `A` an access mode; write-only, read-only and read-write forms exist ✅[^wgsl] |
| Depth | `texture_depth_2d`, `texture_depth_2d_array`, `texture_depth_cube`, `texture_depth_cube_array` | — ✅[^wgsl] |
| Sampler | `sampler`, `sampler_comparison` | A sampler transforms coordinates, may change mip-level selection, filters sampled textures, and for depth textures applies the comparison function ✅[^wgsl] |

### Texture built-in functions (section 17.7)
| Purpose | Functions |
|---|---|
| Query size and counts | `textureDimensions`, `textureNumLayers`, `textureNumLevels`, `textureNumSamples` ✅[^wgsl] |
| Read one texel, no sampler | `textureLoad` (also takes `texture_external`) ✅[^wgsl] |
| Sample with implicit level of detail, fragment stage only | `textureSample`, `textureSampleBias`, `textureSampleCompare` ✅[^wgsl] |
| Sample with an explicit level or gradient | `textureSampleLevel`, `textureSampleGrad`, `textureSampleCompareLevel` ✅[^wgsl] |
| Gather four texels | `textureGather`, `textureGatherCompare` ✅[^wgsl] |
| Sample a video frame | `textureSampleBaseClampToEdge`: `texture_2d<f32>` or `texture_external`, base level only, coordinates clamped to half a texel inside the edge ✅[^wgsl] |
| Write | `textureStore` ✅[^wgsl] |

### Buffer view built-in functions (section 17.14)
| Item | Rule |
|---|---|
| Requirement | All need the `buffer_view` language feature ✅[^wgsl] |
| `bufferView`, `bufferArrayView` | Reinterpret the opaque data behind a pointer to a buffer as another host-shareable type; the result is used like any other pointer ✅[^wgsl] |
| `bufferLength` | Listed in the same section ✅[^wgsl] |

## Lookup notes
- **Check the language feature before using `bufferView`.** A WGSL language feature is reported by the browser in `navigator.gpu.wgslLanguageFeatures`; in the browser lab of 2026-12-16, Chrome and Edge reported 13 language features including `buffer_view`, and Firefox 3 without it, so a shader using these functions needs a check first ✅[^lab].
- **`discard` works from any function called by a fragment entry point.** A note says the effect is the same wherever in the fragment stage it runs ✅[^wgsl].

- **Firefox accepted `a && b || a`.** In one run per browser, Chrome and Edge rejected it ("mixing '&&' and '||' requires parenthesis") and accepted the parenthesized form; Firefox 162 compiled both ✅[^lab]. A shader tested only in Firefox can therefore fail in Chromium browsers; write the parentheses. A `switch` without `default` and a `continue` inside `continuing` were rejected in all three ✅[^lab].

## Takeaways
- Every `switch` needs exactly one `default`.
- Mix `&&` and `||`, or bitwise operators of different kinds, only with parentheses.
- Read video frames bound as `texture_external` with `textureSampleBaseClampToEdge` or `textureLoad`; the other sampling functions do not take that type.
- Use `textureSampleLevel` instead of `textureSample` outside the fragment stage. [rule-candidate]

## Verification status
- Verified: 34 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: every Catalog table, the `discard` note. The saved text is `research/webgpu/wgsl-2026-12-16/cache/95be865bb5de.txt`. [^wgsl]
- `research/webgpu/lab-browsers-2026-12-16/` — the short run `LAB_ONLY=wave2` (probes W1–W11), one run per browser on 2026-12-16: Chrome 159.0.8154.59, Edge 159.0.4402.55, Firefox 162.0.1, Windows 11 x64, Intel UHD Graphics. Observations of these versions on one machine. [^lab]

## Related
- `webgpu/wgsl/entry-points-and-built-ins.md` — built-in function categories and in which stage each may be called.
- `webgpu/wgsl/what-the-compiler-rejects.md` — uniformity, and the errors the compiler gives.
- `webgpu/wgsl/types-and-memory-layout.md` — the other types.
- `webgpu/resources-and-pipelines/bind-groups-and-pipelines.md` — the bind group layout entries these texture types must match.
