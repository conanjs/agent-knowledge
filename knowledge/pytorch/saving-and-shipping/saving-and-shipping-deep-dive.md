---
schema: deep-dive/v1
topic: pytorch/saving-and-shipping
status: verified
applies-to: ["PyTorch 2.15", "ExecuTorch 1.5"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: pytorch/saving-and-shipping/serialization-and-weights-only.md, on: 2026-12-16 }
  - { path: pytorch/saving-and-shipping/export-paths-compared.md, on: 2026-12-16 }
  - { path: pytorch/saving-and-shipping/export-a-model.md, on: 2026-12-16 }
tags: [pytorch, torch.save, torch.load, weights_only, safe_globals, state_dict, checkpoint, map_location, mmap, torch.export, ExportedProgram, pt2, AOTInductor, torch.onnx, ONNXProgram, onnxruntime, ExecuTorch, pte, TorchScript, TorchServe, serving]
ranked-sources: true
---

# Saving and shipping PyTorch models: safe checkpoints, `torch.export`, ONNX, ExecuTorch, and the status of TorchScript and TorchServe

## Summary
**TL;DR:** Save a model's `state_dict` rather than the module itself, and load it with `torch.load`, which starting in version 2.6 uses the restricted `weights_only=True` unpickler if the `pickle_module` argument is not passed; that unpickler narrows the surface of remote code execution attacks but does not guard against denial of service attacks ✅[^ser]. To run a model outside eager Python, capture it with `torch.export.export()` into an `ExportedProgram` (saved as a `.pt2` file) and take it on to ONNX, to an ExecuTorch `.pte` file for edge devices, or to an AOTInductor PT2 archive ✅[^exp][^onnx][^et-export][^tut-export]. TorchScript is deprecated in favour of `torch.export`, and TorchServe is in Limited Maintenance with no planned security patches ✅[^ts][^serve].
**Use this when:** you save or load a checkpoint; `torch.load` fails with `Weights only load failed`; you must decide whether a checkpoint is safe to load; you pick a format to ship a model to C++, a phone, ONNX Runtime or a server; you meet TorchScript or TorchServe in old code and want to know their status.
**Depth:** PyTorch 2.15 documentation (the saved `docs/stable/export.html` redirects to the 2.15 page) ✅[^stable], its tutorials, and ExecuTorch 1.5: the `torch.save` file format and storage sharing; `torch.load` (`map_location`, `mmap`, `weights_only`, `pickle_module`), the weights-only allowlist and its environment variables; `torch.export` (strict and non-strict, dynamic shapes, IR levels, `.pt2`); `torch.onnx.export` with `dynamo=True`; ExecuTorch export and lowering; AOTInductor packaging; the status of TorchScript and TorchServe and the serving options the project names; the pitfalls, each with its harm. The training loop and the `load_state_dict(strict=...)` contract are linked under Related, not repeated.

## 1. Mental model

**The problem.** A trained model lives in a Python process as objects: a module tree whose numbers are its parameters and buffers. Two different jobs need those objects outside the process. One is to restore them later in Python, to resume training or run inference. The other is to run the model where there is no eager Python: a C++ program, a phone, another runtime.

**The thesis.** For the first job, PyTorch writes a checkpoint with `torch.save` and reads it with `torch.load`, which use Python's pickle by default; because re-running `torch.load` with `weights_only=False` can result in arbitrary code execution, the default loader is restricted ✅[^ser]. For the second job, `torch.export.export()` takes a `torch.nn.Module` and produces a traced graph representing only the Tensor computation, ahead of time, and since that graph is disjoint from any Python features or runtime it can be saved, loaded, and run in different environments and languages ✅[^exp]. ONNX export (with `dynamo=True`) and ExecuTorch both start from that graph ✅[^onnx][^et-export].

**An analogy.** A `state_dict` checkpoint is a filled-in form: only the values, keyed by field name, and you need the blank form (your model class) to read it. Pickling the whole module is mailing the form with a sticky note saying "the blank form is in folder X on my desk": it breaks when the folder moves. An `ExportedProgram` is a recorded recipe: the steps and the ingredients were written down once, so the cook does not need the original chef (Python) in the kitchen.

