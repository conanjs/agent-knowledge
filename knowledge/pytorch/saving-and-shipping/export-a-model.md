---
schema: knowledge-doc/v1
type: how-to
topic: pytorch/saving-and-shipping
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, onnx 1.23.2, onnxscript 0.7.2, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, torch.export, ExportedProgram, pt2, dynamic_shapes, Dim, torch.cond, torch.onnx, ONNXProgram, onnx-checker, GuardOnDataDependentSymNode, troubleshooting]
derived-from: [pytorch/saving-and-shipping/saving-and-shipping-deep-dive.md]
ranked-sources: true
---

# Exporting a PyTorch model with `torch.export` and to ONNX

## Summary
**TL;DR:** `torch.export.export(model, (example,))` returns an `ExportedProgram` that is specialized to the example's shapes unless you declare dynamic dimensions with `torch.export.Dim` through `dynamic_shapes` ✅[^exp]. Save it with `torch.export.save` and read it back with `torch.export.load` ✅[^exp]. For ONNX, call `torch.onnx.export(..., dynamo=True)`, save the returned `ONNXProgram` and check the file with `onnx.checker.check_model` ✅[^tut-onnx].
**Use this when:** you export a module for the first time; an exported program rejects a batch size other than the example's; export fails with `GuardOnDataDependentSymNode` or `Constraints violated`; you need an `.onnx` file and a way to tell that it is well formed.
**Not this doc:** which path fits which target, and every parameter default → `pytorch/saving-and-shipping/export-paths-compared.md`; checkpoints that stay in Python → `pytorch/saving-and-shipping/serialization-and-weights-only.md`; lowering to an ExecuTorch `.pte` file → the ExecuTorch rows of `pytorch/saving-and-shipping/export-paths-compared.md`.

## Goal & prerequisites
**End state:** three files made from one module: `net.pt2` with a static batch, `net_dyn.pt2` with a dynamic batch, and `net.onnx`; the reloaded `.pt2` gives the same output as the program you saved, and the ONNX checker accepts the `.onnx` file.

**You need:**
- PyTorch 2.15. `torch.export.export()` takes a `torch.nn.Module` and sample inputs and captures the computation graph into an `ExportedProgram` ✅[^exp].
- For the ONNX steps, the `onnx` and `onnxscript` packages: the exporter uses them to translate PyTorch operators into ONNX operators, and the tutorial installs them with `pip install --upgrade onnx onnxscript` ✅[^tut-onnx].
- A module whose `forward` has no Python `if` on tensor values. Where `torch.compile` would fall back to Python, `torch.export` requires users to provide more information or rewrite their code ✅[^exp].

**Words used below.** Exporting is making a recording of the model: it is played once with an example input, and the recording can be replayed without the original Python code.

| Term | Plain meaning | In code |
|---|---|---|
| Example input | The one input the model is played with while it is recorded | `(torch.ones(1, 3),)`, always a tuple |
| Static shape | A dimension recorded as the example's exact number | batch `1` in step 2 |
| Dynamic shape | A dimension recorded as a symbol that may take a range of values ✅[^exp] | `Dim("batch")` in step 4 |
| Guard | A check stored in the recording that an input still fits what was recorded | `Guard failed: x.size()[0] == 1` |
| ONNX (Open Neural Network eXchange) | An open standard format for machine learning models ✅[^onnx] | `net.onnx` |

The expected results under Verify come from one CPU lab run of this sequence (versions in the front matter and under References).

