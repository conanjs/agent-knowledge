---
schema: deep-dive/v1
topic: tensorflow/keras
status: verified
last-verified: 2026-12-16
applies-to: ["tensorflow 2.22.0", "keras >= 3.12.0 (the pin of TensorFlow 2.22), up to keras 3.16.0", "TensorFlow backend of Keras 3"]
last-updated: 2026-12-19
synthesized-into:
  - { path: tensorflow/keras/layers-and-models.md, on: 2026-12-16 }
  - { path: tensorflow/keras/training-with-fit-and-custom-loops.md, on: 2026-12-16 }
  - { path: tensorflow/keras/saving-and-loading-keras-models.md, on: 2026-12-16 }
  - { path: tensorflow/keras/keras-3-and-tensorflow.md, on: 2026-12-16 }
tags: [tensorflow, keras, keras-3, tf-keras, training-loop, train-step, callbacks, saving, savedmodel, model-export, migration]
ranked-sources: true
---

# Keras 3 in TensorFlow 2.22: building, training, saving and the backend switch

## Summary

**TL;DR:** Since TensorFlow 2.16, `tf.keras` is Keras 3, a multi-backend library, and TensorFlow 2.22 pins `keras >= 3.12.0`. You build a model as a `Sequential` stack, a functional graph or a `keras.Model` subclass; you train it with `compile()` + `fit()`, customise one step with `train_step`, or write your own `tf.GradientTape` loop. You save it as a `.keras` zip (to reload and keep training) or `model.export()` it to a TensorFlow SavedModel (for inference). Most breakage when moving from Keras 2 comes from old habits: `model.save("dir")`, unregistered custom objects, subclassed models without `get_config()`, and `tf.*` ops where Keras expects `keras.ops`.

**Use this when:** you write, train, save or reload a Keras model on TensorFlow 2.16 or later (2.22 here); you port Keras 2 / `tf.keras` 2.x code; a `load_model`, `save` or `TFSMLayer` call fails; you choose between `fit()`, a custom `train_step` and a hand-written loop.

**Depth:** the three model-building styles and the `Layer` contract (`build`, `call`, `training`); what `fit()` does and how to override its step; the custom `GradientTape` loop as a usage pattern; callbacks, `EarlyStopping` and `ModelCheckpoint` with their defaults; the save formats (`.keras`, `.weights.h5`, legacy `.h5`, `model.export()`, `ExportArchive`, `TFSMLayer`) and how each reloads; the backend switch (`KERAS_BACKEND`, `keras.ops`, `tf_keras`, `TF_USE_LEGACY_KERAS`); seven misconceptions and other Keras 2 to 3 breaking changes. Not covered: `tf.function` and `GradientTape` internals, `tf.data`, GPUs, XLA, mixed precision, distribution, serving and installation (other docs of this topic).

## 1. Mental model

**The problem.** Keras used to ship inside TensorFlow as Keras 2. Starting with TensorFlow 2.16, `pip install tensorflow` installs Keras 3, and with TensorFlow >= 2.16 and Keras 3, `from tensorflow import keras` (`tf.keras`) is Keras 3 by default ✅[^kmig]. So code and habits written for Keras 2 (TensorFlow 2.0 to 2.15) meet a different library.

**The thesis.** Think of a Keras model as four things bundled together: an architecture (its configuration), a set of weight values (the state of the model), an optimizer, and a set of losses and metrics, the last two defined by compiling the model ✅[^ksave]. Every API in this doc acts on some of the four: `compile()` sets the optimizer, losses and metrics; `fit()` changes the weights; a `.keras` file saves the whole bundle; `save_weights()` saves only the weights; `model.export()` saves a forward pass for inference.

**Three ways to build.** Keras names three ways to create models: the Sequential model (a simple list of layers, limited to single-input, single-output stacks), the Functional API (arbitrary architectures, which Keras says most people should use for most use cases), and Model subclassing (everything implemented from scratch, for complex research use cases) ✅[^kmodels].

**Analogy.** A Sequential model is a stack of trays: data falls through each tray in order. A functional model is a wiring diagram drawn before any current flows, so every connection can be checked while you draw it. A subclassed model is a machine you write by hand in Python: flexible, but Keras only knows what your code tells it. Saving follows the same split: a `.keras` file is the editable project file you reopen and keep working on, while `model.export()` is the flattened print you hand to a server.

**Scope.** Keras 3 on the TensorFlow backend, as TensorFlow 2.22 ships it. The machine-learning ideas behind it (backpropagation, optimizers, dropout, batch normalization) are in the docs under Related.

