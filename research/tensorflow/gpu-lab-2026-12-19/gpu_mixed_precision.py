"""The mixed_float16 policy on the GPU: dtypes, LossScaleOptimizer under fit, the loss scale.

No timing is printed: the GTX 1650 Ti has no Tensor Cores, so a float16 speed figure from it would mislead.
"""
from _util import show
import numpy as np
import tensorflow as tf, keras
from keras import layers

keras.config.set_dtype_policy("mixed_float16")
show("g65", "global policy:", keras.config.dtype_policy().name)
inputs = keras.Input((784,))
h = layers.Dense(256, activation="relu")(inputs)
logits = layers.Dense(10)(h)
outputs = layers.Activation("softmax", dtype="float32")(logits)
model = keras.Model(inputs, outputs)
model.compile(optimizer="rmsprop", loss="sparse_categorical_crossentropy")
opt = model.optimizer
show("g65", "optimizer:", type(opt).__name__, "| inner:", type(getattr(opt, "inner_optimizer", None)).__name__)
dense = model.layers[1]
show("g65", "Dense compute dtype:", dense.compute_dtype, "| kernel dtype:", dense.kernel.dtype,
     "| kernel on:", dense.kernel.value.device)
x = np.random.default_rng(0).random((2048, 784), dtype="float32")
y = np.random.default_rng(1).integers(0, 10, 2048)
show("g65", "Dense output dtype:", dense(x[:2]).dtype, "| model output dtype:", model(x[:2]).dtype)
show("g65", "initial_scale before fit:", opt.initial_scale, "| built:", opt.built)  # dynamic_scale is created in build()
hist = model.fit(x, y, batch_size=256, epochs=2, verbose=0)
show("g65", "fit losses:", [round(v, 4) for v in hist.history["loss"]],
     "| loss scale after 16 steps:", float(opt.dynamic_scale.numpy()),
     "| iterations:", int(opt.iterations.numpy()))
