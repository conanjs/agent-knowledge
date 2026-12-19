---
schema: knowledge-doc/v1
type: concept
topic: pytorch/tensors
status: verified
applies-to: ["PyTorch 2.15 (docs.pytorch.org/docs/2.15, tutorials 2.15.0, source tag v2.15.0)", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, broadcasting, in-place, shape-bug, mse-loss, unsqueeze, squeeze, expand, out]
derived-from: [pytorch/tensors/tensors-deep-dive.md]
ranked-sources: true
---

# Broadcasting and in-place operations in PyTorch

## Summary
**TL;DR:** When an operation supports broadcasting, tensors whose shapes are broadcastable are automatically expanded to equal sizes without copying data: shapes are compared from the last dimension, and a size of 1 or a missing dimension stretches to match ✅[^bcast]. That is how a loss between predictions of shape `(N, 1)` and targets of shape `(N,)` becomes an `(N, N)` comparison and still returns a number. An in-place operation broadcasts its argument too, but the tensor being written may not change shape ✅[^bcast].
**Use this when:** a loss or metric has a plausible but wrong value, a result has more dimensions or elements than expected, you see "The size of tensor a must match the size of tensor b", "doesn't match the broadcast shape" or the `mse_loss` target-size warning, or you are deciding whether to use an in-place operation.
**Not this doc:** which dtype a mixed operation returns and what an in-place result may be cast to → `pytorch/tensors/dtypes-devices-and-type-promotion.md`; views, strides and `expand()` in memory → `pytorch/tensors/storage-views-and-strides.md`; what autograd does with in-place writes → `pytorch/autograd/dynamic-graph-and-backward.md`.

## Problem
Element-wise arithmetic between a matrix and a vector is so common that requiring equal shapes everywhere would fill code with reshapes. Broadcasting removes them: the tensor arguments can be automatically expanded to be of equal sizes ✅[^bcast]. The same rule also accepts shapes the author never meant to combine.

- `(N, 1)` and `(N,)` look like "the same N numbers", yet they broadcast to `(N, N)`.
- The result is a valid tensor, so a mean over it is a valid number and training continues with a wrong loss.
- An in-place operation accepts some broadcasts and refuses others, depending on which side is the smaller tensor.
- Code written for PyTorch versions before broadcasting can silently change meaning.

## Mental model
**Analogy:** right-align the two shapes like two numbers written for column addition. In each column the sizes must agree, except that a 1, or an empty place on the left, acts like a rubber stamp: its single value is pressed again and again until the column is as long as the other tensor's. Nothing asks whether you meant the stamp to repeat.

| Term | Plain meaning | Concrete artifact |
|---|---|---|
| Broadcastable | Two shapes that pass the column check: starting at the trailing dimension, the sizes are equal, one of them is 1, or one of them does not exist ✅[^bcast] | `(5, 3, 4, 1)` and `(3, 1, 1)` are broadcastable; `(5, 2, 4, 1)` and `(3, 1, 1)` are not, because 2 != 3 in the third trailing dimension ✅[^bcast] |
| Trailing dimension | The last number of a shape, the right-hand column | the `1` in `(5, 3, 4, 1)` |
| In-place operation | An operation that writes its result into the tensor it was called on, like correcting a page instead of writing a new one. Methods which mutate a tensor are marked with an underscore suffix: `abs_()` computes in place and returns the modified tensor, `abs()` returns the result in a new tensor ✅[^tensor] | `x.add_(y)`, `x += y` |
| `unsqueeze(1)` | Adds a dimension of size 1 at position 1, turning a row of numbers into a column | the tutorial turns a 3-element vector into shape `torch.Size([3, 1])` so that it broadcasts against a `(4, 3, 2)` tensor ✅[^tut-deeper] |

**Artifact:** the column check for the loss bug, written out.

```text
pred     (4, 1)
target   (   4)     <- no first dimension: treated as (1, 4)
result   (4, 4)     <- per column: max(4, 1) = 4 and max(1, 4) = 4
```

