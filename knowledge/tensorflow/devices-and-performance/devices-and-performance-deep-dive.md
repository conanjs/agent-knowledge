---
schema: deep-dive/v1
topic: tensorflow/devices-and-performance
status: verified
last-verified: 2026-12-16
applies-to: ["TensorFlow 2.22.0 (API pages marked v2.22.0; guides and tutorials unversioned, tutorial runs printed 2.21.0)", "Keras 3.16.0 (source at tag v3.16.0)", "sources read 2026-12-16"]
last-updated: 2026-12-19
synthesized-into:
  - { path: tensorflow/devices-and-performance/device-placement-and-gpu-memory.md, on: 2026-12-16 }
  - { path: tensorflow/devices-and-performance/mixed-precision-and-xla.md, on: 2026-12-16 }
  - { path: tensorflow/devices-and-performance/distribution-strategies.md, on: 2026-12-16 }
  - { path: tensorflow/devices-and-performance/configure-gpus-and-memory.md, on: 2026-12-16 }
  - { path: tensorflow/devices-and-performance/performance-options-reference.md, on: 2026-12-16 }
tags: [tensorflow, keras, gpu, device-placement, gpu-memory, memory-growth, mixed-precision, loss-scaling, xla, jit-compile, tf-distribute, mirroredstrategy, multiworkermirroredstrategy, parameterserverstrategy]
ranked-sources: true
---

# TensorFlow devices and performance: GPU placement and memory, mixed precision, XLA and distribution strategies

## Summary
**TL;DR:** By default TensorFlow runs an op on the GPU when the op has a GPU kernel and maps nearly all memory of every visible GPU into the process; memory growth and memory limits change that only if they are set before the GPUs are initialized ✅[^tf-gpu]. Mixed precision speeds up only recent NVIDIA GPUs, Cloud TPUs and recent Intel CPUs ✅[^tf-mp]; XLA (Accelerated Linear Algebra) compiles a function again for each new input shape, dtype or non-tensor argument ✅[^hf-xla]; `MirroredStrategy` (and likewise `TPUStrategy` and `MultiWorkerMirroredStrategy`) mirrors the model's variables on every replica and splits each batch across the replicas, while the synchronous `CentralStorageStrategy` keeps variables on the CPU instead ✅[^tf-dist].

**Use this when:** you choose which GPUs a TensorFlow 2.22 program sees and how much memory it takes; you turn on `mixed_float16` or `mixed_bfloat16` in Keras 3.16, with `fit` or a custom loop; you consider `jit_compile=True`; you train on several GPUs or machines with `MirroredStrategy`, `MultiWorkerMirroredStrategy` or `ParameterServerStrategy` and need the batch-size, loss and learning-rate rules.

**Depth:** device names and placement, physical versus logical devices, the three GPU memory modes and when they can be set; dtype policies, loss scaling in `fit` and in a custom loop (Keras 3.16 source), hardware conditions; XLA explicit compilation versus auto-clustering, Keras `jit_compile="auto"`; the strategy family, `strategy.scope()`, global batch and loss reduction; recorded runs from the official guides; seven misconceptions refuted. Not covered: the causes of GPU out-of-memory (OOM) errors beyond the default allocation (no saved source names them), TPUs beyond the strategy map, `tf.function` tracing, `tf.data` and installation.

## 1. Mental model

**The problem.** A training program has to settle four things: which device runs each operation, how much accelerator memory the process may hold, which number format each computation uses, and how work is split over several devices. TensorFlow's defaults settle them for one process that owns one machine; the performance features (mixed precision, XLA, distribution strategies) are opt-in, and each comes with conditions.

**The thesis.**
- Placement and memory are automatic and greedy: an op with both CPU and GPU kernels runs on the GPU, an op with no GPU kernel falls back to the CPU, and TensorFlow maps nearly all GPU memory of all visible GPUs to reduce memory fragmentation ✅[^tf-gpu]. Analogy: a guest who books the whole hotel floor on arrival so their rooms are adjacent, whether or not they will use them.
- Mixed precision (16-bit compute, 32-bit variables, §2.2) and XLA are opt-in; the conditions under which each one helps are listed in §5.2 and §5.3.
- XLA is a compiler whose most important optimization is fusion: several ops become one GPU kernel that keeps intermediate values in registers instead of writing them to memory ✅[^xla-tf2xla].
- `tf.distribute.Strategy` is the TensorFlow API that distributes training across several GPUs, several machines, or TPUs (Tensor Processing Units) ✅[^tf-dist]. Analogy: several cooks each make the same recipe on a slice of the ingredients, then pool their corrections so every copy of the recipe book stays identical.

