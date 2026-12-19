---
schema: topic-index/v1
kind: subtopic
topic: tensorflow/devices-and-performance
last-updated: 2026-12-19
---

# TensorFlow devices and performance

How TensorFlow 2.22 with Keras 3.16 places operations on devices and takes GPU memory, how the Keras dtype policies, loss scaling and XLA (Accelerated Linear Algebra) compilation speed training up and under which conditions, and how `tf.distribute` strategies split batches, variables and losses across replicas. Two labs back these docs: a CPU-only run, and one run on a single GeForce GTX 1650 Ti in WSL2 that checked the GPU memory modes, `mixed_float16` dtypes and loss scale, and XLA on the GPU. That card has no Tensor Cores and the run took no timings, so GPU speed-ups and multi-GPU behaviour come from the official documentation. Not covered: installing a GPU build (see `tensorflow/install-and-versions/`), `tf.function` tracing (see `tensorflow/core/`), input pipelines (see `tensorflow/data/`), TPU setup, DTensor and `keras.distribution`, and the causes of GPU out-of-memory errors beyond the default allocation.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [device-placement-and-gpu-memory.md](device-placement-and-gpu-memory.md) | concept | Device names, physical and logical devices, placement and soft placement, the default GPU memory map, memory growth versus a hard limit, and why settings fail after initialization; lab run on two logical CPUs | verified |
| [mixed-precision-and-xla.md](mixed-precision-and-xla.md) | concept | Dtype policies (compute versus variable dtype), what stays float32, loss scaling under `fit` and in a Keras 3.16 custom loop, when mixed precision helps; XLA fusion, `jit_compile=True`, recompilation per shape and Keras `"auto"` | verified |
| [distribution-strategies.md](distribution-strategies.md) | concept | The strategy family, replicas, `strategy.scope()`, global versus per-replica batch, `compute_average_loss`, `fit` versus a custom loop, learning-rate and short-batch edge cases; lab `MirroredStrategy` over two logical CPUs | verified |
| [configure-gpus-and-memory.md](configure-gpus-and-memory.md) | how-to | List and restrict GPUs, turn on memory growth or set a memory limit, log placement, with checks and a troubleshooting table for after-initialization errors, missing GPUs and out-of-memory | verified |
| [performance-options-reference.md](performance-options-reference.md) | reference | Tables of `tf.config` device calls, environment variables, dtype policies, `LossScaleOptimizer`, `compile` arguments, XLA entry points and strategies; seven misconceptions refuted | verified |
| [devices-and-performance-deep-dive.md](devices-and-performance-deep-dive.md) | deep-dive | GPU placement and memory, mixed precision, XLA and distribution strategies end to end, with the official guides' recorded runs; synthesized into the five docs above | verified |

## References
- [Use a GPU](https://www.tensorflow.org/guide/gpu?hl=en) — TensorFlow, living. Backs: subtopic scope (devices and memory).
- [Distributed training with TensorFlow](https://www.tensorflow.org/guide/distributed_training) — TensorFlow, living. Backs: subtopic scope (strategies).

## Related
- `tensorflow/core/` — tensors, variables and `tf.function`, which placement and XLA act on.
- `tensorflow/keras/` — models, `compile` and `fit`.
- `tensorflow/data/` — input pipelines that feed the replicas.
- `tensorflow/install-and-versions/` — which platforms have GPU support.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — mixed-precision theory.
- `machine-learning/deep-learning/distributed-training.md` — distributed-training theory.
