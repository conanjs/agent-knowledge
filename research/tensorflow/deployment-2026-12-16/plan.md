# Plan: TensorFlow 2.22 deployment (checkpoints, SavedModel, Serving, LiteRT, TensorFlow.js, TensorBoard)

Run folder: `research/tensorflow/deployment-2026-12-16/`. Requested by V on 2026-12-16. Status: awaiting V's approval.

## Question

How does TensorFlow 2.22 (with Keras 3.16) save and ship a model, and how does TensorBoard record a run? Specifically:

- training checkpoints: `tf.train.Checkpoint`, `tf.train.CheckpointManager`, what a checkpoint holds and what it does not;
- the SavedModel format: what is on disk, signatures (`signatures=`, `serving_default`), what loading gives back (`tf.saved_model.load`) and what it does not (the Python code);
- how the Keras `.keras` file relates to SavedModel: `model.export()` (and `keras.export.ExportArchive`) as the route from a Keras 3 model to a SavedModel;
- TensorFlow Serving: the model base path and numbered version folders, the version policy, the REST API (port 8501, `:predict`, `instances` / `inputs`) and gRPC (port 8500), the `tensorflow/serving` Docker image;
- LiteRT (formerly TensorFlow Lite): converting with `tf.lite.TFLiteConverter` (from SavedModel, Keras model or concrete functions), unsupported ops and `SELECT_TF_OPS`, the interpreter and where its API now lives (`ai-edge-litert`, `ai_edge_litert.interpreter`) versus `tf.lite.Interpreter`;
- TensorFlow.js: `tensorflowjs_converter` from SavedModel or Keras into a graph model or layers model, and its limits;
- TensorBoard: `tf.summary.create_file_writer`, `tf.summary.scalar` and friends, the `step`, the log directory, the `keras.callbacks.TensorBoard` callback.

Target versions (from the request; workers confirm them on saved pages, the doc states only what pages say): `tensorflow` 2.22.0, Keras 3.16.0, `ai-edge-litert` 2.4.1, `tensorboard` 2.22.0, `tensorflow-serving-api` 2.21.0 (2.22.0rc0 pre-release), TensorFlow.js 4.22.0.

### Sub-questions per profile

- **taxonomy:** name and define the artifacts and components, and how they relate: checkpoint (variable values only) vs SavedModel (variables + serialized `tf.function` graphs + signatures + assets) vs `.keras` archive vs exported SavedModel from `model.export()`; signature / concrete function; Serving's servable, model, version, base path; LiteRT (the rename from TensorFlow Lite, the `.tflite` FlatBuffer, converter vs interpreter, the `ai-edge-litert` package); TensorFlow.js graph model vs layers model; TensorBoard event files, summary writer, log dir. Must find the official current names (LiteRT vs TFLite, `ai_edge_litert` module path) so later workers search with the right terms.
- **ground-truth:** the exact mechanics and values from official docs: `Checkpoint.save`/`restore`/`write`/`read`, `CheckpointManager(max_to_keep=…)`, `latest_checkpoint`, delayed restoration, `assert_consumed`/`expect_partial`; `tf.saved_model.save(obj, path, signatures=…)`, the on-disk layout (`saved_model.pb`, `variables/`, `assets/`, `fingerprint.pb` if documented), `saved_model_cli show`; Serving's directory layout (`/models/<name>/<version>/`), the newest-version default, REST endpoint URLs, request/response formats (row `instances` vs columnar `inputs`), ports 8500/8501; `TFLiteConverter.from_saved_model` / `from_keras_model`, `target_spec.supported_ops`, the interpreter API (`allocate_tensors`, `get_input_details`, `set_tensor`, `invoke`, `get_signature_runner`); `model.export(path, format="tf_saved_model")`.
- **practitioner:** how practitioners actually run it end to end: the Docker `tensorflow/serving` quick start (`-p 8501:8501`, `-v …:/models/<name>`, `-e MODEL_NAME=`), calling REST with `curl`; TensorBoard get-started (callback with `log_dir`, `histogram_freq`, `tensorboard --logdir`, custom loops with `create_file_writer` and `as_default`); `tensorflowjs_converter` command lines (`--input_format`, `--output_format`), loading with `tf.loadGraphModel` / `tf.loadLayersModel`; Keras `export()` and `ExportArchive` examples; recommended practices (which format to save in, versioned export folders, testing signatures with `saved_model_cli`).
- **pitfall:** errors and misconceptions with the official correction: (1) "a checkpoint is a whole model" (it holds variable values, no computation); (2) "a SavedModel keeps the Python code" (it keeps traced graphs, not Python; custom objects/classes are not restored as the original Python classes); (3) "any model converts to LiteRT or TensorFlow.js" (unsupported ops, select TF ops, size costs, TF.js op support); (4) "`tf.lite` is still the place for the interpreter" (the LiteRT migration to `ai-edge-litert`; what deprecation notice exists, if any, and in which version); (5) "a `.keras` file can be served directly by TensorFlow Serving" (Serving loads SavedModel; use `model.export()`); (6) "H5 is the recommended format" (legacy status in Keras 3). Plus GitHub issues / forum threads on unsupported ops in conversion, missing or wrong signatures (`serving_default`, input names), and Keras 3 models with Serving. For each: the harm of acting on it, as the source states it, and what to do instead.

