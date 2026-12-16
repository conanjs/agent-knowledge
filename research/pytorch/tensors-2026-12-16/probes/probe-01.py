# The broadcasting rule of the PyTorch 2.15 notes, written with the standard library only (no torch).
from itertools import product

def broadcast_shape(a, b):
    n = max(len(a), len(b))
    a = (1,) * (n - len(a)) + tuple(a)  # prepend 1s to the shorter shape
    b = (1,) * (n - len(b)) + tuple(b)
    out = []
    for x, y in zip(a, b):
        if x != y and x != 1 and y != 1:
            raise ValueError(f"not broadcastable: {x} vs {y}")
        out.append(max(x, y))
    return tuple(out)

def at(data, shape, idx):
    # element of a row-major tensor at a result index: align on trailing dims, size-1 dims read index 0
    idx = idx[len(idx) - len(shape):]
    pos = 0
    for k, size in zip(idx, shape):
        pos = pos * size + (0 if size == 1 else k)
    return data[pos]

def mse(a, sa, b, sb):
    shape = broadcast_shape(sa, sb)
    errs = [(at(a, sa, i) - at(b, sb, i)) ** 2 for i in product(*(range(n) for n in shape))]
    return shape, sum(errs) / len(errs)

values = [1.0, 2.0, 3.0, 4.0]                           # predictions equal to targets
shape, mean = mse(values, (4, 1), values, (4,))         # prediction (4, 1), target (4,)
fixed_shape, fixed = mse(values, (4, 1), values, (4, 1))  # target unsqueezed to (4, 1)
print(f"shape={shape} mean={mean} fixed_shape={fixed_shape} fixed={fixed}")
