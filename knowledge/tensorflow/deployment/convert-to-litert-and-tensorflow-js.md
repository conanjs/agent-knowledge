---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow/deployment
status: verified
applies-to: ["TensorFlow 2.22.0 and ai-edge-litert 2.4.1 (lab run of 2026-12-16)", "LiteRT pages on ai.google.dev last updated 2026-05-28 to 2026-12-10", "tensorflowjs_converter README at tag tfjs-v4.22.0", "GPU lab of 2026-12-19: tensorflowjs 4.22.0 (which resolved tensorflow 2.19.0) in its own environment on CPython 3.12.3 in WSL2, converting a SavedModel exported by TensorFlow 2.22.0; @tensorflow/tfjs 4.22.0 on Node.js 24.22.1, CPU backend"]
last-verified: 2026-12-19
last-updated: 2026-12-19
derived-from: [tensorflow/deployment/deployment-deep-dive.md]
tags: [tensorflow, litert, tflite, tflite-converter, ai-edge-litert, select-tf-ops, tensorflow-js, tensorflowjs-converter, quantization]
ranked-sources: true
---

# Convert a model to LiteRT and TensorFlow.js

## Summary
**TL;DR:** Convert a SavedModel with `tf.lite.TFLiteConverter.from_saved_model(dir).convert()`, write the bytes to a `.tflite` file, and run it with `ai_edge_litert.interpreter.Interpreter`: `allocate_tensors()`, `set_tensor()`, `invoke()`, `get_tensor()` ✅[^conv][^litmig][^interp]. In the lab run (TensorFlow 2.22.0, ai-edge-litert 2.4.1), both `tf.lite.Interpreter` and the LiteRT interpreter returned the Keras model's result, and `tf.lite.Interpreter` printed a deprecation warning ✅[^lab]. For browsers and Node.js, `tensorflowjs_converter` turns a SavedModel into `model.json` plus weight shards that `tf.loadGraphModel()` loads ✅[^tfjsreadme]. In the GPU lab of 2026-12-19, a fresh `tensorflowjs` 4.22.0 install needed two dependency fixes before it converted; `@tensorflow/tfjs` 4.22.0 in Node.js then loaded the result and returned the source model's prediction ✅[^gpulab].
**Use this when:** you ship a model to a phone, an embedded device or a browser, a conversion fails on unsupported operations, Python inference code still imports `tf.lite` or `tflite-runtime`, or you choose between a graph model and a layers model for TensorFlow.js.
**Not this doc:** writing the SavedModel → `tensorflow/deployment/checkpoints-and-savedmodel.md`; every converter flag and package mapping in tables → `tensorflow/deployment/saving-and-serving-reference.md`; why quantization works → `machine-learning/ml-systems/model-compression-and-quantization.md`.

## Goal & prerequisites
**End state:** (a) a `model.tflite` file that the LiteRT interpreter runs with the same result as the source model; (b) a `web_model/` folder with `model.json` and `group1-shard*of*` weight files that TensorFlow.js loads.

**Terms used below:**
- **LiteRT**: Google's high-performance, cross-platform inference runtime for deploying models on edge devices ✅[^litert]. TensorFlow Lite is now LiteRT, and existing `.tflite` models run on LiteRT without changes ✅[^litmig]. Analogy: a pocket edition of a book, printed for small hands.
- **`.tflite` file**: an optimized FlatBuffer format produced by the LiteRT converter ✅[^conv] (FlatBuffer: a compact binary file format, like a flat-packed kit instead of assembled furniture). Example: the lab's 1,004-byte file whose bytes 4 to 8 read `b'TFL3'` ✅[^lab].
- **Builtin and select TensorFlow ops**: the LiteRT builtin operator library supports a limited number of TensorFlow operators (ops), so not every model is convertible; "select TensorFlow ops" lets a LiteRT model use TensorFlow ops, at the price of pulling in the core TensorFlow runtime ✅[^ops]. Analogy: a translation into a language that lacks some words, where the missing words travel along in a thick appendix.
- **Graph model and layers model (TensorFlow.js)**: a Keras HDF5 (Hierarchical Data Format version 5) file converted to a layers model keeps inference and training, while converted to a graph model it supports only inference, generally faster thanks to TensorFlow's graph optimization ✅[^tfjsreadme]. Example: `--output_format=tfjs_graph_model` in step 7.

