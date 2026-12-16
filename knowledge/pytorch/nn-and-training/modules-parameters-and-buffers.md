---
schema: knowledge-doc/v1
type: concept
topic: pytorch/nn-and-training
status: verified
applies-to: ["PyTorch 2.15", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, torch.nn, Module, Parameter, buffer, register_buffer, state_dict, load_state_dict, train, eval, no_grad]
derived-from: [pytorch/nn-and-training/nn-and-training-deep-dive.md]
ranked-sources: true
---

# PyTorch modules, parameters and buffers

## Summary
**TL;DR:** A PyTorch model is a tree of `torch.nn.Module` objects, and only what a module registers (a `Parameter`, a buffer, a submodule) belongs to the model; a plain tensor attribute does not ✅[^mod][^param]. The `state_dict` is the dictionary of the registered parameters and persistent buffers, keyed by name ✅[^mod]. `train()` and `eval()` set a mode that only some modules, such as Dropout and BatchNorm (batch normalization), react to, and evaluation mode is not a way to turn off gradient computation ✅[^mod][^autograd].
**Use this when:** you write a custom module and must decide how to store a tensor on it; a tensor did not move with the model or is missing from a saved `state_dict`; `load_state_dict` reports missing or unexpected keys; validation results change with batch size or between runs and you suspect the mode.
**Not this doc:** optimizer, scheduler and `torch.nn.init` lookup → `pytorch/nn-and-training/optimizers-and-schedulers.md`; the loop step by step → `pytorch/nn-and-training/write-a-training-loop.md`; what BatchNorm and Dropout compute → `machine-learning/deep-learning/normalization-and-dropout.md`.

