---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow/keras
status: verified
applies-to: ["TensorFlow 2.22.0 with Keras 3 (keras >= 3.12.0), TensorFlow backend", "keras.io guides and API pages, read 2026-12-16", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, keras, keras-3, save, load-model, keras-format, weights-h5, custom-objects, register-keras-serializable, safe-mode, model-export, savedmodel, tfsmlayer, modelcheckpoint]
derived-from: [tensorflow/keras/keras-deep-dive.md]
ranked-sources: true
---

# Save and reload a Keras 3 model, and export it for serving

## Summary
**TL;DR:** Save a model you will reload and keep training as one `.keras` file with `model.save("name.keras")`, which holds its architecture, weights and optimizer state ✅[^ksaveapi]; save weights alone to a file ending in `.weights.h5` ✅[^ksave]; and use `model.export(path)` to write a TensorFlow SavedModel for inference ✅[^kexport]. Custom classes reload only if Keras can find their code at load time, and `load_model` refuses Python lambdas unless `safe_mode=False` ✅[^ksave][^ksaveapi]. Every step below has a lab check, and every error has its exact message in Troubleshooting.
**Use this when:** you save or reload a Keras model on TensorFlow 2.16 or later; a `save`, `save_weights`, `load_model` or `ModelCheckpoint` call raises an error; you hand a trained model to a server.
**Not this doc:** what each format is and the Keras 2 to 3 changes → `tensorflow/keras/keras-3-and-tensorflow.md`; serving a SavedModel, TensorFlow checkpoints and LiteRT → `tensorflow/deployment/`; why loading untrusted serialized code is unsafe → `python/standard-library/pickle-serialization.md`.

## Goal & prerequisites
**End state:** one `.keras` file that reloads with the same predictions and its optimizer; a weights-only file; a model with custom classes that reloads in a fresh process; and an exported SavedModel directory that loads without Keras's training API.

**You need:**
- TensorFlow 2.22 with Keras 3 (in the lab, `keras` 3.16.0 on the TensorFlow backend).
- The Python code of every custom layer, model or function the model uses, importable in the process that loads it.

**Terms:**
- **`.keras` file:** a zip archive with a JSON configuration (`config.json`), an H5-based weights file such as `model.weights.h5`, and a JSON metadata file storing things such as the Keras version ✅[^ksave]. H5 is HDF5 (Hierarchical Data Format version 5), a container format for arrays. Analogy: the editable project file you reopen to keep working.
- **Config:** the dict `get_config()` returns, holding the arguments `__init__()` needs; at load time `from_config(config)` calls `__init__()` with them ✅[^ksave]. Example: `{"factor": 3.0, ...}` for a layer built as `Scale(3.0)`.
- **SavedModel:** TensorFlow's directory format for a model, which `model.export()` writes by default (`format="tf_saved_model"`) ✅[^kexport]. Analogy: the flattened print you hand to a server.

## Steps
1. **Save the whole model to a `.keras` path.** `Model.save(filepath, overwrite=True, zipped=None, **kwargs)` saves the configuration, the weights and the optimizer's state, so the model can be reinstantiated in the same state ✅[^ksaveapi]. The saving guide's rule is that the file needs to end with `.keras` ✅[^ksave].
   ```python
   model.save("model.keras")
   ```
2. **Reload it.** `keras.saving.load_model(filepath, custom_objects=None, compile=True, safe_mode=True)`; if the original model was compiled and `compile=True`, the returned model is compiled ✅[^ksaveapi].
   ```python
   restored = keras.models.load_model("model.keras")
   ```
3. **Give every custom class a config.** When a model includes custom objects, such as a subclassed `Layer`, you must define `get_config()`; if a constructor argument is not a base Python type, you must also deserialize it explicitly in `from_config()`; the default `from_config()` returns `cls(**config)` ✅[^ksave]. The guide's `CustomLayer(sublayer, **kwargs)` example passes those `**kwargs` to `super().__init__()` ✅[^ksave].
   ```python
   @keras.saving.register_keras_serializable(package="lab")
   class Scale(keras.layers.Layer):
       def __init__(self, factor=1.0, **kw):
           super().__init__(**kw); self.factor = factor
       def call(self, x):
           return x * self.factor
       def get_config(self):
           return {**super().get_config(), "factor": self.factor}
   ```
4. **Make the class findable at load time.** A `.keras` file does not store the Python code of custom objects, so `load_model` needs their definitions through registration (preferred), `custom_objects` passed at load time, or a custom object scope ✅[^ksave]. The `@keras.saving.register_keras_serializable` decorator registers the class globally; left blank, the package defaults to `Custom` and the name to the class name ✅[^ksave]. Import the module that defines the class before calling `load_model`, or pass the class in:
   ```python
   restored = keras.models.load_model("sub.keras", custom_objects={"Sub": Sub})
   ```
