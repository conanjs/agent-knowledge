---
schema: knowledge-doc/v1
type: reference
topic: pytorch/distributed
status: verified
applies-to: ["PyTorch 2.15 (docs 2.15, source tag v2.15.0, tutorials 2.15.0+cu132)", "GPU lab of 2026-12-19: PyTorch 2.15.0+cu132 (NCCL 2.30.7), Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti shared by 2 processes"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [pytorch, distributed, torch-distributed, init_process_group, process-group, backend, nccl, gloo, mpi, xccl, env-init, torchrun, local-rank, world-size, rendezvous, reduceop, monitored-barrier]
derived-from: [pytorch/distributed/distributed-deep-dive.md]
ranked-sources: true
---

# torch.distributed process groups, backends and torchrun

## Summary
**TL;DR:** `torch.distributed.init_process_group()` creates the default process group; with neither `init_method` nor `store` it uses `env://`, which reads `MASTER_PORT`, `MASTER_ADDR`, `WORLD_SIZE` and `RANK` ✅[^dist]. `torchrun` sets those variables, plus `LOCAL_RANK` and others, for every process it starts ✅[^torchrun]. The page's rule of thumb for the backend is NCCL for CUDA GPUs, XCCL for XPU GPUs and Gloo for CPUs ✅[^dist].
**Use this when:** you need an argument's default, what an initialization method requires, whether a backend supports a collective on CPU or GPU, the name and meaning of an environment variable that `torchrun` sets, or a `torchrun` option.
**Not this doc:** how DDP uses the group during training → `pytorch/distributed/distributed-data-parallel.md`; the script that calls these functions → `pytorch/distributed/write-a-ddp-training-script.md`; what each collective computes → `machine-learning/deep-learning/distributed-training.md`.

## Scope
The `torch.distributed` reference page and the `torchrun` (Elastic Launch) page of the PyTorch 2.15 documentation: `init_process_group`, the three initialization methods, the built-in backends and their capability table, the functions that report rank and size, `ReduceOp`, the debugging switches, and the variables and options of `torchrun`. Not covered: `DeviceMesh`, `new_group` beyond its ordering rule, the point-to-point and object collectives, the `Store` methods, fully sharded and tensor-parallel APIs, and the `etcd` rendezvous setup. The values are read from those pages. The GPU lab of 2026-12-19 checked three of them on a machine with one GPU: what an omitted `backend` creates, where 2.15's `nccl` and `nccl-legacy` fail when two processes share the GPU, and that `gloo` runs `all_reduce` on CUDA tensors ✅[^gpulab]. No multi-GPU or multi-machine run stands behind this doc.

Terms: a **process group** is a set of processes that communicate, like the members of one conference call, and the default group is also called the world ✅[^dist]. A **backend** is the communication library under a group, like the phone company that carries the call; `backend="nccl"` selects one. **Rendezvous** is how the processes find each other before any collective runs; its outcome is a shared key/value store, the rank of the process and the total number of participating processes ✅[^dist]. A **collective** is a distributed function that exchanges information in a well-known programming pattern, such as `all_reduce` ✅[^dist].

Abbreviations: GPU = graphics processing unit; CPU = central processing unit; CUDA = Compute Unified Device Architecture, NVIDIA's GPU platform; NCCL = NVIDIA Collective Communications Library; MPI = Message Passing Interface; TCP = Transmission Control Protocol; FQDN = fully qualified domain name; NUMA = non-uniform memory access; DDP = `DistributedDataParallel`; XPU = the accelerator type PyTorch names `xpu`, the one the XCCL backend serves; IB = InfiniBand, an interconnect between hosts that the page sets against Ethernet.

## Catalog

### `init_process_group` arguments
`torch.distributed.init_process_group(backend=None, init_method=None, timeout=None, world_size=-1, rank=-1, store=None, group_name='', pg_options=None, device_id=None, _ranks=None, enable_reconfigure=False)` initializes the default distributed process group and the distributed package ✅[^dist]. Every row below is from that function's entry ✅[^dist].

| Argument | Default | Contract |
|---|---|---|
| `backend` | `None` | Valid values depend on build-time configuration: `mpi`, `gloo`, `nccl`, `ucc`, `xccl`, or one registered by a third-party plugin; given as a lowercase string or a `Backend` attribute such as `Backend.GLOO`. `ucc` is experimental. For what an omitted value selects, see Lookup notes |
| `init_method` | `None` | A URL that says how to discover peers. `env://` when neither `init_method` nor `store` is specified. Mutually exclusive with `store` |
| `timeout` | `None` | Timeout for operations executed against the group: 10 minutes for NCCL and 30 minutes for other backends. After it, collectives are aborted asynchronously and the process crashes. With `TORCH_NCCL_BLOCKING_WAIT` set, the process blocks and waits for this timeout |
| `world_size` | `-1` | Number of processes participating in the job. Required if `store` is specified |
| `rank` | `-1` | Rank of the current process; it should be a number between 0 and `world_size-1`. Required if `store` is specified |
| `store` | `None` | A key/value store accessible to all workers, used to exchange connection and address information. Mutually exclusive with `init_method` |
| `group_name` | `''` | Deprecated; the argument is ignored |
| `pg_options` | `None` | Process group options. As of now the only options supported are `ProcessGroupNCCL.Options` for the `nccl` backend, for example `is_high_priority_stream` |
| `device_id` | `None` | A single, specific device this process will work on. Under NCCL only, the communicator is formed immediately instead of lazily and sub-groups use `ncclCommSplit` when possible. For a CPU device it currently only validates and records the device. For the 2.15 `nccl` implementation, see Lookup notes |
| `_ranks` | `None` | The ranks in the process group; if provided, the group name is the hash of all the ranks |
| `enable_reconfigure` | `False` | `True` creates the backend in the reconfigure (fault tolerance) regime; backends that do not support reconfigure ignore the flag |

### Initialization methods
The page says three initialization methods are currently supported; a store passed explicitly is the alternative to all of them ✅[^dist].

| Method | `init_method` | Requires | Notes |
|---|---|---|---|
| Environment variables (the default) | omitted, or `env://` | The four variables of the next table | The machine with rank 0 is used to set up all connections ✅[^dist] |
| TCP | `tcp://10.1.1.20:23456` | A network address reachable from all processes and a desired `world_size` | In the first of its two ways the address belongs to the rank 0 process and all processes have manually specified ranks; multicast addresses are no longer supported ✅[^dist] |
| Shared file system | `file:///mnt/nfs/sharedfile` | A file system shared and visible from all machines, a desired `world_size`, and a path to a non-existent file in an existing directory | Assumes the file system supports locking with `fcntl`; automatic rank assignment is no longer supported. Rule of thumb: make sure the file is non-existent or empty every time `init_process_group()` is called ✅[^dist] |
| Explicit store | `store=...` with `rank` and `world_size` | One of the 3 key-value stores: `TCPStore`, `FileStore`, `HashStore` | Mutually exclusive with `init_method` ✅[^dist] |

### Variables read by `env://`
| Variable | Required | Meaning |
|---|---|---|
| `MASTER_PORT` | Yes | Has to be a free port on the machine with rank 0 ✅[^dist] |
| `MASTER_ADDR` | Yes, except for rank 0 | Address of the rank 0 node ✅[^dist] |
| `WORLD_SIZE` | Yes | Can be set either here or in the call to the init function ✅[^dist] |
| `RANK` | Yes | Can be set either here or in the call to the init function ✅[^dist] |

### Backend capabilities
The page lists four built-in backends. ✓ = available, ✘ = not available, ? = MPI supports CUDA only if the implementation used to build PyTorch supports it. For NCCL, "GPU" means a CUDA GPU; for XCCL, an XPU GPU. All cells are from the page's table ✅[^dist].

| Function | gloo CPU | gloo GPU | mpi CPU | mpi GPU | nccl CPU | nccl GPU | xccl CPU | xccl GPU |
|---|---|---|---|---|---|---|---|---|
| `send` | ✓ | ✘ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `recv` | ✓ | ✘ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `broadcast` | ✓ | ✓ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `all_reduce` | ✓ | ✓ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `reduce` | ✓ | ✓ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `all_gather` | ✓ | ✓ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `gather` | ✓ | ✓ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `scatter` | ✓ | ✓ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `reduce_scatter` | ✓ | ✓ | ✘ | ✘ | ✘ | ✓ | ✘ | ✓ |
| `all_to_all` | ✘ | ✘ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |
| `barrier` | ✓ | ✘ | ✓ | ? | ✘ | ✓ | ✘ | ✓ |

### Backend availability and choice
| Topic | What the page says |
|---|---|
| Platforms | The distributed package supports Linux (stable), macOS (stable) and Windows (prototype) ✅[^dist] |
| Linux builds | By default for Linux, the Gloo and NCCL backends are built and included in PyTorch distributed, NCCL only when building with CUDA ✅[^dist] |
| MPI | An optional backend that can only be included if you build PyTorch from source, for example on a host that has MPI installed ✅[^dist] |
| Windows | As of PyTorch v1.8, Windows supports all collective communications backends but NCCL; a file `init_method` there must follow the schema `file:///d:/tmp/some_file` (local) or `file://////{machine_name}/{share_folder_name}/some_file` (shared) ✅[^dist] |
| Rule of thumb | NCCL for distributed training with CUDA GPUs, XCCL with XPU GPUs, Gloo with CPUs ✅[^dist] |
| GPU hosts, InfiniBand | NCCL: it is the only backend that currently supports InfiniBand and GPUDirect ✅[^dist] |
| GPU hosts, Ethernet | NCCL; if you encounter any problem with it, Gloo is the fallback, and it currently runs slower than NCCL for GPUs ✅[^dist] |
| CPU hosts, InfiniBand | Gloo if IP over InfiniBand is enabled, otherwise MPI ✅[^dist] |
| CPU hosts, Ethernet | Gloo, unless you have specific reasons to use MPI ✅[^dist] |
| Network interface | Both NCCL and Gloo try to find the right interface by default; override with `NCCL_SOCKET_IFNAME` or `GLOO_SOCKET_IFNAME`, for example `export NCCL_SOCKET_IFNAME=eth0` ✅[^dist] |

### Functions that report the group
| Function | Returns |
|---|---|
| `torch.distributed.is_available()` | `True` if the distributed package is available ✅[^dist] |
| `torch.distributed.get_rank(group=None)` | The rank of the current process in the group (the default group when `None`); `-1` if it is not part of the group ✅[^dist] |
| `torch.distributed.get_world_size(group=None)` | The number of processes in the group; `-1` if not part of the group ✅[^dist] |
| `torch.distributed.get_node_local_rank(fallback_rank=None)` | The local rank of the process relative to its node, read from `LOCAL_RANK`; if that is unspecified, `fallback_rank` when given, otherwise an error ✅[^dist] |
| `torch.distributed.get_default_backend_for_device(device)` | The default backend for the given device, as a lower case string ✅[^dist] |
| `torch.distributed.is_torchelastic_launched()` | Whether the process was launched with `torch.distributed.elastic`; it checks that the `TORCHELASTIC_RUN_ID` environment variable exists ✅[^dist] |
| `torch.distributed.destroy_process_group(group=None)` | Nothing; destroys the given process group and deinitializes the distributed package ✅[^dist] |

### `ReduceOp` members
| Member | Restriction |
|---|---|
| `SUM` | A member of the class; the page states no restriction for it ✅[^dist] |
| `AVG` | Divides values by the world size before summing across ranks; only available with the NCCL backend, and only for NCCL versions 2.10 or later ✅[^dist] |
| `PRODUCT`, `MIN`, `MAX` | Not supported for complex tensors ✅[^dist] |
| `BAND`, `BOR`, `BXOR` | Not available when using the NCCL backend ✅[^dist] |
| `PREMUL_SUM` | Multiplies inputs by a given scalar locally before reduction; available with the NCCL backend (NCCL versions 2.11 or later) and the XCCL backend ✅[^dist] |

### Debugging switches
| Switch | Values | Effect |
|---|---|---|
| `TORCH_DISTRIBUTED_DEBUG` (with `TORCH_CPP_LOG_LEVEL=INFO`) | `OFF` (default), `INFO`, `DETAIL` | Additional logging and collective synchronization checks; `DETAIL`, the most verbose, may impact performance and should only be used when debugging ✅[^dist] |
| `torch.distributed.monitored_barrier(group=None, timeout=None, wait_all_ranks=False)` | — | A barrier that reports the ranks that did not pass within the timeout; only supported with the GLOO backend ✅[^dist] |
| `NCCL_DEBUG` | `INFO` | In case of NCCL failure, prints an explicit warning message and basic NCCL initialization information ✅[^dist] |
| `NCCL_DEBUG_SUBSYS` | for example `COLL` | `COLL` prints logs of collective calls, which may be helpful when debugging hangs ✅[^dist] |
| `TORCH_GLOO_LAZY_INIT` | — | Establishes connections on demand rather than using a full mesh, which can greatly improve initialization time for non all-to-all operations ✅[^dist] |

### Environment variables `torchrun` sets
The page lists these as made available to the script ✅[^torchrun].

| Variable | Meaning |
|---|---|
| `LOCAL_RANK` | The local rank: the rank of the worker within the local worker group, the workers running on the same node |
| `RANK` | The global rank: the rank of the worker within the worker group |
| `GROUP_RANK` | The rank of the worker group, a number between 0 and `max_nnodes`; with a single worker group per node, the rank of the node |
| `ROLE_RANK` | The rank of the worker across all the workers that have the same role |
| `LOCAL_WORLD_SIZE` | The local world size, for example the number of workers running locally; equals `--nproc-per-node` |
| `WORLD_SIZE` | The world size: the total number of workers in the job |
| `ROLE_WORLD_SIZE` | The total number of workers launched with the same role |
| `MASTER_ADDR` | The FQDN of the host that is running the worker with rank 0; used to initialize the Torch Distributed backend |
| `MASTER_PORT` | The port on `MASTER_ADDR` that can be used to host the C10d TCP store |
| `TORCHELASTIC_RESTART_COUNT` | The number of worker group restarts so far |
| `TORCHELASTIC_MAX_RESTARTS` | The configured maximum number of restarts |
| `TORCHELASTIC_RUN_ID` | Equal to the rendezvous `run_id`, for example a unique job id |
| `PYTHON_EXEC` | System executable override; `sys.executable` is used by default |

### `torchrun` options on the saved page
`torchrun` is a console script equivalent to `python -m torch.distributed.run`; it spawns multiple distributed training processes on each training node ✅[^torchrun]. Rows are from that page ✅[^torchrun].

| Option | Values on the page | Effect |
|---|---|---|
| `--nproc-per-node` | `gpu`, `cpu`, `xpu`, `auto`, or an integer | Processes per node. `gpu`, `cpu` and `xpu` spawn one process per GPU, CPU or XPU; `auto` is `gpu` if CUDA is available, else `xpu` if XPU is available, else `cpu`. For GPU training it needs to be less than or equal to the number of GPUs |
| `--nnodes` | `1`, `$NUM_NODES`, `1:4` | Number of nodes; `1:4` is the elastic form, minimum 1 and maximum 4 |
| `--standalone` | flag | Used in the page's single-node multi-worker command; the page gives it no description |
| `--max-restarts` | `3` in the examples | Worker failures tolerated: if any workers fail, all workers are stopped and restarted, up to `max_restarts` |
| `--rdzv-id` | a job id | A unique job id shared by all nodes participating in the job |
| `--rdzv-backend` | `c10d` (recommended), `etcd-v2`, `etcd` (legacy) | The rendezvous backend |
| `--rdzv-endpoint` | `<host>[:<port>]` | Where the rendezvous backend runs; the port defaults to 29400 when none is specified, and `localhost:0` lets `torchrun` pick a free random port |
| `--redirects` | `3`, `1`, `2`, or a mapping such as `0:1,1:2` | Writes the workers' streams to log files under `--log-dir` instead of the console: 3 for both streams, 1 for stdout, 2 for stderr, or per local rank |
| `--tee` | same format | Writes the streams to log files and echoes them to the console |
| `--log-line-prefix-template` | a template with `${role_name}`, `${local_rank}`, `${rank}`, `${hostname}` | Changes the prefix of tee'd console lines, by default `[${role_name}${local_rank}]:`; also settable with `TORCHELASTIC_LOG_LINE_PREFIX_TEMPLATE`, and the command line option takes precedence |
| `--local-ranks-filter` | ranks | Restricts which ranks reach the console, without affecting the log files |
| `--numa-binding` | `node` in the example | Binds worker processes to CPUs near their assigned GPUs on NUMA systems |
| `--print-completion` | `bash`, `zsh`, `tcsh` | Emits a shell completion script; requires the optional `shtab` package |

### `torchrun` behaviour on failures and membership changes
| Event | What happens |
|---|---|
| Worker failure | For a job with n workers, if k<=n workers fail, all workers are stopped and restarted up to `max_restarts` ✅[^torchrun] |
| Agent or node failure | A local worker group failure; the job manager decides whether to fail the entire job or attempt to replace the node ✅[^torchrun] |
| Node departure or arrival | All existing workers are stopped, a new worker group is formed, and all workers are started with a new `RANK` and `WORLD_SIZE` ✅[^torchrun] |
| Any failure or membership change | All surviving workers are killed immediately, so checkpoint your progress ✅[^torchrun] |

## Lookup notes
- **An omitted `backend` is described two ways on the same page.** The parameter text says c10d picks the backend registered for the device (since 2.6); a note on the same function says both `gloo` and `nccl` are created ✅[^dist]. The two passages, marked as an open conflict, are set side by side in `pytorch/distributed/distributed-data-parallel.md` (Edge cases); pass `backend` explicitly to depend on neither. In the GPU lab (2.15.0+cu132, 1 process, CUDA present), the omitted backend gave a `nccl` backend for CUDA tensors and none for CPU tensors ✅[^gpulab]; the printed values are in the same Edge cases row.
- **Whether `file://` initialization deletes its file is also described two ways** on that page ✅[^dist]; same place. The rule of thumb in the Initialization methods table holds under both.
- **"By default" on Linux.** The sentence about Gloo and NCCL being built and included is about the default Linux build, and limits NCCL to builds with CUDA ✅[^dist]. `torch.distributed.is_available()` reports whether the package is there at all: the default build setting is `USE_DISTRIBUTED=1` for Linux and Windows and `USE_DISTRIBUTED=0` for macOS ✅[^dist].
- **Rank range.** `get_rank` says ranks are consecutive integers "ranging from 0 to world_size", while `init_process_group` says a rank is between 0 and `world_size-1` ✅[^dist]. The v2.15.0 `DistributedSampler` rejects a rank outside `[0, num_replicas - 1]` with a `ValueError` ✅[^sampler]; read the range as 0 to `world_size-1`.
- **Three backends or four.** The DDP design note says the c10d library provides 3 process group implementations (Gloo, NCCL, MPI), and warns that it describes v1.4 ✅[^ddp-note]; the 2.15 page lists four built-in backends and also accepts `ucc` ✅[^dist]. The 2.15 page governs.
- **`nccl` in 2.15 is a rewritten implementation.** The 2.15.0 release notes say `backend="nccl"`, also the default CUDA backend of `init_process_group()`, now creates the new implementation; the old one stays available as `backend="nccl-legacy"` or with `TORCH_DIST_USE_NCCL2=0` set on every rank, for this release only, and both are announced for removal in the next release ✅[^rel]. The differences they list from the legacy backend include: communicators are created eagerly in `init_process_group()` and `new_group()`, and each group is bound to one CUDA device, `device_id` if given and otherwise `LOCAL_RANK % torch.cuda.device_count()` (or the global rank modulo the device count), without using `torch.cuda.set_device()`; several GPUs per process requires `nccl-legacy` ✅[^rel]. The `device_id` row of the arguments table repeats the reference page, whose "normal lazy call" does not match that eager creation. The release notes also name a third value, `nccl-lazy`, which the reference page's list of backends does not ✅[^rel]. The other 2.15 changes are in `pytorch/versions-and-install.md`. In the GPU lab, with 2 processes on one GPU, `backend="nccl"` failed inside `init_process_group()` with `Failed to initialize NCCL communicator: invalid usage`, while `backend="nccl-legacy"` returned from `init_process_group()` and failed only at the first `all_reduce`, with `DistBackendError: NCCL error ... invalid usage` ✅[^gpulab]: the eager creation the release notes describe for `nccl`, and the lazy creation of the reference page for `nccl-legacy`. The cause in both runs was NCCL's refusal of two ranks on one GPU (`pytorch/distributed/distributed-data-parallel.md`, Edge cases).
- **Which launcher.** The DDP reference names `torch.distributed.launch` or `torch.multiprocessing.spawn` to start several processes per node ✅[^ddp-api]; the `torch.distributed` page warns that `torch.distributed.launch` is going to be deprecated in favor of `torchrun` ✅[^dist].
- **`ReduceOp` and `AVG`.** The class's first sentence lists eight operations without `AVG`; the next paragraphs and the member list include it ✅[^dist].
- **`nccl` has no CPU column entries.** Every `nccl` CPU cell is ✘, and `gloo` on GPU lacks `send`, `recv`, `all_to_all` and `barrier` ✅[^dist]. `gloo`'s GPU `all_reduce` ran in the GPU lab: two processes summed 1 and 2 on `cuda:0` to 3.0 ✅[^gpulab]. `monitored_barrier` needs a Gloo group even in an NCCL job: the page's example creates one with `dist.new_group(backend="gloo")` ✅[^dist].
- **`new_group()` ordering.** All processes of the main group must enter the call, even those that will not be members, and groups should be created in the same order in all processes ✅[^dist].
- **Dashes and underscores.** The `torchrun` page writes its options with dashes (`--nproc-per-node`) ✅[^torchrun]; the tutorials write `--nproc_per_node`, `--rdzv_id`, `--rdzv_backend` and `--rdzv_endpoint` ✅[^ft][^tut]. The page states a preference only for the argument it passes to the script: since 2.0.0 the dashed `--local-rank` is preferred over `--local_rank` ✅[^torchrun].
- **`MASTER_PORT` under `torchrun`.** You do not set it: the variables needed to initialize a process group are provided by `torchrun`, and the script simply calls `init_process_group(backend=...)` ✅[^torchrun].
- **`RANK` is not stable.** Between restarts, the local workers on a node can be assigned a different range of ranks; with elasticity, `WORLD_SIZE` can change as nodes leave and join ✅[^torchrun].
- **Same number of workers on every node.** `torchrun` only supports a homogeneous `LOCAL_WORLD_SIZE` ✅[^torchrun].
- **Recommended backend for GPUs.** Both the `torchrun` page and the DDP reference recommend NCCL for GPU training ✅[^torchrun][^ddp-api].
- **Initialization is not thread-safe.** Process group creation should be performed from a single thread ✅[^dist].

## Takeaways
- Pass `backend` explicitly to `init_process_group`; the page describes the omitted case in two ways. [rule-candidate]
- Use `nccl` for CUDA GPUs and `gloo` for CPUs, and check the capability table before calling a collective on the other device type.
- Under `torchrun`, read `LOCAL_RANK`, `RANK` and `WORLD_SIZE` from the environment and never hard-code them. [rule-candidate]
- With `file://` initialization, start from a file that does not exist or is empty.
- Use `torchrun`, not `torch.distributed.launch`, which is going to be deprecated.

## Verification status
- Verified: 81 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- `research/pytorch/gpu-lab-2026-12-19/` — GPU lab of 2026-12-19 (PyTorch 2.15.0+cu132, NCCL 2.30.7, Python 3.12.3, Ubuntu 24.04 on WSL2, one NVIDIA GeForce GTX 1650 Ti), one run per backend: `g05_ddp.py` with 2 processes started by `torchrun` on the one GPU (`out/g05_ddp_gloo.txt`, `out/g05_ddp_nccl.txt`, `out/g05_ddp_nccl_legacy.txt`, `out/g05_ddp_nccl_multi_rank_gpu.txt`) and `g06_default_backend.py` with 1 process (`out/g06_default_backend.txt`). [^gpulab]
- [Distributed communication package - torch.distributed](https://docs.pytorch.org/docs/2.15/distributed.html) — PyTorch, 2026 (2.15). Rank 1. Backs: `init_process_group`, initialization methods, `env://` variables, the backend table, builds and platforms, backend choice, query functions, `ReduceOp`, debugging switches, launcher deprecation. [^dist]
- [torchrun (Elastic Launch)](https://docs.pytorch.org/docs/2.15/elastic/run.html) — PyTorch, 2026 (2.15). Rank 1. Backs: environment variables, options, failure and membership behaviour, rank stability. [^torchrun]
- [PyTorch 2.15.0 Release](https://github.com/pytorch/pytorch/releases/tag/v2.15.0) — PyTorch, 2026. Rank 1. Backs: Lookup notes, the rewritten `nccl` implementation of 2.15. [^rel]
- [DistributedDataParallel](https://docs.pytorch.org/docs/2.15/generated/torch.nn.parallel.DistributedDataParallel.html) — PyTorch, 2026 (2.15). Rank 1. Backs: the launchers it names, the NCCL recommendation. [^ddp-api]
- [Distributed Data Parallel (design note)](https://docs.pytorch.org/docs/2.15/notes/ddp.html) — PyTorch, 2026 (2.15; describes v1.4). Rank 1. Backs: three process group implementations. [^ddp-note]
- [torch/utils/data/distributed.py at v2.15.0](https://github.com/pytorch/pytorch/blob/v2.15.0/torch/utils/data/distributed.py) — PyTorch, 2026. Rank 1. Backs: the rank check. [^sampler]
- [Getting Started with Distributed Data Parallel](https://docs.pytorch.org/tutorials/intermediate/ddp_tutorial.html) — PyTorch Tutorials (Shen Li), 2025 (2.15.0). Rank 1. Backs: the underscore spelling in the multi-node command. [^tut]
- [Fault-tolerant Distributed Training with torchrun](https://docs.pytorch.org/tutorials/beginner/ddp_series_fault_tolerance.html) — PyTorch Tutorials, 2024 (2.15.0). Rank 1. Backs: the underscore spelling in the single-node command. [^ft]

## Related
- `pytorch/distributed/distributed-data-parallel.md` — how DDP uses the process group, and the two open conflicts about `init_process_group`.
- `pytorch/distributed/write-a-ddp-training-script.md` — the script that calls these functions and the `torchrun` commands that launch it.
- `pytorch/distributed/distributed-deep-dive.md` — the judged deep dive this doc was distilled from.
- `machine-learning/deep-learning/distributed-training.md` — what all-reduce, all-gather and reduce-scatter compute, and a 2-process gloo DDP lab.
- `pytorch/data-loading/dataloader-options.md` — the `DataLoader` and sampler signatures.
- `pytorch/versions-and-install.md` — what changed in 2.15, including the `nccl` implementation.
