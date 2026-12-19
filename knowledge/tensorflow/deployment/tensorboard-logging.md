---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow/deployment
status: verified
applies-to: ["TensorFlow 2.22.0, Keras 3.16.0, tensorboard 2.22.0 (lab run of 2026-12-16)", "Get started with TensorBoard guide, last updated 2024-11-12"]
last-verified: 2026-12-16
last-updated: 2026-12-16
derived-from: [tensorflow/deployment/deployment-deep-dive.md]
tags: [tensorflow, keras, tensorboard, tf-summary, summary-writer, callbacks, logging, metrics]
ranked-sources: true
---

# Log a training run to TensorBoard

## Summary
**TL;DR:** With `Model.fit()`, add the `tf.keras.callbacks.TensorBoard(log_dir=...)` callback; in a custom loop, create `tf.summary.create_file_writer(log_dir)` and call `tf.summary.scalar(name, value, step=...)` inside `writer.as_default()`; then run `tensorboard --logdir <dir>` ✅[^tb]. Install `tensorboard` yourself: in the lab run, `pip install tensorflow==2.22.0` did not install it, and `tf.summary.scalar` raised `TBNotInstalledError` until it was added ✅[^labtb].
**Use this when:** you want loss and metric curves for a training run, `tf.summary` raises an error or writes nothing, or the histogram dashboard stays empty.
**Not this doc:** reading the curves to debug training → `machine-learning/deep-learning/training-loop-and-debugging.md`; Keras callbacks in general → `tensorflow/keras/`.

## Goal & prerequisites
**End state:** a log folder holds event files for the run, and TensorBoard shows the loss and metrics per epoch in its Scalars dashboard.

**Terms used below:**
- **TensorBoard**: a tool that provides measurements and visualizations during the machine-learning workflow, such as tracking loss and accuracy, showing the model graph and projecting embeddings ✅[^tb]. Analogy: the dashboard that replays a flight recorder's log as gauges and charts.
- **Summary writer and event file**: `tf.summary.create_file_writer(log_dir)` creates a writer, and `tf.summary.scalar()` called within its `as_default()` scope writes values to disk ✅[^tb]; the file it writes is the flight recorder's log. Example: in the lab run, the writer created a file whose name begins `events.out.tfevents.` ✅[^lab].
- **Step**: the position of each logged point in the series, such as the epoch number in `step=epoch` ✅[^tb].

**Prerequisites:**
- TensorFlow 2.22.0 with Keras 3.16.0, plus `tensorboard==2.22.0` installed on its own: the `tensorflow` 2.22.0 package lists its requirements as `absl-py, astunparse, flatbuffers, gast, google_pasta, grpcio, h5py, keras, libclang, ml_dtypes, numpy, opt_einsum, packaging, protobuf, requests, six, termcolor, typing_extensions, wrapt`, without `tensorboard` ✅[^labtb][^labsetup].
- A model and data to train; the guide uses MNIST (a dataset of handwritten digits) with a small Keras `Sequential` model ✅[^tb].

## Steps
1. **Install TensorBoard.**
   ```bash
   pip install tensorboard==2.22.0
   ```
   The lab added this line after the `TBNotInstalledError` ✅[^labsetup].
2. **With `Model.fit()`, add the callback.** Put each run in a timestamped subfolder so runs are easy to tell apart, and set `histogram_freq=1` to compute histograms every epoch, which is off by default ✅[^tb]. The guide names the class `tf.keras.callbacks.TensorBoard` ✅[^tb]; the lab called it as `keras.callbacks.TensorBoard` ✅[^lab]:
   ```python
   import datetime, keras
   log_dir = "logs/fit/" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
   tensorboard_callback = keras.callbacks.TensorBoard(log_dir=log_dir, histogram_freq=1)
   model.fit(x_train, y_train, epochs=5,
             validation_data=(x_test, y_test),
             callbacks=[tensorboard_callback])
   ```
3. **In a custom training loop, write with a summary writer.** Create one writer per log folder and log inside its scope with an explicit step ✅[^tb]:
   ```python
   import tensorflow as tf
   train_summary_writer = tf.summary.create_file_writer("logs/gradient_tape/" + current_time + "/train")
   for epoch in range(EPOCHS):
       for (x_batch, y_batch) in train_dataset:
           train_step(model, optimizer, x_batch, y_batch)
       with train_summary_writer.as_default():
           tf.summary.scalar("loss", train_loss.result(), step=epoch)
           tf.summary.scalar("accuracy", train_accuracy.result(), step=epoch)
   ```
   The guide writes test metrics the same way with a second writer on `.../test` ✅[^tb].
