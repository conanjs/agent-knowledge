---
schema: knowledge-doc/v1
type: how-to
topic: pytorch/nn-and-training
status: verified
applies-to: ["PyTorch 2.15", "Lab: PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [pytorch, training-loop, evaluation-loop, zero_grad, backward, optimizer-step, scheduler-step, eval, no_grad, troubleshooting]
derived-from: [pytorch/nn-and-training/nn-and-training-deep-dive.md]
ranked-sources: true
---

# Writing a PyTorch training and evaluation loop

## Summary
**TL;DR:** Per batch: clear the gradients, run the model and the loss, call `loss.backward()`, then `optimizer.step()`; step the learning-rate scheduler only after the optimizer's update ✅[^optim]. Put the model in training mode with `model.train()` before the training batches, and evaluate with both `model.eval()` and `torch.no_grad()` ✅[^tut-opt][^autograd].
**Use this when:** you write a new training loop, review one, or a loop runs but its losses, gradients, learning rates or validation scores look wrong.
**Not this doc:** what registration, `state_dict` and the two modes are → `pytorch/nn-and-training/modules-parameters-and-buffers.md`; exact defaults of optimizers, schedulers and `torch.nn.init` → `pytorch/nn-and-training/optimizers-and-schedulers.md`; framework-neutral loop anatomy and a debugging playbook → `machine-learning/deep-learning/training-loop-and-debugging.md`.

## Goal & prerequisites
**End state:** a loop that, each epoch (one pass over the training data), updates the weights once per batch with fresh gradients, evaluates on held-out data without changing the model or recording gradients, and changes the learning rate at the moment its scheduler expects.

**You need:**
- PyTorch 2.15.
- A model: a subclass of `torch.nn.Module`, the base class your models should subclass ✅[^mod].
- A loss function, and two iterables of `(inputs, targets)` batches: one for training, one for validation. Building them is outside this doc.

**Five words used below.** Think of a hiker walking downhill in fog.

| Term | Plain meaning | In code |
|---|---|---|
| Loss | How wrong the model is on a batch: the hiker's altitude | `loss = loss_fn(model(inputs), targets)` |
| Gradient | The slope under each weight, stored on the weight | `param.grad`, filled by `loss.backward()` |
| Optimizer | The legs: takes one step downhill from the stored slopes | `optimizer.step()` |
| Learning-rate (lr) scheduler | Decides how long the next steps are | `scheduler.step()` |
| Mode | Whether layers such as Dropout and BatchNorm (batch normalization) behave as in training or as in evaluation | `model.train()`, `model.eval()` |

## Steps
1. **Finish the model first, including its device.** `Module.cuda()` makes the associated parameters and buffers different objects, so it should be called before constructing the optimizer if the module will live on the GPU (graphics processing unit) while being optimized ✅[^mod].
2. **Create the optimizer from the model's parameters.** Pass an iterable of the parameters, for example `model.parameters()` ✅[^optim][^tut-opt].
3. **Create the scheduler from the optimizer, if you use one.** Creating it overwrites the optimizer's `param_group["lr"]` values; when you restore a checkpoint (the saved state of an interrupted training run), create the scheduler before calling the optimizer's `load_state_dict` ✅[^lrs].
4. **At the start of each epoch's training part, call `model.train()`.** The autograd note recommends always using `model.train()` when training, even if you are not sure the model has training-mode specific behaviour ✅[^autograd].
5. **For each batch, clear the gradients with `optimizer.zero_grad()`.** Gradients by default add up, so they are zeroed explicitly at each iteration to prevent double-counting ✅[^tut-opt]. The default `set_to_none=True` sets them to `None` instead of zero ✅[^optpy].
6. **Run the forward pass by calling the model, and compute the loss.** Call the module instance rather than `forward()`: the call runs the registered hooks (functions attached to a module that run around its forward pass), and calling `forward()` directly silently ignores them ✅[^mod].
7. **Call `loss.backward()`.** PyTorch deposits the gradient of the loss with respect to each parameter ✅[^tut-opt].
8. **Call `optimizer.step()`.** It updates the parameters and can be called once the gradients are computed ✅[^optim].
9. **Only for a per-batch scheduler, call `scheduler.step()` here.** `CyclicLR` and `OneCycleLR` change the learning rate after every batch, so their `step` should be called after each training batch ✅[^lrs].
10. **After the training batches, call `model.eval()`.** The note recommends `model.eval()` whenever you evaluate (validation or testing) ✅[^autograd].
11. **Run the validation batches inside `with torch.no_grad():`.** The official test loop does so to ensure that no gradients are computed and to reduce unnecessary gradient computations and memory usage ✅[^tut-opt]. Do not call `backward()` or `optimizer.step()` here; the transfer-learning tutorial runs them only in its training phase ✅[^tut-tl].
12. **Step a per-epoch scheduler now, after the epoch's optimizer updates.** Learning-rate scheduling should be applied after the optimizer's update, and the documentation's example calls `scheduler.step()` once per epoch after the batch loop ✅[^optim]. For `ReduceLROnPlateau`, call `scheduler.step(val_loss)` after validation ✅[^lrs].
13. **Go back to step 4 for the next epoch.** The transfer-learning tutorial sets `model.train()` or `model.eval()` at the start of every phase of every epoch ✅[^tut-tl].

The steps as one loop. The optimizer and scheduler values are those of the `torch.optim` page's example (`SGD` with `lr=0.01, momentum=0.9`, `ExponentialLR` with `gamma=0.9`) ✅[^optim]; `Net`, `loss_fn`, the loaders, `device` and `epochs` are yours. This listing was assembled from the cited official loops and was not run in the lab.

```python
model = Net().to(device)                                                  # step 1
optimizer = torch.optim.SGD(model.parameters(), lr=0.01, momentum=0.9)    # step 2
scheduler = torch.optim.lr_scheduler.ExponentialLR(optimizer, gamma=0.9)  # step 3

for epoch in range(epochs):
    model.train()                                                         # step 4
    for inputs, targets in train_loader:
        inputs, targets = inputs.to(device), targets.to(device)
        optimizer.zero_grad()                                             # step 5
        loss = loss_fn(model(inputs), targets)                            # step 6
        loss.backward()                                                   # step 7
        optimizer.step()                                                  # step 8
                                                                          # step 9: per-batch scheduler only
    model.eval()                                                          # step 10
    val_loss = 0.0
    with torch.no_grad():                                                 # step 11
        for inputs, targets in val_loader:
            inputs, targets = inputs.to(device), targets.to(device)
            val_loss += loss_fn(model(inputs), targets).item()
    val_loss /= len(val_loader)
    scheduler.step()                                                      # step 12
    print(f"epoch {epoch + 1}: val loss {val_loss:.6f}, lr {scheduler.get_last_lr()}")
```

## Verify
| Check | Command | Expected result |
|---|---|---|
| The mode is what you think | `print(model.training)` inside the training part, and again inside the validation part | `True`, then `False`: `training` is the boolean that tells which mode the module is in, and `eval()` is equivalent to `train(False)` ✅[^mod] |
| No scheduler-order warning | Read the run's warnings | No warning whose message starts ``Detected call of `lr_scheduler.step()` before `optimizer.step()`.``; that `UserWarning` is what the first wrongly ordered call produces ✅[^lrs] |
| Gradients are cleared | `print(next(model.parameters()).grad)` right after `optimizer.zero_grad()` | `None` with the default `set_to_none=True` ✅[^optpy] |
| Loss falls and the metric rises over epochs | Print the loss during training and the validation metric per epoch | For the official tutorial's own loop and model (`learning_rate = 1e-3`, `batch_size = 64`, 10 epochs) the page shows a first loss of `2.304587`, `Accuracy: 48.8%, Avg loss: 2.151950` after epoch 1 and `Accuracy: 70.6%, Avg loss: 0.791558` after epoch 10 ✅[^tut-opt]. Your numbers will differ; the direction is the check |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Validation or inference results are off, and BatchNorm's running statistics change during validation | `model.eval()` was not called: BatchNorm keeps updating its running statistics, now with validation data, and Dropout keeps dropping activations ✅[^autograd][^f-eval]. In the lab run, `Dropout(0.5)` on eight ones printed `[0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 2.0, 2.0]` in training mode and eight `1.0` after `eval()` ✅[^lab] | Call `model.eval()` before evaluating and `model.train()` before training ✅[^autograd] |
| Evaluation uses more memory or time than expected, although `model.eval()` is called | `eval()` is not a mechanism to disable gradient computation ✅[^autograd]; in the lab run the output of a module in evaluation mode still had `requires_grad` `True` ✅[^lab] | Add `with torch.no_grad():` around the evaluation; a forum answer says it reduces memory usage and speeds up computations ✅[^f-eval] |
| Dropout or BatchNorm still behaves as in training inside `torch.no_grad()` | `no_grad` works with the autograd engine; it does not change a module's mode ✅[^f-eval]. In the lab run, BatchNorm's running mean moved from 0.2 to 0.38 inside `no_grad()` ✅[^lab] | Call `model.eval()` as well |
| Gradients grow from step to step | `zero_grad()` is missing, so each backward pass adds to the stored gradient and the gradients of successive minibatches mix ✅[^f-zero]. In the lab run, three steps on a constant input without `zero_grad()` printed `weight.grad over 3 steps without zero_grad: [1.0, 2.0, 3.0]` ✅[^lab] | Call `optimizer.zero_grad()` once per batch, between one `optimizer.step()` and the next `backward()` |
| A `UserWarning` whose message starts ``Detected call of `lr_scheduler.step()` before `optimizer.step()`.`` | The scheduler stepped first, which skips the first value of the learning-rate schedule ✅[^optim]. In the lab run, one early `StepLR` step raised this warning ✅[^lab] | Call `optimizer.step()` first, then `scheduler.step()` ✅[^optim] |
| Results cannot be reproduced after upgrading to PyTorch 1.1.0 | Before 1.1.0 the scheduler was expected to be called before the optimizer's update ✅[^optim] | Check whether `scheduler.step()` is called at the wrong time ✅[^optim] |
| A `CyclicLR` or `OneCycleLR` is stepped once per epoch | These two change the learning rate after every batch ✅[^lrs] | Move their `step()` to after each training batch (step 9) ✅[^lrs] |
| Learning rates are back at their initial values after resuming from a checkpoint | The scheduler was created after the optimizer's `load_state_dict`, and creating a scheduler overwrites the loaded learning rates ✅[^lrs] | Create the scheduler first, then load the optimizer's state ✅[^lrs] |
| `optimizer.step()` runs but the model's weights do not change | The optimizer holds other tensor objects than the model now has. `Module.cuda()` after the optimizer was built makes the parameters different objects ✅[^mod]; a forum answer names the worst case: the optimizer might not update the passed parameters ✅[^f-order22]. In the lab run, a weight replaced by a new `nn.Parameter` after the optimizer was built printed `new weight updated by optimizer: False \| optimizer still holds old tensor: True` ✅[^lab] | Build the optimizer after the model is final and on its device (step 1). A 2025 forum answer says parameters are moved in place, so creating the optimizer first should be fine, and still recommends finishing model setup first ✅[^f-order25]; the documented order governs |
| A loaded model performs as if it was never trained, with no error | `strict=False` hid the mismatch: in a forum case the strict load showed missing keys, whose `module.` prefix had been added by `nn.DataParallel` ✅[^f-dp] | Load with the default `strict=True`, or read the returned `missing_keys` and `unexpected_keys` ✅[^mod] |
| Code that reads `param.grad` after `zero_grad()` fails on `None` | The default `set_to_none=True` sets gradients to `None` ✅[^optpy]; the lab run printed `grad after zero_grad(): None` ✅[^lab] | Handle `None`, or pass `set_to_none=False`, which printed `[[0.0, 0.0]]` in the lab run ✅[^lab] |
| `ValueError` when a `ReduceLROnPlateau` is put inside `SequentialLR` or `ChainedScheduler` | It is not supported there because its `step` requires extra arguments ✅[^lrs] | Step it on its own with `scheduler.step(val_loss)` after validation ✅[^lrs] |

## Takeaways
- Keep the order fixed: `zero_grad()`, forward, `backward()`, `optimizer.step()`, then `scheduler.step()`. [rule-candidate]
- Every training part starts with `model.train()`; every evaluation part starts with `model.eval()` and runs under `torch.no_grad()`. [rule-candidate]
- Model first, optimizer second, scheduler third; on resume, the scheduler is created before the optimizer's state is loaded. [rule-candidate]
- Read a scheduler's docstring to learn whether it is stepped per batch or per epoch.
- A missing `zero_grad()` or `eval()` raises no error; check gradients and `model.training` when numbers look wrong.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/pytorch/lab-2026-12-16/` — CPU lab of 2026-12-16 (PyTorch 2.15.0+cpu, Python 3.12.7, NumPy 2.5.5, Windows 11 x64); `out/p03_nn.txt` holds this run. [^lab]
- [torch.optim (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/optim.html) — PyTorch Foundation, 2026. Rank 1. Backs: the order of `optimizer.step()` and `scheduler.step()`, optimizer construction, the example loop's values, the 1.1.0 change. [^optim]
- [Module (PyTorch 2.15 documentation)](https://docs.pytorch.org/docs/2.15/generated/torch.nn.Module.html) — PyTorch Foundation, 2026. Rank 1. Backs: `cuda()` before the optimizer, calling the instance, the `training` flag, `load_state_dict` return value. [^mod]
- [Autograd mechanics (PyTorch 2.15 notes)](https://docs.pytorch.org/docs/2.15/notes/autograd.html) — PyTorch Foundation, 2026. Rank 1. Backs: when to call `train()` and `eval()`, evaluation mode is not a gradient switch. [^autograd]
- [torch/optim/optimizer.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/optim/optimizer.py) — PyTorch, 2026. Rank 1. Backs: `zero_grad(set_to_none=True)`. [^optpy]
- [torch/optim/lr_scheduler.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/optim/lr_scheduler.py) — PyTorch, 2026. Rank 1. Backs: per-batch schedulers, `ReduceLROnPlateau`, restore order, the warning. [^lrs]
- [Optimizing Model Parameters (PyTorch Tutorials 2.15.0)](https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html) — PyTorch Foundation, 2026. Rank 1. Backs: the three optimization steps, the test loop under `torch.no_grad()`, the printed losses and accuracies. [^tut-opt]
- [Transfer Learning tutorial source (pytorch/tutorials)](https://github.com/pytorch/tutorials/blob/5277794075fd393cf24f139ac978f96bc06b5aa3/beginner_source/transfer_learning_tutorial.py) — PyTorch, living. Rank 1. Backs: train and validation phases per epoch, `backward()` and `step()` only when training. [^tut-tl]
- [model.eval() vs with torch.no_grad()](https://discuss.pytorch.org/t/model-eval-vs-with-torch-no-grad/19615) — PyTorch Forums, 2018. Rank 6. Backs: Troubleshooting, Dropout in eval mode, `no_grad` versus `eval()`. [^f-eval]
- [Why do we need to set the gradients manually to zero in pytorch?](https://discuss.pytorch.org/t/why-do-we-need-to-set-the-gradients-manually-to-zero-in-pytorch/4903) — PyTorch Forums, 2017. Rank 6. Backs: Troubleshooting, mixed minibatch gradients. [^f-zero]
- [What's the proper order of model.to(device) and optim(model.parameters())?](https://discuss.pytorch.org/t/whats-the-proper-order-of-model-to-device-and-optim-model-parameters-thanks/147274) — PyTorch Forums, 2022. Rank 6. Backs: Troubleshooting, the harm of the wrong order. [^f-order22]
- [Does the optimizer have to be created after model is moved to the GPU?](https://discuss.pytorch.org/t/does-the-optimizer-have-to-be-created-after-model-is-moved-to-the-gpu/221397) — PyTorch Forums, 2025. Rank 6. Backs: Troubleshooting, the in-place counter-observation. [^f-order25]
- [Very bad performance after loading from pth file](https://discuss.pytorch.org/t/very-bad-performance-after-loading-from-pth-file/190092) — PyTorch Forums, 2023. Rank 6. Backs: Troubleshooting, the `module.` prefix case. [^f-dp]

## Related
- `pytorch/nn-and-training/modules-parameters-and-buffers.md` — registration, `state_dict`, and mode versus no-grad.
- `pytorch/nn-and-training/optimizers-and-schedulers.md` — exact defaults, scheduler classes and `torch.nn.init`.
- `pytorch/nn-and-training/nn-and-training-deep-dive.md` — the full investigation this doc was distilled from.
- `machine-learning/deep-learning/training-loop-and-debugging.md` — loop anatomy and the debugging playbook, framework-neutral.
- `machine-learning/deep-learning/mixed-precision-and-memory-saving.md`, `machine-learning/deep-learning/distributed-training.md` — the next things a loop grows into.
- `machine-learning/ml-systems/reproducibility-and-determinism.md` — deterministic runs.
