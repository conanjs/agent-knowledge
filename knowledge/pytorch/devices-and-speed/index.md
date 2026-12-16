---
schema: topic-index/v1
kind: subtopic
topic: pytorch/devices-and-speed
last-updated: 2026-12-16
---

# PyTorch devices and speed

How PyTorch 2.15 runs on a CUDA device and what each speed tool costs: asynchronous GPU execution and when a synchronization happens, CUDA streams, the caching allocator (allocated versus reserved memory), out-of-memory errors and timing GPU code; automatic mixed precision with `torch.autocast` and `torch.amp.GradScaler`, including gradient clipping and accumulation; `torch.compile` with its guards, recompilation, graph breaks, modes and backends; and the reproducibility settings, the channels-last memory format and `torch.profiler` options. The lab behind these docs ran on a CPU-only Windows build, so every statement about GPU behaviour rests on the documentation. Not covered: install commands and the list of CUDA builds (see `pytorch/versions-and-install.md`; the saved install selector is stale), multi-GPU and distributed training, the MPS and XPU backends, the CUDA graphs API beyond the compile modes, pinned memory in a `DataLoader` (see `pytorch/data-loading/`), and the theory of mixed precision and of reproducibility (see `machine-learning/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [cuda-semantics-and-memory.md](cuda-semantics-and-memory.md) | concept | Devices, asynchronous execution and synchronization points, streams, the caching allocator, `PYTORCH_ALLOC_CONF`, out-of-memory causes and fixes, timing GPU code; `is_available()` returning `False`; the minimum Python version of the 2.15 wheels, settled by the release notes | verified |
| [use-automatic-mixed-precision.md](use-automatic-mixed-precision.md) | how-to | `autocast` and `GradScaler` in a training step, with gradient clipping, accumulation, several optimizers and `torch.compile`; checks and a troubleshooting table | verified |
| [torch-compile.md](torch-compile.md) | concept | Capture, guards, recompilation, graph breaks, modes and backends; compile cost; a lab run with a graph-break count and a missing C++ compiler; one open conflict on the recompile limit's setting name | verified |
| [reproducibility-and-profiling-settings.md](reproducibility-and-profiling-settings.md) | reference | Seeding calls, `torch.use_deterministic_algorithms` and the operations it affects, cuDNN flags, attention backends, stated limits of reproducibility; memory formats and channels-last calls; `torch.profiler` parameters and schedule | verified |
| [devices-and-speed-deep-dive.md](devices-and-speed-deep-dive.md) | deep-dive | CUDA semantics, memory, mixed precision, `torch.compile`, channels-last, the profiler and reproducibility end to end, with misconceptions and two open conflicts (the typed docs settle the Python-version one from the 2.15.0 release notes); synthesized into the four docs above | verified |

## References
- [CUDA semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/cuda.html) — PyTorch Foundation, 2026. Backs: subtopic scope.
- [Performance Tuning Guide](https://docs.pytorch.org/tutorials/recipes/recipes/tuning_guide.html) — PyTorch Foundation, 2026. Backs: the speed tools the subtopic covers.

## Related
- `pytorch/nn-and-training/` — the training loop these tools plug into.
- `pytorch/data-loading/` — worker seeding, pinned memory and non-blocking copies.
- `pytorch/autograd/` — the gradients that AMP scales and `torch.compile` captures.
- `pytorch/versions-and-install.md` — the 2.15 wheels, CUDA builds and their Python and driver requirements.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — the theory of mixed precision.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeding and determinism in general.
- `performance/measurement/` — benchmarking and profiling method.
