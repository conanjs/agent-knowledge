---
schema: knowledge-doc/v1
type: concept
topic: pytorch/devices-and-speed
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0+cu132)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64", "GPU lab: PyTorch 2.15.0+cu132, Triton 3.9.0, Python 3.12.3, Ubuntu 24.04 on WSL2 without gcc, NVIDIA GeForce GTX 1650 Ti, 2026-12-19"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, torch-compile, torchdynamo, torchinductor, guards, recompilation, graph-break, fullgraph, dynamic-shapes, compile-modes, backends]
derived-from: [pytorch/devices-and-speed/devices-and-speed-deep-dive.md]
ranked-sources: true
---

# torch.compile: graph capture, guards, recompilation and graph breaks

## Summary
**TL;DR:** `torch.compile` traces a Python function into one or more graphs of PyTorch operations, hands them to a backend compiler, and stores the result together with guards, the conditions under which it stays valid ✅[^dynamo]. It works as a just-in-time compiler (one that compiles while the program runs), so the first one or two runs are expected to be significantly slower, and a call whose guards fail is traced again, which makes that run slower too ✅[^troubleshoot]. Code it cannot trace does not fail by default: it causes a graph break, where the graph so far is compiled, the unsupported code runs in regular Python, and tracing resumes ✅[^dynamo].
**Use this when:** you decide whether to compile a model, the first calls are slow, a compiled function keeps recompiling or falls back to eager execution, you read a graph-break log, or you choose `fullgraph`, `dynamic`, `mode` or `backend`.
**Not this doc:** GPU timing and memory → `pytorch/devices-and-speed/cuda-semantics-and-memory.md`; mixed precision → `pytorch/devices-and-speed/use-automatic-mixed-precision.md`; deterministic settings → `pytorch/devices-and-speed/reproducibility-and-profiling-settings.md`; `torch.export` and saving models are a different `pytorch/` subtopic.

**Evidence note:** two labs stand behind this doc, and in neither did the default backend run. The CPU lab of 2026-12-16 ran on Windows with no C++ compiler. The GPU lab of 2026-12-19 ran a CUDA build on Linux in WSL2 (Windows Subsystem for Linux 2) with no `gcc` or `g++` installed, and the default backend failed there too, on the GPU and on the CPU ✅[^gpulab]. Every speed figure, every statement about CUDA graphs and every statement about GPUs without the GPU lab mark rests on the PyTorch 2.15 documentation and tutorials.

## Problem
`torch.compile` aims to solve the problem of accurate graph capturing and so let PyTorch programs run faster ✅[^compiler]. What it asks in return is easy to miss:

- **Compile time.** Cold-start (uncached) compilation typically ranges from seconds to minutes for common or benchmarked models, and larger models may take upwards of 30 minutes to a few hours ✅[^troubleshoot].
- **Recompiles.** A compiled function is valid only while its guards hold; when they fail, the function is traced again ✅[^dynamo].
- **Silent fallbacks.** Past a limit on recompilations the function runs eagerly again, that is as ordinary uncompiled PyTorch ✅[^compile], and a graph break splits the function into smaller graphs, which may lead to slowness and prevent backend optimization opportunities ✅[^dynamo].

A program can therefore call `torch.compile`, run correctly, and be no faster, or slower, than before.

## Mental model
**Analogy:** an interpreter who prepares a phrasebook for a speaker's routine. The first time a passage is spoken, the interpreter translates it carefully and writes it down (compilation). At every later delivery the interpreter runs a short checklist (the guards: same audience, same length of passage) and, if it passes, reads from the phrasebook. If the checklist fails, the passage is translated again and a new page is added (recompilation). When the speaker says something the interpreter cannot translate, the interpreter closes the page, lets the speaker say that part directly, and starts a new page afterwards (a graph break).

**Artifact:** the function the lab compiled. Its `if` depends on a tensor's values, and data-dependent if-statements are one of the things a graph break may occur on ✅[^dynamo]:
```python
def f(x):
    if x.sum() > 0:              # the branch depends on the data in x
        return torch.sin(x) + 1
    return torch.cos(x) - 1

cf = torch.compile(f)            # compilation happens on the first calls of cf
```

