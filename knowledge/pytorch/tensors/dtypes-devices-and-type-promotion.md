---
schema: knowledge-doc/v1
type: reference
topic: pytorch/tensors
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0, source tag v2.15.0)", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, dtype, default-dtype, type-promotion, result_type, can_cast, promote_types, out, in-place, device, tensor-to, numpy]
derived-from: [pytorch/tensors/tensors-deep-dive.md]
ranked-sources: true
---

# PyTorch dtypes, devices and type promotion

## Summary
**TL;DR:** Every tensor has a dtype (data type) and a device ✅[^attrs]. When the dtypes of the inputs to an arithmetic operation differ, PyTorch promotes by category (complex > floating > integral > boolean), and next to dimensioned tensors a Python number or a zero-dimensional tensor changes the result dtype only when it is of a higher category than they are ✅[^attrs]. An in-place or `out=` result is cast into the existing tensor, which cannot accept a higher category ✅[^attrs]. Tensors are never moved between devices automatically; the only exception is a zero-dimensional tensor, which is transferred from the CPU (central processing unit) to the GPU (graphics processing unit) when needed ✅[^attrs].
**Use this when:** you need the dtype of a mixed operation, an in-place operation fails with "result type can't be cast to the desired output type", a layer reports Float against Double, two tensors are on different devices, or you need to know whether `Tensor.to()` made a copy.
**Not this doc:** how a tensor shares memory with views and NumPy arrays → `pytorch/tensors/storage-views-and-strides.md`; broadcasting of shapes → `pytorch/tensors/broadcasting-and-in-place-operations.md`; CUDA memory, streams and `non_blocking` copies → `pytorch/devices-and-speed/cuda-semantics-and-memory.md`; `autocast` → `pytorch/devices-and-speed/use-automatic-mixed-precision.md`.

## Scope
The dtypes of PyTorch 2.15, the default dtypes, the rules that pick the dtype of a mixed arithmetic operation, what an in-place operation or an `out=` argument may cast, `torch.device`, the cross-device rule, and what `Tensor.to()` returns. The tables come from the Tensor Attributes page, the Out Notes, the `torch.set_default_dtype` page and the docstrings in the source at tag v2.15.0 [^attrs][^out][^setdd][^torchdocs][^tensordocs].

Terms used in the tables:

| Term | Plain meaning | Concrete artifact |
|---|---|---|
| dtype | The label on a container that says what kind of number each slot holds and how wide it is: an object that represents the data type of a tensor ✅[^attrs] | `torch.float32` |
| Category | A rung on a four-rung ladder; a result may climb to a higher rung but an existing tensor cannot be filled from a higher one. The order is complex > floating > integral > boolean ✅[^attrs]. The Out Notes call the same four groups "type kinds": boolean, integer, float and complex, in that order ✅[^out] | `torch.int32` is integral, `torch.float16` is floating |
| Type promotion | Choosing one dtype for the result when the inputs' dtypes differ, like converting two measurements to a common unit before adding them ✅[^attrs] | `torch.add(long_tensor, float_tensor).dtype` is `torch.float32` ✅[^attrs] |
| Zero-dimensional tensor | A tensor that holds one number and has no dimensions (`tensor.dim() == 0`) ✅[^attrs] | `torch.tensor(1, dtype=torch.long)` |
| Dimensioned tensor | Any tensor with at least one dimension | `torch.ones(1, dtype=torch.int)` |
| Device | The place whose memory holds the tensor's data, like the warehouse a pallet is stored in: an object representing the device on which a tensor is or will be allocated ✅[^attrs] | `torch.device('cuda:0')` prints `device(type='cuda', index=0)` ✅[^attrs] |
| Device ordinal | The number that picks one device of a type; it is shown as `index` ✅[^attrs] | the `0` in `'cuda:0'` |

Not covered: `torch.layout`, sparse and quantized tensors, the `view(dtype)` reinterpretation rules beyond `torch.bool` (see the storage doc), and promotion for shell dtypes, which the page says is not defined ✅[^attrs].

## Catalog

### Floating point and complex dtypes
All rows ✅[^attrs].

