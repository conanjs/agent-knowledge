---
schema: knowledge-doc/v1
type: reference
topic: tensorflow/data
status: verified
applies-to: ["TensorFlow 2.22.0 (tf.data.Dataset, tf.data.Options and tf.data.experimental.AutotuneOptions API pages, data guide and performance guide, all shown under the v2.22.0 selector, read 2026-12-16)", "TensorFlow Datasets performance tips last updated 2023-12-13", "Lab: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, tf-data, shuffle, batch, padded-batch, repeat, cache, prefetch, map, interleave, autotune, options, determinism, cardinality]
derived-from: [tensorflow/data/data-deep-dive.md]
ranked-sources: true
---

# `tf.data` sources, transformations and options (TensorFlow 2.22)

## Summary
**TL;DR:** The signatures, defaults and unset behaviour of the `tf.data.Dataset` sources and transformations used in almost every input pipeline (`shuffle`, `batch`, `padded_batch`, `repeat`, `cache`, `prefetch`, `map`, `interleave`), of `tf.data.AUTOTUNE` and of `tf.data.Options`, as the 2.22 API reference states them, with the lab's printed values for `drop_remainder` and cardinality. Lookup notes refute six common misconceptions.
**Use this when:** you need an argument's default, what an unset `num_parallel_calls` or `deterministic` does, what `cardinality()` returns, or which `Options` field limits memory or CPU (central processing unit) use.
**Not this doc:** why the order of these calls matters → `tensorflow/data/input-pipeline-order.md`; profiling and fixing a slow pipeline → `tensorflow/data/measure-and-tune-an-input-pipeline.md`.

## Scope
TensorFlow 2.22.0, `tf.data` on one host. Covered: in-memory and file sources, the transformations named above, `tf.data.AUTOTUNE`, `tf.data.Options` (`deterministic`, `experimental_warm_start`, `autotune`, the `map_parallelization` and intra-op switches), the `deterministic` argument, `cardinality()`. Not covered: the `tf.data` service, distribution and per-replica sharding (see `tensorflow/devices-and-performance/`), Keras preprocessing layers (see `tensorflow/keras/`).

Terms used in the tables:
- **Element:** what one `next()` call on the dataset's iterator returns; its leaves are *components* (in `(1, (3, "apple"))` the components are `1`, `3` and `"apple"`) ✅[^ds]. Analogy: one parcel on a conveyor belt, possibly holding several items.
- **`tf.data.AUTOTUNE`:** a sentinel value meaning "let the runtime choose"; the lab printed `AUTOTUNE = -1` ✅[^lab]. Analogy: a thermostat set to "auto" instead of a fixed temperature.
- **GIL:** Global Interpreter Lock, the lock that lets only one thread run Python bytecode at a time (see `python/concurrency/threads-processes-and-the-gil.md`).

## Catalog

### Sources
| Call | Behaviour |
|---|---|
| `Dataset.from_tensors()`, `Dataset.from_tensor_slices()` | Build a dataset from data in memory ✅[^guide] |
| `tf.data.TFRecordDataset(filenames)` | Streams over one or more TFRecord files; elements are serialized records with `element_spec=TensorSpec(shape=(), dtype=tf.string)` ✅[^guide][^tfrecord] |
| `tf.data.TextLineDataset(filenames)` | Processes the lines of text files ✅[^ds] |
| `Dataset.list_files(file_pattern, shuffle=None, seed=None)` | All files matching one or more glob patterns; by default in a non-deterministic random shuffled order; pass a seed or `shuffle=False` for a deterministic order ✅[^ds] |
| `Dataset.from_generator(generator, output_types=None, output_shapes=None, args=None, output_signature=None)` | `generator` is a callable, not an iterator, so the generator can be restarted ✅[^guide]; `output_signature` is the recommended call, and `output_types` and `output_shapes` are deprecated ✅[^ds]; runs in the same process as the calling Python program, which precludes the `tf.data` service, and its body is not serialized in a `GraphDef` ✅[^ds] |

### Transformations
| Call (2.22 signature) | Defaults and unset behaviour | Effect |
|---|---|---|
| `shuffle(buffer_size, seed=None, reshuffle_each_iteration=True)` | `reshuffle_each_iteration` defaults to True: a new order each time the dataset is iterated ✅[^ds] | Samples at random from a buffer of `buffer_size` elements, refilling it from the input; `buffer_size=dataset.cardinality()` shuffles the whole dataset uniformly ✅[^ds] |
| `batch(batch_size, drop_remainder=False, num_parallel_calls=None, deterministic=None)` | Keeps a short last batch; unset `num_parallel_calls`: batches computed sequentially; `AUTOTUNE`: set dynamically ✅[^ds] | Stacks consecutive elements; all elements need the exact same shape per component ✅[^guide] |
| `padded_batch(batch_size, padded_shapes=None, padding_values=None, drop_remainder=False)` | Unset `padded_shapes`: every dimension padded to the largest in the batch; padding defaults to 0 for numbers and the empty string for strings ✅[^ds] | Batches elements of different shapes by padding them ✅[^ds] |
| `repeat(count=None)` | `None` or `-1`: repeat indefinitely ✅[^ds] | Concatenates passes without signalling an epoch end ✅[^guide] |
| `cache(filename='')` | No filename: cached in memory; a filename names a directory on the filesystem for the cache ✅[^ds] | First iteration fills the cache, later iterations read it ✅[^ds] |
| `prefetch(buffer_size)` | `buffer_size` is the maximum number of elements buffered; `AUTOTUNE`: tuned dynamically ✅[^ds] | A background thread and buffer prepare elements before they are requested ✅[^perf] |
| `map(map_func, num_parallel_calls=None, deterministic=None, synchronous=None, use_unbounded_threadpool=False)` | Unset `num_parallel_calls`: the `map_parallelization` option (True by default) decides between `AUTOTUNE`-like and sequential; `AUTOTUNE`: set from available CPU ✅[^ds]; `synchronous=True` stops that parallelization and buffers nothing ✅[^ds] | Applies `map_func` to each element and returns the results in the order of the input; that order is deterministic if `deterministic=True` (see Determinism) ✅[^ds] |
| `interleave(map_func, cycle_length=None, block_length=None, num_parallel_calls=None, deterministic=None)` | Unset `cycle_length`: the runtime decides from available CPU (with `AUTOTUNE` it is the maximum parallelism); unset `block_length`: 1; unset `num_parallel_calls`: synchronous, no parallelism ✅[^ds] | Opens `cycle_length` inner datasets and cycles through them, taking `block_length` elements from each ✅[^ds] |

### `drop_remainder` (lab p25, `Dataset.range(10)`)
| Call | `element_spec` printed | Batch sizes printed |
|---|---|---|
| `batch(4)` | `TensorSpec(shape=(None,), dtype=tf.int64, name=None)` ✅[^lab] | `[4, 4, 2]` ✅[^lab] |
| `batch(4, drop_remainder=True)` | `TensorSpec(shape=(4,), dtype=tf.int64, name=None)` ✅[^lab] | `[4, 4]` ✅[^lab] |

### `cardinality()` (lab p29)
| Dataset | Printed | Constant |
|---|---|---|
| `range(10).batch(4)` | `3` ✅[^lab] | — |
| `range(10).filter(lambda x: x > 2)` | `-2` ✅[^lab] | `tf.data.UNKNOWN_CARDINALITY`, returned when the analysis cannot determine the number of elements ✅[^ds] |
| `range(10).repeat()` | `-1` ✅[^lab] | `tf.data.INFINITE_CARDINALITY` ✅[^ds] |

### Determinism
| Setting | Effect |
|---|---|
| `deterministic` argument of `map`, `interleave`, `batch` | Applies only when `num_parallel_calls` is specified; False lets the step yield elements out of order to trade determinism for performance; unset defers to `tf.data.Options.deterministic` ✅[^ds] |
| `tf.data.Options().deterministic` | Defaults to True when `None` ✅[^opts] |
| Stateful `map_func` with `num_parallel_calls > 1` | Order of state access undefined, so output values may not be deterministic whatever the flag ✅[^ds] |
| Lab p26, `range(50).map(py_function, num_parallel_calls=8, deterministic=False)` | `order kept: False`, `same elements: True` ✅[^lab] |

### `tf.data.Options` (set with `dataset.with_options(options)`)
| Field | Default | Effect |
|---|---|---|
| Whole object | — | Controls static optimizations and whether performance modeling tunes the parallelism of `map` or `interleave`; carried over to datasets derived from the one it is set on ✅[^opts]; not preserved across `tf.function` boundaries ✅[^opts] |
| `deterministic` | True ✅[^opts] | See Determinism |
| `experimental_warm_start` | False ✅[^opts] | True starts background threads at iterator creation: lower latency of the first `next()` calls, more memory ✅[^opts] |
| `autotune.enabled` | True ✅[^autotune] | Whether to automatically tune performance knobs ✅[^autotune] |
| `autotune.cpu_budget` | Number of schedulable CPU cores ✅[^autotune] | More is allowed but may cause CPU contention ✅[^autotune] |
| `autotune.ram_budget` | Half of the available RAM (random-access memory) in bytes ✅[^autotune] | More than the available RAM may result in OOM (out-of-memory) ✅[^autotune] |
| `autotune.initial_parallelism` | 16 ✅[^autotune] | May exceed `ram_budget` before autotune runs; memory-sensitive datasets should consider 1 ✅[^autotune] |
| `experimental_optimization.map_parallelization` | True ✅[^ds] | Lets a `map` without `num_parallel_calls` run as with `AUTOTUNE` ✅[^ds] |
| `experimental_threading.max_intra_op_parallelism` | — | Setting 1 has the potential to increase efficiency by more than 10% ✅[^analysis] |

## Lookup notes
Six misconceptions, each refuted:

1. **"`shuffle` after `batch` shuffles examples."** The API reference says `prefetch`, like other `Dataset` methods, operates on the elements of the input dataset and has no concept of examples versus batches ✅[^ds]. In the lab, `batch(5)` then `shuffle(10)` printed `[[5, 6, 7, 8, 9], [0, 1, 2, 3, 4]]`: whole batches swapped, members unchanged ✅[^lab]. TensorFlow Datasets (TFDS) batches after shuffling "to get unique batches at each epoch" ✅[^tfds].
2. **"A small `buffer_size` shuffles fully."** A perfect shuffle needs a buffer at least as large as the dataset ✅[^ds]. In the lab, `range(1000).shuffle(buffer_size=10)` gave a first element between `0 .. 9` in 200 runs ✅[^lab].
3. **"A random `map` before `cache` stays random."** `cache` produces exactly the same elements on each iteration ✅[^ds]. In the lab without a global seed, `map(random).cache()` printed `[0.206, 1.605, 2.26]` in both epochs ✅[^lab-random].
4. **"`repeat` before `shuffle` is the same as after."** A `repeat` before `shuffle` mixes the epoch boundaries together ✅[^guide]. In the lab, `range(4).repeat(2).shuffle(8, seed=3)` printed `[3, 1, 1, 0, 2, 0, 3, 2]` ✅[^lab].
5. **"`prefetch` anywhere helps equally."** The API reference says most pipelines should end with `prefetch`, which often improves latency and throughput, at the cost of using additional memory to store prefetched elements ✅[^ds]; it counts elements, so after `batch(20)` a `prefetch(2)` holds 2 batches of 20 ✅[^ds].
6. **"`num_parallel_calls` changes nothing about order."** The order is kept with `deterministic=True`, or with `deterministic` unset while `Options.deterministic` keeps its default True; `deterministic=False` allows elements out of order ✅[^ds]. In the lab, `num_parallel_calls=AUTOTUNE` printed `order kept: True` and `num_parallel_calls=8, deterministic=False` printed `order kept: False` ✅[^lab]. TFDS disables `options.deterministic` when `shuffle_files=True`, which may give a slight performance boost; it is possible to opt out by setting `read_config.shuffle_seed` or overwriting `read_config.options.deterministic` ✅[^tfds].

Reading the tables:
- `map` without `num_parallel_calls`: ⚖️ open conflict. The API reference says the `map_parallelization` option (True by default) decides whether it runs as with `AUTOTUNE` or sequentially ✅[^ds] (Rank 1); the performance guide treats such a `map` as its sequential baseline ✅[^perf] (Rank 1). Pass `num_parallel_calls` explicitly to avoid the question.
- `from_generator`'s `output_types`: the data guide still calls it required ✅[^guide], but the 2.22 reference marks it deprecated in favour of `output_signature` ✅[^ds], and the performance guide's notebook logs the deprecation warning ✅[^perf]; follow the reference.
- `tf.py_function` and `tf.numpy_function` inside `map` in general preclude parallel execution because of the Python GIL ✅[^ds]. The lab's parallel `map` over a `py_function` still ran in 0.34 s against 2.58 s sequential ✅[^lab], but its body only called `time.sleep(0.02)`.
- In the lab, the Python body of a `map` function ran once when `map` was called and was still at 1 call after iterating 5 elements ✅[^lab]. The reference says that, whether `map_func` is defined eagerly or in a graph, `tf.data` traces the function and executes it as a graph ✅[^ds], so a Python side effect in it is not a per-element hook.

## Takeaways
- Pass `num_parallel_calls` and `deterministic` explicitly on every parallel `map` and `interleave`; do not rely on option defaults. [rule-candidate]
- Use `drop_remainder=True` when a model or XLA (Accelerated Linear Algebra) needs a static batch size.
- Check `cardinality()` against `UNKNOWN_CARDINALITY` (-2) and `INFINITE_CARDINALITY` (-1) before using it as a size.
- When a `tf.function` iterates the dataset, set its `Options` inside that same `tf.function`.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-data.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_data.py`; p20 shuffle and batch order, p21 buffer size, p24 repeat and shuffle, p25 `drop_remainder`, p26 parallel `map` timing and order and the value of `AUTOTUNE`, p27 calls of a `map` function, p29 cardinality. [^lab]
- `research/tensorflow/lab-2026-12-16/out-data_random.txt` — same lab run, `probe_data_random.py`: p23 a random `map` before and after `cache`. [^lab-random]
- `tensorflow/data/data-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [tf.data.Dataset](https://www.tensorflow.org/api_docs/python/tf/data/Dataset?hl=en) — TensorFlow API reference, v2.22.0, 2026 (last updated 2026-12-02). Rank 1. Backs: every signature and default, sources, determinism, cardinality constants, `map_parallelization`, Lookup notes 1–6. [^ds]
- [tf.data.Options](https://www.tensorflow.org/api_docs/python/tf/data/Options?hl=en) — TensorFlow API reference, v2.22.0, 2026 (last updated 2026-12-02). Rank 1. Backs: options scope, `deterministic`, `experimental_warm_start`, the `tf.function` limitation. [^opts]
- [tf.data.experimental.AutotuneOptions](https://www.tensorflow.org/api_docs/python/tf/data/experimental/AutotuneOptions?hl=en) — TensorFlow API reference, v2.22.0, 2026 (last updated 2026-12-02). Rank 1. Backs: autotune defaults. [^autotune]
- [tf.data: Build TensorFlow input pipelines](https://www.tensorflow.org/guide/data?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-11). Rank 1. Backs: in-memory and TFRecord sources, `from_generator` callable, `batch` constraint, `repeat`, `output_types` wording. [^guide]
- [Better performance with the tf.data API](https://www.tensorflow.org/guide/data_performance?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-05). Rank 1. Backs: `prefetch` mechanism, the sequential baseline, the deprecation warning. [^perf]
- [Analyze tf.data performance with the TF Profiler](https://www.tensorflow.org/guide/data_performance_analysis?hl=en) — TensorFlow guide, 2022 (last updated 2022-11-16). Rank 1. Backs: `max_intra_op_parallelism`. [^analysis]
- [TFRecord and tf.train.Example](https://www.tensorflow.org/tutorials/load_data/tfrecord?hl=en) — TensorFlow tutorial, 2026 (v2.22.0 selector, last updated 2026-12-02). Rank 1. Backs: `TFRecordDataset` element spec. [^tfrecord]
- [Performance tips](https://www.tensorflow.org/datasets/performances?hl=en) — TensorFlow Datasets guide, 2023 (last updated 2023-12-13). Rank 1. Backs: Lookup notes 1 and 6. [^tfds]

## Related
- `tensorflow/data/input-pipeline-order.md` — why the order of these calls changes the result.
- `tensorflow/data/measure-and-tune-an-input-pipeline.md` — using these arguments to fix a slow pipeline.
- `python/concurrency/threads-processes-and-the-gil.md` — the GIL behind the `py_function` limit.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — determinism in general.
