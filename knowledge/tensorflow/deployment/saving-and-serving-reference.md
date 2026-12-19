---
schema: knowledge-doc/v1
type: reference
topic: tensorflow/deployment
status: verified
applies-to: ["TensorFlow 2.22.0 (API pages marked v2.22.0; lab run)", "Keras 3 (keras.io pages read 2026-12-16; Keras 3.16.0 in the lab run)", "LiteRT pages on ai.google.dev last updated 2026-05-28 to 2026-12-10; ai-edge-litert 2.4.1 in the lab run", "TensorFlow Serving guides last updated 2021-01-28 to 2023-06-09 (no release number given)", "tfjs-converter README at tag tfjs-v4.22.0", "TensorBoard get-started guide last updated 2024-11-12; tensorboard 2.22.0 in the lab run", "GPU lab of 2026-12-19: the tensorflow/serving:2.22.0 CPU image over REST, and tensorflowjs 4.22.0 converting a SavedModel exported by TensorFlow 2.22.0"]
last-verified: 2026-12-19
last-updated: 2026-12-19
derived-from: [tensorflow/deployment/deployment-deep-dive.md]
tags: [tensorflow, keras, checkpoint, savedmodel, signatures, model-export, tensorflow-serving, rest, litert, tflite, tensorflow-js, tensorflowjs-converter, tensorboard]
ranked-sources: true
---

# Saving and serving reference: formats, APIs, Serving endpoints and converter options

## Summary
**TL;DR:** Tables for looking up what each saved artifact holds and which tool reads it, the save and load APIs, the SavedModel folder, how signatures are named, TensorFlow Serving's Docker settings and REST calls, the LiteRT converter and package names, and the `tensorflowjs_converter` flags. The Lookup notes refute six common misconceptions, among them "a checkpoint is the whole model" ✅[^ckpt] and "TensorFlow Serving can serve a `.keras` file" ✅[^docker].
**Use this when:** you need an exact name, default, port, URL or flag value, or want to check a belief about saving and serving against the sources.
**Not this doc:** why checkpoints and SavedModels behave this way → `tensorflow/deployment/checkpoints-and-savedmodel.md`; step-by-step serving → `tensorflow/deployment/serve-a-model-with-tensorflow-serving.md`; step-by-step conversion → `tensorflow/deployment/convert-to-litert-and-tensorflow-js.md`; logging → `tensorflow/deployment/tensorboard-logging.md`.

## Scope
Covers checkpoints, SavedModel, the Keras `.keras` and `.h5` files and `Model.export()`, TensorFlow Serving (its concepts, Docker image and REST API), the LiteRT converter, interpreter and packages, the TensorFlow.js converter, and TensorBoard's writing APIs. Versions are those in the front matter: TensorFlow 2.22.0 API pages, Keras 3 pages read on 2026-12-16, LiteRT pages of 2026, the TensorFlow Serving guides of 2021 to 2023 (which name no Serving release), the tfjs-converter README at tag tfjs-v4.22.0, and the lab run of 2026-12-16 (TensorFlow 2.22.0, Keras 3.16.0, ai-edge-litert 2.4.1, tensorboard 2.22.0, CPU only). Their rows on TensorFlow Serving and `tensorflowjs_converter` come from the documentation; both were run once in the GPU lab of 2026-12-19, `tensorflow/serving:2.22.0` over REST and `tensorflowjs` 4.22.0 on an exported SavedModel ✅[^gpulab], and those results are in `tensorflow/deployment/serve-a-model-with-tensorflow-serving.md` and `tensorflow/deployment/convert-to-litert-and-tensorflow-js.md`. Not covered: TFX (TensorFlow Extended) pipelines, hosted serving products, on-device delegates and quantization theory.

## Catalog

**Artifacts: what each holds and who reads it**

