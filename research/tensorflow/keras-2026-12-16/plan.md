# Research plan: Keras 3 in TensorFlow 2.22 (models, training, saving, backends)

- Request date: 2026-12-16
- Run: `research/tensorflow/keras-2026-12-16`
- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: tensorflow`
- MODE: `full-verified`
- CAP: 4 sources per profile
- Versions in scope: TensorFlow 2.22.0 (released 2026-11-30, requires `keras>=3.12.0`), Keras 3.16.0 (latest, released 2026-12-03). The doc states which Keras version each fact comes from when a source names one.

## Question

How does Keras 3, as TensorFlow 2.22 uses it, build and train models (layers, Sequential, functional and subclassed models, `compile`/`fit`, a custom `train_step`, custom training loops with `tf.GradientTape`, callbacks); which saving formats does it have (`.keras`, `.weights.h5`, legacy H5, `model.export()` to SavedModel) and how each one reloads; and what is its multi-backend status, and what does that mean for a TensorFlow user (`tf.keras` versus `keras`, and the legacy Keras 2 package `tf-keras`)?

## Sub-questions per profile

### taxonomy
Fix the vocabulary every later worker uses, from Keras's and TensorFlow's own pages:
- the three ways to build a model (Sequential, functional API, subclassing `keras.Model`) and the `Layer` base class (`build`, `call`, weights, `training` argument);
- the training entry points (`compile`, `fit`, `evaluate`, `predict`, `train_step`, a custom loop) and what a callback is;
- the saving formats and their names exactly as Keras uses them (`.keras` "Keras v3 format", `.weights.h5`, legacy H5, `model.export()` / SavedModel, `ExportArchive`);
- what "backend" means in Keras 3 (`KERAS_BACKEND`, `keras.ops`), what `tf.keras` resolves to in TensorFlow 2.16 and later, and what `tf-keras` (Keras 2) is.

### ground-truth
From Rank 1 pages (keras.io guides and API reference, the Keras and TensorFlow source and release notes), find the exact behaviour and values:
- how `Sequential`, functional and subclassed models are built, and when weights are created (`build`, deferred shape);
- what `compile` takes and what `fit` does per step (loss, optimizer, metrics, `validation_data`/`validation_split`, `class_weight`/`sample_weight`, return value `History`);
- the `.keras` format: what the zip holds, what `model.save()` accepts in Keras 3 (file extensions, what happens with a directory path), `keras.models.load_model`, `custom_objects`, `@keras.saving.register_keras_serializable`, `get_config`/`from_config`, `safe_mode`;
- `.weights.h5` (`save_weights`/`load_weights`), loading legacy H5, and `model.export()` (format, what the artifact can and cannot do, reloading with `tf.saved_model.load` or `keras.layers.TFSMLayer`);
- what TensorFlow 2.22's release notes and `pip` metadata say about its Keras dependency and `tf.keras`.

### practitioner
From the official how-to guides and maintainers' material, find the working patterns:
- overriding `train_step` (and `test_step`) on the TensorFlow backend while keeping `fit`, callbacks and metrics: the shape of the code, `self.compute_loss`, metric updates, the return value;
- a custom training loop with `tf.GradientTape`: per-step code, metric reset, wrapping the step in `tf.function` (as a usage pattern only, not its internals);
- writing callbacks: the hook methods (`on_epoch_end`, `on_train_batch_end`, ...), the `logs` dict, early stopping, checkpointing with `ModelCheckpoint` and its file-name rules;
- how to pass `training=` correctly in `call` and in a custom loop, and how layers such as `Dropout` and `BatchNormalization` use it.

### pitfall
From the migration guide, release notes, GitHub issues and forum threads, find what goes wrong, each with the false belief, what holds instead and the harm:
- "`tf.keras` is Keras 2" (what `tf.keras` is in TF 2.16+ and how `TF_USE_LEGACY_KERAS` / `tf-keras` change it);
- "`model.save('dir')` writes a SavedModel" (the error or behaviour in Keras 3, and `model.export()` instead);
- "a subclassed model saves and reloads like a functional one" (what `get_config`/`build` it needs, what fails on load);
- "the `training` argument does not matter" (Dropout/BatchNorm behaving differently, wrong results in a custom loop);
- "custom objects reload without registration" (the load error, `custom_objects`, `register_keras_serializable`, `safe_mode` and lambdas);
- "Keras 3 code runs unchanged on every backend" (code that uses `tf.*` ops inside layers, `TFSMLayer` being TensorFlow-only, the backend-agnostic rules in the migration guide);
- other Keras 2 to 3 breaking changes the migration guide lists that a TensorFlow user hits.

## Terms
The taxonomy worker returns the checked terms; they are passed to the other three workers. The doc follows the names Keras uses (`.keras` format, `model.export()`, `train_step`, `keras.ops`).

## Out of scope
- `tf.function` and `GradientTape` internals (tracing, retracing, autograph, tape mechanics): another run. The doc uses them only as an API in a training loop.
- `tf.data` input pipelines, GPUs, mixed precision, XLA, distribution strategies: other runs.
- SavedModel internals and serving (TensorFlow Serving, signatures in depth), LiteRT, TensorFlow.js: another run. The doc covers `model.export()` only as one of Keras's save options and how it reloads.
- Installation and platform support: another run.
- Machine-learning theory (backpropagation, optimizers, losses, dropout and batch normalization as ideas): already in `knowledge/machine-learning/`; the doc links there.
- JAX and PyTorch backends beyond what a TensorFlow user needs to know about portability.

## Existing docs to link (not repeat)
- `knowledge/tensorflow/index.md`: the topic this doc belongs to; no Keras doc exists in it yet.
- `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md`: the training loop and its debugging (PyTorch).
- `knowledge/machine-learning/deep-learning/neural-networks-and-backpropagation.md`: forward pass, backpropagation, automatic differentiation.
- `knowledge/machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md`: optimizers and schedules.
- `knowledge/machine-learning/deep-learning/normalization-and-dropout.md`: train mode versus eval mode for dropout and batch normalization (the idea behind the `training` argument).
- `knowledge/python/standard-library/pickle-serialization.md`: why loading untrusted serialized code is unsafe (context for `safe_mode`), if the doc needs it.

No existing doc in `knowledge/` mentions Keras, `tf.keras`, `train_step` or `GradientTape`.

## Seeds (candidates; workers confirm each URL)
- taxonomy: https://keras.io/getting_started/ , https://keras.io/api/models/
- ground-truth: https://keras.io/guides/serialization_and_saving/ , https://keras.io/guides/training_with_built_in_methods/ , https://keras.io/guides/functional_api/ , https://keras.io/guides/making_new_layers_and_models_via_subclassing/
- practitioner: https://keras.io/guides/custom_train_step_in_tensorflow/ , https://keras.io/guides/writing_a_custom_training_loop_in_tensorflow/ , https://keras.io/guides/writing_your_own_callbacks/
- pitfall: https://keras.io/guides/migrating_to_keras_3/ (plus GitHub issues and forum threads on Keras 3 saving and loading errors)

Eight other runs fetch at the same time: a worker drops a page that keeps failing instead of retrying hard.

## Token estimate
- Workers: 4 x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, checks, patches): about 200k.
- Expected total: about 950k tokens; worst case (2 patch rounds): about 1.4M.
