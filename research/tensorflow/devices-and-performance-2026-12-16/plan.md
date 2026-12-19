# Plan: TensorFlow 2.22 devices and performance (GPU placement and memory, mixed precision, XLA, distribution strategies)

Run: `research/tensorflow/devices-and-performance-2026-12-16`, requested by V on 2026-12-16.

## Question

How does TensorFlow 2.22 (with Keras 3.16.0) place work on CPUs and GPUs and manage GPU memory (device placement, `tf.config` visible devices, memory growth, memory limits, logical devices), and how do mixed precision (Keras `mixed_float16` policy, loss scaling), XLA (Accelerated Linear Algebra, `jit_compile=True`) and the `tf.distribute` strategies (`MirroredStrategy`, `MultiWorkerMirroredStrategy`, `ParameterServerStrategy`, with Keras `fit` and with custom training loops) speed up training, under which conditions and with which limits? Include GPU out-of-memory (OOM) failures.

## Sub-questions per profile

- **taxonomy:** the official names and the map of the parts: physical versus logical devices, device strings (`/device:GPU:0`), soft placement, visible devices, memory growth versus a memory limit (virtual device configuration), the `TF_FORCE_GPU_ALLOW_GROWTH` environment variable, the Keras dtype policy (variable dtype versus compute dtype, `mixed_float16` versus `mixed_bfloat16`), `LossScaleOptimizer`, XLA auto-clustering versus `jit_compile=True`, and the strategy family (replica, global versus per-replica batch, `strategy.scope()`, `experimental_distribute_dataset`, cluster resolver, `TF_CONFIG`, coordinator). Must find the terms each official page uses for these, so later workers search with them.
- **ground-truth:** the exact behaviour and rules from the TensorFlow and Keras API reference and guides for 2.22 / Keras 3.16: what TensorFlow allocates on a GPU by default; when `set_memory_growth`, `set_visible_devices` and `set_logical_device_configuration` must be called (before the runtime initializes GPUs) and the error otherwise; which GPUs (compute capability) and conditions mixed precision speeds up, what must stay float32 (the output/softmax layer), how Keras applies loss scaling in `fit` and what a custom loop must do (`LossScaleOptimizer`, scaled loss, unscaled gradients); what `jit_compile=True` requires (static shapes, recompilation per new shape, unsupported ops); what each strategy does (synchronous all-reduce, multi-worker collective, parameter servers and coordinator), what must be created under `strategy.scope()`, and how batch size and loss reduction are defined (global batch, `compute_average_loss`, reduction). Version-pin every rule to the release notes or API page of 2.22 / Keras 3.16 where they say so.
- **practitioner:** worked, official end-to-end examples with real inputs and outputs: listing devices and logging placement (`tf.debugging.set_log_device_placement`), limiting memory on one GPU, a `mixed_float16` Keras model with a float32 output layer, a custom loop with `LossScaleOptimizer`, a `jit_compile=True` function or model and the speed or recompilation it shows, `MirroredStrategy` with `fit` and with a custom loop (global batch = per-replica batch x replicas, loss averaged over the global batch), and how practitioners scale batch size and learning rate with replicas (with the page that says so).
- **pitfall:** what goes wrong and why, from issues, forum threads, Stack Overflow and official troubleshooting notes: GPU OOM (`ResourceExhaustedError`, allocator messages) and its real causes; "Physical devices cannot be modified after being initialized"; mixed-precision NaN or Inf losses and slowdowns (older GPUs, CPU, dims not multiples of 8); a float16 softmax output; XLA recompilation with changing shapes and cases where XLA is slower; `MirroredStrategy` with an unscaled batch or learning rate, and variables created outside `strategy.scope()`. Must refute each target misconception with a source: "TensorFlow uses only the GPU memory it needs"; "memory growth can be set at any time"; "mixed precision is always faster and needs no code change"; "the output layer can stay float16"; "XLA always speeds things up"; "`MirroredStrategy` needs no thought about batch size or learning rate"; "batch size means per replica".

## Out of scope

- Covered by other TensorFlow runs: `tf.function` internals (tracing, retracing), Keras basics, `tf.data`, saving and deployment, installing CUDA and platform support. The doc names them only where a performance rule depends on them (for example, a dataset passed to a strategy) and links to the sibling doc once it exists.
- TPUs and `TPUStrategy` beyond one line in the strategy map; `CentralStorageStrategy` and `OneDeviceStrategy` only as entries in the map; DTensor and `keras.distribution` (Keras 3 JAX-style distribution API) only as a pointer if the sources say it replaces something.
- Theory already in `knowledge/` (link, do not repeat):
  - `knowledge/machine-learning/deep-learning/mixed-precision-and-memory-saving.md`: why float16 gradients underflow and how loss scaling works in general (PyTorch-based).
  - `knowledge/machine-learning/deep-learning/distributed-training.md`: data parallelism, all-reduce and the other collectives, sharded/tensor/pipeline parallelism (PyTorch-based).
  - `knowledge/floating-point/binary-formats.md` and `knowledge/floating-point/ieee-754-deep-dive.md`: the binary16 (float16) and bfloat16 formats, range and precision.
  - `knowledge/performance/accelerator-data-and-cost.md`: accelerator cost and data in general.
- Terms already in `knowledge/` to reuse: "loss scaling", "all-reduce", "data parallelism", "binary16" (with float16 as TensorFlow's name), "bfloat16", "mixed precision".

## Doc and run settings

- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: tensorflow`, `applies-to: ["TensorFlow 2.22.0", "Keras 3.16.0"]` (adjusted to the versions the sources describe).
- MODE: `full-verified`. CAP: 4 sources per profile.
- Seeds:
  - taxonomy: https://www.tensorflow.org/guide/gpu , https://www.tensorflow.org/guide/distributed_training
  - ground-truth: https://www.tensorflow.org/guide/mixed_precision , https://www.tensorflow.org/xla , https://www.tensorflow.org/api_docs/python/tf/config/experimental/set_memory_growth , https://www.tensorflow.org/api_docs/python/tf/distribute/MirroredStrategy
  - practitioner: https://www.tensorflow.org/tutorials/distribute/custom_training , https://keras.io/guides/distributed_training_with_tensorflow/ , https://www.tensorflow.org/xla/tutorials/jit_compile
  - pitfall: none (workers search issues, forum threads and Stack Overflow).
- Probes: the lab has CPU only, so probes (`python3` runtime, if TensorFlow is installable in it) can show only CPU-observable behaviour, such as the error when memory growth or visible devices are set after initialization (if it fires without a GPU), the dtype policy's variable and compute dtypes, and a float32 output layer. GPU claims rest on sources alone.
- Note: eight other sessions fetch at the same time; workers drop a page that keeps failing instead of retrying hard.

## Token estimate

- Workers: 4 x about 135k = about 540k.
- Judge: up to 80 claims x about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator (reading passages, writing, scripts): about 200k.
- Total: about 950k with one judge round, up to about 1.4M with two patch rounds.
