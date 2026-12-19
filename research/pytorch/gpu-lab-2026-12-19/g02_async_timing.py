"""CUDA calls are asynchronous: a wall-clock timing without torch.cuda.synchronize() measures only the enqueueing.

Run once as is and once with CUDA_LAUNCH_BLOCKING=1. The numbers are one run's values on a GTX 1650 Ti;
they show the gap between enqueue and completion, not the speed of the card.
"""
import os, time, torch

print("CUDA_LAUNCH_BLOCKING =", os.environ.get("CUDA_LAUNCH_BLOCKING", "<unset>"))
x = torch.randn(4096, 4096, device="cuda")
for _ in range(3):  # warm-up: cuBLAS handle and kernels loaded
    y = x @ x
torch.cuda.synchronize()

N = 20
t0 = time.perf_counter()
for _ in range(N):
    y = x @ x
t1 = time.perf_counter()          # read the clock without waiting for the GPU
torch.cuda.synchronize()
t2 = time.perf_counter()          # read it again once the queue has drained
print(f"{N} matmuls 4096x4096 float32")
print(f"  perf_counter without synchronize: {t1 - t0:.4f} s")
print(f"  perf_counter after synchronize:   {t2 - t0:.4f} s")

start, end = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
start.record()
for _ in range(N):
    y = x @ x
end.record()
torch.cuda.synchronize()          # wait for the events to be recorded
print(f"  CUDA events + synchronize:        {start.elapsed_time(end) / 1000:.4f} s")

t0 = time.perf_counter()
for _ in range(N):
    y = x @ x
s = y.sum().item()                # .item() copies to the CPU, so it waits for the queue
t1 = time.perf_counter()
print(f"  perf_counter after .item():       {t1 - t0:.4f} s")
