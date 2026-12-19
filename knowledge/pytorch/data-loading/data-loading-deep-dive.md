---
schema: deep-dive/v1
topic: pytorch/data-loading
status: verified
applies-to: ["PyTorch 2.15 (docs pages titled 2.15, source at tag v2.15.0)", "Python 3.11 to 3.15"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: pytorch/data-loading/datasets-samplers-and-collation.md, on: 2026-12-16 }
  - { path: pytorch/data-loading/dataloader-options.md, on: 2026-12-16 }
  - { path: pytorch/data-loading/workers-and-pinned-memory.md, on: 2026-12-16 }
tags: [pytorch, torch.utils.data, dataloader, dataset, sampler, collate, num_workers, multiprocessing, pin_memory, worker seeding]
ranked-sources: true
---

# PyTorch data loading: Dataset, DataLoader, samplers, collation, workers and pinned memory

## Summary

**TL;DR:** A `DataLoader` is a Python iterable over a dataset: a sampler picks indices, the dataset fetches samples, `collate_fn` turns them into a batch, worker processes can do the fetching, and batches can be put in pinned memory ✅[^data]. Most worker trouble comes from three documented facts: each worker gets its own copy of the dataset, workers start with the platform's start method (`fork`, `forkserver` or `spawn`), and each worker's PyTorch seed is `base_seed + worker_id` while other libraries' seeds may be duplicated ✅[^data].

**Use this when:** you write a custom `Dataset` or `collate_fn`, shard an `IterableDataset`, choose `num_workers` / `prefetch_factor` / `persistent_workers` / `pin_memory`, or debug workers that return identical random numbers, grow in memory, crash with a bus error, or hang.

**Depth:** the dataset types, samplers and batching modes; the index -> fetch -> collate flow; `default_collate` type rules; worker creation, seeding and shutdown; start methods per platform; pinned memory and custom batch types; every `DataLoader` parameter with its default and the errors the constructor raises; worked examples from the docs; and the failure modes (identical random numbers, memory growth in workers, duplicated data, poison fork, deadlocks, `/dev/shm` exhaustion). The general theory of seeding, the training loop and `DistributedSampler` are linked, not repeated.

## 1. Mental model

**The problem.** Training code wants a steady stream of ready-made batches, but reading, decoding and transforming samples is slow Python work. In one Python process the Global Interpreter Lock (GIL) prevents fully parallelizing Python code across threads, so PyTorch offers multi-process data loading, switched on by setting `num_workers` to a positive integer, to avoid blocking computation code with data loading ✅[^data].

**The thesis.** `DataLoader` represents a Python iterable over a dataset, with support for map-style and iterable-style datasets, customizing the loading order, automatic batching, single- and multi-process loading, and automatic memory pinning ✅[^data].

**Analogy.** Think of a restaurant kitchen. The sampler is the ticket printer that decides which dishes (indices) come next; the dataset is the pantry that hands over one item per ticket; `collate_fn` plates several items onto one tray (the batch); workers are extra cooks in separate kitchens, each with its own copy of the pantry; pinned memory is the pass window right next to the delivery van (the GPU). Concrete artifact: `DataLoader(training_data, batch_size=64, shuffle=True)` over FashionMNIST yields features of shape `[64, 1, 28, 28]` and labels of shape `[64]` per step (section 4.1).

**Scope.** The pages this doc was written from are the PyTorch 2.15 documentation and the source at tag `v2.15.0`; PyTorch 2.15 supports Python 3.11 through 3.15 ✅[^blog]. Out of scope: seeding in general, the training loop that consumes batches, `DistributedSampler` details, CUDA streams, `torchdata` and the torchvision dataset classes (see Related).

## 2. Concept architecture

### 2.1 Dataset types

- A **map-style dataset** implements the `__getitem__()` and `__len__()` protocols and represents a map from (possibly non-integral) indices or keys to data samples; an **iterable-style dataset** is an instance of a subclass of `IterableDataset` that implements `__iter__()`, and suits cases where random reads are expensive or even improbable, and where the batch size depends on the fetched data ✅[^data].

### 2.2 Samplers (map-style only)

