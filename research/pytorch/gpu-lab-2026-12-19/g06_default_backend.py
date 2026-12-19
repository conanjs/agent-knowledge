"""What init_process_group() creates when no backend is given, on a machine with CUDA.

    torchrun --standalone --nproc_per_node=1 g06_default_backend.py
"""
import torch
import torch.distributed as dist

dist.init_process_group()
print("get_backend():", dist.get_backend(), "| get_backend_config():", dist.get_backend_config())
print("get_default_backend_for_device('cuda'):", dist.get_default_backend_for_device("cuda"),
      "| ('cpu'):", dist.get_default_backend_for_device("cpu"))
for dev in ("cuda", "cpu"):
    t = torch.ones(1, device=dev)
    try:
        dist.all_reduce(t)
        print(f"all_reduce on {dev}: ok -> {t.item()}")
    except RuntimeError as e:
        print(f"all_reduce on {dev}: RuntimeError: {str(e).splitlines()[0][:200]}")
dist.destroy_process_group()