**Prerequisites:**
- For LiteRT, the lab's install: `pip install tensorflow==2.22.0 ai-edge-litert==2.4.1` on CPython 3.12.7, Windows 11 x86_64 ✅[^labsetup]. Two official pages disagree on the minimum Python version for `ai-edge-litert`; see the open conflicts under Troubleshooting.
- A SavedModel, for example from Keras `model.export("served/1")` ✅[^kexport].
- For TensorFlow.js: `pip install tensorflowjs[wizard]`, inside a Docker container or a virtual environment, because the converter pulls its own subset of TensorFlow, which might conflict with the existing TensorFlow or Keras installation ✅[^tfjsreadme].

## Steps
**A. LiteRT**
1. **Convert the SavedModel** with the Python API, which the guide recommends over the command line ✅[^conv]:
   ```python
   import tensorflow as tf
   converter = tf.lite.TFLiteConverter.from_saved_model("served/1")  # path to the SavedModel directory
   tflite_model = converter.convert()
   with open("model.tflite", "wb") as f:
       f.write(tflite_model)
   ```
   `from_saved_model()` is the recommended entry point; `from_keras_model(model)` and `from_concrete_functions([fn], model)` are the other two ✅[^conv]. The command line `tflite_convert --saved_model_dir=<dir> --output_file=<file>` supports only basic conversion ✅[^conv]. Keras can also write the file in one call with `model.export(path, format="litert")` ✅[^kexport].
2. **Only if step 1 fails on unsupported ops**, allow TensorFlow ops, after reading the size cost and the open conflict under Troubleshooting:
   ```python
   converter.target_spec.supported_ops = [
       tf.lite.OpsSet.TFLITE_BUILTINS,  # LiteRT ops
       tf.lite.OpsSet.SELECT_TF_OPS,    # TensorFlow ops
   ]
   ```
   This enables both LiteRT ops and TensorFlow ops ✅[^ops].
3. **Run the file with the LiteRT interpreter:**
   ```python
   import numpy as np
   from ai_edge_litert.interpreter import Interpreter
   interpreter = Interpreter(model_path="model.tflite")
   interpreter.allocate_tensors()
   inp = interpreter.get_input_details()[0]
   out = interpreter.get_output_details()[0]
   interpreter.set_tensor(inp["index"], np.array([[1.0, 2.0]], dtype="float32"))
   interpreter.invoke()
   print(interpreter.get_tensor(out["index"]))
   ```
   The import comes from the migration guide ✅[^litmig]. The interpreter pre-plans tensor allocations, so `allocate_tensors()` must run before any inference; set input sizes and values before `invoke()`, and call nothing else on the interpreter until `invoke()` returns ✅[^interp]. `get_signature_runner()` is the name-based alternative: it returns a callable that takes the signature's inputs as keyword arguments with NumPy values and returns a dictionary of outputs ✅[^interp]. The lab ran this sequence with both interpreters ✅[^lab].
4. **(Optional) Quantize as a second step.** In LiteRT, conversion and quantization are two steps: convert to an unquantized `.tflite` file, then quantize that file with LiteRT Quantizer, which replaces post-training options such as `converter.optimizations` ✅[^litmig]:
   ```bash
   pip install litert-quantizer
   litert-quantizer --model_file="model.tflite" --recipe=dynamic_wi8_afp32 --output_dir="/path/to/output"
   ```
   The recipe `dynamic_wi8_afp32` is the equivalent of `converter.optimizations = [tf.lite.Optimize.DEFAULT]` ✅[^litmig].

**B. TensorFlow.js (from the documentation; run once in the GPU lab of 2026-12-19)**