- For iterable-style datasets the loading order is entirely controlled by the user-defined iterable; for map-style datasets, `Sampler` classes specify the sequence of indices or keys used in loading ✅[^data].
- `Sampler` is the base class (a subclass has to provide `__iter__()` and may provide `__len__()`); `SequentialSampler` samples elements sequentially, always in the same order; `RandomSampler` samples elements randomly, and without replacement samples from a shuffled dataset; `BatchSampler` wraps another sampler to yield a mini-batch of indices; `DistributedSampler` restricts data loading to a subset of the dataset ✅[^data].

### 2.3 Batching modes and collation

- **Automatic batching** is the default: when `batch_size` (default 1) is not `None`, the loader yields batched samples, with tensors whose batch dimension is usually the first. When both `batch_size` and `batch_sampler` are `None`, **automatic batching is disabled** and each sample is processed with `collate_fn` on its own ✅[^data].
- When `collate_fn` is `None`, the constructor uses `default_collate` under automatic batching and `default_convert` otherwise ✅[^dl-src].

### 2.4 Single- and multi-process loading

- **Single-process loading** is the default, with data fetched in the same process the `DataLoader` is initialized in; setting `num_workers` to a positive integer turns on **multi-process loading** with that many loader worker processes ✅[^data].
- `get_worker_info()` returns, in a worker, an object with `id`, `num_workers`, `seed` and `dataset` (the copy of the dataset object in this process), and returns `None` in the main process ✅[^data].

## 3. How it works

### 3.1 Building the sampler chain (constructor)

With no `sampler` given, the v2.15.0 constructor uses `_InfiniteConstantSampler` for an iterable dataset, and for a map-style dataset `RandomSampler(dataset, generator=generator)` when `shuffle` is set, else `SequentialSampler(dataset)`; if `batch_size` is not `None` and no `batch_sampler` was given, it wraps the sampler in `BatchSampler(sampler, batch_size, drop_last)` ✅[^dl-src].

### 3.2 One batch: index -> fetch -> collate

- With automatic batching, loading from a map-style dataset is roughly `for indices in batch_sampler: yield collate_fn([dataset[i] for i in indices])`, and from an iterable-style dataset roughly `yield collate_fn([next(dataset_iter) for _ in indices])` for each `indices`; with automatic batching disabled, it is roughly `for index in sampler: yield collate_fn(dataset[index])` (map-style) or `for data in iter(dataset): yield collate_fn(data)` (iterable-style), and the default `collate_fn` only converts NumPy arrays into tensors ✅[^data].
- `default_collate` maps `torch.Tensor` to `torch.Tensor` with an added outer batch dimension; NumPy arrays, `float` and `int` to `torch.Tensor`; `str` and `bytes` unchanged; a `Mapping`, `NamedTuple` or `Sequence` to the same shape with each key, field or position collated ✅[^data].
- In the v2.15.0 `collate.py`, every element of a `Sequence` batch must have the same length or `RuntimeError` is raised, Python floats become a `float64` tensor, and inside a worker tensors are stacked directly into a shared-memory tensor to avoid an extra copy ✅[^collate-src].

### 3.3 Workers: creation, work split and shutdown

1. Each time an iterator of a `DataLoader` is created (for example by `enumerate(dataloader)`), `num_workers` worker processes are created and receive the `dataset`, `collate_fn` and `worker_init_fn`; dataset access, its IO and transforms, including `collate_fn`, run in the worker ✅[^data].
2. For map-style datasets, the main process generates the indices with the sampler and sends them to the workers, so shuffle randomization is done in the main process; for iterable-style datasets, each worker gets a replica of the dataset object, so naive multi-process loading often duplicates data ✅[^data].
3. Workers are shut down once the end of the iteration is reached, or when the iterator is garbage collected ✅[^data]. With `persistent_workers` and `num_workers > 0`, the iterator is created once and reset on later epochs instead ✅[^dl-src].

### 3.4 Seeding in each worker

1. Each new iterator draws a base seed as a random `int64` using the loader's `generator` ✅[^dl-src].
2. Each worker's PyTorch seed is `base_seed + worker_id`, the base seed being a long generated by the main process with its RNG (consuming an RNG state) or by the given `generator` ✅[^data].
3. The v2.15.0 worker sets torch to 1 thread, seeds Python `random` and torch with `base_seed + worker_id`, and, if NumPy is installed, seeds NumPy's global RNG with a state derived from `base_seed` and `worker_id` ✅[^worker-src].
4. `worker_init_fn`, if not `None`, is called in each worker with the worker id (an int in `[0, num_workers - 1]`) after seeding and before data loading; there the worker's PyTorch seed is available as `get_worker_info().seed` or `torch.initial_seed()`, to seed other libraries ✅[^data].

