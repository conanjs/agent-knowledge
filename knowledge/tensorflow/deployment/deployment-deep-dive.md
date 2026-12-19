---
schema: deep-dive/v1
topic: tensorflow/deployment
status: verified
applies-to: ["tensorflow 2.22 (API reference pages marked v2.22.0)", "keras 3 (keras.io pages read 2026-12-16)", "LiteRT and ai-edge-litert (ai.google.dev pages updated 2026-12)", "tfjs-converter README at tag tfjs-v4.22.0", "TensorFlow Serving guides (updated 2021-2023)", "TensorBoard get-started guide (updated 2024-11-12)"]
last-updated: 2026-12-19
last-verified: 2026-12-16
synthesized-into:
  - { path: tensorflow/deployment/checkpoints-and-savedmodel.md, on: 2026-12-16 }
  - { path: tensorflow/deployment/serve-a-model-with-tensorflow-serving.md, on: 2026-12-16 }
  - { path: tensorflow/deployment/convert-to-litert-and-tensorflow-js.md, on: 2026-12-16 }
  - { path: tensorflow/deployment/tensorboard-logging.md, on: 2026-12-16 }
  - { path: tensorflow/deployment/saving-and-serving-reference.md, on: 2026-12-16 }
tags: [tensorflow, keras, checkpoint, savedmodel, signatures, model-export, tensorflow-serving, litert, tflite, tensorflow-js, tensorboard, deployment]
ranked-sources: true
---

# Saving and shipping TensorFlow models: checkpoints, SavedModel, Serving, LiteRT, TensorFlow.js and TensorBoard

## Summary

**TL;DR:** A checkpoint stores only the values of a model's variables, while a SavedModel also stores a serialized description of the computation, so it is independent of the code that built it and suitable for deployment through TensorFlow Serving, TensorFlow Lite and TensorFlow.js ✅[^ckpt]. In Keras 3, `model.save()` no longer writes a SavedModel; `model.export(filepath)` does ✅[^kmig]. TensorFlow Lite is now LiteRT, its `tflite-runtime` Python package is replaced by `ai-edge-litert`, and the TensorFlow 2.20.0 release notes say `tf.lite` will be deprecated ✅[^litmig][^rel220].

**Use this when:** choosing between a checkpoint, a `.keras` file and a SavedModel; getting a Keras 3 model into TensorFlow Serving; converting a model to a `.tflite` file or a TensorFlow.js model and finding why it fails; moving Python inference code from `tf.lite` to LiteRT; logging a training run for TensorBoard.

**Depth:** what each artifact holds and how the artifacts relate; how checkpoints match and restore variables; what a SavedModel keeps and loses, and how signatures are named; the Keras 3 export route; TensorFlow Serving's servables, version folders, Docker image and REST API; the LiteRT converter, select TensorFlow ops and the interpreter; the TensorFlow.js converter and its two model types; TensorBoard's Keras callback and `tf.summary`; worked runs with the outputs the official pages print; six misconceptions with their refutations; the conflicts between official pages.

## 1. Mental model

**The problem.** A trained model exists as Python objects in memory. Writing it to disk can serve two different needs: resuming training in the same program, or running the model somewhere the training code does not exist (a server, a phone, a browser). TensorFlow has a different artifact for each need.

**The thesis.** "Saving a TensorFlow model" typically means one of two things, checkpoints or SavedModel; checkpoints capture the exact value of all `tf.Variable` parameters but no description of the computation, so they are typically only useful when the source code that will use those values is available ✅[^ckpt]. The SavedModel format adds a serialized description of the computation to the parameter values, is independent of the source code that created the model, and is therefore suitable for deployment through TensorFlow Serving, TensorFlow Lite, TensorFlow.js, or the C, C++, Java, Go, Rust and C# TensorFlow APIs ✅[^ckpt].

**Analogy.** A checkpoint is a game's save file: the numbers mean nothing without the game installed. A SavedModel is a packaged app: program and data together, so a machine without the source code can still run it. Converters (LiteRT, TensorFlow.js) then repackage that app for a smaller device, and some features may not survive the repackaging.

**Concrete artifact.** `tf.saved_model.save(model, path_to_dir)` writes a SavedModel and `tf.saved_model.load(path_to_dir)` reads it back ✅[^sm].

