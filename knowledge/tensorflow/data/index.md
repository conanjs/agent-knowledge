---
schema: topic-index/v1
kind: subtopic
topic: tensorflow/data
last-updated: 2026-12-16
---

# TensorFlow `tf.data` input pipelines

How TensorFlow 2.22 feeds a model with `tf.data`: sources and transformations with their defaults, why the order of `shuffle`, `batch`, `repeat`, `cache`, `map` and `prefetch` changes the data a model sees, determinism and autotuning options, and how to find and fix a slow input pipeline with the Profiler. Not covered: the `tf.data` service and per-replica sharding (see `tensorflow/devices-and-performance/`), Keras preprocessing layers and `fit` (see `tensorflow/keras/`), `tf.function` internals (see `tensorflow/core/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [input-pipeline-order.md](input-pipeline-order.md) | concept | A pipeline as a chain of datasets acting on elements; the official order of steps and the reason for each; lab runs of shuffle/batch, buffer size, reshuffling, cache with random maps, repeat/shuffle | verified |
| [dataset-transformations.md](dataset-transformations.md) | reference | 2.22 signatures, defaults and unset behaviour of sources, `shuffle`, `batch`, `padded_batch`, `repeat`, `cache`, `prefetch`, `map`, `interleave`, `AUTOTUNE`, `tf.data.Options`, determinism, cardinality; six misconceptions refuted | verified |
| [measure-and-tune-an-input-pipeline.md](measure-and-tune-an-input-pipeline.md) | how-to | Decide whether a job is input-bound with the Profiler, find the slow stage, fix it by stage, verify with a timed parallel `map`; troubleshooting for cache memory, stale cache files and lost order | verified |
| [data-deep-dive.md](data-deep-dive.md) | deep-dive | The full investigation: building blocks, every transformation, order and why, the performance guide's timings, Profiler workflow, TFRecord round trip, six misconceptions, conflicts between official pages | verified |

## References
- [tf.data: Build TensorFlow input pipelines](https://www.tensorflow.org/guide/data?hl=en) — TensorFlow guide, 2026. Backs: subtopic scope.
- [Better performance with the tf.data API](https://www.tensorflow.org/guide/data_performance?hl=en) — TensorFlow guide, 2026. Backs: subtopic scope (tuning).

## Related
- `tensorflow/core/` — tensors, `tf.function` and tracing.
- `tensorflow/keras/` — feeding a dataset to `fit`.
- `tensorflow/devices-and-performance/` — accelerators, distribution and the model side of a step.
- `performance/code-review/problem-classes-ml-and-llm-applications.md` — the `input-pipeline-starvation` review class.