| Artifact | Written by | Holds | Read by |
|---|---|---|---|
| Checkpoint: `<prefix>.index`, `<prefix>.data-00000-of-00001`, plus a `checkpoint` file | `tf.train.Checkpoint.save` or `write`, `tf.train.CheckpointManager.save` | The values of `tf.Variable` objects, with no description of the computation ✅[^ckpt] | `restore` (after `save`) or `read` (after `write`) in the same code ✅[^ckptapi]; `tf.train.load_checkpoint` for inspection ✅[^ckpt] |
| SavedModel directory | `tf.saved_model.save`, Keras `model.export()`, `ExportArchive.write_out()` ✅[^sm][^kexport] | Serialized signatures and the state needed to run them, including variable values and vocabularies ✅[^sm] | `tf.saved_model.load` ✅[^sm]; TensorFlow Serving ✅[^docker]; the LiteRT converter ✅[^conv]; `tensorflowjs_converter` ✅[^tfjsreadme]; `keras.layers.TFSMLayer` ✅[^kmig] |
| `.keras` file (zip) | `model.save("x.keras")` | `config.json`, an H5 state file such as `model.weights.h5`, a JSON metadata file with the Keras version ✅[^kser]; lab members `['config.json', 'metadata.json', 'model.weights.h5']` ✅[^labkeras] | `keras.models.load_model` ✅[^kser] |
| `.h5` file (legacy) | `model.save("x.h5")`, with a warning that the format is legacy in the lab run ✅[^labkeras] | A whole Keras model in HDF5 (Hierarchical Data Format version 5) | `keras.models.load_model` as a legacy format ✅[^kmig]; `tensorflowjs_converter --input_format=keras` ✅[^tfjsreadme] |
| `.weights.h5` file | `model.save_weights(...)` ✅[^ckpt] | Model weights only ✅[^ckpt]; the file name must end in `.weights.h5` in the lab run ✅[^labkeras] | `model.load_weights(...)` ✅[^kser] |
| `.tflite` file | The LiteRT converter ✅[^conv]; `model.export(path, format="litert")` ✅[^kexport] | An optimized FlatBuffer model ✅[^conv]; bytes 4 to 8 read `b'TFL3'` in the lab run ✅[^lab] | The LiteRT interpreter ✅[^litmig]; `tf.lite.Interpreter` ✅[^interp] |
| TensorFlow.js model | `tensorflowjs_converter` | `model.json` (dataflow graph and weight manifest) and `group1-shard*of*` binary weight files ✅[^tfjsreadme] | `tf.loadGraphModel()` or `tf.loadLayersModel()` ✅[^tfjsreadme] |
| Event files (`events.out.tfevents.*` in the lab run ✅[^lab]) | `tf.summary` file writers, the Keras `TensorBoard` callback ✅[^tb] | Logged scalars, histograms and graphs ✅[^tb] | TensorBoard (`tensorboard --logdir`) ✅[^tb] |

**SavedModel directory entries** ✅[^sm]

| Entry | Content |
|---|---|
| `saved_model.pb` | The program (model) and a set of named signatures, each a function from tensor inputs to tensor outputs |
| `variables/` | A standard training checkpoint: `variables.data-00000-of-00001`, `variables.index` |
| `assets/` | Files the graph uses, for example vocabulary text files |
| `assets.extra/` (optional) | Files the graph does not use, for consumers; TensorFlow itself does not use it |
| `fingerprint.pb` | Several 64-bit hashes that uniquely identify the contents; read with `tf.saved_model.experimental.read_fingerprint` (experimental API) |
| Lab listings | `tf.saved_model.save` of a `tf.Module`: files `fingerprint.pb`, `saved_model.pb`, `variables/variables.data-00000-of-00001`, `variables/variables.index`; Keras `model.export()`: entries `assets`, `fingerprint.pb`, `saved_model.pb`, `variables` ✅[^lab] |

**Save and load APIs**