## How it works
1. **Three parts do the work.** TorchDynamo (`torch._dynamo`) uses a CPython feature, the Frame Evaluation API, to capture PyTorch graphs; TorchInductor is the default deep-learning compiler, and for NVIDIA, AMD and Intel GPUs it builds on OpenAI Triton; AOT Autograd (ahead-of-time autograd) captures backpropagation as well, so both the forward and the backward pass can be accelerated ✅[^compiler].
2. **Capture.** Dynamo is a custom Python bytecode interpreter: given a function, it interprets the bytecode and extracts sequences of PyTorch operations into one or more FX graphs (an FX graph is a linear sequence of operations) that a backend may optimize further ✅[^dynamo]. Tracing yields three things: the graph, Python bytecode that can be used as a drop-in replacement for the function, and guards ✅[^dynamo].
3. **Where the result is kept.** A frame is one running call of a Python function; its code object is the compiled body that all calls of that function share. For every frame executed within the compiled region, PyTorch attempts to compile it and caches the compiled result on the code object for future use ✅[^compile]. The caches are per code object, not per frame: dynamically created copies of one function all share the same code cache ✅[^compile].
4. **Guards.** Guards are runtime checks of the assumptions made while tracing, for example constant values, types and object IDs; they run in future calls to decide whether previously compiled code can be reused, and because they run on every call they add some per-call overhead ✅[^dynamo]. Unless otherwise specified, the graph specializes on the shapes of the input tensors ✅[^dynamo].
5. **Recompilation.** If the guards fail for every instance of previously compiled code, the function must be recompiled, which requires the original code to be traced again ✅[^dynamo]. With the default `dynamic=None`, automatic dynamic shapes are enabled: if compilation fails due to a shape mismatch, recompilation is attempted with dynamic shapes ✅[^dynamo].
6. **The limit on recompilations.** Multiple compiled results can be associated with one frame up to a limit that defaults to 8, after which PyTorch falls back to eager ✅[^compile]. The pages of the 2.15 documentation do not agree on what the setting that holds this limit is called; both names, each with its source, are in the first row of Edge cases, and this doc does not pick one.
7. **Graph breaks.** When Dynamo meets code it cannot trace, in the default settings it compiles the FX graph determined so far, runs the unsupported code in regular Python, and resumes tracing after it with a new FX graph ✅[^dynamo]. Graph breaks may occur on data-dependent if-statements, many Python built-in functions and C functions ✅[^dynamo]. The page calls them a feature, because they let Dynamo run over arbitrary Python code, and also a possible cause of unexpected slowness ✅[^dynamo].
8. **Backends.** `torch.compile` needs a backend that converts the captured graphs into fast machine code; the default is TorchInductor, selected as `backend="inductor"` ✅[^compiler]. The troubleshooting page uses the `backend` option to find which part fails: `backend="eager"` only runs TorchDynamo, `backend="aot_eager"` runs TorchDynamo and AOT Autograd, and `backend="inductor"` runs both plus TorchInductor, which generates the compiled kernels ✅[^troubleshoot].
9. **Modes.** `mode` is `"default"`, `"reduce-overhead"`, `"max-autotune"` or `"max-autotune-no-cudagraphs"`; the API page describes the default as a good balance between performance and overhead ✅[^compile]. Trade-offs lists what the others buy.
10. **First calls, later calls, other processes.** Because compilation is just-in-time, the initial one or two runs are expected to be significantly slower; various components cache results to reduce compilation time for future invocations, even in different processes ✅[^troubleshoot].

## Worked example
One run of the lab script `p06_compile.py` on Windows, CPU only, followed by what the documentation records for the part the lab could not run.

**Step 1: the versions.** The script's first line printed ✅[^lab]:
```
torch 2.15.0+cpu Windows
```

