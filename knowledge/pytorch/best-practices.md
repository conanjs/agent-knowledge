---
schema: knowledge-doc/v1
type: reference
topic: pytorch
status: verified
applies-to: ["PyTorch 2.15.0", "lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, onnx 1.23.2, Windows 11 x64 (CPU only; no GPU or multi-process run)", "GPU lab of 2026-12-19: PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, best-practices, catalog, tensors, autograd, training-loop, dataloader, cuda, amp, torch-compile, ddp, checkpoints, export]
ranked-sources: true
---

# PyTorch best practices

## Summary
**TL;DR:** Thirty practices for writing PyTorch 2.15 code, each with the situation it applies to, what to do, when it matters and its evidence: a run in this knowledge base's CPU (central processing unit) lab ✅[^lab] or GPU lab ✅[^gpulab], or a passage of the official documentation, through the doc that explains it. Most come down to three habits: make shapes, modes and devices explicit instead of trusting defaults; keep the autograd graph only for as long as one training step needs it; and treat a saved file as code until `torch.load` has refused to run it.
**Use this when:** you write or review PyTorch code, or need one line to justify a review comment.
**Not this doc:** the explanation behind each practice → the doc in its Evidence column; symptoms and error messages → `pytorch/troubleshooting.md`; the theory of training → `machine-learning/deep-learning/`.

## Scope
Practices `PT-1` to `PT-30`, grouped by area. **Applies:** `always` (no reason to do otherwise), `GPU` (matters on a CUDA device; CUDA is NVIDIA's platform for computing on a graphics processing unit), `workers` (matters once a `DataLoader` uses worker processes), `multi-process` (matters with `DistributedDataParallel`, DDP), `shipping` (matters when a model leaves the training script). Every practice is backed by a doc under `knowledge/pytorch/`; paths below are relative to that folder. Lab evidence is one run on one machine (the versions are in `applies-to`): it shows what that build did, and the doc named beside it gives the documented rule. The lab had no GPU, so every `GPU` and `multi-process` practice rests on the documentation; the GPU lab of 2026-12-19 then ran `PT-19` and `PT-25` once on one GPU ✅[^gpulab].

## Catalog
### Tensors

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| PT-1 | An element-wise loss or metric between a prediction and a target | Make the two shapes equal first (`squeeze(1)` or `unsqueeze(1)`) and assert `pred.shape == target.shape` | always | In the lab, `(4, 1)` minus `(4,)` had shape `(4, 4)`; the mean squared error was 2.8257 instead of the correct 3.7137, and `F.mse_loss` returned the same wrong value with only a warning ✅[^lab]; `tensors/broadcasting-and-in-place-operations.md` |
| PT-2 | Changing a tensor's shape | Use `reshape()` when the memory layout is unknown, and never depend on whether it copied | always | In the lab, `view(6)` on a transposed tensor raised `RuntimeError`, `reshape(6)` of it returned a copy, and `reshape(6)` of a contiguous tensor returned a view ✅[^lab]; `tensors/storage-views-and-strides.md` |
| PT-3 | You need a tensor that later writes cannot change | `clone()` it; a view, a slice and `torch.from_numpy()` all share memory with their source | always | In the lab, a write through a view changed the base tensor's element to `100.0`, and a write through `from_numpy` changed the NumPy array ✅[^lab]; `tensors/storage-views-and-strides.md` |
| PT-4 | An in-place operation whose result needs a wider type or a larger shape | Use the out-of-place form | always | In the lab, `int_tensor += 0.5` raised `result type Float can't be cast to the desired output type Long`, and `add_` of a `(3, 4)` tensor into a `(3, 1)` tensor raised `output with shape [3, 1] doesn't match the broadcast shape [3, 4]` ✅[^lab]; `tensors/dtypes-devices-and-type-promotion.md` |

### Autograd

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| PT-5 | Keeping a running loss or metric across iterations | Add `float(loss)` or `loss.item()`, never the tensor | always | The FAQ (frequently asked questions) page's fix for a total that accumulates history across the loop is `total_loss += float(loss)` ✅[^faq]; in the lab, a total of 50 loss tensors still had `requires_grad True` and the same total from `loss.item()` values was a Python `float` ✅[^lab]; `autograd/dynamic-graph-and-backward.md` |
| PT-6 | Every training step | Clear the gradients before `backward()` | always | In the lab, three `backward()` calls with no reset left `w.grad` at `[9.0, 9.0]` where one call gives `[3.0, 3.0]` ✅[^lab]; `autograd/dynamic-graph-and-backward.md`, `nn-and-training/write-a-training-loop.md` |
| PT-7 | Evaluating a model | Call `model.eval()` and wrap the loop in `torch.no_grad()` or `torch.inference_mode()`: neither replaces the other | always | Evaluation mode is not a mechanism to locally disable gradient computation ✅[^autograd-notes]; in the lab, an output of a module in `eval()` mode had `requires_grad` `True`, and a batch-norm layer in training mode under `no_grad()` still moved its running mean to `0.38` ✅[^lab]; `autograd/gradient-modes.md` |
| PT-8 | A result computed without gradients may feed a recorded computation later | Use `no_grad()`; keep `inference_mode()` for results that never return to autograd | always | In the lab, a `no_grad` result was used in a later `backward()` without error, and an inference-mode result raised `Inference tensors cannot be saved for backward` ✅[^lab]; `autograd/gradient-modes.md` |
| PT-9 | Updating a parameter by hand | Do the in-place update inside `no_grad()` | always | In the lab, `w += 1` on a leaf that requires grad raised `a leaf Variable that requires grad is being used in an in-place operation.`, and the same line inside `no_grad()` worked ✅[^lab]; `autograd/dynamic-graph-and-backward.md` |
| PT-10 | A hand-written `backward()` in a custom `torch.autograd.Function` | Check it with `torch.autograd.gradcheck()` on double-precision inputs | always | The extending notes give `gradcheck` as the way to validate the gradient formula ✅[^ext]; in the lab it returned `True` for a squaring function ✅[^lab]; `autograd/write-a-custom-autograd-function.md` |

### Modules and the training loop

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| PT-11 | A module holds a tensor or a list of layers | Register them: `nn.Parameter`, `register_buffer()`, `nn.ModuleList`; not a plain attribute or a Python list | always | In the lab, a plain tensor attribute and a layer in a Python list were missing from `state_dict()` and stayed `float32` after `model.double()` ✅[^lab]; `nn-and-training/modules-parameters-and-buffers.md` |
| PT-12 | Loading a `state_dict` | Keep `strict=True`; with `strict=False`, read the returned `missing_keys` and `unexpected_keys` | always | In the lab, the strict load raised `Missing key(s) in state_dict: "running". Unexpected key(s) in state_dict: "extra".`; the non-strict load returned the same two lists and raised nothing ✅[^lab]; `nn-and-training/modules-parameters-and-buffers.md` |
| PT-13 | A learning-rate scheduler | Call `scheduler.step()` after `optimizer.step()`, and read the scheduler's docstring for whether it steps per epoch or per batch | always | Learning-rate scheduling should be applied after the optimizer's update ✅[^optim]; in the lab the opposite order printed the warning ``Detected call of `lr_scheduler.step()` before `optimizer.step()` `` ✅[^lab]; `nn-and-training/optimizers-and-schedulers.md` |
| PT-14 | Building the optimizer | Build it after the model has its final parameter objects; do not replace a parameter afterwards | always | In the lab, a weight replaced after the optimizer was built was not updated by `optimizer.step()`: the optimizer still held the old tensor ✅[^lab]; `nn-and-training/optimizers-and-schedulers.md` |

### Data loading

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| PT-15 | An `IterableDataset` with `num_workers > 0` | Split the stream per worker with `get_worker_info()` | workers | Each worker gets a replica of the dataset object, so naive multi-process loading will often result in duplicated data ✅[^data]; in the lab (Windows, start method `spawn`), six items read by two workers came back as `[0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]` ✅[^lab]; `data-loading/workers-and-pinned-memory.md` |
| PT-16 | A script that starts workers | Put the entry code under `if __name__ == "__main__":` and define the dataset, `collate_fn` and `worker_init_fn` at module top level | workers | In the lab (Windows, `spawn`), the script's top-level version line was printed nine times: once by the main process and once by each of the eight workers started ✅[^lab]; `data-loading/workers-and-pinned-memory.md` |
| PT-17 | A shuffle that must repeat | Pass a seeded `torch.Generator` to the `DataLoader` | always | In the lab, two loaders built with a generator seeded with 0 both returned `[5, 3, 1, 7, 2, 6, 4, 0]` ✅[^lab]; `data-loading/dataloader-options.md` |
| PT-18 | Feeding a GPU | `pin_memory=True` on the loader and `tensor.to(device, non_blocking=True)` in the loop; do not expect pinning without an accelerator | GPU | Documentation only: `data-loading/workers-and-pinned-memory.md`, How it works. In the lab, with no accelerator, the batch's `is_pinned()` was `False` and a warning said pinned memory would not be used ✅[^lab] |

### Devices and speed

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| PT-19 | Timing or debugging GPU code | Synchronize before reading the clock; do not trust the line a GPU error is reported on | GPU | CUDA operations are asynchronous by default, so a timing taken without a synchronization is not accurate ✅[^cuda]; in the GPU lab, 20 matrix products timed 0.0021 s without one and 1.7444 s with one ✅[^gpulab]; `devices-and-speed/cuda-semantics-and-memory.md` |
| PT-20 | Mixed precision with `torch.autocast` and `GradScaler` | Wrap only the forward pass and the loss; call `scaler.scale(loss).backward()` outside the block; call `scaler.unscale_(optimizer)` before clipping gradients | GPU | Backward passes under autocast are not recommended, and gradients should be unscaled before they are modified or inspected ✅[^amp-ex]; `devices-and-speed/use-automatic-mixed-precision.md` |
| PT-21 | Adopting `torch.compile` | Budget for compile time, measure after the first calls, and count graph breaks before expecting a speed-up | always | Cold-start compilation typically ranges from seconds to minutes for common models ✅[^troubleshoot]; in the lab, a function with a branch on a tensor's value compiled into 2 graphs with 1 graph break, and the default backend failed for want of a C++ compiler (`Compiler: cl is not found`) ✅[^lab]; `devices-and-speed/torch-compile.md` |
| PT-22 | A run that must repeat | Seed every random number generator and call `torch.use_deterministic_algorithms(True)`; do not promise identical results across releases, platforms or devices | always | Completely reproducible results are not guaranteed across PyTorch releases, individual commits or platforms, nor between CPU and GPU ✅[^rand]; `devices-and-speed/reproducibility-and-profiling-settings.md` |
| PT-23 | After any install or upgrade | Print `torch.__version__`, `torch.version.cuda` and `torch.cuda.is_available()` before anything else | always | In the lab, a CPU-only wheel installed and imported cleanly, then `.to("cuda")` raised `AssertionError: Torch not compiled with CUDA enabled` ✅[^lab]; `versions-and-install.md` |

### Distributed training

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| PT-24 | Several GPUs | Use `DistributedDataParallel` with one process per GPU, and give each process its share of the data with a `DistributedSampler` | multi-process | DDP does not split the input: the user decides how ✅[^ddp-api]; `distributed/distributed-data-parallel.md` |
| PT-25 | Shuffling across epochs under DDP | Call `sampler.set_epoch(epoch)` at the start of every epoch | multi-process | Without the call the same ordering is always used: the shuffle is seeded with `seed + epoch` ✅[^sampler]; in the GPU lab, two processes without the call drew the same samples in the same order in all 3 epochs ✅[^gpulab]; `distributed/distributed-data-parallel.md` |
| PT-26 | Checkpoints under DDP | Save from one process only, save `model.module.state_dict()`, and load with `map_location` | multi-process | The official example saves the snapshot from one process and loads it with `map_location` ✅[^script]; in the lab, a wrapped model's keys were `module.lin.weight` and `module.lin.bias`, and loading them into the bare model raised `RuntimeError` ✅[^lab]; `distributed/write-a-ddp-training-script.md` |

### Saving and shipping

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| PT-27 | Saving a model | Save `state_dict`s, or a dictionary of them with the epoch and optimizer state; not the module object | always | The serialization note recommends saving only a module's state dict instead of the module ✅[^ser]; `saving-and-shipping/serialization-and-weights-only.md` |
| PT-28 | Loading any file you did not write | Keep the default `weights_only=True`; pass `False` only for a file whose source you trust | always | In the lab, the default load refused a pickle whose `__reduce__` calls `print`, and `weights_only=False` ran it (the line `!! code ran during load !!` was printed) ✅[^lab]; `saving-and-shipping/serialization-and-weights-only.md` |
| PT-29 | Saving a small slice of a large tensor | `clone()` the slice first | always | In the lab, saving a 10-element view of a 1,000,000-element tensor wrote 4,001,492 bytes; saving its clone wrote 1,563 bytes ✅[^lab]; `saving-and-shipping/serialization-and-weights-only.md` |
| PT-30 | Shipping a model outside the training script | Capture it with `torch.export`, declare the dimensions that vary with `dynamic_shapes`, and start no new work on TorchScript or TorchServe | shipping | The documentation says "TorchScript is deprecated, please use torch.export instead" ✅[^ts], and TorchServe is in Limited Maintenance with no planned updates ✅[^serve]. In the lab, `torch.jit.script` still worked but warned that it is deprecated; a program exported with a batch of 1 rejected a batch of 5 (`Guard failed: x.size()[0] == 1`), and the one exported with a dynamic batch accepted it ✅[^lab]; `saving-and-shipping/export-paths-compared.md`, `saving-and-shipping/export-a-model.md` |

## Lookup notes
- **What "lab" proves.** A `[^lab]` cell records what PyTorch 2.15.0+cpu printed once on one Windows machine; the scripts and their outputs are in `research/pytorch/lab-2026-12-16/` ✅[^lab]. A `[^gpulab]` cell records one run of PyTorch 2.15.0+cu132 on one GPU in WSL2, in `research/pytorch/gpu-lab-2026-12-19/` ✅[^gpulab]. Re-run them after an upgrade before relying on an error message's wording.
- **Worker behaviour depends on the start method.** `PT-15` and `PT-16` were observed with `spawn`, the Windows default in that run ✅[^lab]; `data-loading/workers-and-pinned-memory.md` covers `fork` and `forkserver` from the documentation.
- **GPU and multi-process practices are mostly documentation.** `PT-18` to `PT-20` and `PT-24` to `PT-26` were not run in the CPU lab: it had no CUDA device and started no process group. The GPU lab later ran `PT-19` and `PT-25` once each ✅[^gpulab]; the other four still rest on the documentation.
- **Two practices changed with 2.15.** For `PT-23`, the default wheel is now built for CUDA 13.2 and needs NVIDIA driver 580 or newer; for `PT-24`, the `nccl` backend binds each process group to one CUDA device ✅[^rel]. Details: `versions-and-install.md`.

## Takeaways
- Review new training code against `PT-1`, `PT-5`, `PT-7` and `PT-13` first: each of them fails without an error (a wrong loss, growing memory, a wrong validation score, a skipped learning-rate value).
- Review loading and shipping code against `PT-28` and `PT-30` first: the first is a security boundary, the second decides which tools will still be maintained.

## Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti); `out/g02_async_timing.txt` and `out/g05_ddp_gloo.txt`. [^gpulab]
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, onnx 1.23.2, Windows 11 x64); `README.md` lists the eight scripts, `out/` holds each run's output. [^lab]
- [Autograd mechanics](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: PT-7, evaluation mode is not a gradient switch. [^autograd-notes]
- [Frequently Asked Questions](https://docs.pytorch.org/docs/2.15/notes/faq.html) — PyTorch, 2026 (2.15). Rank 1. Backs: PT-5. [^faq]
- [Extending PyTorch](https://docs.pytorch.org/docs/2.15/notes/extending.html) — PyTorch, 2026 (2.15). Rank 1. Backs: PT-10. [^ext]
- [torch.optim (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/optim.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-13. [^optim]
- [torch.utils.data — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/data.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-15. [^data]
- [CUDA semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/cuda.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-19. [^cuda]
- [Automatic Mixed Precision examples — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/amp_examples.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-20. [^amp-ex]
- [torch.compile Troubleshooting — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/torch.compiler_troubleshooting.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-21. [^troubleshoot]
- [Reproducibility — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/randomness.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-22. [^rand]
- [DistributedDataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parallel.DistributedDataParallel.html) — PyTorch, 2026 (2.15). Rank 1. Backs: PT-24. [^ddp-api]
- [torch/utils/data/distributed.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/distributed.py) — PyTorch, 2026. Rank 1. Backs: PT-25. [^sampler]
- [multigpu_torchrun.py](https://github.com/pytorch/examples/blob/a308b4e97459b07c1b356642b2a8b4206c6d6de1/distributed/ddp-tutorial-series/multigpu_torchrun.py) — PyTorch examples, living (commit a308b4e). Rank 1. Backs: PT-26. [^script]
- [Serialization semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/serialization.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-27. [^ser]
- [CPU threading and TorchScript inference — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/cpu_threading_torchscript_inference.html) — PyTorch Foundation, 2026. Rank 1. Backs: PT-30, the TorchScript deprecation notice. [^ts]
- [TorchServe — PyTorch/Serve master documentation](https://docs.pytorch.org/serve/) — PyTorch Foundation, living. Rank 1. Backs: PT-30, the Limited Maintenance notice. [^serve]
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Rank 1. Backs: Lookup notes, the CUDA 13.2 default wheel, driver 580, the `nccl` device binding. [^rel]

## Related
- `pytorch/troubleshooting.md` — the same ground entered from the symptom.
- `pytorch/learning-path.md` — the order to read the docs behind these practices.
- `pytorch/versions-and-install.md` — release line, wheels and builds.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the framework-neutral debugging playbook.
- `python/best-practices/` — practices for the language these scripts are written in.
- `tensorflow/` — the other framework, in its own topic.
