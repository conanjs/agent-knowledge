---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/deployment
status: verified
applies-to: ["TensorFlow 2.22.0 (API pages marked v2.22.0; lab run)", "Keras 3.16.0 (lab run; keras.io pages read 2026-12-16)", "CPython 3.12.7, Windows 11 x86_64, CPU only (lab run of 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [tensorflow/deployment/deployment-deep-dive.md]
tags: [tensorflow, keras, checkpoint, checkpointmanager, savedmodel, signatures, serving_default, model-export, keras-format, tfsmlayer]
ranked-sources: true
---

# Checkpoints, SavedModel, `.keras` files and `model.export()`

## Summary
**TL;DR:** A checkpoint holds only the values of a model's variables, so it is useful only next to the code that built the model; a SavedModel adds a serialized description of the computation and does not need that code ✅[^ckpt]. In Keras 3, `model.save()` writes a `.keras` zip for Keras and no longer writes a SavedModel; `model.export()` writes the SavedModel ✅[^kmig][^kser]. Loading a SavedModel in Python gives back variables, traced functions and named signatures, not your class: in the lab run the loaded object was a `_UserObject` ✅[^lab].
**Use this when:** you choose what to write to disk (to resume training, or to run the model elsewhere), a load fails with a "file does not exist" or "format not supported" error, a loaded model has no signature or no `.fit`, or you need to know whether an export carries `serve` or `serving_default`.
**Not this doc:** running the SavedModel behind an HTTP endpoint → `tensorflow/deployment/serve-a-model-with-tensorflow-serving.md`; turning it into a phone or browser model → `tensorflow/deployment/convert-to-litert-and-tensorflow-js.md`; every artifact, API and option in tables → `tensorflow/deployment/saving-and-serving-reference.md`; Keras saving options in depth → `tensorflow/keras/`.

## Problem
A trained model exists as Python objects in memory. Writing it to disk serves two different needs: resuming training in the same program, or running the model somewhere the training code does not exist, such as a server, a phone or a browser. Checkpoints serve the first need and SavedModels the second ✅[^ckpt]. Mixing them up fails late and with errors that do not name the mix-up: in the lab run, `tf.saved_model.load` on a `.keras` file raised `OSError: SavedModel file does not exist at: …m.keras\{saved_model.pbtxt|saved_model.pb}` ✅[^lab], `keras.models.load_model` on an exported SavedModel raised `ValueError: File format not supported` ✅[^labkeras], and the SavedModel loaded back had no `.fit` ✅[^labkeras].

## Mental model
**Analogy:** a checkpoint is a video game's save file: the numbers mean nothing without the game installed. A SavedModel is a packaged app: program and data travel together, and it shows a menu of named entry points (signatures) that outside tools pick from. A `.keras` file is one editor's project file: Keras reopens it with its layers and optimizer, but it is not a SavedModel, so SavedModel tools cannot open it. `model.export()` is the "publish" button that turns the Keras project into the packaged app.

Three terms the rest of this doc uses:
- **`tf.Variable`**: a named box of numbers that training updates, like a cell in a spreadsheet that formulas write to. Example: the weights `w = [5.0, 6.0]` in the worked example below.
- **Trace and ConcreteFunction**: `tf.function` records your Python code into a graph; the recording, a callable wrapper around a `tf.Graph`, is a ConcreteFunction ✅[^sm]. Like a recorded keyboard macro, it replays the recorded steps, not the Python that produced them. Example: the `__call__` below, recorded for inputs of shape `(None, 2)` and dtype `float32`.
- **Signature**: a named ConcreteFunction that tools such as TensorFlow Serving and `saved_model_cli` (the SavedModel command-line interface) use to know which function to call ✅[^sm], like a web API route with a typed request body. Example: `serving_default`, taking `x` of shape `(None, 2)`.

**Artifact:** the four ways to write a model, as the lab ran them (file names from the lab's output):
```python
import tensorflow as tf, keras

class Net(tf.Module):
    def __init__(self):
        self.w = tf.Variable([1.0, 2.0]); self.step = tf.Variable(0)
    @tf.function(input_signature=[tf.TensorSpec([None, 2], tf.float32)])
    def __call__(self, x):
        return tf.reduce_sum(x * self.w, axis=1)

net = Net()
mgr = tf.train.CheckpointManager(tf.train.Checkpoint(model=net), "ckpts", max_to_keep=2)
mgr.save()                         # values only: ckpts/ckpt-1.index, ckpt-1.data-00000-of-00001, checkpoint
tf.saved_model.save(net, "sm/1")   # program + values: saved_model.pb, variables/, fingerprint.pb

m = keras.Sequential([keras.Input((2,)), keras.layers.Dense(1)])
m.save("m.keras")                  # Keras zip: config.json, metadata.json, model.weights.h5
m.export("served/1")               # a SavedModel: assets/, fingerprint.pb, saved_model.pb, variables/
```

## How it works
Five actors take part:
- **Your code** — its job: define the model's objects and their attributes, via Python classes such as `tf.Module` or `keras.Model`.
- **`tf.train.Checkpoint` with `CheckpointManager`** — its job: write and match variable values, via index and data files under a path prefix.
- **`tf.saved_model.save` and Keras `model.export()`** — its job: write traced functions, signatures and variables, via a SavedModel directory.
- **Keras `model.save()`** — its job: write a model Keras can rebuild, via a `.keras` zip file.
- **The loaders** — their job: read one artifact type each, via `restore()`, `tf.saved_model.load`, `keras.models.load_model`, TensorFlow Serving or a converter.

```
your objects ──Checkpoint.save()──▶ ckpt-N.index + ckpt-N.data-*  + checkpoint ──restore()──▶ same classes, rebuilt by your code
     │
     ├──tf.saved_model.save() / model.export()──▶ saved_model.pb + variables/ + fingerprint.pb (+ assets/)
     │                                               └──▶ tf.saved_model.load (no Python class), Serving, LiteRT, TensorFlow.js
     └──model.save("x.keras")──▶ zip: config.json + model.weights.h5 + metadata.json ──▶ keras.models.load_model only
```

1. **Checkpoint, writing.** `save` wraps `write`: it numbers checkpoints with `save_counter` and updates the metadata `tf.train.latest_checkpoint` reads, while `write` does none of this, so checkpoints written with `write` must be read with `read` ✅[^ckptapi]. A path such as `./tf_ckpts/ckpt-10` is not a file but a prefix for an index file and one or more data files; the prefixes are grouped in one `checkpoint` file where `CheckpointManager` saves its state, and the manager deletes old checkpoints beyond `max_to_keep` ✅[^ckpt].
2. **Checkpoint, matching.** On load, TensorFlow matches variables to saved values by walking a directed graph with named edges, starting from the object being loaded; edge names come from attribute names (the `l1` in `self.l1 = tf.keras.layers.Dense(5)`) or from `tf.train.Checkpoint`'s keyword arguments ✅[^ckpt]. The checkpoint itself knows only paths and values, with no concept of models or layers ✅[^ckpt].
3. **Checkpoint, restoring.** `restore()` assigns values at once if the variables exist, or defers until they are created ✅[^ckptapi]. Layers may create their variables at their first call, so a restore has to land between a variable's creation and its first use, and deferral makes that work ✅[^ckpt].
4. **Checkpoint, checking.** The status that `restore()` returns has assertions: `assert_consumed()` raises if any value has no matching Python object or any Python object in the graph has no value; `assert_existing_objects_matched()` passes when saved values have no Python object; `expect_partial()` silences the warnings otherwise printed for unused parts when the checkpoint object is deleted ✅[^ckptapi].
5. **SavedModel, saving.** Saving a `tf.Module` saves its `tf.Variable` attributes, its `tf.function`-decorated methods and the `tf.Module`s found by recursive traversal; Python attributes, functions and data are lost, and no Python code is saved: saving a `tf.function` saves its cache of ConcreteFunctions ✅[^sm].
6. **SavedModel, signatures.** `tf.keras.Model`s specify serving signatures automatically, while a custom `tf.Module` declares none by default; passing one ConcreteFunction as `signatures=` gives it the key `serving_default` (the constant `tf.saved_model.DEFAULT_SERVING_SIGNATURE_DEF_KEY`), and a dictionary of keys to ConcreteFunctions exports several ✅[^sm]. Output names default to generic names such as `output_0` unless the function returns a dictionary, and input names come from the Python argument names ✅[^sm].
7. **SavedModel, loading in Python.** `tf.saved_model.load` restores the variables, `tf.function` methods and modules in the same object structure as the saved `tf.Module`; imported signatures always return dictionaries, and calling a `tf.function` with a new input signature fails, because no Python code was saved to trace it again ✅[^sm].
8. **Keras, `.keras`.** `model.save("x.keras")` writes a zip archive holding `config.json`, an H5-based (Hierarchical Data Format version 5) state file such as `model.weights.h5`, and a JSON (JavaScript Object Notation) metadata file that stores things such as the Keras version ✅[^kser]. Saving a SavedModel through `model.save()` is no longer supported in Keras 3, and `keras.models.load_model` reads `.keras` and legacy `.h5` files but not a SavedModel; its error message points to `keras.layers.TFSMLayer(saved_model, call_endpoint='serving_default')` to reload a SavedModel as an inference-only layer ✅[^kmig].
9. **Keras, `export()`.** `model.export("path/to/location", format="tf_saved_model")` writes the SavedModel; another process reloads it with `tf.saved_model.load` and calls `reloaded_artifact.serve(input_data)`, and `input_signature` is computed automatically when not given ✅[^kexport]. For several endpoints, `keras.export.ExportArchive` takes `track()`, `add_endpoint()` and `write_out()`; a model with lookup layers such as `StringLookup` must be tracked explicitly ✅[^kexport]. In the lab run, the exported SavedModel carried two signatures, `serve` and `serving_default` ✅[^labkeras].

## Worked example
One run of the lab's `probe_deploy.py` (TensorFlow 2.22.0, Keras 3.16.0, CPU), the `Net` class from the Mental model above:

```python
mgr = tf.train.CheckpointManager(tf.train.Checkpoint(model=net), "ckpts", max_to_keep=2)
for i in range(4):
    net.step.assign_add(1); net.w.assign_add([1.0, 1.0]); mgr.save()
net2 = Net(); tf.train.Checkpoint(model=net2).restore(mgr.latest_checkpoint).assert_consumed()
tf.saved_model.save(net, "sm/1"); del Net
loaded = tf.saved_model.load("sm/1")
loaded(tf.constant([[1.0, 1.0]]))
m.export("served/1")
```

What it printed ✅[^lab]:
```
[p40] files after 4 saves with max_to_keep=2: ['checkpoint', 'ckpt-3.data-00000-of-00001', 'ckpt-3.index', 'ckpt-4.data-00000-of-00001', 'ckpt-4.index']
[p40] latest_checkpoint: ckpt-4
[p40] restored into a fresh object: w = [5.0, 6.0] step = 4
[p40] variables in the checkpoint: ['_CHECKPOINTABLE_OBJECT_GRAPH', 'model/step/.ATTRIBUTES/VARIABLE_VALUE', 'model/w/.ATTRIBUTES/VARIABLE_VALUE', 'save_counter/.ATTRIBUTES/VARIABLE_VALUE']
[p41] SavedModel files: ['fingerprint.pb', 'saved_model.pb', 'variables/variables.data-00000-of-00001', 'variables/variables.index']
[p41] loaded type: _UserObject | signatures: ['serving_default']
[p41] call restored function: [11.0]
[p41] signature inputs: {'x': TensorSpec(shape=(None, 2), dtype=tf.float32, name='x')} | outputs: {'output_0': 'float32'}
[p42] export dir: ['assets', 'fingerprint.pb', 'saved_model.pb', 'variables'] | contains_saved_model: True
[p42] serving_default input names: ['keras_tensor'] | output names: ['output_0']
```

Step by step:
1. **Four saves, two kept.** Each save added 1 to `step` and `[1.0, 1.0]` to `w`, and the manager kept only `ckpt-3` and `ckpt-4` plus the `checkpoint` file, because `max_to_keep=2`.
2. **Restore by path.** A fresh `Net` received `w = [5.0, 6.0]` (`[1.0, 2.0]` plus four times `[1.0, 1.0]`) and `step = 4`. The saved keys are object paths built from the attribute names: `model` (the keyword in `Checkpoint(model=net)`), then `w` and `step`, plus the `save_counter` that `save` adds.
3. **SavedModel without the class.** After `del Net`, loading still worked and returned a `_UserObject`, not a `Net`. Calling it on `[[1.0, 1.0]]` gave `1×5.0 + 1×6.0 = 11.0`, computed by the saved graph.
4. **Names in the signature.** The input is called `x` after the Python argument, and the output `output_0`, the generic name, because `__call__` returned a tensor, not a dictionary.
5. **Keras export.** `m.export("served/1")` wrote a directory that `tf.saved_model.contains_saved_model` accepted; its `serving_default` signature takes an input named `keras_tensor`. In the lab's Keras probe, a SavedModel from `model.export()` loaded with the signatures `['serve', 'serving_default']` and `has .fit: False`, and the `.keras` zip held `['config.json', 'metadata.json', 'model.weights.h5']` ✅[^labkeras].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Restore into an object that lacks a saved variable, then `assert_consumed()` | In the lab run: `AssertionError: Unresolved object in checkpoint (root).model.step` ✅[^lab] | `assert_consumed()` raises when a saved value has no matching Python object ✅[^ckptapi] |
| Same partial restore, with `expect_partial()` instead | In the lab run, the call raised no error ✅[^lab] | `expect_partial()` only silences the warnings about unused parts ✅[^ckptapi] |
| Restore before the variables exist | Values are queued and assigned when the variables are created ✅[^ckptapi] | Layers may create variables at their first call ✅[^ckpt] |
| Checkpoint written with `write()`, read with `restore()` | Not the supported pairing: checkpoints written with `write` must be read with `read` ✅[^ckptapi] | `write` does not add the `save_counter` that `restore()` expects ✅[^ckptapi] |
| A `tf.function` never called and without `input_signature`, saved in a `tf.Module` | In the lab run: no signatures (`[]`), and calling the loaded object raised `ValueError: Found zero restored functions for caller function.` ✅[^lab] | Saving a `tf.function` saves only its cache of ConcreteFunctions ✅[^sm]; this one was never traced |
| Calling a loaded function with a dtype it was not traced for | In the lab run (function with `input_signature`): `TypeError: Binding inputs to tf.function failed`, because it could not cast `TensorSpec(shape=(1, 2), dtype=tf.int32, name=None)` to `TensorSpec(shape=(None, 2), dtype=tf.float32, name=None)` ✅[^lab]; the guide's example (no `input_signature`) shows `ValueError: Could not find matching function to call` ✅[^sm] | No Python code is saved, so no new trace can be made ✅[^sm] |
| A custom `tf.Module` with one `tf.function` that has an `input_signature`, saved without `signatures=` | In the lab run it came back with `serving_default` ✅[^lab]; the guide's example module, with two `tf.function` methods, came back with none ✅[^sm] | The saved pages state no rule for when a default signature is added; pass `signatures=` when a tool needs one ✅[^sm] |
| `tf.saved_model.load("m.keras")` | In the lab run: `OSError: SavedModel file does not exist at: …m.keras\{saved_model.pbtxt\|saved_model.pb}` ✅[^lab] | A `.keras` file is a zip archive, not a SavedModel directory ✅[^kser] |
| `keras.models.load_model` on a SavedModel | `ValueError: File format not supported` (in the lab run and in the guide) ✅[^labkeras][^kmig]; `keras.layers.TFSMLayer(path, call_endpoint="serving_default")` loads it as an inference-only layer, and its output matched in the lab run ✅[^kmig][^labkeras] | Keras 3's `load_model` reads only `.keras` and legacy `.h5` files ✅[^kmig] |
| `model.save("mymodel")` with no extension in Keras 3 | `ValueError: Invalid filepath extension for saving`, whose text points to `model.export(filepath)` ✅[^kmig][^labkeras] | Saving to a SavedModel through `model.save()` is no longer supported in Keras 3 ✅[^kmig] |
| A subclassed Keras 3 model with two inputs, saved with `tf.saved_model.save` | One 2024 user report: empty signatures, `TFSMLayer` failing with "Available endpoints for this SavedModel: []", and a `_UserObject` without `trainable_variables` or `__call__`; passing `signatures=model3.call.get_concrete_function(...)` produced `serving_default`, and a Keras fix was pushed in July 2024 ✅[^issue] | A single user report (Rank 6); `model.export()` is the documented Keras 3 route ✅[^kmig] |
| A model whose SavedModel proto would exceed 2 GB | Saving fails with `Message tensorflow.SavedModel exceeds maximum protobuf size of 2GB`; the guide's fix is the proto-splitting option `tf.saved_model.SaveOptions(experimental_image_format=True)`, which its note ties to the TensorFlow 2.15 release ✅[^sm] | Protocol buffers (protobuf, the serialization format of `saved_model.pb`) cannot exceed 2 GB ✅[^sm] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Checkpoint (`tf.train.Checkpoint` with `CheckpointManager`) | Resumes training where it stopped; the guide's example saves the optimizer and the dataset iterator too, and the manager keeps the last N ✅[^ckpt] | Holds no description of the computation, so it needs the source code that uses the values ✅[^ckpt] |
| `.keras` file (`model.save`) | One file with the architecture, weights, compile information and optimizer state, enough to restart training ✅[^kser] | Not a SavedModel: `tf.saved_model.load` rejected it in the lab run ✅[^lab] |
| SavedModel (`model.export`, `tf.saved_model.save`) | Independent of the source code; deployable through TensorFlow Serving, LiteRT and TensorFlow.js ✅[^ckpt] | Python attributes and code are lost ✅[^sm]; no `.fit` after loading in the lab run ✅[^labkeras]; `load_model` cannot read it ✅[^kmig] |

## Takeaways
- Keep checkpoints (or a `.keras` file) for resuming training, and export a SavedModel for anything that runs elsewhere. [rule-candidate]
- In Keras 3, write SavedModels with `model.export()`, never `model.save()` without an extension. [rule-candidate]
- After an export, list the signatures (`tf.saved_model.load(path).signatures.keys()` or `saved_model_cli show --tag_set serve`) before handing the folder to a server or converter. [rule-candidate]
- Call `assert_consumed()` on a full restore and `expect_partial()` only when loading part of a checkpoint on purpose.
- Give a custom `tf.Module` an explicit `signatures=` when a tool needs one; do not rely on a default.

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-deploy.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_deploy.py`; p40 checkpoint files with `CheckpointManager`, restore, `assert_consumed` and `expect_partial`, checkpoint keys; p41 SavedModel files, the loaded type and signatures, the untraced-function cases; p42 loading a `.keras` file as a SavedModel, what `model.export()` writes and its `serving_default` names. [^lab]
- `research/tensorflow/lab-2026-12-16/out-keras.txt` — same lab run, `probe_keras.py`: p13 the `.keras` zip members, the save and load errors, `model.export()` signatures `serve` and `serving_default`, `has .fit: False`, `TFSMLayer`. [^labkeras]
- `tensorflow/deployment/deployment-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Training checkpoints](https://www.tensorflow.org/guide/checkpoint?hl=en) — TensorFlow, 2026. Rank 1. Backs: Summary, Problem, checkpoint files, matching, deferred restore, Trade-offs. [^ckpt]
- [Using the SavedModel format](https://www.tensorflow.org/guide/saved_model?hl=en) — TensorFlow, 2026. Rank 1. Backs: ConcreteFunctions, what is saved and lost, signatures, loading, the 2 GB limit. [^sm]
- [tf.train.Checkpoint (TensorFlow v2.22.0 API)](https://www.tensorflow.org/api_docs/python/tf/train/Checkpoint?hl=en) — TensorFlow, 2026. Rank 1. Backs: `save` versus `write`, `restore` deferral, status assertions. [^ckptapi]
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras, living. Rank 1. Backs: `Model.export`, `serve`, `ExportArchive`. [^kexport]
- [Save, serialize, and export models](https://keras.io/guides/serialization_and_saving/) — Keras, 2023. Rank 1. Backs: the `.keras` zip contents and what it saves. [^kser]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras, 2023. Rank 1. Backs: no SavedModel through `model.save()`, `load_model` formats, `TFSMLayer`, the save error. [^kmig]
- [Issue #69307: empty signatures from tf.saved_model.save for a multi-input Keras model](https://github.com/tensorflow/tensorflow/issues/69307) — GitHub issue, 2024. Rank 6. Backs: Edge cases, one user report and the Keras team's replies. [^issue]

## Related
- `tensorflow/deployment/saving-and-serving-reference.md` — every artifact, API and option in tables, and six misconceptions refuted.
- `tensorflow/deployment/serve-a-model-with-tensorflow-serving.md` — putting the exported SavedModel behind REST and gRPC.
- `tensorflow/deployment/convert-to-litert-and-tensorflow-js.md` — turning the SavedModel into `.tflite` or TensorFlow.js files.
- `tensorflow/core/` — `tf.function` tracing and retracing in depth.
- `tensorflow/keras/` — Keras saving formats, custom objects and `safe_mode`.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — PyTorch `state_dict` checkpoints, the contrast to TensorFlow checkpoints.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — reproducing a run from saved state.
