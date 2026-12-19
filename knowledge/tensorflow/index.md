---
schema: topic-index/v1
kind: topic
topic: tensorflow
last-updated: 2026-12-19
---

# TensorFlow

TensorFlow 2.22 with Keras 3, written from the projects' own documentation, source and release notes, with behaviours run once in two small labs (TensorFlow 2.22.0, Keras 3.16.0: CPython 3.12.7 on native Windows 11, CPU only, on 2026-12-16; one GeForce GTX 1650 Ti in WSL2, with TensorFlow Serving 2.22.0 and `tensorflowjs` 4.22.0, on 2026-12-19): tensors, variables, eager execution, `tf.function` and `GradientTape`; Keras layers, models, training and saving; `tf.data` input pipelines; GPUs, mixed precision, XLA and distribution strategies; checkpoints, SavedModel, TensorFlow Serving, LiteRT, TensorFlow.js and TensorBoard; installation, platform support and where the project stands on 2026-12-16. Each subtopic holds a deep dive that an independent judge checked against the saved pages, and typed docs written from it. Start with `learning-path.md`. Not covered: machine-learning theory (see `machine-learning/`), the Python language (see `python/`) and PyTorch (see `pytorch/`); GPU speed-ups and multi-GPU behaviour come from the documentation only, because the GPU lab had one GPU without Tensor Cores.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Reading stages from installing to shipping a model, and a map of the official documentation to these docs with what is not covered yet | verified |
| [best-practices.md](best-practices.md) | reference | 36 numbered practices (`TF-1` to `TF-36`) for `tf.function`, gradients, Keras, saving, `tf.data`, devices, distribution, shipping and installing, each with its evidence | verified |
| [lab-setup.md](lab-setup.md) | how-to | Rebuild the CPU-only lab (two `pip install` lines) and the WSL2 GPU lab (with TensorFlow Serving and `tensorflowjs_converter`), and the list of probes behind the lab observations; the Windows long-path, missing-TensorBoard and converter-dependency failures | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [core/](core/index.md) | Tensors and variables, eager execution, `tf.function` (tracing, AutoGraph, retracing), `GradientTape`, and the rules and errors of code inside a `tf.function` |
| [keras/](keras/index.md) | Keras 3 as TensorFlow 2.22 uses it: layers and the three ways to build a model, `compile`/`fit`, `train_step` and custom loops, callbacks, saving and loading, `keras` versus `tf.keras` versus `tf-keras` |
| [data/](data/index.md) | `tf.data` input pipelines: what each transformation does, the order of the steps and why, measuring and tuning |
| [devices-and-performance/](devices-and-performance/index.md) | Device placement and GPU memory, mixed precision, XLA, distribution strategies, and how to configure them |
| [deployment/](deployment/index.md) | Checkpoints and SavedModel, TensorFlow Serving, LiteRT and TensorFlow.js conversion, TensorBoard logging |
| [install-and-versions/](install-and-versions/index.md) | Installing on each platform, package names and tested build configurations, the project's own statements on compatibility, security patches and what is in maintenance |

## References
- [TensorFlow guide](https://www.tensorflow.org/guide) — TensorFlow, living. Backs: topic scope.
- [Keras documentation](https://keras.io/) — Keras, living. Backs: topic scope (the Keras 3 parts).
- `research/tensorflow/research-plan.md` — the research plan: versions read from the package registries on 2026-12-16, the six research runs and their outcome.

## Related
- `machine-learning/` — the theory these APIs implement.
- `python/` — the language TensorFlow programs are written in.
- `floating-point/` — the number formats behind dtypes and mixed precision.
- `performance/` — measuring and profiling in general.
- `pytorch/` — the other major deep-learning framework.
