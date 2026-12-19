# Plan: PyTorch data loading (`torch.utils.data`)

## Question
How do `torch.utils.data` `Dataset` (map-style and iterable-style), `DataLoader`, samplers, batching and collation, worker processes and pinned memory work in the current stable PyTorch (2.15.0 per the caller; the version is taken from the saved pages), and what goes wrong with workers: identical random numbers across workers, memory growth in workers, multiprocessing start methods, and deadlocks or hangs?

## Sub-questions per profile
- **taxonomy:** the official names and their relations: map-style vs iterable-style dataset, `Sampler` / `BatchSampler` / `RandomSampler` / `SequentialSampler` / `DistributedSampler` (name only), automatic batching vs disabled batching (`batch_size=None`), `collate_fn` / `default_collate` / `default_convert`, single-process vs multi-process loading, `get_worker_info`, `worker_init_fn`, `persistent_workers`, `prefetch_factor`, `pin_memory` / `pin_memory_device`, `multiprocessing_context`, `in_order`. Must find: the term the docs use for each and the one-line definition.
- **ground-truth:** the exact behaviour and defaults from the reference and notes pages: every `DataLoader` parameter with its default and the conditions under which it applies (e.g. `prefetch_factor` depends on `num_workers`; `shuffle`/`sampler` mutual exclusion); how indices flow sampler -> fetch -> collate; how `default_collate` maps types; how each worker gets a copy of the dataset and how worker seeds are set (base seed + worker id, NumPy/`random` not reseeded); how an iterable-style dataset is replicated per worker and must be split with `get_worker_info`; what `pin_memory` does and how custom batch types pin; the start-method defaults per platform and the `if __name__ == "__main__"` rule; timeouts.
- **practitioner:** official tutorials, recipes or PyTorch blog posts that show working loaders: a custom `Dataset`, a custom `collate_fn` (variable-length padding), sharding an `IterableDataset` across workers, seeding workers with `worker_init_fn` plus a seeded `generator`, `pin_memory` with `non_blocking=True` copies, choosing `num_workers` / `persistent_workers` / `prefetch_factor`. Must find: concrete code with inputs and outputs.
- **pitfall:** the failures and false beliefs with their harm and fix: identical NumPy/`random` numbers across workers; memory that grows in workers ("copy-on-access" of Python objects / refcounts, lists of Python objects vs NumPy arrays or tensors); duplicated samples from an unsharded `IterableDataset`; `fork` after CUDA or threads, `spawn` re-importing the script and needing a picklable dataset and `__main__` guard; deadlocks and hangs (shared memory `/dev/shm` limits in containers, `timeout`, worker killed by a signal); misconceptions such as "more workers is always faster" or "`pin_memory` always helps". Notes pages and the PyTorch forum / GitHub issues (Rank per `classify-source.mjs`).

## Out of scope (link, do not repeat)
- Seeding and determinism in general: `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md` (already says to seed NumPy and `random` in `worker_init_fn` and pass a seeded `Generator`; this doc gives the mechanism and links there).
- The training loop that consumes the loader: `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md` (batch size, shuffle, default collate basics).
- `DistributedSampler` details (`set_epoch`, padding vs `drop_last`): `knowledge/machine-learning/deep-learning/distributed-training.md` and the `distributed` run.
- Input-pipeline starvation as a review class: `knowledge/performance/code-review/problem-classes-ml-and-llm-applications.md`.
- Python processes, start methods and the GIL in general: `knowledge/python/concurrency/threads-processes-and-the-gil.md`, `knowledge/python/best-practices/memory.md`.
- Augmentation and torchvision transforms: `knowledge/machine-learning/deep-learning/data-augmentation-and-transfer-learning.md`.
- Other PyTorch runs: tensors, autograd, nn-and-training, devices-and-speed (CUDA streams, `.to(device)` beyond `non_blocking` with pinned memory), distributed, saving-and-shipping. Also out: `torchdata`, `datapipes`, torchvision/torchaudio dataset classes.

## Settings
- `topic: pytorch` (folder `knowledge/pytorch/`), doc name `data-loading-deep-dive.md` proposed.
- `MODE: full-verified`, `CAP: 4` sources per profile.
- Seeds (candidates; workers confirm each URL):
  - taxonomy: https://docs.pytorch.org/docs/stable/data.html
  - ground-truth: https://docs.pytorch.org/docs/stable/data.html, https://docs.pytorch.org/docs/stable/notes/multiprocessing.html, https://docs.pytorch.org/docs/stable/notes/randomness.html
  - practitioner: none supplied (the worker searches the official tutorials, recipes and pytorch.org blog)
  - pitfall: https://docs.pytorch.org/docs/stable/notes/multiprocessing.html, https://docs.pytorch.org/docs/stable/notes/randomness.html, plus discuss.pytorch.org / GitHub issues found by search
- Rate limits: every worker is told that eight other sessions fetch at the same time: on a rate limit, wait, retry once, then list the page as failed rather than loop.
- Probes: only CPU-only `python3` standard-library probes (e.g. `multiprocessing` start-method default on Linux, fork copying a module-level `random` state so children draw the same numbers). No probe imports `torch`; torch behaviour rests on the saved pages.

## Token estimate
- 4 workers x ~135k = ~540k.
- Judge: <= 80 claims x ~2,600 = ~210k per round; 1 round expected, up to 3 with 2 patch rounds (~630k).
- Orchestrator reading passages and writing: ~150-200k.
- Total: ~0.9M expected, ~1.4M worst case.
