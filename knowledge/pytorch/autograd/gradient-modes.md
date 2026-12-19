---
schema: knowledge-doc/v1
type: reference
topic: pytorch/autograd
status: verified
applies-to: ["PyTorch 2.15 (docs, tutorials and source at tag v2.15.0)", "C++ Gradient Modes page labelled main (fetched 2026-12-16)", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, autograd, no_grad, enable_grad, set_grad_enabled, inference_mode, inference-tensor, eval, detach, requires_grad]
derived-from: [pytorch/autograd/autograd-deep-dive.md]
ranked-sources: true
---

# PyTorch gradient modes: `no_grad`, `inference_mode`, `eval()` and `detach()`

## Summary
**TL;DR:** PyTorch has three grad modes, selectable by context managers and decorators: the default mode (grad mode), no-grad mode and inference mode ✅[^notes]. Only the default mode lets `requires_grad` take effect; no-grad mode stops recording but its results can be used in grad mode later, while tensors created in inference mode cannot be used in computations autograd records ✅[^notes][^infmode]. `model.eval()` is not a grad mode at all: it is orthogonal to both ✅[^notes].
**Use this when:** you choose between `torch.no_grad()` and `torch.inference_mode()`, an evaluation loop still uses too much memory, a tensor made during inference raises an error when reused in training, or you need to know what `detach()` or `requires_grad_(False)` changes.
**Not this doc:** how the graph is recorded and replayed → `pytorch/autograd/dynamic-graph-and-backward.md`; what `eval()` changes inside layers such as dropout → `machine-learning/deep-learning/normalization-and-dropout.md`.

