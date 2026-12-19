---
schema: knowledge-doc/v1
type: concept
topic: pytorch/saving-and-shipping
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, torch.save, torch.load, weights_only, safe_globals, add_safe_globals, state_dict, checkpoint, pickle, map_location, mmap, storage, security]
derived-from: [pytorch/saving-and-shipping/saving-and-shipping-deep-dive.md]
ranked-sources: true
---

# PyTorch serialization: `torch.save`, `state_dict` checkpoints and the `weights_only` loader

## Summary
**TL;DR:** `torch.save` and `torch.load` use Python's pickle by default, and the recommended thing to save is a module's `state_dict`, not the module itself ✅[^ser]. Starting in version 2.6, `torch.load` uses the restricted `weights_only=True` unpickler if the `pickle_module` argument is not passed; it narrows the surface of remote code execution attacks but does not guard against denial of service attacks ✅[^ser]. A file that needs a class or function outside the default allowlist fails with `Weights only load failed`, and the fix is to allowlist only what you trust, or to pass `weights_only=False` only for a file from a trusted source ✅[^ser].
**Use this when:** you save or load a checkpoint; `torch.load` raises `Weights only load failed` or `Unsupported global`; you must decide whether a checkpoint file is safe to load; a saved file is far larger than the tensor in it; a checkpoint saved on a GPU (graphics processing unit) must load on another device.
**Not this doc:** running a model outside Python (`torch.export`, ONNX, ExecuTorch) → `pytorch/saving-and-shipping/export-paths-compared.md` and `pytorch/saving-and-shipping/export-a-model.md`; what a `state_dict` holds and the `load_state_dict(strict=...)` contract → `pytorch/nn-and-training/modules-parameters-and-buffers.md`; pickle itself → `python/standard-library/pickle-serialization.md`.

## Problem
A trained model lives in a Python process as objects: a module tree whose numbers are its parameters and buffers. Restoring them later raises three questions that the one-line `torch.save(obj, path)` hides:

- **What is safe to open.** The checkpoint format is built on pickle, and the error PyTorch prints for a refused file says that loading it with `weights_only=False` can result in arbitrary code execution ✅[^ser]. A checkpoint is therefore closer to a program than to a data file.
- **What to put in the file.** Pickling the whole module ties the file to the specific classes and the exact directory structure in use when the model was saved, so code can break in other projects or after refactors ✅[^tut-save].
- **What actually lands on disk.** A five-element tensor that is a view of a larger one is saved with the whole storage it shares ✅[^ser], and a checkpoint that contains GPU tensors is loaded back to the GPU by default ✅[^load].

## Mental model
**Analogy.** A `state_dict` checkpoint is a filled-in form: only the values, keyed by field name, and you need the blank form (your model class) to read it. Pickling the whole module is mailing the form with a sticky note that says "the blank form is in folder X on my desk": it breaks when the folder moves. `torch.load` with `weights_only=True` is a door with a guest list: tensors, primitive types and dictionaries walk in, and anything else must be put on the list by you.

**Artifact.** The layout of the file `torch.save` writes ✅[^ser]:

```text
checkpoint.pth
├── data.pkl      # the pickled object, without its storages
├── byteorder     # "little" or "big"; added in PyTorch 2.1.0
├── data/         # every storage, each a separate file: 0, 1, 2, …
└── version       # a version number written at save time
```

**Terms used below.**

| Term | Plain meaning | Concrete artifact |
|---|---|---|
| Pickle | Python's way to write an object to bytes. The file holds building instructions, not a photograph, so reading it means carrying the instructions out | `data.pkl` in the layout above |
| Unpickler | The reader that carries out those instructions | `weights_only=True` selects a restricted one ✅[^ser] |
| Storage | The flat block of memory that one or more tensors look into, like one shelf that several labels point at | one file under `data/` ✅[^ser] |
| `state_dict` | A dictionary holding all of a module's parameters and persistent buffers ✅[^ser] | `OrderedDict([('weight', tensor([1., 1., 1.])), ...])` for a `BatchNorm1d(3)` ✅[^ser] |
| Checkpoint | One saved file used to restore work later | a dictionary with the model's and the optimizer's `state_dict` ✅[^tut-save] |
| Allowlist | The guest list: the functions and classes the restricted unpickler may use | `torch.serialization.add_safe_globals([MyTensor])` ✅[^ser] |
| Location tag | A label stored with each storage that names the device it was saved from | `'cpu'`, `'cuda:2'` ✅[^load] |

## How it works
**Saving**

