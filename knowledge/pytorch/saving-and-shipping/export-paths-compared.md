---
schema: knowledge-doc/v1
type: reference
topic: pytorch/saving-and-shipping
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15)", "ExecuTorch 1.5", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, onnx 1.23.2, onnxscript 0.7.2, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, torch.export, ExportedProgram, pt2, dynamic_shapes, Dim, ShapesSpec, torch.onnx, ONNXProgram, dynamo, opset, ExecuTorch, pte, AOTInductor, TorchScript, TorchServe, serving]
derived-from: [pytorch/saving-and-shipping/saving-and-shipping-deep-dive.md]
ranked-sources: true
---

# PyTorch export paths compared: `torch.export`, ONNX, ExecuTorch, TorchScript and TorchServe

## Summary
**TL;DR:** To run a model outside eager Python, capture it with `torch.export.export()`, which returns an `ExportedProgram` that `torch.export.save()` writes as a `.pt2` file ✅[^exp][^expapi]. ONNX export with `dynamo=True` (the default since 2.9) and ExecuTorch both start from that same capture ✅[^onnx][^et-export]. TorchScript is deprecated in favour of `torch.export`, and TorchServe is in Limited Maintenance with no planned security patches ✅[^ts][^serve].
**Use this when:** you pick a format to ship a model to another runtime, a phone or a server; you need a parameter default of `torch.export.export` or `torch.onnx.export`; you meet TorchScript or TorchServe in old code and want their status.
**Not this doc:** the steps of an export with expected output → `pytorch/saving-and-shipping/export-a-model.md`; checkpoints that stay in Python (`torch.save`, `torch.load`, `weights_only`) → `pytorch/saving-and-shipping/serialization-and-weights-only.md`; `torch.compile`, which shares the capture machinery but compiles just in time → `pytorch/devices-and-speed/torch-compile.md`.

## Scope
PyTorch 2.15 and ExecuTorch 1.5, as their documentation pages and tutorials describe them, plus one CPU lab run cited only under Lookup notes. Covered: the paths out of eager Python, the artifact each one produces and its stated status; the parameters of `torch.export.export`, `torch.export.save` and `torch.onnx.export`; the three levels of the export graph; the ExecuTorch lowering steps; the status of TorchScript and TorchServe and the serving options the project names. Not covered: quantization, the legacy ExecuTorch `to_edge` call, loading an AOTInductor package in C++, and any serving product's own configuration.

**Terms.** `torch.export` is a recording studio: the model is played once, and what comes out is a recording that plays back without the band (Python) in the room.

| Term | Plain meaning | Concrete artifact |
|---|---|---|
| Export | Capturing the model ahead of time (AOT) as a graph of only its tensor computation ✅[^exp] | `torch.export.export(model, (example_input,))` |
| `ExportedProgram` | The recording: a `torch.fx.Graph` of the tensor computation, a `state_dict` with the values of all lifted parameters and buffers, and metadata ✅[^expapi] | the object `export()` returns |
| IR (intermediate representation) | The fixed vocabulary the recording is written in, so that other tools can read it | a graph of ATen operators, the basic unit of computation in PyTorch ✅[^exp] |
| Static and dynamic shape | A static dimension is recorded as one fixed number; a dynamic one is recorded as a symbol with a range | `Dim("batch")` passed through `dynamic_shapes` ✅[^exp] |
| ONNX (Open Neural Network eXchange) | An open standard format for machine learning models, a common file type that many players accept ✅[^onnx] | `image_classifier_model.onnx` in the tutorial ✅[^tut-onnx] |
| Opset | The version of the ONNX operator set a file targets, like the edition of a dictionary | the `opset_version` parameter ✅[^onnx] |
| ExecuTorch | PyTorch's solution for efficient AI inference on edge devices, from mobile phones to embedded systems ✅[^et-home] | a `model.pte` file ✅[^et-export] |
| Backend, partitioner, delegate | A backend provides hardware acceleration for one hardware target; a partitioner picks the parts of the model that backend supports ✅[^et-export] | `XnnpackPartitioner()` passed to `to_edge_transform_and_lower` ✅[^et-start] |
| TorchScript | The capture mechanism behind `torch.jit.script()` and `torch.jit.trace()`, which the export page compares `torch.export` against ✅[^exp] | a `torch.jit.ScriptModule` ✅[^onnx] |

## Catalog

