"""Reproducibility, deterministic algorithms, autocast on CPU, channels_last, version info."""
import torch, warnings
print("torch", torch.__version__, "| cuda build:", torch.version.cuda, "| cuda available:", torch.cuda.is_available())

print("== seeding ==")
torch.manual_seed(0); a = torch.rand(2)
torch.manual_seed(0); b = torch.rand(2)
print("same seed same numbers:", torch.equal(a, b))

print("== use_deterministic_algorithms ==")
torch.use_deterministic_algorithms(True)
try:
    x = torch.zeros(4, 4).index_put_((torch.tensor([0, 0]), torch.tensor([1, 1])), torch.tensor([1., 2.]), accumulate=False)
    print("index_put_ accumulate=False on CPU: ok")
except RuntimeError as e:
    print("RuntimeError:", str(e)[:150])
try:
    torch.nn.functional.interpolate(torch.ones(1, 1, 2, 2, 2, requires_grad=True), scale_factor=2, mode="trilinear").sum().backward()
    print("trilinear backward on CPU: ok")
except RuntimeError as e:
    print("RuntimeError:", str(e)[:150])
try:
    torch.kthvalue(torch.rand(5), 2); print("kthvalue on CPU: ok")
except RuntimeError as e:
    print("RuntimeError:", str(e)[:150])
try:
    torch.bincount(torch.tensor([0, 1, 1]), weights=torch.rand(3)).sum()
    print("bincount with weights on CPU: ok")
except RuntimeError as e:
    print("RuntimeError:", str(e)[:150])
torch.use_deterministic_algorithms(False)

print("== float summation order ==")
torch.manual_seed(0)
v = torch.rand(100000)
print("sum vs reversed sum equal:", (v.sum() == v.flip(0).sum()).item(), "| difference:", (v.sum() - v.flip(0).sum()).item())
torch.set_num_threads(1); s1 = v.sum().item()
torch.set_num_threads(4); s4 = v.sum().item()
print("1 thread vs 4 threads sum equal:", s1 == s4)

print("== autocast on CPU ==")
lin = torch.nn.Linear(4, 4)
with torch.autocast(device_type="cpu", dtype=torch.bfloat16):
    out = lin(torch.ones(1, 4))
print("output dtype inside cpu autocast(bfloat16):", out.dtype, "| weight dtype unchanged:", lin.weight.dtype)
try:
    with torch.autocast(device_type="cpu", dtype=torch.float16):
        print("cpu autocast float16 linear dtype:", lin(torch.ones(1, 4)).dtype)
except Exception as e:
    print("cpu float16:", type(e).__name__, str(e)[:100])
with warnings.catch_warnings(record=True) as rec:
    warnings.simplefilter("always")
    try:
        sc = torch.amp.GradScaler("cuda")
        print("GradScaler('cuda') without CUDA enabled:", sc.is_enabled(), "| warning:", (" ".join(str(rec[0].message).split())[:110] if rec else None))
    except Exception as e:
        print("GradScaler:", type(e).__name__, str(e)[:100])

print("== channels_last ==")
x = torch.rand(2, 3, 4, 5)
c = x.to(memory_format=torch.channels_last)
print("shape unchanged:", tuple(c.shape), "| strides", x.stride(), "->", c.stride(), "| is_contiguous()", c.is_contiguous(),
      "| is_contiguous(channels_last)", c.is_contiguous(memory_format=torch.channels_last))
conv = torch.nn.Conv2d(3, 8, 3).to(memory_format=torch.channels_last)
print("conv output keeps channels_last:", conv(c).is_contiguous(memory_format=torch.channels_last))

print("== moving to a device that is not there ==")
try:
    torch.ones(1).to("cuda")
except (RuntimeError, AssertionError) as e:
    print(type(e).__name__ + ":", str(e)[:90])

print("== profiler on CPU ==")
from torch.profiler import profile, ProfilerActivity, record_function
m = torch.nn.Sequential(torch.nn.Linear(256, 256), torch.nn.ReLU(), torch.nn.Linear(256, 10))
with profile(activities=[ProfilerActivity.CPU], record_shapes=True) as prof:
    with record_function("my_forward"):
        m(torch.rand(64, 256))
names = [e.key for e in prof.key_averages()]
print("events include my_forward:", "my_forward" in names, "| aten::linear:", "aten::linear" in names, "| aten::addmm:", "aten::addmm" in names)
