"""Tensors: views, strides, contiguity, promotion, broadcasting, in-place."""
import torch
print("torch", torch.__version__)

print("== view shares storage ==")
a = torch.arange(6.)
v = a.view(2, 3)
v[0, 0] = 100.
print("a[0] after writing through view:", a[0].item())
print("same data pointer:", a.data_ptr() == v.data_ptr())

print("== strides and contiguity ==")
m = torch.arange(6.).reshape(2, 3)
t = m.t()
print("m.stride", m.stride(), "t.stride", t.stride())
print("t.is_contiguous", t.is_contiguous())
try:
    t.view(6)
except RuntimeError as e:
    print("t.view(6) RuntimeError:", str(e)[:110])
r = t.reshape(6)
print("reshape of non-contiguous copies:", r.data_ptr() != t.data_ptr())
r2 = m.reshape(6)
print("reshape of contiguous is a view:", r2.data_ptr() == m.data_ptr())

print("== advanced indexing copies, basic indexing views ==")
b = torch.arange(5.)
s = b[1:3]; s[0] = -1.
f = b[[1, 2]]; f[0] = -99.
print("b after slice write and fancy-index write:", b.tolist())

print("== type promotion ==")
print("int64 + float32 ->", (torch.tensor([1]) + torch.tensor([1.], dtype=torch.float32)).dtype)
print("int32 tensor * python float ->", (torch.tensor([1], dtype=torch.int32) * 2.5).dtype)
print("float32 tensor + python float (double) ->", (torch.ones(1) + 1e-3).dtype)
print("uint8 + int8 ->", (torch.tensor([1], dtype=torch.uint8) + torch.tensor([1], dtype=torch.int8)).dtype)
print("default dtype of torch.tensor(1.5):", torch.tensor(1.5).dtype, "| of torch.tensor(1):", torch.tensor(1).dtype)
i = torch.tensor([1, 2])
try:
    i += 0.5
except RuntimeError as e:
    print("int tensor += 0.5 RuntimeError:", str(e)[:90])
print("uint8 overflow 250+10:", (torch.tensor([250], dtype=torch.uint8) + 10).item())

print("== silent broadcasting in a loss ==")
torch.manual_seed(0)
pred = torch.randn(4, 1)      # model output (N, 1)
target = torch.randn(4)       # labels (N,)
diff = pred - target
print("(4,1) - (4,) has shape", tuple(diff.shape))
good = ((pred.squeeze(1) - target) ** 2).mean().item()
bad = (diff ** 2).mean().item()
print("correct MSE %.4f vs broadcast MSE %.4f" % (good, bad))
import warnings
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    l = torch.nn.functional.mse_loss(pred, target)
    print("F.mse_loss(pred, target) = %.4f, warnings: %s" % (l.item(), [str(x.message)[:80] for x in w]))

print("== in-place broadcasting cannot grow the left side ==")
x = torch.zeros(3, 1)
try:
    x.add_(torch.ones(3, 4))
except RuntimeError as e:
    print("RuntimeError:", str(e)[:100])

print("== numpy shares memory on CPU ==")
import numpy as np
n = np.zeros(3, dtype=np.float32)
tn = torch.from_numpy(n); tn[0] = 7
tc = torch.tensor(n); tc[1] = 9
print("numpy after from_numpy write and torch.tensor write:", n.tolist())
