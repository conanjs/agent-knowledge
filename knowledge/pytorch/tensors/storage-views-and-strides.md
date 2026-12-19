---
schema: knowledge-doc/v1
type: concept
topic: pytorch/tensors
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0, source tag v2.15.0)", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, tensor, storage, stride, storage-offset, view, contiguous, reshape, memory-format, channels-last, expand, numpy]
derived-from: [pytorch/tensors/tensors-deep-dive.md]
ranked-sources: true
---

# Tensor storage, views and strides in PyTorch

## Summary
**TL;DR:** A PyTorch tensor is a small description (dtype, shape, stride, offset) laid over a flat storage that holds the data ✅[^storage]. View operations such as `view()`, `transpose()`, slicing and `expand()` return a new description of the same data, so a write through one name shows through the other ✅[^views]. `view()` works only when the requested shape fits the existing strides; `reshape()` returns a view when it can and a copy when it cannot ✅[^view].
**Use this when:** you need to know whether an operation copied or shared memory, `view()` fails on a tensor that has the right number of elements, a write to one tensor changed another tensor or a NumPy array, or you are converting a model to channels last.
**Not this doc:** dtypes, devices and what `Tensor.to()` returns → `pytorch/tensors/dtypes-devices-and-type-promotion.md`; broadcasting and in-place arithmetic → `pytorch/tensors/broadcasting-and-in-place-operations.md`; what autograd does with views and in-place writes → `pytorch/autograd/dynamic-graph-and-backward.md`.

## Problem
Tensor code slices, transposes and reshapes on almost every line. If each of those steps copied the data, memory and time would go to copies, so PyTorch lets a tensor be a view of an existing tensor, which avoids the explicit copy ✅[^views]. The saving has a price: which lines share memory is not visible in the code.

- A write through a slice, a `view()` result or a tensor made by `torch.from_numpy` changes the original as well.
- `x[1:3]` shares memory and `x[[1, 2]]` does not, although both select the same two elements.
- `view()` raises an error on a transposed tensor, while `reshape()` on the same tensor succeeds.
- `reshape()` sometimes returns a view and sometimes a copy, so code that writes into its result behaves differently from one input to the next.
- A tensor can keep its shape and still change its layout in memory (channels last).

## Mental model
**Analogy:** the storage is one long shelf of numbered boxes. A tensor is a reading card for that shelf: "start at box 0, a step down one row moves 5 boxes, a step right one column moves 1 box, read 2 rows of 5". A second card over the same shelf is a view: it reads the same boxes in another order, and changing a box through one card changes what every other card reads.

| Term | Plain meaning | What you can look at |
|---|---|---|
| Storage | The shelf: the actual data, a contiguous one-dimensional array of bytes ✅[^storage] | `t.untyped_storage()` returns a `torch.UntypedStorage` ✅[^storage] |
| Shape and dtype (data type) | How many rows and columns the card reads, and how to read one box ✅[^storage] | `t.shape`, `t.dtype` |
| Stride | The step on the shelf for one step in each dimension: the k-th stride is the jump in memory needed to go from one element to the next in the k-th dimension ✅[^attrs] | `t.stride()` |
| Storage offset | The box the card starts at; usually 0 for a newly created tensor ✅[^storage] | `t.storage_offset()` |
| View and base tensor | A second card over the first card's shelf: a view shares the same underlying data with its base tensor ✅[^views] | writing through one and reading the other |
| Contiguous | The card reads the boxes in shelf order. `torch.contiguous_format` is dense, non-overlapping memory with strides in decreasing order ✅[^attrs] | `t.is_contiguous()` |
| Memory format | Which order the card reads in: an object representing the memory format in which a tensor is or will be allocated ✅[^attrs] | `t.is_contiguous(memory_format=torch.channels_last)` |

**Artifact:** the two cards of the Tensor Attributes page, one tensor and its transpose over the same ten numbers ✅[^attrs].

```python
x = torch.tensor([[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]])
x.stride()       # (5, 1): one row down = 5 boxes, one column right = 1 box
x.t().stride()   # (1, 5): the transpose swaps the steps, not the data
```

