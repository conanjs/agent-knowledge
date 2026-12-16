# Plan: `tf.data` input pipelines (TensorFlow 2.22) — run data-2026-12-16

Requested by V on 2026-12-16. Subtopic group "data" of the `knowledge/tensorflow/` topic.

## Question
How does a `tf.data` input pipeline work in TensorFlow 2.22.0 (released 2026-11-30, with Keras 3.16.0): its sources (`from_tensor_slices`, generators, TFRecord files), its transformations (`map`, `batch`, `shuffle`, `repeat`, `cache`, `prefetch`, `interleave`), `tf.data.AUTOTUNE` and the determinism options; in which order should the steps go and why; and how is pipeline performance measured and tuned? Include the common pipeline-order mistakes and refute six misconceptions:
1. "shuffle after batch shuffles examples";
2. "a small `buffer_size` shuffles fully";
3. "`cache` after random augmentation keeps it random";
4. "`repeat` before `shuffle` is the same as after";
5. "`prefetch` anywhere helps equally";
6. "`num_parallel_calls` changes nothing about order".

## Sub-questions per profile

### taxonomy
What are the official names and one-line definitions of the `tf.data` building blocks, as the TensorFlow 2.22 guide and API reference use them? Must find: `tf.data.Dataset`, element and `element_spec`, source datasets (`from_tensor_slices`, `from_tensors`, `from_generator`, `TFRecordDataset`, `list_files`), transformations (`map`, `filter`, `batch`, `padded_batch`, `shuffle`, `repeat`, `cache`, `prefetch`, `interleave`, `take`), `buffer_size`, epoch, `tf.data.AUTOTUNE`, `num_parallel_calls`, `tf.data.Options` (`deterministic`, autotune and optimization options), `tf.train.Example` and TFRecord. Rank 1 sources only for the terms (tensorflow.org guide and `api_docs`), noting the API version each page shows.

### ground-truth
What exactly does each transformation do, per the 2.22 API reference and the official performance guide? Must find, with exact defaults, arguments and modal verbs: the `shuffle` buffer algorithm (how the buffer fills and is sampled, `reshuffle_each_iteration` default, what a buffer smaller than the dataset means); `batch` (`drop_remainder`, partial last batch); `repeat` (`count=None`) and how its position relative to `shuffle` affects epoch boundaries; `cache` (memory versus file, what happens when an iteration stops early, placement relative to random `map`); `prefetch` (`buffer_size`, AUTOTUNE, where the guide says to place it); `map` and `interleave` (`num_parallel_calls`, `deterministic`, `cycle_length`, `block_length`); `tf.data.Options.deterministic` and what non-deterministic order trades; `from_generator` limits; the guide's ordering advice (vectorized map after batch, cache before augmentation, prefetch last).

### practitioner
How do practitioners measure and tune a `tf.data` pipeline, with real numbers? Must find: the performance guide's benchmark method (an artificial dataset with simulated latency, timing iterations) and its measured timings for naive versus prefetch, parallel interleave, parallel map, cache and vectorized map; the TensorFlow Profiler's input pipeline analyzer and the `data_performance_analysis` guide's steps for finding whether a job is input-bound and which stage is slow; the TFRecord tutorial's write-then-read workflow (serialize `tf.train.Example`, `TFRecordDataset`, parse); autotune options (RAM budget, CPU budget) where documented.

### pitfall
What goes wrong in real pipelines, and what do people wrongly believe? Must find one or more sources (GitHub issues on `tensorflow/tensorflow`, TensorFlow Forum threads, Stack Overflow questions, or official pages that warn) for each of the six misconceptions above, plus: memory growth or out-of-memory from `cache()` on large data, the "Filling up shuffle buffer" stall with a large `buffer_size`, a partially iterated cache being discarded, `from_generator` throughput limits, and the epoch-boundary blending of `repeat` before `shuffle`. For each misconception: the false belief, what holds instead, and the harm the source states.

## Out of scope
`tf.function` internals, Keras training (`fit`, callbacks), GPUs and distribution strategies (including the `tf.data` service and per-replica sharding), saving and deployment, installation. Other runs of the `tensorflow` topic cover them; the doc names them in one line each and links nothing that does not yet exist.

Already covered in `knowledge/` (link, do not repeat):
- `knowledge/performance/code-review/problem-classes-ml-and-llm-applications.md` — the `input-pipeline-starvation` problem class (cites the `tf.data` performance guide); link it from `## 6.` instead of restating the class.
- `knowledge/performance/measurement/profiling-and-flame-graphs.md` and `knowledge/performance/measurement/benchmarking-methodology.md` — profiling and benchmarking in general.
- `knowledge/performance/fundamentals/amdahls-law-and-scalability.md` — why the slowest stage bounds a pipeline.
- `knowledge/machine-learning/ml-systems/reproducibility-and-determinism.md` — seeding and nondeterminism in general (PyTorch, scikit-learn).
- `knowledge/machine-learning/deep-learning/training-loop-and-debugging.md` — the PyTorch `DataLoader` counterpart (batching, shuffling).
- `knowledge/machine-learning/deep-learning/data-augmentation-and-transfer-learning.md` — what augmentation is and why.
- `knowledge/tensorflow/index.md` — the topic index (no docs listed yet).

## Run settings
- `topic: tensorflow` (existing folder `knowledge/tensorflow/`).
- `MODE: full-verified`; `CAP: 4` sources per profile.
- Seeds:
  - taxonomy: https://www.tensorflow.org/guide/data
  - ground-truth: https://www.tensorflow.org/api_docs/python/tf/data/Dataset , https://www.tensorflow.org/guide/data_performance , https://www.tensorflow.org/api_docs/python/tf/data/Options
  - practitioner: https://www.tensorflow.org/guide/data_performance_analysis , https://www.tensorflow.org/tutorials/load_data/tfrecord
  - pitfall: none (workers search issues, forum threads and Stack Overflow).
- Probes: Python with TensorFlow 2.22 is likely not in the harness runtimes (`node24`, `python3`, `c`, `tsc`); probes are planned only if a `python3` image with `tensorflow` is available, otherwise claims rest on the saved pages.
- Note: eight other sessions fetch at the same time; workers drop a page that keeps failing.

## Token estimate
- 4 workers × about 135k = about 540k.
- Judge: at most 80 claims × about 2,600 = about 210k per round; 1 round expected, up to 3 (1 + 2 patch rounds) = about 630k worst case.
- Orchestrator (merging, reading passages, writing, Stage 1): about 250k.
- Total: about 1.0M expected, about 1.4M worst case.
