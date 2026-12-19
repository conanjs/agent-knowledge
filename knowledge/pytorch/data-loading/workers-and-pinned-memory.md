---
schema: knowledge-doc/v1
type: concept
topic: pytorch/data-loading
status: verified
applies-to: ["PyTorch 2.15 (docs pages titled 2.15, source at tag v2.15.0)", "Python 3.11 to 3.15", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, dataloader, num_workers, multiprocessing, fork, spawn, forkserver, worker_init_fn, seeding, iterabledataset, pin_memory, non_blocking, persistent_workers]
derived-from: [pytorch/data-loading/data-loading-deep-dive.md]
ranked-sources: true
---

# PyTorch DataLoader workers and pinned memory

## Summary
**TL;DR:** Setting `num_workers` to a positive integer makes a `DataLoader` fetch samples in that many worker processes ✅[^data]. Each worker holds its own copy of the dataset object, is started with the platform's start method (`fork`, `forkserver` or `spawn`), and gets the PyTorch seed `base_seed + worker_id`, while seeds for other libraries may be duplicated ✅[^data]. `pin_memory=True` puts the fetched tensors in pinned (page-locked) memory, from which host-to-GPU copies are much faster ✅[^data].
**Use this when:** you choose `num_workers`, `prefetch_factor`, `persistent_workers` or `pin_memory`; workers return identical random numbers or duplicated samples; memory grows with the number of workers; a worker dies with a bus error; a loader hangs; or a script that works on Linux fails on Windows.
**Not this doc:** how a batch is built from sampler, dataset and `collate_fn` → `pytorch/data-loading/datasets-samplers-and-collation.md`; each parameter's default and constructor errors → `pytorch/data-loading/dataloader-options.md`; Python processes and start methods in general → `python/concurrency/threads-processes-and-the-gil.md`; seeding in general → `machine-learning/ml-systems/reproducibility-and-determinism.md`.