## How it works
1. **Five components.** A regular tensor is defined by a storage, a dtype, a shape, a stride and an offset. The storage holds the actual data and the rest serves as metadata ✅[^storage]. A `torch.UntypedStorage` is a contiguous, one-dimensional array whose length equals the number of bytes of the tensor, and it is the underlying data container ✅[^storage].
2. **Strides and offset locate the data.** A strided tensor (layout `torch.strided`, the dense layout) is a multi-dimensional, strided view of a storage ✅[^attrs]. `storage_offset()` returns the tensor's offset in the underlying storage as a number of storage elements, not bytes: for `x = torch.tensor([1, 2, 3, 4, 5])`, `x[3:].storage_offset()` is `3` ✅[^tensordocs].
3. **One storage, many tensors.** A storage is allowed to be shared by multiple tensors: any view of a tensor, obtained through `view()` or some, but not all, kinds of indexing such as integers and slices, points to the same underlying storage as the original tensor ✅[^storage].
4. **View operations change the description only.** Typically an operation returns a new tensor, but the outputs of view operations are views of their inputs. No data movement occurs when creating a view; the view only changes how it interprets the same data, and an edit made in the view is reflected in the base tensor ✅[^views]. The Tensor Views page lists the view operations; the common ones are basic slicing and indexing, `view()`, `view_as()`, `transpose()`, `t()`, `T`, `permute()`, `movedim()`, `squeeze()`, `unsqueeze()`, `expand()`, `expand_as()`, `narrow()`, `select()`, `diagonal()`, `unfold()`, `unflatten()`, `unbind()`, `split()`, `chunk()`, `tensor_split()`, `real`, `imag`, `detach()` and `as_strided()` ✅[^views].
5. **Indexing follows NumPy.** Basic indexing returns views, advanced indexing (indexing with a list or a tensor of positions) returns a copy, and assignment through either kind is in place ✅[^views].
6. **A view can be non-contiguous.** Taking a view of a contiguous tensor can produce a non-contiguous one, `transpose()` being the common example, and the page warns that contiguity might have an implicit performance impact ✅[^views]. `contiguous()` returns the tensor itself when it is already in the specified memory format ✅[^tensordocs], and otherwise a new contiguous tensor made by copying the data ✅[^views].
7. **`view()` needs compatible strides.** `view(*shape)` returns a tensor that shares the data and must have the same number of elements. Each new dimension must either be a subspace of an original dimension, or span original dimensions d … d+k for which `stride[i] = stride[i+1] × size[i+1]` holds for every i from d to d+k−1. Otherwise the tensor cannot be viewed as that shape without copying it, for example via `contiguous()` ✅[^view].
8. **`reshape()` decides for you.** It returns a view if the shapes are compatible and copies otherwise, which the `view()` page describes as equivalent to calling `contiguous()`; that page advises `reshape()` when it is unclear whether a `view()` can be performed ✅[^view]. `reshape()`, `reshape_as()` and `flatten()` can return either a view or a new tensor, and the Tensor Views page says user code shouldn't rely on which one it gets ✅[^views].
9. **`expand()` repeats without storing.** Expanding allocates no new memory: it creates a view in which a dimension of size one is expanded to a larger size by setting its stride to 0 ✅[^expand].
10. **A memory format is a pattern of strides.** `torch.channels_last` is dense, non-overlapping memory with `strides[0] > strides[2] > strides[3] > strides[1] == 1`, the order batch, height, width, channels (NHWC); `torch.channels_last_3d` is the same idea with a depth dimension (NDHWC); `torch.preserve_format`, used by functions like `clone`, copies the input's strides when the input is dense and non-overlapping and otherwise follows `torch.contiguous_format` ✅[^attrs]. Converting changes strides, not shape: `torch.empty(10, 3, 32, 32)` has strides `(3072, 1024, 32, 1)`, and after `x.to(memory_format=torch.channels_last)` the shape is still `torch.Size([10, 3, 32, 32])` while the strides are `(3072, 1, 96, 3)` ✅[^tut-memfmt].
11. **Creating and converting: copy or share.**

| Call | Shares memory with its input? |
|---|---|
| `torch.tensor(data)` | No. It constructs a tensor with no autograd history by copying `data`; for a tensor `t`, `torch.tensor(t)` is equivalent to `t.detach().clone()` ✅[^torchdocs] |
| `torch.as_tensor(data)` | If possible. A tensor that already has the requested dtype and device is returned itself; a tensor with a different dtype or device is copied as if using `data.to(dtype=dtype, device=device)`; a NumPy array with the same dtype and device goes through `torch.from_numpy` ✅[^torchdocs] |
| `torch.from_numpy(ndarray)` | Yes. Modifications to the tensor are reflected in the array and the other way round, and the returned tensor is not resizable ✅[^fromnp] |
| `Tensor.numpy()` with `force=False`, the default | Yes. The conversion is performed only if the tensor is on the CPU (central processing unit), does not require grad, does not have its conjugate bit set and has a dtype and layout NumPy supports; the array and the tensor then share their storage ✅[^tensordocs] |
| `Tensor.to(...)` | Only when nothing has to change: see `pytorch/tensors/dtypes-devices-and-type-promotion.md` |

