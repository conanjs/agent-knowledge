from _util import show
import sys, platform
import tensorflow as tf, keras, numpy
show("p50", "python", sys.version.split()[0], "|", platform.platform(), "|", platform.machine())
show("p50", "tensorflow", tf.__version__, "| git", tf.version.GIT_VERSION, "| compiler", tf.version.COMPILER_VERSION)
show("p50", "keras", keras.__version__, "| backend:", keras.backend.backend(), "| numpy", numpy.__version__)
show("p50", "tf.keras is keras:", tf.keras.__name__, "| tf.keras.__version__ =", tf.keras.__version__, "| same Model class:", tf.keras.Model is keras.Model)
bi = dict(tf.sysconfig.get_build_info())
show("p51", "build info:", {k: bi[k] for k in sorted(bi)})
show("p51", "is_built_with_cuda:", tf.test.is_built_with_cuda(), "| GPUs:", tf.config.list_physical_devices("GPU"), "| CPUs:", tf.config.list_physical_devices("CPU"))
show("p52", "has tf.estimator:", hasattr(tf, "estimator"), "| has tf.lite:", hasattr(tf, "lite"), "| has tf.compat.v1:", hasattr(tf.compat, "v1"))