### 3.5 Start methods

- On Unix the default start method is `forkserver` for Python >= 3.14 and `fork` for Python < 3.14; `fork` gives workers the dataset through the cloned address space and starts fast but can lead to problems with multi-threaded applications, while `forkserver` spawns workers from a separate server process, with safer isolation than `fork` ✅[^data].
- On Windows and macOS the default is `spawn`: another interpreter runs the main script, followed by the worker function that receives the dataset, `collate_fn` and other arguments through pickle serialization ✅[^data].
- The start method can be set with `multiprocessing.get_context(...)` or `multiprocessing.set_start_method(...)` ✅[^mp].

### 3.6 Pinned memory

- Host-to-GPU copies are much faster when they originate from pinned (page-locked) memory, and `pin_memory=True` makes the loader put fetched tensors in pinned memory; the default pinning logic only recognizes tensors and maps and iterables containing tensors, so a custom batch or element type is returned unpinned unless it defines a `pin_memory()` method ✅[^data].
- In v2.15.0, pinning is active only when `pin_memory` is set and `torch.accelerator.is_available()` is true, and it is forcibly disabled with a warning on MPS ✅[^dl-src].

## 4. Worked examples

### 4.1 A custom map-style dataset and one batch

The tutorial's `CustomImageDataset` reads `labels.csv` (rows such as `tshirt1.jpg, 0` and `ankleboot999.jpg, 9`) with pandas in `__init__`; `__len__` returns the number of label rows, and `__getitem__` joins `img_dir` with the row's file name, decodes the image, applies the optional transforms and returns `(image, label)` ✅[^tut-basics]. With `DataLoader(training_data, batch_size=64, shuffle=True)` over FashionMNIST, one `next(iter(train_dataloader))` printed `torch.Size([64, 1, 28, 28])` for the features and `torch.Size([64])` for the labels ✅[^tut-basics].

### 4.2 What `default_collate` and `default_convert` return

| Call | Output |
|---|---|
| `default_collate([0, 1, 2, 3])` | `tensor([0, 1, 2, 3])` |
| `default_collate(["a", "b", "c"])` | `['a', 'b', 'c']` |
| `default_collate([{"A": 0, "B": 1}, {"A": 100, "B": 100}])` | `{'A': tensor([ 0, 100]), 'B': tensor([ 1, 100])}` |
| `default_collate([Point(0, 0), Point(1, 1)])` | `Point(x=tensor([0, 1]), y=tensor([0, 1]))` |
| `default_collate([(0, 1), (2, 3)])` | `[tensor([0, 2]), tensor([1, 3])]` (a list, not a tuple) |
| `default_convert(np.array([0, 1]))` | `tensor([0, 1])` |
| `default_convert(0)` | `0` |

These are the reference page's own examples ✅[^data].

### 4.3 Sharding an `IterableDataset` across workers

An `IterableDataset` whose `__iter__` returns `iter(range(3, 7))` gives `[3, 4, 5, 6]` with `num_workers=0` and `[3, 3, 4, 4, 5, 5, 6, 6]` with `num_workers=2` ✅[^data]. A `worker_init_fn` that takes `get_worker_info().dataset` and narrows its `start` and `end` to `ceil((end - start) / num_workers)` items per worker makes `num_workers=2` give `[3, 5, 4, 6]`, worker 0 having fetched `[3, 4]` and worker 1 `[5, 6]` ✅[^data].

### 4.4 Seeding workers for reproducibility

The reproducibility note's recipe: `seed_worker(worker_id)` sets `worker_seed = torch.initial_seed() % 2**32` and calls `numpy.random.seed(worker_seed)` and `random.seed(worker_seed)`; a `torch.Generator()` seeded with `g.manual_seed(0)` is passed as `generator=g`, with `worker_init_fn=seed_worker` ✅[^rand].

### 4.5 A custom batch type that pins, and the GPU copy

