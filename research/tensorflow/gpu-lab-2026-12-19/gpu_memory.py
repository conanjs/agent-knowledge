"""GPU memory modes, one process per mode:  python gpu_memory.py default|growth|limit

Run with TF_CPP_MIN_LOG_LEVEL=0 so standard error keeps the "Created device ... MB memory" line.
"""
import subprocess, sys
from _util import show, err
import tensorflow as tf

mode = sys.argv[1]
tag = {"default": "g61", "growth": "g62", "limit": "g63"}[mode]

def smi_used():
    return subprocess.run(["nvidia-smi", "--query-gpu=memory.used,memory.total", "--format=csv,noheader"],
                          capture_output=True, text=True).stdout.strip()

gpus = tf.config.list_physical_devices("GPU")
show(tag, "mode:", mode, "| GPUs:", [g.name for g in gpus], "| nvidia-smi before init:", smi_used())

if mode == "growth":
    tf.config.experimental.set_memory_growth(gpus[0], True)
    show(tag, "get_memory_growth:", tf.config.experimental.get_memory_growth(gpus[0]))
elif mode == "limit":
    tf.config.set_logical_device_configuration(gpus[0], [tf.config.LogicalDeviceConfiguration(memory_limit=1024)])
    err(tag + "-growth-on-virtual", lambda: tf.config.experimental.set_memory_growth(gpus[0], True))
    show(tag, "logical GPUs:", [d.name for d in tf.config.list_logical_devices("GPU")])

a = tf.random.uniform([1024, 1024])          # first op: the runtime initializes the GPU (4 MiB tensor)
b = tf.matmul(a, a)
show(tag, "first op ran on:", b.device)
info = tf.config.experimental.get_memory_info("GPU:0")
show(tag, "after first op | TF allocator current MiB:", info["current"] // 2**20, "| peak MiB:", info["peak"] // 2**20,
     "| nvidia-smi:", smi_used())

def alloc(mib):
    t = tf.zeros([mib * 2**20 // 4])         # float32
    return f"{mib} MiB tensor ok on {t.device}; nvidia-smi: {smi_used()}"

err(tag + "-alloc-512", lambda: alloc(512))
if mode == "limit":
    err(tag + "-alloc-1536-over-limit", lambda: alloc(1536))
err(tag + "-growth-after-init", lambda: tf.config.experimental.set_memory_growth(gpus[0], False))
show(tag, "end | nvidia-smi:", smi_used())
