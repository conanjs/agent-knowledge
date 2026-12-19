---
schema: topic-index/v1
kind: subtopic
topic: tensorflow/core
last-updated: 2026-12-16
---

# TensorFlow core

The TensorFlow 2.22 core APIs: `tf.Tensor` and `tf.Variable`, eager execution, how `tf.function` traces Python into graphs and when it retraces, AutoGraph's conversion of `if`/`for`/`while`, the rules and error messages of code inside a `tf.function`, and how `tf.GradientTape` records and differentiates. Not covered: Keras (see `tensorflow/keras/`), `tf.data` (see `tensorflow/data/`), GPUs, mixed precision, XLA and distribution (see `tensorflow/devices-and-performance/`), SavedModel (see `tensorflow/deployment/`), installation (see `tensorflow/install-and-versions/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [tensors-and-variables.md](tensors-and-variables.md) | concept | Immutable tensors, dtypes and default dtypes, no implicit casting, broadcasting, eager execution, `tf.Variable` and `assign`; the lab's exact dtype and shape errors | verified |
| [tf-function-tracing-and-autograph.md](tf-function-tracing-and-autograph.md) | concept | Tracing and dispatch by `TraceType`, retracing and its warning, `input_signature` versus `reduce_retracing`, AutoGraph; lab trace counts | verified |
| [gradient-tape.md](gradient-tape.md) | concept | What the tape records and watches, persistent tapes, several and non-scalar targets, `stop_gradient`, higher orders, every cause of a `None` gradient; lab run | verified |
| [tf-function-rules-and-errors.md](tf-function-rules-and-errors.md) | reference | `tf.function` arguments at v2.22.0, rules with the source's modal verb, error and warning texts with cause and fix, misconceptions refuted | verified |
| [core-deep-dive.md](core-deep-dive.md) | deep-dive | Tensors, variables, eager execution, `tf.function` tracing, AutoGraph and `GradientTape` end to end, with the guides' printed runs and six misconceptions; synthesized into the four docs above | verified |

## References
- [Better performance with tf.function](https://www.tensorflow.org/guide/function) — TensorFlow team, living. Backs: subtopic scope.
- [Introduction to gradients and automatic differentiation](https://www.tensorflow.org/guide/autodiff) — TensorFlow team, living. Backs: subtopic scope (the tape).

## Related
- `tensorflow/keras/` — models and training built on these APIs.
- `tensorflow/data/` — input pipelines and `tf.data.Dataset` loops inside a `tf.function`.
- `tensorflow/devices-and-performance/` — `jit_compile`, devices and profiling.
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — the theory behind `GradientTape`.
