from _util import show, err
import numpy as np
import tensorflow as tf, keras
from keras import layers

show("p30", "GPUs:", tf.config.list_physical_devices("GPU"), "| built with CUDA:", tf.test.is_built_with_cuda())
cpus = tf.config.list_physical_devices("CPU")
tf.config.set_logical_device_configuration(cpus[0], [tf.config.LogicalDeviceConfiguration(), tf.config.LogicalDeviceConfiguration()])
show("p31", "logical CPUs after split:", [d.name for d in tf.config.list_logical_devices("CPU")])
a = tf.constant([1.0]) + 1
show("p31", "tensor device:", a.device)
err("p31-after-init", lambda: tf.config.set_logical_device_configuration(cpus[0], [tf.config.LogicalDeviceConfiguration()] * 3))
err("p31-visible-after-init", lambda: tf.config.set_visible_devices([], "GPU"))
with tf.device("/GPU:0"):
    b = tf.constant([1.0]) * 2
show("p32", "tf.device('/GPU:0') with no GPU: op ran on", b.device, "| soft placement:", tf.config.get_soft_device_placement())
tf.config.set_soft_device_placement(False)
def on_gpu():
    with tf.device("/GPU:0"):
        return (tf.constant([1.0]) * 2).device
err("p32-hard-placement", on_gpu)
tf.config.set_soft_device_placement(True)

# p33: MirroredStrategy over two logical CPUs
strategy = tf.distribute.MirroredStrategy(["/cpu:0", "/cpu:1"])
show("p33", "replicas in sync:", strategy.num_replicas_in_sync)
ds = tf.data.Dataset.range(16).batch(8)
dist = strategy.experimental_distribute_dataset(ds)
first = next(iter(dist))
show("p33", "global batch 8 ->", type(first).__name__, "per-replica sizes:", [int(v.shape[0]) for v in strategy.experimental_local_results(first)])
with strategy.scope():
    v_in = tf.Variable(1.0)
v_out = tf.Variable(1.0)
show("p33", "variable created in scope:", type(v_in).__name__, "| outside scope:", type(v_out).__name__)
per_example = tf.constant([1.0, 2.0, 3.0, 4.0])   # losses of one replica's 4 examples
show("p33", "compute_average_loss(per-replica 4 examples, global_batch_size=8):", float(tf.nn.compute_average_loss(per_example, global_batch_size=8)), "| plain mean:", float(tf.reduce_mean(per_example)))
@tf.function
def run():
    def fn():
        return tf.nn.compute_average_loss(per_example, global_batch_size=8)
    return strategy.reduce(tf.distribute.ReduceOp.SUM, strategy.run(fn), axis=None)
show("p33", "sum over 2 replicas of averaged losses:", float(run()))

# p34: mixed precision policy
keras.mixed_precision.set_global_policy("mixed_float16")
d = layers.Dense(4)
out = d(np.ones((2, 3), "float32"))
show("p34", "policy:", keras.mixed_precision.global_policy().name, "| Dense output dtype:", out.dtype, "| kernel dtype:", d.kernel.dtype, "| layer.compute_dtype:", d.compute_dtype, "| variable_dtype:", d.variable_dtype)
inp = keras.Input((3,)); h = layers.Dense(4)(inp)
o16 = layers.Activation("softmax")(h)
o32 = layers.Activation("softmax", dtype="float32")(h)
show("p34", "softmax output dtype by default:", o16.dtype, "| with dtype='float32':", o32.dtype)
m = keras.Model(inp, o32); m.compile(optimizer="sgd", loss="sparse_categorical_crossentropy")
show("p34", "optimizer after compile under mixed_float16:", type(m.optimizer).__name__, "| inner:", type(getattr(m.optimizer, "inner_optimizer", None)).__name__)
show("p34", "float16 limits: max =", float(np.finfo("float16").max), "| tiny =", float(np.finfo("float16").tiny), "| float16(1e-8) =", float(np.float16(1e-8)), "| float16(70000) =", float(np.float16(70000.0)))
keras.mixed_precision.set_global_policy("float32")

# p35: XLA on this build
@tf.function(jit_compile=True)
def xla(a, b):
    return tf.reduce_sum(a * b + a)
err("p35-xla", lambda: float(xla(tf.ones([4]), tf.ones([4]))))