| API | What it does | Detail |
|---|---|---|
| `tf.train.Checkpoint.save(file_prefix)` | Writes a numbered checkpoint | Increments `save_counter` and updates the metadata `tf.train.latest_checkpoint` reads ✅[^ckptapi] |
| `tf.train.Checkpoint.write(file_prefix)` / `read(path)` | Writes or reads an unnumbered checkpoint | `write` does not number or update metadata; read its output with `read` ✅[^ckptapi] |
| `tf.train.Checkpoint.restore(save_path)` | Restores a `save` checkpoint | Assigns at once or defers until the variables exist; the path may also be a SavedModel directory ✅[^ckptapi] |
| Restore status methods | `assert_consumed()`, `assert_existing_objects_matched()`, `assert_nontrivial_match()`, `expect_partial()` | Strict match both ways; existing Python objects matched; something besides the root matched; silence warnings about unused parts ✅[^ckptapi] |
| `tf.train.CheckpointManager(ckpt, directory, max_to_keep=N)` | Saves and prunes checkpoints | Keeps the N most recent; `.checkpoints`, `.latest_checkpoint` ✅[^ckpt] |
| `tf.train.load_checkpoint(path)` | Returns a `CheckpointReader` | Maps each variable key to shape and dtype; `get_tensor(key)` ✅[^ckpt] |
| `tf.saved_model.save(obj, path, signatures=None)` | Writes a SavedModel | `signatures` takes one ConcreteFunction (key `serving_default`) or a dict of keys to ConcreteFunctions ✅[^sm] |
| `tf.saved_model.load(path)` | Loads a SavedModel in Python | Restores variables, `tf.function` methods and modules; `.signatures` holds the signatures ✅[^sm] |
| `saved_model_cli show --dir D [--tag_set T] [--signature_def K]` / `run` | Inspects or runs a SavedModel from the shell | Ships with pre-built TensorFlow binaries ✅[^sm] |
| `model.save("x.keras")`, `keras.models.load_model("x.keras")` | Saves and loads a whole Keras model | The file must end in `.keras` ✅[^kser] |
| `Model.export(filepath, format="tf_saved_model", verbose=None, input_signature=None, **kwargs)` | Exports for inference | `input_signature` is computed automatically when not given ✅[^kexport] |
| `keras.export.ExportArchive`: `track()`, `add_endpoint(name, fn, input_signature=None)`, `write_out(path)` | Exports a SavedModel with chosen endpoints | Track explicitly for lookup layers or to read `variables` on the reloaded archive ✅[^kexport] |
| `keras.layers.TFSMLayer(path, call_endpoint="serving_default")` | Reloads any SavedModel as an inference-only Keras layer | Works with SavedModels not made by Keras ✅[^kmig] |

**`Model.export` formats** ✅[^kexport]

| `format=` | Note |
|---|---|
| `"tf_saved_model"` | Default |
| `"xla_saved_model"` | JAX backend only |
| `"onnx"` | `opset_version` option |
| `"openvino"` | — |
| `"litert"` | Options go to the TensorFlow Lite converter on the TensorFlow backend; with the PyTorch backend, dynamic input shapes are replaced with 1 |
| `"torch"` | Options go to `torch.export.export` |

**Signature names**

| Saved with | Signature keys | Source |
|---|---|---|
| `tf.saved_model.save` of a Keras model (MobileNet) | `serving_default`; `saved_model_cli` also lists `__saved_model_init_op` | ✅[^sm] |
| `tf.saved_model.save(module, path, signatures=fn)` | `serving_default` | ✅[^sm] |
| `tf.saved_model.save(module, path, signatures={...})` | The dictionary's keys | ✅[^sm] |
| Keras 3 `model.export()` | `serve` and `serving_default` (Keras 3.16.0, lab run); the Keras guide's printout lists `Endpoint 'serve'` | ✅[^labkeras][^kmig] |
| `ExportArchive.add_endpoint(name="serve", ...)` | `serve`, callable as a method on the reloaded object | ✅[^kexport] |
| Input and output names | Inputs from the Python argument names, outputs `output_0` unless the function returns a dict ✅[^sm]; Keras export in the lab run: input `keras_tensor`, output `output_0` ✅[^lab] | — |

**TensorFlow Serving concepts** ✅[^arch]