5. **Install the converter:** `pip install tensorflowjs[wizard]` ✅[^tfjsreadme]. For a single model the README recommends the interactive `tensorflowjs_wizard`, which calls `tensorflowjs_converter` behind the scenes ✅[^tfjsreadme]. The GPU lab ran `pip install tensorflowjs==4.22.0` (without the wizard) in its own virtual environment, which resolved `tensorflow` 2.19.0, `tf_keras` 2.19.0, `jax` 0.11.2 and `tensorflow-decision-forests` 1.12.0, and needed two fixes before the converter started: see Troubleshooting ✅[^gpulab].
6. **Convert a SavedModel to a graph model:**
   ```bash
   tensorflowjs_converter \
       --input_format=tf_saved_model \
       --output_format=tfjs_graph_model \
       --signature_name=serving_default \
       --saved_model_tags=serve \
       served/1 \
       web_model
   ```
   This is the README's SavedModel example with local paths; `--signature_name` defaults to `serving_default` and `--saved_model_tags` to `serve`, and `--output_format` can be omitted in most cases because it is inferred from `--input_format` ✅[^tfjsreadme]. In the GPU lab this command, on a `Dense(1)` model exported with `model.export()` by TensorFlow 2.22.0, exited 0 and wrote `model.json` (1973 bytes) and `group1-shard1of1.bin` (12 bytes) ✅[^gpulab]; `tensorflowjs_converter --version` printed `tensorflowjs 4.22.0` with the dependency versions `keras 2.19.0` and `tensorflow 2.19.0` ✅[^gpulab].
7. **Or convert a Keras HDF5 file:** `tensorflowjs_converter --input_format=keras /tmp/model.h5 /tmp/tfjs_model` writes `model.json` and binary weight files ✅[^tfjs]. `--input_format=keras` means a Keras HDF5 file ✅[^tfjsreadme]; the saved pages show no input format for a Keras 3 `.keras` file, so export a SavedModel and use step 6 instead.
8. **Load the model.** A converted SavedModel loads with `tf.loadGraphModel()` and a converted Keras model with `tf.loadLayersModel()`; in Node.js with `@tensorflow/tfjs-node`, `tf.loadGraphModel('file:///tmp/mobilenet/model.json')` loads from the file system ✅[^tfjsreadme]. The GPU lab used the pure-JavaScript `@tensorflow/tfjs` 4.22.0 instead: it read `model.json` and the shard with Node.js's `fs`, passed them to `tf.loadGraphModel(tf.io.fromMemory(...))` and got a model whose input was `keras_tensor` (`[-1, 2]`, float32) and whose `predict([[1, 2]])` gave `[[9]]`, the Keras model's `9.0` ✅[^gpulab].
9. **Warm up before timing.** The first `predict()` call also compiles the WebGL (Web Graphics Library) shader programs, so call it once with all-zero inputs right after loading ✅[^tfjsreadme].

## Verify
1. **The file is a LiteRT model:**
   ```python
   flat = open("model.tflite", "rb").read()
   print(len(flat), flat[4:8])
   ```
   Expected `b'TFL3'` in bytes 4 to 8; the lab's model (one `Dense` layer, 2 inputs to 1 output) gave `1004 b'TFL3'` ✅[^lab].
2. **The result matches the source model:** compare the output of step 3 with `model.predict(x)` using `np.allclose(..., atol=1e-6)`. The lab run printed ✅[^lab]:
   ```
   [p43] converted bytes: 1004 | file identifier: b'TFL3'
   [p43] tf.lite result equals Keras: True | input shape: [1, 2] float32
   [p43] ai_edge_litert Interpreter result equals Keras: True
   ```
   On standard error, the run printed the line `INFO: Created TensorFlow Lite XNNPACK delegate for CPU.` twice ✅[^laberr].