## Steps
1. **Put the model in evaluation mode and build an example input tuple.** The ONNX tutorial's own export log warns when a model is exported in training mode and recommends calling `model.eval()` before export ✅[^tut-onnx].
2. **Export with static shapes.** Call `torch.export.export(model, (x,))`. By default all input shapes are assumed static, and the exported program is specialized to those dimensions ✅[^exp]. `strict` is left at its documented default, `False` ✅[^expapi].
3. **Run the exported program once.** `ep.module()` gives a callable; the export page runs its example the same way ✅[^exp].
4. **Export again with a dynamic batch.** Create `batch = torch.export.Dim("batch")` and pass `dynamic_shapes={"x": {0: batch}}`; such dimensions must be created with the `Dim()` API and passed through the `dynamic_shapes` argument ✅[^exp]. The dict is keyed by the argument name of `forward` and, per tensor, by the index of the dynamic dimension ✅[^expapi].
5. **Save each program.** `torch.export.save(ep, "net.pt2")` writes a zipfile whose structure is defined in the PT2 Archive Spec ✅[^exp].
6. **Reload and run.** `torch.export.load("net.pt2")` returns the `ExportedProgram` ✅[^exp]. It uses pickle under the hood, so load only files from a source you trust ✅[^expapi].
7. **Export to ONNX.** `onnx_program = torch.onnx.export(model, (x,), dynamo=True)` returns a `torch.onnx.ONNXProgram` ✅[^onnx]. `dynamo=True` is the default since 2.9; writing it out keeps the call unambiguous ✅[^onnx].
8. **Save the ONNX file.** `onnx_program.save("net.onnx")` ✅[^tut-onnx].
9. **Check the file.** Load it with `onnx.load` and pass it to `onnx.checker.check_model`, which checks that the model is well formed ✅[^tut-onnx].

The steps as one script. `Net` is the lab's module, one `Linear(3, 2)` followed by a ReLU; the calls follow the lab script `p07_saving.py`, with shorter file paths. Two differences: the lab built a fresh `Net().eval()` for each export, and it did not save the dynamic program, so `net_dyn.pt2` was not written in the lab.

```python
import torch, onnx
from torch import nn

class Net(nn.Module):
    def __init__(self):
        super().__init__(); self.lin = nn.Linear(3, 2)
    def forward(self, x):
        return self.lin(x).relu()

model = Net().eval()                                         # step 1
x = torch.ones(1, 3)

ep = torch.export.export(model, (x,))                        # step 2: static batch of 1
print(type(ep).__name__, ep.module()(x).shape)               # step 3

batch = torch.export.Dim("batch")                            # step 4: dynamic batch
ep_dyn = torch.export.export(model, (torch.ones(2, 3),),
                             dynamic_shapes={"x": {0: batch}})

torch.export.save(ep, "net.pt2")                             # step 5
torch.export.save(ep_dyn, "net_dyn.pt2")
reloaded = torch.export.load("net.pt2")                      # step 6

onnx_program = torch.onnx.export(model, (x,), dynamo=True)   # step 7
onnx_program.save("net.onnx")                                # step 8
onnx.checker.check_model(onnx.load("net.onnx"))              # step 9
```

**Variant A: a dynamic batch in the ONNX file.** Pass the same `dynamic_shapes` to `torch.onnx.export`; the parameter takes what `torch.export.export()` takes and is the one used when `dynamo` is `True`, while `dynamic_axes` belongs to `dynamo=False` ✅[^onnx]. You can also hand `torch.onnx.export` an `ExportedProgram` such as `ep_dyn`: with `dynamo=True` it is used as-is ✅[^onnx]. Neither form was run in the lab.

**Variant B: compare against ONNX Runtime.** The tutorial installs `onnxruntime`, opens the file with `onnxruntime.InferenceSession("…", providers=["CPUExecutionProvider"])`, feeds NumPy inputs keyed by input name, and compares the result with the PyTorch output through `torch.testing.assert_close` ✅[^tut-onnx]. Not run in the lab.

