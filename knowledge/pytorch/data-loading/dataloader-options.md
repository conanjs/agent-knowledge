---
schema: knowledge-doc/v1
type: reference
topic: pytorch/data-loading
status: verified
applies-to: ["PyTorch 2.15 (docs pages titled 2.15, source at tag v2.15.0)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, torch.utils.data, dataloader, batch_size, shuffle, sampler, num_workers, prefetch_factor, persistent_workers, pin_memory, drop_last, default_collate]
derived-from: [pytorch/data-loading/data-loading-deep-dive.md]
ranked-sources: true
---

# PyTorch DataLoader options

## Summary
**TL;DR:** `torch.utils.data.DataLoader` takes the dataset plus 16 optional arguments; the last four (`prefetch_factor`, `persistent_workers`, `pin_memory_device`, `in_order`) are keyword-only ✅[^data]. Two defaults are not what the page's overview shows: in the v2.15.0 code `shuffle` and `prefetch_factor` both default to `None`, and `prefetch_factor` becomes `2` only when `num_workers > 0` ✅[^dl-src]. The constructor rejects invalid combinations, such as `prefetch_factor` with `num_workers=0` or `sampler` with `shuffle=True`, with a `ValueError` ✅[^dl-src].
**Use this when:** you need a parameter's default, the condition under which it applies, the exact error a combination raises, or what `default_collate` returns for a given sample type.
**Not this doc:** how sampler, batch sampler and `collate_fn` work together → `pytorch/data-loading/datasets-samplers-and-collation.md`; what workers, start methods, seeds and pinned memory do at run time → `pytorch/data-loading/workers-and-pinned-memory.md`.

## Scope
The constructor of `torch.utils.data.DataLoader` as documented on the PyTorch 2.15 reference page and as written in `torch/utils/data/dataloader.py` at tag `v2.15.0`; the sampler classes and `get_worker_info()` from the same page; and the type rules of `default_collate`. PyTorch 2.15 supports Python 3.11 through 3.15 ✅[^blog]. Not covered: `torchdata`, the torchvision dataset classes, and `DistributedSampler` beyond its signature.

Abbreviations used in the tables: RNG = random number generator; CUDA = Compute Unified Device Architecture, NVIDIA's platform for graphics processing units (GPUs); MPS = Metal Performance Shaders, the Apple GPU backend; FIFO = first in, first out.

## Catalog

### Constructor parameters (signature order, v2.15.0)
`dataset` is the only required argument: the dataset from which to load the data ✅[^data].

| Parameter | Default | Effect | Condition |
|---|---|---|---|
| `batch_size` | `1` | How many samples per batch to load ✅[^data] | `None`, with no `batch_sampler`, disables automatic batching ✅[^data] |
| `shuffle` | `None` | `True` has the data reshuffled at every epoch ✅[^data] | For a map-style dataset the code takes `bool(shuffle)`, so `None` acts as `False` ✅[^dl-src]; must not be specified with `sampler` ✅[^data] |
| `sampler` | `None` | The strategy to draw samples from the dataset; any iterable with `__len__` implemented ✅[^data] | Not compatible with an iterable-style dataset ✅[^data] |
| `batch_sampler` | `None` | Like `sampler`, but returns a batch of indices at a time ✅[^data] | Mutually exclusive with `batch_size`, `shuffle`, `sampler` and `drop_last` ✅[^data] |
| `num_workers` | `0` | How many subprocesses to use for data loading; `0` loads in the main process ✅[^data] | Must not be negative ✅[^dl-src] |
| `collate_fn` | `None` | Merges a list of samples to form a mini-batch of tensors ✅[^data] | `None` becomes `default_collate` under automatic batching and `default_convert` otherwise ✅[^dl-src] |
| `pin_memory` | `False` | `True` copies tensors into device/CUDA pinned memory before returning them ✅[^data] | Takes effect only when `torch.accelerator.is_available()` is true, and is forcibly disabled with a warning on MPS ✅[^dl-src] |
| `drop_last` | `False` | `True` drops the last incomplete batch when the dataset size is not divisible by the batch size; with `False` the last batch is smaller ✅[^data] | With an iterable-style dataset and multi-process loading, drops the last non-full batch of each worker's dataset replica ✅[^data] |
| `timeout` | `0` | If positive, the timeout value for collecting a batch from workers ✅[^data] | Should always be non-negative ✅[^data] |
| `worker_init_fn` | `None` | If not `None`, called on each worker subprocess with the worker id (an int in `[0, num_workers - 1]`), after seeding and before data loading ✅[^data] | With the `spawn` start method it cannot be an unpicklable object such as a lambda function ✅[^data] |
| `multiprocessing_context` | `None` | `None` uses the default multiprocessing context of the operating system ✅[^data] | A string must name a valid start method; only usable with `num_workers > 0` ✅[^dl-src] |
| `generator` | `None` | If not `None`, the RNG that `RandomSampler` uses to generate random indexes and that multiprocessing uses to generate `base_seed` for workers ✅[^data] | — |
| `prefetch_factor` (keyword-only) | `None` | Number of batches loaded in advance by each worker; `2` means `2 * num_workers` batches prefetched across all workers ✅[^data] | Set to `2` by the constructor when `num_workers > 0` and the argument is `None`; must stay `None` when `num_workers == 0` ✅[^dl-src] |
| `persistent_workers` (keyword-only) | `False` | `True` does not shut down the worker processes after the dataset has been consumed once, which keeps the workers' `Dataset` instances alive ✅[^data] | Needs `num_workers > 0` ✅[^dl-src] |
| `pin_memory_device` (keyword-only) | `''` | Deprecated: the current accelerator is used as the device if `pin_memory=True` ✅[^data] | When it is set together with `pin_memory`, creating an iterator warns that it is deprecated and ignored ✅[^dl-src] |
| `in_order` (keyword-only) | `True` | `False` stops the loader from enforcing that batches are returned in FIFO order ✅[^data] | Only applies when `num_workers > 0` ✅[^data] |

### Objects the constructor fills in (v2.15.0)
| Situation | Object used |
|---|---|
| Map-style dataset, no `sampler`, `shuffle` true | `RandomSampler(dataset, generator=generator)` ✅[^dl-src] |
| Map-style dataset, no `sampler`, `shuffle` false or `None` | `SequentialSampler(dataset)` ✅[^dl-src] |
| Iterable-style dataset | `_InfiniteConstantSampler()` ✅[^dl-src] |
| `batch_size` not `None`, no `batch_sampler` | `BatchSampler(sampler, batch_size, drop_last)` ✅[^dl-src] |
| `collate_fn=None`, automatic batching | `default_collate` ✅[^dl-src] |
| `collate_fn=None`, automatic batching disabled | `default_convert` ✅[^dl-src] |

### Errors raised (v2.15.0)
All rows are from `dataloader.py` at tag `v2.15.0` ✅[^dl-src]. "…" stands for the rest of the message.

| Condition | Exception | Message starts with |
|---|---|---|
| `num_workers < 0` | `ValueError` | `num_workers option should be non-negative` |
| `timeout < 0` | `ValueError` | `timeout option should be non-negative` |
| `num_workers == 0` and `prefetch_factor` is not `None` | `ValueError` | `prefetch_factor option could only be specified in multiprocessing.` |
| `num_workers > 0` and `prefetch_factor < 0` | `ValueError` | `prefetch_factor option should be non-negative` |
| `persistent_workers=True` and `num_workers == 0` | `ValueError` | `persistent_workers option needs num_workers > 0` |
| `IterableDataset` that is not an `IterDataPipe`, `shuffle` not in `{False, None}` | `ValueError` | `DataLoader with IterableDataset: expected unspecified shuffle option` |
| `IterableDataset`, `sampler` not `None` | `ValueError` | `DataLoader with IterableDataset: expected unspecified sampler option` |
| `IterableDataset`, `batch_sampler` not `None` | `ValueError` | `DataLoader with IterableDataset: expected unspecified batch_sampler option` |
| `sampler` not `None` and `shuffle` true | `ValueError` | `sampler option is mutually exclusive with shuffle` |
| `batch_sampler` not `None` and any of: `batch_size != 1`, `shuffle` true, `sampler` not `None`, `drop_last` true | `ValueError` | `batch_sampler option is mutually exclusive with batch_size, shuffle, sampler, and drop_last` |
| `batch_size=None` and `drop_last=True` | `ValueError` | `batch_size=None option disables auto-batching and is mutually exclusive with drop_last` |
| `multiprocessing_context` not `None` and `num_workers == 0` | `ValueError` | `multiprocessing_context can only be used with multi-process loading (num_workers > 0)` |
| `multiprocessing_context` is a string that is not a valid start method | `ValueError` | `multiprocessing_context option should specify a valid start method in …` |
| `multiprocessing_context` is neither a string nor a context object | `TypeError` | `multiprocessing_context option should be a valid context object or a string specifying the start method` |
| Assigning `batch_size`, `batch_sampler`, `sampler`, `drop_last`, `dataset` or `persistent_workers` after construction | `ValueError` | `<attr> attribute should not be set after DataLoader is initialized` |
| Iterating with `num_workers=0` and `timeout != 0` | `AssertionError` | `_SingleProcessDataLoaderIter requires timeout == 0` |

### Sampler classes
| Class and signature | What it yields |
|---|---|
| `Sampler` | Base class for all samplers: a subclass has to provide `__iter__()` and may provide `__len__()` ✅[^data] |
| `SequentialSampler(data_source)` | Elements sequentially, always in the same order ✅[^data] |
| `RandomSampler(data_source, replacement=False, num_samples=None, generator=None)` | Elements randomly; without replacement, from a shuffled dataset ✅[^data] |
| `SubsetRandomSampler(indices, generator=None)` | Elements randomly from a given list of indices, without replacement ✅[^data] |
| `WeightedRandomSampler(weights, num_samples, replacement=True, generator=None)` | Elements from `[0, …, len(weights) - 1]` with the given probabilities ✅[^data] |
| `BatchSampler(sampler, batch_size, drop_last)` | Mini-batches of indices from another sampler ✅[^data] |
| `distributed.DistributedSampler(dataset, num_replicas=None, rank=None, shuffle=True, seed=0, drop_last=False)` | A subset of the dataset, exclusive to the calling process ✅[^data] |

### `default_collate`: element type to output
| Element type in the batch | Output |
|---|---|
| `torch.Tensor` | `torch.Tensor` with an added outer dimension, the batch size ✅[^data] |
| NumPy array | `torch.Tensor` ✅[^data] |
| `float` | `torch.Tensor` ✅[^data], of dtype `float64` in the v2.15.0 code ✅[^collate-src] |
| `int` | `torch.Tensor` ✅[^data] |
| `str`, `bytes` | Unchanged ✅[^data] |
| `Mapping[K, V_i]` | A mapping with each key's values collated ✅[^data] |
| `NamedTuple` | The same named tuple type with each field collated ✅[^data] |
| `Sequence` | A sequence with each position collated ✅[^data]; a tuple comes back as a list ✅[^collate-src] |

### `get_worker_info()` attributes
| Attribute | Value |
|---|---|
| `id` | The current worker id ✅[^data] |
| `num_workers` | The total number of workers ✅[^data] |
| `seed` | The random seed set for the current worker, determined by the main process RNG and the worker id ✅[^data] |
| `dataset` | The copy of the dataset object in this process, a different object from the one in the main process ✅[^data] |
| (called in the main process) | The function returns `None` ✅[^data] |

## Lookup notes
- **The overview signature is not the class signature.** The overview at the top of the reference page shows `shuffle=False` and `prefetch_factor=2`, and the `shuffle` parameter text says "default: False" ✅[^data]. The class signature on the same page, and the code, have `None` for both ✅[^data][^dl-src]. The effect is the same for a map-style dataset with workers, but `DataLoader(ds, num_workers=0, prefetch_factor=2)` raises `ValueError` ✅[^dl-src].
- **`shuffle` and iterable-style datasets.** The `ValueError` in the Errors table applies to an `IterableDataset` that is not an `IterDataPipe` (PyTorch's data-pipe kind of iterable-style dataset). For an `IterDataPipe`, when `shuffle` is not `None` the v2.15.0 constructor applies it to the pipe with `apply_shuffle_settings` and raises nothing ✅[^dl-src].
- **`batch_sampler` and an explicit `batch_size=1`.** The check compares `batch_size` with `1`, its default, so it cannot tell an explicit `batch_size=1` from an omitted one ✅[^dl-src].
- **`timeout` without workers.** A negative value fails at construction; a positive value with `num_workers=0` passes construction and fails with an `AssertionError` when the single-process iterator is created ✅[^dl-src].
- **`pin_memory=True` on a machine with no accelerator.** The loader warns and does not pin ✅[^dl-src]. In the lab run (CPU only, Windows, where the default start method is `spawn`), the first batch of `DataLoader(torch.ones(4, 2), batch_size=2, pin_memory=True)` printed `is_pinned: False` ✅[^lab]; the warning text of that run is quoted in `pytorch/data-loading/workers-and-pinned-memory.md` (Worked example, step 5).
- **`len(dataloader)` and `drop_last`.** In the same lab run (Windows, `spawn`, no worker processes), `len(DataLoader(range(10), batch_size=4))` printed `3` and with `drop_last=True` printed `2` ✅[^lab]. For an `IterableDataset` the length is an estimate, `len(dataset) / batch_size` rounded according to `drop_last`, regardless of the multi-process configuration ✅[^data].
- **Tuples.** The reference's prose says `default_collate` preserves the structure for tuples, yet its own example `default_collate([(0, 1), (2, 3)])` returns the list `[tensor([0, 2]), tensor([1, 3])]` ✅[^data]; the code returns a list for a tuple and marks it as backwards compatibility ✅[^collate-src].
- **`in_order=False`.** It can harm reproducibility and may lead to a skewed data distribution being fed to the trainer in cases with imbalanced data ✅[^data].
- **`collate_fn` and worker functions under `spawn`.** A custom `collate_fn`, `worker_init_fn` or dataset code should be declared at top level, outside the `__main__` check, because functions are pickled as references only, not bytecode ✅[^data].
- **Worked calls of `default_collate` and `default_convert`** with their outputs are tabled in `pytorch/data-loading/data-loading-deep-dive.md` (section 4.2).

## Takeaways
- Leave `prefetch_factor` unset when `num_workers=0`; any value there raises `ValueError`. [rule-candidate]
- Read the class signature, not the overview at the top of the reference page, for defaults.
- Expect invalid argument combinations to fail at construction, and a positive `timeout` without workers to fail at the first iteration.
- Do not set `pin_memory_device`; it is deprecated and ignored in favour of the current accelerator.

## Verification status
- Verified: 80 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p04_data.txt` holds this run. [^lab]
- [torch.utils.data — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/data.html) — PyTorch Foundation, 2026. Rank 1. Backs: the class signature, every parameter text, sampler classes, `default_collate` type mapping, `get_worker_info()`, the overview signature, the `in_order` and `len(dataloader)` warnings. [^data]
- [torch/utils/data/dataloader.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/dataloader.py) — PyTorch, 2026. Rank 1. Backs: defaults in code, filled-in samplers and collate function, every error row, pinning conditions, the `IterDataPipe` shuffle branch. [^dl-src]
- [torch/utils/data/_utils/collate.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/_utils/collate.py) — PyTorch, 2026. Rank 1. Backs: `float64` for Python floats, tuple-to-list. [^collate-src]
- [PyTorch 2.15 Release Blog](https://pytorch.org/blog/pytorch-2-15-release-blog/) — PyTorch Foundation, 2026. Rank 1. Backs: supported Python versions. [^blog]

## Related
- `pytorch/data-loading/datasets-samplers-and-collation.md` — how the sampler, batch sampler and `collate_fn` produce a batch.
- `pytorch/data-loading/workers-and-pinned-memory.md` — what `num_workers`, `worker_init_fn`, `persistent_workers` and `pin_memory` do at run time.
- `pytorch/data-loading/data-loading-deep-dive.md` — the full investigation this doc was distilled from.
- `machine-learning/deep-learning/distributed-training.md` — `DistributedSampler` in use.
- `python/concurrency/threads-processes-and-the-gil.md` — processes and start methods in Python.