### Paths out of eager Python
| Path | Target | Artifact | Status the pages state |
|---|---|---|---|
| `torch.export.export()` + `torch.export.save()` | A full graph disjoint from any Python features or runtime, which can be saved, loaded and run in different environments and languages ✅[^exp] | `ExportedProgram`; on disk a zipfile whose structure the PT2 Archive Spec defines, named `.pt2` in the examples ✅[^exp] | `save` and `load` are under active development, and saved files may not be usable in newer versions of PyTorch ✅[^expapi] |
| `torch.onnx.export(..., dynamo=True)` | Any of the runtimes that support ONNX, including Microsoft's ONNX Runtime ✅[^onnx] | `torch.onnx.ONNXProgram`, saved with `onnx_program.save("….onnx")` ✅[^onnx][^tut-onnx] | The recommended and default way to export models to ONNX ✅[^onnx] |
| `torch.onnx.export(..., dynamo=False)` | The same runtimes | The file given as `f`; the call returns `None` ✅[^onnx] | The reference describes `dynamo` as exporting through an `ExportedProgram` instead of TorchScript ✅[^onnx]. The tutorial's note sets `torch.onnx.export(..., dynamo=True)`, the recommended exporter, against plain `torch.onnx.export`, which it calls the legacy approach that relies on the deprecated TorchScript and is no longer recommended; the note does not write `dynamo=False` ✅[^tut-onnx] |
| ExecuTorch: `to_edge_transform_and_lower(...).to_executorch()` | Android, iOS, laptops and desktops, and embedded platforms ✅[^et-home]; runtime APIs in Java, Objective-C and C++ ✅[^et-start] | A `.pte` file optimized for on-device execution with a particular backend; with program-data separation also a `.ptd` file holding only the weights and constants ✅[^et-export] | Documented as ExecuTorch 1.5; the project's May 2025 plan names it the umbrella API for non-server deployment ✅[^blog] |
| AOTInductor (ahead-of-time compilation of an exported program): `torch._inductor.aoti_compile_and_package(ep)` | Loaded in Python with `torch._inductor.aoti_load_package`; for C++ the tutorial points to a separate page ✅[^tut-export] | A PT2 archive ✅[^tut-export] | The tutorial's own comment: these APIs are subject to change ✅[^tut-export] |
| TorchScript: `torch.jit.script`, `torch.jit.trace` | — | `torch.jit.ScriptModule`, still accepted as input by `torch.onnx.export` ✅[^onnx] | "TorchScript is deprecated, please use torch.export instead" ✅[^ts] |
| TorchServe | Model serving | — | Limited Maintenance: no longer actively maintained, with no planned updates, bug fixes, new features or security patches ✅[^serve] |
| Server LLMs (large language models) | Serving | — | The May 2025 plan names vLLM and SGLang ✅[^blog] |
| Non-LLM serving | Serving | — | The plan says "we will deprecate TorchServe and promote the ecosystem solutions around us" and names no product ✅[^blog] |

### `torch.export.export` and its companions
Signature: `torch.export.export(mod, args, kwargs=None, *, dynamic_shapes=None, strict=False, preserve_module_call_signature=(), prefer_deferred_runtime_asserts_over_guards=False)` ✅[^expapi].