## 2. Concept architecture

### Layer and Model

- **Layer.** A layer is a callable object that takes one or more tensors as input and outputs one or more tensors; its computation is defined in `call()`, and it holds a state made of weight variables ✅[^tflayer]. Example: `keras.layers.Dense(64)` holds a kernel and a bias.
- **Reserved `call()` arguments.** `call()` has two reserved keyword arguments a layer may use: `training` (a boolean: training mode or inference mode) and `mask` (a boolean tensor of masked timesteps, used for example in RNN layers) ✅[^tflayer].
- **Model.** The `Model` class has the same API as `Layer`, plus built-in training, evaluation and prediction loops (`fit()`, `evaluate()`, `predict()`), the list of its inner layers in `model.layers`, and saving and serialization APIs (`save()`, `save_weights()`) ✅[^ksub].

### Training entry points

| Entry point | Role |
|---|---|
| `compile()`, `fit()`, `evaluate()`, `predict()` | The built-in loops: configure, train, evaluate, predict (§3.2, §5) |
| `train_step(self, data)` | The training step function of `Model`, which `fit()` calls for every batch of data; overriding it customises what `fit()` does ✅[^ktrainstep] |
| Custom loop | A loop you write yourself around `tf.GradientTape` (§3.4) |
| Callback | An object whose hook methods run at stages of `fit()`, `evaluate()` and `predict()` (§3.5) |

### Save formats and their names

| Name (as Keras uses it) | What it is |
|---|---|
| `.keras`, the "Keras v3" format | The whole model in one zip file (§3.6); see §6 for the open conflict on `.h5` |
| `.weights.h5` | Weights only, written by `model.save_weights(filepath)`; the filename should end in `.weights.h5` ✅[^ksave] |
| Legacy H5 (`.h5`) | The legacy H5 format; Keras 3's `load_model()` still reads it (§6, misconception 2) |
| `model.export()` | Exports the model as an artifact for inference; the default format is `"tf_saved_model"`, a TensorFlow SavedModel ✅[^kexport] |
| `keras.export.ExportArchive` | The manual way to write a SavedModel with chosen endpoints (§3.6) |
| `keras.layers.TFSMLayer` | Wraps a SavedModel as an inference-only layer (§5) |

### Backend

The backend is the framework that runs Keras's computations. It is set with the `KERAS_BACKEND` environment variable or the `~/.keras/keras.json` config file, with options that include `"jax"`, `"torch"` and `"tensorflow"`, and it must be configured before Keras is imported because it cannot be changed after the import ✅[^kgs]. Example: `os.environ["KERAS_BACKEND"] = "tensorflow"` before `import keras`. `keras.ops` is the backend-neutral op namespace (§6, misconception 7); `tf_keras` is the legacy Keras 2 package (§5).

## 3. How it works

### 3.1 When weights are created

1. **Layer.** `build(self, input_shape)` can be used to create the weights that depend on the input shapes (weights can also be created in `__init__()`), and `__call__()` runs `build()` automatically if the layer has not been built yet ✅[^tflayer]. So a layer can be created before its input size is known and gets its weights on its first call.
2. **Functional model.** The input specification (shape and dtype) is created in advance with `Input`, and every layer call checks the specification it receives and raises an error if it does not match, so this debugging happens during model construction, not at execution time ✅[^kfunc].
3. **Subclassed model.** A subclassed model whose layers are created in `__init__()` and built on first call, like the functional guide's MLP, has no state until it is called at least once ✅[^kfunc]. Example: the functional guide calls `mlp(ops.zeros((1, 32)))` once to create the weights. Weights created directly in `__init__()` with `add_weight()` exist before the first call ✅[^tflayer].

### 3.2 What `fit()` does

1. `fit()` slices the data into batches of size `batch_size` and iterates over the entire dataset for the given number of epochs ✅[^kfit].
2. For every batch, it calls `train_step` (§3.3); callbacks run around batches and epochs (§3.5).
3. What `validation_data` adds and what `fit()` returns are shown in §4.1.

### 3.3 Overriding `train_step` (TensorFlow backend)

You subclass `keras.Model` (the model can still be built with the functional API, as in §4.2) and override `train_step(self, data)`:

