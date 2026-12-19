---
schema: topic-index/v1
kind: subtopic
topic: pytorch/distributed
last-updated: 2026-12-16
---

# PyTorch distributed training with DistributedDataParallel

How PyTorch 2.15 trains one model in several processes: the `torch.distributed` process group, its backends and initialization methods, what `DistributedDataParallel` (DDP) does at construction, forward and backward, `DistributedSampler` and `set_epoch`, `SyncBatchNorm`, saving a checkpoint from one rank and loading it with `map_location`, launching with `torchrun`, and how DDP differs from `DataParallel`. The docs rest on the documentation, the official tutorials and the source at tag `v2.15.0`: no multi-process or multi-GPU run was made for them. Not covered: fully sharded data parallel (`FSDP2`), `DeviceMesh`, tensor and pipeline parallelism, the remote procedure call framework, DDP communication hooks, `ZeroRedundancyOptimizer`, and the theory of data parallelism and the collectives (see `machine-learning/deep-learning/distributed-training.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [distributed-data-parallel.md](distributed-data-parallel.md) | concept | One replica per process, the construction broadcast, bucketed all-reduce of gradients during backward, `DistributedSampler` and `set_epoch`, `SyncBatchNorm`, DDP against `DataParallel`; edge cases with the two open conflicts on `init_process_group` | verified |
| [write-a-ddp-training-script.md](write-a-ddp-training-script.md) | how-to | The steps of the official `torchrun` script: device per local rank, `init_process_group`, wrapping, sampler, snapshot from one process and `map_location`, cleanup, launch commands; Verify and a troubleshooting table | verified |
| [process-groups-backends-and-launch.md](process-groups-backends-and-launch.md) | reference | `init_process_group` arguments and defaults, initialization methods, the backend capability table, `ReduceOp`, debugging switches, the environment variables and options of `torchrun` | verified |
| [distributed-deep-dive.md](distributed-deep-dive.md) | deep-dive | The judged deep dive behind the three docs: vocabulary, the DDP mechanism step by step, the official script, the sampler split with a probe, defaults and rules, misconceptions and conflicts between sources | verified |

## References
- [Distributed communication package - torch.distributed](https://docs.pytorch.org/docs/2.15/distributed.html) — PyTorch, 2026 (2.15). Backs: subtopic scope.
- [DistributedDataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parallel.DistributedDataParallel.html) — PyTorch, 2026 (2.15). Backs: subtopic scope.
- [torchrun (Elastic Launch)](https://docs.pytorch.org/docs/2.15/elastic/run.html) — PyTorch, 2026 (2.15). Backs: subtopic scope.

## Related
- `machine-learning/deep-learning/distributed-training.md` — the theory of data, sharded, tensor and pipeline parallelism, the collectives, and a 2-process gloo DDP lab.
- `pytorch/data-loading/` — samplers and the `DataLoader` that a `DistributedSampler` plugs into.
- `pytorch/nn-and-training/` — the single-process training loop and checkpoints that a DDP script extends.
- `machine-learning/deep-learning/normalization-and-dropout.md` — batch statistics, behind `SyncBatchNorm`.
