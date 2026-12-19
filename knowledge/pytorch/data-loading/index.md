---
schema: topic-index/v1
kind: subtopic
topic: pytorch/data-loading
last-updated: 2026-12-16
---

# PyTorch data loading

How `torch.utils.data` in PyTorch 2.15 turns a dataset into batches: map-style and iterable-style datasets, samplers, automatic batching and `collate_fn`; every `DataLoader` parameter with its default and the errors the constructor raises; and what worker processes change (start methods, per-worker seeds, duplicated iterable datasets, memory growth) together with pinned memory and non-blocking copies. Not covered: seeding in general and the training loop that consumes the batches (see `machine-learning/`), `DistributedSampler` beyond its signature, `torchdata`, and the torchvision dataset classes.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [datasets-samplers-and-collation.md](datasets-samplers-and-collation.md) | concept | Map-style and iterable-style datasets, the sampler and batch-sampler chain, `default_collate` rules, turning automatic batching off, with a lab run from shuffle order to a collated batch | verified |
| [dataloader-options.md](dataloader-options.md) | reference | Every `DataLoader` parameter with default, effect and condition; the objects the constructor fills in; each error it raises; sampler classes; `default_collate` type table | verified |
| [workers-and-pinned-memory.md](workers-and-pinned-memory.md) | concept | Worker processes, `fork` / `forkserver` / `spawn`, per-worker seeds, iterable datasets duplicated across workers, memory growth, `pin_memory` and `non_blocking`; three-library random-number lab run; two open conflicts | verified |
| [data-loading-deep-dive.md](data-loading-deep-dive.md) | deep-dive | Dataset, DataLoader, samplers, collation, workers and pinned memory end to end, with the failure modes and three open conflicts; synthesized into the three docs above | verified |

## References
- [torch.utils.data — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/data.html) — PyTorch Foundation, 2026. Backs: subtopic scope.

## Related
- `pytorch/nn-and-training/` — modules and the training loop that consumes the batches.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeding in general.
- `python/concurrency/threads-processes-and-the-gil.md` — processes, start methods and the GIL in Python.
