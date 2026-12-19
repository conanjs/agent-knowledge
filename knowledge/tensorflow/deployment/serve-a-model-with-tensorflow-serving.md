---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow/deployment
status: verified
applies-to: ["TensorFlow Serving as the tensorflow/serving Docker image (the official guides name no release; pages last updated 2021-01-28 to 2023-06-09)", "TensorFlow 2.22.0 and Keras 3.16.0 for the export step (lab run of 2026-12-16)", "GPU lab of 2026-12-19: the tensorflow/serving:2.22.0 CPU image (TensorFlow ModelServer 2.22.0) on Docker Desktop for Windows, serving a SavedModel exported by TensorFlow 2.22.0 and Keras 3.16.0; REST only, gRPC not called"]
last-verified: 2026-12-19
last-updated: 2026-12-19
derived-from: [tensorflow/deployment/deployment-deep-dive.md]
tags: [tensorflow, keras, tensorflow-serving, docker, rest, grpc, savedmodel, model-export, signatures]
ranked-sources: true
---

# Serve a Keras 3 model with TensorFlow Serving

## Summary
**TL;DR:** Export the model with `model.export("models/<name>/1")` so the last folder is a version number, mount `models/<name>` into the `tensorflow/serving` Docker image at `/models/<name>` with `MODEL_NAME=<name>`, and post JSON to `http://localhost:8501/v1/models/<name>:predict` ✅[^kexport][^sm][^docker][^rest]. Port 8500 carries gRPC and port 8501 REST ✅[^docker]. In the lab run, a Keras 3.16.0 export carried both `serve` and `serving_default` signatures, so Serving's default signature exists without extra work ✅[^labkeras]. In the GPU lab of 2026-12-19, `tensorflow/serving:2.22.0` loaded such an export and answered the status and predict calls below as the REST guide describes ✅[^gpulab].
**Use this when:** you put a TensorFlow or Keras model behind an HTTP or gRPC endpoint, a Serving request returns `404` or an error object, or you roll a new model version out.
**Not this doc:** what a SavedModel and its signatures are → `tensorflow/deployment/checkpoints-and-savedmodel.md`; every endpoint, request field and Docker setting in tables → `tensorflow/deployment/saving-and-serving-reference.md`.

## Goal & prerequisites
**End state:** TensorFlow Serving runs in Docker with your model loaded, answers a status call with the state `AVAILABLE`, and answers a REST predict call with a `predictions` list.

**Terms used below:**
- **TensorFlow Serving**: a serving system for machine-learning models designed for production environments ✅[^arch]; its server binary is `tensorflow_model_server` ✅[^docker]. Analogy: a restaurant kitchen that cooks from recipe cards it is handed, without the chef who wrote them; the SavedModel is the recipe card.
- **Servable and version**: a servable is the object clients use to perform computation, typically a TensorFlow SavedModelBundle, and versions let more than one version of a servable be loaded at once ✅[^arch]. Example: version `1` of `my_model`, the folder `models/my_model/1/`.
- **REST and gRPC**: REST (Representational State Transfer) here means HTTP requests with JSON (JavaScript Object Notation) bodies; gRPC is a remote procedure call framework, and the REST API closely follows the gRPC `PredictionService` and `ModelService` methods ✅[^rest]. Example: `POST /v1/models/my_model:predict` mirrors `PredictionService.Predict`.

**Prerequisites:**
- Docker; the guide links Docker for macOS and Docker for Windows 10 Pro or later ✅[^docker].
- Python with TensorFlow and Keras 3 to export the model. The export steps were observed in the lab with TensorFlow 2.22.0 and Keras 3.16.0 ✅[^labkeras].
- `curl` for the REST calls.
- **Versions.** The saved Serving pages give no TensorFlow Serving release number; they pull the `tensorflow/serving` image and call it the latest TensorFlow Serving image ✅[^docker]. The pages were last updated on 2021-07-21 (Docker guide) ✅[^docker], 2021-01-30 (basic tutorial) ✅[^basic], 2021-01-28 (architecture) ✅[^arch] and 2023-06-09 (REST API) ✅[^rest]. The lab of 2026-12-16 did not run TensorFlow Serving; the GPU lab of 2026-12-19 ran the tag `tensorflow/serving:2.22.0`, whose `tensorflow_model_server --version` printed `TensorFlow ModelServer: 2.22.0` ✅[^gpulab]. Responses marked as lab output come from that run; the others are the output the official pages print. Pin a tag rather than `latest` so that the server version is known.
- TensorFlow models are code, and the SavedModel guide warns to be careful with untrusted code ✅[^sm]: serve only models you built or trust.

