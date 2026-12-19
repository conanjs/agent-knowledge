---
schema: deep-dive/v1
topic: pytorch
status: draft
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0, source tag v2.15.0; read 2026-12-16)"]
last-updated: 2026-12-16
synthesized-into: []
tags: [pytorch, tensor, storage, stride, view, contiguous, memory-format, channels-last, dtype, type-promotion, device, broadcasting, in-place, numpy]
ranked-sources: true
---

# PyTorch tensors: storage, views, strides, dtypes, promotion, devices, broadcasting and in-place operations

## Summary
**TL;DR:** A PyTorch tensor is metadata (dtype, shape, stride, offset) laid over a flat storage that holds the data (§1). View operations such as `view()`, `transpose()` and `expand()` give a new tensor over the same data, so an edit through one name shows through the other (§2, §3.2). Mixed-dtype arithmetic promotes by category, and a Python scalar or zero-dimensional tensor only changes the result dtype when it is of a higher category than the dimensioned operands (§3.4). Broadcasting stretches size-1 and missing dimensions without an error, which is how a loss between shapes `(N,)` and `(N, 1)` silently compares every element with every other (§4.3, §6.1).
**Use this when:** you write or review tensor code and need to know whether an operation copies or shares memory, why `view()` fails, what dtype a mixed operation returns, why two tensors "are on different devices", or why a loss or metric has the wrong shape or value.
**Depth:** storage, storage offset, strides, views and contiguity; memory formats (contiguous and channels last); dtypes, default dtype and the three type-promotion rules, with the cast rules for `out=` and in-place results; `torch.device` and cross-device rules; broadcasting and its in-place restriction; copy vs share for `torch.tensor`, `torch.as_tensor`, `torch.from_numpy`, `Tensor.numpy()` and `Tensor.to()`; the misconceptions behind silent shape and dtype bugs. Autograd, CUDA streams, `non_blocking` copies, `torch.compile`, sparse and quantized tensors, `autocast`, saving tensors and `DataLoader` collation are out of scope.

## 1. Mental model

**The problem.** Tensor code reshapes, slices, transposes and mixes types and devices on almost every line. If each of those steps copied the data, memory and time would go to copies. PyTorch avoids many of them: a view tensor shares the underlying data with its base tensor, which "avoids explicit data copy" and allows "fast and memory efficient reshaping, slicing and element-wise operations" ✅[^views].

