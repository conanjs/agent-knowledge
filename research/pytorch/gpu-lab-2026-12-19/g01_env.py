"""Versions and the CUDA device this lab ran on."""
import platform, torch

print("torch", torch.__version__, "| cuda build:", torch.version.cuda, "| cuda available:", torch.cuda.is_available())
print("python", platform.python_version(), "|", platform.platform())
print("device:", torch.cuda.get_device_name(0), "| capability:", torch.cuda.get_device_capability(0),
      "| total memory MiB:", torch.cuda.get_device_properties(0).total_memory // 2**20)
print("arch list of this build:", torch.cuda.get_arch_list())
print("cudnn:", torch.backends.cudnn.version(), "| nccl:", torch.cuda.nccl.version())
try:
    import triton
    print("triton", triton.__version__)
except ImportError as e:
    print("triton not importable:", e)