**Scope.** TensorFlow 2.22 with Keras 3.16. From TensorFlow 2.16, `pip install tensorflow` installs Keras 3, and `tf.keras` is Keras 3 by default ✅[^k-migrate]. Several official TensorFlow guides still show older `tf.keras` (Keras 2) names; §6.9 says which names hold. The theory of loss scaling, all-reduce and data parallelism is in the linked `machine-learning/` docs (see Related) and is not repeated here.

## 2. Concept architecture

### 2.1 Devices and memory modes
Devices are named by strings: `"/device:CPU:0"` is the CPU, `"/GPU:0"` the first GPU visible to TensorFlow, and `"/job:localhost/replica:0/task:0/device:GPU:1"` the fully qualified name of the second. `tf.config.list_physical_devices('GPU')` lists the GPUs the runtime finds; `tf.config.set_logical_device_configuration` creates logical (virtual) devices on a physical GPU, listed by `tf.config.list_logical_devices('GPU')`; `tf.config.set_visible_devices` restricts which GPUs TensorFlow uses; `tf.config.set_soft_device_placement(True)` falls back to an existing supported device when the requested one does not exist ✅[^tf-gpu].

GPU memory has three modes: the default (nearly all memory of all visible GPUs, subject to `CUDA_VISIBLE_DEVICES`); memory growth, through `tf.config.experimental.set_memory_growth` or the environment variable `TF_FORCE_GPU_ALLOW_GROWTH=true`, which the guide calls platform specific; and a hard limit, a virtual GPU with a `memory_limit`, which truly bounds the memory the process can use ✅[^tf-gpu].

