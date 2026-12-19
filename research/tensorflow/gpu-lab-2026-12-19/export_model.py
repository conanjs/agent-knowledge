"""A one-Dense-layer Keras model with fixed weights, exported as a SavedModel for TensorFlow Serving and
tensorflowjs_converter:  python export_model.py <models_dir>   ->  <models_dir>/my_model/1

y = 2*x0 + 3*x1 + 1, so the input [1, 2] must give 9 everywhere.
"""
import sys
from _util import show
import numpy as np
import tensorflow as tf, keras
from keras import layers

out_dir = sys.argv[1] + "/my_model/1"
model = keras.Sequential([keras.Input((2,)), layers.Dense(1)])
model.layers[0].set_weights([np.array([[2.0], [3.0]], "float32"), np.array([1.0], "float32")])
show("g66", "keras predict [[1, 2]]:", model.predict(np.array([[1.0, 2.0]], "float32"), verbose=0).tolist())
model.export(out_dir)
loaded = tf.saved_model.load(out_dir)
sig = loaded.signatures["serving_default"]
show("g66", "signatures:", sorted(loaded.signatures.keys()))
show("g66", "serving_default inputs:", {k: (v.dtype.name, v.shape.as_list()) for k, v in sig.structured_input_signature[1].items()},
     "| outputs:", {k: (v.dtype.name, v.shape.as_list()) for k, v in sig.structured_outputs.items()})
