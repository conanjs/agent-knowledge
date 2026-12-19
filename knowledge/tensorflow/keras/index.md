---
schema: topic-index/v1
kind: subtopic
topic: tensorflow/keras
last-updated: 2026-12-16
---

# Keras 3 in TensorFlow

Keras 3 as TensorFlow 2.22 ships it, on the TensorFlow backend: layers and the three ways to build a model, when weights exist and what the `training` argument does; `compile()`, `fit()`, a custom `train_step`, a hand-written `GradientTape` loop and callbacks; saving to `.keras`, weights-only files, custom objects, `safe_mode` and `model.export()`; what `keras`, `tf.keras` and `tf_keras` are, the backend setting and the Keras 2 to 3 changes. Lab observations come from one run with TensorFlow 2.22.0 and Keras 3.16.0 on CPU. Not covered: `tf.function` and `GradientTape` internals (see `tensorflow/core/`), `tf.data` (see `tensorflow/data/`), GPUs and distribution (see `tensorflow/devices-and-performance/`), serving and LiteRT (see `tensorflow/deployment/`), installation (see `tensorflow/install-and-versions/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [layers-and-models.md](layers-and-models.md) | concept | The layer contract (`build`, `call`, weights, `training`), Sequential versus functional versus subclassed and when each gets its weights, `Dropout` and `BatchNormalization` in both modes, with lab values | verified |
| [training-with-fit-and-custom-loops.md](training-with-fit-and-custom-loops.md) | concept | `compile()` and `fit()`, the `History` it returns, overriding `train_step`, a `GradientTape` loop, callback hooks and their order, `EarlyStopping`; the metric reset name conflict | verified |
| [saving-and-loading-keras-models.md](saving-and-loading-keras-models.md) | how-to | Save and reload `.keras`, weights-only files, custom objects and registration, `safe_mode`, `ModelCheckpoint`, `model.export()`; lab checks and the exact error messages; the `.h5` save conflict | verified |
| [keras-3-and-tensorflow.md](keras-3-and-tensorflow.md) | reference | `keras`, `tf.keras` and `tf_keras` in TensorFlow 2.22, the backend setting, backend-specific code, save and export formats, Keras 2 to 3 changes, six misconceptions refuted | verified |
| [keras-deep-dive.md](keras-deep-dive.md) | deep-dive | Building, training, saving and the backend switch end to end, with seven misconceptions and two open conflicts; synthesized into the four docs above | verified |

## References
- [Keras developer guides](https://keras.io/guides/) — Keras team, living. Backs: subtopic scope.
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras team, 2023. Backs: subtopic scope (Keras 3 in TensorFlow 2.16+).

## Related
- `tensorflow/core/` — tensors, variables, `tf.function` and `GradientTape`.
- `tensorflow/data/` — input pipelines that feed `fit()`.
- `tensorflow/deployment/` — SavedModel, serving and LiteRT.
- `machine-learning/deep-learning/` — the theory behind layers, optimizers and regularization.
