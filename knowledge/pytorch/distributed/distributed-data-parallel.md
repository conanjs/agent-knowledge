---
schema: knowledge-doc/v1
type: concept
topic: pytorch/distributed
status: verified
applies-to: ["PyTorch 2.15 (docs 2.15, source tag v2.15.0, tutorials 2.15.0+cu132)", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64", "GPU lab of 2026-12-19: PyTorch 2.15.0+cu132 (NCCL 2.30.7), Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti shared by 2 processes"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, distributed, ddp, distributeddataparallel, dataparallel, process-group, rank, reducer, bucket, all-reduce, distributedsampler, set-epoch, syncbatchnorm, map-location]
derived-from: [pytorch/distributed/distributed-deep-dive.md]
ranked-sources: true
---

# DistributedDataParallel: one model trained by several processes

## Summary
**TL;DR:** `DistributedDataParallel` (DDP) trains one model in several processes: every process holds a full copy of the model, and during the backward pass DDP averages each gradient across the processes, so all copies receive the same averaged gradients in every iteration and can keep in sync ✅[^ddp-note]. DDP does not split the input: the user decides how, for example with a `DistributedSampler` ✅[^ddp-api]. `DataParallel`, the single-process alternative, carries a warning on its own page that recommends DDP instead, even on a single node ✅[^dp].
**Use this when:** you need to know what happens between `init_process_group()` and `optimizer.step()` in a multi-GPU job, why every rank must do the same work in the same order, what `set_epoch()` and `SyncBatchNorm` are for, or why a job hangs, times out or loads a checkpoint onto the wrong device.
**Not this doc:** the step-by-step script → `pytorch/distributed/write-a-ddp-training-script.md`; argument defaults, backends and `torchrun` variables → `pytorch/distributed/process-groups-backends-and-launch.md`; why averaging gradients is equivalent to a larger batch, and a 2-process run with printed output → `machine-learning/deep-learning/distributed-training.md`.

**Evidence.** No multi-GPU or multi-machine run was made for this doc: those claims rest on the PyTorch 2.15 documentation, the official tutorials and the source at tag `v2.15.0`. Three things were run: a standard-library replay of the sampler's index arithmetic (Worked example), one CPU lab line on the `module.` prefix (Edge cases), and the GPU lab of 2026-12-19: one 2-process job that shared a single GPU, started by `torchrun` and run once per backend setting (four runs), which checked steps 3, 4 and 6 of How it works and the backends' handling of a shared GPU, plus one 1-process run on an omitted backend (Edge cases) ✅[^gpulab].

## Problem
One graphics processing unit (GPU) is often too slow for a training job, and the first tool people reach for, `torch.nn.DataParallel`, drives several GPUs from one Python process. That process pays for contention on the global interpreter lock (GIL, the lock that lets only one thread run Python code at a time), a model replicated on every iteration, and the scattering of inputs and gathering of outputs, so it is usually slower than DDP even on a single machine ✅[^tut].

DDP removes those costs by using one process per model copy, but the price is a set of rules that a single-process script never needed:

- DDP does not split the data, so each process must be told which part is its own ✅[^ddp-api].
- The processes meet at synchronization points, and a process that does different work from the others can make the rest wait until a timeout ✅[^tut].
- A checkpoint written by one process is loaded by processes that sit on other devices ✅[^ddp-api].
- The wrapped model's state dict (the dictionary of its tensors by name) has names that a plain model does not accept ✅[^ddp-api].

## Mental model
**Analogy:** four bookkeepers each keep an identical copy of one ledger. Each audits a different stack of receipts and works out a correction. Before anyone writes, they phone each other and agree on the average of the four corrections, and each writes that same average into their own copy. Nobody ever ships a ledger to anybody else: the copies stay identical because they started identical and always receive the same correction. The ledger is the model's parameters, a stack of receipts is one process's share of the data, and the agreed average is the averaged gradient.

| Term | Plain meaning | What you can look at |
|---|---|---|
| Process group, "world" | The phone line: the set of processes that communicate. By default, collectives operate on the default group, also called the world, and require all processes to enter the call ✅[^dist] | `init_process_group(backend="nccl")` creates the default group |
| Rank, world size | A bookkeeper's seat number and the number of seats: `world_size` is the number of processes in the job, and a rank should be a number between 0 and `world_size-1` ✅[^dist] | `torch.distributed.get_rank()`, `get_world_size()` |
| Local rank | The seat number inside one machine (node), used to map processes to devices; the launcher passes it in the `LOCAL_RANK` environment variable ✅[^dist] | `int(os.environ["LOCAL_RANK"])` |
| Backend | The phone company: the communication library under a group; four are built in (`gloo`, `mpi`, `nccl`, `xccl`), each with different capabilities ✅[^dist] | the `backend` argument |
| Collective | A group call that every member must join: a distributed function that exchanges information in a well-known programming pattern ✅[^dist] | `all_reduce`, `broadcast`, `barrier` |
| Replica | One bookkeeper's copy of the ledger: the full model held by one process ✅[^ddp-note] | `ddp_model.module` |
| Reducer, bucket, hook | The clerk who collects corrections page by page: each DDP process's Reducer groups parameter gradients into buckets, reduces one bucket at a time, and registers one autograd hook per parameter, a callback that is triggered during the backward pass when that gradient becomes ready ✅[^ddp-note] | `bucket_cap_mb`, 25 MiB (mebibytes) when left `None` ✅[^ddp-api] |
| `DistributedSampler` | The rule that deals out the receipts: a sampler that lets each process load a subset of the dataset that is exclusive to it ✅[^sampler] | `DataLoader(dataset, sampler=DistributedSampler(dataset))` |
| `SyncBatchNorm` | Batch normalization whose mean and standard deviation are calculated over all mini-batches of the same process group ✅[^sbn] | `torch.nn.SyncBatchNorm.convert_sync_batchnorm(model)` |

**Artifact:** the core of the design note's example, which runs on each of two processes ✅[^ddp-note]:

```python
dist.init_process_group("gloo", rank=rank, world_size=world_size)  # join the group
model = nn.Linear(10, 10).to(rank)                                  # this process's replica
ddp_model = DDP(model, device_ids=[rank])                           # rank 0's state is broadcast here
loss_fn(ddp_model(inputs), labels).backward()                       # gradients are averaged here
optimizer.step()                                                    # a local step
```

After the step, the note says, the parameters of the local model are updated and all models on the different processes should be exactly the same ✅[^ddp-note].

## How it works
The design note behind steps 3, 5, 6 and 7 warns that it was written for the state of DDP as of v1.4 and that the implementation evolves over time ✅[^ddp-note].

1. **One process per replica.** The user must explicitly launch a separate copy of the training script for each process ✅[^dist]. On a host with N GPUs you should spawn N processes, each working exclusively on a single GPU ✅[^ddp-api]; a GPU cannot be shared across DDP processes ✅[^tut]. The GPU lab narrows the last statement to the `nccl` backend: see the shared-GPU row of Edge cases.
2. **Join the group.** `init_process_group()` initializes the default process group and blocks until all processes have joined ✅[^dist]. Creating a DDP module requires `torch.distributed` to be initialized already ✅[^ddp-api].
3. **Construction: same start.** The DDP constructor broadcasts `state_dict()` from the process with rank 0 to all other processes, so every replica starts from the exact same state. In the GPU lab, two ranks seeded differently printed weight sums of -0.326053 and -0.373566 before wrapping and -0.326053 on both after it ✅[^gpulab]. Each process then creates a local Reducer, which maps parameter gradients to buckets once, at construction time, from the bucket size limit and the parameter sizes, in roughly the reverse order of `model.parameters()`, because gradients are expected to become ready in approximately that order during the backward pass. The Reducer also registers one autograd hook per parameter ✅[^ddp-note].
4. **Data: each rank loads its own share.** A `DistributedSampler` takes the group's world size and the process's rank by default. With `shuffle=True` (the default) it permutes the indices with a generator seeded by `seed + epoch`; it then pads the list with extra indices (`drop_last=False`, the default) or cuts its tail (`drop_last=True`) so that it divides evenly, and keeps every `num_replicas`-th index starting at its own rank ✅[^sampler]. The seed should be identical across all processes, and calling `set_epoch()` at the beginning of each epoch, before the `DataLoader` iterator is created, is necessary to make shuffling work properly across epochs; otherwise the same ordering is always used ✅[^sampler].
5. **Forward.** DDP passes the input to the local model ✅[^ddp-note]. By default it first synchronizes (broadcasts) the module's buffers at the beginning of the forward function (`forward_sync_buffers`, where `None` means `True`) ✅[^ddp-api]. With `find_unused_parameters=True` it then traverses the autograd graph from the model output and marks all unused parameters as ready for reduction ✅[^ddp-note].
6. **Backward: gradients are averaged bucket by bucket.** `backward()` is called on the loss tensor, outside DDP's control, so DDP relies on its hooks: when a gradient becomes ready its hook fires and marks it; when all gradients of one bucket are ready, the Reducer starts an asynchronous all-reduce on that bucket to calculate the mean of the gradients across all processes; when all buckets are ready it blocks until every all-reduce has finished, and the averaged gradients are written to `param.grad`. After the backward pass the `grad` field of the same parameter should therefore be the same in every DDP process ✅[^ddp-note]. In the GPU lab, the two ranks printed different local losses (0.1299 and 0.6187 at the end of the first epoch) and the same weight-gradient sum after the last step of every epoch (19.617468 after the first), and ended with the same weight sum (-0.038818) ✅[^gpulab].
7. **Order is fixed.** All Reducers must invoke all-reduce in exactly the same order, so DDP always runs them in bucket index order, not in the order the buckets became ready; a mismatched order across processes can lead to wrong results or a hang of the backward pass ✅[^ddp-note]. More generally, the constructor, the forward method and the differentiation of the output are distributed synchronization points ✅[^ddp-api].
8. **Optimizer step: local.** From the optimizer's point of view it is optimizing a local model ✅[^ddp-note]. Each process keeps its own optimizer and performs a complete optimization step in every iteration, and because the gradients were already averaged and are the same for every process, no parameter broadcast step is needed ✅[^dist].
9. **Why it is fast.** DDP's performance advantage comes from overlapping the all-reduce collectives with the computation of the backward pass ✅[^ddp-note].
10. **Batch normalization.** A model that contains `BatchNorm` layers needs them converted to `SyncBatchNorm` to synchronize the running statistics across replicas ✅[^mgpu]. Use `convert_sync_batchnorm()` to convert `BatchNorm*D` layers before wrapping the network with DDP ✅[^sbn].
11. **Shut down.** Call `destroy_process_group()` once per trainer process, at a point where communications are no longer needed, usually near the end of `main()` ✅[^dist].
12. **What `DataParallel` does instead.** It is single-process and multi-threaded, and works only on a single machine ✅[^tut]. It splits the input across the devices by chunking in the batch dimension, replicates the module on each device in every forward pass, and during the backward pass sums the gradients from each replica into the original module ✅[^dp]. DDP is multi-process and supports both single-machine and multi-machine training ✅[^tut].

## Worked example
How step 4 deals out a dataset of 10 samples to 4 ranks, following the arithmetic in the sampler's source ✅[^sampler]. The printed lists come from a standard-library copy of that arithmetic (`shuffle=False`, so the starting list is 0 to 9), not from a PyTorch run; it printed `F=[[0,4,8],[1,5,9],[2,6,0],[3,7,1]] T=[[0,4],[1,5],[2,6],[3,7]]` ✅[^probe].

| Quantity | `drop_last=False` (default) | `drop_last=True` |
|---|---|---|
| `num_samples` per rank | `ceil(10 / 4)` = 3 | `ceil((10 - 4) / 4)` = 2 |
| `total_size` | 3 × 4 = 12 | 2 × 4 = 8 |
| Index list after padding or cutting | 0 to 9, then 0 and 1 again | 0 to 7 |
| Rank 0 (`indices[0:total_size:4]`) | 0, 4, 8 | 0, 4 |
| Rank 1 | 1, 5, 9 | 1, 5 |
| Rank 2 | 2, 6, 0 | 2, 6 |
| Rank 3 | 3, 7, 1 | 3, 7 |

Read it as: with the default, every rank gets 3 samples and samples 0 and 1 are seen twice in the epoch (once by rank 0 or 1, once more by rank 2 or 3); with `drop_last=True`, every rank gets 2 samples and samples 8 and 9 are not seen at all. Either way all ranks get the same number of samples, which is what the synchronization points of step 7 need. The probe code is in `pytorch/distributed/distributed-deep-dive.md` (section 4.3).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `set_epoch()` is never called | The same ordering is always used ✅[^sampler]. In the GPU lab, with 8 samples, 2 ranks and the default `shuffle=True` and `seed=0`, rank 0 got `[4, 7, 2, 1]` in epochs 0, 1 and 2 without the call, and `[4, 7, 2, 1]`, `[5, 2, 7, 1]`, `[0, 7, 6, 1]` with it ✅[^gpulab] | The shuffle generator is seeded with `seed + epoch`, and `epoch` stays at its initial 0 ✅[^sampler]. A forum user had seen examples that skip the call and asked whether it is really needed; the reply quotes the sampler's warning ✅[^forum-epoch] |
| Two DDP processes on one GPU | The DDP tutorial says a GPU cannot be shared across DDP processes ✅[^tut]. In the GPU lab with PyTorch 2.15.0+cu132, two processes on the one GPU ran the whole DDP job with `gloo`; both used device 0 (`set_device(0)`, `device_ids=[0]`) in place of `LOCAL_RANK`, which on a one-GPU machine names a device that does not exist for rank 1. With `nccl`, `init_process_group` itself failed with `RuntimeError: Failed to initialize NCCL communicator: invalid usage`, and `NCCL_DEBUG=WARN` showed `Multiple Ranks are using the same GPU/Partition. Set NCCL_MULTI_RANK_GPU_ENABLE=1 to enable this configuration.`; with that variable set, the `nccl` job ran and printed the same values as the `gloo` one ✅[^gpulab] | With `nccl`, each process must have exclusive access to every GPU it uses ✅[^dist]. `NCCL_MULTI_RANK_GPU_ENABLE` is marked experimental since NCCL 2.30; it lets NCCL run several ranks on one GPU, the user must ensure the GPU has enough resources for all of them, and otherwise NCCL hangs ✅[^nccl-env]. Use it, or `gloo`, only to test multi-process code on one GPU, with every process set to device 0 |
| Ranks run different numbers of iterations | Fast processes might arrive early and time out while waiting for stragglers ✅[^tut] | Processes are expected to launch the same number of synchronizations and reach them in the same order ✅[^tut]. In one forum case, data chunked by hand left some ranks an extra batch; ranks 0 to 2 timed out in all-reduce number 67254, and once all ranks had the same number of batches they all completed ✅[^forum-hang] |
| Inputs really are uneven | Wrap the training loop in `ddp_model.join()`: it shadows the collectives of ranks that ran out of inputs, preventing the hangs or errors ✅[^ddp-api] | If the loop has other collectives, such as `SyncBatchNorm`, `throw_on_early_termination` must be enabled, because the context manager is not aware of non-DDP collectives ✅[^ddp-api] |
| A parameter receives no gradient | DDP fails with `RuntimeError: Expected to have finished reduction in the prior iteration before starting a new one`; with `TORCH_DISTRIBUTED_DEBUG=INFO` it also logs the names of the parameters that went unused ✅[^dist] | `find_unused_parameters=True` must be passed if there are parameters that may be unused in the forward pass ✅[^dist]. It adds the overhead of a graph traversal, so set it only when necessary ✅[^ddp-note] |
| `torch.load` without `map_location` on a checkpoint another process saved | All processes on the same machine end up using the same set of devices ✅[^tut] | `torch.load` first loads the module to the CPU (central processing unit) and then copies each parameter to where it was saved ✅[^tut] |
| A process starts loading while another is still saving | Not safe: make sure no process starts loading before the saving is finished ✅[^tut] | The tutorial puts a `dist.barrier()` between the save on rank 0 and the loads ✅[^tut] |
| A DDP state dict loaded into a plain model | The keys carry a `module.` prefix; `consume_prefix_in_state_dict_if_present()` needs to be applied to strip it before loading ✅[^ddp-api] | In the lab run the same prefix showed on a model wrapped in `nn.DataParallel`: it printed `wrapped keys: ['module.lin.weight', 'module.lin.bias']`, and loading that state dict into the bare model raised `RuntimeError` ✅[^lab]. The multi-GPU tutorial saves `self.model.module.state_dict()` instead ✅[^mgpu] |
| Parameters or buffers added, removed or changed after wrapping | Not supported: you should never try to change the model's parameters after wrapping it ✅[^ddp-api] | The constructor registers the gradient reduction functions on the parameters that exist at construction; later changes no longer match them ✅[^ddp-api] |
| `torch.autograd.grad()` | DDP does not work with it ✅[^ddp-api] | It works only if gradients are accumulated in the `.grad` attributes of the parameters ✅[^ddp-api] |
| `DataLoader` with several workers under `nccl`, or `gloo` over InfiniBand | Deadlocks are likely unless the multiprocessing start method is changed to `forkserver` or `spawn` ✅[^ddp-api] | Those backends are not fork safe ✅[^ddp-api] |
| Code that only rank 0 runs contains a collective | It should not: a needed collective should come before the rank check ✅[^mgpu] | Collective calls require all ranks to run the collective code ✅[^mgpu] |
| `SyncBatchNorm` with more than one GPU per process, or in evaluation | It currently supports only DDP with a single GPU per process, and synchronizes statistics only while training, not after `model.eval()` ✅[^sbn] | In the v2.15.0 source a synchronizing forward raises `ValueError` unless the input is on a `cuda`, `hpu`, `xpu` or PrivateUse1 device ✅[^sbn-src] |
| The loss is summed over the batch instead of averaged | On M nodes with batch N the gradient is M times smaller than on a single node with batch M*N ✅[^ddp-api] | The gradients of the different nodes are averaged. In most cases a DDP model, a `DataParallel` model and a model on a single GPU can be treated the same, for example with the same learning rate for an equivalent batch size ✅[^ddp-api] |
| "With 8 GPUs, multiply the learning rate by 8" | A forum asker argued for it; the reply says to keep 1x because DDP calculates the average, not the sum, and a later post by the same replier calls scaling the learning rate with the batch size an open question and warns that, if the gradient is of the same magnitude, 8x is more likely to overshoot ✅[^forum-lr] | The design note's own wording varies: its backward-pass paragraph says the all-reduce calculates the mean, and its implementation section says `allreduce()` is used "to sum gradients" ✅[^ddp-note] |
| "Parameters are never broadcast" | True during the training iterations only | A note in the reference says parameters are never broadcast between processes; on the same page `init_sync` (default `True`) broadcasts parameters and buffers at initialization ✅[^ddp-api], and the design note has the constructor broadcast rank 0's `state_dict()` ✅[^ddp-note] |
| Gradient checkpointing (`torch.utils.checkpoint`) | With `use_reentrant=False` (recommended) DDP works without limitations; with `use_reentrant=True` (the default) only when there are no unused parameters and each layer is checkpointed at most once ✅[^ddp-api] | The reference calls the support limited ✅[^ddp-api] |
| `torch.compile` with DDP | Apply the DDP wrapper before compiling the model ✅[^ddp-note] | TorchDynamo can then break the graph at the bucket boundaries, so the all-reduces can still overlap the backward computation ✅[^ddp-note] |
| ⚖️ open conflict: `init_process_group()` called without `backend` | One passage: since 2.6, c10d (the library under `torch.distributed` that provides the process group implementations) uses the backend registered for the device type of `device_id` (`nccl` for cuda, `gloo` for cpu, `xccl` for xpu), or for the accelerator it detects at run time when neither is given ✅[^dist]. A note on the same function: currently, when no backend is specified, both the `gloo` and `nccl` backends are created, `gloo` for collectives with CPU tensors and `nccl` for collectives with CUDA tensors ✅[^dist] | Both passages are Rank 1 and on the same page, and no saved Rank 1 page settles it. The official tutorial script passes `backend="nccl"` explicitly ✅[^mgpu]. In the GPU lab (2.15.0+cu132, 1 process, CUDA present, no `device_id`), `get_backend_config()` printed `cuda:nccl` and `get_backend()` printed `undefined`, an `all_reduce` on a CUDA tensor worked and one on a CPU tensor raised `RuntimeError: No backend type associated with device type cpu` ✅[^gpulab]: that build created no `gloo` group for CPU tensors |
| ⚖️ open conflict: does `file://` initialization delete its file? | One passage: the method creates the file if it does not exist but will not delete it ✅[^dist]. A warning further down: the method will always create the file and try its best to clean up and remove it at the end of the program ✅[^dist] | Both passages are Rank 1 and on the same page, and no saved Rank 1 page settles it. Both agree on the page's rule of thumb: make sure the file is non-existent or empty every time `init_process_group()` is called ✅[^dist] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| DDP | Multi-process, single-machine or multi-machine ✅[^tut]; stated to be significantly faster than `DataParallel` for single-node multi-GPU training ✅[^ddp-api]; works with a model that is itself split across GPUs ✅[^tut], with one limit in 2.15: the release notes say each group of the default `nccl` implementation is bound to one CUDA device and that several GPUs per process requires `nccl-legacy` ✅[^rel] (`pytorch/distributed/process-groups-backends-and-launch.md`, Lookup notes) | One copy of the script must be launched per process ✅[^dist]; the user splits the data ✅[^ddp-api]; every rank must reach the synchronization points in the same order ✅[^tut] |
| `DataParallel` | One process ✅[^tut]; the wrapper chunks the input itself ✅[^dp] | GIL contention, a model replicated per iteration, scatter and gather overhead; a single machine only ✅[^tut]. Updates made to the module in `forward` are lost, because they happen on replicas that are destroyed after the forward pass; the exception the page gives is in-place updates to parameters or buffers on `device[0]`, which are recorded ✅[^dp] |
| `find_unused_parameters=True` | Backward on a subgraph does not wait forever for absent gradients ✅[^ddp-note] | A traversal of the autograd graph in the forward pass; all buckets are still reduced ✅[^ddp-note] |
| `static_graph=True` | DDP does not search the graph in each iteration to detect unused parameters, and supports cases such as reentrant backwards ✅[^ddp-api] | A promise that the set of used and unused parameters, and how the graph is trained, do not change during the whole training loop ✅[^ddp-api] |
| `gradient_as_bucket_view=True` | Can reduce peak memory by the total size of the gradients, and avoids copying between gradients and buckets ✅[^ddp-api] | `detach_()` cannot be called on the gradients; they become views only after the first iteration ✅[^ddp-api] |
| `no_sync()` | Gradients accumulate locally and are synchronized in the first forward-backward pass after leaving the context ✅[^ddp-api] | The forward pass should be inside the context, or gradients are still synchronized ✅[^ddp-api] |
| `SyncBatchNorm` | Statistics over all mini-batches of the process group ✅[^sbn] | One GPU per process only ✅[^sbn]; an extra collective in the forward pass, which `join()` does not shadow ✅[^ddp-api] |

## Takeaways
- Give every rank the same number of batches: use `DistributedSampler`, or wrap the loop in `join()` when inputs are uneven. [rule-candidate]
- Call `sampler.set_epoch(epoch)` at the start of every epoch, before iterating the `DataLoader`. [rule-candidate]
- Pass `map_location` whenever a rank loads a checkpoint that another rank saved. [rule-candidate]
- Keep the learning rate you would use for the same per-process batch unless the loss is summed: DDP averages gradients, it does not sum them.
- Do not change the model's parameters or buffers after wrapping it in DDP.
- Prefer DDP to `DataParallel`, also on one machine.
- To test a multi-process script on a machine with one GPU, use `gloo` and give every process device 0 instead of `LOCAL_RANK`; 2.15's `nccl` refused two processes on one GPU in the GPU lab unless `NCCL_MULTI_RANK_GPU_ENABLE=1` was set (Edge cases).

## Verification status
- Verified: 121 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p07_saving.txt` holds this run. [^lab]
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, NCCL 2.30.7, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti), one run per backend: `g05_ddp.py` with 2 processes started by `torchrun` on the one GPU (`out/g05_ddp_gloo.txt`, `out/g05_ddp_nccl.txt`, `out/g05_ddp_nccl_legacy.txt`, `out/g05_ddp_nccl_multi_rank_gpu.txt`) and `g06_default_backend.py` with 1 process (`out/g06_default_backend.txt`). [^gpulab]
- `research/pytorch/distributed-2026-12-16/probes/probe-01.py` — standard-library copy of the `DistributedSampler` index arithmetic, run under `python3` in the research harness; prints the 4-rank split of 10 samples for both `drop_last` values. [^probe]
- [Distributed communication package - torch.distributed](https://docs.pytorch.org/docs/2.15/distributed.html) — PyTorch, 2026 (2.15). Rank 1. Backs: groups, ranks, backends, collectives, blocking initialization, per-process optimizer, shutdown, the unused-parameter error, exclusive GPU access under `nccl`, both sides of the two open conflicts. [^dist]
- [DistributedDataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parallel.DistributedDataParallel.html) — PyTorch, 2026 (2.15). Rank 1. Backs: no input splitting, one process per GPU, constructor arguments, `join`, `no_sync`, warnings and notes. [^ddp-api]
- [Distributed Data Parallel (design note)](https://docs.pytorch.org/docs/2.15/notes/ddp.html) — PyTorch, 2026 (2.15; describes v1.4). Rank 1. Backs: the example, construction broadcast, Reducer, buckets, hooks, all-reduce order, overlap, `torch.compile` order. [^ddp-note]
- [SyncBatchNorm](https://docs.pytorch.org/docs/2.15/generated/torch.nn.SyncBatchNorm.html) — PyTorch, 2026 (2.15). Rank 1. Backs: statistics over the process group, one GPU per process, conversion before wrapping, training-only synchronization. [^sbn]
- [DataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.DataParallel.html) — PyTorch, 2026 (2.15). Rank 1. Backs: what `DataParallel` does, the recommendation of DDP, lost forward updates. [^dp]
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Rank 1. Backs: Trade-offs, the one-device limit of the 2.15 `nccl` implementation. [^rel]
- [torch/utils/data/distributed.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/distributed.py) — PyTorch, 2026. Rank 1. Backs: `DistributedSampler` defaults, shuffle seed, padding and dropping, `set_epoch`. [^sampler]
- [torch/nn/modules/batchnorm.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/nn/modules/batchnorm.py) — PyTorch, 2026. Rank 1. Backs: the `SyncBatchNorm` device check. [^sbn-src]
- [Getting Started with Distributed Data Parallel](https://docs.pytorch.org/tutorials/intermediate/ddp_tutorial.html) — PyTorch Tutorials (Shen Li), 2025 (2.15.0). Rank 1. Backs: DDP compared with `DataParallel`, synchronization points and timeouts, loading with `map_location`, the barrier before loading. [^tut]
- [Multi GPU training with DDP (source)](https://github.com/pytorch/tutorials/blob/046a3f386a5bdea4a2c08b18bb2c70a66e03abfd/beginner_source/ddp_series_multigpu.rst) — PyTorch Tutorials, living (commit 046a3f3). Rank 1. Backs: `SyncBatchNorm` conversion, `module.state_dict()`, no collectives on rank 0 only, explicit `backend="nccl"`. [^mgpu]
- [Environment Variables — NCCL 2.32.3 documentation](https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/env.html) — NVIDIA, 2026 (read 2026-12-19). Rank 1. Backs: `NCCL_MULTI_RANK_GPU_ENABLE`, experimental since NCCL 2.30, lets several ranks use one GPU. [^nccl-env]
- [Why is 'sampler.set_epoch(epoch)' needed for DistributedSampler?](https://discuss.pytorch.org/t/why-is-sampler-set-epoch-epoch-needed-for-distributedsampler/149672) — PyTorch Forums, 2022. Rank 6. Backs: Edge cases, the skipped `set_epoch`. [^forum-epoch]
- [Should we split batch_size according to ngpu_per_node when DistributedDataparallel](https://discuss.pytorch.org/t/should-we-split-batch-size-according-to-ngpu-per-node-when-distributeddataparallel/72769) — PyTorch Forums, 2020. Rank 6. Backs: Edge cases, the learning-rate argument. [^forum-lr]
- [DDP: Only one rank finishing while rest hang](https://discuss.pytorch.org/t/ddp-only-one-rank-finishing-while-rest-hang/184957) — PyTorch Forums, 2023. Rank 6. Backs: Edge cases, uneven batch counts and the timeout. [^forum-hang]

## Related
- `pytorch/distributed/write-a-ddp-training-script.md` — the steps of a DDP script, with Verify and Troubleshooting.
- `pytorch/distributed/process-groups-backends-and-launch.md` — `init_process_group` arguments, backends, `torchrun` variables and options.
- `pytorch/distributed/distributed-deep-dive.md` — the judged deep dive this doc was distilled from.
- `machine-learning/deep-learning/distributed-training.md` — the theory of data parallelism and the collectives, and a 2-process gloo DDP lab with printed output.
- `machine-learning/deep-learning/normalization-and-dropout.md` — batch statistics, behind `SyncBatchNorm`.
- `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` — learning rates and batch size.
- `pytorch/data-loading/datasets-samplers-and-collation.md` — samplers and how a `DataLoader` uses them.
- `python/concurrency/threads-processes-and-the-gil.md` — the GIL and why processes avoid it.
