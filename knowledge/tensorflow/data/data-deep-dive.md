---
schema: deep-dive/v1
topic: tensorflow/data
status: verified
applies-to: ["TensorFlow 2.22.0 (tf.data API reference, data guide, performance guide and TFRecord tutorial, all shown under the v2.22.0 selector, read 2026-12-16)", "TensorFlow Profiler guides last updated 2022-11-16 and 2024-07-25", "TensorFlow Datasets performance tips last updated 2023-12-13"]
last-updated: 2026-12-19
last-verified: 2026-12-16
synthesized-into:
  - { path: tensorflow/data/input-pipeline-order.md, on: 2026-12-16 }
  - { path: tensorflow/data/dataset-transformations.md, on: 2026-12-16 }
  - { path: tensorflow/data/measure-and-tune-an-input-pipeline.md, on: 2026-12-16 }
tags: [tensorflow, tf-data, input-pipeline, shuffle, batch, cache, prefetch, interleave, autotune, determinism, tfrecord, profiler]
ranked-sources: true
---

# `tf.data` input pipelines in TensorFlow 2.22: sources, transformations, order and tuning

## Summary
**TL;DR:** A `tf.data` pipeline is a chain of datasets: a source, then transformations, then iteration. Each transformation works on *elements*, so its position decides what it acts on: a `shuffle` after `batch` reorders batches, a `cache` freezes everything before it, and a `repeat` before `shuffle` blends epochs. The order the official docs build is: read files in parallel with `interleave` ✅[^perf]; then the fixed (non-random) `map`, `cache`, `shuffle`, `batch`, random maps after `cache` and `batch`, and `prefetch` at the end ✅[^tfds]. Measure before tuning: the Profiler shows whether the job waits for input and which stage is slow.
**Use this when:** you write or review a `tf.data` pipeline, choose the order of `shuffle`, `batch`, `repeat`, `cache` and `prefetch`, set `num_parallel_calls` or `deterministic`, or need to find why training waits for data.
**Depth:** the building blocks and their official names; what `shuffle`, `batch`, `repeat`, `cache`, `prefetch`, `map` and `interleave` do, with their 2.22 defaults; determinism and autotune options; the order of steps and why; the performance guide's measured timings; the Profiler workflow for input-bound jobs; the TFRecord write-then-read round trip; six misconceptions refuted; the conflicts between official pages.

## 1. Mental model

**The problem.** A model trains in steps, and each step needs a batch. In a naive synchronous pipeline the model sits idle while the pipeline fetches data and the pipeline sits idle while the model trains, so the step time is the sum of opening, reading and training times; prefetching reduces it to the maximum of the training time and the data-extraction time ✅[^perf].

**The thesis.** The `tf.data` API builds complex input pipelines from simple, reusable pieces ✅[^guide]. Its tools turn the sum above into a maximum and shorten the data side: parallel reading (`interleave`), parallel preprocessing (`map` with `num_parallel_calls`), `cache`. The order of the steps decides both the speed and what "random" means.

**Analogy.** A restaurant kitchen during service. The source is the pantry, each transformation is a station (wash, chop, plate), and `prefetch` is the pass where finished plates wait so the waiter never waits for the cook. Shuffling is a hat of order tickets: the cook draws only from the tickets in the hat, not from the whole day's orders, so a small hat gives a mostly first-come order. Caching is a tray of pre-cooked portions: fast, but every diner gets exactly the dish that was cooked once.

**Scope.** In: sources, the transformations above, `tf.data.AUTOTUNE`, `tf.data.Options` (determinism, autotune), the order of steps, measuring and tuning, TFRecord. Out, each left to other runs of the `tensorflow` topic: `tf.function` internals; Keras training (`fit`, callbacks); GPUs and distribution strategies, including the `tf.data` service and per-replica sharding; saving and deployment; installation.

## 2. Concept architecture