The reference's `SimpleCustomBatch` stacks inputs and targets in `__init__`, and its `pin_memory()` method replaces each field with `field.pin_memory()` and returns `self`; a `collate_fn` wrapper builds it and the loader runs with `pin_memory=True` ✅[^data]. The tuning tutorial's recommended pattern is `DataLoader(dataset, pin_memory=True)` and, in the loop, `data.to(device, non_blocking=True)` and `labels.to(device, non_blocking=True)` ✅[^tut-opt].

## 5. Reference & invariants

### 5.1 `DataLoader` parameters (v2.15.0)

| Parameter | Default | Rule |
|---|---|---|
| `batch_size` | `1` | `None` disables automatic batching |
| `shuffle` | `None` in the signature | reshuffles every epoch when true |
| `sampler` | `None` | any `Iterable` with `__len__`; if given, `shuffle` must not be |
| `batch_sampler` | `None` | a batch of indices at a time; mutually exclusive with `batch_size`, `shuffle`, `sampler`, `drop_last` |
| `num_workers` | `0` | `0` loads in the main process |
| `collate_fn` | `None` | `default_collate` or `default_convert` (section 2.3) |
| `pin_memory` | `False` | copies tensors into pinned memory before returning them |
| `drop_last` | `False` | drops the last incomplete batch |
| `timeout` | `0` | if positive, the timeout for collecting a batch from workers |
| `worker_init_fn` | `None` | called in each worker after seeding |
| `multiprocessing_context` | `None` | `None` uses the OS default context |
| `generator` | `None` | RNG for `RandomSampler` and the workers' base seed |
| `prefetch_factor` (keyword-only) | `None` | becomes `2` when `num_workers > 0` |
| `persistent_workers` (keyword-only) | `False` | keeps workers alive after one pass |
| `pin_memory_device` (keyword-only) | `''` | deprecated |
| `in_order` (keyword-only) | `True` | only applies when `num_workers > 0` |

The reference's class signature lists exactly these defaults, with `prefetch_factor`, `persistent_workers`, `pin_memory_device` and `in_order` keyword-only ✅[^data]. The parameter texts:

- `sampler` can be any `Iterable` with `__len__` implemented, and if it is specified, `shuffle` must not be specified; `batch_sampler` returns a batch of indices at a time and is mutually exclusive with `batch_size`, `shuffle`, `sampler` and `drop_last` ✅[^data].
- `drop_last=True` drops the last incomplete batch when the dataset size is not divisible by the batch size, and with `False` the last batch is smaller; with an iterable-style dataset and several workers, it drops the last non-full batch of each worker's replica ✅[^data].
- `timeout`, if positive, is the timeout value for collecting a batch from workers, and should always be non-negative ✅[^data].
- `generator`, if not `None`, is used by `RandomSampler` to generate random indexes and by multiprocessing to generate `base_seed` for workers ✅[^data].
- `prefetch_factor` is the number of batches loaded in advance by each worker (`2` means `2 * num_workers` batches across all workers), with default `None` when `num_workers=0` and `2` when `num_workers > 0`; `persistent_workers=True` keeps the worker processes and their `Dataset` instances alive after the dataset has been consumed once ✅[^data].
- `pin_memory_device` is deprecated (the current accelerator is used if `pin_memory=True`), and `in_order=False` lets batches come back out of first-in, first-out order, only when `num_workers > 0` ✅[^data].

### 5.2 Errors the constructor raises (v2.15.0)

The v2.15.0 code raises `ValueError` for: a negative `num_workers` or `timeout`; `prefetch_factor` set while `num_workers == 0`, or negative; `persistent_workers=True` with `num_workers == 0`; a `multiprocessing_context` with `num_workers == 0`; with an `IterableDataset`, a `shuffle` other than `False` or `None`, a `sampler` or a `batch_sampler`; `batch_size=None` with `drop_last=True`; and setting `batch_size`, `batch_sampler`, `sampler`, `drop_last`, `dataset` or `persistent_workers` after the `DataLoader` is initialized ✅[^dl-src].

### 5.3 Rules a user must follow