| Term | Meaning |
|---|---|
| Servable | The underlying object clients use to perform computation, such as a lookup or an inference; typically a TensorFlow SavedModelBundle |
| Servable version | Lets more than one version of a servable be loaded at once; clients request the latest or a specific version id |
| Servable stream | The sequence of versions of a servable, sorted by increasing version number |
| Model | One or more servables |
| Loader | Standardizes the APIs for loading and unloading a servable |
| Source | Plugin module that finds and provides servables, one Loader per version it makes available |
| Aspired versions | The set of versions that should be loaded and ready; versions no longer in the list are unloaded |
| Manager | Loads, serves and unloads servables; may refuse to load an aspired version if resources are not available |
| Version policy | An extension point; TensorFlow Serving includes two policies that accommodate most known use cases: Availability Preserving (typically load the new version before unloading the old) and Resource Preserving (unload the old version before loading the new) |

**TensorFlow Serving Docker image** ✅[^docker]

| Setting | Value |
|---|---|
| Images | `tensorflow/serving`, `tensorflow/serving:latest-gpu` |
| gRPC port | 8500 |
| REST port | 8501 |
| `MODEL_NAME` | Optional, defaults to `model` |
| `MODEL_BASE_PATH` | Optional, defaults to `/models` |
| Command the image runs | `tensorflow_model_server --port=8500 --rest_api_port=8501 --model_name=${MODEL_NAME} --model_base_path=${MODEL_BASE_PATH}/${MODEL_NAME}` |
| Extra server flags | Appended after the image name, for example `--model_config_file=/models/models.config` |

**TensorFlow Serving REST calls** ✅[^rest]

| Call | Method and URL | Without `/versions/${VERSION}` or `/labels/${LABEL}` |
|---|---|---|
| Model status | `GET http://host:port/v1/models/${MODEL_NAME}[/versions/${VERSION}\|/labels/${LABEL}]` | Status of all versions |
| Model metadata | `GET .../v1/models/${MODEL_NAME}[...]/metadata` | Metadata of the latest version |
| Classify, regress | `POST .../v1/models/${MODEL_NAME}[...]:(classify\|regress)` | Latest version |
| Predict | `POST .../v1/models/${MODEL_NAME}[...]:predict` | Latest version |

**REST request and response bodies** ✅[^rest]

| Call | Request | Response |
|---|---|---|
| Predict, row format | `{"signature_name": <optional>, "instances": <value \| list \| list of objects>}` | `{"predictions": ...}` |
| Predict, columnar format | `{"signature_name": <optional>, "inputs": <value \| list \| object>}` | `{"outputs": ...}` |
| Classify | `{"signature_name": <optional>, "context": <optional>, "examples": [ {...}, ... ]}` | `{"result": [ [[<label>, <score>], ...], ... ]}` |
| Regress | Same shape as classify | One value per example; the key name is an open conflict, recorded in `tensorflow/deployment/serve-a-model-with-tensorflow-serving.md` Troubleshooting |
| Any error | — | `{"error": <message string>}` |
| Binary value | `{"b64": <base64 string>}` in place of a value | The same encoding for outputs whose names end in `_bytes` |
| JSON types | `DT_BOOL`: `true`/`false`; `DT_STRING`: string (Base64 for binary); integer types: number; `DT_FLOAT`, `DT_DOUBLE`: number, `NaN`, `Infinity`, `-Infinity` | — |

**LiteRT converter**

| Item | Values | Source |
|---|---|---|
| Python entry points | `tf.lite.TFLiteConverter.from_saved_model()` (recommended), `from_keras_model()`, `from_concrete_functions()` | ✅[^conv] |
| `tflite_convert` flags | `--output_file` (required), and either `--saved_model_dir` or `--keras_model_file` (Keras H5); `--enable_v1_converter` (default False) | ✅[^conv] |
| `converter.target_spec.supported_ops` | `tf.lite.OpsSet.TFLITE_BUILTINS` (LiteRT ops), `tf.lite.OpsSet.SELECT_TF_OPS` (TensorFlow ops) | ✅[^ops] |
| Interpreter call order | `allocate_tensors()`, `set_tensor()`, `invoke()`, `get_tensor()`; or `get_signature_runner(signature_key)` | ✅[^interp] |

**Converter quantization to LiteRT Quantizer recipes** ✅[^litmig]

