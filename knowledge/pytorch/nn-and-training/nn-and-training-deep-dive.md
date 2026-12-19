---
schema: deep-dive/v1
topic: pytorch/nn-and-training
status: verified
applies-to: ["PyTorch 2.15"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: pytorch/nn-and-training/modules-parameters-and-buffers.md, on: 2026-12-16 }
  - { path: pytorch/nn-and-training/optimizers-and-schedulers.md, on: 2026-12-16 }
  - { path: pytorch/nn-and-training/write-a-training-loop.md, on: 2026-12-16 }
tags: [pytorch, torch.nn, Module, Parameter, buffer, state_dict, nn.init, train, eval, optimizer, zero_grad, lr_scheduler, training-loop]
ranked-sources: true
---

# PyTorch `torch.nn` modules and the training loop: parameters, buffers, `state_dict`, modes, optimizers and schedulers

## Summary
**TL;DR:** A PyTorch model is an `nn.Module` tree whose parameters and persistent buffers make up its `state_dict`, and `train()` / `eval()` switch a mode that only some modules (Dropout, BatchNorm) react to and that does not turn off gradients ✅[^mod][^autograd]. A correct step clears the gradients, runs forward and `loss.backward()`, then `optimizer.step()`, and only after that `scheduler.step()` ✅[^optim]. Section 6 lists what goes wrong when `eval()` or `zero_grad()` is forgotten or the scheduler steps first, each with its harm and its fix.
**Use this when:** you write or review a PyTorch training or evaluation loop; you register state on a custom module; you load a `state_dict` into a changed model; you combine or restore learning-rate schedulers; you wonder why validation scores, gradients or learning rates look wrong.
**Depth:** PyTorch 2.15 (`docs.pytorch.org/docs/2.15`, source at tag `v2.15.0`): `Module` registration, hooks and `forward` vs calling the instance; parameters vs persistent and non-persistent buffers; `state_dict` / `load_state_dict` (`strict`, `assign`, return value, errors); default initialization vs `torch.nn.init`; training vs evaluation mode and how it differs from no-grad and inference mode; `Optimizer` construction, parameter groups, `zero_grad(set_to_none)`, `step(closure)`, optimizer `state_dict`; `LRScheduler` order, chaining, `SequentialLR`, `ChainedScheduler`, `ReduceLROnPlateau`, per-batch schedulers, restore order. Theory (backpropagation, what SGD or Adam compute, BatchNorm maths) is linked under Related, not repeated.

## 1. Mental model