## How it works
1. **Is broadcasting in play?** Many PyTorch operations support NumPy's broadcasting semantics. If an operation supports broadcast, its tensor arguments can be automatically expanded to be of equal sizes, without making copies of the data ✅[^bcast].
2. **The check.** Iterate over the dimension sizes starting at the trailing dimension: each pair of sizes must be equal, or one of them is 1, or one of them does not exist. Tensors of the same shape are always broadcastable ✅[^bcast].
3. **The result size.** If the numbers of dimensions differ, prepend 1 to the dimensions of the tensor with fewer dimensions until the lengths are equal. Then each result dimension is the max of the two sizes along that dimension ✅[^bcast]. For `x` of shape `(5, 1, 4, 1)` and `y` of shape `(3, 1, 1)`, `(x + y).size()` is `torch.Size([5, 3, 4, 1])`; for `x` of shape `(1)` and `y` of shape `(3, 1, 7)` it is `torch.Size([3, 1, 7])` ✅[^bcast].
4. **When the check fails.** For shapes `(5, 2, 4, 1)` and `(3, 1, 1)`, `x + y` raises `RuntimeError: The size of tensor a (2) must match the size of tensor b (3) at non-singleton dimension 1` ✅[^bcast]. A failed check is the good case: the bug in this doc is a check that passes.
5. **In-place: the written tensor keeps its shape.** In-place operations do not allow the in-place tensor to change shape as a result of the broadcast ✅[^bcast]. So `x.add_(y)` works when `y` stretches to the shape of `x`: with `x` of shape `(5, 3, 4, 1)` and `y` of shape `(3, 1, 1)` the result has size `torch.Size([5, 3, 4, 1])`. It fails when `x` itself would have to grow: with `x` of shape `(1, 3, 1)` and `y` of shape `(3, 1, 7)` it raises `RuntimeError: The expanded size of the tensor (1) must match the existing size (7) at non-singleton dimension 2.` ✅[^bcast]
6. **In-place: the written tensor keeps its dtype.** The result is cast into the existing tensor's dtype, and a tensor of a lower category cannot accept a higher one: `int_tensor *= float_tensor` raises `RuntimeError: result type can't be cast to the desired output type` ✅[^attrs]. The full table is in `pytorch/tensors/dtypes-devices-and-type-promotion.md`.
7. **Stretching by hand.** `expand()` returns a view in which a dimension of size one is expanded to a larger size by setting its stride to 0, without allocating new memory ✅[^expand]. It is the explicit way to see what a stretched size-1 dimension looks like before combining two tensors.

## Worked example
One run of the lab script `p01_tensors.py` on PyTorch 2.15.0+cpu ✅[^lab]. The model output and the labels hold the same number of values, in different shapes:

```python
torch.manual_seed(0)
pred = torch.randn(4, 1)      # model output, shape (N, 1)
target = torch.randn(4)       # labels, shape (N,)
diff = pred - target
good = ((pred.squeeze(1) - target) ** 2).mean().item()
bad = (diff ** 2).mean().item()
```

| Step | Printed | Reading |
|---|---|---|
| `tuple(diff.shape)` | `(4,1) - (4,) has shape (4, 4)` | Step 3: `(4,)` is treated as `(1, 4)`, and the column-wise max of `(4, 1)` and `(1, 4)` is `(4, 4)` ✅[^bcast] |
| `good` and `bad` | `correct MSE 3.7137 vs broadcast MSE 2.8257` | MSE is the mean squared error. The mean over 16 differences is a different number from the mean over the 4 matching pairs, and here it is the smaller one: the wrong loss looked better than the right one |
| `torch.nn.functional.mse_loss(pred, target)` with warnings recorded | `F.mse_loss(pred, target) = 2.8257, warnings: ['Using a target size (torch.Size([4])) that is different to the input size (torch']` | The library loss returned the broadcast value as well, and a warning was recorded; the script keeps the first 80 characters of the message, so it ends mid-word |
| `x = torch.zeros(3, 1)`, `x.add_(torch.ones(3, 4))` | `RuntimeError: output with shape [3, 1] doesn't match the broadcast shape [3, 4]` | Step 5: the written tensor would have had to grow from `(3, 1)` to `(3, 4)` |

The run did not record warnings around the plain subtraction `pred - target`, so it shows nothing about whether that line warns; the warning it did record came from the `mse_loss` call.

