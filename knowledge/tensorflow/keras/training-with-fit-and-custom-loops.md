---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/keras
status: verified
applies-to: ["TensorFlow 2.22.0 with Keras 3 (keras >= 3.12.0), TensorFlow backend", "keras.io guides and API pages, tensorflow.org v2.22.0 API pages, read 2026-12-16", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, keras, keras-3, compile, fit, history, train-step, test-step, gradient-tape, custom-training-loop, tf-function, callbacks, early-stopping, metrics]
derived-from: [tensorflow/keras/keras-deep-dive.md]
ranked-sources: true
---

# Training a Keras model: `fit()`, a custom `train_step` and a custom loop

## Summary
**TL;DR:** `compile()` sets the loss, the optimizer and the metrics; `fit()` slices the data into batches, iterates over it for a number of epochs ✅[^kfit], calls the model's `train_step` for every batch ✅[^ktrainstep], and returns a `History` object holding the loss and metric values of each epoch ✅[^kfit]. Override `train_step` to change the step and keep the rest of `fit()`; write a `tf.GradientTape` loop to control everything ✅[^ktrainstep]. Callbacks are objects whose methods run at the start and end of training, of each epoch and of each batch ✅[^kcb].
**Use this when:** you train a Keras model on TensorFlow; you read `history.history` or choose a name for `EarlyStopping(monitor=...)`; you customise one training step; you write a loop by hand and need the metrics and the `training` flag right; you write a callback.
**Not this doc:** what `training=` does inside `Dropout` and `BatchNormalization` → `tensorflow/keras/layers-and-models.md`; `ModelCheckpoint` file names and saving → `tensorflow/keras/saving-and-loading-keras-models.md`; how `tf.function` traces and how `GradientTape` records → `tensorflow/core/`; feeding `fit()` from `tf.data` → `tensorflow/data/`; the training loop as an idea → `machine-learning/deep-learning/training-loop-and-debugging.md`.

## Problem
Keras gives three levels of control over training, and each level drops some of the help the level above gives. Code that overrides `train_step` but forgets to list its metrics reports averages since the first epoch; a hand-written loop that forgets `training=True` trains without dropout; `EarlyStopping` that watches a name absent from the logs never stops; and a loop left in eager mode can run far slower than the same loop under `@tf.function` (see Trade-offs for one measured run). Knowing what `fit()` does in each step, in which order it calls back, and what it returns, tells you what you must redo yourself when you leave it.

## Mental model
**Analogy:** `fit()` is a conductor with a fixed rehearsal plan: for each run-through (epoch), play the piece bar by bar (batch by batch); after each bar, let the observers (callbacks) take notes; at the end, hand over the notebook of scores (`History`). Overriding `train_step` rewrites how one bar is played but keeps the plan, the observers and the notebook. A custom loop is conducting the whole rehearsal yourself.

Terms:
- **Epoch:** one full pass over the training data. Example: 64 samples with `batch_size=32` make one epoch of 2 batches.
- **Metric:** a running summary of predictions, such as accuracy, with `update_state()` to add a batch, `result()` to read it, and a reset to clear it.
- **Callback:** an object whose methods `fit()` calls at fixed points. Example: `EarlyStopping` stops training when a monitored value stops improving.
- **`tf.GradientTape`:** a TensorFlow context that records the operations run inside it so that `tape.gradient(loss, variables)` can compute gradients afterwards.

**Artifact:** the order of events in one `fit()` call with validation data, as the lab's callback recorded it (Worked example); `train_step` and the hook names are Keras's own.

```text
fit(x, y, epochs=1, batch_size=32, validation_data=(x_val, y_val))
  on_train_begin
  epoch 0:
    on_epoch_begin(0)
    batch 0: train_step(data) -> logs; on_train_batch_end(0, logs)
    batch 1: train_step(data) -> logs; on_train_batch_end(1, logs)
    validation pass -> val_* metrics
    on_epoch_end(0, logs)        # logs: accuracy, loss, val_accuracy, val_loss
  on_train_end
  return History                 # history.history: one list per name, one value per epoch
```