| Item | Default | Effect |
|---|---|---|
| `mod`, `args`, `kwargs` | `kwargs=None` | The module whose `forward` is traced, with example positional and optional keyword inputs ✅[^expapi] |
| `strict` | `False` | Disabled (the default): the program is traced through the Python runtime, which by itself does not validate some of the implicit assumptions baked into the graph but still validates most critical assumptions like shape safety. `strict=True`: traced through TorchDynamo (PyTorch's tracer that works at the level of Python bytecode), which ensures the soundness of the graph but has limited Python feature coverage, so you may experience more errors. The choice changes neither the IR nor the way the model is serialized ✅[^expapi] |
| `dynamic_shapes` | `None` | With none, all input shapes are assumed static and the program is specialized to them, so it won't work on inputs with different shapes even if they're valid in eager mode ✅[^exp]. Otherwise a dict from argument names, or a tuple in the original order, of per-tensor specifications ✅[^expapi] |
| Named `Dim("name", min=..., max=...)` | — | The stricter form: exceptions are raised when the inferred constraints do not match; two uses of the same name share one symbol, and relations such as `2 * dx` can be stated ✅[^expapi][^exp] |
| `Dim.AUTO`, `Dim.DYNAMIC`, `Dim.STATIC` | — | Dim hints give the lowest barrier to exportability: the user only says dynamic, static, or left for the compiler to decide (`Dim.AUTO`) ✅[^expapi]. `Dim.DYNAMIC` is like `Dim.AUTO` except that it raises an error when the dimension specializes to a constant ✅[^tut-export] |
| `ShapesSpec` (`torch.fx.experimental.dynamic_spec`) | — | Described as the recommended way to specify dynamic shapes for export going forward: its dynamic dims are never specialized, including no 0/1 specialization, whereas `Dim.DYNAMIC` / `Dim.AUTO` may silently specialize a dynamic dim ✅[^expapi] |
| Shape assumptions | — | Assumptions on static shapes are validated automatically; an assumption that cannot be validated raises a fatal error whose message includes suggested fixes ✅[^expapi] |
| `ep.module()` | — | Runs the exported program; `.module` gives a `torch.fx.GraphModule` for transformations ✅[^exp][^expapi] |
| `torch.export.save(ep, f, *, extra_files=None, opset_version=None, pickle_protocol=2)` | — | Saves an `ExportedProgram` to a file name or a file-like object ✅[^expapi] |
| `torch.export.load(f, *, extra_files=None, expected_opset_version=None)` | — | Loads a saved `ExportedProgram`; it uses pickle under the hood, so never load data from an untrusted source ✅[^expapi] |

### Levels of the export graph
| Level | How to obtain | Properties | Operators | Stated use |
|---|---|---|---|---|
| Training IR | `torch.export.export()` (the default) | May contain mutations | about 3000 | Training with autograd ✅[^exp] |
| Inference IR | `ep.run_decompositions(decomp_table={})` | Purely functional | about 2000 | Inference deployment ✅[^exp] |
| Core ATen IR | `ep.run_decompositions(decomp_table=None)` | Purely functional, highly decomposed | about 180 | Minimal backend support ✅[^exp] |

### `torch.onnx.export`
| Parameter | Default | Effect |
|---|---|---|
| `model` | — | A `torch.nn.Module`, a `torch.export.ExportedProgram`, a `torch.jit.ScriptModule` or a `torch.jit.ScriptFunction` ✅[^onnx] |
| `dynamo` | `True` since 2.9 | Whether to export through a `torch.export` `ExportedProgram` instead of TorchScript. With `True`, an `ExportedProgram` is used as-is; otherwise the exporter tries `torch.export.export()` with `strict=False`, then with `strict=True`. The `fallback` option was removed in 2.11 ✅[^onnx] |
| `f` | `None` | Output path, kept for backward compatibility; the page recommends leaving it unset and saving through the returned `ONNXProgram` ✅[^onnx] |
| `opset_version` | `None` | `None` uses the recommended version; you should set it according to the opset versions that the target runtime or compiler supports ✅[^onnx] |
| `external_data` | `True` | Saves the weights as an external data file, which is required for models whose weights exceed the ONNX file size limit (2GB) ✅[^onnx] |
| `dynamic_shapes` | `None` | Dynamic input shapes, in the form `torch.export.export()` takes; used when `dynamo=True` ✅[^onnx] |
| `dynamic_axes` | `None` | The counterpart used when `dynamo=False` ✅[^onnx] |
| `optimize` | `True` since 2.7 | Whether to optimize the exported model; only valid when `dynamo` is `True` ✅[^onnx] |
| `verify` | `False` | Whether to verify the exported model using ONNX Runtime; only valid when `dynamo` is `True` ✅[^onnx] |
| Return value | — | `torch.onnx.ONNXProgram` if `dynamo` is `True`, otherwise `None`. An `ONNXProgram` is callable with torch tensors and holds the ONNX model and the `exported_program` that produced it ✅[^onnx] |

### ExecuTorch export and lowering
| Step or fact | Detail |
|---|---|
| Typical steps | Select a backend to target; prepare the model with inputs and a shape specification; export with `torch.export.export`; optimize for the backend with `to_edge_transform_and_lower`; create the `.pte` file by calling `to_executorch` and serializing the output ✅[^et-export] |
| Install | The ExecuTorch Python libraries, typically `pip install executorch` ✅[^et-export]; the host requirements list Python 3.10 - 3.14 ✅[^et-start] |
| Mode | Models should always be exported in evaluation mode unless performing on-device training ✅[^et-export] |
| One file per backend | A `.pte` file is specialized for the specific hardware, so deploying to several backends, such as Core ML on iOS and Arm CPU on Android, commonly means a dedicated `.pte` for each ✅[^et-export] |
| Unsupported operators | Portions the delegate does not support run on the portable fallback implementation on CPU; this allows partial acceleration but may have negative performance implications ✅[^et-export] |
| Several partitioners | They can be given in order of priority, for example so that operators not supported on GPU run on CPU via XNNPACK ✅[^et-export] |
| Check before the device | The getting-started page loads `model.pte` in Python with `runtime.load_program`, runs it and compares with the eager model through `torch.allclose(..., rtol=1e-3, atol=1e-5)` ✅[^et-start] |

## Lookup notes
- **Is `torch.export` strict by default?** The 2.15 API reference governs: the signature has `strict=False`, and the parameter text says the Python-runtime trace is used "When disabled (default)" ✅[^expapi]. The export tutorial words it differently, "torch.export uses TorchDynamo by default", in a section that introduces non-strict mode as added in PyTorch 2.3 through a `strict=False` flag ✅[^tut-export]. Both pages are Rank 1; the API reference is taken because it documents the parameter itself, and the tutorial sentence describes what `strict=True` does. In the lab run, `torch.onnx.export(..., dynamo=True)` logged ``[torch.onnx] Obtain model graph for `Net([...]` with `torch.export.export(..., strict=False)`...`` ✅[^lab].
- **"PT2" names two things.** `torch.export.save` writes a zipfile following the PT2 Archive Spec ✅[^exp], and AOTInductor compiles an `ExportedProgram` "to a PT2 archive" ✅[^tut-export]. Read which call produced a `.pt2` before assuming what is inside.
- **A `.pt2` is not a safe-to-open format.** `torch.export.load()` uses pickle under the hood ✅[^expapi]; the trust rule for checkpoints in `pytorch/saving-and-shipping/serialization-and-weights-only.md` applies to it as well.
- **0/1 specialization.** For a dimension given as `Dim("batch")`, the export page says the symbol is assumed not to be 0 or 1 for technical reasons, which is not a bug and does not necessarily mean the program fails for those sizes ✅[^exp]. In a GitHub issue on a 2.12 nightly build, an example batch of 1 with `Dim("batch", min=1, max=32)` raised `Constraints violated (batch)! ... your code specialized it to be a constant (1)`; a contributor said example inputs with a dim above 1 should work, and the issue was closed with the advice to turn on `backed_size_oblivious` ✅[^gh-01].
- **Shape-dependent Python control flow in ONNX export (one open report).** A user report on a 2.16 nightly build, not confirmed by a maintainer in the saved page, says `torch.onnx.export(..., dynamo=True)` returned normally while baking in one branch of a shape-dependent `if`, or wrote a static dimension for a loop over the batch, where `torch.export.export` refused the same declaration ✅[^gh-onnx]. The documented route for such code is a control flow operator: the ONNX page's answer for loops is `torch.cond` ✅[^onnx].
- **Lab observations for ONNX (one run, CPU).** Exporting a `Linear(3, 2)` plus ReLU module with `dynamo=True` printed `torch.onnx.export(dynamo=True) returns: ONNXProgram`, then `onnx checker ok; opset: 20 | ops: ['Gemm', 'Relu']`, and `inspect.signature` printed `default of dynamo parameter: True` ✅[^lab]. The opset number is what this run wrote with `opset_version` left unset, not a documented constant.
- **Lab observation for TorchScript.** `torch.jit.script(Net())` still returned an object (`torch.jit.script works: RecursiveScriptModule`) and emitted the warning `` `torch.jit.script` is deprecated. Please switch to `torch.compile` or `torch.export`. `` ✅[^lab]. The cited pages state the deprecation; none of them gives a removal date.
- **An opening sentence with no matching section.** The serialization note opens by saying it describes "how to serialize Python modules so they can be loaded in C++", but its table of contents lists no section on loading in C++ ✅[^ser].
- **TorchServe risk.** Its notice adds that users should be aware that vulnerabilities may not be addressed ✅[^serve].
- **`dynamo=True` and model mode.** In the tutorial's export log, exporting a model in training mode produced a warning that recommends calling `model.eval()` before export ✅[^tut-onnx].

## Takeaways
- For new work, capture with `torch.export`; go on to ONNX for other runtimes, ExecuTorch for devices. [rule-candidate]
- Do not start new work on TorchScript or TorchServe: one is deprecated, the other has no planned security patches. [rule-candidate]
- Treat a `.pt2` like a checkpoint: load it only from a trusted source. [rule-candidate]
- `strict=False` is the documented default of `torch.export.export` in 2.15, whatever older tutorial text says.
- Saved `.pt2` files may not load in a newer PyTorch; the pages give no compatibility promise.
- Pick `opset_version` from what the target runtime supports; `None` takes the exporter's recommended version.
- One ExecuTorch `.pte` per hardware backend.

## Verification status
- Verified: 86 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p07_saving.txt` holds this run. [^lab]
- [torch.export — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/export.html) — PyTorch Foundation, 2026. Rank 1. Backs: what export produces, static default, named Dims, serialization as `.pt2`, IR levels, the 0/1 note. [^exp]
- [torch.export API Reference — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/export/api_reference.html) — PyTorch Foundation, 2026. Rank 1. Backs: the `export` signature, `strict`, `dynamic_shapes`, Dim hints, `ShapesSpec`, `ExportedProgram`, `save` and `load`. [^expapi]
- [torch.onnx — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/onnx.html) — PyTorch Foundation, 2026. Rank 1. Backs: the `torch.onnx.export` parameters, `ONNXProgram`, version changes, the loops answer. [^onnx]
- [CPU threading and TorchScript inference — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/cpu_threading_torchscript_inference.html) — PyTorch Foundation, 2026. Rank 1. Backs: the TorchScript deprecation warning. [^ts]
- [Serialization semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/serialization.html) — PyTorch Foundation, 2026. Rank 1. Backs: Lookup notes, the note's opening sentence and table of contents. [^ser]
- [torch.export Tutorial — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/intermediate/torch_export_tutorial.html) — PyTorch Foundation, 2026. Rank 1. Backs: `Dim.DYNAMIC`, AOTInductor, the "TorchDynamo by default" wording. [^tut-export]
- [Export a PyTorch model to ONNX — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/beginner/onnx/export_simple_model_to_onnx_tutorial.html) — PyTorch Foundation, 2025. Rank 1. Backs: the legacy exporter note, saving an `ONNXProgram`, the training-mode warning. [^tut-onnx]
- [Welcome to the ExecuTorch Documentation — ExecuTorch 1.5 documentation](https://docs.pytorch.org/executorch/stable/index.html) — PyTorch Foundation, 2026. Rank 1. Backs: what ExecuTorch is and its platforms. [^et-home]
- [Model Export and Lowering — ExecuTorch 1.5 documentation](https://docs.pytorch.org/executorch/stable/using-executorch-export.html) — PyTorch Foundation, 2026. Rank 1. Backs: `.pte` and `.ptd`, the lowering steps, backends, fallback, evaluation mode. [^et-export]
- [Getting Started with ExecuTorch — ExecuTorch 1.5 documentation](https://docs.pytorch.org/executorch/stable/getting-started.html) — PyTorch Foundation, 2026. Rank 1. Backs: Python versions, runtime APIs, the Python check of a `.pte`. [^et-start]
- [TorchServe — PyTorch/Serve master documentation](https://docs.pytorch.org/serve/) — PyTorch Foundation, living. Rank 1. Backs: the Limited Maintenance notice. [^serve]
- [PyTorch: The Open Language of AI](https://pytorch.org/blog/pytorch-the-open-language-of-ai/) — PyTorch Foundation (Joe Spisak, Luca Antiga), 2025. Rank 4. Backs: the serving options the project names. [^blog]
- [Exporting a module with dynamic shape an example input the shape shape as the min boundry causes a failure (#176349)](https://github.com/pytorch/pytorch/issues/176349) — GitHub issue, pytorch/pytorch, 2026. Rank 6. Backs: Lookup notes, 0/1 specialization. [^gh-01]
- [[ONNX] Python control flow on a shape is resolved at trace time (#208445)](https://github.com/pytorch/pytorch/issues/208445) — GitHub issue, pytorch/pytorch, 2026. Rank 6. Backs: Lookup notes, one open report. [^gh-onnx]

## Related
- `pytorch/saving-and-shipping/export-a-model.md` — the export steps with expected output and a troubleshooting table.
- `pytorch/saving-and-shipping/serialization-and-weights-only.md` — checkpoints that stay in Python and the trust rule for pickled files.
- `pytorch/saving-and-shipping/saving-and-shipping-deep-dive.md` — the full investigation this doc was distilled from.
- `pytorch/devices-and-speed/torch-compile.md` — the just-in-time sibling of `torch.export`.
- `machine-learning/ml-systems/model-compression-and-quantization.md`, `machine-learning/ml-systems/pruning-and-knowledge-distillation.md` — shrinking a model before shipping it.