1. **The file is a ZIP archive.** Since PyTorch 1.6.0, `torch.save` writes an uncompressed ZIP64 archive unless the caller sets `_use_new_zipfile_serialization=False` ✅[^ser]. `torch.load` still retains the ability to load files in the old format ✅[^tut-save].
2. **Object and numbers are stored apart.** `data.pkl` is the pickled object without the `torch.Storage` objects it contains, and `data/` holds every storage as a separate file ✅[^ser]. Because storages and tensor metadata are saved separately, the view relationships between saved tensors can be rebuilt on load; the note calls this an implementation detail that may change ✅[^ser].
3. **Storages are aligned.** The note says that when saving, the local file header of each file is padded so that its offset is a multiple of 64 bytes ✅[^ser]. The 64 is a default, not a fixed property: the save configuration has an option `storage_alignment`, "alignment of storages in the checkpoint during torch.save in bytes", whose default is 64 ✅[^ser].
4. **Save the `state_dict`, by recommendation.** For compatibility reasons the note recommends saving only a module's state dict instead of the module, and restoring it in two moves: `torch.load()` reads the dictionary from the file, then `load_state_dict()` puts it into a freshly built module ✅[^ser]. The tutorial calls saving the `state_dict` the recommended method because it gives the most flexibility for restoring the model later ✅[^tut-save].
5. **A general checkpoint is a dictionary.** To resume training you must save more than the model's `state_dict`: the optimizer's `state_dict` matters too, because it contains buffers and parameters that are updated as the model trains, and such a checkpoint is often 2~3 times larger than the model alone ✅[^tut-save]. File names are conventions: `.pt` or `.pth` for PyTorch files ✅[^ser], `.tar` for these multi-part checkpoints ✅[^tut-save].

**Loading**

6. **Device placement.** Storages are first deserialized on the CPU (central processing unit) and then moved to the device they were saved from; if that fails, for example because the machine lacks the device, an exception is raised ✅[^load]. `map_location` changes the destination: a `torch.device` or a device string puts all tensors there; a dict remaps location tags found in the file to new ones; a callable is called once per storage with the storage and its location tag and returns a storage or `None` ✅[^load].
7. **Memory mapping (`mmap`).** Typically storages are copied from disk into CPU memory first. With `mmap` set, the file is mapped instead, so storages are loaded lazily when their data is accessed ✅[^load]. The signature shows `mmap=None` ✅[^load]; when the argument is not passed explicitly, the load configuration `torch.utils.serialization.config.load.mmap` decides, and its default is `False` ✅[^ser].
8. **The restricted unpickler.** `weights_only=True` restricts the unpickler to executing only the functions and building only the classes needed for `state_dict`s of plain tensors and some other primitive types, and unlike pickle's default unpickler it is not allowed to dynamically import anything ✅[^ser]. The `torch.load` page describes the same switch as loading only tensors, primitive types, dictionaries and any types added via `torch.serialization.add_safe_globals()` ✅[^load].
9. **Its stated limits.** It narrows the surface of remote code execution attacks, but it does not guard against denial of service attacks; the developers try to prevent memory corruption during the load but say it might still be possible; and a load can create unexpected objects that lead to memory corruption in downstream code ✅[^ser]. The `torch.load` page keeps one rule above all of this: never load data from an untrusted source ✅[^load].
10. **The allowlist.** When the unpickler meets a function or class that is not allowlisted by default, it raises `_pickle.UnpicklingError: Weights only load failed`, and the message names the global and two ways out ✅[^ser]:
    - `torch.serialization.add_safe_globals([...])` marks the given globals as safe for `weights_only` loads: functions in the list can be called during unpickling, and classes can be instantiated and have state set ✅[^ser].
    - `torch.serialization.safe_globals([...])` is a context manager that adds them for the loads inside its `with` block; the page's example ends by asserting, after the block, that `get_safe_globals() == []` ✅[^ser].
    - The note's condition applies to both: allowlist the functions or classes only if you trust them ✅[^ser].
11. **Helpers and overrides.** `get_unsafe_globals_in_checkpoint()` returns the globals in a file that are not yet allowlisted, as `{__module__}.{__name__}` strings; `get_safe_globals()` returns the user-added list and `clear_safe_globals()` empties it ✅[^ser]. Two environment variables serve people who cannot edit the `torch.load` call sites: `TORCH_FORCE_WEIGHTS_ONLY_LOAD=1` overrides all call sites to use `weights_only=True`, and `TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1` makes call sites use `weights_only=False` only if `weights_only` was not passed as an argument ✅[^ser].