| TensorFlow Lite converter setting | LiteRT Quantizer equivalent |
|---|---|
| `converter.optimizations = [tf.lite.Optimize.DEFAULT]` (dynamic range INT8) | Recipe `dynamic_wi8_afp32` |
| `Optimize.DEFAULT` with `representative_dataset` | Recipe `static_wi8_ai8` with calibration data |
| `Optimize.DEFAULT` with `EXPERIMENTAL_TFLITE_BUILTINS_ACTIVATIONS_INT16_WEIGHTS_INT8` and `representative_dataset` | Recipe `static_wi8_ai16` with calibration data |
| `Optimize.DEFAULT` with `supported_types = [tf.float16]` | `add_weight_only_config(..., num_bits=16, algorithm_key=AlgorithmName.FLOAT_CASTING)` |

**TensorFlow Lite to LiteRT packages** ✅[^litmig]

| TensorFlow Lite package | LiteRT replacement |
|---|---|
| `tflite-runtime` (Python) | `ai-edge-litert`; import `from ai_edge_litert.interpreter import Interpreter` |
| `ai-edge-torch` (Python) | `litert-torch`; import `litert_torch` |
| `ai-edge-quantizer` (Python) | `litert-quantizer`; import `litert_quantizer`, command `litert-quantizer` instead of `aeq` |
| `converter.optimizations` | `litert-quantizer`, after conversion |
| `org.tensorflow:tensorflow-lite` (Android CPU) | `com.google.ai.edge.litert:litert` |
| Android GPU (`GpuDelegate`) | `com.google.ai.edge.litert:litert` plus `litert-gpu` |
| `play-services-tflite-java`, `play-services-tflite-gpu` | `com.google.android.gms:play-services-litert` |
| `TensorFlowLiteSwift` (CocoaPods) | The LiteRT Swift package |
| `@tensorflow/tfjs-tflite` (web) | `@litertjs/core` |
| `tflite_flutter` | `flutter_litert` |
| `tensorflow-lite-task-*` | MediaPipe Tasks |
| `tensorflow-lite-select-tf-ops` | None |

**`tensorflowjs_converter` options** ✅[^tfjsreadme]

| Option | Values and default |
|---|---|
| `--input_format` | Flag text: `tf_saved_model`, `tf_hub`, `tfjs_layers_model`, `keras` (Keras HDF5); the README's examples also use `tf_frozen_model` and `keras_saved_model` |
| `--output_format` | Flag text: must be `tfjs_layers_model`, `tfjs_graph_model` or `keras`; the conversion tables also list `keras_saved_model` as an output for `tfjs_layers_model` input; usually inferred from `--input_format` |
| `--saved_model_tags` | Default `serve` |
| `--signature_name` | Default `serving_default` for SavedModel, `default` for a Hub module |
| `--strip_debug_ops` | Default `True` |
| `--quantization_bytes` | Deprecated; 1 or 2 |
| `--quantize_float16`, `--quantize_uint8`, `--quantize_uint16` | Node names, wildcards allowed; no names means all nodes |
| `--weight_shard_size_bytes` | Default 4194304 (4 MB); only for `tfjs_layers_model` and `tfjs_graph_model` output |
| `--output_node_names` | Frozen models only |
| `--control_flow_v2` | TF 2.x SavedModel only; default False |
| `--use_structured_outputs_names` | Default False |

**`tensorflowjs_converter` format pairs** ✅[^tfjsreadme]

| `--input_format` | `--output_format` | Load with |
|---|---|---|
| `keras` | `tfjs_layers_model` | `tf.loadLayersModel()`; inference and training |
| `keras` | `tfjs_graph_model` | `tf.loadGraphModel()`; inference only; some layer types such as LSTM not supported yet |
| `keras_saved_model` | `tfjs_layers_model` | `tf.loadLayersModel()` |
| `tf_hub` | `tfjs_graph_model` | `tf.loadGraphModel()` |
| `tf_saved_model` | `tfjs_graph_model` | `tf.loadGraphModel()` |
| `tf_frozen_model` | `tfjs_graph_model` | `tf.loadGraphModel()` |
| `tfjs_layers_model` | `keras` | `keras.model.load_model()` in Python |
| `tfjs_layers_model` | `keras_saved_model` | Python, TensorFlow Serving or conversion to TFLite |
| `tfjs_layers_model` | `tfjs_layers_model` or `tfjs_graph_model` | Re-sharding, quantization, or a faster graph model |

