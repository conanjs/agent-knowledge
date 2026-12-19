def compile(model=None, *, fullgraph=False, dynamic=None, backend="inductor", mode=None):
    return mode

try:
    compile(object(), "reduce-overhead")
    print("accepted")
except TypeError:
    print("TypeError")