## Steps
1. **Export to a numbered version folder.**
   ```python
   model.export("models/my_model/1")
   ```
   `model.export()` writes a SavedModel, with `format="tf_saved_model"` as the default ✅[^kexport]. The last path component (`1/`) is a version number that lets TensorFlow Serving reason about the relative freshness of a model ✅[^sm]; export a newer version of the same model with a larger integer, and each version goes to its own sub-directory ✅[^basic].
2. **List the signatures.**
   ```bash
   saved_model_cli show --dir models/my_model/1 --tag_set serve
   ```
   `saved_model_cli` comes with a pre-built TensorFlow binary ✅[^sm]. In the lab run, a SavedModel from `model.export()` loaded with the signatures `['serve', 'serving_default']` ✅[^labkeras]; `serving_default` is the key of the default serving signature ✅[^basic].
3. **Read the input and output names.**
   ```bash
   saved_model_cli show --dir models/my_model/1 --tag_set serve --signature_def serving_default
   ```
   The command shows each input and output with its dtype and shape ✅[^sm]. In the lab run, the `serving_default` signature of an exported `Sequential` model had the input `keras_tensor` and the output `output_0` ✅[^lab]. In the GPU lab the command printed, for a `Dense(1)` model ✅[^gpulab]:
   ```
   The given SavedModel SignatureDef contains the following input(s):
     inputs['keras_tensor'] tensor_info:
         dtype: DT_FLOAT
         shape: (-1, 2)
         name: serving_default_keras_tensor:0
   The given SavedModel SignatureDef contains the following output(s):
     outputs['output_0'] tensor_info:
         dtype: DT_FLOAT
         shape: (-1, 1)
         name: StatefulPartitionedCall_1:0
   Method name is: tensorflow/serving/predict
   ```
4. **Pull the image.**
   ```bash
   docker pull tensorflow/serving:2.22.0
   ```
   This pulls a minimal image with TensorFlow Serving installed; `tensorflow/serving:latest-gpu` is the GPU (graphics processing unit) image ✅[^docker]. The pages pull the untagged image; this doc pins `2.22.0`, the tag the GPU lab ran ✅[^gpulab].
5. **Start the server with the model folder mounted.**
   ```bash
   docker run -p 8500:8500 -p 8501:8501 \
     --mount type=bind,source="$(pwd)/models/my_model",target=/models/my_model \
     -e MODEL_NAME=my_model -t tensorflow/serving:2.22.0
   ```
   The image runs `tensorflow_model_server --port=8500 --rest_api_port=8501 --model_name=${MODEL_NAME} --model_base_path=${MODEL_BASE_PATH}/${MODEL_NAME}`, with `MODEL_BASE_PATH` defaulting to `/models` ✅[^docker]. Mount the folder that holds the version folders: the basic tutorial mounts `/tmp/mnist`, whose only entry is `1` ✅[^basic]. `-p 8500:8500` publishes gRPC and `-p 8501:8501` REST; you can open both or only one ✅[^docker].
6. **Wait for the REST line in the log.** The server is ready when it prints a line like `Exporting HTTP/REST API at:localhost:8501 ...` ✅[^docker][^rest]. In the GPU lab the log first showed `Successfully loaded servable version {name: my_model version: 1}`, then `Running gRPC ModelServer at 0.0.0.0:8500 ...`, then that REST line ✅[^gpulab].
7. **Check the model's status.**
   ```bash
   curl http://localhost:8501/v1/models/my_model
   ```
   Without `/versions/<n>` or `/labels/<label>`, the status of all versions is returned ✅[^rest].