**The problem.** A neural network has learnable numbers (weights), non-learnable running numbers (such as BatchNorm's running mean), sub-networks inside sub-networks, and layers that must act differently in training and in evaluation. Training it means repeating "compute a loss, compute gradients, update the weights" many times while the learning rate changes over time. PyTorch splits this into three objects: the module (the model and its state), the optimizer (the update rule) and the learning-rate scheduler (the dial on the update rule).

**The thesis.** Every model should subclass `torch.nn.Module`, the base class for all neural network modules ✅[^mod]. Modules are building blocks of stateful computation, tightly integrated with autograd, and easy to save, restore and move between CPU and GPU devices ✅[^notes]. The optimizer object holds the current state and updates the parameters from the computed gradients, and learning-rate scheduling should be applied after the optimizer's update ✅[^optim].

**Analogy.** A module is a labelled cabinet: each drawer (attribute) holding a `Parameter`, a buffer or another cabinet is recorded in the cabinet's inventory, while a loose sheet of paper (a plain tensor attribute) is not. The `state_dict` is the inventory list with dotted drawer names (`linear.weight`) that points at the drawers' contents rather than copying them. `train()` / `eval()` is one switch on the cabinet that only some drawers react to. The optimizer is a worker holding a list of drawers to adjust; the scheduler is a foreman who sets how big a step the worker takes, and speaks after the worker has moved, not before.

**Scope.** This doc covers the module, state, mode, optimizer and scheduler contracts that PyTorch 2.15 documents. It treats `state_dict` as a module and optimizer concept only; saving files (`torch.save`, `torch.load`), device moves in depth, mixed precision, `DataLoader` and distributed training belong to other docs.

## 2. Concept architecture

- **`Module`**: modules can contain other modules, nested in a tree, and a submodule assigned as a regular attribute is registered; the Modules note calls these nested modules "children" or "submodules" ✅[^mod][^notes].
- **`forward()`**: defines the computation performed at every call, and should be overridden by all subclasses ✅[^mod].
- **Hooks**: forward hooks (`register_forward_pre_hook()`, `register_forward_hook()`) are called just before and just after `forward`, and backward hooks (`register_full_backward_pre_hook()`, `register_full_backward_hook()`) are called during the backward pass ✅[^notes].
- **`Parameter`**: a kind of `Tensor` that is considered a module parameter; assigned as a `Module` attribute it is added to the module's parameters automatically, while assigning a plain `Tensor` has no such effect ✅[^param].
- **Buffers**: non-learnable state; the Modules note sorts module state into parameters (learnable, in the `state_dict`), persistent buffers (in the `state_dict`) and non-persistent buffers (left out of it) ✅[^notes].
- **`state_dict`**: a dictionary with references to the whole state of the module, parameters and persistent buffers, keyed by their names ✅[^mod].
- **`torch.nn.init`**: functions intended to initialize parameters, which all run in `torch.no_grad()` mode and are not taken into account by autograd ✅[^init].
- **Training and evaluation mode**: the `training` attribute (a `bool`) tells which mode a module is in, and `train(mode=True)` / `eval()` set it ✅[^mod].
- **`Optimizer` and parameter groups**: an optimizer is built from an iterable of parameters, or of dicts that each define a separate parameter group with a `params` key and its own options ✅[^optim].
- **`LRScheduler`**: the base class for all learning-rate schedulers, whose subclasses implement `get_lr` and may override `step`; `SequentialLR` and `ChainedScheduler` combine other schedulers, and `ReduceLROnPlateau` reduces the rate when a metric has stopped improving ✅[^lrs].

## 3. How it works

### 3.1 Registration
1. The parent class's `__init__()` must be called before a child is assigned; submodules assigned as attributes are then registered, and their parameters are converted too when `to()` is called ✅[^mod].
2. `register_parameter('param2', …)` and `register_buffer('buffer1', …, persistent=True)` are the string-based ways, and registering `None` reserves the attribute name while keeping it out of the `state_dict` ✅[^notes].

### 3.2 A call
One should call the module instance rather than `forward()`, because the call runs the registered hooks while calling `forward()` directly silently ignores them ✅[^mod].

### 3.3 Modes
`eval()` is equivalent to `self.train(False)`, and both `train()` and `eval()` have an effect only on certain modules, such as Dropout and BatchNorm ✅[^mod]. A module reads the flag in its own `forward`: the note's `ModalModule` adds a constant only when `self.training` is true ✅[^notes]. Functionally, `module.eval()` is completely orthogonal to no-grad mode and inference mode ✅[^autograd].

### 3.4 State dict
`state_dict()` returns a shallow copy with references to the parameters and buffers, and `load_state_dict(state_dict, strict=True, assign=False)` copies parameters and buffers into the module and its descendants, where `strict=True` requires the keys to exactly match the module's own `state_dict()` keys ✅[^mod].

### 3.5 One optimizer step
1. `optimizer.zero_grad()` resets the gradients, and its default `set_to_none=True` sets them to `None` instead of zero ✅[^optpy].
2. `loss.backward()` deposits the gradients; gradients by default add up, so the tutorial zeroes them explicitly at each iteration ✅[^tut-opt].
3. `optimizer.step()` updates the parameters once the gradients are computed, and algorithms such as Conjugate Gradient and LBFGS instead take `step(closure)`, where the closure should clear the gradients, compute the loss and return it ✅[^optim].

### 3.6 How the scheduler notices a wrong order
1. Creating a scheduler overwrites the optimizer's `param_group["lr"]` values; the constructor wraps `optimizer.step` so that a call sets a flag on the optimizer, then runs an initial `step()` itself ✅[^lrs].
2. On the first `scheduler.step()` call after that, if the flag is not set, a `UserWarning` says to call `optimizer.step()` before `lr_scheduler.step()` or PyTorch skips the first value of the schedule; if `optimizer.step` was replaced after the scheduler was created, a different `UserWarning` fires ✅[^lrs].

## 4. Worked examples

### 4.1 A custom module and its output
The Modules note builds a linear layer by hand, and calling `MyLinear(4, 3)` on `torch.randn(4)` prints `tensor([-0.3037, -1.0413, -4.2057], grad_fn=<AddBackward0>)` ✅[^notes]:

```python
class MyLinear(nn.Module):
    def __init__(self, in_features, out_features):
        super().__init__()
        self.weight = nn.Parameter(torch.randn(in_features, out_features))
        self.bias = nn.Parameter(torch.randn(out_features))
    def forward(self, input):
        return (input @ self.weight) + self.bias
```

### 4.2 What lands in a `state_dict`
The note's `StatefulModule` registers parameters, a `ParameterList`, a `ParameterDict`, a persistent `buffer1`, a non-persistent `buffer2`, `param3 = None`, `buffer3 = None` and an `nn.Linear(2, 3)`, and its printed `state_dict` holds `param1`, `param2`, `buffer1`, `param_list.0` to `param_list.2`, `param_dict.bar`, `param_dict.foo`, `linear.weight` and `linear.bias`, without `buffer2`, `param3` or `buffer3` ✅[^notes].

### 4.3 The tutorial training and test loops, with output
The "Optimizing Model Parameters" tutorial (PyTorch Tutorials 2.15.0) has a `train_loop` that calls `model.train()`, then per batch runs the model, the loss, `loss.backward()`, `optimizer.step()` and `optimizer.zero_grad()`, and a `test_loop` that calls `model.eval()` and evaluates under `torch.no_grad()` ✅[^tut-opt]. With `learning_rate = 1e-3`, `batch_size = 64` and 10 epochs, the first printed loss is `2.304587`, epoch 1 ends at `Accuracy: 48.8%, Avg loss: 2.151950` and epoch 10 at `Accuracy: 70.6%, Avg loss: 0.791558` ✅[^tut-opt].

### 4.4 Train and validation phases with a per-epoch scheduler
The transfer-learning tutorial runs a `train` and a `val` phase each epoch with `model.train()` or `model.eval()`, calls `optimizer.zero_grad()` first in each batch, runs forward under `torch.set_grad_enabled(phase == 'train')`, calls `backward()` and `optimizer.step()` only when training, and calls `scheduler.step()` once per epoch after the training batches, with `StepLR(step_size=7, gamma=0.1)` on `SGD(lr=0.001, momentum=0.9)` ✅[^tut-tl].

### 4.5 Per-layer learning rates and no weight decay on biases
```python
optim.SGD([
    {'params': model.base.parameters(), 'lr': 1e-2},
    {'params': model.classifier.parameters()}
], lr=1e-3, momentum=0.9)
```
Here `model.base` uses a learning rate of `1e-2`, `model.classifier` keeps the default `1e-3`, and every parameter uses momentum `0.9`; the same page gives a bias-only group `'weight_decay': 0` under a default `weight_decay=1e-2` ✅[^optim].

### 4.6 `SequentialLR` values, epoch by epoch
With an optimizer at `lr = 0.05`, `ConstantLR(factor=0.1, total_iters=20)` then `ExponentialLR(gamma=0.9)` with `milestones=[20]` gives `0.005` at epochs 0 to 2, `0.05` at epoch 20, `0.045` at epoch 21 and `0.0405` at epoch 22 ✅[^lrs].

### 4.7 Custom initialization with `apply`
The note defines `init_weights` under `@torch.no_grad()`, which calls `nn.init.xavier_normal_` on each `nn.Linear` weight and fills its bias with `0.0`, and applies it to every submodule with `dynamic_net.apply(init_weights)` ✅[^notes].

## 5. Reference & invariants

### 5.1 Module and state
| Item | Value or rule |
|---|---|
| `register_buffer(name, tensor, persistent=True)` | Buffers are persistent by default, and the only difference of a non-persistent buffer is that it is not part of the module's `state_dict` ✅[^mod] |
| Buffers and `to()` | Both persistent and non-persistent buffers are affected by model-wide device and dtype changes applied with `to()` ✅[^notes] |
| `load_state_dict` contract | Defaults `strict=True` and `assign=False`; returns a `NamedTuple` of `missing_keys` (expected but absent) and `unexpected_keys` (present but not expected); raises `RuntimeError` when a parameter or buffer registered as `None` has a key in the `state_dict` ✅[^mod] |
| `assign` | `False` keeps the properties of the module's current tensors and `True` those of the state dict's tensors, except `requires_grad` of a `Parameter`, which keeps the module's value ✅[^mod] |
| `Parameter(data=None, requires_grad=True)` | `torch.no_grad()` does not affect the default: a `Parameter` created in no-grad mode still has `requires_grad=True` ✅[^param] |

### 5.2 Initialization
| Item | Value or rule |
|---|---|
| Built-in default | Parameters and floating-point buffers of `torch.nn` modules are initialized at instantiation as 32-bit floats on the CPU, with a scheme determined per module type ✅[^notes] |
| `nn.Linear` | `weight` has shape `(out_features, in_features)`, and `weight` and `bias` (when `bias=True`, the default) are drawn from U(−√k, √k) with k = 1/`in_features` ✅[^linear] |
| Names | `xavier_uniform_(tensor, gain=1.0, generator=None)` is also known as Glorot initialization, and `kaiming_uniform_(tensor, a=0, mode='fan_in', nonlinearity='leaky_relu', generator=None)` as He initialization ✅[^init] |
| Kaiming options | `'fan_in'` (default) preserves the magnitude of the variance of the weights in the forward pass and `'fan_out'` in the backward pass; `nonlinearity` is recommended only with `'relu'` or `'leaky_relu'` (default) ✅[^init] |
| Where to call `torch.nn.init` | Module writers: only on parameters and buffers within the module's constructor, which is only required to use `skip_init()` ✅[^notes] |

### 5.3 Modes
- You are responsible for calling `model.eval()` and `model.train()` if the model relies on modules such as `torch.nn.Dropout` and `torch.nn.BatchNorm2d`, and it is recommended to always use `model.train()` when training and `model.eval()` when evaluating, even if you are not sure the model has training-mode specific behaviour ✅[^autograd].
- Modules default to training mode, and in general they should be in training mode during training and only switched to evaluation mode for inference or evaluation ✅[^notes].
- By default `BatchNorm2d` keeps running estimates of mean and variance during training (momentum `0.1`) and uses them for normalization during evaluation; with `track_running_stats=False` it keeps none and uses batch statistics during evaluation as well ✅[^bn].

### 5.4 Optimizer
| Item | Value or rule |
|---|---|
| Construction | An iterable of `Parameter`s or of `(str, Parameter)` tuples, which need a deterministic ordering consistent between runs (sets and iterators over dictionary values do not qualify) ✅[^optim] |
| Parameter groups | Each dict should contain a `params` key, other keys should match the optimizer's keyword arguments, and keyword options are used as defaults in the groups that did not override them ✅[^optim] |
| `zero_grad(set_to_none=True)` | In general a lower memory footprint and a modest performance gain, but `.grad` is guaranteed to be `None` after backward for parameters that received no gradient, and optimizers skip the step for a `None` gradient while they step with a zero gradient ✅[^optpy] |
| `state_dict()` | Two entries: `state` (per-parameter state keyed by parameter id, without the parameters themselves) and `param_groups` (each group's options, such as learning rate and weight decay, and its parameter IDs) ✅[^optpy] |
| `load_state_dict()` | Zips saved parameter IDs with the current groups' parameters in order, without additional verification, and raises `ValueError` when the number of groups or a group's size differs ✅[^optpy] |

### 5.5 Schedulers
- Learning-rate scheduling should be applied after the optimizer's update; before PyTorch 1.1.0 the scheduler was expected to be called first, and 1.1.0 changed this in a BC-breaking (backward-compatibility-breaking) way ✅[^optim].
- Most schedulers can be called back-to-back ("chaining schedulers"), each applied to the learning rate the previous one produced, and `ChainedScheduler` calls the `step()` of each chained scheduler consecutively in one `step()` call ✅[^optim][^lrs].
- `SequentialLR(optimizer, schedulers, milestones, last_epoch=-1)` raises `ValueError` unless there is exactly one fewer milestone than schedulers, and both `SequentialLR` and `ChainedScheduler` raise `ValueError` for a `ReduceLROnPlateau` because its `step` requires extra arguments ✅[^lrs].
- `ReduceLROnPlateau` defaults to `mode='min'`, `factor=0.1`, `patience=10`, `threshold=1e-4`, `cooldown=0`, `min_lr=0` and `eps=1e-8`, and its `step(val_loss)` should be called after validation ✅[^lrs].
- `CyclicLR` and `OneCycleLR` change the learning rate after every batch, so their `step` should be called after each training batch, and `OneCycleLR` is not chainable ✅[^lrs].
- Restore order: initialize the scheduler before calling the optimizer's `load_state_dict`, because initializing a scheduler overwrites the loaded learning rates; and with `assign=True`, the optimizer must be created after the module's `load_state_dict` unless `get_swap_module_params_on_conversion()` is `True` ✅[^lrs][^mod].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Forgetting `model.eval()` before validation or inference
- **What goes wrong and the harm:** the model stays in training mode, so BatchNorm normalizes with the mini-batch statistics and updates the running statistics it later uses for evaluation with validation data, which the autograd note names as a reason to call `eval()` ✅[^bn][^autograd]. Dropout keeps dropping activations, whereas in eval mode it is deactivated and just passes its input ✅[^f-eval].
- **Do instead:** call `model.eval()` when evaluating and `model.train()` when training (section 5.3), as the tutorial does at the start of its `train_loop` and `test_loop` (section 4.3).

### 6.2 Misconception: "`model.eval()` turns off gradients"
- **Why it is wrong:** evaluation mode is not a mechanism to locally disable gradient computation; it is included in the autograd note only because it is sometimes confused with one, and no-grad mode is what keeps computations out of the backward graph ✅[^autograd].
- **Harm:** with `eval()` alone the evaluation keeps the gradient work that `no_grad()` removes; the tutorial wraps its test loop in `torch.no_grad()` to reduce unnecessary gradient computations and memory usage, and a maintainer adds that it speeds up computations ✅[^tut-opt][^f-eval].
- **Do instead:** use both `model.eval()` and `with torch.no_grad():`, as in section 4.3.

### 6.3 Misconception: "`torch.no_grad()` also disables Dropout"
- **Why it is wrong and the harm:** asked exactly this, a PyTorch maintainer answers that it does not, since `no_grad` works on the autograd engine while `eval()` changes the state of an `nn.Module`; so under `no_grad()` alone, Dropout and BatchNorm keep the training behaviour of section 6.1 ✅[^f-eval][^autograd].
- **Do instead:** call `model.eval()` as well (section 4.3).

### 6.4 Forgetting `optimizer.zero_grad()`
- **What goes wrong and the harm:** each backward pass adds its gradient to the stored one instead of replacing it, so the gradients of successive minibatches mix; the official tutorial says gradients by default add up and zeroes them at each iteration to prevent double-counting ✅[^f-zero][^tut-opt].
- **Example:** in a forum answer, calling `backward()` 5 times on `x.sin()` at `x = 0` without zeroing prints a gradient of 5, and zeroing before each call prints 1 ✅[^f-zero].
- **Where the call goes:** the three official loops place it first in the batch loop, after the loss and before `backward()` (as the module's `net.zero_grad()`), and last after `optimizer.step()`, each between one `optimizer.step()` and the next `backward()` ✅[^optim][^notes][^tut-opt].

### 6.5 Calling `scheduler.step()` before `optimizer.step()`
- **What goes wrong:** calling `scheduler.step()` before the optimizer's update skips the first value of the learning-rate schedule, and PyTorch warns on the first call with "Detected call of `lr_scheduler.step()` before `optimizer.step()`." ✅[^optim][^lrs]
- **Harm:** the docs point to it when results cannot be reproduced after upgrading to PyTorch 1.1.0 ✅[^optim].
- **Do instead:** `optimizer.step()` then `scheduler.step()` (section 5.5).

### 6.6 Per epoch or per batch?
The overview says `LRScheduler` adjusts the learning rate based on the number of epochs, while the `CyclicLR` and `OneCycleLR` docstrings say they change it after every batch ✅[^optim][^lrs]. Both hold: the per-batch rule is specific to those classes, so read each scheduler's docstring before choosing where its `step()` goes.

### 6.7 Building the optimizer before moving the model to the GPU
- **Rank 1 (governs):** `Module.cuda()` makes the associated parameters and buffers different objects, so it should be called before constructing the optimizer if the module will live on the GPU while being optimized ✅[^mod].
- **Rank 6 (losing side, when it may hold):** a 2025 forum answer says parameters are moved in place, so creating the optimizer first should be fine, shows the optimizer's parameters on CUDA after `model.cuda()`, and still recommends finishing model setup before creating the optimizer, especially with model sharding ✅[^f-order25]. It is one observation against the documented contract, which governs.
- **Harm of the wrong order, as stated:** in the worst case the optimizer might not update the passed parameters ✅[^f-order22].

### 6.8 Misconception: "every tensor attribute is part of the model"
- **Why it is wrong:** assigning a plain `Tensor` as a module attribute does not register it; only a `Parameter` is added automatically ✅[^param].
- **Harm:** the tensor is left behind when the module moves (in a forum case it stayed on the CPU while the weights went to CUDA), and since `state_dict()` holds only parameters and persistent buffers, its value is not saved ✅[^f-buffer][^mod].
- **Do instead:** for non-learnable state, use `register_buffer`; `persistent=False` keeps it out of the `state_dict` while it still follows `to()` ✅[^f-buffer][^notes].

### 6.9 Misconception: "`strict=False` is a safe way to load a checkpoint"
- **Why it is wrong:** with `strict=False`, parameters not included by name are simply not loaded and unused keys are ignored, so the naming must be right or the keys renamed by hand ✅[^f-strict].
- **Harm:** one user got no error with `strict=False`, yet the model performed as if never trained; `strict=True` showed the missing keys, which carried a `module.` prefix that `nn.DataParallel` adds ✅[^f-dp].
- **Do instead:** use `strict=False` only if you are sure the missing or unexpected keys can be ignored, and read the `missing_keys` and `unexpected_keys` that `load_state_dict` returns ✅[^f-dp][^mod].

### 6.10 Misconception: "BatchNorm always uses running statistics in eval mode"
A forum answer says BatchNorm uses saved statistics instead of batch data in eval mode, which holds for the default only: with `track_running_stats=False`, `BatchNorm2d` uses batch statistics during evaluation as well ✅[^f-eval][^bn].

## References
- [Module (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.Module.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §1–3, §5.1, §5.5, §6.7–6.9. [^mod]
- [Modules (PyTorch 2.15 notes)](https://docs.pytorch.org/docs/2.15/notes/modules.html) — PyTorch Foundation, 2026. Rank 1. Backs: §1–5, §6.4, §6.8. [^notes]
- [torch.optim (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/optim.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §1–5, §6.4–6.6. [^optim]
- [torch.nn.init (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/nn.init.html) — PyTorch Foundation, 2026. Rank 1. Backs: §2, §5.2. [^init]
- [Parameter (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parameter.Parameter.html) — PyTorch Foundation, 2026. Rank 1. Backs: §2, §5.1, §6.8. [^param]
- [Linear (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.Linear.html) — PyTorch Foundation, 2026. Rank 1. Backs: §5.2. [^linear]
- [Autograd mechanics (PyTorch 2.15 notes)](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch Foundation, 2026. Rank 1. Backs: Summary, §3.3, §5.3, §6.1–6.3. [^autograd]
- [BatchNorm2d (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.BatchNorm2d.html) — PyTorch Foundation, 2026. Rank 1. Backs: §5.3, §6.1, §6.10. [^bn]
- [torch/optim/optimizer.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/optim/optimizer.py) — PyTorch, 2026. Rank 1. Backs: §3.5, §5.4. [^optpy]
- [torch/optim/lr_scheduler.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/optim/lr_scheduler.py) — PyTorch, 2026. Rank 1. Backs: §2, §3.6, §4.6, §5.5, §6.5, §6.6. [^lrs]
- [Optimizing Model Parameters (PyTorch Tutorials 2.15.0)](https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html) — PyTorch Foundation, 2026. Rank 1. Backs: §3.5, §4.3, §6.2, §6.4. [^tut-opt]
- [Transfer Learning tutorial source (pytorch/tutorials)](https://github.com/pytorch/tutorials/blob/5277794075fd393cf24f139ac978f96bc06b5aa3/beginner_source/transfer_learning_tutorial.py) — PyTorch, living. Rank 1. Backs: §4.4. [^tut-tl]
- [model.eval() vs with torch.no_grad()](https://discuss.pytorch.org/t/model-eval-vs-with-torch-no-grad/19615) — PyTorch Forums, 2018. Rank 6. Backs: §6.1–6.3, §6.10. [^f-eval]
- [Why do we need to set the gradients manually to zero in pytorch?](https://discuss.pytorch.org/t/why-do-we-need-to-set-the-gradients-manually-to-zero-in-pytorch/4903) — PyTorch Forums, 2017. Rank 6. Backs: §6.4. [^f-zero]
- [Why model.to(device) wouldn't put tensors on a custom layer to the same device?](https://discuss.pytorch.org/t/why-model-to-device-wouldnt-put-tensors-on-a-custom-layer-to-the-same-device/17964) — PyTorch Forums, 2018. Rank 6. Backs: §6.8. [^f-buffer]
- [What's the proper order of model.to(device) and optim(model.parameters())?](https://discuss.pytorch.org/t/whats-the-proper-order-of-model-to-device-and-optim-model-parameters-thanks/147274) — PyTorch Forums, 2022. Rank 6. Backs: §6.7. [^f-order22]
- [Does the optimizer have to be created after model is moved to the GPU?](https://discuss.pytorch.org/t/does-the-optimizer-have-to-be-created-after-model-is-moved-to-the-gpu/221397) — PyTorch Forums, 2025. Rank 6. Backs: §6.7. [^f-order25]
- [Strict=false in load_stat_dict](https://discuss.pytorch.org/t/strict-false-in-load-stat-dict/81025) — PyTorch Forums, 2020. Rank 6. Backs: §6.9. [^f-strict]
- [Very bad performance after loading from pth file](https://discuss.pytorch.org/t/very-bad-performance-after-loading-from-pth-file/190092) — PyTorch Forums, 2023. Rank 6. Backs: §6.9. [^f-dp]

## Related
- `machine-learning/deep-learning/training-loop-and-debugging.md` — loop anatomy and the debugging playbook, framework-neutral.
- `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` — what SGD, Adam and the schedules compute, and why.
- `machine-learning/deep-learning/activations-and-initialization.md` — Xavier and Kaiming theory, gains.
- `machine-learning/deep-learning/normalization-and-dropout.md` — BatchNorm and Dropout maths in train vs eval.
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — the backward pass in theory.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md`, `machine-learning/deep-learning/distributed-training.md` — out of this doc's scope.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — deterministic runs.
- `python/classes/` — classes, `__call__`, attribute assignment.
