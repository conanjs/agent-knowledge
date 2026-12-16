---
schema: knowledge-doc/v1
type: reference
topic: pytorch/nn-and-training
status: verified
applies-to: ["PyTorch 2.15", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, torch.optim, Optimizer, param_groups, zero_grad, set_to_none, lr_scheduler, SequentialLR, ReduceLROnPlateau, OneCycleLR, torch.nn.init]
derived-from: [pytorch/nn-and-training/nn-and-training-deep-dive.md]
ranked-sources: true
---

# PyTorch optimizers, learning-rate schedulers and `torch.nn.init`

## Summary
**TL;DR:** An optimizer is built from the model's parameters, or from dicts that form parameter groups with their own options; `zero_grad()` clears gradients (to `None` by default) and `step()` applies them ✅[^optim][^optpy]. A learning-rate scheduler is stepped after the optimizer's update: once per epoch in the `torch.optim` page's examples, and after every batch for `CyclicLR` and `OneCycleLR` ✅[^optim][^lrs]. The `torch.nn.init` functions are meant for initializing parameters and run in no-grad mode ✅[^init].
**Use this when:** you need an exact default, signature or call order for `torch.optim`, `torch.optim.lr_scheduler` or `torch.nn.init`; a learning rate, a gradient or a restored checkpoint does not look as expected.
**Not this doc:** what the update rules and schedules compute → `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md`; why Xavier and Kaiming initialization have the form they have → `machine-learning/deep-learning/activations-and-initialization.md`; the loop these calls sit in → `pytorch/nn-and-training/write-a-training-loop.md`.

## Scope
PyTorch 2.15: the `torch.optim` page, the source of `torch/optim/optimizer.py` and `torch/optim/lr_scheduler.py` at tag `v2.15.0`, the `torch.nn.init` page, the `Linear` page and the Modules note. Covered: optimizer construction and parameter groups, `zero_grad`, `step`, optimizer `state_dict`, the scheduler classes the `torch.optim` page lists, where each `step()` goes, combining and restoring schedulers, initialization functions and defaults. Not covered: the per-algorithm options of each optimizer class (`Adam`, `SGD` and the others), stochastic weight averaging (`torch.optim.swa_utils`), and saving state to files.

Four terms used throughout:

| Term | Plain meaning | Concrete form |
|---|---|---|
| Optimizer | The worker that changes the weights from their gradients | `torch.optim.SGD(model.parameters(), lr=0.01)` |
| Parameter group | A subset of parameters with its own options, like one row of a settings sheet | one dict in `optimizer.param_groups`, e.g. `{'params': […], 'lr': 1e-2}` |
| Learning-rate (lr) scheduler | The foreman who changes the size of the worker's step over time | `ExponentialLR(optimizer, gamma=0.9)` |
| Fan-in / fan-out | How many inputs feed one unit of a layer / how many outputs the layer produces | a weight of shape `[fan_out, fan_in]`: for `nn.Linear(100, 50)`, fan-in 100 and fan-out 50 |

## Catalog

### Optimizer construction and parameter groups
| Item | Value or rule |
|---|---|
| `torch.optim.Optimizer(params, defaults)` | Base class for all optimizers ✅[^optim] |
| `params` | An iterable of `Parameter`s, or of named parameters as `(str, Parameter)` tuples ✅[^optim] |
| Ordering of `params` | Must be a collection with a deterministic ordering that is consistent between runs; sets and iterators over the values of dictionaries do not qualify ✅[^optim] |
| Parameter groups | Pass an iterable of dicts instead; each defines a separate group and should contain a `params` key; the other keys should match the optimizer's keyword arguments and become that group's options ✅[^optim] |
| Keyword options next to groups | Used as defaults in the groups that did not override them ✅[^optim] |
| Per-layer learning rate (docs example) | `SGD([{'params': model.base.parameters(), 'lr': 1e-2}, {'params': model.classifier.parameters()}], lr=1e-3, momentum=0.9)`: `model.base` uses `1e-2`, `model.classifier` the default `1e-3`, and momentum `0.9` applies to all parameters ✅[^optim] |
| No weight decay on biases (docs example) | A group `{'params': bias_params, 'weight_decay': 0}` next to `{'params': others}`, under the defaults `weight_decay=1e-2, lr=1e-2` ✅[^optim] |
| `add_param_group(param_group)` | Adds a group to the optimizer's `param_groups`; the docstring names fine-tuning, where frozen layers are made trainable and added as training progresses ✅[^optim][^optpy] |