```python
class CustomModel(keras.Model):
    def train_step(self, data):
        x, y = data
        with tf.GradientTape() as tape:
            y_pred = self(x, training=True)
            loss = self.compute_loss(y=y, y_pred=y_pred)
        trainable_vars = self.trainable_variables
        gradients = tape.gradient(loss, trainable_vars)
        self.optimizer.apply(gradients, trainable_vars)
        for metric in self.metrics:
            if metric.name == "loss":
                metric.update_state(loss)
            else:
                metric.update_state(y, y_pred)
        return {m.name: m.result() for m in self.metrics}
```

1. **Input.** `data` is the tuple `(x, y)` when you call `fit(x, y)` with NumPy arrays, or whatever the `tf.data.Dataset` yields at each batch when you call `fit(dataset)` ✅[^ktrainstep].
2. **Loss and metrics.** `self.compute_loss()` wraps the loss functions passed to `compile()`, and the metrics passed to `compile()` are updated with `metric.update_state(y, y_pred)` on the metrics in `self.metrics` ✅[^ktrainstep].
3. **Return value.** The step returns a dict that maps metric names, including the loss, to their current values ✅[^ktrainstep].
4. **Metric reset.** The model resets every metric listed in its `metrics` property at the beginning of each `fit()` epoch and of each `evaluate()` call ✅[^ktrainstep].
5. **Evaluation.** For `evaluate()`, override `test_step` in the same way; the guide's `test_step` runs the forward pass as `self(x, training=False)` ✅[^ktrainstep].

### 3.4 A custom training loop with `tf.GradientTape`

For each epoch, the loop iterates over the dataset in batches; for each batch it opens a `GradientTape()` scope, calls the model and computes the loss inside the scope, retrieves the gradients outside the scope, and updates the weights with the optimizer ✅[^kloop].

```python
for epoch in range(epochs):
    for x_batch, y_batch in train_dataset:
        with tf.GradientTape() as tape:
            logits = model(x_batch, training=True)
            loss_value = loss_fn(y_batch, logits)
        grads = tape.gradient(loss_value, model.trainable_weights)
        optimizer.apply(grads, model.trainable_weights)
        train_acc_metric.update_state(y_batch, logits)
    # read train_acc_metric.result(), then clear the metric (method name: §6, open conflict)
    for x_val, y_val in val_dataset:
        val_acc_metric.update_state(y_val, model(x_val, training=False))
```

- **Metrics.** The code above updates the metric after each batch and clears it at the end of each epoch; the method name for clearing is the subject of an open conflict in §6.
- **Speed.** TensorFlow runs eagerly by default, and a function that takes tensors can be compiled into a static graph by adding the `@tf.function` decorator, which the guide puts on its `train_step(x, y)` ✅[^kloop]. How `tf.function` traces is out of scope here; §4.3 shows the timing gap.

### 3.5 Callback hooks

1. Global hooks `on_(train|test|predict)_begin` and `_end` are called at the beginning and end of `fit`, `evaluate` and `predict`; batch hooks `on_(train|test|predict)_batch_begin` and `_batch_end` take `(batch, logs)`, with `logs` holding the metric results in `_batch_end`; `on_epoch_begin` and `on_epoch_end` take `(epoch, logs)` and are called during training only ✅[^kcb].
2. A callback reaches the model as `self.model`, and setting `self.model.stop_training = True` interrupts training ✅[^kcb]. Built-in `EarlyStopping` stops training this way (§4.4, §5).

### 3.6 Saving and reloading

- **What a `.keras` file holds.** It is a zip archive holding a JSON configuration file (`config.json`), an H5-based state file such as `model.weights.h5`, and a JSON metadata file storing things such as the current Keras version ✅[^ksave]. H5 is HDF5 (Hierarchical Data Format version 5), a container format for arrays.
- **Config round trip.** `get_config()` should be defined to return a dict of the arguments that `__init__()` needs, and at load time `from_config(config)` calls `__init__()` with them; the default `from_config` returns `cls(**config)` ✅[^ksave].
- **Registration.** The `@keras.saving.register_keras_serializable` decorator registers a custom class globally so Keras recognises it when loading; left blank, the package defaults to `Custom` and the name to the class name ✅[^ksave]. Example: `@keras.saving.register_keras_serializable(package="MyLayers")` on `CustomLayer` gives the registered name `MyLayers>CustomLayer` seen in §6.
- **Export.** A `"tf_saved_model"` artifact is reloaded in another process with `tf.saved_model.load(path)` and called through its `serve` endpoint ✅[^kexport]. `ExportArchive` is the manual route: `track()` registers the layers or models, `add_endpoint()` registers a serving endpoint, and `write_out()` saves a SavedModel that `tf.saved_model.load` reloads ✅[^kexport].

## 4. Worked examples