**TensorBoard writing APIs** ✅[^tb]

| API | Use |
|---|---|
| `tf.keras.callbacks.TensorBoard(log_dir=..., histogram_freq=1)` | Logs during `Model.fit()`; histograms are off by default |
| `tf.summary.create_file_writer(log_dir)` | Creates a writer for one log folder |
| `with writer.as_default(): tf.summary.scalar(name, value, step=...)` | Writes one scalar point |
| `tensorboard --logdir <dir>` (or `%tensorboard` in a notebook) | Starts TensorBoard |

## Lookup notes
**Six misconceptions, each refuted**
1. **"A checkpoint is the whole model."** Checkpoints hold no description of the computation, so they are typically only useful when the source code that uses the saved values is available ✅[^ckpt]. The lab's checkpoint listed only the keys `_CHECKPOINTABLE_OBJECT_GRAPH` and variable paths such as `model/w/.ATTRIBUTES/VARIABLE_VALUE` ✅[^lab]. For a model that runs elsewhere, export a SavedModel.
2. **"A SavedModel keeps my Python code and classes."** When a `tf.function` is saved no Python code is saved, so calling a loaded `tf.function` with a new input signature fails ✅[^sm]. In the lab run, the loaded object was a `_UserObject` ✅[^lab], and a Keras export loaded with `has .fit: False` ✅[^labkeras]; one 2024 user report found no `trainable_variables` or `__call__` on a `_UserObject` loaded from a Keras 3 model ✅[^issue]. Keras 3's `load_model()` does not load a SavedModel either; `TFSMLayer` reloads it as an inference-only layer ✅[^kmig].
3. **"Any model converts to LiteRT or TensorFlow.js."** The LiteRT builtin operator library supports a limited number of TensorFlow operators, so not every model is convertible ✅[^ops], and `Some ops are not supported by the native TFLite runtime` is a common conversion error ✅[^conv]. Enabling TensorFlow ops grew the guide's Android C++ binary from 796 KB to 23.0 MB ✅[^ops]. `tensorflowjs_converter` fails on an unsupported operation and prints its name ✅[^tfjs].
4. **"`tf.lite` is still the home of the interpreter."** The TensorFlow 2.20.0 release notes say `tf.lite` will be deprecated in favor of the LiteRT repository ✅[^rel220], and the TensorFlow Lite packages are in maintenance mode, receiving only critical security and stability updates ✅[^litmig]. Where the old side still holds: the v2.22.0 API reference still documents `tf.lite.Interpreter` ✅[^interp], the Keras export reference still loads a `format="litert"` artifact with it ✅[^kexport], and in the lab run it still worked in TensorFlow 2.22.0 while warning that it "is scheduled for deletion in TF 2.20" ✅[^lab]. The saved pages name no version in which `tf.lite` is removed.
5. **"TensorFlow Serving can serve a `.keras` file."** Serving with Docker needs a SavedModel ✅[^docker], and Keras 3's own error text says to use `model.export(filepath)` to export a SavedModel for TFLite or TFServing ✅[^kmig]. A `.keras` file is a zip, and `tf.saved_model.load` rejected one in the lab run with `OSError: SavedModel file does not exist` ✅[^lab]. The saved Serving pages do not describe what the server does with a `.keras` file.
6. **"H5 is the recommended Keras format."** Keras 3's save error calls `.keras` the native Keras format "(recommended)" and its load error calls H5 a "legacy" format ✅[^kmig]; in the lab run, saving to `.h5` printed "This file format is considered legacy" ✅[^labkeras]. The belief has a source: the TensorFlow.js conversion guide (last updated 2023-10-12) says Keras models are generally saved as an HDF5 file ✅[^tfjs], and the converter's `keras` input format means Keras HDF5 ✅[^tfjsreadme].

