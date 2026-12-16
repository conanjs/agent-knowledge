# Plan: PyTorch autograd, recording and replaying the dynamic graph

## Question
How does PyTorch autograd (in the current stable release, PyTorch 2.15.0 as the caller read it on 2026-12-16; the doc takes every version from the saved pages) record and replay the dynamic graph: `requires_grad`, leaf tensors, `backward`, gradient accumulation, `no_grad` and `inference_mode`, in-place correctness checks, and custom `torch.autograd.Function`s? Which rules must a user follow, and how do the two named failures happen and get fixed: detached graphs (a gradient that is `None` or never flows), and memory growth from kept graphs (for example `total_loss += loss` instead of `loss.item()`)?

## Sub-questions per profile
- **taxonomy:** define the terms the doc will use, from Rank 1 or 3 pages, and check they match the words PyTorch's own docs use: autograd, the graph (DAG, `grad_fn`, `Node`, `next_functions`), leaf tensor, `requires_grad`, `.grad`, `retain_grad`, `backward` versus `torch.autograd.grad`, `retain_graph`, `create_graph`, saved tensors, the version counter, the grad modes (default, no-grad, inference mode, and evaluation mode, which is not a grad mode), inference tensor, `detach`, `torch.autograd.Function` with `ctx`, `forward`, `setup_context`, `backward`, `save_for_backward`, `mark_dirty`, `mark_non_differentiable`, `once_differentiable`, and `gradcheck`.
- **ground-truth:** the normative mechanism and rules from the reference and notes pages: how the graph is recorded during forward and rebuilt every iteration; when `requires_grad` propagates; which tensors get `.grad` and that backward accumulates into it; when backward frees the graph's buffers and what `retain_graph` changes; what `no_grad`, `enable_grad`, `set_grad_enabled` and `inference_mode` do and their limits (inference tensors used later in autograd, thread-local scope); the in-place checks (version counter, in-place on a leaf that requires grad) and the exact error they raise; the custom `Function` contract (what `forward`, `setup_context` and `backward` must return, saving tensors, `mark_dirty`, non-differentiable outputs, `once_differentiable`, checking with `gradcheck`), with every MUST/SHOULD/may as written.
- **practitioner:** official tutorials, recipes and the PyTorch blog (docs.pytorch.org/tutorials, pytorch.org/blog): worked runs with real inputs and outputs, for example the autograd tutorials, the zeroing-gradients recipe, a custom `Function` tutorial, double backward, and where inference mode is recommended over `no_grad`; the practices they recommend (when to zero gradients, how to evaluate, how to log a loss).
- **pitfall:** what goes wrong and why, from the notes pages (FAQ, autograd notes) and the PyTorch forum: memory growth from accumulating a loss tensor or keeping history; detached graphs (`.detach()`, `.data`, `.item()`, `.numpy()`, ops under `no_grad`, a non-leaf made by `.to()`/`.cuda()` on a tensor that requires grad) and the errors they give ("element 0 of tensors does not require grad", "Trying to backward through the graph a second time", "a leaf Variable that requires grad is being used in an in-place operation", "one of the variables needed for gradient computation has been modified by an inplace operation"); misconceptions such as "`model.eval()` turns off gradients", "`.data` is the same as `.detach()`", "`inference_mode` is just a faster `no_grad`", and "`retain_graph=True` fixes the second-backward error"; for each, the harm as the source states it and what to do instead.

## Out of scope, and docs to link instead of repeating
- Out of scope (other runs or other docs): tensor basics, `torch.nn` and the training loop, optimizers, data loading, devices and speed (CUDA sync costs beyond what the FAQ says about the loss), `torch.compile` and AOTAutograd, distributed autograd, forward-mode AD and `torch.func`, activation checkpointing and mixed precision, the calculus of backpropagation, multithreaded autograd beyond one line if a page names a rule a user must follow.
- Already covered in `knowledge/`, to link from `## Related`:
  - `knowledge/machine-learning/deep-learning/neural-networks-and-backpropagation.md`: the chain rule, a hand-vs-autograd lab, `gradcheck` basics, a short autograd summary.
  - `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md`: `zero_grad` and `set_to_none`, `eval()` versus `no_grad()`, the forgotten-`zero_grad` lab.
  - `knowledge/machine-learning/deep-learning/mixed-precision-and-memory-saving.md`: saved-tensor hooks, activation checkpointing, gradient accumulation across micro-batches.
  - `knowledge/machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md`: what the optimizer does with `.grad`.
  - `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md`: determinism of backward kernels.
  - `knowledge/performance/code-review/problem-classes-ml-and-llm-applications.md`: `total_loss += loss` and `loss.item()` as performance problem classes (graph retention, CPU-GPU sync).
  - `knowledge/python/`, `knowledge/floating-point/`: the language and the number formats.

## Settings
- `topic:` `pytorch` (folder `knowledge/pytorch/` exists; its index is empty).
- `MODE:` full-verified. `CAP:` 4 sources per profile.
- Seeds (candidates; each worker confirms the URL):
  - taxonomy: https://docs.pytorch.org/docs/stable/notes/autograd.html, https://docs.pytorch.org/docs/stable/autograd.html
  - ground-truth: https://docs.pytorch.org/docs/stable/notes/autograd.html, https://docs.pytorch.org/docs/stable/autograd.html, https://docs.pytorch.org/docs/stable/notes/extending.html
  - practitioner: none given; the worker searches docs.pytorch.org/tutorials and pytorch.org/blog.
  - pitfall: https://docs.pytorch.org/docs/stable/notes/faq.html, https://docs.pytorch.org/docs/stable/notes/autograd.html, and the PyTorch forum (discuss.pytorch.org).
- Worker instruction from the caller: eight other sessions fetch at the same time; on a rate limit wait, then retry once, and list a page that still fails instead of looping on it.
- Probes: none planned. The harness has only standard-library CPU `python3`, and every claim here is about `torch` behaviour, so claims rest on the saved pages.
- Token estimate: 4 workers × about 135k = about 540k; a judge round about 2,600 × up to 80 claims = about 210k, 1 to 3 rounds = 210k to 630k; the orchestrator about 200k. Total about 0.95M to 1.4M tokens.
