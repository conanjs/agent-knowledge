# Plan: PyTorch distributed data-parallel training (DDP and `torch.distributed`)

## Question
How does `torch.nn.parallel.DistributedDataParallel` (DDP) train one model on several processes in the current stable PyTorch: process groups and their initialization, backends, launching with `torchrun`, `DistributedSampler`, `SyncBatchNorm`, saving and loading checkpoints; how does it differ from `torch.nn.DataParallel`; and what does the `torch.distributed` package provide (collectives, point-to-point, stores, launch, debugging)? Written as best practice for a PyTorch user, every version taken from the saved pages (the caller read PyTorch 2.15.0 as the stable release on 2026-12-16; `applies-to` names what the pages show).

## Sub-questions per profile
- **taxonomy:** the vocabulary and its parts, as the official docs name them: process group, world size, global rank and local rank, backend (`nccl`, `gloo`, `mpi`, and any other the page lists), initialization method (`env://`, `tcp://`, `file://`, store), `torchrun` / elastic launch, `DistributedDataParallel`, `DataParallel`, `Reducer` and buckets, `DistributedSampler`, `SyncBatchNorm`, collective vs point-to-point operations, `ReduceOp`. Must find: the official name and one-line definition of each term, and which module owns it.
- **ground-truth:** the exact contract, from the reference and notes pages: `init_process_group` arguments and defaults (backend, `init_method`, `world_size`, `rank`, `timeout`, `device_id`), which backend supports which collective on CPU and GPU, the environment variables `torchrun` sets; the `DistributedDataParallel` constructor arguments and defaults (`device_ids`, `output_device`, `broadcast_buffers`, `bucket_cap_mb`, `find_unused_parameters`, `gradient_as_bucket_view`, `static_graph`), `no_sync()`, `join()`; the DDP internals in the notes page (construction broadcast, Reducer hooks, bucketing, all-reduce overlap); `DistributedSampler` arguments (`num_replicas`, `rank`, `shuffle`, `seed`, `drop_last`) and `set_epoch`; `SyncBatchNorm` and `convert_sync_batchnorm` with their stated limits; what the `DataParallel` page says about it versus DDP; the checkpoint guidance (save on one rank, `barrier`, `map_location`). Must find: every rule with its modal verb (MUST / SHOULD / may) and every default value exactly.
- **practitioner:** how the official tutorials and recipes (docs.pytorch.org/tutorials, pytorch.org blog) set up a DDP training script end to end: one process per GPU, `torchrun` launch, `setup`/`cleanup`, wrapping the model, sampler and `set_epoch`, saving a checkpoint on rank 0 and loading it on other ranks with `map_location`, multi-node launch, fault tolerance with elastic restarts. Must find: a complete runnable example with its stated inputs and outputs, and each step the tutorial recommends.
- **pitfall:** what goes wrong and the misconceptions, from the notes pages, the warnings on the reference pages and the PyTorch forum (discuss.pytorch.org): forgetting `set_epoch`, no sampler (every rank sees the same data), unused parameters and `find_unused_parameters`, ranks taking different control flow and hanging in a collective, changing the model after wrapping, `DataParallel` being slower than DDP, the `module.` prefix in saved `state_dict` keys, loading a checkpoint without `map_location`, `SyncBatchNorm` limits, the effective learning rate / averaged gradients, NCCL timeouts and `TORCH_DISTRIBUTED_DEBUG` / `monitored_barrier`. Must find: each false belief stated by a source, its harm as the source states it, and what to do instead.

## Out of scope (link instead of repeating)
- Theory of data, sharded (ZeRO/FSDP), tensor, pipeline, sequence and expert parallelism; what each collective computes; the 2-process gloo DDP lab: `knowledge/machine-learning/deep-learning/distributed-training.md` (verified, PyTorch 2.15.0). This doc links to it and does not re-explain the collectives or the parallelism choice; FSDP2 / `torch.distributed.tensor` / pipelining APIs are out of scope beyond a one-line pointer in the package map.
- Gradient accumulation and memory budget: `knowledge/machine-learning/deep-learning/mixed-precision-and-memory-saving.md`.
- Batch statistics in batch norm: `knowledge/machine-learning/deep-learning/normalization-and-dropout.md`.
- Reduction order and run-to-run differences: `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md`.
- The training loop itself: `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md`; optimizers: `optimizers-and-learning-rate-schedules.md`.
- Other PyTorch runs of today (not to repeat): `DataLoader` in general (data-loading), `torch.save`/`state_dict` in general (saving-and-shipping), devices and CUDA (devices-and-speed). This doc keeps only the distributed part of each: the sampler, saving on one rank and loading across ranks.

## Settings
- `topic:` `pytorch` (folder `knowledge/pytorch/` exists)
- `MODE:` full-verified
- `CAP:` 4 sources per profile
- Seeds (candidates, each worker confirms the URL):
  - taxonomy: https://docs.pytorch.org/docs/stable/distributed.html, https://docs.pytorch.org/docs/stable/notes/ddp.html
  - ground-truth: https://docs.pytorch.org/docs/stable/generated/torch.nn.parallel.DistributedDataParallel.html, https://docs.pytorch.org/docs/stable/distributed.html, https://docs.pytorch.org/docs/stable/generated/torch.nn.SyncBatchNorm.html, https://docs.pytorch.org/docs/stable/notes/ddp.html
  - practitioner: none supplied; search the official tutorials and recipes on docs.pytorch.org/tutorials and the pytorch.org blog
  - pitfall: https://docs.pytorch.org/docs/stable/notes/ddp.html, https://docs.pytorch.org/docs/stable/generated/torch.nn.parallel.DistributedDataParallel.html (its warnings); plus the forum (discuss.pytorch.org)
- Every worker: on a rate limit, wait, then retry once; list a page that still fails instead of looping on it (eight sessions fetch at the same time).
- Probes: only CPU-only `python3` with the standard library runs in the harness, so expect none; claims about torch behaviour rest on the saved pages.

## Token estimate
- 4 workers x about 135k = about 540k
- Judge: at most 80 claims x 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k)
- Orchestrator (reading passages, writing, scripts): about 150k–250k
- Expected total about 0.9M–1.0M tokens; worst case about 1.4M