## Problem
Reading, decoding and transforming samples is Python work, and within one Python process the Global Interpreter Lock (GIL) prevents fully parallelizing Python code across threads ✅[^data]. PyTorch therefore loads data in separate processes when asked ✅[^data]. Processes do not share Python objects the way threads do, and that changes what the same dataset code does: the dataset exists once per worker, a random number generator (RNG) exists once per worker, an iterable dataset is iterated once per worker, and everything a worker needs has to reach it by a process fork (the operating system clones the running process, memory included) or by pickling (Python's way of turning an object into bytes that another process can rebuild). Code that is correct with `num_workers=0` can therefore return duplicates, repeat "random" augmentations, use several times the memory, or fail to start, with no change other than the worker count or the operating system.

## Mental model
**Analogy:** a restaurant that opens extra kitchens. The main process is the head chef who decides the order of the tickets (the sampler's indices) and hands them out. Each worker is a cook in a separate kitchen with a **photocopy** of the whole recipe book (the dataset object): a note written in one copy is invisible in the others. Each cook also brings a personal set of dice (the RNGs); the restaurant issues one numbered set per cook (the PyTorch seed), but dice the cook brought from elsewhere (another library's RNG) may be identical in every kitchen. Pinned memory is a loading bay that is never moved or cleared, right beside the delivery van (the GPU, graphics processing unit): goods placed there leave faster.

**Artifact:** the reproducibility note's recipe, which gives each worker's other libraries their own seed and makes the base seed repeatable ✅[^rand]:
```python
def seed_worker(worker_id):
    worker_seed = torch.initial_seed() % 2**32
    numpy.random.seed(worker_seed)
    random.seed(worker_seed)

g = torch.Generator()
g.manual_seed(0)

DataLoader(train_dataset, batch_size=batch_size, num_workers=num_workers,
           worker_init_fn=seed_worker, generator=g)
```

## How it works
1. **Default: one process.** A `DataLoader` uses single-process loading by default: data is fetched in the process the loader was initialized in, so loading may block computing ✅[^data].
2. **Creating the workers.** With `num_workers > 0`, each time an iterator of the loader is created (for example by `enumerate(dataloader)`), `num_workers` worker processes are created and the `dataset`, `collate_fn` and `worker_init_fn` are passed to each ✅[^data]. Dataset access, its input/output and its transforms, including `collate_fn`, then run in the worker process ✅[^data].
3. **How the objects reach a worker: the start method** (the way Python creates a child process).
   - On Unix the default start method is `forkserver` for Python >= 3.14 and `fork` for Python < 3.14 ✅[^data].
   - With `fork`, child workers typically can access the dataset and the Python argument functions directly through the cloned address space; this can have a fast start-up, but can lead to problems with multi-threaded applications ✅[^data].
   - On Unix platforms that support it, `forkserver` starts a separate server process first and spawns all new workers from it, providing safer isolation than `fork`, especially with threads, while avoiding some of the overhead of pure `spawn` ✅[^data].
   - On Windows and macOS the default is `spawn`: another interpreter is launched which runs the main script, followed by the internal worker function, which receives the dataset, `collate_fn` and other arguments through pickle serialization ✅[^data].
   - The start method can be set by creating a context with `multiprocessing.get_context(...)` or with `multiprocessing.set_start_method(...)` ✅[^mp]; the loader's `multiprocessing_context` argument takes a context or a start-method name, and `None` means the operating system's default ✅[^data][^dl-src].
4. **Who picks the samples.** For a map-style dataset, the main process generates the indices with the sampler and sends them to the workers, so any shuffle randomization is done in the main process ✅[^data]. For an iterable-style dataset there are no indices: each worker process gets a replica of the dataset object and iterates it, so naive multi-process loading will often result in duplicated data ✅[^data].
5. **Seeding each worker.**
   - When an iterator object is constructed, v2.15.0 draws a base seed as a random 64-bit integer using the loader's `generator` ✅[^dl-src].
   - Each worker's PyTorch seed is `base_seed + worker_id`; the base seed is generated by the main process with its RNG, consuming an RNG state, or with the specified `generator` ✅[^data].
   - The v2.15.0 worker loop sets torch to one thread, seeds Python's `random` and torch with `base_seed + worker_id`, and, if NumPy is installed, seeds NumPy's global RNG with a state derived from `base_seed` and `worker_id` ✅[^worker-src].
   - What the documentation promises is narrower: the PyTorch seed, with the warning that seeds for other libraries may be duplicated upon initializing workers, causing each worker to return identical random numbers ✅[^data].
6. **`worker_init_fn` and `get_worker_info()`.** `worker_init_fn`, if not `None`, is called in each worker with the worker id, after seeding and before data loading ✅[^data]. Inside a worker, `get_worker_info()` returns an object with `id`, `num_workers`, `seed` and `dataset` (this process's copy); in the main process it returns `None` ✅[^data]. The worker's PyTorch seed is also available as `torch.initial_seed()`, to seed other libraries before loading ✅[^data].
7. **Prefetching and order.** `prefetch_factor` is the number of batches loaded in advance by each worker, so `2` means `2 * num_workers` batches prefetched across all workers ✅[^data]. With `in_order=True`, the default, batches are returned in order ✅[^tut-opt].
8. **Shutdown and persistent workers.** Workers are shut down once the end of the iteration is reached, or when the iterator is garbage collected ✅[^data]. By default they are therefore shut down and restarted between epochs, which costs start-up time at every epoch boundary ✅[^tut-opt]. With `persistent_workers=True` and `num_workers > 0`, v2.15.0 creates the iterator once and resets it for later epochs ✅[^dl-src], which keeps the workers' `Dataset` instances alive ✅[^data].
9. **Memory per worker.** After several iterations the workers consume the same amount of CPU (central processing unit) memory as the parent process for all Python objects of the parent that they access, so overall memory is the number of workers times the size of the parent process ✅[^data]. The documentation's simplest workaround is to replace Python objects with non-refcounted representations such as Pandas, NumPy or PyArrow objects ✅[^data], that is, containers that hold the values in one block and keep no reference count per item.
10. **Pinned memory.** Ordinary CPU tensor memory is pageable; pinned (page-locked) memory cannot be swapped out to disk, and when CUDA (NVIDIA's GPU platform) sends pageable data to the GPU it must first create a page-locked copy ✅[^tut-pin]. Host-to-GPU copies are much faster when they originate from pinned memory, and `pin_memory=True` makes the loader put the fetched tensors there ✅[^data]. In v2.15.0 pinning is active only when `pin_memory` is set and `torch.accelerator.is_available()` is true ✅[^dl-src]. When pinning is active and there are workers, the multi-process iterator starts a daemon thread (a background thread that does not keep the process alive) in the main process that runs the pinning loop; when it is active without workers, each batch is pinned as it is fetched ✅[^dl-src].
11. **What gets pinned.** The default pinning logic only recognizes tensors and maps and iterables containing tensors; a batch or element of a custom type is returned unpinned unless the type defines a `pin_memory()` method ✅[^data]. The reference's `SimpleCustomBatch` does this: its `pin_memory()` replaces each field with `field.pin_memory()` and returns `self` ✅[^data].
12. **The non-blocking copy.** With `non_blocking=False`, the default, a copy to the GPU blocks the main thread until it is synchronized; with `non_blocking=True` no synchronization is triggered and the host thread is not blocked ✅[^tut-pin]. The tuning tutorial's recommended pattern is `DataLoader(dataset, pin_memory=True)` and, in the loop, `data.to(device, non_blocking=True)` ✅[^tut-opt].

## Worked example
One run of the lab script `p04_data.py` on Windows, where the default start method is `spawn`; the run printed `default start method: spawn` ✅[^lab]. No GPU was used. Results on Linux, where workers are forked or started by a fork server, can differ.

**Step 1: the script is run again in every worker.** The script's first statement after the imports, at top level, prints the versions; the dataset classes and one helper function are also defined at top level, and every other statement runs under `if __name__ == "__main__":`. The output starts with the line `torch 2.15.0+cpu numpy 2.5.5` nine times ✅[^lab]. The script iterates four loaders with two workers each, which is eight worker processes plus the main process: nine runs of the top-level code, as the `spawn` description in How it works step 3 predicts.

**Step 2: workers are separate processes.** A dataset whose `__getitem__` returns `os.getpid()`, loaded with `num_workers=2`, printed ✅[^lab]:
```
worker pids differ from main: True | distinct worker pids: 2
```

**Step 3: random numbers per worker.** A four-item dataset returns, per item, one number from NumPy's global RNG, one from Python's `random` and one from torch. The main process seeds all three with 0, then iterates `DataLoader(Rand(), num_workers=2, batch_size=1)` twice ✅[^lab]:
```
epoch 0 (numpy, random, torch): [(522, 218, 906), (234, 791, 724), (297, 818, 10), (407, 832, 2)]
epoch 1 (numpy, random, torch): [(68, 775, 226), (142, 939, 932), (784, 223, 483), (434, 10, 614)]
```
No row repeats, and within each of the three columns all eight values differ: in this run the two workers did not return identical numbers, in either epoch, from any of the three libraries. This matches the v2.15.0 worker loop seeding all three (How it works step 5). It is one run under `spawn`, so it does not show what a forked worker inherits.

**Step 4: an iterable dataset is iterated once per worker.** An `IterableDataset` whose `__iter__` returns `iter(range(6))`, loaded with `num_workers=2, batch_size=None`; the script sorts the items before printing ✅[^lab]:
```
[0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]
```
Six items became twelve: each of the two replicas produced the whole range. The reference shows the same for `range(3, 7)`: `[3, 4, 5, 6]` with `num_workers=0` and `[3, 3, 4, 4, 5, 5, 6, 6]` with `num_workers=2` ✅[^data]. Its fix is a `worker_init_fn` that takes `get_worker_info().dataset` and narrows that copy's `start` and `end` to `ceil((end - start) / num_workers)` items per worker, after which two workers give `[3, 5, 4, 6]`, worker 0 having fetched `[3, 4]` and worker 1 `[5, 6]` ✅[^data].

**Step 5: `pin_memory=True` with no accelerator.** The first batch of `DataLoader(torch.ones(4, 2), batch_size=2, pin_memory=True)` printed `is_pinned: False`, with the warning `'pin_memory' argument is set as true but no accelerator is found, then device pinned memory won't be used.` ✅[^lab]

## Edge cases
| Case | What happens | Why |
|---|---|---|
| An `IterableDataset` with `num_workers > 0` and no sharding | In the lab run (Windows, `spawn`, two workers) every item came back twice, once per worker (Worked example, step 4) ✅[^lab] | Each worker has a different copy of the dataset object; configure each copy in `__iter__()` or in `worker_init_fn`, using `get_worker_info()` ✅[^data] |
| `drop_last=True` with an iterable-style dataset and several workers | The last non-full batch of **each** worker's replica is dropped ✅[^data] | Each worker process gets its own replica of the dataset object ✅[^data] |
| Random augmentation with a library other than torch | The documentation warns that seeds for other libraries may be duplicated, so every worker can return identical random numbers ✅[^data]. The v2.15.0 worker loop reseeds Python `random` and NumPy's global RNG ✅[^worker-src], but NumPy `Generator` objects, which are not the global RNG, need to be seeded consistently as well ✅[^rand] | Seed every other library in `worker_init_fn` from `torch.initial_seed()` and pass a seeded `generator` (the recipe in Mental model) ✅[^rand] |
| An old report: NumPy numbers repeat in every epoch | Rank 6, outdated: a 2018 forum post on torch `0.4.0a0` shows `np.random.randint` in `__getitem__` giving `106, 450, 685, 648, 959` in each of three epochs with `num_workers=1`; the answer calls it a known issue and points to `worker_init_fn` ✅[^forum-np] | The v2.15.0 worker loop seeds NumPy's global RNG from the base seed and the worker id ✅[^worker-src], and the base seed is drawn when an iterator is constructed ✅[^dl-src], so for a loader without `persistent_workers`, which builds a new iterator for each epoch, the report does not describe that RNG in 2.15. In the lab run (Windows, `spawn`, two workers, no `persistent_workers`) the NumPy column differed between the two epochs ✅[^lab] |
| Memory grows as workers run | The documentation: workers end up consuming as much CPU memory as the parent for the parent's Python objects they access, a problem with a very large list of file names or many workers ✅[^data]. Rank 6: the reporter of issue #13246 saw a process start around 15 GB and fill all 128 GB ✅[^gh13246] | Rank 6: a commenter explains that reading Python objects in forked workers writes their reference counts, so memory pages are copied bit by bit ("copy on access"), and that it probably is not a leak ✅[^gh13246] |
| "A NumPy array fixes the memory growth" | Rank 6, a narrowing of the documentation's workaround: in issue #13246 a NumPy array of dtype `object` behaves like a Python list, with the same growth, and the issue's editor note says a NumPy array fixes it only for the `fork` start method and suggests, for example, a `torch.tensor` ✅[^gh13246] | An object array stores references to separate Python objects, each with its own reference count ✅[^gh13246]. The documentation (Rank 1) names NumPy among the non-refcounted representations ✅[^data] |
| "Switching to `spawn` fixes the memory growth" | Rank 6: a later comment in issue #13246 says `spawn` helps with CUDA safety but is not a fix for the memory issue, because each worker must re-import torch and pickle the entire dataset ✅[^gh13246] | One comment; no saved official page measures it |
| A script with workers under `spawn`, the default on Windows and macOS | In the lab run on Windows under `spawn`, the script's top-level code ran again once per worker (Worked example, step 1) ✅[^lab]. The reference's two steps for compatibility with Windows: wrap most of the main script in `if __name__ == '__main__':`, and declare any custom `collate_fn`, `worker_init_fn` or dataset code at top level, outside that check ✅[^data] | Functions are pickled as references only, not bytecode ✅[^data] |
| `worker_init_fn=lambda …` with `spawn` | Not allowed: with the `spawn` start method `worker_init_fn` cannot be an unpicklable object such as a lambda function ✅[^data] | The arguments reach the worker through pickle serialization ✅[^data] |
| CUDA used inside worker processes | Either the `spawn` or the `forkserver` start method is required to use CUDA in subprocesses ✅[^mp] | "Poison fork": when an accelerator's runtime is not fork safe and is initialized before a process forks, child processes hit runtime errors ✅[^mp] |
| Workers return CUDA tensors | Generally not recommended; the documentation recommends automatic memory pinning (`pin_memory=True`) instead ✅[^data] | Many subtleties in using CUDA and sharing CUDA tensors in multiprocessing ✅[^data] |
| `fork` while a background thread is running | The subprocess is very likely to be in a corrupted state and to deadlock or fail in a different way, if any thread holds a lock or imports a module when `fork` is called ✅[^mp] | Background threads are the most common cause of deadlocks; `multiprocessing.Queue` itself spawns several threads, while `SimpleQueue` uses none ✅[^mp] |
| Several loaders with `fork`, workers and `pin_memory=True` | Rank 6, one report: with DistributedDataParallel (DDP), `num_workers > 0`, `pin_memory=True` and several loaders (train, valid, test), a loader occasionally hung; `multiprocessing_context='spawn'`, turning pinning off, or using one loader avoided it ✅[^gh130610] | The reporter traced it to one loader's pin-memory thread holding a lock while another loader forked its workers ✅[^gh130610]; the pinning thread exists in v2.15.0 ✅[^dl-src]. It qualifies the `pin_memory=True` advice when several loaders fork; the saved page names no fixed version |
| Bus error in a container | Rank 6, reported in Docker: `ERROR: Unexpected bus error encountered in worker. This might be caused by insufficient shared memory (shm).` then `RuntimeError: DataLoader worker (pid 87) is killed by signal: Bus error.` ✅[^forum-shm] | The answer quotes PyTorch's note that the container's default shared memory segment is not enough and should be raised with `--ipc=host` or `--shm-size`; the poster's company did not allow `--ipc=host` ✅[^forum-shm]. The tuning tutorial's other remedies: fewer workers, `prefetch_factor=1` instead of `2`, smaller batches ✅[^tut-opt] |
| `pin_memory=True` without an accelerator, or on MPS (Metal Performance Shaders, Apple's GPU backend) | v2.15.0 warns and does not pin; on MPS it forcibly disables pinning with a warning ✅[^dl-src]. Lab run on a CPU-only Windows machine: Worked example, step 5 ✅[^lab] | Pinning needs `torch.accelerator.is_available()` ✅[^dl-src] |
| `non_blocking=True` on a copy from GPU to CPU | `cuda_tensor.to("cpu", non_blocking=True).mean()` will result in erroneous outputs, while the CPU-to-GPU direction executes correctly ✅[^tut-pin] | The guide lists it among its considerations for asynchronous transfers ✅[^tut-pin] |
| `in_order=False` | Batches may come back out of first-in, first-out order; this can harm reproducibility and may feed a skewed data distribution to the trainer with imbalanced data ✅[^data] | Only applies when `num_workers > 0` ✅[^data] |
| ⚖️ open conflict: how much the tuning tutorial's steps gain | Its recorded run printed 3.36x for `num_workers=4, prefetch_factor=2` over a 32.3839 s baseline, and 1.09x for `persistent_workers=True` (9.6157 s to 8.8189 s) ✅[^tut-opt]. The same page's summary table lists about 2.7x and about 1.3x for the same two steps ✅[^tut-opt] | Both Rank 1, one page; nothing settles it. The page itself says actual speedups will vary with the workload ✅[^tut-opt] |
| ⚖️ open conflict: is `tensor.pin_memory()` followed by a non-blocking copy slower than a plain copy? | The non_blocking guide's introduction says `tensor.pin_memory().to(device, non_blocking=True)` can be up to twice as slow as a plain `tensor.to(device)` ✅[^tut-pin], and the tuning tutorial says the manual pattern is slower because `pin_memory()` is blocking ✅[^tut-opt]. The guide's own recorded benchmark shows `pin_copy_to_device_nonblocking` at 301.4043 ms against 387.3048 ms for `copy_to_device` ✅[^tut-pin] | Both Rank 1; nothing settles it. The tuning tutorial's recommended pattern avoids manual pinning: `pin_memory=True` in the loader, then `to(device, non_blocking=True)` ✅[^tut-opt] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `num_workers=0` | Often more readable error traces, useful for debugging; may be preferred when resources for sharing data among processes are limited or the dataset is small and fits in memory ✅[^data]. Might be faster when transforms are cheap, data is already in memory, or inter-process communication costs more than the parallelism gains ✅[^tut-opt] | Data loading may block computing ✅[^data] |
| More workers | Parallel transforms; the tuning tutorial says to increase workers until throughput plateaus, with 2 to 4 workers per GPU as a starting point ✅[^tut-opt] | Too many workers waste CPU memory and can exhaust `/dev/shm`, the Linux shared-memory file system ✅[^tut-opt]; inappropriate multiprocessing can cause CPU oversubscription, with processes competing for CPU and low efficiency ✅[^mp] |
| `fork` | Workers typically can access the dataset through the cloned address space; can start fast ✅[^data] | Can lead to problems with multi-threaded applications ✅[^data]; using CUDA in subprocesses requires `spawn` or `forkserver` instead ✅[^mp] |
| `forkserver` | Safer isolation than `fork`, especially with threads, while avoiding some of the overhead of pure `spawn` ✅[^data]; allows CUDA in subprocesses ✅[^mp] | Not available everywhere: the reference speaks of Unix platforms that support it ✅[^data] |
| `spawn` | A clean initialization of each process; allows CUDA in subprocesses ✅[^mp] | The main script is re-run and arguments are pickled, so the script needs the `__main__` guard and top-level definitions ✅[^data] |
| `persistent_workers=True` | Removes the repeated worker start-up at each epoch boundary; helps most when training for many epochs on smaller datasets ✅[^tut-opt] | The workers and their `Dataset` instances stay alive after the dataset has been consumed ✅[^data]; 1.09x in the tutorial's recorded run ✅[^tut-opt] |
| A higher `prefetch_factor` | More batches ready ahead of the training step: `prefetch_factor * num_workers` in total ✅[^data] | More shared memory in use; the tuning tutorial lowers it to `1` when shared memory runs out ✅[^tut-opt] |
| `pin_memory=True` with `non_blocking=True` copies | Faster host-to-GPU copies ✅[^data] that do not block the host thread ✅[^tut-pin] | Pinned memory is more limited than pageable memory ✅[^tut-pin]; in the tuning tutorial's recorded run it gave 1.00x over the previous step, which the page attributes to CPU transform time dominating the host-to-device transfer ✅[^tut-opt] |

## Takeaways
- Shard every `IterableDataset` (give each worker its own part of the data) by `get_worker_info()` before raising `num_workers` above 0. [rule-candidate]
- Seed other libraries in `worker_init_fn` from `torch.initial_seed()` and pass a seeded `generator`; do not rely on what a version's worker loop happens to reseed. [rule-candidate]
- Keep the main script under `if __name__ == "__main__":` and define datasets, `collate_fn` and `worker_init_fn` at module top level, so the same script runs under `spawn`. [rule-candidate]
- Hold large per-sample metadata in tensors or plain numeric arrays, not in Python lists or dictionaries.
- Raise `num_workers` step by step and measure throughput; more workers is not always faster.
- Let the loader pin (`pin_memory=True`) and copy with `non_blocking=True`; do not call `tensor.pin_memory()` by hand in the loop.
- Use `spawn` or `forkserver` when workers or several loaders meet CUDA or threads.

## Verification status
- Verified: 121 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p04_data.txt` holds this run. [^lab]
- [torch.utils.data — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/data.html) — PyTorch Foundation, 2026. Rank 1. Backs: single- and multi-process loading, worker creation and shutdown, start methods per platform, seeding, `worker_init_fn`, `get_worker_info()`, the memory warning, the sharding example, pinned memory, the Windows rules. [^data]
- [Multiprocessing best practices — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/multiprocessing.html) — PyTorch Foundation, 2026. Rank 1. Backs: poison fork, CUDA start methods, setting the start method, deadlocks, CPU oversubscription. [^mp]
- [Reproducibility — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/randomness.html) — PyTorch Foundation, 2026. Rank 1. Backs: the `seed_worker` recipe, NumPy `Generator` objects. [^rand]
- [torch/utils/data/dataloader.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/dataloader.py) — PyTorch, 2026. Rank 1. Backs: the base seed, the persistent iterator, pinning conditions, the pinning thread, `multiprocessing_context`. [^dl-src]
- [torch/utils/data/_utils/worker.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/_utils/worker.py) — PyTorch, 2026. Rank 1. Backs: per-worker seeding of torch, `random` and NumPy, one torch thread per worker. [^worker-src]
- [Data Loading Optimization in PyTorch](https://docs.pytorch.org/tutorials/intermediate/intermediate_data_loading_tutorial.html) — PyTorch Tutorials 2.15.0 (Divyansh Khanna, Ramanish Singh), living. Rank 1. Backs: `num_workers` tuning advice, worker restart between epochs, the pinned-memory pattern, recorded timings and the summary table, shared-memory remedies. [^tut-opt]
- [A guide on good usage of non_blocking and pin_memory() in PyTorch](https://docs.pytorch.org/tutorials/intermediate/pinmem_nonblock.html) — PyTorch Tutorials 2.15.0 (Vincent Moens), 2026. Rank 1. Backs: pageable versus pinned memory, blocking and non-blocking copies, the pin-then-copy statement and its benchmark, the GPU-to-CPU caveat. [^tut-pin]
- [Issue #13246: DataLoader num_workers > 0 causes CPU memory from parent process to be replicated in all worker processes](https://github.com/pytorch/pytorch/issues/13246) — pytorch/pytorch issue tracker, 2018–2026. Rank 6. Backs: Edge cases, the copy-on-access explanation, reported harm, NumPy and `spawn` caveats. [^gh13246]
- [Issue #130610: dataloader hangs with fork and pin memory=True](https://github.com/pytorch/pytorch/issues/130610) — pytorch/pytorch issue tracker, 2024. Rank 6. Backs: Edge cases, the multi-loader hang with fork and pinning. [^gh130610]
- [Shm error in docker](https://discuss.pytorch.org/t/shm-error-in-docker/22755) — PyTorch Forums, 2018. Rank 6. Backs: Edge cases, bus error text, `--ipc=host` / `--shm-size`. [^forum-shm]
- [DataLoader behaves the same at every epoch with np.random](https://discuss.pytorch.org/t/dataloader-behaves-the-same-at-every-epoch-with-np-random/19227) — PyTorch Forums, 2018. Rank 6. Backs: Edge cases, the torch 0.4 repeated NumPy numbers report. [^forum-np]

## Related
- `pytorch/data-loading/datasets-samplers-and-collation.md` — how the sampler, the dataset and `collate_fn` build a batch.
- `pytorch/data-loading/dataloader-options.md` — every parameter's default, condition and constructor error.
- `pytorch/data-loading/data-loading-deep-dive.md` — the full investigation this doc was distilled from.
- `python/concurrency/threads-processes-and-the-gil.md` — processes, start methods and the GIL in Python.
- `python/best-practices/memory.md` — Python object memory and reference counts.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeding in general, including `worker_init_fn` and a seeded `generator`.
- `machine-learning/deep-learning/distributed-training.md` — `DistributedSampler` and multi-process training.
- `performance/code-review/problem-classes-ml-and-llm-applications.md` — input-pipeline starvation as a review class.