- A map-style dataset with non-integral indices or keys needs a custom sampler, because the default sampler yields integral indices ✅[^data].
- To be compatible with Windows (`spawn`) when using multi-process loading, you should wrap most of the main script's code in `if __name__ == '__main__':` so it does not run again in each worker, and make sure to declare any custom `collate_fn`, `worker_init_fn` or dataset code at top level, outside the `__main__` check, because functions are pickled as references only, not bytecode; and if the `spawn` start method is used, `worker_init_fn` cannot be an unpicklable object, such as a lambda function ✅[^data].
- Either the `spawn` or the `forkserver` start method is required to use CUDA in subprocesses ✅[^mp].
- Returning CUDA tensors in multi-process loading is generally not recommended; the docs recommend automatic memory pinning (`pin_memory=True`) instead ✅[^data].
- Setting `in_order=False` can harm reproducibility and may lead to a skewed data distribution being fed to the trainer with imbalanced data ✅[^data].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "DataLoader reseeds the workers, so every random source in a worker differs"

Wrong: the docs promise only the PyTorch seed `base_seed + worker_id`, and warn that seeds for other libraries may be duplicated, causing each worker to return identical random numbers ✅[^data]. The v2.15.0 worker does reseed Python `random` and NumPy's global RNG (section 3.4), but code using NumPy `Generator` objects instead of the global RNG needs those seeded consistently as well ✅[^rand]. Harm, as the docs state it: identical random numbers in every worker. Do instead: in `worker_init_fn`, seed every other library from `torch.initial_seed()` and pass a seeded `generator` (section 4.4).

Losing side (Rank 6, outdated): a 2018 forum report on torch 0.4 shows `np.random.randint` in `__getitem__` returning `106, 450, 685, 648, 959` in every epoch with `num_workers=1`, and the answer calls it a known issue to fix with `worker_init_fn` ✅[^forum-np]. The v2.15.0 code reseeds NumPy's global RNG in each worker from a base seed that each new iterator draws (sections 3.3, 3.4), so the report does not describe that RNG today.

### 6.2 Memory grows in workers ("copy on access")

- The docs warn that after several iterations the workers consume as much CPU memory as the parent for all parent Python objects they access, so overall memory is number of workers times parent size, a problem with a very large list of file names or many workers; the simplest workaround is non-refcounted representations such as Pandas, NumPy or PyArrow objects ✅[^data].
- **Misconception: "It is a memory leak."** A commenter on issue #13246 explains that reading Python objects in forked workers adds refcount writes page by page, so memory is copied bit by bit, and that it probably is not a leak ✅[^gh13246]. Harm, as reported: memory started around 15 GB and filled all 128 GB of the machine ✅[^gh13246]. Do instead: keep big per-sample metadata in non-refcounted form, such as a tensor.
- **Misconception: "Any NumPy array fixes it."** In issue #13246, a NumPy array of dtype `object` is shown to behave like a Python list with the same growth, and the editor note says a NumPy array fixes it only for the `fork` start method and recommends e.g. a `torch.tensor` ✅[^gh13246]. The docs (Rank 1) govern section 6.2's first bullet; this Rank 6 thread narrows when the NumPy workaround holds.
- **Misconception: "Switching to `spawn` fixes it."** A 2026 contributor comment says `spawn` helps CUDA safety but is not a fix for the memory issue, since each worker re-imports torch and pickles the entire dataset ✅[^gh13246].

### 6.3 Duplicated samples from an unsharded `IterableDataset`

Each worker gets its own replica, so naive multi-process loading often duplicates data ✅[^data]; section 4.3 shows every item twice with two workers. Harm: the loader returns duplicated data. Do instead: split by `get_worker_info()` in `__iter__()` or in `worker_init_fn`.

### 6.4 `fork`, threads and CUDA: poison fork and deadlocks

- Poison fork: when an accelerator's runtime is not fork safe and is initialized before a process forks, child processes hit runtime errors; avoid initializing the accelerator before forking, or use `spawn` or `forkserver` ✅[^mp].
- Background threads are the most common cause of deadlocks: if any thread holds a lock or imports a module when `fork` is called, the subprocess is very likely to be corrupted and deadlock or fail; `multiprocessing.Queue` itself spawns such threads, while `SimpleQueue` uses none ✅[^mp].
- Rank 6 report: with DistributedDataParallel (DDP), `num_workers > 0`, `pin_memory=True` and several DataLoaders, a loader occasionally hung, and `multiprocessing_context='spawn'`, disabling pinning or one loader avoided it; the reporter traced it to one loader's pin-memory thread holding a lock while another loader forked its workers ✅[^gh130610]. This narrows the docs' `pin_memory=True` advice (section 5.3) to a caution when several loaders fork; it is one report.

