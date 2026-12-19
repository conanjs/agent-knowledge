---
schema: topic-index/v1
kind: subtopic
topic: tensorflow/deployment
last-updated: 2026-12-19
---

# TensorFlow deployment: saving, serving, converting and logging

How a trained TensorFlow 2.22 or Keras 3 model leaves the training program: checkpoints versus SavedModel versus `.keras` files and `model.export()`, signatures and what loading gives back; serving a SavedModel with TensorFlow Serving in Docker over REST and gRPC; converting it to a LiteRT `.tflite` file or a TensorFlow.js model; and logging a run for TensorBoard. Claims come from the official TensorFlow, Keras, LiteRT and TensorFlow.js pages, with a CPU lab run of 2026-12-16 (TensorFlow 2.22.0, Keras 3.16.0, ai-edge-litert 2.4.1) where noted, and a lab run of 2026-12-19 that served an exported model with the `tensorflow/serving:2.22.0` image over REST and converted it with `tensorflowjs` 4.22.0; gRPC calls and TensorFlow.js in a browser were not run. Not covered: TFX (TensorFlow Extended) pipelines, hosted serving products, on-device delegates and quantization theory (see `machine-learning/ml-systems/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [checkpoints-and-savedmodel.md](checkpoints-and-savedmodel.md) | concept | What a checkpoint, a SavedModel, a `.keras` file and `model.export()` hold; signatures; what loading returns; restore checks; a lab run end to end | verified |
| [serve-a-model-with-tensorflow-serving.md](serve-a-model-with-tensorflow-serving.md) | how-to | Export a Keras 3 model to a version folder, run the `tensorflow/serving` image, call REST and gRPC, verify, troubleshoot, roll back | verified |
| [convert-to-litert-and-tensorflow-js.md](convert-to-litert-and-tensorflow-js.md) | how-to | Convert to `.tflite` and run it with `ai_edge_litert`, convert with `tensorflowjs_converter`, unsupported and select ops, the `tf.lite` deprecation, three open conflicts | verified |
| [tensorboard-logging.md](tensorboard-logging.md) | how-to | Log scalars with the Keras callback or `tf.summary` writers, view them, and fix the missing-package and "No step set" errors | verified |
| [saving-and-serving-reference.md](saving-and-serving-reference.md) | reference | Tables of artifacts, APIs, SavedModel entries, signature names, Serving ports, endpoints and bodies, converter options and package names; six misconceptions refuted | verified |
| [deployment-deep-dive.md](deployment-deep-dive.md) | deep-dive | The full investigation: checkpoints, SavedModel and signatures, Keras 3 export, Serving, LiteRT, TensorFlow.js and TensorBoard, worked runs from the official pages, misconceptions and conflicts; synthesized into the five docs above | verified |

## References
- [Training checkpoints](https://www.tensorflow.org/guide/checkpoint?hl=en) — TensorFlow, 2026. Backs: subtopic scope (checkpoints versus SavedModel).
- [TensorFlow Serving with Docker](https://www.tensorflow.org/tfx/serving/docker?hl=en) — TensorFlow, 2021. Backs: subtopic scope (serving).
- [Migrate from TensorFlow Lite to LiteRT](https://ai.google.dev/edge/litert/migration?hl=en) — Google AI Edge, 2026. Backs: subtopic scope (LiteRT).

## Related
- `tensorflow/core/` — `tf.function` tracing, which decides what a SavedModel contains.
- `tensorflow/keras/` — Keras models, training and saving options.
- `tensorflow/install-and-versions/` — package versions and platform support.
- `machine-learning/ml-systems/model-compression-and-quantization.md` — quantization behind the LiteRT Quantizer.
