---
schema: deep-dive/v1
topic: pytorch/autograd
status: verified
applies-to: ["PyTorch 2.15 (docs, tutorials and source at tag v2.15.0)", "C++ Gradient Modes page labelled main (fetched 2026-12-16)", "Preferred Networks posts on the PyTorch blog (2021, PyTorch 1.8)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: pytorch/autograd/dynamic-graph-and-backward.md, on: 2026-12-16 }
  - { path: pytorch/autograd/gradient-modes.md, on: 2026-12-16 }
  - { path: pytorch/autograd/write-a-custom-autograd-function.md, on: 2026-12-16 }
tags: [pytorch, autograd, grad_fn, leaf-tensor, requires_grad, backward, retain_graph, no_grad, inference_mode, in-place, version-counter, autograd-function, gradcheck, memory-leak]
ranked-sources: true
---

# PyTorch autograd: recording and replaying the dynamic graph

## Summary
**TL;DR:** In PyTorch 2.15, autograd records the operations whose inputs require grad into a graph while the forward pass runs, rebuilds that graph from scratch on every iteration, and `backward()` walks it from the outputs back to the leaf tensors, accumulating into the `.grad` of leaves that require grad ✅[^notes]. Grad modes (`no_grad`, `inference_mode`) stop the recording, a version counter on every tensor guards the values backward needs, and a custom `torch.autograd.Function` has a strict contract. The two classic failures are a graph that never connects (a `.grad` that stays `None`) and a graph kept alive across iterations (`total_loss += loss`).
**Use this when:** a gradient is `None` or never flows; memory grows across training iterations; you hit "Trying to backward through the graph a second time", "a leaf Variable that requires grad is being used in an in-place operation" or "modified by an inplace operation"; you choose between `no_grad`, `inference_mode` and `eval()`; or you write a custom `autograd.Function`.
**Depth:** the graph's parts (`grad_fn`, `Node`, `next_functions`, leaf tensors, saved tensors, version counter), the recording and backward mechanism, `retain_graph` and `create_graph`, the grad modes and inference tensors, both in-place checks with their error texts, the custom `Function` contract with `gradcheck`, printed runs from the official tutorials, and the failures and misconceptions with their fixes. Not covered: forward-mode AD, `torch.func`, `torch.compile`, saved-tensor hooks, distributed autograd, and the calculus of backpropagation (see Related).

## 1. Mental model

**The problem.** Training needs the gradient of one scalar (the loss) with respect to every parameter. `torch.autograd` implements automatic differentiation of arbitrary scalar valued functions, asks only that you declare the tensors needing gradients with `requires_grad=True`, and supports only floating point types (half, float, double, bfloat16) and complex types (cfloat, cdouble) ✅[^ref].

**The thesis: what you run is what you differentiate.** Autograd is a reverse automatic differentiation system: as operations execute it records them into a directed acyclic graph (DAG) whose leaves are the input tensors and whose roots are the outputs, tracing that graph from roots to leaves computes the gradients by the chain rule, and the graph is recreated from scratch at every iteration, which is what allows Python control flow to change its shape and size from one iteration to the next ✅[^notes].

**Analogy.** Think of a tape recorder. The forward pass presses "record": each operation on a tensor that requires grad writes one entry onto the tape, naming the derivative rule to run later. `backward()` plays the tape in reverse, multiplying gradients through each entry, and by default erases the tape afterwards (§3.3). A concrete entry is what Python prints for a recorded result: `x[0] * x[1]` with `x = torch.tensor([0.5, 0.75], requires_grad=True)` prints `tensor(0.3750, grad_fn=<MulBackward0>)` ✅[^blog-graph].

**Why reverse mode.** Forward mode computes the gradients along with the result, while reverse mode evaluates the function first and then computes the gradients starting from the output; a Preferred Networks post on the PyTorch blog calls reverse mode the de-facto choice since the number of outputs is smaller than the number of inputs ✅[^blog-engine].

**Scope.** Reverse-mode autograd as a user meets it. The calculus, the training loop, optimizers and memory-saving techniques have their own docs (see Related).

## 2. Concept architecture

| Part | What it is |
|---|---|
| `requires_grad` | A per-tensor flag, `False` by default unless the tensor is wrapped in an `nn.Parameter`, that allows fine-grained exclusion of subgraphs from gradient computation ✅[^notes] |
| `grad_fn`, `Node`, `next_functions` | A tensor's `grad_fn` holds a `torch.autograd.graph.Node` if the tensor is the output of an operation autograd recorded (grad mode enabled and at least one input required gradients), or `None` otherwise; `Node.next_functions` returns the edges from that node to its input functions ✅[^ref] |
| Leaf and non-leaf tensors | A leaf tensor has no `grad_fn`, for example an `nn.Module`'s parameters; a non-leaf tensor has a `grad_fn`, and every non-leaf tensor automatically has `requires_grad=True` ✅[^notes] |
| `.grad` and `retain_grad()` | `.grad` is `None` by default and becomes a tensor the first time a call to `backward()` computes gradients for that tensor; `retain_grad()` lets a tensor have its `.grad` populated during `backward()` ✅[^ref] |
| Saved tensors | Intermediary results some operations save in the forward pass to run the backward pass (x ↦ x² saves its input x); PyTorch's own operations save them automatically, and a `grad_fn`'s saved tensors show as its attributes starting with `_saved` ✅[^notes] |
| Grad modes | Three modes selectable from Python by context managers and decorators: default mode (grad mode), no-grad mode and inference mode; evaluation mode (`nn.Module.eval()`) is not one of them, only often mixed up with them ✅[^notes] |
| `backward` vs `grad` | `torch.autograd.backward` computes the sum of gradients of the given tensors with respect to the graph leaves; `torch.autograd.grad` computes and returns the sum of gradients of outputs with respect to the inputs ✅[^ref] |
| `torch.autograd.Function` | The base class of a custom op: subclass it, implement the static `forward()` and `backward()` methods, then call the class method `apply`; do not call `forward()` directly ✅[^ref] |

How they relate: tensors that require grad feed recorded operations; each recorded result points through `grad_fn` to a `Node`; each `Node` points through `next_functions` to the nodes of its inputs and holds its saved tensors; the chain ends at the leaves, whose `.grad` receives the result. Grad modes decide whether recording happens at all, and a version counter (§3.5) ties each saved tensor to the value it had when it was saved.

## 3. How it works

### 3.1 Recording during forward
An operation is recorded in the backward graph only if at least one of its input tensors requires grad ✅[^notes]. While computing the forward pass, autograd performs the requested computations and at the same time builds a graph representing the function that computes the gradient, with each tensor's `.grad_fn` as an entry point into it ✅[^notes].

### 3.2 Backward
1. `torch.autograd.backward` accumulates gradients in the leaves, so you might need to zero the `.grad` attributes or set them to `None` before calling it; without an `inputs` argument, the gradient is accumulated into all the leaf tensors used to compute the given tensors ✅[^init].
2. Only leaf tensors with `requires_grad=True` get gradients accumulated into `.grad` ✅[^notes].
3. When a parameter already has a non-sparse `.grad`, `backward()` with `create_graph=False` accumulates into it in place, and with `create_graph=True` it replaces `.grad` with a new tensor `.grad + new grad` ✅[^ref].
4. PyTorch never builds the Jacobian matrix: it traverses the backward graph applying the vector-Jacobian products defined in `tools/autograd/derivatives.yaml` (Preferred Networks, describing PyTorch 1.8) ✅[^blog-engine].

### 3.3 Freeing the graph
With `retain_graph=False` the graph used to compute the gradient is freed; `retain_graph` defaults to the value of `create_graph`, and `create_graph=True` constructs the graph of the derivative so that higher order derivative products can be computed ✅[^init]. Calling `backward()` twice without `retain_graph=True` is an error, and the autograd notes describe the same error when threads share part of a graph and one thread's backward destroys it ✅[^notes].

### 3.4 Grad modes
- The default mode is the only mode in which `requires_grad` takes effect; in no-grad and inference mode it is always overridden to `False`, and computations in no-grad mode are never recorded even when inputs have `requires_grad=True`. No-grad mode is for operations that should not be recorded but whose outputs will be used in grad mode later, for example an optimizer updating parameters in place ✅[^notes].
- Inference mode is analogous to `no_grad` and meant for operations certain not to interact with autograd; compared with `no_grad` it removes the overhead of view tracking and version counter bumps, and it is more restrictive: tensors created in it cannot be used in computations recorded by autograd ✅[^infmode].
- `module.eval()` (or `module.train(False)`) is orthogonal to no-grad and inference mode; its effect depends only on the modules in the model and their training-mode behaviour ✅[^notes].

### 3.5 In-place checks
Two separate checks run.
1. **On the in-place call.** In grad mode, an in-place op that needs grad on a leaf that requires grad fails with "a leaf Variable that requires grad is being used in an in-place operation.", and on a view of such a leaf with "a view of a leaf Variable that requires grad is being used in an in-place operation."; with grad mode disabled or no grad needed, the check passes ✅[^vtu]. In-place functions also raise an error if the storage of a modified input is referenced by any other tensor ✅[^notes].
2. **On backward, through the version counter.** Every tensor keeps a version counter, incremented each time it is marked dirty; when a `Function` saves tensors for backward their version is saved too, it is checked once `saved_tensors` is accessed, an error is raised if it grew, and so if in-place functions raise no error the computed gradients are correct ✅[^notes]. In `function.py`, this check is made before the saved tensors are returned to the user ✅[^fn].

### 3.6 Inside a custom `Function`
1. Tensor arguments of `forward()` that track history are converted to ones that don't before the call, and their use is registered in the graph; only tensors that are direct arguments count, not tensors inside lists or dicts ✅[^ext].
2. Autograd records nothing for the operations inside `forward`; when it completes, the custom function's `backward` becomes the `grad_fn` of each output, and the operations inside `backward` are recorded only if `create_graph` is specified ✅[^tut-double].
3. A tensor saved with `save_for_backward` can be cleared by the engine as soon as that Function's backward completes, while a tensor stored directly on `ctx` remains alive for the lifetime of the autograd graph, typically until the end of the iteration ✅[^ext].

## 4. Worked examples

### 4.1 A graph, walked and differentiated (official tutorial, 2.15 build)
`a = torch.linspace(0., 2. * math.pi, steps=25, requires_grad=True)`, then `b = torch.sin(a)`, `c = 2 * b`, `d = c + 1`, `out = d.sum()`. The results print with `grad_fn=<SinBackward0>`, `<MulBackward0>` and `<AddBackward0>`, `out` prints `tensor(25., grad_fn=<SumBackward0>)`, and walking `d.grad_fn.next_functions` prints `AddBackward0`, then `((MulBackward0, 0), (None, 0))`, `((SinBackward0, 0), (None, 0))`, `((AccumulateGrad, 0),)` for the leaf `a`, and `()`, while `a.grad_fn` prints `None` ✅[^tut-autograd]. After `out.backward()`, `a.grad` starts `2.0000e+00, 1.9319e+00, 1.7321e+00`, which is 2·cos(a), and `print(c.grad)` gives `None` because only leaf nodes get gradients ✅[^tut-autograd].

### 4.2 Gradients pile up until zeroed
In the same tutorial's small model, five more `loss.backward()` calls without zeroing grow the first gradient value of `layer2.weight` from `7.3795` to `24.5258`, `optimizer.zero_grad(set_to_none=False)` then prints all zeros, and the tutorial warns that failing to zero the gradients before the next batch makes them blow up, causing incorrect and unpredictable learning results ✅[^tut-autograd].

### 4.3 Switching recording off
With `a = torch.ones(2, 3, requires_grad=True)`, `b1 = 2 * a` prints with `grad_fn=<MulBackward0>` but after `a.requires_grad = False` `b2 = 2 * a` prints without one; `c2 = a + b` computed inside `with torch.no_grad():` prints with no `grad_fn` while `c1` and `c3` outside carry one; `torch.enable_grad()` turns autograd back on; and `x.detach()` gives a copy detached from the history, which the tutorial needs for matplotlib because implicit conversion to a NumPy array is not enabled for tensors with `requires_grad=True` ✅[^tut-autograd].

### 4.4 A non-scalar output needs a gradient vector
After a loop of `y = y * 2`, `y.backward()` would fail because gradients can only be implicitly computed for scalar outputs; `y.backward(v)` with `v = torch.tensor([0.1, 1.0, 0.0001])` gives `x.grad = tensor([1.0240e+02, 1.0240e+03, 1.0240e-01])` ✅[^tut-autograd].

### 4.5 A vector-Jacobian product checked by hand
With `x = torch.tensor([0.5, 0.75], requires_grad=True)` and `y = torch.log(x[0] * x[1]) * torch.sin(x[1])`, `y.backward(1.0)` gives `x.grad` = `tensor([1.3633, 0.1912])`, the same as the post's hand-computed vector-Jacobian product (Preferred Networks, PyTorch 1.8) ✅[^blog-engine].

### 4.6 A custom `Function` that supports double backward
The tutorial's `Square` saves its input with `ctx.save_for_backward(x)`, returns `grad_out * 2 * x` from `backward`, is checked with `torch.autograd.gradcheck(Square.apply, x)` and `torch.autograd.gradgradcheck(Square.apply, x)` on a double-precision `x` because finite differencing magnifies errors, and `torch.autograd.grad(out, x, create_graph=True)` yields a gradient that is itself a function of x (2x) with its graph constructed ✅[^tut-double].

### 4.7 An inference tensor refuses version reads
`x = torch.ones(1, 2, 3, requires_grad=True)`; inside `with torch.inference_mode():`, `y = x * x`; then `y.requires_grad` is `False` and `y._version` raises `RuntimeError: Inference tensors do not track version counter.` ✅[^infmode].

## 5. Reference & invariants

### 5.1 `backward` and `grad` options
| Option or rule | Value or rule |
|---|---|
| `retain_graph`, `create_graph` | `retain_graph=False` frees the graph; in nearly all cases setting it to `True` is not needed and can often be worked around in a much more efficient way; it defaults to the value of `create_graph`, which defaults to `False` ✅[^init] |
| `backward(create_graph=True)` | Creates a reference cycle between a parameter and its gradient that can cause a memory leak; the docstring recommends `autograd.grad` instead, or else resetting the parameters' `.grad` to `None` after use ✅[^init] |
| Resetting gradients | Setting every `param.grad = None` before each accumulation phase is a valid alternative to `model.zero_grad()` or `optimizer.zero_grad()` that may improve performance for some networks ✅[^ref] |

### 5.2 Grad modes
| API | Rule |
|---|---|
| `torch.no_grad` | Every result has `requires_grad=False` even when inputs require grad, except factory functions or functions that create a new tensor and take a `requires_grad` keyword argument; it is thread-local, works as a decorator, and does not apply to forward-mode AD ✅[^nograd] |
| `torch.inference_mode` | Thread-local and also a decorator; entering it also disables forward-mode AD; it does NOT set evaluation mode, so you must call `model.eval()` as well for proper inference behaviour ✅[^infmode] |
| When to use inference mode | When the computations have no interaction with autograd AND you don't plan to use the tensors created in it in computations recorded by autograd later; the notes recommend trying it where no autograd tracking is needed (data processing, model evaluation) ✅[^notes] |
| Inference tensors | Every non-view tensor allocated inside inference mode is one, and so is a view of one; they have no version counter, so reading their version raises an error; they are immutable outside inference mode (mutating their data or setting `requires_grad=True` there raises); clone outside the mode to get a normal tensor (C++ page labelled main) ✅[^cpp-modes] |
| `model.eval()` / `model.train()` | You are responsible for calling them when the model relies on modules such as `Dropout` or `BatchNorm2d`, and the notes recommend always using `train()` when training and `eval()` when evaluating ✅[^notes] |

### 5.3 The custom `Function` contract
- `forward()` returns a single tensor or a tuple of tensors; in the separate style (as of PyTorch 2.0) `forward` takes no `ctx` and `setup_context()` does only the `ctx` modification, with no compute; the docs recommend the separate style because it is closer to how native operations are implemented and composes with `torch.func` transforms ✅[^ext].
- `backward()` receives one gradient per output and must NEVER modify them in place; it returns one gradient per input, may return `None` for inputs that do not need a gradient or are not tensors, and may return extra gradients for optional arguments as long as they are all `None` ✅[^ext].
- Tensors needed in backward should be saved with `save_for_backward()`, not directly on `ctx`, and non-tensors go directly on `ctx`; in the separate style, an intermediate tensor to be saved must be returned as an output, or `forward` and `setup_context` combined ✅[^ext].
- `mark_dirty()` must mark any input that `forward` modifies in place; `mark_non_differentiable()` must tell the engine that an output is not differentiable (by default every output of differentiable type requires grad, and integral outputs never do); `set_materialize_grads()` defaults to `True`, and with `False` undefined gradients reach `backward` as `None` instead of zero-filled tensors, which the code must handle ✅[^ext].
- The `function.py` docstrings add: in the separate style you must also override `setup_context(ctx, inputs, output)`; `save_for_backward` and `mark_dirty` should each be called at most once, in `setup_context` or `forward`; and the strides of the gradients passed to `backward` are undefined, so implementations must not assume a memory layout ✅[^fn].
- A Function that does not support double backward should declare it by decorating `backward` with `once_differentiable()`, which makes double backward through it an error; `gradcheck` is recommended to check `backward` against a finite-difference Jacobian, as in the docs' example with double-precision inputs, `eps=1e-6` and `atol=1e-4` ✅[^ext]. `gradcheck` checks only inputs of floating point or complex type with `requires_grad=True`, and `gradgradcheck` checks gradients of gradients ✅[^ref].

### 5.4 Error texts
| Text | Raised when |
|---|---|
| `a leaf Variable that requires grad is being used in an in-place operation.` (and `a view of a leaf Variable …` for a view) | An in-place op in grad mode on a leaf that requires grad, or on a view of one ✅[^vtu] |
| `RuntimeError: one of the variables needed for gradient computation has been modified by an inplace operation` | Backward after a tensor it needs was modified in place (shown in the `mark_dirty` docstring) ✅[^fn] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Memory growth from a kept graph
- **What goes wrong.** Under the GPU out-of-memory question, the FAQ says computations on tensors that require gradients keep history by default, so such tensors should not be used in computations that live beyond the training loop, such as tracking statistics; detach them or access their underlying data instead ✅[^faq].
- **The loss example.** In the FAQ's loop, `total_loss += loss` accumulates history across the training loop because `loss` is a differentiable variable with autograd history; the fix is `total_loss += float(loss)` ✅[^faq].
- **A buffer reassigned inside the loop.** In a forum thread, `Yest = Yest + w*X` inside the loop made the graph grow across iterations, because resetting the buffer's value does not remove its history; the fix offered was a separate local name, or plain tensors wrapped for autograd only when needed ✅[^forum-twice].
- **Losing side of a conflict.** A 2017 answer in the same thread records `total_loss += loss.data[0]`, an older API; the 2.15 FAQ's `float(loss)` (Rank 1) governs ✅[^forum-twice].

### 6.2 Detached graphs: a `.grad` that stays `None`
- Only leaf tensors with `requires_grad=True` get gradients accumulated into `.grad` (§3.2). The forum's FAQ post lists the checks: the tensor is a leaf, requires grad, has `grad_fn` `None` (otherwise call `retain_grad()`), gradients are not disabled by `torch.no_grad()` or `set_grad_enabled(False)`, and no non-differentiable operation is involved ✅[^forum-none].
- In that post, a tensor made by a differentiable operation, including `.to()`, which does not look differentiable, is not a leaf and gets no gradient by default, and `.to()` on an `nn.Parameter` overwrites the leaf parameter with a non-leaf tensor that is deregistered from the model; the output of a non-differentiable operation has `requires_grad=False`, and backward then fails with `RuntimeError: element 0 of tensors does not require grad and does not have a grad_fn` ✅[^forum-none].

### 6.3 Misconception: "`model.eval()` turns off gradients"
False. Evaluation mode is not a mechanism to locally disable gradient computation; it is orthogonal to no-grad and inference mode ✅[^notes]. The harm: with `eval()` alone gradient computation stays enabled, so the evaluation misses what `no_grad` gives, reduced memory consumption for computations that would otherwise have `requires_grad=True` ✅[^nograd]. The reverse mistake breaks too: `inference_mode` does not set evaluation mode, so without `model.eval()` dropout and batch normalization do not get their inference behaviour ✅[^infmode]. Do instead: call `model.eval()` and also wrap the evaluation in `torch.no_grad()` or `torch.inference_mode()`.

### 6.4 Misconception: "`retain_graph=True` fixes the second-backward error"
The 2017 error text says "Specify retain_graph=True when calling backward the first time", and an early answer explains that backward deletes intermediary results to reduce memory, so all but the last backward call should pass `retain_graph=True` ✅[^forum-twice]. That holds only when you mean to run backward twice through one graph: the PyTorch 2.15 docstring says that in nearly all cases setting `retain_graph=True` is not needed and can often be worked around in a much more efficient way ✅[^init]. The harm, in the same thread: with `retain_graph=True` the loop ran for a long time and seemed to keep adding to the graph, and the real cause was history carried across iterations (§6.1) ✅[^forum-twice]. Do instead: find the tensor that carries the previous iteration's graph and cut it.

### 6.5 Misconception: "`.data` is the same as `.detach()`"
False. A forum thread quotes the docs: changes made through `x.data` are not tracked by autograd, so the gradients are incorrect if `x` is needed in backward, while `x.detach()` also shares the data but has its in-place changes reported by autograd; an answer there adds that after an in-place change to `b.data` the engine computes the gradient with no error, so the gradient is silently wrong ✅[^forum-data]. Do instead: use `.detach()`. The FAQ's "access its underlying data" (§6.1, Rank 1) is advice for reading values into statistics, and the FAQ says nothing there about modifying them ✅[^faq].

### 6.6 Misconception: "`inference_mode` is just a faster `no_grad`"
Not quite: it is also more restrictive, since tensors created in it cannot be used in computations recorded by autograd, and the `inference_mode` page advises benchmarking with and without it when avoiding that use is hard, adding that you can always use `no_grad` instead ✅[^infmode]. Inference tensors are also immutable outside inference mode (C++ page labelled main) ✅[^cpp-modes]. The harm is errors after enabling it: the notes say to check that tensors created in inference mode are not used in recorded computations after exiting it, and to switch back to no-grad mode if that use cannot be avoided ✅[^notes].

### 6.7 In-place operations
- The docs discourage in-place operations in most cases: autograd's aggressive buffer freeing and reuse means they rarely lower memory by a significant amount ✅[^notes].
- A custom `Function` that modifies its input in place without `mark_dirty` would lead to wrong gradients that the engine cannot detect; with `mark_dirty`, backward raises the "modified by an inplace operation" error ✅[^fn].
- **When the version check fires.** The reference page says the error is raised once the backward pass is started ✅[^ref]; the notes place it at the access to `saved_tensors` ✅[^notes]. Both are Rank 1, and `function.py` (§3.5) shows they agree: backward accesses the saved tensors, so the error appears during backward.

### 6.8 Custom `Function` traps
- Intermediate results of `forward` should not be saved and used directly in `backward`: `forward` runs in no-grad mode, so the backward graph of the gradients misses the operations that computed them, which leads to incorrect gradients ✅[^tut-double].
- `function.py` says the gradient `backward` receives for a non-differentiable output is always a zero tensor of the output's shape ✅[^fn], while the extending notes give `None` for undefined gradients under `set_materialize_grads(False)` (§5.3). Both are Rank 1 and fit together: zeros under the default `True`, `None` under `False`.
## References
- [Autograd mechanics](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: graph recording and rebuild, `requires_grad`, leaves, saved tensors, version counter, grad modes, eval mode, in-place checks, the second-backward error. [^notes]
- [Automatic differentiation package - torch.autograd](https://docs.pytorch.org/docs/2.15/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: scope and types, `backward`/`grad`, `.grad`, `retain_grad`, `Function`, `Node`, gradient layouts, `gradcheck`, when the in-place error is raised. [^ref]
- [Extending PyTorch](https://docs.pytorch.org/docs/2.15/notes/extending.html) — PyTorch, 2026 (2.15). Rank 1. Backs: the custom `Function` contract and `gradcheck` usage. [^ext]
- [torch/autograd/\_\_init\_\_.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/autograd/__init__.py) — PyTorch, 2026. Rank 1. Backs: accumulation, `retain_graph`, `create_graph`, the `create_graph` leak. [^init]
- [torch/autograd/function.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/autograd/function.py) — PyTorch, 2026. Rank 1. Backs: the saved-tensor check, `setup_context`, call-once rules, strides, `mark_dirty` example and error text, zero gradients for non-differentiable outputs. [^fn]
- [torch/csrc/autograd/VariableTypeUtils.h at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/csrc/autograd/VariableTypeUtils.h) — PyTorch, 2026. Rank 1. Backs: the leaf in-place check and its error texts. [^vtu]
- [torch.no_grad](https://docs.pytorch.org/docs/2.15/generated/torch.no_grad.html) — PyTorch, 2026 (2.15). Rank 1. Backs: no-grad results, factory exception, thread-local, forward AD, memory. [^nograd]
- [torch.autograd.grad_mode.inference_mode](https://docs.pytorch.org/docs/2.15/generated/torch.autograd.grad_mode.inference_mode.html) — PyTorch, 2026 (2.15). Rank 1. Backs: inference mode vs no_grad, thread-local, forward AD, eval warning, version-counter error. [^infmode]
- [Gradient Modes (C++ API)](https://docs.pytorch.org/cppdocs/api/autograd/modes.html) — PyTorch, living (labelled main). Rank 1. Backs: inference tensor definition and restrictions. [^cpp-modes]
- [Frequently Asked Questions](https://docs.pytorch.org/docs/2.15/notes/faq.html) — PyTorch, 2026 (2.15). Rank 1. Backs: history kept across the loop, `float(loss)`. [^faq]
- [The Fundamentals of Autograd](https://docs.pytorch.org/tutorials/beginner/introyt/autogradyt_tutorial.html) — PyTorch Tutorials, 2026 (build 2.15.0+cu132). Rank 1. Backs: printed graph walk and gradients, accumulation, switching recording off, non-scalar backward. [^tut-autograd]
- [Double Backward with Custom Functions](https://docs.pytorch.org/tutorials/intermediate/custom_function_double_backward_tutorial.html) — PyTorch Tutorials, 2021 (build 2.15.0+cu132). Rank 1. Backs: recording inside a custom Function, `Square`, intermediates. [^tut-double]
- [How Computational Graphs are Constructed in PyTorch](https://pytorch.org/blog/computational-graphs-constructed-in-pytorch/) — Preferred Networks on the PyTorch blog, 2021. Rank 4. Backs: the `MulBackward0` example. [^blog-graph]
- [Overview of PyTorch Autograd Engine](https://pytorch.org/blog/overview-of-pytorch-autograd-engine/) — Preferred Networks on the PyTorch blog, 2021 (PyTorch 1.8). Rank 4. Backs: reverse mode, no Jacobian, the vector-Jacobian worked run. [^blog-engine]
- [Why are my tensor's gradients unexpectedly None or not None?](https://discuss.pytorch.org/t/why-are-my-tensors-gradients-unexpectedly-none-or-not-none/111461) — PyTorch Forums, 2021. Rank 6. Backs: the `None`-gradient checklist, `.to()`, the "element 0" error. [^forum-none]
- [RuntimeError: Trying to backward through the graph a second time…](https://discuss.pytorch.org/t/runtimeerror-trying-to-backward-through-the-graph-a-second-time-but-the-buffers-have-already-been-freed-specify-retain-graph-true-when-calling-backward-the-first-time/6795) — PyTorch Forums, 2017. Rank 6. Backs: the second-backward error, graph growth, `loss.data[0]`. [^forum-twice]
- [How to understand "detach() is safe but .data is not"](https://discuss.pytorch.org/t/how-to-understand-detach-is-safe-but-data-is-not/35488) — PyTorch Forums, 2019. Rank 6. Backs: `.data` vs `.detach()`. [^forum-data]

## Related
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — the chain rule, a hand-versus-autograd lab, `gradcheck` basics.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — `zero_grad` and `set_to_none`, `eval()` versus `no_grad()`, the forgotten-`zero_grad` lab.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md` — saved-tensor hooks, activation checkpointing, gradient accumulation across micro-batches.
- `machine-learning/deep-learning/optimizers-and-learning-rate-schedules.md` — what the optimizer does with `.grad`.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — determinism of backward kernels.
- `performance/code-review/problem-classes-ml-and-llm-applications.md` — `total_loss += loss` and `loss.item()` as performance problem classes.
- `python/`, `floating-point/` — the language and the number formats.