## How it works
1. **`compile()` configures training.** To train with `fit()` you specify a loss function, an optimizer and, optionally, metrics, as arguments to `compile()`; `metrics` should be a list ✅[^kfit].
2. **`fit()` iterates.** It slices the data into batches of size `batch_size` and iterates over the entire dataset for the given number of epochs ✅[^kfit]. For every batch of data it calls `train_step`, the training step function of `Model` ✅[^ktrainstep].
3. **Validation.** With `validation_data=(x_val, y_val)`, `fit()` computes a validation loss and validation metrics at the end of each epoch ✅[^kfit]. `validation_split` instead reserves a fraction of the training data: it should be higher than 0 and lower than 1, takes the last fraction of the arrays passed to `fit()` before any shuffling, and can only be used with NumPy data ✅[^kfit].
4. **`fit()` returns `History`.** Its `history` attribute holds a record of the loss and metric values during training ✅[^kfit]. In the guide's two-epoch MNIST run, `history.history` had the keys `loss`, `sparse_categorical_accuracy`, `val_loss` and `val_sparse_categorical_accuracy`, each a list of two values ✅[^kfit].
5. **Overriding `train_step`.** You subclass `keras.Model` and override `train_step(self, data)`; the model can still be built with the functional API ✅[^ktrainstep]. Inside it:
   - `data` is the tuple `(x, y)` when `fit(x, y)` gets NumPy arrays, or whatever a `tf.data.Dataset` yields at each batch for `fit(dataset)` ✅[^ktrainstep].
   - `self.compute_loss()` wraps the loss functions passed to `compile()`, and calling `metric.update_state(y, y_pred)` on `self.metrics` updates the metrics passed to `compile()` ✅[^ktrainstep].
   - The step returns a dict that maps metric names, including the loss, to their current values ✅[^ktrainstep].
   - The model resets every metric listed in its `metrics` property at the beginning of each `fit()` epoch and of each `evaluate()` call ✅[^ktrainstep].
   - For `evaluate()`, override `test_step` the same way; the guide's `test_step` runs the forward pass as `self(x, training=False)` ✅[^ktrainstep].