**Scope.** This doc covers checkpoints, SavedModel and signatures, the `.keras` file versus `model.export()`, TensorFlow Serving, LiteRT conversion and the interpreter, TensorFlow.js conversion and TensorBoard. It leaves out `tf.function` tracing internals, Keras model building, `tf.data`, GPUs and distribution, quantization theory (see Related), TFX, hosted serving and on-device delegates.

## 2. Concept architecture

### 2.1 The artifacts on disk

| Artifact | Made by | Read by |
|---|---|---|
| Checkpoint (prefix + index + data files) | `tf.train.Checkpoint`, `CheckpointManager` | the same Python code |
| SavedModel directory | `tf.saved_model.save`, Keras `model.export()` | `tf.saved_model.load`, TensorFlow Serving, the LiteRT and TensorFlow.js converters |
| `.keras` file | Keras `model.save("x.keras")` | `keras.models.load_model` |
| `.tflite` file | the LiteRT converter | the LiteRT interpreter |
| TensorFlow.js model (`model.json` + weight shards) | `tensorflowjs_converter` | `tf.loadGraphModel`, `tf.loadLayersModel` |

The table summarizes the bullets below, which carry the sources.

- **Checkpoint files.** A checkpoint path such as `./tf_ckpts/ckpt-10` is not a file on disk but a prefix for an index file and one or more data files holding the variable values; the prefixes are grouped in a single `checkpoint` file where `CheckpointManager` saves its state ✅[^ckpt].
- **SavedModel.** A SavedModel is a directory containing serialized signatures and the state needed to run them, including variable values and vocabularies: `saved_model.pb` stores the program and a set of named signatures, each identifying a function that accepts tensor inputs and produces tensor outputs; the `variables` directory contains a standard training checkpoint; `assets` holds files the graph uses, such as vocabulary text files; an optional `assets.extra` holds files the graph does not use, which TensorFlow itself does not use; and `fingerprint.pb` holds several 64-bit hashes that uniquely identify the contents, through an API that is experimental ✅[^sm].
- **Signature and ConcreteFunction.** `tf.function` traces Python code into a ConcreteFunction, a callable wrapper around a `tf.Graph`, and saving a `tf.function` saves its cache of ConcreteFunctions; serving signatures tell tools such as TensorFlow Serving and `saved_model_cli` which ConcreteFunctions to use ✅[^sm].
- **`.keras` file.** A zip archive holding a JSON configuration file (`config.json`), an H5-based state file such as `model.weights.h5`, and a JSON metadata file storing things such as the current Keras version ✅[^kser].
- **Exported SavedModel.** Keras 3's `model.export()` and `ExportArchive` write a SavedModel from a Keras model (§3.3).

### 2.2 TensorFlow Serving's parts

- A **servable** is the underlying object clients use to perform computation, such as a lookup or an inference, and a typical servable is a TensorFlow SavedModelBundle; **versions** let more than one version of a servable be loaded at once, a **servable stream** is the sequence of versions sorted by increasing version number, and Serving represents a **model** as one or more servables ✅[^arch].
- **Loaders** standardize loading and unloading a servable; **Sources** find servables and supply one Loader per version; **aspired versions** are the versions that should be loaded and ready; the **Manager** loads, serves and unloads servables and may refuse to load an aspired version if resources are not available; Serving includes two version policies that cover most known use-cases, Availability Preserving (typically load a new version before unloading an old one) and Resource Preserving (unload an old version before loading a new one); the version policy is also an extension point ✅[^arch].

### 2.3 LiteRT, TensorFlow.js and TensorBoard

- **LiteRT** is Google's high-performance, cross-platform inference runtime for deploying models on edge devices ✅[^litert]. TensorFlow Lite is now LiteRT, existing `.tflite` models run on LiteRT without changes, and the migration guide offers two paths: keep the Interpreter API, which is supported on the CPU in LiteRT 2.x, or upgrade to the CompiledModel API, which it recommends ✅[^litmig].
- A LiteRT model is an optimized FlatBuffer format identified by the `.tflite` extension, produced by the LiteRT converter ✅[^conv].
- The **TensorFlow.js converter** writes `model.json` (the dataflow graph and weight manifest) plus `group1-shard*of*` binary weight files; a Keras HDF5 file converted to a **layers model** supports the full inference and training features of the original model, while converted to a **graph model** it supports only inference, generally faster than a layers model thanks to TensorFlow's graph optimization ✅[^tfjsreadme].
- **TensorBoard** reads the logs a training run writes, through the Keras callback or `tf.summary` (§3.7).

