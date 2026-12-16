# Standard library only (no torch): strides of a dense row-major shape, strides of an N,H,W,C memory order
# reported in N,C,H,W dimension order, and the element an index reaches as offset + sum(index_k * stride_k).
def contiguous_strides(shape):
    strides, step = [], 1
    for size in reversed(shape):
        strides.append(step)
        step *= size
    return tuple(reversed(strides))

def channels_last_strides(n, c, h, w):
    return (h * w * c, 1, w * c, c)

# the 3x3 values printed in the torch.as_strided docstring, stored row by row
flat = [0.9039, 0.6291, 1.0795, 0.1586, 2.1939, -0.4900, -0.1909, -0.7503, 1.9355]
def as_strided(size, stride, offset):
    return [[flat[offset + i * stride[0] + j * stride[1]] for j in range(size[1])] for i in range(size[0])]

print(f"contiguous={contiguous_strides((10, 3, 32, 32))} "
      f"channels_last={channels_last_strides(10, 3, 32, 32)} "
      f"as_strided0={as_strided((2, 2), (1, 2), 0)} as_strided1={as_strided((2, 2), (1, 2), 1)}")