## Scope
The Python switches that decide whether autograd (PyTorch's automatic differentiation engine) records an operation, in PyTorch 2.15: the three grad modes, `torch.enable_grad`, the per-tensor `requires_grad` flag, `detach()`, and evaluation mode. Evaluation mode is not used to disable gradient computation; the notes describe it next to the modes and the flag because its name gets it mixed up with them ✅[^notes]. For each: what it does to recording, what flags its results carry, and what later use it allows. "Recording" means writing an operation into the backward graph, like a tape recorder that is either running or paused; the visible sign is a result that prints with `grad_fn=<MulBackward0>` (recorded) or without one (not recorded) ✅[^tut-autograd].

The inference tensor rows rest on the C++ API page, which is labelled main, not 2.15 ✅[^cpp-modes]. Not covered: forward-mode automatic differentiation beyond the one line each page gives it, and `torch.func`.

## Catalog

### The three grad modes

| Mode | How to enter | Recording | Flags on results | Later use of the results |
|---|---|---|---|---|
| Default (grad mode) | The mode you are in when no other mode is enabled ✅[^notes] | An operation is recorded if at least one input requires grad ✅[^notes] | `requires_grad` takes effect; it is the only mode in which it does ✅[^notes] | Any |
| No-grad | `with torch.no_grad():` or `@torch.no_grad()` ✅[^nograd] | Never recorded, even when inputs have `requires_grad=True` ✅[^notes] | Every result has `requires_grad=False`, except from factory functions (functions that build a new tensor, such as `torch.zeros`), or functions that create a new tensor and take a `requires_grad` keyword argument ✅[^nograd] | Can be used in grad mode later; the notes give an optimizer updating parameters in place as the example ✅[^notes] |
| Inference | `with torch.inference_mode():` or `@torch.inference_mode()`; the signature is `inference_mode(mode=True)`, where `mode` is a boolean flag or the function to decorate ✅[^infmode] | Not recorded, as in no-grad mode ✅[^notes] | `y.requires_grad` is `False` for `y = x * x` computed in the mode from an `x` that requires grad ✅[^infmode]; new tensors are inference tensors (below) ✅[^cpp-modes] | Tensors created in the mode cannot be used in computations recorded by autograd ✅[^infmode] |

The notes' own summary table gives three yes/no properties per mode ✅[^notes]:

| Mode | Excludes operations from the backward graph | Skips additional autograd tracking overhead | Tensors created in it can be used in grad mode later | Example use |
|---|---|---|---|---|
| Default | no | no | yes | Forward pass |
| No-grad | yes | no | yes | Optimizer updates |
| Inference | yes | yes | no | Data processing, model evaluation |

### Properties of the mode switches

| API | Thread scope | Decorator form | Forward-mode AD (automatic differentiation computed alongside the forward pass) | Other |
|---|---|---|---|---|
| `torch.no_grad` | Thread-local: does not affect computation in other threads ✅[^nograd] | Yes ✅[^nograd] | Does not apply to it ✅[^nograd] | Reduces memory consumption for computations that would otherwise have `requires_grad=True` ✅[^nograd] |
| `torch.inference_mode` | Thread-local ✅[^infmode] | Yes ✅[^infmode] | Entering it also disables forward-mode AD ✅[^infmode] | Compared with `no_grad`, removes additional overhead by disabling view tracking and version counter bumps ✅[^infmode] (a view is a tensor that shares another tensor's storage, such as a slice; the version counter is explained under Inference tensors) |
| `torch.enable_grad` | Not stated in the pages read | Yes ✅[^tut-autograd] | Not stated in the pages read | A context manager for turning autograd on when it isn't already ✅[^tut-autograd] |

### Switches that are not modes

| Switch | Effect on recording | Result | Use |
|---|---|---|---|
| `tensor.requires_grad = False`, `tensor.requires_grad_(False)`, `module.requires_grad_(False)` | Operations whose inputs all have the flag off are not recorded (the default-mode rule) ✅[^notes] | In the tutorial, `2 * a` prints with `grad_fn=<MulBackward0>` before `a.requires_grad = False` and without one after ✅[^tut-autograd] | The notes say it should be the main way to control which parts of a model take part in gradient computation, for example freezing parts of a pretrained model; on a module it applies to all of the module's parameters ✅[^notes] |
| `tensor.detach()` | Returns a new tensor, detached from the current graph ✅[^ref] | The tutorial prints the detached tensor without `requires_grad=True` and uses it where a NumPy array is needed, because implicit conversion to NumPy is not enabled for tensors with `requires_grad=True` ✅[^tut-autograd] | Passing values out of the graph |
| `tensor.detach_()` | Detaches the tensor itself from the graph that created it, making it a leaf (a tensor with no `grad_fn`) ✅[^ref] | The same tensor object | In-place variant |
| `module.eval()` or `module.train(False)` | None: evaluation mode is not a mechanism to locally disable gradient computation ✅[^notes] | Depends only on the modules in the model and whether they define training-mode behaviour ✅[^notes] | You are responsible for calling `eval()` and `train()` when the model relies on modules such as `Dropout` or `BatchNorm2d`; the notes recommend always using `train()` when training and `eval()` when evaluating ✅[^notes] |

### Inference tensors (C++ API page labelled main)

An inference tensor is a tensor stamped "not for autograd" at birth, like a document printed read-only.

| Rule | Detail |
|---|---|
| Which tensors | Every newly allocated non-view tensor inside inference mode; a view tensor is one if and only if it is a view of an inference tensor ✅[^cpp-modes] |
| Version counter (the revision number autograd uses to detect in-place changes) | They have none, so reading their version raises an error ✅[^cpp-modes]. The Python page shows it: `y._version` raises `RuntimeError: Inference tensors do not track version counter.` ✅[^infmode] |
| Outside the mode | Immutable: mutating their data, or setting them to `requires_grad=True`, raises an error ✅[^cpp-modes] |
| Way out | Make a clone outside inference mode to get a normal tensor before mutating ✅[^cpp-modes] |

## Lookup notes
- **`eval()` does not turn gradients off.** Evaluation mode is not a mechanism to locally disable gradient computation ✅[^notes]; the memory saving comes from `no_grad`, which reduces memory consumption for computations that would otherwise have `requires_grad=True` ✅[^nograd]. The reverse also holds: `inference_mode` does not set evaluation mode, so for proper inference behaviour (disabling dropout, using running statistics in batch normalization) you must call `model.eval()` as well ✅[^infmode]. For an evaluation loop, use both.
- **When to pick inference mode.** The notes: when the computations have no interaction with autograd and you do not plan to use the tensors created in it in a computation recorded by autograd later; they recommend trying it in code that needs no autograd tracking, such as data processing and model evaluation ✅[^notes]. If you get errors after enabling it, check that tensors created in the mode are not used in recorded computations after leaving it, and switch back to no-grad mode if that use cannot be avoided ✅[^notes]. The `inference_mode` page advises benchmarking with and without it when avoiding that use is difficult, and says you can always use `no_grad` instead ✅[^infmode].
- **What the lab run printed for the two modes** ✅[^lab]: for `w = torch.ones(2, requires_grad=True)` and `w * 2` computed once in each mode, `no_grad result requires_grad: False | inference result is_inference: True`. Using the no-grad result in a later backward printed `no_grad tensor used later in autograd: ok`. Using the inference result in `(i * w).sum().backward()` raised a `RuntimeError` whose printed part reads "Inference tensors cannot be saved for backward. Please do not use Tensors created in inference mode in computa" (the script cuts the message there), and `i.add_(1)` outside the mode raised one that begins "Inplace update to inference tensor outside InferenceMode is not allowed.".
- **`set_grad_enabled`.** `torch/autograd/__init__.py` imports and exports `set_grad_enabled` next to `enable_grad`, `no_grad` and `inference_mode` ✅[^init]. No page read for this doc describes its arguments or thread scope; the only use seen is a forum checklist that names `torch.autograd.set_grad_enabled(False)`, with `torch.no_grad()`, as a way gradient computation gets disabled and a `.grad` stays `None` ✅[^forum-none].
- **In-place updates inside no-grad mode.** In the lab run, `w += 1` on a leaf that requires grad raised "a leaf Variable that requires grad is being used in an in-place operation." in grad mode and worked inside `with torch.no_grad():`, printing `[2.0, 2.0]` ✅[^lab]. The source check returns success when grad mode is disabled ✅[^vtu]. Both in-place checks are described in `pytorch/autograd/dynamic-graph-and-backward.md`, How it works step 7.
- **`detach()` versus `.data`.** A forum thread quotes the docs: changes made through `x.data` are not tracked by autograd, while `x.detach()` has its in-place changes reported if `x` is needed in backward ✅[^forum-data]. Details in `pytorch/autograd/dynamic-graph-and-backward.md`, Edge cases.
- **"Copy" in the tutorial.** The tutorial calls the result of `detach()` a copy detached from the computation history ✅[^tut-autograd]; in the lab run the detached tensor and the original reported the same data pointer (`detach shares memory: True`) ✅[^lab].

## Takeaways
- Wrap evaluation in `torch.no_grad()` or `torch.inference_mode()` and also call `model.eval()`; neither replaces the other. [rule-candidate]
- Default to `no_grad` when a result may later feed a computation that autograd records; use `inference_mode` only when it never will.
- Clone an inference tensor outside the mode before changing it or reusing it in training.
- Freeze parameters with `requires_grad_(False)`, not with a mode.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p02_autograd.txt` holds this run. [^lab]
- [Autograd mechanics](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: the three modes and their table, `requires_grad`, evaluation mode, when to use inference mode. [^notes]
- [torch.no_grad](https://docs.pytorch.org/docs/2.15/generated/torch.no_grad.html) — PyTorch, 2026 (2.15). Rank 1. Backs: results' flags, the factory exception, thread-local, decorator, forward-mode AD, memory. [^nograd]
- [torch.autograd.grad_mode.inference_mode](https://docs.pytorch.org/docs/2.15/generated/torch.autograd.grad_mode.inference_mode.html) — PyTorch, 2026 (2.15). Rank 1. Backs: signature, comparison with `no_grad`, thread-local, forward-mode AD, the evaluation-mode warning, the version-counter error. [^infmode]
- [Gradient Modes (C++ API)](https://docs.pytorch.org/cppdocs/api/autograd/modes.html) — PyTorch, living (labelled main). Rank 1. Backs: inference tensor definition and restrictions. [^cpp-modes]
- [Automatic differentiation package - torch.autograd](https://docs.pytorch.org/docs/2.15/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: `detach` and `detach_`. [^ref]
- [torch/autograd/\_\_init\_\_.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/autograd/__init__.py) — PyTorch, 2026. Rank 1. Backs: `set_grad_enabled` and `enable_grad` are exported by `torch.autograd`. [^init]
- [torch/csrc/autograd/VariableTypeUtils.h at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/csrc/autograd/VariableTypeUtils.h) — PyTorch, 2026. Rank 1. Backs: the in-place check passes when grad mode is disabled. [^vtu]
- [The Fundamentals of Autograd](https://docs.pytorch.org/tutorials/beginner/introyt/autogradyt_tutorial.html) — PyTorch Tutorials, 2026 (build 2.15.0+cu132). Rank 1. Backs: prints with and without `grad_fn`, `enable_grad`, `detach` and NumPy. [^tut-autograd]
- [Why are my tensor's gradients unexpectedly None or not None?](https://discuss.pytorch.org/t/why-are-my-tensors-gradients-unexpectedly-none-or-not-none/111461) — PyTorch Forums, 2021. Rank 6. Backs: `set_grad_enabled(False)` in the `None`-gradient checklist. [^forum-none]
- [How to understand "detach() is safe but .data is not"](https://discuss.pytorch.org/t/how-to-understand-detach-is-safe-but-data-is-not/35488) — PyTorch Forums, 2019. Rank 6. Backs: `.data` versus `.detach()`. [^forum-data]

## Related
- `pytorch/autograd/dynamic-graph-and-backward.md` — what recording and `backward()` do when a mode leaves them on.
- `pytorch/autograd/write-a-custom-autograd-function.md` — a custom function's `forward` and recording.
- `pytorch/autograd/autograd-deep-dive.md` — the judged deep dive this doc was distilled from.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — `eval()` versus `no_grad()` in a full training loop.
- `machine-learning/deep-learning/normalization-and-dropout.md` — the layers whose behaviour `eval()` changes.