## 3. How it works

### 3.1 Checkpoints: write, match, restore

1. On load, TensorFlow matches variables to checkpointed values by traversing a directed graph with named edges, starting from the object being loaded ✅[^ckpt].
2. `save` wraps `write`: it numbers checkpoints with `save_counter` and updates the metadata `tf.train.latest_checkpoint` uses, while `write` does none of this ✅[^ckptapi].
3. `restore()` assigns values immediately if the variables already exist, or defers restoration until they are created ✅[^ckptapi]. This matters because layers may defer creating their variables to their first call, so a restore must happen between a variable's creation and its first use ✅[^ckpt].

### 3.2 SavedModel: what is saved, what is lost

1. Saving a `tf.Module` saves its `tf.Variable` attributes, `tf.function`-decorated methods and the `tf.Module`s found by recursive traversal, while any Python attributes, functions and data are lost; loading in Python restores those variables, methods and modules in the same object structure ✅[^sm].
2. A custom `tf.Module` declares no signatures by default, while `tf.keras.Model`s specify serving signatures automatically; passing one ConcreteFunction as `signatures=` gives it the key `serving_default` (the constant `tf.saved_model.DEFAULT_SERVING_SIGNATURE_DEF_KEY`), and a dictionary of keys to ConcreteFunctions exports several ✅[^sm].
3. Output tensor names default to generic names like `output_0` unless the function returns a dictionary, input names come from the Python function's argument names, and imported signatures always return dictionaries ✅[^sm].

### 3.3 Keras 3 to SavedModel

1. Saving to the TF SavedModel format through `model.save()` is no longer supported in Keras 3 ✅[^kmig].
2. `model.export("path/to/location", format="tf_saved_model")` writes the SavedModel, another process reloads it with `tf.saved_model.load` and calls `reloaded_artifact.serve(input_data)`, and `input_signature` is optional, computed automatically when not provided ✅[^kexport].
3. For several endpoints, `ExportArchive` takes `track()` for the layers or models, `add_endpoint()` for each serving endpoint and `write_out()` to save; tracking is mostly not required, but a model with lookup layers such as `IntegerLookup`, `StringLookup` or `TextVectorization` must be tracked explicitly ✅[^kexport].

### 3.4 TensorFlow Serving: from folder to response

1. The last path component of the save path (`1/`) is a version number that lets TensorFlow Serving reason about the relative freshness of a model ✅[^sm].
2. The Docker image runs `tensorflow_model_server --port=8500 --rest_api_port=8501 --model_name=${MODEL_NAME} --model_base_path=${MODEL_BASE_PATH}/${MODEL_NAME}` ✅[^docker].
3. A predict call posts to `http://host:port/v1/models/${MODEL_NAME}[/versions/${VERSION}|/labels/${LABEL}]:predict`, where the latest version is used when no version or label is given and the default serving signature when `signature_name` is not given; a row-format request (`instances`) gets a `predictions` response and a columnar request (`inputs`) an `outputs` response ✅[^rest].

### 3.5 LiteRT: convert, then run

1. The converter's Python API is recommended, the command line supports only basic conversion, and `tf.lite.TFLiteConverter` has three entry points: `from_saved_model()` (recommended), `from_keras_model()` and `from_concrete_functions()` ✅[^conv].
2. The LiteRT builtin operator library supports a limited number of TensorFlow operators, so not every model is convertible; setting `converter.target_spec.supported_ops` to `[tf.lite.OpsSet.TFLITE_BUILTINS, tf.lite.OpsSet.SELECT_TF_OPS]` enables both LiteRT ops and TensorFlow ops ✅[^ops].
3. In LiteRT, conversion and quantization are two steps: convert to an unquantized `.tflite` file, then quantize it with LiteRT Quantizer, which replaces post-training options of `tf.lite.TFLiteConverter` such as `converter.optimizations` ✅[^litmig].
4. The interpreter pre-plans tensor allocations, so the user needs to call `allocate_tensors()` before any inference, then `set_tensor()`, `invoke()` and `get_tensor()`; `get_signature_runner()` returns a callable that takes the SignatureDef's arguments as keyword arguments with numpy values and returns a dictionary from output names to numpy values ✅[^interp].

