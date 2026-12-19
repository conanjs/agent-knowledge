---
schema: knowledge-doc/v1
type: reference
topic: pytorch
status: verified
applies-to: ["PyTorch 2.15.0", "lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, onnx 1.23.2, Windows 11 x64 (CPU only; no GPU or multi-process run)", "GPU lab of 2026-12-19: PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, troubleshooting, errors, broadcasting, autograd, out-of-memory, non-determinism, dataloader, weights_only, export, install]
ranked-sources: true
---

# PyTorch troubleshooting: common failures by symptom

## Summary
**TL;DR:** A lookup from what you see (a wrong number with no error, an error message, memory that grows, a hang) to its usual cause and the doc that explains it. The most expensive failures are the silent ones: a loss computed over a broadcast shape, a validation run in training mode, a running total that keeps every iteration's graph ✅[^lab].
**Use this when:** a PyTorch program misbehaves and you want the cause before reading a whole subtopic.
**Not this doc:** what to do so these never happen → `pytorch/best-practices.md`; how to debug a model that trains badly for modelling reasons → `machine-learning/deep-learning/training-loop-and-debugging.md`.

## Scope
Failures of the library's mechanics in PyTorch 2.15: shapes, the autograd graph, modes, data-loading workers, devices, distributed training, saving and export. A message in `code` that carries the lab mark was printed by the lab run (PyTorch 2.15.0+cpu on Windows; one run, so the wording holds for that build) ✅[^lab]. Rows without a lab mark come from the documentation and forum reports cited in the doc named in the last column, which has the sources; paths are relative to `knowledge/pytorch/`. The lab had no GPU (graphics processing unit) and ran no multi-process job. The GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132 on one NVIDIA GeForce GTX 1650 Ti, Linux in WSL2, with two DDP processes sharing the one GPU) later reproduced the rows that carry its mark ✅[^gpulab].

## Catalog
### Wrong results with no error

| Symptom | Usual cause | First check | Explained in |
|---|---|---|---|
| The loss is plausible but training goes nowhere; or a warning `Using a target size (torch.Size([4])) that is different to the input size` ✅[^lab] | A prediction of shape `(N, 1)` and a target of shape `(N,)` broadcast to `(N, N)` | Print both shapes before the loss | `tensors/broadcasting-and-in-place-operations.md` |
| A write changed another tensor or a NumPy array | The two share one storage: a view, a slice, `from_numpy()` | `a.data_ptr() == b.data_ptr()` | `tensors/storage-views-and-strides.md` |
| Validation scores are noisy or worse than training | `model.eval()` was not called: dropout still drops, batch normalization still uses and updates batch statistics | `model.training` | `nn-and-training/modules-parameters-and-buffers.md` |
| Gradients grow from step to step (in the lab `1.0, 2.0, 3.0` over three steps ✅[^lab]) | `zero_grad()` is missing, so gradients accumulate | Print a gradient norm for a few steps | `nn-and-training/write-a-training-loop.md` |
| `optimizer.step()` runs and the weights do not change | The optimizer holds parameter objects that the model no longer uses | Compare `id()` of a model parameter with the optimizer's | `nn-and-training/optimizers-and-schedulers.md` |
| A loaded model behaves as if untrained, with no error | `load_state_dict(strict=False)` skipped keys, often because of a `module.` prefix | Read the returned `missing_keys` and `unexpected_keys` | `nn-and-training/modules-parameters-and-buffers.md` |
| Every sample appears once per worker | An `IterableDataset` copied into each worker with no sharding (in the lab, `[0, 0, 1, 1, 2, 2, …]` with two workers ✅[^lab]) | `get_worker_info()` in `__iter__` | `data-loading/workers-and-pinned-memory.md` |
| Under DDP (`DistributedDataParallel`), every epoch sees the data in the same order ✅[^gpulab] | `sampler.set_epoch(epoch)` is never called | Search the loop for `set_epoch` | `distributed/distributed-data-parallel.md` |
| Two runs with the same seed differ | A nondeterministic algorithm, an unseeded generator, or a different platform or release | `torch.use_deterministic_algorithms(True)` and see what raises | `devices-and-speed/reproducibility-and-profiling-settings.md` |
| GPU code looks instant when timed ✅[^gpulab] | CUDA calls return before the work is done | Synchronize before reading the clock | `devices-and-speed/cuda-semantics-and-memory.md` |

### Error messages

| Message | Usual cause | Explained in |
|---|---|---|
| `view size is not compatible with input tensor's size and stride` ✅[^lab] | `view()` on a non-contiguous tensor, such as a transpose | `tensors/storage-views-and-strides.md` |
| `result type Float can't be cast to the desired output type Long` ✅[^lab] | An in-place operation whose result needs a wider type | `tensors/dtypes-devices-and-type-promotion.md` |
| `output with shape [3, 1] doesn't match the broadcast shape [3, 4]` ✅[^lab] | An in-place operation whose target is the smaller tensor | `tensors/broadcasting-and-in-place-operations.md` |
| `Trying to backward through the graph a second time` ✅[^lab] | The graph was freed by the first `backward()`; often a tensor carried over from the previous iteration | `autograd/dynamic-graph-and-backward.md` |
| `grad can be implicitly created only for scalar outputs` ✅[^lab] | `backward()` on a tensor with more than one element | `autograd/dynamic-graph-and-backward.md` |
| `a leaf Variable that requires grad is being used in an in-place operation.` ✅[^lab] | A parameter updated in place outside `no_grad()` | `autograd/dynamic-graph-and-backward.md` |
| `one of the variables needed for gradient computation has been modified by an inplace operation` ✅[^lab] | A tensor saved for the backward pass was changed in place | `autograd/dynamic-graph-and-backward.md` |
| `Inference tensors cannot be saved for backward` or `Inplace update to inference tensor outside InferenceMode is not allowed` ✅[^lab] | A tensor made under `inference_mode()` was reused in a recorded computation or changed outside the mode | `autograd/gradient-modes.md` |
| A warning that `.grad` of a tensor that is not a leaf is being accessed, and `.grad` is `None` ✅[^lab] | Gradients are kept only for leaf tensors unless `retain_grad()` is called | `autograd/dynamic-graph-and-backward.md` |
| `Error(s) in loading state_dict … Missing key(s) … Unexpected key(s)` ✅[^lab] | The checkpoint and the model differ; with keys starting `module.`, the model was saved while wrapped by `DataParallel` or DDP | `nn-and-training/modules-parameters-and-buffers.md`, `distributed/write-a-ddp-training-script.md` |
| ``Detected call of `lr_scheduler.step()` before `optimizer.step()` `` (a warning) ✅[^lab] | The scheduler is stepped first, so the first value of the schedule is skipped | `nn-and-training/optimizers-and-schedulers.md` |
| `stack expects each tensor to be equal size` ✅[^lab] | Samples of different sizes reached the default collate function | `data-loading/datasets-samplers-and-collation.md` |
| `Torch not compiled with CUDA enabled` ✅[^lab] | A CPU-only build is installed | `versions-and-install.md` |
| CUDA out of memory | More memory requested than the device has free; references that keep tensors alive; fragmentation of the cached memory | `devices-and-speed/cuda-semantics-and-memory.md` |
| `Weights only load failed` ✅[^lab] | The file holds something outside the default allowlist of `torch.load`: a whole pickled module, a custom class, a nested tensor since 2.15 | `saving-and-shipping/serialization-and-weights-only.md` |
| `Could not guard on data-dependent expression` (`GuardOnDataDependentSymNode`) ✅[^lab] | `torch.export` met a Python `if` on a tensor's value | `saving-and-shipping/export-a-model.md` |
| `Guard failed: x.size()[0] == 1` ✅[^lab] | An exported program was called with a batch size other than the one it was exported with | `saving-and-shipping/export-a-model.md` |
| `InvalidCxxCompiler: Compiler: cl is not found` ✅[^lab] | `torch.compile`'s default backend found no C++ compiler (Windows lab machine) | `devices-and-speed/torch-compile.md` |
| `Failed to find C compiler. Please specify via CC environment variable or set triton.knobs.build.impl.` (CUDA tensor) or `No working C++ compiler found in torch._inductor.config.cpp.cxx: (None, 'g++')` (CPU tensor) ✅[^gpulab] | `torch.compile`'s default backend found no `gcc` or `g++` (Linux lab machine) | `devices-and-speed/torch-compile.md` |
| `torch.nn.functional.binary_cross_entropy and torch.nn.BCELoss are unsafe to autocast.` ✅[^gpulab] | `BCELoss` was called inside a CUDA `autocast` region | `devices-and-speed/use-automatic-mixed-precision.md` |
| `Failed to initialize NCCL communicator: invalid usage`, with an NCCL warning that several ranks use the same GPU ✅[^gpulab] | Two processes of one `nccl` job were given the same GPU | `distributed/distributed-data-parallel.md` |
| `Expected to have finished reduction in the prior iteration` | Under DDP, some parameters took no part in the loss | `distributed/write-a-ddp-training-script.md` |

### Growth, hangs and slowness

| Symptom | Usual cause | Explained in |
|---|---|---|
| Memory grows every iteration | A running total or a list keeps loss tensors, and with them every iteration's graph (in the lab, a total of 50 losses still had `requires_grad True` ✅[^lab]) | `autograd/dynamic-graph-and-backward.md` |
| Memory grows with the number of workers | Each worker holds its own copy of the dataset's Python objects | `data-loading/workers-and-pinned-memory.md` |
| A worker dies with a bus error in a container | Too little shared memory for the batches workers send back | `data-loading/workers-and-pinned-memory.md` |
| The script starts again from the top when workers start, or fails only on Windows or macOS | The `spawn` start method imports the main module in every worker (in the lab, the top-level print appeared nine times ✅[^lab]) | `data-loading/workers-and-pinned-memory.md` |
| A file saved from a small slice is huge (in the lab 4,001,492 bytes for 10 elements ✅[^lab]) | A view is saved with its whole storage | `saving-and-shipping/serialization-and-weights-only.md` |
| The first calls of a compiled function take seconds or minutes, or it keeps recompiling | Compilation happens on the first calls; a guard on a Python value or a shape fails on later calls | `devices-and-speed/torch-compile.md` |
| A DDP job hangs, or some ranks finish and others time out | Ranks ran a different number of batches, or one rank did work the others did not | `distributed/write-a-ddp-training-script.md` |
| After a resume, every process uses GPU 0 | `torch.load` without `map_location` | `distributed/write-a-ddp-training-script.md` |

## Lookup notes
- **Read the shape, the mode and the device first.** In the rows above, most silent failures show up in one of three prints: `tensor.shape`, `model.training`, `tensor.device`.
- **A lab message is a sample, not a contract.** Each message marked ✅[^lab] is what PyTorch 2.15.0+cpu printed in one run; the scripts cut some messages short, and another build can word them differently. The script and output files are listed in `research/pytorch/lab-2026-12-16/README.md`.
- **Some failures need a GPU to see.** The CPU lab could not reproduce them. The GPU lab reproduced the timing row, the `set_epoch` row, the `nccl` row and the messages it marks; out-of-memory, asynchronous error reporting and the other DDP rows were not reproduced, and the linked docs carry them from the documentation and from forum reports.
- **An install problem looks like a code problem.** A CPU-only build raises only when a tensor is first moved to `cuda` ✅[^lab]; check the build before the code (`versions-and-install.md`).

## Takeaways
- When a number is wrong and nothing raised, check shapes at the loss, `model.training`, and whether gradients were cleared, in that order.
- When memory grows, look for a Python variable that outlives the iteration and still holds a tensor with a `grad_fn`.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, NCCL 2.30.7, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti); the messages are in `out/g02_async_timing.txt`, `out/g04_amp.txt`, `out/g05_ddp_gloo.txt`, `out/g05_ddp_nccl.txt` and `out/g07_compile_no_gcc.txt`. [^gpulab]
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, onnx 1.23.2, Windows 11 x64); `README.md` lists the scripts, `out/p01_tensors.txt` to `out/p07_saving.txt` hold the messages quoted here. [^lab]
- [PyTorch documentation](https://docs.pytorch.org/docs/2.15/index.html) — PyTorch Foundation, 2026. Rank 1. Backs: the scope; each row's sources are in the doc it names.

## Related
- `pytorch/best-practices.md` — the practices that prevent these failures.
- `pytorch/learning-path.md` — where each subtopic sits.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — debugging a model that runs but does not learn.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — why runs differ, beyond PyTorch's flags.
- `performance/measurement/` — measuring before blaming.
