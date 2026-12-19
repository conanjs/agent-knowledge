"""tf.function(jit_compile=True) on the GPU: result, retracing per shape, the HLO, and the OpenXLA page's tf.unique example.

Run with TF_CPP_MIN_LOG_LEVEL=0 to keep XLA's log lines on standard error.
"""
from _util import show, err
import tensorflow as tf

@tf.function(jit_compile=True)
def step(a, b):
    return tf.reduce_sum(a * b + a)

r = step(tf.ones([4]), tf.ones([4]))
show("g64", "jit_compile=True result:", float(r), "| on:", r.device, "| traces:", step.experimental_get_tracing_count())
step(tf.ones([4]), tf.ones([4]))
show("g64", "same shape again | traces:", step.experimental_get_tracing_count())
step(tf.ones([8]), tf.ones([8]))
show("g64", "new shape [8] | traces:", step.experimental_get_tracing_count())
hlo = step.experimental_get_compiler_ir(tf.ones([4]), tf.ones([4]))(stage="hlo")
show("g64", "HLO first line:", hlo.splitlines()[0][:120])
show("g64", "HLO has a fusion after optimization:",
     "fusion" in step.experimental_get_compiler_ir(tf.ones([4]), tf.ones([4]))(stage="optimized_hlo"))

@tf.function(jit_compile=True)
def uniq(x):  # the OpenXLA page's not_compilable example: return tf.unique(x)
    return tf.unique(x)

err("g64-unique", lambda: uniq(tf.constant([1, 1, 2])))
err("g64-unique-hlo", lambda: [l.strip()[:120] for l in
    uniq.experimental_get_compiler_ir(tf.constant([1, 1, 2]))(stage="hlo").splitlines() if "ROOT" in l][-1])
