---
schema: knowledge-doc/v1
type: concept
topic: pytorch/data-loading
status: verified
applies-to: ["PyTorch 2.15 (docs pages titled 2.15, source at tag v2.15.0)", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, torch.utils.data, dataset, iterabledataset, dataloader, sampler, batchsampler, collate_fn, default_collate, batching]
derived-from: [pytorch/data-loading/data-loading-deep-dive.md]
ranked-sources: true
---

# PyTorch datasets, samplers and collation

## Summary
**TL;DR:** A `DataLoader` is a Python iterable over a dataset ✅[^data]. For a map-style dataset (one you index, `dataset[i]`), a sampler produces the indices, a batch sampler groups them, the dataset is read once per index, and `collate_fn` merges the list of samples into one batch ✅[^data]. An iterable-style dataset (one you loop over) fixes its own order and accepts no sampler ✅[^data]. Passing `batch_size=None` with no `batch_sampler` turns automatic batching off: every sample then goes through `collate_fn` on its own ✅[^data].
**Use this when:** you write a custom `Dataset` or `collate_fn`, a batch comes back with a shape or type you did not expect, you must choose between a map-style and an iterable-style dataset, or a constructor call fails with "mutually exclusive".
**Not this doc:** every constructor parameter with its default and the errors it raises → `pytorch/data-loading/dataloader-options.md`; worker processes, per-worker seeds and pinned memory → `pytorch/data-loading/workers-and-pinned-memory.md`; the training loop that consumes the batches → `machine-learning/deep-learning/training-loop-and-debugging.md`.

## Problem
Training code asks for "the next batch", but four separate decisions hide behind that request: which samples come next, how many go together, how one sample is read, and how several samples become one tensor. `DataLoader` answers all four from one constructor call, so when a batch has the wrong shape, a tuple turns into a list, or the constructor rejects two arguments together, it is not obvious which of the four parts is responsible. The confusion grows with iterable-style datasets, where two of the four parts (order and, in practice, shuffling) do not exist in the loader at all.

## Mental model
**Analogy:** a library with closed stacks. The **sampler** writes call slips, one index per slip, in the order the books should be fetched. The **batch sampler** staples the slips into bundles of `batch_size`. The **dataset** is the stacks: hand it one slip, get one book. **`collate_fn`** is the clerk who packs the books of one bundle into a single crate, the batch. An **iterable-style dataset** is a conveyor belt instead of stacks: items arrive in the belt's own order, so call slips are of no use.

**Artifact:** the documentation's own description of the default mode, loading from a map-style dataset with automatic batching ✅[^data]:
```python
for indices in batch_sampler:
    yield collate_fn([dataset[i] for i in indices])
```
What `batch_sampler` yields is plain lists of indices: `list(BatchSampler(SequentialSampler(range(10)), batch_size=3, drop_last=False))` is `[[0, 1, 2], [3, 4, 5], [6, 7, 8], [9]]` in the reference's example ✅[^data].