### `zero_grad`, `step` and optimizer state
| Item | Value or rule |
|---|---|
| `zero_grad(set_to_none=True)` | Resets the gradients; with the default they are set to `None` instead of zero ✅[^optpy] |
| Effect of `set_to_none=True` | In general a lower memory footprint, and it can modestly improve performance; it changes certain behaviours ✅[^optpy] |
| Behaviour changes of `set_to_none=True` | After a backward pass, `.grad` is guaranteed to be `None` for parameters that did not receive a gradient; `torch.optim` optimizers skip the step for a `None` gradient and do the step with a gradient of 0 ✅[^optpy] |
| `step()` | The simplified form supported by most optimizers; it can be called once the gradients are computed, for example by `backward()` ✅[^optim] |
| `step(closure)` | Needed by algorithms such as Conjugate Gradient and LBFGS (limited-memory Broyden–Fletcher–Goldfarb–Shanno), which re-evaluate the function several times; the closure (a function you pass in that recomputes the model) should clear the gradients, compute the loss and return it ✅[^optim] |
| `state_dict()` | Two entries: `state`, saved per parameter without the parameter itself, and `param_groups`, a list of dicts with each group's options (such as learning rate and weight decay) and the IDs of its parameters ✅[^optpy] |
| `load_state_dict(state_dict)` | Zips the saved parameter IDs with the current groups' parameters in order, without additional verification ✅[^optpy] |
| `load_state_dict` errors | `ValueError` when the number of groups differs, or when a group's size differs ✅[^optpy] |

### Scheduler classes listed on the `torch.optim` page
| Class | What the page says it does |
|---|---|
| `LRScheduler` | Base class for all learning-rate schedulers; subclasses implement `get_lr` and may override `step` ✅[^optim][^lrs] |
| `LambdaLR` | Sets the initial learning rate ✅[^optim] |
| `MultiplicativeLR` | Multiplies each group's rate by the factor a given function returns ✅[^optim] |
| `StepLR` | Decays each group's rate by `gamma` every `step_size` epochs ✅[^optim] |
| `MultiStepLR` | Decays each group's rate by `gamma` once the epoch count reaches one of the milestones ✅[^optim] |
| `ConstantLR` | Multiplies each group's rate by a small constant factor ✅[^optim] |
| `LinearLR` | Decays each group's rate by a linearly changing small multiplicative factor ✅[^optim] |
| `ExponentialLR` | Decays each group's rate by `gamma` every epoch ✅[^optim] |
| `PolynomialLR` | Decays each group's rate with a polynomial function over the given `total_iters` ✅[^optim] |
| `CosineAnnealingLR` | Sets each group's rate with a cosine annealing schedule ✅[^optim] |
| `CosineAnnealingWarmRestarts` | Sets each group's rate with a cosine annealing schedule ✅[^optim] |
| `ChainedScheduler` | Chains a list of schedulers: one `step()` call runs the `step()` of each of them consecutively ✅[^optim][^lrs] |
| `SequentialLR` | Holds a list of schedulers called one after another, switching at the milestone points ✅[^optim][^lrs] |
| `ReduceLROnPlateau` | Reduces the rate when a metric has stopped improving ✅[^optim] |
| `CyclicLR` | Sets each group's rate by the cyclical learning rate policy ✅[^optim] |
| `OneCycleLR` | Sets each group's rate by the 1cycle policy ✅[^optim] |

### Where `scheduler.step()` goes
| Scheduler | Call | Source wording |
|---|---|---|
| Any | After `optimizer.step()` | Learning-rate scheduling should be applied after the optimizer's update ✅[^optim] |
| The `torch.optim` page's examples and template | Once per epoch, after that epoch's batches (and after `validate(...)` in the template) | `LRScheduler` adjusts the rate based on the number of epochs ✅[^optim] |
| `ReduceLROnPlateau` | `step(val_loss)` after validation | `step` should be called after `validate()` ✅[^lrs] |
| `CyclicLR` | After each training batch | The policy changes the rate after every batch ✅[^lrs] |
| `OneCycleLR` | After each training batch | The policy changes the rate after every batch; the scheduler is not chainable ✅[^lrs] |

