---
schema: knowledge-doc/v1
type: concept
topic: pytorch/devices-and-speed
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0+cu132)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64", "GPU lab: PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, NVIDIA GeForce GTX 1650 Ti (4 GiB, compute capability 7.5), driver 592.00, 2026-12-19"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, cuda, device, asynchronous-execution, synchronize, streams, caching-allocator, memory_allocated, memory_reserved, out-of-memory, pytorch_alloc_conf, timing]
derived-from: [pytorch/devices-and-speed/devices-and-speed-deep-dive.md]
ranked-sources: true
---

# PyTorch CUDA semantics: asynchronous execution, synchronization and the caching allocator

## Summary
**TL;DR:** On a CUDA device (CUDA is Compute Unified Device Architecture, NVIDIA's platform for computing on a graphics processing unit, GPU), PyTorch operations are asynchronous by default: a call enqueues the work and it may run later, so a timing taken without a synchronization is not accurate and a GPU error surfaces away from the line that caused it ✅[^cuda]. Freed GPU memory stays in PyTorch's caching allocator: `memory_allocated()` reports what tensors occupy, `memory_reserved()` what the allocator manages, and `empty_cache()` cannot increase the GPU memory available to PyTorch ✅[^cuda].
**Use this when:** you time GPU code, debug a GPU error whose stack trace points at the wrong line, read `nvidia-smi`, hit `CUDA out of memory`, set `PYTORCH_ALLOC_CONF`, write code on a non-default CUDA stream, or `torch.cuda.is_available()` returns `False`.
**Not this doc:** mixed precision → `pytorch/devices-and-speed/use-automatic-mixed-precision.md`; `torch.compile` → `pytorch/devices-and-speed/torch-compile.md`; seeds, deterministic algorithms, channels-last and profiler options → `pytorch/devices-and-speed/reproducibility-and-profiling-settings.md`; pinned memory and `non_blocking` copies in a `DataLoader` → `pytorch/data-loading/workers-and-pinned-memory.md`; multi-GPU training → `machine-learning/deep-learning/distributed-training.md`; which wheel to install and what Python and driver it needs → `pytorch/versions-and-install.md`.

**Evidence note:** two labs stand behind this doc. The CPU lab of 2026-12-16 ran a CPU-only build on Windows with no CUDA device. The GPU lab of 2026-12-19 ran each check once on an NVIDIA GeForce GTX 1650 Ti in WSL2 (Windows Subsystem for Linux 2): asynchronous timing, `CUDA_LAUNCH_BLOCKING`, allocated versus reserved memory, `empty_cache()` and the `nvidia-smi` figure ✅[^gpulab]. Streams, error reporting, fragmentation, the allocator options and out-of-memory recovery still rest on the PyTorch 2.15 documentation only.

## Problem
Code that is correct on the CPU keeps working on a GPU, but four things stop meaning what they appear to mean:

- **A wall-clock timing.** The work is enqueued and not necessarily executed until later, so time measurements without synchronizations are not accurate ✅[^cuda].
- **A stack trace.** With asynchronous execution a GPU error is not reported until after the operation is actually executed, so the stack trace does not show where it was requested ✅[^cuda].
- **The memory number in `nvidia-smi`** (NVIDIA's command-line tool that lists GPU memory use). Unused memory managed by PyTorch's allocator still shows as used there ✅[^cuda], so the values usually do not reflect the true memory usage ✅[^faq].
- **Freeing memory.** `empty_cache()` releases unused cached memory for other GPU applications; memory occupied by tensors is not freed ✅[^cuda].

A fifth applies only to code that creates its own CUDA streams: on a non-default stream, synchronization is the user's responsibility ✅[^cuda].

## Mental model
**Analogy (execution):** a kitchen with order tickets. The waiter (Python on the central processing unit, CPU) pins tickets on a rail (the stream) and walks away; the cook (the GPU) works through them in order. Timing the waiter's walk says nothing about the dish: you have to wait at the pass (synchronize) before you look at the clock.

**Analogy (memory):** a carpenter who keeps offcuts on a shelf instead of returning them to the timber yard. The wood built into furniture is the *allocated* memory; all the wood in the workshop, shelf included, is the *reserved* memory. Someone counting planks from the street (`nvidia-smi`) sees the whole workshop.

**Artifact:** the CUDA notes' way to time GPU code, with two `torch.cuda.Event` objects and one synchronization before the elapsed time is read ✅[^cuda]:
```python
start_event = torch.cuda.Event(enable_timing=True)
end_event = torch.cuda.Event(enable_timing=True)
start_event.record()

# Run some things here

end_event.record()
torch.cuda.synchronize()  # Wait for the events to be recorded!
elapsed_time_ms = start_event.elapsed_time(end_event)
```

## How it works
1. **A device names where a tensor lives.** A `torch.device` holds a device type (most commonly `cpu` or `cuda`, also potentially `mps`, `xpu`, `xla` or `meta`) and an optional device ordinal; without the ordinal, `'cuda'` is equivalent to `'cuda:X'` where X is the result of `torch.cuda.current_device()` ✅[^tensor-attr]. Once a tensor is allocated, operations on it place their results on the same device as the tensor, and operations across GPUs are not allowed by default, except `copy_()` and copy-like methods such as `to()` and `cuda()` ✅[^cuda].
2. **A GPU call enqueues work.** By default GPU operations are asynchronous: the operations are enqueued to the device but not necessarily executed until later, which allows more computations to run in parallel, including operations on the CPU or on other GPUs ✅[^cuda].
3. **Why most code never notices.** Each device executes operations in the order they are queued, and PyTorch automatically performs the necessary synchronization when copying data between CPU and GPU or between two GPUs, so computation proceeds as if every operation ran synchronously ✅[^cuda].
4. **When a synchronization happens.** The tuning guide lists operations that require one: `print(cuda_tensor)`, `cuda_tensor.item()`, memory copies (`tensor.cuda()`, `cuda_tensor.cpu()` and the equivalent `tensor.to(device)` calls), `cuda_tensor.nonzero()`, and Python control flow that depends on the result of operations on CUDA tensors, such as `if (cuda_tensor != 0).all()` ✅[^tuning]. It advises avoiding them when possible so that the CPU runs ahead of the accelerator and the accelerator's work queue holds many operations ✅[^tuning]. Two exceptions to the automatic synchronization: several functions such as `to()` and `copy_()` take an explicit `non_blocking` argument that lets the caller bypass synchronization when it is unnecessary, and CUDA streams (step 7) ✅[^cuda].
5. **Timing.** Time measurements without synchronizations are not accurate; to get precise measurements, either call `torch.cuda.synchronize()` before measuring or use `torch.cuda.Event` to record times ✅[^cuda].
6. **Errors.** Setting the environment variable `CUDA_LAUNCH_BLOCKING=1` forces synchronous computation, which the notes call handy when an error occurs on the GPU ✅[^cuda].
7. **Streams.** A CUDA stream is a linear sequence of execution that belongs to a specific device; you normally do not need to create one, because each device uses its own default stream ✅[^cuda].
   - Operations inside one stream are serialized in the order they are created; operations from different streams can execute concurrently in any relative order unless explicit synchronization functions such as `synchronize()` or `wait_stream()` are used ✅[^cuda].
   - PyTorch synchronizes automatically only when the current stream is the default stream ✅[^cuda].
   - For work on tensor `A` in a side stream `s`, `s.wait_stream(torch.cuda.default_stream(cuda))` ensures the earlier default-stream work has finished before the side stream starts, and `A.record_stream(s)` ensures `A` is not deallocated before that work has completed ✅[^cuda].
8. **The caching allocator.** PyTorch uses a caching memory allocator to speed up memory allocations, which allows fast memory deallocation without device synchronizations ✅[^cuda]. `memory_allocated()` and `max_memory_allocated()` monitor memory occupied by tensors; `memory_reserved()` and `max_memory_reserved()` monitor the total amount of memory managed by the caching allocator ✅[^cuda].
9. **Fragmentation.** A segment is one piece of memory returned from `cudaMalloc`, which the allocator splits into blocks of individual allocations or free space ✅[^cuda-mem]. For large allocations (over 2 MB) the allocator normally asks CUDA for allocations of the requested size and later reuses free parts of them. With batch size N it makes allocations sized for N; at N + 1 some allocations still fit into existing segments, though not perfectly, leaving unusable free slices at the ends of those segments, and if a new, larger segment then does not fit there is no way to recover the slices ✅[^cuda]. The tuning guide describes the same effect for variable sequence lengths: a short batch followed by a longer one forces PyTorch to release and re-allocate buffers, which causes fragmentation in the caching allocator and may result in out-of-memory errors ✅[^tuning].
10. **Configuring the allocator.** The environment variable `PYTORCH_ALLOC_CONF` controls the caching allocator, in the format `PYTORCH_ALLOC_CONF=<option>:<value>,<option2>:<value2>...`; `PYTORCH_CUDA_ALLOC_CONF` is its alias, provided only for backward compatibility ✅[^cuda]. The `backend` option is `native` (PyTorch's implementation, the default) or `cudaMallocAsync` (CUDA's built-in asynchronous allocator, which requires CUDA 11.4 or newer), and applies to all devices used by the process ✅[^cuda]. The options that bear on out-of-memory errors are in Trade-offs.
11. **Out of memory (OOM): what the FAQ checks first.** Small mistakes can rapidly use up all of the GPU, and the FAQ lists common things to check: do not accumulate autograd history across the training loop, do not hold on to tensors and variables you do not need, avoid running recurrent networks on sequences that are too long, do not use linear layers that are too large, and consider checkpointing ✅[^faq]. The first three rows of Edge cases show the concrete forms.
12. **Seeing what the allocator holds.** PyTorch can generate memory snapshots that record the state of allocated CUDA memory, optionally with the history of allocation events: call `torch.cuda.memory._record_memory_history()`, run the code, then `torch.cuda.memory._dump_snapshot("my_snapshot.pickle")` and drop the file onto the viewer at pytorch.org/memory_viz, a JavaScript application that runs locally and does not upload any snapshot data ✅[^cuda-mem].

## Worked example
One documented GPU run (a saved tutorial page), two runs of the GPU lab that check it, and what the CPU lab's build without CUDA printed for the same device.

**The run: timing one function on a GPU, the documented way.** The `torch.compile` tutorial times `foo3(x)` (`x + 1`, then `relu`, then `* 2`) on `inp = torch.randn(4096, 4096).cuda()` with a helper that records two CUDA events around the call, calls `torch.cuda.synchronize()`, and returns `start.elapsed_time(end) / 1000` seconds, the pattern of the artifact above ✅[^compile-tut]. The page's recorded output:

| Call | Recorded time |
|---|---|
| First call of the plain (eager) function | `eager: 0.042147838592529296` s ✅[^compile-tut] |
| Ten further eager calls | `0.0017755520343780517` s for the first, `0.0017623039484024048` s for the tenth ✅[^compile-tut] |
| Median of those ten | `eager median: 0.0017617919445037842` s ✅[^compile-tut] |

The recipe is the point: the helper synchronizes before it reads the elapsed time between the two events, as How it works step 5 requires. The page does not say why the first eager call took longer than the later ten.

**GPU lab, run 1: reading the clock too early.** The script `g02_async_timing.py` ran 20 products of two 4096 × 4096 float32 matrices on the GTX 1650 Ti and timed the work in four ways. The values are one run's; they show when the clock was read, not how fast the card is ✅[^gpulab]:

| Clock read | Default | With `CUDA_LAUNCH_BLOCKING=1` |
|---|---|---|
| Right after the loop, no synchronization | `0.0021 s` | `1.7837 s` |
| After `torch.cuda.synchronize()` | `1.7444 s` | `1.7850 s` |
| Two `torch.cuda.Event` objects, then `synchronize()` | `1.7642 s` | `1.7925 s` |
| After `y.sum().item()` | `1.9071 s` | `1.8380 s` |

Without a synchronization the loop "took" 2 ms: the calls had been enqueued, not run (How it works, step 2). The synchronized clock, the events and `.item()`, which copies to the CPU and so waits (step 4), all covered the work: 1.74 to 1.91 s in this run, each over its own loop of 20 products. With `CUDA_LAUNCH_BLOCKING=1` every call waited for its kernel, so even the early reading covered the work (step 6).

**GPU lab, run 2: allocated versus reserved.** The script `g03_memory.py` created and freed tensors and printed the allocator's two counters with `nvidia-smi`'s figure for the whole card ✅[^gpulab]:

| Step | `memory_allocated()` | `memory_reserved()` | `nvidia-smi` used |
|---|---|---|---|
| CUDA initialized, no tensor | 0 MiB | 0 MiB | 88 MiB |
| A 256 MiB and a 64 MiB tensor | 320 MiB | 320 MiB | 408 MiB |
| `del` of the 256 MiB tensor | 64 MiB | 320 MiB | 408 MiB |
| `torch.cuda.empty_cache()`, the 64 MiB tensor still alive | 64 MiB | 64 MiB | 152 MiB |

After the `del`, the tensors needed 64 MiB while `nvidia-smi` still counted the 256 MiB that the caching allocator kept (step 8). `empty_cache()` handed the unused 256 MiB back and left the live tensor alone. In the same run, `torch.cuda.mem_get_info()` reported about 717 MiB more memory in use than `nvidia-smi` at every step of the table, and about 202 MiB more while the 8 GiB tensor below was alive; the lab did not find why.

**Lab note: a build without CUDA.** The lab script `p05_speed.py` ran once on Windows with a CPU-only wheel. Its first line printed ✅[^lab]:
```
torch 2.15.0+cpu | cuda build: None | cuda available: False
```
Moving a tensor to the missing device with `torch.ones(1).to("cuda")` printed ✅[^lab]:
```
AssertionError: Torch not compiled with CUDA enabled
```
So in this run the failure was reported at the `.to("cuda")` call, as an `AssertionError`. That CPU lab has no GPU; the two GPU lab runs above cover asynchronous execution and memory, and no lab covers streams.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `total_loss += loss` in the training loop | `total_loss` accumulates autograd history across the loop; the FAQ's fix is `total_loss += float(loss)` ✅[^faq] | `loss` is a differentiable variable with autograd history ✅[^faq] |
| A local assigned inside a loop, such as `intermediate = f(input[i])` | It remains live after the loop, even while later code runs; free it earlier with `del intermediate` ✅[^faq] | Python does not deallocate a local until it goes out of scope, and its scope extends past the end of the loop ✅[^faq] |
| OOM recovery code inside the `except` clause (retry with a smaller batch) | The recovery code cannot allocate either; the FAQ's solution is to set a flag in the `except` clause and run the recovery after it ✅[^faq] | The Python exception object holds a reference to the stack frame where the error was raised, which prevents the original tensors from being freed ✅[^faq] |
| Calling `empty_cache()` to fix an OOM | It cannot increase the amount of GPU memory available to PyTorch ✅[^cuda] | It releases only unused cached memory; memory occupied by tensors is not freed ✅[^cuda]. In the GPU lab, `empty_cache()` lowered reserved memory from 320 to 64 MiB and left the live 64 MiB tensor allocated ✅[^gpulab] |
| `nvidia-smi` shows far more memory than the tensors need | Expected: compare `memory_allocated()` with `memory_reserved()` instead ✅[^cuda] | The unused memory managed by the allocator still shows as used in `nvidia-smi` ✅[^cuda]. In the GPU lab, after a 256 MiB tensor was deleted, `memory_allocated()` read 64 MiB, `memory_reserved()` 320 MiB and `nvidia-smi` 408 MiB for the card ✅[^gpulab] |
| A tensor larger than the card, under WSL2 | In the GPU lab, `torch.empty(8 * 2**30, dtype=torch.uint8, device="cuda")` on the 4 GiB GTX 1650 Ti raised no error; the tensor was filled and read back, `memory_allocated()` reported 8256 MiB and `nvidia-smi` 3894 MiB ✅[^gpulab] | The CUDA and PyTorch pages cited here do not explain it, and the lab ran only under WSL2 on Windows. Do not use an out-of-memory error as a size check there |
| GPU memory is still held after Python quits | Very likely some Python subprocesses are still alive; the FAQ finds them with `ps -elf \| grep python` and kills them with `kill -9 [pid]` ✅[^faq] | The FAQ names no other cause |
| An allocation fails although reserved memory still exists | The snapshot viewer's Allocator State History reports out-of-memory errors as OOM events, and the state of memory at such an event may show why the allocation failed ✅[^cuda-mem] | Free slices at the ends of segments cannot always be reused (How it works, step 9) ✅[^cuda] |
| Batch size grows from N to N + 1 (for example in batched inference) | Unusable slivers of free memory accumulate; with models 50 or more layers deep the pattern might repeat 50 or more times ✅[^cuda] | Larger allocations fit into the old segments only imperfectly ✅[^cuda] |
| A side stream writes to a tensor without reading it (`A.normal_()` on stream `s`) | `s.wait_stream(torch.cuda.default_stream(cuda))` is still required ✅[^cuda] | `A` may correspond to memory reallocated by the caching allocator, with pending operations from the old, deallocated memory ✅[^cuda] |
| `torch.sum(A)` on a side stream right after `A` was filled on the default stream | The notes call this code incorrect: `sum()` may start execution before `normal_()` finishes ✅[^cuda] | Operations from different streams can execute concurrently in any relative order ✅[^cuda] |
| A memory checker such as `cuda-memcheck` | The caching allocator can interfere with it; set `PYTORCH_NO_CUDA_MEMORY_CACHING=1` to disable caching while debugging ✅[^cuda] | The notes say only that a caching allocator can interfere with memory checking tools; they give no mechanism |
| Sizing cuBLAS workspaces (cuBLAS is NVIDIA's linear-algebra library for CUDA) | `CUBLAS_WORKSPACE_CONFIG` takes the format `:[SIZE]:[COUNT]`: `:4096:2:16:8` specifies a total of 2 × 4096 + 8 × 16 KiB, and `:0:0` forces cuBLAS to avoid using workspaces ✅[^cuda] | By default a cuBLAS workspace is allocated for each operation from the CUDA caching allocator and released when the operation returns ✅[^cuda] |
| A process calls `torch.cuda.is_available()` and then forks (creates child processes that are copies of itself) | Subsequent forks of that process will fail with a CUDA initialization error ✅[^cuda] | By default the check calls the CUDA runtime, which initializes the CUDA driver interface if it is not already initialized ✅[^cuda] |
| `torch.cuda.is_available()` returns `False` after an install | The install page presents the call as the check of whether the GPU driver and CUDA are enabled and accessible by PyTorch ✅[^install]. Rank 6, one forum thread: `torch.__version__` read `2.4.0+cpu`, and the answer was that the CPU-only binary was installed ✅[^forum]. In the lab run, the CPU-only wheel printed `cuda build: None \| cuda available: False` ✅[^lab] | Rank 6, same thread: with several PyTorch binaries installed the CPU-only one is most likely being picked, so uninstall all previous installations and reinstall the release with CUDA ✅[^forum] |
| "My local CUDA toolkit decides which CUDA PyTorch uses" | Rank 6, the same forum answer: the locally installed CUDA toolkit is not used unless you build PyTorch from source or build a custom CUDA extension ✅[^forum] | The install page's "Building from source" prerequisites say: if you need to build PyTorch with GPU support, install CUDA for NVIDIA GPUs ✅[^install] |
| Reading the install page's selector for version 2.15 | The saved static selector text reads "Stable (2.7.0)" ✅[^install], while the `stable` address of the CUDA notes redirects to the 2.15 page ✅[^stable]. Do not read the selector's version label, its list of CUDA builds or its command as the 2.15 options. The 2.15.0 release notes name the 2.15 wheels: `cu132`, the default on PyPI (the Python Package Index), and `cu134`, and say CUDA 13 wheels need NVIDIA driver 580 or newer ✅[^rel]; the build table is in `pytorch/versions-and-install.md` | All Rank 1; the selector text is stale, the documentation's redirect settles which release is stable, and the release notes of that release settle its builds |
| The minimum Python version, which the install page states two ways | Python 3.11. The 2.15.0 release notes say 2.15 raises the minimum supported Python version for binaries to 3.11 and that no `cp310` (CPython 3.10) wheels are built ✅[^rel], and the install page's note agrees: the latest stable PyTorch requires Python 3.11 or later ✅[^install]. The losing statement: the same page's Windows section says PyTorch on Windows currently supports only Python 3.10 to 3.14 ✅[^install] | Both install-page statements are Rank 1 on one page, and the Rank 1 release notes settle it: on Python 3.10, `pip` cannot find a 2.15 wheel ✅[^rel], so the Windows wording is out of date for 2.15. The lab ran on Python 3.12.7 ✅[^lab]. Wheel requirements are in `pytorch/versions-and-install.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `CUDA_LAUNCH_BLOCKING=1` | Forces synchronous computation, handy when an error occurs on the GPU ✅[^cuda]. In the GPU lab it made the clock read without a synchronization match the synchronized one (Worked example, run 1) ✅[^gpulab] | Gives up asynchronous execution, which is what allows more computations to run in parallel ✅[^cuda] |
| `torch.cuda.synchronize()` before each timing | Precise measurements ✅[^cuda] | Each one is a CPU-GPU synchronization, the thing the tuning guide says to avoid when possible ✅[^tuning] |
| `max_split_size_mb` | Stops the native allocator from splitting blocks larger than the given size, which can reduce fragmentation and may allow some borderline workloads to complete without running out of memory ✅[^cuda] | Performance cost from "zero" to "substantial" depending on allocation patterns; a last resort for a workload that aborts with OOM and shows a large amount of inactive split blocks; ignored with `backend:cudaMallocAsync` ✅[^cuda] |
| `expandable_segments:True` | The allocator tries to make one segment per stream that grows as necessary, so the N + 1 case tiles into it and does not create as many slivers of unusable memory ✅[^cuda] | Marked experimental; the default is `False` ✅[^cuda] |
| Preallocation for variable sequence lengths | One forward and backward pass on a batch of maximum sequence length, without the optimizer or the learning-rate scheduler, then zeroed gradients: this preallocates buffers of maximum size that later iterations reuse ✅[^tuning] | One extra forward and backward pass before training starts |
| Memory snapshot with `_record_memory_history()` | Shows each segment and how it is split into blocks, with stack traces ✅[^cuda-mem] | The functions carry a leading underscore in their names ✅[^cuda-mem] |

## Takeaways
- Never time GPU code without `torch.cuda.synchronize()` or a pair of `torch.cuda.Event` objects. [rule-candidate]
- When a GPU stack trace makes no sense, rerun with `CUDA_LAUNCH_BLOCKING=1`. [rule-candidate]
- Accumulate metrics as Python numbers (`float(loss)`), never as tensors that carry autograd history. [rule-candidate]
- Put out-of-memory recovery after the `except` clause, not inside it. [rule-candidate]
- Read `memory_allocated()` and `memory_reserved()`, not `nvidia-smi`, to learn what tensors use.
- `empty_cache()` helps other GPU applications, not your own out-of-memory error.
- Treat `max_split_size_mb` as a last resort; take a memory snapshot first.
- On a non-default stream, add `wait_stream` and `record_stream` yourself, even when the side stream only writes.
- If `torch.cuda.is_available()` is `False`, print `torch.__version__` before touching drivers or toolkits.
- Under WSL2 an allocation larger than the card can succeed: compare `memory_allocated()` with the card's `torch.cuda.get_device_properties(0).total_memory` when sizing batches, instead of relying on an out-of-memory error.

## Verification status
- Verified: 93 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p05_speed.txt` holds this run. [^lab]
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, Python 3.12.3, Ubuntu 24.04 on WSL2, NVIDIA GeForce GTX 1650 Ti 4 GiB, driver 592.00), one run per check; `out/g02_async_timing.txt`, `out/g02_async_timing_launch_blocking.txt` and `out/g03_memory.txt` hold these runs. [^gpulab]
- [CUDA semantics — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/cuda.html) — PyTorch Foundation, 2026. Rank 1. Backs: asynchronous execution, timing, `CUDA_LAUNCH_BLOCKING`, streams, the caching allocator, `PYTORCH_ALLOC_CONF` options, cuBLAS workspaces, `is_available()` and forks. [^cuda]
- [CUDA semantics (stable URL, redirect stub)](https://docs.pytorch.org/docs/stable/notes/cuda.html) — PyTorch Foundation, 2026. Rank 1. Backs: `stable` resolves to the 2.15 page. [^stable]
- [Tensor Attributes — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch Foundation, 2026. Rank 1. Backs: `torch.device` type and ordinal. [^tensor-attr]
- [Frequently Asked Questions — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/notes/faq.html) — PyTorch Foundation, 2026. Rank 1. Backs: out-of-memory causes, `nvidia-smi`, memory held after exit, recovery outside `except`. [^faq]
- [Understanding CUDA Memory Usage — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/torch_cuda_memory.html) — PyTorch Foundation, 2026. Rank 1. Backs: memory snapshots, the viewer, OOM events, segments and blocks. [^cuda-mem]
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Rank 1. Backs: Edge cases, the minimum Python version of the 2.15 wheels, the `cu132` and `cu134` builds, the driver floor. The text read is saved as `research/pytorch/versions-2026-12-16/release-v2.15.0-body.md`. [^rel]
- [Get Started Locally - PyTorch](https://pytorch.org/get-started/locally/) — PyTorch Foundation, 2026. Rank 1. Backs: the `is_available()` check, the build-from-source prerequisite, both Python version statements, the saved selector label. [^install]
- [Performance Tuning Guide](https://docs.pytorch.org/tutorials/recipes/recipes/tuning_guide.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: operations that require a synchronization, fragmentation from variable lengths, preallocation. [^tuning]
- [Introduction to torch.compile](https://docs.pytorch.org/tutorials/intermediate/torch_compile_tutorial.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: the timed GPU run in Worked example. [^compile-tut]
- [Torch.cuda.is_available() returns False with CUDA 12.6](https://discuss.pytorch.org/t/torch-cuda-is-available-returns-false-with-cuda-12-6/209168) — PyTorch Forums, 2024. Rank 6. Backs: Edge cases, the CPU-only binary, several installed binaries, the local toolkit. [^forum]

## Related
- `pytorch/devices-and-speed/use-automatic-mixed-precision.md` — autocast and `GradScaler` in a training step.
- `pytorch/devices-and-speed/torch-compile.md` — what `torch.compile` captures, and its costs.
- `pytorch/devices-and-speed/reproducibility-and-profiling-settings.md` — seeds, deterministic algorithms, channels-last and profiler options.
- `pytorch/devices-and-speed/devices-and-speed-deep-dive.md` — the full investigation this doc was distilled from.
- `pytorch/data-loading/workers-and-pinned-memory.md` — pinned memory and `non_blocking` copies.
- `pytorch/versions-and-install.md` — the 2.15 wheels, their Python and driver requirements, and install mismatches.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — memory-saving techniques in theory.
- `machine-learning/deep-learning/distributed-training.md` — multi-GPU training.
- `performance/measurement/benchmarking-methodology.md` — how to measure in general.
- `performance/accelerator-data-and-cost.md` — accelerator cost.
