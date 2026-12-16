---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/data
status: verified
applies-to: ["TensorFlow 2.22.0 (tf.data API reference, data guide and performance guide shown under the v2.22.0 selector, read 2026-12-16)", "TensorFlow Datasets performance tips last updated 2023-12-13", "Lab: TensorFlow 2.22.0, CPython 3.12.7, Windows 11 x86_64, CPU only, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, tf-data, input-pipeline, shuffle, batch, repeat, cache, prefetch, map, order]
derived-from: [tensorflow/data/data-deep-dive.md]
ranked-sources: true
---

# Order of steps in a `tf.data` input pipeline

## Summary
**TL;DR:** A `tf.data` pipeline is a chain of datasets, and each transformation works on whatever elements the step before it yields, so its position decides what it acts on: in the lab, a `shuffle` placed after `batch(5)` only swapped the two batches `[5..9]` and `[0..4]` ✅[^lab]. The official pages build the chain as parallel reading with `interleave`, the expensive fixed `map`, `cache`, `shuffle`, `batch`, random maps after `cache` and `batch`, and `prefetch` last ✅[^perf][^tfds].
**Use this when:** you write or review the order of `shuffle`, `batch`, `repeat`, `cache`, `map` and `prefetch`, a "random" augmentation repeats itself every epoch, or epochs seem to bleed into each other.
**Not this doc:** every argument and its 2.22 default → `tensorflow/data/dataset-transformations.md`; finding which stage is slow and fixing it → `tensorflow/data/measure-and-tune-an-input-pipeline.md`; the full investigation with the official benchmark timings → `tensorflow/data/data-deep-dive.md`.

## Problem
The same six calls give different data depending on their order. Put `shuffle` after `batch` and every batch keeps the same members; put a random augmentation before `cache` and every epoch replays the first epoch's random values; put `repeat` before `shuffle` and the second epoch starts before the first one has finished. None of these raises an error: the model simply trains on less varied, or differently grouped, data than the code seems to promise. The order also decides speed and memory, because some steps run once and others run every epoch.

## Mental model
**Analogy:** a factory line of conveyor belts. Each station sees only the items that come down its own belt. A *source* puts items on the first belt; each *transformation* is a station that takes items from the belt before it and puts new items on the next. If a packer (`batch`) boxes items in fives before the shaker (`shuffle`), the shaker shakes boxes, not items: the contents of each box never change. A photocopier (`cache`) copies whatever reaches it on the first day and, from then on, hands out the copies. A loading dock (`prefetch`) at the end keeps a few finished items ready so the truck (the model) never waits.

Two terms the analogy stands for:
- **Element:** one item on a belt, the single output of one `next()` call on a dataset iterator; it may be a nested structure, and its leaves are its *components*: the element `(1, (3, "apple"))` has the components `1`, `3` and `"apple"` ✅[^ds].
- **Epoch:** one full pass over the data. A *buffer* is the small holding area some stations keep (for `shuffle`, the pool of elements it draws from).

**Artifact:** the order the official pages build, written as one chain. `files`, `parse`, `normalize` and `augment` are placeholders; `tf.data.AUTOTUNE` is a constant that hands the choice of parallelism or buffer size to the `tf.data` runtime ✅[^perf].

```python
ds = (tf.data.Dataset.from_tensor_slices(files)          # source: a dataset of file names
      .interleave(tf.data.TFRecordDataset,               # 1. read several files in parallel
                  num_parallel_calls=tf.data.AUTOTUNE)
      .map(parse_and_normalize,                          # 2. expensive, deterministic work
           num_parallel_calls=tf.data.AUTOTUNE)
      .cache()                                           # 3. keep its result after epoch 1
      .shuffle(buffer_size)                              # 4. new order every epoch
      .batch(64)                                         # 5. unique batches every epoch
      .map(augment_batch,                                # 6. random work, on whole batches
           num_parallel_calls=tf.data.AUTOTUNE)
      .prefetch(tf.data.AUTOTUNE))                       # 7. last: overlap input and training
```

## How it works
1. **A pipeline is source → transformations → iteration.** A data source builds a dataset from data in memory or in one or more files; a data transformation builds a dataset from one or more datasets, and chaining method calls on a dataset turns it into a new dataset ✅[^guide].
2. **Every transformation acts on elements.** The API reference states it for `prefetch`: like other `Dataset` methods it operates on the elements of the input dataset and has no concept of examples versus batches, so `examples.prefetch(2)` holds 2 examples while `examples.batch(20).prefetch(2)` holds 2 batches of 20 ✅[^ds]. After `batch`, an element *is* a batch, so a later `shuffle` draws whole batches: in the lab, `batch(5)` then `shuffle(10)` printed `[[5, 6, 7, 8, 9], [0, 1, 2, 3, 4]]` ✅[^lab].
3. **`shuffle` samples from a sliding buffer.** It fills a buffer with `buffer_size` elements, samples from it at random, and replaces each selected element with the next one from its input; a perfect shuffle needs a buffer at least as large as the dataset; with `reshuffle_each_iteration` true (the default) the order changes each time the dataset is iterated ✅[^ds]. It does not signal the end of an epoch until its buffer is empty ✅[^guide].
4. **`repeat` erases epoch boundaries.** It concatenates its input without signalling the end of one epoch and the start of the next, so a `batch` after `repeat` yields batches that straddle the boundary; for clear epoch separation, `batch` goes before `repeat` ✅[^guide]. A `shuffle` before `repeat` shows every element of one epoch before the next, while a `repeat` before `shuffle` mixes the epoch boundaries together ✅[^guide].
5. **`cache` freezes everything before it.** On the first iteration the elements are cached in a file or in memory and later iterations read the cache; `cache` then produces exactly the same elements on each iteration, so to randomize the order you call `shuffle` after `cache` ✅[^ds]. The transformations before `cache`, such as opening and reading files, run only during the first epoch ✅[^perf].
6. **`batch` groups consecutive elements.** It stacks them under the constraints of `tf.stack`: for each component, all elements must have a tensor of the exact same shape ✅[^guide].
7. **`prefetch` overlaps producer and consumer.** It uses a background thread and an internal buffer to prepare elements ahead of the time they are requested, which turns the step time from the sum of reading and training into their maximum ✅[^perf]. The API reference says most dataset input pipelines should end with a call to `prefetch`, which often improves latency and throughput, at the cost of using additional memory to store prefetched elements ✅[^ds].

**The order, and the reason for each step:**

| Step | Why there | Source |
|---|---|---|
| 1. `interleave` over files | Reading the first byte from remote storage can take orders of magnitude longer than from local storage, and one file may use only a small fraction of the available bandwidth | ✅[^perf] |
| 2. Expensive fixed `map`, then `cache` | Cache after an expensive `map` as long as the result still fits in memory or local storage; if the function grows the data beyond the cache capacity, apply it after `cache` or preprocess before training | ✅[^perf] |
| 3. `shuffle` after `cache` | `cache` replays the same elements, so the order must be randomized after it | ✅[^ds] |
| 4. `batch` after `shuffle` | "to get unique batches at each epoch" | ✅[^tfds] |
| 5. Random `map` after `cache` and `batch` | Random transformations such as augmentations go after `cache` to avoid caching randomness, and after `batch` for vectorization | ✅[^tfds] |
| 6. `batch` before a vectorized `map` | Calling a user function from `map` has scheduling overhead; vectorize it and apply `batch` before `map` | ✅[^perf] |
| 7. `shuffle` and `batch` before `repeat` | Every element of one epoch is shown before the next, and batches do not straddle epochs | ✅[^guide] |
| 8. `prefetch` last | The analysis guide calls a `prefetch` at the end of the pipeline the best practice for input pipeline performance | ✅[^analysis] |

## Worked example
One run of the lab scripts `probe_data.py` and `probe_data_random.py` (TensorFlow 2.22.0, CPU (central processing unit) only). `probe_data.py` calls `tf.random.set_seed(7)` once at the top. Each row is one pipeline and the values it printed ✅[^lab][^lab-random].

| Probe | Pipeline | Printed | What it shows |
|---|---|---|---|
| p20 | `range(10).shuffle(10, seed=1).batch(5)` | `[[5, 3, 1, 7, 8], [9, 6, 0, 4, 2]]` | Elements mixed across both batches |
| p20 | `range(10).batch(5).shuffle(10, seed=1)` | `[[5, 6, 7, 8, 9], [0, 1, 2, 3, 4]]` | Only the two batches swapped; each batch kept its consecutive members |
| p21 | `range(1000).shuffle(buffer_size=10).take(1)`, 200 runs | first element min..max = `0 .. 9`, distinct = `10` | With a buffer of 10, the first element came from the first 10 in all 200 runs |
| p21 | `range(1000).shuffle(buffer_size=1000).take(1)`, 200 runs | first element min..max = `11 .. 998`, distinct = `181` | A buffer as large as the data drew from the whole range |
| p22 | `range(6).shuffle(6)`, iterated twice | `[5, 0, 4, 1, 2, 3]` then `[3, 2, 5, 1, 4, 0]` | A new order on each iteration, the default |
| p22 | same with `reshuffle_each_iteration=False` | `[0, 3, 1, 2, 4, 5]` then `[0, 3, 1, 2, 4, 5]` | The same order every epoch |
| p23 | no global seed; `range(3).map(random).cache()`, 2 epochs | `[0.206, 1.605, 2.26]` then `[0.206, 1.605, 2.26]` | The random `map` before `cache` was replayed |
| p23 | no global seed; `range(3).cache().map(random)`, 2 epochs | `[0.416, 1.353, 2.133]` then `[0.143, 1.012, 2.065]` | After `cache`, new random values each epoch |
| p24 | `range(4).shuffle(4, seed=3).repeat(2)` | `[3, 1, 0, 2, 0, 2, 3, 1]` | Each half holds 0–3 once: the epochs stayed separate |
| p24 | `range(4).repeat(2).shuffle(8, seed=3)` | `[3, 1, 1, 0, 2, 0, 3, 2]` | The first half holds `1` twice and no `2`: epoch 2 started inside epoch 1 |

In p23, `random` is `tf.cast(x, tf.float32) + tf.random.uniform([], 0, 1)`, so each value is the index plus a number in [0, 1).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Random `map` after `cache`, with `tf.random.set_seed(7)` set before the pipeline | In the lab run, `range(3).cache().map(random)` printed `[0.754, 1.588, 2.397]` in both epochs, while the same pipeline drawing from `tf.random.Generator.from_seed(7)` printed `[0.399, 1.626, 2.321]` then `[0.464, 1.354, 2.825]` ✅[^lab-random] | An observation of that one run; no saved official page explains it. The API reference's note on `repeat` only says that when the input depends on global state such as a random number generator, different repetitions *may* produce different elements ✅[^ds]. Check your own augmentation across two epochs when a global seed is set |
| Small `shuffle` buffer | With 10,000 elements and `buffer_size=1000`, the first element is picked only from the first 1,000 ✅[^ds] | The buffer is a window, not the whole dataset ✅[^ds]; poorly shuffled data can result in lower training accuracy ✅[^tfds] |
| Full-size buffer on large data | `shuffle(dataset.cardinality())` loads the whole dataset into memory and causes an OOM (out-of-memory) error if it is too large ✅[^ds] | Use it only for datasets known to fit in memory, such as datasets of filenames ✅[^ds]; large buffers can also take significant time to fill, and the guide suggests `interleave` across files ✅[^guide] |
| Data sharded into many files | Epochs read the shards in the same order unless the files themselves are shuffled ✅[^tfds] | `shuffle` reorders records only; TensorFlow Datasets (TFDS) adds `shuffle_files=True` ✅[^tfds] |
| `shuffle` then `zip` with an unshuffled dataset | The pairs no longer match ✅[^ds] | Each input is iterated independently; shuffle after `zip` ✅[^ds] |
| `shuffle(reshuffle_each_iteration=True)` then `take`/`skip` to split train and test | Data leaks between the sets ✅[^ds] | The whole dataset is re-shuffled and re-split each epoch; use `tf.keras.utils.split_dataset` ✅[^ds] |
| First pass over a `cache` stopped early | The API reference warns that later iterations may not use cached data unless the input is iterated until `StopIteration` ✅[^ds]; in the lab run, `take(2)` of a cached `range(5)` printed `[0, 1]` and a following full pass printed `[0, 1, 2, 3, 4]` ✅[^lab] | The lab shows the values were complete, not whether the cache was used |
| `cache("file")` after the pipeline before it changed | The old elements come back: `range(10)` cached to the same file as `range(5)` still yields `[0, 1, 2, 3, 4]` ✅[^ds] | A cache file persists across runs until it is removed or the filename changes ✅[^ds] |
| A `map` that changes element size, next to `interleave`, `prefetch` or `shuffle` | Memory use depends on which comes first ✅[^perf] | Those transformations keep internal buffers of elements ✅[^perf] |
| ⚖️ open conflict — does `map` without `num_parallel_calls` run in parallel? | The API reference: the `map_parallelization` option (True by default) decides whether it runs as with `AUTOTUNE` or sequentially ✅[^ds] (Rank 1). The performance guide uses `map` without `num_parallel_calls` as its sequential baseline ✅[^perf] (Rank 1) | No page settles it; set `num_parallel_calls` explicitly |
| ⚖️ open conflict — is running out of memory with `cache()` a leak? | The reporter of issue #27128 says memory grows until it runs out, and a later user reports a dataset of about 1 GB filling 22 GB ✅[^gh27128] (Rank 6). A TensorFlow contributor replies that it means the data does not fit in memory, is intended behaviour and not a leak ✅[^gh27128] (Rank 6) | Both sides are community reports; large datasets should not be cached ✅[^tfds] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Full-size `shuffle` buffer | Uniform shuffle of the whole dataset ✅[^ds] | The whole dataset in memory ✅[^ds] |
| Small buffer plus shuffled files | Less memory and less time to fill than a large buffer ✅[^guide] | Only a local mix inside the window ✅[^ds]; needs file-level shuffling for sharded data ✅[^tfds] |
| `cache()` in memory after the expensive `map` | Work before it runs once ✅[^perf] | Memory; only for data that fits ✅[^perf] |
| Split `map`: `map(time_consuming).cache().map(memory_consuming)` | The slow part runs only in the first epoch without filling the cache ✅[^perf] | Two map functions to keep apart |
| `deterministic=False` on parallel steps | Elements may come out of order to gain performance ✅[^ds] | Order no longer reproducible ✅[^ds] |

## Takeaways
- Write the chain as read in parallel → fixed `map` → `cache` → `shuffle` → `batch` → random `map` → `prefetch`, and justify any step out of that order. [rule-candidate]
- Place a random augmentation after `cache`, not before it. [rule-candidate]
- `shuffle` before `batch`, and both before `repeat`; or drop `repeat` and loop over epochs in Python. [rule-candidate]
- Size the shuffle buffer from the data: full size only when it fits in memory, otherwise shuffle the files too.
- When a global seed is set, print one augmented element in two epochs before trusting that augmentation varies.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-data.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_data.py` (which sets `tf.random.set_seed(7)` at the top); p20 shuffle and batch order, p21 buffer size, p22 reshuffling, p24 repeat and shuffle order, p28 a cache read partly then fully. [^lab]
- `research/tensorflow/lab-2026-12-16/out-data_random.txt` — same lab run, `probe_data_random.py`: p23 a random `map` before and after `cache`, without a global seed, with `tf.random.set_seed(7)`, and with `tf.random.Generator.from_seed(7)`. [^lab-random]
- `tensorflow/data/data-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [tf.data.Dataset](https://www.tensorflow.org/api_docs/python/tf/data/Dataset?hl=en) — TensorFlow API reference, v2.22.0, 2026 (last updated 2026-12-02). Rank 1. Backs: elements and components, `prefetch` on elements, `shuffle`, `cache`, `repeat` and global state, zip, split leakage, full-size buffer, `map_parallelization`, determinism. [^ds]
- [tf.data: Build TensorFlow input pipelines](https://www.tensorflow.org/guide/data?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-11). Rank 1. Backs: sources and transformations, `batch` constraints, `repeat` and `shuffle` order, buffer cost. [^guide]
- [Better performance with the tf.data API](https://www.tensorflow.org/guide/data_performance?hl=en) — TensorFlow guide, 2026 (v2.22.0 selector, last updated 2026-11-05). Rank 1. Backs: `AUTOTUNE`, `prefetch`, parallel reading, `cache` placement, vectorizing, memory and buffers, split `map`, the sequential baseline. [^perf]
- [Analyze tf.data performance with the TF Profiler](https://www.tensorflow.org/guide/data_performance_analysis?hl=en) — TensorFlow guide, 2022 (last updated 2022-11-16). Rank 1. Backs: `prefetch` at the end as best practice. [^analysis]
- [Performance tips](https://www.tensorflow.org/datasets/performances?hl=en) — TensorFlow Datasets guide, 2023 (last updated 2023-12-13). Rank 1. Backs: batch after shuffle, random maps after `cache` and `batch`, shuffling harm, `shuffle_files`, large datasets not cached. [^tfds]
- [dataset memory cache runs out of memory (issue #27128)](https://github.com/tensorflow/tensorflow/issues/27128) — tensorflow/tensorflow on GitHub, 2019–2020. Rank 6. Backs: Edge cases, the `cache()` memory conflict. [^gh27128]

## Related
- `tensorflow/data/dataset-transformations.md` — every argument and default named here.
- `tensorflow/data/measure-and-tune-an-input-pipeline.md` — measuring the speed side of the order.
- `machine-learning/deep-learning/data-augmentation-and-transfer-learning.md` — what augmentation is for.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeds and nondeterminism in general.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the PyTorch `DataLoader` counterpart.