**Step 2: the default backend.** The script calls `cf = torch.compile(f)` on the function in Mental model and then `cf(torch.ones(4))`, inside a `try`. The run printed ✅[^lab]:
```
default backend failed: InductorError InvalidCxxCompiler: Compiler: cl is not found. Set TORCHDYNAMO_VERBOSE=1 for the full Dynamo stack trace (please do this especially if you're reporting a bug to PyTorch). For even more developer context, set TORCH_LOGS="+dynamo"
```
So on this machine the default backend raised an `InductorError` because it found no compiler named `cl`. The lab's own notes record the cause as a machine without a C++ compiler ✅[^lab]. The `torch.compile` tutorial lists a C++ compiler, such as g++, among its system requirements ✅[^compile-tut]; no saved page says which compiler Windows needs. Because of this failure the run measured no compile time and no speedup.

**Step 3: capture without Inductor.** After `torch._dynamo.reset()`, the script compiled the same function with `backend="eager"` and compared its result with the plain function's. The run printed ✅[^lab]:
```
backend='eager' result ok: True
```
That backend only runs TorchDynamo (How it works, step 8), so in this run the capture step worked and returned the same values as the uncompiled function for the input `torch.ones(4)`.

**Step 4: counting the graph breaks.** `torch._dynamo.explain(f)(torch.ones(4))` printed ✅[^lab]:
```
explain: graphs 2 | graph breaks 1
```
One data-dependent `if` gave one graph break and two graphs in this run. The GPU lab's run of the same call on a CUDA tensor printed `explain on cuda: graphs 2 | graph breaks 1` ✅[^gpulab]. The tutorial records the same shape for its own example, a function whose `if b.sum() < 0:` sits between two computations: the first call traced 2 graphs, one up to and including `b.sum()` and one for the code after the branch; a second call that took the other branch traced 1 more graph and reused the cached first one ✅[^compile-tut].

**Step 5: what a working default backend does to timings (documented, GPU, not the lab).** The tutorial times a three-operation function on a 4096 × 4096 CUDA tensor with CUDA events and `torch.cuda.synchronize()` ✅[^compile-tut]:

| Measurement | Compiled | Eager |
|---|---|---|
| First call | `0.4534583435058594` s | `0.042147838592529296` s ✅[^compile-tut] |
| Median of 10 later calls | `0.0006214880049228668` s | `0.0017617919445037842` s ✅[^compile-tut] |
| Speedup of the medians | `2.8347963766773603x` ✅[^compile-tut] | — |