5. **Save weights only, when the code rebuilds the architecture.** `model.save_weights(filepath)` writes the weights, and the filename should end in `.weights.h5` ✅[^ksave]; `model.load_weights(filepath)` reads them back ✅[^ksave].
   ```python
   model.save_weights("model.weights.h5")
   model.load_weights("model.weights.h5")
   ```
6. **Checkpoint during training.** `keras.callbacks.ModelCheckpoint(filepath, monitor="val_loss", verbose=0, save_best_only=False, save_weights_only=False, mode="auto", save_freq="epoch", initial_value_threshold=None)`; with `save_weights_only=True` the path needs to end with `.weights.h5` ✅[^kckpt]. A weights-only checkpoint includes the optimizer state if the model was compiled when it was saved, and to resume training with that state you must compile the model before loading the weights ✅[^kckpt].
   ```python
   ckpt = keras.callbacks.ModelCheckpoint("best.keras", save_best_only=True)
   ```
7. **Export for inference.** `Model.export(filepath, format="tf_saved_model", verbose=None, input_signature=None, **kwargs)` exports the model as an artifact for inference ✅[^kexport]. Reload it in another process with `tf.saved_model.load(path)` and call its `serve` endpoint ✅[^kexport], or wrap it as a Keras layer with `keras.layers.TFSMLayer(filepath, call_endpoint="serving_default")`, which works with any SavedModel, not only ones Keras wrote ✅[^kmig]. For chosen endpoints, `keras.export.ExportArchive` uses `track()` for the models, `add_endpoint()` for each endpoint and `write_out()` to save ✅[^kexport].
   ```python
   model.export("exported")
   served = tf.saved_model.load("exported")
   y = served.serve(x)
   ```
8. **Keep `safe_mode` on for files you did not make.** `safe_mode` (default `True`) disallows unsafe lambda deserialization; with `safe_mode=False`, loading can trigger arbitrary code execution, and the argument applies only to the Keras v3 format ✅[^ksaveapi]. Pass `safe_mode=False` only for a file whose source you trust.

## Verify
The lab script `probe_keras.py` ran each step on a functional model trained with Adam (TensorFlow 2.22.0, Keras 3.16.0, CPU only). Run the same checks; the expected output is what the lab printed ✅[^lab].

| Check | Command | Expected output |
|---|---|---|
| Step 1: the `.keras` file is a zip with three members | `zipfile.is_zipfile(p)`, `sorted(zipfile.ZipFile(p).namelist())` | `True`, `['config.json', 'metadata.json', 'model.weights.h5']` |
| Step 2: the reload predicts the same and kept its optimizer | `np.allclose(r.predict(x[:4]), model.predict(x[:4]))`, `type(r.optimizer).__name__` | `True`, `Adam` |
| Steps 3–4: a registered layer with `get_config()` | `keras.models.load_model("scale.keras").layers[0].factor` | `3.0` |
| Step 4: an unregistered subclassed model passed in | `load_model(ps, custom_objects={"Sub": Sub})`, then `type(r2).__name__`, `r2.units` | `Sub`, `8` (the constructor default; `Sub` has no `get_config()` override, so this run does not show a non-default value surviving) |
| Step 5: weights to a `.weights.h5` name | `model.save_weights("w.weights.h5")` | no error |
| Step 6: a whole-model checkpoint path | `keras.callbacks.ModelCheckpoint("best.keras", save_best_only=True)` | no error |
| Step 7: what `export()` wrote | `sorted(os.listdir("exported"))` | `['assets', 'fingerprint.pb', 'saved_model.pb', 'variables']` |
| Step 7: the SavedModel reloads without Keras's training API | `sorted(sm.signatures.keys())`, `hasattr(sm, "fit")` | `['serve', 'serving_default']`, `False` |
| Step 7: `TFSMLayer` gives the model's predictions | `np.allclose(TFSMLayer("exported", call_endpoint="serve")(x[:4]), model.predict(x[:4]), atol=1e-6)` | `True` |
| Step 8: a trusted lambda model with `safe_mode=False` | `type(load_model("lambda.keras", safe_mode=False)).__name__` | `Sequential` |

## Troubleshooting
The messages below are copied from the lab run's output (Keras 3.16.0); `<user>` replaces the user name, and the lab printed some messages cut short, marked `…`.