**The thesis.** A regular tensor is defined by five components: a storage (the actual data, a contiguous one-dimensional array of bytes), a dtype, a shape, a stride (the step needed to move from one element to the next in each dimension) and an offset (where the tensor's data begins in the storage, usually 0 for a new tensor) ✅[^storage]. Everything except the storage is metadata, so several tensors can describe the same bytes in different ways.

**Analogy.** Think of the storage as one long shelf of numbered boxes, and of a tensor as a reading card for that shelf: "start at box 1, move 1 box per row and 2 boxes per column, read 2 rows of 2". A second card over the same shelf (a view) reads the same boxes in another order; changing a box through one card changes what the other card reads. Concrete artifact: `torch.as_strided(x, (2, 2), (1, 2), 1)` is exactly that card, and §3.1 shows which boxes it reads.

**Scope.** This doc covers how a tensor holds data and how dtype, device, broadcasting and in-place rules behave in PyTorch 2.15. How these rules show up in a training loop is in the linked machine-learning docs (see Related).

## 2. Concept architecture

- **Tensor.** A `torch.Tensor` is "a multi-dimensional matrix containing elements of a single data type" ✅[^tensor].
- **Storage.** A `torch.UntypedStorage` is a contiguous, one-dimensional array whose length is the number of bytes of the tensor, and it is the underlying data container; a tensor's storage is reached with `untyped_storage()`, which returns a `torch.UntypedStorage` ✅[^storage]. The older typed storage classes are deprecated (§5.5).
- **Stride and storage offset.** For the dense layout `torch.strided`, strides are a list of integers where the k-th stride is the jump in memory needed to go from one element to the next in the k-th dimension ✅[^attrs]. `storage_offset()` returns the tensor's offset in the underlying storage "in terms of number of storage elements (not bytes)" ✅[^tensordocs].
- **View and base tensor.** A view shares the same underlying data with its base tensor; editing data in the view is reflected in the base tensor ✅[^views].
- **Contiguity and memory format.** A `torch.memory_format` is the memory format in which a tensor is or will be allocated. `torch.contiguous_format` is dense non-overlapping memory with strides in decreasing order; `torch.channels_last` is dense non-overlapping memory with `strides[0] > strides[2] > strides[3] > strides[1] == 1` (NHWC order); `torch.channels_last_3d` is the NDHWC equivalent; `torch.preserve_format`, used by functions like `clone`, copies the input's strides when the input is dense and non-overlapping and otherwise follows `torch.contiguous_format` ✅[^attrs].
- **Dtype categories.** For type promotion, the Tensor Attributes page orders dtype categories as complex > floating > integral > boolean ✅[^attrs]. The Out Notes page calls the same four groups "type kinds" (§3.4).
- **Default dtype.** When PyTorch is initialized its default floating point dtype is `torch.float32`; `set_default_dtype` accepts only floating point dtypes, and the default floating dtype fixes the default complex dtype (float16 → complex32, float32 → complex64, float64 → complex128; bfloat16 raises an exception) ✅[^setdd].
- **Device.** A `torch.device` holds a device type (most commonly "cpu" or "cuda", also "mps", "xpu", "xla" or "meta") and an optional device ordinal, shown as `index` in its repr, e.g. `device(type='cuda', index=0)` ✅[^attrs].
- **Broadcastable.** Two tensors are "broadcastable" when, iterating over the dimension sizes from the trailing dimension, the sizes are equal, one of them is 1, or one of them does not exist ✅[^bcast].
- **In-place operation.** Methods which mutate a tensor are marked with an underscore suffix: `abs_()` computes in place and returns the modified tensor, `abs()` returns the result in a new tensor ✅[^tensor].

## 3. How it works

### 3.1 From an index to a storage element

1. A strided tensor is a multi-dimensional, strided view of a storage. For `x = torch.tensor([[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]])`, `x.stride()` is `(5, 1)` and `x.t().stride()` is `(1, 5)` ✅[^attrs].
2. `torch.as_strided(input, size, stride, storage_offset)` creates a view of an existing tensor with the given size, stride and storage offset. For a 3×3 `x`, the docstring prints `[[0.9039, 1.0795], [0.6291, 0.1586]]` for `torch.as_strided(x, (2, 2), (1, 2))` and `[[0.6291, 0.1586], [1.0795, 2.1939]]` with offset 1 ✅[^torchdocs].
3. No saved page writes the address formula out. A standard-library script that computes element position = offset + Σ index_k × stride_k over the docstring's 3×3 values (stored row by row) reproduces both outputs ✅[^probe-02]. This is an observation of that script run in the harness image `linlab:1`, not a statement of PyTorch's implementation.

### 3.2 Views, `view()` and `reshape()`

1. No data movement occurs when creating a view; the view only changes how it interprets the same data. Taking a view of a contiguous tensor can produce a non-contiguous tensor (`transpose()` is the common example), and contiguity "might have implicit performance impact" ✅[^views].
2. `view(*shape)` returns a tensor that shares the data and must have the same number of elements. Each new dimension must be a subspace of an original dimension, or span original dimensions d … d+k that satisfy `stride[i] = stride[i+1] × size[i+1]` for every i from d to d+k−1. Otherwise the tensor cannot be viewed as that shape without copying it (for example via `contiguous()`); when it is unclear whether `view()` can be performed, "it is advisable to use reshape()", which returns a view if the shapes are compatible and copies otherwise ✅[^view].
3. `expand()` allocates no new memory: it creates a view where a size-1 dimension is expanded to a larger size by setting its stride to 0 ✅[^expand]. Several elements of the expanded tensor then refer to one memory location (§6.4).

### 3.3 Broadcasting

1. If an operation supports broadcasting, its tensor arguments "can be automatically expanded to be of equal sizes (without making copies of the data)" ✅[^bcast].
2. Result size: if the numbers of dimensions differ, prepend 1 to the dimensions of the tensor with fewer dimensions; then each result dimension is the max of the two sizes along that dimension ✅[^bcast].
3. In-place operations do not allow the in-place tensor to change shape as a result of the broadcast ✅[^bcast].

### 3.4 Type promotion

When the dtypes of the inputs to an arithmetic operation (add, sub, div, mul) differ, PyTorch promotes to the minimum dtype that satisfies three rules ✅[^attrs]:

1. If a scalar operand is of a higher category than the tensor operands, promote to a type large enough for all scalar operands of that category.
2. If a zero-dimensional tensor operand has a higher category than the dimensioned operands, promote to a type with enough size and category for all zero-dim operands of that category.
3. If there are no higher-category zero-dim operands, promote to a type with enough size and category for all dimensioned operands.

A Python float scalar has dtype `torch.get_default_dtype()` and a non-boolean Python integer has dtype `torch.int64`, and "unlike numpy, we do not inspect values" ✅[^attrs]. When the output tensor of an arithmetic operation is specified (the page's casting examples are in-place operations such as `float_tensor *= int_tensor`), casting to its dtype is allowed except that an integral output cannot accept a floating point tensor, a boolean output cannot accept a non-boolean tensor, and a non-complex output cannot accept a complex tensor ✅[^attrs]. The Out Notes call the copy into an `out=` tensor a "safe copy": for operations that do not take part in type promotion the device and dtype of source and destination must match, and for promoting operations the destination cannot be a lower "type kind" than the source, the four kinds being boolean, integer, float and complex ✅[^out].

### 3.5 Devices

1. A `torch.device` without an ordinal always means the current device for that type, even after `torch.cuda.set_device()` is called; a tensor built with `'cuda'` is equivalent to `'cuda:X'` with X = `torch.cuda.current_device()` ✅[^attrs].
2. Tensors are never moved automatically between devices; scalar tensors (`tensor.dim()==0`) are the only exception and are transferred from CPU to GPU when needed. A GPU scalar plus a CPU non-scalar fails, because neither transfer happens ✅[^attrs].

### 3.6 Copy or share: creating and converting tensors

1. `torch.tensor(data)` constructs a tensor with no autograd history (a "leaf tensor") by copying `data`, and `torch.tensor(t)` for a tensor `t` is equivalent to `t.detach().clone()` ✅[^torchdocs].
2. `torch.as_tensor(data)` shares data and keeps autograd history if possible: a tensor with the requested dtype and device is returned itself, one with another dtype or device is copied as if using `data.to(dtype=dtype, device=device)`, and a NumPy array with the same dtype and device goes through `torch.from_numpy` ✅[^torchdocs].
3. `torch.from_numpy(ndarray)` returns a tensor that shares memory with the array: modifications to the tensor are reflected in the ndarray and vice versa, and the tensor is not resizable ✅[^fromnp].
4. `Tensor.numpy()` with `force=False` (the default) converts only a tensor that is on the CPU, does not require grad, does not have its conjugate bit set and has a dtype and layout NumPy supports; the ndarray and the tensor then share their storage ✅[^tensordocs].
5. `Tensor.to()` returns `self` when the tensor already has the requested dtype and device; otherwise it returns a copy with the desired dtype and device. With `copy=True`, a new tensor is created even when the tensor already matches ✅[^tensordocs].

## 4. Worked examples

### 4.1 A view that is not contiguous

```python
base = torch.tensor([[0, 1], [2, 3]])
base.is_contiguous()       # True
t = base.transpose(0, 1)   # a view of base, no data moved
t.is_contiguous()          # False
c = t.contiguous()         # copies, because t is not contiguous
```

The Tensor Views page prints `True` for `base` and `False` for the transposed view ✅[^views].

### 4.2 Broadcasting sizes, and the in-place restriction

| `x` shape | `y` shape | `x + y` | `x.add_(y)` |
|---|---|---|---|
| `(5, 1, 4, 1)` | `(3, 1, 1)` | `torch.Size([5, 3, 4, 1])` | n/a |
| `(5, 2, 4, 1)` | `(3, 1, 1)` | `RuntimeError: The size of tensor a (2) must match the size of tensor b (3) at non-singleton dimension 1` | n/a |
| `(5, 3, 4, 1)` | `(3, 1, 1)` | n/a | `torch.Size([5, 3, 4, 1])` |
| `(1, 3, 1)` | `(3, 1, 7)` | n/a | `RuntimeError: The expanded size of the tensor (1) must match the existing size (7) at non-singleton dimension 2.` |

All four rows are the Broadcasting semantics page's own examples ✅[^bcast].

### 4.3 The `(N, 1)` against `(N,)` loss

A model's regression head returns predictions of shape `(N, 1)`; the targets are a vector of shape `(N,)`. By the rules in §3.3, `(N,)` is treated as `(1, N)` and the result is `(N, N)`: every prediction meets every target. The Broadcasting page shows the same effect with `torch.add(torch.ones(4, 1), torch.randn(4))`, which now produces `torch.Size([4, 4])` ✅[^bcast].

```python verify id=probe-01 runtime=python3 expect="stdout:shape=(4, 4) mean=2.5 fixed_shape=(4, 1) fixed=0.0"
# The broadcasting rule of the PyTorch 2.15 notes, written with the standard library only (no torch).
from itertools import product

def broadcast_shape(a, b):
    n = max(len(a), len(b))
    a = (1,) * (n - len(a)) + tuple(a)  # prepend 1s to the shorter shape
    b = (1,) * (n - len(b)) + tuple(b)
    out = []
    for x, y in zip(a, b):
        if x != y and x != 1 and y != 1:
            raise ValueError(f"not broadcastable: {x} vs {y}")
        out.append(max(x, y))
    return tuple(out)

def at(data, shape, idx):
    # element of a row-major tensor at a result index: align on trailing dims, size-1 dims read index 0
    idx = idx[len(idx) - len(shape):]
    pos = 0
    for k, size in zip(idx, shape):
        pos = pos * size + (0 if size == 1 else k)
    return data[pos]

def mse(a, sa, b, sb):
    shape = broadcast_shape(sa, sb)
    errs = [(at(a, sa, i) - at(b, sb, i)) ** 2 for i in product(*(range(n) for n in shape))]
    return shape, sum(errs) / len(errs)

values = [1.0, 2.0, 3.0, 4.0]                           # predictions equal to targets
shape, mean = mse(values, (4, 1), values, (4,))         # prediction (4, 1), target (4,)
fixed_shape, fixed = mse(values, (4, 1), values, (4, 1))  # target unsqueezed to (4, 1)
print(f"shape={shape} mean={mean} fixed_shape={fixed_shape} fixed={fixed}")
```

Run in the harness, this standard-library implementation of the stated rule prints `shape=(4, 4) mean=2.5 fixed_shape=(4, 1) fixed=0.0`: predictions equal to their targets give a mean squared error of 2.5 when a `(4,)` target broadcasts against `(4, 1)` predictions, and 0.0 when the same rule is applied with a `(4, 1)` target ✅[^probe-01]. It shows the arithmetic of the rule, not a run of `torch`. Turning a vector into a column is what `unsqueeze(1)` does: the Introduction to PyTorch Tensors tutorial uses it to turn a 3-element vector into shape `(3, 1)` so that it broadcasts against a `(4, 3, 2)` tensor ✅[^tut-deeper]. §6.1 gives the fix for losses.

### 4.4 Type promotion and casting, from the reference page

```python
int_tensor = torch.ones(1, dtype=torch.int)       # int32, dimensioned
long_tensor = torch.ones(1, dtype=torch.long)
float_tensor = torch.ones(1, dtype=torch.float)
long_zerodim = torch.tensor(1, dtype=torch.long)   # int64, zero-dim
(int_tensor + 5).dtype                       # torch.int32 (5 is int64 but not a higher category)
(int_tensor + long_zerodim).dtype            # torch.int32
torch.add(long_tensor, float_tensor).dtype   # torch.float32
int_tensor *= float_tensor   # RuntimeError: result type can't be cast to the desired output type
```

These results are printed on the Tensor Attributes page ✅[^attrs].

### 4.5 Device-agnostic code

The Introduction to PyTorch Tensors tutorial calls device string constants everywhere "pretty fragile" and creates one device handle instead; it also shows that adding a CPU tensor to one created with `device='cuda'` throws a runtime error ✅[^tut-deeper]:

```python
my_device = (
    torch.accelerator.current_accelerator()
    if torch.accelerator.is_available()
    else torch.device("cpu")
)
print(f"Device: {my_device}")            # the tutorial prints: Device: cuda
x = torch.rand(2, 2, device=my_device)   # created on the device; prints with device='cuda:0'
y = torch.rand(2, 2).to(my_device)       # moved there
```

### 4.6 The NumPy bridge shares memory

`t = torch.ones(5)`, `n = t.numpy()`, then `t.add_(1)`: both `t` and `n` print 2s. In the other direction, `n = np.ones(5)`, `t = torch.from_numpy(n)`, then `np.add(n, 1, out=n)` makes the tensor print `tensor([2., 2., 2., 2., 2.], dtype=torch.float64)` ✅[^tut-basics].

### 4.7 Channels last is a stride change, not a shape change

`x = torch.empty(10, 3, 32, 32)` has strides `(3072, 1024, 32, 1)`; after `x = x.to(memory_format=torch.channels_last)` its shape is still `torch.Size([10, 3, 32, 32])` and its strides are `(3072, 1, 96, 3)` ✅[^tut-memfmt].

```python verify id=probe-02 runtime=python3 expect="stdout:contiguous=(3072, 1024, 32, 1) channels_last=(3072, 1, 96, 3) as_strided0=[[0.9039, 1.0795], [0.6291, 0.1586]] as_strided1=[[0.6291, 0.1586], [1.0795, 2.1939]]"
# Standard library only (no torch): strides of a dense row-major shape, strides of an N,H,W,C memory order
# reported in N,C,H,W dimension order, and the element an index reaches as offset + sum(index_k * stride_k).
def contiguous_strides(shape):
    strides, step = [], 1
    for size in reversed(shape):
        strides.append(step)
        step *= size
    return tuple(reversed(strides))

def channels_last_strides(n, c, h, w):
    return (h * w * c, 1, w * c, c)

# the 3x3 values printed in the torch.as_strided docstring, stored row by row
flat = [0.9039, 0.6291, 1.0795, 0.1586, 2.1939, -0.4900, -0.1909, -0.7503, 1.9355]
def as_strided(size, stride, offset):
    return [[flat[offset + i * stride[0] + j * stride[1]] for j in range(size[1])] for i in range(size[0])]

print(f"contiguous={contiguous_strides((10, 3, 32, 32))} "
      f"channels_last={channels_last_strides(10, 3, 32, 32)} "
      f"as_strided0={as_strided((2, 2), (1, 2), 0)} as_strided1={as_strided((2, 2), (1, 2), 1)}")
```

Run in the harness, this script prints the two stride tuples the tutorial prints and the two `as_strided` results the docstring prints (§3.1) ✅[^tut-memfmt][^torchdocs][^probe-02].

## 5. Reference & invariants

### 5.1 Which operations return a view

- View ops (the Tensor Views page's list, abridged): basic slicing and indexing, `as_strided()`, `detach()`, `diagonal()`, `expand()`, `expand_as()`, `movedim()`, `narrow()`, `permute()`, `select()`, `squeeze()`, `transpose()`, `t()`, `T`, `mT`, `real`, `imag`, `unflatten()`, `unfold()`, `unsqueeze()`, `view()`, `view_as()`, `unbind()`, `split()`, `chunk()`, `tensor_split()` ✅[^views].
- Indexing follows NumPy: basic indexing returns views, advanced indexing returns a copy, and assignment through either kind is in-place ✅[^views].
- `reshape()`, `reshape_as()` and `flatten()` can return either a view or a new tensor, and "user code shouldn't rely on whether it's view or not" ✅[^views].
- `Tensor.contiguous(memory_format=torch.contiguous_format)` returns `self` when the tensor is already in the specified memory format, and otherwise a contiguous tensor with the same data ✅[^tensordocs].

### 5.2 Promotion and casting helpers

| Function | What it returns | Docstring example |
|---|---|---|
| `torch.result_type(t1, t2)` | the dtype an arithmetic operation on the inputs would produce | int32 tensor and `1.0` → `torch.float32`; uint8 tensor and `torch.tensor(1)` → `torch.uint8` |
| `torch.promote_types(t1, t2)` | the dtype with the smallest size and scalar kind that is not smaller nor of lower kind than either input | int32, float32 → `torch.float32`; uint8, long → `torch.long` |
| `torch.can_cast(from_, to)` | whether the conversion is allowed under PyTorch's casting rules | double → float `True`; float → int `False` |

All three rows are from the `torch` docstrings at v2.15.0 ✅[^torchdocs].

### 5.3 The `out=` contract

- An `out` tensor with no elements is resized to the shape, stride and memory format of the result. An `out` tensor of a different shape either raises an error or is resized; that resizing is deprecated and PyTorch is updating its operators to consistently throw an error ✅[^out].
- With a correctly shaped `out` tensor the result is numerically the same as computing and then "safe copying" into it, and its strides and memory format are preserved; `out=` tensors with grad needed are not supported. Many operations do not yet implement this contract correctly ✅[^out].

### 5.4 Devices and conversions

- A `torch.device` can be built from a device string (`'cuda:0'`), from a device type and ordinal (`'cuda', 0`), or from an ordinal alone, which uses the current accelerator type and raises a `RuntimeError` when no accelerator is detected ✅[^attrs].
- Float-to-integer conversion with `to()` truncates the fractional part; if the truncated value cannot fit the target type (for example `torch.inf` to `torch.long`) the behavior is undefined and the result may vary across platforms ✅[^tensordocs].

### 5.5 Storage and NumPy rules

- Typed storage classes are deprecated and "should be avoided"; all storage classes except `torch.UntypedStorage` will be removed in the future ✅[^storage].
- `torch.from_numpy` accepts arrays of dtype `numpy.float64`, `float32`, `float16`, `complex64`, `complex128`, `int64`, `int32`, `int16`, `int8`, `uint8` and `bool`; writing to a tensor created from a read-only NumPy array is not supported and results in undefined behavior ✅[^fromnp].

### 5.6 Channels last in practice

- The Channels Last tutorial suggests sticking with `to` when explicitly converting the memory format of a tensor ✅[^tut-memfmt].
- Convert the model once, after initialization or loading, with `model.to(memory_format=torch.channels_last)`, and convert every input with `input.to(memory_format=torch.channels_last)` ✅[^tut-memfmt].

## 6. Trade-offs, pitfalls & misconceptions

| Situation | Safe choice | Where |
|---|---|---|
| Loss or metric between predictions and targets | make the shapes equal first (`unsqueeze`, `squeeze`), never rely on broadcasting | §4.3, §6.1 |
| Need an independent copy of a view, NumPy-backed tensor or `to()` result | `clone()` or `torch.tensor()` | §3.6, §6.3 |
| Writing into an `expand()`ed tensor | `clone()` first | §6.4 |
| Reshaping a tensor that may be non-contiguous | `reshape()`, or `contiguous()` then `view()` | §3.2, §6.5 |
| In-place or `out=` result of a higher category | out-of-place op, or check `torch.can_cast` | §3.4, §6.6 |
| Arrays from NumPy | convert with `.float()` or `.to(torch.float32)` | §6.8 |
| Code that must run on CPU and accelerators | one device handle passed everywhere | §4.5, §6.9 |
| Converting to channels last | `to(memory_format=...)`, not `contiguous` | §5.6, §6.11 |

### 6.1 Misconception: "a loss between `(N,)` and `(N, 1)` compares element by element"

- **False belief:** `nn.MSELoss()(pred, target)` with `pred` of shape `(N, 1)` and `target` of shape `(N,)` pairs `pred[i]` with `target[i]`.
- **What holds instead:** the shapes are broadcastable, so the comparison has shape `(N, N)` (§3.3, §4.3). In a PyTorch Forums thread, a user with target size `[400]` and input size `[400, 1]` reported a `UserWarning`: "This will likely lead to incorrect results due to broadcasting. Please ensure they have the same size"; the reply says the warning is "most likely" raised by `nn.MSELoss` ✅[^forum-mse].
- **Harm:** the loss is wrong while training keeps running. In the same thread a reply shows `reduction='none'` returning a 4×4 matrix of all pairwise squared differences, and the mean loss coming out as 2.5 for inputs equal to their targets, where it "should be 0." ✅[^forum-mse] The probe in §4.3 reproduces the 2.5 from the broadcasting rule alone ✅[^probe-01].
- **Do instead:** make the shapes equal before the loss. In the thread the fix is `y.unsqueeze(1)`, which gives per-element zeros and a loss of 0; the reply adds that `nn.CrossEntropyLoss` expects a target of shape `[batch_size]` holding class indices, so that target should not be unsqueezed ✅[^forum-mse].

### 6.2 Misconception: "two tensors with the same number of elements combine element by element"

- **What holds instead:** older PyTorch versions viewed such tensors as one-dimensional; with broadcasting, `torch.add(torch.ones(4,1), torch.randn(4))` "would previously produce a Tensor with size: torch.Size([4,1]), but now produces a Tensor with size: torch.Size([4,4])" ✅[^bcast].
- **Harm and what to do:** the deprecated one-dimensional behavior warns only when the tensors are not broadcastable but have the same number of elements; to find the broadcastable cases in your code, set `torch.utils.backcompat.broadcast_warning.enabled` to `True`, which generates a Python warning for them ✅[^bcast].

### 6.3 Misconception: "a view, a `from_numpy` tensor or a `numpy()` array is an independent copy"

- **What holds instead:** all three share memory with their source (§2, §3.6). The Introduction to PyTorch Tensors tutorial shows `numpy_array[1, 1] = 23` appearing in the tensor made by `from_numpy`, and `pytorch_rand[1, 1] = 17` appearing in the array made by `numpy()` ✅[^tut-deeper].
- **Harm:** a write through one name changes data another part of the program reads. When `reshape()` returns a view, "any change made to the source tensor will be reflected in the view on that tensor, unless you clone() it" ✅[^tut-deeper]. The same holds for `Tensor.to()` without `copy=True` and for `torch.as_tensor`, which can return the input itself (§3.6).
- **Do instead:** `clone()` when you need an independent copy, or create with `torch.tensor()`, which copies (§3.6).

### 6.4 Misconception: "an `expand()`ed tensor can be written in place like any other"

- **What holds instead:** more than one element of an expanded tensor may refer to a single memory location, so in-place operations, "especially ones that are vectorized", may result in incorrect behavior; "If you need to write to the tensors, please clone them first." ✅[^expand]
- **Related trade-off:** broadcasting expands arguments without copying (§3.3), but operations on an expanded view may still allocate memory if they need to materialize the expanded values; for example, changing dtype after `expand()` can allocate memory for the full expanded shape ✅[^expand].

### 6.5 Misconception: "`view()` works on any tensor with the right number of elements"

- **What holds instead:** `view()` needs the stride condition of §3.2, which a non-contiguous tensor (for example after `transpose()`, §4.1) may not meet; otherwise the tensor cannot be viewed as that shape without copying.
- **Do instead:** use `reshape()` when unsure, or call `contiguous()` first (§3.2), and do not write code that depends on whether `reshape()` copied (§5.1).

### 6.6 Misconception: "in-place arithmetic promotes the result like the out-of-place version"

- **What holds instead:** the result is cast into the existing tensor's dtype, and a lower category cannot accept a higher one: `int_tensor *= float_tensor`, `bool_tensor *= int_tensor` and `float_tensor *= complex_float_tensor` raise `RuntimeError: result type can't be cast to the desired output type` ✅[^attrs]. The same rule applies to `out=` tensors (§3.4).
- **Do instead:** check with `torch.can_cast` or `torch.result_type` (§5.2), or use the out-of-place operation.

### 6.7 Misconception: "PyTorch picks the dtype from the values, like NumPy, and any int64 operand widens an int32 tensor"

- **What holds instead:** PyTorch does not inspect values, and a Python scalar or zero-dim tensor only matters when it is of a higher category: `int32 tensor + 5` and `int32 tensor + int64 zero-dim tensor` both stay `torch.int32` (§3.4, §4.4).
- **Do instead:** ask `torch.result_type(a, b)` for the result dtype (§5.2).

### 6.8 Misconception: "`torch.from_numpy` gives the default `float32` tensor"

- **What holds instead:** it keeps NumPy's default 64-bit float type: `torch.from_numpy(np.ones((2, 3)))` prints `dtype=torch.float64` ✅[^tut-deeper].
- **Harm and what to do:** in a PyTorch Forums thread, float64 weights from `torch.from_numpy` met a float32 convolution and raised `RuntimeError: Expected object of scalar type Float but got scalar type Double for argument #2 'weight'`; the reply explains that NumPy uses float64 by default and `torch.from_numpy()` "will respect the dtype", and fixes it with `.float()` ✅[^forum-f64].

### 6.9 Misconception: "PyTorch moves a tensor to the right device when needed"

- **What holds instead:** tensors are never moved automatically; only zero-dim tensors move, and only from CPU to GPU (§3.5). Mixing a CPU tensor and a CUDA tensor that are not zero-dim in one computation throws a runtime error (§3.5, §4.5).
- **Do instead:** create one device handle and pass it to every tensor and `.to()` call (§4.5).

### 6.10 Misconception: "`storage_offset()` is a byte offset"

- **What holds instead:** the storage page describes a storage as an array of bytes (§1), but `storage_offset()` counts storage elements, not bytes: for `x = torch.tensor([1, 2, 3, 4, 5])`, `x[3:].storage_offset()` is `3` ✅[^tensordocs].

### 6.11 Misconception: "`contiguous(memory_format=torch.channels_last)` always gives channels-last strides"

- **What holds instead:** for an NCHW tensor with C == 1, or with H == 1 and W == 1, the memory format is ambiguous: `torch.empty(4, 1, 4, 4)` reports `True` for both `channels_last` and `contiguous_format`, so `contiguous` is a no-op that does not update the stride, while `to` restrides the size-1 dimensions ✅[^tut-memfmt].
- **Do instead:** use `to(memory_format=...)` (§5.6).

### 6.12 Misconception: "viewing bytes as `torch.bool` converts them to booleans"

- **What holds instead:** `view(torch.bool)` reinterprets bytes without converting them; a `torch.bool` tensor must only contain the byte values 0 and 1, any other byte makes the behavior of operations undefined (eager mode and `torch.compile()` may differ), and to convert values you use `bool()` or `self != 0` instead ✅[^view].

### 6.13 Trade-off: in-place operations

The Tensors tutorial says in-place operations "save some memory, but can be problematic when computing derivatives because of an immediate loss of history. Hence, their use is discouraged." ✅[^tut-basics] The Introduction to PyTorch Tensors tutorial presents them for element-wise computations where intermediate values can be discarded ✅[^tut-deeper]. Both are Rank 1 and hold under different conditions: the first is about values autograd needs, the second about values nothing reads again.

### 6.14 Trade-off: when channels last pays off

- The Channels Last tutorial reports 8%–35% gains for its listed models on Volta devices and 26%–76% on Intel Xeon Ice Lake (or newer) CPUs ✅[^tut-memfmt].
- A PyTorch blog post (Rank 4) measured on an Intel Core i9 CPU, 20 runs of resnet34: almost no difference for the TorchScripted model (1.671 s contiguous, 1.668 s channels last) and 0.571 s against 0.461 s for the XNNPACK mobile-optimized model ✅[^blog-memfmt]. The gain depends on hardware and backend.
- The tutorial says channels last "is implemented for 4D NCHW Tensors only" ✅[^tut-memfmt]. Read it as a statement about `torch.channels_last`: the Tensor Attributes page (Rank 1) also defines `torch.channels_last_3d` for NDHWC (§2), and the blog post lists ChannelsLast3d for video tensors.

### 6.15 Lookup note: the `torch.Tensor` page still names typed storage

The `torch.Tensor` reference says `Tensor.storage` returns the underlying `TypedStorage` ✅[^tensor]. The storage page's warning settles which one new code uses: typed storage is deprecated and `torch.UntypedStorage`, returned by `untyped_storage()`, will be used in all cases (§2, §5.5).

### 6.16 ⚖️ open conflict: complex dtypes in type promotion

- The Tensor Attributes page says, in its paragraph on scalar operands, "Complex types are not yet supported." ✅[^attrs] (Rank 1)
- The same page's promotion examples show `(complex_float_tensor + complex_double_tensor).dtype` giving `torch.complex128` ✅[^attrs] (Rank 1)

No other saved Rank 1 page settles whether the sentence covers complex scalar operands only or complex promotion in general.

## References

- [torch.Tensor](https://docs.pytorch.org/docs/2.15/tensors.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: tensor definition, underscore suffix, `Tensor.storage` returning TypedStorage. [^tensor]
- [Tensor Attributes](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: dtype categories, type promotion rules and examples, out/in-place casting, `torch.device`, cross-device rule, strides, memory formats. [^attrs]
- [torch.Storage](https://docs.pytorch.org/docs/2.15/storage.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: tensor components, UntypedStorage, typed storage deprecation. [^storage]
- [Tensor Views](https://docs.pytorch.org/docs/2.15/tensor_view.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: views and base tensor, view-op list, indexing, reshape/flatten behaviour. [^views]
- [Broadcasting semantics](https://docs.pytorch.org/docs/2.15/notes/broadcasting.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: broadcastable rule, result size, errors, in-place restriction, backward-compatibility warning. [^bcast]
- [torch.set_default_dtype](https://docs.pytorch.org/docs/2.15/generated/torch.set_default_dtype.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: default float32, default complex dtype. [^setdd]
- [Out Notes](https://docs.pytorch.org/docs/2.15/notes/out.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: `out=` contract, safe copy, type kinds. [^out]
- [torch.Tensor.view](https://docs.pytorch.org/docs/2.15/generated/torch.Tensor.view.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: view stride condition, reshape advice, bool reinterpretation. [^view]
- [torch.Tensor.expand](https://docs.pytorch.org/docs/2.15/generated/torch.Tensor.expand.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: stride-0 expansion, memory note, in-place warning. [^expand]
- [torch.from_numpy](https://docs.pytorch.org/docs/2.15/generated/torch.from_numpy.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: shared memory, not resizable, accepted dtypes, read-only arrays. [^fromnp]
- [torch/_torch_docs.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/_torch_docs.py) — PyTorch source, 2026. Rank 1. Backs: `as_tensor`, `torch.tensor`, `result_type`, `can_cast`, `promote_types` docstrings. [^torchdocs]
- [torch/_tensor_docs.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/_tensor_docs.py) — PyTorch source, 2026. Rank 1. Backs: `contiguous`, `numpy`, `storage_offset`, `to` docstrings. [^tensordocs]
- [Tensors (Learn the Basics)](https://docs.pytorch.org/tutorials/beginner/basics/tensorqs_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: NumPy bridge example, in-place note. [^tut-basics]
- [Introduction to PyTorch Tensors](https://docs.pytorch.org/tutorials/beginner/introyt/tensors_deeper_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: device handle and same-device rule, `unsqueeze` for broadcasting, reshape view note, in-place use, NumPy bridge and float64. [^tut-deeper]
- [Channels Last Memory Format in PyTorch](https://docs.pytorch.org/tutorials/intermediate/memory_format_tutorial.html) — PyTorch Tutorials 2.15.0, 2025. Rank 1. Backs: channels-last strides, `to` vs `contiguous`, conversion steps, measured gains. [^tut-memfmt]
- [Efficient PyTorch: Tensor Memory Format Matters](https://pytorch.org/blog/tensor-memory-format-matters/) — PyTorch blog (Dhruv Matani, Suraj Subramanian), 2021. Rank 4. Backs: CPU timings for channels last. [^blog-memfmt]
- [Multihead architecture for reg. and clf. task: UserWarning: Using a target size …](https://discuss.pytorch.org/t/multihead-architecture-for-reg-and-clf-task-using-a-target-size-torch-size-400-that-is-different-to-the-input-size-torch-size-400-1/155419) — PyTorch Forums, 2022. Rank 6. Backs: MSELoss size warning, the 2.5 loss example, the `unsqueeze(1)` fix and its CrossEntropyLoss exception. [^forum-mse]
- [RuntimeError: Expected object of scalar type Float but got scalar type Double …](https://discuss.pytorch.org/t/runtimeerror-expected-object-of-scalar-type-float-but-got-scalar-type-double-for-argument-2-weight-in-call-to-thnn-conv2d-forward/78661) — PyTorch Forums, 2020. Rank 6. Backs: float64 from `from_numpy` meeting a float32 layer, and the `.float()` fix. [^forum-f64]
- `probes/probe-01.py` — verify, python3 in image linlab:1, kernel 6.18.58.1-microsoft-standard-WSL2, run 2026-12-16, prints `shape=(4, 4) mean=2.5 fixed_shape=(4, 1) fixed=0.0`. [^probe-01]
- `probes/probe-02.py` — verify, python3 in image linlab:1, kernel 6.18.58.1-microsoft-standard-WSL2, run 2026-12-16, prints the contiguous and channels-last stride tuples and both `as_strided` results. [^probe-02]

## Related

- [PyTorch topic index](index.md) — the topic this doc belongs to.
- [Training loop and debugging](../machine-learning/deep-learning/training-loop-and-debugging.md) — where shape bugs in losses and metrics show up.
- [Neural networks and backpropagation](../machine-learning/deep-learning/neural-networks-and-backpropagation.md) — what tensors feed into.
- [Mixed precision and memory saving](../machine-learning/deep-learning/mixed-precision-and-memory-saving.md) — `autocast`, float16 and bfloat16 in training.
- [Reproducibility and determinism](../machine-learning/ml-systems/reproducibility-and-determinism.md) — seeds and deterministic kernels.
- [Binary floating-point formats](../floating-point/binary-formats.md) and [IEEE 754 deep dive](../floating-point/ieee-754-deep-dive.md) — the number formats behind the float dtypes.
- [Memory hierarchy and caches](../performance/hardware/memory-hierarchy-and-caches.md) — why contiguous access and channels last can be faster.