| Part | What it is |
|---|---|
| `tf.data.Dataset` | A sequence of elements, each made of one or more components; `Dataset.element_spec` returns a nested structure of `tf.TypeSpec` objects matching the element's structure ✅[^guide] |
| Element, component | An element is a single output of `next()` on a dataset iterator; a component is a leaf of the element's nested structure (in `(1, (3, "apple"))` the components are `1`, `3` and `"apple"`) ✅[^ds] |
| Source, transformation | A data source builds a dataset from data in memory or in one or more files; a data transformation builds a dataset from one or more datasets, either per element (`Dataset.map`) or across elements (`Dataset.batch`) ✅[^guide] |
| `tf.data.Options` | Controls which static optimizations apply to the pipeline graph and whether performance modeling tunes the parallelism of `map` or `interleave`; set for the entire dataset with `with_options`, and carried over to datasets derived from it ✅[^opts] |
| TFRecord, `tf.train.Example` | TFRecord is a simple format for storing a sequence of binary records; a `tf.train.Example` is a `{"string": tf.train.Feature}` mapping ✅[^tfrecord] |

**Sources.** For data in memory, `from_tensors()` or `from_tensor_slices()`; for files, `tf.data.TFRecordDataset` streams over one or more TFRecord files; `Dataset.from_generator` turns a Python generator into a dataset and takes a callable, not an iterator, so it can restart the generator at its end ✅[^guide]. `list_files` is in §5.1.

**How the parts relate.** Source → transformations → iteration, with Options applying to the whole chain. `tf.data.AUTOTUNE` is a value, not a stage: given to `prefetch`, `interleave` or `map`, it hands the choice of buffer size or parallelism to the `tf.data` runtime ✅[^perf].

## 3. How it works

### 3.1 `shuffle`: a sliding buffer, not a global permutation
`shuffle` fills a buffer with `buffer_size` elements, randomly samples from it, and replaces each selected element with the next one from the input; a perfect shuffle requires a buffer at least as large as the dataset; with `reshuffle_each_iteration` true (the default) the order is reshuffled every time the dataset is iterated ✅[^ds]. `shuffle` does not signal the end of an epoch until its buffer is empty ✅[^guide].

### 3.2 `batch` and `padded_batch`
`batch` stacks consecutive elements with the constraints of `tf.stack`: for each component, all elements must have a tensor of the exact same shape. Because the last batch may not be full, the default result has an unknown (`None`) batch dimension, and `drop_remainder=True` gives full shape propagation. `padded_batch` batches tensors of different shapes by padding the dimensions you name, with a padding value that defaults to 0 ✅[^guide].

### 3.3 `repeat`
`repeat` concatenates its input without signalling the end of one epoch and the start of the next, so a `batch` placed after it yields batches that straddle epoch boundaries ✅[^guide].

### 3.4 `cache`
On the first iteration the elements are cached, in the given file or in memory, and later iterations read the cache; `cache` then produces exactly the same elements on each iteration, so to randomize the order you call `shuffle` after `cache` ✅[^ds]. The transformations before `cache` (such as opening and reading files) run only during the first epoch ✅[^perf]. A cache file also persists across runs (§4.5).

### 3.5 `prefetch`
`prefetch` uses a background thread and an internal buffer to prepare elements ahead of the time they are requested ✅[^perf]. Like other `Dataset` methods it works on the elements of the input dataset, and the API reference states of `prefetch` that it has no concept of examples versus batches: `examples.prefetch(2)` buffers 2 examples, `examples.batch(20).prefetch(2)` buffers 2 batches of 20 ✅[^ds].

### 3.6 `map` and `interleave`
`map` applies `map_func` to each element and returns the results in the same order as the input; its `num_parallel_calls` is the number of elements processed asynchronously in parallel, which `tf.data.AUTOTUNE` sets from the available CPU; and `tf.numpy_function` or `tf.py_function` inside it in general preclude parallel execution, because of the Python GIL (Global Interpreter Lock) ✅[^ds].

