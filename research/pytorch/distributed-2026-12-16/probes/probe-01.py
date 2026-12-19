import json, math

def split(n, num_replicas, drop_last):
    # transcribed from torch/utils/data/distributed.py at v2.15.0 (shuffle=False)
    if drop_last and n % num_replicas != 0:
        num_samples = math.ceil((n - num_replicas) / num_replicas)
    else:
        num_samples = math.ceil(n / num_replicas)
    total_size = num_samples * num_replicas
    indices = list(range(n))
    if not drop_last:
        padding_size = total_size - len(indices)
        if padding_size <= len(indices):
            indices += indices[:padding_size]
        else:
            indices += (indices * math.ceil(padding_size / len(indices)))[:padding_size]
    else:
        indices = indices[:total_size]
    return [indices[r:total_size:num_replicas] for r in range(num_replicas)]

f = json.dumps(split(10, 4, False), separators=(",", ":"))
t = json.dumps(split(10, 4, True), separators=(",", ":"))
print(f"F={f} T={t}")
