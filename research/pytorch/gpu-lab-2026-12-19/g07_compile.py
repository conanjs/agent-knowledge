"""torch.compile with the default backend (Inductor) on CUDA and on CPU, in WSL2 Linux.

Set TORCHINDUCTOR_CACHE_DIR to a lab folder so the generated kernels can be counted and deleted afterwards.
The first-call times are one run's values and include compilation; they are not a speed comparison.
"""
import glob, os, shutil, time, torch

print("torch", torch.__version__, "| g++ on PATH:", shutil.which("g++"), "| gcc:", shutil.which("gcc"),
      "| TORCHINDUCTOR_CACHE_DIR:", os.environ.get("TORCHINDUCTOR_CACHE_DIR"))

def f(x):
    if x.sum() > 0:              # data-dependent branch: one graph break
        return torch.sin(x) + 1
    return torch.cos(x) - 1

def timed(fn, x):
    t0 = time.perf_counter()
    out = fn(x)
    if x.is_cuda:
        torch.cuda.synchronize()
    return out, time.perf_counter() - t0

for dev in ("cuda", "cpu"):
    torch._dynamo.reset()
    cf = torch.compile(f)
    x = torch.ones(4, device=dev)
    try:
        out1, t1 = timed(cf, x)
        out2, t2 = timed(cf, x)
        print(f"{dev}: default backend ok | equals eager: {torch.allclose(out1, f(x))} | "
              f"first call {t1:.2f} s | second call {t2:.4f} s")
    except Exception as e:
        print(f"{dev}: default backend failed: {type(e).__name__}: {str(e).splitlines()[0][:300]}")

exp = torch._dynamo.explain(f)(torch.ones(4, device="cuda"))
print(f"explain on cuda: graphs {exp.graph_count} | graph breaks {exp.graph_break_count}")

cache = os.environ.get("TORCHINDUCTOR_CACHE_DIR")
if cache:
    pys = glob.glob(os.path.join(cache, "**", "*.py"), recursive=True)
    triton_kernels = [p for p in pys if "@triton.jit" in open(p, errors="ignore").read()]
    sos = glob.glob(os.path.join(cache, "**", "*.so"), recursive=True)
    print(f"inductor cache: {len(pys)} .py files, {len(triton_kernels)} containing @triton.jit, {len(sos)} .so files")
