"""nn: parameters, buffers, state_dict, modes, optimizer and scheduler order."""
import torch, warnings
from torch import nn
print("torch", torch.__version__)

print("== parameters vs buffers vs plain attributes ==")
class M(nn.Module):
    def __init__(self):
        super().__init__()
        self.lin = nn.Linear(2, 2)
        self.register_buffer("running", torch.zeros(2))
        self.register_buffer("scratch", torch.zeros(2), persistent=False)
        self.plain = torch.zeros(2)                 # not registered
        self.layers_list = [nn.Linear(2, 2)]        # python list: not registered
        self.layers_ok = nn.ModuleList([nn.Linear(2, 2)])
m = M()
print("state_dict keys:", list(m.state_dict().keys()))
print("parameter count:", sum(1 for _ in m.parameters()))
m.double()
print("after .double(): lin", m.lin.weight.dtype, "| buffer", m.running.dtype, "| plain", m.plain.dtype,
      "| list layer", m.layers_list[0].weight.dtype)

print("== load_state_dict strictness ==")
sd = m.state_dict(); sd["extra"] = torch.zeros(1); del sd["running"]
try:
    m.load_state_dict(sd)
except RuntimeError as e:
    print("strict RuntimeError:", " ".join(str(e).split())[:150])
print("strict=False returns:", m.load_state_dict(sd, strict=False))

print("== train/eval: dropout and batch norm ==")
torch.manual_seed(0)
d = nn.Dropout(0.5); x = torch.ones(8)
print("train:", d(x).tolist())
d.eval(); print("eval :", d(x).tolist())
bn = nn.BatchNorm1d(1)
xb = torch.tensor([[1.], [3.]])
print("bn train out:", bn(xb).flatten().tolist(), "| running_mean:", bn.running_mean.item(), "num_batches_tracked:", bn.num_batches_tracked.item())
bn.eval()
print("bn eval out :", [round(v, 4) for v in bn(xb).flatten().tolist()])
with torch.no_grad():
    bn.train(); bn(xb)
print("no_grad does not stop running stats: running_mean =", round(bn.running_mean.item(), 4))
print("eval() does not disable grad:", nn.Linear(1, 1).eval()(torch.ones(1)).requires_grad)

print("== zero_grad default sets None ==")
lin = nn.Linear(2, 1); opt = torch.optim.SGD(lin.parameters(), lr=0.1)
lin(torch.ones(2)).backward(); opt.zero_grad()
print("grad after zero_grad():", lin.weight.grad)
lin(torch.ones(2)).backward(); opt.zero_grad(set_to_none=False)
print("grad after zero_grad(set_to_none=False):", lin.weight.grad.tolist())

print("== forgetting zero_grad ==")
torch.manual_seed(0)
lin = nn.Linear(1, 1); opt = torch.optim.SGD(lin.parameters(), lr=0.1)
norms = []
for _ in range(3):
    lin(torch.ones(1)).backward()
    norms.append(round(lin.weight.grad.item(), 3)); opt.step()
print("weight.grad over 3 steps without zero_grad:", norms)

print("== scheduler before optimizer ==")
lin = nn.Linear(1, 1); opt = torch.optim.SGD(lin.parameters(), lr=1.0)
sch = torch.optim.lr_scheduler.StepLR(opt, step_size=1, gamma=0.1)
with warnings.catch_warnings(record=True) as rec:
    warnings.simplefilter("always")
    sch.step()
    print("warning:", " ".join(str(rec[0].message).split())[:170] if rec else None)
print("lr after one early scheduler step:", sch.get_last_lr())

print("== optimizer holds parameters by reference ==")
lin = nn.Linear(1, 1); opt = torch.optim.SGD(lin.parameters(), lr=0.1)
old = lin.weight
lin.weight = nn.Parameter(torch.zeros(1, 1))      # replaced after the optimizer was built
lin(torch.ones(1)).backward(); opt.step()
print("new weight updated by optimizer:", lin.weight.item() != 0.0, "| optimizer still holds old tensor:", opt.param_groups[0]["params"][0] is old)

print("== default init of Linear ==")
torch.manual_seed(0)
big = nn.Linear(100, 50)
bound = (1 / 100) ** 0.5
print("weight min/max %.4f %.4f, 1/sqrt(fan_in)=%.4f" % (big.weight.min().item(), big.weight.max().item(), bound))

print("== state_dict returns references ==")
lin = nn.Linear(1, 1); sd = lin.state_dict()
before = sd["weight"].clone()
with torch.no_grad(): lin.weight.add_(1)
print("saved-in-memory state_dict changed with the model:", not torch.equal(before, sd["weight"]))