## Out of scope

- `tf.function` tracing internals, retracing and polymorphism (another run): the doc says only that SavedModel stores traced graphs, and links that run's doc if it exists in `knowledge/tensorflow/` at write time.
- Keras model building and the internals of the `.keras` file (config.json, weights file layout) (another run): this doc covers only how `.keras` relates to SavedModel and Serving.
- `tf.data`, GPUs and distribution strategies (including distributed checkpointing details), installation, platform support and the project's maintenance status (other runs).
- Quantization theory (int8, fp16, scales): link `knowledge/machine-learning/ml-systems/model-compression-and-quantization.md`; this doc gives only the converter option names (`optimizations`, `representative_dataset`) if a source states them.
- TFX pipelines, Vertex AI and other hosted serving, TensorFlow Serving batching tuning and model warmup beyond a mention, MediaPipe, LiteRT on-device delegates (GPU/NPU) beyond naming them, LiteRT for Microcontrollers.

### Existing docs in `knowledge/` (link, do not repeat)

- `knowledge/tensorflow/index.md`: the topic index; it has no docs yet. Sibling runs (tensors and `tf.function`, Keras, `tf.data`, GPUs) write in parallel; the doc's `## Related` links their docs only if they are in `knowledge/tensorflow/` at write time.
- `knowledge/machine-learning/ml-systems/model-compression-and-quantization.md`: quantization theory (V's explicit link).
- `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md`: PyTorch training loop with `state_dict` checkpoints (contrast for "a checkpoint is a whole model").
- `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md` and `knowledge/machine-learning/ml-systems/data-drift-and-monitoring.md`: reproducing a run and monitoring a served model (context only).
- No existing doc covers SavedModel, TensorFlow Serving, LiteRT, TensorFlow.js or TensorBoard (grep of `knowledge/` on 2026-12-16).

## Run settings

- Doc: `research/tensorflow/deployment-2026-12-16/doc.md`, `schema: deep-dive/v1`, `topic: tensorflow`, `ranked-sources: true`.
- `MODE: full-verified`; `CAP: 4` sources per profile (16 at most for seven sub-areas; TensorFlow.js and TensorBoard may end up with one source each). At most 80 ✅ claims.
- Probes: none planned. Running TensorFlow 2.22 needs a runtime image the harness does not list (`node24`, `python3`, `c`, `tsc`); if `python3` lacks `tensorflow`, claims stay backed by pages only.

### Seeds per profile (workers confirm each URL)

- taxonomy: https://www.tensorflow.org/guide/saved_model , https://ai.google.dev/edge/litert
- ground-truth: https://www.tensorflow.org/guide/checkpoint , https://www.tensorflow.org/tfx/serving/serving_basic , https://www.tensorflow.org/tfx/serving/api_rest , https://ai.google.dev/edge/litert/models/convert_tf
- practitioner: https://www.tensorflow.org/tfx/serving/docker , https://www.tensorflow.org/tensorboard/get_started , https://www.tensorflow.org/js/guide/conversion , https://keras.io/api/models/model_saving_apis/export/
- pitfall: https://ai.google.dev/edge/litert/migration , plus issues and forum threads (unsupported ops in conversion, SavedModel signature errors, Keras 3 models with TensorFlow Serving)

Eight other sessions fetch at the same time: workers drop a page that keeps failing instead of retrying hard.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers at CAP 4 (about 135k each) | about 540k |
| Judge, round 1 (up to 80 claims at about 2,600 each) | about 210k |
| Orchestrator (plan, merge, reading passages, writing, scripts) | about 150k |
| **Expected total (one judge round)** | **about 900k** |
| Worst case (two patch rounds, two more judges) | about 1.3M |
