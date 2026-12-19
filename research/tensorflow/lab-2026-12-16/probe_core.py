from _util import show, err
import logging, io
import tensorflow as tf

show("p00", "tensorflow", tf.__version__, "eager:", tf.executing_eagerly())

# p01: Python code runs at trace time only; one trace per distinct Python value, one per tensor signature
calls = []
@tf.function
def f(x):
    calls.append("traced")          # Python side effect
    print("  python print, x =", x)  # Python print
    return x * 2

for v in (1, 2, 3):
    f(v)
show("p01", "after f(1), f(2), f(3): traces =", f.experimental_get_tracing_count(), "len(calls) =", len(calls))
for v in (1, 2, 3):
    f(tf.constant(v))
show("p01", "after f(tf.constant(1..3)) as well: traces =", f.experimental_get_tracing_count(), "len(calls) =", len(calls))
f(tf.constant(1.5))
show("p01", "after a float32 tensor: traces =", f.experimental_get_tracing_count())
f(tf.constant([1, 2]))
show("p01", "after an int32 tensor of shape (2,): traces =", f.experimental_get_tracing_count())

# p02: a Python counter does not advance per call; a tf.Variable does
count_py = 0
count_tf = tf.Variable(0)
@tf.function
def bump():
    global count_py
    count_py += 1
    count_tf.assign_add(1)
for _ in range(5):
    bump()
show("p02", "after 5 calls: python counter =", count_py, "tf.Variable =", int(count_tf))

# p03: creating a variable on every call
@tf.function
def make_var(x):
    v = tf.Variable(1.0)
    return v * x
err("p03", lambda: make_var(tf.constant(2.0)))

class Once(tf.Module):
    def __init__(self):
        self.v = None
    @tf.function
    def __call__(self, x):
        if self.v is None:
            self.v = tf.Variable(1.0)
        return self.v * x
m = Once()
show("p03", "variable created only on the first call:", float(m(tf.constant(2.0))), float(m(tf.constant(3.0))))

# p04: the retracing warning
buf = io.StringIO()
h = logging.StreamHandler(buf)
tf.get_logger().addHandler(h)
@tf.function
def g(x):
    return x + 1
for i in range(8):
    g(i)                      # a new Python int each time
tf.get_logger().removeHandler(h)
w = buf.getvalue().strip().splitlines()
show("p04", "traces =", g.experimental_get_tracing_count(), "| warnings logged =", len(w))
if w:
    show("p04", "first warning:", w[0][:400])

# p05: input_signature and reduce_retracing
@tf.function(input_signature=[tf.TensorSpec(shape=[None], dtype=tf.int32)])
def h1(x):
    return tf.reduce_sum(x)
h1(tf.constant([1])); h1(tf.constant([1, 2])); h1(tf.constant([1, 2, 3]))
show("p05", "input_signature [None] int32, 3 lengths: traces =", h1.experimental_get_tracing_count())
err("p05", lambda: h1(tf.constant([1.0])))
@tf.function
def h2(x):
    return tf.reduce_sum(x)
h2(tf.constant([1])); h2(tf.constant([1, 2])); h2(tf.constant([1, 2, 3]))
show("p05", "no signature, 3 lengths: traces =", h2.experimental_get_tracing_count())
@tf.function(reduce_retracing=True)
def h3(x):
    return tf.reduce_sum(x)
h3(tf.constant([1])); h3(tf.constant([1, 2])); h3(tf.constant([1, 2, 3]))
show("p05", "reduce_retracing=True, 3 lengths: traces =", h3.experimental_get_tracing_count())

# p06: dtype and shape mismatches
err("p06-dtype", lambda: tf.constant(1) + tf.constant(1.0))
show("p06-dtype", "float32 tensor + Python int 1:", (tf.constant(1.0) + 1).dtype.name, "| tf.constant(1).dtype =", tf.constant(1).dtype.name, "| tf.constant(1.0).dtype =", tf.constant(1.0).dtype.name)
err("p06-shape", lambda: tf.ones([2, 3]) + tf.ones([2, 4]))
show("p06-shape", "broadcast (2,3)+(3,):", (tf.ones([2, 3]) + tf.ones([3])).shape, "| (3,1)+(1,4):", (tf.ones([3, 1]) + tf.ones([1, 4])).shape)
err("p06-matmul", lambda: tf.matmul(tf.ones([2, 3]), tf.ones([2, 3])))
err("p06-assign", lambda: tf.Variable([1.0, 2.0]).assign([1.0, 2.0, 3.0]))
t = tf.constant([1, 2, 3])
err("p06-immutable", lambda: t.__setitem__(0, 9))

# p07: GradientTape
x = tf.Variable(3.0)
with tf.GradientTape() as tape:
    y = x * x
show("p07", "dy/dx at 3.0 =", float(tape.gradient(y, x)))
err("p07-second-call", lambda: tape.gradient(y, x))
with tf.GradientTape(persistent=True) as tape:
    y = x * x
    z = y * y
show("p07", "persistent tape: dy/dx =", float(tape.gradient(y, x)), "dz/dx =", float(tape.gradient(z, x)))
c = tf.constant(3.0)
with tf.GradientTape() as tape:
    y = c * c
show("p07", "constant not watched ->", tape.gradient(y, c))
with tf.GradientTape() as tape:
    tape.watch(c)
    y = c * c
show("p07", "constant watched ->", float(tape.gradient(y, c)))
xi = tf.Variable(3)
with tf.GradientTape() as tape:
    y = xi * xi
show("p07", "integer variable ->", tape.gradient(y, xi))
x = tf.Variable(3.0)
with tf.GradientTape() as tape:
    y = x.numpy() ** 2          # leaves TensorFlow
show("p07", "computation through NumPy ->", tape.gradient(tf.constant(y), x))
x = tf.Variable(3.0)
with tf.GradientTape() as tape:
    x.assign_add(1.0)           # stateful op, not recorded
    y = x * x
show("p07", "after assign_add inside the tape: dy/dx =", float(tape.gradient(y, x)))
x = tf.Variable(3.0)
with tf.GradientTape() as tape:
    x = x + 1.0                 # x is now a Tensor, not the Variable
    y = x * x
show("p07", "x = x + 1 rebinding: type =", type(x).__name__, "| gradient wrt new x:", tape.gradient(y, x) is not None)

# p08: AutoGraph turns a tensor-dependent Python `if`/`while` into graph ops
@tf.function
def collatz(n):
    steps = 0
    while n != 1:
        if n % 2 == 0:
            n = n // 2
        else:
            n = 3 * n + 1
        steps += 1
    return steps
show("p08", "collatz(6) =", int(collatz(tf.constant(6))), "collatz(27) =", int(collatz(tf.constant(27))), "traces =", collatz.experimental_get_tracing_count())
ops = [op.type for op in collatz.get_concrete_function(tf.constant(6)).graph.get_operations()]
show("p08", "graph has While op:", any("While" in o for o in ops))