## Worked example
One run of the lab script `p01_tensors.py` on PyTorch 2.15.0+cpu, with what it printed ✅[^lab]. The script cuts long messages at a fixed length, so one message below ends mid-word.

| Step in the script | Printed | Reading |
|---|---|---|
| `a = torch.arange(6.)`, `v = a.view(2, 3)`, `v[0, 0] = 100.` | `a[0] after writing through view: 100.0` and `same data pointer: True` | The write through the view reached the base tensor (How it works, step 4) |
| `m = torch.arange(6.).reshape(2, 3)`, `t = m.t()` | `m.stride (3, 1) t.stride (1, 3)` | The transpose printed the same two steps in the other order |
| `t.is_contiguous()` | `t.is_contiguous False` | A view of a contiguous tensor that is not contiguous (step 6) |
| `t.view(6)` | `t.view(6) RuntimeError: view size is not compatible with input tensor's size and stride (at least one dimension spans across two conti` | The requested dimension spans both original dimensions, and with strides `(1, 3)` and sizes `(3, 2)` the condition of step 7 would need 1 = 3 × 2 |
| `r = t.reshape(6)`, compare `data_ptr()` | `reshape of non-contiguous copies: True` | `reshape()` copied where `view()` refused (step 8) |
| `r2 = m.reshape(6)`, compare `data_ptr()` | `reshape of contiguous is a view: True` | The same call on the contiguous tensor shared memory |
| `b = torch.arange(5.)`; `s = b[1:3]; s[0] = -1.`; `f = b[[1, 2]]; f[0] = -99.` | `b after slice write and fancy-index write: [0.0, -1.0, 2.0, 3.0, 4.0]` | The write through the slice reached `b`; the write through the list-indexed copy did not (step 5) |
| `n = np.zeros(3, dtype=np.float32)`; `tn = torch.from_numpy(n); tn[0] = 7`; `tc = torch.tensor(n); tc[1] = 9` | `numpy after from_numpy write and torch.tensor write: [7.0, 0.0, 0.0]` | The `from_numpy` tensor wrote into the array; the `torch.tensor` copy did not (step 11) |

**From an index to a box: an observation, not a documented formula.** No page read for this doc writes out how an index becomes a position in the storage. Two observations fit one reading, position = offset + Σ index_k × stride_k:

- For a 3×3 tensor, the `torch.as_strided` docstring prints `[[0.9039, 1.0795], [0.6291, 0.1586]]` for size `(2, 2)`, stride `(1, 2)` and no offset, and `[[0.6291, 0.1586], [1.0795, 2.1939]]` with storage offset 1 ✅[^torchdocs]. A standard-library script (it does not import `torch`) that applies that arithmetic to the docstring's nine values, stored row by row, printed the same two results ✅[^probe-02].
- In the lab run, the 2×3 tensor printed strides `(3, 1)` and its transpose `(1, 3)` ✅[^lab], which is what that reading gives for six numbers stored row by row and then read with rows and columns swapped.

