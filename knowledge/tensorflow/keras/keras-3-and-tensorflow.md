---
schema: knowledge-doc/v1
type: reference
topic: tensorflow/keras
status: verified
applies-to: ["TensorFlow 2.22.0 with Keras 3 (keras >= 3.12.0), up to keras 3.16.0", "keras.io guides and API pages, TensorFlow 2.22.0 and Keras 3.16.0 release notes, read 2026-12-16", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, keras, keras-3, tf-keras, tf_keras, keras-backend, keras-ops, saving-formats, savedmodel, migration, keras-2]
derived-from: [tensorflow/keras/keras-deep-dive.md]
ranked-sources: true
---

# Keras 3 in TensorFlow 2.22: packages, backend, formats and Keras 2 changes

## Summary
**TL;DR:** Since TensorFlow 2.16, `pip install tensorflow` installs Keras 3 and `tf.keras` is Keras 3 by default ✅[^kmig]; TensorFlow 2.22.0 pins `keras >= 3.12.0` ✅[^tf222]. Keras 2 survives only as the separate `tf_keras` package ✅[^kmig]. The backend is fixed when Keras is imported ✅[^kgs], `tf.*` code ties a model to the TensorFlow backend ✅[^kmig], and `model.save()` no longer writes a SavedModel ✅[^kmig]. This page lists the packages, the backend setting, the save formats and the Keras 2 to 3 changes, with six common misconceptions refuted under Lookup notes.
**Use this when:** you check which Keras a TensorFlow 2.22 program runs; you port Keras 2 or `tf.keras` 2.x code; you pick a save format; you want code that also runs on JAX or PyTorch.
**Not this doc:** the steps to save and reload, with exact error messages → `tensorflow/keras/saving-and-loading-keras-models.md`; installing TensorFlow and version support → `tensorflow/install-and-versions/`; layers and models → `tensorflow/keras/layers-and-models.md`.

## Scope
Keras 3 as TensorFlow 2.22 installs it, on the TensorFlow backend: the three names a TensorFlow user meets (`keras`, `tf.keras`, `tf_keras`), how the backend is chosen and which code is tied to it, the save and export formats, and the Keras 2 to 3 changes that break TensorFlow code. Versions: TensorFlow 2.22.0 with `keras >= 3.12.0`; the lab ran `keras` 3.16.0.

Terms:
- **Backend:** the framework that runs Keras's computations. Analogy: the engine under a car body; Keras 3 is the body and can sit on the TensorFlow, JAX or PyTorch engine. Example: `KERAS_BACKEND=tensorflow`.
- **`keras.ops`:** Keras's backend-neutral operation namespace, which implements the NumPy API ✅[^kmig]. Example: `keras.ops.matmul(a, b)` in place of `tf.matmul(a, b)`.

## Catalog

### The three Keras names

| Name | What it is | How to get it | In the lab (TensorFlow 2.22.0) |
|---|---|---|---|
| `keras` | Keras 3; TensorFlow 2.22.0 pinned stable `keras >= 3.12.0`, replacing `keras-nightly` ✅[^tf222] | Installed by `pip install tensorflow` since TensorFlow 2.16 ✅[^kmig] | `keras 3.16.0 \| backend: tensorflow` ✅[^labenv] |
| `tf.keras` | With TensorFlow >= 2.16 and Keras 3, `from tensorflow import keras` is Keras 3 by default ✅[^kmig] | Comes with TensorFlow | `tf.keras is keras: keras._tf_keras.keras \| tf.keras.__version__ = 3.16.0 \| same Model class: True` ✅[^labenv] |
| `tf_keras` (also `tf-keras`) | The legacy Keras 2 package, still released on PyPI; `-` and `_` are equivalent in PyPI names ✅[^kmig] | `pip install tf_keras`, then `import tf_keras as keras`; TensorFlow does not install it by default ✅[^kmig] | Not installed |
| `TF_USE_LEGACY_KERAS=1` | Makes `tf.keras` point to `tf_keras` on TensorFlow 2.16+ ✅[^kmig] | Export it in the shell, or set `os.environ["TF_USE_LEGACY_KERAS"] = "1"` before any `import tensorflow` ✅[^kmig] | Not set |

### The backend setting

| Setting | Values | When it takes effect | In the lab |
|---|---|---|---|
| `KERAS_BACKEND` environment variable, or `~/.keras/keras.json` | Options include `"jax"`, `"torch"` and `"tensorflow"` ✅[^kgs] | Must be configured before Keras is imported; cannot be changed after the import ✅[^kgs] | Setting `KERAS_BACKEND="jax"` after `import keras` left the backend as `tensorflow`, and `keras.ops.add(1, 2)` returned `3` ✅[^lab] |

### Code tied to the TensorFlow backend

