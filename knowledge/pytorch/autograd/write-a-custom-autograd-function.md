---
schema: knowledge-doc/v1
type: how-to
topic: pytorch/autograd
status: verified
applies-to: ["PyTorch 2.15 (docs, tutorials and source at tag v2.15.0)", "CPU lab of 2026-12-16: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, autograd, autograd-function, save_for_backward, setup_context, mark_dirty, mark_non_differentiable, once_differentiable, gradcheck, double-backward]
derived-from: [pytorch/autograd/autograd-deep-dive.md]
ranked-sources: true
---

# Write a custom `torch.autograd.Function`

## Summary
**TL;DR:** Subclass `torch.autograd.Function`, implement the static methods `forward()` and `backward()`, and use the operation through the class method `apply`, never by calling `forward()` directly ✅[^ref]. Save the tensors backward needs with `ctx.save_for_backward()`, tell the engine about in-place changes and non-differentiable outputs with the `ctx` marking methods, and validate the gradient formula with `torch.autograd.gradcheck()` ✅[^ext].
**Use this when:** a computation in your model is not differentiable by autograd or relies on a non-PyTorch library such as NumPy, and you still want it to chain with other operations and take part in `backward()` ✅[^ext].
**Not this doc:** how the graph records and replays built-in operations → `pytorch/autograd/dynamic-graph-and-backward.md`; switching recording off → `pytorch/autograd/gradient-modes.md`; forward-mode automatic differentiation and `torch.func` transforms (not covered in this subtopic).

## Goal & prerequisites
**End state:** a class whose `apply` behaves like a built-in differentiable operation: its result carries a `grad_fn`, `backward()` flows through your formula, and `gradcheck` returns `True` for it.

A custom `Function` is a hand-written tape entry: autograd (PyTorch's automatic differentiation engine) normally writes, for each operation, the rule that turns the gradient of the output into the gradient of the inputs; here you write both the operation (`forward`) and that rule (`backward`) yourself. `ctx` is the context object, a small bag that carries what `forward` knows over to `backward`.

Before you start, check that you need one:

- If the function can already be written with PyTorch's built-in operations, autograd is (most likely) already able to record its backward graph; the docs say to consider a plain Python function ✅[^ext].
- If you need to keep state such as trainable parameters, you should (also) use a custom module; to alter gradients during backward or perform a side effect, consider a tensor or module hook (a callback you register on a tensor or module) ✅[^ext].

You need PyTorch 2.15 and the derivative of your operation written out by hand. The separate `forward()`/`setup_context()` style of step 2 exists as of PyTorch 2.0 ✅[^ext].

## Steps
1. **Subclass `Function` and declare the methods as static.** Implement `forward()` and `backward()` as `@staticmethod`s ✅[^ref]. The class below is the one the lab run checked (Verify):

   ```python
   import torch

   class Square(torch.autograd.Function):
       @staticmethod
       def forward(ctx, x):
           ctx.save_for_backward(x)      # an input needed by backward
           return x * x

       @staticmethod
       def backward(ctx, grad_out):
           (x,) = ctx.saved_tensors
           return 2 * x * grad_out       # d(x*x)/dx times the incoming gradient
   ```

2. **Choose the style.** Either a "combined" `forward(ctx, *args)` that also sets up `ctx`, as above, or, as of PyTorch 2.0, a separate `forward(*args)` that takes no `ctx` plus a `setup_context(ctx, inputs, output)` method where the `ctx` modification happens; in the separate style `forward()` should have the compute and `setup_context()` should only modify `ctx` ✅[^ext]. The docs recommend the separate style because it is closer to how PyTorch's native operations are implemented and it composes with `torch.func` transforms; the combined style is more flexible because it can save intermediates without returning them as outputs ✅[^ext].
3. **Write `forward()`.** It can take as many arguments as you want, of any Python type, and can return either a single tensor or a tuple of tensors ✅[^ext]. Tensor arguments that track history are converted to ones that don't before the call and their use is registered in the graph; this logic considers only tensors that are direct arguments, not tensors inside lists, dicts or other data structures ✅[^ext]. Autograd records nothing for the operations performed inside `forward`; when it completes, your `backward` becomes the `grad_fn` of each output ✅[^tut-double].
4. **Save what `backward` needs.** `save_for_backward()` should be used for any tensors needed in the backward pass, as opposed to storing them directly on `ctx`; it cannot take non-tensors, which you should store directly on `ctx` ✅[^ext]. The source docstring adds that it should be called at most once, in either `setup_context` or `forward`, and only with tensors ✅[^fn]. In the separate style, an intermediate tensor computed in `forward()` can be saved only if it is returned as an output, or else by combining `forward` and `setup_context` ✅[^ext].
5. **Call the marking methods that apply.**
   - `ctx.mark_dirty(...)` must be used to mark any input that `forward` modifies in place ✅[^ext]. It should be called at most once, and all its arguments should be inputs ✅[^fn].
   - `ctx.mark_non_differentiable(...)` must be used to tell the engine that an output is not differentiable; by default all output tensors of a differentiable type are set to require gradient, and tensors of integral types are never marked as requiring gradients ✅[^ext]. It should be called at most once, with tensor outputs as arguments ✅[^fn].
   - `ctx.set_materialize_grads(False)` can be used so that undefined gradients reach `backward` as `None` instead of tensors filled with zeros; your code then needs to handle `None` as if it were a tensor of zeros. The default is `True` ✅[^ext].
6. **Write `backward()`.** It is given as many tensor arguments as there were outputs, each the gradient with respect to that output, and it is important never to modify these in place ✅[^ext]. It should return as many tensors as there were inputs, each the gradient with respect to its input; you can return `None` for inputs that did not require gradient (`ctx.needs_input_grad` is a tuple of booleans, one per input) or that were not tensors, and you can return more gradients than there were inputs for optional arguments, as long as the extra ones are all `None` ✅[^ext]. Do not assume a memory layout: the strides (the step sizes that map an index to a position in memory) of the gradients passed to `backward` are undefined ✅[^fn].
7. **Declare double backward support.** Double backward means differentiating the gradient itself, as `torch.autograd.grad(out, x, create_graph=True)` does. The operations inside `backward` are recorded only if `create_graph` is specified ✅[^tut-double]. If your `Function` does not support double backward, you should declare it by decorating `backward` with `once_differentiable()`; attempts to perform double backward through it then produce an error ✅[^ext].
8. **Use it through `apply`.** Call `Square.apply(x)`; do not call `forward()` directly ✅[^ref]. The docs recommend either aliasing `apply` or wrapping it in a function, which lets you support default and keyword arguments ✅[^ext].

## Verify
Run `gradcheck`, which compares the Jacobian (the table of all partial derivatives) computed with your `backward` element-wise against one computed numerically by finite differencing; the docs recommend it ✅[^ext]:

```python
x = torch.tensor([3.], dtype=torch.double, requires_grad=True)
print("gradcheck:", torch.autograd.gradcheck(Square.apply, (x,)))
```

Expected: `True`. `gradcheck` takes a tuple of tensors and returns `True` if the gradients evaluated with them are close enough to the numerical approximations ✅[^ext]. In the lab run, these two lines on the `Square` class of step 1 printed `gradcheck: True` ✅[^lab].

- Use double-precision inputs with `requires_grad=True`: the tutorial uses double precision because the finite differencing method magnifies errors ✅[^tut-double], and `gradcheck` checks only inputs of floating point or complex type that have `requires_grad=True` ✅[^ref]. The docs' own call is `gradcheck(linear, input, eps=1e-6, atol=1e-4)` on double-precision inputs ✅[^ext].
- If the function is used in higher order derivatives, check them with `gradgradcheck` from the same package ✅[^ext]; the tutorial runs `torch.autograd.gradgradcheck(Square.apply, x)` on its own `Square` ✅[^tut-double].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Gradients are wrong and nothing is raised after `forward` changed an input in place | The input was not passed to `mark_dirty`; the source's example says this would lead to wrong gradients that the engine would not know about ✅[^fn] | Give every tensor modified in place in `forward` to `ctx.mark_dirty()` ✅[^fn] |
| `RuntimeError: one of the variables needed for gradient computation has been modified by an inplace operation` on `backward()` | With `mark_dirty` in place, the engine detects that a tensor another operation needs was changed; the source's `mark_dirty` example shows this error ✅[^fn] | Do not modify in place a tensor that an earlier operation saved, or compute out of place |
| Second-order gradients are wrong, or `grad_x` has no backward graph | An intermediate result of `forward` was saved and used directly in `backward`: `forward` runs in no-grad mode, so the backward graph of the gradients does not include the operations that computed it ✅[^tut-double] | Return the intermediates as outputs so that the backward graph is constructed, and define their gradient formula ✅[^tut-double][^ext] |
| An error containing "trying to differentiate twice a function that was marked with @once_differentiable" | Double backward through a `Function` whose `backward` is decorated with `once_differentiable` ✅[^fn] | Implement `backward` with differentiable operations and remove the decorator, or do not differentiate twice through it |
| No gradient flows back for a tensor kept on `ctx` during double backward | Tensors saved with `save_for_backward` can have gradients flowing back; tensors saved on `ctx` won't ✅[^ext] | Make it an output of the `Function` and save it with `save_for_backward` ✅[^ext] |
| Memory stays in use until the end of the iteration | A tensor stored directly on `ctx` remains alive for the lifetime of the autograd graph, typically until the end of the iteration ✅[^ext] | Use `save_for_backward`, which allows the engine to clear the tensors as soon as that `Function`'s backward computation completes ✅[^ext] |
| `backward` receives `None` where a gradient tensor was expected | `set_materialize_grads(False)` was called ✅[^ext] | Handle `None` as zeros, as the docs' example does by returning `None` early, or leave the default `True` ✅[^ext] |
| The gradient for a non-differentiable output is all zeros | For an output passed to `mark_non_differentiable`, You still need to accept a gradient for it in `backward`, and the source docstring says it is always going to be a zero tensor with that output's shape ✅[^fn] | Expected; ignore that argument |
| A tensor passed inside a list or dict is not treated as an input of the graph | Only tensors that are direct arguments of the call are considered ✅[^ext] | Pass tensors as direct arguments |
| A non-tensor argument's returned gradient causes trouble | Gradients of non-tensor arguments to `forward` must be `None` ✅[^ext] | Return `None` in that position |

## Takeaways
- Call a custom `Function` through `apply`, and wrap `apply` in a plain function for default arguments. [rule-candidate]
- Save tensors with `ctx.save_for_backward()`; keep only non-tensors on `ctx`. [rule-candidate]
- Run `gradcheck` on double-precision inputs before trusting a hand-written `backward`. [rule-candidate]
- Pass every input that `forward` modifies in place to `ctx.mark_dirty()`; without it wrong gradients go undetected.
- Decorate `backward` with `once_differentiable` when it cannot be differentiated again.

## Verification status
- Verified: 50 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p02_autograd.txt` holds this run. [^lab]
- [Extending PyTorch](https://docs.pytorch.org/docs/2.15/notes/extending.html) — PyTorch, 2026 (2.15). Rank 1. Backs: when to use, the four steps, `forward`, `setup_context`, `backward`, the `ctx` methods, `once_differentiable`, `gradcheck` usage. [^ext]
- [Automatic differentiation package - torch.autograd](https://docs.pytorch.org/docs/2.15/autograd.html) — PyTorch, 2026 (2.15). Rank 1. Backs: subclass, static methods, `apply`, what `gradcheck` checks. [^ref]
- [torch/autograd/function.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/autograd/function.py) — PyTorch, 2026. Rank 1. Backs: call-once rules, strides, the `mark_dirty` example and its error, zero gradients for non-differentiable outputs, the `once_differentiable` error text. [^fn]
- [Double Backward with Custom Functions](https://docs.pytorch.org/tutorials/intermediate/custom_function_double_backward_tutorial.html) — PyTorch Tutorials, 2021 (build 2.15.0+cu132). Rank 1. Backs: recording inside a custom Function, double precision for `gradcheck`, intermediates. [^tut-double]

## Related
- `pytorch/autograd/dynamic-graph-and-backward.md` — saved tensors, the version counter and the in-place checks a custom function plugs into.
- `pytorch/autograd/gradient-modes.md` — no-grad mode, in which `forward` runs.
- `pytorch/autograd/autograd-deep-dive.md` — the judged deep dive this doc was distilled from.
- `machine-learning/deep-learning/neural-networks-and-backpropagation.md` — the chain rule and `gradcheck` basics.