## How it works
1. **Two kinds of dataset.** A map-style dataset implements `__getitem__()` and `__len__()` and represents a map from indices or keys, possibly non-integral, to samples ✅[^data]. An iterable-style dataset is an instance of a subclass of `IterableDataset` that implements `__iter__()`; it suits cases where random reads are expensive or even improbable, and where the batch size depends on the fetched data ✅[^data]. The beginner tutorial's `CustomImageDataset` is a map-style example: `__init__` reads a comma-separated values (CSV) file of file names and labels with pandas, `__len__` returns the number of label rows, and `__getitem__` joins the image directory with the row's file name, decodes the image, applies the optional transforms and returns `(image, label)` ✅[^tut-basics].
2. **Who decides the order.** For an iterable-style dataset the loading order is entirely controlled by the user-defined iterable; for a map-style dataset, `Sampler` classes specify the sequence of indices or keys ✅[^data]. Neither `sampler` nor `batch_sampler` is compatible with an iterable-style dataset, because such a dataset has no notion of a key or an index ✅[^data].
3. **The constructor builds the sampler chain.** With no `sampler` argument, the v2.15.0 constructor picks `RandomSampler(dataset, generator=generator)` for a map-style dataset when `shuffle` is true and `SequentialSampler(dataset)` otherwise; for an iterable-style dataset it uses a dummy `_InfiniteConstantSampler` ✅[^dl-src]. If `batch_size` is not `None` and no `batch_sampler` was given, it wraps that sampler in `BatchSampler(sampler, batch_size, drop_last)` ✅[^dl-src]. So `batch_size` and `drop_last` are, in the reference's words, essentially used to construct a batch sampler from the sampler ✅[^data].
4. **The sampler classes.** `Sampler` is the base class: a subclass has to provide `__iter__()` and may provide `__len__()` ✅[^data]. `SequentialSampler` samples elements sequentially, always in the same order; `RandomSampler` samples randomly and, without replacement, samples from a shuffled dataset; `BatchSampler` wraps another sampler to yield a mini-batch of indices; `DistributedSampler` restricts loading to a subset of the dataset ✅[^data]. The `sampler` argument can be any iterable with `__len__` implemented, and a custom sampler that yields a list of indices at a time goes in `batch_sampler` ✅[^data].
5. **Automatic batching (the default).** When `batch_size` (default 1) is not `None`, the loader yields batched samples, whose tensors have one dimension as the batch dimension, usually the first ✅[^data]. From a map-style dataset this is roughly the loop in the Mental model; from an iterable-style dataset it is roughly `yield collate_fn([next(dataset_iter) for _ in indices])` for each `indices` of the batch sampler ✅[^data]. With `DataLoader(training_data, batch_size=64, shuffle=True)` over FashionMNIST, the tutorial's `next(iter(train_dataloader))` printed `torch.Size([64, 1, 28, 28])` for the features and `torch.Size([64])` for the labels ✅[^tut-basics].
6. **Turning automatic batching off.** When both `batch_size` and `batch_sampler` are `None`, automatic batching is disabled and each sample obtained from the dataset is processed with `collate_fn` ✅[^data]. Loading is then roughly `for index in sampler: yield collate_fn(dataset[index])` for a map-style dataset and `for data in iter(dataset): yield collate_fn(data)` for an iterable-style one ✅[^data]. The reference names the cases for it: reading already-batched data in bulk is cheaper, the batch size depends on the data, or the program works on individual samples ✅[^data].
7. **Which `collate_fn` runs by default.** When `collate_fn` is `None`, the constructor uses `default_collate` under automatic batching and `default_convert` otherwise ✅[^dl-src]. `default_convert` only converts NumPy arrays into tensors and leaves everything else untouched ✅[^data].
8. **What `default_collate` does.** It always prepends a new dimension as the batch dimension, converts NumPy arrays and Python numerical values into tensors, and preserves the data structure: a batch of dictionaries becomes one dictionary with the same keys and batched tensors as values, or lists where the values cannot be converted ✅[^data]. By element type: `torch.Tensor` gives a `torch.Tensor` with an added outer dimension; NumPy arrays, `float` and `int` give a `torch.Tensor`; `str` and `bytes` are left unchanged; a `Mapping`, `NamedTuple` or `Sequence` is collated key by key, field by field or position by position ✅[^data]. The type table is in `pytorch/data-loading/dataloader-options.md`.
9. **A custom `collate_fn`.** Under automatic batching it is called with a list of samples and is expected to return the batch; with batching disabled it is called with each individual sample ✅[^data]. The reference lists what a custom one is for: collating along a dimension other than the first, padding sequences of various lengths, or adding support for custom data types ✅[^data].
10. **Repeatable order.** The `generator` argument, if not `None`, is the random number generator (RNG) that `RandomSampler` uses to generate random indexes ✅[^data]. In the lab run (Windows, default start method `spawn`, no worker processes), two loaders built with `shuffle=True` and a fresh `torch.Generator` seeded with `manual_seed(0)` printed the same order twice ✅[^lab] (Worked example, step 1).

## Worked example
One run of the lab script `p04_data.py`, four steps along the chain. The lab ran on Windows, where the default start method for worker processes is `spawn`; these four steps use no workers (`num_workers=0`).

**Step 1: the sampler decides the order.** `DataLoader(range(8), shuffle=True, generator=g, batch_size=None)` with `g = torch.Generator(); g.manual_seed(0)`, built twice. `range(8)` supports indexing and `len`, the two protocols of a map-style dataset; `batch_size=None` turns batching off, so each item comes back alone. The run printed ✅[^lab]:
```
[5, 3, 1, 7, 2, 6, 4, 0] [5, 3, 1, 7, 2, 6, 4, 0]
```