| Code | On the TensorFlow backend | For backend-agnostic code |
|---|---|---|
| `tf.*`, `tf.math.*`, `tf.linalg.*` calls | Work: Keras 3 code with the TensorFlow backend works with native TensorFlow APIs ✅[^kmig] | Replace them with `keras.ops.*` ✅[^kmig] |
| Custom `train_step` / `test_step` with `tf.GradientTape` | TensorFlow-only APIs ✅[^kmig]; the Keras guide that shows this pattern can only be run with the TensorFlow backend ✅[^ktrainstep] | A different `train_step` per backend, or override `Model.compute_loss()` where that is enough ✅[^kmig] |
| Random operations in layers | — | Use stateless `keras.random` ops correctly ✅[^kmig] |
| `model.export(..., format="xla_saved_model")` | — | JAX backend only ✅[^kexport] |

### Save and export formats

| Format | Written by | Read back by | Holds |
|---|---|---|---|
| `.keras` ("Keras v3") | `model.save("name.keras")` ✅[^ksave] | `keras.saving.load_model()` ✅[^ksaveapi] | A zip of `config.json`, an H5 weights file such as `model.weights.h5`, and a JSON metadata file ✅[^ksave]: the configuration, the weights and the optimizer's state ✅[^ksaveapi] |
| `.weights.h5` | `model.save_weights(filepath)`; the filename should end in `.weights.h5` ✅[^ksave] | `model.load_weights()` ✅[^ksave] | Weights only |
| Legacy `.h5` | Writing it with `model.save()` is an open conflict between official pages (`tensorflow/keras/saving-and-loading-keras-models.md`, Troubleshooting) | `load_model()`, which in Keras 3 supports `.keras` and legacy H5 files ✅[^kmig] | The whole model in HDF5 (Hierarchical Data Format version 5) |
| TensorFlow SavedModel | `model.export(filepath)`, whose default format is `"tf_saved_model"` ✅[^kexport]; or `keras.export.ExportArchive` ✅[^kexport] | `tf.saved_model.load(path)`, called through its `serve` endpoint ✅[^kexport]; `keras.layers.TFSMLayer` ✅[^kmig]; not `load_model()` ✅[^kmig] | In the lab, the directory held `assets`, `fingerprint.pb`, `saved_model.pb` and `variables` ✅[^lab] |
| Other export formats | `model.export(format=...)` with `"xla_saved_model"`, `"onnx"`, `"openvino"`, `"litert"` or `"torch"` ✅[^kexport] | The matching runtime | ONNX is the Open Neural Network Exchange format. The export page labels LiteRT as TFLite ✅[^kexport] |
| `.keras` with NPZ weights | Storage removed in Keras 3.16.0 ✅[^k316] | No longer loads: Keras 3.16.0 removed the unsupported `model.weights.npz` storage ✅[^k316] | — |

### Keras 2 to 3 changes a TensorFlow user meets

| Area | Keras 2 (`tf.keras` before TensorFlow 2.16) | Keras 3 | Fix |
|---|---|---|---|
| `model.save("dir")` | Wrote a SavedModel | Saving to the TF SavedModel format through `model.save()` is no longer supported ✅[^kmig] | `model.export(filepath)` ✅[^kmig] |
| `load_model()` on a SavedModel | Loaded it | No longer supported ✅[^kmig] | `keras.layers.TFSMLayer(filepath, call_endpoint="serving_default")`, which works with any SavedModel; your endpoint may have another name ✅[^kmig] |
| Autograph on a custom layer's `call()` | Enabled by default ✅[^kmig] | Not enabled; Python control flow on tensors can raise `OperatorNotAllowedInGraphError` ✅[^kmig] | Use cond ops, or decorate `call()` with `@tf.function` ✅[^kmig] |
| `tf.Variable` set as a layer attribute | Tracked ✅[^kmig] | Not tracked; the model warns that it has no trainable weights ✅[^kmig] | `self.add_weight()` or `keras.Variable` ✅[^kmig] |
| A `tf` op on a `keras.Input` tensor | — | `ValueError: A KerasTensor cannot be used as input to a TensorFlow function` ✅[^kmig] | The equivalent op from `keras.ops`, such as `keras.ops.squeeze` ✅[^kmig] |
| `keras.layers.ThresholdedReLU` | Available | Removed ✅[^kmig] | `ReLU` with its `threshold` argument ✅[^kmig] |
| `tf.keras.callbacks.TensorBoard` | — | In TensorFlow 2.22, the TensorBoard dependency is no longer included by default; without `pip install tensorboard`, TensorFlow raises an `ImportError` ✅[^tf222] | `pip install tensorboard` ✅[^tf222] |