Neither observation is a statement about PyTorch's implementation.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `view()` after `transpose()` or `t()` | In the lab run it raised a `RuntimeError` that begins "view size is not compatible with input tensor's size and stride" ✅[^lab] | The stride condition of step 7 is not met; the page's ways out are `reshape()`, or `contiguous()` first ✅[^view] |
| Writing into the result of `reshape()` | The write may or may not reach the source. In the lab run the reshape of a contiguous tensor shared its data pointer and the reshape of a transposed tensor did not ✅[^lab] | When `reshape()` returns a view, any change made to the source tensor is reflected in the view "unless you clone() it" ✅[^tut-deeper]; user code shouldn't rely on which one it gets ✅[^views] |
| Writing into an `expand()`ed tensor | In-place operations, especially vectorized ones, may result in incorrect behaviour; the page says to clone the tensor first ✅[^expand] | More than one element of an expanded tensor may refer to a single memory location ✅[^expand] |
| An operation on an expanded view | May still allocate memory if it needs to materialize the expanded values; changing dtype after `expand()` can allocate memory for the full expanded shape ✅[^expand] | The stride-0 view stores each value once |
| `torch.as_strided` with hand-written strides | The view must refer only to elements within the tensor's storage or a runtime error is thrown; if the view is "overlapped", the behaviour of in-place operations on it is undefined and might not throw ✅[^torchdocs] | The docstring says to prefer other view functions such as `view()` or `expand()` ✅[^torchdocs] |
| Reading `storage_offset()` as bytes | It counts storage elements, not bytes ✅[^tensordocs] | The storage itself is described as an array of bytes ✅[^storage], so a count of elements is not a count of bytes |
| Comparing `data_ptr()` values to test sharing | The storage page says two tensors with the same data storage have the same storage `data_ptr` in regular settings, but gives no guarantee that `Tensor.data_ptr()` and `UntypedStorage.data_ptr()` match ✅[^storage] | The lab script compared `Tensor.data_ptr()` of two tensors that start at the same element ✅[^lab]; a view that starts elsewhere in the same storage is outside what that run shows |
| `contiguous(memory_format=torch.channels_last)` on a tensor with one channel | For a 4-dimensional tensor of size N, C, H, W with C == 1, or with H == 1 and W == 1, the call is a no-op that does not update the stride, while `to(memory_format=...)` restrides the size-1 dimensions; `torch.empty(4, 1, 4, 4)` reports `True` for both `channels_last` and `contiguous_format` ✅[^tut-memfmt] | The memory format of such a tensor is ambiguous, so it already counts as contiguous in the requested format ✅[^tut-memfmt] |
| "Channels last is implemented for 4D NCHW Tensors only" (4D = 4-dimensional; NCHW = batch, channels, height, width) | The tutorial says so ✅[^tut-memfmt] | Read it as a statement about `torch.channels_last`: the Tensor Attributes page also defines `torch.channels_last_3d` for NDHWC ✅[^attrs] |
| `view(torch.bool)` on bytes | It reinterprets the bytes without converting them; a `torch.bool` tensor must only contain the byte values 0 and 1, and any other byte makes the behaviour of operations on it undefined (eager mode and `torch.compile()` may give different results) ✅[^view] | To convert values, the page says to use `bool()` or `self != 0` ✅[^view] |
| `torch.from_numpy` on a read-only array | Writing to the resulting tensor is not supported and results in undefined behaviour ✅[^fromnp] | The tensor and the array share the same memory ✅[^fromnp] |
| `torch.as_tensor(array, device=torch.device('cuda'))` | In the docstring's example, `t[0] = -1` leaves the array at `[1, 2, 3]`, where the same write without `device` changes it to `[-1, 2, 3]` ✅[^torchdocs] | Sharing happens only "if possible"; a different dtype or device means a copy ✅[^torchdocs] |
| `Tensor.numpy()` on a tensor that requires grad or is not on the CPU | With `force=False` the conversion is not performed; `force=True` is equivalent to `t.detach().cpu().resolve_conj().resolve_neg().numpy()`, and the array then may be a copy ✅[^tensordocs] | Sharing needs a CPU tensor with no grad requirement ✅[^tensordocs] |
| `Tensor.storage` in old code | The `torch.Tensor` page says it returns the underlying `TypedStorage` ✅[^tensor] | Typed storage classes are deprecated and "should be avoided"; all storage classes except `torch.UntypedStorage` will be removed in the future ✅[^storage]. New code uses `untyped_storage()` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `view()` | Whenever it returns, the result shares the data with the original ✅[^view] | Raises when the strides do not fit, as on the transpose in the lab run ✅[^lab] |
| `reshape()` | Works on any layout: a view if the shapes are compatible, a copy otherwise ✅[^view] | You cannot rely on whether the result shares memory ✅[^views] |
| `contiguous()` then `view()` | The copy is visible in the code; no copy at all if the tensor is already contiguous ✅[^tensordocs] | One more call |
| `clone()` of a view | An independent tensor, so later writes do not reach the base ✅[^tut-deeper] | The copy that views exist to avoid ✅[^views] |
| `torch.from_numpy` | The tensor uses the array's memory ✅[^fromnp] | Tensor and array change together ✅[^fromnp] |
| `torch.tensor(data)` | Always an independent copy ✅[^torchdocs] | The copy |
| Channels last for vision models | The tutorial reports gains of 8%–35% for its listed models on Volta devices and 26%–76% on Intel Xeon Ice Lake (or newer) CPUs ✅[^tut-memfmt] | Not uniform: a PyTorch blog post measured resnet34 on an Intel Core i9 CPU at 1.671 s contiguous against 1.668 s channels last for the TorchScripted model, and 0.571 s against 0.461 s for the mobile-optimized model ✅[^blog-memfmt]. The tutorial's recipe is to convert the model once, after initialization or loading, and every input, both with `to(memory_format=torch.channels_last)` ✅[^tut-memfmt] |