**Scope.** PyTorch 2.15 and ExecuTorch 1.5 as their saved pages describe them. Distributed checkpointing, quantization and `torch.compile` are out of scope (see Related).

## 2. Concept architecture

**Checkpoint side (stays in Python):**
- **`state_dict`**: a module's state dict contains all of its parameters and persistent buffers, and PyTorch files are by convention written with a `.pt` or `.pth` extension ✅[^ser].
- **General checkpoint**: a dictionary holding the model's `state_dict`, the optimizer's `state_dict` and items such as the epoch and the last loss, often 2~3 times larger than the model alone and by convention saved with a `.tar` extension ✅[^tut-save].
- **The weights-only Unpickler and its allowlist**: the restricted unpickler `torch.load` uses, extended through `torch.serialization.add_safe_globals()` or the `torch.serialization.safe_globals` context manager (§3.2).

**Export side (leaves Python):**
- **`ExportedProgram`**: the package `export()` returns, containing a `torch.fx.Graph` that represents the Tensor computation, a `state_dict` with the tensor values of all lifted parameters and buffers, and various metadata ✅[^expapi].
- **IR levels**: export produces a Training IR by default (may contain mutations, about 3000 operators); `ep.run_decompositions(decomp_table={})` gives an Inference IR (purely functional, about 2000) and `ep.run_decompositions(decomp_table=None)` a Core ATen IR (purely functional, highly decomposed, about 180) ✅[^exp].
- **`.pt2` file**: what `torch.export.save()` writes, a zipfile whose structure is defined in the PT2 Archive Spec ✅[^exp].
- **`ONNXProgram`**: what `torch.onnx.export` returns when `dynamo` is `True`, an ONNX program callable with torch tensors that holds the ONNX model as an ONNX IR model object and the `exported_program` that produced it ✅[^onnx].
- **ExecuTorch**: PyTorch's solution for efficient AI inference on edge devices, from mobile phones to embedded systems, whose export yields a `.pte` file optimized for on-device execution with a particular backend, plus a `.ptd` file with only the weights and constants when program-data separation is used ✅[^et-home][^et-export].
- **Legacy**: TorchScript (`torch.jit.script`, `torch.jit.trace`) and TorchServe; §6.11 and §6.13 give their status.

**Which path for which target:**

| Target | Path the saved pages name |
|---|---|
| Restore in Python (inference or resume training) | `torch.save(model.state_dict(), PATH)` and `model.load_state_dict(torch.load(PATH, weights_only=True))`, the recommended method ✅[^tut-save] |
| Other runtimes | ONNX: the exported model can be consumed by any of the runtimes that support ONNX, including Microsoft's ONNX Runtime ✅[^onnx] |
| Mobile, desktop and embedded | ExecuTorch, which deploys on Android, iOS, laptops and desktops and embedded platforms, with runtime APIs in Java, Objective-C and C++ ✅[^et-home][^et-start] |
| C++ without Python | AOTInductor: the tutorial compiles an `ExportedProgram` to a PT2 archive with `torch._inductor.aoti_compile_and_package`, loads it in Python with `aoti_load_package`, points to a separate page for C++, and notes that these APIs are subject to change ✅[^tut-export] |
| Serving | the PyTorch blog of May 2025 names vLLM and SGLang for server LLMs, ExecuTorch as the umbrella API for non-server deployment, and for non-LLM serving says "we will deprecate TorchServe and promote the ecosystem solutions around us" ✅[^blog] |

## 3. How it works

### 3.1 What `torch.save` writes
Since PyTorch 1.6.0, `torch.save` writes an uncompressed ZIP64 archive (unless `_use_new_zipfile_serialization=False`) holding `data.pkl` (the pickled object without its storages), `byteorder` (added in 2.1.0), `data/` (each storage a separate file; for tensors on devices such as XLA, serialized as pickled numpy arrays, `data/` might not exist) and `version`; every file's offset is 64-byte aligned, and because storages and tensor metadata are saved separately, view relationships survive a reload, an implementation detail the note says may change ✅[^ser].