**Other notes**
- **`serve` versus `serving_default`.** The Keras guide's printout of `model.export()` lists only `Endpoint 'serve'` ✅[^kmig], but in the lab run with Keras 3.16.0 the exported SavedModel loaded with both `serve` and `serving_default` ✅[^labkeras]. That matters because `serving_default` is TensorFlow Serving's default signature key ✅[^basic] and the default of `tensorflowjs_converter --signature_name` ✅[^tfjsreadme]. Check the keys of each export with `saved_model_cli show --tag_set serve`.
- **`--output_format` has four values, not three.** The flag's own description lists `tfjs_layers_model`, `tfjs_graph_model` and `keras`, while the README's JavaScript-to-Python table also produces `keras_saved_model` ✅[^tfjsreadme].
- **Version policies are not a closed list.** The architecture page says Serving "includes" two policies that accommodate most known use cases, and lists the version policy among the extension points where you can add new functionality ✅[^arch].
- ⚖️ open conflict: **is `.h5` still supported for saving in Keras 3?** Keras 3's save error offers "either a `.keras` extension for the native Keras format (recommended) or a `.h5` extension" ✅[^kmig] (Rank 1), while the Keras saving guide says the only supported format in Keras 3 is the "Keras v3" format with the `.keras` extension ✅[^kser] (Rank 1). In the lab run, `.h5` saving worked and printed a legacy-format warning ✅[^labkeras].

## Takeaways
- Pick the artifact by its reader: checkpoints for your own training code, `.keras` for Keras, a SavedModel for Serving and the converters. [rule-candidate]
- Read a signature's keys and input names from the export itself, not from a guide's printout. [rule-candidate]
- Map old TensorFlow Lite package names with the package table before upgrading a project.