### 3.6 TensorFlow.js: convert, then load

1. The converter traverses the model graph and checks that each operation is supported by TensorFlow.js, shards the weights into 4MB files so browsers can cache them, and attempts to simplify the graph with Grappler ✅[^tfjs].
2. In most cases `--output_format` can be omitted because it is inferred from `--input_format`; a converted SavedModel loads with `tf.loadGraphModel()` and a converted Keras model with `tf.loadLayersModel()` ✅[^tfjsreadme].

### 3.7 TensorBoard: callback or summary writer

1. With `Model.fit()`, the `tf.keras.callbacks.TensorBoard` callback writes the logs, and `histogram_freq=1` enables histogram computation every epoch, which is off by default ✅[^tb].
2. In a custom loop, `tf.summary.create_file_writer(log_dir)` creates a writer, and `tf.summary.scalar()` called within the writer's `as_default()` scope writes the values to disk ✅[^tb].

## 4. Worked examples

### 4.1 Training with checkpoints, then resuming

The checkpoint guide builds `tf.train.Checkpoint(step=tf.Variable(1), optimizer=opt, net=net, iterator=iterator)` and `tf.train.CheckpointManager(ckpt, './tf_ckpts', max_to_keep=3)`, restores from `manager.latest_checkpoint`, and saves every 10 steps: the first run prints `Initializing from scratch.` and saves `ckpt-1` to `ckpt-5`, a second run prints `Restored from ./tf_ckpts/ckpt-5` and goes on to `ckpt-10`, and `manager.checkpoints` then lists only `ckpt-8`, `ckpt-9` and `ckpt-10`, because the manager deletes old checkpoints ✅[^ckpt].

### 4.2 A SavedModel on disk, inspected

Saving MobileNet to `.../mobilenet/1/` and listing the folder gives `assets fingerprint.pb saved_model.pb variables`; reloading it lists the signature `['serving_default']`, and `saved_model_cli show --dir {mobilenet_save_path} --tag_set serve` lists the SignatureDef keys `__saved_model_init_op` and `serving_default` ✅[^sm].

### 4.3 Keras 3 export

The Keras migration guide exports a `Sequential` model with `sequential_model.export("saved_model")`, which prints `Saved artifact at 'saved_model'. The following endpoints are available:` followed by `Endpoint 'serve'` with `args_0 (POSITIONAL_ONLY): TensorSpec(shape=(3, 5), dtype=tf.float32, name='keras_tensor')` ✅[^kmig].

### 4.4 Serving a model with Docker and calling REST

```bash
docker run -t --rm -p 8501:8501 \
  -v "$TESTDATA/saved_model_half_plus_two_cpu:/models/half_plus_two" \
  -e MODEL_NAME=half_plus_two \
  tensorflow/serving &

curl -d '{"instances": [1.0, 2.0, 5.0]}' \
  -X POST http://localhost:8501/v1/models/half_plus_two:predict
# Returns => { "predictions": [2.5, 3.0, 4.5] }
```

The Docker guide runs these commands on the toy model Half Plus Two, which computes `0.5 * x + 2`, and shows the `predictions` response above; in the REST guide, a status call to `saved_model_half_plus_three` returns `"version": "123"` with `"state": "AVAILABLE"`, and a predict call to an unknown model name `half` returns `HTTP/1.1 404 Not Found` with `{ "error": "Servable not found for request: Latest(half)" }` ✅[^docker][^rest].

### 4.5 Converting a SavedModel to LiteRT

```python
converter = tf.lite.TFLiteConverter.from_saved_model(saved_model_dir)
tflite_model = converter.convert()
with open('model.tflite', 'wb') as f:
    f.write(tflite_model)
```

The LiteRT conversion guide converts a SavedModel directory and writes `model.tflite` with these lines (the cited page prints no output) ✅[^conv]. The file then runs with the interpreter calls of §3.5.

### 4.6 Converting a SavedModel for TensorFlow.js