6. **A loop from scratch.** For each epoch, iterate over the dataset in batches; for each batch, open a `GradientTape()` scope, call the model and compute the loss inside the scope, retrieve the gradients outside it, and update the weights with the optimizer ✅[^kloop]. Metrics in such a loop: instantiate them at the start, call `update_state()` after each batch, `result()` to read the value, and clear the state, typically at the end of an epoch ✅[^kloop] (the method's name is an open conflict, see Edge cases).
7. **Eager versus graph.** TensorFlow runs eagerly by default, so a plain loop executes one operation after another; any function that takes tensors can be compiled into a static graph by adding the `@tf.function` decorator, which lets the framework apply global performance optimizations ✅[^kloop].
8. **Callback hooks.** The global hooks `on_(train|test|predict)_begin` and `_end` are called at the beginning and end of `fit`, `evaluate` and `predict`; the batch hooks `on_(train|test|predict)_batch_begin` and `_batch_end` take `(batch, logs)`, and in `_batch_end` `logs` holds the metric results; `on_epoch_begin` and `on_epoch_end` take `(epoch, logs)` and run during training only ✅[^kcb]. The `logs` dict holds the loss and all the metrics at the end of a batch or epoch ✅[^kcb].
9. **A callback can stop training.** A callback reaches the model as `self.model`, and setting `self.model.stop_training = True` interrupts training ✅[^kcb]. The built-in `EarlyStopping(monitor='val_loss', min_delta=0, patience=0, verbose=0, mode='auto', baseline=None, restore_best_weights=False, start_from_epoch=0)` works this way, and the quantity it monitors needs to be in the `logs` dict, so the loss or metric must be passed at `compile()` ✅[^tfes]. Its documented example, `EarlyStopping(monitor='loss', patience=3)` with `epochs=10`, ran only 4 epochs ✅[^tfes].
10. **Names to monitor.** The `ModelCheckpoint` reference gives the naming rule: prefix a name with `val_` for validation metrics, use `loss` or `val_loss` for the total loss, pass the same string as a metric given as a string (such as `"accuracy"`), and check `history.history` when unsure ✅[^kckpt].

## Worked example
One run of the lab script `probe_keras.py` (TensorFlow 2.22.0, Keras 3.16.0, CPU only) on 64 random samples with 4 features and a 0/1 label ✅[^lab].

**`compile()` + `fit()` (p12).** A functional `Dense(8)`–`Dense(1)` model compiled with `optimizer="adam", loss="binary_crossentropy", metrics=["accuracy"]` and trained with `fit(x, y, epochs=2, batch_size=16, verbose=0, validation_split=0.25)`. It printed `History keys: ['accuracy', 'loss', 'val_accuracy', 'val_loss'] | epochs: [0, 1]` ✅[^lab]: one key per metric plus the loss, each repeated with `val_` for the 16 held-out samples (the last quarter of 64), and `h.epoch` numbered from 0.

**A custom `train_step` behind `fit()`, with a recording callback (p16).**

```python
class Custom(keras.Model):
    def train_step(self, data):
        xb, yb = data
        with tf.GradientTape() as tape:
            pred = self(xb, training=True)
            loss = self.compute_loss(y=yb, y_pred=pred)
        grads = tape.gradient(loss, self.trainable_variables)
        self.optimizer.apply_gradients(zip(grads, self.trainable_variables))
        for m in self.metrics:
            if m.name == "loss": m.update_state(loss)
            else: m.update_state(yb, pred)
        return {m.name: m.result() for m in self.metrics}

i2 = keras.Input((4,)); cm = Custom(i2, layers.Dense(1, activation="sigmoid")(i2))
cm.compile(optimizer="adam", loss="binary_crossentropy", metrics=["accuracy"])
h = cm.fit(x, y, epochs=1, batch_size=32, verbose=0, callbacks=[Spy()], validation_data=(x, y))
```

`Spy` records `on_train_begin`, `on_epoch_begin`, `on_train_batch_end`, `on_epoch_end` (with the sorted `logs` keys) and `on_train_end`. The run printed ✅[^lab]:

```text
custom train_step under fit: history keys ['accuracy', 'loss', 'val_accuracy', 'val_loss']
callback order: ['train_begin', 'epoch_begin0', 'batch_end0', 'batch_end1', "epoch_end0:['accuracy', 'loss', 'val_accuracy', 'val_loss']", 'train_end']
```

The custom step kept every `fit()` feature the lab looked at: the same `History` keys as the built-in step, two batch hooks for 64 samples in batches of 32, and validation metrics already in `logs` when `on_epoch_end` ran.

**A loop from scratch (p16).** A one-layer `Sequential` model on `keras.Input((4,))`, `SGD(0.5)` and `BinaryCrossentropy`, with the step under `@tf.function`:

```python
@tf.function
def step(xb, yb):
    with tf.GradientTape() as tape:
        loss = loss_fn(yb, model(xb, training=True))
    grads = tape.gradient(loss, model.trainable_variables)
    opt.apply(grads, model.trainable_variables)
    return loss
losses = [float(step(x, y)) for _ in range(30)]
```

It printed `custom loop, 30 full-batch steps: loss 0.8131 -> 0.6197 | traces: 1` ✅[^lab]: the loss fell over 30 steps on the whole 64-sample batch, and the decorated function was traced once for the 30 calls (`tensorflow/core/` explains tracing).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A custom loop calls `model(x)` without `training=True` | In the lab, the built-in `Dropout` called with no `training` argument returned its input unchanged ✅[^lab], so such a loop may train without dropout | The custom-loop guide passes `training=True` in the train step and `training=False` for validation ✅[^kloop]; a validation pass in training mode also shifts `BatchNormalization` statistics (`tensorflow/keras/layers-and-models.md`, Edge cases) |
| ⚖️ open conflict: which method clears a metric? | The `train_step` guide says the model calls `reset_states()` on any object listed in its `metrics` property ✅[^ktrainstep] (Rank 1). The custom-loop guide says to call `metric.reset_state()` to clear a metric's state ✅[^kloop] (Rank 1) | Both guides date from 2023, and no saved Rank 1 page settles the name for Keras 3.12 to 3.16. Inside `fit()` the reset is automatic; in a custom loop, check which name your installed version has |
| A custom `train_step` tracks metrics that are not listed in the model's `metrics` property | Without a reset, `result()` returns an average since the start of training rather than a per-epoch average ✅[^ktrainstep] | The automatic reset applies only to the objects listed in `metrics` ✅[^ktrainstep] |
| `EarlyStopping()` with its defaults and no validation data | The default monitor is `'val_loss'` ✅[^tfes]; the monitored quantity must be in `logs` ✅[^tfes], and validation names carry the `val_` prefix ✅[^kckpt] | Pass `validation_data` or `validation_split`, or monitor `'loss'` |
| `EarlyStopping` stops and you use the model | With `restore_best_weights=False` (the default), the model keeps the weights from the last step of training ✅[^tfes]; the callbacks guide's hand-written early-stopping example restores the best weights with `set_weights` ✅[^kcb] | Set `restore_best_weights=True` to get the best epoch's weights |
| `validation_split` with a `tf.data.Dataset` | Not allowed: it can only be used with NumPy data ✅[^kfit] | Pass `validation_data` instead |
| `validation_split` on data sorted by label | The validation set is the last fraction of the arrays, taken before any shuffling ✅[^kfit], so it can hold one class only | Shuffle the arrays before calling `fit()` |
| A custom `train_step` that uses `tf.GradientTape` on another backend | It relies on a TensorFlow-only API; converting to JAX or PyTorch needs a different `train_step` per backend ✅[^kmig] | In some cases, overriding `Model.compute_loss()` instead is backend-agnostic ✅[^kmig] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Built-in `fit()` | Callbacks, built-in distribution support and step fusing ✅[^ktrainstep]; metrics reset each epoch ✅[^ktrainstep] | The step is fixed: one forward pass, the compiled loss, one optimizer update |
| `fit()` with a custom `train_step` | Your own learning algorithm while keeping the conveniences of `fit()` ✅[^ktrainstep] | With `tf.GradientTape`, tied to the TensorFlow backend ✅[^kmig] |
| A loop from scratch | Control over every detail ✅[^ktrainstep] | You rebuild metric resets, validation and callbacks; in eager mode it is slow: the guide's MNIST epochs took 46.06s and 43.49s eagerly, and 5.73s and 3.17s with the step under `@tf.function`, on one machine ✅[^kloop] |

## Takeaways
- Start with `compile()` + `fit()`; override `train_step` before writing a loop from scratch. [rule-candidate]
- In a custom step or loop, call the model with `training=True` for the update and `training=False` for validation. [rule-candidate]
- List every metric a custom `train_step` updates in the model's `metrics` property, or reset it yourself each epoch. [rule-candidate]
- Put a hand-written training step under `@tf.function` once it works eagerly.
- Read the names in `history.history` before choosing a `monitor` for `EarlyStopping` or `ModelCheckpoint`; set `restore_best_weights=True` when you want the best epoch.

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-keras.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_keras.py`; p12 the `History` of `fit()`, p15 `Dropout` with no `training` argument, p16 a custom `train_step` under `fit()`, the callback order and a `@tf.function` loop. [^lab]
- `tensorflow/keras/keras-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Training & evaluation with the built-in methods](https://keras.io/guides/training_with_built_in_methods/) — Keras team (keras.io), 2023. Rank 1. Backs: `compile`, `fit`, validation, `History`, the MNIST run. [^kfit]
- [Customizing what happens in `fit()` with TensorFlow](https://keras.io/guides/custom_train_step_in_tensorflow/) — Keras team (keras.io), 2023. Rank 1. Backs: `train_step`, `compute_loss`, metrics and their reset, `test_step`, what `fit()` keeps. [^ktrainstep]
- [Writing a training loop from scratch in TensorFlow](https://keras.io/guides/writing_a_custom_training_loop_in_tensorflow/) — Keras team (keras.io), 2023. Rank 1. Backs: the `GradientTape` loop, metrics in a loop, `@tf.function`, timings. [^kloop]
- [Writing your own callbacks](https://keras.io/guides/writing_your_own_callbacks/) — Keras team (keras.io), 2023. Rank 1. Backs: hook methods, `logs`, `self.model`, the early-stopping example. [^kcb]
- [tf.keras.callbacks.EarlyStopping | TensorFlow v2.22.0](https://www.tensorflow.org/api_docs/python/tf/keras/callbacks/EarlyStopping) — Google (tensorflow.org), 2026. Rank 1. Backs: `EarlyStopping` arguments, defaults, `logs` requirement and example. [^tfes]
- [ModelCheckpoint](https://keras.io/api/callbacks/model_checkpoint/) — Keras team (keras.io), 2026. Rank 1. Backs: the names to monitor. [^kckpt]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras team (keras.io), 2023. Rank 1. Backs: TensorFlow-only `train_step`, `compute_loss` as the alternative. [^kmig]

## Related
- `tensorflow/keras/layers-and-models.md` — the `training` argument inside layers.
- `tensorflow/keras/saving-and-loading-keras-models.md` — `ModelCheckpoint` and resuming training.
- `tensorflow/core/` — `tf.function` tracing and `GradientTape`.
- `tensorflow/data/` — `tf.data` pipelines that feed `fit()`.
- `tensorflow/lab-setup.md` — how to repeat the lab run quoted here.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop as an idea (PyTorch examples).
- `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` — the optimizers passed to `compile()`.
