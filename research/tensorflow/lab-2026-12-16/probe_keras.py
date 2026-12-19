from _util import show, err
import os, shutil, tempfile, zipfile, warnings
import numpy as np
import tensorflow as tf, keras
from keras import layers
keras.utils.set_random_seed(1)
tmp = tempfile.mkdtemp(prefix="tflab-")
show("p10", "keras", keras.__version__, "backend", keras.backend.backend())

x = np.random.rand(64, 4).astype("float32"); y = (x.sum(axis=1) > 2).astype("float32")

# p11: three ways to build the same model; when weights exist
seq = keras.Sequential([layers.Dense(8, activation="relu"), layers.Dense(1, activation="sigmoid")])
show("p11", "Sequential without Input: built =", seq.built, "| weights =", len(seq.weights))
seq(x[:1])
show("p11", "after first call: built =", seq.built, "| weights =", len(seq.weights), "| params =", seq.count_params())
inp = keras.Input(shape=(4,)); out = layers.Dense(1, activation="sigmoid")(layers.Dense(8, activation="relu")(inp))
fn = keras.Model(inp, out)
show("p11", "functional: built =", fn.built, "| params =", fn.count_params())
class Sub(keras.Model):
    def __init__(self, units=8, **kw):
        super().__init__(**kw); self.units = units
        self.d1 = layers.Dense(units, activation="relu"); self.d2 = layers.Dense(1, activation="sigmoid")
    def call(self, x, training=False):
        return self.d2(self.d1(x))
sub = Sub()
show("p11", "subclassed before call: weights =", len(sub.weights))
sub(x[:1])
show("p11", "subclassed after call: params =", sub.count_params())

# p12: compile / fit returns History
fn.compile(optimizer="adam", loss="binary_crossentropy", metrics=["accuracy"])
h = fn.fit(x, y, epochs=2, batch_size=16, verbose=0, validation_split=0.25)
show("p12", "History keys:", sorted(h.history), "| epochs:", h.epoch)

# p13: saving formats
err("p13-save-dir", lambda: fn.save(os.path.join(tmp, "model_dir")))
p = os.path.join(tmp, "m.keras"); fn.save(p)
show("p13", ".keras is a zip:", zipfile.is_zipfile(p), "| members:", sorted(zipfile.ZipFile(p).namelist()))
r = keras.models.load_model(p)
show("p13", "reloaded .keras: same predictions:", bool(np.allclose(r.predict(x[:4], verbose=0), fn.predict(x[:4], verbose=0))), "| optimizer kept:", type(r.optimizer).__name__)
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    import logging, io
    buf = io.StringIO(); hd = logging.StreamHandler(buf); logging.getLogger("absl").addHandler(hd)
    fn.save(os.path.join(tmp, "m.h5"))
    logging.getLogger("absl").removeHandler(hd)
msg = (buf.getvalue().strip() or (str(w[0].message) if w else "none")).splitlines()[0]
show("p13", "save to .h5 warning:", msg[:300])
err("p13-weights-name", lambda: fn.save_weights(os.path.join(tmp, "w.h5")))
fn.save_weights(os.path.join(tmp, "w.weights.h5")); show("p13", "save_weights('w.weights.h5') ok")
exp = os.path.join(tmp, "exported"); fn.export(exp, verbose=False)
show("p13", "model.export() wrote:", sorted(os.listdir(exp)))
err("p13-load-export", lambda: keras.models.load_model(exp))
sm = tf.saved_model.load(exp)
show("p13", "tf.saved_model.load signatures:", sorted(sm.signatures.keys()), "| has .fit:", hasattr(sm, "fit"))
tl = keras.layers.TFSMLayer(exp, call_endpoint="serve")
show("p13", "TFSMLayer output matches:", bool(np.allclose(tl(x[:4]), fn.predict(x[:4], verbose=0), atol=1e-6)))

# p14: subclassed model and custom layer round trip
sub.compile(optimizer="adam", loss="binary_crossentropy"); sub.fit(x, y, epochs=1, verbose=0)
ps = os.path.join(tmp, "sub.keras"); sub.save(ps)
err("p14-load-unregistered", lambda: keras.models.load_model(ps))
r2 = keras.models.load_model(ps, custom_objects={"Sub": Sub})
show("p14", "with custom_objects: loaded", type(r2).__name__, "| units restored from config:", r2.units, "(constructor default 8; no get_config override)")
@keras.saving.register_keras_serializable(package="lab")
class Scale(layers.Layer):
    def __init__(self, factor=1.0, **kw):
        super().__init__(**kw); self.factor = factor
    def call(self, x):
        return x * self.factor
    def get_config(self):
        return {**super().get_config(), "factor": self.factor}
