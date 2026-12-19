# Plan: PyTorch devices and speed (CUDA semantics, AMP, torch.compile, channels-last, profiler, reproducibility)

## Question

How does PyTorch (current stable release, 2.15 per the caller; every version is taken from the saved pages) run work on CUDA devices, and how do its speed and reproducibility tools behave: CUDA semantics (asynchronous execution, streams and synchronization, the caching memory allocator, out-of-memory), automatic mixed precision (`torch.amp.autocast`, `torch.amp.GradScaler`), `torch.compile`, the channels-last memory format, `torch.profiler`, and the reproducibility settings with their limits? Include three failures: CUDA out-of-memory, non-determinism, and PyTorch / CUDA build mismatches at install time.

## Sub-questions per profile

- **taxonomy**: the official names and relations of the parts: device and `torch.device`, current device, CUDA stream (default, current, side streams), event, synchronization; caching allocator terms (allocated vs reserved memory, `empty_cache`, `PYTORCH_CUDA_ALLOC_CONF` / allocator config options, memory snapshot); AMP terms (autocast, op eligibility lists / "autocast op reference", `GradScaler`, scale factor, `unscale_`, bfloat16 vs float16); `torch.compile` terms (TorchDynamo, graph break, guard, recompilation, backend `inductor`, modes such as `reduce-overhead` / `max-autotune`, `fullgraph`, `dynamic`); memory format terms (`torch.channels_last`, `contiguous_format`); profiler terms (`profile`, `schedule`, activities, `record_function`, trace export); reproducibility terms (seeds, `torch.use_deterministic_algorithms`, `torch.backends.cudnn.benchmark`, `cudnn.deterministic`, `CUBLAS_WORKSPACE_CONFIG`). Must find the reference/notes pages that define each term, so later workers search the right words.
- **ground-truth**: the normative facts, with modal verbs, defaults, conditions and version notes: what runs asynchronously and when a sync happens (including `CUDA_LAUNCH_BLOCKING`); stream semantics and the cross-stream rules (`record_stream`, `wait_stream`); what the allocator caches, what `memory_allocated` / `memory_reserved` report, the `PYTORCH_CUDA_ALLOC_CONF` options and their meaning; which ops autocast casts to which dtype on CUDA and CPU, which ops are not eligible, what `GradScaler` does each step (skip on inf/NaN, scale update) and the required order with gradient clipping / accumulation; `torch.compile` signature, defaults, modes, what triggers a graph break and a recompilation; what `torch.channels_last` changes and which ops keep it; `torch.profiler` API and schedule; what `use_deterministic_algorithms` guarantees, which ops raise, and what the randomness note says is never guaranteed (across releases, platforms, CPU vs GPU); the install page's supported Python versions and CUDA / ROCm / CPU build variants.
- **practitioner**: official tutorials, recipes and PyTorch blog posts that show real use with real inputs and outputs: the AMP examples (typical loop, gradient clipping, accumulation, multiple models/losses), the performance tuning guide, the channels-last tutorial, the `torch.compile` tutorial / troubleshooting, the profiler recipe (output tables, trace), the CUDA memory snapshot / "understanding GPU memory" material, and the install selector's commands. Must give worked examples for `## 4.` and the conditions under which each optimization helps.
- **pitfall**: what goes wrong and why, with the false beliefs stated: CUDA out-of-memory (fragmentation, reserved vs allocated, `empty_cache` misbeliefs, holding references to loss/history), timing GPU code without synchronization, `cudnn.benchmark` vs determinism, believing a seed alone makes runs reproducible, believing determinism holds across versions/hardware, autocast misuse (calling backward inside autocast, casting manually, float16 overflow without `GradScaler`, gradient clipping before `unscale_`), `torch.compile` recompilation storms and graph breaks, channels-last applied to an unsupported model, profiler overhead / profiling without warmup, and install-time mismatches (CPU-only wheel, CUDA build vs driver, `torch.cuda.is_available()` returning False). Sources: the notes pages and the PyTorch forum (discuss.pytorch.org), GitHub issues.

## Out of scope, and docs to link instead of repeating

- The theory of mixed precision, loss scaling, gradient accumulation and activation checkpointing: `knowledge/machine-learning/deep-learning/mixed-precision-and-memory-saving.md` (it already has a CPU worked example with autocast, GradScaler and `torch.compile`; this doc covers the PyTorch API rules and CUDA behaviour, not the theory).
- The theory of reproducibility, seeds per library and float summation order: `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md`.
- Distributed and multi-GPU training (DDP, FSDP, NCCL): `knowledge/machine-learning/deep-learning/distributed-training.md` and the separate PyTorch `distributed` run.
- Training-loop structure and debugging: `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md`; tensors, autograd, nn, data loading (including `pin_memory` beyond its CUDA-copy rule), saving and shipping: the other PyTorch runs.
- Quantization: `knowledge/machine-learning/ml-systems/model-compression-and-quantization.md`.
- Float formats (float16, bfloat16 ranges): `knowledge/floating-point/binary-formats.md`.
- General profiling and benchmarking method: `knowledge/performance/measurement/profiling-and-flame-graphs.md`, `knowledge/performance/measurement/benchmarking-methodology.md`; accelerator cost: `knowledge/performance/accelerator-data-and-cost.md`.
- Non-CUDA backends (MPS, XPU, ROCm internals) beyond what the install page and the reference pages state in passing.

## Settings

- `topic:` `pytorch` (folder `knowledge/pytorch/` exists).
- `MODE`: `full-verified`.
- `CAP`: 5 sources per profile.
- Probes: only CPU-only `python3` standard-library probes can run; claims about torch behaviour rest on the saved pages. Probes are expected to be few or none.
- Workers are told to back off on rate limits (wait, then one retry) and to list a page that still fails rather than loop on it (eight other sessions are fetching at the same time).

## Seeds per profile

- taxonomy: `https://docs.pytorch.org/docs/stable/notes/cuda.html`, `https://docs.pytorch.org/docs/stable/amp.html`, `https://docs.pytorch.org/docs/stable/torch.compiler.html`, `https://docs.pytorch.org/docs/stable/notes/randomness.html`, `https://docs.pytorch.org/docs/stable/profiler.html`
- ground-truth: `https://docs.pytorch.org/docs/stable/notes/cuda.html`, `https://docs.pytorch.org/docs/stable/amp.html`, `https://docs.pytorch.org/docs/stable/generated/torch.compile.html`, `https://docs.pytorch.org/docs/stable/notes/randomness.html`, `https://docs.pytorch.org/docs/stable/profiler.html`, `https://pytorch.org/get-started/locally/`
- practitioner: `https://docs.pytorch.org/docs/stable/notes/amp_examples.html`, `https://pytorch.org/get-started/locally/` (plus official tutorials, recipes and blog posts the worker finds: tuning guide, channels-last tutorial, profiler recipe, `torch.compile` tutorial)
- pitfall: `https://docs.pytorch.org/docs/stable/notes/cuda.html`, `https://docs.pytorch.org/docs/stable/notes/randomness.html`, `https://pytorch.org/get-started/locally/` (plus discuss.pytorch.org threads and GitHub issues the worker finds)

## Token estimate

- 4 workers at cap 5: about 165k each (135k measured at cap 4, scaled), about 660k.
- Judge: at most 80 claims x about 2,600 tokens, about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, checks): about 150k.
- Total: about 1.0M expected, about 1.45M worst case.
