from _util import show, err
import tensorflow as tf
tf.random.set_seed(7)
L = lambda ds: [x.tolist() for x in ds.as_numpy_iterator()]

ds = tf.data.Dataset.range(10)
show("p20", "shuffle(10) then batch(5):", L(ds.shuffle(10, seed=1).batch(5)))
show("p20", "batch(5) then shuffle(10):", L(ds.batch(5).shuffle(10, seed=1)))

firsts = sorted({L(tf.data.Dataset.range(1000).shuffle(10).take(1))[0] for _ in range(200)})
show("p21", "range(1000).shuffle(buffer_size=10): first element over 200 runs, min..max =", firsts[0], "..", firsts[-1], "| distinct =", len(firsts))
firsts = sorted({L(tf.data.Dataset.range(1000).shuffle(1000).take(1))[0] for _ in range(200)})
show("p21", "range(1000).shuffle(buffer_size=1000): first element over 200 runs, min..max =", firsts[0], "..", firsts[-1], "| distinct =", len(firsts))

s = tf.data.Dataset.range(6).shuffle(6)
show("p22", "one shuffled dataset iterated twice:", L(s), L(s))
s = tf.data.Dataset.range(6).shuffle(6, reshuffle_each_iteration=False)
show("p22", "reshuffle_each_iteration=False:", L(s), L(s))

show("p24", "shuffle(4).repeat(2):", L(tf.data.Dataset.range(4).shuffle(4, seed=3).repeat(2)))
show("p24", "repeat(2).shuffle(8):", L(tf.data.Dataset.range(4).repeat(2).shuffle(8, seed=3)))

d = tf.data.Dataset.range(10)
show("p25", "batch(4):", d.batch(4).element_spec, [len(b) for b in L(d.batch(4))])
show("p25", "batch(4, drop_remainder=True):", d.batch(4, drop_remainder=True).element_spec, [len(b) for b in L(d.batch(4, drop_remainder=True))])

import time
def slow(x):
    time.sleep(0.02)
    return x
py = lambda x: tf.py_function(slow, [x], tf.int64)
def timed(ds):
    t = time.perf_counter(); out = L(ds); return out, round(time.perf_counter() - t, 2)
out, t1 = timed(tf.data.Dataset.range(50).map(py))
show("p26", "map sequential, 50 x 20 ms: seconds =", t1)
out, t2 = timed(tf.data.Dataset.range(50).map(py, num_parallel_calls=tf.data.AUTOTUNE))
show("p26", "map num_parallel_calls=AUTOTUNE: seconds =", t2, "| order kept:", out == list(range(50)))
out, t3 = timed(tf.data.Dataset.range(50).map(py, num_parallel_calls=8, deterministic=False))
show("p26", "map num_parallel_calls=8, deterministic=False: seconds =", t3, "| order kept:", out == list(range(50)), "| same elements:", sorted(out) == list(range(50)))
show("p26", "AUTOTUNE =", tf.data.AUTOTUNE)

# p27: a dataset is consumed lazily and map() traces its function once
n = []
def traced(x):
    n.append(1)
    return x + 1
m = tf.data.Dataset.range(5).map(traced)
show("p27", "python calls of the map function before iterating:", len(n), "| after iterating 5 elements:", (L(m), len(n))[1])

# p28: cache() with an incomplete first pass
c = tf.data.Dataset.range(5).cache()
show("p28", "take(2) of a cached dataset, then full pass:", L(c.take(2)), L(c))

show("p29", "cardinality range(10).batch(4):", int(tf.data.Dataset.range(10).batch(4).cardinality()), "| after filter:", int(tf.data.Dataset.range(10).filter(lambda x: x > 2).cardinality()), "(UNKNOWN =", int(tf.data.UNKNOWN_CARDINALITY), ") | repeat():", int(tf.data.Dataset.range(10).repeat().cardinality()), "(INFINITE =", int(tf.data.INFINITE_CARDINALITY), ")")