## Lookup notes
**Misconception 1: "`tf.keras` is still Keras 2."** False: with TensorFlow >= 2.16 and Keras 3, `tf.keras` is Keras 3 by default ✅[^kmig], and in the lab `tf.keras` reported version 3.16.0 and the same `Model` class as `keras` ✅[^labenv]. Harm: a user on the Keras team's incompatibility issue reports that Keras 3 redefined `hard_sigmoid` without listing it, which silently alters the output of every model using it that was trained with old `tf.keras` versions when run on TF >= 2.16 ✅[^gh18467]. Instead: port to Keras 3, or pin Keras 2 with `tf_keras` and `TF_USE_LEGACY_KERAS=1` set before TensorFlow is imported (Catalog).

**Misconception 2: "`model.save('my_dir')` writes a SavedModel."** False: that path is no longer supported in Keras 3 ✅[^kmig]; the call raises `ValueError: Invalid filepath extension for saving` (exact text in `tensorflow/keras/saving-and-loading-keras-models.md`, Troubleshooting). Instead: `model.export(filepath)` for a SavedModel, `.keras` for a model to reload and train. *Losing side (Rank 6 against Rank 1):* the Keras team's incompatibility issue suggests `tf.save_model.save(model)` (spelled that way) as the alternative ✅[^gh18467]; the migration guide and the error message name `model.export(filepath)` ✅[^kmig], which governs.

**Misconception 3: "A subclassed model saves and reloads like a functional one."** False: a functional model is a data structure that can be saved and recreated without the original code, whereas serializing a subclassed model needs `get_config()` and `from_config()` at the model level ✅[^kfunc]. Harm: a forum user's registered subclassed model, whose `__init__()` did not pass keyword arguments on, saved but failed to load with `could not be deserialized properly` ✅[^forum37971]. Instead: follow Step 3 of `tensorflow/keras/saving-and-loading-keras-models.md`.

**Misconception 4: "Custom objects reload without registration."** False: a `.keras` file does not store the Python code of custom objects, so `load_model` needs registration, `custom_objects` or a custom object scope ✅[^ksave]; in the lab, loading an unregistered subclass raised `TypeError: Could not locate class 'Sub'` ✅[^lab]. Instead: register the class and import its module before loading.

**Misconception 5: "`safe_mode=True` makes loading an untrusted model safe."** False: `safe_mode` disallows unsafe lambda deserialization and applies only to the Keras v3 format ✅[^ksaveapi]. Harm: the CVE-2025-9905 report (CVE = Common Vulnerabilities and Exposures) states that loading a legacy `.h5`/`.hdf5` model with `load_model` silently ignored `safe_mode`, so a `Lambda` layer could run arbitrary code with the Keras application's privileges even with `safe_mode=True` ✅[^cve9905]; Google's OSS VRP (Open Source Software Vulnerability Reward Program) panel stated it does not treat Keras `safe_mode` as a security boundary ✅[^cve9905]. The report's timeline lists Keras 3.11.3, released 22 August 2025, with fixes ✅[^cve9905]. Instead: treat a model file from an untrusted source like untrusted code, and prefer `.keras` with `safe_mode` left on. *Not a conflict:* the Keras reference scopes `safe_mode` to the v3 format, and the report calls the silent ignoring for `.h5` a vulnerability; both describe the same behaviour.

**Misconception 6: "Keras 3 code runs unchanged on every backend."** False: backend-agnostic code must replace all `tf.*` calls with Keras APIs, convert custom `train_step`/`test_step` methods to a multi-framework implementation, and use stateless `keras.random` ops correctly ✅[^kmig]. Harm: a `train_step()` built on `tf.GradientTape` needs a different implementation for each backend you want to support ✅[^kmig]. Instead: use `keras.ops` in layers, and where possible override `Model.compute_loss()` instead of `train_step()` ✅[^kmig].

**`ThresholdedReLU` in `tf.keras`.** *Losing side (Rank 6 against Rank 1):* the Keras team's issue lists "ThresholdedReLU layer is removed (subsumed by ReLU)" under a heading saying those items will work when accessing Keras 3 via the new `tf.keras` ✅[^gh18467]. The migration guide (Rank 1) says the layer is removed and to use `ReLU` with `threshold` ✅[^kmig]; write `ReLU(threshold=...)`.

**The keras.io compatibility matrix lags.** keras.io says Keras 3 requires Python 3.11 or newer, and its TensorFlow row lists `keras==3.15.1 & tensorflow==2.20.0` for Keras 3 ✅[^kgs]; it has no row for TensorFlow 2.22. The lab ran `keras` 3.16.0 with TensorFlow 2.22.0 on CPython 3.12.7 ✅[^labenv]. Python support per TensorFlow version is in `tensorflow/install-and-versions/`.