### 2.2 Dtype policy and loss scaling
A **dtype policy** sets a layer's computation dtype and variable dtype. Every layer has one; a layer's `dtype` argument overrides it, and `keras.config.set_dtype_policy` sets the global one. `"mixed_float16"` and `"mixed_bfloat16"` make the compute dtype float16 or bfloat16 and keep the variable dtype float32 ✅[^k-policy]. (float16 is TensorFlow's name for IEEE binary16; see Related for both formats.)

**`keras.optimizers.LossScaleOptimizer`** wraps another optimizer and applies dynamic loss scaling: it multiplies the loss by the loss scale so intermediate float16 gradients do not underflow, and divides the final gradients back ✅[^k-lso]. Analogy: weighing a feather together with a known heavy weight, then subtracting the weight.

### 2.3 XLA entry points
Explicit compilation with `tf.function(jit_compile=True)` gives fine-grained control over which functions are compiled (a function is also compiled when a function in its call stack has `jit_compile=True`), and Keras models take `jit_compile=True` in `model.compile`; auto-clustering instead finds clusters (connected subgraphs) inside TensorFlow functions that XLA can compile, with no code changes ✅[^xla-tf2xla].

### 2.4 The strategy family

| Strategy | Training style | Where variables live |
|---|---|---|
| `MirroredStrategy` | Synchronous, several GPUs on one machine, one replica per GPU | Mirrored on every replica, forming one `MirroredVariable` |
| `TPUStrategy` | Synchronous, like `MirroredStrategy`, on TPU cores | (out of scope) |
| `MultiWorkerMirroredStrategy` | Synchronous across several workers, each with possibly several GPUs | Copies on each device across all workers |
| `tf.distribute.experimental.ParameterServerStrategy` | Workers and parameter servers, driven by a coordinator (`tf.distribute.experimental.coordinator.ClusterCoordinator`) | On the parameter servers |
| `tf.distribute.experimental.CentralStorageStrategy` | Synchronous | On the CPU, with ops replicated on all local GPUs; with only one GPU, variables and ops are all placed on that GPU |
| `OneDeviceStrategy` / Default Strategy | One specified device / a pass-through with no distribution | |

All rows: ✅[^tf-dist]. The guide's two axes: synchronous training aggregates gradients at each step (typically via all-reduce), asynchronous training updates variables independently (typically via parameter servers); multi-worker setups give each worker the cluster through the `TF_CONFIG` environment variable; `MirroredStrategy` creates one **replica** per GPU device and mirrors each model variable across all replicas, `strategy.num_replicas_in_sync` gives the number of replicas, and the global batch is the per-replica batch times that number ✅[^tf-dist].

## 3. How it works

### 3.1 Placement
The runtime picks the GPU for an op with a GPU kernel and the CPU otherwise; inside `with tf.device('/CPU:0'):` ops run on that device, an op outside any device context gets a device chosen by the runtime, which copies tensors between devices if required, and a request for a device that does not exist raises `RuntimeError` (`.../device:GPU:2 unknown device`) ✅[^tf-gpu].

### 3.2 GPU memory lifecycle
1. With no setting, initialization maps nearly all memory of every visible GPU; with memory growth the process starts with very little and extends its GPU memory region as needed, and that memory is not released, because releasing can fragment memory; with a logical device configuration it gets a hard limit ✅[^tf-gpu].
2. If memory growth is enabled for a physical device, runtime initialization does not allocate all memory on it; after initialization, `set_memory_growth` raises `RuntimeError` ("Runtime is already initialized") ✅[^tf-memgrowth].

### 3.3 Mixed precision, step by step
1. Each layer casts its floating-point inputs to its compute dtype, so a `mixed_float16` layer outputs float16, and its float32 variables are cast to float16 when it is called; a layer given `dtype='float32'` computes in float32 ✅[^tf-mp].
2. In `fit`, loss scaling comes from `compile`: if `auto_scale_loss` is `True` (the default) and the model's dtype policy is `"mixed_float16"`, Keras 3.16 wraps the optimizer in a `LossScaleOptimizer`, unless it already is one ✅[^k-trainer-src]. `mixed_bfloat16` does not meet that condition, and the TensorFlow guide says bfloat16 needs no loss scaling ✅[^tf-mp].
3. On a step with a nonfinite gradient the `LossScaleOptimizer` halves the loss scale and skips the step; after `dynamic_growth_steps` steps with finite gradients it doubles the scale ✅[^k-lso].
4. In Keras 3.16 the loss is multiplied by the scale with `scale_loss(loss)`, and `apply` divides finite gradients by the scale before passing them to the inner optimizer ✅[^k-lso-src].

### 3.4 XLA compilation
1. `jit_compile=True` has must-compile semantics: either the whole function compiles with XLA or `errors.InvalidArgumentError` is raised; functions whose tensor dimensions cannot be inferred without running them (such as `tf.unique`) do not compile; a function is compiled if at least one function in its call stack has `jit_compile=True` ✅[^xla-tf2xla].
2. The compiled binary can be reused for calls with the same tensor shapes and dtypes and the same non-tensor arguments; a different shape, dtype or non-tensor argument triggers a new, costly compilation ✅[^hf-xla].
3. In Keras 3.16, `compile(jit_compile="auto")` resolves, with the TensorFlow backend, to no XLA when `run_eagerly=True`, on CPU-only machines and whenever a `tf.distribute` strategy is in use, and otherwise to XLA if the model supports it ✅[^k-trainer-src].

### 3.5 A synchronous strategy step
1. Variables created inside `strategy.scope()` are intercepted: synchronous strategies replicate them on each replica, `ParameterServerStrategy` creates them on the parameter servers ✅[^tf-mirrored].
2. The input is split: with `fit` and `compile`, Keras handles the distribution itself; in a custom loop, `experimental_distribute_dataset` rebatches a dataset batched by the global batch size into batches of global size divided by the number of replicas ✅[^tf-mirrored].
3. Each replica computes its loss and gradients; `tf.nn.compute_average_loss` sums the per-example losses and divides by the global batch size, because the gradients are then summed across replicas; `apply_gradients` called inside a strategy scope does that sum over all replicas; `MirroredStrategy` uses NCCL (NVIDIA Collective Communication Library) all-reduce by default ✅[^tf-dist].
4. For parameter-server training, the coordinator creates resources, dispatches training tasks, writes checkpoints and handles task failures ✅[^tf-dist].

## 4. Worked examples

### 4.1 Placement log and the default memory map
The GPU guide multiplies a 2×3 by a 3×2 matrix with `tf.debugging.set_log_device_placement(True)`; the log shows `Executing op MatMul in device /job:localhost/replica:0/task:0/device:GPU:0`, the result is `[[22. 28.] [49. 64.]]`, and the same run logs `Created device .../device:GPU:0 with 13638 MB memory` for a Tesla T4 of compute capability 7.5 ✅[^tf-gpu]. (Reading this log as the default memory mapping of §3.2 is this doc's interpretation.)

### 4.2 Bounding memory and faking two GPUs
```python
gpus = tf.config.list_physical_devices('GPU')
tf.config.set_logical_device_configuration(
    gpus[0],
    [tf.config.LogicalDeviceConfiguration(memory_limit=1024),
     tf.config.LogicalDeviceConfiguration(memory_limit=1024)])
```
The guide uses one `memory_limit=1024` entry to restrict TensorFlow to 1 GB on the first GPU, and two entries to create two 1 GB virtual GPUs for testing multi-GPU code on one GPU ✅[^tf-gpu].

### 4.3 A `mixed_float16` model with a float32 output
With the global policy `mixed_float16`, the guide prints `Compute dtype: float16` and `Variable dtype: float32`; `Dense(10, activation='softmax')` gives a float16 output (marked INCORRECT), while `Dense(10)` followed by `Activation('softmax', dtype='float32')` gives float32; trained with `fit(batch_size=8192)` for 5 epochs, the first epoch takes 130 ms/step, later ones 68–69 ms/step, and test accuracy is 0.914 ✅[^tf-mp]. In Keras 3 names the policy line is `keras.config.set_dtype_policy("mixed_float16")` ✅[^k-policy].

### 4.4 A Keras 3.16 custom step with loss scaling
A sketch assembled from the v3.16.0 source (not a recorded run):
```python
optimizer = keras.optimizers.LossScaleOptimizer(keras.optimizers.RMSprop())
with tf.GradientTape() as tape:
    loss = loss_fn(y, model(x))
    scaled_loss = optimizer.scale_loss(loss)
grads = tape.gradient(scaled_loss, model.trainable_variables)
optimizer.apply(grads, model.trainable_variables)  # unscales; skips the step on Inf/NaN
```
It relies on `scale_loss` and on `apply`, which unscales the gradients itself; with the TensorFlow backend, `apply` raises `ValueError` if it is called in a cross-replica context ✅[^k-lso-src].

### 4.5 XLA: a compiled training step, and what compilation costs
The OpenXLA tutorial trains one `Dense(10)` layer on MNIST in batches of 100 for 1000 steps inside `@tf.function(jit_compile=True)`; the log says `Compiled cluster using XLA!` and the accuracy is 0.8789, with no timing reported ✅[^xla-jit]. A Hugging Face measurement on a 3090 (the post says only "a 3090 was used here"): a GPT-2 next-token function took 48.8 ms eagerly, 3951.0 ms on its first XLA call and 1.6 ms on the second; for `max_plus_constant`, the first call took 520.4 ms, a same-shape call 0.6 ms, and calls with a new dtype, shape or non-tensor argument 24.9–27.1 ms each ✅[^hf-xla].

### 4.6 `MirroredStrategy` with a custom loop (4 GPUs)
The tutorial sets `BATCH_SIZE_PER_REPLICA = 64` and `GLOBAL_BATCH_SIZE = BATCH_SIZE_PER_REPLICA * strategy.num_replicas_in_sync`, so a batch of 256 gives each of 4 replicas 64 examples; each replica divides its summed prediction loss by `GLOBAL_BATCH_SIZE` and its regularization losses by `num_replicas_in_sync`; the run logs an NCCL all-reduce over 4 devices and ends epoch 10 at 91.72 % train and 90.02 % test accuracy on Fashion MNIST ✅[^tf-ctl].

### 4.7 `MirroredStrategy` with `fit` (4 GPUs)
The Keras tutorial uses `BATCH_SIZE = BATCH_SIZE_PER_REPLICA * strategy.num_replicas_in_sync` with 64 per replica, builds and compiles the model inside `strategy.scope()`, and calls `fit` as usual; epoch 1 runs 235 steps at about 10–11 ms/step with accuracy 0.9065, and the notebook printed TensorFlow `2.21.0` ✅[^tf-kfit].

## 5. Reference & invariants

### 5.1 Device and memory configuration

| Rule or value | Source |
|---|---|
| Visible devices, memory growth and virtual devices must be set before GPUs have been initialized; afterwards the guide shows `Visible devices cannot be modified after being initialized`, `Physical devices cannot be modified after being initialized` and `Virtual devices cannot be modified after being initialized`; memory growth currently needs to be the same across GPUs (code comment) | ✅[^tf-gpu] |
| `tf.config.experimental.set_memory_growth(device, enable)` raises `ValueError` for an invalid `PhysicalDevice` and `RuntimeError` when the runtime is already initialized; memory growth cannot be configured on a physical device with virtual devices configured (v2.22.0 API page) | ✅[^tf-memgrowth] |

### 5.2 Mixed precision

| Rule or value | Source |
|---|---|
| NVIDIA GPUs of compute capability 7.0 or higher gain most (Tensor Cores), older GPUs get no math speedup but possible memory and bandwidth savings; Intel CPUs from the 4th Gen Xeon (Sapphire Rapids) gain most from bfloat16 via AMX instructions, which requires TensorFlow 2.12 or later; for TPUs and CPUs the `mixed_bfloat16` policy should be used instead | ✅[^tf-mp] |
| A softmax at the end of the model should be float32, and whatever the model ends in, the output should be float32; Tensor Cores require certain tensor dimensions to be a multiple of 8 | ✅[^tf-mp] |
| `keras.optimizers.LossScaleOptimizer(inner_optimizer, initial_scale=32768.0, dynamic_growth_steps=2000, name=None, **kwargs)` | ✅[^k-lso] |
| `dynamic=False` raises `ValueError`; for a fixed scale, set `loss_scale_factor` on the inner optimizer | ✅[^k-lso-src] |

### 5.3 XLA

| Rule or value | Source |
|---|---|
| Auto-clustering on GPU: `TF_XLA_FLAGS=--tf_xla_auto_jit=2`; on CPU also `--tf_xla_cpu_global_jit`; auto-clustering on CPU and multi-GPU is experimental; in TF2 only code inside `tf.function` is clustered | ✅[^xla-tf2xla] |
| `compile` defaults `jit_compile="auto"` and `auto_scale_loss=True`; an explicit `jit_compile=True` with a multi-replica `tf.distribute` strategy other than `TPUStrategy`, or with `run_eagerly=True`, is turned off with a warning; a model does not support XLA if any layer lacks support, if op determinism is enabled (TensorFlow backend), or for TensorFlow with a GPU on Apple-silicon macOS | ✅[^k-trainer-src] |
| Unsupported ops can fail with `Detected unsupported operations when trying to compile graph ... on XLA_GPU_JIT`; the fix is `jit_compile=False` in `compile` or on the model | ✅[^k-migrate] |

### 5.4 Distribution

| Rule or value | Source |
|---|---|
| `MirroredStrategy(devices=None, cross_device_ops=None)`: with no devices it uses all available GPUs, or the CPUs if none (all CPUs count as one device); `cross_device_ops` defaults to `NcclAllReduce()`. Anything that creates variables that should be distributed must be called in `strategy.scope()`, and Models, Optimizers and Metrics should always be initialized in it; `model.compile`, `fit`, `evaluate`, `predict` and `save` can be called inside or outside the scope, but a plain `model(...)` call does not enter the captured scope | ✅[^tf-mirrored] |
| `MultiWorkerMirroredStrategy` communication: `RING` (RPC-based, CPUs and GPUs), `NCCL` (GPUs only), `AUTO`. `TF_CONFIG` holds `cluster` and `task`; valid roles are `chief`, `worker`, `ps`, `evaluator`, and there should be no `ps` job except when using `ParameterServerStrategy`. `fit` and custom loops are Supported for `MirroredStrategy`, `TPUStrategy` and `MultiWorkerMirroredStrategy`, and have Experimental support (no compatibility guarantees) for `CentralStorageStrategy` and `ParameterServerStrategy` | ✅[^tf-dist] |
| `tf.nn.compute_average_loss` default denominator: `tf.get_strategy().num_replicas_in_sync * tf.shape(per_example_loss)[0]`; override it with `global_batch_size=` | ✅[^tf-dist] |
| A custom loop using `tf.keras.losses` classes must set the reduction to `NONE` or `SUM`; `AUTO` and `SUM_OVER_BATCH_SIZE` are disallowed outside `Model.fit` | ✅[^tf-ctl] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "TensorFlow uses only the GPU memory it needs"
**False.** By default TensorFlow maps nearly all GPU memory of all visible GPUs into the process, and even with memory growth on, memory once taken is not released ✅[^tf-gpu]. **Harm and what to do instead:** memory growth does not bound the process; to truly bound the GPU memory available to TensorFlow, give the GPU a logical device with a hard `memory_limit`, which the guide calls common practice for local development when the GPU is shared with other applications such as a workstation GUI ✅[^tf-gpu].

### 6.2 Misconception: "memory growth can be set at any time"
**False.** `set_memory_growth` raises `RuntimeError` once the runtime is initialized ✅[^tf-memgrowth]. **Harm and what to do instead:** the call raises instead of applying the setting, and the guide's own sample catches the `RuntimeError` and only prints `Physical devices cannot be modified after being initialized`; set memory growth before allocating any tensors or executing any ops, or set the environment variable `TF_FORCE_GPU_ALLOW_GROWTH` to true ✅[^tf-gpu].

### 6.3 Misconception: "mixed precision is always faster and needs no code change"
**False on speed.** It runs on most hardware but speeds up only recent NVIDIA GPUs, Cloud TPUs and recent Intel CPUs. **Harm:** `mixed_float16` on any x86 CPU and `mixed_bfloat16` on CPUs without AMX run significantly slower, a P100 (compute capability 6.0) is not expected to show a significant speedup, and on GPUs of compute capability 8.0 or more the guide's toy model likely shows no gain because TensorFloat-32 automatically uses lower-precision math in certain float32 ops such as `tf.linalg.matmul` ✅[^tf-mp]. A user report on TensorFlow 2.1 with an RTX 2080 Ti saw training almost 10 times slower and returning NaN; a TensorFlow contributor reproduced the slowness on 2.1 but not on 2.2rc0 ✅[^gh-37130].
**False on code.** A custom training loop with `mixed_float16` must explicitly use loss scaling, and the output layer needs a float32 override (§6.4). **Instead:** check the hardware first, and measure by setting the policy back to `float32` and comparing the time per step, as the guide does ✅[^tf-mp].

### 6.4 Misconception: "the output layer can stay float16"
**False.** The guide marks a float16 softmax output as INCORRECT: if the tensor flowing from the final softmax to the loss is float16 or bfloat16, numeric issues may occur, while a float16 softmax in the middle of a model is fine. **Harm:** numeric issues in the loss, per the guide; no saved source quantifies them. **Instead:** split the last layer into a `Dense` logits layer and `Activation('softmax', dtype='float32')`, and cast any other output with `Activation('linear', dtype='float32')` ✅[^tf-mp].

### 6.5 Misconception: "XLA always speeds things up"
**False.** Compilation has a cost, paid again for each new shape: in Hugging Face's GPT-2 generation test, a prompt one token longer triggered tracing again and took 6815.0 ms, new generation options took 9644.2 ms, and padding inputs to a multiple of a length (`pad_to_multiple_of`) limits the number of shapes ✅[^hf-xla]. **Harm:** besides the slow calls, functions with non-inferrable dimensions fail to compile, and auto-clustering on CPU and multi-GPU is experimental ✅[^xla-tf2xla]. **Instead:** keep shapes few, and set `jit_compile=False` for a model whose ops XLA does not support ✅[^k-migrate].

### 6.6 Misconception: "`MirroredStrategy` needs no thought about batch size or learning rate"
**False.** You typically increase the batch size as you add accelerators, and you will need to re-tune the learning rate, depending on the model ✅[^tf-dist]. **Harm:** keeping the single-GPU batch splits it thinner: with 8 GPUs and batch size 8, each GPU receives 1 example per step ✅[^forum-batch]. **Instead:** scale the global batch with `num_replicas_in_sync` (§4.6, §4.7) and re-tune the learning rate (§6.8).

### 6.7 Misconception: "batch size means per replica"
**False.** Each batch given to `fit` is divided equally among the replicas: a batch of 10 on 2 GPUs gives each 5 examples ✅[^tf-dist]. **Harm:** the per-replica batch is the configured batch divided by the replica count (the 8-GPU case above), and in a custom loop a loss averaged over the per-replica batch misses the division by the number of replicas: `SUM_OVER_BATCH_SIZE` is disallowed because it would divide only by the per-replica batch size and leave the division by the number of replicas to the user, which might be easy to miss ✅[^tf-ctl]. **Instead:** batch the dataset with the global batch size ✅[^k-dist], and reduce the loss with `tf.nn.compute_average_loss` (§3.5).

### 6.8 How to change the learning rate with more replicas
The Rank 1 tutorial governs: for larger datasets, more data per step allows a larger learning rate, within the limits of the model and dataset, and you use the largest batch that fits GPU memory and tune the learning rate accordingly ✅[^tf-kfit]. Two other positions hold only as heuristics:
- The KerasHub example (Rank 3) multiplies both the batch size and the learning rate linearly by `num_replicas_in_sync`, and prints a learning rate of about 0.0002 for 1e-4 on 2 replicas ✅[^k-hub]. It is one recipe; no official page states it as a rule.
- A Google AI Developers Forum answer (Rank 6) says to start from the single-GPU learning rate and treat scaling as a heuristic that needs experiments ✅[^forum-lr].

### 6.9 Keras 2 names in the TensorFlow guides
- The TensorFlow mixed-precision guide uses `tf.keras.mixed_precision.Policy`, `set_global_policy`, and a custom loop with `get_scaled_loss` and `get_unscaled_gradients` ✅[^tf-mp]; the distributed-training guide's output prints a `tf_keras` History object ✅[^tf-dist], which shows that guide ran on Keras 2 (`tf_keras`).
- Since TensorFlow 2.16, `tf.keras` is Keras 3 by default, and keeping Keras 2 takes installing `tf_keras` and setting `TF_USE_LEGACY_KERAS=1` before any `import tensorflow` ✅[^k-migrate]. The Keras 3.16 `LossScaleOptimizer` source defines `scale_loss` (no `get_scaled_loss`), and its `apply` unscales the gradients ✅[^k-lso-src]. The guide's `get_scaled_loss` and `get_unscaled_gradients` calls therefore do not match the Keras 3.16 class that `tf.keras` resolves to by default in TensorFlow 2.22; use the §4.4 pattern instead.

### 6.10 Defaults described more loosely elsewhere
- The Keras migration guide says `jit_compile` is True by default on GPU in Keras 3 ✅[^k-migrate]. In the 3.16 source the default is `"auto"`, which turns XLA off under a `tf.distribute` strategy, on CPU-only machines and for unsupported models (§3.4, §5.3).
- The OpenXLA page says XLA:GPU works with `MirroredStrategy` or `MultiWorkerMirroredStrategy` by annotating the step function with `jit_compile=True` ✅[^xla-tf2xla]. That is the custom-loop path (`strategy.run`); Keras `compile` turns `jit_compile=True` off under a multi-replica strategy (§5.3).

### 6.11 Other edge cases
- **Variables outside the scope:** a variable created outside `strategy.scope()` is not distributed and may have performance implications ✅[^tf-mirrored].
- **Short last batches:** batches shorter than the global batch create corner cases; the tutorial suggests `Dataset.repeat().batch()` with epochs counted in steps, or `batch(drop_remainder=True)`; before TensorFlow 2.13 a fixed `global_batch_size=` was also needed to avoid NaNs when a replica got an empty batch ✅[^tf-ctl].
- **Skipped first steps and OOM headroom:** the `LossScaleOptimizer` will likely skip the first few steps while the high initial loss scale settles, which the guide says does not affect training quality; and for many real-world models, mixed precision lets you double the batch size without running out of memory, because float16 tensors take half the memory ✅[^tf-mp].

## References
- [Use a GPU](https://www.tensorflow.org/guide/gpu?hl=en) — TensorFlow, read 2026-12-16. Rank 1. Backs: placement, memory modes, initialization errors (§1–§6). [^tf-gpu]
- [tf.config.experimental.set_memory_growth](https://www.tensorflow.org/api_docs/python/tf/config/experimental/set_memory_growth?hl=en) — TensorFlow v2.22.0 API reference, read 2026-12-16. Rank 1. Backs: §3.2, §5.1, §6.2. [^tf-memgrowth]
- [Mixed precision](https://www.tensorflow.org/guide/mixed_precision) — TensorFlow, read 2026-12-16. Rank 1. Backs: §3.3, §4.3, §5.2, §6.3, §6.4, §6.9, §6.11. [^tf-mp]
- [Distributed training with TensorFlow](https://www.tensorflow.org/guide/distributed_training) — TensorFlow, read 2026-12-16. Rank 1. Backs: §1, §2.4, §3.5, §5.4, §6.6, §6.7, §6.9. [^tf-dist]
- [tf.distribute.MirroredStrategy](https://www.tensorflow.org/api_docs/python/tf/distribute/MirroredStrategy?hl=en) — TensorFlow v2.22.0 API reference, read 2026-12-16. Rank 1. Backs: §3.5, §5.4, §6.11. [^tf-mirrored]
- [Custom training with tf.distribute.Strategy](https://www.tensorflow.org/tutorials/distribute/custom_training?hl=en) — TensorFlow, read 2026-12-16. Rank 1. Backs: §4.6, §5.4, §6.7, §6.11. [^tf-ctl]
- [Distributed training with Keras](https://www.tensorflow.org/tutorials/distribute/keras?hl=en) — TensorFlow, read 2026-12-16. Rank 1. Backs: §4.7, §6.8. [^tf-kfit]
- [XLA: Optimizing Compiler for Machine Learning](https://openxla.org/xla/tf2xla) — OpenXLA Project, read 2026-12-16. Rank 1. Backs: §1, §2.3, §3.4, §5.3, §6.5, §6.10. [^xla-tf2xla]
- [Use XLA with tf.function](https://openxla.org/xla/tf2xla/tutorials/jit_compile) — OpenXLA Project, read 2026-12-16. Rank 1. Backs: §4.5. [^xla-jit]
- [Mixed precision policy API](https://keras.io/api/mixed_precision/policy/) — Keras, read 2026-12-16 (source link at tag v3.16.0). Rank 1. Backs: §2.2, §4.3. [^k-policy]
- [Loss Scale Optimizer](https://keras.io/api/optimizers/loss_scale_optimizer/) — Keras, read 2026-12-16. Rank 1. Backs: §2.2, §3.3, §5.2. [^k-lso]
- [keras/src/optimizers/loss_scale_optimizer.py at v3.16.0](https://github.com/keras-team/keras/blob/v3.16.0/keras/src/optimizers/loss_scale_optimizer.py) — Keras team, tag v3.16.0, read 2026-12-16. Rank 1. Backs: §3.3, §4.4, §5.2, §6.9. [^k-lso-src]
- [keras/src/trainers/trainer.py at v3.16.0](https://github.com/keras-team/keras/blob/v3.16.0/keras/src/trainers/trainer.py) — Keras team, tag v3.16.0, read 2026-12-16. Rank 1. Backs: §3.3, §3.4, §5.3. [^k-trainer-src]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras, read 2026-12-16. Rank 1. Backs: §1, §5.3, §6.5, §6.9, §6.10. [^k-migrate]
- [Multi-GPU distributed training with TensorFlow](https://keras.io/guides/distributed_training_with_tensorflow/) — Keras (fchollet), 2023. Rank 1. Backs: §6.7. [^k-dist]
- [Data Parallel Training with KerasHub and tf.distribute](https://keras.io/examples/nlp/data_parallel_training_with_keras_hub/) — Anshuman Mishra, keras.io examples, 2023. Rank 3. Backs: §6.8. [^k-hub]
- [Faster Text Generation with TensorFlow and XLA](https://huggingface.co/blog/tf-xla-generate) — Hugging Face blog, 2022. Rank 4. Backs: Summary, §3.4, §4.5, §6.5. [^hf-xla]
- [Half precision training very slow and returning nan loss (issue #37130)](https://github.com/tensorflow/tensorflow/issues/37130) — GitHub issue, tensorflow/tensorflow, 2020. Rank 6. Backs: §6.3. [^gh-37130]
- [Effective learning rate when using tf.distribute.MirroredStrategy (one host, multi-GPU)](https://discuss.ai.google.dev/t/effective-learning-rate-when-using-tf-distribute-mirroredstrategy-one-host-multi-gpu/30686) — Google AI Developers Forum thread, 2024. Rank 6. Backs: §6.8. [^forum-lr]
- [Effective batch size using tf.distribute.MirroredStrategy](https://discuss.ai.google.dev/t/effective-batch-size-using-tf-distribute-mirroredstrategy/31913) — Google AI Developers Forum thread, 2023. Rank 6. Backs: §6.6. [^forum-batch]

## Related
- [Mixed precision and memory saving](../../machine-learning/deep-learning/mixed-precision-and-memory-saving.md) — why float16 gradients underflow and how loss scaling works in general.
- [Distributed training](../../machine-learning/deep-learning/distributed-training.md) — data parallelism, all-reduce and the other collectives, sharded, tensor and pipeline parallelism.
- [Binary floating-point formats](../../floating-point/binary-formats.md) — binary16 (float16) and bfloat16, range and precision.
- [IEEE 754 deep dive](../../floating-point/ieee-754-deep-dive.md) — the standard behind the formats.
- [Accelerator data and cost](../../performance/accelerator-data-and-cost.md) — accelerator cost and data movement in general.
