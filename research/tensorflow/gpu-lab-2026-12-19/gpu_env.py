from _util import show
import platform
import tensorflow as tf, keras

show("g60", "tensorflow", tf.__version__, "| keras", keras.__version__, "| python", platform.python_version())
show("g60", "is_built_with_cuda:", tf.test.is_built_with_cuda())
info = tf.sysconfig.get_build_info()
show("g60", "build info:", dict(info))
gpus = tf.config.list_physical_devices("GPU")
show("g60", "GPUs:", gpus)
for g in gpus:
    show("g60", "details:", tf.config.experimental.get_device_details(g))