## Takeaways
- Write `import keras` in new code and treat `tf.keras` as an alias of it in TensorFlow 2.16+. [rule-candidate]
- Set `KERAS_BACKEND` (and `TF_USE_LEGACY_KERAS`, if used) before the first `import keras` or `import tensorflow`. [rule-candidate]
- Use `keras.ops` instead of `tf.*` inside layers when the code may run on another backend. [rule-candidate]
- `.keras` to keep training, `model.export()` to serve; never expect `model.save()` to write a SavedModel. [rule-candidate]
- Do not rely on `safe_mode` for a model file from an untrusted source. [rule-candidate]

## Verification status
- Verified: 80 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-env.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_env.py`; p50 the versions, `tf.keras` resolving to `keras._tf_keras.keras` at version 3.16.0 with the same `Model` class. [^labenv]
- `research/tensorflow/lab-2026-12-16/out-keras.txt` — same lab run, `probe_keras.py`; p13 what `model.export()` wrote, p14 the unregistered-class error, p18 the backend left unchanged by setting `KERAS_BACKEND` after import. [^lab]
- `tensorflow/keras/keras-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras team (keras.io), 2023. Rank 1. Backs: `tf.keras` in TensorFlow 2.16+, `tf_keras`, `TF_USE_LEGACY_KERAS`, backend-agnostic rules, `keras.ops`, the Keras 2 to 3 changes, `TFSMLayer`. [^kmig]
- [Release TensorFlow 2.22.0](https://github.com/tensorflow/tensorflow/releases/tag/v2.22.0) — TensorFlow team (GitHub release notes), 2026. Rank 1. Backs: the `keras >= 3.12.0` pin, the TensorBoard dependency. [^tf222]
- [Getting started with Keras](https://keras.io/getting_started/) — Keras team (keras.io), 2026. Rank 1. Backs: `KERAS_BACKEND` and when it must be set, the Python requirement and compatibility matrix. [^kgs]
- [Customizing what happens in `fit()` with TensorFlow](https://keras.io/guides/custom_train_step_in_tensorflow/) — Keras team (keras.io), 2023. Rank 1. Backs: the guide runs only on the TensorFlow backend. [^ktrainstep]
- [Save, serialize, and export models](https://keras.io/guides/serialization_and_saving/) — Keras team (keras.io), 2023. Rank 1. Backs: `.keras` contents, `.weights.h5`, custom objects. [^ksave]
- [Whole model saving & loading](https://keras.io/api/models/model_saving_apis/model_saving_and_loading/) — Keras team (keras.io), 2026. Rank 1. Backs: what a `.keras` file holds, `load_model`, `safe_mode`. [^ksaveapi]
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras team (keras.io), 2026. Rank 1. Backs: `Model.export` formats, `ExportArchive`, reloading, `xla_saved_model` on JAX only. [^kexport]
- [The Functional API](https://keras.io/guides/functional_api/) — Keras team (keras.io), 2023. Rank 1. Backs: functional versus subclassed serialization. [^kfunc]
- [Release Keras 3.16.0](https://github.com/keras-team/keras/releases/tag/v3.16.0) — Keras team (GitHub release notes), 2026. Rank 1. Backs: NPZ weights removal. [^k316]
- [Keras 2 <> Keras 3 incompatibilities · Issue #18467](https://github.com/keras-team/keras/issues/18467) — keras-team/keras GitHub issue and its comments, 2023. Rank 6. Backs: Lookup notes only: the `hard_sigmoid` report, the `tf.save_model.save` suggestion, the `ThresholdedReLU` listing. [^gh18467]
- [Tensorflow 2.17 - Saving custom model does not work for me](https://discuss.ai.google.dev/t/tensorflow-2-17-saving-custom-model-does-not-work-for-me/37971) — Google AI Developers Forum thread, 2024. Rank 6. Backs: Lookup notes only: the subclassed-model reload failure. [^forum37971]
- [CVE-2025-9905 - Bypassing Keras safe_mode (once again) for Arbitrary Code Execution via Legacy File Format (HDF5) · Issue #7](https://github.com/io-no/CVE-Reports/issues/7) — io-no/CVE-Reports GitHub issue, 2025. Rank 6. Backs: Lookup notes only: `safe_mode` ignored for `.h5`, the OSS VRP statement, the fix release. [^cve9905]

## Related
- `tensorflow/keras/saving-and-loading-keras-models.md` — the saving steps and exact error messages.
- `tensorflow/keras/layers-and-models.md` — layers, models and the `training` argument.
- `tensorflow/keras/training-with-fit-and-custom-loops.md` — `fit()`, `train_step` and custom loops.
- `tensorflow/install-and-versions/` — installing TensorFlow and its version support.
- `tensorflow/deployment/` — serving a SavedModel and converting to LiteRT.
- `tensorflow/lab-setup.md` — how to repeat the lab run quoted here.
- `python/standard-library/pickle-serialization.md` — why loading untrusted serialized code is unsafe.