```bash
tensorflowjs_converter \
    --input_format=tf_saved_model \
    --output_format=tfjs_graph_model \
    --signature_name=serving_default \
    --saved_model_tags=serve \
    /mobilenet/saved_model \
    /mobilenet/web_model
```

This is the README's SavedModel example (the cited page prints no output), and in Node.js with `@tensorflow/tfjs-node` the result loads from the file system with `tf.loadGraphModel('file:///tmp/mobilenet/model.json')` ✅[^tfjsreadme].

### 4.7 Logging a custom training loop

```python
train_summary_writer = tf.summary.create_file_writer(train_log_dir)
for epoch in range(EPOCHS):
    for (x_train, y_train) in train_dataset:
        train_step(model, optimizer, x_train, y_train)
    with train_summary_writer.as_default():
        tf.summary.scalar('loss', train_loss.result(), step=epoch)
```

The TensorBoard guide writes train and test logs under `logs/gradient_tape/<time>/train` and `.../test` this way (its per-epoch loss and accuracy output is omitted here), then opens them with `%tensorboard --logdir logs/gradient_tape` in a notebook, or the same command without `%` on the command line ✅[^tb].

## 5. Reference & invariants

### 5.1 Values and options

| Item | Value | Source |
|---|---|---|
| Serving Docker image | port 8500 for gRPC, 8501 for REST; `MODEL_NAME` defaults to `model`, `MODEL_BASE_PATH` to `/models` | ✅[^docker] |
| REST status and metadata | `GET .../v1/models/${MODEL_NAME}[/versions/${VERSION}\|/labels/${LABEL}]` returns status for all versions when no version is given; `.../metadata` returns the latest version's metadata | ✅[^rest] |
| `Model.export` formats | `"tf_saved_model"` (default), `"xla_saved_model"`, `"onnx"`, `"openvino"`, `"litert"`, `"torch"` | ✅[^kexport] |
| `tensorflowjs_converter` | `--output_format`: the flag table lists `tfjs_layers_model`, `tfjs_graph_model` or `keras` (not all input-output pairs are supported), and the README's conversion table also lists `keras_saved_model` as an output format (from `tfjs_layers_model`); `--signature_name` defaults to `serving_default` for SavedModel; `--saved_model_tags` defaults to `serve`; `--weight_shard_size_bytes` defaults to 4 MB (4194304 bytes) | ✅[^tfjsreadme] |

### 5.2 Rules

- Checkpoints written with `write` must be read with `read` ✅[^ckptapi].
- When exporting a newer version of the same model, you should specify a larger integer version; each version goes to its own sub-directory ✅[^basic].
- A REST predict request can have `instances` or `inputs` but NOT both; use the row format (`instances`) if all named input tensors have the same 0-th dimension, otherwise the columnar format ✅[^rest].
- The user needs to call `allocate_tensors()` before any inference; before `invoke()`, be sure to set the input sizes, allocate tensors and fill values, and no other function on the interpreter should be called while `invoke()` has not finished ✅[^interp].
- A LiteRT model converted with select TensorFlow ops must run on a LiteRT runtime that includes the necessary library of TensorFlow ops ✅[^ops].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "a checkpoint is the whole model"

**The belief:** a checkpoint file is enough to run the model anywhere. **Wrong:** checkpoints do not contain any description of the computation defined by the model, so they are typically only useful when the source code that will use the saved parameter values is available ✅[^ckpt]. **Harm:** a deployment target given only a checkpoint has the numbers but no program to run them (§1). **Instead:** keep checkpoints for resuming training in the same code, and export a SavedModel for anything that runs elsewhere. The PyTorch contrast (`state_dict`) is in the training-loop doc under Related.

### 6.2 Misconception: "a SavedModel keeps my Python code and classes"

**The belief:** `tf.saved_model.load` gives back the original Python object. **Wrong:** when a `tf.function` is saved, no Python code is saved, and because of that, calling a loaded `tf.function` with a new input signature fails with `ValueError: Could not find matching function to call` ✅[^sm]. **Harm:** in one user report, SavedModels saved from Keras 3 models with `tf.saved_model.save` came back from `tf.saved_model.load` as a `_UserObject` without `trainable_variables` or `__call__` ✅[^issue]. Keras 3's `load_model()` does not load a SavedModel either: it supports `.keras` and legacy `.h5` files, and its error message points to `keras.layers.TFSMLayer(saved_model, call_endpoint='serving_default')` to reload a SavedModel as an inference-only layer ✅[^kmig]. **Instead:** export every signature a consumer needs, check it with `saved_model_cli`, and keep the source code (and its checkpoints or `.keras` file) for further training.

