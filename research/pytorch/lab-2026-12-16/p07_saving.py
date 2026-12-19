"""Saving and shipping: weights_only, state_dict, torch.export, ONNX, TorchScript status."""
import torch, warnings, os, tempfile, collections
from torch import nn
print("torch", torch.__version__)
d = tempfile.mkdtemp()

class Net(nn.Module):
    def __init__(self):
        super().__init__(); self.lin = nn.Linear(3, 2)
    def forward(self, x):
        return self.lin(x).relu()

print("== torch.load default and whole-model pickles ==")
net = Net()
torch.save(net.state_dict(), os.path.join(d, "sd.pt"))
torch.save(net, os.path.join(d, "whole.pt"))
print("state_dict loads by default:", type(torch.load(os.path.join(d, "sd.pt"))).__name__)
try:
    torch.load(os.path.join(d, "whole.pt"))
except Exception as e:
    print("whole model, default load:", type(e).__name__, "|", " ".join(str(e).split())[:230])
print("whole model, weights_only=False:", type(torch.load(os.path.join(d, "whole.pt"), weights_only=False)).__name__)
with torch.serialization.safe_globals([Net, nn.Linear]):
    try:
        print("with safe_globals([Net, nn.Linear]):", type(torch.load(os.path.join(d, "whole.pt"))).__name__)
    except Exception as e:
        print("with safe_globals still fails:", " ".join(str(e).split())[:200])

print("== a pickle that runs code ==")
class Evil:
    def __reduce__(self):
        return (print, ("!! code ran during load !!",))
torch.save({"w": Evil()}, os.path.join(d, "evil.pt"))
try:
    torch.load(os.path.join(d, "evil.pt"))
except Exception as e:
    print("default load refused:", type(e).__name__, "|", " ".join(str(e).split())[:140])
print("weights_only=False:", end=" "); torch.load(os.path.join(d, "evil.pt"), weights_only=False)

print("== checkpoint dict with optimizer ==")
opt = torch.optim.Adam(net.parameters())
torch.save({"model": net.state_dict(), "opt": opt.state_dict(), "epoch": 3}, os.path.join(d, "ckpt.pt"))
ck = torch.load(os.path.join(d, "ckpt.pt"))
print("checkpoint keys:", list(ck), "| epoch:", ck["epoch"])

print("== views are saved with their whole storage ==")
big = torch.zeros(1_000_000)
torch.save(big[:10], os.path.join(d, "view.pt")); torch.save(big[:10].clone(), os.path.join(d, "clone.pt"))
print("bytes: view %d, clone %d" % (os.path.getsize(os.path.join(d, "view.pt")), os.path.getsize(os.path.join(d, "clone.pt"))))

print("== DataParallel/DDP 'module.' prefix ==")
wrapped = nn.DataParallel(net)
print("wrapped keys:", list(wrapped.state_dict())[:2])
try:
    Net().load_state_dict(wrapped.state_dict())
except RuntimeError as e:
    print("loading into bare model: RuntimeError (missing/unexpected keys)")

print("== torch.export ==")
ep = torch.export.export(Net().eval(), (torch.ones(1, 3),))
print("ExportedProgram:", type(ep).__name__, "| graph nodes:", [n.target.__name__ if hasattr(n.target, "__name__") else str(n.target) for n in ep.graph.nodes][:8])
torch.export.save(ep, os.path.join(d, "net.pt2"))
print("round trip output equal:", torch.equal(torch.export.load(os.path.join(d, "net.pt2")).module()(torch.ones(1, 3)), ep.module()(torch.ones(1, 3))))
class Branchy(nn.Module):
    def forward(self, x):
        if x.sum() > 0:
            return x + 1
        return x - 1
try:
    torch.export.export(Branchy(), (torch.ones(3),))
    print("data-dependent branch exported")
except Exception as e:
    print("data-dependent branch:", type(e).__name__, "|", " ".join(str(e).split())[:200])
try:
    ep2 = torch.export.export(Net().eval(), (torch.ones(1, 3),))
    ep2.module()(torch.ones(5, 3)); print("static batch: other batch size accepted")
except Exception as e:
    print("static batch, other batch size:", type(e).__name__, "|", " ".join(str(e).split())[:160])
ep3 = torch.export.export(Net().eval(), (torch.ones(2, 3),), dynamic_shapes={"x": {0: torch.export.Dim("batch")}})
print("dynamic batch accepts 5 rows:", tuple(ep3.module()(torch.ones(5, 3)).shape))

print("== ONNX export ==")
try:
    with warnings.catch_warnings(record=True) as rec:
        warnings.simplefilter("always")
        prog = torch.onnx.export(Net().eval(), (torch.ones(1, 3),), dynamo=True)
    print("torch.onnx.export(dynamo=True) returns:", type(prog).__name__)
    prog.save(os.path.join(d, "net.onnx"))
    import onnx
    mdl = onnx.load(os.path.join(d, "net.onnx")); onnx.checker.check_model(mdl)
    print("onnx checker ok; opset:", mdl.opset_import[0].version, "| ops:", [n.op_type for n in mdl.graph.node])
    import inspect
    print("default of dynamo parameter:", inspect.signature(torch.onnx.export).parameters["dynamo"].default)
except Exception as e:
    print("onnx export failed:", type(e).__name__, " ".join(str(e).split())[:300])

print("== TorchScript status ==")
with warnings.catch_warnings(record=True) as rec:
    warnings.simplefilter("always")
    try:
        sm = torch.jit.script(Net())
        print("torch.jit.script works:", type(sm).__name__)
    except Exception as e:
        print("torch.jit.script failed:", type(e).__name__, str(e)[:120])
    msgs = {" ".join(str(r.message).split())[:200] for r in rec}
    print("warnings:", msgs or None)