8. **Send a REST predict request.**
   ```bash
   curl -d '{"instances": [[1.0, 2.0]]}' \
     -X POST http://localhost:8501/v1/models/my_model:predict
   ```
   `instances` is the row format; use it when all named inputs share the same 0-th dimension, otherwise send the columnar `inputs` format ✅[^rest]. Without a version in the URL the latest version is used, and without `"signature_name"` in the body the default serving signature is used ✅[^rest]. To pin a version, post to `/v1/models/my_model/versions/1:predict` ✅[^rest]. In the GPU lab, for a `Dense(1)` model computing `2·x0 + 3·x1 + 1`, this call returned `{"predictions": [[9.0]]}`, the pinned-version call returned the same, and the columnar body `{"inputs": {"keras_tensor": [[1.0, 2.0], [0.0, 0.0]]}}` returned `{"outputs": [[9.0], [1.0]]}` ✅[^gpulab].
9. **Call over gRPC (port 8500).** The saved pages show gRPC only through the basic tutorial's client, run from a clone of the `tensorflow/serving` repository against its MNIST model:
   ```bash
   tools/run_in_docker.sh python tensorflow_serving/example/mnist_client.py \
     --num_tests=1000 --server=127.0.0.1:8500
   ```
   The tutorial page shows the output `Inference error rate: 11.13%` (the lab did not run it) ✅[^basic]. The saved pages give no general gRPC client code for your own model; the REST calls closely follow the gRPC methods `PredictionService.Predict`, `Classify`, `Regress` and `GetModelMetadata`, and `ModelService.GetModelStatus` ✅[^rest].
10. **(Optional) Bake the model into an image.** Run a base container, copy the SavedModel in, and commit with the model name ✅[^docker]:
    ```bash
    docker run -d --name serving_base tensorflow/serving:2.22.0
    docker cp models/my_model serving_base:/models/my_model
    docker commit --change "ENV MODEL_NAME my_model" serving_base my_model_serving
    docker kill serving_base
    ```