### 6.3 Misconception: "any model converts to LiteRT or TensorFlow.js"

**The belief:** conversion is a format change that always succeeds. **Wrong for LiteRT:** not every model is convertible (§3.5), and a common conversion error is `Some ops are not supported by the native TFLite runtime, you can enable TF kernels fallback using TF Select`, for which the recommended fix is to use the TensorFlow op in the LiteRT model ✅[^conv]. **Harm:** running LiteRT models with TensorFlow ops pulls in the core TensorFlow runtime, which increases the interpreter's binary size; on Android the guide measures a C++ binary of 796 KB with only built-in ops against 23.0 MB with built-in plus TensorFlow ops (APK 561 KB against 8.0 MB) ✅[^ops]. **Wrong for TensorFlow.js:** an unsupported operation makes the conversion fail, and the converter prints the operation's name; the Keras-to-graph-model route does not yet support some layer types, such as recurrent layers like LSTM ✅[^tfjs][^tfjsreadme]. **Instead:** convert early, read the failing op names, and enable `SELECT_TF_OPS` only when the size cost is acceptable — noting the open conflict with the LiteRT migration guide on Flex delegate availability (§6.8).

### 6.4 Misconception: "`tf.lite` is still the home of the interpreter"

**The belief:** Python inference code should keep importing `tf.lite.Interpreter` (or `tflite-runtime`). **Wrong:** the TensorFlow 2.20.0 release notes say `tf.lite` will be deprecated in favor of the LiteRT repository and that the duplicated source will be removed from the TensorFlow repo ✅[^rel220]. **Harm:** the TensorFlow Lite packages are in maintenance mode and receive only critical security and stability updates, while new features and performance work go to LiteRT and its CompiledModel API ✅[^litmig]. **Instead:** replace the `tflite-runtime` pip package with `ai-edge-litert` and import `from ai_edge_litert.interpreter import Interpreter`; because LiteRT fully supports the TensorFlow Lite Interpreter API on the CPU, Interpreter code keeps working after the package swap ✅[^litmig].

**When the old side still holds.** The TensorFlow v2.22.0 API reference still documents `tf.lite.Interpreter` as the interpreter interface for running TensorFlow Lite models, and the Keras export reference still loads a `format="litert"` artifact with `tf.lite.Interpreter` ✅[^interp][^kexport]. The saved pages name no version in which `tf.lite` is removed.

### 6.5 Misconception: "TensorFlow Serving can serve a `.keras` file"

**The belief:** the file from `model.save("model.keras")` can be mounted into the Serving container. **Wrong:** serving with Docker needs a SavedModel to serve ✅[^docker], and Keras 3's own error message says to use `model.export(filepath)` to export a SavedModel for use with TFLite or TFServing ✅[^kmig]. **Harm:** in Keras 3, the old habit `model.save("mymodel")` (no extension) raises `ValueError: Invalid filepath extension for saving` ✅[^kmig]. The saved Serving pages do not describe what the server does when given a `.keras` file. **Instead:** export with `model.export("<base>/<model>/1")`, so the last folder is the version number (§3.4), and mount `<base>/<model>` at `/models/<model>` (§4.4).

### 6.6 Misconception: "H5 is the recommended Keras format"

**The belief:** save Keras models as `.h5`. **Wrong:** Keras 3's save error calls `.keras` the native Keras format "(recommended)" with `.h5` as the alternative, and its load error calls H5 a "legacy" format ✅[^kmig]; the Keras saving guide says the only supported format in Keras 3 is the "Keras v3" format with the `.keras` extension ✅[^kser] (see §6.8 for the open conflict on whether `.h5` saving is still supported). **Where the belief comes from:** the TensorFlow.js conversion guide (last updated 2023-10-12) says Keras models are generally saved as an HDF5 file, and the converter's `keras` input format means Keras HDF5 ✅[^tfjs][^tfjsreadme]. **Harm:** the saved pages state no concrete failure from saving `.h5`. **Instead:** save `.keras` for Keras and use `model.export()` for serving; the saved pages show no TensorFlow.js route for a `.keras` file.