## Worked example
One run of the lab script `p07_saving.py` on PyTorch 2.15.0+cpu. `Net` is a module with one `Linear(3, 2)` followed by a ReLU. The statements below are observations of that single run, not rules.

```python
net = Net()
torch.save(net.state_dict(), "sd.pt")        # A: the state_dict
torch.save(net, "whole.pt")                  # B: the whole module, pickled

torch.load("sd.pt")                          # 1
torch.load("whole.pt")                       # 2
torch.load("whole.pt", weights_only=False)   # 3
with torch.serialization.safe_globals([Net, nn.Linear]):
    torch.load("whole.pt")                   # 4
```

| Call | What the lab run printed |
|---|---|
| 1 | `state_dict loads by default: OrderedDict` ✅[^lab] |
| 2 | `whole model, default load: UnpicklingError \| Weights only load failed. This file can still be loaded, to do so you have two options, …` ✅[^lab] |
| 3 | `whole model, weights_only=False: Net` ✅[^lab] |
| 4 | `with safe_globals([Net, nn.Linear]): Net` ✅[^lab] |

So in this run the default load accepted file A, refused file B, and returned a `Net` for B either with `weights_only=False` or with the two classes allowlisted for the duration of the `with` block.

**A pickle that runs code.** The script then saved a dictionary holding an object whose `__reduce__` method returns `(print, ("!! code ran during load !!",))`, that is, "to rebuild me, call `print` with this text".

- Default `torch.load`: `default load refused: UnpicklingError | Weights only load failed. …` ✅[^lab]
- `torch.load(..., weights_only=False)`: `weights_only=False: !! code ran during load !!` ✅[^lab]

The second line is the function call stored in the file being carried out during the load. `print` is harmless; the documented error text says that such a load can result in arbitrary code execution ✅[^ser].

**A general checkpoint.** `torch.save({"model": net.state_dict(), "opt": opt.state_dict(), "epoch": 3}, "ckpt.pt")` with an Adam optimizer, then a default `torch.load`, printed `checkpoint keys: ['model', 'opt', 'epoch'] | epoch: 3` ✅[^lab]. The tutorial's pattern for using such a file is to build the model and the optimizer first, load the dictionary with `weights_only=True`, call `load_state_dict` on each with its entry, and then call `model.eval()` for inference or `model.train()` to resume training ✅[^tut-save].