The same arithmetic can be followed without PyTorch. A standard-library script (it does not import `torch`) that implements steps 2 and 3 as stated, with predictions equal to their targets `[1.0, 2.0, 3.0, 4.0]`, printed `shape=(4, 4) mean=2.5 fixed_shape=(4, 1) fixed=0.0` ✅[^probe-01]: a perfect prediction scores a mean squared error of 2.5 when a `(4,)` target meets `(4, 1)` predictions, and 0.0 when the target is given shape `(4, 1)`. That is the rule's arithmetic, not a run of `torch`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `nn.MSELoss` with target size `[400]` and input size `[400, 1]` | In a PyTorch Forums thread a user reported the `UserWarning` "This will likely lead to incorrect results due to broadcasting. Please ensure they have the same size", and the reply says the warning is "most likely" raised by `nn.MSELoss` ✅[^forum-mse] | The shapes are broadcastable (How it works, step 2). No page read for this doc gives a PyTorch 2.15 text for that warning; the lab run shows its first 80 characters on 2.15.0 ✅[^lab] |
| A perfect prediction with a non-zero loss | In the same thread, `reduction='none'` returned a 4×4 matrix of all pairwise squared differences for `x = [[1.], [2.], [3.], [4.]]` and `y = [1., 2., 3., 4.]`, and the mean loss printed as `tensor(2.5000)` with the comment "should be 0." ✅[^forum-mse] | Every prediction is compared with every target; the standard-library script above reproduces the 2.5 ✅[^probe-01] |
| The fix | In the thread, `y.unsqueeze(1)` gave per-element zeros and a loss of `tensor(0.)` ✅[^forum-mse]. The lab script took the other direction, `pred.squeeze(1)`, for its correct value ✅[^lab] | Either way the two shapes are equal before the loss, so no dimension is stretched |
| The same fix applied to a classification target | The reply in that thread says `nn.CrossEntropyLoss` expects a target of shape `[batch_size]` holding class indices, so that target should not be unsqueezed ✅[^forum-mse] | "Make the shapes equal" applies to losses that compare element by element, not to every loss |
| Code from before broadcasting existed | Prior versions allowed "certain pointwise functions" to run on tensors of different shapes as long as the number of elements was equal, by viewing each tensor as 1-dimensional. With broadcasting, `torch.add(torch.ones(4,1), torch.randn(4))` "would previously produce a Tensor with size: torch.Size([4,1]), but now produces a Tensor with size: torch.Size([4,4])" ✅[^bcast] | The page calls this a backwards incompatible change for tensors that do not have the same shape but are broadcastable and have the same number of elements ✅[^bcast] |
| Same number of elements, not broadcastable | The "1-dimensional" pointwise behaviour is considered deprecated and generates a Python warning in this case ✅[^bcast] | The page states this for the cases where the tensors are not broadcastable but have the same number of elements ✅[^bcast] |
| Finding the silent cases | Setting `torch.utils.backcompat.broadcast_warning.enabled` to `True` generates a Python warning where two tensors do not have the same shape but are broadcastable and have the same number of elements; the page's example warns for `torch.add(torch.ones(4,1), torch.ones(4))` ✅[^bcast] | The page offers it to help identify code where broadcasting may have introduced backwards incompatibilities ✅[^bcast] |
| A dimension of size 0 | `torch.empty((0,))` and `torch.empty(2, 2)` are not broadcastable ✅[^bcast] | The 0-sized dimension does not match the 2-sized one, and only a size of 1 stretches ✅[^bcast] |
| In-place write into an `expand()`ed tensor | Clone it first; the `expand()` page warns about in-place writes ✅[^expand] | Several elements share one memory location; the full row is in `pytorch/tensors/storage-views-and-strides.md` |
| In-place arithmetic that would raise the category | In the lab run, `i += 0.5` on an integer tensor raised `RuntimeError: result type Float can't be cast to the desired output type Long` ✅[^lab] | An integral output tensor cannot accept a floating point tensor ✅[^attrs] |
| In-place write through a view | The edit is reflected in the base tensor ✅[^views] | A view shares its data with the base; see `pytorch/tensors/storage-views-and-strides.md` |
| In-place operations on tensors autograd needs | The Tensors tutorial says in-place operations "can be problematic when computing derivatives because of an immediate loss of history" and discourages their use ✅[^tut-basics] | The checks autograd applies are in `pytorch/autograd/dynamic-graph-and-backward.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Rely on broadcasting | No explicit reshapes or copies: arguments are expanded without making copies of the data ✅[^bcast] | A shape mistake that happens to be broadcastable produces a result instead of an error |
| Make shapes equal before a loss or metric (`unsqueeze`, `squeeze`) | The comparison is element by element; in the forum example the loss went from 2.5 to 0 ✅[^forum-mse] | One line per loss, and the right direction depends on the loss (see the `CrossEntropyLoss` row) |
| In-place operations | The Tensors tutorial says they save some memory ✅[^tut-basics]; the Introduction to PyTorch Tensors tutorial presents them for element-wise computations where intermediate values can be discarded ✅[^tut-deeper] | The written tensor cannot change shape ✅[^bcast] or move to a higher dtype category ✅[^attrs], and the first tutorial discourages them where derivatives are computed ✅[^tut-basics] |
| Out-of-place operations | The result takes the broadcast shape and the promoted dtype | A new tensor for each result |

The two tutorials do not contradict each other: the first speaks of values that autograd needs, the second of values nothing reads again.

## Takeaways
- Before any element-wise loss or metric, make predictions and targets the same shape (`target.unsqueeze(1)` or `pred.squeeze(1)`); do not let broadcasting pair them. [rule-candidate]
- Check `pred.shape == target.shape` where the loss is computed; a broadcast loss is a valid number and can even be lower than the correct one. [rule-candidate]
- Treat the `mse_loss` target-size warning as a bug report, not as noise. [rule-candidate]
- Read "must match the size of tensor b" as a failed column check, and "doesn't match the broadcast shape" as an in-place target that is the smaller tensor.
- Use an in-place operation only when the written tensor already has the final shape and dtype, and autograd does not need the old value.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p01_tensors.txt` holds this run. [^lab]
- `research/pytorch/tensors-2026-12-16/probes/probe-01.py` — standard-library script of the deep dive's research run (python3 in image linlab:1, run 2026-12-16, no `torch` import); prints `shape=(4, 4) mean=2.5 fixed_shape=(4, 1) fixed=0.0`. [^probe-01]
- [torch.Tensor](https://docs.pytorch.org/docs/2.15/tensors.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: the underscore suffix of in-place methods. [^tensor]
- [Tensor Attributes](https://docs.pytorch.org/docs/2.15/tensor_attributes.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: in-place casting rule and its error. [^attrs]
- [Tensor Views](https://docs.pytorch.org/docs/2.15/tensor_view.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: an edit in a view is reflected in the base tensor. [^views]
- [Broadcasting semantics](https://docs.pytorch.org/docs/2.15/notes/broadcasting.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: broadcastable rule, result size, errors, in-place restriction, backward-compatibility warning. [^bcast]
- [torch.Tensor.expand](https://docs.pytorch.org/docs/2.15/generated/torch.Tensor.expand.html) — PyTorch 2.15 documentation, 2026. Rank 1. Backs: stride-0 expansion, in-place warning. [^expand]
- [Tensors (Learn the Basics)](https://docs.pytorch.org/tutorials/beginner/basics/tensorqs_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: in-place note. [^tut-basics]
- [Introduction to PyTorch Tensors](https://docs.pytorch.org/tutorials/beginner/introyt/tensors_deeper_tutorial.html) — PyTorch Tutorials 2.15.0, 2026. Rank 1. Backs: `unsqueeze` for broadcasting, in-place use. [^tut-deeper]
- [Multihead architecture for reg. and clf. task: UserWarning: Using a target size …](https://discuss.pytorch.org/t/multihead-architecture-for-reg-and-clf-task-using-a-target-size-torch-size-400-that-is-different-to-the-input-size-torch-size-400-1/155419) — PyTorch Forums, 2022. Rank 6. Backs: MSELoss size warning, the 2.5 loss example, the `unsqueeze(1)` fix and its CrossEntropyLoss exception. [^forum-mse]

## Related
- `pytorch/tensors/storage-views-and-strides.md` — views, `expand()` and what shares memory.
- `pytorch/tensors/dtypes-devices-and-type-promotion.md` — the dtype side of the same operations, and the full in-place casting table.
- `pytorch/tensors/tensors-deep-dive.md` — the judged deep dive this doc was distilled from.
- `pytorch/autograd/dynamic-graph-and-backward.md` — the two in-place checks autograd applies.
- `pytorch/nn-and-training/write-a-training-loop.md` — where the loss is computed in a loop.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — debugging a loss that does not behave.
- `machine-learning/foundations/loss-functions-and-maximum-likelihood.md` — what mean squared error measures.