### 3.2 What `torch.load` does
1. Storages are first deserialized on the CPU and then moved to the device they were saved from, and an exception is raised if that fails, unless `map_location` remaps them: a callable called once per storage with `(storage, location)` (built-in tags `'cpu'` and `'cuda:device_id'`), a `torch.device` or device string that puts all tensors there, or a dict that remaps location tags ✅[^load].
2. With `mmap` set, the file is mapped instead of copying the storages from disk to CPU memory, and storages are loaded lazily when their data is accessed ✅[^load].
3. With `weights_only=True`, the unpickler may only execute functions and build classes required for `state_dicts` of plain tensors and some other primitive types, and unlike pickle's default Unpickler it is not allowed to dynamically import anything ✅[^ser].
4. A function or class that is not allowlisted raises `_pickle.UnpicklingError: Weights only load failed` (full text in §4.2); a global added with `add_safe_globals` is marked safe, so functions in the list can be called during unpickling and classes can be instantiated and have state set ✅[^ser].

Why the restriction matters, shown with the standard library alone: a pickle can name a callable and `pickle.loads` calls it, and an `Unpickler` whose `find_class` refuses every global stops that payload; the two probes in §4.7 showed both on Python 3.12.13 (image `linlab:1`, kernel 6.18.58.1-microsoft-standard-WSL2) ✅[^probe-01][^probe-02].

### 3.3 What `torch.export.export` does
1. Tracing records assumptions on the shapes (not values) of the inputs, and the `ExportedProgram` is valid only when they hold: static shapes are validated automatically, dynamic ones need `Dim()` specifications through `dynamic_shapes`, and an assumption that cannot be validated raises a fatal error with suggested fixes. With `strict=False` (the default) the program is traced through the Python runtime, which still validates the most critical assumptions such as shape safety; `strict=True` traces through TorchDynamo, which ensures soundness but has limited Python feature coverage, and the choice does not change the IR or the serialization ✅[^expapi].
2. By default the program is traced assuming all input shapes are static and is specialized to them, so it won't work on inputs with different shapes even if they're valid in eager mode; `ExportedProgram.run_decompositions()` then functionalizes the graph and optionally decomposes ATen operators, giving a purely functional graph for inference ✅[^exp].

### 3.4 ONNX and ExecuTorch, built on export
- With `dynamo=True`, `torch.onnx.export` uses an `ExportedProgram` as-is if given one, else tries `torch.export.export()` with `strict=False`, then with `strict=True` ✅[^onnx]. The tutorial's log shows the stages: obtain the model graph with `torch.export.export(..., strict=False)`, run decompositions, translate the graph into ONNX, optimize the ONNX graph ✅[^tut-onnx].
- ExecuTorch's export and lowering typically involves: select a backend; prepare the model with inputs and shape specification; export with `torch.export.export`; optimize for the backend with `to_edge_transform_and_lower`; create the `.pte` file by calling `to_executorch` and serializing the output. Portions the delegate does not support run on the portable fallback implementation on CPU, which allows partial acceleration but may have negative performance implications ✅[^et-export].

## 4. Worked examples

### 4.1 A small view saves its whole storage
```python
>>> large = torch.arange(1, 1000)
>>> small = large[0:5]
>>> torch.save(small, 'small.pt')
>>> torch.load('small.pt').storage().size()   # the note shows 999
>>> torch.save(small.clone(), 'small.pt')
>>> torch.load('small.pt').storage().size()   # the note shows 5
```
Saving `small` wrote the 999 values of the storage it shares with `large`; saving a clone wrote 5, but cloned tensors have none of the view relationships the originals had ✅[^ser].

### 4.2 The allowlist error, word for word
```text
_pickle.UnpicklingError: Weights only load failed. This file can still be loaded,
to do so you have two options, do those steps only if you trust the source of the checkpoint.
1. Re-running `torch.load` with `weights_only` set to `False` will likely succeed,
but it can result in arbitrary code execution. Do it only if you got the file from a trusted source.
2. Alternatively, to load with `weights_only=True` please check the recommended
steps in the following error message.
WeightsUnpickler error: Unsupported global: GLOBAL {__module__}.{__name__} was not an allowed global by
default. Please use `torch.serialization.add_safe_globals([{__name__}])` or the
`torch.serialization.safe_globals([{__name__}])` context manager to allowlist this global
if you trust this class/function.
```
This is the error template the serialization note prints ✅[^ser].