### 6.7 Other pitfalls

- **`serve` versus `serving_default`.** `tf.saved_model.save` on a Keras model gives the signature `serving_default` (§4.2), while Keras 3's `model.export()` prints an endpoint named `serve` (§4.3). The key `serving_default` names the default serving signature in TensorFlow Serving ✅[^basic], and the TensorFlow.js converter loads `serving_default` unless told otherwise (§5.1). The saved pages do not say whether `model.export()` also writes a `serving_default` signature, so check the exported folder with `saved_model_cli show --tag_set serve` before deploying.
- **Empty signatures on a multi-input Keras 3 model.** The Keras guide says `TFSMLayer` works with any SavedModel, not only those from Keras ✅[^kmig]. A 2024 report shows a subclassed Keras 3 model taking two inputs saved by `tf.saved_model.save` with an empty signatures map, so `TFSMLayer(..., call_endpoint='serving_default')` failed with "Available endpoints for this SavedModel: []"; passing `signatures=model3.call.get_concrete_function(...)` explicitly produced a `serving_default` signature, and a Keras fix was pushed in July 2024 ✅[^issue].

### 6.8 Open conflicts

- ⚖️ open conflict: **minimum Python version for `ai-edge-litert`.** The LiteRT home page gives `pip install ai-edge-litert` for Linux, macOS and Windows with Python 3.9+ ✅[^litert] (Rank 1). The LiteRT migration guide says to use Python 3.11 or later with `ai-edge-litert`, because these packages are dropping Python 3.10 ✅[^litmig] (Rank 1).
- ⚖️ open conflict: **key of the REST `regress` response.** The REST guide's format section names it `"result"` ✅[^rest] (Rank 1); its curl example on the same page returns `"results": [3.5, 4.0]` ✅[^rest] (Rank 1).
- ⚖️ open conflict: **what `tf.loadGraphModel` returns.** The TensorFlow.js conversion guide says it returns a `tf.FrozenModel` whose parameters are fixed ✅[^tfjs] (Rank 1); the converter README at tfjs-v4.22.0 points to `tf.GraphModel` for the loaded model's methods ✅[^tfjsreadme] (Rank 1).
- ⚖️ open conflict: **select TensorFlow ops in LiteRT.** The conversion guide recommends using the TensorFlow op in the LiteRT model to fix unsupported ops ✅[^conv] (Rank 1), while the LiteRT migration guide says the LiteRT Maven packages do not include the select TensorFlow ops (Flex) delegate, lists `"None"` as the replacement for `tensorflow-lite-select-tf-ops`, and advises converting with built-in LiteRT ops only ✅[^litmig] (Rank 1).
- ⚖️ open conflict: **is `.h5` still a save format in Keras 3?** The Keras migration guide's `save()` error accepts a `.keras` extension `(recommended)` or a `.h5` extension ✅[^kmig] (Rank 1), while the Keras saving guide says the only supported format in Keras 3 is the `"Keras v3"` format with the `.keras` extension ✅[^kser] (Rank 1).

## References

