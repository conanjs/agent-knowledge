---
schema: knowledge-doc/v1
type: reference
topic: pytorch/devices-and-speed
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0+cu132)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, reproducibility, manual_seed, use_deterministic_algorithms, cudnn, benchmark, determinism, channels-last, memory-format, torch-profiler, profiler-schedule]
derived-from: [pytorch/devices-and-speed/devices-and-speed-deep-dive.md]
ranked-sources: true
---

# PyTorch reproducibility, channels-last and profiler settings

## Summary
**TL;DR:** A repeatable run needs every random number generator seeded and nondeterministic algorithms switched off with `torch.use_deterministic_algorithms(True)`; even then, completely reproducible results are not guaranteed across PyTorch releases, individual commits or platforms, nor between CPU and GPU ✅[^rand]. `torch.channels_last` changes only how a 4-dimensional tensor is laid out in memory, not its shape ✅[^chlast]. `torch.profiler.profile` records every event of its context unless a schedule tells it which steps to skip, warm up on and record ✅[^prof].
**Use this when:** you need the exact seeding call, the meaning of a determinism flag, which operations raise under `torch.use_deterministic_algorithms(True)`, a memory-format name, or a `torch.profiler` parameter or schedule argument.
**Not this doc:** why floating-point sums depend on order and how to seed across libraries in general → `machine-learning/ml-systems/reproducibility-and-determinism.md`; the worker-seeding recipe for `DataLoader` → `pytorch/data-loading/workers-and-pinned-memory.md`; how to profile and read a profile in general → `performance/measurement/profiling-and-flame-graphs.md`; GPU timing → `pytorch/devices-and-speed/cuda-semantics-and-memory.md`.

**Evidence note:** the lab behind this subtopic ran on a CPU-only build with no CUDA device. Every row about CUDA, cuDNN (the library that CUDA convolution operations use) or GPU speed rests on the PyTorch 2.15 documentation and tutorials; lab observations are marked as such and appear only in Lookup notes.

## Scope
Three groups of settings in PyTorch 2.15, as documented on the 2.15 reference pages and the tutorials labelled 2.15.0+cu132:

- **Reproducibility:** the seeding calls, `torch.use_deterministic_algorithms`, the cuDNN flags, the attention backends, and the limits the documentation states.
- **Channels-last:** the `torch.memory_format` values and the calls that convert, check and preserve a format. Analogy: the same photograph stored colour plane by colour plane (contiguous), or pixel by pixel with its red, green and blue values together (channels last). The tutorial's own words for the second: channels become the densest dimension, "storing images pixel-per-pixel" ✅[^chlast].
- **Profiler:** the parameters of `torch.profiler.profile` and `torch.profiler.schedule` and the helpers used with them. Analogy: a stopwatch that also writes down which operation each interval belonged to.

Abbreviations: RNG = random number generator; CUDA = NVIDIA's GPU (graphics processing unit) computing platform; SDPA = scaled dot product attention; NHWC = batch (N), height, width, channel order; MPS = Metal Performance Shaders, the Apple GPU backend; XPU = another accelerator device type the profiler page lists beside CUDA; FLOPs = floating-point operations. Tensor Cores are NVIDIA GPU hardware for matrix multiplication, Volta is an NVIDIA GPU generation, and Kineto is the tracing library the profiler uses.

Not covered: the profiler's memory and TensorBoard views, `export_chrome_trace` options, CUDA RNN and LSTM workarounds, and which environment variable values deterministic CUDA linear algebra needs (no saved page states them).

## Catalog