### 4.3 A general checkpoint, saved and resumed
```python
torch.save({'epoch': epoch, 'model_state_dict': model.state_dict(),
            'optimizer_state_dict': optimizer.state_dict(), 'loss': loss}, PATH)

model = TheModelClass(*args, **kwargs)
optimizer = TheOptimizerClass(*args, **kwargs)
checkpoint = torch.load(PATH, weights_only=True)
model.load_state_dict(checkpoint['model_state_dict'])
optimizer.load_state_dict(checkpoint['optimizer_state_dict'])
model.eval()   # or model.train() to resume training
```
The tutorial builds the model and optimizer first, then loads the dictionary and restores each part ✅[^tut-save].

### 4.4 Exporting a module and reading the printout
The export tutorial exports `MyModule` (a `Linear(100, 10)` applied to `x + y`, then an in-place ReLU) with two `(8, 100)` inputs: `type(exported_mod)` prints `<class 'torch.export.exported_program.ExportedProgram'>`, the printed program shows `torch.ops.aten.add.Tensor`, `torch.ops.aten.linear.default` and `torch.ops.aten.relu_.default` with a graph signature listing `p_lin_weight: PARAMETER target='lin.weight'`, `x: USER_INPUT`, `relu_: USER_OUTPUT` and `Range constraints: {}`, and a different model exported with static shapes and called with a new size fails with `AssertionError: Guard failed: y.size()[0] == 8` ✅[^tut-export].

### 4.5 ONNX: export, check, run in ONNX Runtime
The tutorial installs `onnx` and `onnxscript`, exports with `onnx_program = torch.onnx.export(torch_model, (torch.randn(1, 1, 32, 32),), dynamo=True)`, saves with `onnx_program.save("image_classifier_model.onnx")`, checks the file with `onnx.checker.check_model`, runs it with `onnxruntime.InferenceSession(..., providers=["CPUExecutionProvider"])` on NumPy inputs keyed by input name, and prints `PyTorch and ONNX Runtime output matched!` with ten logits ✅[^tut-onnx].

### 4.6 ExecuTorch: MobileNet V2 to `model.pte`
```python
model = models.mobilenetv2.mobilenet_v2(weights=MobileNet_V2_Weights.DEFAULT).eval()
sample_inputs = (torch.randn(1, 3, 224, 224), )
et_program = to_edge_transform_and_lower(
    torch.export.export(model, sample_inputs),
    partitioner=[XnnpackPartitioner()]
).to_executorch()
with open("model.pte", "wb") as f:
    f.write(et_program.buffer)
```
The getting-started page then loads `model.pte` with `Runtime.get().load_program`, runs its `forward` method and compares the result with the eager model through `torch.allclose(..., rtol=1e-3, atol=1e-5)`; on device, the C++ `Module module("/path/to/model.pte")` runs `module.forward(tensor)` ✅[^et-start].

### 4.7 Probes: a pickle runs code, an allowlist stops it
```python verify id=probe-01 runtime=python3 expect="stdout:payload ran inside pickle.loads"
import pickle
import sys

class Payload:
    def __reduce__(self):
        # pickle stores "call print with this argument" instead of the object
        return (print, ("payload ran inside pickle.loads",))

print(sys.version.split()[0])  # the Python version this ran on
data = pickle.dumps(Payload())
pickle.loads(data)  # calls print while unpickling
```

```python verify id=probe-02 runtime=python3 expect="stdout:refused global builtins.print"
import io
import pickle
import sys

print(sys.version.split()[0])  # the Python version this ran on

class Payload:
    def __reduce__(self):
        return (print, ("payload ran inside pickle.loads",))

data = pickle.dumps(Payload())

class NoGlobals(pickle.Unpickler):
    def find_class(self, module, name):
        raise pickle.UnpicklingError(f"refused global {module}.{name}")

try:
    NoGlobals(io.BytesIO(data)).load()
except pickle.UnpicklingError as e:
    print(e)
```

## 5. Reference & invariants

### 5.1 `torch.load` and the weights-only loader

