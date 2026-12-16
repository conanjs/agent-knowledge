"""Autograd: leaves, accumulation, modes, in-place checks, kept graphs."""
import torch, warnings, gc
print("torch", torch.__version__)

print("== leaf, grad_fn, non-leaf .grad ==")
w = torch.tensor([1., 2.], requires_grad=True)
y = w * 3
print("w.is_leaf", w.is_leaf, "y.is_leaf", y.is_leaf, "y.grad_fn", type(y.grad_fn).__name__)
y.sum().backward()
with warnings.catch_warnings(record=True) as rec:
    warnings.simplefilter("always")
    g = y.grad
    print("y.grad:", g, "| warning:", (str(rec[0].message)[:70] if rec else None))

print("== gradients accumulate ==")
w = torch.tensor([1., 2.], requires_grad=True)
for _ in range(3):
    (w * 3).sum().backward()
print("after 3 backward calls w.grad =", w.grad.tolist())
w.grad = None
(w * 3).sum().backward()
print("after reset w.grad =", w.grad.tolist())

print("== second backward on a freed graph ==")
w = torch.tensor([1., 2.], requires_grad=True)
z = (w ** 2).sum()
z.backward()
try:
    z.backward()
except RuntimeError as e:
    print("RuntimeError:", str(e)[:95])

print("== backward on non-scalar ==")
try:
    (w * 2).backward()
except RuntimeError as e:
    print("RuntimeError:", str(e))

print("== detach and .item() cut the graph ==")
w = torch.tensor([2.], requires_grad=True)
a = w * w
b = a.detach() * w        # treated as constant 4 * w
b.backward()
print("d/dw of detach(w*w)*w at 2 =", w.grad.item(), "(full w^3 would give 12)")
print("detach shares memory:", a.detach().data_ptr() == a.data_ptr())

print("== no_grad vs inference_mode ==")
w = torch.ones(2, requires_grad=True)
with torch.no_grad():
    n = w * 2
with torch.inference_mode():
    i = w * 2
print("no_grad result requires_grad:", n.requires_grad, "| inference result is_inference:", i.is_inference())
try:
    (n * w).sum().backward(); print("no_grad tensor used later in autograd: ok")
except RuntimeError as e:
    print("no_grad tensor later:", str(e)[:80])
try:
    (i * w).sum().backward(); print("inference tensor used later in autograd: ok")
except RuntimeError as e:
    print("inference tensor later RuntimeError:", str(e)[:110])
try:
    i.add_(1)
except RuntimeError as e:
    print("in-place on inference tensor outside the mode RuntimeError:", str(e)[:90])

print("== in-place on a leaf that requires grad ==")
w = torch.ones(2, requires_grad=True)
try:
    w += 1
except RuntimeError as e:
    print("RuntimeError:", str(e))
with torch.no_grad():
    w += 1
print("inside no_grad it works:", w.tolist())

print("== in-place change of a value needed for backward ==")
w = torch.ones(2, requires_grad=True)
e = w.exp()          # backward of exp needs its output
e.add_(1)
try:
    e.sum().backward()
except RuntimeError as err:
    print("RuntimeError:", str(err)[:140])

print("== kept graphs: summing loss tensors vs floats ==")
def live_nodes(keep_tensor):
    torch.manual_seed(0)
    lin = torch.nn.Linear(10, 1)
    total = 0.
    for _ in range(50):
        loss = lin(torch.randn(8, 10)).pow(2).mean()
        total = total + (loss if keep_tensor else loss.item())
    return total
t = live_nodes(True)
depth = 0
fn = t.grad_fn
while fn is not None and fn.next_functions:
    depth += 1
    fn = fn.next_functions[0][0]
print("total as tensor: requires_grad", t.requires_grad, "| chain of AddBackward nodes walked:", depth)
print("total as float:", type(live_nodes(False)).__name__)

print("== retain_grad ==")
w = torch.ones(2, requires_grad=True)
h = w * 2; h.retain_grad()
h.sum().backward()
print("h.grad with retain_grad:", h.grad.tolist())

print("== custom Function ==")
class Square(torch.autograd.Function):
    @staticmethod
    def forward(ctx, x):
        ctx.save_for_backward(x)
        return x * x
    @staticmethod
    def backward(ctx, grad_out):
        (x,) = ctx.saved_tensors
        return 2 * x * grad_out
x = torch.tensor([3.], dtype=torch.double, requires_grad=True)
print("gradcheck:", torch.autograd.gradcheck(Square.apply, (x,)))
