"""autocast + GradScaler on CUDA: dtypes, the documented loop with clipping, a skipped step, the BCELoss rule.

No timing: the GTX 1650 Ti has no Tensor Cores, so a float16 speed figure from it would mislead.
"""
import torch
import torch.nn as nn

torch.manual_seed(0)
dev = "cuda"
model = nn.Sequential(nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 1)).to(dev)
opt = torch.optim.SGD(model.parameters(), lr=0.01)
scaler = torch.amp.GradScaler("cuda")
print("scaler enabled:", scaler.is_enabled(), "| initial scale:", scaler.get_scale())

a = torch.randn(8, 8, device=dev)
with torch.autocast(device_type="cuda", dtype=torch.float16):
    print("torch.mm on float32 inputs inside autocast ->", torch.mm(a, a).dtype)
    print("sum (a float32-list op) inside autocast ->", torch.mm(a, a).sum().dtype)
print("parameter dtype:", next(model.parameters()).dtype)

x, y = torch.randn(32, 64, device=dev), torch.randn(32, 1, device=dev)
for step in range(3):  # the documented loop: forward + loss in autocast, the rest outside
    opt.zero_grad()
    with torch.autocast(device_type="cuda", dtype=torch.float16):
        out = model(x)
        loss = nn.functional.mse_loss(out, y)
    scaler.scale(loss).backward()
    scaler.unscale_(opt)
    norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    scaler.step(opt)
    scaler.update()
    print(f"step {step}: output dtype {out.dtype} | loss dtype {loss.dtype} | loss {loss.item():.4f} | "
          f"grad norm after unscale {norm.item():.4f} | scale {scaler.get_scale()}")

# Force an overflow: scaled gradients beyond the float16 maximum (65504) become inf in the float16 backward.
w_before = model[0].weight.detach().clone()
opt.zero_grad()
with torch.autocast(device_type="cuda", dtype=torch.float16):
    big_loss = model(x).float().sum() * 1e3
scaler.scale(big_loss).backward()
print("finite grads before step:", all(torch.isfinite(p.grad).all().item() for p in model.parameters()))
scaler.step(opt)
scaler.update()
print("weights unchanged after the overflow step:", torch.equal(w_before, model[0].weight.detach()),
      "| scale after update:", scaler.get_scale())

# BCELoss inside an autocast region on CUDA
z, t = torch.randn(4, 1, device=dev), torch.rand(4, 1, device=dev)
try:
    with torch.autocast(device_type="cuda", dtype=torch.float16):
        nn.functional.binary_cross_entropy(torch.sigmoid(z), t)
    print("binary_cross_entropy in autocast: no error")
except RuntimeError as e:
    print("binary_cross_entropy in autocast: RuntimeError:", str(e).splitlines()[0][:200])
with torch.autocast(device_type="cuda", dtype=torch.float16):
    l = nn.functional.binary_cross_entropy_with_logits(z, t)
print("binary_cross_entropy_with_logits in autocast: ok, dtype", l.dtype)
