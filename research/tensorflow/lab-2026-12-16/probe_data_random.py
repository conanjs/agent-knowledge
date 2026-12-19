from _util import show
import tensorflow as tf
L = lambda ds: [round(float(x), 3) for x in ds.as_numpy_iterator()]
aug = lambda x: tf.cast(x, tf.float32) + tf.random.uniform([], 0, 1)

a = tf.data.Dataset.range(3).map(aug).cache()
show("p23", "no global seed | map(random) then cache, 2 epochs:", [L(a) for _ in range(2)])
b = tf.data.Dataset.range(3).cache().map(aug)
show("p23", "no global seed | cache then map(random), 2 epochs:", [L(b) for _ in range(2)])

tf.random.set_seed(7)
c = tf.data.Dataset.range(3).cache().map(aug)
show("p23", "tf.random.set_seed(7) | cache then map(random), 2 epochs:", [L(c) for _ in range(2)])
g = tf.random.Generator.from_seed(7)
d = tf.data.Dataset.range(3).cache().map(lambda x: tf.cast(x, tf.float32) + g.uniform([], 0, 1))
show("p23", "tf.random.set_seed(7) | cache then map(tf.random.Generator), 2 epochs:", [L(d) for _ in range(2)])