## Verify
| Check | Command | Expected result |
|---|---|---|
| Export returned a program | `print(type(ep).__name__)` | `ExportedProgram`; the tutorial prints `<class 'torch.export.exported_program.ExportedProgram'>` for its module ✅[^tut-export]. The lab run printed `ExportedProgram: ExportedProgram` ✅[^lab] |
| The graph holds the model's operations | `print(ep)`, or list `ep.graph.nodes` | The parameters appear as inputs: they are lifted as inputs to the graph, and the graph contains only `torch.ops.aten` operators and custom operators ✅[^exp]. For `Net`, the lab run listed the nodes `['p_lin_weight', 'p_lin_bias', 'x', 'linear.default', 'relu.default', 'output']` ✅[^lab] |
| The saved file reloads to the same program | `torch.equal(reloaded.module()(x), ep.module()(x))` | `True`. The lab run printed `round trip output equal: True` ✅[^lab]; `save` and `load` are the documented pair for an `ExportedProgram` ✅[^exp] |
| The static program is tied to its batch size | `ep.module()(torch.ones(5, 3))` | An error: at runtime the program won't work on inputs with different shapes ✅[^exp]. The lab run printed `static batch, other batch size: AssertionError \| Guard failed: x.size()[0] == 1` ✅[^lab] |
| The dynamic program accepts another batch size | `ep_dyn.module()(torch.ones(5, 3)).shape` | Five rows of two values. The lab run printed `dynamic batch accepts 5 rows: (5, 2)` ✅[^lab]; the export page's dynamic example likewise succeeds on a batch other than the example's ✅[^exp] |
| ONNX export went through all stages | Read the log of step 7 | Four lines ending in a check mark: obtain the model graph with `torch.export.export(..., strict=False)`, run decompositions, translate the graph into ONNX, optimize the ONNX graph ✅[^tut-onnx]. The lab run printed the same four stages and `torch.onnx.export(dynamo=True) returns: ONNXProgram` ✅[^lab] |
| The `.onnx` file is well formed | `onnx.checker.check_model(onnx.load("net.onnx"))` | No exception ✅[^tut-onnx]. The lab run then printed `onnx checker ok; opset: 20 \| ops: ['Gemm', 'Relu']`, the opset version (the version of the ONNX operator set the file targets) and the operator types of the nodes in that file ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `GuardOnDataDependentSymNode: Could not guard on data-dependent expression Eq(u0, 1)` | `forward` branches on a tensor's values, for example `if x.sum() > 0:`; the tutorial shows this error for exactly that code ✅[^tut-export]. In the lab run a module with that branch printed `data-dependent branch: GuardOnDataDependentSymNode \| Could not guard on data-dependent expression Eq(u0, 1) …` ✅[^lab] | Express the branch with a control flow operator: `torch.cond(x.sum() > 0, true_fn, false_fn, [x])`, with the two branches as functions ✅[^tut-export] |
| `AssertionError: Guard failed: x.size()[0] == 1` when calling the exported program | The program was exported with static shapes and is called with another size; the tutorial shows `AssertionError: Guard failed: y.size()[0] == 8` for such a call ✅[^tut-export]. The lab run printed the message in this row (see Verify) ✅[^lab] | Export with `dynamic_shapes` (step 4) ✅[^exp] |
| `Constraints violated (batch)! ... You marked batch as dynamic but your code specialized it to be a constant (1)` | In one GitHub issue on a 2.12 nightly build, the example input had a batch of 1 together with `Dim("batch", min=1, max=32)`; a contributor called it 0/1 specialization ✅[^gh-01]. The export page says the symbol of a named `Dim` is assumed not to be 0 or 1 ✅[^exp] | In that issue: use example inputs with a dim above 1, or turn on `backed_size_oblivious` ✅[^gh-01]. The lab's dynamic export used an example batch of 2 and raised nothing ✅[^lab] |
| The same message with a constant other than 1 | A dimension marked `Dim.DYNAMIC` was specialized to a constant by the model's code ✅[^tut-export] | The message itself says to replace it with `Dim.STATIC` or `Dim.AUTO` ✅[^tut-export] |
| A `ConstraintViolationError` after giving `min`, `max` or a relation between Dims | While tracing, guards were emitted that conflict with the relations or the static/dynamic specification given ✅[^exp] | Change the `dynamic_shapes` specification; the error message includes suggested fixes that can be copied into the code ✅[^expapi] |
| Export fails on a Python feature only with `strict=True` | Strict mode traces through TorchDynamo, which has limited Python feature coverage, so you may experience more errors ✅[^expapi] | Use the default `strict=False`, which traces through the Python runtime ✅[^expapi] |
| The exported ONNX model's input size is fixed | The tracer records the shapes of the example inputs ✅[^onnx] | Set `dynamic_shapes` when calling `torch.onnx.export()` (Variant A) ✅[^onnx] |
| `dynamic_axes` seems to have no effect | It is the parameter for `dynamo=False`; `dynamic_shapes` is the one for `dynamo=True` ✅[^onnx] | Pass `dynamic_shapes` |
| An ONNX file that runs only one branch, or only the traced batch size, although the export call succeeded | One open user report on a 2.16 nightly build, not confirmed by a maintainer in the saved page: a shape-dependent Python `if` was baked in as one branch, and a Python loop over the batch wrote a static dimension ✅[^gh-onnx] | In that report, writing the branch with `torch.cond` exported an ONNX `If` node ✅[^gh-onnx]; the ONNX page's answer for loops is also `torch.cond` ✅[^onnx] |
| A warning that the model is exported in training mode | The model was not switched to evaluation mode before `torch.onnx.export` ✅[^tut-onnx] | Call `model.eval()` first (step 1) ✅[^tut-onnx] |
| `UnicodeEncodeError` from `torch.onnx.export` on Windows when output is redirected to a file | In the lab, on a console code page of cp1252, the export raised this when it printed a check mark; the lab notes call it an output-encoding problem of the probe, not of the export ✅[^lab] | The lab run set the environment variable `PYTHONUTF8=1` and then completed ✅[^lab] |
| Warnings such as `torchvision is not installed. Skipping torchvision::nms` during ONNX export | The lab run printed four such lines for torchvision operators, and the export still completed with all four stages ✅[^lab] | None needed for a model that does not use those operators, as in the lab's `Net` |
| A `.pt2` saved earlier no longer loads after a PyTorch upgrade | `save` and `load` are under active development, and saved files may not be usable in newer versions of PyTorch ✅[^expapi] | The cited pages state no migration path |
| A model above 2GB of weights | That is the ONNX file size limit ✅[^onnx] | Keep `external_data=True` (the default), which saves the weights as an external data file ✅[^onnx] |