### 6.5 Bus error and `/dev/shm` in containers

- Reported in Docker: `ERROR: Unexpected bus error encountered in worker. This might be caused by insufficient shared memory (shm).`, then `RuntimeError: DataLoader worker (pid 87) is killed by signal: Bus error.` ✅[^forum-shm]. The answer quotes PyTorch's own note that the container's default shared memory segment is not enough and should be raised with `--ipc=host` or `--shm-size`; the poster's company did not allow `--ipc=host` for security ✅[^forum-shm].
- The tuning tutorial's remedies for shared-memory exhaustion include fewer workers and a lower `prefetch_factor`, for example `1` instead of `2` ✅[^tut-opt].

### 6.6 Misconception: "More workers is always faster"

Wrong: the tuning tutorial says to increase workers until throughput plateaus, that too many workers waste CPU memory and can exhaust `/dev/shm`, that 2 to 4 workers per GPU is a good starting point, and that `num_workers=0` might be faster when transforms are cheap, data is already in memory, or inter-process communication costs more than the parallelism gains ✅[^tut-opt]. Inappropriate multiprocessing can also cause CPU oversubscription, with processes competing for CPU and low efficiency ✅[^mp]. Harm: wasted CPU memory, `/dev/shm` exhaustion and low efficiency. Do instead: raise `num_workers` step by step and measure throughput.

### 6.7 Misconception: "`pin_memory=True` always helps"

Wrong: pinning speeds up host-to-GPU copies (section 3.6); without an available accelerator v2.15.0 warns and does not pin, and on MPS it disables pinning ✅[^dl-src]. In the tuning tutorial's recorded run, adding `pin_memory=True` gave 1.00x over the previous step, which the page attributes to CPU transform time dominating the host-to-device transfer ✅[^tut-opt]. A custom batch type is not pinned unless it defines `pin_memory()` (section 3.6). Harm: no speedup, and possibly the multi-loader hang of section 6.4. Do instead: use `pin_memory=True` with `non_blocking=True` copies (section 4.5) and measure.

### 6.8 Doc inconsistencies settled by the v2.15.0 source (Rank 1 vs Rank 1)

- **Defaults of `shuffle` and `prefetch_factor`.** The overview signature at the top of the reference shows `shuffle=False` and `prefetch_factor=2`, and the `shuffle` parameter text says default `False` ✅[^data]. The code has `None` for both, turns `shuffle` into `bool(shuffle)` for a map-style dataset, and sets `prefetch_factor` to `2` only when `num_workers > 0` ✅[^dl-src]. So the overview holds in effect for map-style datasets with workers, but passing `prefetch_factor=2` with `num_workers=0` raises `ValueError` (section 5.2).
- **Tuples in `default_collate`.** The prose says the structure is preserved for tuples ✅[^data], but a batch of tuples comes back as a list, marked in the source as backwards compatibility ✅[^collate-src].

### 6.9 Open conflicts

- ⚖️ open conflict: **what a custom `Dataset` must implement.** The beginner tutorial (Rank 1) says a custom Dataset class must implement `__init__`, `__len__` and `__getitem__` ✅[^tut-basics]. The reference (Rank 1) says all subclasses should overwrite `__getitem__()` and could optionally overwrite `__len__()`, which many `Sampler` implementations and the default options of `DataLoader` expect ✅[^data].
- ⚖️ open conflict: **speedups in the tuning tutorial.** Its recorded run printed 3.36x for `num_workers=4, prefetch_factor=2` over a 32.3839 s baseline, and 1.09x for `persistent_workers=True` (9.6157 s to 8.8189 s) ✅[^tut-opt]; the same page's summary table lists about 2.7x and about 1.3x ✅[^tut-opt]. Both Rank 1, one page.
- ⚖️ open conflict: **is `pin_memory()` followed by a non-blocking copy slower?** The non_blocking guide's introduction says `tensor.pin_memory().to(device, non_blocking=True)` can be up to twice as slow as a plain `tensor.to(device)`, yet its recorded benchmark shows `pin_copy_to_device_nonblocking` at 301.4043 ms against 387.3048 ms for `copy_to_device` ✅[^tut-pin]. The tuning tutorial (Rank 1) says the manual pattern is slower because `pin_memory()` is blocking ✅[^tut-opt]. Both pages agree on the pattern of section 4.5, which avoids manual pinning.