**A view and its storage.** With `big = torch.zeros(1_000_000)`, the script saved `big[:10]` and `big[:10].clone()` and printed `bytes: view 4001492, clone 1563` ✅[^lab]. The ten-element view was written with the storage of the million-element tensor it looks into, which is the behaviour the note shows with a 999-value storage saved for a five-value tensor ✅[^ser].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A small view of a large tensor is saved | The whole shared storage is written; cloning first writes only the tensor's values, but the clone has none of the view relationships the original had ✅[^ser] | PyTorch saves storage objects, not tensor contents; a clone gets a new storage ✅[^ser] |
| `torch.save(model, PATH)` (the whole module) | The data is bound to the specific classes and the exact directory structure used at save time ✅[^tut-save]. The tutorial's own load example for this file passes `weights_only=False` ✅[^tut-save]; in the lab run the default load refused such a file (Worked example, call 2) ✅[^lab] | Pickle does not save the model class itself, only a path to the file containing the class ✅[^tut-save] |
| An old checkpoint that contains an `nn.Module` | The note recommends `weights_only=False` for it ✅[^ser] | The error text on the same page keeps its condition: do it only if you got the file from a trusted source ✅[^ser] |
| A checkpoint with tensor subclasses | There will likely be functions or classes that need to be allowlisted ✅[^ser] | They are not on the default list; the page's example allowlists a `MyTensor` subclass ✅[^ser] |
| A checkpoint with nested tensors, on 2.15 | `torch.load(..., weights_only=True)` fails with `Unsupported global: GLOBAL torch.nested._internal.nested_tensor._rebuild_njt was not an allowed global by default`, or `GLOBAL torch._utils._rebuild_nested_tensor` for strided nested tensors; the same file loaded in 2.14 ✅[^rel] | 2.15 removed nested jagged and strided nested tensors from the default allowlist; the release notes say to allow them with `safe_globals` or to use `weights_only=False` for trusted files ✅[^rel] |
| You allowlisted everything `get_unsafe_globals_in_checkpoint()` reported | You might still see `WeightsUnpickler error: Can only build Tensor, Parameter, OrderedDict or types allowlisted via add_safe_globals`; the note's example is NumPy dtypes, with a different class name before and from NumPy 1.25 ✅[^ser] | The helper analyzes the file statically, so types built dynamically during unpickling are not reported ✅[^ser] |
| "Allowlist whatever the error names" | An allowlisted function can be called during unpickling and an allowlisted class instantiated with its state set ✅[^ser] | The allowlist is a trust decision, which is why the note attaches "only if you trust them" ✅[^ser] |
| `weights_only=True` on a file from an unknown source | Not a guarantee: denial of service is not guarded against and memory corruption might still be possible ✅[^ser]. Trail of Bits (2024) goes further and calls restricted unpicklers an ineffective defense that dedicated attackers can circumvent, recommending models from trusted organizations and safer formats like SafeTensors ✅[^tob] | The Rank 1 docs govern here: a narrowed surface with stated limits. The blog's stronger claim is a 2024 judgement that names no bypass of the 2.15 unpickler |
| A pickle payload inside a model file | Trail of Bits shows a payload that runs when the file is deserialized and changes the model in place to insert backdoors, control outputs or tamper with processed data ✅[^tob]. In the lab run a stored `print` call ran under `weights_only=False` ✅[^lab] | Reading a pickle carries out the calls stored in it; the rule is to never load data from an untrusted source ✅[^load] |
| ⚖️ open conflict: the default when `pickle_module` is passed | The serialization note (Rank 1) says the 2.6+ default `weights_only=True` applies if the `pickle_module` argument is not passed ✅[^ser]. The `torch.load` signature (Rank 1) shows `weights_only=True` with no such condition ✅[^load] | No saved Rank 1 page says what happens when `pickle_module` is passed, so this doc takes no side; neither reading is used for that case elsewhere in this doc |
| Extra pickle arguments such as `encoding=...` | They are passed to `pickle_module.load()` and `pickle_module.Unpickler()` and only work if `weights_only=False` ✅[^load] | `pickle_module` itself has to match the one used to serialize the file ✅[^load] |
| A file with GPU tensors, loaded as a model checkpoint | The tensors are loaded to the GPU by default ✅[^load] | Call `torch.load(.., map_location='cpu')` and then `load_state_dict()` to avoid a GPU memory surge ✅[^load] |
| A checkpoint with sparse tensors under `weights_only=True` | Their invariants, such as index bounds, are always validated: a scan proportional to the number of stored values per sparse tensor, which may be slow for large checkpoints ✅[^load] | It prevents malformed indices from causing out-of-bounds reads later ✅[^load] |
| Tensors on certain devices such as XLA | They are serialized as pickled NumPy arrays, so `data/` might not exist in the file ✅[^ser] | Their storages are not serialized ✅[^ser] |
| `model.load_state_dict(PATH)` | It cannot work: the function takes a dictionary object, not a path ✅[^tut-save] | Deserialize first with `torch.load`, then pass the result ✅[^tut-save] |
| `best = model.state_dict()` kept as "the best model so far" | Later training iterations keep updating it, and the final state is that of the overfitted model ✅[^tut-save] | `state_dict()` returns a reference, not a copy; serialize it or use `deepcopy(model.state_dict())` ✅[^tut-save] |
| Inference right after loading, without `model.eval()` | Inconsistent inference results ✅[^tut-save]. In one forum thread a model whose weights were frozen still changed its predictions after a forward pass in training mode ✅[^f-eval] | Dropout and batch normalization layers must be set to evaluation mode before inference ✅[^tut-save] |
| Keys that start with `module.` | Loading reports `Missing key(s) in state_dict: "features.conv1.0.weight"` and `Unexpected key(s) in state_dict: "module.features.conv1.0.weight"`; the forum answer is to wrap the model in `DataParallel` temporarily to load, or to build a new `state_dict` with the `module` prefix filtered out ✅[^f-dp]. In the lab run `nn.DataParallel(net).state_dict()` had the keys `['module.lin.weight', 'module.lin.bias']`, and loading it into a bare `Net` raised `RuntimeError` ✅[^lab] | `nn.DataParallel` is a model wrapper that enables parallel GPU utilization, and it holds the wrapped model as its `module` attribute. To save such a model generically, the tutorial saves `model.module.state_dict()`, which leaves the flexibility to load it any way and to any device ✅[^tut-save] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Save `model.state_dict()` | The recommended method, with the most flexibility for restoring the model later ✅[^tut-save]; in the lab run it loaded under the default `torch.load` ✅[^lab] | The model class must exist and be instantiated before `load_state_dict` ✅[^tut-save] |
| Save the whole module | The most intuitive syntax and the least amount of code ✅[^tut-save] | Bound to the classes and the directory structure at save time ✅[^tut-save]; refused by the default load in the lab run ✅[^lab] |
| Save a checkpoint dictionary | Resuming training is possible, because the optimizer state and items such as the epoch travel with the model ✅[^tut-save] | Often 2~3 times larger than the model alone ✅[^tut-save] |
| `weights_only=False` | Will likely load a file that the restricted loader refuses ✅[^ser] | It can result in arbitrary code execution, so it is only for a file from a trusted source ✅[^ser] |
| `clone()` a view before saving | A file that holds only the tensor's values ✅[^ser] | The view relationships are lost ✅[^ser] |
| `mmap=True` | Storages are read lazily when their data is accessed instead of being copied into memory up front ✅[^load] | Setting the default mmap flags is currently not supported on Windows ✅[^ser] |

