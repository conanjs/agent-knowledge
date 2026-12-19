---
schema: topic-index/v1
kind: subtopic
topic: pytorch/tensors
last-updated: 2026-12-16
---

# PyTorch tensors

How a PyTorch 2.15 tensor holds and combines data: the storage with its size, strides and storage offset, which operations return views and which copy, contiguity and memory formats, `view()` versus `reshape()`, memory shared with NumPy, the dtypes and their promotion rules, what in-place operations and `out=` may cast, devices and `Tensor.to()`, broadcasting, and the silent `(N, 1)` against `(N,)` bug in a loss. Not covered: autograd (see `pytorch/autograd/`), CUDA memory, streams and `non_blocking` copies, `autocast` and `torch.compile` (see `pytorch/devices-and-speed/`), sparse and quantized tensors, saving tensors, `DataLoader` collation (see `pytorch/data-loading/`), and the number formats themselves (see `floating-point/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [storage-views-and-strides.md](storage-views-and-strides.md) | concept | A tensor as a description over a storage; view operations, basic versus advanced indexing, contiguity, `view()` versus `reshape()`, `expand()`, channels last, copy or share with NumPy; a lab run and edge cases | verified |
| [dtypes-devices-and-type-promotion.md](dtypes-devices-and-type-promotion.md) | reference | The dtype tables, default dtypes, the three promotion rules with examples, casting into in-place and `out=` results, `torch.device`, the cross-device rule, what `Tensor.to()` returns; the open conflict on complex promotion | verified |
| [broadcasting-and-in-place-operations.md](broadcasting-and-in-place-operations.md) | concept | The broadcasting check and result size step by step, the shape and dtype limits of in-place operations, the `(N, 1)` against `(N,)` loss bug with lab numbers, and how to guard against it | verified |
| [tensors-deep-dive.md](tensors-deep-dive.md) | deep-dive | The judged deep dive behind the three docs: storage and views, memory formats, promotion, devices, broadcasting, copy versus share, the misconceptions and trade-offs of its section 6 | verified |

## References
- [torch.Tensor](https://docs.pytorch.org/docs/2.15/tensors.html) — PyTorch 2.15 documentation, 2026. Backs: subtopic scope.
- [Tensor Attributes](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch 2.15 documentation, 2026. Backs: subtopic scope.
- [Broadcasting semantics](https://docs.pytorch.org/docs/2.15/notes/broadcasting.html) — PyTorch 2.15 documentation, 2026. Backs: subtopic scope.

## Related
- `pytorch/autograd/` — what gradients do with views and in-place writes.
- `pytorch/devices-and-speed/` — accelerators, mixed precision and `torch.compile`.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — where shape and dtype bugs show up in training.
- `floating-point/` — the number formats behind the float dtypes.
- `performance/hardware/memory-hierarchy-and-caches.md` — why memory layout affects speed.
