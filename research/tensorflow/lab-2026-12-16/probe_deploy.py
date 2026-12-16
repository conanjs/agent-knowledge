from _util import show, err
import os, shutil, tempfile, glob
import numpy as np
import tensorflow as tf, keras
from keras import layers
tmp = tempfile.mkdtemp(prefix="tflab-")
rel = lambda root: sorted(os.path.relpath(os.path.join(d, f), root).replace("\\", "/") for d, _, fs in os.walk(root) for f in fs)

# p40: checkpoints hold variable values only
class Net(tf.Module):
    def __init__(self):
        self.w = tf.Variable([1.0, 2.0]); self.step = tf.Variable(0)
    @tf.function(input_signature=[tf.TensorSpec([None, 2], tf.float32)])
    def __call__(self, x):
        return tf.reduce_sum(x * self.w, axis=1)
net = Net(); ck = tf.train.Checkpoint(model=net)
mgr = tf.train.CheckpointManager(ck, os.path.join(tmp, "ckpts"), max_to_keep=2)
for i in range(4):
    net.step.assign_add(1); net.w.assign_add([1.0, 1.0]); mgr.save()
show("p40", "files after 4 saves with max_to_keep=2:", rel(os.path.join(tmp, "ckpts")))
show("p40", "latest_checkpoint:", os.path.basename(mgr.latest_checkpoint))
net2 = Net(); st = tf.train.Checkpoint(model=net2).restore(mgr.latest_checkpoint)
st.assert_consumed()
show("p40", "restored into a fresh object: w =", net2.w.numpy().tolist(), "step =", int(net2.step))
class Other(tf.Module):
    def __init__(self):
        self.w = tf.Variable([0.0, 0.0])           # no `step`
st2 = tf.train.Checkpoint(model=Other()).restore(mgr.latest_checkpoint)
err("p40-assert-consumed", st2.assert_consumed)
st2.expect_partial(); show("p40", "expect_partial() silences the unused-value warning")
show("p40", "variables in the checkpoint:", [n for n, _ in tf.train.list_variables(mgr.latest_checkpoint)])

# p41: SavedModel keeps traced graphs and variables, not the Python class
sm = os.path.join(tmp, "sm", "1"); tf.saved_model.save(net, sm)
show("p41", "SavedModel files:", rel(sm))
del Net
loaded = tf.saved_model.load(sm)
show("p41", "loaded type:", type(loaded).__name__, "| signatures:", sorted(loaded.signatures.keys()))
show("p41", "call restored function:", loaded(tf.constant([[1.0, 1.0]])).numpy().tolist())
err("p41-untraced-signature", lambda: loaded(tf.constant([[1, 1]])))
f = loaded.signatures["serving_default"]
show("p41", "signature inputs:", f.structured_input_signature[1], "| outputs:", {k: v.dtype.name for k, v in f.structured_outputs.items()})

class NoSig(tf.Module):
    @tf.function
    def __call__(self, x):
        return x * 2
ns = NoSig(); p = os.path.join(tmp, "nosig"); tf.saved_model.save(ns, p)
show("p41", "tf.function never called, no input_signature: signatures =", sorted(tf.saved_model.load(p).signatures.keys()))
err("p41-nosig-call", lambda: tf.saved_model.load(p)(tf.constant(1.0)))

# p42: Keras model -> export -> SavedModel; .keras is not a SavedModel
m = keras.Sequential([keras.Input((2,)), layers.Dense(1)])
kp = os.path.join(tmp, "m.keras"); m.save(kp)
err("p42-load-keras-as-savedmodel", lambda: tf.saved_model.load(kp))
ex = os.path.join(tmp, "served", "1"); m.export(ex, verbose=False)
show("p42", "export dir:", sorted(os.listdir(ex)), "| contains_saved_model:", tf.saved_model.contains_saved_model(ex))
sig = tf.saved_model.load(ex).signatures["serving_default"]
show("p42", "serving_default input names:", list(sig.structured_input_signature[1].keys()), "| output names:", list(sig.structured_outputs.keys()))

# p43: LiteRT conversion and interpreters
import warnings, io, logging
conv = tf.lite.TFLiteConverter.from_saved_model(ex)
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    flat = conv.convert()
tp = os.path.join(tmp, "m.tflite"); open(tp, "wb").write(flat)
show("p43", "converted bytes:", len(flat), "| file identifier:", flat[4:8])
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    it = tf.lite.Interpreter(model_path=tp)
show("p43", "tf.lite.Interpreter warnings:", [" ".join(str(x.message).split())[:600] for x in w] or "none")
it.allocate_tensors(); i0 = it.get_input_details()[0]; o0 = it.get_output_details()[0]
xin = np.array([[1.0, 2.0]], "float32"); it.set_tensor(i0["index"], xin); it.invoke()
show("p43", "tf.lite result equals Keras:", bool(np.allclose(it.get_tensor(o0["index"]), m.predict(xin, verbose=0), atol=1e-6)), "| input shape:", i0["shape"].tolist(), i0["dtype"].__name__)
try:
    from ai_edge_litert.interpreter import Interpreter
    it2 = Interpreter(model_path=tp); it2.allocate_tensors()
    it2.set_tensor(it2.get_input_details()[0]["index"], xin); it2.invoke()
    show("p43", "ai_edge_litert Interpreter result equals Keras:", bool(np.allclose(it2.get_tensor(it2.get_output_details()[0]["index"]), m.predict(xin, verbose=0), atol=1e-6)))
except Exception as e:  # noqa: BLE001
    show("p43", "ai_edge_litert:", type(e).__name__, str(e)[:200])

# p44: TensorBoard event files
logdir = os.path.join(tmp, "logs", "run1")
wtr = tf.summary.create_file_writer(logdir)
with wtr.as_default():
    for s in range(3):
        tf.summary.scalar("loss", 1.0 / (s + 1), step=s)
wtr.flush()
show("p44", "event files:", [os.path.basename(f)[:20] + "…" for f in glob.glob(os.path.join(logdir, "*"))])
err("p44-no-step", lambda: tf.summary.scalar("x", 1.0))
with wtr.as_default():
    err("p44-no-step-in-writer", lambda: tf.summary.scalar("x", 1.0))
x = np.random.rand(32, 2).astype("float32"); y = x.sum(axis=1, keepdims=True)
m.compile(optimizer="sgd", loss="mse")
kd = os.path.join(tmp, "logs", "keras")
m.fit(x, y, epochs=1, verbose=0, validation_data=(x, y), callbacks=[keras.callbacks.TensorBoard(log_dir=kd)])
show("p44", "Keras TensorBoard callback subfolders:", sorted(os.listdir(kd)))
wtr.close(); shutil.rmtree(tmp, ignore_errors=True)
