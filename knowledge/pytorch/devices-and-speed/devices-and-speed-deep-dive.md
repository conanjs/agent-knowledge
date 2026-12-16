---
schema: deep-dive/v1
topic: pytorch/devices-and-speed
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0+cu132)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: pytorch/devices-and-speed/cuda-semantics-and-memory.md, on: 2026-12-16 }
  - { path: pytorch/devices-and-speed/use-automatic-mixed-precision.md, on: 2026-12-16 }
  - { path: pytorch/devices-and-speed/torch-compile.md, on: 2026-12-16 }
  - { path: pytorch/devices-and-speed/reproducibility-and-profiling-settings.md, on: 2026-12-16 }
tags: [pytorch, cuda, streams, caching-allocator, out-of-memory, amp, autocast, gradscaler, torch-compile, graph-break, recompilation, channels-last, profiler, reproducibility, determinism, install]
ranked-sources: true
---

# PyTorch on CUDA devices: asynchronous execution, memory, mixed precision, torch.compile, profiling and reproducibility

## Summary

**TL;DR:** In PyTorch 2.15, GPU work is queued and runs later, so timing, error reports and code on extra streams must account for it, and freed GPU memory stays in a caching allocator, which explains much out-of-memory (OOM) confusion. Each speed tool has a price: autocast picks a dtype per op and float16 training ordinarily pairs it with a `GradScaler`; `torch.compile` pays a compile cost and recompiles when its guards fail; channels-last helps convolutional models only where ops support it; determinism is often slower and is not guaranteed across releases or platforms, or between CPU and GPU.

**Use this when:** you time or debug PyTorch GPU code, hit `CUDA out of memory`, set `PYTORCH_ALLOC_CONF`, turn on `torch.autocast` / `torch.amp.GradScaler`, `torch.compile`, `torch.channels_last` or `torch.profiler`, need reproducible runs, or `torch.cuda.is_available()` returns `False` after an install.

