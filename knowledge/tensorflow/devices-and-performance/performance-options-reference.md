---
schema: knowledge-doc/v1
type: reference
topic: tensorflow/devices-and-performance
status: verified
applies-to: ["TensorFlow 2.22.0 (GPU, mixed-precision and distributed-training guides, last updated 2026-11-05; `set_memory_growth` and `MirroredStrategy` API pages v2.22.0, last updated 2026-12-02)", "Keras 3.16.0 (`loss_scale_optimizer.py` and `trainer.py` at tag v3.16.0; keras.io API pages read 2026-12-16)", "OpenXLA TensorFlow page, last updated 2025-01-11", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16", "GPU lab: TensorFlow 2.22.0 with the and-cuda extra, Keras 3.16.0, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, one NVIDIA GeForce GTX 1650 Ti (no Tensor Cores), 2026-12-19"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [tensorflow, keras, tf-config, environment-variables, dtype-policy, loss-scale-optimizer, jit-compile, xla, tf-distribute, strategies]
derived-from: [tensorflow/devices-and-performance/devices-and-performance-deep-dive.md]
ranked-sources: true
---

# TensorFlow device and performance options: calls, variables, policies, XLA and strategies

## Summary
**TL;DR:** One lookup page for the knobs of TensorFlow 2.22 and Keras 3.16 that decide devices and speed: the `tf.config` device calls and when each may run, the environment variables, the three dtype policies, `LossScaleOptimizer`, the `compile` arguments `jit_compile` and `auto_scale_loss`, the XLA (Accelerated Linear Algebra) entry points, and the `tf.distribute` strategies with their support levels ✅[^gpu][^k-trainer-src][^dist]. The Lookup notes refute seven common misconceptions.
**Use this when:** you need the exact name, default or restriction of one of these options, or want to check a belief about GPU memory, mixed precision, XLA or batch size before relying on it.
**Not this doc:** how placement and memory work → `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md`; how loss scaling and XLA work → `tensorflow/devices-and-performance/mixed-precision-and-xla.md`; how replicas, scope and loss reduction work → `tensorflow/devices-and-performance/distribution-strategies.md`; the steps → `tensorflow/devices-and-performance/configure-gpus-and-memory.md`.

## Scope
TensorFlow 2.22.0 with Keras 3.16.0 as `tf.keras` (the default since TensorFlow 2.16 ✅[^k-migrate]). Names from the TensorFlow guides that belong to Keras 2 (`tf_keras`) are marked "Keras 2". Device behaviour on several GPUs, NCCL (NVIDIA Collective Communication Library) and multi-worker clusters is from the documentation. Two labs are cited only for what they printed: a CPU-only run ("lab") and a run on one GPU without Tensor Cores in WSL2 ("GPU lab"), which took no timings. TPU (Tensor Processing Unit) setup, DTensor and `keras.distribution` are out of scope.

## Catalog

### `tf.config` and `tf.debugging` device calls
| Call | Effect | When it may run | Errors and observations |
|---|---|---|---|
| `tf.config.list_physical_devices('GPU')` | Lists the GPUs the runtime finds ✅[^gpu] | Any time | Lab, no GPU: `[]` ✅[^lab]; GPU lab: `[PhysicalDevice(name='/physical_device:GPU:0', device_type='GPU')]` ✅[^gpulab] |
| `tf.config.list_logical_devices('GPU')` | Lists logical devices, including virtual ones ✅[^gpu] | Any time | Lab, CPU split in two: `['/device:CPU:0', '/device:CPU:1']` ✅[^lab]; GPU lab, one `memory_limit` device: `['/device:GPU:0']` ✅[^gpulab] |
| `tf.config.set_visible_devices(devices, 'GPU')` | Limits TensorFlow to these GPUs ✅[^gpu] | Before GPUs are initialized ✅[^gpu] | `Visible devices cannot be modified after being initialized` ✅[^gpu]; lab, no GPU, after initialization: no error ✅[^lab] |
| `tf.config.experimental.set_memory_growth(device, enable)` | Allocates only as needed; runtime initialization does not take all memory ✅[^gpu][^memgrowth] | Before initialization ✅[^memgrowth] | `ValueError` for an invalid `PhysicalDevice`, `RuntimeError` ("Runtime is already initialized") ✅[^memgrowth]; not on a device with virtual devices ✅[^memgrowth]; same setting across GPUs (guide code comment) ✅[^gpu]; GPU lab: after initialization `RuntimeError: Physical devices cannot be modified after being initialized`, on a device with a logical configuration `ValueError: Cannot set memory growth on device when virtual devices configured` ✅[^gpulab]; memory use per mode: `device-placement-and-gpu-memory.md`, Worked example |
| `tf.config.set_logical_device_configuration(device, [tf.config.LogicalDeviceConfiguration(memory_limit=MB), ...])` | Logical devices on one physical device; `memory_limit` is a hard limit ✅[^gpu] | Before initialization ✅[^gpu] | `Virtual devices cannot be modified after being initialized` ✅[^gpu]; lab: raised as `RuntimeError` ✅[^lab]; GPU lab, `memory_limit=1024`: a 1536 MiB tensor raised `ResourceExhaustedError: ... OOM when allocating tensor` ✅[^gpulab] |
| `tf.config.set_soft_device_placement(True)` | Runs on an existing supported device when the requested one does not exist ✅[^gpu] | Any time (the lab switched it off and on mid-run) ✅[^lab] | Lab: `get_soft_device_placement()` printed `True` before any call; with `False`, `InvalidArgumentError: Could not satisfy device specification` ✅[^lab] |
| `tf.debugging.set_log_device_placement(True)` | Prints every tensor allocation and operation with its device ✅[^gpu] | As the first statement of the program ✅[^gpu] | Example line: `Executing op MatMul in device /job:localhost/replica:0/task:0/device:GPU:0` ✅[^gpu] |
| `with tf.device('/CPU:0'):` | Runs the block's operations on that device ✅[^gpu] | Any time | Missing device: `RuntimeError` `.../device:GPU:2 unknown device` ✅[^gpu] |

### Environment variables
| Variable | Value | Effect |
|---|---|---|
| `CUDA_VISIBLE_DEVICES` | A list of GPUs | The default memory mapping covers the GPUs visible to the process, subject to this variable ✅[^gpu] |
| `TF_FORCE_GPU_ALLOW_GROWTH` | `true` | Turns on memory growth; platform specific ✅[^gpu] |
| `TF_XLA_FLAGS` | `--tf_xla_auto_jit=2` | XLA auto-clustering on GPU ✅[^xla] |
| `TF_XLA_FLAGS` | `"--tf_xla_auto_jit=2 --tf_xla_cpu_global_jit"` | Auto-clustering on CPU as well; experimental on CPU and multi-GPU ✅[^xla] |
| `XLA_FLAGS` | `--xla_dump_to=/tmp/generated` | Dumps the programs XLA generates ✅[^xla] |
| `TF_CONFIG` | JSON with `cluster` and `task` | Cluster description for each worker in multi-worker training ✅[^dist] |
| `TF_USE_LEGACY_KERAS` | `1` | Makes `tf.keras` point to Keras 2 (`tf_keras`, installed separately); must be set before any `import tensorflow` ✅[^k-migrate] |

### Dtype policies (Keras 3.16)
| Policy | Compute dtype | Variable dtype | Loss scaling | Speeds up on |
|---|---|---|---|---|
| `"float32"` | float32 | float32 | None | — (the initial policy ✅[^k-policy]) |
| `"mixed_float16"` | float16 | float32 ✅[^k-policy] | `compile` wraps the optimizer in `LossScaleOptimizer` when `auto_scale_loss=True` ✅[^k-trainer-src]; a custom loop must scale explicitly ✅[^mp] | NVIDIA GPUs, most of all compute capability 7.0 and higher (Tensor Cores) ✅[^mp]; not every such GPU has Tensor Cores: the GTX 1650 Ti is compute capability 7.5 ✅[^nv-cc] and the GTX 16 Series has none ✅[^nv-compare] |
| `"mixed_bfloat16"` | bfloat16 | float32 ✅[^k-policy] | Not needed ✅[^mp] | Cloud TPUs; Intel CPUs with AMX (Advanced Matrix Extensions) from 4th Gen Xeon, TensorFlow 2.12 or later ✅[^mp] |

| How to set it | Keras version | Source |
|---|---|---|
| `keras.config.set_dtype_policy("mixed_float16")` | Keras 3 | ✅[^k-policy] |
| `layers.Dense(10, dtype="float32")` (per-layer override) | Keras 3 | ✅[^k-policy] |
| `tf.keras.mixed_precision.set_global_policy('mixed_float16')`, `tf.keras.mixed_precision.Policy` | Keras 2, as written in the TensorFlow guide | ✅[^mp] |
| `keras.mixed_precision.set_global_policy("mixed_float16")` | Ran on Keras 3.16.0 in the lab | ✅[^lab] |
| `keras.config.set_dtype_policy("mixed_float16")` on a GPU | Ran on Keras 3.16.0 in the GPU lab: `Dense` computed in float16 with a float32 kernel on `GPU:0` | ✅[^gpulab] |

### `keras.optimizers.LossScaleOptimizer` (Keras 3.16)
| Item | Value |
|---|---|
| Signature | `LossScaleOptimizer(inner_optimizer, initial_scale=32768.0, dynamic_growth_steps=2000, name=None, **kwargs)` ✅[^k-lso]; GPU lab, after `compile` and before `fit`: `initial_scale` 32768.0, scale still 32768.0 after 16 `fit` steps ✅[^gpulab] |
| Nonfinite gradient | Scale halved, step skipped ✅[^k-lso] |
| `dynamic_growth_steps` steps with finite gradients | Scale multiplied by 2 ✅[^k-lso-src] |
| `scale_loss(loss)` | Loss × current scale ✅[^k-lso-src] |
| `apply(grads, trainable_variables)` | Divides finite gradients by the scale, then calls the inner optimizer; TensorFlow backend: `ValueError` in a cross-replica context ✅[^k-lso-src] |
| `dynamic=False` | `ValueError`; set `loss_scale_factor` on the inner optimizer for a fixed scale ✅[^k-lso-src] |
| `get_scaled_loss`, `get_unscaled_gradients` | Keras 2 methods used by the TensorFlow guide ✅[^mp]; not defined in the 3.16 class, which has `scale_loss` ✅[^k-lso-src] |

### `model.compile` arguments (Keras 3.16, TensorFlow backend)
| Argument | Default | Effect |
|---|---|---|
| `jit_compile` | `"auto"` ✅[^k-trainer-src] | `"auto"`: no XLA with `run_eagerly=True`, on CPU-only machines or under any `tf.distribute` strategy; otherwise XLA if the model supports it ✅[^k-trainer-src] |
| `jit_compile=True` | — | Turned off with a warning when `run_eagerly=True`, under a multi-replica strategy other than `TPUStrategy`, or when the model does not support XLA ✅[^k-trainer-src] |
| Model supports XLA | — | Not if any layer lacks support, if op determinism is enabled, or for TensorFlow with a GPU on Apple-silicon macOS ✅[^k-trainer-src] |
| `auto_scale_loss` | `True` ✅[^k-trainer-src] | With policy `"mixed_float16"`, wraps the optimizer in `LossScaleOptimizer` unless it already is one ✅[^k-trainer-src]; lab: `LossScaleOptimizer \| inner: SGD` ✅[^lab] |

### XLA entry points
| Entry point | Scope | Behaviour |
|---|---|---|
| `@tf.function(jit_compile=True)` | One function and every function it calls ✅[^xla] | Must compile or raise `errors.InvalidArgumentError`; no functions with non-inferrable dimensions such as `tf.unique` ✅[^xla] (a lab result on 2.22.0: Lookup note 5); recompiles per new shape, dtype or non-tensor argument ✅[^hf-xla]; lab: compiled and returned `8.0` on CPU ✅[^lab]; GPU lab: `8.0` on `GPU:0`, one trace per input shape ✅[^gpulab] |
| `model.compile(jit_compile=True)` | A Keras model ✅[^xla] | Subject to the Keras checks above ✅[^k-trainer-src] |
| Auto-clustering (`TF_XLA_FLAGS`) | Clusters inside `tf.function` code, no code change ✅[^xla] | Experimental on CPU and multi-GPU ✅[^xla] |
| Step function under `MirroredStrategy` or `MultiWorkerMirroredStrategy` | `@tf.function(jit_compile=True)` on the step run by the strategy ✅[^xla] | The custom-loop path; Keras `compile` turns `jit_compile=True` off under a multi-replica strategy ✅[^k-trainer-src] |

### `tf.distribute` strategies
| Strategy | Training | Variables | `fit` | Custom loop |
|---|---|---|---|---|
| `MirroredStrategy` | Synchronous, several GPUs on one machine, one replica per GPU ✅[^dist] | Mirrored on every replica as one `MirroredVariable` ✅[^dist] | Supported ✅[^dist] | Supported ✅[^dist] |
| `TPUStrategy` | Synchronous, same architecture as `MirroredStrategy`, on TPU cores ✅[^dist] | Replicated on each replica ✅[^mirrored] | Supported ✅[^dist] | Supported ✅[^dist] |
| `MultiWorkerMirroredStrategy` | Synchronous across workers, each with possibly several GPUs ✅[^dist] | Copies on each device across all workers ✅[^dist] | Supported ✅[^dist] | Supported ✅[^dist] |
| `tf.distribute.experimental.ParameterServerStrategy` | Workers and parameter servers, driven by a `ClusterCoordinator` ✅[^dist] | On the parameter servers ✅[^dist] | Experimental: no compatibility guarantees ✅[^dist] | Experimental ✅[^dist] |
| `tf.distribute.experimental.CentralStorageStrategy` | Synchronous ✅[^dist] | Not mirrored: on the CPU, operations replicated on all local GPUs; with one GPU, everything on it ✅[^dist] | Experimental ✅[^dist] | Experimental ✅[^dist] |
| `OneDeviceStrategy(device=...)` | One device ✅[^dist] | All on that device ✅[^dist] | — | — |
| Default Strategy (`tf.distribute.get_strategy()` outside any scope) | Pass-through, no distribution ✅[^dist] | Placement unchanged ✅[^dist] | — | — |

### Strategy arguments and helpers
| Name | Value or effect |
|---|---|
| `MirroredStrategy(devices=None, cross_device_ops=None)` | No devices: all available GPUs, else the CPUs (all CPUs count as one device) ✅[^mirrored]; `cross_device_ops` default `NcclAllReduce()`, alternatives `HierarchicalCopyAllReduce`, `ReductionToOneDevice` ✅[^dist] |
| `MultiWorkerMirroredStrategy(communication_options=...)` | `CommunicationImplementation.RING` (RPC-based, CPUs and GPUs), `NCCL` (GPUs only), `AUTO` (TensorFlow chooses) ✅[^dist] |
| `strategy.num_replicas_in_sync` | Number of replicas ✅[^dist]; lab, two logical CPUs: `2` ✅[^lab] |
| `strategy.experimental_distribute_dataset(ds)` | Rebatches a dataset batched by the global batch size to global ÷ replicas ✅[^mirrored]; lab: batch 8 → `[4, 4]` ✅[^lab] |
| `strategy.run(fn, args=...)`, `strategy.reduce(op, value, axis=None)`, `strategy.experimental_local_results(value)` | Run per replica, aggregate, list per-replica results ✅[^dist] |
| `tf.nn.compute_average_loss(per_example_loss, global_batch_size=...)` | Sum ÷ global batch; default denominator `tf.get_strategy().num_replicas_in_sync * tf.shape(per_example_loss)[0]` ✅[^dist]; lab: `[1, 2, 3, 4]` with `global_batch_size=8` → `1.25` ✅[^lab] |
| `tf.nn.scale_regularization_loss(...)` | Scales by `1/num_replicas_in_sync` ✅[^dist] |
| `TF_CONFIG` roles | `chief`, `worker`, `ps`, `evaluator`; no `ps` job except with `ParameterServerStrategy` ✅[^dist] |

## Lookup notes
Seven misconceptions, each refuted:

1. **"TensorFlow uses only the GPU memory it needs."** By default it maps nearly all memory of all visible GPUs, to reduce fragmentation; with memory growth it starts small, but memory once taken is not released ✅[^gpu]. The guide presents a logical device with `memory_limit` as the way to truly bound it, and calls that common practice for local development when the GPU is shared with other applications such as a workstation GUI ✅[^gpu]. One GPU lab run under WSL2 took clearly less than "nearly all" with no setting, for a cause it did not establish ✅[^gpulab]; its numbers are in the Worked example of `device-placement-and-gpu-memory.md`.
2. **"Memory growth can be set at any time."** `set_memory_growth` raises `RuntimeError` once the runtime is initialized ✅[^memgrowth], and the guide's own sample catches the error and only prints `Physical devices cannot be modified after being initialized` ✅[^gpu]. The same freeze applies to logical devices: in the lab, `RuntimeError: Virtual devices cannot be modified after being initialized` ✅[^lab]. Set it before any tensor is allocated or operation executed, or through `TF_FORCE_GPU_ALLOW_GROWTH` ✅[^gpu].
3. **"Mixed precision is always faster and needs no code change."** It speeds up only recent NVIDIA GPUs, Cloud TPUs and recent Intel CPUs; `mixed_float16` on any x86 CPU and `mixed_bfloat16` on CPUs without AMX run significantly slower; a P100 (compute capability 6.0) is not expected to show a significant speed-up ✅[^mp]. On code: a custom loop under `mixed_float16` must use loss scaling explicitly, and the output needs a float32 override ✅[^mp]. A user report on TensorFlow 2.1 with an RTX 2080 Ti saw training almost 10 times slower with NaN (Not a Number) losses; a TensorFlow contributor reproduced the slowness on 2.1 but not on 2.2rc0 ✅[^gh-37130]. Measure: switch the policy back to `float32` and compare time per step, as the guide does ✅[^mp], on a GPU with Tensor Cores; the GPU lab's GTX 1650 Ti has none ✅[^nv-compare], so it measured nothing.
4. **"The output layer can stay float16."** The guide marks a float16 softmax output as INCORRECT: if the tensor from the final softmax to the loss is float16 or bfloat16, numeric issues may occur ✅[^mp]. In the lab, `Activation("softmax")` under `mixed_float16` printed `float16`, and with `dtype='float32'` printed `float32` ✅[^lab].
5. **"XLA always speeds things up."** Compilation costs time and is repeated for each new shape: in Hugging Face's GPT-2 generation test, a prompt one token longer took 6815.0 ms because it triggered tracing again, and new generation options took 9644.2 ms ✅[^hf-xla]. Functions with non-inferrable dimensions fail to compile, and auto-clustering on CPU and multi-GPU is experimental ✅[^xla]. The page's `tf.unique` example is one such function ✅[^xla]; yet on TensorFlow 2.22.0 the lab's function returning `tf.unique(x)`, with `jit_compile=True` added, compiled and ran in the GPU run and in the CPU-only run, its output given the bounded shape `s32[<=3]` ✅[^gpulab]. The page names no version, so its example may be out of date (inference, unconfirmed): test the operation on your version. Set `jit_compile=False` for a model whose operations XLA does not support ✅[^k-migrate].
6. **"`MirroredStrategy` needs no thought about batch size or learning rate."** You typically increase the batch size as you add accelerators and will need to re-tune the learning rate, depending on the model ✅[^dist]. Keeping a single-GPU batch splits it thinner: with 8 GPUs and batch size 8, each GPU receives 1 example per step ✅[^forum-batch]. Linear scaling of the learning rate by `num_replicas_in_sync` appears in a KerasHub example (Rank 3) ✅[^kerashub]; a forum answer (Rank 6) treats any scaling as a heuristic needing experiments ✅[^forum-lr]; the official tutorial only says to tune it ✅[^kfit].
7. **"Batch size means per replica."** Each batch given to `fit` is divided equally among the replicas: a batch of 10 on 2 GPUs gives each 5 examples ✅[^dist]. In the lab, a global batch of 8 on 2 replicas gave `[4, 4]` ✅[^lab]. In a custom loop, `SUM_OVER_BATCH_SIZE` is disallowed because it would divide only by the per-replica batch size ✅[^ctl]; batch the dataset with the global batch size ✅[^kdist] and reduce with `tf.nn.compute_average_loss`.

Reading the tables:
- The TensorFlow guides' code often shows Keras 2 names (`tf.keras.mixed_precision.Policy`, `get_scaled_loss`), and the distributed-training guide's output prints a `tf_keras` History object ✅[^dist][^mp]. Keep TensorFlow 2.22 code on the Keras 3 names in the tables above.
- The Keras migration guide says `jit_compile` is True by default on GPU in Keras 3 ✅[^k-migrate]; the 3.16 source's default is `"auto"`, which also turns XLA off under a `tf.distribute` strategy and on CPU-only machines ✅[^k-trainer-src].
- "Sync strategies" replicate variables only for `MirroredStrategy`, `TPUStrategy` and `MultiWorkerMirroredStrategy`, as the API page names them ✅[^mirrored]; the synchronous `CentralStorageStrategy` keeps variables on the CPU ✅[^dist].

## Takeaways
- Look up a GPU or strategy option's "when it may run" column before placing the call; most device settings must precede the first tensor. [rule-candidate]
- Use the Keras 3 names (`keras.config.set_dtype_policy`, `LossScaleOptimizer.scale_loss`) in TensorFlow 2.22 code, not the guides' Keras 2 names. [rule-candidate]
- Treat `CentralStorageStrategy` and `ParameterServerStrategy` as experimental: no compatibility guarantees.

## Verification status
- Verified: 149 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/out-devices.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_devices.py` (which set the policy with `keras.mixed_precision.set_global_policy`); p30–p32 device calls and errors, p33 `MirroredStrategy` on two logical CPUs and `compute_average_loss`, p34 `mixed_float16` dtypes and `LossScaleOptimizer` after `compile`, p35 `jit_compile=True` on CPU. [^lab]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: TensorFlow 2.22.0 with the `and-cuda` extra, Keras 3.16.0, CPython 3.12.3, Ubuntu 24.04.5 in WSL2, NVIDIA GeForce GTX 1650 Ti; one run each of `gpu_env.py` (g60), `gpu_memory.py` per memory mode (g61–g63), `gpu_xla.py` (g64) and `gpu_mixed_precision.py` (g65); no timing. [^gpulab]
- [CUDA GPU Compute Capability](https://developer.nvidia.com/cuda-gpus) — NVIDIA Developer, 2026. Rank 1. Backs: the GeForce GTX 1650 Ti is in the compute capability 7.5 row. [^nv-cc]
- [Compare Current and Previous GeForce Series of Graphics Cards](https://www.nvidia.com/en-us/geforce/graphics-cards/compare/) — NVIDIA, 2026. Rank 1. Backs: the GTX 16 Series has no Tensor Cores ("-" in the "Tensor Cores (AI)" row). [^nv-compare]
- `tensorflow/devices-and-performance/devices-and-performance-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Use a GPU](https://www.tensorflow.org/guide/gpu?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-05). Rank 1. Backs: device calls, memory modes, environment variables for GPU memory, misconceptions 1–2. [^gpu]
- [tf.config.experimental.set_memory_growth](https://www.tensorflow.org/api_docs/python/tf/config/experimental/set_memory_growth?hl=en) — TensorFlow v2.22.0 API reference, 2026 (last updated 2026-12-02). Rank 1. Backs: memory-growth row, misconception 2. [^memgrowth]
- [Mixed precision](https://www.tensorflow.org/guide/mixed_precision) — TensorFlow guide, 2026 (last updated 2026-11-05). Rank 1. Backs: policies' hardware and loss scaling, Keras 2 names, misconceptions 3–4. [^mp]
- [Distributed training with TensorFlow](https://www.tensorflow.org/guide/distributed_training) — TensorFlow guide, 2026 (last updated 2026-11-05). Rank 1. Backs: strategies table, support levels, arguments and helpers, `TF_CONFIG`, misconceptions 6–7. [^dist]
- [tf.distribute.MirroredStrategy](https://www.tensorflow.org/api_docs/python/tf/distribute/MirroredStrategy?hl=en) — TensorFlow v2.22.0 API reference, 2026 (last updated 2026-12-02). Rank 1. Backs: default devices, which strategies replicate variables, rebatching. [^mirrored]
- [Custom training with tf.distribute.Strategy](https://www.tensorflow.org/tutorials/distribute/custom_training?hl=en) — TensorFlow tutorial, 2026 (last updated 2026-11-05). Rank 1. Backs: misconception 7, `SUM_OVER_BATCH_SIZE`. [^ctl]
- [Distributed training with Keras](https://www.tensorflow.org/tutorials/distribute/keras?hl=en) — TensorFlow tutorial, 2026. Rank 1. Backs: misconception 6, tune the learning rate. [^kfit]
- [XLA: Optimizing Compiler for Machine Learning](https://openxla.org/xla/tf2xla) — OpenXLA Project, 2025 (last updated 2025-01-11). Rank 1. Backs: XLA entry points, `TF_XLA_FLAGS`, `XLA_FLAGS`, misconception 5. [^xla]
- [Mixed precision policy API](https://keras.io/api/mixed_precision/policy/) — Keras, 2026 (source link at tag v3.16.0). Rank 1. Backs: policies, `keras.config.set_dtype_policy`, per-layer override. [^k-policy]
- [Loss Scale Optimizer](https://keras.io/api/optimizers/loss_scale_optimizer/) — Keras, 2026. Rank 1. Backs: signature, defaults, halving. [^k-lso]
- [keras/src/optimizers/loss_scale_optimizer.py at v3.16.0](https://github.com/keras-team/keras/blob/v3.16.0/keras/src/optimizers/loss_scale_optimizer.py) — Keras team, tag v3.16.0. Rank 1. Backs: `scale_loss`, `apply`, doubling, `dynamic=False`. [^k-lso-src]
- [keras/src/trainers/trainer.py at v3.16.0](https://github.com/keras-team/keras/blob/v3.16.0/keras/src/trainers/trainer.py) — Keras team, tag v3.16.0. Rank 1. Backs: `compile` arguments, `jit_compile` resolution and checks. [^k-trainer-src]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras, 2026. Rank 1. Backs: Keras 3 as `tf.keras`, `TF_USE_LEGACY_KERAS`, `jit_compile=False` fix, its default statement. [^k-migrate]
- [Multi-GPU distributed training with TensorFlow](https://keras.io/guides/distributed_training_with_tensorflow/) — Keras (fchollet), 2023. Rank 1. Backs: misconception 7, global batch. [^kdist]
- [Data Parallel Training with KerasHub and tf.distribute](https://keras.io/examples/nlp/data_parallel_training_with_keras_hub/) — Anshuman Mishra, keras.io examples, 2023. Rank 3. Backs: misconception 6, linear scaling. [^kerashub]
- [Faster Text Generation with TensorFlow and XLA](https://huggingface.co/blog/tf-xla-generate) — Hugging Face blog, 2022. Rank 4. Backs: recompilation per shape, misconception 5 timings. [^hf-xla]
- [Half precision training very slow and returning nan loss (issue #37130)](https://github.com/tensorflow/tensorflow/issues/37130) — GitHub issue, tensorflow/tensorflow, 2020. Rank 6. Backs: misconception 3, the 2.1 report. [^gh-37130]
- [Effective learning rate when using tf.distribute.MirroredStrategy (one host, multi-GPU)](https://discuss.ai.google.dev/t/effective-learning-rate-when-using-tf-distribute-mirroredstrategy-one-host-multi-gpu/30686) — Google AI Developers Forum thread, 2024. Rank 6. Backs: misconception 6, learning rate as a heuristic. [^forum-lr]
- [Effective batch size using tf.distribute.MirroredStrategy](https://discuss.ai.google.dev/t/effective-batch-size-using-tf-distribute-mirroredstrategy/31913) — Google AI Developers Forum thread, 2023. Rank 6. Backs: misconception 6, 8 GPUs with batch 8. [^forum-batch]

## Related
- `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md` — placement and memory, explained.
- `tensorflow/devices-and-performance/mixed-precision-and-xla.md` — policies, loss scaling and XLA, explained.
- `tensorflow/devices-and-performance/distribution-strategies.md` — replicas, scope, batch and loss, explained.
- `tensorflow/devices-and-performance/configure-gpus-and-memory.md` — the GPU settings as steps.
- `machine-learning/deep-learning/distributed-training.md` — distributed-training theory.
- `floating-point/binary-formats.md` — float16 and bfloat16.