### Combining and restoring schedulers
| Item | Value or rule |
|---|---|
| Chaining | Most schedulers can be called back-to-back; each is applied to the learning rate the previous one produced ✅[^optim] |
| `SequentialLR(optimizer, schedulers, milestones, last_epoch=-1)` | Raises `ValueError` unless the number of schedulers is one more than the number of milestones ✅[^lrs] |
| `ReduceLROnPlateau` inside `SequentialLR` or `ChainedScheduler` | `ValueError`: it is not supported because its `step` requires extra arguments ✅[^lrs] |
| `SequentialLR` example | Optimizer at `lr = 0.05`, `ConstantLR(factor=0.1, total_iters=20)` then `ExponentialLR(gamma=0.9)`, `milestones=[20]`: `0.005` at epochs 0 to 2, `0.05` at epoch 20, `0.045` at epoch 21, `0.0405` at epoch 22 ✅[^lrs] |
| `ReduceLROnPlateau` defaults | `mode='min'`, `factor=0.1` (`new_lr = lr * factor`), `patience=10`, `threshold=1e-4`, `threshold_mode='rel'`, `cooldown=0`, `min_lr=0`, `eps=1e-8` ✅[^lrs] |
| Creating a scheduler | Overwrites the optimizer's `param_group["lr"]` values ✅[^lrs] |
| Restore order | Initialize the scheduler before calling the optimizer's `load_state_dict`, or the loaded learning rates are overwritten ✅[^lrs][^optpy] |
| `LRScheduler.state_dict()` / `load_state_dict()` (the base class; subclasses such as `LambdaLR` and `SequentialLR` override them) | The dictionary has an entry for every variable in the scheduler's `__dict__` that is not the optimizer; loading updates `__dict__` with it ✅[^lrs] |
| Wrong-order detection | The constructor wraps `optimizer.step` so that a call sets a flag on the optimizer; if the flag is not set at the first `scheduler.step()` after construction, a `UserWarning` is issued ✅[^lrs] |

### `torch.nn.init` functions
All of them are intended to initialize parameters, run in `torch.no_grad()` mode and are not taken into account by autograd ✅[^init].

| Function and defaults | Fills the tensor with |
|---|---|
| `calculate_gain(nonlinearity, param=None)` | Nothing: returns the recommended gain value for the given nonlinearity ✅[^init] |
| `uniform_(tensor, a=0.0, b=1.0, generator=None)` | Values drawn from the uniform distribution ✅[^init] |
| `normal_(tensor, mean=0.0, std=1.0, generator=None)` | Values drawn from the normal distribution ✅[^init] |
| `constant_(tensor, val)` | The value `val` ✅[^init] |
| `ones_(tensor)` / `zeros_(tensor)` | The scalar 1 / the scalar 0 ✅[^init] |
| `eye_(tensor)` | The identity matrix, for a 2-dimensional tensor ✅[^init] |
| `dirac_(tensor, groups=1)` | The Dirac delta function, for a 3-, 4- or 5-dimensional tensor ✅[^init] |
| `xavier_uniform_(tensor, gain=1.0, generator=None)` | A Xavier uniform distribution; also known as Glorot initialization ✅[^init] |
| `xavier_normal_(tensor, gain=1.0, generator=None)` | A Xavier normal distribution; also known as Glorot initialization ✅[^init] |
| `kaiming_uniform_(tensor, a=0, mode='fan_in', nonlinearity='leaky_relu', generator=None)` | A Kaiming uniform distribution; also known as He initialization ✅[^init] |
| `kaiming_normal_(tensor, a=0, mode='fan_in', nonlinearity='leaky_relu', generator=None)` | A Kaiming normal distribution; also known as He initialization ✅[^init] |
| `trunc_normal_(tensor, mean=0.0, std=1.0, a=-2.0, b=2.0, generator=None)` | Values drawn from a truncated normal distribution ✅[^init] |
| `orthogonal_(tensor, gain=1, generator=None)` | A (semi) orthogonal matrix ✅[^init] |
| `sparse_(tensor, sparsity, std=0.01, generator=None)` | A sparse matrix, for a 2-dimensional tensor ✅[^init] |