| dtype | Alias | Description |
|---|---|---|
| `torch.float32` | `torch.float` | 32-bit floating point (IEEE 754) |
| `torch.float64` | `torch.double` | 64-bit floating point (IEEE 754) |
| `torch.float16` | `torch.half` | 16-bit floating point (IEEE 754), sign-exponent-mantissa bits 1-5-10 |
| `torch.bfloat16` | none | 16-bit floating point, sometimes called Brain floating point, sign-exponent-mantissa bits 1-8-7 |
| `torch.complex32` | `torch.chalf` | 32-bit complex with two float16 components |
| `torch.complex64` | `torch.cfloat` | 64-bit complex with two float32 components |
| `torch.complex128` | `torch.cdouble` | 128-bit complex with two float64 components |
| `torch.bcomplex32`, `torch.float8_e4m3fn`, `torch.float8_e5m2`, `torch.float8_e4m3fnuz`, `torch.float8_e5m2fnuz`, `torch.float8_e8m0fnu`, `torch.float4_e2m1fn_x2` | none | Shell dtypes: specialized dtypes with limited operation and backend support. `bcomplex32` is a 32-bit complex with two bfloat16 components, the `float8_*` dtypes are 8-bit floating point formats, and `float4_e2m1fn_x2` is a packed 4-bit floating point format |

### Integer and boolean dtypes
All rows ✅[^attrs].

| dtype | Alias | Description |
|---|---|---|
| `torch.uint8` | none | 8-bit integer (unsigned) |
| `torch.int8` | none | 8-bit integer (signed) |
| `torch.int16` | `torch.short` | 16-bit integer (signed) |
| `torch.int32` | `torch.int` | 32-bit integer (signed) |
| `torch.int64` | `torch.long` | 64-bit integer (signed) |
| `torch.uint16`, `torch.uint32`, `torch.uint64` | none | Unsigned 16-, 32- and 64-bit integers; shell dtypes, planned to have only limited support in eager mode |
| `torch.bool` | none | Boolean |

### Defaults

| What | Value |
|---|---|
| Default floating point dtype at initialization | `torch.float32` ✅[^setdd] |
| `torch.set_default_dtype(d)` | Accepts floating point dtypes; other dtypes cause an exception ✅[^setdd] |
| Default complex dtype | Follows the default floating dtype: float16 → complex32, float32 → complex64, float64 → complex128; with bfloat16 an exception is raised because it has no corresponding complex type ✅[^setdd] |
| dtype of a tensor built from Python floats | The default floating dtype: `torch.tensor([1.2, 3]).dtype` is `torch.float32` initially ✅[^setdd] |
| dtype of a Python float operand in promotion | `torch.get_default_dtype()` ✅[^attrs] |
| dtype of a non-boolean Python integer operand in promotion | `torch.int64` ✅[^attrs] |
| Device of a new tensor | The CPU by default; moving to an accelerator is an explicit `.to` call ✅[^tut-basics] |

### Promotion rules
They apply when the dtypes of the inputs to an arithmetic operation (add, sub, div, mul) differ; the result is the minimum dtype that satisfies them ✅[^attrs].

| # | Condition | Result dtype |
|---|---|---|
| 1 | A scalar operand is of a higher category than the tensor operands | A type with sufficient size to hold all scalar operands of that category ✅[^attrs] |
| 2 | A zero-dimensional tensor operand has a higher category than the dimensioned operands | A type with sufficient size and category to hold all zero-dimensional operands of that category ✅[^attrs] |
| 3 | There are no higher-category zero-dimensional operands | A type with sufficient size and category to hold all dimensioned operands ✅[^attrs] |

Values are not inspected when the minimum dtype of an operand is determined, unlike NumPy ✅[^attrs].

### Promotion examples from the reference page
Operands are one-element tensors of the named dtype unless marked zero-dimensional. All rows ✅[^attrs].

| Expression | Result dtype |
|---|---|
| `torch.add(5, 5)` | `torch.int64` |
| int32 tensor `+ 5` | `torch.int32` (5 is an int64 but not of a higher category, so it is not considered) |
| int32 tensor + zero-dimensional int64 tensor | `torch.int32` |
| int64 tensor + int32 tensor | `torch.int64` |
| bool tensor + int64 tensor | `torch.int64` |
| bool tensor + uint8 tensor | `torch.uint8` |
| bool tensor + int32 tensor | `torch.int32` |
| float32 tensor + float64 tensor | `torch.float64` |
| int64 tensor + float32 tensor | `torch.float32` (the result only needs to be large enough to hold the float) |

### Casting into an existing tensor (in-place and `out=`)

