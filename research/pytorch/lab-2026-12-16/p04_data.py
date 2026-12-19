"""Data loading: collation, workers and random seeds, samplers."""
import torch, numpy as np, random, os
from torch.utils.data import Dataset, DataLoader, IterableDataset, get_worker_info
print("torch", torch.__version__, "numpy", np.__version__)

class Rand(Dataset):
    def __len__(self): return 4
    def __getitem__(self, i):
        return np.random.randint(0, 1000), random.randint(0, 1000), torch.randint(0, 1000, (1,)).item()

class Stream(IterableDataset):
    def __iter__(self):
        return iter(range(6))

class Pid(Dataset):
    def __len__(self): return 8
    def __getitem__(self, i):
        return os.getpid()

def collate_demo():
    batch = [{"x": torch.ones(2), "y": 1, "name": "a"}, {"x": torch.zeros(2), "y": 0, "name": "b"}]
    out = torch.utils.data.default_collate(batch)
    print("default_collate dict ->", {k: (tuple(v.shape) if torch.is_tensor(v) else v) for k, v in out.items()})
    try:
        torch.utils.data.default_collate([torch.ones(2), torch.ones(3)])
    except RuntimeError as e:
        print("ragged batch RuntimeError:", str(e)[:80])

if __name__ == "__main__":
    import multiprocessing as mp
    print("default start method:", mp.get_start_method())
    collate_demo()
    print("== per-worker random streams (2 workers, batch_size 1) ==")
    np.random.seed(0); random.seed(0); torch.manual_seed(0)
    for epoch in range(2):
        rows = [tuple(int(v) for v in b) for b in DataLoader(Rand(), num_workers=2, batch_size=1)]
        print("epoch", epoch, "(numpy, random, torch):", rows)
    print("== IterableDataset with 2 workers duplicates data ==")
    print(sorted(int(x) for x in DataLoader(Stream(), num_workers=2, batch_size=None)))
    print("== workers are separate processes ==")
    pids = {int(p) for b in DataLoader(Pid(), num_workers=2, batch_size=2) for p in b}
    print("worker pids differ from main:", os.getpid() not in pids, "| distinct worker pids:", len(pids))
    print("== shuffle with a seeded generator repeats ==")
    def order():
        g = torch.Generator(); g.manual_seed(0)
        return [int(x) for x in DataLoader(range(8), shuffle=True, generator=g, batch_size=None)]
    print(order(), order())
    print("== drop_last and len ==")
    print("len with 10 items, batch 4:", len(DataLoader(range(10), batch_size=4)), "| drop_last:", len(DataLoader(range(10), batch_size=4, drop_last=True)))
    print("== pin_memory without an accelerator ==")
    import warnings
    with warnings.catch_warnings(record=True) as rec:
        warnings.simplefilter("always")
        b = next(iter(DataLoader(torch.ones(4, 2), batch_size=2, pin_memory=True)))
        print("is_pinned:", b.is_pinned(), "| warning:", (" ".join(str(rec[0].message).split())[:120] if rec else None))
