---
schema: knowledge-doc/v1
type: how-to
topic: tensorflow/data
status: verified
applies-to: ["TensorFlow 2.22.0 (tf.data API reference and performance guide shown under the v2.22.0 selector, read 2026-12-16)", "TensorFlow Profiler guides last updated 2022-11-16 and 2024-07-25", "TensorFlow Datasets performance tips last updated 2023-12-13", "Lab: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, tf-data, profiler, input-bound, bottleneck, num-parallel-calls, interleave, cache, prefetch, vectorize]
derived-from: [tensorflow/data/data-deep-dive.md]
ranked-sources: true
---

# Measure and tune a `tf.data` input pipeline

## Summary
**TL;DR:** First find out whether the training job waits for data: in the Profiler's trace viewer, `IteratorGetNext::DoCompute` calls that return in 50 µs or less mean the input pipeline is not the bottleneck ✅[^analysis]. If it is, walk the pipeline from its last step towards the source to find the slow stage, then apply the fix for that stage: parallel `interleave` for slow reading, parallel `map`, `cache` after expensive fixed work, a vectorized `map` after `batch`, and `prefetch` at the end ✅[^analysis][^perf].
**Use this when:** an accelerator sits idle between steps, a training step is slower than the model alone should be, or you review a pipeline for speed.
**Not this doc:** what each argument means and defaults to → `tensorflow/data/dataset-transformations.md`; how the order of steps changes the data → `tensorflow/data/input-pipeline-order.md`; profiling in general → `performance/measurement/profiling-and-flame-graphs.md`.

## Goal & prerequisites
**End state:** you know whether the job is *input-bound* (it spends a significant portion of its time in the input pipeline ✅[^profiler]; analogy: a fast cook waiting for a slow vegetable delivery), which `tf.data` stage is the slowest, and you have applied and re-measured one fix.

**Needed:**
- TensorFlow 2.22 and TensorBoard with the Profiler plugin: `pip install -U tensorboard_plugin_profile`; the Profiler requires TensorFlow and TensorBoard 2.2 or later ✅[^profiler].
- A training script you can run for a few steps.
- Terms: a *trace* is a timeline of the operations the program ran, and the trace viewer shows it ✅[^analysis]; an *event* such as `Iterator::Map` is one execution of one pipeline step, named `Iterator::<Dataset>` ✅[^analysis]. CPU = central processing unit; µs = microsecond (one millionth of a second).

## Steps
1. **Time the data loader alone.** Iterate the dataset without the training and backpropagation steps, so the effect of each change is measured on its own ✅[^profiler]:
   ```python
   import time
   t = time.perf_counter()
   for _ in ds.take(200):   # 200 elements, no model call
       pass
   print("seconds:", round(time.perf_counter() - t, 2))
   ```
   As a second check, the Profiler guide suggests running the model with synthetic data to see whether the input pipeline is a bottleneck ✅[^profiler].
2. **Capture a profile of a few steps.** Either `tf.profiler.experimental.start('logdir')` before training and `tf.profiler.experimental.stop()` after, or the Keras callback `tf.keras.callbacks.TensorBoard(log_dir=log_dir, profile_batch='10, 15')` ✅[^profiler]. The guide recommends profiling no more than 10 steps at a time and avoiding the first few batches ✅[^profiler]. In a custom training loop, wrap each step in `tf.profiler.experimental.Trace('train', step_num=step, _r=1)` and call `next(dataset)` *inside* that context ✅[^profiler].
3. **Read the input pipeline analyzer.** In TensorBoard, select Profile, then `input_pipeline_analyzer` from the Tools dropdown ✅[^profiler]. Its Summary reports the percentage of device time spent waiting for input from the host ✅[^profiler].
4. **Check `IteratorGetNext::DoCompute` in the trace viewer.** If these calls return in 50 µs or less, the data is available when requested and the input pipeline is not the bottleneck; stop here and profile the model instead ✅[^analysis].
5. **Check that the pipeline ends with `prefetch`.** An `Iterator::Prefetch` slice should sit on the same thread as `IteratorGetNext::DoCompute`; if there is none, add `ds = ds.prefetch(tf.data.AUTOTUNE)` as the last step ✅[^analysis].
6. **Check CPU utilization** with tools such as `sar` or `htop`. Low utilization: apply the performance guide's practices (step 8). Near the limit: make the pipeline do less work or offload computation ✅[^analysis]; two ways the analysis guide names are a `cache` after computation-intensive work if the data fits into memory, and setting `options.experimental_threading.max_intra_op_parallelism = 1`, which has the potential to increase efficiency by more than 10% ✅[^analysis].
7. **Find the slowest stage.** Walk from the outermost transformation towards the source; a slow transformation has long events but short input events ✅[^analysis]. The outermost event of most host pipelines is `Iterator::Model`, which the runtime inserts for autotuning ✅[^analysis]. The Profiler's experimental `tf.data` bottleneck analysis does the same automatically: it finds the most input-bound host and its slowest pipeline run, rebuilds the pipeline graph and names the slowest transformation on the critical path ✅[^profiler].
8. **Apply the fix for that stage:**

   | Slow stage | Fix |
   |---|---|
   | The source (reading files) | Shard the data across files and use `interleave` with `num_parallel_calls=tf.data.AUTOTUNE`; add `deterministic=False` if determinism is not important ✅[^analysis]. Rule of thumb: at least 10 times as many files as hosts reading them, each at least 10 MB and ideally 100 MB ✅[^tfrecord] |
   | A `map` | Set `num_parallel_calls=tf.data.AUTOTUNE` ✅[^perf] |
   | An expensive, deterministic `map` that runs every epoch | Put `cache()` after it, as long as the result fits in memory or local storage ✅[^perf] |
   | A cheap `map` called per element | Vectorize the function and apply `batch` before `map` ✅[^perf] |
   | `Filter`, `Unbatch` or `Batch` (inherently sequential) | Introduce "outer parallelism": run copies of the pipeline over shards and combine them with a parallel `interleave` ✅[^analysis] |

9. **Re-measure** with step 1 and step 4, one change at a time.

## Verify
- **Parallel `map` pays off and keeps order.** Run this check (from the lab's `probe_data.py`):
  ```python
  import time, tensorflow as tf
  def slow(x):
      time.sleep(0.02); return x
  py = lambda x: tf.py_function(slow, [x], tf.int64)
  def timed(ds):
      t = time.perf_counter(); out = [int(v) for v in ds.as_numpy_iterator()]
      return out, round(time.perf_counter() - t, 2)
  print(timed(tf.data.Dataset.range(50).map(py))[1])
  out, s = timed(tf.data.Dataset.range(50).map(py, num_parallel_calls=tf.data.AUTOTUNE))
  print(s, out == list(range(50)))
  out, s = timed(tf.data.Dataset.range(50).map(py, num_parallel_calls=8, deterministic=False))
  print(s, out == list(range(50)), sorted(out) == list(range(50)))
  ```
  Expected pattern, as printed in the lab run (TensorFlow 2.22.0, CPU only): sequential `2.58` s; `AUTOTUNE` `0.34` s with `order kept: True`; `num_parallel_calls=8, deterministic=False` `0.42` s with `order kept: False | same elements: True` ✅[^lab]. Your seconds will differ; in the lab the two parallel runs were 6 to 7.6 times faster (2.58 ÷ 0.42 and 2.58 ÷ 0.34), and only `deterministic=False` allows a changed order ✅[^ds]. The mapped function only calls `time.sleep`; why sleeping threads overlap despite the GIL (Global Interpreter Lock) is in `python/concurrency/threads-processes-and-the-gil.md`.
- **The fix moved the bottleneck.** After the change, step 4 shows `IteratorGetNext::DoCompute` at 50 µs or less, or step 7 names a different stage ✅[^analysis].
- **Reference points.** The performance guide's own notebook run, on simulated latencies, measured: adding `prefetch(tf.data.AUTOTUNE)` 0.323 s → 0.307 s; the guide's sequential baseline `map` → parallel `map` 0.517 s → 0.395 s; per-element `map` then `batch(256)` → `batch(256)` then `map`, 0.203 s → 0.060 s ✅[^perf]. Compare your own before and after, not these numbers.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Memory grows until the process runs out after adding `cache()` | `cache()` with no filename keeps every element in memory ✅[^ds]; large datasets are sharded and typically do not fit in memory, so they should not be cached ✅[^tfds]. ⚖️ open conflict on whether this is a leak: the reporter of issue #27128 says memory grows until it runs out and a later user reports about 1 GB of data filling 22 GB ✅[^gh27128] (Rank 6); a TensorFlow contributor replies that it means the data does not fit, which is intended behaviour and not a leak ✅[^gh27128] (Rank 6) | Cache to a file with `cache(filename)`, or move the step that grows the data after `cache`: `map(time_consuming).cache().map(memory_consuming)` ✅[^perf] |
| RAM (random-access memory) is tight in general, or many datasets load in parallel | The TensorFlow Datasets (TFDS) guide names autotuning, auto-sharding and prefetch injection as "magic stuff that eats up RAM" ✅[^tfds] | That guide turns them off: `options.autotune.enabled = False`, `options.experimental_distribute.auto_shard_policy = tf.data.experimental.AutoShardPolicy.OFF`, `options.experimental_optimization.inject_prefetch = False` ✅[^tfds]; or lower `autotune.ram_budget`, or set `autotune.initial_parallelism = 1` for memory-sensitive datasets ✅[^autotune] |
| A changed preprocessing step has no effect | A cache file persists across runs, and changes before `.cache()` have no effect until the file is removed or the filename changes ✅[^ds] | Delete the cache file or give it a new name after every change upstream of it |
| Later epochs are not faster after `cache()` | To guarantee the cache is finalized, the input must be iterated to `StopIteration`; otherwise later iterations may not use it ✅[^ds] | Let the first epoch run to the end, without `take` on the cached dataset |
| Results no longer reproducible after tuning | `deterministic=False` lets parallel steps yield elements out of order ✅[^ds]; in the lab it printed `order kept: False` ✅[^lab]. TFDS disables `options.deterministic` when `shuffle_files=True`, which may give a slight performance boost ✅[^tfds] | Leave `deterministic` unset or True where order matters; in TFDS, it is possible to opt out by setting `read_config.shuffle_seed` or overwriting `read_config.options.deterministic` ✅[^tfds] |
| Values differ between runs even with `deterministic=True` | A stateful `map_func` with `num_parallel_calls > 1` accesses its state in an undefined order ✅[^ds] | Make the parallel function stateless |
| Parallel `map` is no faster | `tf.py_function` and `tf.numpy_function` in general preclude parallel execution because of the Python GIL (Global Interpreter Lock) ✅[^ds]; `from_generator` is slower than pure TensorFlow ops ✅[^profiler] | Express the work in TensorFlow ops; limit `from_generator` to logic `tf.data` cannot express ✅[^ds] |
| Two benchmarks of the same change disagree | ⚖️ open conflict: the performance guide's benchmark loop simulates a training step per sample ✅[^perf] (Rank 1), while the Profiler guide says to benchmark only the data loader while optimizing the pipeline ✅[^profiler] (Rank 1) | State which one you ran; use the data-loader-only timing for pipeline changes and a full step for the end result |
| Unsure whether to convert data to TFRecord | ⚖️ open conflict: the data guide calls TFRecord the "recommended" format ✅[^guide] (Rank 1); the TFRecord tutorial says there is no need to convert unless you use `tf.data` and reading data is still the bottleneck to training ✅[^tfrecord] (Rank 1) | Convert only after step 7 names the source as the bottleneck |

## Rollback
Each fix is one argument or one call: remove the `num_parallel_calls`, `cache()`, `deterministic=False` or `Options` change you added and re-run step 1 to confirm the timing returns to the earlier value. Delete any cache file the change created.

## Takeaways
- Measure before tuning: check `IteratorGetNext::DoCompute` and the input pipeline analyzer before touching the pipeline. [rule-candidate]
- End every training pipeline with `prefetch(tf.data.AUTOTUNE)`. [rule-candidate]
- Change one stage at a time and time the data loader alone after each change.
- Treat `deterministic=False` and `cache()` as trade-offs to justify, not defaults.

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-data.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_data.py`; p26 timing of a 50-element `map` over a 20 ms `tf.py_function`, sequential, with `AUTOTUNE`, and with `num_parallel_calls=8, deterministic=False`, with its order checks. [^lab]
- `tensorflow/data/data-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [tf.data.Dataset](https://www.tensorflow.org/api_docs/python/tf/data/Dataset?hl=en) — TensorFlow API reference, v2.22.0, 2026 (last updated 2026-12-02). Rank 1. Backs: in-memory cache, stale cache file, cache finalization, determinism, stateful functions, the GIL limit, `from_generator` scope. [^ds]
- [tf.data.experimental.AutotuneOptions](https://www.tensorflow.org/api_docs/python/tf/data/experimental/AutotuneOptions?hl=en) — TensorFlow API reference, v2.22.0, 2026 (last updated 2026-12-02). Rank 1. Backs: `ram_budget`, `initial_parallelism`. [^autotune]
- [tf.data: Build TensorFlow input pipelines](https://www.tensorflow.org/guide/data?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-11). Rank 1. Backs: TFRecord called recommended. [^guide]
- [Better performance with the tf.data API](https://www.tensorflow.org/guide/data_performance?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-05). Rank 1. Backs: parallel `map`, `cache` placement, vectorizing, split `map`, the benchmark loop and its timings. [^perf]
- [Analyze tf.data performance with the TF Profiler](https://www.tensorflow.org/guide/data_performance_analysis?hl=en) — TensorFlow guide, 2022 (last updated 2022-11-16). Rank 1. Backs: Steps 4–8, fixes by stage, `Iterator::Model`, Verify. [^analysis]
- [Optimize TensorFlow performance using the Profiler](https://www.tensorflow.org/guide/profiler?hl=en) — TensorFlow guide, 2024 (last updated 2024-07-25). Rank 1. Backs: input-bound definition, installation, capture APIs and limits, input pipeline analyzer, bottleneck analysis, data-loader-only benchmarking, synthetic data, `from_generator` speed. [^profiler]
- [TFRecord and tf.train.Example](https://www.tensorflow.org/tutorials/load_data/tfrecord?hl=en) — TensorFlow tutorial, 2026 (v2.22.0 selector, last updated 2026-12-02). Rank 1. Backs: the sharding rule of thumb, no need to convert. [^tfrecord]
- [Performance tips](https://www.tensorflow.org/datasets/performances?hl=en) — TensorFlow Datasets guide, 2023 (last updated 2023-12-13). Rank 1. Backs: large datasets not cached, RAM options, `shuffle_files` and `deterministic`. [^tfds]
- [dataset memory cache runs out of memory (issue #27128)](https://github.com/tensorflow/tensorflow/issues/27128) — tensorflow/tensorflow on GitHub, 2019–2020. Rank 6. Backs: Troubleshooting, the `cache()` memory conflict. [^gh27128]

## Related
- `tensorflow/data/dataset-transformations.md` — the arguments used in the fixes.
- `tensorflow/data/input-pipeline-order.md` — order rules that also change speed and memory.
- `performance/measurement/benchmarking-methodology.md` — benchmarking in general.
- `performance/fundamentals/amdahls-law-and-scalability.md` — why the slowest stage bounds the pipeline.
- `performance/code-review/problem-classes-ml-and-llm-applications.md` — the `input-pipeline-starvation` review class.
- `tensorflow/devices-and-performance/` — accelerators and the model side of a step.