| Rule | Detail |
|---|---|
| General rule | When the output tensor of an arithmetic operation is specified, casting to its dtype is allowed, with three exceptions ✅[^attrs] |
| Exception 1 | An integral output tensor cannot accept a floating point tensor ✅[^attrs] |
| Exception 2 | A boolean output tensor cannot accept a non-boolean tensor ✅[^attrs] |
| Exception 3 | A non-complex output tensor cannot accept a complex tensor ✅[^attrs] |
| Allowed on the page | `float_tensor *= float_tensor`, `float_tensor *= int_tensor`, `float_tensor *= uint_tensor`, `float_tensor *= bool_tensor`, `float_tensor *= double_tensor`, `int_tensor *= long_tensor`, `int_tensor *= uint_tensor`, `uint_tensor *= int_tensor` ✅[^attrs] |
| Disallowed on the page | `int_tensor *= float_tensor`, `bool_tensor *= int_tensor`, `bool_tensor *= uint_tensor`, `float_tensor *= complex_float_tensor`, each with `RuntimeError: result type can't be cast to the desired output type` ✅[^attrs] |
| `out=` with a correctly shaped tensor | Numerically equivalent to performing the operation and "safe copying" the result into the `out` tensor; strides and memory format are preserved ✅[^out] |
| "Safe copy", operation without type promotion | Device and dtype of source and destination must match ✅[^out] |
| "Safe copy", operation with type promotion | The destination may have another dtype but cannot be a lower type kind than the source; `add` given float inputs and an integer `out=` tensor throws a runtime error ✅[^out] |
| `out=` tensor with no elements | Resized to the shape, stride and memory format of the result ✅[^out] |
| `out=` tensor of a different shape | Either an error is thrown or the tensor is resized; the resizing is deprecated and operators are being updated to throw consistently ✅[^out] |
| `out=` tensor that needs grad | Not supported ✅[^out] |

### Functions that answer dtype questions
All rows ✅[^torchdocs].

| Function | Returns | Docstring examples |
|---|---|---|
| `torch.result_type(tensor1, tensor2)` | The dtype that an arithmetic operation on the two inputs (tensors or numbers) would produce | int32 tensor and `1.0` → `torch.float32`; uint8 tensor and `torch.tensor(1)` → `torch.uint8` |
| `torch.promote_types(type1, type2)` | The dtype with the smallest size and scalar kind that is not smaller nor of lower kind than either input | `torch.int32`, `torch.float32` → `torch.float32`; `torch.uint8`, `torch.long` → `torch.long` |
| `torch.can_cast(from_, to)` | Whether the conversion is allowed under PyTorch's casting rules | `torch.double` → `torch.float`: `True`; `torch.float` → `torch.int`: `False` |

### `torch.device`

| Item | Detail |
|---|---|
| Parts | A device type (most commonly "cpu" or "cuda", but also potentially "mps", "xpu", "xla" or "meta") and an optional device ordinal ✅[^attrs] |
| Built from a device string | `torch.device('cuda:0')` → `device(type='cuda', index=0)`; `torch.device('cpu')` → `device(type='cpu')` ✅[^attrs] |
| Built from a type and an ordinal | `torch.device('cuda', 0)` → `device(type='cuda', index=0)` ✅[^attrs] |
| Built from an ordinal alone | Uses the current accelerator type; raises a `RuntimeError` if no accelerator is currently detected ✅[^attrs] |
| No ordinal | Always the current device for that type, even after `torch.cuda.set_device()` is called: a tensor constructed with `'cuda'` is equivalent to `'cuda:X'` where X is the result of `torch.cuda.current_device()` ✅[^attrs] |
| Where a device is expected | Methods that take a device generally accept a properly formatted string or an integer device ordinal ✅[^attrs] |
| Reading it | `Tensor.device` ✅[^attrs] |

### Operations across devices

