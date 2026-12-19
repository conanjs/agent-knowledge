# Plan: PyTorch `torch.nn` modules and the training loop

## Question
How do `torch.nn.Module`, parameters and buffers, `state_dict`, initialization and train/eval modes work in the current stable PyTorch, and how do optimizers and learning-rate schedulers fit into a correct training loop (`zero_grad`, `backward`, `step`, scheduler order)? What goes wrong when `eval()` is forgotten, when `zero_grad()` is forgotten, and when the scheduler steps before the optimizer?

## Sub-questions per profile
- **taxonomy**: the official names and the relations between them: `Module` (submodules, `forward` vs `__call__`, hooks), `Parameter`, buffer (persistent vs non-persistent), `state_dict` / `load_state_dict` (`strict`, missing/unexpected keys), `torch.nn.init` functions, training mode (`train()`, `eval()`, `training` flag), `Optimizer` (param groups, per-parameter options, `zero_grad`, `step`, optimizer `state_dict`), `LRScheduler` and its families (step-based, epoch-based, `ReduceLROnPlateau`, chaining/`SequentialLR`). Must find the terms the reference pages use, with the version the pages show.
- **ground-truth**: the exact contracts from the reference and notes pages: what `register_parameter` / `register_buffer` do and what `state_dict()` includes; what `load_state_dict(strict=…, assign=…)` returns and raises; default initialization of built-in layers vs `torch.nn.init` (gain, fan modes, in-place `_` functions under no-grad); what `train(mode)` / `eval()` change and do not change; `Optimizer.zero_grad(set_to_none=…)` default and its consequences; `Optimizer.step()` (and closures); the rule that `scheduler.step()` comes after `optimizer.step()` and since which version; how schedulers compose; `Optimizer` / scheduler `state_dict`. Must quote modal verbs and defaults exactly.
- **practitioner**: the official tutorials, recipes and PyTorch blog posts that show a full training loop and best practices: building a model with `nn.Module`, the canonical loop order (`zero_grad` → forward → loss → `backward` → `step` → `scheduler.step`), where `model.train()` / `model.eval()` and `torch.no_grad()` go in a validation pass, custom init via `Module.apply`, per-layer learning rates with param groups. Must give concrete code with real inputs and outputs. No seeds supplied: the worker finds them on docs.pytorch.org/tutorials and pytorch.org/blog.
- **pitfall**: the failure modes and misconceptions, each with its cause and harm as the source states it: forgetting `model.eval()` (dropout stays on, BatchNorm uses batch statistics and updates its running statistics); believing `eval()` turns off gradients (it does not: that is `no_grad` / inference mode); forgetting `zero_grad()` (gradients accumulate); calling `scheduler.step()` before `optimizer.step()` (the first schedule value is skipped, with the warning PyTorch emits); building the optimizer before moving the model or adding parameters; plain tensors stored as attributes not being registered (not in `state_dict`, not moved by `.to()`); `strict=False` hiding key mismatches. Sources: the notes pages and discuss.pytorch.org.

## Out of scope (other runs or existing docs)
- Theory (backpropagation, what SGD/Adam/AdamW compute, why warmup/cosine work, BatchNorm/Dropout maths, init theory): link, do not repeat.
- Autograd internals, `no_grad` / `inference_mode` mechanics (the autograd run); `.to(device)`, AMP, `torch.compile` (devices-and-speed run); `torch.save` / `torch.load`, `weights_only`, checkpoint files (saving-and-shipping run); `DataLoader` (data-loading run); DDP/FSDP (distributed run). This doc covers `state_dict` as a module/optimizer concept only.
- Existing docs to link under `## Related`:
  - `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md` (loop anatomy, debugging playbook, lab of a forgotten `zero_grad`)
  - `knowledge/machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` (optimizer theory, scheduler order)
  - `knowledge/machine-learning/deep-learning/activations-and-initialization.md` (Xavier/Kaiming theory, `calculate_gain`)
  - `knowledge/machine-learning/deep-learning/normalization-and-dropout.md` (BatchNorm/Dropout in train vs eval)
  - `knowledge/machine-learning/deep-learning/neural-networks-and-backpropagation.md`
  - `knowledge/machine-learning/deep-learning/mixed-precision-and-memory-saving.md`, `distributed-training.md`
  - `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md`
  - `knowledge/python/` (classes, `__call__`, `__setattr__`)

## Run settings
- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: pytorch` (folder `knowledge/pytorch/`), `applies-to` taken from the saved pages (expected 2.15).
- MODE: `full-verified`. CAP: 4 sources per profile.
- Seeds (candidates; the worker confirms each):
  - taxonomy: `https://docs.pytorch.org/docs/stable/generated/torch.nn.Module.html`, `https://docs.pytorch.org/docs/stable/notes/modules.html`, `https://docs.pytorch.org/docs/stable/optim.html`
  - ground-truth: `https://docs.pytorch.org/docs/stable/generated/torch.nn.Module.html`, `https://docs.pytorch.org/docs/stable/optim.html`, `https://docs.pytorch.org/docs/stable/nn.init.html`, `https://docs.pytorch.org/docs/stable/notes/modules.html`
  - practitioner: none (official tutorials, recipes and blog, found by the worker)
  - pitfall: `https://docs.pytorch.org/docs/stable/notes/modules.html`, `https://docs.pytorch.org/docs/stable/optim.html`, plus discuss.pytorch.org threads found by the worker
- Every worker is told: eight other sessions fetch at the same time; on a rate limit wait, retry once, then list the page as failed instead of looping.
- Probes: only CPU-only `python3` standard-library probes can run; torch behaviour rests on the saved pages. Probes are expected to be few or none.

## Token estimate
- 4 workers x ~135k = ~540k.
- Judge: up to 80 claims x ~2,600 = ~210k per round; 1 round expected, up to 3 rounds (2 patches) = ~630k worst case.
- Orchestrator (reading passages, writing, checks): ~150k.
- Total: ~900k expected, ~1.3M worst case.
