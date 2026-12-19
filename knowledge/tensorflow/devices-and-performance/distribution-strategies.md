---
schema: knowledge-doc/v1
type: concept
topic: tensorflow/devices-and-performance
status: verified
applies-to: ["TensorFlow 2.22.0 (`tf.distribute.MirroredStrategy` API page v2.22.0, last updated 2026-12-02; distributed-training guide and the two distribution tutorials, last updated 2026-11-05; the guide's output shows it ran on Keras 2, `tf_keras`, and the Keras tutorial printed TensorFlow 2.21.0)", "Keras 3 guide on multi-GPU training with TensorFlow (2023)", "Lab: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, two logical CPUs, 2026-12-16; NCCL, multi-GPU speed and multi-worker behaviour come from the documentation, not from the lab"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [tensorflow, tf-distribute, mirroredstrategy, multiworkermirroredstrategy, parameterserverstrategy, replicas, global-batch-size, compute-average-loss, data-parallelism]
derived-from: [tensorflow/devices-and-performance/devices-and-performance-deep-dive.md]
ranked-sources: true
---

# Distribution strategies in TensorFlow: replicas, scope, batch and loss

## Summary
**TL;DR:** `tf.distribute.Strategy` spreads training over several GPUs, several machines or TPUs ✅[^dist]. `MirroredStrategy`, `TPUStrategy` and `MultiWorkerMirroredStrategy` create the variables made inside `strategy.scope()` replicated on each replica ✅[^mirrored], every batch you feed is the *global* batch that is split across the replicas ✅[^dist], and a custom loop must divide the summed per-example loss by that global batch size, because the gradients are then summed across replicas ✅[^dist]. In the lab run on two logical CPUs, a global batch of 8 was split 4 and 4, and a variable created outside the scope stayed a plain `ResourceVariable` ✅[^lab].
**Use this when:** you move a Keras `fit` or a custom training loop from one GPU to several, pick a strategy, decide what goes inside `strategy.scope()`, or set the batch size, the loss reduction or the learning rate for more replicas.
**Not this doc:** data parallelism, all-reduce and the other collectives in general → `machine-learning/deep-learning/distributed-training.md`; the full strategy catalog with support levels → `tensorflow/devices-and-performance/performance-options-reference.md`; GPU visibility and memory → `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md`.

## Problem
A model that trains well on one GPU is wrapped in `MirroredStrategy` and gets worse or no faster. The batch size kept from the single-GPU script is now split across the GPUs: with 2 GPUs, each batch of 10 gives each GPU 5 examples per step ✅[^dist], so the more GPUs, the thinner each one's share. A custom loop that averages its loss over the examples each replica sees misses the division by the number of replicas ✅[^ctl]. An optimizer or a metric created before entering the scope makes variables that are not distributed ✅[^mirrored]. And the learning rate that suited one GPU may no longer suit the larger global batch ✅[^dist].

## Mental model
**Analogy:** several cooks each make the same recipe on a slice of the ingredients, then pool their corrections so every copy of the recipe book stays identical. Each cook is a *replica*; the whole basket of ingredients for one round is the *global batch*; pooling the corrections is the *all-reduce*.

Terms:
- **Replica:** one copy of the model computation. `MirroredStrategy` creates one replica per GPU device, and `strategy.num_replicas_in_sync` gives their number ✅[^dist]. Example: the lab's two logical CPUs gave `replicas in sync: 2` ✅[^lab].
- **Mirrored variable:** each model variable is mirrored across all replicas; together these copies form one conceptual variable called `MirroredVariable`, kept in sync by identical updates ✅[^dist].
- **All-reduce:** aggregates tensors across all devices by adding them up and makes the result available on each device ✅[^dist]. `MirroredStrategy` uses NCCL (NVIDIA Collective Communication Library) for it by default ✅[^dist].
- **Global batch:** the batch for one step across all replicas: per-replica batch × `num_replicas_in_sync` ✅[^ctl]. Example: 256 = 4 × 64 on 4 GPUs ✅[^ctl].

**Artifact:** the `fit` pattern from the Keras tutorial, with the batch scaled by the replica count ✅[^kfit].

```python
strategy = tf.distribute.MirroredStrategy()            # all visible GPUs, else the CPUs
BATCH_SIZE_PER_REPLICA = 64
BATCH_SIZE = BATCH_SIZE_PER_REPLICA * strategy.num_replicas_in_sync   # the global batch
with strategy.scope():                                 # model, optimizer and metrics inside
    model = build_model()                              # placeholder for your model
    model.compile(loss=..., optimizer=..., metrics=[...])
model.fit(train_dataset.batch(BATCH_SIZE), epochs=12)  # fit splits each batch across replicas
```

## How it works
**4 actors:**
- **The strategy** — its job: own the replicas and intercept variable creation, via `strategy.scope()` and `strategy.run`.
- **The input pipeline** — its job: hand each replica its share of the global batch, via `fit` or `strategy.experimental_distribute_dataset`.
- **Each replica** — its job: compute loss and gradients on its share, via your model and loss code.
- **The optimizer** — its job: sum gradients over replicas and apply identical updates, via `apply_gradients` inside the strategy.

```
global batch (e.g. 8) ──split──▶ replica 0: 4 examples ──▶ loss_0, grads_0 ─┐
                        └──────▶ replica 1: 4 examples ──▶ loss_1, grads_1 ─┤
                                                                             ▼
                                         all-reduce: grads_0 + grads_1 (NCCL by default on GPUs)
                                                                             │
                                   identical update on every copy of each MirroredVariable
```

1. **Strategy: choose a family.** The guide's two axes are synchronous training, where workers train on different slices of the input in sync and aggregate gradients at each step (typically via all-reduce), and asynchronous training, where workers update variables independently (typically via a parameter-server architecture) ✅[^dist]. `MirroredStrategy` is synchronous on several GPUs of one machine; `TPUStrategy` is the same architecture on TPU cores; `MultiWorkerMirroredStrategy` is synchronous across several workers, each with possibly several GPUs; `ParameterServerStrategy` keeps variables on parameter servers; `CentralStorageStrategy` is synchronous but places variables on the CPU instead of mirroring them ✅[^dist]. Multi-worker setups describe the cluster to each worker in the `TF_CONFIG` environment variable ✅[^dist].
2. **Strategy: pick the devices.** `MirroredStrategy()` with no devices uses all available GPUs, or the available CPUs if no GPU is found; TensorFlow treats all CPUs of a machine as a single device ✅[^mirrored]. That is why the lab first split the CPU into two logical devices (see `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md`).
3. **Strategy: `scope()` intercepts variable creation.** Entering the scope installs the strategy as the current one; inside it, sync strategies like `MirroredStrategy`, `TPUStrategy` and `MultiWorkerMirroredStrategy` create variables replicated on each replica, whereas `ParameterServerStrategy` creates them on the parameter servers ✅[^mirrored]. Anything that creates variables that should be distributed must be called in the scope; Models, Optimizers and Metrics should always be initialized in it, and so should functions that create variables lazily, such as `Model.call()` or tracing a `tf.function`; a checkpoint restore can also create variables ✅[^mirrored].
4. **Strategy: what the scope does not do.** Entering the scope does not distribute a computation by itself, except in high-level training APIs like `model.fit`; otherwise `strategy.run` distributes it ✅[^mirrored]. A Keras model created in the scope captures it, so `model.compile`, `fit`, `evaluate`, `predict` and `save` can be called inside or outside the scope; a plain `model(...)` call does not enter the captured scope ✅[^mirrored].
5. **Input: split the global batch.** With `fit`, each batch of a `Dataset` or of NumPy input is divided equally among the replicas: a batch of 10 on 2 GPUs gives each 5 examples ✅[^dist]. In a custom loop, `experimental_distribute_dataset` takes a dataset batched by the global batch size and rebatches it to the global batch size divided by the number of replicas in sync ✅[^mirrored]. The Keras guide says to batch the dataset with the global batch size ✅[^kdist].
6. **Replica: compute a correctly scaled loss.** `tf.nn.compute_average_loss` sums the per-example losses and divides by the global batch size, which matters because the gradients are later summed across replicas ✅[^dist]. Its default denominator is `tf.get_strategy().num_replicas_in_sync * tf.shape(per_example_loss)[0]`, and `global_batch_size=` sets it explicitly ✅[^dist]. Regularization losses are divided by the number of replicas, through `tf.nn.scale_regularization_loss` ✅[^dist]. With `tf.keras.losses` classes in a custom loop the reduction must be `NONE` or `SUM` ✅[^ctl]. Keras `Model.compile` and `Model.fit` do this loss reduction and scaling automatically ✅[^ctl].
7. **Optimizer: sum and apply.** The custom-training tutorial says the optimizer takes care that the gradients are summed across replicas before updating each copy of the weights, so each replica uses the same gradients as a non-distributed run with the global batch would ✅[^ctl]. The distributed-training guide, whose sample output is a Keras 2 `tf_keras` History object, says `apply_gradients` called within a strategy scope performs that sum over all replicas ✅[^dist].
8. **Strategy: report.** `strategy.run` returns one result per local replica; `strategy.reduce` aggregates them, and `strategy.experimental_local_results` lists them ✅[^dist].

## Worked example
One run of the lab script `probe_devices.py`, probe p33: TensorFlow 2.22.0, Keras 3.16.0, CPU only, after p31 had split the CPU into the logical devices `/device:CPU:0` and `/device:CPU:1` ✅[^lab].

```python
strategy = tf.distribute.MirroredStrategy(["/cpu:0", "/cpu:1"])
ds = tf.data.Dataset.range(16).batch(8)                  # global batch of 8
dist = strategy.experimental_distribute_dataset(ds)
first = next(iter(dist))
with strategy.scope():
    v_in = tf.Variable(1.0)
v_out = tf.Variable(1.0)
per_example = tf.constant([1.0, 2.0, 3.0, 4.0])         # the losses of one replica's 4 examples
tf.nn.compute_average_loss(per_example, global_batch_size=8)
@tf.function
def run():
    def fn():
        return tf.nn.compute_average_loss(per_example, global_batch_size=8)
    return strategy.reduce(tf.distribute.ReduceOp.SUM, strategy.run(fn), axis=None)
```

| Printed | Reading |
|---|---|
| `replicas in sync: 2` | One replica per listed device |
| `global batch 8 -> PerReplica per-replica sizes: [4, 4]` | `experimental_distribute_dataset` split each batch of 8 into two batches of 4 |
| `variable created in scope: MirroredVariable \| outside scope: ResourceVariable` | Only the variable made inside `strategy.scope()` was distributed |
| `compute_average_loss(per-replica 4 examples, global_batch_size=8): 1.25 \| plain mean: 2.5` | (1 + 2 + 3 + 4) ÷ 8 = 1.25, not ÷ 4 = 2.5 |
| `sum over 2 replicas of averaged losses: 2.5` | Each replica returned 1.25 for the same four losses; the `SUM` reduce gave 2 × 1.25 = 2.5, the mean over all 8 examples (20 ÷ 8) |

The last two rows are the whole rule: each replica divides by the global batch, and summing the replicas gives the average over the global batch. Had each replica divided by its own 4 examples, the sum would have been 5.0, twice the true mean. The lab could not show NCCL or any speed-up: on GPUs the tutorial's 4-replica run logged an NCCL all-reduce over 4 devices and ended epoch 10 at 91.72 % train and 90.02 % test accuracy on Fashion MNIST ✅[^ctl], and the Keras tutorial's epoch 1 ran 235 steps at about 10–11 ms/step ✅[^kfit].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Variable created outside `strategy.scope()` | Not distributed, and may have performance implications ✅[^mirrored]; in the lab it was a plain `ResourceVariable` ✅[^lab] | Only creation inside the scope is intercepted ✅[^mirrored] |
| Single-GPU batch size kept | With 8 GPUs and batch size 8, each GPU receives 1 example per step ✅[^forum-batch] | The batch given to `fit` is the global batch ✅[^dist]; scale it with `num_replicas_in_sync` ✅[^kfit] |
| Learning rate with more replicas | You will need to re-tune it, depending on the model ✅[^dist]; the Keras tutorial says a larger global batch allows a larger learning rate within the limits of the model and dataset, and to use the largest batch that fits GPU memory and tune the learning rate accordingly ✅[^kfit] | The official pages give no fixed rule. The KerasHub example (Rank 3) multiplies both batch and learning rate by `num_replicas_in_sync` ✅[^kerashub]; a Google AI Developers Forum answer (Rank 6) says to start from the single-GPU rate and treat scaling as a heuristic that needs experiments ✅[^forum-lr] |
| `SUM_OVER_BATCH_SIZE` or `AUTO` loss reduction in a custom loop | Disallowed outside `Model.fit` ✅[^ctl] | `SUM_OVER_BATCH_SIZE` would divide only by the per-replica batch size and leave the division by the number of replicas to the user, "which might be easy to miss" ✅[^ctl] |
| Last batch shorter than the global batch | Creates corner cases in several places ✅[^ctl] | The tutorial suggests `Dataset.repeat().batch()` with epochs counted in steps, or `batch(drop_remainder=True)`; before TensorFlow 2.13, a fixed `global_batch_size=` was also needed to avoid NaNs when a replica got an empty batch ✅[^ctl] |
| `model(x)` called directly outside the scope | Does not enter the captured scope ✅[^mirrored] | Only the high-level APIs enter it automatically ✅[^mirrored] |
| Eager execution | The guide recommends eager mode only for debugging, and it is not supported for `TPUStrategy` ✅[^dist] | Strategies work best with `tf.function` ✅[^dist] |
| `CentralStorageStrategy` or `ParameterServerStrategy` | Experimental support with `fit` and custom loops, with no compatibility guarantees ✅[^dist] | Both are marked experimental in the guide ✅[^dist] |
| `MultiWorkerMirroredStrategy` on CPUs with `NCCL` | NCCL does not support CPUs; `RING` (RPC-based, Remote Procedure Call) supports both ✅[^dist] | Choose the implementation through `CommunicationOptions` ✅[^dist] |
| `LossScaleOptimizer.apply` under a strategy | With the TensorFlow backend it raises `ValueError` in a cross-replica context ✅[^k-lso-src] | Call it inside the replica function; see `tensorflow/devices-and-performance/mixed-precision-and-xla.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `fit` and `compile` in the scope | Keras handles the input distribution ✅[^mirrored] and the loss reduction and scaling ✅[^ctl] | Less control over the step |
| Custom loop with `strategy.run` | Full control; switching between GPUs, TPUs and machines by changing the strategy instance ✅[^dist] | You distribute the dataset, reduce the loss with `compute_average_loss` and scale regularization losses yourself ✅[^dist] |
| `MirroredStrategy` | Supported with `fit` and custom loops ✅[^dist] | One machine only ✅[^dist] |
| `MultiWorkerMirroredStrategy` | Several machines, synchronous ✅[^dist] | Needs `TF_CONFIG` on every worker ✅[^dist] |

## Takeaways
- Create the model, optimizer and metrics inside `strategy.scope()`. [rule-candidate]
- Batch the dataset with the global batch size: per-replica batch × `strategy.num_replicas_in_sync`. [rule-candidate]
- In a custom loop, reduce per-example losses with `tf.nn.compute_average_loss`, never with a per-replica mean. [rule-candidate]
- Re-tune the learning rate after changing the replica count; linear scaling is one recipe, not a rule.
- To test strategy code without GPUs, split the CPU into logical devices and pass them to `MirroredStrategy`.

## Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/tensorflow/lab-2026-12-16/out-devices.txt` — lab run of 2026-12-16: TensorFlow 2.22.0, Keras 3.16.0, CPython 3.12.7, Windows 11 x86_64, CPU only, one run of `probe_devices.py`; p31 two logical CPUs, p33 `MirroredStrategy` over them: 2 replicas, a global batch of 8 split 4 and 4, `MirroredVariable` inside the scope and `ResourceVariable` outside, `compute_average_loss` with `global_batch_size=8` versus a plain mean, the `SUM` over replicas. [^lab]
- `tensorflow/devices-and-performance/devices-and-performance-deep-dive.md` — the deep dive this doc was synthesized from (not cited for facts).
- [Distributed training with TensorFlow](https://www.tensorflow.org/guide/distributed_training) — TensorFlow guide, 2026 (last updated 2026-11-05; its output shows Keras 2, `tf_keras`). Rank 1. Backs: the strategy family and axes, replicas, `MirroredVariable`, all-reduce and NCCL, batch splitting in `fit`, `compute_average_loss`, regularization scaling, `apply_gradients`, `run`/`reduce`, support levels, eager mode, `TF_CONFIG`, communication options, learning-rate re-tuning. [^dist]
- [tf.distribute.MirroredStrategy](https://www.tensorflow.org/api_docs/python/tf/distribute/MirroredStrategy?hl=en) — TensorFlow v2.22.0 API reference, 2026 (last updated 2026-12-02). Rank 1. Backs: default devices and CPUs as one device, what `scope()` does and which strategies replicate variables, what belongs in the scope, `model(...)` and the captured scope, rebatching, variables outside the scope. [^mirrored]
- [Custom training with tf.distribute.Strategy](https://www.tensorflow.org/tutorials/distribute/custom_training?hl=en) — TensorFlow tutorial, 2026 (last updated 2026-11-05). Rank 1. Backs: global batch 256 = 4 × 64, gradient summing, loss reductions, Keras doing it automatically, short batches, the 4-GPU run. [^ctl]
- [Distributed training with Keras](https://www.tensorflow.org/tutorials/distribute/keras?hl=en) — TensorFlow tutorial, 2026 (its notebook printed TensorFlow 2.21.0). Rank 1. Backs: the `fit` pattern, batch and learning-rate guidance, the 235-step epoch. [^kfit]
- [keras/src/optimizers/loss_scale_optimizer.py at v3.16.0](https://github.com/keras-team/keras/blob/v3.16.0/keras/src/optimizers/loss_scale_optimizer.py) — Keras team, tag v3.16.0. Rank 1. Backs: the replica-context `ValueError`. [^k-lso-src]
- [Multi-GPU distributed training with TensorFlow](https://keras.io/guides/distributed_training_with_tensorflow/) — Keras (fchollet), 2023. Rank 1. Backs: batch the dataset with the global batch size. [^kdist]
- [Data Parallel Training with KerasHub and tf.distribute](https://keras.io/examples/nlp/data_parallel_training_with_keras_hub/) — Anshuman Mishra, keras.io examples, 2023. Rank 3. Backs: Edge cases, linear scaling of batch and learning rate. [^kerashub]
- [Effective learning rate when using tf.distribute.MirroredStrategy (one host, multi-GPU)](https://discuss.ai.google.dev/t/effective-learning-rate-when-using-tf-distribute-mirroredstrategy-one-host-multi-gpu/30686) — Google AI Developers Forum thread, 2024. Rank 6. Backs: Edge cases, learning rate as a heuristic. [^forum-lr]
- [Effective batch size using tf.distribute.MirroredStrategy](https://discuss.ai.google.dev/t/effective-batch-size-using-tf-distribute-mirroredstrategy/31913) — Google AI Developers Forum thread, 2023. Rank 6. Backs: Edge cases, 8 GPUs with batch 8. [^forum-batch]

## Related
- `machine-learning/deep-learning/distributed-training.md` — data parallelism, all-reduce and other parallelism forms in general.
- `tensorflow/devices-and-performance/device-placement-and-gpu-memory.md` — devices, logical devices and GPU memory.
- `tensorflow/devices-and-performance/performance-options-reference.md` — all strategies, constructor arguments and support levels.
- `tensorflow/devices-and-performance/mixed-precision-and-xla.md` — loss scaling and XLA under a strategy.
- `tensorflow/data/` — building the input pipeline the strategy distributes.