| Symptom | Cause | Fix |
|---|---|---|
| `model.save("model_dir")` raises `` ValueError: Invalid filepath extension for saving. Please add either a `.keras` extension for the native Keras format (recommended) or a `.h5` extension. Use `model.export(filepath)` if you want to export a SavedModel for use with TFLite/TFServing/etc. Received: filepath=C:\Users\<user>\AppData\Local\Temp\tflab-xtn__le6\model_dir. `` ✅[^lab] | Saving to the TF SavedModel format through `model.save()` is no longer supported in Keras 3 ✅[^kmig] | Save to a `.keras` path (Step 1), or `model.export(filepath)` for a SavedModel (Step 7) ✅[^kmig] |
| `save_weights("w.h5")` raises `` ValueError: The filename must end in `.weights.h5`. Received: filepath=C:\Users\<user>\AppData\Local\Temp\tflab-xtn__le6\w.h5 `` ✅[^lab] | The weights filename should end in `.weights.h5` ✅[^ksave] | Rename to `w.weights.h5` (Step 5) |
| `load_model` raises `` TypeError: Could not locate class 'Sub'. Make sure custom classes and functions are decorated with `@keras.saving.register_keras_serializable()`. If they are already decorated, make sure they are all imported so that the decorator is run before trying to load them. Full object config: {'module': None, 'class_name': 'Sub', … `` ✅[^lab] | The `.keras` file holds no Python code for custom objects ✅[^ksave]. A Colab user hit the same error, for a class registered as `MyLayers>CustomLayer`, after restarting the session and loading without re-running the class definition ✅[^colab4753] | Register the class and import it before loading, or pass `custom_objects` (Step 4); in the lab, `custom_objects={"Sub": Sub}` loaded it ✅[^lab] |
| A registered subclassed model saves, but `load_model` raises `TypeError: <class '__main__.MModel'> could not be deserialized properly`, caused by `MModel.__init__() got an unexpected keyword argument 'trainable'` | A forum report on TensorFlow 2.17: the model's `__init__()` took no arguments and did not pass keyword arguments to `super().__init__()` ✅[^forum37971] | Accept `**kwargs` and pass them to `super().__init__()`, and define `get_config()` for the constructor's own arguments (Step 3) ✅[^ksave]. The poster's own fix also removed `get_config()` ✅[^forum37971] (Rank 6); that held for a constructor with no arguments of its own, and the Rank 1 rule in Step 3 governs |
| `load_model` raises `` ValueError: Requested the deserialization of a `Lambda` layer whose `function` is a Python lambda. This carries a potential risk of arbitrary code execution and thus it is disallowed by default. If you trust the source of the artifact, you can override this error by passing `safe_mode=False` to the loading function, or calling `keras.config.enable_unsafe_deserialization(). `` ✅[^lab] | `safe_mode=True`, the default, disallows unsafe lambda deserialization ✅[^ksaveapi] | For a trusted file, pass `safe_mode=False` (Step 8); for your own models, replace the lambda with a registered layer (Step 3) |
| `load_model("exported")` on a directory written by `model.export()` raises `` ValueError: File format not supported: filepath=C:\Users\<user>\AppData\Local\Temp\tflab-xtn__le6\exported. Keras 3 only supports V3 `.keras` files, legacy H5 format files (`.h5` extension). Note that the legacy SavedModel format is not supported by `load_model()` in Keras 3. In order to reload a TensorFlow SavedModel as an inference-only layer in Keras 3, use `keras.layers.TFSMLayer(… `` ✅[^lab] | `load_model` reads only `.keras` and legacy `.h5` files ✅[^kmig] | Use `tf.saved_model.load` or `keras.layers.TFSMLayer` (Step 7). In the lab, the SavedModel object had no `fit` attribute ✅[^lab]: keep the `.keras` file for further training |
| `ModelCheckpoint("ckpt")` raises `` ValueError: The filepath provided must end in `.keras` (Keras model format). Received: filepath=C:\Users\<user>\AppData\Local\Temp\tflab-xtn__le6\ckpt `` ✅[^lab] | A whole-model checkpoint needs a model-file extension ✅[^kckpt] | Use a name such as `best.keras` or `{epoch:02d}-{val_loss:.2f}.keras` ✅[^kckpt] |
| `ModelCheckpoint("ckpt.h5", save_weights_only=True)` raises `` ValueError: When using `save_weights_only=True` in `ModelCheckpoint`, the filepath provided must end in `.weights.h5` (Keras weights format). Received: filepath=C:\Users\<user>\AppData\Local\Temp\tflab-xtn__le6\ckpt.h5 `` ✅[^lab] | With `save_weights_only=True`, the path needs to end with `.weights.h5` ✅[^kckpt] | Rename to `ckpt.weights.h5` |
| ⚖️ open conflict: does `model.save("m.h5")` still work in Keras 3? | One side (Rank 1): the saving guide says the only supported format in Keras 3 is the "Keras v3" format, with the `.keras` extension ✅[^ksave], and the `Model.save` reference says `filepath` must end in `.keras` unless saving an unzipped directory with `zipped=False` ✅[^ksaveapi]. Other side (Rank 1): the migration guide's `save()` error message asks for a `.keras` extension (recommended) or a `.h5` extension ✅[^kmig], and the `ModelCheckpoint` reference says a whole-model checkpoint path should end with `.keras` or `.h5` ✅[^kckpt] | No Rank 1 page settles it. Observation beside it: in the lab run (Keras 3.16.0), `model.save("m.h5")` saved and logged `` You are saving your model as an HDF5 file via `model.save()` or `keras.saving.save_model(model)`. This file format is considered legacy. We recommend using instead the native Keras format, e.g. `model.save('my_model.keras')` or `keras.saving.save_model(model, 'my_model.keras')`. `` ✅[^lab]. Save new models to `.keras`, which both sides accept |
| Loading a `.h5` model from an untrusted source with `safe_mode=True` | `safe_mode` applies only to the Keras v3 format ✅[^ksaveapi] | Treat the file as untrusted code; see `tensorflow/keras/keras-3-and-tensorflow.md`, Lookup notes |

## Takeaways
- Save models you will reload or train further as `.keras`; use `model.export()` only for inference artifacts. [rule-candidate]
- Every custom layer or model gets `get_config()`, `**kwargs` passed to `super().__init__()`, and `@keras.saving.register_keras_serializable`. [rule-candidate]
- Import the modules that register custom classes before calling `load_model`.
- Name weights files `*.weights.h5`, and compile the model before `load_weights` when you resume training. [rule-candidate]
- Never pass `safe_mode=False` for a file from an untrusted source. [rule-candidate]

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-keras.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_keras.py`; p13 saving formats, their error messages, the `.keras` members, the `.h5` legacy warning, `save_weights` names, `model.export()` output and reloading; p14 custom objects, registration, `safe_mode` and lambdas; p17 `ModelCheckpoint` file names. The `.h5` warning also appears in `err-keras.txt` of the same run. [^lab]
- `tensorflow/keras/keras-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Save, serialize, and export models](https://keras.io/guides/serialization_and_saving/) — Keras team (keras.io), 2023. Rank 1. Backs: `.keras` contents, the `.keras` rule, custom objects, `get_config`/`from_config`, registration, `.weights.h5`. [^ksave]
- [Whole model saving & loading](https://keras.io/api/models/model_saving_apis/model_saving_and_loading/) — Keras team (keras.io), 2026. Rank 1. Backs: `Model.save`, `load_model`, `safe_mode`. [^ksaveapi]
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras team (keras.io), 2026. Rank 1. Backs: `Model.export`, reloading with `tf.saved_model.load`, `ExportArchive`. [^kexport]
- [ModelCheckpoint](https://keras.io/api/callbacks/model_checkpoint/) — Keras team (keras.io), 2026. Rank 1. Backs: `ModelCheckpoint` arguments, file-name rules, resuming from weights. [^kckpt]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras team (keras.io), 2023. Rank 1. Backs: SavedModel through `save()` and `load_model()` no longer supported, the error message, `TFSMLayer`. [^kmig]
- [Tensorflow 2.17 - Saving custom model does not work for me](https://discuss.ai.google.dev/t/tensorflow-2-17-saving-custom-model-does-not-work-for-me/37971) — Google AI Developers Forum thread, 2024. Rank 6. Backs: Troubleshooting, the subclassed-model reload error and fix. [^forum37971]
- [Cannot save and load custom model after updating to keras 3 · Issue #4753](https://github.com/googlecolab/colabtools/issues/4753) — googlecolab/colabtools GitHub issue, 2024. Rank 6. Backs: Troubleshooting, the unregistered-class error after a session restart. [^colab4753]

## Related
- `tensorflow/keras/keras-3-and-tensorflow.md` — the formats side by side and the misconceptions about them.
- `tensorflow/keras/layers-and-models.md` — subclassed models and when their weights exist.
- `tensorflow/keras/training-with-fit-and-custom-loops.md` — `fit()` and callbacks, where `ModelCheckpoint` runs.
- `tensorflow/deployment/` — SavedModel, TensorFlow Serving and LiteRT.
- `tensorflow/lab-setup.md` — how to repeat the lab run quoted here.
- `python/standard-library/pickle-serialization.md` — why loading untrusted serialized code is unsafe.
