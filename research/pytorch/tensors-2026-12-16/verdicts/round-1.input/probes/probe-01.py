# The broadcasting rule of the PyTorch 2.15 notes, written with the standard library only (no torch).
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

pred = [[1.0], [2.0], [3.0], [4.0]]  # shape (4, 1)
target = [1.0, 2.0, 3.0, 4.0]        # shape (4,), the same values
shape = broadcast_shape((4, 1), (4,))
sq = [[(pred[i][0] - target[j]) ** 2 for j in range(shape[1])] for i in range(shape[0])]
mean = sum(map(sum, sq)) / (shape[0] * shape[1])
fixed = sum((pred[i][0] - target[i]) ** 2 for i in range(4)) / 4  # target unsqueezed to (4, 1)
print(f"shape={shape} mean={mean} fixed={fixed}")