**Step 2: the batch sampler groups indices.** `len(DataLoader(range(10), batch_size=4))` printed `3`, and with `drop_last=True` it printed `2` ✅[^lab]. Ten items in groups of four are 4 + 4 + 2: three batches, or two once the incomplete last one is dropped, which is what `drop_last=True` does when the dataset size is not divisible by the batch size ✅[^data].

**Step 3: `default_collate` merges samples.** The batch was two dictionaries, `{"x": torch.ones(2), "y": 1, "name": "a"}` and `{"x": torch.zeros(2), "y": 0, "name": "b"}`. The script printed each value's shape, or the value itself when it was not a tensor ✅[^lab]:
```
default_collate dict -> {'x': (2, 2), 'y': (2,), 'name': ['a', 'b']}
```
The two length-2 tensors were stacked into shape `(2, 2)`, the two integers became a tensor of shape `(2,)`, and the two strings stayed a list of strings, as the type rules in How it works step 8 say.

**Step 4: samples of different sizes do not stack.** `default_collate([torch.ones(2), torch.ones(3)])` raised a `RuntimeError`; the script printed the first 80 characters of its message ✅[^lab]:
```
ragged batch RuntimeError: stack expects each tensor to be equal size, but got [2] at entry 0 and [3] at en
```
The v2.15.0 tensor collation function calls `torch.stack(batch, 0, out=out)` ✅[^collate-src], so a batch whose tensors differ in size needs a custom `collate_fn` that pads them first.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A sample is a tuple, for example `(image, label)` | The batch comes back as a **list** of two tensors: `default_collate([(0, 1), (2, 3)])` is `[tensor([0, 2]), tensor([1, 3])]` in the reference's example ✅[^data] | The reference's prose says the structure is preserved for tuples too ✅[^data], but the v2.15.0 code returns a list for a tuple and marks the line as backwards compatibility ✅[^collate-src]. Both are Rank 1; the source code and the page's own example agree, so unpacking `for x, y in loader` works while `isinstance(batch, tuple)` does not |
| Samples are sequences of different lengths | `RuntimeError("each element in list of batch should be of equal size")` ✅[^collate-src] | The v2.15.0 `collate` checks that every element of a `Sequence` batch has the same length ✅[^collate-src] |
| Samples contain Python floats | The batch is a `float64` tensor ✅[^collate-src] | The v2.15.0 float collation calls `torch.tensor(batch, dtype=torch.float64)` ✅[^collate-src] |
| `shuffle=True` with an iterable-style dataset | For an `IterableDataset` that is not an `IterDataPipe` (PyTorch's data-pipe kind of iterable-style dataset, which the constructor handles in its own branch), a `shuffle` other than `False` or `None` raises `ValueError` ("expected unspecified shuffle option"); for an `IterDataPipe`, a `shuffle` that is not `None` is applied to the pipe through `apply_shuffle_settings` instead ✅[^dl-src] | The order of an iterable-style dataset is controlled by the iterable itself ✅[^data] |
| `sampler` or `batch_sampler` with an `IterableDataset` | `ValueError` ("expected unspecified sampler option", or "batch_sampler option") ✅[^dl-src] | Such a dataset has no notion of a key or an index ✅[^data] |
| `sampler` together with `shuffle=True` | `ValueError("sampler option is mutually exclusive with shuffle")` ✅[^dl-src] | A given sampler already fixes the order; if `sampler` is specified, `shuffle` must not be ✅[^data] |
| `batch_sampler` together with `batch_size` other than 1, `shuffle`, `sampler` or `drop_last` | `ValueError` naming the four options as mutually exclusive ✅[^dl-src] | A batch sampler already decides the order and the grouping ✅[^data] |
| `batch_size=None` with `drop_last=True` | `ValueError`: the option disables automatic batching and is mutually exclusive with `drop_last` ✅[^dl-src] | With no batches there is no last batch to drop |
| Keys that are not integers (for example strings) | A custom sampler must be provided ✅[^data] | By default `DataLoader` constructs an index sampler that yields integral indices ✅[^data] |
| `len(dataloader)` over an `IterableDataset` | An estimate based on `len(dataset) / batch_size`, rounded according to `drop_last`; it can be inaccurate when sharding (splitting the data so that each worker reads a different part) leaves several workers with incomplete last batches ✅[^data] | For a map-style dataset the length is based on the length of the sampler used; for an iterable one PyTorch trusts the dataset code ✅[^data] |
| A batch has unexpected dimensions or type | The `collate_fn` is the part the reference points to: "you may want to check your `collate_fn`" ✅[^data] | It is the last step of the chain and builds the batch from the list of samples ✅[^data] |
| ⚖️ open conflict: which methods a custom `Dataset` must implement | The beginner tutorial (Rank 1) says a custom Dataset class must implement three functions, `__init__`, `__len__` and `__getitem__` ✅[^tut-basics]. The reference (Rank 1) says all subclasses should overwrite `__getitem__()` and could optionally overwrite `__len__()` ✅[^data] | No Rank 1 source settles it. The reference adds that many `Sampler` implementations and the default options of `DataLoader` expect `__len__()` ✅[^data] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Map-style dataset | A sampler controls the order, so `shuffle`, a custom `sampler` or a `batch_sampler` can be used ✅[^data] | Needs random access: one `dataset[i]` call per index |
| Iterable-style dataset | Suits data where random reads are expensive or improbable, such as a stream from a database, a remote server or logs; allows chunk reading and a data-dependent batch size ✅[^data] | No `sampler` or `batch_sampler` ✅[^data]; with several workers every worker gets a replica, so naive loading often duplicates data ✅[^data] (see `pytorch/data-loading/workers-and-pinned-memory.md`) |
| Automatic batching with `default_collate` | Nothing to write for samples made of tensors, arrays, numbers, strings, mappings and sequences ✅[^data] | Samples must have equal sizes; tuples become lists ✅[^collate-src] |
| A custom `collate_fn` | Padding, another batch dimension, custom types ✅[^data] | Code to write and test; with worker processes it runs in the worker ✅[^data] |
| `batch_size=None` (batching in the dataset) | Bulk reads straight from the source; the dataset decides the batch size ✅[^data] | `drop_last` cannot be used ✅[^dl-src]; the dataset code owns the batching |
| Implementing `__getitems__()` on the dataset | An optional method that takes the list of indices of a batch and returns the list of samples, for faster batched loading ✅[^data] | One more method to keep consistent with `__getitem__()` |

## Takeaways
- Read a wrong batch shape from the end of the chain backwards: `collate_fn` first, then the dataset's return value, then the sampler.
- Return samples of equal size, or write a `collate_fn` that pads; `default_collate` stacks and does not pad. [rule-candidate]
- Do not rely on a batch being a tuple: with tuple samples `default_collate` returns a list.
- Give `__len__()` to every map-style dataset: the default samplers call it.
- Pass a seeded `torch.Generator` as `generator` when the shuffle order must repeat. [rule-candidate]
- Use `batch_size=None` when the dataset already yields whole batches.

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p04_data.txt` holds this run. [^lab]
- [torch.utils.data — PyTorch 2.15 documentation](https://docs.pytorch.org/docs/2.15/data.html) — PyTorch Foundation, 2026. Rank 1. Backs: dataset kinds, samplers, automatic batching and how to disable it, `collate_fn`, `default_collate` and `default_convert`, `generator`, `drop_last`, `len(dataloader)`, the `Dataset` class text. [^data]
- [torch/utils/data/dataloader.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/dataloader.py) — PyTorch, 2026. Rank 1. Backs: default samplers, the `BatchSampler` wrap, default collate function, the constructor's `ValueError` cases. [^dl-src]
- [torch/utils/data/_utils/collate.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/_utils/collate.py) — PyTorch, 2026. Rank 1. Backs: tuple-to-list, equal-length check, `float64`, stacking tensors. [^collate-src]
- [Datasets & DataLoaders](https://docs.pytorch.org/tutorials/beginner/basics/data_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: `CustomImageDataset`, the FashionMNIST batch shapes, the three-method statement. [^tut-basics]

## Related
- `pytorch/data-loading/dataloader-options.md` — every `DataLoader` parameter, its default and the errors the constructor raises.
- `pytorch/data-loading/workers-and-pinned-memory.md` — worker processes, per-worker seeds, duplicated iterable datasets, pinned memory.
- `pytorch/data-loading/data-loading-deep-dive.md` — the full investigation this doc was distilled from.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — the training loop that consumes the batches.
- `machine-learning/deep-learning/distributed-training.md` — `DistributedSampler` in multi-process training.
- `machine-learning/deep-learning/data-augmentation-and-transfer-learning.md` — the transforms a dataset applies per sample.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — seeding in general.