## Takeaways
- Treat the result of slicing, `view()`, `transpose()`, `expand()`, `torch.from_numpy` and `Tensor.numpy()` as another name for the same data; `clone()` before writing if the original must stay unchanged. [rule-candidate]
- Use `reshape()` when the layout is unknown, and never write code whose result depends on whether `reshape()` or `flatten()` copied. [rule-candidate]
- Clone an `expand()`ed tensor before writing into it.
- Convert to channels last with `to(memory_format=torch.channels_last)`, not with `contiguous(memory_format=...)`.
- Use `untyped_storage()`; the typed storage classes are deprecated.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p01_tensors.txt` holds this run. [^lab]
- `research/pytorch/tensors-2026-12-16/probes/probe-02.py` — standard-library script of the deep dive's research run (python3 in image linlab:1, run 2026-12-16, no `torch` import); prints the contiguous and channels-last stride tuples and both `as_strided` results. [^probe-02]
- [torch.Tensor](https://docs.pytorch.org/docs/2.15/tensors.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: `Tensor.storage` returning TypedStorage. [^tensor]
- [Tensor Attributes](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: strides and the stride example, the strided layout, memory formats. [^attrs]
- [torch.Storage](https://docs.pytorch.org/docs/2.15/storage.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: tensor components, UntypedStorage, shared storage, `data_ptr`, typed storage deprecation. [^storage]
- [Tensor Views](https://docs.pytorch.org/docs/2.15/tensor_view.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: views and base tensor, view-op list, indexing, contiguity, reshape/flatten behaviour. [^views]
- [torch.Tensor.view](https://docs.pytorch.org/docs/2.15/generated/torch.Tensor.view.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: view stride condition, reshape advice, bool reinterpretation. [^view]
- [torch.Tensor.expand](https://docs.pytorch.org/docs/2.15/generated/torch.Tensor.expand.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: stride-0 expansion, memory note, in-place warning. [^expand]
- [torch.from_numpy](https://docs.pytorch.org/docs/2.15/generated/torch.from_numpy.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: shared memory, not resizable, read-only arrays. [^fromnp]
- [torch/_torch_docs.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/_torch_docs.py) — PyTorch source, 2026. Rank 1. Backs: `as_strided`, `as_tensor` and `torch.tensor` docstrings. [^torchdocs]
- [torch/_tensor_docs.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/_tensor_docs.py) — PyTorch source, 2026. Rank 1. Backs: `contiguous`, `numpy` and `storage_offset` docstrings. [^tensordocs]
- [Introduction to PyTorch Tensors](https://docs.pytorch.org/tutorials/beginner/introyt/tensors_deeper_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: the reshape view note and `clone()`. [^tut-deeper]
- [Channels Last Memory Format in PyTorch](https://docs.pytorch.org/tutorials/intermediate/memory_format_tutorial.html) — PyTorch Tutorials 2.15.0, 2025. Rank 1. Backs: channels-last strides, `to` vs `contiguous`, conversion steps, measured gains. [^tut-memfmt]
- [Efficient PyTorch: Tensor Memory Format Matters](https://pytorch.org/blog/tensor-memory-format-matters/) — PyTorch blog (Dhruv Matani, Suraj Subramanian), 2021. Rank 4. Backs: CPU timings for channels last. [^blog-memfmt]

## Related
- `pytorch/tensors/dtypes-devices-and-type-promotion.md` — dtypes, devices, and when `Tensor.to()` returns the same tensor.
- `pytorch/tensors/broadcasting-and-in-place-operations.md` — broadcasting, in-place arithmetic and the shape bug in losses.
- `pytorch/tensors/tensors-deep-dive.md` — the judged deep dive this doc was distilled from.
- `pytorch/autograd/dynamic-graph-and-backward.md` — the in-place checks autograd applies to views and leaves.
- `pytorch/devices-and-speed/cuda-semantics-and-memory.md` — tensors on accelerators.
- `performance/hardware/memory-hierarchy-and-caches.md` — why reading memory in order, and channels last, can be faster.
- `machine-learning/deep-learning/convolutional-networks.md` — the image tensors that channels last reorders.
