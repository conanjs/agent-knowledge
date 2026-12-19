"""torch.compile on CPU (needs a C++ compiler for the default backend)."""
import torch, time, platform
print("torch", torch.__version__, platform.system())
def f(x):
    if x.sum() > 0:
        return torch.sin(x) + 1
    return torch.cos(x) - 1
try:
    cf = torch.compile(f)
    t = time.perf_counter(); y = cf(torch.ones(4)); first = time.perf_counter() - t
    t = time.perf_counter(); y = cf(torch.ones(4)); second = time.perf_counter() - t
    print("default backend ok; first call %.2fs, second call %.5fs" % (first, second))
    print("both branches correct:", torch.allclose(cf(torch.ones(4)), f(torch.ones(4))), torch.allclose(cf(-torch.ones(4)), f(-torch.ones(4))))
except Exception as e:
    print("default backend failed:", type(e).__name__, " ".join(str(e).split())[:300])
try:
    import torch._dynamo as dynamo
    dynamo.reset()
    ce = torch.compile(f, backend="eager")
    print("backend='eager' result ok:", torch.allclose(ce(torch.ones(4)), f(torch.ones(4))))
    exp = dynamo.explain(f)(torch.ones(4))
    print("explain: graphs", exp.graph_count, "| graph breaks", exp.graph_break_count)
except Exception as e:
    print("eager backend failed:", type(e).__name__, " ".join(str(e).split())[:300])