- [Training checkpoints](https://www.tensorflow.org/guide/checkpoint?hl=en) — TensorFlow, 2026. Rank 1. Backs: Summary, §1, §2.1, §3.1, §4.1, §6.1. [^ckpt]
- [Using the SavedModel format](https://www.tensorflow.org/guide/saved_model?hl=en) — TensorFlow, 2026. Rank 1. Backs: §1, §2.1, §3.2, §3.4, §4.2, §6.2. [^sm]
- [tf.train.Checkpoint (TensorFlow v2.22.0 API)](https://www.tensorflow.org/api_docs/python/tf/train/Checkpoint?hl=en) — TensorFlow, 2026. Rank 1. Backs: §3.1, §5.2. [^ckptapi]
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras, living. Rank 1. Backs: §2.1, §3.3, §5, §6.4. [^kexport]
- [Save, serialize, and export models](https://keras.io/guides/serialization_and_saving/) — Keras, 2023. Rank 1. Backs: §2.1, §6.6, §6.8. [^kser]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras, 2023. Rank 1. Backs: Summary, §3.3, §4.3, §6.2, §6.5–6.8. [^kmig]
- [TensorFlow Serving architecture](https://www.tensorflow.org/tfx/serving/architecture?hl=en) — TensorFlow, 2021. Rank 1. Backs: §2.2, §3.4. [^arch]
- [Serving a TensorFlow Model](https://www.tensorflow.org/tfx/serving/serving_basic?hl=en) — TensorFlow, 2021. Rank 1. Backs: §5.2, §6.7. [^basic]
- [RESTful API](https://www.tensorflow.org/tfx/serving/api_rest?hl=en) — TensorFlow, 2023. Rank 1. Backs: §3.4, §4.4, §5, §6.8. [^rest]
- [TensorFlow Serving with Docker](https://www.tensorflow.org/tfx/serving/docker?hl=en) — TensorFlow, 2021. Rank 1. Backs: §3.4, §4.4, §5.1, §6.5. [^docker]
- [LiteRT](https://ai.google.dev/edge/litert) — Google AI Edge, 2026. Rank 1. Backs: §2.3, §6.8. [^litert]
- [Migrate from TensorFlow Lite to LiteRT](https://ai.google.dev/edge/litert/migration?hl=en) — Google AI Edge, 2026. Rank 1. Backs: Summary, §2.3, §3.5, §6.4, §6.8. [^litmig]
- [Convert TensorFlow models](https://ai.google.dev/edge/litert/models/convert_tf?hl=en) — Google AI Edge, 2026. Rank 1. Backs: §2.3, §3.5, §4.5, §6.3, §6.8. [^conv]
- [Select TensorFlow operators](https://ai.google.dev/edge/litert/models/ops_select?hl=en) — Google AI Edge, 2026. Rank 1. Backs: §3.5, §5.2, §6.3. [^ops]
- [tf.lite.Interpreter (TensorFlow v2.22.0 API)](https://www.tensorflow.org/api_docs/python/tf/lite/Interpreter?hl=en) — TensorFlow, 2026. Rank 1. Backs: §3.5, §5.2, §6.4. [^interp]
- [Release 2.20.0](https://github.com/tensorflow/tensorflow/releases/tag/v2.20.0) — TensorFlow, n.d. (the saved page shows "13 Aug" without a year). Rank 1. Backs: Summary, §6.4. [^rel220]
- [Model conversion (TensorFlow.js guide)](https://www.tensorflow.org/js/guide/conversion?hl=en) — TensorFlow, 2023. Rank 1. Backs: §2.3, §3.6, §6.3, §6.6, §6.8. [^tfjs]
- [tfjs-converter README at tfjs-v4.22.0](https://github.com/tensorflow/tfjs/blob/tfjs-v4.22.0/tfjs-converter/README.md) — TensorFlow.js, n.d. (tag tfjs-v4.22.0). Rank 1. Backs: §2.3, §3.6, §4.6, §5.1, §6.3, §6.6, §6.8. [^tfjsreadme]
- [Get started with TensorBoard](https://www.tensorflow.org/tensorboard/get_started?hl=en) — TensorFlow, 2024. Rank 1. Backs: §2.3, §3.7, §4.7. [^tb]
- [Issue #69307: empty signatures from tf.saved_model.save for a multi-input Keras model](https://github.com/tensorflow/tensorflow/issues/69307) — GitHub issue, 2024. Rank 6. Backs: §6.2, §6.7, one user report and the Keras team's replies. [^issue]

## Related

- [TensorFlow topic index](../index.md) — the other TensorFlow docs (tensors and `tf.function`, Keras, `tf.data`, GPUs) as they land.
- [Model compression and quantization](../../machine-learning/ml-systems/model-compression-and-quantization.md) — the theory behind the LiteRT Quantizer and the converter's `optimizations` option.
- [Training loop and debugging](../../machine-learning/deep-learning/training-loop-and-debugging.md) — PyTorch `state_dict` checkpoints, the contrast for §6.1.
- [Reproducibility and determinism](../../machine-learning/ml-systems/reproducibility-and-determinism.md) — reproducing a run from saved state.
- [Data drift and monitoring](../../machine-learning/ml-systems/data-drift-and-monitoring.md) — watching a served model after deployment.
