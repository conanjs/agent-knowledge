---
schema: knowledge-doc/v1
type: how-to
topic: pytorch/distributed
status: verified
applies-to: ["PyTorch 2.15 (docs 2.15, source tag v2.15.0, tutorials 2.15.0+cu132)", "pytorch/examples at commit a308b4e, pytorch/tutorials at commit 046a3f3", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64", "GPU lab of 2026-12-19: PyTorch 2.15.0+cu132 (NCCL 2.30.7), Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti shared by 2 processes"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, distributed, ddp, torchrun, init_process_group, local-rank, distributedsampler, set-epoch, snapshot, checkpoint, map-location, destroy_process_group, syncbatchnorm]
derived-from: [pytorch/distributed/distributed-deep-dive.md]
ranked-sources: true
---

# Write a DistributedDataParallel training script

## Summary
**TL;DR:** A `DistributedDataParallel` (DDP) script is a single-GPU training script with six additions: bind the process to its own GPU, call `init_process_group()`, wrap the model in DDP, give the `DataLoader` a `DistributedSampler` and call `set_epoch()` every epoch, save the snapshot from one process only, and call `destroy_process_group()` at the end ✅[^script]. Launched with `torchrun`, the script needs no `mp.spawn` call and sets no rank or world size itself: `torchrun` assigns them through environment variables ✅[^ft].
**Use this when:** you turn a single-GPU PyTorch script into a multi-GPU one, add resumable snapshots to a DDP job, or a DDP job hangs, times out or resumes on the wrong device.
**Not this doc:** what DDP does during the backward pass and why the rules exist → `pytorch/distributed/distributed-data-parallel.md`; every `init_process_group` argument, the backends and the `torchrun` variables and options → `pytorch/distributed/process-groups-backends-and-launch.md`; the single-process training loop itself → `pytorch/nn-and-training/write-a-training-loop.md`.

## Goal & prerequisites
**End state:** one script with a plain `main()` entry point that `torchrun` starts once per GPU. Each process trains a full copy of the model on its own share of the data, the gradients are averaged across the processes in every backward pass, one process writes a snapshot every few epochs, and a relaunch resumes from that snapshot.

The terms used below: a **process group** is the set of processes that can communicate and synchronize with each other ✅[^mgpu], like the members of one conference call; a **rank** is a process's number in that group; the **local rank** is its number among the processes of one machine, which `torchrun` passes in the `LOCAL_RANK` environment variable ✅[^torchrun]; a **snapshot** is a saved file that holds the model state and whatever else the job needs to continue, such as the number of epochs run or the optimizer state ✅[^ft].

You need:

- A machine with several graphics processing units (GPUs) and PyTorch installed with CUDA (NVIDIA's GPU platform); these are the tutorial's own prerequisites ✅[^ft].
- The `nccl` backend (NCCL is NVIDIA's collective communications library), which the script below names. By default for Linux, the Gloo and NCCL backends are built and included in PyTorch distributed, NCCL only when building with CUDA ✅[^dist]. On Windows the package supports only the Gloo backend, as a comment in the tutorial code says ✅[^tut].
- A single-GPU script that already works.

**Evidence.** These steps are the ones the official tutorials and the example script `multigpu_torchrun.py` show. That script was not run, and the tutorials show no printed output of a real run; the expected output under Verify is read from the script's `print` calls. The GPU lab of 2026-12-19 ran a shorter script with steps 3 and 7 (with device 0 for both processes in place of `LOCAL_RANK`, since the machine had one GPU), 8, 9, 10 and 12, as 2 processes started by `torchrun`; it ran with `gloo`, and with `nccl` only once `NCCL_MULTI_RANK_GPU_ENABLE=1` was set (Troubleshooting) ✅[^gpulab]. No multi-GPU run stands behind this doc.

## Steps
1. **Keep one `main()` entry point.** With `torchrun` you do not call `mp.spawn` in the script and you do not set environment variables or pass the rank and world size explicitly; the same script can then run in non-distributed, single-node and multi-node setups ✅[^ft].
2. **Add the imports** the example script uses ✅[^script]:

   ```python
   import os
   import torch
   from torch.utils.data import DataLoader
   from torch.utils.data.distributed import DistributedSampler
   from torch.nn.parallel import DistributedDataParallel as DDP
   from torch.distributed import init_process_group, destroy_process_group
   ```

3. **Bind the process to its GPU, then join the group.** Call `set_device` before initializing the process group; the multi-GPU tutorial calls this important to prevent hangs or excessive memory use on GPU 0 ✅[^mgpu]:

   ```python
   def ddp_setup():
       torch.cuda.set_device(int(os.environ["LOCAL_RANK"]))
       init_process_group(backend="nccl")
   ```

   No rank, world size or address is passed: with neither `init_method` nor `store`, the call uses `env://`, which reads `MASTER_PORT`, `MASTER_ADDR`, `WORLD_SIZE` and `RANK` from the environment ✅[^dist], and `torchrun` makes those variables available to the script ✅[^torchrun]. The call blocks until all processes have joined ✅[^dist]. The DDP reference also allows `torch.distributed.init_process_group(device_id=i)` as the latest way to initialize ✅[^ddp-api]. In 2.15 the release notes say the rewritten `nccl` implementation binds each group to one CUDA device, `device_id` if given and otherwise `LOCAL_RANK % torch.cuda.device_count()`, and does not use `torch.cuda.set_device()` for that ✅[^rel]; with `LOCAL_RANK` below the number of GPUs, as step 13 requires, that is the same GPU this function selects.
4. **Build the model and move it to this process's GPU**: `gpu_id = int(os.environ["LOCAL_RANK"])`, then `model = model.to(gpu_id)` ✅[^script].
5. **Convert batch norm, if the model has any.** Use `torch.nn.SyncBatchNorm.convert_sync_batchnorm(model)` to convert `BatchNorm*D` layers before wrapping the network with DDP ✅[^sbn]; the tutorial says a model with `BatchNorm` layers needs this to synchronize the running statistics across replicas ✅[^mgpu].
6. **Load the snapshot, if one exists, before wrapping.** Pass `map_location` so that each process loads onto its own GPU ✅[^script]:

   ```python
   if os.path.exists(snapshot_path):
       snapshot = torch.load(snapshot_path, map_location=f"cuda:{gpu_id}")
       model.load_state_dict(snapshot["MODEL_STATE"])
       epochs_run = snapshot["EPOCHS_RUN"]
   ```

   When one process saves and others load, the reference says to make sure `map_location` is configured properly for every process ✅[^ddp-api].
7. **Wrap the model.** `model = DDP(model, device_ids=[gpu_id])` ✅[^script]. The `torchrun` page says that, to use it with DDP on GPUs, `device_ids` needs to be `[int(os.environ["LOCAL_RANK"])]` and `output_device` needs to be `int(os.environ["LOCAL_RANK"])` ✅[^torchrun]; `output_device` defaults to `device_ids[0]` for single-device modules ✅[^ddp-api]. Creating DDP requires `torch.distributed` to be initialized already, which step 3 did ✅[^ddp-api].
8. **Give the `DataLoader` a `DistributedSampler`.** The sampler does the splitting, so `shuffle` is `False` on the loader ✅[^script]:

   ```python
   train_data = DataLoader(dataset, batch_size=batch_size, pin_memory=True,
                           shuffle=False, sampler=DistributedSampler(dataset))
   ```

   `batch_size` is per process: with 32 and 4 processes the effective batch size is `32 * nprocs`, or 128 ✅[^mgpu].
9. **Call `set_epoch()` at the start of every epoch**, before iterating the loader: `train_data.sampler.set_epoch(epoch)` ✅[^script]. It is necessary to make shuffling work properly across epochs; otherwise the same ordering is always used ✅[^sampler].
10. **Leave the training step as it was.** The script's step is `optimizer.zero_grad()`, the forward pass on the wrapped model, the loss, `loss.backward()` and `optimizer.step()`, with the batch moved to `gpu_id` first ✅[^script]. The gradient synchronization happens during the backward pass: when `backward()` returns, `param.grad` already contains the synchronized gradient ✅[^tut].
11. **Save the snapshot from one process only**, and save the inner module's state ✅[^script]:

    ```python
    if gpu_id == 0 and epoch % save_every == 0:
        snapshot = {"MODEL_STATE": model.module.state_dict(), "EPOCHS_RUN": epoch}
        torch.save(snapshot, snapshot_path)
    ```

    Without the rank condition each process would save its own copy of the identical model ✅[^mgpu]. The code inside the condition should not make any collective call, because collective calls require all ranks to run them; a needed collective should come before the check ✅[^mgpu]. Start the epoch loop at `epochs_run`, so that a resumed job continues from the last epoch run ✅[^ft].
12. **Clean up.** End `main()` with `destroy_process_group()` ✅[^script]. The call should be made once per trainer process, at a point where communications are no longer needed, not at the level of the process launcher ✅[^dist].
13. **Launch on one machine.** For 4 GPUs, 50 epochs and a snapshot every 10 epochs ✅[^ft]:

    ```bash
    torchrun --standalone --nproc_per_node=4 multigpu_torchrun.py 50 10
    ```

    The two positional arguments are `total_epochs` and `save_every`, and `--batch_size` defaults to 32 ✅[^script]. For GPU training the number of processes per node needs to be less than or equal to the number of GPUs, and each process works on a single GPU from GPU 0 to GPU `nproc_per_node - 1` ✅[^torchrun].
14. **Launch on several machines.** Run the same command on every node, for example 8 processes on each of 2 hosts ✅[^tut]:

    ```bash
    torchrun --nnodes=2 --nproc_per_node=8 --rdzv_id=100 --rdzv_backend=c10d --rdzv_endpoint=$MASTER_ADDR:29400 elastic_ddp.py
    ```

    `$MASTER_ADDR` must be the same on all nodes. `torchrun` launches processes only on the node it is started on, so a cluster tool such as SLURM has to run the command on each node, for example `srun --nodes=2 ./torchrun_script.sh` ✅[^tut].
15. **Optional: get tracebacks in the error summary.** Decorate the entry point with `@record` from `torch.distributed.elastic.multiprocessing.errors`; if it is not decorated, the summary `torchrun` prints on worker errors contains only the exit code ✅[^torchrun].

## Verify
The example script was not run: the first three bullets below are what its `print` calls produce by its code ✅[^script]. The fourth bullet was run in the GPU lab's shorter script.

- **During training.** Every process prints one line per epoch in the format `[GPU{gpu_id}] Epoch {epoch} | Batchsize: {b_sz} | Steps: {len(train_data)}`, where `gpu_id` is the process's `LOCAL_RANK` and `b_sz` is the length of the first batch ✅[^script]. With the command of step 13, expect four such lines per epoch, one for each of GPU 0 to GPU 3.
- **Snapshots.** Only the process whose `LOCAL_RANK` is 0 prints `Epoch {epoch} | Training snapshot saved at snapshot.pt`, when `epoch % save_every == 0` ✅[^script]: with `50 10`, that is at epochs 0, 10, 20, 30 and 40.
- **Resume.** Run the same command again while `snapshot.pt` exists: each process prints `Loading snapshot` and then `Resuming training from snapshot at Epoch {epochs_run}` ✅[^script]. On a failure, `torchrun` itself terminates all the processes and restarts them, and each one loads the last saved snapshot the same way ✅[^ft].
- **The ranks agree.** Print `model.module.weight.grad.sum()` (any parameter) after `backward()` on every rank: the values should be the same on every rank, while the losses may differ (`pytorch/distributed/distributed-data-parallel.md`, step 6 of How it works). In the GPU lab both ranks printed 19.617468 after the last step of the first epoch, with local losses of 0.1299 and 0.6187, and both ended with the weight sum -0.038818 ✅[^gpulab].
- **Who am I.** Inside the script, `torch.distributed.get_rank()` returns the rank of the current process and `get_world_size()` the number of processes in the group ✅[^dist].
- **Are the ranks in step.** Set `TORCH_CPP_LOG_LEVEL=INFO` and `TORCH_DISTRIBUTED_DEBUG=DETAIL` for one debugging run: it triggers additional consistency and synchronization checks on every collective call, and may impact performance ✅[^dist].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Some ranks finish and the others end with `Watchdog caught collective operation timeout` | In a forum case, data chunked by hand left some ranks an extra batch, so those ranks ran an extra iteration ✅[^forum-hang]. Processes are expected to launch the same number of synchronizations and reach them in the same order ✅[^tut] | Give all ranks the same number of batches, which fixed that case ✅[^forum-hang]; `DistributedSampler` makes the data evenly divisible across replicas ✅[^sampler]. For uneven inputs, wrap the loop in `model.join()` ✅[^ddp-api] |
| A slow rank makes the others time out although all do the same work | Skewed processing speeds, for example from network delays or resource contention ✅[^tut]. The process group timeout defaults to 10 minutes for NCCL and 30 minutes for other backends, after which collectives are aborted and the process crashes ✅[^dist] | Pass a sufficiently large `timeout` to `init_process_group` ✅[^tut] |
| Hangs or excessive memory use on GPU 0 at startup | `set_device` was not called before the process group was initialized ✅[^mgpu] | Call `torch.cuda.set_device(...)` first, as in step 3 ✅[^mgpu] |
| The fault-tolerance tutorial's diff shows `init_process_group` before `set_device`, and `torch.load(snapshot_path)` with no `map_location` ✅[^ft] | The diff on that page differs from the runnable script it links, which sets the device first and passes `map_location` ✅[^script] | Follow the script. The DDP reference's own recipe first makes each process work on its own GPU and then calls `init_process_group` ✅[^ddp-api] |
| After a resume, all processes on one machine use the same devices | `torch.load` without `map_location` first loads to the CPU and then copies each parameter to where it was saved ✅[^tut] | Pass `map_location` for this process's device (step 6). When a process saves and others load in the same run, also make sure no process starts loading before the saving is finished; the tutorial calls `dist.barrier()` after the save and maps `{f'{acc}:0': f'{acc}:{rank}'}` ✅[^tut] |
| `RuntimeError` about missing or unexpected keys when a plain model loads a DDP checkpoint | The DDP state dict carries the prefix `module.` ✅[^ddp-api]. In the lab run, a model wrapped in `nn.DataParallel` printed `wrapped keys: ['module.lin.weight', 'module.lin.bias']` and loading that state dict into the bare model raised `RuntimeError` ✅[^lab] | Save `model.module.state_dict()` (step 11), or apply `consume_prefix_in_state_dict_if_present()` to strip the prefix before loading ✅[^ddp-api]. A forum reply confirms the idiom: save on rank 0, load on all ranks when resuming ✅[^forum-ckpt] |
| `RuntimeError: Expected to have finished reduction in the prior iteration before starting a new one` | The module has parameters that were not used in producing the loss ✅[^dist] | Pass `find_unused_parameters=True` to DDP and make sure all `forward` outputs take part in the loss, as the message itself says; `TORCH_DISTRIBUTED_DEBUG=INFO` makes the crash log name the unused parameters ✅[^dist] |
| The data comes in the same order every epoch | `set_epoch()` is not called ✅[^sampler]. A forum user had seen examples that skip it ✅[^forum-epoch]. In the GPU lab without the call, rank 0 got the indices `[4, 7, 2, 1]` in three epochs in a row ✅[^gpulab] | Step 9 |
| Deadlocks with a multi-worker `DataLoader` under `nccl`, or `gloo` over InfiniBand | Those backends are not fork safe ✅[^ddp-api] | Change the multiprocessing start method to `forkserver` or `spawn` ✅[^ddp-api] |
| Deadlock or an NCCL "invalid usage" error with several processes per machine | Processes share a GPU: with `nccl`, each process must have exclusive access to every GPU it uses ✅[^dist]. In the GPU lab, 2 processes on one GPU failed inside `init_process_group(backend="nccl")` with `RuntimeError: Failed to initialize NCCL communicator: invalid usage (run with NCCL_DEBUG=WARN for details)` ✅[^gpulab]; the NCCL warning behind it is quoted in `pytorch/distributed/distributed-data-parallel.md` (Edge cases) | One GPU per process; keep `--nproc_per_node` at or below the number of GPUs ✅[^torchrun]. To test the script on one GPU, `gloo` with device 0 for every process ran in the GPU lab ✅[^gpulab]; NCCL's experimental switch for several ranks on one GPU, and its risk, are in the same Edge cases row |
| `ValueError: SyncBatchNorm expected input tensor to be on GPU or XPU or …` | A synchronizing forward of `SyncBatchNorm` received an input that is not on a `cuda`, `hpu`, `xpu` or PrivateUse1 device ✅[^sbn-src] | Move the input to the process's GPU; `SyncBatchNorm` currently supports only DDP with a single GPU per process ✅[^sbn] |
| The job hangs on exit | Not all ranks of a process group called `destroy_process_group()` within the timeout; `ProcessGroupNCCL`'s destructor calls `ncclCommAbort`, which must be called collectively ✅[^dist] | Step 12, on every rank ✅[^dist] |
| `error: unrecognized arguments: --local-rank=<rank>` | Since 2.0.0 `torchrun` passes `--local-rank=<rank>` to the script, and the script's parser only knows `--local_rank` ✅[^torchrun] | `parser.add_argument("--local-rank", "--local_rank", type=int)` ✅[^torchrun] |
| Two jobs on the same host collide on a port, or merge into one job | Both instances use the same port for the rendezvous, the step in which the processes of one job find each other ✅[^torchrun] | Run with `--rdzv-backend=c10d` and a different `--rdzv-endpoint=localhost:$PORT` per job; `localhost:0` lets `torchrun` pick a free port ✅[^torchrun] |
| The output of all ranks is interleaved and cannot be told apart | By default each worker's stdout and stderr go to the console unchanged ✅[^torchrun] | `--tee 3` writes both streams to log files and echoes them with a `[${role_name}${local_rank}]:` prefix ✅[^torchrun] |
| Code that assumed a fixed `RANK` breaks after a restart | `RANK` is not stable: between restarts the local workers on a node can be assigned a different range of ranks ✅[^torchrun] | Never hard-code assumptions about the stability of ranks or a correlation between `RANK` and `LOCAL_RANK` ✅[^torchrun] |
| You need to know which rank is stuck | A plain `barrier()` does not say | `torch.distributed.monitored_barrier()` reports the ranks that did not pass within the timeout, for example `RuntimeError: Rank 1 failed to pass monitoredBarrier in 2000 ms`; it is only supported with the GLOO backend and should only be used for debugging or for full host-side synchronization ✅[^dist] |

## Takeaways
- Call `torch.cuda.set_device(LOCAL_RANK)` before `init_process_group()`. [rule-candidate]
- Load snapshots with `map_location` set to this process's device, and before wrapping the model in DDP. [rule-candidate]
- Save `model.module.state_dict()` from one process only, with no collective call inside the rank check. [rule-candidate]
- Call `sampler.set_epoch(epoch)` every epoch and `destroy_process_group()` at the end of `main()`. [rule-candidate]
- Read `LOCAL_RANK` for the device and never assume that `RANK` survives a restart.
- Structure `main()` as load snapshot, initialize, train, so that a `torchrun` restart resumes by itself.

## Verification status
- Verified: 95 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p07_saving.txt` holds this run. [^lab]
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, NCCL 2.30.7, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti), one run per backend: `g05_ddp.py` with 2 processes started by `torchrun` on the one GPU (`out/g05_ddp_gloo.txt`, `out/g05_ddp_nccl.txt`, `out/g05_ddp_nccl_legacy.txt`, `out/g05_ddp_nccl_multi_rank_gpu.txt`) and `g06_default_backend.py` with 1 process (`out/g06_default_backend.txt`). [^gpulab]
- [Distributed communication package - torch.distributed](https://docs.pytorch.org/docs/2.15/distributed.html) — PyTorch, 2026 (2.15). Rank 1. Backs: `env://` initialization, blocking, builds, timeout, shutdown, exclusive GPU access, the unused-parameter error, debugging aids. [^dist]
- [DistributedDataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parallel.DistributedDataParallel.html) — PyTorch, 2026 (2.15). Rank 1. Backs: initialization recipe, `device_id`, `output_device` default, `map_location`, the `module.` prefix, `join`, start methods. [^ddp-api]
- [torchrun (Elastic Launch)](https://docs.pytorch.org/docs/2.15/elastic/run.html) — PyTorch, 2026 (2.15). Rank 1. Backs: environment variables, processes per node, `device_ids` rule, `--local-rank`, ports, logging, `@record`, rank stability. [^torchrun]
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Rank 1. Backs: Steps, the device binding of the 2.15 `nccl` implementation. [^rel]
- [SyncBatchNorm](https://docs.pytorch.org/docs/2.15/generated/torch.nn.SyncBatchNorm.html) — PyTorch, 2026 (2.15). Rank 1. Backs: conversion before wrapping, one GPU per process. [^sbn]
- [torch/utils/data/distributed.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/distributed.py) — PyTorch, 2026. Rank 1. Backs: `set_epoch`, evenly divisible data. [^sampler]
- [torch/nn/modules/batchnorm.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/nn/modules/batchnorm.py) — PyTorch, 2026. Rank 1. Backs: the `SyncBatchNorm` device check and its error text. [^sbn-src]
- [Getting Started with Distributed Data Parallel](https://docs.pytorch.org/tutorials/intermediate/ddp_tutorial.html) — PyTorch Tutorials (Shen Li), 2025 (2.15.0). Rank 1. Backs: synchronization points and timeouts, save and load with a barrier and `map_location`, the multi-node launch, Windows support. [^tut]
- [Fault-tolerant Distributed Training with torchrun](https://docs.pytorch.org/tutorials/beginner/ddp_series_fault_tolerance.html) — PyTorch Tutorials, 2024 (2.15.0). Rank 1. Backs: what `torchrun` takes over, snapshots, restarts, the single-node launch command, prerequisites. [^ft]
- [multigpu_torchrun.py](https://github.com/pytorch/examples/blob/a308b4e97459b07c1b356642b2a8b4206c6d6de1/distributed/ddp-tutorial-series/multigpu_torchrun.py) — PyTorch examples, living (commit a308b4e). Rank 1. Backs: every step's code, the arguments and the printed formats. [^script]
- [Multi GPU training with DDP (source)](https://github.com/pytorch/tutorials/blob/046a3f386a5bdea4a2c08b18bb2c70a66e03abfd/beginner_source/ddp_series_multigpu.rst) — PyTorch Tutorials, living (commit 046a3f3). Rank 1. Backs: `set_device` first, effective batch size, saving from one process, no collectives on rank 0 only, `SyncBatchNorm`. [^mgpu]
- [Why is 'sampler.set_epoch(epoch)' needed for DistributedSampler?](https://discuss.pytorch.org/t/why-is-sampler-set-epoch-epoch-needed-for-distributedsampler/149672) — PyTorch Forums, 2022. Rank 6. Backs: Troubleshooting, the skipped `set_epoch`. [^forum-epoch]
- [What is the proper way to checkpoint during training when using distributed data parallel (DDP) in PyTorch?](https://discuss.pytorch.org/t/what-is-the-proper-way-to-checkpoint-during-training-when-using-distributed-data-parallel-ddp-in-pytorch/139575) — PyTorch Forums, 2021. Rank 6. Backs: Troubleshooting, save on rank 0 and load on all ranks. [^forum-ckpt]
- [DDP: Only one rank finishing while rest hang](https://discuss.pytorch.org/t/ddp-only-one-rank-finishing-while-rest-hang/184957) — PyTorch Forums, 2023. Rank 6. Backs: Troubleshooting, uneven batch counts and the watchdog timeout. [^forum-hang]

## Related
- `pytorch/distributed/distributed-data-parallel.md` — what DDP does in each step and why the rules exist.
- `pytorch/distributed/process-groups-backends-and-launch.md` — `init_process_group` arguments, backends, `torchrun` variables and options.
- `pytorch/distributed/distributed-deep-dive.md` — the judged deep dive this doc was distilled from; its section 4.2 holds the tutorial's full save, barrier and load example.
- `pytorch/nn-and-training/write-a-training-loop.md` — the single-process loop this script extends, and checkpoints in general.
- `pytorch/data-loading/workers-and-pinned-memory.md` — `DataLoader` workers, start methods and `pin_memory`.
- `machine-learning/deep-learning/distributed-training.md` — the theory, and a 2-process gloo DDP lab with printed output.