4. **Start TensorBoard.** On the command line run `tensorboard --logdir logs/fit` (or `logs/gradient_tape` for step 3); in a notebook, load the extension with `%load_ext tensorboard` and run the same command with a leading `%` ✅[^tb].
5. **Read the dashboards.** Scalars (loss and metrics per epoch) appear in the Time Series or Scalars dashboards, the Keras graph of layers in the Graphs dashboard, and histograms in the Time Series or Histograms dashboards; other dashboards turn on when you log other data types and are listed under the "inactive" drop-down ✅[^tb].

## Verify
1. **The writer creates an event file** (the lab's check):
   ```python
   import glob, os, tensorflow as tf
   writer = tf.summary.create_file_writer("logs/run1")
   with writer.as_default():
       for s in range(3):
           tf.summary.scalar("loss", 1.0 / (s + 1), step=s)
   writer.flush()
   print([os.path.basename(f)[:20] for f in glob.glob("logs/run1/*")])
   ```
   Expected: one name beginning `events.out.tfevents.`; the lab printed `['events.out.tfevents.…']`, the probe having cut the name after 20 characters ✅[^lab].
2. **The Keras callback writes one subfolder per phase.** After `model.fit(..., validation_data=...)` with the callback, `sorted(os.listdir(log_dir))` printed `['train', 'validation']` in the lab run ✅[^lab].
3. **TensorBoard shows the run.** Run `tensorboard --logdir <folder>` and check that the `loss` series appears in the Time Series or Scalars dashboard ✅[^tb]. The lab did not open the TensorBoard user interface.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| ``TBNotInstalledError: TensorBoard is not installed, missing implementation for tf.summary.scalar. Please install TensorBoard via `pip install tensorboard`.`` | The `tensorboard` package is missing; `pip install tensorflow==2.22.0` did not install it in the lab run ✅[^labtb] | `pip install tensorboard==2.22.0` ✅[^labsetup] |
| ``ValueError: No step set. Please specify one either through the `step` argument or through tf.summary.experimental.set_step()`` | `tf.summary.scalar` was called inside a writer's scope without `step`, as in the lab run ✅[^lab] | Pass `step=` on every call, as the guide does ✅[^tb] |
| No error, but nothing appears in TensorBoard | In the lab run, `tf.summary.scalar` called outside any writer's `as_default()` scope raised nothing and returned `tf.Tensor(False, shape=(), dtype=bool)` ✅[^lab] | Call it inside `with writer.as_default():` ✅[^tb] |
| The Histograms dashboard is empty for a Keras run | Histogram computation is off by default ✅[^tb] | Set `histogram_freq=1` on the callback ✅[^tb] |
| `WARNING:tensorflow:From …keras\src\callbacks\tensorboard.py:754: The name tf.SummaryMetadata is deprecated. Please use tf.compat.v1.SummaryMetadata instead.` on standard error | Printed by Keras's own callback code in the lab run ✅[^laberr] | Nothing to fix: the same run still wrote `train` and `validation` logs ✅[^lab] |
| Curves from different runs mix in one chart | Several runs log into the same folder | Give each run a timestamped subfolder; the guide also clears old logs with `rm -rf ./logs/` before a fresh start ✅[^tb] |

## Takeaways
- Pin `tensorboard` next to `tensorflow` in the project's requirements; TensorFlow 2.22.0 does not pull it in. [rule-candidate]
- Always pass `step=` to `tf.summary` calls, and call them inside `writer.as_default()`. [rule-candidate]
- Log each run to its own timestamped folder.
- Turn on `histogram_freq=1` only when you will read the weight histograms; it is off by default.

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-deploy.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, tensorboard 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_deploy.py`; p44 the event file, `tf.summary.scalar` without a step outside and inside a writer, the Keras callback's subfolders. [^lab]
- `research/tensorflow/lab-2026-12-16/out-deploy-without-tensorboard.txt` — the same probe p44 run before `tensorboard` was installed: the `TBNotInstalledError` text and the `tensorflow` 2.22.0 package's requirements list. [^labtb]
- `research/tensorflow/lab-2026-12-16/err-deploy.txt` — standard error of the lab run: the `tf.SummaryMetadata` deprecation warning from Keras's callback. [^laberr]
- `research/tensorflow/lab-2026-12-16/README.md` — the lab's setup: `tensorboard==2.22.0` added after `pip install tensorflow==2.22.0` left it out. [^labsetup]
- `tensorflow/deployment/deployment-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Get started with TensorBoard](https://www.tensorflow.org/tensorboard/get_started?hl=en) — TensorFlow, 2024. Rank 1. Backs: what TensorBoard is, the Keras callback and `histogram_freq`, summary writers and `tf.summary.scalar`, starting TensorBoard, the dashboards. [^tb]

## Related
- `tensorflow/deployment/checkpoints-and-savedmodel.md` — saving the model the logged run produced.
- `tensorflow/keras/` — Keras callbacks and their order.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — what the loss curves tell you.
- `performance/` — profiling in general.