### Initialization defaults and options
| Item | Value or rule |
|---|---|
| Built-in default | Parameters and floating-point buffers of `torch.nn` modules are initialized at instantiation as 32-bit floats on the CPU (central processing unit), with a scheme determined per module type ✅[^notes] |
| `nn.Linear(in_features, out_features, bias=True)` | `weight` has shape `(out_features, in_features)`; `weight` and `bias` (when `bias=True`, the default) are drawn from U(−√k, √k) with k = 1/`in_features` ✅[^linear] |
| Kaiming `mode` | `'fan_in'` (default) preserves the magnitude of the variance of the weights in the forward pass, `'fan_out'` in the backward pass ✅[^init] |
| Kaiming `nonlinearity` | Recommended only with `'relu'` or `'leaky_relu'` (default) ✅[^init] |
| Weight orientation for Kaiming | Fan-in and fan-out are computed assuming the weight is used transposed (`x @ w.T`, `w.shape = [fan_out, fan_in]`); for `x @ w` pass `w.T` ✅[^init] |
| Skipping the default | `torch.nn.utils.skip_init(nn.Linear, 5, 3)` creates the module without the default initialization, to be followed by a custom one such as `nn.init.orthogonal_(m.weight)` ✅[^notes] |
| Module writers | Use `torch.nn.init` functions only on parameters and buffers within the module's constructor; this is only required to use `skip_init()` ✅[^notes] |
| Applying a custom scheme | The Modules note defines `init_weights` under `@torch.no_grad()`, calling `nn.init.xavier_normal_` on each `nn.Linear` weight and filling its bias with `0.0`, and runs it on every submodule with `dynamic_net.apply(init_weights)` ✅[^notes] |