## Takeaways
- Export in evaluation mode. [rule-candidate]
- Declare every dimension that must vary with `dynamic_shapes`; a default export accepts only the example's shapes. [rule-candidate]
- Replace a Python `if` on tensor values with `torch.cond` before exporting.
- After an ONNX export, run `onnx.checker.check_model` on the saved file; for numbers, compare against ONNX Runtime. [rule-candidate]
- A saved `.pt2` may not be usable in a newer PyTorch; the pages give no compatibility promise.
- Load a `.pt2` only from a trusted source, since `torch.export.load` uses pickle.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p07_saving.txt` holds this run. [^lab]
- [torch.export — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/export.html) — PyTorch Foundation, 2026. Rank 1. Backs: static default, `Dim` and `dynamic_shapes`, `save` and `load`, lifted parameters, constraint violations. [^exp]
- [torch.export API Reference — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/export/api_reference.html) — PyTorch Foundation, 2026. Rank 1. Backs: `strict`, the `dynamic_shapes` forms, suggested fixes, the `save` and `load` warnings. [^expapi]
- [torch.onnx — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/onnx.html) — PyTorch Foundation, 2026. Rank 1. Backs: `dynamo`, `dynamic_shapes` and `dynamic_axes`, `external_data`, the fixed-input-size and loops answers. [^onnx]
- [torch.export Tutorial — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/intermediate/torch_export_tutorial.html) — PyTorch Foundation, 2026. Rank 1. Backs: the data-dependent error and `torch.cond`, the guard failure, `Dim.DYNAMIC` specialization. [^tut-export]
- [Export a PyTorch model to ONNX — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/beginner/onnx/export_simple_model_to_onnx_tutorial.html) — PyTorch Foundation, 2025. Rank 1. Backs: dependencies, the export log, saving and checking the file, the ONNX Runtime comparison. [^tut-onnx]
- [Exporting a module with dynamic shape an example input the shape shape as the min boundry causes a failure (#176349)](https://github.com/pytorch/pytorch/issues/176349) — GitHub issue, pytorch/pytorch, 2026. Rank 6. Backs: Troubleshooting, 0/1 specialization. [^gh-01]
- [[ONNX] Python control flow on a shape is resolved at trace time (#208445)](https://github.com/pytorch/pytorch/issues/208445) — GitHub issue, pytorch/pytorch, 2026. Rank 6. Backs: Troubleshooting, one open report. [^gh-onnx]

## Related
- `pytorch/saving-and-shipping/export-paths-compared.md` — every path, artifact, status and parameter default.
- `pytorch/saving-and-shipping/serialization-and-weights-only.md` — the trust rule for pickled files, which a `.pt2` also falls under.
- `pytorch/saving-and-shipping/saving-and-shipping-deep-dive.md` — the full investigation this doc was distilled from.
- `pytorch/devices-and-speed/torch-compile.md` — graph breaks, which `torch.compile` tolerates and `torch.export` does not.
- `pytorch/nn-and-training/modules-parameters-and-buffers.md` — train and eval modes.
