"""A 2-process DDP job on ONE GPU, started with torchrun:

    torchrun --standalone --nproc_per_node=2 g05_ddp.py <backend>

Both ranks use cuda:0, the only device. Shows: whether the backend accepts two processes on one GPU,
rank 0's weights broadcast at DDP construction, equal averaged gradients on both ranks, and the
DistributedSampler order with and without set_epoch().
"""
import os, sys, torch
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel as DDP
from torch.utils.data import DataLoader, DistributedSampler, TensorDataset

backend = sys.argv[1]
rank, world = int(os.environ["RANK"]), int(os.environ["WORLD_SIZE"])
torch.cuda.set_device(0)
def p(*a):  # one write per line, so the two ranks' lines do not interleave
    sys.stdout.write(" ".join([f"[rank{rank}]"] + [str(x) for x in a]) + "\n")
    sys.stdout.flush()

try:
    dist.init_process_group(backend=backend)
    p(f"init_process_group({backend!r}) ok | get_backend: {dist.get_backend()} | world size {dist.get_world_size()}")
    t = torch.ones(1, device="cuda") * (rank + 1)
    dist.all_reduce(t)
    p("all_reduce of rank+1 on cuda:0 ->", t.item())
except Exception as e:
    p(f"{backend!r} failed: {type(e).__name__}: {str(e).splitlines()[0][:300]}")
    sys.exit(1)

torch.manual_seed(100 + rank)                       # a different initial model on each rank
model = torch.nn.Linear(4, 1).cuda()
p("weight sum before DDP:", round(model.weight.sum().item(), 6))
ddp = DDP(model, device_ids=[0])
p("weight sum after DDP construction:", round(model.weight.sum().item(), 6))

ds = TensorDataset(torch.arange(8.).unsqueeze(1).repeat(1, 4), torch.zeros(8, 1))
opt = torch.optim.SGD(ddp.parameters(), lr=0.01)
for use_set_epoch in (False, True):
    sampler = DistributedSampler(ds)                # shuffle=True, seed=0 on every rank
    loader = DataLoader(ds, batch_size=2, sampler=sampler)
    for epoch in range(3):
        if use_set_epoch:
            sampler.set_epoch(epoch)
        order = []
        for xb, yb in loader:
            order += xb[:, 0].long().tolist()
            opt.zero_grad()
            loss = ((ddp(xb.cuda()) - yb.cuda()) ** 2).mean()
            loss.backward()
            g = model.weight.grad.sum().item()
            opt.step()
        p(f"set_epoch={use_set_epoch!s:<5} epoch {epoch}: indices {order} | last local loss {loss.item():.4f} "
          f"| last weight-grad sum {g:.6f}")
p("final weight sum:", round(model.weight.sum().item(), 6))
dist.destroy_process_group()