## Takeaways
- Save `state_dict`s (or a dictionary of them), not whole modules. [rule-candidate]
- Leave `weights_only` at `True`; pass `False` only for a file whose source you trust. [rule-candidate]
- Allowlist a class or function only after deciding you trust it, and prefer the `safe_globals` context manager so the allowlist ends with the block. [rule-candidate]
- `weights_only=True` narrows the attack surface; it does not make an untrusted file safe.
- Pass `map_location='cpu'` when a GPU-saved checkpoint is loaded only to fill a model.
- Clone a small view before saving it alone, or the whole storage goes to disk.
- After `load_state_dict`, call `model.eval()` before inference. [rule-candidate]
- On 2.15, a checkpoint with nested tensors loads only with an explicit allowlist entry or, for a trusted file, with `weights_only=False`.

## Verification status
- Verified: 107 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p07_saving.txt` holds this run. [^lab]
- [Serialization semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/serialization.html) — PyTorch Foundation, 2026. Rank 1. Backs: the file format, views and storages, the `state_dict` recommendation, the `weights_only` default, its limits, the allowlist and its helpers, environment variables, the save and load configuration. [^ser]
- [torch.load — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/generated/torch.load.html) — PyTorch Foundation, 2026. Rank 1. Backs: the signature, `map_location`, `mmap`, `weights_only`, `pickle_module`, the untrusted-source warning. [^load]
- [Saving and Loading Models — PyTorch Tutorials 2.15.0](https://docs.pytorch.org/tutorials/beginner/saving_loading_models.html) — PyTorch Foundation, 2025. Rank 1. Backs: the recommended method, whole-model pickling, general checkpoints, `model.eval()`, `state_dict()` as a reference, `DataParallel` saving. [^tut-save]
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Rank 1. Backs: nested tensors leaving the default `weights_only` allowlist in 2.15. [^rel]
- [Exploiting ML models with pickle file attacks: Part 1](https://blog.trailofbits.com/2024/06/11/exploiting-ml-models-with-pickle-file-attacks-part-1/) — Trail of Bits, 2024. Rank 4. Backs: Edge cases, the pickle payload and the view on restricted unpicklers. [^tob]
- [When loading a model Unexpected key(s) in state_dict: "module.features.conv1.0.weight"](https://discuss.pytorch.org/t/when-loading-a-model-unexpected-key-s-in-state-dict-module-features-conv1-0-weight/20505) — PyTorch Forums, 2018. Rank 6. Backs: Edge cases, the `module.` prefix. [^f-dp]
- [Model shows different predictions after training without weight update](https://discuss.pytorch.org/t/model-shows-different-predictions-after-training-without-weight-update/75877) — PyTorch Forums, 2020. Rank 6. Backs: Edge cases, one report of predictions changing without `eval()`. [^f-eval]

## Related
- `pytorch/saving-and-shipping/export-paths-compared.md` — the formats for running a model outside Python.
- `pytorch/saving-and-shipping/export-a-model.md` — exporting with `torch.export` and to ONNX, step by step.
- `pytorch/saving-and-shipping/saving-and-shipping-deep-dive.md` — the full investigation this doc was distilled from, with two standard-library probes of pickle.
- `pytorch/nn-and-training/modules-parameters-and-buffers.md` — what a `state_dict` holds, `load_state_dict(strict=...)`, train and eval modes.
- `pytorch/tensors/storage-views-and-strides.md` — storages and views.
- `pytorch/distributed/distributed-data-parallel.md` — the wrapper that adds the `module.` prefix in distributed training.
- `python/standard-library/pickle-serialization.md`, `python/best-practices/security.md` — pickle, and why unpickling untrusted data runs code.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop and the basic checkpoint pattern.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — reproducing a saved run.