### 4.1 `compile()` + `fit()` on MNIST

```python
model.compile(optimizer=keras.optimizers.RMSprop(),
              loss=keras.losses.SparseCategoricalCrossentropy(),
              metrics=[keras.metrics.SparseCategoricalAccuracy()])
history = model.fit(x_train, y_train, batch_size=64, epochs=2,
                    validation_data=(x_val, y_val))
```

In the guide's run (a 784-64-64-10 functional model, 50,000 training and 10,000 validation images), the validation loss and metrics are computed at the end of each epoch, and the returned `History` object's `history` dict has the keys `loss`, `sparse_categorical_accuracy`, `val_loss` and `val_sparse_categorical_accuracy`, each a list of two values for the two epochs ✅[^kfit].

### 4.2 A custom `train_step` behind a normal `fit()`

The §3.3 `CustomModel`, built on `keras.Input(shape=(32,))` and one `Dense(1)`, compiled with `optimizer="adam", loss="mse", metrics=["mae"]` and fit on 1,000 random samples for 3 epochs, prints the `mae` and `loss` its step returns, ending at `mae: 0.3848 - loss: 0.2319` in epoch 3 ✅[^ktrainstep].

### 4.3 The same loop, eager versus `@tf.function`

In the custom-loop guide's MNIST run, the two eager epochs took 46.06s and 43.49s, and the two epochs with the step under `@tf.function` took 5.73s and 3.17s ✅[^kloop]. These are one machine's timings printed in the guide, not a rule.

### 4.4 `EarlyStopping` cutting a run short

`keras.callbacks.EarlyStopping(monitor='loss', patience=3)` on a one-layer `Sequential` model trained with `epochs=10` ran only 4 epochs: `len(history.history['loss'])` returned `4` ✅[^tfes].

### 4.5 `save("saved_model")` fails; `export()` works

```python
sequential_model = keras.Sequential([keras.layers.Dense(2)])
sequential_model.save("saved_model")    # raises ValueError
sequential_model(np.random.rand(3, 5))   # call the model once
sequential_model.export("saved_model")   # writes a SavedModel
```

The `save()` call raises `ValueError: Invalid filepath extension for saving`, whose message asks for a `.keras` or `.h5` extension and says to use `model.export(filepath)` to export a SavedModel ✅[^kmig]. After the model has been called once on a `(3, 5)` array, `export("saved_model")` reports an endpoint `'serve'` taking `TensorSpec(shape=(3, 5), dtype=tf.float32)` and returning `TensorSpec(shape=(3, 2), dtype=tf.float32)` ✅[^kmig].

## 5. Reference & invariants

### Versions

- TensorFlow 2.22.0's release notes say it pinned stable `keras >= 3.12.0`, replacing `keras-nightly` ✅[^tf222].
- Breaking change in TensorFlow 2.22: the TensorBoard dependency is no longer included by default, so users of `tf.keras.callbacks.TensorBoard` must install `tensorboard` separately, or TensorFlow raises an `ImportError` ✅[^tf222].

### `compile()` and `fit()`

- To train with `fit()`, you specify a loss function and an optimizer, and optionally metrics, as arguments to `compile()`; `metrics` should be a list ✅[^kfit].
- `validation_split` should be higher than 0 and lower than 1; it takes the last fraction of the arrays passed to `fit()`, before any shuffling, and can only be used with NumPy data ✅[^kfit].

### Saving and loading

- `Model.save(filepath, overwrite=True, zipped=None, **kwargs)`: `zipped` defaults to a zipped `.keras` archive when saving locally and to an unzipped directory when saving on the Hugging Face Hub ✅[^ksaveapi]. Which file extensions `filepath` accepts is an open conflict between Rank 1 pages (§6).
- Keras 3.16.0 removed the unsupported `model.weights.npz` storage: `.keras` archives with NPZ weights no longer load ✅[^k316].
- When saving a model that includes custom objects, such as a subclassed `Layer`, you **must** define a `get_config()` method; constructor arguments that are not base Python types must also be deserialized explicitly, either in `__init__()` or by overriding `from_config()` ✅[^ksave].

### Export

- `Model.export(filepath, format="tf_saved_model", verbose=None, input_signature=None, **kwargs)`; the supported formats are `"tf_saved_model"`, `"xla_saved_model"`, `"onnx"`, `"openvino"`, `"litert"` and `"torch"` ✅[^kexport]. ONNX is the Open Neural Network Exchange format; the export page labels LiteRT as TFLite.
- `keras.layers.TFSMLayer(filepath, call_endpoint="serving_default")` reloads a TensorFlow SavedModel as a Keras layer and works with any SavedModel, not only ones Keras wrote (for example TF-Hub models); your `call_endpoint` might have a different name ✅[^kmig].