## Verify
1. **Serving itself works** (the guide's toy model, which computes `0.5 * x + 2`):
   ```bash
   git clone https://github.com/tensorflow/serving
   TESTDATA="$(pwd)/serving/tensorflow_serving/servables/tensorflow/testdata"
   docker run -t --rm -p 8501:8501 \
     -v "$TESTDATA/saved_model_half_plus_two_cpu:/models/half_plus_two" \
     -e MODEL_NAME=half_plus_two tensorflow/serving:2.22.0 &
   curl -d '{"instances": [1.0, 2.0, 5.0]}' \
     -X POST http://localhost:8501/v1/models/half_plus_two:predict
   ```
   Expected: `{ "predictions": [2.5, 3.0, 4.5] }` ✅[^docker].
2. **The export has the default signature** (lab check):
   ```python
   import tensorflow as tf
   print(sorted(tf.saved_model.load("models/my_model/1").signatures.keys()))
   ```
   Expected, as in the lab run with Keras 3.16.0: `['serve', 'serving_default']` ✅[^labkeras].
3. **The version is loaded.** `curl http://localhost:8501/v1/models/my_model` returns a `model_version_status` list; in the REST guide's example the entry reads `"version": "123"`, `"state": "AVAILABLE"` with `"error_code": "OK"` ✅[^rest]. For the export above, expect `"version": "1"`; the GPU lab got `"version": "1"`, `"state": "AVAILABLE"`, `"error_code": "OK"` ✅[^gpulab].
4. **Predict answers.** The response to step 8 is a JSON object with a `predictions` key; when the model has only one named output tensor, the name is omitted and `predictions` maps to a list of values ✅[^rest].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `HTTP/1.1 404 Not Found` with `{ "error": "Servable not found for request: Latest(half)" }` | The URL names a model the server did not load (`half` instead of `saved_model_half_plus_three`) ✅[^rest]; the GPU lab got the same status and message by posting to `/v1/models/half:predict` while serving `my_model` ✅[^gpulab] | Use the `MODEL_NAME` the container was started with |
| `ValueError: Invalid filepath extension for saving` when saving the model folder with `model.save("mymodel")` | Keras 3 no longer writes a SavedModel through `model.save()` ✅[^kmig]; the lab run raised the same error ✅[^labkeras] | Use `model.export(filepath)`, as the error text says ✅[^kmig] |
| A `.keras` file was mounted and no model loads | Serving with Docker needs a SavedModel ✅[^docker]; the saved Serving pages do not describe the server's behaviour with a `.keras` file | Export with `model.export("models/<name>/1")` and mount `models/<name>` |
| A request without `signature_name` calls the wrong function, or fails | The default serving signature is used when none is named ✅[^rest] | Check the keys with step 2 and send `"signature_name"` in the body |
| A `regress` call fails on the default signature | Regress is available on a non-default signature name and must be named explicitly, for example `"signature_name": "tensorflow/serving/regress"` ✅[^rest] | Name the signature |
| An HTTP error status for a body that has both `instances` and `inputs`; in the GPU lab, `HTTP/1.1 400 Bad Request` with `... Not formatted correctly expecting only one of 'inputs' or 'instances' keys to exist` ✅[^gpulab] | A request can have either of them but not both, and an incorrect request body returns an HTTP error status ✅[^rest] | Send one format; use `inputs` (columnar) when named inputs differ in their 0-th dimension ✅[^rest] |
| A large integer sent to a float input comes back changed, for example `1435774380` read as `1435774336` | JSON has one number type, and the value is converted to 32-bit float ✅[^rest] | Use a model dtype with enough precision, or check on the client ✅[^rest] |
| The client's JSON parser rejects a response with `NaN` or `Infinity` | The REST API allows these tokens, which strict JSON parsers reject ✅[^rest] | Use a parser that accepts them, such as Python's `json` module ✅[^rest] |
| Image bytes or other binary input is garbled | Binary values must be Base64-encoded in an object `{ "b64": "<base64>" }` ✅[^rest] | Encode them that way; outputs whose names end in `_bytes` come back encoded the same way ✅[^rest] |
| `Cannot assign a device for operation 'a': Operation was explicitly assigned to /device:GPU:0` | A model with GPU-bound ops runs on a machine without a GPU, or without a working GPU build of the model server ✅[^docker]. Exporting on a GPU machine is not enough to cause it: the GPU lab exported a `Dense` model on its GPU lab machine, and the CPU image served it without that error ✅[^gpulab] | Run `tensorflow/serving:latest-gpu` with `--gpus all` on a host with up-to-date NVIDIA drivers and `nvidia-docker` ✅[^docker] |
| `serving_default` missing; a loader reports "Available endpoints for this SavedModel: []" | One 2024 report: a subclassed Keras 3 model with two inputs saved with `tf.saved_model.save` got empty signatures ✅[^issue] | Export with `model.export()`, or pass `signatures=` explicitly; the reporter's explicit signature produced `serving_default` ✅[^issue] |

**Open conflict on the `regress` response key.** ⚖️ open conflict: the REST guide's response-format section shows `"result": [ <value1>, <value2>, <value3>, ...]` ✅[^rest] (Rank 1), while its curl example on the same page returns `"results": [3.5, 4.0]` ✅[^rest] (Rank 1). Parse both keys until a newer official source settles it.

## Rollback
1. **Pin clients to the old version.** Clients may request either the latest version or a specific version id ✅[^arch]; post to `/v1/models/my_model/versions/<old>:predict` while that version is still loaded ✅[^rest].
2. **Know what the server does with versions.** The Manager unloads any previously loaded version that no longer appears in the list of aspired versions, and a version policy decides whether a new version loads before or after the old one unloads ✅[^arch]. The saved pages show no version-policy configuration, so test a rollback on a staging server before relying on it.
3. **Stop a container** that runs detached with `docker kill <name>` ✅[^docker].

## Takeaways
- Export Keras 3 models with `model.export("models/<name>/<int>")` and mount `models/<name>`, never the version folder or a `.keras` file. [rule-candidate]
- Check the signatures with `saved_model_cli show --tag_set serve` before starting the server. [rule-candidate]
- Smoke-test the Docker setup with the guide's `half_plus_two` model before debugging your own model.
- Send `instances` when all inputs share the batch dimension and `inputs` otherwise; never both.
- Give every new model version a larger integer folder; pin the version in the URL to roll back clients.
- Pin the Serving image tag, such as `tensorflow/serving:2.22.0`, so the server version is known.

## Verification status
- Verified: 74 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/tensorflow/lab-2026-12-16/out-keras.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_keras.py`; p13 the `model.save("model_dir")` error, what `model.export()` writes, its signatures `serve` and `serving_default`. TensorFlow Serving was not run. [^labkeras]
- `research/tensorflow/lab-2026-12-16/out-deploy.txt` — same lab run, `probe_deploy.py`: p42 the input and output names of the exported `serving_default` signature. [^lab]
- `research/tensorflow/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19: `export_model.py` (g66, TensorFlow 2.22.0 and Keras 3.16.0 in WSL2) exported a `Dense(1)` model; `saved_model_cli show`; the `tensorflow/serving:2.22.0` CPU image (TensorFlow ModelServer 2.22.0) on Docker Desktop for Windows with the model folder bind-mounted; `serving_calls.sh`: status, `instances` and `inputs` predict, a pinned version, the 404 for an unknown model, the 400 for both keys, metadata; the server log. One run; gRPC, `classify` and `regress` were not called. [^gpulab]
- `tensorflow/deployment/deployment-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Using the SavedModel format](https://www.tensorflow.org/guide/saved_model?hl=en) — TensorFlow, 2026. Rank 1. Backs: the version folder, `saved_model_cli`, the untrusted-code caution. [^sm]
- [Model export for inference](https://keras.io/api/models/model_saving_apis/export/) — Keras, living. Rank 1. Backs: `model.export()` and its default format. [^kexport]
- [Migrating Keras 2 code to multi-backend Keras 3](https://keras.io/guides/migrating_to_keras_3/) — Keras, 2023. Rank 1. Backs: the `model.save()` error and its fix. [^kmig]
- [TensorFlow Serving architecture](https://www.tensorflow.org/tfx/serving/architecture?hl=en) — TensorFlow, 2021. Rank 1. Backs: servables, versions, the Manager, version policies. [^arch]
- [Serving a TensorFlow Model](https://www.tensorflow.org/tfx/serving/serving_basic?hl=en) — TensorFlow, 2021. Rank 1. Backs: larger integer versions, `serving_default`, the mounted folder, the gRPC `mnist_client`. [^basic]
- [RESTful API](https://www.tensorflow.org/tfx/serving/api_rest?hl=en) — TensorFlow, 2023. Rank 1. Backs: endpoints, request and response formats, errors, the example outputs, the open conflict. [^rest]
- [TensorFlow Serving with Docker](https://www.tensorflow.org/tfx/serving/docker?hl=en) — TensorFlow, 2021. Rank 1. Backs: image, ports, environment variables, the `half_plus_two` run, custom images, the GPU error. [^docker]
- [Issue #69307: empty signatures from tf.saved_model.save for a multi-input Keras model](https://github.com/tensorflow/tensorflow/issues/69307) — GitHub issue, 2024. Rank 6. Backs: Troubleshooting, one user report. [^issue]

## Related
- `tensorflow/deployment/checkpoints-and-savedmodel.md` — what the exported folder holds and how signatures are named.
- `tensorflow/deployment/saving-and-serving-reference.md` — Serving endpoints, request formats and Docker settings in tables.
- `tensorflow/deployment/convert-to-litert-and-tensorflow-js.md` — the same SavedModel on phones and in browsers.
- `machine-learning/ml-systems/data-drift-and-monitoring.md` — watching a served model after deployment.
