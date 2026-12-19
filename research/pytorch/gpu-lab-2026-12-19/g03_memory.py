"""memory_allocated (tensors) versus memory_reserved (caching allocator) versus what the driver reports."""
import subprocess, torch

MiB = 2**20

def smi_used():
    out = subprocess.run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
                         capture_output=True, text=True).stdout.strip()
    return f"{out} MiB"

def show(tag):
    free, total = torch.cuda.mem_get_info()
    print(f"{tag:<34} allocated {torch.cuda.memory_allocated() / MiB:7.1f} MiB | "
          f"reserved {torch.cuda.memory_reserved() / MiB:7.1f} MiB | "
          f"driver used {(total - free) / MiB:7.1f} MiB | nvidia-smi used {smi_used()}")

torch.cuda.init()
show("start (context created)")
a = torch.empty(256 * MiB // 4, device="cuda")          # 256 MiB of float32
show("a = 256 MiB tensor")
b = torch.empty(64 * MiB // 4, device="cuda")           # 64 MiB, kept alive
show("b = 64 MiB tensor")
del a
show("del a")
torch.cuda.empty_cache()
show("empty_cache() (b still alive)")
print("max_memory_allocated:", torch.cuda.max_memory_allocated() / MiB, "MiB | max_memory_reserved:",
      torch.cuda.max_memory_reserved() / MiB, "MiB")

try:
    big = torch.empty(8 * 2**30, dtype=torch.uint8, device="cuda")  # 8 GiB on a 4 GiB card
    big.fill_(1)
    torch.cuda.synchronize()
    print("8 GiB allocation on the 4 GiB card: no error; filled, sum of first 1 MiB =", big[:2**20].sum().item())
    show("while the 8 GiB tensor is alive")
    del big
except torch.OutOfMemoryError as e:
    print("OutOfMemoryError:", str(e).splitlines()[0][:300])
show("after the 8 GiB attempt")
