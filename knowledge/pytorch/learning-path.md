---
schema: knowledge-doc/v1
type: reference
topic: pytorch
status: verified
applies-to: ["PyTorch 2.15.0", "lab: PyTorch 2.15.0+cpu, Python 3.12.7, Windows 11 x64 (CPU only)", "GPU lab of 2026-12-19: PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, learning-path, map, documentation, coverage]
ranked-sources: true
---

# PyTorch learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for PyTorch 2.15 in seven stages, each with a self-check, then a map from the areas of the official documentation to the docs here, and a list of what this knowledge base does not cover yet. The first four stages need no GPU (graphics processing unit): the lab behind these docs ran them on a CPU-only build ✅[^lab].
**Use this when:** you start learning PyTorch, look for the doc that covers an area, or check what is missing here.
**Not this doc:** the practices in one list → `pytorch/best-practices.md`; a failure in front of you → `pytorch/troubleshooting.md`; which wheel to install → `pytorch/versions-and-install.md`.

## Scope
The docs under `knowledge/pytorch/` as of 2026-12-16, written for PyTorch 2.15.0. The map names areas of the documentation at docs.pytorch.org by the pages these docs cite; it is not a count of every page of that site. Paths in the tables are relative to `knowledge/pytorch/`. Theory (what a gradient is, why an optimizer converges) is in `machine-learning/` and is linked, not repeated.

## Catalog
### Reading order

| Stage | Goal | Read here | Theory to read beside it | Self-check |
|---|---|---|---|---|
| 0. Install | A working build, and knowing which one | `versions-and-install.md` | — | Say what `torch.version.cuda` prints on a CPU-only build (in the lab: `None` ✅[^lab]) |
| 1. Tensors | Storage, views, dtypes, broadcasting | `tensors/storage-views-and-strides.md`, `tensors/dtypes-devices-and-type-promotion.md`, `tensors/broadcasting-and-in-place-operations.md` | `floating-point/binary-formats.md` | Predict the shape of a `(4, 1)` tensor minus a `(4,)` tensor (in the lab: `(4, 4)` ✅[^lab]) |
| 2. Autograd | The recorded graph, `backward()`, the modes that stop recording | `autograd/dynamic-graph-and-backward.md`, `autograd/gradient-modes.md` | `machine-learning/deep-learning/neural-networks-and-backpropagation.md` | Explain why calling `backward()` twice doubles `.grad` |
| 3. Modules and training | `nn.Module` state, optimizers, the order of calls in a loop | `nn-and-training/modules-parameters-and-buffers.md`, `nn-and-training/optimizers-and-schedulers.md`, `nn-and-training/write-a-training-loop.md` | `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md`, `machine-learning/deep-learning/normalization-and-dropout.md` | Say what `eval()` changes and what `no_grad()` changes, and why validation needs both |
| 4. Data loading | Datasets, samplers, collation, workers | `data-loading/datasets-samplers-and-collation.md`, `data-loading/workers-and-pinned-memory.md`; look up `data-loading/dataloader-options.md` | `machine-learning/data-and-features/` | Say why an `IterableDataset` with two workers yields each sample twice |
| 5. Devices and speed | CUDA execution and memory, mixed precision, `torch.compile`, reproducibility | `devices-and-speed/cuda-semantics-and-memory.md`, `devices-and-speed/use-automatic-mixed-precision.md`, `devices-and-speed/torch-compile.md`; look up `devices-and-speed/reproducibility-and-profiling-settings.md` | `machine-learning/deep-learning/mixed-precision-and-memory-saving.md`, `performance/measurement/benchmarking-methodology.md` | Explain why timing a GPU call without a synchronization measures the wrong thing (in the GPU lab: 0.0021 s without it, 1.7444 s with it, for the same work ✅[^gpulab]) |
| 6. Saving and shipping | Checkpoints, the `weights_only` loader, export paths | `saving-and-shipping/serialization-and-weights-only.md`, `saving-and-shipping/export-paths-compared.md`, `saving-and-shipping/export-a-model.md` | `machine-learning/ml-systems/` | Say what `torch.load` refuses by default, and name the export path for a phone |
| 7. Several GPUs | One process per GPU, gradient averaging, launch | `distributed/distributed-data-parallel.md`, `distributed/write-a-ddp-training-script.md`; look up `distributed/process-groups-backends-and-launch.md` | `machine-learning/deep-learning/distributed-training.md` | Say what breaks when `set_epoch()` is never called (in the GPU lab: each of the two processes drew the same 4 samples in the same order in all 3 epochs ✅[^gpulab]) |
| Any stage | Write your own differentiable operation | `autograd/write-a-custom-autograd-function.md` | — | Run `gradcheck` on it in double precision |

Each subtopic also has a deep dive (`<subtopic>/<subtopic>-deep-dive.md`): the long, judged text the typed docs were made from. Read it when a typed doc does not go deep enough.

### Map of the official documentation

| Area of docs.pytorch.org | Covered here by |
|---|---|
| `torch.Tensor`, tensor views, tensor attributes (dtype, device), broadcasting semantics | `tensors/` (all three docs) |
| Autograd mechanics, `torch.autograd`, extending PyTorch (custom `Function`) | `autograd/` |
| `torch.nn`, modules note, `torch.nn.init`, `torch.optim` | `nn-and-training/` |
| `torch.utils.data` | `data-loading/` |
| CUDA semantics, `torch.cuda`, `torch.amp` and the mixed-precision examples, `torch.compile` and `torch.compiler`, reproducibility note, `torch.profiler`, channels-last tutorial | `devices-and-speed/` |
| `torch.distributed`, `DistributedDataParallel`, the DDP tutorials, `torchrun` | `distributed/` |
| Serialization semantics, `torch.save` and `torch.load`, `torch.export`, `torch.onnx`, TorchScript status | `saving-and-shipping/` |
| Frequently asked questions (memory growth, out of memory, workers) | `troubleshooting.md` and the docs it names |
| Release notes, install selector | `versions-and-install.md` |

### Not covered here yet

| Area | Where to read meanwhile |
|---|---|
| `torch.func` (function transforms), forward-mode automatic differentiation, higher-order gradients in depth | The official `torch.func` and autograd pages |
| Fully sharded data parallel (FSDP), tensor parallelism, parameter servers | The official `torch.distributed` pages |
| Sparse tensors, quantization, complex numbers in depth, named and nested tensors | The official pages of each |
| `torch.fx`, the internals of the compiler stack (TorchDynamo, TorchInductor, AOTInductor) | The `torch.compiler` pages |
| ExecuTorch end to end (only its place among export paths is covered) | The ExecuTorch documentation |
| torchvision, torchaudio, the model hubs, TensorBoard logging | Each project's documentation |
| Apple Metal (MPS), AMD ROCm and Intel XPU devices beyond their install requirements | The official notes for each backend |
| The C++ front end (LibTorch) | The official C++ documentation |
| Behaviour that needs several GPUs, several machines or Tensor Cores, and every speed figure: the docs carry it from the documentation, not from a run (one GPU and two processes sharing it ran in the GPU lab of 2026-12-19) | `research/pytorch/lab-2026-12-16/README.md` and `research/pytorch/gpu-lab-2026-12-19/README.md`, sections on limits |

## Lookup notes
- **Stages 5 and 7 were written without a GPU, then checked on one.** Their claims rest on the official documentation, tutorials and source; the CPU lab confirmed what a CPU build can show ✅[^lab]. The GPU lab of 2026-12-19 then ran, once each on one NVIDIA GeForce GTX 1650 Ti (4 GiB, no Tensor Cores), asynchronous timing, allocated against reserved memory, `autocast` with `GradScaler`, and a DDP (DistributedDataParallel) job of two processes sharing the GPU ✅[^gpulab]. Not covered there: several GPUs or machines, a successful `torch.compile` with the default backend (it ran and failed: the lab machine had no C compiler) and any speed comparison. Treat a number or a message on those as documented, not measured here.
- **Reference docs are for lookup.** `dataloader-options.md`, `optimizers-and-schedulers.md`, `reproducibility-and-profiling-settings.md`, `process-groups-backends-and-launch.md` and `export-paths-compared.md` are tables; read the concept doc beside each first.
- **Coming from TensorFlow:** the matching topic is `tensorflow/` (written separately; it may not exist yet in your copy).

## Takeaways
- Stages 1 to 3 carry most of the failures listed in `troubleshooting.md`; do their self-checks before moving on.
- Read a subtopic's concept doc first, its how-to second, and keep its reference doc for lookup.

## Verification status
- Verified: 7 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti); `README.md` lists scripts, outputs and limits; the figures above are from `out/g02_async_timing.txt` and `out/g05_ddp_gloo.txt`. [^gpulab]
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, Windows 11 x64); `README.md` lists scripts, outputs and limits. [^lab]
- [PyTorch documentation](https://docs.pytorch.org/docs/2.15/index.html) — PyTorch Foundation, 2026. Rank 1. Backs: the areas named in the map.

## Related
- `pytorch/best-practices.md` — numbered practices with evidence.
- `pytorch/troubleshooting.md` — failures by symptom.
- `pytorch/versions-and-install.md` — the release line and wheels.
- `machine-learning/learning-path.md` — the theory path that runs beside this one.
- `python/` — the language.
