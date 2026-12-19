---
schema: deep-dive/v1
topic: pytorch/distributed
status: verified
applies-to: ["PyTorch 2.15 (docs 2.15, source tag v2.15.0, tutorials 2.15.0+cu132)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: pytorch/distributed/distributed-data-parallel.md, on: 2026-12-16 }
  - { path: pytorch/distributed/write-a-ddp-training-script.md, on: 2026-12-16 }
  - { path: pytorch/distributed/process-groups-backends-and-launch.md, on: 2026-12-16 }
tags: [pytorch, distributed, ddp, distributeddataparallel, dataparallel, torch-distributed, process-group, nccl, gloo, torchrun, distributedsampler, set-epoch, syncbatchnorm, checkpoint, map-location, reducer, bucket]
ranked-sources: true
---

# PyTorch DistributedDataParallel and the torch.distributed package

## Summary
**TL;DR:** `DistributedDataParallel` (DDP) trains one model on several processes: its reference says you should spawn one process per GPU, and it leaves splitting the data to the user, for example with a `DistributedSampler` ✅[^ddp-api]. Every process holds a full replica, and DDP averages the gradients with bucketed all-reduces during the backward pass, so the gradients should be the same in every process and the replicas can keep in sync ✅[^ddp-note]. `torch.distributed` supplies what DDP runs on (the process group, its backend and init method, the collectives) and `torchrun` launches the processes and gives each its rank; the `DataParallel` page itself recommends DDP instead, even on a single node (§6).
**Use this when:** you turn a single-GPU PyTorch script into a multi-GPU or multi-node one, pick a backend or init method, set DDP constructor options, save or resume a checkpoint under DDP, convert batch norm to `SyncBatchNorm`, or debug a hang or timeout in a collective.
**Depth:** PyTorch 2.15: the `torch.distributed` vocabulary and package map, the DDP mechanism step by step (construction broadcast, Reducer, buckets, hooks, all-reduce order), the official `torchrun` training script, checkpoints on one rank, the `DistributedSampler` split, the documented defaults and MUST/SHOULD rules, and the misconceptions with their harm. The theory of data, sharded, tensor and pipeline parallelism and what each collective computes are in `machine-learning/deep-learning/distributed-training.md`, not here.

## 1. Mental model

**The problem.** One Python process driving several GPUs (`torch.nn.DataParallel`) pays for GIL (Python's global interpreter lock) contention across threads, a model replicated every iteration, and the scattering of inputs and gathering of outputs, so it is usually slower than DDP even on a single machine; the recommended way to use DDP is one process per model replica, and a GPU cannot be shared between DDP processes ✅[^tut].

**The thesis.** `torch.distributed` provides communication primitives for multiprocess parallelism across one or more machines, and `DistributedDataParallel` builds on it to give synchronous training as a wrapper around any model. Unlike `DataParallel`, it supports several network-connected machines, and the user must launch a separate copy of the training script for each process. Each process keeps its own optimizer and takes a full optimization step; because the gradients were already averaged and are the same in every process, no parameter broadcast step is needed ✅[^dist].

**Analogy.** Four cooks each hold an identical copy of a recipe notebook. Each cooks a different basket of ingredients, they agree on one averaged correction, and each writes that same correction into their own notebook. They never mail the notebooks around, only the corrections; the notebooks stay identical because they started identical and always receive the same correction. In DDP the notebook is the replica's parameters, the basket is the sampler's slice of the data, and the averaged correction is the all-reduced gradient.

**Scope.** This doc is the PyTorch API and its rules. Why data parallelism works, what all-reduce, all-gather and reduce-scatter compute, and when to choose FSDP, tensor or pipeline parallelism instead: `machine-learning/deep-learning/distributed-training.md`. Fully sharded and tensor-parallel APIs (`FSDP2`, `DeviceMesh`, `torch.distributed.tensor`) are out of scope.

## 2. Concept architecture

| Part | Owner | What it is |
|---|---|---|
| Process group, default group ("world"), rank, world size, local rank | `torch.distributed` | By default, collectives operate on the default group, also called the world, and require all processes to enter the call; `new_group()` creates groups from arbitrary subsets. `world_size` is the number of processes in the job, and `rank` the current process's number, which should be between 0 and `world_size-1`. The local rank is a process's rank relative to its node, used to map processes to devices; the launcher assigns it and passes it in `LOCAL_RANK`, which `torchrun` populates and other launchers may not ✅[^dist] |
| Backend | `torch.distributed` | The communication library under a group: four built-in backends (`gloo`, `mpi`, `nccl`, `xccl`), each with different capabilities ✅[^dist] |
| Rendezvous, store | `torch.distributed` | Rendezvous is how processes find each other before running collectives; its outcome is a shared key/value store, the process's rank and the total number of processes. The stores are `TCPStore`, `FileStore` and `HashStore` ✅[^dist] |
| `torchrun` | `torch.distributed.run` | A console script equivalent to `python -m torch.distributed.run`, which spawns several training processes on each node ✅[^torchrun] |
| `DistributedDataParallel` | `torch.nn.parallel` | Data parallelism by synchronizing gradients across model replicas in a process group, the whole world by default ✅[^ddp-api] |
| Reducer, bucket, autograd hook | DDP internals | Each DDP process's Reducer synchronizes gradients in the backward pass, grouping them into buckets and reducing one bucket at a time; it registers one autograd hook per parameter ✅[^ddp-note] |
| `DistributedSampler` | `torch.utils.data` | A sampler that restricts each process's `DataLoader` to a subset of the dataset exclusive to it ✅[^sampler] |
| `SyncBatchNorm` | `torch.nn` | Batch norm whose mean and standard deviation are computed over all mini-batches of the same process group ✅[^sbn] |
| `DataParallel` | `torch.nn` | Chunks the input along the batch dimension, replicates the module on each device in the forward pass, and sums the replicas' gradients into the original module ✅[^dp] |

**How the parts relate.** `torchrun` starts the processes and gives each its `RANK`, `LOCAL_RANK` and `WORLD_SIZE` (§5.3); `init_process_group` turns them into the default process group; DDP all-reduces gradients over that group; `DistributedSampler` and `SyncBatchNorm` take the current group's size and rank, or the whole world, unless told otherwise (§5.5).

## 3. How it works

One training run, in the order the steps happen. The design note behind steps 4 to 6 warns that it describes DDP as of v1.4 and that the implementation evolves over time ✅[^ddp-note].

1. **Launch.** `torchrun` launches `--nproc-per-node` processes on each node; for GPU training that number needs to be at most the number of GPUs, and each process works on one GPU, from GPU 0 to GPU `nproc_per_node - 1`. It makes `LOCAL_RANK`, `RANK`, `LOCAL_WORLD_SIZE`, `WORLD_SIZE`, `MASTER_ADDR` and `MASTER_PORT` available to the script ✅[^torchrun].
2. **Bind the device.** The multi-GPU tutorial calls `set_device` before initializing the process group, to prevent hangs or excessive memory use on GPU:0 ✅[^mgpu].
3. **Initialize.** `init_process_group` with neither `init_method` nor `store` uses `env://`, which reads `MASTER_PORT`, `MASTER_ADDR`, `WORLD_SIZE` and `RANK`; the call blocks until all processes have joined ✅[^dist]. What an omitted `backend` gives is an open conflict on the same page (§6); the official script passes one explicitly (§4.1).
4. **Wrap.** The DDP constructor broadcasts `state_dict()` from rank 0 to every other process, so all replicas start from the same state; then each process creates a local Reducer, which maps parameter gradients to buckets once, at construction, from `bucket_cap_mb` and the parameter sizes. Parameters go into buckets in roughly the reverse order of `model.parameters()`, because gradients are expected to become ready in about that order in the backward pass. The Reducer also registers one autograd hook per parameter, which fires when that gradient is ready ✅[^ddp-note].
5. **Forward.** Buffers are synchronized (broadcast) at the beginning of forward by default (`forward_sync_buffers`, which means `True` when left `None`) ✅[^ddp-api]. With `find_unused_parameters=True`, DDP traverses the autograd graph from the output and marks the parameters not used as ready, so the backward pass does not wait forever for absent gradients; it still reduces all buckets ✅[^ddp-note].
6. **Backward and step.** When every gradient in a bucket is ready, the Reducer starts an asynchronous all-reduce on that bucket to compute the mean across processes; when all buckets are ready it waits for every all-reduce and writes the averaged gradients to `param.grad`, so the gradients should be the same in every process. All Reducers must call all-reduce in exactly the same order, so DDP runs them in bucket index order, not in ready order; a mismatched order can give wrong results or hang the backward pass. The optimizer then sees a local model, and the replicas can keep in sync because they start from the same state and get the same averaged gradients every iteration. Overlapping the all-reduces with the backward computation is where DDP's performance advantage comes from ✅[^ddp-note].
7. **Shut down.** Call `destroy_process_group()` once per trainer process, at a point where communications are no longer needed, usually near the end of `main()`, not at the launcher level. If not all ranks of a group call it within the timeout, hangs on exit are possible, especially with several process groups, because `ProcessGroupNCCL`'s destructor calls `ncclCommAbort`, which must be called collectively ✅[^dist].

## 4. Worked examples

### 4.1 The official `torchrun` script, end to end

The tutorial series' `multigpu_torchrun.py` trains `torch.nn.Linear(20, 1)` on `MyTrainDataset(2048)` with `SGD(lr=1e-3)`, a per-device batch size of 32 by default, and a snapshot file `snapshot.pt` by default. It sets the device from `LOCAL_RANK` before `init_process_group(backend="nccl")`, loads a snapshot (if one exists) with `map_location=f"cuda:{self.gpu_id}"` before wrapping the model in DDP, calls `sampler.set_epoch(epoch)` every epoch, lets only `LOCAL_RANK` 0 save a snapshot every `save_every` epochs, and ends `main()` with `destroy_process_group()`. It prints four formats: `Loading snapshot` and `Resuming training from snapshot at Epoch {epochs_run}` when a snapshot exists, the per-GPU epoch line, and `Epoch {epoch} | Training snapshot saved at {path}` ✅[^script]. Abridged from the saved script:

```python
def ddp_setup():
    torch.cuda.set_device(int(os.environ["LOCAL_RANK"]))   # device first
    init_process_group(backend="nccl")                      # env:// from torchrun

# Trainer.__init__: move to LOCAL_RANK, load a snapshot if one exists, then wrap
self.model = DDP(self.model, device_ids=[self.gpu_id])

# DataLoader: the sampler shards, so shuffle=False here
DataLoader(dataset, batch_size=batch_size, pin_memory=True, shuffle=False,
           sampler=DistributedSampler(dataset))

# each epoch
print(f"[GPU{self.gpu_id}] Epoch {epoch} | Batchsize: {b_sz} | Steps: {len(self.train_data)}")
self.train_data.sampler.set_epoch(epoch)

# only LOCAL_RANK 0 saves, every save_every epochs
if self.gpu_id == 0 and epoch % self.save_every == 0:
    self._save_snapshot(epoch)   # {"MODEL_STATE": self.model.module.state_dict(), "EPOCHS_RUN": epoch}
```

Launch on one node with 4 GPUs, 50 epochs, a snapshot every 10: `torchrun --standalone --nproc_per_node=4 multigpu_torchrun.py 50 10`. When a failure occurs, `torchrun` logs the errors and tries to restart all processes from the last saved snapshot, so only the progress since that snapshot is lost; a snapshot can also hold the epochs run, optimizer states or any other state the job needs to continue ✅[^ft]. Each process gets a batch of 32, so the effective batch size is `32 * nprocs`, 128 on 4 GPUs ✅[^mgpu]. The tutorials show no printed output of a real run.

### 4.2 Save on rank 0, load on every rank

From the "Getting Started with DDP" tutorial; after the next training step, rank 0 deletes the file without another barrier, because the all-reduce in DDP's backward pass already synchronized the processes ✅[^tut]:

```python
if rank == 0:
    torch.save(ddp_model.state_dict(), CHECKPOINT_PATH)
dist.barrier()                                   # others load only after rank 0 saved
acc = torch.accelerator.current_accelerator()
map_location = {f'{acc}:0': f'{acc}:{rank}'}     # rank 0's device -> this rank's device
ddp_model.load_state_dict(
    torch.load(CHECKPOINT_PATH, map_location=map_location, weights_only=True))
```

### 4.3 How `DistributedSampler` splits 10 samples over 4 ranks

The sampler adds extra indices when `drop_last=False` and drops the tail when `drop_last=True`, so the data divides evenly across replicas; each rank then takes every `num_replicas`-th index starting at its own rank ✅[^sampler]. A standard-library copy of that index arithmetic (transcribed from the v2.15.0 source, `shuffle=False`) printed this under the `python3` runtime of the harness image `linlab:1`, kernel 6.18.58.1-microsoft-standard-WSL2 ✅[^probe-01]:

```python verify id=probe-01 runtime=python3 expect="stdout:F=[[0,4,8],[1,5,9],[2,6,0],[3,7,1]] T=[[0,4],[1,5],[2,6],[3,7]]"
import json, math

def split(n, num_replicas, drop_last):
    # transcribed from torch/utils/data/distributed.py at v2.15.0 (shuffle=False)
    if drop_last and n % num_replicas != 0:
        num_samples = math.ceil((n - num_replicas) / num_replicas)
    else:
        num_samples = math.ceil(n / num_replicas)
    total_size = num_samples * num_replicas
    indices = list(range(n))
    if not drop_last:
        padding_size = total_size - len(indices)
        if padding_size <= len(indices):
            indices += indices[:padding_size]
        else:
            indices += (indices * math.ceil(padding_size / len(indices)))[:padding_size]
    else:
        indices = indices[:total_size]
    return [indices[r:total_size:num_replicas] for r in range(num_replicas)]

f = json.dumps(split(10, 4, False), separators=(",", ":"))
t = json.dumps(split(10, 4, True), separators=(",", ":"))
print(f"F={f} T={t}")
```

Read the output as: with `drop_last=False` (`F`), ranks 2 and 3 see samples 0 and 1 a second time in the epoch; with `drop_last=True` (`T`), samples 8 and 9 are not seen at all.

### 4.4 Two nodes, 16 GPUs

The same command runs on both hosts: `torchrun --nnodes=2 --nproc_per_node=8 --rdzv_id=100 --rdzv_backend=c10d --rdzv_endpoint=$MASTER_ADDR:29400 elastic_ddp.py`, 8 processes per host, 16 GPUs in all, and `$MASTER_ADDR` must be the same on all nodes. `torchrun` only starts processes on the node it runs on, so a cluster tool such as SLURM must run the command on each node (`srun --nodes=2 ./torchrun_script.sh`, with `MASTER_ADDR` set to the first host of `SLURM_NODELIST`) ✅[^tut].

## 5. Reference & invariants

### 5.1 `torch.distributed.init_process_group`

`init_process_group(backend=None, init_method=None, timeout=None, world_size=-1, rank=-1, store=None, group_name='', pg_options=None, device_id=None, _ranks=None, enable_reconfigure=False)`

| Argument | Contract ✅[^dist] |
|---|---|
| `backend` | Valid values depend on the build: `mpi`, `gloo`, `nccl`, `ucc`, `xccl`, or a third-party plugin; `ucc` is experimental |
| `init_method` | A URL; `env://` when neither `init_method` nor `store` is given; mutually exclusive with `store` |
| `world_size`, `rank` | Both required when `store` is given; `rank` should be a number between 0 and `world_size-1` |
| `timeout` | 10 minutes for NCCL, 30 minutes for other backends; after it, collectives are aborted asynchronously and the process crashes |
| `device_id` | Binds the process to one device; under NCCL only, the communicator is formed immediately and sub-groups use `ncclCommSplit` when possible; on CPU it only validates and records the device |

Init methods: `tcp://` needs an address reachable from all processes and a `world_size`, and its first form uses an address of the rank 0 process and needs every process's rank given by hand; `file://` needs a path to a non-existent file (in an existing directory) on a file system all machines share, and the page's rule of thumb is to make sure the file is non-existent or empty every time `init_process_group()` is called (whether the method deletes it is an open conflict, §6); `env://` is the default ✅[^dist].

### 5.2 Backends

| Operation | gloo CPU | gloo GPU | mpi CPU | mpi GPU | nccl CPU | nccl GPU |
|---|---|---|---|---|---|---|
| `send`, `recv` | ✓ | ✘ | ✓ | ? | ✘ | ✓ |
| `broadcast`, `all_reduce`, `all_gather` | ✓ | ✓ | ✓ | ? | ✘ | ✓ |
| `reduce_scatter` | ✓ | ✓ | ✘ | ✘ | ✘ | ✓ |
| `all_to_all` | ✘ | ✘ | ✓ | ? | ✘ | ✓ |
| `barrier` | ✓ | ✘ | ✓ | ? | ✘ | ✓ |

The table (✓ available, ✘ not, ? MPI supports CUDA only if its build does), the page's rule of thumb (NCCL for CUDA GPUs, XCCL for XPU GPUs, Gloo for CPU) the builds (on Linux, Gloo and NCCL are built in, NCCL only in CUDA builds; MPI only when PyTorch is built from source on a host with MPI) and the platforms (stable on Linux and macOS, a prototype on Windows, where, as of v1.8, every collective communications backend but NCCL is supported) all come from the `torch.distributed` page ✅[^dist].

### 5.3 What `torchrun` sets

| Variable | Meaning ✅[^torchrun] |
|---|---|
| `LOCAL_RANK` | The local rank |
| `RANK` | The global rank |
| `LOCAL_WORLD_SIZE` | Number of workers running locally; equals `--nproc-per-node` |
| `WORLD_SIZE` | Total number of workers in the job |
| `MASTER_ADDR`, `MASTER_PORT` | Host of the rank-0 worker, and the port there that can host the c10d TCP store |
| `TORCHELASTIC_RESTART_COUNT`, `TORCHELASTIC_MAX_RESTARTS` | Worker group restarts so far, and the configured maximum |

### 5.4 `DistributedDataParallel` constructor

| Argument (default) | Contract ✅[^ddp-api] |
|---|---|
| `device_ids` (`None`) | Single-device module: exactly one device id, or `None`. Multi-device and CPU modules: must be `None` |
| `output_device` (`device_ids[0]` for single-device modules) | Must be `None` for multi-device and CPU modules |
| `broadcast_buffers` (`None`) | Deprecated since 2.13: use `forward_sync_buffers` |
| `forward_sync_buffers` (`None`, meaning `True`) | Broadcasts buffers at the beginning of forward and after uneven-input joins; buffers are always synced at init regardless |
| `init_sync` (`True`) | Verifies parameter shapes and broadcasts parameters and buffers at init; with `False` the user is required to ensure the weights are the same on all ranks |
| `process_group` (`None`) | The default group from `init_process_group` |
| `bucket_cap_mb` (`None`, meaning 25 MiB) | Bucket size in MiB; buckets let each bucket's reduction overlap the backward pass |
| `find_unused_parameters` (`False`) | Traverses the autograd graph from the forward outputs and marks parameters that get no gradient as ready |
| `gradient_as_bucket_view` (`False`) | `True` makes gradients views into the all-reduce buckets, which can reduce peak memory by the total gradient size and avoids copying between gradients and buckets; `detach_()` then cannot be called on them; gradients become views only after the first iteration, so check the memory saving after it |
| `static_graph` (`False`) | `True` tells DDP that the set of used and unused parameters and the way the graph is trained do not change during the training loop |

Methods: `no_sync()` disables gradient synchronization, and gradients accumulate and are synchronized in the first forward-backward after leaving the context; `join(divide_by_initial_world_size=True, enable=True, throw_on_early_termination=False)` shadows the collectives of ranks that ran out of inputs, preventing hangs with uneven inputs ✅[^ddp-api].

### 5.5 `DistributedSampler` and `SyncBatchNorm`

`DistributedSampler(dataset, num_replicas=None, rank=None, shuffle=True, seed=0, drop_last=False)`: `num_replicas` and `rank` default to the current group's world size and rank; the dataset is assumed to have a constant size and to return the same elements in the same order ✅[^sampler].

`SyncBatchNorm(num_features, eps=1e-05, momentum=0.1, affine=True, track_running_stats=True, process_group=None, ...)` synchronizes within `process_group`, the whole world by default; `convert_sync_batchnorm(module, process_group=None)` converts every `BatchNorm*D` layer, and returns a new `SyncBatchNorm` object when given a bare `BatchNorm*D` layer ✅[^sbn].

### 5.6 Rules

Each rule keeps the source's modal verb.

From the `torch.distributed` page ✅[^dist]:
- The package needs to be initialized with `init_process_group()` (or `init_device_mesh()`) before any other method is called.
- Process group creation should be performed from a single thread.
- With `nccl` and several processes per machine, each process must have exclusive access to every GPU it uses.
- `new_group()` requires all processes of the main group to enter it, even non-members, and groups should be created in the same order in all processes.
- With `file://`, making sure the file is cleaned up before the next `init_process_group()` on the same path is the user's responsibility.

From the DDP reference ✅[^ddp-api]:
- Creating DDP requires `torch.distributed` to be initialized already.
- With N GPUs on a host, you should spawn N processes, each working exclusively on one GPU.
- DDP assumes every parameter is registered before it is created; no parameters should be added or removed later, and the same applies to buffers. Making every process hold the exact same model, in the same registration order, is the users' responsibility.
- You should never try to change the model's parameters after wrapping it.
- DDP does not work with `torch.autograd.grad()`; it works only when gradients accumulate in `.grad`.
- With `nccl` (or `gloo` over InfiniBand) and a `DataLoader` with several workers, please change the multiprocessing start method to `forkserver` or `spawn`, or deadlocks are likely.
- Inside `join()`, with other collectives in the loop (such as `SyncBatchNorm`), `throw_on_early_termination` must be enabled.
- Under `no_sync()`, the forward pass should be inside the context, or gradients are still synchronized.
- When one process saves and others load, make sure `map_location` is configured properly for every process.

From the DDP design note ✅[^ddp-note]:
- With TorchDynamo (`torch.compile`), apply the DDP wrapper before compiling the model.
- Applications should set `find_unused_parameters=True` only when necessary, because the graph traversal adds overhead.

From the `torchrun` page ✅[^torchrun]:
- With DDP on GPUs, `device_ids` needs to be `[LOCAL_RANK]` and `output_device` `LOCAL_RANK`.
- `RANK` is NOT stable across restarts: NEVER hard-code assumptions about its stability or a correlation between `RANK` and `LOCAL_RANK`; with elasticity, DO NOT hard-code `WORLD_SIZE`.

From the `DistributedSampler` source ✅[^sampler]:
- Calling `set_epoch()` at the beginning of each epoch, before creating the `DataLoader` iterator, is necessary for shuffling to work across epochs.
- The `seed` should be identical across all processes.

From the `SyncBatchNorm` page ✅[^sbn]:
- Use `convert_sync_batchnorm()` to convert `BatchNorm*D` layers before wrapping the network with DDP.

From the "Getting Started with DDP" tutorial ✅[^tut]:
- When saving on one process and loading on all, make sure no process starts loading before the saving is finished.

From the multi-GPU tutorial ✅[^mgpu]:
- Code run only on rank 0 should not have any collective call; a needed collective should come before the rank check, because collectives require all ranks to run them.

## 6. Trade-offs, pitfalls & misconceptions

### Misconceptions

**"`set_epoch()` is optional; some examples skip it."** A forum user asked exactly this ✅[^forum-epoch]. It is wrong: the sampler's own docs say calling `set_epoch()` at the start of each epoch, before the `DataLoader` iterator is created, is necessary for shuffling to work properly across epochs, and otherwise the same ordering is always used ✅[^sampler]. The harm: every epoch sees the data in the same order. Instead, call `sampler.set_epoch(epoch)` at the start of each epoch, as the official script does (§4.1).

**"A small difference in the number of batches between ranks is harmless."** A forum user who chunked the data per rank by hand, leaving some ranks one extra batch, had believed this; the extra iteration seemed to be what caused the timeouts, and once all ranks had the same number of batches they all completed. In the logged failure, ranks 0 to 2 waited in all-reduce number 67254 while rank 3 had already started number 67255, until the NCCL watchdog's collective timeout fired ✅[^forum-hang]. Why it breaks: the constructor, forward and backward are synchronization points, and processes are expected to launch the same number of synchronizations and reach them in the same order; otherwise fast processes can time out waiting ✅[^tut]. Instead, give every rank the same number of samples (`DistributedSampler` evens them out, §4.3), or wrap the loop in `join()` for uneven inputs (§5.4).

**"`DataParallel` is good enough on one machine."** It is not the recommended path: DDP is stated to be significantly faster than `DataParallel` for single-node multi-GPU training ✅[^ddp-api]. The `DataParallel` page itself recommends DDP for multi-GPU training even on a single node, and warns that updates to module state in its forward are lost, because the replicas are destroyed after each forward (except in-place updates on `device[0]`) ✅[^dp]. The harm: slower training, and state such as a counter incremented in forward that stays at its initial value.

**"With 8 GPUs, multiply the learning rate by 8, because DDP sums the gradients."** DDP averages, not sums: each bucket's all-reduce computes the mean across processes ✅[^ddp-note]. The reference says that in most cases a DDP model, a `DataParallel` model and a single-GPU model can be treated the same, using the same learning rate for an equivalent batch size; only a loss summed (not averaged) over the batch differs, giving on M nodes with batch N a gradient M times smaller than single-node training on batch M*N ✅[^ddp-api]. In a forum thread (Rank 6), the asker argued for scaling the learning rate linearly with the batch, so 8x on 8 GPUs; the answers say to keep 1x because DDP averages, and to size the learning rate from the batch of a single DDP instance. A later post in the thread grants that, with 8x the data processed, an 8x learning rate is one view, calls scaling the learning rate with batch size an open question, and warns that if the gradient is of the same magnitude, 8x is more likely to overshoot and hurt converged model accuracy ✅[^forum-lr]. That overshooting is the harm the thread names, under that condition.

**"A DDP checkpoint loads straight into a plain model."** A DDP state dict carries a `module.` prefix, and `consume_prefix_in_state_dict_if_present()` needs to be applied to strip it before a non-DDP model can load it ✅[^ddp-api]. The harm of skipping it is a state dict whose keys do not match the plain model. Instead, save `model.module.state_dict()`, as the multi-GPU tutorial does ✅[^mgpu]; a PyTorch forum reply confirms the idiom of saving on rank 0 and loading on all ranks when resuming ✅[^forum-ckpt].

**"Without `map_location`, each rank loads onto its own GPU."** It does not: `torch.load` first loads the module to CPU, then copies each parameter to where it was saved, so all processes on the same machine end up using the same set of devices ✅[^tut]. Instead, map the saving rank's device to this rank's device, as in §4.2.

### Edge cases and trade-offs

- **`SyncBatchNorm` limits.** It currently supports only DDP with a single GPU per process, and synchronizes statistics only while training, not after `model.eval()` ✅[^sbn]. In the v2.15.0 source, a synchronizing forward raises `ValueError` unless the input is on a `cuda`, `hpu`, `xpu` or PrivateUse1 device ✅[^sbn-src].
- **Gradient checkpointing.** With `use_reentrant=False` (recommended) DDP works without limitations; with `use_reentrant=True` (the default) only when there are no unused parameters and each layer is checkpointed at most once ✅[^ddp-api].
- **Debugging hangs.** With `TORCH_CPP_LOG_LEVEL=INFO`, `TORCH_DISTRIBUTED_DEBUG` (`OFF` by default, `INFO`, `DETAIL`) adds logging and collective synchronization checks, and `DETAIL` may hurt performance. `monitored_barrier()` reports the ranks that did not pass it within the timeout, is supported only with the GLOO backend, and should only be used for debugging or for full host-side synchronization. In the page's example, rank 1 of two skips a `monitored_barrier` on a `gloo` group with a 2-second timeout, and rank 0 raises `RuntimeError: Rank 1 failed to pass monitoredBarrier in 2000 ms` ✅[^dist].

### Conflicts between sources

- ⚖️ open conflict — **What an omitted `backend` gives.** The `backend` parameter's text says that since 2.6 c10d uses the backend registered for the device type of `device_id` (`nccl` for cuda, `gloo` for cpu, `xccl` for xpu), or, with neither `backend` nor `device_id`, the one registered for the accelerator detected at run time (or cpu) ✅[^dist]. A note on the same function says support for multiple backends is experimental and that, currently, when no backend is specified both `gloo` and `nccl` are created, `gloo` for CPU tensors and `nccl` for CUDA tensors ✅[^dist]. Both Rank 1, same page; no saved Rank 1 page settles it. Passing `backend` explicitly, as the official script does, avoids depending on either.
- ⚖️ open conflict — **Does `file://` init delete its file?** The page first says the method creates the file if it does not exist but will not delete it, so cleaning it up before the next `init_process_group()` on that path is the user's responsibility ✅[^dist]. A warning further down says the method will always create the file and try its best to clean up and remove it at the end of the program, and that if the auto-delete fails, removing it is the user's responsibility ✅[^dist]. Both Rank 1, same page; both agree on the rule in §5.1 and §5.6.
- **Rank range.** `get_rank` says ranks are consecutive integers "ranging from 0 to world_size", while `init_process_group` says a rank is between 0 and `world_size-1` ✅[^dist]. Same page, Rank 1 both; the v2.15.0 `DistributedSampler` source settles it by rejecting any rank outside `[0, num_replicas - 1]` ✅[^sampler]. The core sections use `0` to `world_size-1`.
- **Which backends exist.** The DDP design note says c10d provides three process group implementations (Gloo, NCCL, MPI), and warns that it describes v1.4 ✅[^ddp-note]; the 2.15 `torch.distributed` page lists four built-in backends and accepts `ucc` too ✅[^dist]. The 2.15 page governs.
- **Which launcher.** The DDP reference names `torch.distributed.launch` or `torch.multiprocessing.spawn` to start several processes per node ✅[^ddp-api]; the `torch.distributed` page says `torch.distributed.launch` is going to be deprecated in favor of `torchrun` ✅[^dist]. Use `torchrun`.
- **`ReduceOp` members.** The class's first sentence lists `SUM`, `PRODUCT`, `MIN`, `MAX`, `BAND`, `BOR`, `BXOR` and `PREMUL_SUM`, omitting `AVG`; the next paragraph says `AVG` exists, only with NCCL 2.10 or later, and that `BAND`, `BOR` and `BXOR` are not available with NCCL ✅[^dist].
- **"Parameters are never broadcast", "buffers every iteration".** The reference's note says parameters are never broadcast between processes and buffers are broadcast from rank 0 in every iteration; the same page's `init_sync` broadcasts parameters and buffers at init, and the per-forward buffer sync is `forward_sync_buffers`, which replaced the deprecated `broadcast_buffers` ✅[^ddp-api]. The design note also has the constructor broadcast rank 0's `state_dict()` ✅[^ddp-note]. Read together: no parameter broadcast during the training iterations, one broadcast at construction.
- **Snapshot loading without `map_location`.** The fault-tolerance tutorial's diff calls `torch.load(snapshot_path)` with no `map_location` ✅[^ft]; the runnable script it links passes one ✅[^script]. Rank 1 both; the DDP reference's `map_location` rule (§5.6) settles it.
- **`set_device` before or after `init_process_group`.** The fault-tolerance tutorial's diff calls `init_process_group` first ✅[^ft]; the multi-GPU tutorial says to call `set_device` first ✅[^mgpu]. The DDP reference settles it: its recipe first has each process work on its own GPU (`CUDA_VISIBLE_DEVICES` or `set_device`), then calls `init_process_group`, or passes `device_id` to `init_process_group` ✅[^ddp-api].

## References
- [Distributed communication package - torch.distributed](https://docs.pytorch.org/docs/2.15/distributed.html) — PyTorch, 2026 (2.15). Rank 1. Backs: package map, groups, ranks, backends table, `init_process_group`, init methods, stores, rendezvous, `ReduceOp`, `monitored_barrier`, `TORCH_DISTRIBUTED_DEBUG`, shutdown, launcher deprecation. [^dist]
- [DistributedDataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parallel.DistributedDataParallel.html) — PyTorch, 2026 (2.15). Rank 1. Backs: constructor arguments and defaults, warnings, notes, `no_sync`, `join`. [^ddp-api]
- [Distributed Data Parallel (design note)](https://docs.pytorch.org/docs/2.15/notes/ddp.html) — PyTorch, 2026 (2.15; describes v1.4). Rank 1. Backs: construction broadcast, Reducer, buckets, hooks, all-reduce order, overlap, `torch.compile` order. [^ddp-note]
- [torchrun (Elastic Launch)](https://docs.pytorch.org/docs/2.15/elastic/run.html) — PyTorch, 2026 (2.15). Rank 1. Backs: launch, environment variables, `device_ids` rule, rank stability. [^torchrun]
- [SyncBatchNorm](https://docs.pytorch.org/docs/2.15/generated/torch.nn.SyncBatchNorm.html) — PyTorch, 2026 (2.15). Rank 1. Backs: signature, one GPU per process, `convert_sync_batchnorm`, training-only sync. [^sbn]
- [DataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.DataParallel.html) — PyTorch, 2026 (2.15). Rank 1. Backs: what `DataParallel` does, the recommendation of DDP, lost forward updates. [^dp]
- [torch/utils/data/distributed.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/distributed.py) — PyTorch, 2026. Rank 1. Backs: `DistributedSampler` arguments, defaults, `set_epoch`, padding, rank check. [^sampler]
- [torch/nn/modules/batchnorm.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/nn/modules/batchnorm.py) — PyTorch, 2026. Rank 1. Backs: `SyncBatchNorm` device check. [^sbn-src]
- [Getting Started with Distributed Data Parallel](https://docs.pytorch.org/tutorials/intermediate/ddp_tutorial.html) — PyTorch Tutorials (Shen Li), 2025 (2.15.0). Rank 1. Backs: DDP vs `DataParallel`, one process per replica, synchronization points, checkpoint example, multi-node launch. [^tut]
- [Fault-tolerant Distributed Training with torchrun](https://docs.pytorch.org/tutorials/beginner/ddp_series_fault_tolerance.html) — PyTorch Tutorials, 2024 (2.15.0). Rank 1. Backs: snapshots, restarts, launch command. [^ft]
- [multigpu_torchrun.py](https://github.com/pytorch/examples/blob/a308b4e97459b07c1b356642b2a8b4206c6d6de1/distributed/ddp-tutorial-series/multigpu_torchrun.py) — PyTorch examples, living (commit a308b4e). Rank 1. Backs: the runnable script in §4.1. [^script]
- [Multi GPU training with DDP (source)](https://github.com/pytorch/tutorials/blob/046a3f386a5bdea4a2c08b18bb2c70a66e03abfd/beginner_source/ddp_series_multigpu.rst) — PyTorch Tutorials, living (commit 046a3f3). Rank 1. Backs: `set_device` first, effective batch size, `module.state_dict()`, no collectives on rank 0 only. [^mgpu]
- [Why is 'sampler.set_epoch(epoch)' needed for DistributedSampler?](https://discuss.pytorch.org/t/why-is-sampler-set-epoch-epoch-needed-for-distributedsampler/149672) — PyTorch Forums, 2022. Rank 6. Backs: the `set_epoch` misconception. [^forum-epoch]
- [What is the proper way to checkpoint during training when using distributed data parallel (DDP) in PyTorch?](https://discuss.pytorch.org/t/what-is-the-proper-way-to-checkpoint-during-training-when-using-distributed-data-parallel-ddp-in-pytorch/139575) — PyTorch Forums, 2021. Rank 6. Backs: save on rank 0, load on all ranks. [^forum-ckpt]
- [Should we split batch_size according to ngpu_per_node when DistributedDataparallel](https://discuss.pytorch.org/t/should-we-split-batch-size-according-to-ngpu-per-node-when-distributeddataparallel/72769) — PyTorch Forums, 2020. Rank 6. Backs: the learning-rate misconception. [^forum-lr]
- [DDP: Only one rank finishing while rest hang](https://discuss.pytorch.org/t/ddp-only-one-rank-finishing-while-rest-hang/184957) — PyTorch Forums, 2023. Rank 6. Backs: uneven batch counts and the watchdog log. [^forum-hang]
- `probes/probe-01.py` — verify, python3 (harness image `linlab:1`, kernel 6.18.58.1-microsoft-standard-WSL2), prints the 4-rank split of 10 samples for both `drop_last` values. [^probe-01]

## Related
- `machine-learning/deep-learning/distributed-training.md` — the theory: data, sharded, tensor and pipeline parallelism, the collectives, a 2-process gloo DDP lab.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — gradient accumulation and the memory budget of one device.
- `machine-learning/deep-learning/normalization-and-dropout.md` — batch statistics, behind `SyncBatchNorm`.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — why parallel reductions change the last digits.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop DDP wraps.
- `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` — learning rates and batch size.