| Item | Value or rule |
|---|---|
| Signature | `torch.load(f, map_location=None, pickle_module=pickle, *, weights_only=True, mmap=None, **pickle_load_args)` ✅[^load] |
| Default `weights_only` | starting in version 2.6, `torch.load` uses `weights_only=True` if the `pickle_module` argument is not passed ✅[^ser] (for when it is passed, see §6.12) |
| `weights_only` | restricts the unpickler to tensors, primitive types, dictionaries and types added via `add_safe_globals()`; when `True` and the checkpoint contains sparse tensors, their invariants are always validated, an O(nnz) scan per sparse tensor that may be slow for large checkpoints ✅[^load] |
| `pickle_module`, `pickle_load_args` | `pickle_module` has to match the one used to serialize the file; `pickle_load_args` go to `pickle_module.load()` and `Unpickler()` and only work if `weights_only=False` ✅[^load] |
| `mmap` | `None` in the signature, and the load config `torch.utils.serialization.config.load.mmap` sets it when it is not explicitly passed, default `False` ✅[^load][^ser] |
| Environment variables | `TORCH_FORCE_WEIGHTS_ONLY_LOAD=1` overrides all `torch.load` callsites to use `weights_only=True`; `TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1` makes callsites use `weights_only=False` only if `weights_only` was not passed as an argument ✅[^ser] |
| Allowlist helpers | `get_unsafe_globals_in_checkpoint()` returns the not-yet-allowlisted globals as `{__module__}.{__name__}` strings; `get_safe_globals()` lists and `clear_safe_globals()` clears the user allowlist ✅[^ser] |

Rules:
- **Never load data from an untrusted source**: `torch.load()` uses an unpickler under the hood, and `torch.export.load()` uses pickle ✅[^load][^expapi].
- Allowlist functions or classes **only if you trust them** ✅[^ser].
- `load_state_dict()` takes a dictionary, **not a path**, so `model.load_state_dict(PATH)` cannot work; and you **must** call `model.eval()` before inference, since failing to do so yields inconsistent inference results ✅[^tut-save].

### 5.2 `torch.export`

| Item | Value or rule |
|---|---|
| Signature | `torch.export.export(mod, args, kwargs=None, *, dynamic_shapes=None, strict=False, preserve_module_call_signature=(), prefer_deferred_runtime_asserts_over_guards=False)` ✅[^expapi] |
| Dim hints and named Dims | `Dim.AUTO`, `Dim.DYNAMIC` and `Dim.STATIC` give the lowest barrier to exportability, while named `Dim("name", min=..., max=...)` are stricter and raise if the inferred constraints do not match ✅[^expapi]; `Dim.DYNAMIC` is like `Dim.AUTO` except that it raises an error when the dimension specializes to a constant ✅[^tut-export] |
| `ShapesSpec` | the recommended way to specify dynamic shapes for export going forward; its dynamic dims are never specialized, including no 0/1 specialization, whereas `Dim.DYNAMIC` / `Dim.AUTO` may silently specialize a dynamic dim ✅[^expapi] |
| `torch.export.save` | `torch.export.save(ep, f, *, extra_files=None, opset_version=None, pickle_protocol=2)`; under active development, so saved files may not be usable in newer versions of PyTorch ✅[^expapi] |

### 5.3 `torch.onnx.export`

| Item | Value or rule |
|---|---|
| `dynamo` | `True` is the recommended and default way to export, based on `torch.export.ExportedProgram`; it became the default in 2.9, and the `fallback` option was removed in 2.11 ✅[^onnx] |
| `opset_version`, `external_data` | you should set `opset_version` according to the opset versions the target runtime or compiler supports, or leave it `None` for the recommended version; `external_data` (default `True`) is required for models whose weights exceed the ONNX file size limit (2GB) ✅[^onnx] |
| `dynamic_shapes` / `dynamic_axes` | `dynamic_shapes` is for `dynamo=True`, `dynamic_axes` for `dynamo=False` ✅[^onnx] |

### 5.4 ExecuTorch
- Exporting needs the ExecuTorch Python libraries, typically `pip install executorch`, and the host libraries require Python 3.10 - 3.14 ✅[^et-export][^et-start].
- Models **should always** be exported in evaluation mode unless performing on-device training ✅[^et-export].
- A `.pte` file is specialized for the specific hardware, so deploying to several backends (for example Core ML on iOS and Arm CPU on Android) commonly means a dedicated `.pte` for each; the backend is chosen by the partitioner class passed to `to_edge_transform_and_lower`, and several partitioners can be given in order of priority, for example so that operators not supported on GPU run on CPU via XNNPACK ✅[^et-export].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "`torch.load` is safe to run on any file"
- **Why it is wrong:** the `torch.load` page warns never to load data from an untrusted source, and the allowlist error says re-running with `weights_only=False` can result in arbitrary code execution, so do it only for a file from a trusted source ✅[^load][^ser].
- **Harm:** Trail of Bits shows a payload injected into a model's pickle file that runs when the file is deserialized and modifies the model in place to insert backdoors, control outputs or tamper with processed data, with no trace left on disk ✅[^tob].
- **Do instead:** keep `weights_only=True` and load only files you got from a trusted source ✅[^ser].