`interleave` applies `map_func` to `cycle_length` input elements, opens iterators on the returned datasets, and cycles through them taking `block_length` consecutive elements from each; with `num_parallel_calls` it fetches from the cycle elements on a threadpool, and by default it fetches synchronously with no parallelism ✅[^ds].

### 3.7 Determinism
For `map`, `interleave` and `batch`, `deterministic` applies when `num_parallel_calls` is specified: False lets the transformation yield elements out of order, trading determinism for performance, and unset defers to `tf.data.Options.deterministic` (True by default). If `map_func` has stateful operations and `num_parallel_calls > 1`, the order in which that state is accessed is undefined, so output values may not be deterministic whatever the flag says ✅[^ds].

### 3.8 Autotuning
The outermost transformation of most host pipelines is `Iterator::Model`, which the `tf.data` runtime inserts to instrument and autotune the pipeline ✅[^analysis]. Its budgets and switches are listed in §5.1.

### 3.9 The order of steps, and why
1. **Read in parallel.** Parallelize data reading with `interleave`: remote storage can take orders of magnitude longer to return a file's first byte, and one file may use only a small fraction of the available bandwidth ✅[^perf].
2. **Expensive fixed `map`, then `cache`.** Apply `cache` after an expensive `map` as long as the result still fits in memory or local storage; if the function grows the data beyond the cache's capacity, apply it after `cache` or preprocess before training ✅[^perf].
3. **`shuffle` after `cache`**, so each epoch gets a new order (§3.4).
4. **`batch` after `shuffle`**, to get unique batches at each epoch; random transformations such as augmentations go after both `cache` (to avoid caching randomness) and `batch` (for vectorization) ✅[^tfds].
5. **Vectorize.** Calling a user function from `map` has a scheduling overhead; vectorize the function and apply `batch` before `map` ✅[^perf].
6. **`shuffle` before `repeat`**, so every element of one epoch is shown before the next (§6.1, M4); for clear epoch separation, `batch` also goes before `repeat` ✅[^guide].
7. **`prefetch` last.** Most input pipelines should end with a call to `prefetch`, which lets later elements be prepared while the current one is processed, at the cost of extra memory for the prefetched elements ✅[^ds].

### 3.10 Measuring: is the job input-bound, and where?
The analysis guide's workflow, in the Profiler's trace viewer ✅[^analysis]:
1. Look for `IteratorGetNext::DoCompute` ops; if they return in 50 µs (microseconds) or less, data is available when requested and the input pipeline is not the bottleneck.
2. Check that the pipeline ends with `prefetch`: an `Iterator::Prefetch` slice should sit on the same thread as `IteratorGetNext::DoCompute`.
3. Check CPU utilization: if it is low, apply the performance guide's best practices; if it approaches the limit, make the pipeline more efficient or offload computation.
4. Walk from the outermost transformation towards the source: a slow transformation has long events but short input events.

The Profiler's input pipeline analyzer reports, in its Summary, the percentage of device time spent waiting for input from the host; its `tf.data` bottleneck analysis finds the most input-bound host and its slowest pipeline run, rebuilds the pipeline graph, and names the slowest transformation on the critical path ✅[^profiler].