3. **The TensorFlow.js output is complete** (from the documentation): `web_model/` holds `model.json` (the dataflow graph and weight manifest) and binary weight files named `group1-shard*of*`, sharded at 4 MB (4194304 bytes) by default ✅[^tfjsreadme]. The GPU lab's `model.json` had the keys `format`, `generatedBy`, `convertedBy`, `signature`, `modelTopology` and `weightsManifest`, with `"format": "graph-model"`, `"generatedBy": "2.22.0"` (the TensorFlow that exported the SavedModel) and `"convertedBy": "TensorFlow.js Converter v4.22.0"` ✅[^gpulab].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `Some ops are not supported by the native TFLite runtime, you can enable TF kernels fallback using TF Select.` | The model has TensorFlow ops without a LiteRT implementation ✅[^conv] | The convert guide recommends using the TensorFlow op in the model (step 2); for builtin ops only, request the op in GitHub issue #21526 or create it ✅[^conv]. See the open conflict below |
| `.. is neither a custom op nor a flex op` | The op exists in TensorFlow but is missing from the allowlist, or it is a custom TensorFlow op LiteRT does not know ✅[^conv] | Add the op to the allowlist; for a custom op, create the TensorFlow op and the matching LiteRT op ✅[^conv] |
| The app grows by megabytes after enabling select ops | TensorFlow ops pull in the core TensorFlow runtime; on Android the guide measures a C++ binary of 796 KB with builtin ops only against 23.0 MB with TensorFlow ops, and an APK (Android application package) of 561 KB against 8.0 MB ✅[^ops] | On Android, build only the ops the model needs: the guide's selective build for one model was 4.1 MB and 1.8 MB ✅[^ops] |
| A select-ops model does not run on the device | The runtime must include the library of TensorFlow ops ✅[^ops] | In Python it comes with the TensorFlow pip package; on Android add `tensorflow-lite-select-tf-ops` next to the LiteRT AAR (Android Archive) ✅[^ops] |
| `Warning: tf.lite.Interpreter is deprecated and is scheduled for deletion in TF 2.20. Please use the LiteRT interpreter from the ai_edge_litert package.` (lab run, TensorFlow 2.22.0) ✅[^lab] | The 2.20.0 release notes say `tf.lite` will be deprecated in favor of the LiteRT repository and the duplicated source removed from the TensorFlow repository ✅[^rel220] | Import `from ai_edge_litert.interpreter import Interpreter`; Interpreter code keeps working after the package swap ✅[^litmig]. In the lab run, `tf.lite.Interpreter` still worked in 2.22.0 despite the warning's "2.20" ✅[^lab]; the v2.22.0 API reference still documents it ✅[^interp], and the saved pages name no removal version |
| Requirements still list `tflite-runtime`, `ai-edge-torch` or `ai-edge-quantizer` | The TensorFlow Lite packages are in maintenance mode and receive only critical security and stability updates ✅[^litmig] | Replace `tflite-runtime` with `ai-edge-litert`, `ai-edge-torch` with `litert-torch` (import `litert_torch`) and `ai-edge-quantizer` with `litert-quantizer` (import `litert_quantizer`) ✅[^litmig] |
| Quantization set through `converter.optimizations` | In LiteRT, conversion and quantization are separate steps ✅[^litmig] | Convert unquantized, then map the setting to a LiteRT Quantizer recipe (step 4) ✅[^litmig] |
| `tensorflowjs_converter` fails and names an operation | TensorFlow.js supports a limited set of TensorFlow ops; on an unsupported one the conversion fails and prints its name ✅[^tfjs][^tfjsreadme] | Check the supported-ops list and change the model, or file an issue ✅[^tfjsreadme] |
| A Keras-to-graph-model conversion fails on an LSTM (long short-term memory) layer | That route does not support some layer types yet, such as recurrent layers like LSTM ✅[^tfjsreadme] | Convert to `tfjs_layers_model` and load with `tf.loadLayersModel()` ✅[^tfjsreadme] |
| A loaded graph model cannot be fine-tuned in the browser | A graph model supports only inference ✅[^tfjsreadme] | Use a layers model, which supports training such as transfer learning ✅[^tfjsreadme] |
| Installing `tensorflowjs` breaks the TensorFlow environment | The converter pulls its own subset of TensorFlow ✅[^tfjsreadme]; in the GPU lab `tensorflowjs` 4.22.0 resolved `tensorflow` 2.19.0, not the 2.22.0 the model was exported with ✅[^gpulab] | Install it in a Docker container or a separate virtual environment ✅[^tfjsreadme] |
| `tensorflowjs_converter` fails at import: `google.protobuf.runtime_version.VersionError: Detected incompatible Protobuf Gencode/Runtime versions when loading yggdrasil_decision_forests/dataset/data_spec.proto: gencode 6.31.1 runtime 5.29.6` | GPU lab, fresh `pip install tensorflowjs==4.22.0` on 2026-12-19: the runtime was `protobuf` 5.29.6, resolved alongside `tensorflow` 2.19.0, and the module `yggdrasil_decision_forests` had been generated with protobuf 6.31.1 ✅[^gpulab]. The traceback shows only that module path; that it belongs to `ydf` 0.16.0, installed with `tensorflow_decision_forests` 1.12.0 (`out/pip-list-tfjs.txt`), is an inference | The lab ran `pip install "protobuf==6.31.1"`; pip warned that `tensorflow` 2.19.0 requires `protobuf<6.0.0dev`, and the next error appeared ✅[^gpulab]. A workaround from one run, not a combination any page supports |
| Then `ModuleNotFoundError: No module named 'pkg_resources'` from `tensorflow_hub` | `tensorflow_hub` (0.16.1 in `out/pip-list-tfjs.txt`) imports `pkg_resources`; the environment had `setuptools` 84.2.1, which did not provide it in the lab run ✅[^gpulab] | `pip install "setuptools<81"` (the lab got 80.10.2); the conversion then exited 0 ✅[^gpulab]. Pin the versions that worked rather than resolving afresh |
| The successful conversion still prints `AttributeError: 'MessageFactory' object has no attribute 'GetPrototype'` (five times) and `Error loading CUDA libraries. GPU will not be used.` | Seen in the GPU lab's successful run, after both fixes; the converter environment had no NVIDIA libraries ✅[^gpulab] | Nothing: that run still exited 0 and wrote `model.json` and the weight shard ✅[^gpulab]. Judge the run by its exit code and output files |

