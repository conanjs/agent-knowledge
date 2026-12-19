# Plan: PyTorch tensors (storage, views, strides, dtypes, promotion, devices, broadcasting, in-place)

Run: `research/pytorch/tensors-2026-12-16` · written 2026-12-16 · status: awaiting V's approval

## Question

How does a PyTorch tensor hold its data (storage, storage offset, strides, views, contiguity and memory format), and how do dtypes, type promotion, devices, broadcasting and in-place operations behave in the current stable release (PyTorch 2.15.0 per the caller; `applies-to` will name the version the saved pages show)? Which of these behaviours cause silent bugs, above all silent broadcasting such as a loss computed between shapes `(N,)` and `(N, 1)`, and what is the documented best practice for each?

## Sub-questions, one per profile

- **taxonomy:** the exact terms PyTorch's own reference pages use, each with its definition: tensor, storage (typed vs untyped storage, and which is current), storage offset, stride, view and base tensor, contiguous, memory format (`torch.contiguous_format`, `torch.channels_last`, `torch.preserve_format`), layout (`torch.strided`), dtype and its categories (boolean, integral, floating point, complex), default dtype, device (`torch.device`, device type and index), "broadcastable", in-place operation (trailing-underscore naming), `out=` argument. The worker returns the term list that later workers must use.
- **ground-truth:** the rules as the reference and notes pages state them, with modal verbs, conditions and numbers: which ops always return views, which may return a view or a copy (`reshape`, `contiguous`, `flatten`), when `view()` fails and `reshape()` copies; how strides map an index to a storage element; the broadcasting conditions, the resulting size, and the in-place restriction (the in-place tensor's shape must not change); the type promotion rules (category order, dimensioned tensors vs zero-dim tensors vs Python scalars, `torch.result_type`, `torch.can_cast`, the cast rule for `out=` and in-place results); device rules (`torch.device` forms, the current device, ops across devices); which creation functions copy and which share memory (`torch.tensor`, `torch.as_tensor`, `torch.from_numpy`, `Tensor.numpy()`); when `Tensor.to()` returns `self`.
- **practitioner:** what the official tutorials, recipes and PyTorch blog recommend for everyday tensor code: device-agnostic code, choosing `view` vs `reshape`, `keepdim=True` and `unsqueeze` to keep shapes explicit, the channels-last memory format and when it helps, how the docs advise about in-place operations, sharing memory with NumPy; each with a short real input and output from the page for `## 4.`.
- **pitfall:** what goes wrong and the false beliefs behind it, from the notes pages, the reference pages' warnings and the PyTorch forum: silent broadcasting (loss between `(N,)` and `(N, 1)` and any warning a loss function emits for mismatched sizes), writing in place to an `expand()`ed or overlapping tensor, a view or `from_numpy` tensor changed through another name, `view()` on a non-contiguous tensor, an in-place op whose promoted type cannot be cast back (integer tensor and float scalar), surprises from zero-dim tensors and Python scalars in promotion, NumPy `float64` arriving as `float64` tensors, mixing devices. For each: the false belief, what holds instead, the harm as the source states it, and what to do instead.

## Out of scope, and what to link instead

Out of scope (other runs or other topics): autograd and the version counter's role in gradient errors (autograd run); CUDA streams, pinned memory, `non_blocking` copies and speed (devices-and-speed run); `torch.compile`; sparse, quantized, nested and distributed tensors; mixed precision and `autocast`; saving tensors and storages (saving-and-shipping run); `DataLoader` collation (data-loading run).

Docs in `knowledge/` to link under `## Related`, not repeat:
- `knowledge/pytorch/index.md`: the topic this doc joins.
- `knowledge/machine-learning/deep-learning/mixed-precision-and-memory-saving.md`: `autocast`, bf16/fp16 dtypes in training.
- `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md`: the loop and loss computation where shape bugs show up.
- `knowledge/machine-learning/deep-learning/neural-networks-and-backpropagation.md`: what tensors feed into.
- `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md`: seeds and deterministic kernels.
- `knowledge/floating-point/binary-formats.md` and `knowledge/floating-point/ieee-754-deep-dive.md`: the number formats behind float dtypes.
- `knowledge/performance/hardware/memory-hierarchy-and-caches.md`: why contiguous, row-major access is faster.

## Run settings

- `topic:` `pytorch` (doc to be proposed as `knowledge/pytorch/tensors-deep-dive.md`; V commits it).
- `MODE:` full-verified · `CAP:` 4 sources per profile.
- Seeds (candidates; workers confirm each URL):
  - taxonomy: `https://docs.pytorch.org/docs/stable/tensors.html`, `https://docs.pytorch.org/docs/stable/tensor_attributes.html`, `https://docs.pytorch.org/docs/stable/storage.html`, `https://docs.pytorch.org/docs/stable/tensor_view.html`
  - ground-truth: `https://docs.pytorch.org/docs/stable/tensor_view.html`, `https://docs.pytorch.org/docs/stable/notes/broadcasting.html`, `https://docs.pytorch.org/docs/stable/tensor_attributes.html`, `https://docs.pytorch.org/docs/stable/storage.html`
  - practitioner: none given; the worker searches the official tutorials, recipes and blog on docs.pytorch.org and pytorch.org.
  - pitfall: `https://docs.pytorch.org/docs/stable/notes/broadcasting.html`; the worker searches the reference pages' warnings and discuss.pytorch.org.
- Every worker is told: eight other sessions are fetching at the same time; on a rate limit wait, then retry once; list a page that still fails instead of looping.
- Probes: the harness has only CPU `python3` with the standard library, no `torch`. At most two probes, each a stdlib implementation of a rule as the pages state it (the broadcast shape of `(N,)` with `(N, 1)`, and the strides of a contiguous shape), worded as what that implementation of the stated rule computes, never as torch behaviour. Claims about torch rest on the saved pages.

## Token estimate

- Workers: 4 × about 135k = about 540k.
- Orchestrator (reading passages, writing, Stage 1 checks, patches): about 150k–250k.
- Judge: at most 80 claims × about 2,600 = about 210k per round; 1 round expected, 3 at worst (about 630k).
- Total: about 0.9M with one judge round; about 1.4M at worst.