**Depth:** CUDA (NVIDIA's GPU computing platform) semantics: asynchronous execution, streams, the caching allocator and its options, memory snapshots. Automatic mixed precision (AMP) API rules; `torch.compile` graph breaks, guards, recompilation and modes; the channels-last memory format; `torch.profiler` schedules; the reproducibility settings and their limits; install-time failures. The theory of mixed precision and of reproducibility lives in the docs under Related.

## 1. Mental model

**The problem.** By default, GPU operations are asynchronous: a call enqueues the work on the device, where it may run later, and this stays invisible to most code because each device runs operations in queue order and PyTorch synchronizes on its own when copying data between CPU and GPU or between two GPUs ✅[^cuda]. The queue shows through in four places: timing, error reports, extra streams and memory.

**Analogy.** A kitchen with order tickets: the waiter (Python on the CPU) pins tickets on a rail (the stream) and walks away; the cook (the GPU) works through them in order. Timing the waiter's walk says nothing about the dish; you must wait at the pass (synchronize). A second cook on a second rail (a side stream) works in parallel, but only if someone checks he does not start before the first cook has prepared his ingredients.

**The thesis.** Every speed tool trades something: autocast trades precision per op, `torch.compile` trades compile time and recompiles, determinism trades speed (each is sourced in §3 and §6).

**Scope.** The `stable` URL of the CUDA notes redirects to its PyTorch 2.15 page ✅[^stable], and the tutorials cited here are labelled PyTorch Tutorials 2.15.0+cu132 ✅[^tuning], so this doc describes PyTorch 2.15. Multi-GPU training, autograd internals and data loading are out of scope (see Related).

## 2. Concept architecture

- **Device.** A `torch.device` names where a tensor is or will be allocated: a device type (most commonly `cpu` or `cuda`, also `mps`, `xpu`, `xla` or `meta`) and an optional ordinal; without one, `'cuda'` means `'cuda:X'` with X from `torch.cuda.current_device()` ✅[^tensor-attr].
- **Stream.** A CUDA stream is a linear sequence of execution that belongs to one device, and you normally need not create one, because each device uses its own default stream; the page's examples create a new one with `s = torch.cuda.Stream()` ✅[^cuda]. Analogy: one ticket rail per cook.
- **Caching allocator.** PyTorch's caching memory allocator keeps freed memory for reuse; `memory_allocated()` monitors memory occupied by tensors and `memory_reserved()` the total memory the caching allocator manages ✅[^cuda].
- **Automatic mixed precision.** `torch.amp` mixes float32 with a lower-precision type (float16 or bfloat16); float16 training ordinarily uses `torch.autocast` and `torch.amp.GradScaler` together, the two are modular, and CPU bfloat16 uses only `torch.autocast` ✅[^amp].
- **The compiler stack.** `torch.compile` uses TorchDynamo, which captures graphs through CPython's Frame Evaluation API; TorchInductor is the default compiler and uses OpenAI Triton on NVIDIA, AMD and Intel GPUs; AOT Autograd also captures the backward pass ahead of time ✅[^compiler].
- **Memory format.** `torch.contiguous_format` stores dense memory with strides in decreasing order; `torch.channels_last` stores it in NHWC order (batch, height, width, channel), with the channel stride equal to 1 ✅[^tensor-attr]. Analogy: the same photo stored colour plane by colour plane, or pixel by pixel with red, green and blue together.

## 3. How it works

### 3.1 Hidden synchronizations

The tuning guide lists operations that force a CPU-GPU synchronization and should be avoided where possible so the CPU can run ahead: `print(cuda_tensor)`, `cuda_tensor.item()`, copies such as `tensor.cuda()`, `cuda_tensor.cpu()` and `tensor.to(device)`, `cuda_tensor.nonzero()`, and Python control flow on CUDA results ✅[^tuning]. Timing and error reports, the other two effects of asynchronous execution, are in §6.1.

### 3.2 Streams

1. Ops inside one stream run in the order they are created, ops on different streams can run concurrently in any order unless `synchronize()` or `wait_stream()` is used, and PyTorch synchronizes automatically only while the current stream is the default stream, so on non-default streams synchronization is the user's job ✅[^cuda].
2. For side-stream work on `A`, `s.wait_stream(default_stream)` makes the side stream wait for earlier default-stream work and `A.record_stream(s)` keeps `A` from being deallocated before that work completes; the wait is needed even when the side stream does not read `A`, because the caching allocator may have handed out memory with pending operations from its old owner ✅[^cuda].

### 3.3 Fragmentation in the caching allocator

With batch size N the allocator makes segments sized for N; at N + 1, some larger allocations still fit into old segments imperfectly and leave unusable free slices at their ends, and once a new segment does not fit those slices cannot be recovered; `expandable_segments` (experimental, default `False`) instead tries to make one segment per stream that grows as needed, so the N + 1 case tiles into it and leaves fewer slivers ✅[^cuda].

### 3.4 Autocast and the gradient scaler

1. On CUDA, eligible ops such as `matmul`, `mm`, `bmm`, `addmm`, `linear`, the convolutions and the RNN cells autocast to float16; ops such as `exp`, `log`, `pow`, `sum`, `softmax`, `layer_norm`, `cross_entropy` and `mse_loss` autocast to float32; and "promote to widest" ops such as `addcmul`, `dot`, `index_put` and `scatter_add` run in float16 only if all inputs are float16 ✅[^amp].
2. Unlisted ops run in their inputs' type, though an autocasted op upstream may already have changed it, and backward ops run in the type autocast used for the matching forward ops ✅[^amp].
3. Small float16 gradients can flush to zero ("underflow"), so gradient scaling multiplies the loss by a scale factor, and each `.grad` should be unscaled before the optimizer updates the parameters ✅[^amp].
4. Each step, if the gradients hold infs/NaNs, `scaler.step(optimizer)` skips `optimizer.step()` and `update()` multiplies the scale by `backoff_factor`; after `growth_interval` consecutive unskipped iterations, `update()` multiplies it by `growth_factor`; skipped steps are common in the first iterations while the scale calibrates, then rare ✅[^gradscaler].

### 3.5 torch.compile: graph breaks, guards, recompilation

1. In the default settings, on code it cannot trace, Dynamo compiles the FX graph found so far, runs the unsupported code in regular Python, then resumes tracing into a new graph; such graph breaks may occur on data-dependent if-statements, many Python built-ins and C functions ✅[^dynamo].
2. Guards are runtime checks of tracing assumptions (constant values, types, object IDs) run on every call, so they add per-call overhead; when the guards fail for every compiled version, for example on a new input shape, the function is traced again, and with the default `dynamic=None`, when compilation fails on a shape mismatch, recompilation is attempted with dynamic shapes ✅[^dynamo].
3. A frame can hold compiled results up to `torch._dynamo.config.recompile_limit`, default 8, after which it falls back to eager; caches are per code object, so dynamically created copies of a function share one cache ✅[^compile].

### 3.6 Profiler schedule

1. `torch.profiler.schedule(*, wait, warmup, active, repeat=0, skip_first=0, …)` skips `skip_first` steps, then cycles through `wait`, `warmup` and `active` steps, with `repeat=0` cycling until profiling ends; `on_trace_ready` is called at the end of each cycle with the profile instance as its only argument ✅[^prof].
2. In the warmup phase the profiler traces but discards the results, because the first samples are usually skewed by extra overhead ✅[^prof-recipe].

### 3.7 Determinism

1. When a cuDNN convolution sees new size parameters, optional benchmarking runs several algorithms and keeps the fastest, which can pick different algorithms on later runs, even on the same machine; `torch.backends.cudnn.deterministic = True` controls only whether the chosen convolution algorithm is deterministic, while `torch.use_deterministic_algorithms(True)` covers other ops too ✅[^rand].
2. With `torch.use_deterministic_algorithms(True)`, ops use deterministic algorithms when available and raise `RuntimeError` when only nondeterministic ones exist, and Inductor's deterministic mode is turned on too, skipping on-device benchmarking that changes numerics ✅[^det].

### 3.8 Channels-last propagation

cuDNN convolution and batch-norm modules support channels last (cuDNN ≥ 7.6), and a convolution outputs channels last unless all inputs are contiguous; when the input reaches an op without channels-last support, a permutation should automatically apply in the kernel to restore a contiguous input, which adds overhead and stops the format from propagating but keeps the output correct ✅[^chlast].

## 4. Worked examples

### 4.1 AMP training step with gradient clipping (CUDA, float16)

```python
scaler = GradScaler()
for epoch in epochs:
    for input, target in data:
        optimizer.zero_grad()
        with autocast(device_type='cuda', dtype=torch.float16):
            output = model(input)
            loss = loss_fn(output, target)
        scaler.scale(loss).backward()          # outside autocast
        scaler.unscale_(optimizer)             # unscale in place
        torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm)
        scaler.step(optimizer)
        scaler.update()
```

In this loop from the AMP examples page, `scaler.step` knows `unscale_` was already called for this optimizer and does not unscale again, but it still skips `optimizer.step()` if the gradients contain infs or NaNs ✅[^amp-ex].

### 4.2 Channels-last strides and speed

A `(10, 3, 32, 32)` tensor has strides `(3072, 1024, 32, 1)`, and after `x.to(memory_format=torch.channels_last)` its shape is unchanged and its strides are `(3072, 1, 96, 3)`; on the tutorial's ResNet-50 run (NVIDIA apex AMP, opt level O2, batch 200), iteration 80 took 0.260 s at about 770 images/s in contiguous format and 0.198 s at about 1011 images/s with `--channels-last true`, a 22% gain by the tutorial's count ✅[^chlast].

### 4.3 torch.compile: first call vs warm calls

On a 4096 × 4096 CUDA tensor, timed with CUDA events and `torch.cuda.synchronize()`, the first compiled call took 0.453 s against 0.042 s eager because compilation happens on the first runs, and over 10 warm runs the medians were 1.76 ms eager and 0.62 ms compiled, a 2.83× speedup ✅[^compile-tut].

### 4.4 A graph break and `fullgraph=True`

```python
def bar(a, b):
    x = a / (torch.abs(a) + 1)
    if b.sum() < 0:        # data-dependent branch
        b = b * -1
    return x * b
```

`torch.compile(bar)` traced 2 graphs on the first call, split at the `if`; with `fullgraph=True` the call raised `torch._dynamo.exc.Unsupported: Data-dependent branching`, and rewriting the `if` with `torch.cond` let `fullgraph=True` compile ✅[^compile-tut].

### 4.5 A recompilation storm from a Python float

```python
@torch.compile
def fn(x, c):
    return x + c
for i in range(1, 10):
    fn(torch.ones(i), 0.5 + i)
```

Int and float arguments are guarded as constants by default, so each call recompiles: `TORCH_LOGS="recompiles"` lists the failed guards `L['c'] == 1.5` through `L['c'] == 8.5` and ends with `torch._dynamo hit config.recompile_limit (8)` ✅[^troubleshoot].

### 4.6 Profiler table and schedule

A ResNet forward wrapped in `profile(activities=[ProfilerActivity.CPU], record_shapes=True)` and `record_function("model_inference")`, printed with `key_averages().table(sort_by="cpu_time_total", row_limit=10)`, showed `model_inference` at 57.503 ms CPU total with `aten::mkldnn_convolution` at 30.838 ms self CPU time, where self time excludes time in child operator calls and total time includes it ✅[^prof-recipe].

With `schedule(skip_first=10, wait=5, warmup=1, active=3, repeat=2)`, the profiler skips the first 15 steps, warms up for 1, records 3, skips 5, warms up for 1, records 3, then stops ✅[^prof-recipe].

### 4.7 Memory snapshot

Call `torch.cuda.memory._record_memory_history()`, run the code, call `torch.cuda.memory._dump_snapshot("my_snapshot.pickle")`, then drag the file onto pytorch.org/memory_viz, which runs locally and uploads no snapshot data; its Allocator State History reports OOM events, which can show why an allocation failed while reserved memory still existed ✅[^cuda-mem].

### 4.8 Keyword-only `mode`

The 2.15 signature is `torch.compile(model, *, fullgraph=False, dynamic=None, backend='inductor', mode=None, options=None, name=None, disable=False, dynamic_shapes=None)`, with every parameter after `model` placed after the `*` ✅[^compile]. In Python, parameters after `*` are keyword-only. A standard-library probe with the same parameter shape (no torch) checks a positional `mode`:

```python verify id=probe-01 runtime=python3 expect=stdout:TypeError
def compile(model=None, *, fullgraph=False, dynamic=None, backend="inductor", mode=None):
    return mode

try:
    compile(object(), "reduce-overhead")
    print("accepted")
except TypeError:
    print("TypeError")
```

Observed: the probe printed `TypeError` under `python3` in the harness image `linlab:1` (kernel 6.18.58.1-microsoft-standard-WSL2) ✅[^probe-01]. So write `torch.compile(m, mode="reduce-overhead")`.

## 5. Reference & invariants

### 5.1 Allocator configuration

- The allocator is configured with `PYTORCH_ALLOC_CONF=<option>:<value>,<option2>:<value2>` (`PYTORCH_CUDA_ALLOC_CONF` is an alias kept only for backward compatibility); its `backend` option is `native` (the default) or `cudaMallocAsync` (CUDA 11.4 or newer) and applies to all devices of the process; `PYTORCH_NO_CUDA_MEMORY_CACHING=1` disables caching for debugging with cuda-memcheck ✅[^cuda].
- `max_split_size_mb` (default unlimited) stops the native allocator from splitting larger blocks; its cost ranges from "zero" to "substantial", it should be used as a last resort for a workload aborting on OOM with many inactive split blocks, and it is ignored with `cudaMallocAsync` ✅[^cuda].
- `CUBLAS_WORKSPACE_CONFIG` sets the cuBLAS workspace size per allocation in the format `:[SIZE]:[COUNT]`: `:4096:2:16:8` means 2 × 4096 + 8 × 16 KiB, and `:0:0` makes cuBLAS use no workspaces ✅[^cuda].

### 5.2 Autocast

- `torch.autocast(device_type, dtype=None, enabled=True, cache_enabled=None)` uses float16 on CUDA and bfloat16 on CPU when `dtype` is `None`; you should not call `half()` or `bfloat16()` on the model or inputs, autocast should wrap only the forward pass and the loss, and backward passes under autocast are not recommended ✅[^amp].
- Ops in float64 or non-floating dtypes, in-place variants, `out=` calls and calls with an explicit `dtype=` do not autocast, and `binary_cross_entropy` and `BCELoss` raise an error in autocast regions, so use `binary_cross_entropy_with_logits` or `BCEWithLogitsLoss` ✅[^amp].
- `torch.cuda.amp.autocast`, `torch.cpu.amp.autocast`, `torch.cuda.amp.GradScaler` and `torch.cpu.amp.GradScaler` are deprecated in favour of `torch.amp.autocast("cuda", …)` and `torch.amp.GradScaler("cuda", …)` (or `"cpu"`); and with `torch.compile`, `torch._functorch.config.backward_pass_autocast` defaults to `"same_as_forward"`, which assumes backward runs under the forward's autocast, so if you run backward outside autocast, as AMP recommends, set it to `"off"` for the compiled region ✅[^amp].

### 5.3 GradScaler

- Defaults: `device="cuda"`, `init_scale=2.**16`, `growth_factor=2.0`, `backoff_factor=0.5`, `growth_interval=2000`, `enabled=True`; with `enabled=False`, `step()` simply calls `optimizer.step()` and the other methods become no-ops ✅[^gradscaler].
- `unscale_` should be called only once per optimizer per `step` call, and only after all that optimizer's gradients have been accumulated; calling it twice between steps raises `RuntimeError` ✅[^amp-ex].
- With multiple losses you must call `scaler.scale` on each; with multiple optimizers you must call `scaler.step` on each, and `scaler.update` should be called only once, after all optimizers used this iteration have stepped ✅[^amp-ex].

### 5.4 torch.compile

- `mode` is `"default"` (the default), `"reduce-overhead"`, `"max-autotune"` or `"max-autotune-no-cudagraphs"`, and `"inductor"` is the default backend; `fullgraph=True` requires the whole function to be one graph and raises on a graph break; `dynamic=True` compiles as dynamic as possible up front, `dynamic=False` always specializes, and the default `None` detects dynamism and compiles a more dynamic kernel on recompile ✅[^compile].
- The per-call `recompile_limit=None` uses the global `torch._dynamo.config.recompile_limit` (8), and with `fullgraph=True` exceeding it raises `FailOnRecompileLimitHit`; by default all `torch.compile` calls on one function share compiled entries, so they count against each other's limit unless `isolate_recompiles=True` ✅[^compile].
- `"reduce-overhead"` uses CUDA graphs, may use more memory, and today only reduces overhead for CUDA-only graphs that do not mutate inputs; `"max-autotune"` uses Triton or template-based matmuls on supported devices and Triton-based convolutions on GPU, and enables CUDA graphs by default on GPU ✅[^compile].

### 5.5 Profiler

- `torch.profiler.profile(*, activities=None, schedule=None, on_trace_ready=None, record_shapes=False, profile_memory=False, with_stack=False, with_flops=False, …)` defaults to CPU plus CUDA or XPU when available, records all events for the whole context when no schedule is given, and `tensorboard_trace_handler(dir_name)` writes files usable as a TensorBoard logdir ✅[^prof].

### 5.6 Reproducibility

- `torch.use_deterministic_algorithms(mode, *, warn_only=False)`: with `warn_only=True`, ops without a deterministic implementation warn instead of raising; with `mode=True`, the ops that raise include the backward of CUDA `AvgPool3d` and `AdaptiveAvgPool2d`, CUDA `NLLLoss`, CUDA `histc`, CUDA `bincount` with weights and CUDA `median` with indices; and the flag does not catch nondeterminism from in-place ops on a tensor with internal memory overlap ✅[^det].

### 5.7 Install

- Without a CUDA- or ROCm-capable system, choose Compute Platform: CPU; with a CUDA system, choose the CUDA version suited to the machine (often the latest is better); `torch.cuda.is_available()` then checks whether the GPU driver and CUDA/ROCm are accessible to PyTorch; installing CUDA (NVIDIA GPUs) or ROCm (AMD GPUs) is listed as a prerequisite only for building PyTorch from source with GPU support ✅[^install].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

- **"`nvidia-smi` shows how much memory my program uses."** Wrong: because of the caching allocator, `nvidia-smi` usually does not reflect true memory usage, and memory still held after Python quits very likely means Python subprocesses are still alive ✅[^faq]. Read at face value it overstates what tensors occupy; compare `memory_allocated()` with `memory_reserved()` instead (§2).
- **"`empty_cache()` gives PyTorch more memory."** Wrong: it releases unused cached memory so other GPU applications can use it, but memory occupied by tensors is not freed, so it cannot increase the GPU memory available to PyTorch ✅[^cuda]. Calling it to fix an OOM leaves the OOM in place.
- **"Timing a GPU call with a wall clock is accurate."** Wrong: without synchronization, time measurements are not accurate; call `torch.cuda.synchronize()` before measuring, or use `torch.cuda.Event` and synchronize before reading `elapsed_time` ✅[^cuda]. Example 4.3 times this way.
- **"The stack trace points at the GPU op that failed."** Wrong: with asynchronous execution, a GPU error is reported only after the op actually runs, so the stack trace does not show where it was requested; set `CUDA_LAUNCH_BLOCKING=1` to force synchronous execution ✅[^cuda].
- **"`max_split_size_mb` is the first fix for OOM."** Wrong: the CUDA notes call it a last resort with a cost from "zero" to "substantial" (§5.1) ✅[^cuda].
- **"Adding `loss` to a running total is harmless."** Wrong: `total_loss += loss` accumulates autograd history across the loop (write `total_loss += float(loss)`), and a local such as a loop's `intermediate` stays alive past the loop until `del`; the FAQ lists both among small mistakes that can use up all of a GPU's memory ✅[^faq].
- **"I can retry with a smaller batch inside `except`."** Wrong: the exception object holds the stack frame where the OOM was raised, which keeps the original tensors from being freed, so the recovery code cannot allocate either; move the recovery outside the `except` clause ✅[^faq].
- **"`torch.manual_seed(0)` makes my runs reproducible."** Wrong: the same series of random numbers is generated only if all other sources of nondeterminism are eliminated and the environment is the same, and Python's `random`, NumPy's global RNG and NumPy `Generator` objects need their own seeds ✅[^rand]. With the seed alone, a run cannot be counted on to repeat for debugging.
- **"Deterministic settings give identical results on another release or device."** Wrong: completely reproducible results are not guaranteed across PyTorch releases, individual commits or platforms, nor between CPU and GPU even with identical seeds; the settings only limit nondeterminism for one platform, device and release ✅[^rand]. Expected outputs recorded elsewhere may not match.
- **"`cudnn.benchmark = False` makes convolutions deterministic."** Wrong: it makes cuDNN select the same algorithm each run, but that algorithm may itself be nondeterministic unless `torch.use_deterministic_algorithms(True)` or `torch.backends.cudnn.deterministic = True` is set ✅[^rand].
- **"`warn_only=True` still enforces determinism."** Wrong: with it, the fused attention backends (Flash, Efficient, cuDNN) warn once and keep their nondeterministic code paths, so enforcing needs `warn_only=False`; and even then bitwise-identical results across different attention backends are not guaranteed, because each accumulates in a different order ✅[^rand].
- **"Deterministic mode costs nothing."** Wrong: deterministic operations are often slower, and `fill_uninitialized_memory`, on by default with deterministic algorithms, fills uninitialized memory at a performance cost; it can be turned off only if the program never uses uninitialized memory as an op's input ✅[^rand].
- **"Backward belongs inside the autocast block."** Wrong: the AMP examples call `backward()` outside autocast and say backward passes under autocast are not recommended, noting that backward ops run in the same dtype autocast chose for the corresponding forward ops ✅[^amp-ex]. Under `torch.compile`, also set `backward_pass_autocast` (§5.2).
- **"I can clip gradients right after `backward()`."** Wrong with a `GradScaler`: the gradients are still scaled, so their norm or maximum is scaled too and the clipping threshold, meant for unscaled gradients, is invalid; call `scaler.unscale_(optimizer)` first (example 4.1) ✅[^amp-ex].
- **"Unscaling during gradient accumulation is fine."** Wrong: if gradients are unscaled, or the scale changes, before accumulation is complete, the next backward adds scaled gradients to unscaled ones and the correct sum cannot be recovered; unscale only just before `step`, and call `update` only after a full effective batch ✅[^amp-ex].
- **"Every graph break must be removed, or compiler errors suppressed."** Wrong on both counts: breaks in the middle of the forward hurt more than breaks in preprocessing, so only the costly ones need fixing, and `torch._dynamo.config.suppress_errors = True` is not best practice compared with adding disable annotations ✅[^troubleshoot].
- **"My local CUDA toolkit (nvcc) decides which CUDA PyTorch uses."** Wrong, according to a forum answer: the locally installed toolkit is not used unless you build PyTorch from source or a custom CUDA extension; in that thread `torch.__version__` read `2.4.0+cpu`, a CPU-only binary, which is why `is_available()` was `False` ✅[^forum]. The same thread's fixes: with several PyTorch binaries installed the CPU-only one may be picked, so uninstall all and reinstall the CUDA build; if the right binary still cannot reach the GPU, check the NVIDIA driver installation ✅[^forum].

### 6.2 Trade-offs and edge cases

A decision summary of the cited points in this section and in §5 (each row's sources are in the section it names):

| Goal or symptom | Tool or setting | Cost | When not to use it | Where |
|---|---|---|---|---|
| Faster convolutions | `cudnn.benchmark = True` | algorithm choice may differ between runs | highly variable input sizes; runs that must be reproducible | §3.7, below |
| Less Python and launch overhead | `mode="reduce-overhead"` (CUDA graphs) | more device memory | graphs that are not CUDA-only or that mutate inputs | §5.4, below |
| Faster vision models | `torch.channels_last` | permutations where an op lacks support | models whose ops are not converted | §3.8, below |
| Repeatable results | `torch.use_deterministic_algorithms(True)` | often slower | when only speed matters | §3.7, §6.1 |
| OOM with many inactive split blocks | `max_split_size_mb` | from "zero" to "substantial" | as anything but a last resort | §5.1 |
| OOM from changing batch sizes | `expandable_segments` | experimental | — | §3.3 |

- **CUDA graphs.** The tuning guide says CUDA graph support is in development and can increase device memory use, and some models might not compile; and its snippet writes `torch.compile(m, "reduce-overhead")`, passing `mode` positionally ✅[^tuning]. Example 4.8 shows why that form does not match the 2.15 signature.
- **Variable input sizes.** `cudnn.benchmark = True` is for convolutional networks only, but with highly variable input sizes running with the autotuner disabled can be better; variable sequence lengths can also fragment the caching allocator and cause unexpected OOM, which preallocation avoids: one forward and backward pass on a maximum-length batch without the optimizer or scheduler, zero the gradients, then train ✅[^tuning].
- **When channels-last pays off.** The tuning guide presents channels-last as meant for convolutional networks together with AMP on Tensor Cores, and calls its support experimental ✅[^tuning]. The tutorial reports 8%–35% gains on Volta GPUs and 26%–76% on Intel Xeon Ice Lake or newer CPUs for the torchvision models it lists, its 22% GPU figure used NVIDIA apex AMP rather than `torch.amp`, and a model is converted once after init or load while every input is converted ✅[^chlast].
- **Compile cost.** Cold (uncached) compiles typically take seconds to minutes for common models, and larger models may take upwards of 30 minutes to a few hours; you can raise the recompile limit if you know the number of recompilations has a reasonable constant upper bound, and consider lowering it if recompiling costs more than compiling gains ✅[^troubleshoot].
- **Profiler overhead.** Shape and stack tracing add overhead, and `record_shapes=True` holds tensor references, which may prevent some optimizations and add tensor copies ✅[^prof].

### 6.3 Conflicts between sources

- ⚖️ open conflict: **the recompile limit's setting name.** The 2.15 troubleshooting page and its log line name it `torch._dynamo.config.recompile_limit` (with `accumulated_recompile_limit`), with a limit of 8 ✅[^troubleshoot] (Rank 1). The 2.15 "Dealing with Recompilations" page names it `torch._dynamo.config.cache_size_limit` (with `accumulated_cache_size_limit`), default 8, and its example sets `torch._dynamo.config.cache_size_limit = 16` ✅[^recompile] (Rank 1). Both agree on the default of 8 and the fallback to eager; the `torch.compile` API page (§3.5) uses `recompile_limit`.
- ⚖️ open conflict: **the minimum Python version.** The install page's note says the latest stable PyTorch requires Python 3.11 or later ✅[^install] (Rank 1). The same page's Windows section says PyTorch on Windows currently supports only Python 3.10–3.14 ✅[^install] (Rank 1).
- **The install selector's version (settled).** The saved static selector text reads "Stable (2.7.0)" with CUDA 11.8, CUDA 12.6, CUDA 12.8, ROCm 6.3 and CPU, and the command `pip3 install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu118` ✅[^install] (Rank 1). It loses to the docs: the `stable` URL of the CUDA notes redirects to its 2.15 page ✅[^stable] (Rank 1), so its version label, CUDA list and command should not be read as the 2.15 install options; no saved page lists the 2.15 CUDA builds.

## References

- [CUDA semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/cuda.html) — PyTorch Foundation, 2026. Rank 1. Backs: asynchronous execution, streams, caching allocator, `PYTORCH_ALLOC_CONF`, cuBLAS workspaces. [^cuda]
- [CUDA semantics (stable URL, redirect stub)](https://docs.pytorch.org/docs/stable/notes/cuda.html) — PyTorch Foundation, 2026. Rank 1. Backs: `stable` resolves to 2.15. [^stable]
- [Automatic Mixed Precision package - torch.amp — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/amp.html) — PyTorch Foundation, 2026. Rank 1. Backs: autocast rules and op lists, gradient scaling, deprecations, `backward_pass_autocast`. [^amp]
- [Automatic Mixed Precision examples — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/amp_examples.html) — PyTorch Foundation, 2026. Rank 1. Backs: AMP loop, clipping, accumulation, multiple losses and optimizers. [^amp-ex]
- [torch/amp/grad_scaler.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/amp/grad_scaler.py) — PyTorch, 2026. Rank 1. Backs: GradScaler step/update behaviour and defaults. [^gradscaler]
- [torch.compile — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/generated/torch.compile.html) — PyTorch Foundation, 2026. Rank 1. Backs: signature, parameters, modes, recompile limit. [^compile]
- [torch.compiler — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/torch.compiler.html) — PyTorch Foundation, 2026. Rank 1. Backs: TorchDynamo, TorchInductor, AOT Autograd. [^compiler]
- [Dynamo Core Concepts — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/compile/programming_model.dynamo_core_concepts.html) — PyTorch Foundation, 2026. Rank 1. Backs: graph breaks, guards, recompilation, dynamic shapes. [^dynamo]
- [torch.compile Troubleshooting — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/torch.compiler_troubleshooting.html) — PyTorch Foundation, 2026. Rank 1. Backs: compile times, graph-break triage, recompile limit, constant guards. [^troubleshoot]
- [Dealing with Recompilations — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/compile/programming_model.recompilation.html) — PyTorch Foundation, 2026. Rank 1. Backs: the `cache_size_limit` side of the naming conflict. [^recompile]
- [Reproducibility — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/randomness.html) — PyTorch Foundation, 2026. Rank 1. Backs: seeds, cuDNN benchmarking, determinism limits, attention backends, uninitialized memory. [^rand]
- [torch.use_deterministic_algorithms — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/generated/torch.use_deterministic_algorithms.html) — PyTorch Foundation, 2026. Rank 1. Backs: the flag's semantics, raising ops, Inductor deterministic mode. [^det]
- [torch.profiler — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/profiler.html) — PyTorch Foundation, 2026. Rank 1. Backs: profiler API, schedule, trace handler, overhead. [^prof]
- [Tensor Attributes — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch Foundation, 2026. Rank 1. Backs: `torch.device`, memory formats. [^tensor-attr]
- [Frequently Asked Questions — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/faq.html) — PyTorch Foundation, 2026. Rank 1. Backs: OOM causes, `nvidia-smi`, OOM recovery. [^faq]
- [Understanding CUDA Memory Usage — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/torch_cuda_memory.html) — PyTorch Foundation, 2026. Rank 1. Backs: memory snapshots and the visualizer. [^cuda-mem]
- [Get Started Locally - PyTorch](https://pytorch.org/get-started/locally/) — PyTorch Foundation, 2026. Rank 1. Backs: install choices, `is_available()`, Python versions, saved selector text. [^install]
- [Performance Tuning Guide](https://docs.pytorch.org/tutorials/recipes/recipes/tuning_guide.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: hidden syncs, cuDNN autotuner, CUDA graphs, channels-last, preallocation. [^tuning]
- [Channels Last Memory Format in PyTorch](https://docs.pytorch.org/tutorials/intermediate/memory_format_tutorial.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: strides, propagation, measured gains. [^chlast]
- [PyTorch Profiler recipe](https://docs.pytorch.org/tutorials/recipes/recipes/profiler_recipe.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: profiler table, schedule walk-through, warmup. [^prof-recipe]
- [Introduction to torch.compile](https://docs.pytorch.org/tutorials/intermediate/torch_compile_tutorial.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: compile timings, graph-break example. [^compile-tut]
- [Torch.cuda.is_available() returns False with CUDA 12.6](https://discuss.pytorch.org/t/torch-cuda-is-available-returns-false-with-cuda-12-6/209168) — PyTorch Forums, 2024. Rank 6. Backs: CPU-only binary, local toolkit, driver check. [^forum]
- `probes/probe-01.py` — verify, python3 (harness image linlab:1, kernel 6.18.58.1-microsoft-standard-WSL2), prints `TypeError` for a positional `mode`. [^probe-01]

## Related

- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — the theory of mixed precision, loss scaling, accumulation and checkpointing, with a CPU lab.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeds across libraries and float summation order.
- `machine-learning/ml-systems/model-compression-and-quantization.md` — float16 and bfloat16 ranges and the `GradScaler` defaults lab.
- `machine-learning/deep-learning/distributed-training.md` — multi-GPU training.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop these tools plug into.
- `floating-point/binary-formats.md` — float16 and bfloat16 formats.
- `performance/measurement/profiling-and-flame-graphs.md`, `performance/measurement/benchmarking-methodology.md` — profiling and benchmarking method.
- `performance/accelerator-data-and-cost.md` — accelerator cost.