The page attributes the first-call gap to the extra time taken to compile on the first few executions, says the speedup mainly comes from reducing Python overhead and GPU reads and writes, and warns that the observed speedup may vary ✅[^compile-tut].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| ⚖️ open conflict: what the recompile limit's setting is called | The troubleshooting page names `torch._dynamo.config.recompile_limit` and `torch._dynamo.config.accumulated_recompile_limit`, and its log line reads `torch._dynamo hit config.recompile_limit (8)` ✅[^troubleshoot]; the API page uses the same name ✅[^compile]. The "Dealing with Recompilations" page names `torch._dynamo.config.cache_size_limit` and `torch._dynamo.config.accumulated_cache_size_limit`, and its example sets `torch._dynamo.config.cache_size_limit = 16` ✅[^recompile] | All three are Rank 1 pages of the 2.15 documentation, and no saved page says how the two names relate. They agree on the default of 8 and on the fallback to eager execution. In a lab run on PyTorch 2.15.0+cpu, `torch._dynamo.config` had both names, each printing `8`, and both `accumulated_recompile_limit` and `accumulated_cache_size_limit`, each printing `256` ✅[^lab]: that build accepted either spelling |
| A Python `float` or `int` argument that changes on every call, such as `fn(torch.ones(i), 0.5 + i)` for `i` in `range(1, 10)` | A recompilation for each call: with `TORCH_LOGS="recompiles"` the page's log lists the failed guards `L['c'] == 1.5` up to `L['c'] == 8.5` and then reports that the limit of 8 was hit ✅[^troubleshoot] | By default `int` and `float` variables are treated as constants and guarded as such; wrapping the value in a tensor, `torch.tensor(0.5 + i)`, prevents the recompilations ✅[^troubleshoot] |
| A learning-rate scheduler inside the compiled step | Initializing the optimizer and scheduler with Python constants can lead to recompilations: the page's log shows guards on `param_groups[0]['lr']` failing at each new value ✅[^troubleshoot] | The same constant guarding; the fix shown is `lr=torch.tensor(0.01)` and `ExponentialLR(opt, torch.tensor(0.9))` ✅[^troubleshoot] |
| An integer attribute of an `nn.Module` that changes every call, such as a step counter incremented in `forward` | A recompilation on each call, quickly reaching the limit and falling back to eager ✅[^recompile] | By default Dynamo guards the exact value of integer attributes of a module; `torch._dynamo.config.allow_unspec_int_on_nn_module = True` makes it treat them as dynamic ✅[^recompile] |
| A new input shape | A recompilation, because the guard on the tensor argument's shape failed ✅[^dynamo] | Shapes are assumed static at first; `dynamic=None` only attempts dynamic shapes after the first compilation, `dynamic=True` compiles as dynamic as possible up front, and `dynamic=False` always specializes ✅[^recompile][^compile] |
| The limit is hit | Future compilation attempts result in the function being skipped (run eagerly), with a warning that names the affected function and the limit; previously compiled code is still used when its guards pass, and all nested function calls are skipped too ✅[^recompile] | The page's advice: raise the limit if the number of recompilations has a reasonable constant upper bound, and consider lowering it if the cost of recompilation outweighs the benefit of compilation ✅[^recompile][^troubleshoot] |
| The limit with `fullgraph=True` | The API page's parameter list says a per-call limit can be given to `torch.compile` (default `None`, meaning the global setting, 8) and that exceeding it with `fullgraph=True` raises `FailOnRecompileLimitHit` ✅[^compile] | The page's parameter is spelled like the first of the two names in the open conflict above; the signature printed at the top of the same page does not show it ✅[^compile] |
| Several `torch.compile` calls on one function | By default they share a single set of compiled entries, so one call's recompilations count against every other call's limit; `isolate_recompiles=True` gives a call its own set ✅[^compile] | Compile caches are per code object ✅[^compile] |
| `fullgraph=True` on a function with a data-dependent branch | The tutorial's call raised `torch._dynamo.exc.Unsupported: Data-dependent branching`; rewriting the `if` with `torch.cond` let the function compile with `fullgraph=True` ✅[^compile-tut] | With `fullgraph=True` the entire function must be capturable into a single graph, and a graph break raises an error ✅[^compile] |
| A graph break in the middle of the model's forward | Likely to have a more negative impact than one in a preprocessing part at the beginning ✅[^troubleshoot] | It is not crucial to prevent every single break, only the ones that cause significant performance hits ✅[^troubleshoot] |
| A function with many graph breaks or compiler crashes | `@torch.compiler.disable` makes `torch.compile` break the graph, skip tracing that function and resume after the call; by default calls made from the disabled function are disabled too ✅[^troubleshoot] | Setting `torch._dynamo.config.suppress_errors = True` instead skips tracing on a crash, but the page says this is not best practice compared with adding disable annotations ✅[^troubleshoot] |
| `mode` passed as the second positional argument | The tuning guide's snippet is written `torch.compile(m, "reduce-overhead")` ✅[^tuning], while the 2.15 signature places `fullgraph`, `dynamic`, `backend`, `mode` and the rest after a `*` ✅[^compile] | In Python, parameters after `*` are keyword-only, so write `torch.compile(m, mode="reduce-overhead")`. The deep dive under Related holds a standard-library probe of that call shape |
| `mode="reduce-overhead"` on a model that is not GPU-only | The reduction of overhead is not guaranteed: today it applies only to CUDA-only graphs that do not mutate their inputs, and `TORCH_LOGS=perf_hints` shows the other cases ✅[^compile] | The mode works through CUDA graphs, a way to keep computation within the GPU without paying the extra cost of kernel launches and host synchronization ✅[^tuning], whose support the tuning guide describes as in development, with possibly increased device memory consumption, and with some models that might not compile ✅[^tuning] |
| No C++ compiler on the machine | In the lab run on Windows, the first call of a function compiled with the default backend failed with `InductorError InvalidCxxCompiler: Compiler: cl is not found.`, while `backend="eager"` ran ✅[^lab]. In the GPU lab on Linux without `gcc`, the first call failed on a CUDA tensor with `InductorError: RuntimeError: Failed to find C compiler. Please specify via CC environment variable or set triton.knobs.build.impl.` and on a CPU tensor with `InductorError: InvalidCxxCompiler: No working C++ compiler found in torch._inductor.config.cpp.cxx: (None, 'g++')` ✅[^gpulab] | The tutorial lists a C++ compiler among its system requirements ✅[^compile-tut]. On the GPU too: TorchInductor builds on OpenAI Triton for NVIDIA GPUs ✅[^compiler], and in the GPU lab the CUDA error named `triton.knobs.build.impl` ✅[^gpulab], which suggests (not confirmed) that the Triton step asked for the C compiler |
| A Python version newer than `torch.compile` supports | An error similar to `RuntimeError: torch.compile is not supported on Python 3.xx.0+` ✅[^compiler] | `torch.compile` may not support recently released major versions of Python; the page's remedy is an earlier Python version ✅[^compiler] |
| `torch.use_deterministic_algorithms(True)` is set | Inductor's deterministic mode is turned on automatically, and Inductor then avoids on-device benchmarking that affects numerics, for example it does not autotune its kernel templates ✅[^det] | See `pytorch/devices-and-speed/reproducibility-and-profiling-settings.md` |
| Mixed precision inside a compiled region | `torch._functorch.config.backward_pass_autocast` defaults to `"same_as_forward"`; if backward runs outside autocast, set it to `"off"` for the compiled region ✅[^amp] | See `pytorch/devices-and-speed/use-automatic-mixed-precision.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `mode="default"` | A good balance between performance and overhead ✅[^compile] | The compile time of the first runs ✅[^troubleshoot] |
| `mode="reduce-overhead"` | Reduces the overhead of Python with CUDA graphs, useful for small batches ✅[^compile] | Can use more memory, because the workspace memory is cached; not guaranteed to work ✅[^compile] |
| `mode="max-autotune"` | Uses Triton or template-based matrix multiplications on supported devices and Triton-based convolutions on GPU, and enables CUDA graphs by default on GPU ✅[^compile] | The page states no cost; `"max-autotune-no-cudagraphs"` is the same mode without CUDA graphs ✅[^compile] |
| `fullgraph=True` | Forces an error upon the first graph break encountered, instead of a silent split ✅[^compile-tut] | A function that cannot be captured into a single graph raises an error ✅[^compile] |
| `dynamic=True` | Tries up front to generate a kernel as dynamic as possible, to avoid recompilations when sizes change ✅[^compile] | May not always work, as some operations and optimizations force specialization ✅[^compile] |
| `dynamic=False` | Always specializes ✅[^compile] | Never generates dynamic kernels ✅[^compile]; the recompilations page sets it to force a recompilation on every new shape ✅[^recompile] |
| Raising the recompile limit (see the open conflict in Edge cases for its two names) | An option the page offers when the number of recompilations has a reasonable constant upper bound ✅[^recompile] | Recompilations can significantly increase compile time ✅[^recompile] |
| An intentional `torch._dynamo.graph_break()` before the part that recompiles | The large part before it is compiled only once ✅[^recompile] | A performance hit from the break ✅[^recompile] |
| `backend="eager"` | Runs only the capture step, which isolates Dynamo problems from backend problems ✅[^troubleshoot] | No backend compiler is involved; the compiler overview says a backend compiler is needed to make speedups possible ✅[^compiler] |

## Takeaways
- Measure after the first calls: the first one or two runs of a compiled function include compilation.
- Pass values that change per call as tensors, not Python numbers, to a compiled function. [rule-candidate]
- Check for graph breaks (`TORCH_LOGS="graph_breaks"`) and recompilations (`TORCH_LOGS="recompiles"`) before concluding that compilation does not help. [rule-candidate]
- Write `mode=` as a keyword argument. [rule-candidate]
- Fix the graph breaks in the middle of the forward pass first; disable compilation on functions that break often.
- Use `backend="eager"` to tell a capture problem from a backend problem.
- Before changing the recompile limit, check which of the two documented setting names your installed version accepts.
- Without a C++ compiler the default backend did not run in the CPU lab; `backend="eager"` did.
- On Linux, install a C and C++ compiler (`gcc`, `g++`) before compiling, also for GPU-only code: without them the GPU lab's default backend failed on CUDA and on CPU tensors. The lab did not confirm that they are enough; its README also names the Python headers (`python3.12-dev`). [rule-candidate]

## Verification status
- Verified: 97 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p06_compile.txt` holds the compile run and `out/p08_recompile_limit.txt` the setting names. [^lab]
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, Triton 3.9.0, Python 3.12.3, Ubuntu 24.04 on WSL2, NVIDIA GeForce GTX 1650 Ti), one run; `g07_compile.py` and `out/g07_compile_no_gcc.txt`, run on a machine with no `gcc` or `g++`. [^gpulab]
- [torch.compile — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/generated/torch.compile.html) — PyTorch Foundation, 2026. Rank 1. Backs: signature, per-frame caching, the limit of 8, `fullgraph`, `dynamic`, modes, the per-call limit, `isolate_recompiles`. [^compile]
- [torch.compiler — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/torch.compiler.html) — PyTorch Foundation, 2026. Rank 1. Backs: TorchDynamo, TorchInductor, AOT Autograd, the backend requirement, unsupported Python versions. [^compiler]
- [Dynamo Core Concepts — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/compile/programming_model.dynamo_core_concepts.html) — PyTorch Foundation, 2026. Rank 1. Backs: tracing, graph breaks, guards, recompilation, dynamic shapes. [^dynamo]
- [torch.compile Troubleshooting — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/torch.compiler_troubleshooting.html) — PyTorch Foundation, 2026. Rank 1. Backs: compile times, graph-break triage, `torch.compiler.disable`, `suppress_errors`, constant guards and their logs, backend ablation, the `recompile_limit` side of the naming conflict. [^troubleshoot]
- [Dealing with Recompilations — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/user_guide/torch_compiler/compile/programming_model.recompilation.html) — PyTorch Foundation, 2026. Rank 1. Backs: the `cache_size_limit` side of the naming conflict, behaviour at the limit, integer module attributes, intentional graph breaks. [^recompile]
- [torch.use_deterministic_algorithms — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/generated/torch.use_deterministic_algorithms.html) — PyTorch Foundation, 2026. Rank 1. Backs: Inductor's deterministic mode. [^det]
- [Automatic Mixed Precision package - torch.amp — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/amp.html) — PyTorch Foundation, 2026. Rank 1. Backs: `backward_pass_autocast`. [^amp]
- [Performance Tuning Guide](https://docs.pytorch.org/tutorials/recipes/recipes/tuning_guide.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: the positional `mode` snippet, the state of CUDA graph support. [^tuning]
- [Introduction to torch.compile](https://docs.pytorch.org/tutorials/intermediate/torch_compile_tutorial.html) — PyTorch Foundation, 2026 (Tutorials 2.15.0+cu132). Rank 1. Backs: system requirements, recorded timings, the two-graph example, `fullgraph=True` and `torch.cond`. [^compile-tut]

## Related
- `pytorch/devices-and-speed/cuda-semantics-and-memory.md` — why GPU timings need a synchronization.
- `pytorch/devices-and-speed/use-automatic-mixed-precision.md` — autocast and `GradScaler`, including the setting for compiled regions.
- `pytorch/devices-and-speed/reproducibility-and-profiling-settings.md` — deterministic algorithms and the profiler.
- `pytorch/devices-and-speed/devices-and-speed-deep-dive.md` — the full investigation this doc was distilled from, with the keyword-only `mode` probe.
- `pytorch/autograd/dynamic-graph-and-backward.md` — the eager autograd graph that `torch.compile` captures ahead of time.
- `performance/measurement/benchmarking-methodology.md` — warm-up and measurement method in general.