### Callbacks

- `ModelCheckpoint(filepath, monitor="val_loss", verbose=0, save_best_only=False, save_weights_only=False, mode="auto", save_freq="epoch", initial_value_threshold=None)` ✅[^kckpt].
- With `save_weights_only=True`, the path needs to end with `.weights.h5` ✅[^kckpt].
- A weights-only checkpoint includes the optimizer state if the model was compiled when it was saved; to resume training with that state, you **must** compile the model before loading the weights ✅[^kckpt].
- `EarlyStopping(monitor='val_loss', min_delta=0, patience=0, verbose=0, mode='auto', baseline=None, restore_best_weights=False, start_from_epoch=0)` ✅[^tfes].
- The quantity `EarlyStopping` monitors needs to be in the `logs` dict, so the loss or metric must be passed at `compile()` ✅[^tfes].

### The `training` argument and `BatchNormalization`

- `BatchNormalization` in training (`fit()`, or a call with `training=True`) normalizes with the mean and standard deviation of the current batch; in inference (`evaluate()`, `predict()`, or `training=False`, the default) it uses a moving average of the statistics seen during training ✅[^tfbn].
- `moving_mean` and `moving_var` are non-trainable variables updated each time the layer is called in training mode ✅[^tfbn].
- For `BatchNormalization`, setting `trainable = False` also makes the layer run in inference mode, and a change of `trainable` after `compile()` takes effect only when `compile()` is called again ✅[^tfbn].

### Legacy Keras 2

- The legacy Keras 2 package is released on PyPI as `tf_keras` (equivalently `tf-keras`). To make `tf.keras` point to it on TensorFlow 2.16+, install `tf_keras` (TensorFlow does not install it by default) and export `TF_USE_LEGACY_KERAS=1`; when set from Python with `os.environ`, it must come before any `import tensorflow` ✅[^kmig].

## 6. Trade-offs, pitfalls & misconceptions

### Choosing a training style

`fit()` with a custom `train_step` keeps the conveniences of `fit()` (callbacks, progress bar, metric reset) while you control the step; a loop written from scratch gives the lowest-level control, and you rebuild those conveniences yourself (§3.3, §3.4). A `train_step` written with `tf.GradientTape` ties the model to the TensorFlow backend (misconception 7).

### Misconception 1: "`tf.keras` is still Keras 2"

**False.** Starting with TensorFlow 2.16, `pip install tensorflow` installs Keras 3, and with TensorFlow >= 2.16 and Keras 3, `tf.keras` is Keras 3 by default ✅[^kmig]. Keras 2 is reached through the `tf_keras` package: `import tf_keras as keras`, or `tf.keras` with `TF_USE_LEGACY_KERAS=1` (§5). **Harm:** a user on the Keras team's incompatibility issue reports that Keras 3 changed `hard_sigmoid` without listing it, which silently alters the output of every model using it that was trained with old `tf.keras` versions when run on TF >= 2.16 ✅[^gh18467]. **Instead:** import `keras` and port to Keras 3, or pin Keras 2 explicitly with `tf_keras` and `TF_USE_LEGACY_KERAS=1` set before TensorFlow is imported.

### Misconception 2: "`model.save('my_dir')` writes a SavedModel"

**False.** Saving to the TF SavedModel format through `model.save()` is no longer supported in Keras 3 ✅[^kmig]. **Harm:** the call raises `ValueError: Invalid filepath extension for saving` (§4.5), and `keras.models.load_model()` on a SavedModel raises `ValueError: File format not supported`, because Keras 3 only supports V3 `.keras` files and legacy H5 (`.h5`) files; the message suggests reloading a SavedModel as an inference-only layer with `keras.layers.TFSMLayer` ✅[^kmig]. **Instead:** use `model.export(filepath)` to write a SavedModel, reload it with `tf.saved_model.load` (§3.6) or wrap it in `keras.layers.TFSMLayer` for inference (§5), and keep `.keras` for models you will reload and train.

*Losing side (Rank 6 against Rank 1):* the Keras team's incompatibility issue suggests `tf.save_model.save(model)` (spelled that way) as the alternative ✅[^gh18467]. The migration guide (Rank 1) and the error message itself name `model.export(filepath)`, which governs this doc; the issue's alternative is not checked here.