**Open conflicts** (official pages of the same rank disagree; no Rank 1 source settles them):
- ⚖️ open conflict: **minimum Python for `ai-edge-litert`.** The LiteRT home page gives `pip install ai-edge-litert` for Linux, macOS and Windows with "Python 3.9+" ✅[^litert] (Rank 1). The migration guide says to use Python 3.11 or later with `ai-edge-litert`, `litert-torch`, `litert-quantizer` and the LiteRT CLI (command-line interface), because these packages are dropping Python 3.10 ✅[^litmig] (Rank 1). The lab's CPython 3.12.7 satisfies both ✅[^labsetup].
- ⚖️ open conflict: **select TensorFlow ops.** The convert guide recommends using the TensorFlow op in the model for the "Some ops are not supported" error ✅[^conv] (Rank 1), and the select-ops guide recommends the prebuilt Android AAR with TensorFlow ops when binary size is not a concern ✅[^ops] (Rank 1). The migration guide lists "None" as the LiteRT replacement for `tensorflow-lite-select-tf-ops`, says the LiteRT Maven packages do not include the select TensorFlow ops (Flex) delegate, and advises changing a TensorFlow model so that it converts with builtin LiteRT ops only ✅[^litmig] (Rank 1).
- ⚖️ open conflict: **what `tf.loadGraphModel` returns.** The TensorFlow.js conversion guide (last updated 2023-10-12) says it returns a `tf.FrozenModel` whose parameters are fixed ✅[^tfjs] (Rank 1); the converter README at tag tfjs-v4.22.0 points to `tf.GraphModel` for the loaded model's methods ✅[^tfjsreadme] (Rank 1). Lab observation, not a ranked source: in the GPU lab, `@tensorflow/tfjs` 4.22.0 returned an object whose constructor is `GraphModel`, and `instanceof tf.GraphModel` was `true` ✅[^gpulab].

## Takeaways
- Convert from a SavedModel with `from_saved_model()`, and compare the `.tflite` output with the source model on one input before shipping. [rule-candidate]
- Write new Python inference code against `ai_edge_litert.interpreter.Interpreter`, not `tf.lite.Interpreter`. [rule-candidate]
- Treat select TensorFlow ops as a last resort: measure the binary size, and check that the target runtime ships the TensorFlow ops library.
- Quantize after conversion with LiteRT Quantizer, not with `converter.optimizations`.
- For TensorFlow.js, export a SavedModel and convert it to a graph model for inference; keep a layers model only where the browser must train.