## Verification status
- Verified: 103 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/out-deploy.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, ai-edge-litert 2.4.1, tensorboard 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_deploy.py`; p40 checkpoint keys, p41 SavedModel files and the `_UserObject`, p42 the `.keras` load error and the export's entries and names, p43 the `.tflite` identifier and the `tf.lite.Interpreter` warning, p44 event file names. [^lab]
- `research/tensorflow/lab-2026-12-16/out-keras.txt` — same lab run, `probe_keras.py`: p13 `.keras` members, the `.h5` legacy warning, the `.weights.h5` name rule, the export's signatures `serve` and `serving_default`, `has .fit: False`. [^labkeras]
- `research/tensorflow/gpu-lab-2026-12-19/README.md` — GPU lab of 2026-12-19: a `Dense(1)` model exported by TensorFlow 2.22.0 and Keras 3.16.0, served by the `tensorflow/serving:2.22.0` CPU image over REST (status, predict, an unknown model, a body with both keys, metadata) and converted by `tensorflowjs` 4.22.0, then loaded with `@tensorflow/tfjs` 4.22.0 in Node.js; one run, gRPC not called. [^gpulab]
- `tensorflow/deployment/deployment-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Training checkpoints](https://www.tensorflow.org/guide/checkpoint?hl=en) — TensorFlow, 2026. Rank 1. Backs: checkpoint contents and files, `CheckpointManager`, `load_checkpoint`, `save_weights`, misconception 1. [^ckpt]
- [Using the SavedModel format](https://www.tensorflow.org/guide/saved_model?hl=en) — TensorFlow, 2026. Rank 1. Backs: SavedModel entries, `tf.saved_model` APIs, signature names, `saved_model_cli`, misconception 2. [^sm]
- [tf.train.Checkpoint (TensorFlow v2.22.0 API)](https://www.tensorflow.org/api_docs/python/tf/train/Checkpoint?hl=en) — TensorFlow, 2026. Rank 1. Backs: `save`, `write`, `read`, `restore`, status methods. [^ckptapi]
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras, living. Rank 1. Backs: `Model.export` signature and formats, `ExportArchive`, the `tf.lite.Interpreter` example. [^kexport]
- [Save, serialize, and export models](https://keras.io/guides/serialization_and_saving/) — Keras, 2023. Rank 1. Backs: `.keras` contents, `load_model`, `load_weights`, the open conflict. [^kser]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras, 2023. Rank 1. Backs: `load_model` formats, `TFSMLayer`, the `serve` printout, misconceptions 2, 5 and 6, the open conflict. [^kmig]
- [TensorFlow Serving architecture](https://www.tensorflow.org/tfx/serving/architecture?hl=en) — TensorFlow, 2021. Rank 1. Backs: Serving concepts and version policies. [^arch]
- [Serving a TensorFlow Model](https://www.tensorflow.org/tfx/serving/serving_basic?hl=en) — TensorFlow, 2021. Rank 1. Backs: `serving_default` as the default serving signature key. [^basic]
- [RESTful API](https://www.tensorflow.org/tfx/serving/api_rest?hl=en) — TensorFlow, 2023. Rank 1. Backs: REST calls and bodies, JSON types. [^rest]
- [TensorFlow Serving with Docker](https://www.tensorflow.org/tfx/serving/docker?hl=en) — TensorFlow, 2021. Rank 1. Backs: image settings, misconception 5. [^docker]
- [Migrate from TensorFlow Lite to LiteRT](https://ai.google.dev/edge/litert/migration?hl=en) — Google AI Edge, 2026. Rank 1. Backs: package replacements, quantizer recipes, maintenance mode. [^litmig]
- [Convert TensorFlow models](https://ai.google.dev/edge/litert/models/convert_tf?hl=en) — Google AI Edge, 2026. Rank 1. Backs: converter entry points, `tflite_convert` flags, the `.tflite` format, misconception 3. [^conv]
- [Select TensorFlow operators](https://ai.google.dev/edge/litert/models/ops_select?hl=en) — Google AI Edge, 2026. Rank 1. Backs: `supported_ops` values, misconception 3. [^ops]
- [tf.lite.Interpreter (TensorFlow v2.22.0 API)](https://www.tensorflow.org/api_docs/python/tf/lite/Interpreter?hl=en) — TensorFlow, 2026. Rank 1. Backs: interpreter call order, misconception 4. [^interp]
- [Release 2.20.0](https://github.com/tensorflow/tensorflow/releases/tag/v2.20.0) — TensorFlow, n.d. (the saved page shows "13 Aug" without a year). Rank 1. Backs: misconception 4. [^rel220]
- [Model conversion (TensorFlow.js guide)](https://www.tensorflow.org/js/guide/conversion?hl=en) — TensorFlow, 2023. Rank 1. Backs: misconceptions 3 and 6. [^tfjs]
- [tfjs-converter README at tfjs-v4.22.0](https://github.com/tensorflow/tfjs/blob/tfjs-v4.22.0/tfjs-converter/README.md) — TensorFlow.js, n.d. (tag tfjs-v4.22.0). Rank 1. Backs: converter options and format pairs, output files, the `--output_format` note. [^tfjsreadme]
- [Get started with TensorBoard](https://www.tensorflow.org/tensorboard/get_started?hl=en) — TensorFlow, 2024. Rank 1. Backs: TensorBoard APIs and event files. [^tb]
- [Issue #69307: empty signatures from tf.saved_model.save for a multi-input Keras model](https://github.com/tensorflow/tensorflow/issues/69307) — GitHub issue, 2024. Rank 6. Backs: Lookup notes, misconception 2, one user report. [^issue]

## Related
- `tensorflow/deployment/checkpoints-and-savedmodel.md` — the mechanism behind the artifact and signature tables.
- `tensorflow/deployment/serve-a-model-with-tensorflow-serving.md` — the Serving tables used step by step, and the open conflict on the `regress` key.
- `tensorflow/deployment/convert-to-litert-and-tensorflow-js.md` — the converter tables used step by step, and three open conflicts.
- `tensorflow/deployment/tensorboard-logging.md` — the TensorBoard APIs used step by step.
- `machine-learning/ml-systems/model-compression-and-quantization.md` — what the quantizer recipes do.