### 6.2 Misconception: "`weights_only=True` makes an untrusted file safe"
- **Why it is wrong, and the harm:** the docs say it narrows the surface of remote code execution attacks but does not guard against denial of service attacks, memory corruption during `torch.load` might still be possible, and loading can create unexpected objects that lead to memory corruption in downstream code ✅[^ser].
- **Losing side (Rank 4):** Trail of Bits calls pickle scanning and restricted unpicklers ineffective defenses that dedicated attackers can circumvent, and recommends models from trusted organizations and safer formats like SafeTensors ✅[^tob]. The Rank 1 docs govern the core sections (a narrowed surface with stated limits); the blog's stronger claim is a 2024 judgement that names no bypass of the 2.15 unpickler.

### 6.3 Misconception: "allowlist whatever the error names"
- **Why it is wrong, and what to do:** an allowlisted function can be called during unpickling and an allowlisted class instantiated with its state set, so allowlist only functions or classes you trust; to find them, `get_unsafe_globals_in_checkpoint()` lists the globals not yet allowlisted. **Harm and trap:** it analyzes the checkpoint statically, so types built during unpickling, such as NumPy dtypes, are not reported and still fail with `WeightsUnpickler error: Can only build Tensor, Parameter, OrderedDict or types allowlisted via add_safe_globals` ✅[^ser].

### 6.4 Old checkpoints that contain an `nn.Module`
For an old checkpoint that contains an `nn.Module` the note recommends `weights_only=False`, and the error text on the same page attaches the condition that the file comes from a trusted source; the recommendation does not lift that condition ✅[^ser].

### 6.5 Misconception: "saving the whole model is as good as saving the `state_dict`"
- **Why it is wrong, and the harm:** `torch.save(model, PATH)` pickles the module, and pickle saves a path to the file containing the class rather than the class itself, so the data is bound to the specific classes and the exact directory structure, your code can break in various ways in other projects or after refactors, and loading needs `weights_only=False` ✅[^tut-save].
- **Do instead:** for compatibility reasons, save only the `state_dict` and restore it with `load_state_dict()` ✅[^ser].

### 6.6 Forgetting `model.eval()` after loading
The rule is in §5.1. A forum case shows why outputs drift: batchnorm layers update their running estimates in each training forward pass, a user believed batchnorm was disabled completely during evaluation, and the answer is that eval mode makes batchnorm use the running stats and disables dropout, while gradient computation is not changed ✅[^f-eval]. The `torch.nn` deep dive under Related covers modes in full.

### 6.7 `module.` prefixes in the keys
A model trained under `torch.nn.DataParallel` loads with `Missing key(s) in state_dict: "features.conv1.0.weight"` and `Unexpected key(s) in state_dict: "module.features.conv1.0.weight"`; the forum fix is to wrap the model in `DataParallel` temporarily to load, or to build a new `state_dict` with the `module` prefix filtered out ✅[^f-dp].

### 6.8 `model.state_dict()` is not a snapshot
`best_model_state = model.state_dict()` returns a reference, not a copy: unless it is serialized or taken with `deepcopy(model.state_dict())`, later training iterations keep updating it and the final state is the overfitted one ✅[^tut-save].

### 6.9 Static shapes and 0/1 specialization
- A default export is specialized to the example shapes (§3.3, §4.4).
- In a GitHub issue on a 2.12 nightly, exporting with an example batch of 1 and `Dim("batch", min=1, max=32)` raised `Constraints violated (batch)! ... your code specialized it to be a constant (1)`; a contributor called it 0/1 specialization and said example inputs with a dim above 1 should work, and the issue was closed with the advice to turn on `backed_size_oblivious`. `ShapesSpec` dims, by the API reference, are never 0/1 specialized ✅[^gh-01][^expapi].