## Verification status
- Verified: 81 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/out-deploy.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, ai-edge-litert 2.4.1, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_deploy.py`; p43 converting an exported Keras SavedModel, the file size and identifier, the `tf.lite.Interpreter` warning, both interpreters against Keras. [^lab]
- `research/tensorflow/lab-2026-12-16/err-deploy.txt` — standard error of the same run: the XNNPACK delegate lines printed by the two interpreters. [^laberr]
- `research/tensorflow/lab-2026-12-16/README.md` — the lab's machine, Python version and the `pip install tensorflow==2.22.0 ai-edge-litert==2.4.1` line. [^labsetup]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: `export_model.py` (g66, TensorFlow 2.22.0, Keras 3.16.0) exported a `Dense(1)` model; `tensorflowjs_converter` from `tensorflowjs` 4.22.0 in its own environment on CPython 3.12.3 in WSL2 (g67: two failed runs with their fixes, then exit 0 and the output files; `out/pip-list-tfjs.txt` lists that environment after the fixes); `tfjs_load.mjs` (g68) loaded the output with `@tensorflow/tfjs` 4.22.0 on Node.js 24.22.1, CPU backend. One run; no browser, no `@tensorflow/tfjs-node`, no layers model. [^gpulab]
- `tensorflow/deployment/deployment-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras, living. Rank 1. Backs: `model.export()` to a SavedModel and to `format="litert"`. [^kexport]
- [LiteRT](https://ai.google.dev/edge/litert) — Google AI Edge, 2026. Rank 1. Backs: what LiteRT is, the "Python 3.9+" install line. [^litert]
- [Migrate from TensorFlow Lite to LiteRT](https://ai.google.dev/edge/litert/migration?hl=en) — Google AI Edge, 2026. Rank 1. Backs: the rename, the `ai_edge_litert` import, maintenance mode, package replacements, two-step quantization, Python 3.11, the Flex delegate. [^litmig]
- [Convert TensorFlow models](https://ai.google.dev/edge/litert/models/convert_tf?hl=en) — Google AI Edge, 2026. Rank 1. Backs: the `.tflite` format, the converter entry points, the command line, conversion errors. [^conv]
- [Select TensorFlow operators](https://ai.google.dev/edge/litert/models/ops_select?hl=en) — Google AI Edge, 2026. Rank 1. Backs: limited builtin ops, `SELECT_TF_OPS`, runtime requirement, binary sizes, the prebuilt AAR. [^ops]
- [tf.lite.Interpreter (TensorFlow v2.22.0 API)](https://www.tensorflow.org/api_docs/python/tf/lite/Interpreter?hl=en) — TensorFlow, 2026. Rank 1. Backs: `allocate_tensors()`, `invoke()`, `get_signature_runner()`. [^interp]
- [Release 2.20.0](https://github.com/tensorflow/tensorflow/releases/tag/v2.20.0) — TensorFlow, n.d. (the saved page shows "13 Aug" without a year). Rank 1. Backs: `tf.lite` will be deprecated. [^rel220]
- [Model conversion (TensorFlow.js guide)](https://www.tensorflow.org/js/guide/conversion?hl=en) — TensorFlow, 2023. Rank 1. Backs: the Keras HDF5 example, failing on unsupported ops, `tf.FrozenModel`. [^tfjs]
- [tfjs-converter README at tfjs-v4.22.0](https://github.com/tensorflow/tfjs/blob/tfjs-v4.22.0/tfjs-converter/README.md) — TensorFlow.js, n.d. (tag tfjs-v4.22.0). Rank 1. Backs: install, flags and defaults, graph versus layers models, output files, loading, warm-up, `tf.GraphModel`. [^tfjsreadme]

## Related
- `tensorflow/deployment/checkpoints-and-savedmodel.md` — the SavedModel these converters read.
- `tensorflow/deployment/saving-and-serving-reference.md` — converter flags, format pairs and the package mapping in tables.
- `machine-learning/ml-systems/model-compression-and-quantization.md` — the theory behind LiteRT Quantizer recipes.
- `machine-learning/ml-systems/pruning-and-knowledge-distillation.md` — other ways to shrink a model before converting it.
