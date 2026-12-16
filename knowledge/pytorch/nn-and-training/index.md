---
schema: topic-index/v1
kind: subtopic
topic: pytorch/nn-and-training
last-updated: 2026-12-16
---

# PyTorch `torch.nn` and the training loop

How a PyTorch 2.15 model holds its state and how it is trained: the `nn.Module` tree, parameters, persistent and non-persistent buffers, `state_dict` and `load_state_dict`, training versus evaluation mode and how that differs from no-grad mode; optimizers, parameter groups, `zero_grad`, learning-rate schedulers and `torch.nn.init`; and the order of calls in a correct training and evaluation loop, with what goes wrong when one is missing. Not covered: how autograd computes gradients, saving state to files (`torch.save`, `torch.load`), data loading, device moves in depth, mixed precision and distributed training, which belong to the other `pytorch/` subtopics, and the theory of optimizers, initialization and normalization (see `machine-learning/deep-learning/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [modules-parameters-and-buffers.md](modules-parameters-and-buffers.md) | concept | What a module registers (parameters, buffers, submodules) and what it does not, `state_dict` and `load_state_dict` (`strict`, `assign`), `train()`/`eval()` versus no-grad, with a lab run and edge cases | verified |
| [optimizers-and-schedulers.md](optimizers-and-schedulers.md) | reference | Optimizer construction and parameter groups, `zero_grad(set_to_none)`, `step`, optimizer state, scheduler classes and where each `step()` goes, combining and restoring schedulers, the `torch.nn.init` functions | verified |
| [write-a-training-loop.md](write-a-training-loop.md) | how-to | The 13 steps of a train and evaluation loop in order, checks with expected results, and a symptom, cause, fix table | verified |
| [nn-and-training-deep-dive.md](nn-and-training-deep-dive.md) | deep-dive | Modules, state, modes, optimizers and schedulers end to end, with ten pitfalls and misconceptions; synthesized into the three docs above | verified |

## References
- [Modules (PyTorch 2.15 notes)](https://docs.pytorch.org/docs/2.15/notes/modules.html) — PyTorch Foundation, 2026. Backs: subtopic scope (modules, state, modes, initialization).
- [torch.optim (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/optim.html) — PyTorch Foundation, 2026. Backs: subtopic scope (optimizers and schedulers).

## Related
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the loop and its debugging, framework-neutral.
- `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` — what the optimizers and schedules compute.
- `machine-learning/deep-learning/normalization-and-dropout.md` — the layers that react to the mode.
- `python/classes/` — the Python class machinery modules are built on.