### 6.10 Data-dependent control flow
- Where `torch.compile` would graph break and run the code in Python, `torch.export` requires users to provide additional information or rewrite their code; data- or shape-dependent control flow, when shapes are not being specialized, has to be rewritten with special control flow operators ✅[^exp].
- An open user report on a 2.16 nightly (Rank 6, not confirmed by a maintainer) says `torch.onnx.export(..., dynamo=True)` silently bakes in a shape-dependent `if` branch, or writes a static dimension for a loop over the batch, where `torch.export.export` refuses the same declaration; written with `torch.cond`, the branch exported as an ONNX `If` node and both branches were reproduced ✅[^gh-onnx].

### 6.11 Misconception: "TorchScript is the way to deploy"
- **Why it is wrong:** the 2.15 docs say "TorchScript is deprecated, please use torch.export instead", the ONNX tutorial's note (written "Starting with PyTorch 2.5") calls the TorchScript-based exporter, that is `dynamo=False`, the legacy approach that relies on the deprecated TorchScript and is no longer recommended, `dynamo=True` has been the default since 2.9, and `torch.onnx.export` still accepts a `torch.jit.ScriptModule` ✅[^ts][^tut-onnx][^onnx].
- **Harm:** the saved pages give no removal date; what they state is that the path is deprecated and no longer recommended. The serialization note still opens by promising "how to serialize Python modules so they can be loaded in C++", but its table of contents lists no section on loading in C++ ✅[^ser].
- **Do instead:** use `torch.export`, then ONNX, ExecuTorch or AOTInductor (§2).

### 6.12 ⚖️ open conflict: the `weights_only` default when `pickle_module` is passed
- The serialization note (Rank 1) says the 2.6+ default `weights_only=True` applies if the `pickle_module` argument is not passed ✅[^ser].
- The `torch.load` signature (Rank 1) shows `weights_only=True` with no such condition ✅[^load].
- No saved Rank 1 page says what happens when `pickle_module` is passed, so neither side is used for that case in §1–5.

### 6.13 Misconception: "TorchServe is the maintained way to serve PyTorch"
- **Why it is wrong, and the harm:** TorchServe carries a Limited Maintenance notice: no longer actively maintained, with no planned updates, bug fixes, new features or security patches, and users should be aware that vulnerabilities may not be addressed ✅[^serve].
- **Do instead:** the project's May 2025 plan names vLLM and SGLang for server LLMs and ExecuTorch for non-server deployment, and for non-LLM serving promotes "the ecosystem solutions around us" without naming one ✅[^blog].

### 6.14 Resolved conflict: is export strict by default?
- **Governs (Rank 1, the 2.15 API reference):** the signature has `strict=False`, and the parameter text says the Python-runtime trace is used "When disabled (default)" ✅[^expapi].
- **Loses (Rank 1, the export tutorial):** "torch.export uses TorchDynamo by default", in a section that introduces non-strict mode as added in PyTorch 2.3 through a `strict=False` flag ✅[^tut-export]. The API reference wins because it documents the parameter itself; the tutorial sentence describes what `strict=True` does.