| Operands | Outcome |
|---|---|
| Any two tensors | Never moved automatically between devices; moving requires an explicit call ✅[^attrs] |
| Zero-dimensional CPU tensor with a GPU tensor (the page's examples pair it with a zero-dimensional and with a one-element GPU tensor) | Works: zero-dimensional tensors are the only exception and are transferred from CPU to GPU when needed ✅[^attrs] |
| Zero-dimensional GPU tensor with a dimensioned CPU tensor | Fails: the scalar is not transferred from GPU to CPU and the non-scalar is not transferred from CPU to GPU ✅[^attrs] |

### What `Tensor.to()` returns

| Call or situation | Result |
|---|---|
| The tensor already has the requested dtype and device | `self` is returned ✅[^tensordocs] |
| Otherwise | A copy of `self` with the desired dtype and device ✅[^tensordocs] |
| `copy=True` | A new tensor is created even when the tensor already matches the desired conversion ✅[^tensordocs] |
| `to(other)` | A tensor with the same dtype and device as the tensor `other` ✅[^tensordocs] |
| `to(device)` without a dtype | The dtype is inferred to be `self.dtype` ✅[^tensordocs] |
| Floating point to integer | The fractional part is truncated; if the truncated value cannot fit the target type (for example `torch.inf` to `torch.long`), the behaviour is undefined and the result may vary across platforms ✅[^tensordocs] |
| A tensor that requires gradients, to an integer dtype | The returned tensor implicitly has `requires_grad=False`, because only floating point or complex tensors can require gradients ✅[^tensordocs] |

## Lookup notes
- **⚖️ open conflict: complex dtypes in type promotion.** The two sides are on the same Rank 1 page and no other page read for this doc settles which reading holds, so this doc takes no side.
  - Side A: in its paragraph on scalar operands, the Tensor Attributes page says "Complex types are not yet supported." ✅[^attrs] (Rank 1)
  - Side B: the same page's promotion examples give `torch.complex128` for `(complex_float_tensor + complex_double_tensor).dtype` ✅[^attrs] (Rank 1)

  What is open: whether the sentence covers complex scalar operands only or complex promotion in general. For that reason the promotion examples table above leaves the complex row out.
- **Two words for one idea.** "Category" (Tensor Attributes) and "type kind" (Out Notes) name the same four groups ✅[^attrs][^out].
- **A wider integer does not widen the result.** A Python integer counts as int64 and a zero-dimensional tensor may be int64, yet neither changes an int32 tensor's result, because neither is of a higher category ✅[^attrs]. Ask `torch.result_type(a, b)` instead of guessing ✅[^torchdocs].
- **What the lab run printed for mixed dtypes** ✅[^lab]: `int64 + float32 -> torch.float32`; `int32 tensor * python float -> torch.float32`; `float32 tensor + python float (double) -> torch.float32`; `uint8 + int8 -> torch.int16`; `default dtype of torch.tensor(1.5): torch.float32 | of torch.tensor(1): torch.int64`. The `uint8 + int8` line is the one case in that run where the result dtype is neither input's dtype.
- **Integer arithmetic at the edge of the range.** In the lab run, `(torch.tensor([250], dtype=torch.uint8) + 10).item()` printed `4` ✅[^lab]: the uint8 result stayed uint8 and 260 came out as 4, with no error or warning in the output. No page read for this doc states a rule for integer overflow, so this is one observation on one CPU build.
- **The in-place cast error names the types.** In the lab run, `i += 0.5` on an int64 tensor raised `RuntimeError: result type Float can't be cast to the desired output type Long` ✅[^lab]; the reference page prints the shorter form `result type can't be cast to the desired output type` ✅[^attrs]. By promotion rule 1 the out-of-place form gives a floating result; the `int32 tensor * python float` line of the same run is one such case.
- **`torch.from_numpy` keeps NumPy's dtype.** `torch.from_numpy(np.ones((2, 3)))` prints `dtype=torch.float64`: the tutorial says PyTorch keeps NumPy's default 64-bit float data type ✅[^tut-deeper]. In a PyTorch Forums thread, weights made this way met a float32 convolution and raised `RuntimeError: Expected object of scalar type Float but got scalar type Double for argument #2 'weight'`; the reply explains that NumPy uses float64 by default and that `torch.from_numpy()` "will respect the dtype", and fixes it with `.float()` ✅[^forum-f64]. `torch.from_numpy` accepts arrays of dtype `numpy.float64`, `float32`, `float16`, `complex64`, `complex128`, `int64`, `int32`, `int16`, `int8`, `uint8` and `bool` ✅[^fromnp].
- **`to()` may hand back the same tensor.** Because `self` is returned when dtype and device already match ✅[^tensordocs], a write to the result is then a write to the original. Pass `copy=True` or call `clone()` when an independent tensor is needed. The sharing rules for views and NumPy arrays are in `pytorch/tensors/storage-views-and-strides.md`.
- **One device handle, not strings everywhere.** The Introduction to PyTorch Tensors tutorial calls device string constants everywhere "pretty fragile" and creates one handle, `torch.accelerator.current_accelerator()` if `torch.accelerator.is_available()` and otherwise `torch.device("cpu")`, which it passes to a factory call (`torch.rand(2, 2, device=my_device)`) and to `.to()` in place of a string; it also shows that adding a CPU tensor to one created with `device='cuda'` throws a runtime error ✅[^tut-deeper].
- **The device as a context manager.** A `torch.device` can be used in a `with` block to change the default device tensors are allocated on; it has no effect on a factory function that is passed an explicit, non-None `device` argument ✅[^attrs].
- **The `out=` contract is a target, not a guarantee.** The Out Notes say many operations do not yet implement the contract correctly and need to be updated ✅[^out]. The tutorial's claim for `out` is narrower: if the `out` tensor is the correct shape and dtype, the result can be placed without a new memory allocation ✅[^tut-deeper].
- **Shell dtypes and unsigned integers.** For shell dtypes, operations that create tensors or do not peek inside the elements are supported, and the rest only case by case; for unsigned types other than uint8 the page recommends the signed variants when eager support is needed and the extra range is not ✅[^attrs].
- **Legacy constructors.** The page names `torch.*.FloatTensor`, `torch.*.DoubleTensor`, `torch.*.LongTensor`, `torch.*.BoolTensor` and others of that form as legacy constructors that remain only for backwards compatibility and should no longer be used ✅[^attrs].

## Takeaways
- Ask `torch.result_type` or `torch.can_cast` when a result dtype matters; do not reason from values, because PyTorch does not inspect them.
- Use the out-of-place form when the result may be of a higher category than the tensor being updated. [rule-candidate]
- Convert arrays coming from NumPy with `.float()` or `.to(torch.float32)` before they meet float32 layers. [rule-candidate]
- Create one device handle and pass it to every tensor creation and `.to()` call. [rule-candidate]
- Do not treat the result of `.to()` as a copy unless `copy=True` was passed.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p01_tensors.txt` holds this run. [^lab]
- [Tensor Attributes](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: dtype tables, categories, type promotion rules and examples, in-place casting, `torch.device`, cross-device rule, both sides of the open conflict. [^attrs]
- [torch.set_default_dtype](https://docs.pytorch.org/docs/2.15/generated/torch.set_default_dtype.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: default float32, default complex dtype. [^setdd]
- [Out Notes](https://docs.pytorch.org/docs/2.15/notes/out.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: `out=` contract, safe copy, type kinds. [^out]
- [torch.from_numpy](https://docs.pytorch.org/docs/2.15/generated/torch.from_numpy.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: accepted NumPy dtypes. [^fromnp]
- [torch/_torch_docs.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/_torch_docs.py) — PyTorch source, 2026. Rank 1. Backs: `result_type`, `can_cast`, `promote_types` docstrings. [^torchdocs]
- [torch/_tensor_docs.py at v2.15.0](https://raw.githubusercontent.com/pytorch/pytorch/v2.15.0/torch/_tensor_docs.py) — PyTorch source, 2026. Rank 1. Backs: `to` docstring. [^tensordocs]
- [Tensors (Learn the Basics)](https://docs.pytorch.org/tutorials/beginner/basics/tensorqs_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: tensors are created on the CPU by default. [^tut-basics]
- [Introduction to PyTorch Tensors](https://docs.pytorch.org/tutorials/beginner/introyt/tensors_deeper_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: device handle and same-device rule, the `out` argument, float64 from NumPy. [^tut-deeper]
- [RuntimeError: Expected object of scalar type Float but got scalar type Double …](https://discuss.pytorch.org/t/runtimeerror-expected-object-of-scalar-type-float-but-got-scalar-type-double-for-argument-2-weight-in-call-to-thnn-conv2d-forward/78661) — PyTorch Forums, 2020. Rank 6. Backs: float64 from `from_numpy` meeting a float32 layer, and the `.float()` fix. [^forum-f64]

## Related
- `pytorch/tensors/storage-views-and-strides.md` — storage, views, and which conversions share memory.
- `pytorch/tensors/broadcasting-and-in-place-operations.md` — shape rules for the same operations, and in-place limits.
- `pytorch/tensors/tensors-deep-dive.md` — the judged deep dive this doc was distilled from.
- `pytorch/devices-and-speed/cuda-semantics-and-memory.md` — CUDA devices, memory and asynchronous copies.
- `pytorch/devices-and-speed/use-automatic-mixed-precision.md` — float16 and bfloat16 chosen automatically by `autocast`.
- `floating-point/binary-formats.md` — the IEEE 754 formats behind float16, float32 and float64.
- `floating-point/ieee-754-deep-dive.md` — rounding, special values and precision in depth.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — why training mixes float widths.