### Misconception 3: "A subclassed model saves and reloads like a functional one"

**False.** A functional model is a data structure that can be saved and recreated without the original code, whereas to serialize a subclassed model it is necessary to specify `get_config()` and `from_config()` at the model level ✅[^kfunc]. **Harm:** on TensorFlow 2.17, a registered subclassed model whose `__init__()` took no arguments trained and saved, but `load_model` failed with `TypeError: <class '__main__.MModel'> could not be deserialized properly`, the cause being `MModel.__init__() got an unexpected keyword argument 'trainable'` ✅[^forum37971]. **Instead:** give the subclass `get_config()` and `from_config()` (§5), and accept `**kwargs` in `__init__()` and pass them on to `super().__init__()`.

*Losing side (Rank 6 against Rank 1):* in that thread the poster fixed the error by passing the keyword arguments to the superclass and removing `get_config()` ✅[^forum37971]. That held for a constructor with no arguments of its own; the Rank 1 rule above governs.

### Misconception 4: "The `training` argument does not matter"

**False.** Layers such as `BatchNormalization` and `Dropout` behave differently in training and inference, and exposing a boolean `training` argument in `call()` is what lets `fit()` and the other built-in loops use them correctly ✅[^ksub]. **Harm:** a custom layer written like the guide's `CustomDropout` applies dropout only when `training` is truthy and otherwise returns its inputs unchanged ✅[^ksub], so a call that leaves `training` unset (`None`) applies no dropout to such a layer; and since every training-mode call of `BatchNormalization` updates its moving statistics (§5), a validation pass run with `training=True` changes the statistics later inference uses. **Instead:** call `model(x, training=True)` in the train step and `model(x, training=False)` for validation, as §3.4 does, and accept `training=None` in custom `call()` methods. Freezing is a separate idea: only for `BatchNormalization` does `trainable = False` also switch to inference mode (§5).

### Misconception 5: "Custom objects reload without registration"

**False.** A `.keras` file does not store the Python code of custom objects, so `load_model` needs their definitions through registration (preferred), `custom_objects` passed at load time, or a custom object scope ✅[^ksave]. **Harm:** a user who restarted their Colab session and called `load_model` without re-running the decorated class definition got `TypeError: Could not locate class 'CustomLayer'`, with the saved config naming `'registered_name': 'MyLayers>CustomLayer'` ✅[^colab4753]. **Instead:** import the module that defines and registers the class before calling `load_model`, or pass `custom_objects={...}`.

### Misconception 6: "`safe_mode=True` makes loading an untrusted model safe"

**False.** `safe_mode` (default `True`) disallows unsafe lambda deserialization, and it applies only to the Keras v3 format ✅[^ksaveapi]. **Harm:** the CVE-2025-9905 report (CVE = Common Vulnerabilities and Exposures) shows that loading a legacy `.h5`/`.hdf5` model with `load_model` silently ignored `safe_mode`, so a `Lambda` layer could run arbitrary code with the Keras application's privileges even with `safe_mode=True`, and Google's OSS VRP panel stated it does not treat Keras `safe_mode` as a security boundary ✅[^cve9905]. The report's timeline lists Keras 3.11.3, released 22 August 2025, with fixes ✅[^cve9905]. **Instead:** treat a model file from an untrusted source like untrusted code (see the pickle doc under Related), and prefer `.keras` with `safe_mode` left on.

*Not a conflict:* the Keras reference scopes `safe_mode` to the Keras v3 format, and the report calls the silent ignoring for `.h5` a vulnerability; both describe the same behaviour.

### Misconception 7: "Keras 3 code runs unchanged on every backend"

**False.** Keras 3 code with the TensorFlow backend works with native TensorFlow APIs, but backend-agnostic code must replace all `tf.*` calls with Keras APIs (`keras.ops.*` for `tf.*`, `tf.math.*` and `tf.linalg.*`), convert custom `train_step`/`test_step` methods to a multi-framework implementation, and use stateless `keras.random` ops correctly ✅[^kmig]. **Harm:** a custom `train_step()` or `test_step()` that uses TensorFlow-only APIs such as `tf.GradientTape` needs a different implementation for each backend you want to support ✅[^kmig]. **Instead:** use `keras.ops` inside layers, and where possible override `Model.compute_loss()` instead of `train_step()`.

### Other Keras 2 to 3 breaking changes a TensorFlow user hits