## References
- [Redirecting… (docs/stable/export.html)](https://docs.pytorch.org/docs/stable/export.html) — PyTorch Foundation, 2026. Rank 1. Backs: the stable docs redirect to 2.15. [^stable]
- [Serialization semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/serialization.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §1–5, §6.1–6.5, §6.11, §6.12. [^ser]
- [torch.load — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/generated/torch.load.html) — PyTorch Foundation, 2026. Rank 1. Backs: §3.2, §5.1, §6.1, §6.12. [^load]
- [torch.export — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/export.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §1–3, §6.10. [^exp]
- [torch.export API Reference — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/export/api_reference.html) — PyTorch Foundation, 2026. Rank 1. Backs: §2, §3.3, §5.1, §5.2, §6.9, §6.14. [^expapi]
- [torch.onnx — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/onnx.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §2, §3.4, §5.3, §6.11. [^onnx]
- [CPU threading and TorchScript inference — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/cpu_threading_torchscript_inference.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §6.11. [^ts]
- [Saving and Loading Models — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/beginner/saving_loading_models.html) — PyTorch Foundation, 2025. Rank 1. Backs: §2, §4.3, §5.1, §6.5, §6.8. [^tut-save]
- [torch.export Tutorial — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/intermediate/torch_export_tutorial.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §2, §4.4, §5.2, §6.14. [^tut-export]
- [Export a PyTorch model to ONNX — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/beginner/onnx/export_simple_model_to_onnx_tutorial.html) — PyTorch Foundation, 2025. Rank 1. Backs: §3.4, §4.5, §6.11. [^tut-onnx]
- [Welcome to the ExecuTorch Documentation — ExecuTorch 1.5 documentation](https://docs.pytorch.org/executorch/stable/index.html) — PyTorch Foundation, 2026. Rank 1. Backs: §2. [^et-home]
- [Model Export and Lowering — ExecuTorch 1.5 documentation](https://docs.pytorch.org/executorch/stable/using-executorch-export.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §2, §3.4, §5.4. [^et-export]
- [Getting Started with ExecuTorch — ExecuTorch 1.5 documentation](https://docs.pytorch.org/executorch/stable/getting-started.html) — PyTorch Foundation, 2026. Rank 1. Backs: §2, §4.6, §5.4. [^et-start]
- [TorchServe — PyTorch/Serve master documentation](https://docs.pytorch.org/serve/) — PyTorch Foundation, living. Rank 1. Backs: Summary, §6.13. [^serve]
- [PyTorch: The Open Language of AI](https://pytorch.org/blog/pytorch-the-open-language-of-ai/) — PyTorch Foundation (Joe Spisak, Luca Antiga), 2025. Rank 4. Backs: §2, §6.13. [^blog]
- [Exploiting ML models with pickle file attacks: Part 1](https://blog.trailofbits.com/2024/06/11/exploiting-ml-models-with-pickle-file-attacks-part-1/) — Trail of Bits, 2024. Rank 4. Backs: §6.1, §6.2. [^tob]
- `probes/probe-01.py` — verify, python3, Python 3.12.13 in `linlab:1` on kernel 6.18.58.1-microsoft-standard-WSL2, prints "payload ran inside pickle.loads". [^probe-01]
- `probes/probe-02.py` — verify, python3, Python 3.12.13 in `linlab:1` on kernel 6.18.58.1-microsoft-standard-WSL2, prints "refused global builtins.print". [^probe-02]
- [When loading a model Unexpected key(s) in state_dict: "module.features.conv1.0.weight"](https://discuss.pytorch.org/t/when-loading-a-model-unexpected-key-s-in-state-dict-module-features-conv1-0-weight/20505) — PyTorch Forums, 2018. Rank 6. Backs: §6.7. [^f-dp]
- [Model shows different predictions after training without weight update](https://discuss.pytorch.org/t/model-shows-different-predictions-after-training-without-weight-update/75877) — PyTorch Forums, 2020. Rank 6. Backs: §6.6. [^f-eval]
- [Exporting a module with dynamic shape an example input the shape shape as the min boundry causes a failure (#176349)](https://github.com/pytorch/pytorch/issues/176349) — GitHub issue, pytorch/pytorch, 2026. Rank 6. Backs: §6.9. [^gh-01]
- [[ONNX] Python control flow on a shape is resolved at trace time (#208445)](https://github.com/pytorch/pytorch/issues/208445) — GitHub issue, pytorch/pytorch, 2026. Rank 6. Backs: §6.10. [^gh-onnx]

## Related
- `pytorch/nn-and-training/nn-and-training-deep-dive.md` — `state_dict`, `load_state_dict(strict, assign)`, train and eval modes, and the `strict=False` and `module.` pitfalls in depth.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop and the basic checkpoint pattern.
- `python/standard-library/pickle-serialization.md`, `python/standard-library/network-clients-and-pickle-deep-dive.md`, `python/best-practices/security.md` — pickle, and why unpickling untrusted data runs code.
- `machine-learning/ml-systems/model-compression-and-quantization.md`, `machine-learning/ml-systems/pruning-and-knowledge-distillation.md` — shrinking a model before shipping it.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — reproducing a saved run.
- `machine-learning/deep-learning/distributed-training.md` — distributed checkpoints, out of this doc's scope.