## Lookup notes
- **Forgetting `zero_grad()`.** The official tutorial says gradients by default add up, and zeroes them at each iteration to prevent double-counting ✅[^tut-opt]. A forum answer gives the reason: without zeroing, the gradients of successive minibatches mix; in its example, `backward()` called 5 times on `x.sin()` at `x = 0` leaves a gradient of 5 ✅[^f-zero]. In the lab run, three steps of a `Linear(1, 1)` on a constant input without `zero_grad()` printed `weight.grad over 3 steps without zero_grad: [1.0, 2.0, 3.0]` ✅[^lab].
- **Where `zero_grad()` goes.** The official loops place it in three positions: first in the batch loop ✅[^optim], after the loss and before `backward()` (as the module's `net.zero_grad()`) ✅[^notes], and last, after `optimizer.step()` ✅[^tut-opt]. All three sit between one `optimizer.step()` and the next `backward()`.
- **`None` versus zero after `zero_grad()`.** In the lab run, `lin.weight.grad` printed `None` after `opt.zero_grad()` and `[[0.0, 0.0]]` after `opt.zero_grad(set_to_none=False)` ✅[^lab]. Code that reads `.grad` after clearing must expect `None`.
- **`scheduler.step()` before `optimizer.step()`.** This skips the first value of the schedule, and the docs point to it when results cannot be reproduced after upgrading to PyTorch 1.1.0; before 1.1.0 the scheduler was expected to be called first, and 1.1.0 changed this in a BC-breaking (backward-compatibility-breaking) way ✅[^optim]. In the lab run, `StepLR(opt, step_size=1, gamma=0.1)` on an optimizer at `lr=1.0`, stepped once before any `optimizer.step()`, raised a warning starting "Detected call of `lr_scheduler.step()` before `optimizer.step()`." and `get_last_lr()` printed `[0.1]` ✅[^lab].
- **A second warning exists.** If `optimizer.step` was replaced after the scheduler was created, a different `UserWarning` says `optimizer.step()` seems to have been overridden after the scheduler's initialization ✅[^lrs].
- **Per epoch or per batch.** The overview's epoch wording and the per-batch docstrings of `CyclicLR` and `OneCycleLR` both hold ✅[^optim][^lrs]: the per-batch rule belongs to those classes. A third case: the `step` docstring of `CosineAnnealingWarmRestarts` says it could be called after every batch update ✅[^lrs]. Read a scheduler's docstring before placing its `step()`.
- **Optimizer before or after moving the model to the GPU (graphics processing unit).** Rank 1 governs: `Module.cuda()` makes the associated parameters and buffers different objects, so it should be called before constructing the optimizer if the module will live on the GPU while being optimized ✅[^mod]. Rank 6, the losing side: a 2025 forum answer says parameters are moved in place, so creating the optimizer first should be fine, and prints the optimizer's parameters on CUDA after `model.cuda()`; it still recommends finishing model setup before creating the optimizer ✅[^f-order25]. It is one observation against the documented contract. A 2022 forum answer names the harm of the wrong order: in the worst case the optimizer might not update the passed parameters ✅[^f-order22].
- **An optimizer keeps the tensors it was given.** In the lab run, a `Linear`'s `weight` was replaced by a new `nn.Parameter` after the optimizer was built; after `backward()` and `opt.step()` the run printed `new weight updated by optimizer: False | optimizer still holds old tensor: True` ✅[^lab]. The same applies to `load_state_dict(assign=True)`: the optimizer must be created after it unless `get_swap_module_params_on_conversion()` is `True` ✅[^mod].
- **`nn.Linear` default range, observed.** In the lab run, the weights of `nn.Linear(100, 50)` printed `weight min/max -0.1000 0.1000, 1/sqrt(fan_in)=0.1000`, inside the documented bound √(1/100) = 0.1 ✅[^lab].
- **Parameter names in an optimizer state.** `load_state_dict()` stores the optional `param_names` of a loaded state, but loading is still done by order; to use the names, a custom `register_load_state_dict_pre_hook` is needed ✅[^optim].

## Takeaways
- Call `optimizer.step()` before `scheduler.step()`, and place the scheduler call per epoch or per batch as that scheduler's docstring says. [rule-candidate]
- Clear gradients once per batch, anywhere between `optimizer.step()` and the next `backward()`. [rule-candidate]
- Finish building and moving the model, then create the optimizer, then the scheduler. [rule-candidate]
- When restoring a checkpoint, create the scheduler before loading the optimizer's state.
- Give the optimizer its parameters in a collection whose order is the same in every run, such as `model.parameters()` or a list; not a set or an iterator over a dictionary's values.
- Use parameter groups for per-layer learning rates or to exempt biases from weight decay, with shared options as keyword defaults.

## Verification status
- Verified: 91 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p03_nn.txt` holds this run. [^lab]
- [torch.optim (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/optim.html) — PyTorch Foundation, 2026. Rank 1. Backs: optimizer construction, parameter groups, `step`, the scheduler list, call order, chaining, the 1.1.0 change. [^optim]
- [torch/optim/optimizer.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/optim/optimizer.py) — PyTorch, 2026. Rank 1. Backs: `zero_grad`, `state_dict`, `load_state_dict`, `add_param_group`. [^optpy]
- [torch/optim/lr_scheduler.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/optim/lr_scheduler.py) — PyTorch, 2026. Rank 1. Backs: `LRScheduler`, `SequentialLR`, `ChainedScheduler`, `ReduceLROnPlateau`, `CyclicLR`, `OneCycleLR`, the warnings, restore order. [^lrs]
- [torch.nn.init (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/nn.init.html) — PyTorch Foundation, 2026. Rank 1. Backs: the initialization functions and the Kaiming options. [^init]
- [Linear (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.Linear.html) — PyTorch Foundation, 2026. Rank 1. Backs: `nn.Linear` shape and default initialization. [^linear]
- [Modules (PyTorch 2.15 notes)](https://docs.pytorch.org/docs/2.15/notes/modules.html) — PyTorch Foundation, 2026. Rank 1. Backs: default initialization, `skip_init`, `apply(init_weights)`, the `net.zero_grad()` placement. [^notes]
- [Module (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.Module.html) — PyTorch Foundation, 2026. Rank 1. Backs: Lookup notes, `cuda()` before the optimizer, `assign=True`. [^mod]
- [Optimizing Model Parameters (PyTorch Tutorials 2.15.0)](https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html) — PyTorch Foundation, 2026. Rank 1. Backs: Lookup notes, gradients add up, `zero_grad()` after `step()`. [^tut-opt]
- [Why do we need to set the gradients manually to zero in pytorch?](https://discuss.pytorch.org/t/why-do-we-need-to-set-the-gradients-manually-to-zero-in-pytorch/4903) — PyTorch Forums, 2017. Rank 6. Backs: Lookup notes, mixed minibatch gradients, the 5-times example. [^f-zero]
- [What's the proper order of model.to(device) and optim(model.parameters())?](https://discuss.pytorch.org/t/whats-the-proper-order-of-model-to-device-and-optim-model-parameters-thanks/147274) — PyTorch Forums, 2022. Rank 6. Backs: Lookup notes, the harm of the wrong order. [^f-order22]
- [Does the optimizer have to be created after model is moved to the GPU?](https://discuss.pytorch.org/t/does-the-optimizer-have-to-be-created-after-model-is-moved-to-the-gpu/221397) — PyTorch Forums, 2025. Rank 6. Backs: Lookup notes, the in-place counter-observation. [^f-order25]

## Related
- `pytorch/nn-and-training/write-a-training-loop.md` — the loop these calls belong to, with a troubleshooting table.
- `pytorch/nn-and-training/modules-parameters-and-buffers.md` — what an optimizer's parameters and a `state_dict` are.
- `pytorch/nn-and-training/nn-and-training-deep-dive.md` — the full investigation this doc was distilled from.
- `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` — what SGD (stochastic gradient descent), Adam and the schedules compute.
- `machine-learning/deep-learning/activations-and-initialization.md` — Xavier and Kaiming theory, gains.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — deterministic runs.