### Seeding calls
| Call | Seeds | Stated condition |
|---|---|---|
| `torch.manual_seed(0)` | The PyTorch RNG for all devices, both CPU and CUDA ✅[^rand] | The page promises the same series of random numbers on each run as long as the seed is set to a constant at the beginning of the application, all other sources of nondeterminism have been eliminated and the environment is the same ✅[^rand] |
| `random.seed(0)` | Python's `random` module ✅[^rand] | The page: for custom operators you might need to set the Python seed as well ✅[^rand] |
| `np.random.seed(0)` | The global NumPy RNG ✅[^rand] | Needed if you or a library you use rely on NumPy ✅[^rand] |
| A NumPy `Generator` object's own seed | That generator, which is not the global RNG ✅[^rand] | Such objects need to be seeded consistently as well ✅[^rand] |
| Any other library's seeding call | That library's RNG ✅[^rand] | Refer to that library's documentation ✅[^rand] |
| `DataLoader(..., worker_init_fn=seed_worker, generator=g)` | The worker processes: `DataLoader` reseeds workers, and the page says to use `worker_init_fn` and `generator` to preserve reproducibility ✅[^rand] | The recipe is in `pytorch/data-loading/workers-and-pinned-memory.md` (Mental model) |

### Determinism settings
| Setting | Effect | Cost or condition |
|---|---|---|
| `torch.use_deterministic_algorithms(mode, *, warn_only=False)` | With `mode=True`, operations use deterministic algorithms when available, and throw a `RuntimeError` when called if only nondeterministic algorithms are available ✅[^det] | Deterministic operations tend to have worse performance than nondeterministic ones ✅[^det] |
| `warn_only=True` (keyword of the call above; default `False`) | Operations without a deterministic implementation throw a warning instead of an error ✅[^det] | The fused attention backends then keep their nondeterministic code paths (Attention backends table) ✅[^rand] |
| `torch.set_deterministic_debug_mode()` | An alternative interface for the same feature ✅[^det] | — |
| `torch.backends.cudnn.benchmark = False` | cuDNN selects a convolution algorithm deterministically ✅[^rand] | Possibly reduced performance; the selected algorithm itself may still be nondeterministic ✅[^rand] |
| `torch.backends.cudnn.benchmark = True` | For a new set of convolution size parameters, cuDNN can run multiple algorithms, benchmark them and use the fastest for the rest of the process ✅[^rand] | The benchmark may select different algorithms on subsequent runs, even on the same machine ✅[^rand]. For convolutional networks only; with highly variable input sizes the tuning guide prefers the autotuner disabled ✅[^tuning] |
| `torch.backends.cudnn.deterministic = True` | Makes the chosen CUDA convolution algorithm deterministic ✅[^rand] | Controls only this behaviour, unlike `torch.use_deterministic_algorithms()`, which makes other operations deterministic too ✅[^rand] |
| `torch.utils.deterministic.fill_uninitialized_memory` (default `True`) | With `torch.use_deterministic_algorithms(True)` set, uninitialized memory, as returned by `torch.empty()` or `torch.Tensor.resize_()`, is filled with a known value ✅[^rand] | Detrimental to performance; can be turned off if the program does not use uninitialized memory as the input to an operation ✅[^rand] |
| Inductor deterministic mode (`torch.compile`'s default backend) | Turned on automatically with `torch.use_deterministic_algorithms(True)`: Inductor avoids on-device benchmarking that affects numerics, for example it does not pad matrix-multiplication input shapes and does not autotune its kernel templates ✅[^det] | In that mode Inductor picks the eager kernel instead of an autotuned template ✅[^det] |
| `torch.nn.attention.sdpa_kernel(...)` (context manager) | Restricts which backends scaled dot product attention may use ✅[^rand] | The page's example first calls `torch.use_deterministic_algorithms(True)` and labels `sdpa_kernel(SDPBackend.MATH)` "always deterministic" ✅[^rand] |

### Operations under `torch.use_deterministic_algorithms(True)` (a selection)
The page holds the full lists ✅[^det].

| Operation | Condition on the page | With `mode=True` |
|---|---|---|
| `torch.nn.Conv1d`, `Conv2d`, `Conv3d` and the three `ConvTranspose` modules | Called on a CUDA tensor | Act deterministically ✅[^det] |
| `torch.bmm()` | Called on sparse-dense CUDA tensors | Acts deterministically ✅[^det] |
| `torch.Tensor.index_put()` | `accumulate=False` | Acts deterministically ✅[^det] |
| `torch.Tensor.index_put()` | `accumulate=True`, called on a CPU tensor | Acts deterministically ✅[^det] |
| `torch.Tensor.scatter_add_()`, `torch.index_add()` | Called on a CUDA tensor | Act deterministically ✅[^det] |
| `torch.cumsum()` | Called on a CUDA tensor, floating-point or complex dtype | Acts deterministically ✅[^det] |
| `torch.nn.AvgPool3d`, `AdaptiveAvgPool2d`, `AdaptiveAvgPool3d`, `AdaptiveMaxPool2d` | Attempting to differentiate a CUDA tensor | `RuntimeError` ✅[^det] |
| `torch.nn.MaxUnpool1d`, `MaxUnpool2d`, `MaxUnpool3d` | No condition stated | `RuntimeError` ✅[^det] |
| `torch.nn.functional.interpolate()` | Attempting to differentiate a CUDA tensor in mode `linear`, `bilinear`, `bicubic` or `trilinear` | `RuntimeError` ✅[^det] |
| `torch.nn.NLLLoss` | Called on a CUDA tensor | `RuntimeError` ✅[^det] |
| `torch.nn.CTCLoss` | Attempting to differentiate a CUDA tensor | `RuntimeError` ✅[^det] |
| `torch.histc()` | Called on a CUDA tensor | `RuntimeError` ✅[^det] |
| `torch.bincount()` | Called on a CUDA tensor and a weights tensor is given | `RuntimeError` ✅[^det] |
| `torch.median()` with indices output | Called on a CUDA tensor | `RuntimeError` ✅[^det] |
| `torch.Tensor.put_()` | `accumulate=False` | `RuntimeError` ✅[^det] |
| `torch.kthvalue()` | Called on an MPS tensor | `RuntimeError` ✅[^det] |
| `torch.Tensor.index_add_()` | The nondeterministic CUDA implementation | `RuntimeError: index_add_cuda_ does not have a deterministic implementation, but you set 'torch.use_deterministic_algorithms(True)'. ...` ✅[^rand] |

### Attention backends (`torch.nn.functional.scaled_dot_product_attention`)
| Backend | Forward | Backward | With `torch.use_deterministic_algorithms(True, warn_only=False)` |
|---|---|---|---|
| `SDPBackend.MATH` | Deterministic | Deterministic | Deterministic; uses standard PyTorch operators ✅[^rand] |
| `SDPBackend.FLASH_ATTENTION` | Deterministic | Non-deterministic | A deterministic backward implementation is enabled ✅[^rand] |
| `SDPBackend.EFFICIENT_ATTENTION` | Deterministic | Non-deterministic | Forces `num_splits_key = 1`, making the backward pass deterministic ✅[^rand] |
| `SDPBackend.CUDNN_ATTENTION` | Deterministic | Non-deterministic | The backend is disabled ✅[^rand] |

### Stated limits of reproducibility
| Limit | Source |
|---|---|
| Completely reproducible results are not guaranteed across PyTorch releases, individual commits or different platforms | ✅[^rand] |
| Results may not be reproducible between CPU and GPU executions, even when using identical seeds | ✅[^rand] |
| The steps the page gives only limit the number of sources of nondeterministic behaviour, for a specific platform, device and PyTorch release | ✅[^rand] |
| `torch.use_deterministic_algorithms` alone is not always enough to make an application reproducible | ✅[^det] |
| The flag does not detect or prevent nondeterminism caused by an in-place operation on a tensor with an internal memory overlap, or by giving such a tensor as the `out` argument | ✅[^det] |
| Bitwise matching numerics across different attention backends are not guaranteed, even for the same inputs and dtype, because each backend accumulates floating-point values in a different order | ✅[^rand] |
| In some versions of CUDA, RNNs and LSTM networks may have non-deterministic behaviour | ✅[^rand] |

### Memory formats (`torch.memory_format`)
| Value | Meaning |
|---|---|
| `torch.contiguous_format` | Dense non-overlapping memory; strides in decreasing order ✅[^tensor-attr] |
| `torch.channels_last` | Dense non-overlapping memory; `strides[0] > strides[2] > strides[3] > strides[1] == 1`, also called NHWC order ✅[^tensor-attr] |
| `torch.channels_last_3d` | Dense non-overlapping memory; `strides[0] > strides[2] > strides[3] > strides[4] > strides[1] == 1`, also called NDHWC order ✅[^tensor-attr] |
| `torch.preserve_format` | Used in functions like `clone` to preserve the memory format of the input tensor ✅[^tensor-attr] |

### Channels-last calls
The stride values are those the tutorial prints for a tensor of shape `(10, 3, 32, 32)` ✅[^chlast].

| Call | Result |
|---|---|
| `x = torch.empty(10, 3, 32, 32)`; `x.stride()` | `(3072, 1024, 32, 1)` ✅[^chlast] |
| `x = x.to(memory_format=torch.channels_last)` | Shape still `(10, 3, 32, 32)`; strides `(3072, 1, 96, 3)` ✅[^chlast] |
| `x = x.to(memory_format=torch.contiguous_format)` | Strides back to `(3072, 1024, 32, 1)` ✅[^chlast] |
| `x.contiguous(memory_format=torch.channels_last)` | An alternative conversion; the tutorial suggests sticking with `to` ✅[^chlast] |
| `x.is_contiguous(memory_format=torch.channels_last)` | The format check; `True` after conversion ✅[^chlast] |
| `torch.empty(N, C, H, W, memory_format=torch.channels_last)` | Creates the tensor as channels last ✅[^chlast] |
| `x.clone()`, `x.cuda()`, `torch.empty_like(x)`, `x + y` | Preserve the memory format ✅[^chlast] |
| `model = model.to(memory_format=torch.channels_last)` | Converts a model; needs to be done once, after model initialization or load ✅[^chlast] |
| `input = input.to(memory_format=torch.channels_last)` | Needs to be done for every input ✅[^chlast] |

### Channels-last: documented support and gains
| Item | Documented value |
|---|---|
| Tensor rank | Implemented for 4-dimensional NCHW tensors only ✅[^chlast] |
| cuDNN modules | Convolution and batch-norm modules using cuDNN backends support channels last, only for cuDNN 7.6 or newer ✅[^chlast] |
| Convolution output | Contiguous if all inputs are in contiguous memory format; otherwise channels last ✅[^chlast] |
| torchvision models listed for GPU | 8% to 35% performance gains on Volta devices ✅[^chlast] |
| torchvision models listed for CPU | 26% to 76% performance gains on Intel Xeon Ice Lake or newer CPUs ✅[^chlast] |
| The tutorial's ResNet-50 run (batch 200, NVIDIA apex AMP, opt level O2, cuDNN 7603) | Iteration 80: 0.260 s at 770.324 images per second in contiguous format, 0.198 s at 1011.827 with `--channels-last true`; the page calls it a 22% gain ✅[^chlast] |
| Status in the tuning guide | Support is experimental, expected to work for standard computer-vision models such as ResNet-50 and SSD; meant to be used together with AMP (automatic mixed precision) on Tensor Cores ✅[^tuning] |

### `torch.profiler.profile` parameters
All parameters are keyword-only ✅[^prof].

| Parameter | Default | Meaning |
|---|---|---|
| `activities` | `None`: `ProfilerActivity.CPU` and, when available, `ProfilerActivity.CUDA` or `ProfilerActivity.XPU` | The activity groups to profile; the same group must not appear more than once ✅[^prof] |
| `schedule` | `None`: all events are recorded continuously for the duration of the context manager | A callable that takes the step number and returns the `ProfilerAction` to perform at that step ✅[^prof] |
| `on_trace_ready` | `None` | A callable invoked at the end of each profiling cycle, with the profile instance as its only argument; typically exports the trace or prints a summary ✅[^prof] |
| `record_shapes` | `False` | Save information about operators' input shapes ✅[^prof] |
| `profile_memory` | `False` | Track tensor memory allocation and deallocation ✅[^prof] |
| `with_stack` | `False` | Record source information (file and line number) for the operations ✅[^prof] |
| `with_flops` | `False` | Use a formula to estimate the FLOPs of specific operators (matrix multiplication and 2D convolution) ✅[^prof] |
| `with_modules` | `False` | Deprecated: it only collects data for TorchScript models and does nothing in eager mode; use `with_stack=True` ✅[^prof] |
| `acc_events` | `False` | Accumulate events across multiple profiling cycles ✅[^prof] |
| `post_processing_timeout_s` | `None` | Optional timeout in seconds for post-processing; event parsing then stops and returns partial results ✅[^prof] |

### `torch.profiler.schedule` parameters
All parameters are keyword-only; `wait`, `warmup` and `active` have no default ✅[^prof].

| Parameter | Default | Meaning |
|---|---|---|
| `skip_first` | `0` | The profiler skips this many steps first ✅[^prof] |
| `wait` | required | Steps of each cycle in which the profiler is not active ✅[^prof][^prof-recipe] |
| `warmup` | required | Steps in which the profiler traces but the results are discarded ✅[^prof-recipe] |
| `active` | required | Steps in which the profiler traces and records data ✅[^prof-recipe] |
| `repeat` | `0` | The number of cycles; zero means the cycles continue until the profiling is finished ✅[^prof] |
| `skip_first_wait` | `0` | Non-zero skips the `wait` stage of the first cycle only ✅[^prof] |

### Profiler helpers
| Helper | Use |
|---|---|
| `prof.step()` | Signals the profiler that the next profiling step has started ✅[^prof] |
| `record_function("label")` (context manager) | Labels an arbitrary code range with a user-provided name ✅[^prof-recipe] |
| `prof.key_averages().table(sort_by="cpu_time_total", row_limit=10)` | Prints the statistics table; `sort_by="self_cpu_time_total"` sorts by self time, and the reference's examples use `sort_by="self_cuda_time_total"` ✅[^prof-recipe][^prof] |
| `torch.profiler.tensorboard_trace_handler(dir_name)` | An `on_trace_ready` handler that writes tracing files to `dir_name`, which can be given directly to TensorBoard as its log directory ✅[^prof] |
| `prof.export_chrome_trace(path)` | Exports the collected trace in Chrome JSON format ✅[^prof] |
| `prof.export_stacks(path, metric='self_cpu_time_total')` | Saves stack traces to a file; `metric` is `"self_cpu_time_total"` or `"self_cuda_time_total"` ✅[^prof] |

## Lookup notes
- **A seed alone does not make a run repeatable.** The page promises the same series of numbers from `torch.manual_seed` on the condition that all other sources of nondeterminism have been eliminated ✅[^rand]. In the lab run, seeding twice with 0 and drawing `torch.rand(2)` each time printed `same seed same numbers: True` ✅[^lab]; that shows the generator repeating, nothing more.
- **`cudnn.benchmark = False` is not `cudnn.deterministic = True`.** Disabling benchmarking makes CUDA select the same algorithm on each run, but that algorithm itself may be nondeterministic unless `torch.use_deterministic_algorithms(True)` or `torch.backends.cudnn.deterministic = True` is set ✅[^rand].
- **`warn_only=True` does not enforce determinism for attention.** With it, the fused backends (Flash, Efficient and cuDNN) emit a one-time warning but still use their default non-deterministic code paths; to enforce, pass `warn_only=False` ✅[^rand].
- **Read the condition column, not only the operation name.** Most rows of the operations table are conditioned on a CUDA or MPS tensor ✅[^det]. In the lab run on a CPU-only build with `torch.use_deterministic_algorithms(True)`, the script's four probes printed `index_put_ accumulate=False on CPU: ok`, `trilinear backward on CPU: ok`, `kthvalue on CPU: ok` and `bincount with weights on CPU: ok` ✅[^lab]: none raised. The lab shows nothing about the same calls on a GPU.
- **Determinism has a price.** Deterministic operations are often slower than nondeterministic ones, so single-run performance may decrease; the page adds that determinism may save time in development by helping experimentation, debugging and regression testing ✅[^rand].
- **Summation order.** The reproducibility page ties differing results between attention backends to floating-point addition not being associative ✅[^rand]. In the lab run, summing 100,000 random float32 values forwards and reversed printed `sum vs reversed sum equal: True | difference: 0.0`, and with 1 thread and 4 threads `1 thread vs 4 threads sum equal: True` ✅[^lab]. One run on one machine; it does not show that order never matters. The theory is in `machine-learning/ml-systems/reproducibility-and-determinism.md`.
- **Channels-last keeps the shape and changes the strides.** The tutorial's `(10, 3, 32, 32)` tensor goes from strides `(3072, 1024, 32, 1)` to `(3072, 1, 96, 3)` ✅[^chlast]. In the lab run, a `(2, 3, 4, 5)` tensor printed `shape unchanged: (2, 3, 4, 5) | strides (60, 20, 5, 1) -> (60, 1, 15, 3) | is_contiguous() False | is_contiguous(channels_last) True` ✅[^lab]. So after conversion a plain `is_contiguous()` returned `False` in that run; pass `memory_format=torch.channels_last` to the check.
- **A convolution on CPU kept the format in the lab.** With a `Conv2d(3, 8, 3)` converted to channels last and that input, the run printed `conv output keeps channels_last: True` ✅[^lab]. The documentation's statement is about cuDNN convolutions and their inputs ✅[^chlast].
- **Unsupported operators cost time, not correctness.** When the input reaches an operator without channels-last support, a permutation should automatically apply in the kernel to restore a contiguous input, which introduces overhead and stops the format from propagating, while still guaranteeing correct output ✅[^chlast].
- **Ambiguous sizes.** For a 4-dimensional tensor with `C == 1`, or with `H == 1` and `W == 1`, only `to` generates a proper stride for channels last, because `contiguous` becomes a no-op; when `C`, `H` and `W` are all 1 the current implementation cannot mark the tensor as channels last ✅[^chlast].
- **The 22% figure used NVIDIA apex AMP**, not `torch.amp`: the tutorial's scripts use the AMP supplied by NVIDIA apex ✅[^chlast]. The most significant GPU gains are observed on NVIDIA hardware with Tensor Cores running in reduced precision (`torch.float16`) ✅[^chlast].
- **Counting schedule steps.** `schedule(skip_first=10, wait=5, warmup=1, active=3, repeat=2)` skips the first 15 steps (10 plus the 5 of `wait`), warms up for 1, records 3, skips 5, warms up for 1, records 3, then stops because `repeat=2` ✅[^prof-recipe]. With `skip_first=10` and `wait=20` the first cycle waits 30 steps before warmup when `skip_first_wait` is zero, and only 10 when it is non-zero ✅[^prof].
- **Why warm up.** The warmup phase discards the samples taken at the beginning of the trace, since they are usually skewed by an extra overhead ✅[^prof-recipe].
- **The schedule needs `prof.step()`.** The step signal is what tells the profiler that the next iteration has started ✅[^prof]; `on_trace_ready` is called at the end of each cycle ✅[^prof-recipe].
- **Self time versus total time.** Self CPU time excludes time spent in child operator calls; total CPU time includes it ✅[^prof-recipe]. In the recipe's ResNet table, the `model_inference` label shows 5.509 ms self and 57.503 ms total CPU time, and `aten::mkldnn_convolution` shows 30.838 ms self and 31.114 ms total over 20 calls ✅[^prof-recipe].
- **Shape and stack tracing add overhead.** With `record_shapes=True` the profiler temporarily holds references to the tensors, which may prevent certain optimizations that depend on the reference count and introduce extra tensor copies ✅[^prof].
- **A CPU-only profile works without a GPU.** In the lab run, a `profile(activities=[ProfilerActivity.CPU], record_shapes=True)` block around a `record_function("my_forward")` label and a small `Sequential` model printed `events include my_forward: True | aten::linear: True | aten::addmm: True` ✅[^lab].
- **`export_chrome_trace` with a schedule.** If Kineto is enabled, only the last cycle in the schedule is exported ✅[^prof].

## Takeaways
- Seed PyTorch, Python's `random`, NumPy and every NumPy `Generator`, and pass a seeded `generator` plus `worker_init_fn` to each `DataLoader`. [rule-candidate]
- For a run that must repeat, call `torch.use_deterministic_algorithms(True)` with `warn_only=False`, and expect it to be slower. [rule-candidate]
- Do not compare results across PyTorch releases, platforms, or CPU and GPU and expect bitwise equality.
- Keep `torch.backends.cudnn.benchmark = True` for speed only when reproducibility across runs is not needed.
- Convert the model once and every input to `torch.channels_last`, and check with `is_contiguous(memory_format=torch.channels_last)`.
- Give long profiling runs a schedule with a warmup step, and call `prof.step()` once per iteration. [rule-candidate]

## Verification status
- Verified: 134 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p05_speed.txt` holds this run. [^lab]
- [Reproducibility — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/randomness.html) — PyTorch Foundation, 2026. Rank 1. Backs: seeding calls, cuDNN benchmarking and determinism, attention backends, uninitialized memory, `DataLoader` pointer, the stated limits. [^rand]
- [torch.use_deterministic_algorithms — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/generated/torch.use_deterministic_algorithms.html) — PyTorch Foundation, 2026. Rank 1. Backs: the flag's semantics, the operation lists, Inductor's deterministic mode, the memory-overlap note. [^det]
- [torch.profiler — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/profiler.html) — PyTorch Foundation, 2026. Rank 1. Backs: `profile` and `schedule` parameters, `step`, trace handlers and exports, overhead note. [^prof]
- [Tensor Attributes — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch Foundation, 2026. Rank 1. Backs: the `torch.memory_format` values. [^tensor-attr]
- [Performance Tuning Guide](https://docs.pytorch.org/tutorials/recipes/recipes/tuning_guide.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: the cuDNN autotuner's scope, the status of channels-last. [^tuning]
- [Channels Last Memory Format in PyTorch](https://docs.pytorch.org/tutorials/intermediate/memory_format_tutorial.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: strides, conversion calls, propagation, ambiguous sizes, measured gains. [^chlast]
- [PyTorch Profiler recipe](https://docs.pytorch.org/tutorials/recipes/recipes/profiler_recipe.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: `record_function`, the statistics table, self versus total time, the schedule walk-through, warmup. [^prof-recipe]

## Related
- `pytorch/devices-and-speed/cuda-semantics-and-memory.md` — why GPU timings need a synchronization.
- `pytorch/devices-and-speed/use-automatic-mixed-precision.md` — AMP, which the tuning guide pairs with channels-last.
- `pytorch/devices-and-speed/torch-compile.md` — the compiler whose deterministic mode the flag turns on.
- `pytorch/devices-and-speed/devices-and-speed-deep-dive.md` — the full investigation this doc was distilled from.
- `pytorch/data-loading/workers-and-pinned-memory.md` — the `seed_worker` recipe and per-worker seeds.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeds across libraries and float summation order.
- `performance/measurement/profiling-and-flame-graphs.md`, `performance/measurement/benchmarking-methodology.md` — profiling and benchmarking method.
