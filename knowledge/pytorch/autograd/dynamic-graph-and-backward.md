---
schema: knowledge-doc/v1
type: concept
topic: pytorch/autograd
status: verified
applies-to: ["PyTorch 2.15 (docs, tutorials and source at tag v2.15.0)", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, autograd, grad_fn, leaf-tensor, requires_grad, backward, retain_graph, in-place, version-counter, detach, memory-growth]
derived-from: [pytorch/autograd/autograd-deep-dive.md]
ranked-sources: true
---

# The dynamic graph and `backward()` in PyTorch autograd

## Summary
**TL;DR:** While the forward pass runs, autograd (PyTorch's automatic differentiation engine) records each operation that has at least one input requiring grad into a graph, and rebuilds that graph from scratch at every iteration ✅[^notes]. `backward()` walks the graph from the output back to the leaf tensors and accumulates into the `.grad` of leaves that have `requires_grad=True`; by default the graph is then freed ✅[^notes][^init]. Two common failures are a graph that never connects (a `.grad` that stays `None`) and a graph kept alive too long (`total_loss += loss`).
**Use this when:** a gradient is `None`; gradients look several times too large; memory grows from one training iteration to the next; or you meet "Trying to backward through the graph a second time", "a leaf Variable that requires grad is being used in an in-place operation" or "modified by an inplace operation".
**Not this doc:** switching recording off (`no_grad`, `inference_mode`, `eval()`) → `pytorch/autograd/gradient-modes.md`; writing your own differentiable operation → `pytorch/autograd/write-a-custom-autograd-function.md`; the chain rule itself → `machine-learning/deep-learning/neural-networks-and-backpropagation.md`.

## Problem
Training needs the gradient of one scalar, the loss, with respect to every parameter. PyTorch computes it with minimal changes to existing code: you only declare which tensors need gradients with `requires_grad=True` ✅[^ref]. The bookkeeping is invisible, so its rules surprise people:

- A tensor you computed has `.grad` equal to `None` after `backward()`, because only some tensors receive gradients.
- Gradients are added to what is already in `.grad`, so a forgotten reset multiplies them.
- A second `backward()` on the same result fails, because by default the first one freed the graph.
- A running total of losses holds every iteration's graph alive and memory grows.
- An in-place edit (an operation that overwrites a tensor's values where they are stored, such as `w += 1`) is refused in some places and breaks a later `backward()` in others.

## Mental model
**Analogy:** a tape recorder. The forward pass presses "record": every operation on a tensor that requires grad writes one entry on the tape, naming the derivative rule to run later. `backward()` plays the tape in reverse, passing gradients through each entry, and by default erases the tape when it is done. A new tape is started on the next iteration, so ordinary Python `if` and `for` statements can change what gets recorded each time ✅[^notes].

The terms on that tape:

| Term | Plain meaning | What you can look at |
|---|---|---|
| Graph (a directed acyclic graph, DAG: boxes joined by one-way arrows that never loop) | The tape. Its leaves are the input tensors and its roots are the outputs ✅[^notes] | `tensor.grad_fn` is the entry point into it ✅[^notes] |
| `grad_fn` | The tape entry that produced a tensor: a `torch.autograd.graph.Node` if autograd recorded the operation, otherwise `None` ✅[^ref] | `tensor(0.3750, grad_fn=<MulBackward0>)` is how the result of `x[0] * x[1]` prints for `x = torch.tensor([0.5, 0.75], requires_grad=True)` ✅[^blog-graph] |
| `next_functions` | The arrows from one entry to the entries of its inputs ✅[^ref] | `d.grad_fn.next_functions` |
| Leaf tensor | A tensor that starts a tape instead of being produced on it: it has no `grad_fn`, for example an `nn.Module`'s parameters ✅[^notes] | `w.is_leaf` |
| Non-leaf tensor | A tensor produced on the tape: it has a `grad_fn` and automatically has `requires_grad=True` ✅[^notes] | `y.is_leaf` is `False` |
| Saved tensor | An ingredient set aside for the reverse pass: x ↦ x² saves its input x to compute the gradient ✅[^notes] | attributes of a `grad_fn` whose names start with `_saved` ✅[^notes] |
| Version counter | A revision number on every tensor, raised each time the tensor is marked dirty (changed in place) ✅[^notes] | compared when backward reads a saved tensor (How it works, step 7) |

**Artifact:** the smallest tape, with the values the lab run printed (Worked example).

```python
import torch
w = torch.tensor([1., 2.], requires_grad=True)   # leaf: no grad_fn
y = w * 3                                         # non-leaf: grad_fn is MulBackward0
y.sum().backward()                                # plays the tape in reverse
# w.grad is now tensor([3., 3.]); y.grad is None
```

## How it works
1. **Recording.** An operation is recorded in the backward graph only if at least one of its input tensors requires grad ✅[^notes]. `requires_grad` is a per-tensor flag that is `False` by default unless the tensor is wrapped in an `nn.Parameter` ✅[^notes]. While it computes the forward results, autograd builds at the same time the graph of the function that will compute the gradient ✅[^notes]. The reference page adds the second condition: a `grad_fn` exists only when grad mode was enabled as well ✅[^ref] (see `pytorch/autograd/gradient-modes.md`).
2. **Leaf or not.** A leaf has no `grad_fn`; every non-leaf tensor automatically has `requires_grad=True`, and setting the flag only makes sense for leaves ✅[^notes]. By convention, every tensor whose `requires_grad` is `False` is a leaf too ✅[^ref].
3. **Saving what the reverse pass needs.** Some operations save intermediary results during the forward pass in order to run the backward pass; PyTorch's own operations save them automatically as needed ✅[^notes].
4. **`backward()`.** `torch.autograd.backward` computes the sum of gradients of the given tensors with respect to the graph leaves ✅[^ref], by tracing the graph from roots to leaves with the chain rule ✅[^notes]. Called with no arguments it expects a tensor with a single element, as a loss is; for a tensor with more elements, gradients can only be implicitly computed for scalar outputs, so you pass a gradient vector, `y.backward(v)` ✅[^tut-autograd].
5. **Where the result lands.** Only leaf tensors with `requires_grad=True` have gradients accumulated into `.grad` ✅[^notes]. `.grad` is `None` by default and becomes a tensor the first time a `backward()` call computes gradients for that tensor ✅[^ref]. The function accumulates, so you might need to zero the `.grad` attributes or set them to `None` before calling it; without an `inputs` argument, the gradient is accumulated into all the leaf tensors that were used to compute the given tensors ✅[^init]. The reference page spells out the accumulation for the case where a non-sparse parameter receives a non-sparse gradient (non-sparse: an ordinary dense tensor that stores every element): if the parameter already has a non-sparse `.grad`, `backward()` with `create_graph=False` accumulates into it in place, and with `create_graph=True` it replaces `.grad` with a new tensor, `.grad + new grad` ✅[^ref].
6. **Freeing the graph.** With `retain_graph=False` the graph used to compute the gradient is freed; `retain_graph` defaults to the value of `create_graph`, which defaults to `False`, and `create_graph=True` builds the graph of the derivative so that higher order derivatives can be computed ✅[^init]. Calling `backward()` twice without `retain_graph=True` is therefore an error; the notes name that error when they describe threads sharing part of a graph ✅[^notes].
7. **In-place correctness checks.** Two separate checks protect the values backward needs.
   - *On the in-place call.* The check passes when the operation needs no gradient or grad mode is disabled. Otherwise, a leaf that requires grad fails with "a leaf Variable that requires grad is being used in an in-place operation.", and a view (a tensor that shares another tensor's storage, such as a slice) that requires grad, was created the default way (creation meta `DEFAULT`) and has a leaf as its base fails with "a view of a leaf Variable that requires grad is being used in an in-place operation."; views with another creation meta take a different branch of that code ✅[^vtu].
   - *On backward.* When a `Function` saves tensors for backward, the version counter of each is saved as well; it is checked once `saved_tensors` is accessed, and an error is raised if the counter is greater than the saved value ✅[^notes]. The source says the check is made before the saved tensors are returned to the user ✅[^fn], and the reference page describes the result from the outside: the error is raised once the backward pass is started ✅[^ref]. The consequence the notes draw: if you use in-place functions and see no error, the computed gradients are correct ✅[^notes].
8. **Next iteration.** The graph is recreated from scratch at every iteration, which is what allows Python control flow to change its shape and size from one iteration to the next ✅[^notes].

## Worked example
One run of the lab script `p02_autograd.py` (PyTorch 2.15.0+cpu), section by section, with what it printed ✅[^lab]. The script cuts long messages at a fixed number of characters, so the warning and the second-backward message below stop before their end.

| Step in the script | Printed | Reading |
|---|---|---|
| `w = torch.tensor([1., 2.], requires_grad=True)`, `y = w * 3` | `w.is_leaf True y.is_leaf False y.grad_fn MulBackward0` | `w` starts the tape, `y` was produced on it |
| `y.sum().backward()`, then read `y.grad` | `y.grad: None \| warning: The .grad attribute of a Tensor that is not a leaf Tensor is being acc` | The non-leaf got no `.grad`, and reading it raised a warning |
| Three times `(w * 3).sum().backward()` on a fresh `w` | `after 3 backward calls w.grad = [9.0, 9.0]` | Each call added 3 to each element |
| `w.grad = None`, one more backward | `after reset w.grad = [3.0, 3.0]` | After the reset the gradient is that of one call |
| `z = (w ** 2).sum()`, `z.backward()` twice | `RuntimeError: Trying to backward through the graph a second time (or directly access saved tensors after they` | The first call freed the graph (step 6) |
| `(w * 2).backward()` with no argument | `RuntimeError: grad can be implicitly created only for scalar outputs` | A two-element output needs a gradient vector (step 4) |
| `h = w * 2; h.retain_grad(); h.sum().backward()` | `h.grad with retain_grad: [1.0, 1.0]` | `retain_grad()` made the non-leaf keep its gradient |

The official tutorial shows the same mechanism on a longer chain: with `a = torch.linspace(0., 2. * math.pi, steps=25, requires_grad=True)`, `b = torch.sin(a)`, `c = 2 * b`, `d = c + 1` and `out = d.sum()`, walking `d.grad_fn.next_functions` prints `AddBackward0`, `MulBackward0`, `SinBackward0` and finally `AccumulateGrad` for the leaf `a`, and `print(c.grad)` gives `None` because only leaf nodes have their gradients computed ✅[^tut-autograd].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Reading `.grad` of an intermediate result | `None`; the lab run also printed a warning that begins "The .grad attribute of a Tensor that is not a leaf Tensor is being acc" ✅[^lab] | Only leaves with `requires_grad=True` accumulate ✅[^notes]. `retain_grad()` enables a tensor to have its `.grad` populated during `backward()` ✅[^ref] |
| `.to()` applied to an `nn.Parameter` when assigning it | The forum's FAQ (frequently asked questions) post warns that the leaf parameter is overwritten with a non-leaf tensor and deregistered from the model, so it gets no gradient by default ✅[^forum-none] | In that post, a tensor created by an operation autograd can differentiate, including `.to()`, is not a leaf ✅[^forum-none] |
| A non-differentiable operation in the chain | The same post: its output has `requires_grad=False` even if the inputs require grad, and backward fails with `RuntimeError: element 0 of tensors does not require grad and does not have a grad_fn` ✅[^forum-none] | The graph is cut at that operation |
| `detach()` in the middle of a chain | In the lab run, the gradient of `(w*w).detach() * w` at `w = 2` printed as `4.0`, on a line that itself notes the full w³ would give 12, and the run printed `detach shares memory: True` ✅[^lab] | `detach()` returns a new tensor detached from the current graph ✅[^ref], so the detached factor counted as a constant |
| `total_loss += loss` in a training loop | The total accumulates history across the whole loop; the FAQ's fix is `total_loss += float(loss)` ✅[^faq]. In the lab run, a total summed from 50 loss tensors printed `requires_grad True` and the script's walk from the total's `grad_fn` along each node's first input counted 53 nodes (the output line calls them "AddBackward nodes", but the script does not check node types), while the total summed from `loss.item()` values printed as a Python `float` ✅[^lab] | Computations on tensors that require gradients keep history by default, so the FAQ says not to use them in computations that outlive the training loop, such as tracking statistics: detach them or access their underlying data ✅[^faq] |
| A buffer reassigned inside the loop (`Yest = Yest + w*X`) | In a forum thread, the graph grew with every iteration; the fix offered was a separate local name for the loop ✅[^forum-twice] | Resetting the value does not remove its history ✅[^forum-twice] |
| `retain_graph=True` to silence the second-backward error | In the same thread, the loop then ran for a long time and seemed to keep adding to the graph ✅[^forum-twice] | The option is right only when you mean to run backward twice through one graph: the 2.15 docstring says that in nearly all cases setting it to `True` is not needed and can often be worked around in a much more efficient way ✅[^init]. Look for the tensor that carries the previous iteration's graph |
| The forum's `total_loss += loss.data[0]` | A 2017 answer in that thread gives this form ✅[^forum-twice] | The PyTorch 2.15 FAQ (Rank 1) gives `float(loss)`, and that governs here ✅[^faq] |
| Changing values through `.data` | A forum thread quotes the docs: changes through `x.data` are not tracked by autograd, so the gradients are incorrect if `x` is needed in backward, while `x.detach()` shares the data too but has its in-place changes reported; an answer adds that the engine then computes the gradient with no error ✅[^forum-data] | The version check of step 7 does not see the change. The FAQ's advice to access underlying data is given for tracking statistics, that is, for reading values ✅[^faq] |
| `backward(create_graph=True)` | Creates a reference cycle (two objects that point at each other, so reference counting alone does not release them) between the parameter and its gradient which can cause a memory leak ✅[^init] | The docstring recommends `autograd.grad` when creating the graph, or else resetting the parameters' `.grad` to `None` after use ✅[^init] |
| In-place operation on a leaf that requires grad (`w += 1`) | In the lab run: `RuntimeError: a leaf Variable that requires grad is being used in an in-place operation.`, and the same statement inside `with torch.no_grad():` worked and printed `[2.0, 2.0]` ✅[^lab] | The check of step 7 passes when grad mode is disabled ✅[^vtu]. The notes give an optimizer updating parameters in place as an example where no-grad mode might be useful ✅[^notes] |
| In-place change of a value backward needs (`e = w.exp(); e.add_(1); e.sum().backward()`) | In the lab run, backward raised `RuntimeError: one of the variables needed for gradient computation has been modified by an inplace operation: [torch.FloatTensor [2]], which is output 0 o` ✅[^lab] | The saved tensor's version counter had grown ✅[^notes] |
| In-place operation on a tensor whose storage others share | The notes say in-place functions raise an error if the storage of modified inputs is referenced by any other tensor ✅[^notes] | An in-place operation requires rewriting the graph, which the notes say can be tricky when many tensors reference the same storage ✅[^notes] |
| Threads sharing part of a graph | One thread's backward can destroy the graph while another still needs it; autograd raises an error similar to calling `backward()` twice without `retain_graph=True` ✅[^notes] | The shared part is freed by the first backward |
| Forgetting to reset gradients | In the tutorial's small model, five more `loss.backward()` calls without zeroing took the first printed gradient value from `7.3795` to `24.5258`, and the tutorial warns of incorrect and unpredictable learning results ✅[^tut-autograd] | Accumulation (step 5) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `optimizer.zero_grad()` or `model.zero_grad()` before each accumulation phase | The usual reset | None stated in the sources read |
| Setting every `param.grad = None` instead | A valid alternative that may improve performance for some networks ✅[^ref] | `.grad` is `None` until the next backward |
| `torch.autograd.grad(outputs, inputs)` instead of `backward()` | Computes and returns the sum of gradients of the outputs with respect to the inputs you name ✅[^ref]; recommended when `create_graph=True` to avoid the reference cycle ✅[^init] | You apply the result yourself |
| In-place operations to save memory | Rarely lower memory by a significant amount, because autograd already frees and reuses buffers aggressively ✅[^notes] | Can overwrite values needed to compute gradients; the docs discourage them in most cases ✅[^notes] |

## Takeaways
- Read `.grad` only on leaf tensors that require grad; call `retain_grad()` first on an intermediate result you need. [rule-candidate]
- Reset gradients before every backward pass that should not add to the previous one.
- Keep running statistics that outlive a training iteration as Python numbers: `total_loss += float(loss)`, not `total_loss += loss`. [rule-candidate]
- Treat `retain_graph=True` as a sign to look for a tensor carrying history across iterations, not as the fix for the second-backward error. [rule-candidate]
- Use `.detach()`, not `.data`, to get a tensor outside the graph.
- Do in-place updates of leaf parameters that require grad inside `torch.no_grad()`; in grad mode the in-place check refuses them.

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p02_autograd.txt` holds this run. [^lab]
- [Autograd mechanics](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: recording and rebuild, `requires_grad`, leaves, saved tensors, version counter, the second-backward error, in-place operations. [^notes]
- [Automatic differentiation package - torch.autograd](https://docs.pytorch.org/docs/2.15/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: `backward` and `grad`, `.grad`, `grad_fn` and `Node`, `retain_grad`, `detach`, gradient layouts, when the in-place error is raised. [^ref]
- [torch/autograd/\_\_init\_\_.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/autograd/__init__.py) — PyTorch, 2026. Rank 1. Backs: accumulation in leaves, `retain_graph`, `create_graph`, the `create_graph` reference cycle. [^init]
- [torch/autograd/function.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/autograd/function.py) — PyTorch, 2026. Rank 1. Backs: the check made before saved tensors are returned. [^fn]
- [torch/csrc/autograd/VariableTypeUtils.h at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/csrc/autograd/VariableTypeUtils.h) — PyTorch, 2026. Rank 1. Backs: the in-place check on leaves and default-created views, its two error texts. [^vtu]
- [Frequently Asked Questions](https://docs.pytorch.org/docs/2.15/notes/faq.html) — PyTorch, 2026 (2.15). Rank 1. Backs: history kept across the loop, `float(loss)`. [^faq]
- [The Fundamentals of Autograd](https://docs.pytorch.org/tutorials/beginner/introyt/autogradyt_tutorial.html) — PyTorch Tutorials, 2026 (build 2.15.0+cu132). Rank 1. Backs: the printed graph walk, scalar outputs, accumulation without zeroing. [^tut-autograd]
- [How Computational Graphs are Constructed in PyTorch](https://pytorch.org/blog/computational-graphs-constructed-in-pytorch/) — Preferred Networks on the PyTorch blog, 2021. Rank 4. Backs: the `MulBackward0` print. [^blog-graph]
- [Why are my tensor's gradients unexpectedly None or not None?](https://discuss.pytorch.org/t/why-are-my-tensors-gradients-unexpectedly-none-or-not-none/111461) — PyTorch Forums, 2021. Rank 6. Backs: `.to()` on a parameter, the "element 0" error. [^forum-none]
- [RuntimeError: Trying to backward through the graph a second time…](https://discuss.pytorch.org/t/runtimeerror-trying-to-backward-through-the-graph-a-second-time-but-the-buffers-have-already-been-freed-specify-retain-graph-true-when-calling-backward-the-first-time/6795) — PyTorch Forums, 2017. Rank 6. Backs: graph growth from a reassigned buffer, `retain_graph=True` making the loop slow, `loss.data[0]`. [^forum-twice]
- [How to understand "detach() is safe but .data is not"](https://discuss.pytorch.org/t/how-to-understand-detach-is-safe-but-data-is-not/35488) — PyTorch Forums, 2019. Rank 6. Backs: `.data` versus `.detach()`. [^forum-data]

## Related
- `pytorch/autograd/gradient-modes.md` — what `no_grad`, `inference_mode`, `eval()` and `detach()` each change.
- `pytorch/autograd/write-a-custom-autograd-function.md` — defining your own tape entry.
- `pytorch/autograd/autograd-deep-dive.md` — the judged deep dive this doc was distilled from, with more worked runs.
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — the chain rule and a hand-versus-autograd lab.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — `zero_grad`, `eval()` versus `no_grad()` in a full loop.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — saved-tensor hooks, checkpointing, gradient accumulation across micro-batches.
- `performance/code-review/problem-classes-ml-and-llm-applications.md` — `total_loss += loss` as a performance problem class.