## Problem
A neural network holds three kinds of tensors: weights that training changes, running numbers that training updates without gradients (such as BatchNorm's running mean), and scratch values. Python lets you put any of them on an object as an ordinary attribute, and nothing fails at that moment. The failure comes later and silently: a tensor stays on the old device (CPU, the central processing unit, or a GPU, a graphics processing unit) or the old dtype (data type, such as `float32`), a value is absent from the saved state, a checkpoint loads "successfully" with half its keys ignored, or validation runs with layers still in training mode. Each of these comes from one question: did the module register this piece of state, and which switch (mode or gradient recording) did you actually flip?

## Mental model
**Analogy:** a module is a labelled cabinet. Every drawer that holds a `Parameter`, a buffer or another cabinet is written into the cabinet's inventory; a loose sheet of paper left on top (a plain tensor attribute, or modules kept in a Python list) is not. The `state_dict` is the inventory list with dotted drawer names such as `lin.weight`; it points at the drawers' contents and does not photocopy them. `train()` / `eval()` is one switch on the cabinet that only some drawers react to. No-grad mode is a different switch on a different machine, the autograd recorder: it decides whether operations are written down for the backward pass.

**Artifact:** the module used in the lab, with one line per way of storing state.
```python
class M(nn.Module):
    def __init__(self):
        super().__init__()
        self.lin = nn.Linear(2, 2)                                   # submodule: registered
        self.register_buffer("running", torch.zeros(2))              # persistent buffer
        self.register_buffer("scratch", torch.zeros(2), persistent=False)  # non-persistent buffer
        self.plain = torch.zeros(2)                                  # plain tensor: not registered
        self.layers_list = [nn.Linear(2, 2)]                         # Python list: not registered
        self.layers_ok = nn.ModuleList([nn.Linear(2, 2)])            # registered
```

| Term | Plain meaning | Where you see it |
|---|---|---|
| `Module` | A building block that owns state and a computation | `class M(nn.Module)` |
| `Parameter` | A tensor the module declares as learnable | `nn.Parameter(torch.randn(3))`, `lin.weight` |
| Buffer | A tensor that is part of the module's state but is not learned | `register_buffer("running", …)`, BatchNorm's `running_mean` |
| Persistent / non-persistent | Whether the buffer is written into the `state_dict` | `persistent=False` |
| `state_dict` | The name-to-tensor inventory of the module tree | `m.state_dict()["lin.weight"]` |
| Training / evaluation mode | The boolean `training` flag each module reads | `m.train()`, `m.eval()` |
| No-grad mode | Autograd stops recording operations | `with torch.no_grad():` |

## How it works
1. **The base class.** `torch.nn.Module` is the base class for all neural network modules, and your models should subclass it ✅[^mod]. `forward()` defines the computation performed at every call and should be overridden by all subclasses ✅[^mod].
2. **Registration by assignment.** The parent class's `__init__()` must be called before a child is assigned ✅[^mod]. A submodule assigned as a regular attribute is registered, and its parameters are converted too when you call `to()` ✅[^mod]. A `Parameter` assigned as a module attribute is added to the module's parameters automatically and appears in the `parameters()` iterator; assigning a plain `Tensor` has no such effect ✅[^param].
3. **Registration by name.** `register_parameter('param2', …)` and `register_buffer('buffer1', …, persistent=True)` are the string-based ways. Registering `None` reserves the attribute name and keeps the entry out of the `state_dict` ✅[^notes].
4. **Three kinds of state.** Parameters are the learnable part and are in the `state_dict`; persistent buffers are non-learnable and in the `state_dict`; non-persistent buffers are non-learnable and left out of it ✅[^notes]. Buffers are persistent by default, and being absent from the `state_dict` is the only difference of a non-persistent buffer ✅[^mod]. Both kinds of buffer follow model-wide device and dtype changes applied with `to()` ✅[^notes].
5. **`state_dict()`.** It returns a dictionary with references to the whole state of the module: parameters and persistent buffers, keyed by their names, without the entries set to `None` ✅[^mod]. The returned object is a shallow copy that holds references to the module's parameters and buffers ✅[^mod].
6. **`load_state_dict(state_dict, strict=True, assign=False)`.** It copies parameters and buffers from the dictionary into the module and its descendants. With `strict=True` the keys must exactly match the keys of the module's own `state_dict()` ✅[^mod]. It returns a `NamedTuple` with `missing_keys` (expected by the module, absent from the dictionary) and `unexpected_keys` (present in the dictionary, not expected by the module) ✅[^mod]. It raises `RuntimeError` when a parameter or buffer registered as `None` has a key in the dictionary ✅[^mod].
7. **`assign`.** With `assign=False` the properties of the module's current tensors are kept; with `assign=True` those of the dictionary's tensors are kept, except `requires_grad` of a `Parameter`, which keeps the module's value ✅[^mod]. With `assign=True` the optimizer must be created after the call to `load_state_dict`, unless `get_swap_module_params_on_conversion()` is `True` ✅[^mod].
8. **Calling the module.** Call the module instance, not `forward()`: the call runs the registered hooks (functions attached to a module that run around its forward or backward pass), while calling `forward()` directly silently ignores them ✅[^mod]. Forward hooks (`register_forward_pre_hook()`, `register_forward_hook()`) are called just before and just after `forward`; backward hooks (`register_full_backward_pre_hook()`, `register_full_backward_hook()`) are called during the backward pass ✅[^notes].
9. **The mode flag.** The `training` attribute, a `bool`, tells which mode a module is in; `train(mode=True)` sets it and `eval()` is equivalent to `self.train(False)` ✅[^mod]. Both have an effect only on certain modules, such as Dropout and BatchNorm ✅[^mod]. Modules default to training mode ✅[^notes]. A module reads the flag in its own `forward`: the Modules note's `ModalModule` adds a constant only when `self.training` is true ✅[^notes].
10. **What BatchNorm does with the flag.** By default `BatchNorm2d` keeps running estimates of its mean and variance during training, with a momentum of `0.1`, and uses them for normalization during evaluation ✅[^bn].
11. **Mode versus gradient recording.** Functionally, `module.eval()` is completely orthogonal to no-grad mode and inference mode, which the same note calls the extreme version of no-grad mode ✅[^autograd]. Evaluation mode is not a mechanism to locally disable gradient computation; computations in no-grad mode are never recorded in the backward graph ✅[^autograd]. You are responsible for calling `model.eval()` and `model.train()` if the model relies on modules such as `torch.nn.Dropout` and `torch.nn.BatchNorm2d`, and the note recommends always using `model.train()` when training and `model.eval()` when evaluating, even if you are not sure the model has training-mode specific behaviour ✅[^autograd].

## Worked example
One lab run of the module `M` from the Mental model (script `p03_nn.py`, output `out/p03_nn.txt`), followed top to bottom. Every value below was printed by that run ✅[^lab].

**1. What got registered.** `list(m.state_dict().keys())` printed:
```text
state_dict keys: ['running', 'lin.weight', 'lin.bias', 'layers_ok.0.weight', 'layers_ok.0.bias']
parameter count: 4
```
The non-persistent `scratch`, the plain tensor `plain` and the layer inside the Python list are absent, and the list's layer contributes no parameters (4 = weight and bias of `lin` and of `layers_ok.0`) ✅[^lab].

**2. What follows a dtype change.** After `m.double()` the run printed:
```text
after .double(): lin torch.float64 | buffer torch.float64 | plain torch.float32 | list layer torch.float32
```
The registered submodule and buffer changed; the plain tensor and the list's layer stayed `float32` ✅[^lab].

**3. Loading a dictionary with one key missing and one extra.** The script deleted `running` from a `state_dict` and added `extra`. The default strict load raised, and the non-strict load returned the two lists ✅[^lab]:
```text
strict RuntimeError: Error(s) in loading state_dict for M: Missing key(s) in state_dict: "running". Unexpected key(s) in state_dict: "extra".
strict=False returns: _IncompatibleKeys(missing_keys=['running'], unexpected_keys=['extra'])
```

**4. Mode on Dropout.** `nn.Dropout(0.5)` on eight ones printed `[0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 2.0, 2.0]` in training mode and `[1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0]` after `eval()` ✅[^lab].

**5. Mode on BatchNorm.** `nn.BatchNorm1d(1)` on the batch `[[1.], [3.]]` (mean 2) ✅[^lab]:

| Call | Output | Module state after it |
|---|---|---|
| training mode | `[-0.9999949932098389, 0.9999949932098389]` | `running_mean: 0.20000000298023224`, `num_batches_tracked: 1` |
| after `eval()` | `[0.7628, 2.6697]` | not printed |
| `train()` again, inside `torch.no_grad()` | not printed | `running_mean = 0.38` |

The same input gave two different outputs depending on the mode, and the running mean moved from 0.2 to 0.38 inside `no_grad()` ✅[^lab].

**6. Mode versus gradients.** `nn.Linear(1, 1).eval()(torch.ones(1)).requires_grad` printed `True`: in that run the output of a module in evaluation mode still required grad ✅[^lab].

**7. The dictionary holds references.** After `sd = lin.state_dict()` and an in-place `lin.weight.add_(1)` under `no_grad()`, the run printed `saved-in-memory state_dict changed with the model: True` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `model.eval()` forgotten before validation or inference | BatchNorm keeps updating its running statistics, now with validation data, and Dropout keeps dropping activations ✅[^autograd][^f-eval] | The module is still in training mode: avoiding that update is the autograd note's own example of why to call `eval()` ✅[^autograd], and a forum answer says that during eval Dropout is deactivated and just passes its input, and that during training it drops activations ✅[^f-eval] |
| "`model.eval()` turns off gradients" | It does not: in the lab run the output of a module in evaluation mode had `requires_grad` `True` ✅[^lab] | Evaluation mode is in the autograd note only because it is sometimes confused with a gradient switch ✅[^autograd]. The official tutorial wraps its test loop in `torch.no_grad()`, which also serves to reduce unnecessary gradient computations and memory usage ✅[^tut-opt]; a forum answer adds that `no_grad` speeds up computations ✅[^f-eval] |
| "`torch.no_grad()` also disables Dropout" | It does not; in the lab run BatchNorm's running mean still moved from 0.2 to 0.38 inside `no_grad()` ✅[^lab] | A forum answer to exactly this question: `no_grad` works with the autograd engine, while `eval()` changes the state of an `nn.Module` ✅[^f-eval]. Use both |
| A plain tensor attribute on a module | It is not part of the model: in a forum case such a tensor stayed on the CPU while the weights went to the GPU (device `cuda`) ✅[^f-buffer]; in the lab run it stayed `float32` after `m.double()` and was absent from the `state_dict` ✅[^lab] | Only a `Parameter` is added automatically ✅[^param], and `state_dict()` holds only parameters and persistent buffers ✅[^mod]. The forum answer: use `register_buffer` ✅[^f-buffer]; `persistent=False` keeps it out of the `state_dict` while it still follows `to()` ✅[^notes] |
| Submodules kept in a Python list | In the lab run the list's layer had no keys in the `state_dict`, added no parameters and kept `float32` after `m.double()`; the same layer in `nn.ModuleList` was registered ✅[^lab] | Lab observation only; the saved pages state registration for submodules assigned as attributes, not for lists |
| `strict=False` to "make a checkpoint load" | Parameters not included by name are simply not loaded and unused keys are ignored ✅[^f-strict]. One user got no error, yet the model performed as if never trained; the strict load showed missing keys, whose `module.` prefix had been added by `nn.DataParallel` ✅[^f-dp] | The names must be right, or the keys renamed by hand ✅[^f-strict]. Use `strict=False` only if you are sure the missing or unexpected keys can be ignored ✅[^f-dp], and read the returned `missing_keys` and `unexpected_keys` ✅[^mod] |
| "BatchNorm always uses running statistics in eval mode" | True for the default only: with `track_running_stats=False`, `BatchNorm2d` keeps no running estimates and uses batch statistics during evaluation as well ✅[^bn] | A forum answer states the default case (saved statistics instead of batch data in eval mode) without the exception ✅[^f-eval] |
| A `Parameter` created inside `torch.no_grad()` | It still has `requires_grad=True` ✅[^param] | The no-grad context does not affect the default of `Parameter` creation ✅[^param] |
| Editing a tensor taken from `state_dict()`, or keeping it as a "backup" | It is the model's own tensor: in the lab run the kept dictionary changed when the weight was changed in place ✅[^lab] | The dictionary is a shallow copy with references ✅[^mod] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `nn.Parameter` | Returned by `parameters()`, in the `state_dict` ✅[^param][^notes] | It is learnable state: wrong for running statistics or constants |
| Persistent buffer (default) | Follows `to()`, in the `state_dict` ✅[^notes] | Every checkpoint must contain its key under a strict load ✅[^mod] |
| Non-persistent buffer | Follows `to()`, not in the `state_dict` ✅[^notes] | Its value is not saved; the module must rebuild it |
| Plain tensor attribute | Nothing to declare | Not added to the module's parameters ✅[^param]; in the lab run it kept `float32` after `m.double()` and was absent from the `state_dict` ✅[^lab] |

## Takeaways
- Store every tensor that must move, be saved or be trained with the model as a `Parameter` (learned) or with `register_buffer` (not learned), not as a plain attribute; a plain attribute fits only temporary values the model may lose. [rule-candidate]
- Keep child modules in attributes, `nn.ModuleList` or other `nn` containers, not in Python lists.
- Load with the default `strict=True`; when you must pass `strict=False`, read the returned `missing_keys` and `unexpected_keys`. [rule-candidate]
- Evaluate with both `model.eval()` and `torch.no_grad()`: the first changes layer behaviour, the second stops gradient recording. [rule-candidate]
- Call `model(x)`, not `model.forward(x)`, so that hooks run.
- A `state_dict()` result is not a snapshot; it references the live tensors.

## Verification status
- Verified: 71 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p03_nn.txt` holds this run. [^lab]
- [Module (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.Module.html) — PyTorch Foundation, 2026. Rank 1. Backs: base class, registration by assignment, buffers, `state_dict`, `load_state_dict`, `assign`, `train`/`eval`, calling the instance. [^mod]
- [Modules (PyTorch 2.15 notes)](https://docs.pytorch.org/docs/2.15/notes/modules.html) — PyTorch Foundation, 2026. Rank 1. Backs: string-based registration, the three kinds of state, buffers and `to()`, hooks, default training mode, `ModalModule`. [^notes]
- [Parameter (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parameter.Parameter.html) — PyTorch Foundation, 2026. Rank 1. Backs: automatic registration of a `Parameter`, none for a plain `Tensor`, `requires_grad` under no-grad. [^param]
- [Autograd mechanics (PyTorch 2.15 notes)](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch Foundation, 2026. Rank 1. Backs: evaluation mode versus no-grad and inference mode, the responsibility to call `eval()` and `train()`. [^autograd]
- [BatchNorm2d (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.BatchNorm2d.html) — PyTorch Foundation, 2026. Rank 1. Backs: running estimates, momentum `0.1`, `track_running_stats=False`. [^bn]
- [Optimizing Model Parameters (PyTorch Tutorials 2.15.0)](https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html) — PyTorch Foundation, 2026. Rank 1. Backs: Edge cases, the test loop under `torch.no_grad()`. [^tut-opt]
- [model.eval() vs with torch.no_grad()](https://discuss.pytorch.org/t/model-eval-vs-with-torch-no-grad/19615) — PyTorch Forums, 2018. Rank 6. Backs: Edge cases, Dropout and BatchNorm in eval mode, `no_grad` versus `eval()`. [^f-eval]
- [Why model.to(device) wouldn't put tensors on a custom layer to the same device?](https://discuss.pytorch.org/t/why-model-to-device-wouldnt-put-tensors-on-a-custom-layer-to-the-same-device/17964) — PyTorch Forums, 2018. Rank 6. Backs: Edge cases, the plain tensor left on the CPU. [^f-buffer]
- [Strict=false in load_stat_dict](https://discuss.pytorch.org/t/strict-false-in-load-stat-dict/81025) — PyTorch Forums, 2020. Rank 6. Backs: Edge cases, what `strict=False` skips. [^f-strict]
- [Very bad performance after loading from pth file](https://discuss.pytorch.org/t/very-bad-performance-after-loading-from-pth-file/190092) — PyTorch Forums, 2023. Rank 6. Backs: Edge cases, the `module.` prefix case. [^f-dp]

## Related
- `pytorch/nn-and-training/optimizers-and-schedulers.md` — optimizer, scheduler and `torch.nn.init` lookup.
- `pytorch/nn-and-training/write-a-training-loop.md` — the loop that uses these modes, step by step.
- `pytorch/nn-and-training/nn-and-training-deep-dive.md` — the full investigation this doc was distilled from.
- `machine-learning/deep-learning/normalization-and-dropout.md` — BatchNorm and Dropout maths in train versus eval.
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — the backward pass in theory.
- `python/classes/` — classes, `__call__` and attribute assignment.