**Fixes by stage.** A slow source: shard the data across files and use `interleave` with `num_parallel_calls=tf.data.AUTOTUNE`, plus `deterministic=False` if determinism is not important; a slow, inherently sequential transformation such as `Filter`, `Unbatch` or `Batch`: introduce "outer parallelism" ✅[^analysis]. Why the slowest stage bounds the whole: [Amdahl's law](../../performance/fundamentals/amdahls-law-and-scalability.md).

## 4. Worked examples

### 4.1 The performance guide's benchmark
`ArtificialDataset` is a `from_generator` source of 3 samples that sleeps 0.03 s once to simulate opening a file and 0.015 s before each sample to simulate reading; the benchmark iterates 2 epochs and sleeps 0.01 s per sample to simulate a training step ✅[^perf].

| Pipeline | Measured | |
|---|---|---|
| naive → `.prefetch(tf.data.AUTOTUNE)` | 0.323 s → 0.307 s | ✅[^perf] |
| `interleave` over 2 datasets, default → `num_parallel_calls=AUTOTUNE`; `map` (a 0.03 s `py_function`), the guide's "sequential" baseline (no `num_parallel_calls`) → `num_parallel_calls=AUTOTUNE` | 0.503 s → 0.421 s; 0.517 s → 0.395 s | ✅[^perf] |
| `Dataset.range(10000)`, no training step: `map(increment).batch(256)` → `batch(256).map(increment)` | 0.203 s → 0.060 s | ✅[^perf] |
| 5 epochs: `map` then `cache`; the figure pipelines, naive (`flat_map`, `map`, `batch`, `unbatch`) → optimized (parallel `interleave`, `batch`, parallel `map`, `cache`, parallel `map`, `prefetch`, `unbatch`) | 0.411 s; 13.69 s → 7.13 s | ✅[^perf] |

These are one notebook run of simulated latencies: compare the rows with each other, not with your hardware.

### 4.2 A small shuffle buffer
With `shuffle(buffer_size=100)` then `batch(20)`, the first batch contains no element with an index over 120; the printed batch was `[14 19 6 64 88 40 44 13 43 9 7 55 100 73 111 77 63 23 12 18]` ✅[^guide].

### 4.3 `batch` and the remainder
`Dataset.range(8).batch(3)` gives `[0, 1, 2]`, `[3, 4, 5]`, `[6, 7]`; with `drop_remainder=True` the short last batch is dropped ✅[^ds].

### 4.4 `interleave` order
`Dataset.range(1, 6).interleave(lambda x: Dataset.from_tensors(x).repeat(6), cycle_length=2, block_length=4)` yields `1,1,1,1, 2,2,2,2, 1,1, 2,2, 3,3,3,3, 4,4,4,4, 3,3, 4,4, 5,5,5,5, 5,5` ✅[^ds].

### 4.5 A stale cache file
A cache file persists across runs, and changing the pipeline before `.cache()` has no effect until the file is removed or the filename changes: `Dataset.range(5).cache("/path/to/file")` yields `[0, 1, 2, 3, 4]`, and `Dataset.range(10).cache("/path/to/file")` with the same file still yields `[0, 1, 2, 3, 4]` ✅[^ds].

### 4.6 TFRecord round trip
1. Write: each value is wrapped by `_int64_feature`, `_bytes_feature` or `_float_feature`; the dict becomes `tf.train.Example(features=tf.train.Features(feature=...))`; `SerializeToString()` makes the bytes; `tf.io.TFRecordWriter` writes 10,000 observations to `test.tfrecord`, which `du -sh` shows as 984K.
2. Read: `tf.data.TFRecordDataset([filename])` has `element_spec=TensorSpec(shape=(), dtype=tf.string)` and yields the serialized messages; a `feature_description` of `tf.io.FixedLenFeature` entries is needed because datasets use graph execution; `raw_dataset.map(_parse_function)` applies `tf.io.parse_single_example` ✅[^tfrecord].

### 4.7 Reading a trace
`TFRecordDataset(filename).map(parse_record).batch(32).repeat()`: `Iterator::Map` events are long and their input events (`Iterator::FlatMap`) short, so the sequential `Map` is the bottleneck; with `num_parallel_calls=2`, the `Iterator::ParallelMap` events are long and their inputs short, so `ParallelMap` is the bottleneck ✅[^analysis].

### 4.8 An ordered pipeline (TensorFlow Datasets, MNIST)
```python
ds = ds.map(normalize_img, num_parallel_calls=tf.data.AUTOTUNE)
ds = ds.cache()
ds = ds.shuffle(ds_info.splits['train'].num_examples)
ds = ds.batch(128)
ds = ds.prefetch(tf.data.experimental.AUTOTUNE)
```
Normalization runs before `cache` so that it is reused; the shuffle buffer is the full dataset size "for true randomness"; batching comes after shuffling ✅[^tfds].

## 5. Reference & invariants

### 5.1 Signatures, defaults and options
Signatures and defaults as the 2.22 API reference states them ✅[^ds]:

| Call | Defaults and meaning |
|---|---|
| `shuffle(buffer_size, seed=None, reshuffle_each_iteration=True)` | `buffer_size`: how many elements the new dataset samples from; `buffer_size=dataset.cardinality()` shuffles the whole dataset uniformly |
| `batch(batch_size, drop_remainder=False, num_parallel_calls=None, deterministic=None)` | unset `num_parallel_calls`: batches computed sequentially; `AUTOTUNE`: set dynamically |
| `repeat(count=None)` | `None` or `-1`: repeat indefinitely |
| `cache(filename='')` | `filename` names a directory on the filesystem; with no filename the dataset is cached in memory |
| `prefetch(buffer_size)` | the maximum number of elements buffered; `AUTOTUNE`: tuned dynamically |
| `interleave(map_func, cycle_length=None, block_length=None, num_parallel_calls=None, deterministic=None)` | unset `cycle_length`: the runtime decides from available CPU, and with `num_parallel_calls=AUTOTUNE` it is the maximum parallelism; unset `block_length`: 1 |
| `list_files(file_pattern, ...)` | all files matching one or more glob patterns, by default in a non-deterministic random shuffled order; pass a seed or `shuffle=False` for a deterministic order |

`tf.data.Options`: `deterministic` defaults to True when `None`; `experimental_warm_start` defaults to False, and True starts background threads at iterator creation, cutting the latency of the first `next()` calls at the cost of more memory ✅[^opts].

`tf.data.Options().autotune` (`tf.data.experimental.AutotuneOptions`): `enabled` defaults to True; `cpu_budget` defaults to the number of schedulable CPU cores, and more may cause CPU contention; `ram_budget` defaults to half of the available RAM in bytes, and more may cause an OOM (out-of-memory) error; `initial_parallelism` defaults to 16, may exceed `ram_budget` before autotune runs, and memory-sensitive datasets should consider 1 ✅[^autotune].

### 5.2 Rules
- If a program depends on batches having the same outer dimension, you **should** set `drop_remainder=True`; a program that needs a statically known shape (for example with XLA, Accelerated Linear Algebra) **should** use `drop_remainder=True` ✅[^ds].
- To guarantee the cache is finalized, the input **must** be iterated through in its entirety, until it raises `StopIteration`; otherwise later iterations may not use the cached data ✅[^ds].
- A full shuffle loads the whole dataset into memory and causes an OOM error if it is too large, so it **should only** be used for datasets known to fit in memory, such as datasets of filenames or other small datasets ✅[^ds].
- **Avoid** `shuffle(reshuffle_each_iteration=True)` followed by `take` and `skip` to split training and test sets: the whole dataset is re-shuffled and re-split after each epoch, which leaks data; use `tf.keras.utils.split_dataset` ✅[^ds].
- To shuffle several datasets and keep their elements paired, shuffle **after** `zip` ✅[^ds].
- The number of elements to prefetch **should** be equal to, or possibly greater than, the number of batches one training step consumes, tuned by hand or set to `tf.data.AUTOTUNE` ✅[^perf].
- `from_generator`: the recommended call uses `output_signature`; its scope **should** be limited to logic that `tf.data` operations cannot express, since `tf.data` operations inside the generator are an anti-pattern that may cause incremental memory growth; its operations must sit in the same process as the Python program that called it, which precludes the `tf.data` service, and its body is not serialized in a `GraphDef` ✅[^ds].
- `tf.data.Options` are not preserved across `tf.function` boundaries: for a dataset iterated inside a `tf.function`, set them inside that same `tf.function` ✅[^opts].
- In general you **should** shard data across multiple files: at least 10 times as many files as hosts reading data, each at least 10 MB and ideally 100 MB ✅[^tfrecord].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Six misconceptions

**M1. "`shuffle` after `batch` shuffles examples."** Wrong: dataset methods work on elements; the API reference says of `prefetch` that it has no concept of examples versus batches ✅[^ds], and after `batch` each element is a batch, so a later `shuffle` reorders whole batches whose contents stay fixed. What holds instead, and the harm: the TensorFlow Datasets guide batches after shuffling "to get unique batches at each epoch", and warns that poorly shuffled data can result in lower training accuracy ✅[^tfds]. Do instead: `shuffle(...)`, then `batch(...)`.

**M2. "A small `buffer_size` shuffles fully."** Wrong: a perfect shuffle requires a buffer at least as large as the dataset; with 10,000 elements and `buffer_size=1000`, the first element is picked only from the first 1,000 ✅[^ds] (and §4.2). Harm: the lower training accuracy of poorly shuffled data; for data sharded into files, epochs also read the shards in the same order unless the files are shuffled (`shuffle_files=True` in TensorFlow Datasets) ✅[^tfds]. The other extreme costs too: large buffers shuffle more thoroughly but can take a lot of memory and significant time to fill, and the guide suggests `interleave` across files if that becomes a problem ✅[^guide]. Do instead: a full-size buffer only for data known to fit in memory (§5.2), otherwise shuffle files and records.

**M3. "`cache` after random augmentation keeps it random."** Wrong: `cache` produces exactly the same elements during each iteration ✅[^ds], so a random `map` placed before it runs once and its output is replayed every epoch. What holds instead, and the harm the guide names: random transformations go after `cache` "to avoid caching randomness" ✅[^tfds]. Do instead: deterministic, expensive work before `cache`, random work after it ([what augmentation is for](../../machine-learning/deep-learning/data-augmentation-and-transfer-learning.md)).

**M4. "`repeat` before `shuffle` is the same as after."** Wrong: a `shuffle` placed before `repeat` shows every element of one epoch before moving to the next, while a `repeat` before `shuffle` mixes the epoch boundaries together; in the guide's `repeat(2).shuffle(buffer_size=100).batch(10)` run, batches near the boundary mix item IDs above 600 with IDs below 50 ✅[^guide]. Harm: elements of the next epoch arrive before the current epoch is finished, so an "epoch" no longer means each example once. Do instead: `shuffle`, then `repeat`; or create epochs by iterating the dataset in Python, which TF 2 allows because datasets are Python iterables ✅[^ds].

**M5. "`prefetch` anywhere helps equally."** Wrong: most pipelines should end with `prefetch`, which often improves latency and throughput at the cost of additional memory for the prefetched elements ✅[^ds]; and because it counts elements, `prefetch(2)` before `batch(20)` holds 2 examples and after it holds 2 batches (§3.5). Harm: memory. `interleave`, `prefetch` and `shuffle` keep internal buffers, so when a `map` changes the size of elements, its order relative to them changes memory use ✅[^perf]. Do instead: one `prefetch(tf.data.AUTOTUNE)` as the last step; the Profiler check in §3.10 step 2 confirms it.

**M6. "`num_parallel_calls` changes nothing about order."** Half true, which makes it misleading: with `deterministic` unset, `Options.deterministic` (True by default) keeps the order (§3.7). But `deterministic=False`, or the option set to False, lets parallel `map`, `interleave` and `batch` yield elements out of order, and a stateful `map_func` with `num_parallel_calls > 1` may give non-deterministic values whatever the flag (§3.7). TensorFlow Datasets itself disables `options.deterministic` when `shuffle_files=True`, which may give a slight performance boost; to get deterministic shuffling you can opt out by setting `read_config.shuffle_seed` or overriding `read_config.options.deterministic` ✅[^tfds]. Harm: runs stop being reproducible ([reproducibility in general](../../machine-learning/ml-systems/reproducibility-and-determinism.md)). Do instead: keep `deterministic` True when order matters, and keep parallel map functions stateless.

### 6.2 Decision table and other pitfalls

| Goal or symptom | Order or option | Cost or caveat |
|---|---|---|
| Randomize examples inside unique batches | `shuffle` before `batch` and before `repeat` (§3.9, M1, M4) | Full-size shuffle buffer fits only small datasets; otherwise OOM (§5.2, M2) |
| Reuse expensive deterministic preprocessing | Deterministic `map` before `cache`; random `map` after `cache` and `batch` (§3.9, M3) | Must iterate to `StopIteration` to finalize cache (§5.2); a file cache persists and ignores earlier pipeline changes until removed or renamed (§4.5) |
| Overlap data loading and training | `prefetch(tf.data.AUTOTUNE)` last (§3.9, M5) | Extra memory for buffered elements (sized in elements, not examples) |
| Reproducible order with parallel transforms | Keep `deterministic` unset/`True` and stateless `map_func`; in TFDS opt out via `read_config.shuffle_seed` or `read_config.options.deterministic` (§3.7, M6) | May give up the throughput gain of out-of-order delivery |
| Dataset too large for memory | Do not call `cache()`; in TFDS with limited RAM, disable autotune, auto-sharding and prefetch injection through `tf.data.Options` ✅[^tfds] (see also §6.3, last item) | Slower epochs without caching or autotuning |

- **Input starvation as a review finding:** see the `input-pipeline-starvation` class in [ML and LLM problem classes](../../performance/code-review/problem-classes-ml-and-llm-applications.md).

### 6.3 Conflicts between sources
- **`from_generator`'s `output_types` (settled).** The data guide says `output_types` is required because `tf.data` builds a graph whose edges need a dtype ✅[^guide] (Rank 1). The 2.22 API reference marks `output_types` and `output_shapes` deprecated in favour of `output_signature` ✅[^ds] (Rank 1), and the performance guide's own notebook logs that calling `from_generator` with `output_types` is deprecated ✅[^perf] (Rank 1). The reference and the runtime warning settle it; §5.2 follows them.
- **TensorFlow Datasets' full-size buffer (holds when the data fits).** The MNIST example sets the shuffle buffer to the full dataset size (§4.8); that holds only for data known to fit in memory (§5.2), as cached MNIST does.
- **TensorFlow Datasets and `deterministic` (holds inside `tfds`).** `Options.deterministic` defaults to True (§5.1); the TensorFlow Datasets loader turns it off with `shuffle_files=True` (§6.1, M6).
- ⚖️ open conflict — **does `map` without `num_parallel_calls` run in parallel?** The API reference: if it is not specified, the `tf.data.Options.experimental_optimization.map_parallelization` option (True by default) controls whether `map` runs as with `tf.data.AUTOTUNE` or sequentially ✅[^ds] (Rank 1). The performance guide uses `map` without `num_parallel_calls` as its baseline "without parallelism" ✅[^perf] (Rank 1). Setting `num_parallel_calls` explicitly avoids the question.
- ⚖️ open conflict — **is TFRecord the recommended format?** The data guide calls TFRecord the "recommended" format ✅[^guide] (Rank 1). The TFRecord tutorial says there is no need to convert existing code to TFRecords unless you use `tf.data` and reading data is still the bottleneck to training ✅[^tfrecord] (Rank 1).
- ⚖️ open conflict — **should a benchmark include the training step?** The performance guide's benchmark loop simulates a training step for every sample ✅[^perf] (Rank 1). The Profiler guide says that, while optimizing the input pipeline, you benchmark only the data loader, without the training and backpropagation steps ✅[^profiler] (Rank 1). For method in general, see [benchmarking methodology](../../performance/measurement/benchmarking-methodology.md).
- ⚖️ open conflict — **is the `cache()` out-of-memory a leak?** The issue reporter says `cache()` without a filename stores data in memory and memory grows until it runs out, and a later user reports a roughly 1 GB dataset filling 22 GB ✅[^gh27128] (Rank 6). A TensorFlow contributor replied that running out of memory with `cache()` means the data does not fit in memory, is the intended behaviour and not a leak, and that the API is not meant to cache only a subset of a dataset in memory ✅[^gh27128] (Rank 6).

## References

- [tf.data.Dataset](https://www.tensorflow.org/api_docs/python/tf/data/Dataset?hl=en) — TensorFlow API reference, v2.22.0, last updated 2026-12-02. Rank 1. Backs: definitions, every transformation's behaviour and defaults, determinism, `from_generator`, §4.3–§4.5 examples, §5 rules, M1–M5. [^ds]
- [tf.data.Options](https://www.tensorflow.org/api_docs/python/tf/data/Options?hl=en) — TensorFlow API reference, v2.22.0, last updated 2026-12-02. Rank 1. Backs: options scope, `deterministic`, `experimental_warm_start`, the `tf.function` limitation. [^opts]
- [tf.data.experimental.AutotuneOptions](https://www.tensorflow.org/api_docs/python/tf/data/experimental/AutotuneOptions?hl=en) — TensorFlow API reference, v2.22.0, last updated 2026-12-02. Rank 1. Backs: autotune defaults. [^autotune]
- [tf.data: Build TensorFlow input pipelines](https://www.tensorflow.org/guide/data?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-11). Rank 1. Backs: building blocks, batching, `repeat` and `shuffle` order, buffer cost, §4.2, M2, M4. [^guide]
- [Better performance with the tf.data API](https://www.tensorflow.org/guide/data_performance?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-05). Rank 1. Backs: prefetch, parallel interleave and map, cache placement, vectorization, memory, §4.1 timings. [^perf]
- [Analyze tf.data performance with the TF Profiler](https://www.tensorflow.org/guide/data_performance_analysis?hl=en) — TensorFlow guide, 2022 (last updated 2022-11-16). Rank 1. Backs: §3.10 workflow, `Iterator::Model`, §4.7, fixes by stage. [^analysis]
- [Optimize TensorFlow performance using the Profiler](https://www.tensorflow.org/guide/profiler?hl=en) — TensorFlow guide, 2024 (last updated 2024-07-25). Rank 1. Backs: input pipeline analyzer, bottleneck analysis, data-loader-only benchmarking. [^profiler]
- [TFRecord and tf.train.Example](https://www.tensorflow.org/tutorials/load_data/tfrecord?hl=en) — TensorFlow tutorial, 2026 (v2.22.0 selector, last updated 2026-12-02). Rank 1. Backs: TFRecord and `tf.train.Example`, §4.6, the sharding rule. [^tfrecord]
- [Performance tips](https://www.tensorflow.org/datasets/performances?hl=en) — TensorFlow Datasets guide, 2023 (last updated 2023-12-13). Rank 1. Backs: order of steps, §4.8, shuffling harm, `shuffle_files`, caching large data, RAM options, M1–M3, M6. [^tfds]
- [dataset memory cache runs out of memory (issue #27128)](https://github.com/tensorflow/tensorflow/issues/27128) — tensorflow/tensorflow on GitHub, 2019–2020. Rank 6. Backs: §6.3 `cache()` memory reports. [^gh27128]

## Related

- [ML and LLM problem classes](../../performance/code-review/problem-classes-ml-and-llm-applications.md) — the `input-pipeline-starvation` review class.
- [Profiling and flame graphs](../../performance/measurement/profiling-and-flame-graphs.md) — profiling in general.
- [Benchmarking methodology](../../performance/measurement/benchmarking-methodology.md) — benchmarking in general.
- [Amdahl's law and scalability](../../performance/fundamentals/amdahls-law-and-scalability.md) — why the slowest stage bounds a pipeline.
- [Reproducibility and determinism](../../machine-learning/ml-systems/reproducibility-and-determinism.md) — seeding and nondeterminism (PyTorch, scikit-learn).
- [Training loop and debugging](../../machine-learning/deep-learning/training-loop-and-debugging.md) — the PyTorch `DataLoader` counterpart.
- [Data augmentation and transfer learning](../../machine-learning/deep-learning/data-augmentation-and-transfer-learning.md) — what augmentation is and why.
- [TensorFlow topic index](../index.md)