- **No autograph in `call()`.** Keras 3 does not enable TF autograph on a custom layer's `call()`, so Python control flow on tensors in `call()` can raise `OperatorNotAllowedInGraphError` when the layer runs in a graph (the guide's example uses `predict()`); use cond ops or decorate `call()` with `@tf.function` ✅[^kmig].
- **`tf.Variable` attributes.** A `tf.Variable` set as an attribute of a Keras 3 layer or model is not tracked, and the model warns that it does not have any trainable weights; the fix is `self.add_weight()` or `keras.Variable` ✅[^kmig].

*Losing side (Rank 6 against Rank 1):* the migration guide says `keras.layers.ThresholdedReLU` is removed and to use the `ReLU` layer with its `threshold` argument ✅[^kmig]. The Keras team's issue lists "ThresholdedReLU layer is removed (subsumed by ReLU)" under a heading saying these items "will work when accessing Keras 3 via the new tf.keras" ✅[^gh18467]. The Rank 1 guide governs: write `ReLU(threshold=...)`.

### Early stopping keeps the last weights by default

The callbacks guide's hand-written `EarlyStoppingAtMinLoss` always restores the best weights with `set_weights` when it stops, but with the built-in `EarlyStopping`, `restore_best_weights=False` (the default) keeps the weights from the last step of training ✅[^kcb][^tfes]. Expecting the guide's behaviour from the built-in callback leaves the model at its last epoch, not its best.

### ⚖️ open conflict: can `model.save()` still write `.h5` in Keras 3?

- One side: the saving guide says the only supported format in Keras 3 is the "Keras v3" format, which uses the `.keras` extension ✅[^ksave] (Rank 1); the `Model.save` reference says `filepath` must end in `.keras` unless the model is saved as an unzipped directory with `zipped=False` ✅[^ksaveapi] (Rank 1).
- Other side: the migration guide's `save()` error message asks for either a `.keras` extension (recommended) or a `.h5` extension ✅[^kmig] (Rank 1); the `ModelCheckpoint` reference likewise says a whole-model checkpoint path should end with `.keras` or `.h5` ✅[^kckpt] (Rank 1).
- No other Rank 1 source here settles it. Loading legacy `.h5` is not in dispute (misconception 2). Saving to `.keras` works under both readings.

### ⚖️ open conflict: `reset_states()` or `reset_state()`?

- The `train_step` guide says the model calls `reset_states()` on any object listed in its `metrics` property ✅[^ktrainstep] (Rank 1).
- The custom-loop guide says to call `metric.reset_state()` to clear a metric's state ✅[^kloop] (Rank 1).
- Both guides were last modified in 2023, and no saved Rank 1 page settles the name for Keras 3.12 to 3.16.

## References

- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras team (keras.io), 2023. Rank 1. Backs: `tf.keras` in TF 2.16+, `tf_keras`, `TF_USE_LEGACY_KERAS`, save and load errors, `TFSMLayer`, export output, backend-agnostic rules, breaking changes. [^kmig]
- [Save, serialize, and export models](https://keras.io/guides/serialization_and_saving/) — Keras team (keras.io), 2023. Rank 1. Backs: model components, `.keras` contents, custom objects, `get_config`/`from_config`, registration, `.weights.h5`. [^ksave]
- [Whole model saving & loading](https://keras.io/api/models/model_saving_apis/model_saving_and_loading/) — Keras team (keras.io), 2026. Rank 1. Backs: `Model.save`, `load_model` signature, file-like objects, `safe_mode`. [^ksaveapi]
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras team (keras.io), 2026. Rank 1. Backs: `Model.export`, formats, reloading, `ExportArchive`. [^kexport]
- [Models API](https://keras.io/api/models/) — Keras team (keras.io), 2026. Rank 1. Backs: the three ways to create models. [^kmodels]
- [Getting started with Keras](https://keras.io/getting_started/) — Keras team (keras.io), 2026. Rank 1. Backs: `KERAS_BACKEND` and when it must be set. [^kgs]
- [Training & evaluation with the built-in methods](https://keras.io/guides/training_with_built_in_methods/) — Keras team (keras.io), 2023. Rank 1. Backs: `compile`/`fit`, `validation_split`, the MNIST example. [^kfit]
- [The Functional API](https://keras.io/guides/functional_api/) — Keras team (keras.io), 2023. Rank 1. Backs: construction-time checks, subclassed-model state and serialization. [^kfunc]
- [Making new layers and models via subclassing](https://keras.io/guides/making_new_layers_and_models_via_subclassing/) — Keras team (keras.io), 2023. Rank 1. Backs: `Model` versus `Layer`, the `training` argument, `CustomDropout`. [^ksub]
- [Customizing what happens in `fit()` with TensorFlow](https://keras.io/guides/custom_train_step_in_tensorflow/) — Keras team (keras.io), 2023. Rank 1. Backs: `train_step`, `compute_loss`, metrics, `test_step`, the example run. [^ktrainstep]
- [Writing a training loop from scratch in TensorFlow](https://keras.io/guides/writing_a_custom_training_loop_in_tensorflow/) — Keras team (keras.io), 2023. Rank 1. Backs: the `GradientTape` loop, metrics, `@tf.function`, timings. [^kloop]
- [Writing your own callbacks](https://keras.io/guides/writing_your_own_callbacks/) — Keras team (keras.io), 2023. Rank 1. Backs: hook methods, `self.model`, the early-stopping example. [^kcb]
- [ModelCheckpoint](https://keras.io/api/callbacks/model_checkpoint/) — Keras team (keras.io), 2026. Rank 1. Backs: `ModelCheckpoint` arguments, file-name rules, resuming from weights. [^kckpt]
- [tf.keras.Layer | TensorFlow v2.22.0](https://www.tensorflow.org/api_docs/python/tf/keras/Layer?hl=en) — Google (tensorflow.org), 2026. Rank 1. Backs: the `Layer` contract, `build`, `call` arguments. [^tflayer]
- [tf.keras.callbacks.EarlyStopping | TensorFlow v2.22.0](https://www.tensorflow.org/api_docs/python/tf/keras/callbacks/EarlyStopping) — Google (tensorflow.org), 2026. Rank 1. Backs: `EarlyStopping` arguments, defaults and example. [^tfes]
- [tf.keras.layers.BatchNormalization | TensorFlow v2.22.0](https://www.tensorflow.org/api_docs/python/tf/keras/layers/BatchNormalization) — Google (tensorflow.org), 2026. Rank 1. Backs: training versus inference behaviour, `trainable`. [^tfbn]
- [Release TensorFlow 2.22.0](https://github.com/tensorflow/tensorflow/releases/tag/v2.22.0) — TensorFlow team (GitHub release notes), 2026. Rank 1. Backs: the `keras >= 3.12.0` pin, the TensorBoard dependency. [^tf222]
- [Release Keras 3.16.0](https://github.com/keras-team/keras/releases/tag/v3.16.0) — Keras team (GitHub release notes), 2026. Rank 1. Backs: NPZ weights removal. [^k316]
- [Keras 2 <> Keras 3 incompatibilities · Issue #18467](https://github.com/keras-team/keras/issues/18467) — keras-team/keras GitHub issue and its comments, 2023. Rank 6. Backs: §6 only: incompatibility list, `hard_sigmoid` report. [^gh18467]
- [Tensorflow 2.17 - Saving custom model does not work for me](https://discuss.ai.google.dev/t/tensorflow-2-17-saving-custom-model-does-not-work-for-me/37971) — Google AI Developers Forum thread, 2024. Rank 6. Backs: §6 only: subclassed model reload failure and fix. [^forum37971]
- [Cannot save and load custom model after updating to keras 3 · Issue #4753](https://github.com/googlecolab/colabtools/issues/4753) — googlecolab/colabtools GitHub issue, 2024. Rank 6. Backs: §6 only: unregistered class load error. [^colab4753]
- [CVE-2025-9905 - Bypassing Keras safe_mode (once again) for Arbitrary Code Execution via Legacy File Format (HDF5) · Issue #7](https://github.com/io-no/CVE-Reports/issues/7) — io-no/CVE-Reports GitHub issue, 2025. Rank 6. Backs: §6 only: `safe_mode` ignored for `.h5`. [^cve9905]

## Related

- [TensorFlow topic index](../index.md): the topic this doc belongs to.
- [Training loop and debugging](../../machine-learning/deep-learning/training-loop-and-debugging.md): the training loop and how to debug it (PyTorch examples).
- [Neural networks and backpropagation](../../machine-learning/deep-learning/neural-networks-and-backpropagation.md): forward pass, backpropagation and automatic differentiation, which `GradientTape` provides.
- [Optimizers and learning-rate schedules](../../machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md): the optimizers and schedules passed to `compile()`.
- [Normalization and dropout](../../machine-learning/deep-learning/normalization-and-dropout.md): why dropout and batch normalization differ between training and evaluation (the idea behind `training=`).
- [Pickle serialization](../../python/standard-library/pickle-serialization.md): why loading untrusted serialized code is unsafe (context for `safe_mode`).