## References

- [torch.utils.data — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/data.html) — PyTorch Foundation, 2026. Rank 1. Backs: dataset types, samplers, batching, collation, workers, seeding, start methods, pinning, `DataLoader` parameters, worked examples. [^data]
- [Multiprocessing best practices — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/multiprocessing.html) — PyTorch Foundation, 2026. Rank 1. Backs: poison fork, CUDA start methods, deadlocks, unguarded globals, CPU oversubscription. [^mp]
- [Reproducibility — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/randomness.html) — PyTorch Foundation, 2026. Rank 1. Backs: the `seed_worker` recipe, NumPy `Generator` objects. [^rand]
- [torch/utils/data/dataloader.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/dataloader.py) — PyTorch, 2026. Rank 1. Backs: constructor defaults and errors, default samplers and collate function, persistent iterator, pinning conditions, base seed. [^dl-src]
- [torch/utils/data/_utils/collate.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/_utils/collate.py) — PyTorch, 2026. Rank 1. Backs: tuple-to-list, equal-length sequences, float64, shared-memory stacking. [^collate-src]
- [torch/utils/data/_utils/worker.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/_utils/worker.py) — PyTorch, 2026. Rank 1. Backs: per-worker seeding of torch, `random` and NumPy. [^worker-src]
- [Datasets & DataLoaders](https://docs.pytorch.org/tutorials/beginner/basics/data_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: `CustomImageDataset`, batch shapes, the three-method statement. [^tut-basics]
- [Data Loading Optimization in PyTorch](https://docs.pytorch.org/tutorials/intermediate/intermediate_data_loading_tutorial.html) — PyTorch Tutorials 2.15.0 (Divyansh Khanna, Ramanish Singh), living. Rank 1. Backs: `num_workers` tuning advice, the pinned-memory pattern, recorded timings, `/dev/shm` remedies. [^tut-opt]
- [A guide on good usage of non_blocking and pin_memory() in PyTorch](https://docs.pytorch.org/tutorials/intermediate/pinmem_nonblock.html) — PyTorch Tutorials 2.15.0 (Vincent Moens), 2026. Rank 1. Backs: the pin-then-copy statement and its benchmark. [^tut-pin]
- [PyTorch 2.15 Release Blog](https://pytorch.org/blog/pytorch-2-15-release-blog/) — PyTorch Foundation, 2026. Rank 4. Backs: supported Python versions. [^blog]
- [Issue #13246: DataLoader num_workers > 0 causes CPU memory from parent process to be replicated in all worker processes](https://github.com/pytorch/pytorch/issues/13246) — pytorch/pytorch issue tracker, 2018–2026. Rank 6. Backs: copy-on-access mechanism, reported harm, NumPy and spawn caveats. [^gh13246]
- [Issue #130610: dataloader hangs with fork and pin memory=True](https://github.com/pytorch/pytorch/issues/130610) — pytorch/pytorch issue tracker, 2024. Rank 6. Backs: multi-loader hang with fork and pinning. [^gh130610]
- [Shm error in docker](https://discuss.pytorch.org/t/shm-error-in-docker/22755) — PyTorch Forums, 2018. Rank 6. Backs: bus error text, `--ipc=host` / `--shm-size`. [^forum-shm]
- [DataLoader behaves the same at every epoch with np.random](https://discuss.pytorch.org/t/dataloader-behaves-the-same-at-every-epoch-with-np-random/19227) — PyTorch Forums, 2018. Rank 6. Backs: the torch 0.4 repeated NumPy numbers report. [^forum-np]

## Related

- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeding in general, including `worker_init_fn` and a seeded `generator`.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop that consumes the loader's batches.
- `machine-learning/deep-learning/distributed-training.md` — `DistributedSampler`, `set_epoch`, padding vs `drop_last`.
- `performance/code-review/problem-classes-ml-and-llm-applications.md` — input-pipeline starvation as a review class.
- `python/concurrency/threads-processes-and-the-gil.md` — processes, start methods and the GIL in Python.
- `python/best-practices/memory.md` — Python object memory and reference counts.
- `machine-learning/deep-learning/data-augmentation-and-transfer-learning.md` — augmentation and transforms.