m3 = keras.Sequential([keras.Input((4,)), Scale(3.0), layers.Dense(1)])
p3 = os.path.join(tmp, "scale.keras"); m3.save(p3)
r3 = keras.models.load_model(p3)
show("p14", "registered layer with get_config: reloaded factor =", r3.layers[0].factor)
m4 = keras.Sequential([keras.Input((4,)), layers.Lambda(lambda t: t * 2), layers.Dense(1)])
p4 = os.path.join(tmp, "lambda.keras"); m4.save(p4)
err("p14-lambda-safe-mode", lambda: keras.models.load_model(p4))
show("p14", "lambda with safe_mode=False loads:", type(keras.models.load_model(p4, safe_mode=False)).__name__)

# p15: the training argument
d = layers.Dropout(0.5); ones = np.ones((1, 8), "float32")
show("p15", "Dropout(0.5) training=False:", d(ones, training=False).numpy().tolist()[0])
show("p15", "Dropout(0.5) training=True: ", d(ones, training=True).numpy().tolist()[0])
show("p15", "Dropout(0.5) no argument:   ", d(ones).numpy().tolist()[0])
bn = layers.BatchNormalization(); data = np.array([[1.0], [3.0]], "float32")
show("p15", "BatchNorm training=True:", np.round(bn(data, training=True).numpy().ravel(), 3).tolist(), "| moving_mean after:", np.round(bn.moving_mean.numpy(), 3).tolist())
show("p15", "BatchNorm training=False:", np.round(bn(data, training=False).numpy().ravel(), 3).tolist())

# p16: custom train_step keeps fit(); custom loop
class Custom(keras.Model):
    def train_step(self, data):
        xb, yb = data
        with tf.GradientTape() as tape:
            pred = self(xb, training=True)
            loss = self.compute_loss(y=yb, y_pred=pred)
        grads = tape.gradient(loss, self.trainable_variables)
        self.optimizer.apply_gradients(zip(grads, self.trainable_variables))
        for m in self.metrics:
            if m.name == "loss": m.update_state(loss)
            else: m.update_state(yb, pred)
        return {m.name: m.result() for m in self.metrics}
i2 = keras.Input((4,)); cm = Custom(i2, layers.Dense(1, activation="sigmoid")(i2))
cm.compile(optimizer="adam", loss="binary_crossentropy", metrics=["accuracy"])
seen = []
class Spy(keras.callbacks.Callback):
    def on_train_begin(self, logs=None): seen.append("train_begin")
    def on_epoch_begin(self, epoch, logs=None): seen.append(f"epoch_begin{epoch}")
    def on_train_batch_end(self, batch, logs=None): seen.append(f"batch_end{batch}")
    def on_epoch_end(self, epoch, logs=None): seen.append(f"epoch_end{epoch}:{sorted(logs)}")
    def on_train_end(self, logs=None): seen.append("train_end")
h = cm.fit(x, y, epochs=1, batch_size=32, verbose=0, callbacks=[Spy()], validation_data=(x, y))
show("p16", "custom train_step under fit: history keys", sorted(h.history))
show("p16", "callback order:", seen)

model = keras.Sequential([keras.Input((4,)), layers.Dense(1, activation="sigmoid")])
opt = keras.optimizers.SGD(0.5); loss_fn = keras.losses.BinaryCrossentropy()
@tf.function
def step(xb, yb):
    with tf.GradientTape() as tape:
        loss = loss_fn(yb, model(xb, training=True))
    grads = tape.gradient(loss, model.trainable_variables)
    opt.apply(grads, model.trainable_variables)
    return loss
losses = [float(step(x, y)) for _ in range(30)]
show("p16", "custom loop, 30 full-batch steps: loss", round(losses[0], 4), "->", round(losses[-1], 4), "| traces:", step.experimental_get_tracing_count())

# p17: EarlyStopping and ModelCheckpoint file-name rule
err("p17-checkpoint-name", lambda: keras.callbacks.ModelCheckpoint(os.path.join(tmp, "ckpt")))
err("p17-checkpoint-weights-name", lambda: keras.callbacks.ModelCheckpoint(os.path.join(tmp, "ckpt.h5"), save_weights_only=True))
keras.callbacks.ModelCheckpoint(os.path.join(tmp, "best.keras"), save_best_only=True); show("p17", "ModelCheckpoint('best.keras') ok")

# p18: backend is fixed at import
os.environ["KERAS_BACKEND"] = "jax"
show("p18", "KERAS_BACKEND changed after import; backend is still:", keras.backend.backend(), "| keras.ops.add:", keras.ops.add(1, 2).numpy().tolist() if hasattr(keras.ops.add(1, 2), "numpy") else keras.ops.add(1, 2))
shutil.rmtree(tmp, ignore_errors=True)
